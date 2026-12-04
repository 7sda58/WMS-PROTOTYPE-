/**
 * Digital Stock System - Google Sheet backend (prototype)
 * Paste this into Extensions > Apps Script of the Google Sheet, run "setup" once,
 * then Deploy > New deployment > Web app (Execute as: Me, Who has access: Anyone).
 * SL8 stays the main ERP. This sheet only keeps floor work: delivery plan rows,
 * scan status log and item locations.
 */
const TABS = {
  Plan:      ['po','line','item','desc','ordered','uom','vendor','supplier','due','promise','remark','rqty','src','addedAt'],
  ScanLog:   ['id','time','code','type','po','line','box','item','desc','qty','uom','planLoc','loc','onhand','status','note','device','savedAt'],
  Locations: ['item','location','note','updatedAt']
};

function setup() {
  const ss = SpreadsheetApp.getActive();
  Object.keys(TABS).forEach(name => {
    let sh = ss.getSheetByName(name);
    if (!sh) sh = ss.insertSheet(name);
    const h = TABS[name];
    sh.getRange(1, 1, 1, h.length).setValues([h]).setFontWeight('bold').setBackground('#e8edf5');
    sh.setFrozenRows(1);
    sh.getRange('A:A').setNumberFormat('@'); // keep PO / item codes as text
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
  const vals = objs.map(o => h.map(k => o[k] === undefined || o[k] === null ? '' : String(o[k])));
  sh.getRange(sh.getLastRow() + 1, 1, vals.length, h.length).setNumberFormat('@').setValues(vals);
}

const key_ = r => [String(r.po).trim(), +r.line || 0, String(r.item || r.desc || '').trim().toLowerCase()].join('|');

function out_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }

function doGet() {
  return out_({ ok: true, plan: rows_('Plan'), scans: rows_('ScanLog'), locs: rows_('Locations'), at: new Date().toISOString() });
}

function doPost(e) {
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const b = JSON.parse(e.postData.contents || '{}');
    const now = new Date().toISOString();
    if (b.action === 'addPlan') {
      const have = new Set(rows_('Plan').map(key_));
      const add = (b.rows || []).filter(r => { const k = key_(r); if (have.has(k)) return false; have.add(k); return true; })
        .map(r => Object.assign({}, r, { addedAt: now }));
      append_('Plan', add);
      return out_({ ok: true, added: add.length });
    }
    if (b.action === 'scan') {
      const ids = new Set(rows_('ScanLog').map(r => r.id));
      const add = (b.rows || []).filter(r => r.id && !ids.has(r.id)).map(r => Object.assign({}, r, { savedAt: now }));
      append_('ScanLog', add);
      return out_({ ok: true, added: add.length });
    }
    return out_({ ok: false, error: 'unknown action' });
  } catch (err) {
    return out_({ ok: false, error: String(err) });
  } finally {
    lock.releaseLock();
  }
}
