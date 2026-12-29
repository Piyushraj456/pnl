const db=supabase.createClient(SUPABASE_URL,SUPABASE_ANON_KEY),$=s=>document.querySelector(s);
let T=[],charges=0,editId=null,month;
const esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const money=n=>`<span class="${n<0?'r':'g'}">${n<0?'-':''}₹${Math.abs(n).toLocaleString('en-IN',{maximumFractionDigits:2})}</span>`;
const closed=t=>t.exit!=null;
const pnl=t=>{const p=closed(t)?t.exit:t.ltp;return p==null?0:(p-t.entry)*t.qty*(t.side==='short'?-1:1)};
const sum=a=>a.reduce((s,t)=>s+pnl(t),0);
async function load(){
  const a=await db.from('trades').select('*').order('entry_date',{ascending:false});
  const b=await db.from('charges').select('amount');
  if(a.error||b.error)return alert((a.error||b.error).message);
  T=a.data;charges=b.data.reduce((s,x)=>s+ +x.amount,0);
  if(!month)month=(T.map(t=>t.exit_date).filter(Boolean).sort().pop()||new Date().toISOString()).slice(0,7);
  dash();list();cal();
}
function dash(){
  const c=T.filter(closed),w=c.filter(t=>pnl(t)>0),l=c.filter(t=>pnl(t)<0),real=sum(c),open=sum(T.filter(t=>!closed(t)));
  const card=(k,v)=>`<div class="box">${k}<b class="n">${v}</b></div>`;
  let run=0;const pts=[0,...[...c].sort((a,b)=>a.exit_date.localeCompare(b.exit_date)).map(t=>run+=pnl(t))];
  const lo=Math.min(...pts),hi=Math.max(...pts),line=pts.map((v,i)=>`${i*600/(pts.length-1||1)},${150-(v-lo)*140/(hi-lo||1)}`).join(' ');
  $('#dash').innerHTML=`<div class="grid">${card('Realised P&L',money(real))}${card('Charges',money(-charges))}${card('Net realised',money(real-charges))}${card('Unrealised',money(open))}${card('Win rate',c.length?(w.length*100/c.length).toFixed(1)+'%':'-')}${card('Avg win',money(w.length?sum(w)/w.length:0))}${card('Avg loss',money(l.length?sum(l)/l.length:0))}${card('Closed / open',c.length+' / '+(T.length-c.length))}</div><div class="box">Cumulative realised P&L<svg viewBox="0 0 600 160" width="100%"><polyline fill="none" stroke="currentColor" stroke-width="2" points="${line}"/></svg></div>`;
}
function list(){
  $('#list').innerHTML='<tr>'+['Stock','Type','Qty','Entry date','Entry','Stop','Target','Exit date','Exit','P&L',''].map(h=>`<th>${h}</th>`).join('')+'</tr>'+T.map(t=>`<tr><td>${esc(t.symbol)}</td><td>${t.side.toUpperCase()}</td><td>${t.qty}</td><td>${t.entry_date}</td><td>${t.entry}</td><td>${t.stoploss??'-'}</td><td>${t.target??'-'}</td><td>${t.exit_date??'Open'}</td><td>${t.exit??'-'}</td><td>${money(pnl(t))}</td><td><button data-e="${t.id}">Edit</button> <button data-d="${t.id}">Delete</button></td></tr>`).join('');
}
function cal(){
  const [y,m]=month.split('-').map(Number),days=new Date(y,m,0).getDate(),first=new Date(y,m-1,1).getDay();
  let h='',total=0;
  for(let i=0;i<first;i++)h+='<span></span>';
  for(let d=1;d<=days;d++){const k=`${month}-${String(d).padStart(2,'0')}`,a=T.filter(t=>closed(t)&&t.exit_date===k),s=sum(a);total+=s;h+=`<div>${d}${a.length?`<br>${money(s)}<br>${a.length} trade${a.length>1?'s':''}`:''}</div>`}
  $('#cal').innerHTML=`<div class="box"><input type="month" id="m" value="${month}"> Month: ${money(total)}<p class="cal">${['Sun','Mon','Tue','Wed','Thu','Fri','Sat'].map(d=>`<b>${d}</b>`).join('')}${h}</p></div>`;
  $('#m').onchange=e=>{if(e.target.value){month=e.target.value;cal()}};
}
const f=$('#f');
f.onsubmit=async e=>{
  e.preventDefault();const o=Object.fromEntries(new FormData(f));
  for(const k in o)if(o[k]==='')o[k]=null;
  for(const k of ['qty','entry','stoploss','target','exit','ltp'])if(o[k]!=null)o[k]=+o[k];
  if((o.exit==null)!==(o.exit_date==null))return alert('Enter both exit price and exit date, or neither.');
  if(!o.side){const ref=o.stoploss??o.target;if(ref==null||ref===o.entry)return alert('Add a stop loss or target, or choose Long or Short.');o.side=(o.stoploss!=null?o.stoploss<o.entry:o.target>o.entry)?'long':'short'}
  const q=editId?db.from('trades').update(o).eq('id',editId):db.from('trades').insert(o);
  const {error}=await q;if(error)return alert(error.message);
  f.reset();load();
};
f.onreset=()=>editId=null;
$('#list').onclick=async e=>{
  const {e:id,d}=e.target.dataset;
  if(id){const t=T.find(x=>x.id==id);f.reset();editId=t.id;for(const el of f.elements)if(el.name)el.value=t[el.name]??'';f.scrollIntoView()}
  if(d&&confirm('Delete this trade?')){const {error}=await db.from('trades').delete().eq('id',d);if(error)alert(error.message);load()}
};
document.querySelectorAll('[data-v]').forEach(b=>b.onclick=()=>['dash','trades','cal'].forEach(v=>$('#'+v).hidden=v!==b.dataset.v));
const show=s=>{$('#login').hidden=!!s;$('#app').hidden=!s;if(s)load()};
$('#login').onsubmit=async e=>{e.preventDefault();const {data,error}=await db.auth.signInWithPassword(Object.fromEntries(new FormData(e.target)));if(error)return alert(error.message);show(data.session)};
$('#out').onclick=async()=>{await db.auth.signOut();location.reload()};
db.auth.getSession().then(r=>show(r.data.session));
