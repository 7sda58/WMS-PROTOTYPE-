/**
 * Digital Stock System - Google Sheet backend (prototype)
 * Paste this into Extensions > Apps Script of the Google Sheet, run "setup" once,
 * then Deploy > New deployment > Web app (Execute as: Me, Who has access: Anyone).
 * SL8 stays the main ERP. This sheet only keeps floor work: delivery plan rows,
 * scan status log and item locations.
 * Login: fill the "Users" tab (see the Login section below). Never put passwords in this file: the repo is public.
 */
const TABS = {
  Plan:      ['po','line','item','desc','ordered','uom','vendor','supplier','due','promise','remark','rqty','src','addedAt','wh','status','printedAt','printedBy','closedAt','updAt','updBy'],   // 22-Dec: wh = SL8 warehouse (SRC = Sriracha), rqty = SL8 Received, status = '' (open) | cancelled | closed
  POLog:     ['at','user','action','po','line','item','field','old','new','note'],   // 22-Dec: every change to a Plan line by Purchasing / the daily file / the first label print
  ScanLog:   ['id','time','code','type','po','line','box','item','desc','qty','uom','planLoc','loc','onhand','status','note','device','savedAt','user'],
  Locations: ['item','location','note','updatedAt'],
  Items:     ['item','desc','unit','onhand','ordered'],
  Users:     ['user','pass','role','active'],
  Slotting:  ['item','desc','uom','cls','lines','days','perwk','loc','locs','nloc','mq'],
  SlotPairs: ['a','b','n'],
  Requests:  ['no','status','createdAt','createdBy','date','name','section','dept','job','note','lines','printedAt','printedBy','keyedAt','keyedBy','jobChk','apvName','apvAt','apvSig'],   // apv* = approver signed on the phone (apvSig = small PNG data URL)
  Jobs:      ['job','sfx','status','item','desc','jobDate','due']   // SL8 Job Orders export (no cost columns kept)
};
const jobOpen_ = st => /^released$/i.test(clean_(st));
/* Consumable parts requests (form HTAL-SHR-001-F4). status: new -> printed -> keyed, or cancelled.
   lines = JSON [[item, desc, uom, qty, remark], ...]. No cost and no On Hand are kept here. */
const REQ_STATUS = ['new', 'printed', 'keyed', 'cancelled'];
function reqNo_() {
  const p = PropertiesService.getScriptProperties(), d = Utilities.formatDate(new Date(), 'Asia/Bangkok', 'yyMMdd');
  let s; try { s = JSON.parse(p.getProperty('rqSeq') || '{}'); } catch (e) { s = {}; }
  const n = s.d === d ? (+s.n || 0) + 1 : 1;
  p.setProperty('rqSeq', JSON.stringify({ d: d, n: n }));
  return 'RQ' + d + '-' + ('00' + n).slice(-3);
}

/* ---------- Login ----------
 * Users live in the "Users" tab (user, pass, role = staff | supervisor | store | planning | purchasing, active = TRUE/FALSE, empty = active).
 * store / planning = staff everywhere, plus the Admin page "แจ้งปัญหาสต็อก" (store: consumables, planning: production parts).
 * While the tab has no active user the web app stays open (no login), so the page keeps working until users are added.
 * Login returns a random token (kept 30 days in Script properties); the page stores only the token, never the password.
 * Deleting a user or setting active = FALSE locks that user out at the next sync. */
const TOKEN_DAYS = 30;
const clean_ = v => String(v === undefined || v === null ? '' : v).trim();
function users_() {
  return rows_('Users').filter(r => clean_(r.user) && clean_(r.pass) && !/^(false|0|no|n|ไม่|ปิด)$/i.test(clean_(r.active)))
    .map(r => ({ user: clean_(r.user), pass: clean_(r.pass), role: /^sup/i.test(clean_(r.role)) ? 'supervisor' : /^store/i.test(clean_(r.role)) ? 'store' : /^plan/i.test(clean_(r.role)) ? 'planning' : /^purch/i.test(clean_(r.role)) ? 'purchasing' : 'staff' }));
}
function findUser_(list, name) { const n = clean_(name).toUpperCase(); return list.find(u => u.user.toUpperCase() === n); }
function session_(token, list) {
  token = clean_(token); if (!token) return null;
  const p = PropertiesService.getScriptProperties(), raw = p.getProperty('tok_' + token);
  if (!raw) return null;
  let s; try { s = JSON.parse(raw); } catch (e) { return null; }
  if (!s || s.exp < Date.now()) { p.deleteProperty('tok_' + token); return null; }
  const u = findUser_(list, s.user);          // user removed or set inactive = logged out
  return u ? { user: u.user, role: u.role, token: token } : null;
}
function login_(b) {
  const list = users_();
  if (!list.length) return { ok: true, open: true };   // no users yet: no login needed
  const u = findUser_(list, b.user);
  if (!u || u.pass !== clean_(b.pass)) { Utilities.sleep(800); return { ok: false, error: 'badlogin' }; }
  const p = PropertiesService.getScriptProperties(), now = Date.now();
  Object.keys(p.getProperties()).forEach(k => {      // tidy up expired tokens
    if (k.indexOf('tok_') !== 0) return;
    try { if (JSON.parse(p.getProperty(k)).exp < now) p.deleteProperty(k); } catch (e) { p.deleteProperty(k); }
  });
  const token = Utilities.getUuid().replace(/-/g, '') + Utilities.getUuid().replace(/-/g, '');
  p.setProperty('tok_' + token, JSON.stringify({ user: u.user, exp: now + TOKEN_DAYS * 864e5 }));
  return { ok: true, token: token, user: u.user, role: u.role };
}
// Returns { who } when the call may go on, or { deny } with the reply to send back
function gate_(token) {
  const list = users_();
  if (!list.length) return { who: null };
  const s = session_(token, list);
  return s ? { who: s } : { deny: { ok: false, error: 'auth', login: true } };
}

function setup() {
  const ss = SpreadsheetApp.getActive();
  Object.keys(TABS).forEach(name => {
    let sh = ss.getSheetByName(name);
    if (!sh) sh = ss.insertSheet(name);
    const h = TABS[name];
    sh.getRange(1, 1, 1, h.length).setValues([h]).setFontWeight('bold').setBackground('#e8edf5');
    sh.setFrozenRows(1);
    sh.getRange('A:A').setNumberFormat('@'); // keep PO / item codes as text
    if (name === 'Users') {
      sh.getRange('B:B').setNumberFormat('@');  // passwords like 0123 keep the leading 0
      if (sh.getLastRow() < 2) sh.getRange(2, 1, 1, h.length).setValues([['ADMIN', 'change-me', 'supervisor', 'FALSE']]); // example row, inactive
    }
  });
}

function rows_(name) {
  const sh = SpreadsheetApp.getActive().getSheetByName(name);
  if (!sh || sh.getLastRow() < 2) return [];
  const v = sh.getRange(1, 1, sh.getLastRow(), sh.getLastColumn()).getDisplayValues();
  const h = v.shift();
  return v.filter(r => r.some(c => c !== '')).map(r => { const o = {}; h.forEach((k, i) => o[k] = r[i]); return o; });
}

function append_(name, objs) {
  if (!objs.length) return;
  const ss = SpreadsheetApp.getActive(), h = TABS[name];
  let sh = ss.getSheetByName(name);
  if (!sh) { sh = ss.insertSheet(name); sh.getRange(1, 1, 1, h.length).setValues([h]).setFontWeight('bold').setBackground('#e8edf5'); sh.setFrozenRows(1); }   // new tab (e.g. Requests) without running setup again
  if (sh.getLastColumn() < h.length) sh.getRange(1, 1, 1, h.length).setValues([h]).setFontWeight('bold').setBackground('#e8edf5'); // new columns (e.g. ScanLog.user)
  const vals = objs.map(o => h.map(k => o[k] === undefined || o[k] === null ? '' : String(o[k])));
  sh.getRange(sh.getLastRow() + 1, 1, vals.length, h.length).setNumberFormat('@').setValues(vals);
}

const key_ = r => [String(r.po).trim(), +r.line || 0, String(r.item || r.desc || '').trim().toLowerCase()].join('|');

function out_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }

function meta_() {
  const p = PropertiesService.getScriptProperties();
  return { itemsAt: p.getProperty('itemsAt') || '', itemsFile: p.getProperty('itemsFile') || '', itemsCount: +(p.getProperty('itemsCount') || 0) };
}

/* ---------- Requester QR page (form.html) ----------
 * No login: the QR carries a key kept in Script properties ("rqPubKey", made by a supervisor, can be renewed).
 * It only gets item code / description / unit, open jobs and the status of its own request numbers. Never On Hand, cost or names. */
