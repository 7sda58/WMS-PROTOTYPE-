/* Digital Stock - "แจ้งขอ" (staff tell the store an item is running low or out, with the real count)
   Staff:  home tile "แจ้งขอ" > category (now: วัสดุสิ้นเปลือง) > search / scan item > ใกล้หมด or หมดแล้ว + count (required) > send
   Admin:  menu "แจ้งขอจากพนักงาน": count vs SL8 On Hand (diff), status รับทราบ > เปิด PR แล้ว > สั่งแล้ว > ของมาแล้ว
   Server: apps-script/StockReq.gs (tabs StockReq + Consumables). Loaded after the main script of index.html and uses its helpers. */
(function(){
if (!window.DSS) return;
const { S, W, P, NAV, GROUP, TITLE, IC, SY, AUTH, esc, sTop, nf, master, newId, head, panel, dKey, AuthError, sheetGet, sheetPost } = window.DSS;
const SR = { rows:[], items:[], ih:'', at:0, busy:false, err:'', srv:null, cat:'', q:'', pick:'', kind:'', qty:'', note:'', msg:'', tab:'new', done:null, sending:false };
const SR_CAT = { consum:{n:'วัสดุสิ้นเปลือง', en:'Consumables', ic:'🧤', c:'#b4530a', sub:'ถุงมือ เทป กระดาษทราย น็อต แหวน ฯลฯ'} };
const catInfo = c => SR_CAT[c] || {n:c, en:'', ic:'📦', c:'#5a6577', sub:''};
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
const itemOf = code => SR.items.find(x=>x[0].toUpperCase()===String(code).toUpperCase());
const mine = () => { let ids = []; try { ids = JSON.parse(localStorage.getItem('dss-srmine')||'[]'); } catch(e) {} return new Set(ids); };
const addMine = id => { const s = [...mine(), id].slice(-200); try { localStorage.setItem('dss-srmine', JSON.stringify(s)); } catch(e) {} };
try { const c = JSON.parse(localStorage.getItem('dss-sr')||'null'); if (c && Array.isArray(c.items)) Object.assign(SR, {items:c.items, ih:c.ih||'', rows:c.rows||[]}); } catch(e) {}
const cacheSave = () => { try { localStorage.setItem('dss-sr', JSON.stringify({items:SR.items, ih:SR.ih, rows:SR.rows})); } catch(e) {} };

/* ---------- data ---------- */
async function srLoad(manual){
  if (!SY.on || SR.busy || document.body.classList.contains('locked')) return; SR.busy = true;
  try {
    const j = await sheetGet('sreq=1' + (SR.ih ? '&ih=' + encodeURIComponent(SR.ih) : ''));
    if (!j.sreq) { SR.srv = false; SR.err = 'Apps Script ยังไม่มีส่วน "แจ้งขอ" ให้หัวหน้าเพิ่มไฟล์ StockReq.gs แล้ว Deploy เป็น New version'; return; }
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
  if (typing || document.querySelector('.modal:not([hidden])')) { if (W.flow==='sreq') { const b = document.getElementById('srres'); if (b) b.innerHTML = srResults(); } return; }
  if ((S.mode==='staff' && W.flow==='sreq') || (S.mode!=='staff' && S.page==='sreq') || S.mode!=='staff') render();
}
function navBadge(){
  const it = NAV[0].items.find(x=>x[0]==='sreq'); if (!it) return;
  const n = SR.rows.filter(r=>r.status==='new').length; it[2] = n || ''; it[3] = n ? 'warn' : '';
}

/* ---------- staff ---------- */
function srStaff(){
  if (SR.done) return srDone();
  if (SR.pick) return srForm();
  if (SR.cat) return srList();
  const n = SR.rows.filter(r=>mine().has(r.id) && isOpen(r)).length;
  const cats = [...new Set(SR.items.map(x=>x[3]||'consum'))]; if (!cats.length) cats.push('consum');
  const tb = `<div class="srtabs"><button class="${SR.tab==='new'?'on':''}" data-sr="tab:new">แจ้งใหม่</button><button class="${SR.tab==='mine'?'on':''}" data-sr="tab:mine">ที่ฉันแจ้ง${n?` <i>${n}</i>`:''}</button></div>`;
  const warn = !SY.on ? '<div class="snote">ยังไม่ได้เชื่อม Google Sheet ใช้ "แจ้งขอ" ไม่ได้</div>' : SR.err ? `<div class="snote">${esc(SR.err)}</div>` : '';
  if (SR.tab==='mine') return `<div class="swrap">${sTop('แจ้งขอ','Request')}${tb}${warn}${srMine()}</div>`;
  return `<div class="swrap">${sTop('แจ้งขอ','Request')}${tb}${warn}
    <div class="shead"><span>เลือกหมวดที่จะแจ้ง</span></div>
    <div class="srcats">${cats.map(c=>{ const i = catInfo(c), cnt = SR.items.filter(x=>(x[3]||'consum')===c).length, op = SR.rows.filter(r=>isOpen(r) && (r.cat||'consum')===c).length;
      return `<button class="sq" data-sr="cat:${esc(c)}" style="--c:${i.c}"><span class="srico">${i.ic}</span><span><b>${esc(i.n)}</b><small>${cnt?`${cnt} รายการ`:'ยังไม่มีรายการ'}${op?` · แจ้งค้าง ${op}`:''}</small></span><span class="go">›</span></button>`; }).join('')}</div>
    <p class="sfoot">เห็นของใกล้หมดหรือหมด แจ้งตรงนี้ได้เลย ไม่ต้องเดินไปบอก · ต้องใส่จำนวนที่เหลือจริงทุกครั้ง</p></div>`;
}
function srMine(){
  const m = mine(), list = SR.rows.filter(r=>m.has(r.id) || (AUTH.user && r.user===AUTH.user)).slice().reverse();
  if (!list.length) return '<p class="sfoot">ยังไม่มีรายการที่แจ้ง</p>';
  return `<div class="slist">${list.slice(0,40).map(r=>`<div class="srow ${isOpen(r)?'':'ok'}"><div><b>${esc(r.desc||r.item)}</b><span class="mono">${esc(r.item)} · นับได้ ${esc(r.qty)} ${esc(r.uom||'')} · ${fmtT(r.time)}</span><span>${kindChip(r.kind)} ${r._pend?'<span class="chip c-n">รอส่ง</span>':''}</span></div><div class="sr">${stChip(r.status)}${r.pr?`<span class="mono">PR ${esc(r.pr)}</span>`:''}</div></div>`).join('')}</div>`;
}
function srResults(){
  const q = SR.q.trim().toLowerCase(), words = q.split(/\s+/).filter(Boolean);
  let list = SR.items.filter(x=>(x[3]||'consum')===SR.cat);
  if (!list.length) return `<p class="sfoot">ยังไม่มีรายการในหมวดนี้ ให้แอดมินนำเข้าไฟล์ที่หน้า "แจ้งขอจากพนักงาน"</p>`;
  if (words.length) list = list.filter(x=>{ const s = (x[0]+' '+x[1]).toLowerCase(); return words.every(w=>s.includes(w)); });
  list = list.slice().sort((a,b)=>{ const ea = a[0].toLowerCase()===q ? 0 : a[0].toLowerCase().startsWith(q) ? 1 : 2, eb = b[0].toLowerCase()===q ? 0 : b[0].toLowerCase().startsWith(q) ? 1 : 2; return ea-eb || a[0].localeCompare(b[0]); });
  return `<div class="slist">${list.slice(0,40).map(x=>{ const o = openFor(x[0]), m = master(x[0]), loc = m && m[5] && !/^stock$/i.test(m[5]) ? m[5] : '';
    return `<button class="srow ${o?'warn':''}" data-sr="pick:${esc(x[0])}"><div><b>${esc(x[1]||x[0])}</b><span class="mono">${esc(x[0])}${x[2]?' · '+esc(x[2]):''}${loc?' · '+esc(loc):''}</span></div><div class="sr">${o?`${kindChip(o.kind)}<span>${esc(SR_ST[o.status]?SR_ST[o.status][0]:'')}</span>`:'<span>แจ้ง ›</span>'}</div></button>`; }).join('')}</div>
    <p class="sfoot">${list.length>40?`แสดง 40 จาก ${nf(list.length)} รายการ พิมพ์เพิ่มเพื่อให้แคบลง`:`${nf(list.length)} รายการ`}</p>`;
}
function srList(){
  const i = catInfo(SR.cat);
  return `<div class="swrap">${sTop(i.n,'เลือกรายการที่จะแจ้ง','sr:back')}
    <label class="sscan"><span>พิมพ์รหัสหรือชื่อ หรือสแกน QR ที่ชั้นวาง</span><span class="camrow"><input id="srq" value="${esc(SR.q)}" placeholder="เช่น GLOVE หรือ FAC0124" autocomplete="off"><button type="button" class="scam" data-cam="srq" aria-label="สแกนด้วยกล้อง">📷</button></span></label>
    <div id="srres">${srResults()}</div></div>`;
}
function srForm(){
  const x = itemOf(SR.pick) || [SR.pick,'','',SR.cat], o = openFor(x[0]), m = master(x[0]), loc = m && m[5] && !/^stock$/i.test(m[5]) ? m[5] : '';
  const out = SR.kind==='out';
  return `<div class="swrap">${sTop('แจ้งขอ', esc(catInfo(SR.cat).n), 'sr:list')}
    <div class="sritem"><b>${esc(x[1]||x[0])}</b><span class="mono">${esc(x[0])}${x[2]?' · หน่วย '+esc(x[2]):''}${loc?' · '+esc(loc):''}</span></div>
    ${o?`<div class="srnote">แจ้งไปแล้วโดย <b>${esc(o.user||'-')}</b> ${fmtT(o.time)} · ${stChip(o.status)}${o.pr?` PR ${esc(o.pr)}`:''}<br>ส่งอีกครั้งได้ ระบบจะอัปเดตจำนวนในรายการเดิม ไม่เปิดซ้ำ</div>`:''}
    <div class="shead"><span>1. สถานะของ</span></div>
    <div class="srkind"><button class="sbtn ${SR.kind==='low'?'srlow on':''}" data-sr="kind:low"><b>🟡 ใกล้หมด</b><span>ยังมีเหลืออยู่บ้าง</span></button><button class="sbtn ${out?'srout on':''}" data-sr="kind:out"><b>🔴 หมดแล้ว</b><span>ไม่มีเหลือเลย</span></button></div>
    <div class="shead"><span>2. จำนวนที่เหลือจริง <em class="srreq">* ต้องใส่</em></span></div>
    <div class="sqty"><button data-sr="q:-1" aria-label="ลด" ${out?'disabled':''}>−</button><input id="srqty" type="number" inputmode="decimal" min="0" step="any" value="${esc(SR.qty)}" placeholder="?" ${out?'readonly':''}><button data-sr="q:1" aria-label="เพิ่ม" ${out?'disabled':''}>+</button></div>
    <label class="sscan"><span>หมายเหตุ (ไม่ใส่ก็ได้)</span><input id="srnote" value="${esc(SR.note)}" placeholder="เช่น ใช้หมดเร็ว ช่วงนี้งานเยอะ" autocomplete="off"></label>
    ${SR.msg?`<div class="srerr" role="alert">${esc(SR.msg)}</div>`:''}
    <button class="sbtn pri" data-sr="send" ${SR.sending?'disabled':''}><b>${SR.sending?'กำลังส่ง...':o?'อัปเดตจำนวน':'ส่งแจ้งขอ'}</b></button></div>`;
}
function srDone(){
  const d = SR.done;
  return `<div class="swrap"><div class="sdone"><div class="sdone-st c-g">✓ แจ้งแล้ว</div>
    <h2 style="margin:10px 0 4px">${esc(d.desc||d.item)}</h2><p class="mono" style="margin:0 0 6px">${esc(d.item)} · ${d.kind==='out'?'หมดแล้ว':'ใกล้หมด'} · เหลือ ${esc(d.qty)} ${esc(d.uom||'')}</p>
    <p class="sfoot">${d.pend?'ยังส่งไม่ได้ (เน็ตหลุด) บันทึกไว้ในเครื่องแล้ว จะส่งให้เองเมื่อเน็ตกลับมา':'แอดมินเห็นรายการนี้แล้ว ดูสถานะได้ที่ "ที่ฉันแจ้ง"'}</p>
    <button class="sbtn pri" data-sr="again"><b>แจ้งรายการต่อไป</b></button><button class="sbtn" data-s="home"><b>กลับหน้าหลัก</b></button></div></div>`;
}
async function srSend(){
  const x = itemOf(SR.pick) || [SR.pick,'','',SR.cat];
  const qi = document.getElementById('srqty'); if (qi) SR.qty = qi.value; const ni = document.getElementById('srnote'); if (ni) SR.note = ni.value;
  if (!SR.kind) { SR.msg = 'เลือกก่อนว่า ใกล้หมด หรือ หมดแล้ว'; return render(); }
  const q = String(SR.qty).trim();
  if (q==='' || isNaN(+q) || +q<0) { SR.msg = 'ใส่จำนวนที่เหลือจริงก่อน (ถ้าไม่มีเลยให้กด "หมดแล้ว")'; render(); const i = document.getElementById('srqty'); if (i) i.focus(); return; }
  if (SR.kind==='low' && +q===0) { SR.msg = 'จำนวนเป็น 0 ให้กด "หมดแล้ว" แทน'; return render(); }
  const row = {id:newId(), cat:SR.cat||x[3]||'consum', item:x[0], kind:SR.kind, qty:+q, note:SR.note.trim(), device:/Mobi|Android/i.test(navigator.userAgent)?'mobile':'pc'};
  SR.msg = ''; SR.sending = true; render();
  let pend = false;
  try { const j = await sheetPost({action:'srAdd', rows:[row]}); if (j.bad && j.bad.length) { SR.sending = false; SR.msg = 'ระบบไม่รับจำนวนนี้ ตรวจตัวเลขแล้วส่งใหม่'; return render(); } }
  catch(e) {
    if (e instanceof AuthError) { SR.sending = false; return; }
    if (/unknown action/i.test(e.message||'')) { SR.sending = false; SR.msg = 'Apps Script ยังไม่มีส่วน "แจ้งขอ" ให้หัวหน้าอัปเดตก่อน'; return render(); }
    queue('srAdd', [row]); pend = true;                       /* offline: sent again by the normal sync */
  }
  addMine(row.id);
  const o = openFor(x[0]);
  if (o) Object.assign(o, {qty:row.qty, kind:o.kind==='out'||row.kind==='out'?'out':'low'}); else SR.rows.push({...row, desc:x[1], uom:x[2], time:new Date().toISOString(), user:AUTH.user||'', status:'new', _pend:pend});
  if (o) addMine(o.id);
  SR.sending = false; SR.done = {...row, desc:x[1], uom:x[2], pend}; navBadge(); cacheSave(); render();
  if (!pend) setTimeout(()=>srLoad(), 800);
}
function pickFromText(t){
  const s = String(t||'').trim(); if (!s) return null;
  const inCat = SR.items.filter(x=>(x[3]||'consum')===SR.cat);
  const exact = inCat.find(x=>x[0].toUpperCase()===s.toUpperCase()); if (exact) return exact[0];
  const up = s.toUpperCase(), hit = inCat.filter(x=>x[0].length>=4 && up.includes(x[0].toUpperCase())).sort((a,b)=>b[0].length-a[0].length)[0];   /* QR may hold a link or label text */
  return hit ? hit[0] : null;
}
function srAct(cmd){
  const c = cmd.split(':')[0], a = cmd.slice(cmd.indexOf(':')+1);
  if (c==='tab') SR.tab = a;
  else if (c==='cat') { SR.cat = a; SR.q = ''; setTimeout(()=>{ const i = document.getElementById('srq'); if (i && !/Mobi|Android/i.test(navigator.userAgent)) i.focus(); }, 30); }
  else if (c==='back') { SR.cat = ''; SR.q = ''; }
  else if (c==='list') { SR.pick = ''; SR.msg = ''; }
  else if (c==='pick') { Object.assign(SR, {pick:a, kind:'', qty:'', note:'', msg:''}); }
  else if (c==='kind') { const i = document.getElementById('srqty'); if (i && SR.kind!=='out') SR.qty = i.value; const n = document.getElementById('srnote'); if (n) SR.note = n.value; SR.kind = a; SR.msg = ''; if (a==='out') SR.qty = '0'; else if (SR.qty==='0') SR.qty = ''; }
  else if (c==='q') { const i = document.getElementById('srqty'); const v = Math.max(0, (+(i?i.value:SR.qty)||0) + (+a)); SR.qty = String(v); const n = document.getElementById('srnote'); if (n) SR.note = n.value; }
  else if (c==='send') return srSend();
  else if (c==='again') { Object.assign(SR, {done:null, pick:'', kind:'', qty:'', note:'', q:'', msg:''}); }
  else if (c==='reload') return srLoad(true);
  else if (c==='af') { SR.af = a; }
  else if (c==='next' || c==='set') return adminSet(cmd);
  else if (c==='xl') return srExcel();
  render();
}
document.addEventListener('click', e=>{ const b = e.target.closest('[data-sr]'); if (!b || b.disabled) return; e.preventDefault(); srAct(b.dataset.sr); });
document.addEventListener('input', e=>{
  if (e.target.id==='srq') { SR.q = e.target.value; const b = document.getElementById('srres'); if (b) b.innerHTML = srResults(); }
  if (e.target.id==='srqty') { SR.qty = e.target.value; if (SR.msg) { SR.msg = ''; const m = document.querySelector('.srerr'); if (m) m.remove(); } }
  if (e.target.id==='srnote') SR.note = e.target.value;
});
document.addEventListener('keydown', e=>{
  if (e.key!=='Enter' || e.isComposing) return;
  if (e.target.id==='srq') { e.preventDefault(); const code = pickFromText(e.target.value); if (code) { SR.q = ''; srAct('pick:'+code); } else { const p = pickFromText(SR.q); if (!p) toast('ไม่พบรหัสนี้ในหมวดนี้'); } }
  else if (e.target.id==='srqty') { e.preventDefault(); srSend(); }
});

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
    .concat(rows.map(r=>[fmtT(r.time), catInfo(r.cat).n, r.item, r.desc, r.uom, r.kind==='out'?'หมดแล้ว':'ใกล้หมด', num(r.qty), num(r.sl8), num(r.diff), num(r.ordered), r.user, (SR_ST[r.status]||[r.status])[0], r.pr, r.note, fmtT(r.updAt), r.updBy]));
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
      return `<tr class="${isOpen(r)?'':'closed'}"><td class="mono">${fmtT(r.time)}</td><td><b>${esc(r.desc||'-')}</b><div class="mono d">${esc(r.item)}${r.uom?' · '+esc(r.uom):''}</div>${r.note?`<div class="d">💬 ${esc(r.note)}</div>`:''}</td><td>${kindChip(r.kind)}</td>
        <td class="n mono"><b>${esc(r.qty)}</b></td><td class="n mono">${r.sl8===''?'<span class="d">-</span>':esc(r.sl8)}</td>
        <td class="n mono ${far(r)?'srfar':''}">${d==null?'<span class="d">-</span>':(d>0?'+':'')+nf(d)}${far(r)?' ⚠':''}</td><td class="n mono">${r.ordered===''||+r.ordered===0?'<span class="d">0</span>':esc(r.ordered)}</td>
        <td>${esc(r.user||'-')}</td><td>${stChip(r.status)}${r.pr?`<div class="mono d">PR ${esc(r.pr)}</div>`:''}</td>
        <td class="sract">${nx?`<button class="btn sm pri" data-sr="next:${esc(r.id)}">${esc(SR_ST[nx][0])}</button>`:''}${isOpen(r)?`<button class="btn sm" data-sr="set:${esc(r.id)}:cancel" title="ยกเลิก">ยกเลิก</button>`:''}</td></tr>`; }).join('')}</tbody></table></div>`
    : `<p class="d" style="padding:18px">${f==='open'?'ไม่มีรายการค้าง':'ไม่มีรายการ'}</p>`;
  const foot = `<p class="d" style="font-size:12px;margin-top:8px">ส่วนต่าง = นับได้ − SL8 On Hand ณ ตอนแจ้ง (ยอด SL8 จากไฟล์ที่นำเข้าล่าสุด) · ⚠ = ต่างกันตั้งแต่ 10% ควรตรวจและปรับยอดใน SL8 · รายการ Consumable ในระบบ ${nf(SR.items.length)} รายการ</p>`;
  return h + warn + kpi + panel('รายการแจ้งขอ', fl + tb + foot, {flush:false});
};

/* ---------- hook into the app ---------- */
IC.sreq = '<path d="M4 10v4h3l6 4V6L7 10z"/><path d="M16 9a4 4 0 0 1 0 6M18.5 6.5a7.5 7.5 0 0 1 0 11"/>';
NAV[0].items.splice(4, 0, ['sreq', 'แจ้งขอจากพนักงาน']); GROUP.sreq = NAV[0].g; TITLE.sreq = 'แจ้งขอจากพนักงาน';
window.srStaff = srStaff; window.srAct = srAct; window.srOpenCount = () => SR.rows.filter(r=>mine().has(r.id) && isOpen(r)).length;
window.srReset = () => Object.assign(SR, {cat:'', q:'', pick:'', kind:'', qty:'', note:'', msg:'', tab:'new', done:null});
navBadge();
const st = document.createElement('style');
st.textContent = `
.srtabs{display:flex;gap:6px;background:#e9edf3;border-radius:12px;padding:4px}.srtabs button{flex:1;border:0;background:transparent;border-radius:9px;padding:10px;font:600 15px inherit;font-family:inherit;color:var(--mut);cursor:pointer}.srtabs button.on{background:#fff;color:var(--ink);box-shadow:0 1px 2px rgba(0,0,0,.08)}.srtabs i{font-style:normal;background:var(--r);color:#fff;border-radius:9px;padding:0 7px;font-size:12px;margin-left:4px}
.srtabs.sm{display:inline-flex;flex-wrap:wrap;margin-bottom:10px;max-width:100%}.srtw{overflow-x:auto;-webkit-overflow-scrolling:touch}.srt{min-width:900px}.srtabs.sm button{flex:none;padding:6px 14px;font-size:13px}
.srcats{display:grid;gap:10px}.srcats .sq{min-height:76px}.srcats .go{margin-left:auto;font-size:26px;color:var(--mut)}.srico{font-size:30px;line-height:1}
.sritem{background:#fff;border:1px solid var(--line);border-left:5px solid #b4530a;border-radius:12px;padding:14px 16px;display:flex;flex-direction:column;gap:4px}.sritem b{font-size:20px}.sritem span{color:var(--mut)}
.srnote{background:#fffaf0;border:1px solid #f0d9a6;border-radius:12px;padding:12px 14px;font-size:14px;line-height:1.6}
.srkind{display:grid;grid-template-columns:1fr 1fr;gap:10px}.srkind .sbtn{min-height:76px}.srkind .sbtn.on.srlow{background:#fdf1d8;border:2px solid #a05f00}.srkind .sbtn.on.srout{background:#fbe8e6;border:2px solid #c0352b}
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
