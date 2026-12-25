/* Digital Stock - "ถ่ายใบหาโลเคชั่น" (25-Dec-2026)
   Staff > ค้นหาไอเทม > ถ่ายใบหาโลเคชั่น: photo of a picking list / request form -> item codes -> locations in walking order.
   - The photo is read on this device (Tesseract.js from the CDN). It is never uploaded and never stored.
   - Reads nothing but item codes. Writes nothing to the Google Sheet, does not change stock.
   - Locations: the same lookup as the rest of the app (master() + the master files).
   - Many codes differ by one digit, so a code is accepted by itself only when it is in the item list AND
     (the item name is on the same printed line, or a second close-up reading gives the same code). Everything else is
     shown in yellow with the picture, and a person chooses.
   Loaded after the main script of index.html, uses window.DSS. */
(function(){
if (!window.DSS) return;
const { W, SY, IM, MA, loadMA, master, esc, nf, sTop } = window.DSS;
const LIB = 'https://cdn.jsdelivr.net/npm/tesseract.js@7.0.0/dist/tesseract.min.js', SRI = 'sha384-2BQ3U3OdKOb0Uczxqr41I9UvZkzr4V9Hv8uSzMMZAlmhsFClvdZX5wi5fDCzG+tM';
const KEY = 'dss-pick';
const PK = { view:'shot', rows:[], ask:[], busy:0, msg:'', err:'', pages:0, seq:0, run:0, last:'' };
try { const o = JSON.parse(localStorage.getItem(KEY) || 'null'); if (o && Array.isArray(o.rows) && (o.rows.length || (o.ask||[]).length)) { PK.rows = o.rows.filter(r=>r && r.c).map(r=>({c:String(r.c), n:+r.n||1, done:!!r.done})); PK.ask = (Array.isArray(o.ask) ? o.ask : []).map(q=>({id:++PK.seq, t:String(q.t||''), cands:Array.isArray(q.cands) ? q.cands.map(String) : [], img:''})); PK.view = o.view==='list' ? 'list' : 'shot'; PK.pages = +o.pages||0; } } catch(e) {}
const save = () => { try { PK.rows.length || PK.ask.length ? localStorage.setItem(KEY, JSON.stringify({rows:PK.rows, ask:PK.ask.map(q=>({t:q.t, cands:q.cands})), view:PK.view, pages:PK.pages})) : localStorage.removeItem(KEY); } catch(e) {} };
const draw = () => { if (W.flow!=='pick') return;   /* keep what is being typed when the page is drawn again */
  const a = document.activeElement, id = a && /^pki\d+$/.test(a.id||'') ? a.id : '', v = {}; document.querySelectorAll('.pkin input').forEach(i=>{ if (i.value) v[i.id] = i.value; });
  window.DSS.render(); Object.keys(v).forEach(k=>{ const i = document.getElementById(k); if (i) i.value = v[k]; }); if (id) { const i = document.getElementById(id); if (i) i.focus({preventScroll:true}); } };

/* ---------- item codes ---------- */
const CONF = {O:'0',Q:'0',D:'0',I:'1',L:'1','|':'1','!':'1',S:'5','$':'5',B:'8',Z:'2',G:'6',T:'7'};      /* shapes a reader mixes up */
const canon = s => [...String(s).toUpperCase()].filter(c=>/[A-Z0-9|!$]/.test(c)).map(c=>CONF[c]||c).join('');
let IDX = null;
function index(){
  const n = (IM.rows||[]).length + (MA.rows||[]).length; if (IDX && IDX.n===n) return IDX;
  const all = new Map(), can = new Map(), list = [];
  const put = c => { c = String(c||'').trim(); const k = c.toUpperCase(); if (!k || all.has(k) || !usable(k)) return; all.set(k, c); const q = canon(k); if (!can.has(q)) can.set(q, []); can.get(q).push(c); list.push([c, q]); };
  (IM.rows||[]).forEach(r=>put(r[0])); (MA.rows||[]).forEach(r=>put(r.it));
  return IDX = {n, all, can, list};
}
/* plain short numbers (580, 1029) are also item codes in SL8, but on paper they look like quantities: those must be typed */
const usable = k => /\d/.test(k) && !/[\s*#\[]/.test(k) && k.length>=5 && (/-/.test(k) || /[A-Z]/.test(k));
const nameOf = c => { const m = master(c); return m ? String(m[1]||'') : ''; };
const words = s => String(s||'').toUpperCase().split(/[^A-Z0-9]+/).filter(w=>w.length>=3 && /[A-Z]{2}/.test(w));
/* how well the item name fits the text of the printed line, 0..1 */
function nameFit(code, line){
  const a = words(nameOf(code)); if (!a.length) return 0;
  const b = words(line).map(canon); if (!b.length) return 0;
  const hit = a.filter(w=>{ const q = canon(w); return b.some(x=>x===q || (q.length>=5 && near(x, q))); });
  return hit.length>=2 || (a.length===1 && hit.length===1) ? hit.length/a.length : hit.length ? hit.length/a.length*.6 : 0;
}
/* true when a and b differ by at most one letter (changed, missing or extra) */
function near(a, b){
  if (Math.abs(a.length-b.length)>1) return false; let i = 0; while (i<a.length && i<b.length && a[i]===b[i]) i++;
  if (a.length===b.length) return a.slice(i+1)===b.slice(i+1);
  return a.length>b.length ? a.slice(i+1)===b.slice(i) : a.slice(i)===b.slice(i+1);
}
/* a and b differ by at most two letters */
function near2(a, b){
  if (Math.abs(a.length-b.length)>2) return false; let i = 0; while (i<a.length && i<b.length && a[i]===b[i]) i++;
  const x = a.slice(i), y = b.slice(i); return near(x,y) || near(x.slice(1),y.slice(1)) || near(x.slice(1),y) || near(x,y.slice(1));
}
/* the item for one printed text: {code, how:'exact'|'shape'} or null */
function find(t){
  const I = index(), u = t.toUpperCase().replace(/^-+|-+$/g,''); if (I.all.has(u)) return {code:I.all.get(u), how:'exact'};
  const q = canon(u), h = q.length>=5 ? I.can.get(q) : null; return h && h.length===1 ? {code:h[0], how:'shape'} : null;
}
const isDate = t => /^\d{1,2}-(\d{1,2}|[A-Z]{3})-\d{2,4}$/.test(t) || /^\d{4}-\d{2}-\d{2}$/.test(t);
const isRack = t => /^[A-Z]{1,3}\d{2}-[0-9A-Z]{1,2}(-\d{1,2})?$/.test(t);
const looksCode = t => /^[0-9OILSBZG]{3,4}-[0-9OILSBZGT]{3,4}(-|$)/.test(t) || /^[A-Z]{2,4}-?\d{4}$/.test(t);
/* text that can be a code inside one printed line: [{t, a, b}] = text + first / last word */
function cuts(ws){
  const out = [];
  for (let i = 0; i<ws.length; i++) {
    let t = ws[i].t; let j = i;
    while (j+1<ws.length && (/-$/.test(t) || /^-/.test(ws[j+1].t)) && ws[j+1].t.length<=6 && t.length<20) { j++; t += ws[j].t; }   /* "9007- 0180-T" */
    if (/\d/.test(t) && t.replace(/[^A-Z0-9]/g,'').length>=5) out.push({t, a:i, b:j}); i = j;
  }
  return out;
}
const tidy = s => String(s||'').toUpperCase().replace(/[–—_~=]/g,'-').replace(/^[^A-Z0-9]+|[^A-Z0-9-]+$/g,'').replace(/-{2,}/g,'-');

/* ---------- picture ---------- */
async function toCanvas(file){
  let img; try { img = await createImageBitmap(file, {imageOrientation:'from-image'}); } catch(e) {
    img = await new Promise((ok, no)=>{ const i = new Image(), u = URL.createObjectURL(file); i.onload = ()=>{ URL.revokeObjectURL(u); ok(i); }; i.onerror = ()=>{ URL.revokeObjectURL(u); no(new Error('เปิดรูปนี้ไม่ได้')); }; i.src = u; }); }
  const w = img.width, h = img.height, k = Math.min(2, 2600/Math.max(w,h)), c = document.createElement('canvas');
  c.width = Math.round(w*k); c.height = Math.round(h*k); const x = c.getContext('2d', {willReadFrequently:true}); x.imageSmoothingQuality = 'high'; x.drawImage(img, 0, 0, c.width, c.height); if (img.close) img.close();
  return c;
}
function turn(c, deg){ const o = document.createElement('canvas'), s = deg%180!==0; o.width = s?c.height:c.width; o.height = s?c.width:c.height; const x = o.getContext('2d', {willReadFrequently:true}); x.translate(o.width/2, o.height/2); x.rotate(deg*Math.PI/180); x.drawImage(c, -c.width/2, -c.height/2); return o; }
/* grey picture with the paper made evenly white (removes shadows of a hand or a shelf) */
function clean(c){
  const w = c.width, h = c.height, x = c.getContext('2d', {willReadFrequently:true}), d = x.getImageData(0,0,w,h), p = d.data, S = 24, gw = Math.ceil(w/S), gh = Math.ceil(h/S), g = new Float32Array(gw*gh);
  for (let i = 0; i<p.length; i += 4) p[i] = (p[i]*77 + p[i+1]*150 + p[i+2]*29)>>8;
  for (let y = 0; y<gh; y++) for (let q = 0; q<gw; q++) { const v = []; for (let yy = y*S; yy<Math.min(h,(y+1)*S); yy += 3) for (let xx = q*S; xx<Math.min(w,(q+1)*S); xx += 3) v.push(p[(yy*w+xx)*4]); v.sort((a,b)=>a-b); g[y*gw+q] = v[Math.floor(v.length*.85)] || 255; }
  const b = new Float32Array(gw*gh);   /* brightest neighbour, then smooth: text and table lines do not count as paper */
  for (let y = 0; y<gh; y++) for (let q = 0; q<gw; q++) { let m = 0, s = 0, n = 0; for (let j = -1; j<=1; j++) for (let i = -1; i<=1; i++) { const Y = y+j, X = q+i; if (Y<0||X<0||Y>=gh||X>=gw) continue; const v = g[Y*gw+X]; m = Math.max(m,v); s += v; n++; } b[y*gw+q] = (m + s/n)/2; }
  for (let y = 0; y<h; y++) { const fy = Math.min(gh-1, Math.max(0,(y+.5)/S-.5)), y0 = Math.floor(fy), y1 = Math.min(gh-1,y0+1), ty = fy-y0;
    for (let q = 0; q<w; q++) { const fx = Math.min(gw-1, Math.max(0,(q+.5)/S-.5)), x0 = Math.floor(fx), x1 = Math.min(gw-1,x0+1), tx = fx-x0;
      const bg = (b[y0*gw+x0]*(1-tx)+b[y0*gw+x1]*tx)*(1-ty) + (b[y1*gw+x0]*(1-tx)+b[y1*gw+x1]*tx)*ty, i = (y*w+q)*4; let v = p[i]/Math.max(40,bg); v = (v-.35)/.55; v = v<0?0:v>1?255:v*255; p[i] = p[i+1] = p[i+2] = v; p[i+3] = 255; } }
  const o = document.createElement('canvas'); o.width = w; o.height = h; o.getContext('2d', {willReadFrequently:true}).putImageData(d,0,0); return o;
}
function crop(c, b, px, k){ const x0 = Math.max(0,b.x0-px), y0 = Math.max(0,b.y0-px*.6), w = Math.min(c.width,b.x1+px)-x0, h = Math.min(c.height,b.y1+px*.6)-y0, o = document.createElement('canvas'); o.width = Math.max(1,Math.round(w*k)); o.height = Math.max(1,Math.round(h*k)); const x = o.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0,0,o.width,o.height); x.imageSmoothingQuality = 'high'; x.drawImage(c, x0,y0,w,h, 0,0,o.width,o.height); return o; }

/* ---------- reader ---------- */
let LP = null, WK = null, onProg = null;
const lib = () => window.Tesseract ? Promise.resolve() : LP || (LP = new Promise((ok, no)=>{ const s = document.createElement('script'); s.src = LIB; s.integrity = SRI; s.crossOrigin = 'anonymous'; s.onload = ok; s.onerror = ()=>{ LP = null; s.remove(); no(new Error('โหลดตัวอ่านไม่ได้ ครั้งแรกต้องต่ออินเทอร์เน็ต')); }; document.head.appendChild(s); }));
const worker = () => WK || (WK = lib().then(()=>window.Tesseract.createWorker('eng', 1, {logger:m=>onProg && onProg(m), errorHandler:()=>{}})).catch(e=>{ WK = null; throw e instanceof Error ? e : new Error('โหลดตัวอ่านไม่ได้ ครั้งแรกต้องต่ออินเทอร์เน็ต'); }));
async function itemsReady(){
  for (let i = 0; i<120; i++) { if (IM.rows && MA.rows) return; try { await loadMA(); } catch(e) {} if (IM.rows && MA.rows) return; if (MA.err && i>2) break; await new Promise(r=>setTimeout(r,500)); }
  if (!IM.rows && !MA.rows) throw new Error('โหลดรายชื่อไอเทมไม่ได้ ตรวจอินเทอร์เน็ตแล้วลองใหม่');
}
async function lines(wk, c, psm){
  await wk.setParameters({tessedit_pageseg_mode:psm, tessedit_char_whitelist:'', preserve_interword_spaces:'1'});
  const r = await wk.recognize(c, {}, {text:false, blocks:true}), out = [];
  (r.data.blocks||[]).forEach(b=>b.paragraphs.forEach(p=>p.lines.forEach(l=>out.push(l.words.map(w=>({t:tidy(w.text), raw:w.text, cf:w.confidence, b:w.bbox})).filter(w=>w.t)))));
  return out;
}
/* one picture -> [{t, code, sure, cands, img}] */
async function readImage(file, say){
  say = say || (()=>{}); say('กำลังเตรียมตัวอ่าน', 0);
  onProg = m => { if (/loading|initializ/.test(m.status||'')) say('กำลังเตรียมตัวอ่าน (ครั้งแรกใช้เวลาสักครู่)', 0); else if (m.status==='recognizing text') say('กำลังอ่านรูป', m.progress||0); };
  const wk = await worker(); await itemsReady();
  let src = await toCanvas(file), pic, L, best = null;
  for (const deg of [0, 90, 270, 180]) {
    const s = deg ? turn(src, deg) : src, p = clean(s), l = await lines(wk, p, '6');
    const n = l.reduce((k, ws)=>k + cuts(ws).filter(x=>find(x.t)).length, 0);
    if (!best || n>best.n) best = {n, s, p, l}; if (n>=1) break;
  }
  pic = best.p; src = best.s; L = best.l; onProg = null;
  /* the other page layout mode finds lines the first one missed; same place on the paper = same line */
  const more = await lines(wk, pic, '11'), seen = [];
  const got = [], put = (ws, all) => cuts(ws).forEach(x=>{ const A = ws[x.a].b, B = ws[x.b].b, b = {x0:Math.min(A.x0,B.x0), y0:Math.min(A.y0,B.y0), x1:Math.max(A.x1,B.x1), y1:Math.max(A.y1,B.y1)}, cy = (b.y0+b.y1)/2, h = b.y1-b.y0;
    if (seen.some(q=>Math.abs(q.cy-cy)<Math.max(6,h*.7) && Math.min(q.b.x1,b.x1)-Math.max(q.b.x0,b.x0) > .5*Math.min(q.b.x1-q.b.x0,b.x1-b.x0))) return;
    const near_ = all.filter(w=>Math.abs((w.b.y0+w.b.y1)/2-cy)<h*.8).map(w=>w.raw).join(' ');
    const it = {t:x.t, b, cy, h, cf:Math.min(...ws.slice(x.a,x.b+1).map(w=>w.cf)), line:near_}; if (judge(it)) { seen.push(it); got.push(it); } });
  const f1 = L.flat(), f2 = more.flat();
  L.forEach(ws=>put(ws, f1)); more.forEach(ws=>put(ws, f1.concat(f2)));
  /* codes stand in one column: find it, and look again at rows of the table where no code was read, so a row is never lost silently */
  const col = column(got);
  if (col) { got.forEach(g=>{ g.off = Math.abs(g.b.x0-col.x(g.cy)) > g.h*3; });
    const I = got.filter(g=>!g.off).sort((x,y)=>x.cy-y.cy), gaps = I.slice(1).map((g,i)=>g.cy-I[i].cy).sort((x,y)=>x-y), sp = gaps[Math.floor(gaps.length*.3)], H = I[Math.floor(I.length/2)].h, Wd = Math.max(...I.map(g=>g.b.x1-g.b.x0));
    const fill = cy => { if (cy<H || cy>pic.height-H) return false; const x0 = col.x(cy), row = f1.concat(f2).filter(w=>Math.abs((w.b.y0+w.b.y1)/2-cy)<sp*.45 && w.b.x0<x0+Wd && w.b.x1>x0-H); if (!row.length) return false;
      const r = row.filter(w=>w.b.x1>x0 ), y0 = Math.min(...r.map(w=>w.b.y0), cy-H*.6), y1 = Math.max(...r.map(w=>w.b.y1), cy+H*.6); got.push({t:r.map(w=>w.t).join(''), b:{x0:Math.max(0,x0-H*.3), y0:Math.max(y0,cy-sp*.45), x1:Math.min(pic.width,x0+Wd+H*.3), y1:Math.min(y1,cy+sp*.45)}, cy, h:H, cf:0, f1:null, fill:true, line:f1.concat(f2).filter(w=>Math.abs((w.b.y0+w.b.y1)/2-cy)<H*.9).map(w=>w.raw).join(' ')}); return true; };
    if (sp>H) { for (let i = 1; i<I.length; i++) { const m = Math.round((I[i].cy-I[i-1].cy)/sp); if (m>1 && m<=6) for (let k = 1; k<m; k++) fill(I[i-1].cy + (I[i].cy-I[i-1].cy)*k/m); }
      for (let k = 1; k<=3 && fill(I[0].cy-sp*k); k++); for (let k = 1; k<=6 && fill(I[I.length-1].cy+sp*k); k++); } }
  /* second, close-up reading of every code */
  await wk.setParameters({tessedit_pageseg_mode:'7', tessedit_char_whitelist:'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789-', preserve_interword_spaces:'0'});
  const out = [], N = got.length;
  for (let i = 0; i<N; i++) {
    const g = got[i]; say('กำลังตรวจซ้ำ', i/N*.6);
    const k = Math.max(1, Math.min(3.5, 46/Math.max(8,g.h))), r = await wk.recognize(crop(pic, g.b, g.h*.45, k)); g.t2 = tidy(r.data.text.replace(/\s+/g,'')); g.cf2 = r.data.confidence; g.v = decide(g);
  }
  /* a blurred photo: the readings agree on wrong digits too, so then only names and people decide */
  const blur = N>=5 && got.filter(g=>g.v && g.v.sure).length < N*.42;
  for (let i = 0; i<N; i++) {
    const g = got[i]; let v = g.v; g.blur = blur; say('กำลังตรวจซ้ำ', .6+i/N*.4);
    if (v && !v.sure && !g.off && v.cands.length) {   /* still open: read it twice more, from the untouched photo and at another size */
      g.more = []; for (const [im, q, px] of [[src, 60, .6], [pic, 34, .3]]) { const z = await wk.recognize(crop(im, g.b, g.h*px, Math.max(.8, Math.min(4, q/Math.max(8,g.h))))); g.more.push(part(tidy(z.data.text.replace(/\s+/g,'')))); }
      v = decide(g); }
    if (v) { v.img = v.sure ? '' : crop(src, g.b, g.h*.8, Math.min(2, 520/Math.max(1,g.b.x1-g.b.x0+g.h*1.6))).toDataURL('image/jpeg', .8); v.y = g.cy; out.push(v); }
  }
  out.sort((a,b)=>a.y-b.y); out.blur = blur; return out;
}
/* x of the code column at a height (the paper can be tilted), or null when there is no clear column */
function column(got){
  const g = got.filter(x=>x.f1 && x.f1.how==='exact'); if (g.length<4) return null; let best = null;
  for (let i = 0; i<g.length; i++) for (let j = i+1; j<g.length; j++) { const dy = g[j].cy-g[i].cy; if (Math.abs(dy)<g[i].h*2) continue; const m = (g[j].b.x0-g[i].b.x0)/dy; if (Math.abs(m)>.35) continue; const n = g.filter(q=>Math.abs(q.b.x0-(g[i].b.x0+m*(q.cy-g[i].cy)))<q.h).length; if (!best || n>best.n) best = {n, m, x:g[i].b.x0, y:g[i].cy}; }
  return best && best.n>=4 && best.n>=g.length*.5 ? {x:cy=>best.x+best.m*(cy-best.y)} : null;
}
/* longest part of a text that is an item ("9007-0180-T-BOLT" -> 9007-0180-T) */
function part(t){ const s = t.split('-'); for (let n = s.length; n>=1; n--) { const u = s.slice(0,n).join('-'); if (u.replace(/-/g,'').length<5) break; const f = find(u); if (f) return {...f, t:u}; } return null; }
function judge(g){ if (isDate(g.t)) return false; g.f1 = part(g.t); if (g.f1) return true; return looksCode(g.t) && !isRack(g.t); }
function decide(g){
  const a = g.f1, b = part(g.t2||''), fit = c => nameFit(c, g.line);
  const c = new Map(), add = (code, s) => { if (code) c.set(code, Math.max(c.get(code)||0, s + fit(code))); };
  if (a) add(a.code, a.how==='exact' ? .5 : .4); if (b) add(b.code, b.how==='exact' ? .5 : .4);
  const same = a && b && a.code===b.code, nf_ = a ? fit(a.code) : 0, nb = b ? fit(b.code) : 0;
  /* other items that look almost the same and whose name fits the line as well: then the picture must decide, not the program */
  const T = [...new Set([canon(g.t), canon(g.t2||'')])].filter(x=>x.length>=6), kin = [];
  for (const [code, q] of index().list) { if (T.some(x=>near(x,q))) kin.push(code), add(code, .1); else if (T.some(x=>near2(x,q)) && fit(code)>=.5) kin.push(code), add(code, 0); }
  const alone = code => !kin.some(k=>k!==code && fit(k)>=fit(code)-.15);
  let ok = '';
  if (g.more) { const vote = new Map(); [a, b, ...g.more].forEach(f=>{ if (f) vote.set(f.code, (vote.get(f.code)||0) + (f.how==='exact' ? 1 : .5)); g.more.forEach(m=>m && add(m.code, .3)); });
    const o = [...vote].sort((x,y)=>y[1]-x[1]); if (o.length && o[0][1]>=3 && (!g.blur || alone(o[0][0])) && (o.length===1 || (o[1][1]<=1 && o[0][1]>=3 && nameFit(o[0][0], g.line)>=nameFit(o[1][0], g.line)))) ok = o[0][0]; }
  if (ok) {} else
  if (same && a.how==='exact' && b.how==='exact' && Math.min(g.cf, g.cf2)>=80) ok = a.code;                 /* two clear readings, the same item */
  else if (a && nf_>=.5 && (!b || same || nb<nf_-.3) && alone(a.code)) ok = a.code;                            /* the printed name says so, and no look-alike fits */
  else if (b && nb>=.5 && (!a || nf_<nb-.3) && alone(b.code)) ok = b.code;
  const cands = [...c].sort((x,y)=>y[1]-x[1]).slice(0,4).map(x=>x[0]);
  if (g.off) return ok && c.size ? {t:g.t, code:'', sure:false, cands} : null;                                 /* a code inside a description: ask */
  if (ok) return {t:g.t, code:ok, sure:true};
  const n = (g.t2||'').replace(/[^0-9]/g,'').length;
  if (!cands.length && !(g.fill ? n>=4 : looksCode(g.t) && g.t.replace(/-/g,'').length>=7)) return null;
  return {t:g.fill ? g.t2||g.t : g.t, code:'', sure:false, cands};
}

/* ---------- locations (same lookup as the rest of the app) ---------- */
const OUT = /SRIRACHA/i, RACK = /^[A-Z]{1,6}\d{0,2}-[0-9A-Z]+(-\d+)?$/i, rank = l => OUT.test(l) ? 2 : RACK.test(l) ? 0 : 1;
function locsOf(code){
  const m = master(code), x = MA.map.get(String(code).trim().toLowerCase()), seen = new Set(), out = [];
  [m && m[5], x && x[5], x && x.all].forEach(s=>String(s||'').split(' / ').forEach(l=>{ l = l.replace(/\s+/g,' ').trim(); const k = l.toUpperCase(); if (l && k!=='STOCK' && l!=='0' && !seen.has(k)) { seen.add(k); out.push(l); } }));
  return out.map((l,i)=>[rank(l),i,l]).sort((a,b)=>a[0]-b[0]||a[1]-b[1]).map(a=>a[2]);
}
const walk = () => PK.rows.map((r,i)=>({r, i, l:locsOf(r.c)})).sort((a,b)=>{ const ka = a.l.length ? rank(a.l[0]) : 3, kb = b.l.length ? rank(b.l[0]) : 3; return ka-kb || String(a.l[0]||'').localeCompare(String(b.l[0]||''), 'en', {numeric:true}) || a.r.c.localeCompare(b.r.c, 'en', {numeric:true}); });

/* ---------- actions ---------- */
function addRow(code, n){ const o = PK.rows.find(r=>r.c.toUpperCase()===code.toUpperCase()); if (o) { o.n += n||1; return; } PK.rows.push({c:code, n:n||1, done:false}); }
const say = (t, p) => { PK.msg = t; const e = document.getElementById('pkmsg'), b = document.getElementById('pkbar'); if (e) e.textContent = t; if (b) b.style.width = Math.round((p||0)*100)+'%'; };
let Qf = [];
async function addFiles(fs){
  Qf.push(...fs); if (PK.busy) { draw(); return; } PK.busy = 1; PK.err = ''; PK.last = ''; const run = ++PK.run; draw();
  let ok = 0, ask = 0;
  while (Qf.length && run===PK.run) {
    const f = Qf.shift(); PK.msg = ''; draw();
    try { const r = await readImage(f, (t,p)=>{ if (run===PK.run) say(t, p); }); if (run!==PK.run) return;
      PK.pages++; if (r.blur) PK.err = 'รูปนี้ไม่ค่อยชัด มีหลายรหัสต้องตรวจ ถ่ายใหม่ให้ใกล้และนิ่งจะแม่นกว่า'; r.forEach(x=>{ if (x.sure) { addRow(x.code); ok++; } else { PK.ask.push({id:++PK.seq, t:x.t, cands:x.cands, img:x.img}); ask++; } });
      if (!r.length) PK.err = 'ไม่เจอรหัสในรูปนี้ ลองถ่ายใหม่ให้ใกล้ขึ้น ตรง และสว่าง'; }
    catch(e) { if (run!==PK.run) return; PK.err = (e && e.message) || 'อ่านรูปไม่ได้ ลองถ่ายใหม่'; }
    save();
  }
  if (run!==PK.run) return; PK.busy = 0; PK.last = ok||ask ? `อ่านได้ ${ok} รหัส` + (ask ? ` · ต้องตรวจ ${ask}` : '') : ''; draw();
}
function typed(v){ const t = String(v||'').trim(); if (!t) return null; const m = master(t) || (f=>f && master(f.code))(find(tidy(t))); return m ? String(m[0]) : null; }
const toast = m => window.DSS.toast(m);
window.pkAct = a => {
  const [c, x] = [a.split(':')[0], a.slice(a.indexOf(':')+1)];
  if (c==='back') { if (PK.view==='list') PK.view = 'shot'; else { W.flow = 'fmenu'; save(); window.DSS.render(); window.scrollTo(0,0); return; } }
  else if (c==='list') PK.view = 'list';
  else if (c==='tick') { const r = PK.rows[+x]; if (r) r.done = !r.done; }
  else if (c==='del') { PK.rows.splice(+x, 1); }
  else if (c==='use') { const [id, k] = x.split(':'), q = PK.ask.find(y=>y.id===+id); if (q && q.cands[+k]) { addRow(q.cands[+k]); PK.ask = PK.ask.filter(y=>y!==q); } }
  else if (c==='skip') { PK.ask = PK.ask.filter(y=>y.id!==+x); }
  else if (c==='type') { const i = document.getElementById('pki'+x), code = typed(i && i.value); if (!code) { toast(IM.rows ? 'ไม่พบรหัสนี้ในระบบ ตรวจอีกครั้ง' : 'กำลังโหลดรายชื่อไอเทม รอสักครู่'); return; }
    addRow(code); if (+x) PK.ask = PK.ask.filter(y=>y.id!==+x); if (i) i.value = ''; }
  else if (c==='stop') { PK.run++; PK.busy = 0; Qf = []; const w = WK; WK = null; if (w) w.then(k=>k.terminate()).catch(()=>{}); }
  else if (c==='end') { const left = PK.rows.filter(r=>!r.done).length + PK.ask.length; if (!confirm(left ? `ยังเหลือ ${left} รายการที่ไม่ได้หยิบหรือไม่ได้ตรวจ ล้างรายการนี้เลยไหม?` : 'หยิบครบแล้ว ล้างรายการนี้เพื่อเริ่มใบใหม่?')) return; PK.run++; PK.busy = 0; Qf = []; Object.assign(PK, {rows:[], ask:[], view:'shot', pages:0, err:'', last:''}); }
  save(); draw(); if (['list','back','end'].includes(c)) window.scrollTo(0,0);
};
document.addEventListener('change', e=>{ const t = e.target; if (!t.dataset || !t.dataset.pkf) return; const fs = [...t.files]; t.value = ''; if (fs.length) addFiles(fs); });
document.addEventListener('keydown', e=>{ if (e.key==='Enter' && e.target.id && /^pki\d+$/.test(e.target.id)) { e.preventDefault(); window.pkAct('type:'+e.target.id.slice(3)); } });

/* ---------- screens ---------- */
const cam = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/></svg>', pics = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 5h16v14H4z"/><path d="M4 16l5-5 4 4 3-3 4 4"/></svg>';
window.pkLeft = () => PK.rows.filter(r=>!r.done).length + PK.ask.length;
window.pickStaff = () => PK.view==='list' && PK.rows.length ? listView() : shotView();
function shotView(){
  const n = PK.rows.length, a = PK.ask;
  return `<div class="swrap pk">${sTop('ถ่ายใบหาโลเคชั่น','Picking list หรือใบเบิก อ่านแค่รหัสไอเทม','pk:back')}
  ${PK.busy ? `<div class="pkbusy" role="status"><b id="pkmsg">${esc(PK.msg||'กำลังเตรียมตัวอ่าน')}</b><span class="bar"><i id="pkbar"></i></span><small>${Qf.length?`เหลืออีก ${Qf.length} รูป · `:''}รูปอ่านในเครื่องนี้ ไม่ส่งออกไปไหน</small><button class="sclear" data-s="pk:stop">ยกเลิก</button></div>`
    : `<div class="pkshot"><label class="sbtn ${n?'':'pri'}">${cam}<b>${n||a.length?'ถ่ายหน้าถัดไป':'ถ่ายรูป'}</b><input type="file" accept="image/*" capture="environment" data-pkf="1"></label><label class="sbtn">${pics}<b>เลือกรูป</b><input type="file" accept="image/*" multiple data-pkf="1"></label></div>
      ${n||a.length?'':'<p class="shint pktip">วางกระดาษให้เรียบ ถ่ายตรงๆ ให้เต็มจอ แสงสว่างพอ ใบยาวให้ถ่ายทีละครึ่ง</p>'}`}
  ${PK.err?`<div class="swarn">${esc(PK.err)}</div>`:''}${PK.last?`<div class="sok">✓ ${esc(PK.last)}</div>`:''}
  ${a.length?`<h3 class="sh3">ต้องตรวจ (${a.length})</h3><div class="slist">${a.map(q=>`<div class="pkask">${q.img?`<img src="${q.img}" alt="รูปรหัสจากกระดาษ">`:''}<span>อ่านได้ <b>${esc(q.t)}</b>${q.cands.length?(q.img?' · แตะตัวที่ตรงกับในรูป':' · แตะตัวที่ตรงกับในกระดาษ'):' · ไม่พบในระบบ พิมพ์เองได้'}</span>
    ${q.cands.map((c,k)=>`<button class="pkc" data-s="pk:use:${q.id}:${k}"><b>${esc(c)}</b><span>${esc(nameOf(c)||'-')}</span></button>`).join('')}
    <div class="pkin"><input id="pki${q.id}" autocapitalize="characters" autocomplete="off" spellcheck="false" placeholder="พิมพ์รหัสเอง" aria-label="พิมพ์รหัสเอง"><button class="btn" data-s="pk:type:${q.id}">ใช้รหัสนี้</button><button class="btn" data-s="pk:skip:${q.id}">ข้าม</button></div></div>`).join('')}</div>`:''}
  ${n?`<h3 class="sh3">รหัสที่ได้ (${n})</h3><div class="pkgot">${PK.rows.map((r,i)=>`<div><span><b>${esc(r.c)}</b>${r.n>1?` <em>${r.n} บรรทัด</em>`:''}<small>${esc(nameOf(r.c)||'-')}</small></span><button data-s="pk:del:${i}" aria-label="เอา ${esc(r.c)} ออก">✕</button></div>`).join('')}</div>`:''}
  ${n||a.length?`<div class="pkin add"><input id="pki0" autocapitalize="characters" autocomplete="off" spellcheck="false" placeholder="เพิ่มรหัสที่ขาด" aria-label="เพิ่มรหัสที่ขาด"><button class="btn" data-s="pk:type:0">เพิ่ม</button></div>`:''}
  ${!n&&a.length?'<button class="slink" data-s="pk:end">ล้างทั้งหมด</button>':''}
  ${n?`<div class="sprint"><button class="sbtn pri" data-s="pk:list"><b>ดูโลเคชั่น ${n} รายการ</b>${a.length?`<span>ยังมี ${a.length} รหัสที่ต้องตรวจ</span>`:''}</button></div>`:''}</div>`;
}
function listView(){
  const L = walk(), d = PK.rows.filter(r=>r.done).length, n = PK.rows.length;
  return `<div class="swrap pk">${sTop('รายการหยิบ','เรียงตามโลเคชั่น · แตะเมื่อหยิบแล้ว','pk:back')}
  <div class="pkbusy pkprog"><b>${d===n&&!PK.ask.length?'หยิบครบแล้ว':`หยิบแล้ว ${d} จาก ${n}`}</b><span class="bar"><i style="width:${Math.round(d/n*100)}%"></i></span>${PK.ask.length?`<small class="hot">ยังมี ${PK.ask.length} รหัสที่ต้องตรวจ กดกลับเพื่อดู</small>`:''}</div>
  <div class="slist">${L.map(({r,i,l})=>`<button class="pkrow ${r.done?'done':''}" data-s="pk:tick:${i}" aria-pressed="${r.done}"><i class="pkt"></i><span class="pkl ${!l.length?'no':l[0].length>8?'lg':''}">${l.length?esc(l[0]):'ไม่มีโลเคชั่น'}</span><span class="pkd"><b>${esc(r.c)}</b><small>${esc(nameOf(r.c)||'-')}</small>${l.length>1?`<small>ที่อื่น: ${esc(l.slice(1).join(', '))}</small>`:''}${r.n>1?`<small class="hot">อยู่ในใบ ${r.n} บรรทัด</small>`:''}</span></button>`).join('')}</div>
  <p class="shint">จำนวนที่ต้องหยิบให้ดูจากกระดาษ</p>
  <button class="sbtn ${d===n&&!PK.ask.length?'ok':''}" data-s="pk:end"><b>${d===n&&!PK.ask.length?'เสร็จ':'ล้างรายการ'}</b></button></div>`;
}
const st = document.createElement('style'); st.textContent = `
.pkshot{display:grid;grid-template-columns:3fr 2fr;gap:12px}.pkshot .sbtn{position:relative;min-height:96px;gap:8px;cursor:pointer;color:var(--ink)}.pkshot .sbtn.pri{color:#fff}.pkshot svg{width:30px;height:30px;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linejoin:round}
.pkshot input{position:absolute;inset:0;opacity:0;width:100%;height:100%;cursor:pointer;font-size:0}.pkshot .sbtn:focus-within{outline:3px solid #8fb0f5;outline-offset:2px}.pktip{margin:0;text-align:center}
.pkbusy{background:#fff;border:1px solid var(--line);border-radius:14px;padding:16px;display:flex;flex-direction:column;gap:10px}.pkbusy b{font-size:17px}.pkbusy small{color:var(--mut);font-size:13.5px}.pkbusy .sclear{align-self:flex-start;min-height:40px;padding:0}
.pkbusy .bar{display:block;height:10px;border-radius:999px;background:#e3e9f2;overflow:hidden}.pkbusy .bar i{display:block;height:100%;width:0;border-radius:999px;background:#1f4fd8;transition:width .2s}.pkprog .bar i{background:#1e9e57}.pk small.hot{color:#8a4b08!important;font-weight:600}
.pkask{background:#fffaeb;border:1px solid #efd48a;border-radius:14px;padding:14px;display:flex;flex-direction:column;gap:9px}.pkask img{max-width:100%;max-height:90px;align-self:flex-start;border-radius:8px;border:1px solid var(--line);background:#fff}.pkask>span{font-size:14px;color:#6d4500}
.pkc{display:flex;flex-direction:column;text-align:left;gap:1px;min-height:52px;justify-content:center;padding:8px 14px;border:1px solid #cdd6e2;border-radius:10px;background:#fff;font:inherit;cursor:pointer}.pkc:hover{border-color:#1f4fd8}.pkc b{font-size:16.5px}.pkc span{font-size:13.5px;color:var(--mut)}
.pkin{display:flex;gap:8px}.pkin input{flex:1;min-width:0;height:46px;border:1px solid #bfcada;border-radius:10px;padding:0 12px;font:inherit;font-size:16px;background:#fff}.pkin input:focus{outline:3px solid #c9d8fb;border-color:#1f4fd8}.pkin .btn{height:46px}
.pkgot{background:#fff;border:1px solid var(--line);border-radius:14px;overflow:hidden}.pkgot>div{display:flex;align-items:center;gap:8px;padding:9px 6px 9px 16px}.pkgot>div+div{border-top:1px solid var(--line2)}.pkgot span{flex:1;min-width:0}.pkgot b{font-size:16px}.pkgot small{display:block;font-size:13.5px;color:var(--mut);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.pkgot em{font-style:normal;font-size:12.5px;font-weight:600;background:#fff1d6;color:#8a4b08;border-radius:6px;padding:1px 7px;margin-left:4px}
.pkgot button{width:44px;height:44px;border:0;background:none;color:var(--mut);font-size:16px;cursor:pointer;border-radius:10px}.pkgot button:hover{background:#fdecec;color:#a31616}
.pkrow{display:grid;grid-template-columns:28px 120px minmax(0,1fr);align-items:center;gap:12px;width:100%;text-align:left;background:#fff;border:1px solid var(--line);border-radius:14px;padding:13px 14px;font:inherit;color:inherit;cursor:pointer;min-height:76px}.pkrow:hover{border-color:#1f4fd8}
.pkt{width:26px;height:26px;border:2px solid #9aa9c0;border-radius:8px;background:#fff center/16px no-repeat}.pkrow.done .pkt{border-color:#1e9e57;background-color:#1e9e57;background-image:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='white' stroke-width='4' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='M5 12l5 5 9-10'/%3E%3C/svg%3E")}
.pkl{font-size:22px;font-weight:700;color:#0b1b36;line-height:1.2;overflow-wrap:anywhere;}.pkl.lg{font-size:15.5px!important}.pkl.no{font-size:14.5px;color:#a31616;max-width:112px}.pkd{min-width:0}.pkd b{display:block;font-size:15.5px}.pkd small{display:block;font-size:13.5px;color:var(--mut);line-height:1.4}
.pkrow.done{background:#f5fbf7;border-color:#bfe3cc}.pkrow.done .pkl,.pkrow.done .pkd b{color:#5b7a67;text-decoration:line-through}
@media(max-width:600px){.pkrow{gap:10px;padding:12px;grid-template-columns:26px 92px minmax(0,1fr)}.pkl{font-size:20px}}
`; document.head.appendChild(st);
window.DSS.pickRead = readImage;   /* used by the tests */
if (W.flow==='pick') draw();
})();