/* Department list for the request form (SL8 departments, Obsolete left out). Supervisors edit it in the page; kept in Script properties. */
const DEPTS_DEFAULT_ = ['AFTER SALE & SERVICE', 'MATERIAL & PLANNING/PURCHASING/STORE', 'PRODUCTION', 'QUALITY ASSURANCE', 'SERVICE REPAIR DEPT SRI'];
const deptName_ = v => clean_(v).replace(/^\d{3,5}\s+/, '').toUpperCase();   // "2300 MATERIAL ..." and "MATERIAL ..." are the same department
function deptList_() {
  let v = null; try { v = JSON.parse(PropertiesService.getScriptProperties().getProperty('rqDepts') || 'null'); } catch (x) {}
  if (!Array.isArray(v) || !v.length) v = DEPTS_DEFAULT_;
  return v.map(deptName_).filter(Boolean).filter((x, i, a) => a.indexOf(x) === i).sort();
}
// 14-Dec: Section (แผนก) list the requester must pick from = the store's list (rqDepts); Department (ฝ่าย, e.g. P1 P2 P3) is typed
function secList_(reqs) {
  let v = null; try { v = JSON.parse(PropertiesService.getScriptProperties().getProperty('rqSecs') || 'null'); } catch (x) {}
  if (!Array.isArray(v) || !v.length) return deptList_();   // แผนก = the store's list in the Sheet (PART SELL ...), never names from old requests
  return v.map(x => clean_(x).replace(/\s+/g, ' ')).filter(Boolean).filter((x, i, a) => a.indexOf(x) === i).sort();
}
function secSet_() { try { const v = JSON.parse(PropertiesService.getScriptProperties().getProperty('rqSecs') || 'null'); return Array.isArray(v) && v.length > 0; } catch (x) { return false; } }
function pubOk_(key) { const k = PropertiesService.getScriptProperties().getProperty('rqPubKey'); return !!k && clean_(key) === k; }
function pub_(q) {
  if (!pubOk_(q.key)) return { ok: false, error: 'key', msg: 'QR นี้ใช้ไม่ได้แล้ว ติดต่อสโตร์เพื่อขอ QR ใหม่' };
  if (q.sigs) return { ok: true, sigs: sigs_(q.sigs, deptName_(q.dept)) };   // signatures, only of that department
  const p = PropertiesService.getScriptProperties(), iv = p.getProperty('itemsAt') || '', ss = SpreadsheetApp.getActive();
  let items = null;
  if (q.iv !== iv || !iv) {
    const sh = ss.getSheetByName('Items'), n = sh ? sh.getLastRow() - 1 : 0;
    items = n > 0 ? sh.getRange(2, 1, n, 3).getDisplayValues().filter(r => r[0]) : [];
  }
  const jobs = rows_('Jobs').filter(r => jobOpen_(r.status)).map(r => [clean_(r.job).toUpperCase(), clean_(r.sfx), clean_(r.desc || r.item)]);
  const reqs = rows_('Requests'), nos = clean_(q.nos).split(',').map(clean_).filter(Boolean).slice(0, 20);
  const st = nos.map(no => { const r = reqs.find(x => x.no === no); return [no, r ? r.status : '']; });
  const uniq = k => reqs.map(r => clean_(r[k])).filter(Boolean).filter((v, i, a) => a.indexOf(v) === i).slice(-60);
  // Requests of the department picked on the form (open ones + last 60 days), newest first
  const dq = deptName_(q.dept), cut = Date.now() - 60 * 864e5;
  const mine = dq ? reqs.filter(r => deptName_(r.dept) === dq && (r.status === 'new' || r.status === 'printed' || Date.parse(r.createdAt) > cut)).reverse().slice(0, q.full ? 300 : 60) : [];
  const lns = r => { try { return JSON.parse(r.lines || '[]'); } catch (x) { return []; } };
  const deptReqs = dq ? mine.map(r => [r.no, clean_(r.date), clean_(r.name), clean_(r.job), lns(r).length, r.status, clean_(r.section)]) : null;
  // Department head page (dept.html): whole requests of that department, enough to print the paper form
  const deptFull = dq && q.full ? mine.map(r => ({ no: r.no, status: r.status, createdAt: r.createdAt, createdBy: clean_(r.createdBy), date: clean_(r.date), name: clean_(r.name), section: clean_(r.section),
    dept: clean_(r.dept), job: clean_(r.job), note: clean_(r.note), lines: lns(r), jobChk: clean_(r.jobChk), printedAt: clean_(r.printedAt), printedBy: clean_(r.printedBy), keyedAt: clean_(r.keyedAt),
    apvName: clean_(r.apvName), apvAt: clean_(r.apvAt), apvSig: r.apvSig ? '1' : '' })) : null;
  return { ok: true, iv: iv, items: items, jobs: jobs, hasJobs: rows_('Jobs').length > 0, st: st, secs: uniq('section'), depts: uniq('dept'), deptList: deptList_(), secList: secList_(reqs), deptReqs: deptReqs, deptFull: deptFull };
}
// Signature images by request number (dept = only that department's; '' = any, for the store)
function sigs_(nos, dept) {
  const want = clean_(nos).split(',').map(clean_).filter(Boolean).slice(0, 60), o = {};
  rows_('Requests').forEach(r => { if (r.apvSig && want.indexOf(r.no) >= 0 && (!dept || deptName_(r.dept) === dept)) o[r.no] = r.apvSig; });
  return o;
}
function reqAdd_(q, who, now) {
  // Each line has its own Job: lines = [[item, desc, uom, qty, remark, job, jobChk], ...]; the request's "job" column lists the jobs used
  const s = v => clean_(v).slice(0, 120), fb = s(q.job).toUpperCase();
  const lines = (q.lines || []).map(l => [s(l[0]), s(l[1]), s(l[2]), +l[3] || 0, s(l[4]), s(l[5] || fb).toUpperCase(), ''])
    .filter(l => l[0] && l[3] > 0).slice(0, 60);
  if (!lines.length || !s(q.name) || lines.some(l => !l[5])) return { ok: false, error: 'bad', msg: 'ข้อมูลไม่ครบ (ชื่อผู้เบิก, รายการ, Job ทุกรายการ)' };
  // Job check against the SL8 Job Orders list (when one was imported): open = ok, closed = refused, not listed = only with the requester's confirmation
  const jl = rows_('Jobs'), okList = (Array.isArray(q.jobOk) ? q.jobOk : []).map(v => clean_(v).toUpperCase());
  const jobs = lines.map(l => l[5]).filter((v, i, a) => a.indexOf(v) === i);
  let jobChk = '';
  if (jl.length) {
    const chk = {};
    for (const job of jobs) {
      const m = jl.filter(r => clean_(r.job).toUpperCase() === job);
      if (m.some(r => jobOpen_(r.status))) chk[job] = 'ok';
      else if (m.length) return { ok: false, error: 'jobclosed', msg: 'Job ' + job + ' สถานะ ' + m[0].status + ' (ไม่ได้เปิดอยู่) เบิกเข้าไม่ได้' };
      else if (q.jobOk !== true && okList.indexOf(job) < 0) return { ok: false, error: 'jobunknown', msg: 'ไม่พบ Job ' + job + ' ในรายการ Job เปิด' };
      else chk[job] = 'unlisted';
    }
    lines.forEach(l => { l[6] = chk[l[5]]; });
    jobChk = jobs.some(j => chk[j] === 'unlisted') ? 'unlisted' : 'ok';
  }
  const no = reqNo_();
  append_('Requests', [{ no: no, status: 'new', createdAt: now, createdBy: who, date: s(q.date), name: s(q.name), section: s(q.section), dept: s(q.dept),
    job: jobs.join(', '), note: s(q.note), lines: JSON.stringify(lines), jobChk: jobChk }]);
  return { ok: true, no: no, createdAt: now, jobChk: jobChk, job: jobs.join(', '), lines: lines };
}

function doGet(e) {
  const q = (e && e.parameter) || {};
  if (q.ping) return out_({ ok: true, login: users_().length > 0 });
  if (q.pub) return out_(pub_(q));
  const g = gate_(q.k);
  if (g.deny) return out_(g.deny);
  if (q.sreq) return out_(srGet_(q, g.who));   // แจ้งขอ (see the end of this file)
  const who = g.who ? { user: g.who.user, role: g.who.role } : { user: '', role: '' };
  if (q.items) {
    const sh = SpreadsheetApp.getActive().getSheetByName('Items');
    const n = sh ? sh.getLastRow() - 1 : 0;
    const v = n > 0 ? sh.getRange(2, 1, n, 5).getValues() : [];
    return out_(Object.assign({ ok: true, items: v }, meta_(), who));
  }
  // Locations are big (13k+ rows): send them as [item, location] pairs, and only when they changed (lh = hash the page already has)
  const locs = rows_('Locations').filter(r => r.item && r.location).map(r => [String(r.item).trim(), String(r.location).trim()]);
  const lh = Utilities.base64Encode(Utilities.computeDigest(Utilities.DigestAlgorithm.MD5, JSON.stringify(locs), Utilities.Charset.UTF_8));
  const same = q.lh === lh;
  // Slotting (A/B/C by pick frequency): sent only when it changed since the page's copy (sh)
  const p = PropertiesService.getScriptProperties(), sh = p.getProperty('slotAt') || '';
  const slot = sh && q.sh !== sh ? {
    rows: rows_('Slotting').map(r => TABS.Slotting.map(k => r[k])),
    pairs: rows_('SlotPairs').map(r => [r.a, r.b, +r.n || 0]),
    src: p.getProperty('slotSrc') || '', at: sh,
    months: JSON.parse(p.getProperty('slotMonths') || '[]'), mt: JSON.parse(p.getProperty('slotMt') || '[]') } : null;
  // Requests: open ones + anything from the last 60 days
  const cut = Date.now() - 60 * 864e5;
  if (q.sigs) return out_({ ok: true, sigs: sigs_(q.sigs, '') });
  // the signature images stay out of the 15-second sync (only a flag); the page asks for them when it prints
  const reqs = rows_('Requests').filter(r => r.status === 'new' || r.status === 'printed' || Date.parse(r.createdAt) > cut)
    .map(r => r.apvSig ? Object.assign({}, r, { apvSig: '1' }) : r);
  // Jobs: sent only when the list changed since the page's copy (jh)
  const ja = p.getProperty('jobsAt') || '';
  const jobs = ja && q.jh !== ja ? { rows: rows_('Jobs').map(r => TABS.Jobs.map(k => r[k])), at: ja, file: p.getProperty('jobsFile') || '' } : null;
  return out_(Object.assign({ ok: true, plan: rows_('Plan'), scans: rows_('ScanLog'), locs: same ? null : locs, lh: lh, slot: slot, sh: sh, reqs: reqs, jobs: jobs, deptList: deptList_(), secList: secList_(), secSet: secSet_(), at: new Date().toISOString() }, meta_(), who));
}

