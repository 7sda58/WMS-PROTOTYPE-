/**
 * Digital Stock - "แจ้งขอ" (stock requests from staff)
 * Add this as a SECOND file in the same Apps Script project (+ > Script, name it StockReq).
 * It does not replace Code.gs. Code.gs needs two lines only (see apps-script/README.md, "แจ้งขอ"):
 *   doGet,  after "if (g.deny) return out_(g.deny);":  if (q.sreq) return out_(srGet_(q, g.who));
 *   doPost, after "if (g.deny) return out_(g.deny);":  if (/^sr[A-Z]/.test(b.action || '')) return out_(srPost_(b, g.who));
 * Tabs are created on first use: StockReq (one row per request) and Consumables (item list per category).
 * Rows are never deleted: a status change edits its row and adds a line to the "log" column.
 * No prices or costs are stored here.
 */
const SR_TABS = {
  StockReq:    ['id','time','cat','item','desc','uom','kind','qty','sl8','ordered','sl8At','diff','note','user','device','status','pr','updAt','updBy','log'],
  Consumables: ['item','desc','uom','cat','active']
};
const SR_STATUS = ['new','ack','pr','ordered','recv','cancel'];   // recv and cancel = closed
const SR_KEEP_DAYS = 60;                                           // closed requests older than this are not sent to the page

