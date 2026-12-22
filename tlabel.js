/* Digital Stock - "Transfer SRC" (Admin): labels for a SyteLine Transfer order (e.g. MAIN -> SRC)
   Upload the Transfer Excel (the export, or the pick-list file with the sheet "วางข้อมูล") > one label per line > PDF.
   Label = same frame and logo as the RECEIVING LABEL, no QR: Transfer number (biggest), Item, Description, Qty + U/M.
   Reads only Transfer / Item / Item Description / Quantity / U/M. Prices and costs in the file are never read.
   Nothing is sent to the server or saved: the file is read in this browser only.
   Loaded after the main script of index.html (and sreq.js) and uses its helpers. */
(function(){
if (!window.DSS) return;
const { P, NAV, GROUP, TITLE, IC, esc, head, panel } = window.DSS;
const T = { rows:[], file:'', err:'', busy:false, lay:'a4', imgs:null };
const NEED = { tr:'transfer', item:'item', desc:'item description', qty:'quantity', uom:'u/m' };
const W = 1181, H = 886, PAD = 40;   /* 100 x 75 mm at 300 dpi, the same canvas as the receiving label */

const norm = v => String(v == null ? '' : v).replace(/\s+/g, ' ').trim();
const qtyTxt = v => { const n = Number(String(v).replace(/,/g, '')); return isFinite(n) && String(v).trim() !== '' ? (Number.isInteger(n) ? String(n) : String(+n.toFixed(3))) : norm(v); };

/* find the sheet + header row that has all 5 columns (first match wins) */
function pickRows(wb){
  for (const name of wb.SheetNames) {
    const aoa = XLSX.utils.sheet_to_json(wb.Sheets[name], {header:1, raw:true, defval:''});
    for (let h = 0; h < Math.min(aoa.length, 15); h++) {
      const hd = aoa[h].map(c => norm(c).toLowerCase()), col = {};
      for (const [k, t] of Object.entries(NEED)) col[k] = hd.indexOf(t);
      if (Object.values(col).some(i => i < 0)) continue;
      const rows = [];
      for (const r of aoa.slice(h + 1)) {
        const tr = norm(r[col.tr]), item = norm(r[col.item]);
        if (!tr || !item) continue;
        rows.push({ tr, item, desc: norm(r[col.desc]), qty: qtyTxt(r[col.qty]), uom: norm(r[col.uom]), n: 1 });
      }
      return { rows, sheet: name };
    }
  }
  return null;
}

async function tsImport(file){
  T.busy = true; T.err = ''; render();
  try {
    if (!/\.xlsx?$/i.test(file.name)) throw new Error('ต้องเป็นไฟล์ Excel (.xlsx) ของ Transfer เท่านั้น');
    const X = await loadXLSX(), wb = X.read(await file.arrayBuffer());
    const got = pickRows(wb);
    if (!got) throw new Error('ไฟล์นี้ไม่ใช่ไฟล์ Transfer: ไม่พบคอลัมน์ Transfer, Item, Item Description, Quantity, U/M');
    if (!got.rows.length) throw new Error('ไฟล์ Transfer นี้ไม่มีรายการ');
    T.rows = got.rows; T.file = file.name; T.imgs = null;
    toast(`อ่านไฟล์แล้ว ${got.rows.length} รายการ`);
  } catch(e) { T.err = e.message || String(e); }
  T.busy = false; render();
}

/* ---------- the label ---------- */
let LOGO = null;
function logo(){
  if (LOGO) return LOGO;
  const src = (document.getElementById('blogo') || document.getElementById('tlogo') || {}).src;
  if (!src) return null;
  LOGO = new Image(); LOGO.src = src; return LOGO;
}
const F = (s, w = 500, mono) => `${w} ${s}px ${mono ? '"IBM Plex Mono",ui-monospace,monospace' : '"IBM Plex Sans","IBM Plex Sans Thai","Noto Sans Thai",Tahoma,sans-serif'}`;
function wrap(x, t, maxW, maxLines){
  const words = String(t || '').split(/(\s+)/), out = []; let line = '';
  for (const w of words) {
    const test = line + w;
    if (x.measureText(test).width <= maxW || !line.trim()) { line = test; continue; }
    out.push(line.trim()); line = w.trimStart();
  }
  if (line.trim()) out.push(line.trim());
  /* a single word longer than the line: cut by characters */
  const res = [];
  for (let l of out) { while (x.measureText(l).width > maxW && l.length > 1) { let k = l.length; while (k > 1 && x.measureText(l.slice(0, k)).width > maxW) k--; res.push(l.slice(0, k)); l = l.slice(k); } res.push(l); }
  if (res.length > maxLines) { const keep = res.slice(0, maxLines); let last = keep[maxLines - 1]; while (last && x.measureText(last + '…').width > maxW) last = last.slice(0, -1); keep[maxLines - 1] = last + '…'; return keep; }
  return res;
}
const fit = (x, t, maxW, size, min, w, mono) => { let s = size; x.font = F(s, w, mono); while (s > min && x.measureText(t).width > maxW) { s -= 4; x.font = F(s, w, mono); } return s; };

function drawTransfer(r){
  const c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d');
  x.fillStyle = '#fff'; x.fillRect(0, 0, W, H); x.strokeStyle = '#000'; x.lineWidth = 6; x.strokeRect(14, 14, W - 28, H - 28);
  x.fillStyle = '#000'; x.textBaseline = 'top';
  /* header: logo | TRANSFER LABEL */
  const lg = logo(), lh = 96;
  if (lg && lg.naturalWidth) { x.save(); x.filter = 'grayscale(1) contrast(1.6)'; x.drawImage(lg, PAD, 34, lh * lg.naturalWidth / lg.naturalHeight, lh); x.restore(); }
  else { x.font = F(44, 700); x.fillText('HEIL TRAILER', PAD, 58); }
  x.textAlign = 'right'; x.font = F(38, 700); x.fillText('TRANSFER LABEL', W - PAD, 40);
  x.font = F(28, 500); x.fillText('ป้ายย้ายของ', W - PAD, 92); x.textAlign = 'left';
  x.fillRect(PAD, 148, W - 2 * PAD, 6);
  /* Transfer number: the biggest text */
  x.font = F(28, 600); x.fillStyle = '#333'; x.fillText('TRANSFER', PAD, 172); x.fillStyle = '#000';
  const ts = fit(x, r.tr, W - 2 * PAD, 150, 70, 700, true);
  x.fillText(r.tr, PAD, 206 + (150 - ts) * 0.4);
  x.fillRect(PAD, 372, W - 2 * PAD, 4);
  /* item + description */
  let y = 394;
  fit(x, r.item, W - 2 * PAD, 60, 34, 700, true); x.fillText(r.item, PAD, y); y += 72;
  x.font = F(36, 500); wrap(x, r.desc, W - 2 * PAD, 2).forEach(t => { x.fillText(t, PAD, y); y += 46; });
  /* footer: quantity + unit */
  x.fillRect(PAD, H - 196, W - 2 * PAD, 6);
  x.font = F(26, 600); x.fillStyle = '#333'; x.fillText('จำนวน / QTY', PAD, H - 172); x.fillStyle = '#000';
  const q = `${r.qty} ${r.uom}`.trim(); fit(x, q, W - 2 * PAD, 96, 48, 700, true); x.fillText(q, PAD, H - 140);
  return c;
}
const allLabels = () => { const out = []; T.rows.forEach(r => { for (let k = 0; k < r.n; k++) out.push(r); }); return out; };

/* ---------- PDF ---------- */
let PDFL = null;
const loadJsPDF = () => window.jspdf ? Promise.resolve(window.jspdf.jsPDF) : PDFL || (PDFL = new Promise((res, rej) => { const sc = document.createElement('script'); sc.src = 'https://cdn.jsdelivr.net/npm/jspdf@2.5.1/dist/jspdf.umd.min.js'; sc.onload = () => res(window.jspdf.jsPDF); sc.onerror = () => { PDFL = null; rej(new Error('โหลดตัวสร้าง PDF ไม่ได้')); }; document.head.appendChild(sc); }));
/* same as getDL() in index.html (an async function there, so not reachable from this file) */
async function saveFile(filename, blob){
  try { const d = await window.claude?.use?.('downloads'); if (d) return d.save({ filename, data: blob }); } catch(e) {}
  const u = URL.createObjectURL(blob), a = document.createElement('a'); a.href = u; a.download = filename; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 4000);
}
function a4Cells(){ const Wd = 297, Hd = 210, m = 8, cw = (Wd - 2 * m) / 2, ch = (Hd - 2 * m) / 2, lw = Math.min(cw - 6, (ch - 6) * 4 / 3), lh = lw * 3 / 4; return [0, 1, 2, 3].map(i => { const cx = m + (i % 2) * cw, cy = m + Math.floor(i / 2) * ch; return { x: cx + (cw - lw) / 2, y: cy + (ch - lh) / 2, w: lw, h: lh }; }); }
async function tsPdf(){
  const L = allLabels(); if (!L.length) return toast('ยังไม่มีป้ายให้พิมพ์');
  T.busy = true; render();
  try {
    try { await document.fonts.ready; } catch(e) {}
    const lg = logo(); if (lg && !lg.complete) await lg.decode().catch(() => {});
    const jsPDF = await loadJsPDF(), a4 = T.lay === 'a4';
    const doc = a4 ? new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' }) : new jsPDF({ orientation: 'landscape', unit: 'mm', format: [100, 75] });
    const imgs = L.map(r => drawTransfer(r).toDataURL('image/jpeg', 0.92));
    if (a4) { const cells = a4Cells(); for (let p = 0; p < imgs.length; p += 4) { if (p) doc.addPage('a4', 'landscape'); doc.setLineDashPattern([2, 2], 0); doc.setDrawColor(150); doc.setLineWidth(0.2); doc.line(148.5, 0, 148.5, 210); doc.line(0, 105, 297, 105); for (let i = 0; i < 4 && p + i < imgs.length; i++) { const c = cells[i]; doc.addImage(imgs[p + i], 'JPEG', c.x, c.y, c.w, c.h); } } }
    else imgs.forEach((im, i) => { if (i) doc.addPage([100, 75], 'landscape'); doc.addImage(im, 'JPEG', 0, 0, 100, 75); });
    const trs = [...new Set(T.rows.map(r => r.tr))], name = `transfer-${trs.length === 1 ? trs[0] : trs.length + 'docs'}-${a4 ? 'A4' : '100x75'}.pdf`;
    await saveFile(name, doc.output('blob'));
    toast('บันทึกไฟล์ PDF แล้ว เปิดไฟล์แล้วสั่งพิมพ์ได้เลย');
  } catch(e) { toast(e && e.code === 'declined' ? 'ยกเลิกการดาวน์โหลด' : `สร้าง PDF ไม่สำเร็จ: ${e.message || e.code || e}`); }
  T.busy = false; render();
}

/* ---------- page ---------- */
const upBtn = (txt, pri) => `<label class="btn ${pri ? 'pri ' : ''}sm" style="cursor:pointer">${txt}<input type="file" id="tsxl" accept=".xlsx,.xls" hidden></label>`;
P.tsrc = () => {
  const R = T.rows, h = head('Transfer SRC', 'อัปโหลดไฟล์ Transfer จาก SyteLine แล้วพิมพ์ป้ายติดของที่ย้ายไป SRC (1 รายการ = 1 ป้าย แก้จำนวนได้)', upBtn(R.length ? 'อัปโหลดไฟล์ใหม่' : 'อัปโหลดไฟล์ Transfer', true));
  const err = T.err ? `<div class="tserr">${esc(T.err)}</div>` : '';
  const busy = T.busy ? '<p class="d" style="margin:0 0 10px">กำลังทำงาน…</p>' : '';
  if (!R.length) return '<div class="rxv">' + h + err + busy + panel('ยังไม่มีไฟล์', `<p style="margin:0 0 8px">กด <b>อัปโหลดไฟล์ Transfer</b> แล้วเลือกไฟล์ Excel ของ Transfer (ไฟล์ที่ export จาก SyteLine หรือไฟล์ใบหยิบที่มีชีต "วางข้อมูล")</p><p class="d" style="margin:0">ใช้แค่คอลัมน์ Transfer, Item, Item Description, Quantity, U/M · อ่านไฟล์ในเครื่องนี้เท่านั้น ไม่ส่งขึ้นเซิร์ฟเวอร์ และไม่อ่านราคา</p>`) + '</div>';
  const trs = [...new Set(R.map(r => r.tr))], n = R.reduce((a, r) => a + r.n, 0), per = T.lay === 'a4' ? 4 : 1;
  const tbl = `<div class="tsw"><table class="tst"><thead><tr><th>#</th><th>Transfer</th><th>Item</th><th>รายละเอียด</th><th class="num">Qty</th><th>หน่วย</th><th class="num">ป้าย</th></tr></thead><tbody>${R.map((r, i) => `<tr><td class="d">${i + 1}</td><td class="mono">${esc(r.tr)}</td><td class="mono"><b>${esc(r.item)}</b></td><td>${esc(r.desc)}</td><td class="num">${esc(r.qty)}</td><td>${esc(r.uom)}</td><td class="num"><input type="number" class="tsn" min="0" max="99" value="${r.n}" data-tsi="${i}" aria-label="จำนวนป้าย ${esc(r.item)}"></td></tr>`).join('')}</tbody></table></div>`;
  const seg = `<div class="tsseg">${[['a4', 'A4 แผ่นละ 4 ป้าย'], ['roll', 'ม้วนสติกเกอร์ 100 x 75 มม.']].map(([k, t]) => `<button type="button" class="${T.lay === k ? 'on' : ''}" data-ts="lay:${k}">${t}</button>`).join('')}</div>`;
  const bar = `<div class="tsbar">${seg}<span class="sp"></span><span class="d">${n} ป้าย · ${Math.ceil(n / per)} หน้า</span><button class="btn pri" data-ts="pdf" ${T.busy || !n ? 'disabled' : ''}>ดาวน์โหลด PDF ป้าย</button></div>`;
  const prev = T.imgs ? `<div class="tsprev">${T.imgs.map(s => `<img src="${s}" alt="ตัวอย่างป้าย">`).join('')}</div>${R.length > 6 ? `<p class="d" style="margin:8px 0 0">แสดงตัวอย่าง 6 รายการแรก</p>` : ''}` : `<button class="btn sm" data-ts="prev">ดูตัวอย่างป้าย</button>`;
  return '<div class="rxv">' + h + err + busy
    + panel(`ไฟล์ ${T.file}`, `<p style="margin:0 0 10px">Transfer <b class="mono">${esc(trs.join(', '))}</b> · ${R.length} รายการ</p>${bar}`, { r: `<button class="btn sm" data-ts="clear">ล้าง</button>` })
    + panel('ตัวอย่างป้าย', prev)
    + panel('รายการ', tbl, { flush: true })
    + '<p class="d">ตอนสั่งพิมพ์ ให้เลือกขนาดจริง (Actual size / 100%) ไม่ย่อให้พอดีหน้า</p></div>';
};

document.addEventListener('change', e => {
  if (e.target.id === 'tsxl' && e.target.files[0]) { tsImport(e.target.files[0]); e.target.value = ''; return; }
  if (e.target.classList && e.target.classList.contains('tsn')) { const r = T.rows[+e.target.dataset.tsi]; if (!r) return; let v = parseInt(e.target.value, 10); if (!(v >= 0)) v = 1; r.n = Math.min(99, v); render(); }
});
document.addEventListener('click', e => {
  const b = e.target.closest('[data-ts]'); if (!b || b.disabled) return; e.preventDefault();
  const a = b.dataset.ts;
  if (a === 'pdf') return tsPdf();
  if (a.startsWith('lay:')) { T.lay = a.slice(4); render(); return; }
  if (a === 'prev') { (document.fonts ? document.fonts.ready : Promise.resolve()).then(async () => { const lg = logo(); if (lg && !lg.complete) await lg.decode().catch(() => {}); T.imgs = T.rows.slice(0, 6).map(r => drawTransfer(r).toDataURL('image/png')); render(); }); return; }
  if (a === 'clear') { if (confirm('ล้างรายการ Transfer ที่อัปโหลด?')) { T.rows = []; T.file = ''; T.err = ''; T.imgs = null; render(); } }
});

/* ---------- hook into the app (Admin menu, after "รับเข้า") ---------- */
IC.tsrc = '<path d="M3 7h13l-3-3M21 17H8l3 3"/><path d="M16 7l-3 3M8 17l3-3"/>';
const at = NAV[0].items.findIndex(i => i[0] === 'receiving');
NAV[0].items.splice(at >= 0 ? at + 1 : NAV[0].items.length, 0, ['tsrc', 'Transfer SRC']);
GROUP.tsrc = NAV[0].g; TITLE.tsrc = 'Transfer SRC';
const st = document.createElement('style');
st.textContent = `
.tserr{background:var(--rb);color:var(--r);border-radius:10px;padding:10px 12px;font-weight:600;margin-bottom:12px}
.tsbar{display:flex;flex-wrap:wrap;gap:10px;align-items:center}.tsbar .sp{flex:1}
.tsseg{display:inline-flex;flex-wrap:wrap;gap:4px;background:#e9edf3;border-radius:10px;padding:3px}.tsseg button{border:0;background:transparent;border-radius:8px;padding:8px 12px;font:inherit;font-size:14px;font-weight:600;color:var(--mut);cursor:pointer}.tsseg button.on{background:#fff;color:var(--ink);box-shadow:0 1px 2px rgba(0,0,0,.08)}
.tsw{overflow-x:auto;-webkit-overflow-scrolling:touch}.tst{min-width:720px;width:100%;border-collapse:collapse;font-size:14px}.tst th,.tst td{padding:8px 12px;border-bottom:1px solid var(--line);text-align:left;vertical-align:middle}.tst th{font-size:12px;color:var(--mut);font-weight:600;background:#f6f8fb}.tst .mono{font-family:"IBM Plex Mono",ui-monospace,monospace;white-space:nowrap}.tst .num{text-align:right}
.tsn{width:60px;height:36px;border:1px solid #b9c1ce;border-radius:8px;text-align:center;font:inherit;font-size:15px}
.tsprev{display:grid;grid-template-columns:repeat(auto-fill,minmax(260px,1fr));gap:12px}.tsprev img{width:100%;height:auto;border:1px solid var(--line);border-radius:6px;background:#fff}
`;
document.head.appendChild(st);
/* the page was drawn before this file loaded: open #tsrc now, or redraw so the menu shows the new item */
/* index.html already changed an unknown #tsrc to #overview, so look at the address the page was opened with */
const opened = (() => { try { return (performance.getEntriesByType('navigation')[0] || {}).name || ''; } catch(e) { return ''; } })();
try { if (location.hash === '#tsrc' || (/#tsrc$/.test(opened) && location.hash === '#overview')) go('tsrc', false); else if (window.DSS.S.mode !== 'staff') render(); } catch(e) {}
})();