function doPost(e) {
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const b = JSON.parse(e.postData.contents || '{}');
    const now = new Date().toISOString();
    if (b.action === 'pubReq') {
      // Request sent from the requester QR page (form.html): no login, the QR key is the pass
      if (!pubOk_(b.key)) return out_({ ok: false, error: 'key', msg: 'QR นี้ใช้ไม่ได้แล้ว ติดต่อสโตร์เพื่อขอ QR ใหม่' });
      const p = PropertiesService.getScriptProperties(), m = Math.floor(Date.now() / 60000);
      let rt; try { rt = JSON.parse(p.getProperty('pubRate') || '{}'); } catch (x) { rt = {}; }
      rt = rt.m === m ? { m: m, n: (+rt.n || 0) + 1 } : { m: m, n: 1 };
      p.setProperty('pubRate', JSON.stringify(rt));
      if (rt.n > 30) return out_({ ok: false, error: 'busy', msg: 'มีคนส่งพร้อมกันเยอะ รอ 1 นาทีแล้วลองใหม่' });
      return out_(reqAdd_(b.req || {}, clean_(b.from) === 'dept' ? 'ฝ่าย' : 'QR', now));
    }
    if (b.action === 'pubSign') {
      // Department head signed a request on the phone (dept.html): name + drawn signature, shown on the printed form
      if (!pubOk_(b.key)) return out_({ ok: false, error: 'key', msg: 'ลิงก์นี้ใช้ไม่ได้แล้ว ติดต่อสโตร์' });
      const dq = deptName_(b.dept), no = clean_(b.no), name = clean_(b.name).slice(0, 60), sig = String(b.sig || '');
      if (!name) return out_({ ok: false, error: 'bad', msg: 'ใส่ชื่อผู้อนุมัติ' });
      if (!/^data:image\/png;base64,[A-Za-z0-9+\/=]+$/.test(sig) || sig.length > 48000) return out_({ ok: false, error: 'bad', msg: 'ลายเซ็นไม่ถูกต้อง ลองเซ็นใหม่' });
      const sh = SpreadsheetApp.getActive().getSheetByName('Requests'), h = TABS.Requests;
      if (!sh || sh.getLastRow() < 2) return out_({ ok: false, error: 'notfound', msg: 'ไม่พบใบเบิก ' + no });
      if (sh.getLastColumn() < h.length) sh.getRange(1, 1, 1, h.length).setValues([h]).setFontWeight('bold').setBackground('#e8edf5');
      const v = sh.getRange(2, 1, sh.getLastRow() - 1, h.length).getDisplayValues(), c = k => h.indexOf(k), i = v.findIndex(r => r[c('no')] === no);
      if (i < 0 || deptName_(v[i][c('dept')]) !== dq) return out_({ ok: false, error: 'notfound', msg: 'ไม่พบใบเบิก ' + no + ' ของฝ่ายนี้' });
      const st = v[i][c('status')];
      if (st === 'cancelled' || st === 'keyed') return out_({ ok: false, error: 'final', msg: 'ใบนี้' + (st === 'keyed' ? 'คีย์ SL8 แล้ว' : 'ถูกยกเลิก') + ' เซ็นไม่ได้' });
      if (v[i][c('apvSig')]) return out_({ ok: false, error: 'signed', msg: 'ใบนี้เซ็นอนุมัติแล้ว โดย ' + v[i][c('apvName')] });
      sh.getRange(i + 2, c('apvName') + 1, 1, 3).setNumberFormat('@').setValues([[name, now, sig]]);
      return out_({ ok: true, no: no, apvName: name, apvAt: now });
    }
    if (b.action === 'pubPrint') {
      // Department head printed forms on dept.html: new -> printed, only for requests of that department
      if (!pubOk_(b.key)) return out_({ ok: false, error: 'key', msg: 'ลิงก์นี้ใช้ไม่ได้แล้ว ติดต่อสโตร์' });
      const dq = deptName_(b.dept), nos = (b.nos || []).map(clean_).slice(0, 50);
      const sh = SpreadsheetApp.getActive().getSheetByName('Requests'), h = TABS.Requests;
      if (!dq || !sh || sh.getLastRow() < 2) return out_({ ok: true, printed: [] });
      const v = sh.getRange(2, 1, sh.getLastRow() - 1, h.length).getDisplayValues(), c = k => h.indexOf(k), done = [];
      v.forEach((r, i) => {
        if (nos.indexOf(r[c('no')]) < 0 || r[c('status')] !== 'new' || deptName_(r[c('dept')]) !== dq) return;
        sh.getRange(i + 2, c('status') + 1).setValue('printed');
        sh.getRange(i + 2, c('printedAt') + 1, 1, 2).setNumberFormat('@').setValues([[now, 'ฝ่าย ' + dq]]);
        done.push(r[c('no')]);
      });
      return out_({ ok: true, printed: done, at: now });
    }
    if (b.action === 'login') return out_(login_(b));
    if (b.action === 'logout') { if (clean_(b.k)) PropertiesService.getScriptProperties().deleteProperty('tok_' + clean_(b.k)); return out_({ ok: true }); }
    const g = gate_(b.k);
    if (g.deny) return out_(g.deny);
    if (/^sr[A-Z]/.test(b.action || '')) return out_(srPost_(b, g.who));   // แจ้งขอ (see the end of this file)
    const who = g.who ? g.who.user : '';
    // Imports that replace a whole tab are for supervisors only (once login is on)
    if ((b.action === 'items' || b.action === 'locs' || b.action === 'locsUp' || b.action === 'slot' || b.action === 'jobs' || b.action === 'depts' || b.action === 'secs') && g.who && g.who.role !== 'supervisor') return out_({ ok: false, error: 'role', msg: 'เฉพาะบัญชี Admin เท่านั้น' });
    if (b.action === 'addPlan') {
      const have = new Set(rows_('Plan').map(key_));
      const add = (b.rows || []).filter(r => { const k = key_(r); if (have.has(k)) return false; have.add(k); return true; })
        .map(r => Object.assign({}, r, { addedAt: now }));
      append_('Plan', add);
      return out_({ ok: true, added: add.length });
    }
    if (b.action === 'updPlan') {
      // 14-Dec: the daily file moved a line to a new date or changed its qty. Edit those cells only; no row is added or removed
      const sh = SpreadsheetApp.getActive().getSheetByName('Plan');
      if (!sh || sh.getLastRow() < 2) return out_({ ok: true, updated: 0 });
      const v = sh.getRange(1, 1, sh.getLastRow(), sh.getLastColumn()).getDisplayValues(), h = v[0], at = {};
      for (let i = 1; i < v.length; i++) { const o = {}; h.forEach((k, j) => o[k] = v[i][j]); const k = key_(o); if (!(k in at)) at[k] = i + 1; }
      let n = 0;
      (b.rows || []).forEach(r => {
        const row = at[key_(r)]; if (!row) return;
        const vals = v[row - 1].slice();   // the whole row as it is now; only these 4 cells change
        ['promise', 'due', 'ordered', 'remark'].forEach(f => { const c = h.indexOf(f); if (c < 0 || r[f] == null || r[f] === '') return; vals[c] = r[f]; });
        sh.getRange(row, 1, 1, vals.length).setValues([vals]); v[row - 1] = vals;
        n++;
      });
      return out_({ ok: true, updated: n });
    }
    if (/^po[A-Z]/.test(b.action || '')) return out_(poPost_(b, g.who, now));   // 22-Dec Purchasing (see poPost_)
    if (b.action === 'scan') {
      const ids = new Set(rows_('ScanLog').map(r => r.id));
      const add = (b.rows || []).filter(r => r.id && !ids.has(r.id)).map(r => Object.assign({}, r, { savedAt: now, user: who || r.user || '' }));
      append_('ScanLog', add);
      return out_({ ok: true, added: add.length });
    }
    if (b.action === 'items') {
      // Replace the whole SL8 item list (Item, Description, Unit, On Hand, Ordered)
      const ss = SpreadsheetApp.getActive();
      let sh = ss.getSheetByName('Items');
      if (!sh) { sh = ss.insertSheet('Items'); }
      sh.clearContents();
      const h = TABS.Items, rows = b.rows || [];
      sh.getRange(1, 1, 1, h.length).setValues([h]).setFontWeight('bold').setBackground('#e8edf5');
      sh.setFrozenRows(1);
      if (rows.length) {
        sh.getRange(2, 1, rows.length, 3).setNumberFormat('@');
        sh.getRange(2, 1, rows.length, h.length).setValues(rows.map(r => [String(r[0]), String(r[1] || ''), String(r[2] || ''), +r[3] || 0, +r[4] || 0]));
      }
      const p = PropertiesService.getScriptProperties();
      p.setProperties({ itemsAt: now, itemsFile: String(b.file || ''), itemsCount: String(rows.length) });
      return out_({ ok: true, count: rows.length, itemsAt: now });
    }
    if (b.action === 'locs' || b.action === 'locsUp') {
      // see locsWrite_ ('locs' = pages that are still open on the old version)
      return out_(locsWrite_(b.rows, b.file, now));
    }
    if (b.action === 'slot') {
      // Replace Slotting + SlotPairs (computed in the page from a SyteLine transaction export; no cost data)
      const ss = SpreadsheetApp.getActive();
      const put = (name, rows) => {
        const sh = ss.getSheetByName(name) || ss.insertSheet(name), h = TABS[name];
        sh.clearContents();
        sh.getRange(1, 1, 1, h.length).setValues([h]).setFontWeight('bold').setBackground('#e8edf5');
        sh.setFrozenRows(1);
        if (rows.length) sh.getRange(2, 1, rows.length, h.length).setNumberFormat('@').setValues(rows.map(r => h.map((k, i) => String(r[i] === undefined || r[i] === null ? '' : r[i]))));
      };
      put('Slotting', b.rows || []);
      put('SlotPairs', b.pairs || []);
      PropertiesService.getScriptProperties().setProperties({ slotAt: now, slotSrc: String(b.src || ''),
        slotMonths: JSON.stringify(b.months || []), slotMt: JSON.stringify(b.mt || []) });   // months used for the forecast + picks per month
      return out_({ ok: true, count: (b.rows || []).length, at: now });
    }
    if (b.action === 'reqAdd') return out_(reqAdd_(b.req || {}, who, now));
    if (b.action === 'secs') {
      // Section list on the request form (one per line). The requester must pick one of these
      const list = (b.list || []).map(v => clean_(v).replace(/\s+/g, ' ').slice(0, 80)).filter(Boolean).filter((v, i, a) => a.indexOf(v) === i).slice(0, 150);
      if (!list.length) return out_({ ok: false, error: 'bad', msg: 'ต้องมีอย่างน้อย 1 แผนก' });
      PropertiesService.getScriptProperties().setProperty('rqSecs', JSON.stringify(list));
      return out_({ ok: true, secList: secList_() });
    }
    if (b.action === 'depts') {
      // Department list shown on the request form (one per line, e.g. "2300 MATERIAL & PLANNING/PURCHASING/STORE")
      const list = (b.list || []).map(v => deptName_(v).slice(0, 80)).filter(Boolean).filter((v, i, a) => a.indexOf(v) === i).slice(0, 100);
      if (!list.length) return out_({ ok: false, error: 'bad', msg: 'ต้องมีอย่างน้อย 1 แผนก' });
      PropertiesService.getScriptProperties().setProperty('rqDepts', JSON.stringify(list));
      return out_({ ok: true, deptList: list });
    }
    if (b.action === 'pubKey') {
      // The key inside the requester QR (form.html#k=...). renew = old QR codes stop working.
      if (g.who && g.who.role !== 'supervisor') return out_({ ok: false, error: 'role', msg: 'เฉพาะบัญชี Admin เท่านั้น' });
      const p = PropertiesService.getScriptProperties();
      let k = p.getProperty('rqPubKey');
      if (!k || b.renew) { k = Utilities.getUuid().replace(/-/g, '').slice(0, 16); p.setProperty('rqPubKey', k); }
      return out_({ ok: true, key: k });
    }
    if (b.action === 'jobs') {
      // Replace the Jobs tab with the SL8 Job Orders export: [job, suffix, status, item, description, job date, end date]
      const ss = SpreadsheetApp.getActive(), h = TABS.Jobs, rows = (b.rows || []).slice(0, 20000);
      const sh = ss.getSheetByName('Jobs') || ss.insertSheet('Jobs');
      sh.clearContents();
      sh.getRange(1, 1, 1, h.length).setValues([h]).setFontWeight('bold').setBackground('#e8edf5');
      sh.setFrozenRows(1);
      if (rows.length) sh.getRange(2, 1, rows.length, h.length).setNumberFormat('@')
        .setValues(rows.map(r => h.map((k, i) => clean_(r[i]).slice(0, 120))));
      PropertiesService.getScriptProperties().setProperties({ jobsAt: now, jobsFile: clean_(b.file).slice(0, 120) });
      return out_({ ok: true, count: rows.length, at: now });
    }
    if (b.action === 'reqSet') {
      // Change the status of one request: printed / keyed / cancelled (a keyed request is final)
      const st = clean_(b.status), no = clean_(b.no);
      if (REQ_STATUS.indexOf(st) < 1) return out_({ ok: false, error: 'bad status' });
      const sh = SpreadsheetApp.getActive().getSheetByName('Requests'), h = TABS.Requests;
      if (!sh || sh.getLastRow() < 2) return out_({ ok: false, error: 'notfound', msg: 'ไม่พบใบเบิก ' + no });
      const ids = sh.getRange(2, 1, sh.getLastRow() - 1, 2).getDisplayValues(), i = ids.findIndex(r => r[0] === no);
      if (i < 0) return out_({ ok: false, error: 'notfound', msg: 'ไม่พบใบเบิก ' + no });
      const cur = ids[i][1], row = i + 2, col = k => h.indexOf(k) + 1;
      if (cur === 'keyed' && st !== 'keyed') return out_({ ok: false, error: 'final', msg: 'ใบนี้คีย์ SL8 แล้ว แก้สถานะไม่ได้' });
      if (st === 'printed' && cur !== 'new') return out_({ ok: true, no: no, status: cur });   // reprint: keep the status
      sh.getRange(row, col('status')).setValue(st);
      if (st === 'printed') sh.getRange(row, col('printedAt'), 1, 2).setNumberFormat('@').setValues([[now, who]]);
      if (st === 'keyed') sh.getRange(row, col('keyedAt'), 1, 2).setNumberFormat('@').setValues([[now, who]]);
      return out_({ ok: true, no: no, status: st, at: now });
    }
    if (b.action === 'delPlan') {
      // Remove whole POs from Plan. Removed rows are copied to the "Deleted" tab so they can be restored by hand.
      const pos = new Set((b.rows || []).map(r => String(r.po).trim()).filter(Boolean));
      const ss = SpreadsheetApp.getActive(), sh = ss.getSheetByName('Plan');
      const last = sh.getLastRow(), h = TABS.Plan;
      if (!pos.size || last < 2) return out_({ ok: true, deleted: 0 });
      const v = sh.getRange(2, 1, last - 1, h.length).getDisplayValues();
      const gone = v.filter(r => pos.has(String(r[0]).trim())), keep = v.filter(r => !pos.has(String(r[0]).trim()));
      if (gone.length) {
        let dl = ss.getSheetByName('Deleted');
        if (!dl) { dl = ss.insertSheet('Deleted'); dl.getRange(1, 1, 1, h.length + 1).setValues([h.concat('deletedAt')]).setFontWeight('bold').setBackground('#fdecea'); dl.setFrozenRows(1); }
        dl.getRange(dl.getLastRow() + 1, 1, gone.length, h.length + 1).setNumberFormat('@').setValues(gone.map(r => r.concat(now)));
        sh.getRange(2, 1, last - 1, h.length).clearContent();
        if (keep.length) sh.getRange(2, 1, keep.length, h.length).setNumberFormat('@').setValues(keep);
      }
      return out_({ ok: true, deleted: gone.length });
    }
    return out_({ ok: false, error: 'unknown action' });
  } catch (err) {
    return out_({ ok: false, error: String(err) });
  } finally {
    lock.releaseLock();
  }
}