function srSheet_(name) {
  const ss = SpreadsheetApp.getActive(), h = SR_TABS[name];
  let sh = ss.getSheetByName(name);
  if (!sh) {
    sh = ss.insertSheet(name);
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
const SR_TH = { new: 'แจ้งใหม่', ack: 'รับทราบ', pr: 'เปิด PR แล้ว', ordered: 'สั่งแล้ว', recv: 'ของมาแล้ว', cancel: 'ยกเลิก' };
const srStamp_ = () => Utilities.formatDate(new Date(), 'Asia/Bangkok', 'yyyy-MM-dd HH:mm');   // log lines in Thai time
const srOpen_ = r => r.status !== 'recv' && r.status !== 'cancel';

function srItemsHash_(items) {
  return Utilities.base64Encode(Utilities.computeDigest(Utilities.DigestAlgorithm.MD5, JSON.stringify(items), Utilities.Charset.UTF_8));
}
function srItemList_() {
  return srRows_('Consumables')
    .filter(r => r.item && !/^(false|0|no|n|ไม่|ปิด)$/i.test(r.active))
    .map(r => [r.item, r.desc, r.uom, (r.cat || 'consum').toLowerCase()]);
}

/* GET ?sreq=1[&ih=<hash>] : requests (open + closed in the last 60 days) and the item list (only when it changed) */
function srGet_(q, who) {
  const cut = Date.now() - SR_KEEP_DAYS * 864e5;
  const reqs = srRows_('StockReq')
    .filter(r => r.id && (srOpen_(r) || !(Date.parse(r.updAt || r.time) < cut)))
    .map(r => { delete r._row; return r; });
  const items = srItemList_(), ih = srItemsHash_(items);
  return { ok: true, sreq: 1, reqs: reqs, items: q.ih === ih ? null : items, ih: ih,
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
function srWrite_(sh, rowNo, o) {
  const h = SR_TABS.StockReq;
  sh.getRange(rowNo, 1, 1, h.length).setNumberFormat('@').setValues([h.map(k => srStr_(o[k]))]);
}

function srPost_(b, who) {
  const now = new Date().toISOString(), user = who ? who.user : srStr_(b.user);

  /* srAdd: staff report. rows = [{id, cat, item, kind: low|out, qty, note, device}]
     The same item already open = that request is updated (latest count, "out" wins), so the store never gets two. */
  if (b.action === 'srAdd') {
    const sh = srSheet_('StockReq'), all = srRows_('StockReq'), ids = new Set(all.map(r => r.id));
    const items = {}; srItemList_().forEach(r => items[r[0].toUpperCase()] = r);
    const rows = (b.rows || []).filter(r => srStr_(r.id) && srStr_(r.item) && !ids.has(srStr_(r.id)));
    const sl8 = srSl8_(rows.map(r => srStr_(r.item)));
    const sl8At = PropertiesService.getScriptProperties().getProperty('itemsAt') || '';
    let added = 0, merged = 0; const bad = [];
    rows.forEach(r => {
      const code = srStr_(r.item), K = code.toUpperCase(), qty = srNum_(r.qty), kind = r.kind === 'out' ? 'out' : 'low';
      if (qty === '' || qty < 0) { bad.push(code); return; }                    // the count is required
      const it = items[K] || [code, '', '', srStr_(r.cat) || 'consum'], s = sl8[K];
      const base = { qty: qty, kind: kind, sl8: s ? s[0] : '', ordered: s ? s[1] : '', sl8At: s ? sl8At : '', diff: s ? qty - s[0] : '' };
      const open = all.find(x => x.item.toUpperCase() === K && srOpen_(x));
      if (open) {
        const o = Object.assign({}, open, base, {
          kind: open.kind === 'out' || kind === 'out' ? 'out' : 'low',
          note: [open.note, srStr_(r.note)].filter(Boolean).join(' / '),
          updAt: now, updBy: user,
          log: [open.log, srStamp_() + ' ' + user + ' นับได้ ' + qty].filter(Boolean).join('\n')
        });
        srWrite_(sh, open._row, o); Object.assign(open, o); merged++;
      } else {
        const o = Object.assign({ id: srStr_(r.id), time: now, cat: it[3], item: it[0], desc: it[1], uom: it[2],
          note: srStr_(r.note), user: user, device: srStr_(r.device), status: 'new', pr: '', updAt: now, updBy: user,
          log: srStamp_() + ' ' + user + ' แจ้ง' + (kind === 'out' ? 'หมด' : 'ใกล้หมด') + ' นับได้ ' + qty }, base);
        srWrite_(sh, sh.getLastRow() + 1, o); all.push(Object.assign({ _row: sh.getLastRow() }, o)); ids.add(o.id); added++;
      }
    });
    return { ok: true, added: added, merged: merged, bad: bad };
  }

  /* srSet: Admin changes status (and PR number). { id, status, pr } */
  if (b.action === 'srSet') {
    if (!srSup_(who)) return { ok: false, error: 'role', msg: 'เฉพาะบัญชี Admin' };
    const st = srStr_(b.status);
    if (SR_STATUS.indexOf(st) < 0) return { ok: false, error: 'bad status' };
    const sh = srSheet_('StockReq'), r = srRows_('StockReq').find(x => x.id === srStr_(b.id));
    if (!r) return { ok: false, error: 'notfound', msg: 'ไม่พบรายการนี้ (อาจถูกแก้ในชีต)' };
    const pr = b.pr === undefined ? r.pr : srStr_(b.pr);
    const o = Object.assign({}, r, { status: st, pr: pr, updAt: now, updBy: user,
      log: [r.log, srStamp_() + ' ' + user + ' → ' + (SR_TH[st] || st) + (pr && pr !== r.pr ? ' PR ' + pr : '')].filter(Boolean).join('\n') });
    srWrite_(sh, r._row, o);
    return { ok: true };
  }

  /* srItems: Admin imports the item list (e.g. the Consumable control file). Adds new items, updates name/unit of
     known ones, never removes any (set active = FALSE in the sheet to hide one). rows = [[item, desc, uom]], cat */
  if (b.action === 'srItems') {
    if (!srSup_(who)) return { ok: false, error: 'role', msg: 'เฉพาะบัญชี Admin' };
    const cat = (srStr_(b.cat) || 'consum').toLowerCase(), sh = srSheet_('Consumables'), have = {};
    srRows_('Consumables').forEach(r => have[r.item.toUpperCase() + '|' + (r.cat || 'consum').toLowerCase()] = r);
    const add = []; let upd = 0;
    (b.rows || []).forEach(x => {
      const item = srStr_(x[0]); if (!item) return;
      const k = item.toUpperCase() + '|' + cat, old = have[k], desc = srStr_(x[1]), uom = srStr_(x[2]);
      if (old && !old._row) return;                                   // same item twice in one file
      if (old) {
        if ((desc && desc !== old.desc) || (uom && uom !== old.uom)) {
          sh.getRange(old._row, 2, 1, 2).setNumberFormat('@').setValues([[desc || old.desc, uom || old.uom]]); upd++;
        }
      } else { have[k] = { item: item }; add.push([item, desc, uom, cat, 'TRUE']); }
    });
    if (add.length) sh.getRange(sh.getLastRow() + 1, 1, add.length, 5).setNumberFormat('@').setValues(add);
    return { ok: true, added: add.length, updated: upd };
  }
  return { ok: false, error: 'unknown action' };
}
