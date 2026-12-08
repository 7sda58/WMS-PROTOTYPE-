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
  Locations: ['item','location','note','updatedAt'],
  Items:     ['item','desc','unit','onhand','ordered']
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

function meta_() {
  const p = PropertiesService.getScriptProperties();
  return { itemsAt: p.getProperty('itemsAt') || '', itemsFile: p.getProperty('itemsFile') || '', itemsCount: +(p.getProperty('itemsCount') || 0) };
}

function doGet(e) {
  if (e && e.parameter && e.parameter.items) {
    const sh = SpreadsheetApp.getActive().getSheetByName('Items');
    const n = sh ? sh.getLastRow() - 1 : 0;
    const v = n > 0 ? sh.getRange(2, 1, n, 5).getValues() : [];
    return out_(Object.assign({ ok: true, items: v }, meta_()));
  }
  return out_(Object.assign({ ok: true, plan: rows_('Plan'), scans: rows_('ScanLog'), locs: rows_('Locations'), at: new Date().toISOString() }, meta_()));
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
    return out_({ ok: false, error: 'unknown action' });
  } catch (err) {
    return out_({ ok: false, error: String(err) });
  } finally {
    lock.releaseLock();
  }
}