/* Item locations (tab Locations). Add and update only: no row is ever removed, and a blank or "STOCK" never replaces a real location.
   The old location and the old note stay in the note column. rows = [[item, location]], file = where the change came from.
   Used by the Admin location import (locs / locsUp) and by an approved staff "แจ้งย้ายตำแหน่ง" (srSet moved). */
function locsWrite_(rows, file, now) {
  const ss = SpreadsheetApp.getActive(), h = TABS.Locations;
  let sh = ss.getSheetByName('Locations');
  if (!sh) { sh = ss.insertSheet('Locations'); sh.getRange(1, 1, 1, h.length).setValues([h]).setFontWeight('bold').setBackground('#e8edf5'); sh.setFrozenRows(1); }
  const n = Math.max(sh.getLastRow() - 1, 0), v = n ? sh.getRange(2, 1, n, h.length).getDisplayValues() : [];
  const s_ = x => String(x === undefined || x === null ? '' : x).trim(), real = x => x !== '' && !/^stock$/i.test(x);
  const at = new Map();   // item -> the row the page uses (the last one that has a location)
  v.forEach((r, i) => { const k = s_(r[0]).toLowerCase(); if (!k) return; const c = at.get(k); if (c === undefined || s_(r[1]) || !s_(v[c][1])) at.set(k, i); });
  const add = [], ch = [], seen = new Set(); let same = 0, kept = 0;
  (rows || []).forEach(r => {
    const it = s_(r[0]), loc = s_(r[1]), k = it.toLowerCase(); if (!it || seen.has(k)) return; seen.add(k);
    const i = at.get(k);
    if (i === undefined) { add.push([it, loc, s_(file), now]); return; }
    const cur = s_(v[i][1]);
    if (cur.toUpperCase() === loc.toUpperCase()) { same++; return; }
    if (!loc || (real(cur) && !real(loc))) { kept++; return; }
    v[i] = [v[i][0], loc, [s_(file), cur ? 'เดิม: ' + cur : '', s_(v[i][2])].filter(x => x).join(' / ').slice(0, 500), now]; ch.push(i);
  });
  ch.sort((x, y) => x - y);
  let runs = []; ch.forEach(i => { const l = runs[runs.length - 1]; if (l && i === l[1] + 1) l[1] = i; else runs.push([i, i]); });
  if (runs.length > 200) runs = [[ch[0], ch[ch.length - 1]]];   // many scattered changes: write one block
  runs.forEach(([x, y]) => sh.getRange(x + 2, 1, y - x + 1, h.length).setNumberFormat('@').setValues(v.slice(x, y + 1)));
  if (add.length) {
    const need = n + 1 + add.length - sh.getMaxRows(); if (need > 0) sh.insertRowsAfter(sh.getMaxRows(), need);
    sh.getRange(n + 2, 1, add.length, h.length).setNumberFormat('@').setValues(add);
  }
  return { ok: true, count: add.length + ch.length, added: add.length, updated: ch.length, same: same, kept: kept };
}

/* ================= แจ้งขอ (staff report items running low / out, with the real count) =================
 * Tabs StockReq and Consumables are created on first use. Rows are never deleted: a status change edits
 * its row and adds a line to the "log" column. No prices or costs are stored here. */
const SR_TABS = {
  StockReq:    ['id','time','cat','item','desc','uom','kind','qty','sl8','ordered','sl8At','diff','note','user','device','status','pr','updAt','updBy','log','want','urg','why','newLoc','oldLoc','job','res','ask','askBy','askAt','ans','ansQty','ansLoc','ansBy','ansAt','src','cause','fix'],   // src = where Planning heard of it (line / staff / sl8, blank = staff form), cause = สาเหตุ, fix = การแก้ไข when closed;   // job = Job waiting for the part, res = how Admin handled it; ask* = Planning asks Store to check, ans* = Store's reply; want = qty staff ask to order, urg = urgent or blank, why = reason when a PR/PO is already open; kind "move" = แจ้งย้ายตำแหน่ง from oldLoc to newLoc
  Consumables: ['item','desc','uom','cat','active','vendor','lt','sslt','moq','use','months','impAt'],
  PRLines:     ['key','pr','line','date','item','qty','uom','status','po','due','impAt','done'],
  // PR the Store marks by hand on the Consumables page (ปุ่ม "เปิด PR แล้ว"), followed until the goods arrive.
  // status open -> ordered (SL8 Ordered > 0) -> recv (button, or SL8 Ordered back to 0 with more On Hand), or cancel.
  // due0 = the first due date, due = the latest (moved with a reason); oh0 = SL8 On Hand when the PR was marked.
  PRTrack:     ['id','item','desc','uom','pr','qty','due','due0','note','status','openAt','openBy','ordAt','arrAt','arrQty','arrBy','oh0','reqId','updAt','updBy','log']
};
const PT_KEEP_DAYS = 60;                                           // closed PR tracks older than this are not sent to the page
const PR_DAYS = 30;                                                // a PR line older than this is not shown any more
const SR_STATUS = ['new','ack','pr','ordered','recv','cancel','moved','done','closed'];   // recv, cancel, moved and closed = closed (moved = a location move the Admin approved; done -> closed = production parts)
const SR_KINDS = ['low','out','move','diff','lost','dmg','oth'];   // ใกล้หมด, หมด, ย้ายตำแหน่ง, ยอดไม่ตรง, หาไม่เจอ / ผิดที่, ชำรุด, อื่นๆ
const SR_KTH = { low: 'ใกล้หมด', out: 'หมด', diff: 'ยอดไม่ตรง', lost: 'หาไม่เจอ', dmg: 'ชำรุด', move: 'ย้ายตำแหน่ง', oth: 'ปัญหาอื่น' };
/* Planning (or Admin) may add reports without a count and ask Store to check; Store (or Admin, or a staff login) replies */
const srAsker_ = who => !who || who.role === 'supervisor' || who.role === 'planning';
const srAnswerer_ = who => !who || who.role !== 'planning';
/* who may change a report: its own side, or Planning for any report Planning added itself (src set) */
const srCanR_ = (who, r) => srCan_(who, r.cat) || (!!who && who.role === 'planning' && !!srStr_(r.src));
const SR_SRC = { line: 'ไลน์ผลิตขาดของ', staff: 'พนักงานแจ้ง', sl8: 'เทียบรายงาน SL8' };
const SR_KEEP_DAYS = 60;                                           // closed requests older than this are not sent to the page

