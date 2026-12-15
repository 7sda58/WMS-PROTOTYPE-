/* Digital Stock - "แจ้งขอ" (staff tell the store an item is running low or out, with the real count)
   Staff:  home tile "แจ้งขอ" > category (now: วัสดุสิ้นเปลือง) > search / scan item > ใกล้หมด or หมดแล้ว + count (required) > send
   Admin:  menu "แจ้งขอจากพนักงาน": count vs SL8 On Hand (diff), status รับทราบ > เปิด PR แล้ว > สั่งแล้ว > ของมาแล้ว
   Server: apps-script/StockReq.gs (tabs StockReq + Consumables). Loaded after the main script of index.html and uses its helpers. */
(function(){
if (!window.DSS) return;
const { S, W, P, NAV, GROUP, TITLE, IC, SY, AUTH, esc, sTop, nf, master, newId, head, panel, dKey, AuthError, sheetGet, sheetPost } = window.DSS;
const SR = { rows:[], items:[], ih:'', at:0, busy:false, err:'', srv:null, cat:'', q:'', pick:'', kind:'', qty:'', note:'', msg:'', tab:'new', ok:null, sending:false };
const SR_CAT = { consum:{n:'วัสดุสิ้นเปลือง', en:'Consumables', c:'#b4530a', sub:'ถุงมือ เทป กระดาษทราย น็อต แหวน ฯลฯ'} };
const catInfo = c => SR_CAT[c] || {n:c, en:'', c:'#5a6577', sub:''};
const SR_ST = { new:['แจ้งใหม่','r'], ack:['รับทราบ','a'], pr:['เปิด PR แล้ว','b'], ordered:['สั่งแล้ว','b'], recv:['ของมาแล้ว','g'], cancel:['ยกเลิก','n'] };
const NEXT = { new:'ack', ack:'pr', pr:'ordered', ordered:'recv' };
const isOpen = r => r.status!=='recv' && r.status!=='cancel';
const stChip = s => { const x = SR_ST[s] || [s||'-','n']; return `<span class="chip c-${x[1]}">${esc(x[0])}</span>`; };
const kindChip = k => k==='out' ? '<span class="chip c-r">หมดแล้ว</span>' : '<span class="chip c-a">ใกล้หมด</span>';
const num = v => v===''||v==null||isNaN(+v) ? null : +v;
const fmtT = t => { const d = new Date(t); return isNaN(d) ? esc(t||'') : `${d.getDate()}/${d.getMonth()+1} ${String(d.getHours()).padStart(2,'0')}:${String(d.getMinutes()).padStart(2,'0')}`; };
/* a count is "far" from SL8 when it differs by 10% or more (and at least 1) */
const far = r => { const q = num(r.qty), s = num(r.sl8); return q!=null && s!=null && Math.abs(q-s) >= Math.max(1, s*0.1); };
const openFor = code => SR.rows.find(r=>isOpen(r) && String(r.item).toUpperCase()===String(code).toUpperCase());
const mine = () => { let ids = []; try { ids = JSON.parse(localStorage.getItem('dss-srmine')||'[]'); } catch(e) {} return new Set(ids); };
const addMine = id => { const s = [...mine(), id].slice(-200); try { localStorage.setItem('dss-srmine', JSON.stringify(s)); } catch(e) {} };
try { const c = JSON.parse(localStorage.getItem('dss-sr')||'null'); if (c && Array.isArray(c.items)) Object.assign(SR, {items:c.items, ih:c.ih||'', rows:c.rows||[]}); } catch(e) {}
const cacheSave = () => { try { localStorage.setItem('dss-sr', JSON.stringify({items:SR.items, ih:SR.ih, rows:SR.rows})); } catch(e) {} };

/* ---------- data ---------- */
async function srLoad(manual){
  if (!SY.on || SR.busy || document.body.classList.contains('locked')) return; SR.busy = true;
  try {
    const j = await sheetGet('sreq=1' + (SR.ih ? '&ih=' + encodeURIComponent(SR.ih) : ''));
    if (!j.sreq) { SR.srv = false; SR.err = 'Apps Script ยังไม่มีส่วน "แจ้งขอ" ให้หัวหน้าวาง Code.gs.txt ตัวใหม่ แล้ว Deploy เป็น New version'; return; }
    SR.srv = true; SR.err = '';
    const before = JSON.stringify([SR.rows, SR.ih]);
    if (Array.isArray(j.items)) { SR.items = j.items; SR.ih = j.ih || ''; }
    const pend = SR.rows.filter(r=>r._pend && !(j.reqs||[]).some(x=>x.id===r.id));
    SR.rows = (j.reqs||[]).concat(pend); SR.at = Date.now(); cacheSave(); navBadge();
    if (before !== JSON.stringify([SR.rows, SR.ih]) || manual) redraw();
    if (manual) toast('อัปเดตรายการแจ้งขอแล้ว');
  } catch(e) { SR.err = e instanceof AuthError ? '' : 'โหลดรายการแจ้งขอไม่ได้: ' + (e.message||e); if (manual && SR.err) toast(SR.err); }
  finally { SR.busy = false; }
}
function redraw(){
  const a = document.activeElement, typing = a && /INPUT|TEXTAREA|SELECT/.test(a.tagName);
  if (typing || document.querySelector('.modal:not([hidden])')) return;
  if ((S.mode==='staff' && W.flow==='sreq') || (S.mode!=='staff' && S.page==='sreq') || S.mode!=='staff') render();
}
function navBadge(){
  const it = NAV[0].items.find(x=>x[0]==='sreq'); if (!it) return;
  const n = SR.rows.filter(r=>r.status==='new').length; it[2] = n || ''; it[3] = n ? 'warn' : '';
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
function srSuggest(q){
  q = q.trim().toLowerCase(); if (!q) return [];
  const a = [], b = [], c = [], seen = new Set();
  SR.items.filter(x=>(x[3]||'consum')===SR.cat).forEach(x=>{ const k = x[0].toLowerCase(), d = String(x[1]).toLowerCase();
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
    return `<button type="button" class="${k===0?'on':''}" data-srpick="${k}"><b class="mono">${esc(x[0])}</b><span>${esc(x[1])}</span><small>${o?`<span class="chip c-${o.kind==='out'?'r':'a'}">แจ้งแล้ว</span>`:esc(x[2])}</small></button>`; }).join('');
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
  Object.assign(SR, {pick:i[0], q:i[0], kind:'', qty:'', note:'', msg:'', ok:null}); sugHide(); render();
}
function srStaff(){ loadAll(); return SR.cat ? srPage() : srHome(); }
function srHome(){
  const n = SR.rows.filter(r=>mine().has(r.id) && isOpen(r)).length;
  const cats = [...new Set(SR.items.map(x=>x[3]||'consum'))]; if (!cats.length) cats.push('consum');
  const tb = `<div class="srtabs"><button class="${SR.tab==='new'?'on':''}" data-sr="tab:new">แจ้งใหม่</button><button class="${SR.tab==='mine'?'on':''}" data-sr="tab:mine">ที่ฉันแจ้ง${n?` <i>${n}</i>`:''}</button></div>`;
  const warn = !SY.on ? '<div class="snote">ยังไม่ได้เชื่อม Google Sheet ใช้ "แจ้งขอ" ไม่ได้</div>' : SR.err ? `<div class="snote">${esc(SR.err)}</div>` : '';
  if (SR.tab==='mine') return `<div class="swrap">${sTop('แจ้งขอ','Request')}${tb}${warn}${srMine()}</div>`;
  return `<div class="swrap">${sTop('แจ้งขอ','Request')}${tb}${warn}
    <div class="shead"><span>เลือกหมวดที่จะแจ้ง</span></div>
    <div class="srcats">${cats.map(c=>{ const i = catInfo(c), op = SR.rows.filter(r=>isOpen(r) && (r.cat||'consum')===c).length;
      return `<button class="sq" data-sr="cat:${esc(c)}" style="--c:${i.c}">${SVG.box}<span><b>${esc(i.n)}</b><small>${esc(i.sub)}${op?` · แจ้งค้าง ${op} รายการ`:''}</small></span><span class="go">›</span></button>`; }).join('')}</div>
    <p class="sfoot">เห็นของใกล้หมดหรือหมด แจ้งผ่านระบบได้เลย ไม่ต้องเดินไปบอก · ต้องใส่จำนวนที่เหลือจริงทุกครั้ง</p></div>`;
}
function srMine(){
  const m = mine(), list = SR.rows.filter(r=>m.has(r.id) || (AUTH.user && r.user===AUTH.user)).slice().reverse();
  if (!list.length) return '<p class="sfoot">ยังไม่มีรายการที่แจ้ง</p>';
  return `<div class="slist">${list.slice(0,40).map(r=>`<div class="srow ${isOpen(r)?'':'ok'}"><div><strong class="srcode mono" style="font-size:19px">${esc(r.item)}</strong><b>${esc(descOf(r)||'-')}</b><span>นับได้ ${esc(r.qty)} ${esc(r.uom||'')} · ${fmtT(r.time)}</span><span>${kindChip(r.kind)} ${r._pend?'<span class="chip c-n">รอส่ง</span>':''}</span></div><div class="sr">${stChip(r.status)}${r.pr?`<span class="mono">PR ${esc(r.pr)}</span>`:''}</div></div>`).join('')}</div>`;
}
function srItemBox(){
  if (!SR.pick) return `<p class="srhint">พิมพ์รหัสหรือชื่อสินค้าอย่างน้อย 2 ตัวอักษร แล้วเลือกจากรายการที่ขึ้นมา หรือกดปุ่มกล้องเพื่อสแกน QR</p>`;
  const i = info(SR.pick) || [SR.pick,'','',false], o = openFor(i[0]), loc = locOf(i[0]);
  return `<div class="sritem"><div><strong class="srcode mono">${esc(i[0])}</strong><b>${esc(i[1]||'-')}</b><span>${i[2]?'หน่วย '+esc(i[2]):''}${i[2]&&loc?' · ':''}${loc?'ตำแหน่ง <span style="white-space:nowrap">'+esc(loc)+'</span>':''}</span></div><button type="button" class="btn sm" data-sr="clear">เปลี่ยนรายการ</button></div>
    ${o?`<div class="srnote">รายการนี้แจ้งไว้แล้วโดย <b>${esc(o.user||'-')}</b> เมื่อ ${fmtT(o.time)} · สถานะ ${stChip(o.status)}${o.pr?` · PR ${esc(o.pr)}`:''}<br>ส่งอีกครั้งได้ ระบบจะอัปเดตจำนวนในรายการเดิม ไม่เปิดรายการซ้ำ</div>`:''}`;
}
function srSteps(){
  const on = !!SR.pick, out = SR.kind==='out', o = on && openFor(SR.pick), u = on ? (info(SR.pick)||[])[2] : '';
  return `<fieldset class="srstep" ${on?'':'disabled'}><legend><i>2</i>สถานะของ</legend>
      <div class="srkind"><button type="button" class="sbtn ${SR.kind==='low'?'srlow on':''}" data-sr="kind:low"><b>ใกล้หมด</b><span>ยังมีเหลืออยู่บ้าง</span></button><button type="button" class="sbtn ${out?'srout on':''}" data-sr="kind:out"><b>หมดแล้ว</b><span>ไม่มีเหลือเลย</span></button></div></fieldset>
    <fieldset class="srstep" ${on?'':'disabled'}><legend><i>3</i>จำนวนที่เหลือจริง${u?` (${esc(u)})`:''} <em class="srreq">ต้องใส่</em></legend>
      <div class="sqty"><button type="button" data-sr="q:-1" aria-label="ลด" ${out?'disabled':''}>−</button><input id="srqty" type="number" inputmode="decimal" min="0" step="any" value="${esc(SR.qty)}" ${out?'readonly':''}><button type="button" data-sr="q:1" aria-label="เพิ่ม" ${out?'disabled':''}>+</button></div>
      <label class="srlbl">หมายเหตุ (ไม่ใส่ก็ได้)<input id="srnote" class="srin" value="${esc(SR.note)}" placeholder="เช่น ช่วงนี้ใช้เยอะ" autocomplete="off"></label></fieldset>
    ${SR.msg?`<div class="srerr" role="alert">${esc(SR.msg)}</div>`:''}
    <button type="button" class="sbtn pri" data-sr="send" ${!on||SR.sending?'disabled':''}><b>${SR.sending?'กำลังส่ง...':o?'อัปเดตจำนวน':'ส่งแจ้งขอ'}</b></button>`;
}
function srPage(){
  const c = catInfo(SR.cat), ok = SR.ok;
  return `<div class="swrap">${sTop(c.n,'แจ้งของใกล้หมด / หมด','sr:back')}
    ${ok?`<div class="srok"><b>บันทึกแล้ว</b><span>${esc(ok.item)} ${esc(ok.desc||'')} · ${ok.kind==='out'?'หมดแล้ว':'ใกล้หมด'} · เหลือ ${esc(ok.qty)} ${esc(ok.uom||'')}${ok.pend?' · ยังไม่มีเน็ต ระบบจะส่งให้เองเมื่อเชื่อมต่อได้':''}</span></div>`:''}
    <fieldset class="srstep"><legend><i>1</i>รหัสสินค้า</legend>
      <div class="srqwrap"><span class="camrow"><input id="srq" class="srin mono" value="${esc(SR.q)}" placeholder="พิมพ์รหัสหรือชื่อ เช่น FAC0124" autocomplete="off" autocapitalize="characters" spellcheck="false"><button type="button" class="scam" data-cam="srq" aria-label="สแกนด้วยกล้อง">📷</button></span><div id="srsug" class="srsug" hidden></div></div>
      <div id="sritembox">${srItemBox()}</div></fieldset>
    <div id="srsteps">${srSteps()}</div>
    <p class="sfoot"><button type="button" class="srlink" data-sr="mine">${SVG.list}ดูรายการที่ฉันแจ้ง</button></p></div>`;
}
const partial = () => { const a = document.getElementById('sritembox'), b = document.getElementById('srsteps'); if (a) a.innerHTML = srItemBox(); if (b) b.innerHTML = srSteps(); };
async function srSend(){
  const i = info(SR.pick); if (!i) { SR.msg = 'เลือกรหัสสินค้าก่อน'; return partial(); }
  const qi = document.getElementById('srqty'); if (qi) SR.qty = qi.value; const ni = document.getElementById('srnote'); if (ni) SR.note = ni.value;
  if (!SR.kind) { SR.msg = 'เลือกสถานะก่อน: ใกล้หมด หรือ หมดแล้ว'; return partial(); }
  const q = String(SR.qty).trim();
  if (q==='' || isNaN(+q) || +q<0) { SR.msg = 'ใส่จำนวนที่เหลือจริงก่อน (ถ้าไม่มีเหลือ ให้เลือก "หมดแล้ว")'; partial(); const f = document.getElementById('srqty'); if (f) f.focus(); return; }
  if (SR.kind==='low' && +q===0) { SR.msg = 'จำนวนเป็น 0 ให้เลือก "หมดแล้ว" แทน'; return partial(); }
  const row = {id:newId(), cat:SR.cat||'consum', item:i[0], kind:SR.kind, qty:+q, note:SR.note.trim(), device:/Mobi|Android/i.test(navigator.userAgent)?'mobile':'pc'};
  SR.msg = ''; SR.sending = true; partial();
  let pend = false;
  try { const j = await sheetPost({action:'srAdd', rows:[row]}); if (j.bad && j.bad.length) { SR.sending = false; SR.msg = 'ระบบไม่รับจำนวนนี้ ตรวจตัวเลขแล้วส่งใหม่'; return partial(); } }
  catch(e) {
    if (e instanceof AuthError) { SR.sending = false; return; }
    if (/unknown action/i.test(e.message||'')) { SR.sending = false; SR.msg = 'Apps Script ยังไม่มีส่วน "แจ้งขอ" ให้หัวหน้าอัปเดต Code.gs ก่อน'; return partial(); }
    queue('srAdd', [row]); pend = true;                       /* offline: sent again by the normal sync */
  }
  addMine(row.id);
  const o = openFor(i[0]);
  if (o) { Object.assign(o, {qty:row.qty, kind:o.kind==='out'||row.kind==='out'?'out':'low'}); addMine(o.id); }
  else SR.rows.push({...row, desc:i[1], uom:i[2], time:new Date().toISOString(), user:AUTH.user||'', status:'new', _pend:pend});
  Object.assign(SR, {sending:false, ok:{item:i[0], desc:i[1], uom:i[2], kind:row.kind, qty:row.qty, pend}, pick:'', q:'', kind:'', qty:'', note:''});
  navBadge(); cacheSave(); render(); window.scrollTo(0,0);
  if (!pend) setTimeout(()=>srLoad(), 800);
}
function srAct(cmd){
  const c = cmd.split(':')[0], a = cmd.slice(cmd.indexOf(':')+1);
  if (c==='tab') SR.tab = a;
  else if (c==='mine') { Object.assign(SR, {cat:'', tab:'mine'}); }
  else if (c==='cat') { if (typeof window.loadMA==='function') try { window.loadMA(); } catch(e){}  Object.assign(SR, {cat:a, q:'', pick:'', kind:'', qty:'', note:'', msg:'', ok:null}); setTimeout(()=>{ const i = document.getElementById('srq'); if (i && !/Mobi|Android/i.test(navigator.userAgent)) i.focus(); }, 30); }
  else if (c==='back') { Object.assign(SR, {cat:'', q:'', pick:'', ok:null}); }
  else if (c==='clear') { Object.assign(SR, {pick:'', q:'', kind:'', qty:'', msg:''}); render(); const i = document.getElementById('srq'); if (i) i.focus(); return; }
  else if (c==='kind') { const i = document.getElementById('srqty'); if (i && SR.kind!=='out') SR.qty = i.value; const n = document.getElementById('srnote'); if (n) SR.note = n.value; SR.kind = a; SR.msg = ''; if (a==='out') SR.qty = '0'; else if (SR.qty==='0') SR.qty = ''; partial(); if (a==='low') { const f = document.getElementById('srqty'); if (f) f.focus(); } return; }
  else if (c==='q') { const i = document.getElementById('srqty'); const v = Math.max(0, (+(i?i.value:SR.qty)||0) + (+a)); SR.qty = String(v); const n = document.getElementById('srnote'); if (n) SR.note = n.value; SR.msg = ''; return partial(); }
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
});
document.addEventListener('focusout', e=>{ if (e.target.id==='srq') setTimeout(sugHide, 150); });

/* ---------- admin ---------- */
async function adminSet(cmd){
  const [c, id, st0] = cmd.split(':'), r = SR.rows.find(x=>x.id===id); if (!r) return;
  const st = c==='next' ? NEXT[r.status] : st0; if (!st || st===r.status) return;
  let pr;
  if (st==='pr') { pr = prompt(`เลข PR ของ ${r.item} (ไม่ใส่ก็ได้)`, r.pr||''); if (pr===null) return; pr = pr.trim(); }
  if (st==='cancel' && !confirm(`ยกเลิกรายการ ${r.item}?`)) return;
  const old = {status:r.status, pr:r.pr}; Object.assign(r, {status:st}, pr!==undefined?{pr}:{}); navBadge(); render();
  try { await sheetPost(Object.assign({action:'srSet', id, status:st}, pr!==undefined?{pr}:{})); toast(`${r.item}: ${SR_ST[st][0]}`); srLoad(); }
  catch(e) { Object.assign(r, old); navBadge(); render(); if (!(e instanceof AuthError)) toast('บันทึกไม่สำเร็จ: ' + (e.message||e)); }
}
function srAdminRows(){
  const f = SR.af || 'open';
  return SR.rows.filter(r=>!r._pend && (f==='all' || (f==='open' ? isOpen(r) : f==='far' ? isOpen(r) && far(r) : !isOpen(r))))
    .slice().sort((a,b)=>(isOpen(b)-isOpen(a)) || ((b.kind==='out')-(a.kind==='out')) || String(b.time).localeCompare(String(a.time)));
}
function srExcel(){
  const rows = srAdminRows(); if (!rows.length) return toast('ไม่มีรายการ');
  const aoa = [['แจ้งเมื่อ','หมวด','รหัส','ชื่อ','หน่วย','แจ้ง','นับได้','SL8 On Hand','ส่วนต่าง','SL8 Ordered','คนแจ้ง','สถานะ','PR','หมายเหตุ','อัปเดตล่าสุด','อัปเดตโดย']]
    .concat(rows.map(r=>[fmtT(r.time), catInfo(r.cat).n, r.item, descOf(r), r.uom, r.kind==='out'?'หมดแล้ว':'ใกล้หมด', num(r.qty), num(r.sl8), num(r.diff), num(r.ordered), r.user, (SR_ST[r.status]||[r.status])[0], r.pr, r.note, fmtT(r.updAt), r.updBy]));
  loadXLSX().then(()=>{ const ws = XLSX.utils.aoa_to_sheet(aoa), wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, 'แจ้งขอ'); XLSX.writeFile(wb, `แจ้งขอ-${dKey(new Date())}.xlsx`); }).catch(e=>toast(e.message||String(e)));
}
/* Import the item list from the Consumable control file (sheet with columns ITEM, Item Description, U/M). Costs are not read. */
async function srImport(file){
  try {
    await loadXLSX(); const wb = XLSX.read(await file.arrayBuffer(), {type:'array'});
    let rows = null;
    for (const n of wb.SheetNames) {
      const a = XLSX.utils.sheet_to_json(wb.Sheets[n], {header:1, raw:false, defval:''});
      for (let h = 0; h < Math.min(10, a.length); h++) {
        const H = a[h].map(v=>String(v).replace(/\s+/g,' ').trim().toLowerCase()), ci = H.findIndex(v=>v==='item'), di = H.findIndex(v=>/description/.test(v)), ui = H.findIndex(v=>v==='u/m'||v==='uom'||v==='unit');
        if (ci<0 || di<0) continue;
        const seen = new Set(); rows = [];
        a.slice(h+1).forEach(r=>{ const it = String(r[ci]||'').trim(); if (!it || /^#/.test(it) || seen.has(it.toUpperCase())) return; seen.add(it.toUpperCase());
          const m = master(it), d = String(r[di]||'').trim(), u = ui>=0 ? String(r[ui]||'').trim() : '';
          rows.push([it, /^#/.test(d)||!d ? (m?m[1]:'') : d, /^#/.test(u)||!u ? (m?m[2]:'') : u]); });
        break;
      }
      if (rows) break;
    }
    if (!rows || !rows.length) return toast('ไม่พบคอลัมน์ ITEM และ Item Description ในไฟล์');
    if (!confirm(`พบ ${rows.length} รายการ\nเพิ่มเข้าหมวด "วัสดุสิ้นเปลือง" (รายการที่มีอยู่แล้วจะอัปเดตชื่อ/หน่วย ไม่ลบของเดิม)\nไม่ส่งราคาหรือต้นทุน`)) return;
    const j = await sheetPost({action:'srItems', cat:'consum', rows});
    toast(`นำเข้าแล้ว: เพิ่ม ${j.added} · อัปเดต ${j.updated}`); SR.ih = ''; srLoad(true);
  } catch(e) { if (!(e instanceof AuthError)) toast('นำเข้าไม่สำเร็จ: ' + (e.message||e)); }
}
document.addEventListener('change', e=>{ if (e.target.id==='srxl' && e.target.files[0]) { srImport(e.target.files[0]); e.target.value=''; } });

P.sreq = () => {
  const f = SR.af || 'open', op = SR.rows.filter(isOpen), nOut = op.filter(r=>r.kind==='out').length, nLow = op.length - nOut, nFar = op.filter(far).length, nNew = op.filter(r=>r.status==='new').length;
  const acts = `<button class="btn sm" data-sr="reload">รีเฟรช</button><button class="btn sm" data-sr="xl">ดาวน์โหลด Excel</button><label class="btn sm" style="cursor:pointer">นำเข้ารายการ Consumable<input id="srxl" type="file" accept=".xlsx,.xls,.csv" hidden></label>`;
  const h = head('แจ้งขอจากพนักงาน', 'พนักงานแจ้งของใกล้หมด/หมด พร้อมจำนวนที่นับจริง · เทียบกับยอด SL8 · กดเปลี่ยนสถานะตามงานจริง', acts);
  const warn = !SY.on ? '<div class="srbar bad">ยังไม่ได้เชื่อม Google Sheet</div>' : SR.err ? `<div class="srbar bad">${esc(SR.err)}</div>` : SR.srv===null ? '<div class="srbar">กำลังโหลด...</div>' : '';
  const kpi = `<div class="srkpi"><div class="r"><b>${nOut}</b><span>หมดแล้ว</span></div><div class="a"><b>${nLow}</b><span>ใกล้หมด</span></div><div class="n"><b>${nNew}</b><span>ยังไม่รับทราบ</span></div><div class="x"><b>${nFar}</b><span>ยอดไม่ตรง SL8 (≥10%)</span></div></div>`;
  const fl = `<div class="srtabs sm">${[['open','เปิดอยู่',op.length],['far','ยอดไม่ตรง',nFar],['done','ปิดแล้ว',0],['all','ทั้งหมด',0]].map(([k,l,n])=>`<button class="${f===k?'on':''}" data-sr="af:${k}">${l}${n?` <i>${n}</i>`:''}</button>`).join('')}</div>`;
  const rows = srAdminRows();
  const tb = rows.length ? `<div class="srtw"><table class="t srt"><thead><tr><th>แจ้งเมื่อ</th><th>รายการ</th><th>แจ้ง</th><th class="n">นับได้</th><th class="n">SL8</th><th class="n">ส่วนต่าง</th><th class="n">สั่งอยู่</th><th>คนแจ้ง</th><th>สถานะ</th><th></th></tr></thead><tbody>${rows.map(r=>{
      const d = num(r.diff), nx = NEXT[r.status];
      return `<tr class="${isOpen(r)?'':'closed'}"><td class="mono">${fmtT(r.time)}</td><td><div class="mono srtcode">${esc(r.item)}</div><b>${esc(descOf(r)||'-')}</b><div class="d">${r.uom?'หน่วย '+esc(r.uom):''}</div>${r.note?`<div class="d">หมายเหตุ: ${esc(r.note)}</div>`:''}</td><td>${kindChip(r.kind)}</td>
        <td class="n mono"><b>${esc(r.qty)}</b></td><td class="n mono">${r.sl8===''?'<span class="d">-</span>':esc(r.sl8)}</td>
        <td class="n mono ${far(r)?'srfar':''}">${d==null?'<span class="d">-</span>':(d>0?'+':'')+nf(d)}${far(r)?'<div><span class="chip c-r">ไม่ตรง</span></div>':''}</td><td class="n mono">${r.ordered===''||+r.ordered===0?'<span class="d">0</span>':esc(r.ordered)}</td>
        <td>${esc(r.user||'-')}</td><td>${stChip(r.status)}${r.pr?`<div class="mono d">PR ${esc(r.pr)}</div>`:''}</td>
        <td class="sract">${nx?`<button class="btn sm pri" data-sr="next:${esc(r.id)}">${esc(SR_ST[nx][0])}</button>`:''}${isOpen(r)?`<button class="btn sm" data-sr="set:${esc(r.id)}:cancel" title="ยกเลิก">ยกเลิก</button>`:''}</td></tr>`; }).join('')}</tbody></table></div>`
    : `<p class="d" style="padding:18px">${f==='open'?'ไม่มีรายการค้าง':'ไม่มีรายการ'}</p>`;
  const foot = `<p class="d" style="font-size:12px;margin-top:8px">ส่วนต่าง = นับได้ − SL8 On Hand ณ ตอนแจ้ง (ยอด SL8 จากไฟล์ที่นำเข้าล่าสุด) · "ไม่ตรง" = ต่างกันตั้งแต่ 10% ควรตรวจนับและปรับยอดใน SL8 · รายการ Consumable ในระบบ ${nf(SR.items.length)} รายการ</p>`;
  return h + warn + kpi + panel('รายการแจ้งขอ', fl + tb + foot, {flush:false});
};

/* ---------- hook into the app ---------- */
IC.sreq = '<path d="M4 10v4h3l6 4V6L7 10z"/><path d="M16 9a4 4 0 0 1 0 6M18.5 6.5a7.5 7.5 0 0 1 0 11"/>';
NAV[0].items.splice(4, 0, ['sreq', 'แจ้งขอจากพนักงาน']); GROUP.sreq = NAV[0].g; TITLE.sreq = 'แจ้งขอจากพนักงาน';
window.srStaff = srStaff; window.srAct = srAct; window.srOpenCount = () => SR.rows.filter(r=>mine().has(r.id) && isOpen(r)).length;
window.srReset = () => Object.assign(SR, {cat:'', q:'', pick:'', kind:'', qty:'', note:'', msg:'', tab:'new', ok:null});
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
.srkpi .r{border-left-color:var(--r)}.srkpi .a{border-left-color:var(--a)}.srkpi .n{border-left-color:var(--bl)}.srkpi .x{border-left-color:#7a3fb5}
@media(max-width:700px){.srkpi{grid-template-columns:repeat(2,minmax(0,1fr))}}
.srbar{background:var(--blb);color:var(--bl);border-radius:10px;padding:10px 12px;margin-bottom:10px}.srbar.bad{background:var(--rb);color:var(--r)}
.srt td{vertical-align:top}.srt th.n,.srt td.n{text-align:right}.srt tr.closed{opacity:.6}.srt .d{font-size:12px}.srfar{color:var(--r);font-weight:700}.sract{white-space:nowrap}.sract .btn{margin-left:4px}
`;
document.head.appendChild(st);
/* refresh: every 30 s while a "แจ้งขอ" screen is open, otherwise every 2 min (for the menu badge) */
if (SY.on) { setTimeout(()=>srLoad(), 1500); setInterval(()=>{ if (document.hidden) return; const on = (S.mode==='staff' && W.flow==='sreq') || (S.mode!=='staff' && S.page==='sreq'); if (on || Date.now()-SR.at > 12e4) srLoad(); }, 3e4); }
if (location.hash==='#sreq') go('sreq', false);
else if (location.hash==='#ask') { go('staff', false); W.flow = 'sreq'; render(); }
render();
})();
