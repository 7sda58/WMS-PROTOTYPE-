/**
 * Digital Stock System - Google Sheet backend (prototype)
 * Paste this into Extensions > Apps Script of the Google Sheet, run "setup" once,
 * then Deploy > New deployment > Web app (Execute as: Me, Who has access: Anyone).
 * SL8 stays the main ERP. This sheet only keeps floor work: delivery plan rows,
 * scan status log and item locations.
 * Login: fill the "Users" tab (see the Login section below). Never put passwords in this file: the repo is public.
 */
const TABS = {
  Plan:      ['po','line','item','desc','ordered','uom','vendor','supplier','due','promise','remark','rqty','src','addedAt'],
  ScanLog:   ['id','time','code','type','po','line','box','item','desc','qty','uom','planLoc','loc','onhand','status','note','device','savedAt','user'],
  Locations: ['item','location','note','updatedAt'],
  Items:     ['item','desc','unit','onhand','ordered'],
  Users:     ['user','pass','role','active']
};

/* ---------- Login ----------
 * Users live in the "Users" tab (user, pass, role = staff | supervisor, active = TRUE/FALSE, empty = active).
 * While the tab has no active user the web app stays open (no login), so the page keeps working until users are added.
 * Login returns a random token (kept 30 days in Script properties); the page stores only the token, never the password.
 * Deleting a user or setting active = FALSE locks that user out at the next sync. */
const TOKEN_DAYS = 30;
const clean_ = v => String(v === undefined || v === null ? '' : v).trim();
function users_() {
  return rows_('Users').filter(r => clean_(r.user) && clean_(r.pass) && !/^(false|0|no|n|ไม่|ปิด)$/i.test(clean_(r.active)))
    .map(r => ({ user: clean_(r.user), pass: clean_(r.pass), role: /^sup/i.test(clean_(r.role)) ? 'supervisor' : 'staff' }));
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
  const sh = SpreadsheetApp.getActive().getSheetByName(name);
  const h = TABS[name];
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

function doGet(e) {
  const q = (e && e.parameter) || {};
  if (q.ping) return out_({ ok: true, login: users_().length > 0 });
  const g = gate_(q.k);
  if (g.deny) return out_(g.deny);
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
  return out_(Object.assign({ ok: true, plan: rows_('Plan'), scans: rows_('ScanLog'), locs: same ? null : locs, lh: lh, at: new Date().toISOString() }, meta_(), who));
}

function doPost(e) {
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const b = JSON.parse(e.postData.contents || '{}');
    const now = new Date().toISOString();
    if (b.action === 'login') return out_(login_(b));
    if (b.action === 'logout') { if (clean_(b.k)) PropertiesService.getScriptProperties().deleteProperty('tok_' + clean_(b.k)); return out_({ ok: true }); }
    const g = gate_(b.k);
    if (g.deny) return out_(g.deny);
    const who = g.who ? g.who.user : '';
    if (b.action === 'addPlan') {
      const have = new Set(rows_('Plan').map(key_));
      const add = (b.rows || []).filter(r => { const k = key_(r); if (have.has(k)) return false; have.add(k); return true; })
        .map(r => Object.assign({}, r, { addedAt: now }));
      append_('Plan', add);
      return out_({ ok: true, added: add.length });
    }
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
    if (b.action === 'locs') {
      // Replace the whole Locations tab with real locations (items with #N/A are left out = no location yet)
      const sh = SpreadsheetApp.getActive().getSheetByName('Locations') || SpreadsheetApp.getActive().insertSheet('Locations');
      sh.clearContents();
      const h = TABS.Locations, rows = b.rows || [];
      sh.getRange(1, 1, 1, h.length).setValues([h]).setFontWeight('bold').setBackground('#e8edf5');
      sh.setFrozenRows(1);
      if (rows.length) sh.getRange(2, 1, rows.length, h.length).setNumberFormat('@')
        .setValues(rows.map(r => [String(r[0]), String(r[1] || ''), String(b.file || ''), now]));
      return out_({ ok: true, count: rows.length });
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