function srSheet_(name) {
  const ss = SpreadsheetApp.getActive(), h = SR_TABS[name];
  let sh = ss.getSheetByName(name);
  const isNew = !sh;
  if (isNew) sh = ss.insertSheet(name);
  if (sh.getMaxColumns() < h.length) sh.insertColumnsAfter(sh.getMaxColumns(), h.length - sh.getMaxColumns());   // a new tab has 26 columns, StockReq needs more
  if (isNew) {
    sh.getRange(1, 1, 1, h.length).setValues([h]).setFontWeight('bold').setBackground('#e8edf5');
    sh.setFrozenRows(1);
    sh.getRange('A:A').setNumberFormat('@');
  } else if (sh.getLastColumn() < h.length) {
    sh.getRange(1, 1, 1, h.length).setValues([h]).setFontWeight('bold').setBackground('#e8edf5');
  }
  return sh;
}
function srRows_(name) {
  const sh = srSheet_(name), n = sh.getLastRow() - 1, h = SR_TABS[name];
  if (n < 1) return [];
  return sh.getRange(2, 1, n, h.length).getDisplayValues().map((r, i) => {
    const o = { _row: i + 2 }; h.forEach((k, j) => o[k] = r[j]); return o;
  });
}
const srStr_ = v => String(v === undefined || v === null ? '' : v).trim();
const srNum_ = v => { const s = srStr_(v).replace(/,/g, ''); return s === '' || isNaN(+s) ? '' : +s; };
const srSup_ = who => !who || who.role === 'supervisor';           // no login set up yet = open mode
/* who handles a report: an item on the Consumables list (cat consum) = Store, any other item (cat part) = Planning */
const srSide_ = cat => srStr_(cat).toLowerCase() === 'part' ? 'plan' : 'store';
const srCan_ = (who, cat) => srSup_(who) || (who.role === 'store' && srSide_(cat) === 'store') || (who.role === 'planning' && srSide_(cat) === 'plan');
const SR_TH = { new: 'แจ้งใหม่', ack: 'รับทราบ', pr: 'เปิด PR แล้ว', ordered: 'สั่งแล้ว', recv: 'ของมาแล้ว', cancel: 'ยกเลิก', moved: 'ย้ายตำแหน่งแล้ว', done: 'จัดการแล้ว', closed: 'ปิดเรื่อง' };
const srStamp_ = () => Utilities.formatDate(new Date(), 'Asia/Bangkok', 'yyyy-MM-dd HH:mm');   // log lines in Thai time
const srOpen_ = r => r.status !== 'recv' && r.status !== 'cancel' && r.status !== 'moved' && r.status !== 'closed';

function srItemsHash_(items) {
  return Utilities.base64Encode(Utilities.computeDigest(Utilities.DigestAlgorithm.MD5, JSON.stringify(items), Utilities.Charset.UTF_8));
}
function srItemList_() {
  return srRows_('Consumables')
    .filter(r => r.item && !/^(false|0|no|n|ไม่|ปิด)$/i.test(r.active))
    .map(r => [r.item, r.desc, r.uom, (r.cat || 'consum').toLowerCase(), r.vendor || '', r.lt || '', r.sslt || '', r.moq || '', r.use || '', r.months || '', r.impAt || '']);
}

/* GET ?sreq=1[&ih=<hash>] : requests (open + closed in the last 60 days) and the item list (only when it changed) */
function srGet_(q, who) {
  const cut = Date.now() - SR_KEEP_DAYS * 864e5;
  const reqs = srRows_('StockReq')
    .filter(r => r.id && (srOpen_(r) || !(Date.parse(r.updAt || r.time) < cut)))
    .map(r => { delete r._row; return r; });
  const items = srItemList_(), ih = srItemsHash_(items), p = PropertiesService.getScriptProperties();
  if ((p.getProperty('itemsAt') || '') !== (p.getProperty('prChk') || '') && p.getProperty('prAt')) srPrMark_();
  if ((p.getProperty('itemsAt') || '') !== (p.getProperty('ptChk') || '')) srPtMark_();
  return { ok: true, sreq: 1, reqs: reqs, items: q.ih === ih ? null : items, ih: ih, prs: srPrList_(), pts: srPtList_(),
    prAt: p.getProperty('prAt') || '', prFile: p.getProperty('prFile') || '',
    sup: srSup_(who), user: who ? who.user : '', role: who ? who.role : '' };
}

/* SL8 stock from the Items tab (filled by Admin > ข้อมูล / นำเข้าไฟล์): { ITEM: [onhand, ordered] } */
function srSl8_(codes) {
  const out = {}, sh = SpreadsheetApp.getActive().getSheetByName('Items');
  if (!sh || sh.getLastRow() < 2 || !codes.length) return out;
  const want = new Set(codes.map(c => c.toUpperCase()));
  sh.getRange(2, 1, sh.getLastRow() - 1, 5).getValues().forEach(r => {
    const k = srStr_(r[0]).toUpperCase(); if (want.has(k)) out[k] = [+r[3] || 0, +r[4] || 0];
  });
  return out;
}
/* PR lines still waiting: not marked done, opened in the last 30 days, and a converted one only until its PO due date.
   [pr, date, item, qty, uom, status, po, due] */
function srPrList_() {
  const sh = SpreadsheetApp.getActive().getSheetByName('PRLines'); if (!sh) return [];
  const cut = Utilities.formatDate(new Date(Date.now() - PR_DAYS * 864e5), 'Asia/Bangkok', 'yyyy-MM-dd');
  const today = Utilities.formatDate(new Date(), 'Asia/Bangkok', 'yyyy-MM-dd');
  return srRows_('PRLines').filter(r => r.item && !r.done && r.date >= cut && (/^(requested|approved)$/i.test(r.status) ||
      (/^converted$/i.test(r.status) && !(r.due && r.due < today))))       // a PO past its due date has most likely arrived
    .map(r => [r.pr, r.date, r.item, r.qty, r.uom, r.status, r.po, r.due]);
}
/* A PR line is done once SL8 shows Ordered > 0 for its item (Items tab, the daily On Hand import).
   Done stays done, so the badge does not come back after the goods arrive and Ordered goes back to 0. */
function srPrMark_() {
  const p = PropertiesService.getScriptProperties(), sh = srSheet_('PRLines'), h = SR_TABS.PRLines, n = sh.getLastRow() - 1;
  p.setProperty('prChk', p.getProperty('itemsAt') || '');
  if (n < 1) return 0;
  const data = sh.getRange(2, 1, n, h.length).getDisplayValues(), ii = h.indexOf('item'), di = h.indexOf('done');
  const sl8 = srSl8_(data.filter(r => !r[di]).map(r => r[ii])), now = srStamp_(); let k = 0;
  data.forEach(r => { const s = sl8[srStr_(r[ii]).toUpperCase()]; if (!r[di] && s && s[1] > 0) { r[di] = now + ' Ordered ' + s[1]; k++; } });
  if (k) sh.getRange(2, 1, n, h.length).setNumberFormat('@').setValues(data);
  return k;
}
function srWrite_(sh, rowNo, o) {
  const h = SR_TABS.StockReq;
  sh.getRange(rowNo, 1, 1, h.length).setNumberFormat('@').setValues([h.map(k => srStr_(o[k]))]);
}

/* ---------- PR tracks (ปุ่ม "เปิด PR แล้ว" on the Consumables page) ---------- */
const ptOpen_ = r => r.status === 'open' || r.status === 'ordered';
function ptWrite_(sh, rowNo, o) {
  const h = SR_TABS.PRTrack;
  sh.getRange(rowNo, 1, 1, h.length).setNumberFormat('@').setValues([h.map(k => srStr_(o[k]))]);
}
/* open tracks + the ones closed in the last 60 days (for "ของมาแล้ว" and the KPI) */
function srPtList_() {
  if (!SpreadsheetApp.getActive().getSheetByName('PRTrack')) return [];
  const cut = Date.now() - PT_KEEP_DAYS * 864e5;
  return srRows_('PRTrack').filter(r => r.id && r.item && (ptOpen_(r) || !(Date.parse(r.updAt) < cut)))
    .map(r => { delete r._row; return r; });
}
/* the staff report of the same item follows the PR: เปิด PR แล้ว -> สั่งแล้ว -> ของมาแล้ว (never moves backwards) */
function ptReq_(item, st, line, user) {
  const sh = srSheet_('StockReq'), K = srStr_(item).toUpperCase(), order = ['new', 'ack', 'pr', 'ordered', 'recv'];
  const r = srRows_('StockReq').find(x => srStr_(x.item).toUpperCase() === K && srOpen_(x) && x.kind !== 'move' && srSide_(x.cat) === 'store');
  if (!r || order.indexOf(r.status) < 0 || order.indexOf(r.status) >= order.indexOf(st)) return r ? r.id : '';
  srWrite_(sh, r._row, Object.assign({}, r, { status: st, updAt: new Date().toISOString(), updBy: user,
    log: [r.log, srStamp_() + ' ' + user + ' → ' + (SR_TH[st] || st) + ' ' + line].filter(Boolean).join('\n') }));
  return r.id;
}
/* after a new SL8 On Hand import: Ordered > 0 = the PO is in SL8 (ordered); Ordered back to 0 with more On Hand than
   when the PR was marked = the goods arrived (recv). Runs once per import (property ptChk). */
function srPtMark_() {
  const p = PropertiesService.getScriptProperties(); p.setProperty('ptChk', p.getProperty('itemsAt') || '');
  if (!SpreadsheetApp.getActive().getSheetByName('PRTrack')) return 0;
  const sh = srSheet_('PRTrack'), rows = srRows_('PRTrack').filter(r => r.id && ptOpen_(r));
  if (!rows.length) return 0;
  const sl8 = srSl8_(rows.map(r => r.item)), now = new Date().toISOString(), day = now.slice(0, 10); let k = 0;
  rows.forEach(r => {
    const s = sl8[srStr_(r.item).toUpperCase()]; if (!s) return;
    let o = null;
    if (r.status === 'open' && s[1] > 0) {
      o = { status: 'ordered', ordAt: now, log: srStamp_() + ' SL8: Ordered ' + s[1] + ' → สั่งแล้ว' };
      ptReq_(r.item, 'ordered', 'PR ' + r.pr + ' (SL8 Ordered ' + s[1] + ')', 'SL8');
    } else if (r.status === 'ordered' && s[1] <= 0 && s[0] > (+r.oh0 || 0)) {
      o = { status: 'recv', arrAt: day, arrQty: s[0] - (+r.oh0 || 0), arrBy: 'SL8', log: srStamp_() + ' SL8: Ordered 0, On Hand ' + (+r.oh0 || 0) + ' → ' + s[0] + ' → ของมาแล้ว' };
      ptReq_(r.item, 'recv', 'PR ' + r.pr + ' ของเข้า SL8 แล้ว', 'SL8');
    }
    if (o) { ptWrite_(sh, r._row, Object.assign({}, r, o, { updAt: now, updBy: 'SL8', log: [r.log, o.log].filter(Boolean).join('\n') })); k++; }
  });
  return k;
}

