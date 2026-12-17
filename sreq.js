/* Digital Stock - "แจ้งปัญหาสต็อก" (was "แจ้งขอ"): staff report a stock problem with the real count
   Staff:  home tile "แจ้งปัญหาสต็อก" > search / scan item > ใกล้หมด / หมดแล้ว / ยอดไม่ตรง / หาไม่เจอ / ชำรุด + count (required) > send
           One form for everything: an item on the Consumables list goes to Store, any other item (production part) to Planning.
   Admin:  menu "แจ้งปัญหาสต็อก", tabs Store (consumables: รับทราบ > เปิด PR แล้ว > สั่งแล้ว > ของมาแล้ว)
           and Planning (all items: รับเรื่อง > จัดการแล้ว + ผล > ปิดเรื่อง). Login role store = Store tab, planning = Planning tab
           (consumables there are view only), supervisor = both. "ส่งให้อีกฝั่ง" moves a report Store <-> Planning.
   Server: Code.gs srAdd / srSet / srSide (tabs StockReq + Consumables). Loaded after the main script of index.html and uses its helpers. */
(function(){
if (!window.DSS) return;
const { S, W, P, NAV, GROUP, TITLE, IC, SY, AUTH, esc, sTop, nf, master, newId, head, panel, dKey, AuthError, sheetGet, sheetPost } = window.DSS;
const SR = { rows:[], items:[], ih:'', prs:[], prAt:'', prFile:'', at:0, busy:false, err:'', srv:null, cat:'', q:'', pick:'', kind:'', qty:'', note:'', want:'', urg:'', why:'', job:'', msg:'', tab:'new', ok:null, sending:false, at2:'', pf:'all', resFor:'' };
const FRESH = {q:'', pick:'', kind:'', qty:'', note:'', want:'', urg:'', why:'', job:'', msg:''};   /* an empty form */
const SR_CAT = { consum:{n:'วัสดุสิ้นเปลือง', en:'Consumables', c:'#b4530a', sub:'ถุงมือ เทป กระดาษทราย น็อต แหวน ฯลฯ'}, part:{n:'พาร์ทผลิต', en:'Production parts', c:'#1f56b8', sub:''} };
const catInfo = c => SR_CAT[c] || {n:c, en:'', c:'#5a6577', sub:''};
const SR_ST = { new:['แจ้งใหม่','r'], ack:['รับเรื่องแล้ว','a'], pr:['เปิด PR แล้ว','b'], ordered:['สั่งแล้ว','b'], recv:['ของมาแล้ว','g'], cancel:['ยกเลิก','n'], moved:['ย้ายตำแหน่งแล้ว','g'], done:['จัดการแล้ว','b'], closed:['ปิดเรื่อง','g'] };
const NEXT = { new:'ack', ack:'pr', pr:'ordered', ordered:'recv' };                 /* Store (consumables) */
const NEXT_P = { new:'ack', ack:'done', done:'closed' };                              /* Planning (production parts) */
const RES = ['สั่งซื้อ / เร่งของแล้ว', 'ปรับยอด SL8 แล้ว', 'ย้าย / แก้ตำแหน่งแล้ว', 'ตรวจแล้ว ไม่ใช่ปัญหา', 'อื่นๆ (ดูหมายเหตุ)'];
const isOpen = r => r.status!=='recv' && r.status!=='cancel' && r.status!=='moved' && r.status!=='closed';
const stChip = s => { const x = SR_ST[s] || [s||'-','n']; return `<span class="chip c-${x[1]}">${esc(x[0])}</span>`; };
/* problem kinds: [Thai, chip colour, short help]. move = แจ้งย้ายตำแหน่ง from the Stock Inquiry page */
const KIND = { low:['ใกล้หมด','a','ยังมีเหลืออยู่บ้าง'], out:['หมดแล้ว','r','ไม่มีเหลือเลย'], diff:['ยอดไม่ตรง','a','นับได้ไม่ตรงกับระบบ'], lost:['หาไม่เจอ / ผิดที่','r','ไม่อยู่ที่ตำแหน่งในระบบ'], dmg:['ชำรุด','r','ของเสีย ใช้ไม่ได้'], oth:['ปัญหาอื่น','n','เขียนในหมายเหตุ'], move:['ย้ายตำแหน่ง','b',''] };
const KRANK = { low:1, oth:2, diff:2, dmg:3, lost:4, out:5 };
const STAFF_KINDS = ['low','out','diff','lost','dmg','oth'];
/* Planning asks Store to check a report (ask*), Store replies (ans*). wait = asked, no reply yet */
const askSt = r => !r.ask ? '' : r.ansAt ? 'ans' : 'wait';
const askChip = r => { const s = askSt(r); return s==='wait' ? '<span class="chip c-a">รอ Store ตรวจ</span>' : s==='ans' ? '<span class="chip c-g">Store ตอบแล้ว</span>' : ''; };
const ANS = ['นับแล้ว ยอดตามที่ใส่', 'เจอที่ตำแหน่งอื่น', 'หาไม่เจอ', 'ชำรุด', 'อื่นๆ (ดูหมายเหตุ)'];
const canAsk = () => myRole()==='supervisor' || myRole()==='planning';
const canAns = () => myRole()!=='planning';
const tasks = () => SR.rows.filter(r=>!r._pend && isOpen(r) && askSt(r)==='wait');
const kindChip = k => { const x = KIND[k] || KIND.low; return `<span class="chip c-${x[1]}">${esc(x[0])}</span>`; };
const kindTh = k => (KIND[k] || KIND.low)[0];
/* who handles it: consumable (on the Consumables list) = Store, anything else = Planning. Same rule as Code.gs srSide_ */
const sideOf = r => r.cat==='part' ? 'plan' : 'store';
const catOf = code => SR.items.some(x=>x[0].toUpperCase()===String(code||'').toUpperCase()) ? 'consum' : 'part';
const sideChip = r => sideOf(r)==='plan' ? '<span class="chip c-b">พาร์ทผลิต</span>' : '<span class="chip c-a">สิ้นเปลือง</span>';
/* login role for this page: store / planning see their own side, supervisor (or no login set up) sees everything */
const myRole = () => AUTH.role==='store' || AUTH.role==='planning' ? AUTH.role : 'supervisor';
const canAct = r => { const m = myRole(); return m==='supervisor' || (m==='store' && sideOf(r)==='store') || (m==='planning' && sideOf(r)==='plan'); };
const num = v => v===''||v==null||isNaN(+v) ? null : +v;
const fmtT = t => { const d = new Date(t); return isNaN(d) ? esc(t||'') : `${d.getDate()}/${d.getMonth()+1} ${String(d.getHours()).padStart(2,'0')}:${String(d.getMinutes()).padStart(2,'0')}`; };
/* a count is "far" from SL8 when it differs by 10% or more (and at least 1) */
const far = r => { const q = num(r.qty), s = num(r.sl8); return q!=null && s!=null && Math.abs(q-s) >= Math.max(1, s*0.1); };
/* open request of an item: low / out (openFor) and a location move (openMove) are kept apart, like on the server */
const openFor = code => SR.rows.find(r=>isOpen(r) && r.kind!=='move' && String(r.item).toUpperCase()===String(code).toUpperCase());
const openMove = code => SR.rows.find(r=>isOpen(r) && r.kind==='move' && String(r.item).toUpperCase()===String(code).toUpperCase());
const mine = () => { let ids = []; try { ids = JSON.parse(localStorage.getItem('dss-srmine')||'[]'); } catch(e) {} return new Set(ids); };
const addMine = id => { const s = [...mine(), id].slice(-200); try { localStorage.setItem('dss-srmine', JSON.stringify(s)); } catch(e) {} };
try { const c = JSON.parse(localStorage.getItem('dss-sr')||'null'); if (c && Array.isArray(c.items)) Object.assign(SR, {items:c.items, ih:c.ih||'', rows:c.rows||[], prs:c.prs||[], prAt:c.prAt||'', prFile:c.prFile||''}); } catch(e) {}
const cacheSave = () => { try { localStorage.setItem('dss-sr', JSON.stringify({items:SR.items, ih:SR.ih, rows:SR.rows, prs:SR.prs, prAt:SR.prAt, prFile:SR.prFile})); } catch(e) {} };

/* ---------- PR lines (SL8 Purchase Order Requisition Lines export, imported once a day) ----------
   An item shows a green "PR M69... · เปิด d/m" while the PR waits, then "PO ..." once SL8 converted it.
   Gone once SL8 On Hand shows Ordered > 0 (the server keeps that as done), after 30 days, or past the PO due date. */
const ordOf = code => { const m = master(code); return m && m[7] !== 'Master' ? +m[4] || 0 : 0; };
function prOf(code){
  const K = String(code||'').toUpperCase(); if (!K || ordOf(code) > 0) return null;
  const ls = SR.prs.filter(x=>String(x[2]).toUpperCase()===K); if (!ls.length) return null;
  const open = ls.filter(x=>!/^converted$/i.test(x[5])), pick = (open.length ? open : ls).slice().sort((a,b)=>String(b[1]).localeCompare(String(a[1])))[0];
  return { pr:pick[0], date:pick[1], qty:pick[3], uom:pick[4], status:pick[5], po:open.length ? '' : pick[6], due:pick[7]||'', n:ls.length };
}
const dm = d => { const m = /^(\d{4})-(\d\d)-(\d\d)/.exec(d||''); return m ? `${+m[3]}/${+m[2]}` : esc(d||''); };
const prChip = p => !p ? '' : p.po
  ? `<span class="chip c-b prchip" title="PR ${esc(p.pr)} แปลงเป็น PO แล้ว รอ Ordered ขึ้นใน SL8${p.due?' · กำหนดส่ง '+dm(p.due):''}">PO ${esc(p.po)} · PR ${dm(p.date)}</span>`
  : `<span class="chip c-g prchip" title="${esc(p.status)} · ${esc(p.qty)} ${esc(p.uom||'')}">PR ${esc(p.pr)} · เปิด ${dm(p.date)}</span>`;

/* ---------- data ---------- */
async function srLoad(manual){
  if (!SY.on || SR.busy || document.body.classList.contains('locked')) return; SR.busy = true;
  try {
    const j = await sheetGet('sreq=1' + (SR.ih ? '&ih=' + encodeURIComponent(SR.ih) : ''));
    if (!j.sreq) { SR.srv = false; SR.err = 'Apps Script ยังไม่มีส่วน "แจ้งปัญหาสต็อก" ให้หัวหน้าวาง Code.gs ตัวใหม่ แล้ว Deploy เป็น New version'; return; }
    SR.srv = true; SR.err = '';
    const before = JSON.stringify([SR.rows, SR.ih, SR.prs]);
    if (Array.isArray(j.items)) { SR.items = j.items; SR.ih = j.ih || ''; }
    if (Array.isArray(j.prs)) { SR.prs = j.prs; SR.prAt = j.prAt || ''; SR.prFile = j.prFile || ''; }
    const pend = SR.rows.filter(r=>r._pend && !(j.reqs||[]).some(x=>x.id===r.id)), nt0 = tasks().length;
    SR.rows = (j.reqs||[]).concat(pend); SR.at = Date.now(); cacheSave(); navBadge(); bellDraw();
    const nt = tasks().length; if (canAns() && SR.seen && nt > nt0) toast(`มีงานใหม่จาก Planning ${nt - nt0} เรื่อง กดกระดิ่งมุมขวาบนเพื่อดู`); SR.seen = true;
    if (before !== JSON.stringify([SR.rows, SR.ih, SR.prs]) || manual) redraw();
    if (manual) toast('อัปเดตรายการแจ้งปัญหาแล้ว');
  } catch(e) { SR.err = e instanceof AuthError ? '' : 'โหลดรายการแจ้งปัญหาไม่ได้: ' + (e.message||e); if (manual && SR.err) toast(SR.err); }
  finally { SR.busy = false; }
}
function redraw(){
  const a = document.activeElement, typing = a && /INPUT|TEXTAREA|SELECT/.test(a.tagName);
  if (typing || document.querySelector('.modal:not([hidden])')) return;
  if ((S.mode==='staff' && (W.flow==='sreq' || W.flow==='item')) || S.mode!=='staff') { if (S.page==='cctl' && CC.dd) return; render(); }
}
function navBadge(){
  const it = NAV[0].items.find(x=>x[0]==='sreq'); if (it) { const n = SR.rows.filter(r=>(r.status==='new' && canAct(r)) || (myRole()==='store' && askSt(r)==='wait' && isOpen(r)) || (myRole()==='planning' && askSt(r)==='ans' && isOpen(r) && sideOf(r)==='plan')).length; it[2] = n || ''; it[3] = n ? 'warn' : ''; }
  const ct = NAV[0].items.find(x=>x[0]==='cctl'); if (ct && typeof ccRows==='function') { const n = ccRows().filter(r=>r.st==='urgent' && !r.pr).length; ct[2] = n || ''; ct[3] = n ? 'warn' : ''; }
}

/* ---------- staff: one page, top to bottom: 1 item (suggestions while typing) > 2 low / out > 3 real count > send ---------- */
const SVG = {
  box:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 7l9-4 9 4v10l-9 4-9-4z"/><path d="M12 11v10M3 7l9 4 9-4"/></svg>',
  list:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 6h13M8 12h13M8 18h13"/><circle cx="4" cy="6" r="1"/><circle cx="4" cy="12" r="1"/><circle cx="4" cy="18" r="1"/></svg>'
};
/* full item list (item-master.json): the On Hand import drops items with 0 stock, and those are exactly the ones staff report */
let ALL = null, allP = null;
function loadAll(){ if (ALL || allP) return; allP = fetch('item-master.json').then(r=>r.ok?r.json():[]).then(a=>{ ALL = new Map(a.map(r=>[String(r[0]).trim().toLowerCase(), [String(r[0]), String(r[1]||''), String(r[2]||'')]])); }).catch(()=>{ ALL = new Map(); }).then(()=>{ const i = document.getElementById('srq'); if (i && document.activeElement===i) sugShow(); }); }
const fromAll = c => ALL ? ALL.get(String(c).trim().toLowerCase()) || null : null;
/* item info: the consumable list first, then the SL8 / Master item list, then the full list */
const info = code => { const c = String(code||'').trim().toUpperCase(); if (!c) return null;
  const x = SR.items.find(r=>r[0].toUpperCase()===c); if (x) return [x[0], x[1] || (master(x[0])||[])[1] || '', x[2] || (master(x[0])||[])[2] || '', true];
  const m = master(c) || fromAll(c); return m ? [m[0], m[1]||'', m[2]||'', false] : null; };
const descOf = r => r.desc || (master(r.item)||[])[1] || '';
const locOf = code => { const m = master(code); return m && m[5] && !/^stock$/i.test(m[5]) ? m[5] : ''; };
/* every location known for an item: SL8 list first, then Master / Part Data (LOC) */
const locAll = code => { const m = master(code); if (!m) return '';
  const a = [m[5], m.all].join(' / ').split(/\s*\/\s*/).map(s=>s.replace(/\s+/g,' ').trim()).filter(s=>s && !/^stock$/i.test(s));
  return [...new Set(a)].join(' / '); };
/* the system's Min / Max row of a consumable (ควบคุมวัสดุสิ้นเปลือง), null when the item has no usage data */
const ccOf = code => { const K = String(code||'').toUpperCase(); return K ? ccRows().find(r=>r.item.toUpperCase()===K) || null : null; };
/* an order already on the way: a PR / PO from the PR file, or SL8 Ordered > 0 */
const onOrder = code => { const p = prOf(code), o = ordOf(code); return p ? (p.po ? `PO ${p.po}` : `PR ${p.pr}`) : o > 0 ? `SL8 Ordered ${nf(o)}` : ''; };
function srSuggest(q){
  q = q.trim().toLowerCase(); if (!q) return [];
  const a = [], b = [], c = [], seen = new Set();
  SR.items.forEach(x=>{                                       /* consumables first, then every other item (production parts) */ const k = x[0].toLowerCase(), d = String(x[1]).toLowerCase();
    if (k.startsWith(q)) a.push(x); else if (k.includes(q)) b.push(x); else if (q.length>=2 && d.includes(q)) c.push(x); });
  const out = [...a.sort((x,y)=>x[0].localeCompare(y[0])), ...b, ...c].slice(0, 8).map(x=>{ seen.add(x[0].toUpperCase()); return [x[0], x[1]||(master(x[0])||[])[1]||'', x[2]||'']; });
  if (out.length < 8 && typeof window.rqSuggest === 'function') window.rqSuggest(q).forEach(r=>{ if (out.length < 8 && !seen.has(String(r[0]).toUpperCase())) { seen.add(String(r[0]).toUpperCase()); out.push([r[0], r[1]||'', r[2]||'']); } });
  if (out.length < 8 && ALL) { const a2 = [], b2 = [];
    for (const [k, r] of ALL) { if (seen.has(r[0].toUpperCase())) continue; if (k.startsWith(q)) a2.push(r); else if (k.includes(q) || (q.length>=2 && r[1].toLowerCase().includes(q))) b2.push(r); if (a2.length >= 8) break; }
    [...a2.sort((x,y)=>x[0].localeCompare(y[0])), ...b2].forEach(r=>{ if (out.length < 8 && !seen.has(r[0].toUpperCase())) { seen.add(r[0].toUpperCase()); out.push(r); } }); }
  out.sort((x,y)=>{ const p = r => r[0].toLowerCase().startsWith(q) ? 0 : 1; return p(x)-p(y) || (p(x)===0 ? x[0].localeCompare(y[0]) : 0); });
  return out;
}
const SUG = { list:[], hi:0 };
function sugShow(){
  const inp = document.getElementById('srq'), box = document.getElementById('srsug'); if (!inp || !box) return;
  SUG.list = SR.pick ? [] : srSuggest(inp.value); SUG.hi = 0;
  if (!SUG.list.length) { box.hidden = true; box.innerHTML = ''; return; }
  box.innerHTML = SUG.list.map((x,k)=>{ const o = openFor(x[0]);
    return `<button type="button" class="${k===0?'on':''}" data-srpick="${k}"><b class="mono">${esc(x[0])}</b><span>${esc(x[1])}</span><small>${o?`<span class="chip c-${o.kind==='low'?'a':'r'}">แจ้งแล้ว</span>`:esc(x[2])}</small></button>`; }).join('');
  box.hidden = false;
}
const sugHide = () => { const b = document.getElementById('srsug'); if (b) { b.hidden = true; b.innerHTML = ''; } SUG.list = []; };
function pickCode(text){
  const s = String(text||'').trim(); if (!s) return null;
  const i = info(s); if (i) return i[0];
  const up = s.toUpperCase(), hit = SR.items.filter(x=>x[0].length>=4 && up.includes(x[0].toUpperCase())).sort((a,b)=>b[0].length-a[0].length)[0];   /* a QR may hold a link or label text */
  if (hit) return hit[0];
  const m = /([A-Z0-9][A-Z0-9-]{3,})\s*$/i.exec(up.split(/[?#&=\/]/).pop() || ''); return m && info(m[1]) ? info(m[1])[0] : null;
}
function doPick(code){
  const i = info(code); if (!i) return toast('ไม่พบรหัสนี้ในรายการสินค้า');
  const c = ccOf(i[0]);
  Object.assign(SR, FRESH, {pick:i[0], q:i[0], want:c && c.sug ? String(c.sug) : '', ok:null}); sugHide(); render();
}
function srStaff(){ loadAll(); loadMaster(); return srPage(); }   /* one form for every item: no category step any more */
function srMine(){
  const m = mine(), list = SR.rows.filter(r=>m.has(r.id) || (AUTH.user && r.user===AUTH.user)).slice().reverse();
  if (!list.length) return '<p class="sfoot">ยังไม่มีรายการที่แจ้ง</p>';
  return `<div class="slist">${list.slice(0,40).map(r=>`<div class="srow ${isOpen(r)?'':'ok'}"><div><strong class="srcode mono" style="font-size:19px">${esc(r.item)}</strong><b>${esc(descOf(r)||'-')}</b><span>นับได้ ${esc(r.qty)} ${esc(r.uom||'')} · ${fmtT(r.time)} · ส่งให้ ${sideOf(r)==='plan'?'Planning':'Store'}</span><span>${kindChip(r.kind)} ${r.urg==='urgent'&&r.kind!=='move'?'<span class="chip c-r">ด่วน</span> ':''}${r._pend?'<span class="chip c-n">รอส่ง</span>':''}</span>${r.res?`<span>ผล: ${esc(r.res)}</span>`:''}</div><div class="sr">${stChip(r.status)}${r.pr?`<span class="mono">PR ${esc(r.pr)}</span>`:''}</div></div>`).join('')}</div>`;
}
/* ---------- งานจาก Planning: Planning asked Store to check an item; Store counts / looks and replies ---------- */
const itemLine = r => { const s = stockOf(r.item), loc = locAll(r.item);
  return `${loc?`ตำแหน่ง <b class="mono">${esc(loc)}</b> · `:''}On Hand ตอนนี้ <b class="mono">${s.oh==null?'-':nf(s.oh)}</b> ${esc(r.uom||'')}${r.sl8!==''&&r.sl8!=null?` · SL8 ตอนแจ้ง ${esc(r.sl8)}`:''}${r.qty!==''&&r.qty!=null?` · นับได้ตอนแจ้ง ${esc(r.qty)}`:''}`; };
function ansForm(r){
  const k = esc(r.id);
  return `<div class="sransf"><label class="srlbl">นับได้จริง${r.uom?` (${esc(r.uom)})`:''} <em class="srreq">ต้องใส่</em><input id="sraq-${k}" class="srin mono" type="number" inputmode="decimal" min="0" step="any" autocomplete="off"></label>
    <label class="srlbl">ผลการตรวจ <em class="srreq">ต้องใส่</em><select id="sras-${k}" class="srin"><option value="">เลือกผล</option>${ANS.map(x=>`<option>${esc(x)}</option>`).join('')}</select></label>
    <label class="srlbl">ตำแหน่งที่เจอ (ถ้าเจอที่อื่น)<input id="sral-${k}" class="srin mono" placeholder="เช่น G02-1-1" autocomplete="off" autocapitalize="characters"></label>
    <label class="srlbl">หมายเหตุ (ไม่ใส่ก็ได้)<input id="sran-${k}" class="srin" autocomplete="off"></label>
    <div class="srerr" id="srae-${k}" hidden></div>
    <button type="button" class="sbtn pri" data-sr="anssend:${k}"><b>ส่งกลับ Planning</b></button></div>`;
}
function srTasks(){
  const list = tasks().sort((a,b)=>String(a.askAt).localeCompare(String(b.askAt)));
  const done = SR.rows.filter(r=>askSt(r)==='ans').sort((a,b)=>String(b.ansAt).localeCompare(String(a.ansAt))).slice(0,10);
  const card = r => `<div class="srtask"><div class="srtaskh"><strong class="srcode mono">${esc(r.item)}</strong>${kindChip(r.kind)}</div><b>${esc(descOf(r)||'-')}</b>
    <span class="d">${itemLine(r)}</span>
    <div class="srask"><b>Planning:</b> ${esc(r.ask)}<small> · ${esc(r.askBy||'-')} ${fmtT(r.askAt)}</small></div>
    ${ansForm(r)}</div>`;
  return (list.length ? `<div class="shead"><span>รอตรวจ ${list.length} เรื่อง</span></div>${list.map(card).join('')}` : '<p class="sfoot">ไม่มีงานจาก Planning ค้าง</p>')
    + (done.length ? `<div class="shead"><span>ตอบแล้วล่าสุด</span></div><div class="slist">${done.map(r=>`<div class="srow ok"><div><strong class="srcode mono" style="font-size:17px">${esc(r.item)}</strong><span>${esc(r.ans)} · นับได้ ${esc(r.ansQty)}${r.ansLoc?` ที่ ${esc(r.ansLoc)}`:''}</span><span class="d">${esc(r.ansBy||'-')} ${fmtT(r.ansAt)}</span></div></div>`).join('')}</div>` : '');
}
async function ansSend(id){
  const r = SR.rows.find(x=>x.id===id); if (!r) return;
  const g = s => document.getElementById(s + '-' + id), e = g('srae');
  const q = String(g('sraq').value).trim(), ans = g('sras').value, loc = g('sral').value.trim().toUpperCase(), note = g('sran').value.trim();
  const bad = m => { if (e) { e.textContent = m; e.hidden = false; } };
  if (q==='' || isNaN(+q) || +q<0) return bad('ใส่จำนวนที่นับได้จริงก่อน (ไม่มีเลยใส่ 0)');
  if (!ans) return bad('เลือกผลการตรวจก่อน');
  if (ans==='เจอที่ตำแหน่งอื่น' && !loc) return bad('ใส่ตำแหน่งที่เจอก่อน');
  const old = {ans:r.ans, ansQty:r.ansQty, ansLoc:r.ansLoc, ansBy:r.ansBy, ansAt:r.ansAt};
  Object.assign(r, {ans: ans + (note ? ' · ' + note : ''), ansQty:+q, ansLoc:loc, ansBy:AUTH.user||'', ansAt:new Date().toISOString()}); navBadge(); bellDraw(); render();
  try { await sheetPost({action:'srAns', id, ans, qty:+q, loc, note}); toast(`ส่งผลตรวจ ${r.item} กลับ Planning แล้ว`); srLoad(); }
  catch(err) { Object.assign(r, old); navBadge(); bellDraw(); render(); if (!(err instanceof AuthError)) toast(/unknown action/i.test(err.message||'') ? 'Apps Script ยังเป็นตัวเก่า ให้หัวหน้าอัปเดต Code.gs ก่อน' : 'ส่งไม่สำเร็จ: ' + (err.message||err)); }
}
/* bell in the top bar: tasks from Planning waiting for Store (not shown to a Planning login) */
function bellDraw(){
  const host = document.getElementById('tuser'); if (!host) return;
  let b = document.getElementById('srbell');
  if (!canAns()) { if (b) b.remove(); return; }
  if (!b) { b = document.createElement('button'); b.id = 'srbell'; b.type = 'button'; b.className = 'srbell'; b.setAttribute('aria-label', 'งานจาก Planning'); b.dataset.sr = 'bell'; host.parentNode.insertBefore(b, host); }
  const n = tasks().length;
  b.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 16V11a6 6 0 0 1 12 0v5l2 2H4z"/><path d="M10 20a2 2 0 0 0 4 0"/></svg>${n?`<i>${n}</i>`:''}`;
  b.title = n ? `งานจาก Planning ${n} เรื่อง รอ Store ตรวจ` : 'ไม่มีงานจาก Planning';
  b.classList.toggle('on', !!n);
}
/* where the report goes, shown as soon as an item is picked */
const routeBox = code => catOf(code)==='consum'
  ? '<div class="srroute st"><b>วัสดุสิ้นเปลือง</b><span>ส่งให้ Store (Planning เห็นด้วย)</span></div>'
  : '<div class="srroute pl"><b>พาร์ทผลิต</b><span>ส่งให้ Planning</span></div>';
function srItemBox(){
  if (!SR.pick) return `<p class="srhint">พิมพ์รหัสหรือชื่อสินค้าอย่างน้อย 2 ตัวอักษร แล้วเลือกจากรายการที่ขึ้นมา หรือกดปุ่มกล้องเพื่อสแกน QR</p>`;
  const i = info(SR.pick) || [SR.pick,'','',false], o = openFor(i[0]), loc = locOf(i[0]);
  /* SL8 On Hand / Ordered from the last imported file, with its date (orange when it is not today's) */
  const s = stockOf(i[0]), at = SY.itemsAt || (IMv().meta && IMv().meta.at) || '', today = !!at && dKey(new Date(at))===dKey(new Date());
  const oh = s.oh==null ? '<span class="sroh">ไม่มียอด SL8 ของรายการนี้</span>'
    : `<span class="sroh">On Hand <b class="mono">${nf(s.oh)}</b> ${esc(i[2]||'')} · กำลังมา <b class="mono">${nf(s.ord||0)}</b>${at?` · <small class="${today?'':'iqold'}">ยอด ณ ${fmtT(at)}${today?'':' (ยังไม่ใช่ของวันนี้)'}</small>`:''}</span>`;
  return `<div class="sritem ${catOf(i[0])==='part'?'part':''}"><div><strong class="srcode mono">${esc(i[0])}</strong><b>${esc(i[1]||'-')}</b><span>${i[2]?'หน่วย '+esc(i[2]):''}${i[2]&&loc?' · ':''}${loc?'ตำแหน่ง <span style="white-space:nowrap">'+esc(loc)+'</span>':''}</span>${oh}</div><button type="button" class="btn sm" data-sr="clear">เปลี่ยนรายการ</button></div>
    ${routeBox(i[0])}
    ${o?`<div class="srnote">รายการนี้แจ้งไว้แล้วโดย <b>${esc(o.user||'-')}</b> เมื่อ ${fmtT(o.time)} · ${kindChip(o.kind)} · สถานะ ${stChip(o.status)}${o.pr?` · PR ${esc(o.pr)}`:''}<br>ส่งอีกครั้งได้ ระบบจะอัปเดตจำนวนในรายการเดิม ไม่เปิดรายการซ้ำ</div>`:''}`;
}
/* the count label and a hint per kind; SL8 On Hand is shown so a "ยอดไม่ตรง" report says how far off it is */
const qtyLbl = k => k==='lost' ? 'จำนวนที่หาเจอ' : k==='dmg' ? 'จำนวนที่ยังใช้ได้' : 'จำนวนที่เหลือจริง';
const cmpTxt = () => { const oh = SR.pick ? stockOf(SR.pick).oh : null, q = num(SR.qty), u = (info(SR.pick)||[])[2] || '';
  return oh==null ? 'ยังไม่มียอด SL8 ของรายการนี้' : `ระบบ (SL8) มี <b class="mono">${nf(oh)}</b>${q!=null?` · นับได้ <b class="mono">${nf(q)}</b> · ${q===oh?'ตรงกัน':q<oh?`<b style="color:var(--r)">ขาด ${nf(oh-q)}</b>`:`<b>เกิน ${nf(q-oh)}</b>`}`:''} ${esc(u)}`; };
function srSteps(){
  const on = !!SR.pick, k = SR.kind, out = k==='out', o = on && openFor(SR.pick), u = on ? (info(SR.pick)||[])[2] : '', cons = on && catOf(SR.pick)==='consum';
  const cmp = on && k==='diff' ? `<p id="srcmp" class="srhint" style="margin:8px 0 0">${cmpTxt()}</p>` : '';
  return `<fieldset class="srstep" ${on?'':'disabled'}><legend><i>2</i>ปัญหาที่พบ</legend>
      <div class="srkind k5">${STAFF_KINDS.map(x=>`<button type="button" class="sbtn sr-${x} ${k===x?'on':''}" data-sr="kind:${x}"><b>${esc(KIND[x][0])}</b><span>${esc(KIND[x][2])}</span></button>`).join('')}</div></fieldset>
    <fieldset class="srstep" ${on?'':'disabled'}><legend><i>3</i>${qtyLbl(k)}${u?` (${esc(u)})`:''} <em class="srreq">ต้องใส่</em></legend>
      <div class="sqty"><button type="button" data-sr="q:-1" aria-label="ลด" ${out?'disabled':''}>−</button><input id="srqty" type="number" inputmode="decimal" min="0" step="any" value="${esc(SR.qty)}" ${out?'readonly':''}><button type="button" data-sr="q:1" aria-label="เพิ่ม" ${out?'disabled':''}>+</button></div>
      ${cmp}
      <div class="srkind sm"><button type="button" class="sbtn ${SR.urg!=='urgent'?'srnorm on':''}" data-sr="urg:normal"><b>ปกติ</b></button><button type="button" class="sbtn ${SR.urg==='urgent'?'srout on':''}" data-sr="urg:urgent"><b>ด่วน</b><span>งานหยุดถ้าไม่มีของ</span></button></div>
      <label class="srlbl">Job ที่รอของ (ไม่ใส่ก็ได้)<input id="srjob" class="srin mono" value="${esc(SR.job)}" placeholder="เช่น J000123" autocomplete="off" autocapitalize="characters" spellcheck="false"></label>
      <label class="srlbl">หมายเหตุ (ไม่ใส่ก็ได้)<input id="srnote" class="srin" value="${esc(SR.note)}" placeholder="${k==='dmg'?'เช่น ชำรุด 3 ชิ้น สนิมขึ้น':k==='lost'?'เช่น หาที่ G01 ไม่เจอ':'เช่น ช่วงนี้ใช้เยอะ'}" autocomplete="off"></label></fieldset>
    ${cons ? srAsk(on) : ''}
    ${SR.msg?`<div class="srerr" role="alert">${esc(SR.msg)}</div>`:''}
    <button type="button" class="sbtn pri" data-sr="send" ${!on||SR.sending?'disabled':''}><b>${SR.sending?'กำลังส่ง...':o?'อัปเดตรายการเดิม':'ส่งแจ้งปัญหา'}</b></button>`;
}
/* step 4 (consumables only): ask the store to open a PR. Quantity to order (the system's suggestion up to Max, can be changed),
   and a reason when a PR / PO is already open for the item (so a second request is a decision, not an accident). */
function srAsk(on){
  const c = on ? ccOf(SR.pick) : null, u = on ? (info(SR.pick)||[])[2] : '', busy = on ? onOrder(SR.pick) : '';
  const hint = !on ? '' : !c ? 'รายการนี้ยังไม่มีข้อมูลยอดใช้ ระบบจึงไม่มีจำนวนแนะนำ' : c.sug ? `ระบบแนะนำ ${nf(c.sug)} ${esc(u||'')} (เติมให้ถึง Max ${f1(c.max)}${c.moq>0?` · ปัดตาม MOQ ${nf(c.moq)}`:''})` : `ยอดตอนนี้ยังไม่ถึงจุดสั่ง (Min ${f1(c.min)}) ใส่จำนวนเองได้ถ้าจำเป็น`;
  return `<fieldset class="srstep" ${on?'':'disabled'}><legend><i>4</i>ขอให้เปิด PR</legend>
      ${busy?`<div class="srnote srbusy"><b>มีการสั่งค้างอยู่แล้ว: ${esc(busy)}</b><br>ถ้ายังต้องการแจ้ง ต้องใส่เหตุผล</div>`:''}
      <label class="srlbl">จำนวนที่ขอให้สั่ง${u?` (${esc(u)})`:''} <span class="d">ไม่ใส่ก็ได้</span><input id="srwant" class="srin mono" type="number" inputmode="decimal" min="0" step="any" value="${esc(SR.want)}" autocomplete="off"></label>
      ${hint?`<p class="srhint" style="margin:4px 0 0">${hint}</p>`:''}
      ${busy?`<label class="srlbl">เหตุผลที่ต้องแจ้งอีก <em class="srreq">ต้องใส่</em><input id="srwhy" class="srin" value="${esc(SR.why)}" placeholder="เช่น ของที่สั่งไม่พอ / รอนานเกินไป" autocomplete="off"></label>`:''}</fieldset>`;
}
function srPage(){
  const ok = SR.ok, n = SR.rows.filter(r=>mine().has(r.id) && isOpen(r)).length;
  const top = sTop('แจ้งปัญหาสต็อก', 'ของหมด ยอดไม่ตรง หาไม่เจอ ชำรุด', SR.from ? 'sr:back' : 'home');
  const nt = canAns() ? tasks().length : 0;
  const tb = `<div class="srtabs"><button class="${SR.tab==='new'||!SR.tab?'on':''}" data-sr="tab:new">แจ้งใหม่</button><button class="${SR.tab==='mine'?'on':''}" data-sr="tab:mine">ที่ฉันแจ้ง${n?` <i>${n}</i>`:''}</button>${canAns()?`<button class="${SR.tab==='task'?'on':''}" data-sr="tab:task">งานจาก Planning${nt?` <i>${nt}</i>`:''}</button>`:''}</div>`;
  const warn = !SY.on ? '<div class="snote">ยังไม่ได้เชื่อม Google Sheet ใช้ "แจ้งปัญหาสต็อก" ไม่ได้</div>' : SR.err ? `<div class="snote">${esc(SR.err)}</div>` : '';
  if (SR.tab==='mine') return `<div class="swrap">${top}${tb}${warn}${srMine()}</div>`;
  if (SR.tab==='task' && canAns()) return `<div class="swrap">${top}${tb}${warn}${srTasks()}</div>`;
  return `<div class="swrap">${top}${tb}${warn}
    ${ok?`<div class="srok"><b>ส่งให้ ${ok.side==='plan'?'Planning':'Store'} แล้ว</b><span>${esc(ok.item)} ${esc(ok.desc||'')} · ${esc(kindTh(ok.kind))} · ${esc(qtyLbl(ok.kind))} ${esc(ok.qty)} ${esc(ok.uom||'')}${ok.want?` · ขอให้สั่ง ${esc(ok.want)}`:''}${ok.urg?' · ด่วน':''}${ok.job?` · Job ${esc(ok.job)}`:''}${ok.pend?' · ยังไม่มีเน็ต ระบบจะส่งให้เองเมื่อเชื่อมต่อได้':''}</span></div>`:''}
    <fieldset class="srstep"><legend><i>1</i>รหัสสินค้า</legend>
      <div class="srqwrap"><span class="camrow"><input id="srq" class="srin mono" value="${esc(SR.q)}" placeholder="พิมพ์รหัสหรือชื่อ เช่น FAC0124" autocomplete="off" autocapitalize="characters" spellcheck="false"><button type="button" class="scam" data-cam="srq" aria-label="สแกนด้วยกล้อง">📷</button></span><div id="srsug" class="srsug" hidden></div></div>
      <div id="sritembox">${srItemBox()}</div></fieldset>
    <div id="srsteps">${srSteps()}</div>
    <p class="sfoot"><button type="button" class="srlink" data-sr="mine">${SVG.list}ดูรายการที่ฉันแจ้ง</button></p></div>`;
}
const partial = () => { const a = document.getElementById('sritembox'), b = document.getElementById('srsteps'); if (a) a.innerHTML = srItemBox(); if (b) b.innerHTML = srSteps(); };
async function srSend(){
  const i = info(SR.pick); if (!i) { SR.msg = 'เลือกรหัสสินค้าก่อน'; return partial(); }
  const qi = document.getElementById('srqty'); if (qi) SR.qty = qi.value; srKeep();
  if (!SR.kind) { SR.msg = 'เลือกปัญหาที่พบก่อน (ข้อ 2)'; return partial(); }
  const q = String(SR.qty).trim(), cat = catOf(i[0]), cons = cat==='consum';
  if (q==='' || isNaN(+q) || +q<0) { SR.msg = `ใส่${qtyLbl(SR.kind)}ก่อน (ถ้าไม่มีเลย ใส่ 0)`; partial(); const f = document.getElementById('srqty'); if (f) f.focus(); return; }
  if (SR.kind==='low' && +q===0) { SR.msg = 'จำนวนเป็น 0 ให้เลือก "หมดแล้ว" แทน'; return partial(); }
  const w = cons ? String(SR.want).trim() : '';
  if (w!=='' && (isNaN(+w) || +w<0)) { SR.msg = 'จำนวนที่ขอให้สั่งไม่ถูกต้อง'; return partial(); }
  if (cons && onOrder(i[0]) && !SR.why.trim()) { SR.msg = 'มีการสั่งค้างอยู่แล้ว ใส่เหตุผลที่ต้องแจ้งอีกก่อน'; partial(); const f = document.getElementById('srwhy'); if (f) f.focus(); return; }
  const row = {id:newId(), cat, item:i[0], desc:i[1], uom:i[2], kind:SR.kind, qty:+q, note:SR.note.trim(), device:/Mobi|Android/i.test(navigator.userAgent)?'mobile':'pc',
    want:w===''||+w===0 ? '' : +w, urg:SR.urg==='urgent'?'urgent':'', why:cons ? SR.why.trim() : '', job:SR.job.trim().toUpperCase()};
  SR.msg = ''; SR.sending = true; partial();
  let pend = false;
  try { const j = await sheetPost({action:'srAdd', rows:[row]}); if (j.bad && j.bad.length) { SR.sending = false; SR.msg = 'ระบบไม่รับจำนวนนี้ ตรวจตัวเลขแล้วส่งใหม่'; return partial(); } }
  catch(e) {
    if (e instanceof AuthError) { SR.sending = false; return; }
    if (/unknown action/i.test(e.message||'')) { SR.sending = false; SR.msg = 'Apps Script ยังไม่มีส่วน "แจ้งปัญหาสต็อก" ให้หัวหน้าอัปเดต Code.gs ก่อน'; return partial(); }
    queue('srAdd', [row]); pend = true;                       /* offline: sent again by the normal sync */
  }
  addMine(row.id);
  const o = openFor(i[0]);
  if (o) { Object.assign(o, {qty:row.qty, kind:(KRANK[o.kind]||1) >= KRANK[row.kind] ? o.kind : row.kind, want:row.want!==''?row.want:o.want, urg:o.urg==='urgent'||row.urg?'urgent':'', why:[o.why, row.why].filter(Boolean).join(' / '), job:row.job||o.job||''}); addMine(o.id); }
  else SR.rows.push({...row, time:new Date().toISOString(), user:AUTH.user||'', status:'new', _pend:pend});
  Object.assign(SR, FRESH, {sending:false, ok:{item:i[0], desc:i[1], uom:i[2], kind:row.kind, qty:row.qty, want:row.want, urg:row.urg, job:row.job, side:o ? sideOf(o) : sideOf(row), pend}});
  navBadge(); cacheSave(); render(); window.scrollTo(0,0);
  if (!pend) setTimeout(()=>srLoad(), 800);
}
/* keep what was typed before a step is drawn again */
const srKeep = () => { const g = id => document.getElementById(id); if (g('srnote')) SR.note = g('srnote').value; if (g('srwant')) SR.want = g('srwant').value; if (g('srwhy')) SR.why = g('srwhy').value; if (g('srjob')) SR.job = g('srjob').value; };
const loadMaster = () => { const f = window.DSS.loadMA; if (typeof f==='function') try { f(); } catch(e) {} };
function srAct(cmd){
  const c = cmd.split(':')[0], a = cmd.slice(cmd.indexOf(':')+1);
  if (c==='tab') SR.tab = a;
  else if (c==='mine') { Object.assign(SR, {cat:'', tab:'mine'}); }
  else if (c==='cat') { loadMaster(); Object.assign(SR, FRESH, {cat:a, ok:null}); setTimeout(()=>{ const i = document.getElementById('srq'); if (i && !/Mobi|Android/i.test(navigator.userAgent)) i.focus(); }, 30); }
  else if (c==='back') { if (SR.from) { const f = SR.from; SR.from = ''; Object.assign(SR, FRESH, {cat:'', ok:null}); location.hash = '#item=' + encodeURIComponent(f); return; } Object.assign(SR, FRESH, {cat:'', ok:null}); }
  else if (c==='clear') { Object.assign(SR, FRESH); render(); const i = document.getElementById('srq'); if (i) i.focus(); return; }
  else if (c==='urg') { srKeep(); SR.urg = a==='urgent' ? 'urgent' : ''; return partial(); }
  else if (c==='mv') { SR.mv = {code:a, loc:'', qty:'', note:'', msg:'', sending:false}; render(); const f = document.getElementById('srmvloc'); if (f) { f.scrollIntoView({block:'center'}); if (!/Mobi|Android/i.test(navigator.userAgent)) f.focus(); } return; }
  else if (c==='mvx') { SR.mv = null; }
  else if (c==='mvsend') return mvSend();
  else if (c==='itemreq') {                                   /* Stock Inquiry > "แจ้งปัญหาสต็อก / ขอเปิด PR": the request form with the item filled in */
    loadMaster(); const x = SR.items.find(r=>r[0].toUpperCase()===a.toUpperCase());
    Object.assign(SR, {cat:x ? (x[3]||'consum') : 'consum', tab:'new', ok:null, from:a, mv:null}); W.flow = 'sreq'; history.replaceState(null, '', '#staff');
    doPick(a); window.scrollTo(0,0); return;
  }
  else if (c==='kind') { const i = document.getElementById('srqty'); if (i && SR.kind!=='out') SR.qty = i.value; srKeep(); const was = SR.kind; SR.kind = a; SR.msg = '';
    if (a==='out') { SR.qty = '0'; SR.urg = 'urgent'; }                 /* out of stock = urgent by default, can be set back to ปกติ */
    else { if (was==='out') SR.urg = ''; if (a==='lost' && SR.qty==='') SR.qty = '0'; else if (a!=='lost' && was==='out' && SR.qty==='0') SR.qty = ''; }
    partial(); if (a!=='out') { const f = document.getElementById('srqty'); if (f && !/Mobi|Android/i.test(navigator.userAgent)) f.focus(); } return; }
  else if (c==='bell') { go('staff'); W.flow = 'sreq'; Object.assign(SR, {tab:'task', from:''}); render(); window.scrollTo(0,0); return; }
  else if (c==='anssend') return ansSend(a);
  else if (c==='ask') return adminAsk(a);
  else if (c==='askx') { SR.askFor = ''; }
  else if (c==='add') { SR.add = SR.add ? null : {rows:[{code:'',kind:'diff',msg:''}], msg:'ตรวจนับยอดจริงแล้วแจ้งกลับ', err:'', sending:false}; SR.rep = false;
    if (SR.add) { loadMaster(); loadAll(); if (allP) allP.then(()=>{ if (SR.add) { addKeep(); render(); } }); } }
  else if (c==='addrow') { addKeep(); SR.add.rows.push({code:'',kind:SR.add.rows.length ? SR.add.rows[SR.add.rows.length-1].kind : 'diff',msg:''}); }
  else if (c==='addrm') { addKeep(); SR.add.rows.splice(+a, 1); if (!SR.add.rows.length) SR.add.rows.push({code:'',kind:'diff',msg:''}); }
  else if (c==='addpaste') { addKeep(); addPaste(); }
  else if (c==='addsend') return addSend();
  else if (c==='rep') { SR.rep = !SR.rep; SR.add = null; }
  else if (c==='rp') { SR.rp = a; }
  else if (c==='rk') { SR.rk = a; }
  else if (c==='repxl') return repExcel();
  else if (c==='at2') { SR.at2 = a; SR.resFor = ''; SR.rep = false; SR.add = null; }
  else if (c==='pf') { SR.pf = a; }
  else if (c==='res') { SR.resFor = a; }
  else if (c==='resx') { SR.resFor = ''; }
  else if (c==='resok') return adminRes(a);
  else if (c==='side') return adminSide(a);
  else if (c==='q') { const i = document.getElementById('srqty'); const v = Math.max(0, (+(i?i.value:SR.qty)||0) + (+a)); SR.qty = String(v); srKeep(); SR.msg = ''; return partial(); }
  else if (c==='send') return srSend();
  else if (c==='reload') return srLoad(true);
  else if (c==='af') { SR.af = a; }
  else if (c==='next' || c==='set') return adminSet(cmd);
  else if (c==='xl') return srExcel();
  render();
}
document.addEventListener('click', e=>{ const b = e.target.closest('[data-sr]'); if (!b || b.disabled) return; e.preventDefault(); srAct(b.dataset.sr); });
document.addEventListener('mousedown', e=>{ const b = e.target.closest('[data-srpick]'); if (!b) return; e.preventDefault(); const x = SUG.list[+b.dataset.srpick]; if (x) doPick(x[0]); });
document.addEventListener('input', e=>{
  const t = e.target;
  if (t.id==='srq') { SR.q = t.value; if (SR.pick && t.value.trim().toUpperCase()!==SR.pick.toUpperCase()) { Object.assign(SR, {pick:'', kind:'', qty:'', msg:''}); partial(); } if (SR.ok) { SR.ok = null; const k = document.querySelector('.srok'); if (k) k.remove(); } sugShow(); }
  if (t.id==='srqty') { SR.qty = t.value; if (SR.msg) { SR.msg = ''; const m = document.querySelector('.srerr'); if (m) m.remove(); } }
  if (t.id==='srnote') SR.note = t.value;
  if (t.id==='srjob') SR.job = t.value;
  if (t.id==='srqty') { const p = document.getElementById('srcmp'); if (p) p.innerHTML = cmpTxt(); }
  if (t.id==='srwant') SR.want = t.value;
  if (SR.mv && (t.id==='srmvloc' || t.id==='srmvqty' || t.id==='srmvnote')) { SR.mv[{srmvloc:'loc', srmvqty:'qty', srmvnote:'note'}[t.id]] = t.value; if (SR.mv.msg) { SR.mv.msg = ''; const m = document.querySelector('.iqmvf .srerr'); if (m) m.remove(); } }
  if (t.id==='srwhy') { SR.why = t.value; if (SR.msg) { SR.msg = ''; const m = document.querySelector('.srerr'); if (m) m.remove(); } }
});
document.addEventListener('keydown', e=>{
  const t = e.target;
  if (t.id==='srq') {
    const box = document.getElementById('srsug');
    if ((e.key==='ArrowDown' || e.key==='ArrowUp') && SUG.list.length) { e.preventDefault(); SUG.hi = (SUG.hi + (e.key==='ArrowDown'?1:-1) + SUG.list.length) % SUG.list.length; [...box.children].forEach((c,k)=>c.classList.toggle('on', k===SUG.hi)); return; }
    if (e.key==='Escape') return sugHide();
    if (e.key==='Enter' && !e.isComposing) { e.preventDefault(); const code = pickCode(t.value) || (SUG.list[SUG.hi]||[])[0]; if (code) doPick(code); else toast('ไม่พบรหัสนี้ในรายการสินค้า'); }
  }
  else if (t.id==='srqty' && e.key==='Enter') { e.preventDefault(); srSend(); }
  else if (t.id==='srmvloc' && e.key==='Enter') { e.preventDefault(); const f = document.getElementById('srmvqty'); if (f) f.focus(); }   /* after a scan: go to the count */
  else if (t.id==='srmvqty' && e.key==='Enter') { e.preventDefault(); mvSend(); }
});
document.addEventListener('focusout', e=>{ if (e.target.id==='srq') setTimeout(sugHide, 150); });

/* ---------- admin ---------- */
/* next status: Store side follows NEXT (PR flow), Planning side NEXT_P (รับเรื่อง > จัดการแล้ว > ปิดเรื่อง) */
const nextOf = r => sideOf(r)==='plan' ? NEXT_P[r.status] : NEXT[r.status];
async function adminSet(cmd, extra){
  const [c, id, st0] = cmd.split(':'), r = SR.rows.find(x=>x.id===id); if (!r) return;
  if (!canAct(r)) return toast(sideOf(r)==='plan' ? 'รายการพาร์ทผลิต ให้ Planning จัดการ' : 'รายการสิ้นเปลือง ให้ Store จัดการ');
  const st = c==='next' ? nextOf(r) : st0; if (!st || st===r.status) return;
  if (st==='done' && !(extra && extra.res)) { SR.resFor = id; return render(); }   /* choose the result first */
  let pr;
  if (st==='pr') { pr = prompt(`เลข PR ของ ${r.item} (ไม่ใส่ก็ได้)`, r.pr||''); if (pr===null) return; pr = pr.trim(); }
  if (st==='cancel' && !confirm(r.kind==='move' ? `ไม่อนุมัติการย้าย ${r.item} ไป ${r.newLoc}?` : `ยกเลิกรายการ ${r.item}?`)) return;
  if (st==='moved' && !confirm(`อนุมัติย้าย ${r.item}\nจาก ${r.oldLoc||'-'}\nไป ${r.newLoc}\n\nระบบจะแก้ตำแหน่งในแท็บ Locations (ตำแหน่งเดิมเก็บไว้ในหมายเหตุ)`)) return;
  const res = extra && extra.res, cmt = extra && extra.cmt;
  const old = {status:r.status, pr:r.pr, res:r.res}; Object.assign(r, {status:st}, pr!==undefined?{pr}:{}, res?{res}:{}); SR.resFor = ''; navBadge(); render();
  try { await sheetPost(Object.assign({action:'srSet', id, status:st}, pr!==undefined?{pr}:{}, res?{res}:{}, cmt?{cmt}:{})); toast(`${r.item}: ${SR_ST[st][0]}`);
    if (st==='moved') { SY.lk = ''; SY.lh = ''; }              /* the app loads the locations again at the next sync */
    srLoad(); }
  catch(e) { Object.assign(r, old); navBadge(); render(); if (!(e instanceof AuthError)) toast('บันทึกไม่สำเร็จ: ' + (e.message||e)); }
}
/* Planning: "จัดการแล้ว" needs a result (and a comment if wanted) */
function adminRes(id){
  const s = document.getElementById('srres'), m = document.getElementById('srcmt'), res = s ? s.value : '';
  if (!res) return toast('เลือกผลการจัดการก่อน');
  return adminSet('set:' + id + ':done', {res, cmt:m ? m.value.trim() : ''});
}
/* send a report to the other side (Store <-> Planning), e.g. staff picked a consumable that is really a production part */
async function adminSide(id){
  const r = SR.rows.find(x=>x.id===id); if (!r || !canAct(r)) return;
  const to = sideOf(r)==='plan' ? 'consum' : 'part', name = to==='part' ? 'Planning' : 'Store';
  const cmt = prompt(`ส่ง ${r.item} ให้ ${name} จัดการแทน\nหมายเหตุ (ไม่ใส่ก็ได้)`, ''); if (cmt===null) return;
  const old = {cat:r.cat, status:r.status}; Object.assign(r, {cat:to, status:'new'}); navBadge(); render();
  try { await sheetPost({action:'srSide', id, to, cmt:cmt.trim()}); toast(`ส่ง ${r.item} ให้ ${name} แล้ว`); srLoad(); }
  catch(e) { Object.assign(r, old); navBadge(); render(); if (!(e instanceof AuthError)) toast(/unknown action/i.test(e.message||'') ? 'Apps Script ยังเป็นตัวเก่า ให้หัวหน้าอัปเดต Code.gs ก่อน' : 'ส่งต่อไม่สำเร็จ: ' + (e.message||e)); }
}
/* admin tab: store = consumables only, plan = everything (sub filter all / part / consum). A store login sees only its tab. */
const adminTab = () => { const m = myRole(); return m==='store' ? 'store' : m==='planning' ? (SR.at2 || 'plan') : (SR.at2 || 'store'); };
function srTabRows(){
  const t = adminTab(), pf = SR.pf || 'all';
  return SR.rows.filter(r=>!r._pend && (t==='store' ? sideOf(r)==='store' : pf==='all' || (pf==='part' ? sideOf(r)==='plan' : sideOf(r)==='store')));
}
function srAdminRows(){
  const f = SR.af || 'open';
  return srTabRows().filter(r=>f==='all' || (f==='open' ? isOpen(r) : f==='far' ? isOpen(r) && far(r) : f==='wait' || f==='ans' ? isOpen(r) && askSt(r)===f : !isOpen(r)))
    .slice().sort((a,b)=>(isOpen(b)-isOpen(a)) || ((b.urg==='urgent')-(a.urg==='urgent')) || ((KRANK[b.kind]||0)-(KRANK[a.kind]||0)) || String(b.time).localeCompare(String(a.time)));
}
function srExcel(){
  const rows = srAdminRows(); if (!rows.length) return toast('ไม่มีรายการ');
  const aoa = [['แจ้งเมื่อ','หมวด','ผู้จัดการ','รหัส','ชื่อ','หน่วย','ปัญหา','นับได้','SL8 On Hand','ส่วนต่าง','SL8 Ordered','คนแจ้ง','สถานะ','ผลการจัดการ','PR','Job','หมายเหตุ','อัปเดตล่าสุด','อัปเดตโดย','ขอให้สั่ง','ความเร่งด่วน','เหตุผลที่แจ้งซ้ำ','ตำแหน่งเดิม','ตำแหน่งใหม่']]
    .concat(rows.map(r=>[fmtT(r.time), catInfo(r.cat==='part'?'part':'consum').n, sideOf(r)==='plan'?'Planning':'Store', r.item, descOf(r), r.uom, kindTh(r.kind), num(r.qty), num(r.sl8), num(r.diff), num(r.ordered), r.user, (SR_ST[r.status]||[r.status])[0], r.res||'', r.pr, r.job||'', r.note, fmtT(r.updAt), r.updBy, num(r.want), r.kind==='move'?'':r.urg==='urgent'?'ด่วน':'ปกติ', r.why||'', r.oldLoc||'', r.newLoc||'']));
  const tn = adminTab()==='store' ? 'Store' : 'Planning';
  loadXLSX().then(()=>{ const ws = XLSX.utils.aoa_to_sheet(aoa), wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, 'แจ้งปัญหาสต็อก'); XLSX.writeFile(wb, `แจ้งปัญหาสต็อก-${tn}-${dKey(new Date())}.xlsx`); }).catch(e=>toast(e.message||String(e)));
}
/* Import the Consumable control file. Sheet "Consumable": ITEM, Item Description, U/M, Vendor, LT, MOQ.
   Sheet "Data": monthly usage per item (only the months the file's own Total adds up) and the lead time used for safety stock.
   Unit Cost / Total Cost are never read. */
const MONTH = /^(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)/i;
const colNo = L => L.toUpperCase().split('').reduce((n,c)=>n*26 + c.charCodeAt(0) - 64, 0) - 1;
function readUsage(wb){
  for (const n of wb.SheetNames) {
    const ws = wb.Sheets[n], a = XLSX.utils.sheet_to_json(ws, {header:1, raw:true, defval:null});
    for (let h = 0; h < Math.min(10, a.length); h++) {
      const H = (a[h]||[]).map(v=>String(v==null?'':v).replace(/\s+/g,' ').trim().toLowerCase()), ci = H.indexOf('item');
      let mc = H.map((v,i)=>MONTH.test(v) ? i : -1).filter(i=>i>=0);
      if (ci < 0 || mc.length < 3) continue;
      const ti = H.indexOf('total'), li = H.indexOf('lt');
      if (ti >= 0) for (let r = h+1; r < Math.min(h+6, a.length); r++) {        /* use the same months as the file's Total formula, e.g. SUM(B3:J3) */
        const c = ws[XLSX.utils.encode_cell({r, c:ti})], m = c && c.f && /SUM\(\$?([A-Z]+)\$?\d+:\$?([A-Z]+)\$?\d+\)/i.exec(c.f);
        if (m) { const x = colNo(m[1]), y = colNo(m[2]); const k = mc.filter(i=>i>=x && i<=y); if (k.length) mc = k; break; }
      }
      const out = new Map();
      a.slice(h+1).forEach(r=>{ const it = String(r[ci]==null?'':r[ci]).trim(); if (!it || out.has(it.toUpperCase())) return;   /* first row wins, like XLOOKUP */
        out.set(it.toUpperCase(), {use: mc.map(i=>typeof r[i]==='number' && isFinite(r[i]) ? Math.round(r[i]*1e4)/1e4 : null), lt: li>=0 && typeof r[li]==='number' ? r[li] : ''}); });
      return {map: out, months: mc.map(i=>String(a[h][i]).trim()).join(',')};
    }
  }
  return null;
}
async function srImport(file){
  try {
    await loadXLSX(); const wb = XLSX.read(await file.arrayBuffer(), {type:'array', cellFormula:true});
    let rows = null; const U = readUsage(wb);
    for (const n of wb.SheetNames) {
      const a = XLSX.utils.sheet_to_json(wb.Sheets[n], {header:1, raw:false, defval:''});
      for (let h = 0; h < Math.min(10, a.length); h++) {
        const H = a[h].map(v=>String(v).replace(/\s+/g,' ').trim().toLowerCase()), ci = H.findIndex(v=>v==='item'), di = H.findIndex(v=>/description/.test(v)), ui = H.findIndex(v=>v==='u/m'||v==='uom'||v==='unit');
        if (ci<0 || di<0) continue;
        const vi = H.indexOf('vendor'), li = H.indexOf('lt'), qi = H.findIndex(v=>/^moq/.test(v));
        const seen = new Set(); rows = [];
        const val = (r,i) => { const v = i>=0 ? String(r[i]||'').trim() : ''; return /^#/.test(v) ? '' : v; };
        const n0 = (r,i) => { const v = val(r,i).replace(/,/g,''); return v!=='' && isFinite(+v) ? +v : ''; };
        a.slice(h+1).forEach(r=>{ const it = String(r[ci]||'').trim(); if (!it || /^#/.test(it) || seen.has(it.toUpperCase())) return; seen.add(it.toUpperCase());
          const m = master(it), d = val(r,di), u = val(r,ui), us = U && U.map.get(it.toUpperCase());
          rows.push([it, d || (m?m[1]:''), u || (m?m[2]:''), val(r,vi), n0(r,li), us ? us.lt : '', n0(r,qi), us ? JSON.stringify(us.use) : '', us ? U.months : '']); });
        break;
      }
      if (rows) break;
    }
    if (!rows || !rows.length) return toast('ไม่พบคอลัมน์ ITEM และ Item Description ในไฟล์');
    const nu = rows.filter(r=>r[7]).length;
    if (!confirm(`พบ ${rows.length} รายการ (มียอดใช้รายเดือน ${nu} รายการ${U?` · เดือน ${U.months.split(',')[0]}-${U.months.split(',').pop()}`:' · ไม่พบแท็บ Data'})\nเพิ่ม/อัปเดตในหมวด "วัสดุสิ้นเปลือง" ไม่ลบของเดิม\nไม่ส่งราคาหรือต้นทุน`)) return;
    const j = await sheetPost({action:'srItems', cat:'consum', rows});
    toast(`นำเข้าแล้ว: เพิ่ม ${j.added} · อัปเดต ${j.updated}`); SR.ih = ''; srLoad(true);
  } catch(e) { if (!(e instanceof AuthError)) toast('นำเข้าไม่สำเร็จ: ' + (e.message||e)); }
}
/* Import the PR lines export (PurchaseOrderRequisitionLinesExport). Reads only Requisition, Line, Date, Item, Status, PO,
   Ordered, U/M, Due Date: the cost columns (Requisition Cost, Plan Cost, Material, Freight ...) are never read. */
const ymd = v => { if (v instanceof Date && !isNaN(v)) return `${v.getFullYear()}-${String(v.getMonth()+1).padStart(2,'0')}-${String(v.getDate()).padStart(2,'0')}`;
  const s = String(v==null?'':v).trim(), m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})/.exec(s); return m ? `${m[3]}-${m[1].padStart(2,'0')}-${m[2].padStart(2,'0')}` : s.slice(0,10); };
/* PR rows of a workbook: the first sheet with Requisition and Item headers, or null */
function prRows(wb){
  for (const n of wb.SheetNames) {
    const a = XLSX.utils.sheet_to_json(wb.Sheets[n], {header:1, raw:true, defval:null});
    for (let h = 0; h < Math.min(10, a.length); h++) {
      const H = (a[h]||[]).map(v=>String(v==null?'':v).replace(/\s+/g,' ').trim().toLowerCase()), c = k => H.indexOf(k);
      const ri = c('requisition'), ii = c('item'); if (ri < 0 || ii < 0) continue;
      const li = c('line'), di = c('date'), si = c('status'), pi = c('po'), qi = c('ordered'), ui = c('u/m'), dd = c('due date');
      const v = (r,i) => i < 0 || r[i]==null ? '' : r[i];
      return a.slice(h+1).filter(r=>String(v(r,ri)).trim() && String(v(r,ii)).trim())
        .map(r=>[String(v(r,ri)).trim(), String(v(r,li)).trim(), ymd(v(r,di)), String(v(r,ii)).trim(), typeof v(r,qi)==='number' ? v(r,qi) : String(v(r,qi)).replace(/,/g,''), String(v(r,ui)).trim(), String(v(r,si)).trim(), String(v(r,pi)).trim(), ymd(v(r,dd))]);
    }
  }
  return null;
}
async function prPost(rows, file){
  const j = await sheetPost({action:'srPR', rows, file});
  if (j.ok === false) throw new Error(j.msg || j.error || 'นำเข้าไม่สำเร็จ');
  CC.key = ''; srLoad();
  return `PR: เพิ่ม ${j.added} · อัปเดต ${j.updated}${j.done?` · มี Ordered แล้ว ${j.done}`:''}`;
}
async function prImport(file){
  try {
    await loadXLSX(); const rows = prRows(XLSX.read(await file.arrayBuffer(), {type:'array', cellDates:true}));
    if (!rows || !rows.length) return toast('ไม่พบคอลัมน์ Requisition และ Item ในไฟล์');
    const wait = rows.filter(r=>!/^converted$/i.test(r[6])), ds = rows.map(r=>r[2]).filter(Boolean).sort();
    if (!confirm(`พบ ${rows.length} บรรทัด PR (${dm(ds[0])} - ${dm(ds[ds.length-1])})\nยังไม่เป็น PO ${wait.length} บรรทัด · เป็น PO แล้ว ${rows.length - wait.length} บรรทัด\nเพิ่ม/อัปเดต ไม่ลบของเดิม · ไม่ส่งราคาหรือต้นทุน`)) return;
    toast('นำเข้าแล้ว · ' + await prPost(rows, file.name));
  } catch(e) { if (!(e instanceof AuthError)) toast('นำเข้า PR ไม่สำเร็จ: ' + (e.message||e)); }
}
/* called by the daily import (แผนรับเข้า + OH) after On Hand is saved: imports the file's PR sheet when it has one */
window.srPrAuto = async file => {
  if (!SY.on || SR.srv === false) return '';
  await loadXLSX(); const rows = prRows(XLSX.read(await file.arrayBuffer(), {type:'array', cellDates:true}));
  return rows && rows.length ? await prPost(rows, file.name) : '';
};
document.addEventListener('change', e=>{ if ((e.target.id==='srxl' || e.target.id==='ccxl') && e.target.files[0]) { srImport(e.target.files[0]); e.target.value=''; }
  if (e.target.id==='prxl' && e.target.files[0]) { prImport(e.target.files[0]); e.target.value=''; } });
const prBtn = () => `<label class="btn sm" style="cursor:pointer" title="ไฟล์ PurchaseOrderRequisitionLinesExport จาก SL8 วันละครั้ง">นำเข้าไฟล์ PR<input id="prxl" type="file" accept=".xlsx,.xls" hidden></label>`;
const prSrc = () => SR.prAt ? `PR จากไฟล์ ${esc(SR.prFile||'')} (${fmtT(SR.prAt)})` : 'ยังไม่ได้นำเข้าไฟล์ PR';

/* ---------- Planning: send a report to Store to check (one at a time) ---------- */
async function adminAsk(id){
  const r = SR.rows.find(x=>x.id===id); if (!r || !canAsk()) return;
  if (SR.askFor !== id) { SR.askFor = id; return render(); }
  const f = document.getElementById('srask'), task = f ? f.value.trim() : '';
  if (!task) return toast('ใส่ข้อความถึง Store ก่อน เช่น นับใหม่ที่ตำแหน่ง ...');
  const old = {ask:r.ask, askBy:r.askBy, askAt:r.askAt, ans:r.ans, ansQty:r.ansQty, ansLoc:r.ansLoc, ansBy:r.ansBy, ansAt:r.ansAt};
  Object.assign(r, {ask:task, askBy:AUTH.user||'', askAt:new Date().toISOString(), ans:'', ansQty:'', ansLoc:'', ansBy:'', ansAt:''}); SR.askFor = ''; navBadge(); bellDraw(); render();
  try { await sheetPost({action:'srAsk', id, ask:task}); toast(`ส่ง ${r.item} ให้ Store ตรวจแล้ว`); srLoad(); }
  catch(e) { Object.assign(r, old); navBadge(); bellDraw(); render(); if (!(e instanceof AuthError)) toast(/unknown action/i.test(e.message||'') ? 'Apps Script ยังเป็นตัวเก่า ให้หัวหน้าอัปเดต Code.gs ก่อน' : 'ส่งไม่สำเร็จ: ' + (e.message||e)); }
}
const askCell = r => {
  if (!r.ask) return '';
  return `<div class="srask"><b>ถึง Store:</b> ${esc(r.ask)}<small> · ${esc(r.askBy||'-')} ${fmtT(r.askAt)}</small>${r.ansAt
    ? `<div class="srans"><b>Store ตอบ:</b> ${esc(r.ans)} · นับได้ <b class="mono">${esc(r.ansQty)}</b>${r.ansLoc?` ที่ <b class="mono">${esc(r.ansLoc)}</b>`:''}<small> · ${esc(r.ansBy||'-')} ${fmtT(r.ansAt)}</small></div>` : ''}</div>`;
};
/* ---------- Planning: add many items at once and send them all to Store to check ---------- */
const ADD_KINDS = ['diff','lost','dmg','oth','low','out'];
function addKeep(){
  const A = SR.add; if (!A) return;
  A.rows.forEach((x,i)=>{ const c = document.getElementById('sradc-'+i), k = document.getElementById('sradk-'+i), m = document.getElementById('sradm-'+i);
    if (c) x.code = c.value.trim().toUpperCase(); if (k) x.kind = k.value; if (m) x.msg = m.value.trim(); });
  const g = document.getElementById('sradmsg'); if (g) A.msg = g.value.trim();
}
function addPaste(){
  const p = document.getElementById('sradpaste'), A = SR.add; if (!p || !A) return;
  const codes = String(p.value).split(/[\s,;]+/).map(s=>s.trim().toUpperCase()).filter(Boolean);
  if (!codes.length) return toast('วางรหัสในช่องก่อน (หนึ่งรหัสต่อบรรทัด หรือคั่นด้วยเว้นวรรค)');
  const kind = (A.rows[A.rows.length-1]||{}).kind || 'diff';
  A.rows = A.rows.filter(x=>x.code);
  codes.forEach(c=>{ if (!A.rows.some(x=>x.code===c)) A.rows.push({code:c, kind, msg:''}); });
  if (!A.rows.length) A.rows.push({code:'', kind:'diff', msg:''});
}
function addPanel(){
  const A = SR.add;
  const rows = A.rows.map((x,i)=>{ const it = x.code ? info(x.code) : null, o = x.code ? openFor(x.code) : null, s = it ? stockOf(it[0]) : null;
    const st = !x.code ? '' : !it ? '<span class="chip c-r">ไม่พบรหัสนี้</span>'
      : `<b>${esc(it[1]||'-')}</b><div class="d">${locAll(it[0])?'ตำแหน่ง '+esc(locAll(it[0]))+' · ':''}On Hand ${s.oh==null?'-':nf(s.oh)} ${esc(it[2]||'')} · ${catOf(it[0])==='consum'?'สิ้นเปลือง':'พาร์ทผลิต'}${o?' · <span class="srwarn">มีเรื่องเปิดอยู่แล้ว จะรวมเข้าเรื่องเดิม</span>':''}</div>`;
    return `<tr><td><input id="sradc-${i}" class="srin mono" value="${esc(x.code)}" placeholder="รหัส" autocomplete="off" autocapitalize="characters" data-srad="1"></td>
      <td><select id="sradk-${i}" class="ccsel">${ADD_KINDS.map(k=>`<option value="${k}" ${x.kind===k?'selected':''}>${esc(KIND[k][0])}</option>`).join('')}</select></td>
      <td class="sradinfo">${st}</td>
      <td><input id="sradm-${i}" class="srin" value="${esc(x.msg)}" placeholder="ข้อความเฉพาะรายการนี้ (ไม่ใส่ก็ได้)" autocomplete="off"></td>
      <td><button class="btn sm" data-sr="addrm:${i}" aria-label="เอาแถวนี้ออก">✕</button></td></tr>`; }).join('');
  return `<div class="sradd"><div class="sraddh"><b>เพิ่มรายการให้ Store ตรวจ</b><span class="d">ใส่ได้หลายรายการ แล้วกดส่งทีเดียว · Store จะเห็นที่กระดิ่งมุมขวาบน</span></div>
    <label class="srlbl">ข้อความถึง Store (ใช้กับทุกรายการ) <em class="srreq">ต้องใส่</em><input id="sradmsg" class="srin" value="${esc(A.msg)}" autocomplete="off"></label>
    <div class="srtw"><table class="t srt sradt"><thead><tr><th style="width:150px">รหัส</th><th style="width:130px">ปัญหา</th><th>รายละเอียดไอเทม</th><th>ข้อความเพิ่ม</th><th></th></tr></thead><tbody>${rows}</tbody></table></div>
    <div class="sraddb"><button class="btn sm" data-sr="addrow">+ เพิ่มแถว</button>
      <details><summary class="srlink">วางรหัสหลายตัวทีเดียว</summary><textarea id="sradpaste" class="srin" rows="3" placeholder="FAC0004&#10;211-0145-T"></textarea><button class="btn sm" data-sr="addpaste">ใส่ในตาราง</button></details></div>
    ${A.err?`<div class="srerr">${esc(A.err)}</div>`:''}
    <div class="sraddb"><button class="btn pri" data-sr="addsend" ${A.sending?'disabled':''}>${A.sending?'กำลังส่ง...':`ส่งให้ Store ตรวจ (${A.rows.filter(x=>x.code).length} รายการ)`}</button><button class="btn" data-sr="add">ปิด</button></div></div>`;
}
async function addSend(){
  addKeep(); const A = SR.add; if (!A || A.sending) return;
  const list = A.rows.filter(x=>x.code);
  A.err = !A.msg ? 'ใส่ข้อความถึง Store ก่อน' : !list.length ? 'ใส่รหัสอย่างน้อย 1 รายการ' : '';
  const bad = list.filter(x=>!info(x.code)).map(x=>x.code); if (!A.err && bad.length) A.err = 'ไม่พบรหัส: ' + bad.join(', ') + ' (แก้หรือเอาแถวออกก่อน)';
  const dup = list.map(x=>x.code).filter((c,i,a)=>a.indexOf(c)!==i); if (!A.err && dup.length) A.err = 'รหัสซ้ำ: ' + [...new Set(dup)].join(', ');
  if (A.err) return render();
  const rows = list.map(x=>{ const it = info(x.code); return {id:newId(), cat:catOf(it[0]), item:it[0], desc:it[1], uom:it[2], kind:x.kind, qty:'', note:x.msg, device:'pc', ask:A.msg + (x.msg ? ' · ' + x.msg : '')}; });
  A.sending = true; render();
  try { const j = await sheetPost({action:'srAdd', rows});
    if (j.bad && j.bad.length) { A.sending = false; A.err = 'ระบบไม่รับ: ' + j.bad.join(', ') + ' (Code.gs อาจยังเป็นตัวเก่า)'; return render(); }
    toast(`ส่งให้ Store ตรวจแล้ว ${rows.length} รายการ${j.merged?` (รวมเข้าเรื่องเดิม ${j.merged})`:''}`); SR.add = null; SR.af = 'open'; srLoad(true); }
  catch(e) { A.sending = false; A.err = e instanceof AuthError ? '' : /unknown action/i.test(e.message||'') ? 'Apps Script ยังเป็นตัวเก่า ให้หัวหน้าอัปเดต Code.gs ก่อน' : 'ส่งไม่สำเร็จ: ' + (e.message||e); render(); }
}
/* ---------- รายงานปัญหาสต็อก: choose a period and a problem, see the summary, download Excel (no prices or costs) ---------- */
const REP_P = [['today','วันนี้'],['7','7 วัน'],['30','30 วัน'],['month','เดือนนี้'],['custom','กำหนดเอง']];
function repRange(){
  const p = SR.rp || '7', d0 = new Date(); d0.setHours(0,0,0,0);
  if (p==='today') return [d0, null];
  if (p==='month') return [new Date(d0.getFullYear(), d0.getMonth(), 1), null];
  if (p==='custom') { const a = SR.rf ? new Date(SR.rf + 'T00:00:00') : new Date(0), b = SR.rt ? new Date(SR.rt + 'T23:59:59') : null; return [a, b]; }
  const a = new Date(d0); a.setDate(a.getDate() - (+p - 1)); return [a, null];
}
function repRows(){
  const [a, b] = repRange(), k = SR.rk || 'all';
  return SR.rows.filter(r=>!r._pend && r.kind!=='move').filter(r=>{ const t = new Date(r.time); return !isNaN(t) && t >= a && (!b || t <= b); })
    .filter(r=>k==='all' || (k==='prob' ? !['low','out'].includes(r.kind) : r.kind===k))
    .filter(r=>{ const t = adminTab(), pf = SR.pf || 'all'; return t==='store' ? sideOf(r)==='store' : pf==='all' || (pf==='part' ? sideOf(r)==='plan' : sideOf(r)==='store'); })
    .sort((x,y)=>String(y.time).localeCompare(String(x.time)));
}
const daysOf = r => { if (isOpen(r)) return ''; const a = new Date(r.time), b = new Date(r.updAt); return isNaN(a)||isNaN(b) ? '' : Math.max(0, Math.round((b - a) / 864e5 * 10) / 10); };
const vendorOf = code => { const x = SR.items.find(i=>String(i[0]).toUpperCase()===String(code).toUpperCase()); return x ? x[4] || '' : ''; };
function repSum(rows){
  const g = {}; rows.forEach(r=>{ const k = r.kind; g[k] = g[k] || {n:0, open:0, done:0, diff:0, wait:0}; const x = g[k]; x.n++; isOpen(r) ? x.open++ : x.done++; x.diff += num(r.diff) || 0; if (askSt(r)==='wait' && isOpen(r)) x.wait++; });
  return Object.keys(g).sort((a,b)=>g[b].n-g[a].n).map(k=>[k, g[k]]);
}
function repTop(rows){
  const m = new Map(); rows.forEach(r=>{ const K = String(r.item).toUpperCase(), x = m.get(K) || {r, n:0, kinds:new Set(), diff:0}; x.n++; x.kinds.add(kindTh(r.kind)); x.diff += num(r.diff) || 0; m.set(K, x); });
  return [...m.values()].sort((a,b)=>b.n-a.n || a.diff-b.diff);
}
function repPanel(){
  const rows = repRows(), sum = repSum(rows), top = repTop(rows).filter(x=>x.n>1).slice(0,10), k = SR.rk || 'all', p = SR.rp || '7';
  const pick = `<div class="srrep1"><div class="srtabs sm">${REP_P.map(([v,l])=>`<button class="${p===v?'on':''}" data-sr="rp:${v}">${l}</button>`).join('')}</div>
    ${p==='custom'?`<span class="srrepd">จาก <input type="date" id="srrf" class="srin" value="${esc(SR.rf||'')}"> ถึง <input type="date" id="srrt" class="srin" value="${esc(SR.rt||'')}"></span>`:''}
    <select class="ccsel" id="srrk"><option value="all" ${k==='all'?'selected':''}>ทุกปัญหา</option><option value="prob" ${k==='prob'?'selected':''}>ยอดไม่ตรง / หาไม่เจอ / ชำรุด / อื่นๆ</option>${STAFF_KINDS.map(x=>`<option value="${x}" ${k===x?'selected':''}>${esc(KIND[x][0])}</option>`).join('')}</select>
    <button class="btn sm pri" data-sr="repxl">ดาวน์โหลด Excel รายงาน</button><button class="btn sm" data-sr="rep">ปิด</button></div>`;
  const st = sum.length ? `<table class="t srt srrept"><thead><tr><th>ปัญหา</th><th class="n">จำนวนเรื่อง</th><th class="n">ปิดแล้ว</th><th class="n">ค้าง</th><th class="n">รอ Store ตรวจ</th><th class="n">ส่วนต่างรวม</th></tr></thead><tbody>${sum.map(([kk,x])=>`<tr><td>${kindChip(kk)}</td><td class="n mono"><b>${x.n}</b></td><td class="n mono">${x.done}</td><td class="n mono">${x.open}</td><td class="n mono">${x.wait||''}</td><td class="n mono">${x.diff?(x.diff>0?'+':'')+nf(x.diff):'-'}</td></tr>`).join('')}
    <tr class="srrepsum"><td>รวม</td><td class="n mono"><b>${rows.length}</b></td><td class="n mono">${rows.filter(r=>!isOpen(r)).length}</td><td class="n mono">${rows.filter(isOpen).length}</td><td class="n mono">${rows.filter(r=>isOpen(r)&&askSt(r)==='wait').length||''}</td><td></td></tr></tbody></table>` : '<p class="d">ไม่มีเรื่องในช่วงนี้</p>';
  const tp = top.length ? `<div class="srreph">รายการที่ถูกแจ้งซ้ำ</div><table class="t srt srrept"><thead><tr><th>รหัส</th><th>ชื่อ</th><th class="n">ครั้ง</th><th>ปัญหา</th><th class="n">ส่วนต่างรวม</th></tr></thead><tbody>${top.map(x=>`<tr><td class="mono">${esc(x.r.item)}</td><td>${esc(descOf(x.r)||'-')}</td><td class="n mono"><b>${x.n}</b></td><td>${esc([...x.kinds].join(', '))}</td><td class="n mono">${x.diff?(x.diff>0?'+':'')+nf(x.diff):'-'}</td></tr>`).join('')}</tbody></table>` : '';
  const [a, b] = repRange();
  return `<div class="srrep"><div class="sraddh"><b>รายงานปัญหาสต็อก</b><span class="d">${dKey(a)==='1970-01-01'?'ทั้งหมด':`${a.getDate()}/${a.getMonth()+1}/${a.getFullYear()}`} ถึง ${b?`${b.getDate()}/${b.getMonth()+1}/${b.getFullYear()}`:'วันนี้'} · ${adminTab()==='store'?'Store':'Planning'} · Excel มีรายละเอียดไอเทมทุกเรื่อง ไม่มีราคา</span></div>${pick}${st}${tp}</div>`;
}
function repExcel(){
  const rows = repRows(); if (!rows.length) return toast('ไม่มีเรื่องในช่วงนี้');
  const [a, b] = repRange(), per = `${dKey(a)==='1970-01-01'?'ทั้งหมด':dKey(a)}_ถึง_${b?dKey(b):dKey(new Date())}`;
  const s1 = [['รายงานปัญหาสต็อก', per.replace(/_/g,' '), 'ออกเมื่อ ' + fmtT(new Date().toISOString()), 'โดย ' + (AUTH.user||'-')], [],
    ['ปัญหา','จำนวนเรื่อง','ปิดแล้ว','ค้าง','รอ Store ตรวจ','ส่วนต่างรวม (นับได้ − SL8)']]
    .concat(repSum(rows).map(([k,x])=>[kindTh(k), x.n, x.done, x.open, x.wait, x.diff]))
    .concat([['รวม', rows.length, rows.filter(r=>!isOpen(r)).length, rows.filter(isOpen).length, rows.filter(r=>isOpen(r)&&askSt(r)==='wait').length, '']]);
  const s2 = [['แจ้งเมื่อ','รหัส','ชื่อไอเทม','หน่วย','หมวด','ผู้จัดการ','ตำแหน่ง','Vendor','On Hand ตอนนี้','กำลังมา ตอนนี้','PR ค้าง','ปัญหา','ด่วน','นับได้ตอนแจ้ง','SL8 ตอนแจ้ง','ส่วนต่าง','ต่าง ≥10%','คนแจ้ง','Job','หมายเหตุ','ขอให้สั่ง','เหตุผลที่แจ้งซ้ำ','Planning สั่ง Store','สั่งโดย','สั่งเมื่อ','Store ตอบ','Store นับได้','เจอที่ตำแหน่ง','ตอบโดย','ตอบเมื่อ','สถานะ','ผลการจัดการ','PR','อัปเดตล่าสุด','อัปเดตโดย','ใช้เวลา (วัน)','ประวัติ']]
    .concat(rows.map(r=>{ const s = stockOf(r.item), pr = prOf(r.item);
      return [fmtT(r.time), r.item, descOf(r), r.uom, catInfo(r.cat==='part'?'part':'consum').n, sideOf(r)==='plan'?'Planning':'Store', locAll(r.item), vendorOf(r.item), s.oh, s.oh==null?'':s.ord||0, pr ? (pr.po ? 'PO ' + pr.po : 'PR ' + pr.pr) : '',
        kindTh(r.kind), r.urg==='urgent'?'ด่วน':'', num(r.qty), num(r.sl8), num(r.diff), far(r)?'ไม่ตรง':'', r.user, r.job||'', r.note||'', num(r.want), r.why||'',
        r.ask||'', r.askBy||'', r.askAt?fmtT(r.askAt):'', r.ans||'', num(r.ansQty), r.ansLoc||'', r.ansBy||'', r.ansAt?fmtT(r.ansAt):'',
        (SR_ST[r.status]||[r.status])[0], r.res||'', r.pr||'', fmtT(r.updAt), r.updBy||'', daysOf(r), r.log||'']; }));
  const s3 = [['รหัส','ชื่อไอเทม','หน่วย','ตำแหน่ง','On Hand ตอนนี้','จำนวนครั้งที่ถูกแจ้ง','ปัญหาที่พบ','ส่วนต่างรวม','ยังค้าง']]
    .concat(repTop(rows).map(x=>{ const s = stockOf(x.r.item); return [x.r.item, descOf(x.r), x.r.uom, locAll(x.r.item), s.oh, x.n, [...x.kinds].join(', '), x.diff, rows.filter(r=>r.item===x.r.item && isOpen(r)).length]; }));
  loadXLSX().then(()=>{ const wb = XLSX.utils.book_new();
    const w1 = XLSX.utils.aoa_to_sheet(s1); w1['!cols'] = [{wch:22},{wch:14},{wch:10},{wch:8},{wch:14},{wch:24}];
    const w2 = XLSX.utils.aoa_to_sheet(s2); w2['!cols'] = s2[0].map((h,i)=>({wch: i===2 ? 36 : i===36 ? 60 : [19,22,25].includes(i) ? 30 : 12})); w2['!autofilter'] = {ref: XLSX.utils.encode_range({s:{r:0,c:0}, e:{r:s2.length-1, c:s2[0].length-1}})};
    const w3 = XLSX.utils.aoa_to_sheet(s3); w3['!cols'] = [{wch:14},{wch:36},{wch:6},{wch:14},{wch:12},{wch:12},{wch:30},{wch:12},{wch:8}];
    XLSX.utils.book_append_sheet(wb, w1, 'สรุป'); XLSX.utils.book_append_sheet(wb, w2, 'รายการทั้งหมด'); XLSX.utils.book_append_sheet(wb, w3, 'แจ้งบ่อย');
    XLSX.writeFile(wb, `รายงานปัญหาสต็อก-${adminTab()==='store'?'Store':'Planning'}-${per}.xlsx`); }).catch(e=>toast(e.message||String(e)));
}
document.addEventListener('change', e=>{ const id = e.target.id;
  if (id==='srrk') { SR.rk = e.target.value; render(); }
  else if (id==='srrf' || id==='srrt') { SR[id==='srrf'?'rf':'rt'] = e.target.value; render(); }
  else if (/^sradc-/.test(id) && SR.add) { addKeep(); render(); const f = document.getElementById(id); if (f) { const nx = document.getElementById('sradm-' + id.split('-')[1]); if (nx) nx.focus(); } } });
/* button text for the next status (the chip shows the state, the button the action) */
const ACT = { ack:'รับเรื่อง', pr:'เปิด PR แล้ว', ordered:'สั่งแล้ว', recv:'ของมาแล้ว', done:'จัดการแล้ว...', closed:'ปิดเรื่อง' };
function srActCell(r){
  const mv = r.kind==='move', op = isOpen(r);
  if (!op) return '';
  const k = esc(r.id);
  const ask = mv || !canAsk() ? '' : SR.askFor===r.id
    ? `<div class="srresf"><input id="srask" class="srin" placeholder="ข้อความถึง Store เช่น นับใหม่ที่ G01-1-3" value="${esc(r.ask && askSt(r)==='ans' ? '' : r.ask||'')}" autocomplete="off"><div><button class="btn sm pri" data-sr="ask:${k}">ส่งให้ Store ตรวจ</button><button class="btn sm" data-sr="askx">ยกเลิก</button></div></div>`
    : `<div class="srside"><button class="srlink" data-sr="ask:${k}">${askSt(r)==='wait'?'แก้ข้อความถึง Store ›':askSt(r)==='ans'?'ส่งให้ Store ตรวจอีกครั้ง ›':'ส่งให้ Store ตรวจ ›'}</button></div>`;
  if (!canAct(r)) return `<span class="d">${sideOf(r)==='plan'?'Planning':'Store'} จัดการ (ดูอย่างเดียว)</span>` + ask;
  if (SR.askFor===r.id) return ask;
  if (SR.resFor===r.id) return `<div class="srresf"><select id="srres" class="ccsel"><option value="">เลือกผลการจัดการ</option>${RES.map(x=>`<option>${esc(x)}</option>`).join('')}</select><input id="srcmt" class="srin" placeholder="หมายเหตุ (ไม่ใส่ก็ได้)" autocomplete="off"><div><button class="btn sm pri" data-sr="resok:${esc(r.id)}">บันทึก</button><button class="btn sm" data-sr="resx">ยกเลิก</button></div></div>`;
  const nx = mv ? 'moved' : nextOf(r);
  return (nx ? `<button class="btn sm pri" data-sr="${mv?'set':'next'}:${esc(r.id)}${mv?':moved':''}">${mv?'อนุมัติย้าย':esc(ACT[nx]||SR_ST[nx][0])}</button>` : '')
    + `<button class="btn sm" data-sr="set:${esc(r.id)}:cancel" title="${mv?'ไม่อนุมัติ':'ยกเลิก'}">${mv?'ไม่อนุมัติ':'ยกเลิก'}</button>`
    + (mv ? '' : `<div class="srside"><button class="srlink" data-sr="side:${esc(r.id)}">ส่งให้ ${sideOf(r)==='plan'?'Store':'Planning'} ›</button></div>`) + ask;
}
P.sreq = () => {
  navBadge();                                                  /* the badge counts only what this login can act on */
  const m = myRole(), t = adminTab(), pf = SR.pf || 'all', sup = m==='supervisor';
  const all = srTabRows(), f = SR.af || 'open', op = all.filter(isOpen), nOut = op.filter(r=>r.kind==='out').length, nMv = op.filter(r=>r.kind==='move').length, nLow = op.filter(r=>r.kind==='low').length;
  const nOth = op.length - nOut - nMv - nLow, nFar = op.filter(far).length, nNew = op.filter(r=>r.status==='new' && canAct(r)).length;
  const acts = `<button class="btn sm" data-sr="reload">รีเฟรช</button>${canAsk()&&t==='plan'?`<button class="btn sm ${SR.add?'pri':''}" data-sr="add">+ เพิ่มรายการให้ Store ตรวจ</button>`:''}<button class="btn sm ${SR.rep?'pri':''}" data-sr="rep">รายงานปัญหาสต็อก</button><button class="btn sm" data-sr="xl">ดาวน์โหลด Excel</button>${sup?`<label class="btn sm" style="cursor:pointer">นำเข้ารายการ Consumable<input id="srxl" type="file" accept=".xlsx,.xls,.csv" hidden></label>${prBtn()}`:''}`;
  const h = head('แจ้งปัญหาสต็อก', 'พนักงานแจ้งของหมด ยอดไม่ตรง หาไม่เจอ ชำรุด พร้อมจำนวนที่นับจริง · สิ้นเปลืองไปที่ Store · พาร์ทผลิตไปที่ Planning', acts);
  const warn = !SY.on ? '<div class="srbar bad">ยังไม่ได้เชื่อม Google Sheet</div>' : SR.err ? `<div class="srbar bad">${esc(SR.err)}</div>` : SR.srv===null ? '<div class="srbar">กำลังโหลด...</div>' : '';
  /* Store / Planning tabs: a store login has only the Store tab */
  const cnt = s => SR.rows.filter(r=>!r._pend && r.status==='new' && sideOf(r)===s).length;   /* new reports waiting for that side */
  const tabs = m==='store' ? '' : `<div class="srtabs srat">${[['store','Store','วัสดุสิ้นเปลือง'],['plan','Planning','พาร์ทผลิต + สิ้นเปลือง']].map(([k,l,s])=>{ const n = cnt(k); return `<button class="${t===k?'on':''}" data-sr="at2:${k}"><b>${l}</b> <small>${s}</small>${n?` <i>${n}</i>`:''}</button>`; }).join('')}</div>`;
  const sub = t==='plan' ? `<div class="srtabs sm">${[['all','ทั้งหมด'],['part','พาร์ทผลิต'],['consum','สิ้นเปลือง']].map(([k,l])=>`<button class="${pf===k?'on':''}" data-sr="pf:${k}">${l}</button>`).join('')}</div>` : '';
  const ro = m==='planning' && t==='store' ? '<div class="srbar">แท็บ Store: Planning ดูได้อย่างเดียว การเปลี่ยนสถานะเป็นหน้าที่ของ Store</div>' : '';
  const kpi = `<div class="srkpi k5"><div class="r"><b>${nOut}</b><span>หมดแล้ว</span></div><div class="a"><b>${nLow}</b><span>ใกล้หมด</span></div><div class="x"><b>${nOth}</b><span>ยอดไม่ตรง / หาไม่เจอ / ชำรุด</span></div><div class="n"><b>${nNew}</b><span>ยังไม่รับเรื่อง</span></div><div class="b"><b>${nFar}</b><span>ต่างจาก SL8 ≥10%${nMv?` · ย้ายตำแหน่ง ${nMv}`:''}</span></div></div>`;
  const nWait = op.filter(r=>askSt(r)==='wait').length, nAns = op.filter(r=>askSt(r)==='ans').length;
  const fl = `<div class="srtabs sm">${[['open','เปิดอยู่',op.length],['far','ยอดไม่ตรง SL8',nFar],['wait','รอ Store ตรวจ',nWait],['ans','Store ตอบแล้ว',nAns],['done','ปิดแล้ว',0],['all','ทั้งหมด',0]].map(([k,l,n])=>`<button class="${f===k?'on':''}" data-sr="af:${k}">${l}${n?` <i>${n}</i>`:''}</button>`).join('')}</div>`;
  const rows = srAdminRows();
  const tb = rows.length ? `<div class="srtw"><table class="t srt"><thead><tr><th>แจ้งเมื่อ</th><th>รายการ</th><th>ปัญหา</th><th class="n">นับได้</th><th class="n">SL8</th><th class="n">ส่วนต่าง</th><th class="n">สั่งอยู่</th><th>คนแจ้ง</th><th>สถานะ</th><th></th></tr></thead><tbody>${rows.map(r=>{
      const d = num(r.diff), mv = r.kind==='move';
      return `<tr class="${isOpen(r)?'':'closed'}"><td class="mono">${fmtT(r.time)}</td><td><div class="mono srtcode">${esc(r.item)}</div>${t==='plan'?sideChip(r)+' ':''}${isOpen(r)?prChip(prOf(r.item)):''}<b>${esc(descOf(r)||'-')}</b><div class="d">${r.uom?'หน่วย '+esc(r.uom):''}</div>${r.job?`<div class="srwant">Job <b class="mono">${esc(r.job)}</b></div>`:''}${r.note?`<div class="d">หมายเหตุ: ${esc(r.note)}</div>`:''}${num(r.want)?`<div class="srwant">ขอให้สั่ง <b class="mono">${nf(num(r.want))}</b> ${esc(r.uom||'')}</div>`:''}${r.why?`<div class="d">เหตุผลที่แจ้งซ้ำ: ${esc(r.why)}</div>`:''}${mv?`<div class="srmvto">ย้ายจาก <b class="mono">${esc(r.oldLoc||'-')}</b> ไป <b class="mono">${esc(r.newLoc||'-')}</b></div>`:''}${askCell(r)}</td><td>${r.urg==='urgent'&&!mv?'<span class="chip c-r">ด่วน</span> ':''}${kindChip(r.kind)}</td>
        <td class="n mono">${r.qty===''||r.qty==null?'<span class="d">รอนับ</span>':`<b>${esc(r.qty)}</b>`}</td><td class="n mono">${r.sl8===''?'<span class="d">-</span>':esc(r.sl8)}</td>
        <td class="n mono ${far(r)?'srfar':''}">${d==null?'<span class="d">-</span>':(d>0?'+':'')+nf(d)}${far(r)?'<div><span class="chip c-r">ไม่ตรง</span></div>':''}</td><td class="n mono">${r.ordered===''||+r.ordered===0?'<span class="d">0</span>':esc(r.ordered)}</td>
        <td>${esc(r.user||'-')}</td><td>${stChip(r.status)}${isOpen(r)&&askChip(r)?'<div>'+askChip(r)+'</div>':''}${r.pr?`<div class="mono d">PR ${esc(r.pr)}</div>`:''}${r.res?`<div class="d">ผล: ${esc(r.res)}</div>`:''}${r.updBy&&r.status!=='new'?`<div class="d">โดย ${esc(r.updBy)} ${fmtT(r.updAt)}</div>`:''}</td>
        <td class="sract">${srActCell(r)}</td></tr>`; }).join('')}</tbody></table></div>`
    : `<p class="d" style="padding:18px">${f==='open'?'ไม่มีรายการค้าง':'ไม่มีรายการ'}</p>`;
  const foot = `<p class="d" style="font-size:12px;margin-top:8px">ส่วนต่าง = นับได้ − SL8 On Hand ณ ตอนแจ้ง (ยอด SL8 จากไฟล์ที่นำเข้าล่าสุด) · "ไม่ตรง" = ต่างกันตั้งแต่ 10% ควรตรวจนับและปรับยอดใน SL8 · สิ้นเปลือง = รายการ Consumable ในระบบ ${nf(SR.items.length)} รายการ นอกนั้นนับเป็นพาร์ทผลิต · ${prSrc()}</p>`;
  const tools = (SR.add && canAsk() && t==='plan' ? addPanel() : '') + (SR.rep ? repPanel() : '');
  return h + warn + tabs + ro + kpi + tools + panel(t==='store' ? 'Store · วัสดุสิ้นเปลือง' : 'Planning · ทุกรายการ', sub + fl + tb + foot, {flush:false});
};

/* ---------- admin: ควบคุมวัสดุสิ้นเปลือง ----------
   Usage: every month counts (a month with no usage = 0). A month above 3 x the median of the months that have usage
     is counted as 3 x median (one-off spikes, e.g. a project, would otherwise raise the stock level for the whole year).
   use/month = average of those months      use/day = use/month / 30
   ABC = share of total usage, items sorted high to low, cumulative <= 80% A, <= 95% B, else C
   XYZ = CV = STDEV.P(months) / average <= 0.5 X, <= 1 Y, else Z      Z score from the group (AX 2.33 ... CZ 1.04)
   Safety = Z x STDEV.S(months) / sqrt(30) x sqrt(lead time of the Data sheet, 0 = 5)
   Min (reorder point) = use/day x LT (0 = 5) + Safety
   Max (order-up-to)   = use/day x (LT + 30 days order cycle) + Safety
   Status = Urgent when On Hand + Ordered <= Min      Order Qty = Max - (On Hand + Ordered), rounded up to the MOQ
   Days left = On Hand / use/day; fewer days than LT = runs out before a new order can arrive.
   The file's own formulas (no spike cap, Max = Min + use/day x LT) are kept as old values for comparison. */
const CYCLE = 30;
const ZS = {AX:2.33, AY:2.05, AZ:1.88, BX:1.88, BY:1.65, BZ:1.55, CX:1.28, CY:1.17, CZ:1.04};
const CC = { q:'', sort:'st', dir:1, f:{st:new Set(['Urgent'])}, open:'', dd:null, key:'', rows:[], full:false, how:false };
const stdev = (a, pop) => { const n = a.length; if (n < (pop?1:2)) return 0; const m = a.reduce((x,y)=>x+y,0)/n; return Math.sqrt(a.reduce((x,y)=>x+(y-m)*(y-m),0)/(pop?n:n-1)); };
const f1 = v => v==null || isNaN(v) ? '-' : (Math.abs(v) >= 100 ? Math.round(v) : Math.round(v*10)/10).toLocaleString();
const fi = v => v==null || isNaN(v) ? '-' : Math.round(v).toLocaleString();
function stockOf(code){
  const IM = window.DSS.IM, m = master(code);
  if (m && m[7] !== 'Master') return {oh:+m[3]||0, ord:+m[4]||0, src:'sl8'};
  if (IM && IM.meta) return {oh:0, ord:0, src:'none'};       /* not in the On Hand file = nothing on hand */
  return {oh:null, ord:null, src:'none'};
}
function ccRows(){
  const IM = window.DSS.IM, key = SR.ih + '|' + SR.prAt + '|' + SR.prs.length + '|' + (IM && IM.meta ? IM.meta.at : '') + '|' + (IM && IM.rows ? IM.rows.length : 0);
  if (key === CC.key) return CC.rows;
  const list = SR.items.filter(x=>(x[3]||'consum')==='consum').map(x=>{
    let use = []; try { use = JSON.parse(x[8]||'[]') || []; } catch(e) {}
    const nums = use.filter(v=>typeof v==='number'), a0 = use.map(v=>typeof v==='number'?v:0), tot = nums.reduce((p,v)=>p+v,0);
    const avg = nums.length ? tot/nums.length : 0, lt = num(x[5]), sslt = x[6]!=='' && x[6]!=null ? (num(x[6])||5) : (lt||5);
    return { item:x[0], desc:x[1] || (master(x[0])||[])[1] || '', uom:x[2], vendor:x[4]||'', lt, sslt, moq:num(x[7]), use, months:String(x[9]||'').split(',').filter(Boolean), tot, avg, a0, has:!!x[8] };
  });
  const T = list.reduce((p,r)=>p+r.tot,0); let cum = 0;
  list.slice().sort((a,b)=>b.tot-a.tot).forEach(r=>{ cum += T ? r.tot/T : 0; r.abc = !T || !r.tot ? '' : cum <= 0.8 + 1e-12 ? 'A' : cum <= 0.95 + 1e-12 ? 'B' : 'C'; });
  list.forEach(r=>{
    const L = r.lt || 5;
    /* the file's formulas, for comparison */
    const cv0 = r.avg ? stdev(r.a0, true)/r.avg : null, x0 = cv0==null ? '' : cv0 <= 0.5 ? 'X' : cv0 <= 1 ? 'Y' : 'Z';
    const ss0 = (ZS[r.abc + x0] || 0) * stdev(r.a0, false)/Math.sqrt(30) * Math.sqrt(r.sslt);
    r.min0 = r.avg/30*L + ss0; r.max0 = r.min0 + r.avg/30*L;
    /* new: spike cap, every month counts */
    const nz = r.a0.filter(v=>v>0).sort((a,b)=>a-b), med = nz.length ? (nz.length%2 ? nz[(nz.length-1)/2] : (nz[nz.length/2-1]+nz[nz.length/2])/2) : 0;
    r.cap = med*3; r.spikes = [];
    r.uc = r.a0.map((v,i)=>{ if (nz.length >= 2 && v > r.cap) { r.spikes.push(i); return r.cap; } return v; });
    r.avg = r.uc.length ? r.uc.reduce((p,v)=>p+v,0)/r.uc.length : 0;
    r.day = r.avg/30; r.cv = r.avg ? stdev(r.uc, true)/r.avg : null;
    r.xyz = r.cv==null ? '' : r.cv <= 0.5 ? 'X' : r.cv <= 1 ? 'Y' : 'Z';
    r.grp = r.abc && r.xyz ? r.abc + r.xyz : ''; r.z = ZS[r.grp] || 0;
    r.sd = stdev(r.uc, false)/Math.sqrt(30); r.ss = r.z * r.sd * Math.sqrt(r.sslt);
    r.L = L; r.min = r.day*L + r.ss; r.max = r.day*(L + CYCLE) + r.ss;
    Object.assign(r, stockOf(r.item));
    const have = r.oh==null ? null : r.oh + r.ord;
    r.toOrder = have==null ? null : have - r.min;
    r.st = have==null ? 'nodata' : !r.avg ? 'nouse' : have <= r.min ? 'urgent' : 'normal';
    const need = r.st==='urgent' ? Math.max(0, r.max - have) : 0;
    r.sug = !need ? 0 : r.moq > 0 ? Math.ceil(need/r.moq - 1e-9)*r.moq : Math.ceil(need - 1e-9);
    if (r.st==='urgent' && !r.sug && r.moq > 0) r.sug = r.moq;
    r.days = r.oh==null || !r.day ? null : r.oh / r.day;
    r.risk = r.days!=null && r.days < L;
    r.req = openFor(r.item) || null;
    r.pr = prOf(r.item);
  });
  CC.key = key; CC.rows = list; return list;
}
const CST = { urgent:['Urgent','r'], normal:['Normal','g'], nouse:['No usage','n'], nodata:['No SL8 data','n'] };
const daysTxt = r => r.days==null ? '<span class="d">-</span>' : r.days >= 365 ? '> 1 ปี' : `${Math.floor(r.days).toLocaleString()} วัน`;
const ccSt = s => `<span class="chip c-${CST[s][1]}">${CST[s][0]}</span>`;
/* columns: key, label, value for filter/sort, filterable (Excel-like dropdown) */
const CCOL = [
  ['item','ITEM', r=>r.item], ['desc','รายละเอียด', r=>r.desc], ['uom','หน่วย', r=>r.uom||'(ว่าง)', 1], ['vendor','Vendor', r=>r.vendor||'(ว่าง)', 1],
  ['grp','กลุ่ม', r=>r.grp||'(ไม่มี)', 1], ['avg','ใช้/เดือน', r=>r.avg], ['spk','เดือนผิดปกติ', r=>r.spikes.length?'มี':'ไม่มี', 1], ['lt','LT', r=>r.lt], ['ss','Safety', r=>r.ss], ['min','Min', r=>r.min], ['max','Max', r=>r.max],
  ['oh','On Hand', r=>r.oh], ['days','พอใช้ (วัน)', r=>r.days], ['ord','Ordered', r=>r.ord], ['toOrder','To Order', r=>r.toOrder], ['st','Status', r=>CST[r.st][0], 1], ['moq','MOQ', r=>r.moq], ['sug','ต้องสั่ง', r=>r.sug]
];
const colOf = k => CCOL.find(c=>c[0]===k);
const ST_ORDER = {urgent:0, normal:1, nouse:2, nodata:3};
function ccView(){
  const q = CC.q.trim().toLowerCase();
  let r = ccRows().filter(x=>(!q || x.item.toLowerCase().includes(q) || x.desc.toLowerCase().includes(q) || x.vendor.toLowerCase().includes(q))
    && (!CC.risk || x.risk) && (!CC.prf || x.pr) && Object.entries(CC.f).every(([k,set])=>!set || set.has(String(colOf(k)[2](x)))));
  const c = colOf(CC.sort), d = CC.dir;
  return r.sort((a,b)=>{ if (CC.sort==='st') return d*(ST_ORDER[a.st]-ST_ORDER[b.st]) || (b.risk-a.risk) || ((a.days??1e9)-(b.days??1e9)) || a.item.localeCompare(b.item);
    const x = c[2](a), y = c[2](b); if (typeof x==='number' || typeof y==='number') { if (x==null) return y==null ? 0 : 1; if (y==null) return -1; return d*(x-y) || a.item.localeCompare(b.item); } return d*String(x).localeCompare(String(y)); });
}
function ccTable(){ return CC.full ? ccFull() : ccSimple(); }
function ccFull(){
  const rows = ccView(), all = ccRows();
  if (!all.length) return '<p class="d" style="padding:18px">ยังไม่มีรายการ ให้กด "นำเข้าไฟล์ Consumable" แล้วเลือกไฟล์ควบคุมวัสดุสิ้นเปลือง</p>';
  const th = CCOL.map(([k,l,,flt])=>{ const on = CC.f[k], num = !['item','desc','uom','vendor','grp','st','spk'].includes(k);
    return `<th class="${num?'n':''}"><span class="ccth"><button type="button" class="ccsort" data-cc="sort:${k}">${l}${CC.sort===k?(CC.dir>0?' ▲':' ▼'):''}</button>${flt?`<button type="button" class="ccdd ${on?'on':''}" data-cc="dd:${k}" aria-label="กรอง ${l}"><svg viewBox="0 0 12 12"><path d="${on?'M1 2h10L7 6.5V11L5 10V6.5z':'M2 4l4 4 4-4'}"/></svg></button>`:''}</span></th>`; }).join('');
  const body = rows.map(r=>{ const op = CC.open===r.item;
    return `<tr class="cc-${r.st} ${op?'on':''}" data-cc="row:${esc(r.item)}"><td class="mono srtcode">${esc(r.item)}${r.pr?`<div>${prChip(r.pr)}</div>`:''}${r.req?`<div><span class="chip c-${r.req.kind==='out'?'r':'a'}">แจ้งปัญหา: ${kindTh(r.req.kind)}</span></div>`:''}</td><td class="ccdesc">${esc(r.desc)}</td><td>${esc(r.uom)}</td><td class="ccven">${esc(r.vendor)}</td><td class="mono">${r.grp||'<span class="d">-</span>'}</td>
      <td class="n mono">${r.has?f1(r.avg):'<span class="d">-</span>'}</td><td>${r.spikes.length?`<span class="chip c-a">${r.spikes.length} เดือน</span>`:'<span class="d">-</span>'}</td><td class="n mono">${r.lt==null?'<span class="d">-</span>':r.lt}</td><td class="n mono">${fi(r.ss)}</td><td class="n mono">${fi(r.min)}</td><td class="n mono">${fi(r.max)}</td>
      <td class="n mono"><b>${r.oh==null?'-':nf(r.oh)}</b></td><td class="n mono ${r.risk?'ccneg':''}">${daysTxt(r)}</td><td class="n mono">${r.ord==null?'-':r.ord?nf(r.ord):'<span class="d">0</span>'}</td><td class="n mono ${r.toOrder<0?'ccneg':''}">${fi(r.toOrder)}</td><td>${ccSt(r.st)}</td>
      <td class="n mono">${r.moq==null?'<span class="d">-</span>':nf(r.moq)}</td><td class="n mono">${r.sug?(r.pr?`<span class="d">${nf(r.sug)}</span><div class="ccprd">เปิด PR แล้ว</div>`:`<b class="ccsug">${nf(r.sug)}</b>`):'<span class="d">-</span>'}</td></tr>${op?`<tr class="ccx"><td colspan="${CCOL.length}">${ccDetail(r)}</td></tr>`:''}`; }).join('');
  return `<div class="srtw"><table class="t srt cct"><thead><tr>${th}</tr></thead><tbody>${body || `<tr><td colspan="${CCOL.length}" class="d" style="padding:16px">ไม่พบรายการตามที่กรอง</td></tr>`}</tbody></table></div>
    <p class="d" style="font-size:12px;margin-top:8px">แสดง ${rows.length} จาก ${all.length} รายการ · กดที่แถวเพื่อดูยอดใช้รายเดือนและวิธีคิด</p>`;
}
/* simple view: one row per item, few columns, a bar shows On Hand + Ordered against Min and Max */
function stockBar(r){
  if (r.oh==null) return '';
  const have = r.oh + r.ord, top = Math.max(r.max, have, 1) * 1.1, w = v => Math.max(0, Math.min(100, v/top*100)).toFixed(1);
  return `<div class="ccbar2 ${r.st==='urgent'?'bad':''}" title="On Hand + Ordered ${nf(have)} · Min ${fi(r.min)} · Max ${fi(r.max)}"><span class="oh" style="width:${w(r.oh)}%"></span><span class="od" style="width:${w(r.ord)}%"></span>${r.avg?`<i class="mn" style="left:${w(r.min)}%"></i><i class="mx" style="left:${w(r.max)}%"></i>`:''}</div>`;
}
function ccSimple(){
  const rows = ccView(), all = ccRows();
  if (!all.length) return '<p class="d" style="padding:18px">ยังไม่มีรายการ ให้กด "นำเข้าไฟล์ Consumable" แล้วเลือกไฟล์ควบคุมวัสดุสิ้นเปลือง</p>';
  const sh = (k, l, cls='') => `<th class="${cls}"><button type="button" class="ccsort" data-cc="sort:${k}">${l}${CC.sort===k?(CC.dir>0?' ▲':' ▼'):''}</button></th>`;
  const body = rows.map(r=>{ const op = CC.open===r.item;
    return `<tr class="cc-${r.st} ${op?'on':''}" data-cc="row:${esc(r.item)}">
      <td><div class="mono srtcode">${esc(r.item)}</div>${r.pr?`<div>${prChip(r.pr)}</div>`:''}${r.req?`<span class="chip c-${r.req.kind==='out'?'r':'a'}">แจ้งปัญหา: ${kindTh(r.req.kind)}</span>`:''}</td>
      <td class="ccdesc"><b>${esc(r.desc)}</b><div class="d">${esc(r.vendor||'')}</div>${r.spikes.length?`<span class="chip c-a" title="บางเดือนใช้เกิน 3 เท่าของปกติ นับแค่ 3 เท่า">มีเดือนผิดปกติ</span>`:''}</td>
      <td class="n"><div class="ccnum"><b class="mono">${r.oh==null?'-':nf(r.oh)}</b> <small>${esc(r.uom||'')}</small></div>${stockBar(r)}${r.days!=null?`<div class="ccdays ${r.risk?'bad':''}">${r.risk?'จะขาดก่อนของมา · ':''}พอใช้ ${daysTxt(r)}</div>`:''}</td>
      <td class="n mono">${r.ord==null?'-':r.ord?nf(r.ord):'<span class="d">0</span>'}</td>
      <td class="n mono">${r.avg?`${fi(r.min)} <span class="d">/ ${fi(r.max)}</span>`:'<span class="d">-</span>'}</td>
      <td>${ccSt(r.st)}</td>
      <td class="n">${r.sug?(r.pr?`<span class="mono d">${nf(r.sug)}</span><div class="ccprd">เปิด PR แล้ว</div>`:`<b class="ccsug mono">${nf(r.sug)}</b>${r.moq?`<div class="d">MOQ ${nf(r.moq)}</div>`:''}`):'<span class="d">-</span>'}</td></tr>${op?`<tr class="ccx"><td colspan="7">${ccDetail(r)}</td></tr>`:''}`; }).join('');
  return `<div class="srtw"><table class="t srt ccs"><thead><tr>${sh('item','ITEM')}${sh('desc','Description')}${sh('oh','On Hand','n')}${sh('ord','Ordered','n')}${sh('min','Min / Max','n')}${sh('st','Status')}${sh('sug','Order Qty','n')}</tr></thead>
    <tbody>${body || '<tr><td colspan="7" class="d" style="padding:16px">ไม่พบรายการ</td></tr>'}</tbody></table></div>
    <p class="d" style="font-size:12px;margin-top:8px">แสดง ${rows.length} จาก ${all.length} รายการ · กดที่แถวเพื่อดูรายละเอียด · แถบสี: <span class="cckey oh"></span> On Hand <span class="cckey od"></span> Ordered <span class="cckey mn"></span> Min <span class="cckey mx"></span> Max</p>`;
}
function ccDetail(r){
  const mx = Math.max(1, ...r.a0), L = r.L;
  const bars = r.use.length ? `<div class="ccbars">${r.a0.map((v,i)=>{ const sp = r.spikes.includes(i);
      return `<div class="${sp?'sp':''}"><span style="height:${Math.round(v/mx*60)}px">${sp?`<em style="height:${Math.round(r.cap/mx*60)}px"></em>`:''}</span><b>${f1(v)}</b>${sp?`<small>นับ ${f1(r.cap)}</small>`:''}<i>${esc(r.months[i]||'')}</i></div>`; }).join('')}</div>
      ${r.spikes.length?`<p class="d" style="font-size:12px;margin:6px 0 0">เดือนที่ใช้เกิน 3 เท่าของเดือนปกติ (${f1(r.cap/3)}) นับแค่ ${f1(r.cap)} เพื่อไม่ให้ยอดครั้งเดียวดัน Min / Max ทั้งปี</p>`:''}` : '<p class="d">ไม่มียอดใช้รายเดือนในไฟล์</p>';
  const calc = !r.avg ? '<p class="d">ไม่มียอดใช้ในช่วงนี้ จึงไม่คำนวณ Safety / Min / Max (เป็น 0)</p>' : `<table class="cccalc">
    <tr><td>ใช้เฉลี่ย/เดือน</td><td>รวม ${r.uc.length} เดือน (เดือนที่ไม่ใช้นับเป็น 0${r.spikes.length?' · ตัดเดือนผิดปกติแล้ว':''})</td><td class="mono">${f1(r.avg)}</td></tr>
    <tr><td>ใช้/วัน</td><td>${f1(r.avg)} ÷ 30</td><td class="mono">${f1(r.day)}</td></tr>
    <tr><td>กลุ่ม</td><td>ABC ${r.abc} · XYZ ${r.xyz} (CV ${r.cv.toFixed(2)}) → Z ${r.z||'-'}</td><td class="mono">${r.grp}</td></tr>
    <tr><td>Safety</td><td>Z ${r.z} × STD ${f1(r.sd)} × √${r.sslt}</td><td class="mono">${fi(r.ss)}</td></tr>
    <tr><td>Min</td><td>ใช้ระหว่างรอของ: ${f1(r.day)} × LT ${L}${r.lt?'':' (ไม่มี LT ใช้ 5)'} + Safety ${fi(r.ss)}</td><td class="mono">${fi(r.min)}</td></tr>
    <tr><td>Max</td><td>ใช้ช่วง LT + รอบสั่ง: ${f1(r.day)} × (${L} + ${CYCLE}) + Safety ${fi(r.ss)}</td><td class="mono">${fi(r.max)}</td></tr>
    ${r.st==='urgent'?`<tr><td>Order Qty</td><td>Max ${fi(r.max)} − (On Hand ${nf(r.oh)} + Ordered ${nf(r.ord)})${r.moq?` ปัดขึ้นให้ครบ MOQ ${nf(r.moq)}`:''}</td><td class="mono"><b>${nf(r.sug)}</b></td></tr>`:''}
    <tr class="old"><td>สูตรเดิมในไฟล์</td><td>Min ${fi(r.min0)} · Max ${fi(r.max0)}</td><td></td></tr></table>`;
  const rq = r.req ? `<p class="srnote" style="margin:0 0 10px">พนักงานแจ้งปัญหา: ${kindTh(r.req.kind)} นับได้ ${esc(r.req.qty)} ${esc(r.uom||'')} โดย ${esc(r.req.user||'-')} เมื่อ ${fmtT(r.req.time)} · ${stChip(r.req.status)}</p>` : '';
  const pp = r.pr ? `<p class="srnote ccprn" style="margin:0 0 10px">${r.pr.po?`PR ${esc(r.pr.pr)} (เปิด ${dm(r.pr.date)}) เป็น PO ${esc(r.pr.po)} แล้ว${r.pr.due?` กำหนดส่ง ${dm(r.pr.due)}`:''} · รอ Ordered ขึ้นใน SL8`:`เปิด PR ${esc(r.pr.pr)} แล้วเมื่อ ${dm(r.pr.date)} จำนวน ${esc(r.pr.qty)} ${esc(r.pr.uom||'')} (${esc(r.pr.status)}) · ยังไม่เป็น PO ไม่ต้องเปิดซ้ำ`}</p>` : '';
  const have = r.oh==null ? null : r.oh + r.ord;
  const say = have==null ? 'ไม่มียอด On Hand จาก SL8' : !r.avg ? `ไม่มียอดใช้ในช่วงนี้ · On Hand ${nf(r.oh)} ${esc(r.uom||'')}`
    : `ใช้เฉลี่ยเดือนละ <b>${f1(r.avg)}</b> ${esc(r.uom||'')} · On Hand ${nf(r.oh)} + Ordered ${nf(r.ord)} = <b>${nf(have)}</b> ` +
      (r.st==='urgent' ? `<span class="ccbad">ต่ำกว่า Min ${fi(r.min)}</span> → ควรสั่ง <b class="ccsug">${nf(r.sug)}</b> ${esc(r.uom||'')} ให้พอใช้ช่วงรอของ ${L} วัน + อีก ${CYCLE} วัน${r.moq?` (MOQ ${nf(r.moq)})`:''}` : `<span class="ccok">สูงกว่า Min ${fi(r.min)} ยังไม่ต้องสั่ง</span>`) +
      (r.days!=null ? `<br>On Hand พอใช้อีกประมาณ <b>${daysTxt(r)}</b>${r.risk?` <span class="ccbad">น้อยกว่า LT ${L} วัน: จะขาดก่อนของใหม่มาถึง${r.ord?' (ถ้า Ordered ยังไม่เข้า)':''}</span>`:''}` : '');
  return `<div class="ccdet1"><p class="ccsay">${say}</p>${pp}${rq}<div class="ccdet"><div><h4>ยอดใช้รายเดือน</h4>${bars}</div><div>${r.avg?`<details${CC.how?' open':''}><summary data-cc="how">ดูวิธีคิด Safety / Min / Max</summary>${calc}</details>`:''}</div></div></div>`;
}
function ccDropdown(){
  if (!CC.dd) return ''; const k = CC.dd, c = colOf(k), sel = CC.f[k];
  const vals = [...new Set(ccRows().map(r=>String(c[2](r))))].sort((a,b)=>a.localeCompare(b));
  const cnt = v => ccRows().filter(r=>String(c[2](r))===v).length;
  return `<div class="ccpop" id="ccpop" style="top:${CC.ddY}px;left:${CC.ddX}px"><div class="ccpoph"><b>กรอง ${esc(c[1])}</b></div>
    ${vals.length > 8 ? `<input id="ccddq" class="srin" placeholder="ค้นหา" autocomplete="off">` : ''}
    <label class="ccall"><input type="checkbox" data-ccall ${!sel?'checked':''}> (เลือกทั้งหมด)</label>
    <div class="cclist">${vals.map(v=>`<label data-v="${esc(v.toLowerCase())}"><input type="checkbox" value="${esc(v)}" ${!sel||sel.has(v)?'checked':''}> <span>${esc(v)}</span><i>${cnt(v)}</i></label>`).join('')}</div>
    <div class="ccpopf"><button class="btn sm" data-cc="ddclear">ล้าง</button><button class="btn sm" data-cc="ddclose">ยกเลิก</button><button class="btn sm pri" data-cc="ddok">ตกลง</button></div></div>`;
}
function ccExcel(){
  const rows = ccView(); if (!rows.length) return toast('ไม่มีรายการ');
  const aoa = [['ITEM','Item Description','U/M','Vendor','กลุ่ม','ใช้/เดือน','ใช้/วัน','เดือนผิดปกติ','LT','Safety','Min','Max','On Hand','พอใช้ (วัน)','Ordered','To Order','Status','MOQ','Order Qty','Min (สูตรเดิม)','Max (สูตรเดิม)','แจ้งปัญหาสต็อก','PR','วันที่เปิด PR','PO']]
    .concat(rows.map(r=>[r.item, r.desc, r.uom, r.vendor, r.grp, +r.avg.toFixed(2), +r.day.toFixed(2), r.spikes.map(i=>r.months[i]).join(' '), r.lt, Math.round(r.ss), Math.round(r.min), Math.round(r.max), r.oh, r.days==null?null:Math.floor(r.days), r.ord, r.toOrder==null?null:Math.round(r.toOrder), CST[r.st][0]+(r.risk?' (จะขาดก่อนของมา)':''), r.moq, r.sug||null, Math.round(r.min0), Math.round(r.max0), r.req?(r.req.kind==='out'?'หมดแล้ว':'ใกล้หมด')+' '+r.req.qty:'', r.pr?r.pr.pr:'', r.pr?r.pr.date:'', r.pr?r.pr.po:'']));
  loadXLSX().then(()=>{ const ws = XLSX.utils.aoa_to_sheet(aoa), wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, 'Consumable'); XLSX.writeFile(wb, `ควบคุมวัสดุสิ้นเปลือง-${dKey(new Date())}.xlsx`); }).catch(e=>toast(e.message||String(e)));
}
const ccRedraw = () => { const t = document.getElementById('cctb'); if (t) { t.innerHTML = ccTable(); const sel = document.querySelector('[data-ccsort]'); if (sel) { const v = CC.sort+':'+CC.dir; sel.value = [...sel.options].some(o=>o.value===v) ? v : sel.options[0].value; } } else render(); };
/* for the overview page (index.html): staff requests and consumables that need action, with ready-made tables */
window.srOverview = () => {
  const op = SR.rows.filter(r=>isOpen(r) && !r._pend), nw = op.filter(r=>r.status==='new'), cc = ccRows();
  const need = cc.filter(r=>r.st==='urgent' && !r.pr).sort((a,b)=>(b.risk-a.risk) || ((a.days??1e9)-(b.days??1e9)) || a.item.localeCompare(b.item));
  const risk = cc.filter(r=>r.risk && !r.pr);
  const reqT = op.length ? `<table class="t"><thead><tr><th>แจ้งเมื่อ</th><th>รายการ</th><th>แจ้ง</th><th class="num">นับได้</th><th class="num">SL8</th><th>คนแจ้ง</th><th>สถานะ</th></tr></thead><tbody>${op.slice().sort((a,b)=>((a.status==='new')?0:1)-((b.status==='new')?0:1) || ((b.kind==='out')-(a.kind==='out')) || String(b.time).localeCompare(String(a.time))).slice(0,30).map(r=>
      `<tr><td class="nw">${fmtT(r.time)}</td><td><span class="mono"><b>${esc(r.item)}</b></span><br><span class="d">${esc(descOf(r)||'')}</span>${prChip(prOf(r.item))}</td><td>${kindChip(r.kind)}</td><td class="num mono">${esc(r.qty)} ${esc(r.uom||'')}</td><td class="num mono">${r.sl8===''?'-':esc(r.sl8)}</td><td>${esc(r.user||'-')}</td><td>${stChip(r.status)}</td></tr>`).join('')}</tbody></table>`
    : '<p class="ovempty">ไม่มีรายการแจ้งปัญหาค้าง</p>';
  const ccT = need.length ? `<table class="t"><thead><tr><th>ITEM</th><th>รายละเอียด</th><th class="num">On Hand</th><th class="num">Ordered</th><th class="num">Min</th><th>พอใช้</th><th class="num">ควรสั่ง</th></tr></thead><tbody>${need.slice(0,30).map(r=>
      `<tr><td class="mono"><b>${esc(r.item)}</b></td><td>${esc(r.desc)}<br><span class="d">${esc(r.vendor||'')}</span></td><td class="num mono">${r.oh==null?'-':nf(r.oh)} ${esc(r.uom||'')}</td><td class="num mono">${r.ord?nf(r.ord):'0'}</td><td class="num mono">${fi(r.min)}</td><td class="nw">${r.days==null?'-':`<span style="${r.risk?'color:var(--r);font-weight:700':''}">${daysTxt(r)}</span>`}</td><td class="num mono"><b>${r.sug?nf(r.sug):'-'}</b>${r.moq?`<br><span class="d">MOQ ${nf(r.moq)}</span>`:''}</td></tr>`).join('')}</tbody></table>${need.length>30?`<div class="foot">แสดง 30 จาก ${need.length} รายการ</div>`:''}`
    : '<p class="ovempty">ไม่มีรายการที่ต้องเปิด PR</p>';
  return { srv: SR.srv, nNew: nw.length, nOpen: op.length, nOut: op.filter(r=>r.kind==='out').length, need: need.length, risk: risk.length, nPr: cc.filter(r=>r.pr).length, items: cc.length, reqT, ccT };
};
P.cctl = () => {
  const all = ccRows(), n = s => all.filter(r=>r.st===s).length, nReq = all.filter(r=>r.req).length, IM = window.DSS.IM;
  const acts = `<button class="btn sm" data-sr="reload">รีเฟรช</button><button class="btn sm" data-cc="xl">ดาวน์โหลด Excel</button><label class="btn sm" style="cursor:pointer">นำเข้าไฟล์ Consumable<input id="ccxl" type="file" accept=".xlsx,.xls" hidden></label>${prBtn()}`;
  const h = head('ควบคุมวัสดุสิ้นเปลือง', 'Min / Max คำนวณจากยอดใช้รายเดือน (ตัดเดือนผิดปกติ) · สั่งให้พอใช้ช่วงรอของ + อีก 30 วัน · On Hand / Ordered จาก SL8', acts);
  const warn = !SY.on ? '<div class="srbar bad">ยังไม่ได้เชื่อม Google Sheet</div>' : SR.err ? `<div class="srbar bad">${esc(SR.err)}</div>` : all.length && !all.some(r=>r.has) ? '<div class="srbar">ยังไม่มียอดใช้รายเดือน ให้นำเข้าไฟล์ Consumable อีกครั้ง (ไฟล์ต้องมีแท็บ Data)</div>' : '';
  const fset = (k, v) => CC.f[k] && CC.f[k].size===1 && CC.f[k].has(v), stv = CC.f.st && CC.f.st.size===1 ? [...CC.f.st][0] : '';
  const nRisk = all.filter(r=>r.risk).length, nPr = all.filter(r=>r.pr).length; if (!nPr) CC.prf = false;
  const tabs = `<div class="cctabs">${nRisk?`<button class="${CC.risk?'on':''} r" data-cc="risk"><b>${nRisk}</b><span>จะขาดก่อนของมา</span></button>`:''}${nPr?`<button class="${CC.prf?'on':''} p" data-cc="prf"><b>${nPr}</b><span>เปิด PR แล้ว</span></button>`:''}${[['Urgent','Urgent','r',n('urgent')],['Normal','Normal','g',n('normal')],['No usage','No usage','n',n('nouse')],['','ทั้งหมด','',all.length]].map(([v,l,c,k])=>`<button class="${!CC.risk&&!CC.prf&&stv===v?'on':''} ${c}" data-cc="tab:${v}"><b>${k}</b><span>${l}</span></button>`).join('')}${nReq?`<button data-sr="go:sreq" class="x"><b>${nReq}</b><span>มีพนักงานแจ้งปัญหา</span></button>`:''}</div>`;
  const opts = (k) => { const c = colOf(k), v = [...new Set(all.map(r=>String(c[2](r))))].sort((a,b)=>a.localeCompare(b)), cur = CC.f[k] && CC.f[k].size===1 ? [...CC.f[k]][0] : '';
    return `<select class="ccsel" data-ccsel="${k}"><option value="">${k==='vendor'?'Vendor: ทั้งหมด':'U/M: ทั้งหมด'}</option>${v.map(x=>`<option ${x===cur?'selected':''}>${esc(x)}</option>`).join('')}</select>`; };
  const SORTS = [['st:1','สถานะ (ต้องสั่งก่อน)'],['oh:-1','On Hand มาก → น้อย'],['oh:1','On Hand น้อย → มาก'],['sug:-1','Order Qty มาก → น้อย'],['days:1','พอใช้ น้อยที่สุดก่อน'],['avg:-1','ใช้/เดือน มาก → น้อย'],['item:1','ITEM A → Z']];
  const cur = CC.sort + ':' + CC.dir, sortSel = () => `<select class="ccsel" data-ccsort aria-label="เรียงตาม">${SORTS.some(x=>x[0]===cur)?'':'<option selected>เรียงตาม: ตามหัวคอลัมน์</option>'}${SORTS.map(([v,l])=>`<option value="${v}" ${v===cur?'selected':''}>เรียงตาม: ${l}</option>`).join('')}</select>`;
  const nf_ = Object.entries(CC.f).filter(([k,v])=>v && k!=='st').length;
  const bar = `<div class="ccbar">${CC.full?'':tabs}<div class="ccbar1"><input id="ccq" class="srin" value="${esc(CC.q)}" placeholder="ค้นหา รหัส / ชื่อ / Vendor" autocomplete="off">${CC.full?'':opts('vendor')+opts('uom')}${sortSel()}${nf_||CC.q?`<button class="btn sm" data-cc="reset">ล้างตัวกรอง</button>`:''}<button class="btn sm ccmode" data-cc="full">${CC.full?'กลับไปแบบง่าย':'ดูแบบละเอียด (ทุกคอลัมน์)'}</button></div></div>`;
  const src = IM && IM.meta ? `On Hand / Ordered จากไฟล์ SL8 ${esc(IM.meta.file||'')} ${IM.meta.at?'('+fmtT(IM.meta.at)+')':''}` : 'On Hand / Ordered จากรายการสินค้าในระบบ (ยังไม่ได้นำเข้าไฟล์ On Hand วันนี้)';
  const mo = (all.find(r=>r.months.length)||{months:[]}).months;
  const foot = `<p class="d" style="font-size:12px;margin-top:4px">${src} · ${prSrc()}${mo.length?` · ยอดใช้ ${esc(mo[0])}-${esc(mo[mo.length-1])} จากไฟล์ Consumable`:''} · Min = ใช้/วัน × LT + Safety · Max = ใช้/วัน × (LT + 30) + Safety · Urgent = On Hand + Ordered ≤ Min · Order Qty = Max − (On Hand + Ordered) ปัดขึ้นตาม MOQ · ไม่แสดงราคาและต้นทุน</p>`;
  return h + warn + panel('รายการวัสดุสิ้นเปลือง', bar + `<div id="cctb">${ccTable()}</div>` + foot, {flush:false}) + ccDropdown();
};
function ccAct(cmd, el){
  const c = cmd.split(':')[0], a = cmd.slice(cmd.indexOf(':')+1);
  if (c==='sort') { if (CC.sort===a) CC.dir = -CC.dir; else { CC.sort = a; CC.dir = ['avg','ss','min','max','oh','ord','sug','moq','lt'].includes(a) ? -1 : 1; } return ccRedraw(); }
  if (c==='row') { CC.open = CC.open===a ? '' : a; return ccRedraw(); }
  if (c==='dd') { const b = el.getBoundingClientRect(); CC.dd = CC.dd===a ? null : a; CC.ddX = Math.max(8, Math.min(b.left - 200, innerWidth - 300)); CC.ddY = b.bottom + 4; return render(); }
  if (c==='ddclose') { CC.dd = null; return render(); }
  if (c==='ddclear') { CC.f[CC.dd] = null; CC.dd = null; return render(); }
  if (c==='ddok') { const box = [...document.querySelectorAll('#ccpop .cclist input')], on = box.filter(x=>x.checked).map(x=>x.value);
    CC.f[CC.dd] = on.length===box.length ? null : new Set(on); CC.dd = null; return render(); }
  if (c==='tab') { CC.f.st = a ? new Set([a]) : null; CC.risk = false; CC.prf = false; CC.open = ''; return render(); }
  if (c==='risk') { CC.risk = !CC.risk; if (CC.risk) { CC.f.st = null; CC.prf = false; } CC.open = ''; return render(); }
  if (c==='prf') { CC.prf = !CC.prf; if (CC.prf) { CC.f.st = null; CC.risk = false; } CC.open = ''; return render(); }
  if (c==='full') { CC.full = !CC.full; CC.dd = null; return render(); }
  if (c==='how') { CC.how = !CC.how; return; }
  if (c==='kst') { CC.f.st = CC.f.st && CC.f.st.size===1 && CC.f.st.has(a) ? null : new Set([a]); return render(); }
  if (c==='reset') { CC.f = {}; CC.q = ''; CC.risk = false; CC.prf = false; return render(); }
  if (c==='xl') return ccExcel();
}
document.addEventListener('click', e=>{
  const b = e.target.closest('[data-cc]');
  if (!b) { if (CC.dd && !e.target.closest('#ccpop')) { CC.dd = null; render(); } return; }
  if (b.tagName==='TR' && e.target.closest('a,button,input')) return;
  if (b.tagName!=='SUMMARY') e.preventDefault(); ccAct(b.dataset.cc, b);
});
document.addEventListener('input', e=>{
  if (e.target.id==='ccq') { CC.q = e.target.value; CC.open = ''; ccRedraw(); }
  if (e.target.id==='ccddq') { const q = e.target.value.trim().toLowerCase(); document.querySelectorAll('#ccpop .cclist label').forEach(l=>l.hidden = !!q && !l.dataset.v.includes(q)); }
});
document.addEventListener('change', e=>{
  if (e.target.matches('[data-ccsort]')) { const [k, d] = e.target.value.split(':'); if (d) { CC.sort = k; CC.dir = +d; } return ccRedraw(); }
  if (e.target.matches('[data-ccsel]')) { const k = e.target.dataset.ccsel; CC.f[k] = e.target.value ? new Set([e.target.value]) : null; CC.open = ''; return render(); }
  if (e.target.matches('[data-ccall]')) document.querySelectorAll('#ccpop .cclist label:not([hidden]) input').forEach(x=>x.checked = e.target.checked);
});
document.addEventListener('keydown', e=>{ if (e.key==='Escape' && CC.dd) { CC.dd = null; render(); } });

/* ---------- Stock Inquiry: the page an item label's QR opens (#item=CODE) ----------
   Code, name, unit, location, SL8 On Hand / Ordered, the system's Min / Max and status, open PR / PO and request,
   and a button to ask for a PR. Needs a login (the app's gate), the data is the same the app already loads. */
const APP = /\.(github\.io|pages\.dev)$/.test(location.hostname) ? location.origin + location.pathname : 'https://7sda58.github.io/WMS-PROTOTYPE-/';
const itemUrl = code => `${APP}#item=${encodeURIComponent(code)}`;
const IMv = () => window.DSS.IM || {};
function srItem(code){
  loadAll(); loadMaster();
  if (SY.on && !SR.busy && Date.now() - SR.at > 6e4) setTimeout(()=>srLoad(), 0);
  const top = sTop('ข้อมูลสินค้า', 'Stock inquiry');
  if (!IMv().rows) return `<div class="swrap">${top}<p class="sfoot">กำลังโหลดรายการสินค้า...</p></div>`;
  const i = info(code);
  if (!i) { const MA = window.DSS.MA; return `<div class="swrap">${top}<div class="srbar bad">${MA && !MA.rows && !MA.err ? 'กำลังค้นใน Master ทั้งหมด รอสักครู่...' : `ไม่พบรหัส <b class="mono">${esc(code)}</b> ในรายการสินค้า`}</div></div>`; }
  const c = ccOf(i[0]), s = stockOf(i[0]), loc = locAll(i[0]), p = prOf(i[0]), o = openFor(i[0]), mo = openMove(i[0]), u = i[2];
  /* On Hand = the SL8 file the Admin imported last: show its date, orange when it is not today's */
  const at = SY.itemsAt || (IMv().meta && IMv().meta.at) || '', today = !!at && dKey(new Date(at))===dKey(new Date());
  const asOf = at ? `<small class="${today?'':'iqold'}">ยอด ณ ${fmtT(at)}${today?'':' (ยังไม่ใช่ของวันนี้)'}</small>` : '<small class="iqold">ยังไม่มีวันที่นำเข้า</small>';
  /* coming = SL8 Ordered (bought, not received yet). No PO / PR numbers here. */
  const pq = p && num(p.qty) ? ` ${nf(num(p.qty))} ${esc(p.uom||u||'')}` : '';
  const coming = s.ord > 0 ? `<small>สั่งแล้ว รอรับเข้า</small>` : p ? `<small>${p.po ? 'สั่งแล้ว' + pq + ' ยอด SL8 ยังไม่ขึ้น' : 'เปิด PR แล้ว' + pq + ' รอสั่ง'}</small>` : `<small>ไม่มีของกำลังมา</small>`;
  const box = (l, v, cls='', sub='') => `<div class="iqv ${cls}"><span>${l}</span><b class="mono">${v}</b>${sub}</div>`;
  const stv = c ? ccSt(c.st) : '<span class="chip c-n">ไม่มีข้อมูลยอดใช้</span>';
  return `<div class="swrap iq">${top}
    <div class="iqhead"><strong class="srcode mono">${esc(i[0])}</strong><b>${esc(i[1]||'-')}</b>
      <span>${u?'หน่วย '+esc(u):''}</span>
      <div class="iqloc"><span>ตำแหน่ง</span><b class="mono" ${loc?'':'style="color:var(--r)"'}>${esc(loc||'ไม่มี Location')}</b></div></div>
    <div class="iqgrid">${box('On Hand', s.oh==null ? '-' : nf(s.oh), c && c.st==='urgent' ? 'bad' : '', asOf)}${box('กำลังมา', s.ord==null ? '-' : nf(s.ord), s.ord > 0 ? 'come' : '', coming)}${box('Min', c && c.avg ? f1(c.min) : '-')}${box('Max', c && c.avg ? f1(c.max) : '-')}</div>
    <div class="iqst">สถานะ ${stv}${c && c.days!=null ? ` · พอใช้ประมาณ ${daysTxt(c)}` : ''}</div>
    ${c ? '' : '<p class="srhint" style="margin:6px 0 0">รายการนี้ยังไม่อยู่ในไฟล์ Consumable จึงยังไม่มี Min / Max</p>'}
    ${o ? `<div class="srnote">แจ้งปัญหาค้างอยู่: ${kindChip(o.kind)} ${o.urg==='urgent'?'<span class="chip c-r">ด่วน</span> ':''}นับได้ ${esc(o.qty)} ${esc(u||'')} โดย <b>${esc(o.user||'-')}</b> เมื่อ ${fmtT(o.time)} · ${stChip(o.status)}${num(o.want)?` · ขอให้สั่ง ${nf(num(o.want))} ${esc(u||'')}`:''}</div>` : ''}
    ${mo ? `<div class="srnote">แจ้งย้ายค้างอยู่: ไป <b class="mono">${esc(mo.newLoc)}</b> โดย <b>${esc(mo.user||'-')}</b> เมื่อ ${fmtT(mo.time)} · ${stChip(mo.status)} รอแอดมินอนุมัติ</div>` : ''}
    <button type="button" class="sbtn pri" data-sr="itemreq:${esc(i[0])}"><b>${o ? 'แจ้งเพิ่ม / อัปเดตจำนวน' : 'แจ้งปัญหาสต็อก / ขอเปิด PR'}</b><span>ใส่จำนวนที่เหลือจริง${catOf(i[0])==='consum' ? ' + จำนวนที่ขอให้สั่ง' : ' (ส่งให้ Planning)'}</span></button>
    ${SR.mv && SR.mv.code===i[0] ? mvForm(i, loc) : `<button type="button" class="sbtn iqmv" data-sr="mv:${esc(i[0])}"><b>แจ้งย้ายตำแหน่ง</b><span>ของไม่ได้อยู่ที่ตำแหน่งนี้ หรือย้ายไปเก็บที่อื่นแล้ว</span></button>`}
    <p class="sfoot">On Hand / กำลังมา จากไฟล์ SL8 ที่นำเข้า${at ? ' ' + fmtT(at) : ''} · Min / Max คำนวณโดยระบบ (หน้า ควบคุมวัสดุสิ้นเปลือง)</p></div>`;
}
/* แจ้งย้ายตำแหน่ง: new location (type or scan the shelf QR) + the real count. The Admin approves it, then the location
   in the Locations tab changes (Code.gs srSet "moved"). */
function mvForm(i, loc){
  const m = SR.mv;
  return `<fieldset class="srstep iqmvf"><legend><i>↔</i>แจ้งย้ายตำแหน่ง</legend>
    <p class="srhint" style="margin:0 0 8px">ตำแหน่งในระบบตอนนี้: <b class="mono">${esc(loc||'-')}</b></p>
    <label class="srlbl">ตำแหน่งใหม่ (ที่ของอยู่จริง) <em class="srreq">ต้องใส่</em><span class="camrow"><input id="srmvloc" class="srin mono" value="${esc(m.loc)}" placeholder="เช่น S03-1-2" autocomplete="off" autocapitalize="characters" spellcheck="false"><button type="button" class="scam" data-cam="srmvloc" aria-label="สแกน QR ชั้นวาง">📷</button></span></label>
    <label class="srlbl">จำนวนที่เหลือจริง${i[2]?` (${esc(i[2])})`:''} <em class="srreq">ต้องใส่</em><input id="srmvqty" class="srin mono" type="number" inputmode="decimal" min="0" step="any" value="${esc(m.qty)}" autocomplete="off"></label>
    <label class="srlbl">หมายเหตุ (ไม่ใส่ก็ได้)<input id="srmvnote" class="srin" value="${esc(m.note)}" placeholder="เช่น ย้ายมารวมกับขนาดเดียวกัน" autocomplete="off"></label>
    ${m.msg?`<div class="srerr" role="alert">${esc(m.msg)}</div>`:''}
    <div class="iqmvb"><button type="button" class="sbtn" data-sr="mvx">ยกเลิก</button><button type="button" class="sbtn pri" data-sr="mvsend" ${m.sending?'disabled':''}><b>${m.sending?'กำลังส่ง...':'ส่งแจ้งย้าย'}</b></button></div></fieldset>`;
}
const normLoc2 = v => { let s = String(v||'').trim(); const h = s.search(/[#?]/); if (/^https?:/i.test(s) && h >= 0) s = s.slice(h+1).replace(/^[a-z]+=/i,''); return s.replace(/\s+/g,' ').toUpperCase(); };
async function mvSend(){
  const m = SR.mv; if (!m || m.sending) return; const i = info(m.code); if (!i) return;
  const g = id => document.getElementById(id); if (g('srmvloc')) m.loc = g('srmvloc').value; if (g('srmvqty')) m.qty = g('srmvqty').value; if (g('srmvnote')) m.note = g('srmvnote').value;
  const loc = normLoc2(m.loc), cur = locAll(i[0]), q = String(m.qty).trim();
  if (!loc || /^stock$/i.test(loc)) { m.msg = 'ใส่ตำแหน่งใหม่ก่อน เช่น S03-1-2'; return render(); }
  if (cur.split(' / ').some(x=>x.toUpperCase()===loc)) { m.msg = 'ตำแหน่งนี้ตรงกับในระบบอยู่แล้ว'; return render(); }
  if (q==='' || isNaN(+q) || +q<0) { m.msg = 'ใส่จำนวนที่เหลือจริงก่อน'; return render(); }
  const row = {id:newId(), cat:catOf(i[0]), item:i[0], desc:i[1], uom:i[2], kind:'move', qty:+q, note:m.note.trim(), newLoc:loc, oldLoc:cur, device:/Mobi|Android/i.test(navigator.userAgent)?'mobile':'pc'};
  m.msg = ''; m.sending = true; render();
  let pend = false;
  try { const j = await sheetPost({action:'srAdd', rows:[row]}); if (j.bad && j.bad.length) { m.sending = false; m.msg = 'ระบบไม่รับข้อมูลนี้ ตรวจตำแหน่งและจำนวนแล้วส่งใหม่'; return render(); } }
  catch(e) {
    if (e instanceof AuthError) { m.sending = false; return render(); }
    if (/unknown action/i.test(e.message||'')) { m.sending = false; m.msg = 'Apps Script ยังไม่มีส่วน "แจ้งปัญหาสต็อก" ให้หัวหน้าอัปเดต Code.gs ก่อน'; return render(); }
    queue('srAdd', [row]); pend = true;                       /* offline: sent again by the normal sync */
  }
  addMine(row.id);
  const o = openMove(i[0]);
  if (o) Object.assign(o, {qty:row.qty, newLoc:loc}); else SR.rows.push({...row, desc:i[1], uom:i[2], time:new Date().toISOString(), user:AUTH.user||'', status:'new', _pend:pend});
  SR.mv = null; navBadge(); cacheSave(); render();
  toast(pend ? 'บันทึกแล้ว ยังไม่มีเน็ต ระบบจะส่งให้เองเมื่อเชื่อมต่อได้' : `แจ้งย้าย ${i[0]} ไป ${loc} แล้ว รอแอดมินอนุมัติ`);
  if (!pend) setTimeout(()=>srLoad(), 800);
}

/* ---------- Smart Warehouse: item QR labels ----------
   Pilot: FST- items (fasteners: bolt, nut, washer, spring washer, screw, stud ...) stored at racks Nut Bolt No.8 / No.9
   and shelves S01 / S02 / S03. Location names are not written the same way ("NUT,BOLT NO. 8", "Nut,Bolt  No.9",
   "NUT,BOLT NO.9 / NUT"), so they are matched loosely. Excel for the label printer software + an A4 test sheet.
   Label: landscape, QR on the right, code first, name second. No prices or costs. */
const SW = { zone:'all' };
const ZONES = [['all','ทั้งหมด'],['No.8','Nut Bolt No.8'],['No.9','Nut Bolt No.9'],['S01','S01'],['S02','S02'],['S03','S03']];
const zoneOf = l => { l = String(l||''); const m = /NUT\s*,?\s*BOLT\s*NO\s*\.?\s*(8|9)(?!\d)/i.exec(l); if (m) return 'No.' + m[1]; const s = /^\s*(S0[123])-/i.exec(l); return s ? s[1].toUpperCase() : ''; };
/* type from the description; order matters ("SPRING WASHER" before "WASHER", "BOLT ... NUT F/M" is a bolt) */
const TYPES = [[/SPRING\s*WASHER/i,'แหวนสปริง'],[/WASHER/i,'แหวน'],[/SCREW/i,'สกรู'],[/BOLT|\bHH\b|SOCKET|TAPER\s*HEAD|FLAT\s*HEAD/i,'โบลท์'],[/NUT/i,'นัท'],[/STUD|ALL\s*THREAD/i,'สตัด / เกลียวตลอด']];
const typeOf = d => { const t = TYPES.find(x=>x[0].test(d||'')); return t ? t[1] : 'อื่นๆ'; };
function swRows(){
  const MA = window.DSS.MA, IM = IMv(); if (!MA || !MA.rows || !IM.rows) return null;
  const seen = new Map();
  const add = (code, l) => { const z = zoneOf(l); if (!z) return; const it = String(code).trim(), K = it.toUpperCase(); if (!/^FST-?\d/.test(K)) return;
    const r = seen.get(K) || {item:it, zones:new Set()}; r.zones.add(z); seen.set(K, r); };
  MA.rows.forEach(r=>String(r.loc||'').split(/\s*\/\s*/).forEach(l=>add(r.it, l)));
  IM.rows.forEach(r=>String(r[5]||'').split(/\s*\/\s*/).forEach(l=>add(r[0], l)));
  const order = ZONES.map(z=>z[0]);
  return [...seen.values()].filter(r=>SW.zone==='all' || r.zones.has(SW.zone)).map(r=>{
    const i = info(r.item) || [r.item,'','',false], c = ccOf(r.item), z = [...r.zones].sort((a,b)=>order.indexOf(a)-order.indexOf(b));
    return {item:i[0], desc:i[1], uom:i[2], type:typeOf(i[1]), loc:locAll(r.item), zone:z.join(', '), z0:order.indexOf(z[0]), c, url:itemUrl(i[0])};
  }).sort((a,b)=>a.z0-b.z0 || a.loc.localeCompare(b.loc) || a.item.localeCompare(b.item));
}
const qrSvg = t => { const q = window.qrcode(0, 'M'); q.addData(t); q.make(); return q.createSvgTag({cellSize:3, margin:0, scalable:true}); };
/* label 3.5 x 14 cm: code (largest) > name; QR right. No location on the label (the QR page shows it) */
const swLabel = r => `<div class="swlab"><div class="swtx"><div class="swtop"><b class="swc">${esc(r.item)}</b>${r.uom?`<span class="swu">หน่วย ${esc(r.uom)}</span>`:''}</div><span class="swd">${esc(r.desc)}</span></div><div class="swqr">${typeof window.qrcode==='function' ? qrSvg(r.url) : ''}</div></div>`;
window.swPage = () => {
  loadMaster(); loadAll();
  const title = 'ป้าย QR สินค้า (นำร่อง: รหัส FST- ที่ Nut Bolt No.8 / No.9 และ S01 / S02 / S03)';
  const rows = swRows();
  if (!rows) return panel(title, '<p style="margin:0">กำลังโหลดรายการสินค้าและตำแหน่ง...</p>');
  const keep = SW.zone; SW.zone = 'all'; const all = swRows(); SW.zone = keep;
  const seg = `<div class="seg swseg">${ZONES.map(([k,l])=>{ const n = k==='all' ? all.length : all.filter(r=>r.zone.split(', ').includes(k)).length; return `<button class="${SW.zone===k?'on':''}" data-sw="zone:${k}">${l} <i>${n}</i></button>`; }).join('')}</div>`;
  const nMM = rows.filter(r=>r.c && r.c.avg).length, types = {}; rows.forEach(r=>types[r.type] = (types[r.type]||0) + 1);
  const acts = `<button class="btn sm pri" data-sw="xl" ${rows.length?'':'disabled'}>ดาวน์โหลด Excel ทำป้าย</button><button class="btn sm" data-sw="a4" ${rows.length?'':'disabled'}>พิมพ์ทดสอบบน A4</button>`;
  const prev = rows.length ? `<div class="swprev"><span class="d">ตัวอย่างป้าย ขนาด 3.5 × 14 ซม. (พิมพ์ A4 ได้แผ่นละ 7 ป้าย ตั้งค่าพิมพ์ Scale 100%)</span><div class="swscroll">${swLabel(rows[0])}</div></div>` : '';
  const tb = rows.length ? `<div class="srtw"><table class="t swt"><thead><tr><th>ที่เก็บ</th><th>รหัส</th><th>ชื่อ</th><th>ประเภท</th><th>หน่วย</th><th>ตำแหน่ง</th><th class="n">Min</th><th class="n">Max</th><th></th></tr></thead><tbody>${rows.map(r=>`<tr><td>${esc(r.zone)}</td><td class="mono srtcode">${esc(r.item)}</td><td>${esc(r.desc||'-')}</td><td>${esc(r.type)}</td><td>${esc(r.uom||'')}</td><td class="d">${esc(r.loc)}</td><td class="n mono">${r.c&&r.c.avg?f1(r.c.min):'<span class="d">-</span>'}</td><td class="n mono">${r.c&&r.c.avg?f1(r.c.max):'<span class="d">-</span>'}</td><td><a class="btn sm" href="#item=${encodeURIComponent(r.item)}">เปิดหน้า</a></td></tr>`).join('')}</tbody></table></div>` : '<p class="d" style="padding:12px 0">ไม่พบสินค้าที่ตำแหน่งนี้</p>';
  const foot = `<p class="d" style="font-size:12px;margin-top:8px">${nf(rows.length)} รายการ (${Object.entries(types).map(([k,n])=>`${esc(k)} ${n}`).join(' · ')}) · มี Min / Max ${nf(nMM)} รายการ (ที่เหลือยังไม่มีข้อมูลยอดใช้) · QR = ลิงก์ไปหน้าข้อมูลสินค้าของรหัสนั้น สแกนด้วยกล้องมือถือหรือปุ่มสแกนในระบบก็ได้ ต้องเข้าสู่ระบบก่อนเห็นยอด · Excel มีคอลัมน์ QR Link ให้โปรแกรมพิมพ์ป้ายสร้าง QR เอง</p>`;
  return panel(title, `<div class="swbar">${seg}<span style="flex:1"></span>${acts}</div>` + prev + tb + foot, {flush:false});
};
function swExcel(){
  const rows = swRows(); if (!rows || !rows.length) return toast('ไม่มีรายการ');
  const aoa = [['Zone','Item','Description','Type','U/M','Location','Min (ระบบ)','Max (ระบบ)','QR Link']]
    .concat(rows.map(r=>[r.zone, r.item, r.desc, r.type, r.uom, r.loc, r.c && r.c.avg ? Math.round(r.c.min*10)/10 : '', r.c && r.c.avg ? Math.round(r.c.max*10)/10 : '', r.url]));
  loadXLSX().then(()=>{ const ws = XLSX.utils.aoa_to_sheet(aoa); ws['!cols'] = [{wch:12},{wch:12},{wch:40},{wch:14},{wch:6},{wch:28},{wch:10},{wch:10},{wch:60}];
    const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, 'Labels'); XLSX.writeFile(wb, `ป้าย-QR-FST-${SW.zone==='all'?'ทั้งหมด':SW.zone}-${dKey(new Date())}.xlsx`); }).catch(e=>toast(e.message||String(e)));
}
function swA4(){
  const rows = swRows(); if (!rows || !rows.length) return toast('ไม่มีรายการ');
  if (typeof window.qrcode !== 'function') return toast('โหลดตัวสร้าง QR ไม่ได้ ตรวจอินเทอร์เน็ต');
  let box = document.getElementById('rqPrint'); if (!box) { box = document.createElement('div'); box.id = 'rqPrint'; document.body.appendChild(box); }
  box.innerHTML = `<section class="swa4">${rows.map(swLabel).join('')}</section>`;
  document.body.classList.add('rqprinting');
  const done = () => { document.body.classList.remove('rqprinting'); window.removeEventListener('afterprint', done); };
  window.addEventListener('afterprint', done);
  try { window.print(); } catch(e) { done(); toast('สั่งพิมพ์ไม่ได้ในหน้านี้'); }
}
document.addEventListener('click', e=>{ const b = e.target.closest('[data-sw]'); if (!b || b.disabled) return; e.preventDefault();
  const [c, a] = b.dataset.sw.split(':');
  if (c==='zone') { SW.zone = a; render(); } else if (c==='xl') swExcel(); else if (c==='a4') swA4(); });

/* ---------- hook into the app ---------- */
IC.sreq = '<path d="M4 10v4h3l6 4V6L7 10z"/><path d="M16 9a4 4 0 0 1 0 6M18.5 6.5a7.5 7.5 0 0 1 0 11"/>';
NAV[0].items.splice(4, 0, ['sreq', 'แจ้งปัญหาสต็อก'], ['cctl', 'ควบคุมวัสดุสิ้นเปลือง']); GROUP.sreq = GROUP.cctl = NAV[0].g; TITLE.sreq = 'แจ้งปัญหาสต็อก'; TITLE.cctl = 'ควบคุมวัสดุสิ้นเปลือง';
IC.cctl = '<path d="M9 4h6v3H9z"/><path d="M7 5H5v16h14V5h-2"/><path d="M8 12h8M8 16h5"/>';
window.srStaff = srStaff; window.srAct = srAct; window.srItem = srItem; window.srOpenCount = () => SR.rows.filter(r=>mine().has(r.id) && isOpen(r)).length;
window.srReset = () => Object.assign(SR, FRESH, {cat:'', tab:'new', ok:null, from:'', urg:''});
navBadge();
const st = document.createElement('style');
st.textContent = `
.srtabs{display:flex;gap:6px;background:#e9edf3;border-radius:12px;padding:4px}.srtabs button{flex:1;border:0;background:transparent;border-radius:9px;padding:10px;font-size:15px;font-weight:600;font-family:inherit;color:var(--mut);cursor:pointer}.srtabs button.on{background:#fff;color:var(--ink);box-shadow:0 1px 2px rgba(0,0,0,.08)}.srtabs i{font-style:normal;background:var(--r);color:#fff;border-radius:9px;padding:0 7px;font-size:12px;margin-left:4px}
.srtabs.sm{display:inline-flex;flex-wrap:wrap;margin-bottom:10px;max-width:100%}.srtw{overflow-x:auto;-webkit-overflow-scrolling:touch}.srt{min-width:900px}.srtabs.sm button{flex:none;padding:6px 14px;font-size:13px}
.srcats{display:grid;gap:10px}.srcats .sq{min-height:76px}.srcats .go{margin-left:auto;font-size:26px;color:var(--mut)}
.sritem{margin-top:12px;background:#fdf6ee;border:1px solid #f0d2b4;border-left:5px solid #b4530a;border-radius:10px;padding:12px 14px;display:flex;align-items:center;gap:12px}.sritem>div{flex:1;display:flex;flex-direction:column;gap:3px;min-width:0}.sritem b{font-size:17px;line-height:1.3}.srtcode{font-size:17px;font-weight:800;color:var(--navy);letter-spacing:.3px}.srcode{font-size:24px;font-weight:800;letter-spacing:.5px;color:var(--navy)}.sritem span{color:var(--mut);font-size:14px}
.srstep{border:1px solid var(--line);background:#fff;border-radius:14px;padding:14px 16px 16px;margin:0;min-width:0}.srstep[disabled]{opacity:.45}.srstep legend{display:flex;align-items:center;gap:8px;font-weight:700;font-size:16px;padding:0 6px}.srstep legend i{font-style:normal;width:24px;height:24px;border-radius:50%;background:var(--navy);color:#fff;display:inline-flex;align-items:center;justify-content:center;font-size:13px}
.srqwrap{position:relative}.srin{width:100%;height:56px;border:1.5px solid #9fb0cc;border-radius:10px;padding:0 14px;font-size:20px;font-weight:600;font-family:inherit;background:#fff}.srin:focus{outline:none;border-color:var(--navy);box-shadow:0 0 0 3px rgba(20,40,75,.12)}
.srqwrap .camrow{display:flex;gap:8px}.srqwrap .camrow input{flex:1;min-width:0}
.srsug{position:absolute;left:0;right:0;top:calc(100% + 4px);z-index:30;background:#fff;border:1px solid var(--line);border-radius:10px;box-shadow:0 10px 30px rgba(15,30,60,.18);max-height:360px;overflow:auto}
.srsug button{display:grid;grid-template-columns:auto 1fr auto;gap:10px;align-items:center;width:100%;text-align:left;border:0;border-bottom:1px solid #eef1f5;background:#fff;padding:12px 14px;cursor:pointer;font:inherit;font-size:15px}.srsug button.on,.srsug button:hover{background:#eaf2fd}.srsug span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.srsug small{color:var(--mut)}.srsug b{font-size:18px;font-weight:800;color:var(--navy)}
.srhint{margin:10px 2px 0;color:var(--mut);font-size:14px}
.srlbl{display:flex;flex-direction:column;gap:6px;margin-top:12px;font-size:14px;color:var(--mut)}.srlbl .srin{height:46px;font-size:16px}
.srok{background:var(--gb);border:1px solid #9fd1b3;border-radius:12px;padding:12px 14px;display:flex;flex-direction:column;gap:2px}.srok b{color:var(--g);font-size:16px}.srok span{font-size:14px}
.srlink{border:0;background:none;color:var(--bl);font-size:15px;font-weight:600;font-family:inherit;cursor:pointer;display:inline-flex;align-items:center;gap:6px}.srlink svg{width:18px;height:18px;fill:none;stroke:currentColor;stroke-width:2}
.srnote{background:#fffaf0;border:1px solid #f0d9a6;border-radius:12px;padding:12px 14px;font-size:14px;line-height:1.6}
.srkind{display:grid;grid-template-columns:1fr 1fr;gap:10px}.srkind .sbtn{min-height:70px}.srkind .sbtn.srlow b,.srkind .sbtn.on.srlow b{color:#8a4b00}.srkind .sbtn.srout b,.srkind .sbtn.on.srout b{color:var(--r)}.srkind .sbtn.on.srlow{background:#fdf1d8;border:2px solid #a05f00}.srkind .sbtn.on.srout{background:#fbe8e6;border:2px solid #c0352b}
.srreq{color:var(--r);font-style:normal;font-size:13px}
.srerr{background:var(--rb);color:var(--r);border-radius:10px;padding:10px 12px;font-weight:600}
.srkpi{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:10px;margin-bottom:12px}.srkpi div{background:#fff;border:1px solid var(--line);border-radius:10px;padding:10px 14px;border-left:4px solid var(--gr)}.srkpi b{font-size:24px;display:block}.srkpi span{font-size:12px;color:var(--mut)}
.srkpi .r{border-left-color:var(--r)}.srkpi .a{border-left-color:var(--a)}.srkpi .n{border-left-color:var(--bl)}.srkpi .x{border-left-color:#7a3fb5}.srkpi .b{border-left-color:var(--navy)}.srkpi.k5{grid-template-columns:repeat(5,minmax(0,1fr))}
/* Stock inquiry: date of the SL8 figure, coming qty, location move */
.iqv small{font-size:11.5px;color:var(--mut);line-height:1.25}.iqv small.iqold{color:#a05f00;font-weight:700}.iqv.come{border-color:#9fbde6;background:#f2f7fe}.iqv.come b{color:var(--navy)}
.sbtn.iqmv{margin-top:10px;background:#fff;border:1.5px dashed #8aa3c4}.sbtn.iqmv b{color:var(--navy)}.iqmvf{margin-top:12px}.iqmvf .srlbl{margin-top:8px}.iqmvb{display:grid;grid-template-columns:1fr 2fr;gap:10px;margin-top:12px}.iqmvb .sbtn{min-height:52px}
.srmvto{margin-top:4px;font-size:13px;color:var(--navy)}
/* แจ้งปัญหาสต็อก: where the report goes, five problem kinds, admin Store / Planning tabs, result picker */
.srroute{margin-top:10px;border-radius:10px;padding:9px 14px;display:flex;flex-wrap:wrap;gap:4px 10px;align-items:baseline;font-size:14px}.srroute b{font-size:15px}
.srroute.st{background:#fdf1d8;border:1px solid #e9c98a;color:#7a4a00}.srroute.pl{background:#e8f0fd;border:1px solid #a9c2ea;color:#14284b}
.sritem.part{background:#f2f6fd;border-color:#bcd0ee;border-left-color:#1f56b8}
.sritem span.sroh{color:var(--ink);font-size:15px;margin-top:2px}.sroh b{font-size:18px;color:var(--navy)}.sroh small{color:var(--mut);font-size:12.5px}.sroh small.iqold{color:#a05f00;font-weight:700}
.srkind.k5{grid-template-columns:repeat(2,1fr)}.srkind.k5 .sbtn{min-height:62px}.srkind.k5 .sbtn:first-child{grid-column:auto}
.srkind .sbtn.on{border:2px solid var(--navy);background:#eaf2fd}.srkind .sbtn.sr-low.on{background:#fdf1d8;border-color:#a05f00}.srkind .sbtn.sr-out.on,.srkind .sbtn.sr-lost.on,.srkind .sbtn.sr-dmg.on{background:#fbe8e6;border-color:#c0352b}
.srkind .sbtn.sr-low b{color:#8a4b00}.srkind .sbtn.sr-out b{color:var(--r)}
@media(min-width:700px){.srkind.k5{grid-template-columns:repeat(3,1fr)}}
.srtabs.srat{display:inline-flex;margin-bottom:12px;max-width:100%;flex-wrap:wrap}.srtabs.srat button{flex:none;padding:8px 18px;font-size:15px}.srtabs.srat small{font-weight:500;font-size:12px;color:var(--mut)}
.srresf{display:flex;flex-direction:column;gap:6px;min-width:220px;white-space:normal}.srresf .srin{height:36px;font-size:14px;font-weight:500}.srresf .btn{margin:0 6px 0 0}
.srside{margin-top:6px}.srside .srlink{font-size:12.5px}
.srbell{position:relative;width:34px;height:34px;border-radius:50%;border:1px solid var(--line);background:#fff;display:grid;place-items:center;cursor:pointer;padding:0;margin-right:2px}
.srbell svg{width:20px;height:20px;fill:none;stroke:var(--navy);stroke-width:2;stroke-linecap:round;stroke-linejoin:round}
.srbell i{position:absolute;top:-5px;right:-6px;min-width:19px;height:19px;border-radius:10px;background:var(--r);color:#fff;font:700 11.5px/19px system-ui,sans-serif;font-style:normal;padding:0 5px}
.srbell.on{border-color:var(--r);animation:srring 1.2s ease 2}@keyframes srring{0%,100%{transform:rotate(0)}25%{transform:rotate(-14deg)}75%{transform:rotate(14deg)}}
.srask{margin-top:6px;padding:6px 8px;background:#eaf2fd;border-left:3px solid var(--navy);font-size:13.5px;white-space:normal}.srask small{color:var(--mut)}
.srans{margin-top:4px;padding-top:4px;border-top:1px dashed #b9cbe6;color:#1f5d2e}
.srtask{background:#fff;border:1px solid var(--line);border-radius:12px;padding:12px 14px;margin-bottom:12px;display:flex;flex-direction:column;gap:4px}
.srtaskh{display:flex;align-items:center;gap:8px;flex-wrap:wrap}.srtask .srcode{font-size:20px}.srtask .d{font-size:14px}
.sransf{display:grid;gap:8px;margin-top:8px}.sransf .srlbl{display:flex;flex-direction:column;gap:4px;font-size:14px;font-weight:600}.sransf .srin{height:44px;font-size:16px}
.srerr{color:var(--r);font-weight:600;font-size:14px}
.sradd,.srrep{background:#fff;border:1px solid var(--line);border-radius:12px;padding:14px 16px;margin:0 0 14px}
.sraddh{display:flex;flex-direction:column;gap:2px;margin-bottom:10px}.sraddh b{font-size:16px}
.sradd .srlbl{display:flex;flex-direction:column;gap:4px;font-size:13px;font-weight:600;margin-bottom:10px;max-width:520px}
.sradt td{vertical-align:top}.sradt .srin{height:34px;font-size:14px;width:100%}.sradinfo{min-width:220px;white-space:normal}.srwarn{color:#a05f00;font-weight:600}
.sraddb{display:flex;gap:8px;align-items:flex-start;flex-wrap:wrap;margin-top:10px}.sraddb details{display:flex;flex-direction:column;gap:6px}.sraddb textarea{width:260px;height:auto;padding:6px}
.srrep1{display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-bottom:12px}.srrep1 .srtabs{margin:0}.srrepd{display:inline-flex;gap:6px;align-items:center;font-size:13px}.srrepd .srin{height:32px;width:150px}
.srrept{margin-bottom:12px}.srrepsum td{font-weight:700;border-top:2px solid var(--line)}.srreph{font-weight:700;margin:6px 0}
@media(max-width:700px){.srkpi,.srkpi.k5{grid-template-columns:repeat(2,minmax(0,1fr))}}
.srbar{background:var(--blb);color:var(--bl);border-radius:10px;padding:10px 12px;margin-bottom:10px}.srbar.bad{background:var(--rb);color:var(--r)}
.srt td{vertical-align:top}
.srkpi button{font:inherit;text-align:left;cursor:pointer;background:#fff;border:1px solid var(--line);border-left-width:4px;color:inherit}.srkpi button:hover{background:#f6f9fe}.cclist label[hidden]{display:none}.srkpi button.on{outline:2px solid var(--navy);outline-offset:-1px}
.ccbar{display:flex;flex-direction:column;gap:10px;margin-bottom:12px}.ccbar1{display:flex;gap:8px;align-items:center;flex-wrap:wrap}.ccbar .srin{height:40px;font-size:15px;font-weight:500;max-width:320px;flex:1 1 220px}.ccmode{margin-left:auto}
.ccsel{height:40px;border:1.5px solid #9fb0cc;border-radius:10px;padding:0 10px;font:inherit;font-size:14px;background:#fff;max-width:240px}
.cctabs{display:flex;gap:8px;flex-wrap:wrap}.cctabs button{display:flex;align-items:baseline;gap:8px;border:1.5px solid var(--line);background:#fff;border-radius:12px;padding:8px 16px;cursor:pointer;font:inherit}.cctabs b{font-size:22px}.cctabs span{font-size:14px;color:var(--mut);font-weight:600}
.cctabs button.on{border-color:var(--navy);background:var(--navy)}.cctabs button.on b,.cctabs button.on span{color:#fff}.cctabs .r b{color:var(--r)}.cctabs .g b{color:var(--g)}.cctabs .x b{color:#7a3fb5}.cctabs .p b{color:#17713a}
.ccs{min-width:860px;font-size:14px}.ccs td{vertical-align:middle;padding-top:10px;padding-bottom:10px}.ccs tbody tr[data-cc]{cursor:pointer}.ccs tbody tr[data-cc]:hover{background:#f6f9fe}.ccs tr.on{background:#eaf2fd}.ccs tr.cc-urgent td:first-child{box-shadow:inset 4px 0 0 var(--r)}.ccs .ccdesc b{font-weight:600}
.ccdays{font-size:12px;color:var(--mut);margin-top:2px}.ccdays.bad{color:var(--r);font-weight:700}.ccbars .sp span{background:#f0b76a;position:relative}.ccbars em{position:absolute;left:0;right:0;bottom:0;border-top:2px dashed #8a4b00}.ccbars small{font-size:10px;color:#8a4b00}.cccalc tr.old td{color:var(--mut);font-size:12px}.ccs td:nth-child(5){white-space:nowrap}.ccnum b{font-size:16px}.ccnum small{color:var(--mut)}
.ccbar2{position:relative;height:8px;width:130px;margin:6px 0 2px auto;background:#e9edf3;border-radius:4px;display:flex;overflow:visible}.ccbar2 .oh{background:#2f8f5b;border-radius:4px 0 0 4px}.ccbar2 .od{background:#8ec5a6}.ccbar2.bad .oh{background:var(--r)}.ccbar2.bad .od{background:#f0a39b}
.ccbar2 i{position:absolute;top:-3px;width:2px;height:14px;background:#14284b}.ccbar2 i.mx{background:#9aa6b8}
.cckey{display:inline-block;width:12px;height:8px;border-radius:2px;margin:0 3px 0 8px;vertical-align:middle}.cckey.oh{background:#2f8f5b}.cckey.od{background:#8ec5a6}.cckey.mn{width:2px;height:12px;background:#14284b}.cckey.mx{width:2px;height:12px;background:#9aa6b8}
.ccsay{font-size:15px;line-height:1.7;margin:0 0 12px}.ccbad{color:var(--r);font-weight:700}.ccok{color:var(--g);font-weight:700}.ccdet1{position:sticky;left:16px;max-width:min(1100px,calc(100vw - 300px))}
@media(max-width:700px){.ccs{min-width:0}.ccs thead{display:none}.ccs tbody tr[data-cc]{display:grid;grid-template-columns:1fr auto;gap:4px 12px;padding:12px 12px 12px 16px;border-bottom:1px solid var(--line)}.ccs tbody tr[data-cc] td{display:block;padding:0!important;border:0;text-align:left}
.ccs td:nth-child(1){grid-column:1}.ccs td:nth-child(6){grid-column:2;grid-row:1;text-align:right}.ccs td:nth-child(2){grid-column:1/3}.ccs td:nth-child(3){grid-column:1}.ccs td:nth-child(3) .ccbar2{margin-left:0}.ccs td:nth-child(7){grid-column:2;grid-row:3/5;text-align:right;align-self:center}
.ccs td:nth-child(4),.ccs td:nth-child(5){grid-column:1;font-size:13px;color:var(--mut)}.ccs td:nth-child(4)::before{content:'Ordered '}.ccs td:nth-child(5)::before{content:'Min / Max '}.ccs td:nth-child(7)::before{content:'Order Qty';display:block;font-size:12px;color:var(--mut)}
.ccs tr.cc-urgent td:first-child{box-shadow:none}.ccs tr.cc-urgent{box-shadow:inset 4px 0 0 var(--r)}.ccx td{display:block}.ccdet{grid-template-columns:1fr}.ccdet1{position:static;max-width:none}.ccbars{overflow-x:auto}.cctabs button{padding:6px 12px}.cctabs b{font-size:18px}.ccmode{margin-left:0}}
details summary{cursor:pointer;color:var(--bl);font-weight:600;font-size:13px;margin-bottom:8px}
.cct{min-width:1500px;font-size:13px}.cct th{white-space:nowrap;position:sticky;top:0;background:#f4f6fa}.cct tbody tr[data-cc]{cursor:pointer}.cct tbody tr[data-cc]:hover{background:#f6f9fe}.cct tr.on{background:#eaf2fd}
.ccth{display:inline-flex;align-items:center;gap:2px}.ccsort{border:0;background:none;font:inherit;font-weight:700;color:inherit;cursor:pointer;padding:2px}
.ccdd{width:20px;height:20px;border:1px solid #c5cedb;border-radius:4px;background:#fff;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;padding:0}.ccdd svg{width:10px;height:10px;fill:none;stroke:#445;stroke-width:1.6}.ccdd.on{background:var(--navy);border-color:var(--navy)}.ccdd.on svg{stroke:#fff;fill:#fff}
.ccdesc{min-width:220px;max-width:300px}.ccven{max-width:180px;font-size:12px;color:var(--mut)}.ccneg{color:var(--r);font-weight:700}.ccsug{color:var(--navy);font-size:15px}
.prchip{margin:3px 0 2px;font-family:inherit;font-size:11.5px;letter-spacing:0}.c-g.prchip{background:#dff3e6;color:#17713a}.ccprd{font-size:11.5px;font-weight:600;color:#17713a;white-space:nowrap}.ccprn{background:#eef8f1;border-color:#bfe3cb}
.cct tr.cc-urgent td:first-child{box-shadow:inset 4px 0 0 var(--r)}
.ccpop{position:fixed;z-index:60;width:290px;background:#fff;border:1px solid var(--line);border-radius:10px;box-shadow:0 12px 32px rgba(15,30,60,.22);padding:10px;display:flex;flex-direction:column;gap:6px}
.ccpop .srin{height:36px;font-size:14px;font-weight:500}.cclist{max-height:280px;overflow:auto;border:1px solid #eef1f5;border-radius:6px}.cclist label,.ccall{display:flex;align-items:center;gap:8px;padding:6px 8px;font-size:13px;cursor:pointer}.cclist label:hover{background:#f4f7fb}.cclist span{flex:1}.cclist i{font-style:normal;color:var(--mut);font-size:12px}
.ccpopf{display:flex;justify-content:flex-end;gap:6px}
.ccx td{background:#fafbfd;padding:14px 16px!important}.ccdet{display:grid;grid-template-columns:auto minmax(0,560px);gap:32px}.ccdet h4{margin:0 0 8px;font-size:13px}
.ccbars{display:flex;gap:6px;align-items:flex-end}.ccbars div{display:flex;flex-direction:column;align-items:center;gap:2px;min-width:44px}.ccbars span{width:22px;background:#9fb6dd;border-radius:3px 3px 0 0;min-height:1px}.ccbars b{font-size:11px;font-weight:600}.ccbars i{font-style:normal;font-size:11px;color:var(--mut)}
.cccalc{border-collapse:collapse;font-size:13px}.cccalc td{padding:3px 10px 3px 0;border-bottom:1px solid #eef1f5}.cccalc td:first-child{font-weight:700;white-space:nowrap}.cccalc td:last-child{text-align:right}
@media(max-width:900px){.ccdet{grid-template-columns:1fr}}.srt th.n,.srt td.n{text-align:right}.srt tr.closed{opacity:.6}.srt .d{font-size:12px}.srfar{color:var(--r);font-weight:700}.sract{white-space:nowrap}.sract .btn{margin-left:4px}
.srkind.sm{margin-top:10px}.srkind.sm .sbtn{min-height:52px}.srkind .sbtn.on.srnorm{background:#eaf2fd;border:2px solid var(--navy)}.srbusy{background:#fdf1d8;border-color:#e2b866}.srwant{margin-top:4px;font-size:13px;color:var(--navy)}
.iq .iqhead{background:#fff;border:1px solid var(--line);border-radius:14px;padding:14px 16px;display:flex;flex-direction:column;gap:4px}.iq .iqhead .srcode{font-size:26px}.iq .iqhead>b{font-size:17px}.iq .iqhead>span{color:var(--mut);font-size:14px}
.iqloc{margin-top:6px;padding-top:8px;border-top:1px dashed var(--line);display:flex;flex-direction:column}.iqloc span{font-size:12px;color:var(--mut)}.iqloc b{font-size:18px;word-break:break-word}
.iqgrid{display:grid;grid-template-columns:repeat(4,1fr);gap:8px;margin:12px 0 8px}.iqv{background:#fff;border:1px solid var(--line);border-radius:12px;padding:10px 12px;display:flex;flex-direction:column;gap:2px;min-width:0}.iqv span{font-size:12px;color:var(--mut)}.iqv b{font-size:22px}.iqv.bad{border-color:#e7a29b;background:#fdf1f0}.iqv.bad b{color:var(--r)}
.iqst{font-size:14px;display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin-bottom:10px}.iq .sbtn.pri{margin-top:12px}
@media(max-width:520px){.iqgrid{grid-template-columns:1fr 1fr}}
.swbar{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-bottom:10px}.swt{min-width:760px}.swt th.n,.swt td.n{text-align:right}
.seg.swseg{flex-wrap:wrap;height:auto}.swseg button{white-space:nowrap}.swseg button i{font-style:normal;color:var(--mut);font-size:11px}.swseg button.on i{color:inherit;opacity:.8}.swprev{display:flex;flex-direction:column;gap:6px;margin:4px 0 12px}
.swprev .swscroll{overflow-x:auto;max-width:100%;padding-bottom:2px}
/* item label 140 x 35 mm (3.5 x 14 cm): black bar left, code on top with a rule under it, then the name; QR on the right behind a thin line */
.swlab{width:140mm;height:35mm;box-sizing:border-box;border:.35mm solid #000;border-left:3mm solid #000;border-radius:2mm;display:flex;align-items:stretch;background:#fff;color:#000;overflow:hidden;break-inside:avoid;page-break-inside:avoid}
.swtx{flex:1;min-width:0;padding:2.8mm 4mm;display:flex;flex-direction:column;justify-content:center;gap:2.6mm}.swtop{display:flex;align-items:baseline;gap:3mm;border-bottom:.35mm solid #000;padding-bottom:1.3mm}
.swc{font:800 27pt/1 "IBM Plex Mono",ui-monospace,monospace;letter-spacing:-.4pt;white-space:nowrap}.swu{margin-left:auto;font:600 8.5pt/1 "IBM Plex Sans","IBM Plex Sans Thai","Noto Sans Thai",Tahoma,sans-serif;white-space:nowrap}
.swd{font:600 12pt/1.22 "IBM Plex Sans","IBM Plex Sans Thai","Noto Sans Thai",Tahoma,sans-serif;max-height:2.44em;overflow:hidden}.swlc{font:500 8pt/1.1 "IBM Plex Sans","IBM Plex Sans Thai","Noto Sans Thai",Tahoma,sans-serif;color:#333;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.swlc b{font-weight:700;color:#000}
.swqr{width:35mm;flex:none;border-left:.35mm solid #000;display:flex;align-items:center;justify-content:center}.swqr svg{width:29mm;height:29mm;display:block}
#rqPrint .swa4{display:grid;grid-template-columns:140mm;gap:2.5mm;padding:4mm 0;justify-content:center}
`;
document.head.appendChild(st);
/* refresh: every 30 s while a "แจ้งปัญหาสต็อก" screen is open, otherwise every 2 min (for the menu badge) */
setInterval(bellDraw, 2000); setTimeout(bellDraw, 300);      /* the bell follows login / logout without a reload */
if (SY.on) { setTimeout(()=>srLoad(), 1500); setInterval(()=>{ if (document.hidden) return; const on = (S.mode==='staff' && (W.flow==='sreq' || W.flow==='item')) || (S.mode!=='staff' && (S.page==='sreq' || S.page==='overview')); if (on || Date.now()-SR.at > 12e4) srLoad(); }, 3e4); }
if (location.hash==='#sreq') go('sreq', false);
else if (S.mode==='staff' && W.flow==='item') render();                /* #item=CODE was opened before this file loaded */
else if (S.mode!=='staff' && S.page==='smartwh') render();
else if (location.hash==='#ask') { go('staff', false); W.flow = 'sreq'; render(); }
render();
})();