function srPost_(b, who) {
  const now = new Date().toISOString(), user = who ? who.user : srStr_(b.user);

  /* srAdd: staff report (แจ้งปัญหาสต็อก). rows = [{id, item, kind: low|out|diff|lost|dmg|move, qty, note, device, want, urg, why, job, newLoc, oldLoc}]
     cat is decided here, not by the page: an item on the Consumables list = its cat (Store), any other item = 'part' (Planning).
     The same item already open = that report is updated (latest count, the more serious kind wins), so nobody gets two.
     A location move (kind "move", newLoc required) is kept apart from the other reports of the same item. */
  if (b.action === 'srAdd') {
    const sh = srSheet_('StockReq'), all = srRows_('StockReq'), ids = new Set(all.map(r => r.id));
    const items = {}; srItemList_().forEach(r => items[r[0].toUpperCase()] = r);
    const rows = (b.rows || []).filter(r => srStr_(r.id) && srStr_(r.item) && !ids.has(srStr_(r.id)));
    const sl8 = srSl8_(rows.map(r => srStr_(r.item)));
    const sl8At = PropertiesService.getScriptProperties().getProperty('itemsAt') || '';
    let added = 0, merged = 0; const bad = [];
    rows.forEach(r => {
      const code = srStr_(r.item), K = code.toUpperCase(), qty = srNum_(r.qty), kind = SR_KINDS.indexOf(r.kind) >= 0 ? r.kind : 'low';
      const mv = kind === 'move', newLoc = srStr_(r.newLoc).toUpperCase();
      const task = srStr_(r.ask), asking = !!task && !mv && srAsker_(who);     // (old) Planning asks Store to check it
      const src = SR_SRC[srStr_(r.src)] ? srStr_(r.src) : '', byPl = !!src && !mv && srAsker_(who);   // Planning records a problem itself, for the report
      const plF = byPl ? { src: src, cause: srStr_(r.cause) } : {};
      if ((qty === '' && !asking && !byPl) || qty < 0) { bad.push(code); return; }   // the count is required (Planning may leave it blank)
      if (mv && (!newLoc || /^stock$/i.test(newLoc))) { bad.push(code); return; }   // a move needs a real location
      const it = items[K] || [code, srStr_(r.desc), srStr_(r.uom), 'part'], s = sl8[K], job = srStr_(r.job).toUpperCase();
      const base = { qty: qty, kind: kind, sl8: s ? s[0] : '', ordered: s ? s[1] : '', sl8At: s ? sl8At : '', diff: s && qty !== '' ? qty - s[0] : '' };
      const askF = asking ? { ask: task, askBy: user, askAt: now, ans: '', ansQty: '', ansLoc: '', ansBy: '', ansAt: '' } : {};
      const askL = asking ? ' ส่งให้ Store ตรวจ: ' + task : '';
      const want = srNum_(r.want), urg = r.urg === 'urgent' ? 'urgent' : '', why = srStr_(r.why);
      const ask = (want !== '' && want > 0 ? ' ขอสั่ง ' + want : '') + (urg ? ' ด่วน' : '') + (job ? ' Job ' + job : '') + (why ? ' เหตุผล: ' + why : '');
      const RANK = { low: 1, oth: 2, diff: 2, dmg: 3, lost: 4, out: 5 };
      const open = all.find(x => x.item.toUpperCase() === K && srOpen_(x) && (x.kind === 'move') === mv);
      if (open && mv) {
        const o = Object.assign({}, open, base, { kind: 'move', newLoc: newLoc, note: [open.note, srStr_(r.note)].filter(Boolean).join(' / '), updAt: now, updBy: user,
          log: [open.log, srStamp_() + ' ' + user + ' แจ้งย้ายไป ' + newLoc + ' นับได้ ' + qty].filter(Boolean).join('\n') });
        srWrite_(sh, open._row, o); Object.assign(open, o); merged++;
      } else if (mv) {
        const o = Object.assign({ id: srStr_(r.id), time: now, cat: it[3], item: it[0], desc: it[1], uom: it[2],
          note: srStr_(r.note), user: user, device: srStr_(r.device), status: 'new', pr: '', updAt: now, updBy: user,
          newLoc: newLoc, oldLoc: srStr_(r.oldLoc),
          log: srStamp_() + ' ' + user + ' แจ้งย้ายจาก ' + (srStr_(r.oldLoc) || '-') + ' ไป ' + newLoc + ' นับได้ ' + qty }, base);
        srWrite_(sh, sh.getLastRow() + 1, o); all.push(Object.assign({ _row: sh.getLastRow() }, o)); ids.add(o.id); added++;
      } else if (open) {
        if (qty === '') { base.qty = open.qty; base.diff = open.diff; }          // Planning's ask keeps the last real count
        if (byPl && !plF.cause) delete plF.cause;                                 // keep the cause already set
        const o = Object.assign({}, open, base, askF, plF, {
          kind: (RANK[open.kind] || 1) >= RANK[kind] ? (open.kind || 'low') : kind,
          note: [open.note, srStr_(r.note)].filter(Boolean).join(' / '),
          want: want !== '' && want > 0 ? want : open.want,
          urg: open.urg === 'urgent' || urg ? 'urgent' : '',
          why: [open.why, why].filter(Boolean).join(' / '),
          job: job || open.job || '',
          updAt: now, updBy: user,
          log: [open.log, srStamp_() + ' ' + user + ' แจ้ง' + (SR_KTH[kind] || kind) + (qty === '' ? '' : ' นับได้ ' + qty) + ask + askL].filter(Boolean).join('\n')
        });
        srWrite_(sh, open._row, o); Object.assign(open, o); merged++;
      } else {
        const o = Object.assign({ id: srStr_(r.id), time: now, cat: it[3], item: it[0], desc: it[1], uom: it[2],
          note: srStr_(r.note), user: user, device: srStr_(r.device), status: 'new', pr: '', updAt: now, updBy: user,
          want: want !== '' && want > 0 ? want : '', urg: urg, why: why, job: job,
          log: srStamp_() + ' ' + user + ' แจ้ง' + (SR_KTH[kind] || kind) + (qty === '' ? '' : ' นับได้ ' + qty) + ask + askL + (byPl ? ' ที่มา: ' + SR_SRC[src] : '') }, base, askF, plF);
        srWrite_(sh, sh.getLastRow() + 1, o); all.push(Object.assign({ _row: sh.getLastRow() }, o)); ids.add(o.id); added++;
      }
    });
    return { ok: true, added: added, merged: merged, bad: bad };
  }

  /* srSet: Admin changes status (and PR number). { id, status, pr, res, cmt }
     Store (consumables): new -> ack -> pr -> ordered -> recv, or cancel. Planning (production parts): new -> ack -> done (res) -> closed.
     Supervisor may do both; store / planning only their own side (srCan_). res = how it was handled, cmt = a comment for the log.
     status "moved" approves a location move: the new location is written to the Locations tab (add / update only, see locsWrite_). */
  if (b.action === 'srSet') {
    if (who && ['supervisor', 'store', 'planning'].indexOf(who.role) < 0) return { ok: false, error: 'role', msg: 'เฉพาะบัญชี Admin / Store / Planning' };
    const st = srStr_(b.status);
    if (SR_STATUS.indexOf(st) < 0) return { ok: false, error: 'bad status' };
    const sh = srSheet_('StockReq'), r = srRows_('StockReq').find(x => x.id === srStr_(b.id));
    if (!r) return { ok: false, error: 'notfound', msg: 'ไม่พบรายการนี้ (อาจถูกแก้ในชีต)' };
    if (!srCanR_(who, r)) return { ok: false, error: 'role', msg: srSide_(r.cat) === 'plan' ? 'รายการพาร์ทผลิต ให้ Planning จัดการ' : 'รายการสิ้นเปลือง ให้ Store จัดการ' };
    if (st === 'done' && !srStr_(b.res)) return { ok: false, error: 'res', msg: 'เลือกผลการจัดการก่อน' };
    if (st === 'moved') {
      if (r.kind !== 'move' || !r.newLoc) return { ok: false, error: 'bad status', msg: 'รายการนี้ไม่ใช่การแจ้งย้ายตำแหน่ง' };
      if (!srOpen_(r)) return { ok: false, error: 'closed', msg: 'รายการนี้ปิดไปแล้ว' };
      locsWrite_([[r.item, r.newLoc]], 'แจ้งย้ายโดย ' + (r.user || '-') + ' อนุมัติโดย ' + (user || '-'), now);
    }
    const pr = b.pr === undefined ? r.pr : srStr_(b.pr), res = b.res === undefined ? r.res : srStr_(b.res), cmt = srStr_(b.cmt);
    const o = Object.assign({}, r, { status: st, pr: pr, res: res, updAt: now, updBy: user,
      log: [r.log, srStamp_() + ' ' + user + ' → ' + (SR_TH[st] || st) + (pr && pr !== r.pr ? ' PR ' + pr : '') + (res && res !== r.res ? ' ผล: ' + res : '') + (cmt ? ' หมายเหตุ: ' + cmt : '')].filter(Boolean).join('\n') });
    srWrite_(sh, r._row, o);
    return { ok: true };
  }

  /* srClose: Planning closes a report with the cause and what was done. { id, cause, fix, pr, note } (cause and fix required)
     srCause: set the cause of an open report. { id, cause } */
  if (b.action === 'srClose' || b.action === 'srCause') {
    if (who && ['supervisor', 'store', 'planning'].indexOf(who.role) < 0) return { ok: false, error: 'role', msg: 'เฉพาะบัญชี Admin / Store / Planning' };
    const sh = srSheet_('StockReq'), r = srRows_('StockReq').find(x => x.id === srStr_(b.id));
    if (!r) return { ok: false, error: 'notfound', msg: 'ไม่พบรายการนี้ (อาจถูกแก้ในชีต)' };
    if (!srCanR_(who, r)) return { ok: false, error: 'role', msg: srSide_(r.cat) === 'plan' ? 'รายการพาร์ทผลิต ให้ Planning จัดการ' : 'รายการสิ้นเปลือง ให้ Store จัดการ' };
    const cause = srStr_(b.cause), fix = srStr_(b.fix), pr = srStr_(b.pr), note = srStr_(b.note);
    if (!cause) return { ok: false, error: 'cause', msg: 'เลือกสาเหตุก่อน' };
    if (b.action === 'srCause') {
      srWrite_(sh, r._row, Object.assign({}, r, { cause: cause, updAt: now, updBy: user,
        log: [r.log, srStamp_() + ' ' + user + ' สาเหตุ: ' + cause].filter(Boolean).join('\n') }));
      return { ok: true };
    }
    if (!fix) return { ok: false, error: 'fix', msg: 'เลือกการแก้ไขก่อน' };
    if (!srOpen_(r)) return { ok: false, error: 'closed', msg: 'รายการนี้ปิดไปแล้ว' };
    const o = Object.assign({}, r, { status: 'closed', cause: cause, fix: fix, res: fix, pr: pr || r.pr, updAt: now, updBy: user,
      log: [r.log, srStamp_() + ' ' + user + ' → ปิดเรื่อง สาเหตุ: ' + cause + ' แก้ไข: ' + fix + (pr ? ' PR ' + pr : '') + (note ? ' หมายเหตุ: ' + note : '')].filter(Boolean).join('\n') });
    srWrite_(sh, r._row, o);
    return { ok: true };
  }

  /* srSide: send a report to the other side (Store <-> Planning), e.g. staff picked the wrong part. { id, to: 'part' | 'consum', cmt }
     Only the side that has it now (or a supervisor) can pass it on. The report goes back to "new" for the other side. */
  if (b.action === 'srSide') {
    const sh = srSheet_('StockReq'), r = srRows_('StockReq').find(x => x.id === srStr_(b.id));
    if (!r) return { ok: false, error: 'notfound', msg: 'ไม่พบรายการนี้ (อาจถูกแก้ในชีต)' };
    if (!srCan_(who, r.cat)) return { ok: false, error: 'role', msg: 'ส่งต่อได้เฉพาะฝั่งที่ถือเรื่องอยู่' };
    if (!srOpen_(r)) return { ok: false, error: 'closed', msg: 'รายการนี้ปิดไปแล้ว' };
    const to = srStr_(b.to) === 'part' ? 'part' : 'consum';
    if (srSide_(to) === srSide_(r.cat)) return { ok: true, same: true };
    const cmt = srStr_(b.cmt);
    const o = Object.assign({}, r, { cat: to, status: 'new', updAt: now, updBy: user,
      log: [r.log, srStamp_() + ' ' + user + ' ส่งต่อให้ ' + (to === 'part' ? 'Planning' : 'Store') + (cmt ? ' หมายเหตุ: ' + cmt : '')].filter(Boolean).join('\n') });
    srWrite_(sh, r._row, o);
    return { ok: true };
  }

  /* srAsk: Planning (or Admin) asks Store to check a report: { id, ask }. A new ask clears the last reply (the log keeps it). */
  if (b.action === 'srAsk') {
    if (!srAsker_(who)) return { ok: false, error: 'role', msg: 'ส่งให้ Store ตรวจได้เฉพาะ Planning / Admin' };
    const task = srStr_(b.ask); if (!task) return { ok: false, error: 'ask', msg: 'ใส่ข้อความถึง Store ก่อน' };
    const sh = srSheet_('StockReq'), r = srRows_('StockReq').find(x => x.id === srStr_(b.id));
    if (!r) return { ok: false, error: 'notfound', msg: 'ไม่พบรายการนี้ (อาจถูกแก้ในชีต)' };
    if (!srOpen_(r)) return { ok: false, error: 'closed', msg: 'รายการนี้ปิดไปแล้ว' };
    const o = Object.assign({}, r, { ask: task, askBy: user, askAt: now, ans: '', ansQty: '', ansLoc: '', ansBy: '', ansAt: '', updAt: now, updBy: user,
      log: [r.log, srStamp_() + ' ' + user + ' ส่งให้ Store ตรวจ: ' + task].filter(Boolean).join('\n') });
    srWrite_(sh, r._row, o);
    return { ok: true };
  }
  /* srAns: Store replies to Planning's ask: { id, ans (result), qty (count found), loc (where it was found), note } */
  if (b.action === 'srAns') {
    if (!srAnswerer_(who)) return { ok: false, error: 'role', msg: 'บัญชี Planning ตอบแทน Store ไม่ได้' };
    const ans = srStr_(b.ans), qty = srNum_(b.qty), loc = srStr_(b.loc).toUpperCase(), note = srStr_(b.note);
    if (!ans) return { ok: false, error: 'ans', msg: 'เลือกผลการตรวจก่อน' };
    if (qty === '' || qty < 0) return { ok: false, error: 'qty', msg: 'ใส่จำนวนที่นับได้จริงก่อน' };
    const sh = srSheet_('StockReq'), r = srRows_('StockReq').find(x => x.id === srStr_(b.id));
    if (!r) return { ok: false, error: 'notfound', msg: 'ไม่พบรายการนี้ (อาจถูกแก้ในชีต)' };
    if (!r.ask) return { ok: false, error: 'noask', msg: 'รายการนี้ Planning ยังไม่ได้ส่งให้ตรวจ' };
    const full = ans + (note ? ' · ' + note : '');
    const o = Object.assign({}, r, { ans: full, ansQty: qty, ansLoc: loc, ansBy: user, ansAt: now, updAt: now, updBy: user,
      log: [r.log, srStamp_() + ' ' + user + ' Store ตอบ: ' + full + ' นับได้ ' + qty + (loc ? ' ที่ ' + loc : '')].filter(Boolean).join('\n') });
    srWrite_(sh, r._row, o);
    return { ok: true };
  }

  /* srItems: Admin imports the Consumable control file. Adds new items and updates the known ones, never removes any
     (set active = FALSE in the sheet to hide one). rows = [[item, desc, uom, vendor, lt, sslt, moq, use, months]], cat.
     use = monthly usage as JSON (no prices or costs are ever sent). One read and one write for the whole tab. */
  if (b.action === 'srItems') {
    if (!srSup_(who)) return { ok: false, error: 'role', msg: 'เฉพาะบัญชี Admin' };
    const cat = (srStr_(b.cat) || 'consum').toLowerCase(), sh = srSheet_('Consumables'), h = SR_TABS.Consumables, W = h.length;
    const n = sh.getLastRow() - 1, data = n > 0 ? sh.getRange(2, 1, n, W).getDisplayValues() : [], idx = {}, now = srStamp_();
    data.forEach((r, i) => { idx[srStr_(r[0]).toUpperCase() + '|' + (srStr_(r[3]) || 'consum').toLowerCase()] = i; });
    const add = [], done = {}; let upd = 0;
    (b.rows || []).forEach(x => {
      const item = srStr_(x[0]); if (!item) return;
      const k = item.toUpperCase() + '|' + cat; if (done[k]) return; done[k] = 1;   // same item twice in one file
      const v = { desc: srStr_(x[1]), uom: srStr_(x[2]), vendor: srStr_(x[3]), lt: srStr_(srNum_(x[4])), sslt: srStr_(srNum_(x[5])),
                  moq: srStr_(srNum_(x[6])), use: srStr_(x[7]), months: srStr_(x[8]) };
      if (k in idx) {
        const r = data[idx[k]], before = r.join('\u0001');
        Object.keys(v).forEach(f => { const j = h.indexOf(f); if (v[f] !== '' || f === 'moq' || f === 'use') r[j] = v[f]; });
        if (r.join('\u0001') !== before) upd++;
        r[h.indexOf('impAt')] = now;
      } else {
        const r = h.map(f => f === 'item' ? item : f === 'cat' ? cat : f === 'active' ? 'TRUE' : f === 'impAt' ? now : (v[f] || ''));
        add.push(r);
      }
    });
    if (data.length) sh.getRange(2, 1, data.length, W).setNumberFormat('@').setValues(data);
    if (add.length) sh.getRange(sh.getLastRow() + 1, 1, add.length, W).setNumberFormat('@').setValues(add);
    return { ok: true, added: add.length, updated: upd };
  }
  /* srPR: Admin imports the SL8 Purchase Order Requisition Lines export (once a day).
     rows = [[pr, line, date yyyy-mm-dd, item, qty, uom, status, po, due]], file. Adds new lines and updates known ones
     (key = PR|line), never removes any. No cost columns are ever sent. */
  if (b.action === 'srPR') {
    if (!srSup_(who)) return { ok: false, error: 'role', msg: 'เฉพาะบัญชี Admin' };
    const sh = srSheet_('PRLines'), h = SR_TABS.PRLines, W = h.length, n = sh.getLastRow() - 1, stamp = srStamp_();
    const data = n > 0 ? sh.getRange(2, 1, n, W).getDisplayValues() : [], idx = {}, add = [], seen = {};
    data.forEach((r, i) => idx[r[0]] = i);
    let upd = 0;
    (b.rows || []).forEach(x => {
      const pr = srStr_(x[0]), item = srStr_(x[3]); if (!pr || !item) return;
      const key = pr + '|' + srStr_(x[1]); if (seen[key]) return; seen[key] = 1;
      const v = { key: key, pr: pr, line: srStr_(x[1]), date: srStr_(x[2]), item: item, qty: srStr_(srNum_(x[4])), uom: srStr_(x[5]),
                  status: srStr_(x[6]), po: srStr_(x[7]), due: srStr_(x[8]) };
      if (key in idx) {
        const r = data[idx[key]], before = r.join('\u0001');
        ['pr','line','date','item','qty','uom','status','po','due'].forEach(f => r[h.indexOf(f)] = v[f]);
        if (r.join('\u0001') !== before) upd++;
        r[h.indexOf('impAt')] = stamp;
      } else add.push(h.map(f => f === 'impAt' ? stamp : f === 'done' ? '' : v[f]));
    });
    if (data.length) sh.getRange(2, 1, data.length, W).setNumberFormat('@').setValues(data);
    if (add.length) sh.getRange(sh.getLastRow() + 1, 1, add.length, W).setNumberFormat('@').setValues(add);
    PropertiesService.getScriptProperties().setProperties({ prAt: new Date().toISOString(), prFile: srStr_(b.file) });
    const done = srPrMark_();
    return { ok: true, added: add.length, updated: upd, done: done };
  }
  /* srPT: the Store marks / follows a PR of a consumable by hand.
     op open   { item, pr, qty, due, note }  ปุ่ม "เปิด PR แล้ว" (pr and due required; one open PR per item)
     op due    { id, due, note }             เลื่อน Due (the reason goes to the log)
     op recv   { id, date, qty, note }       ของมาแล้ว
     op cancel { id, note }                  ยกเลิก
     Dates are yyyy-mm-dd. Rows are never deleted. No prices or costs. */
  if (b.action === 'srPT') {
    if (who && !srCan_(who, 'consum')) return { ok: false, error: 'role', msg: 'เฉพาะบัญชี Admin / Store' };
    const sh = srSheet_('PRTrack'), all = srRows_('PRTrack'), op = srStr_(b.op), note = srStr_(b.note);
    const isDay = s => /^\d{4}-\d\d-\d\d$/.test(s);
    if (op === 'open') {
      const item = srStr_(b.item), pr = srStr_(b.pr).toUpperCase(), due = srStr_(b.due), qty = srNum_(b.qty);
      if (!item) return { ok: false, error: 'item', msg: 'ไม่มีรหัสสินค้า' };
      if (!pr) return { ok: false, error: 'pr', msg: 'ใส่เลข PR ก่อน' };
      if (!isDay(due)) return { ok: false, error: 'due', msg: 'ใส่ Due Date ก่อน' };
      const K = item.toUpperCase();
      if (all.some(r => srStr_(r.item).toUpperCase() === K && ptOpen_(r))) return { ok: false, error: 'dup', msg: 'รายการนี้มี PR ที่ยังไม่ปิดอยู่แล้ว' };
      const it = srItemList_().find(r => r[0].toUpperCase() === K) || [item, '', ''], s = srSl8_([item])[K];
      const line = 'เปิด PR ' + pr + (qty !== '' ? ' จำนวน ' + qty : '') + ' Due ' + due + (note ? ' หมายเหตุ: ' + note : '');
      const reqId = ptReq_(it[0], 'pr', 'PR ' + pr + ' Due ' + due, user);
      const o = { id: 'PT' + Date.now().toString(36) + Math.floor(Math.random() * 1296).toString(36), item: it[0], desc: it[1], uom: it[2],
        pr: pr, qty: qty, due: due, due0: due, note: note, status: 'open', openAt: now, openBy: user, oh0: s ? s[0] : '',
        reqId: reqId, updAt: now, updBy: user, log: srStamp_() + ' ' + user + ' ' + line };
      ptWrite_(sh, sh.getLastRow() + 1, o);
      return { ok: true, id: o.id };
    }
    const r = all.find(x => x.id === srStr_(b.id));
    if (!r) return { ok: false, error: 'notfound', msg: 'ไม่พบรายการนี้ (อาจถูกแก้ในชีต)' };
    if (!ptOpen_(r)) return { ok: false, error: 'closed', msg: 'รายการนี้ปิดไปแล้ว' };
    let o;
    if (op === 'due') {
      const due = srStr_(b.due); if (!isDay(due)) return { ok: false, error: 'due', msg: 'ใส่ Due Date ใหม่ก่อน' };
      if (!note) return { ok: false, error: 'note', msg: 'ใส่เหตุผลที่เลื่อนก่อน' };
      o = { due: due, line: 'เลื่อน Due ' + r.due + ' → ' + due + ' เหตุผล: ' + note };
    } else if (op === 'recv') {
      const day = isDay(srStr_(b.date)) ? srStr_(b.date) : now.slice(0, 10), qty = srNum_(b.qty);
      o = { status: 'recv', arrAt: day, arrQty: qty, arrBy: user, line: 'ของมาแล้ว ' + day + (qty !== '' ? ' จำนวน ' + qty : '') + (note ? ' หมายเหตุ: ' + note : '') };
      ptReq_(r.item, 'recv', 'PR ' + r.pr + ' ของมาแล้ว ' + day, user);
    } else if (op === 'cancel') {
      o = { status: 'cancel', line: 'ยกเลิก PR' + (note ? ' เหตุผล: ' + note : '') };
    } else return { ok: false, error: 'op' };
    const line = o.line; delete o.line;
    ptWrite_(sh, r._row, Object.assign({}, r, o, { updAt: now, updBy: user, log: [r.log, srStamp_() + ' ' + user + ' ' + line].filter(Boolean).join('\n') }));
    return { ok: true };
  }
  return { ok: false, error: 'unknown action' };
}

/* ---------- Purchasing (22-Dec) ----------
 * Role purchasing (and supervisor) keeps the Plan tab in step with SL8: upload the PO Lines export (poUp), move dates /
 * cancel / close lines (poSet), add urgent lines by PR number (poAdd, po = M69...). The store's first label print of a line
 * sets printedAt / printedBy (poPrint, any login). Rows are never removed: a line gone from the SL8 file becomes status 'closed'
 * only when Purchasing ticks it. Every change is written to the POLog tab. The page sends no cost column. */
const poCan_ = who => !who || who.role === 'supervisor' || who.role === 'purchasing';
function planSh_() {
  const ss = SpreadsheetApp.getActive(), h = TABS.Plan; let sh = ss.getSheetByName('Plan');
  if (!sh) sh = ss.insertSheet('Plan');
  if (sh.getLastColumn() < h.length || sh.getLastRow() < 1) sh.getRange(1, 1, 1, h.length).setValues([h]).setFontWeight('bold').setBackground('#e8edf5');
  return sh;
}
function poPost_(b, who, now) {
  const user = who ? who.user : (clean_(b.user) || 'web'), sh = planSh_(), h = TABS.Plan, last = sh.getLastRow();
  const v = last > 1 ? sh.getRange(2, 1, last - 1, h.length).getDisplayValues() : [];
  const c = k => h.indexOf(k), obj = r => { const o = {}; h.forEach((k, j) => o[k] = r[j]); return o; };
  const at = {}; v.forEach((r, i) => { const k = key_(obj(r)); if (!(k in at)) at[k] = i; });
  const log = [], dirty = new Set();
  const lg = (o, act, f, old, nw, note) => log.push({ at: now, user: user, action: act, po: o.po, line: o.line, item: o.item, field: f, old: old, new: nw, note: note || '' });
  const set = (i, f, val, act, note) => { val = clean_(val); const old = v[i][c(f)]; if (old === val) return false;
    v[i][c(f)] = val; dirty.add(i); lg(obj(v[i]), act, f, old, val, note); return true; };
  const save = add => { dirty.forEach(i => sh.getRange(i + 2, 1, 1, h.length).setNumberFormat('@').setValues([v[i]])); if (add && add.length) append_('Plan', add); append_('POLog', log); };
  if (b.action === 'poPrint') {   // rows [{po, line, item, at}]: only the first print of a line is kept
    let n = 0;
    (b.rows || []).forEach(r => { const i = at[key_(r)]; if (i === undefined || v[i][c('printedAt')]) return;
      set(i, 'printedAt', r.at || now, 'print'); v[i][c('printedBy')] = user; n++; });
    save(); return { ok: true, printed: n };
  }
  if (!poCan_(who)) return { ok: false, error: 'role', msg: 'Purchasing or Admin accounts only' };
  if (b.action === 'poSet') {     // rows [{po, line, item, promise?, due?, ordered?, remark?, status?, note?}]
    let n = 0;
    (b.rows || []).forEach(r => { const i = at[key_(r)]; if (i === undefined) return; let ch = false;
      ['promise', 'due', 'ordered', 'remark', 'status'].forEach(f => {
        if (r[f] === undefined || r[f] === null) return;
        if (f === 'status' && ['', 'cancelled', 'closed'].indexOf(clean_(r[f])) < 0) return;
        if (set(i, f, r[f], 'edit', r.note)) ch = true; });
      if (!ch) return;
      if (r.status !== undefined) v[i][c('closedAt')] = clean_(r.status) ? now : '';
      v[i][c('updAt')] = now; v[i][c('updBy')] = user; n++; });
    save(); return { ok: true, updated: n };
  }
  if (b.action === 'poAdd') {     // urgent line by PR number (po M69...) or a PO line missing from the file
    const add = [];
    (b.rows || []).forEach(r => { const o = {}; h.forEach(k => o[k] = r[k] == null ? '' : clean_(r[k]));
      if (!o.po || !(o.item || o.desc)) return; const k = key_(o); if (k in at) return; at[k] = -1;
      Object.assign(o, { addedAt: now, src: /^M69/i.test(o.po) ? 'M69' : 'Purchasing', status: '', printedAt: '', printedBy: '', closedAt: '', updAt: now, updBy: user });
      add.push(o); lg(o, 'add', 'ordered', '', o.ordered, o.src); });
    save(add); return { ok: true, added: add.length };
  }
  if (b.action === 'poUp') {      // SL8 PO Lines export, already cut to the plan columns by the page
    const seen = new Set(), add = []; let upd = 0, closed = 0;
    (b.rows || []).forEach(r => { const k = key_(r); seen.add(k); const i = at[k];
      if (i === undefined) { const o = {}; h.forEach(f => o[f] = r[f] == null ? '' : clean_(r[f]));
        Object.assign(o, { addedAt: now, src: 'SL8', status: '', printedAt: '', printedBy: '', closedAt: '', updAt: '', updBy: '' });
        add.push(o); at[k] = -1; lg(o, 'add', 'ordered', '', o.ordered, b.file || 'SL8'); return; }
      if (i < 0) return;
      let ch = false; const manual = !!v[i][c('updAt')];   // a date moved on the web (or a line added there) wins over the file
      ['desc', 'ordered', 'uom', 'vendor', 'supplier', 'due', 'rqty', 'wh'].forEach(f => {
        if (r[f] == null || (clean_(r[f]) === '' && f !== 'rqty')) return;
        if (set(i, f, r[f], 'file', b.file)) ch = true; });
      if (!manual && clean_(r.promise) && set(i, 'promise', r.promise, 'file', b.file)) ch = true;
      if (v[i][c('status')] === 'closed' && set(i, 'status', '', 'file', 'back in SL8')) { v[i][c('closedAt')] = ''; ch = true; }
      if (ch) upd++; });
    if (b.closeMissing) v.forEach((r, i) => { const o = obj(r);
      if (seen.has(key_(o)) || clean_(o.status) || !/^\d+$/.test(clean_(o.po))) return;   // M69 lines stay until Purchasing closes them
      set(i, 'status', 'closed', 'file', 'not in ' + (b.file || 'SL8 file')); v[i][c('closedAt')] = now; closed++; });
    save(add); return { ok: true, added: add.length, updated: upd, closed: closed };
  }
  return { ok: false, error: 'unknown action' };
}