// Import CSV tab: the in-page twin of scripts/import-usage.py.
// Reads usage CSVs in the browser, checks them, previews the change, and can show the merged data in the
// dashboard for this visit (dash.set). Nothing is written to disk.
(function(){
const f0=d3.format(',.0f'),f1=window.glFq||d3.format(',.1f'),pc=d3.format('+.0%');
const dLong=d3.utcFormat('%b %-d, %Y'),parse=d3.utcParse('%Y-%m-%d');
const rows=id=>{const s=dash.data(id);return s.status==='ok'?s.data:null;};
const mk=(tag,cls,txt)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(txt!=null)e.textContent=txt;return e;};
const minus=s=>s.replace('-','−');

const WH={large:.16,medium:.065,small:.053},PUE=1.2;
const REQUIRED=['date','agent','platform','calls','tokens_in','tokens_out'];
const DAILY_FIELDS=['date','agent','platform','calls','retries','tokens_in','tokens_out','kwh','co2_kg','cost_eur'];
const r1=x=>Math.round(x*10)/10,r4=x=>Math.round(x*1e4)/1e4;

// The dashboard's own data, kept so the preview always compares with it and Reset can restore it.
const clone=x=>JSON.parse(JSON.stringify(x));
['daily','totals','recs'].forEach(id=>dash.set('base_'+id,clone(rows(id)||[])));
dash.set('imported',[]);

// CSV parsing (quotes, commas and line breaks inside quotes, BOM)
function parseCsv(text){
 text=text.replace(/^﻿/,'');const out=[];let row=[],f='',q=false;
 for(let i=0;i<text.length;i++){const c=text[i];
  if(q){if(c==='"'){if(text[i+1]==='"'){f+='"';i++;}else q=false;}else f+=c;}
  else if(c==='"')q=true;else if(c===',' ){row.push(f);f='';}
  else if(c==='\n'||c==='\r'){if(c==='\r'&&text[i+1]==='\n')i++;row.push(f);out.push(row);row=[];f='';}
  else f+=c;}
 if(f!==''||row.length){row.push(f);out.push(row);}
 return out.filter(r=>r.some(v=>v.trim()!==''));
}

// One file → rows in the daily format, or problems. Same rules as scripts/import-usage.py.
function readFile(name,text,regions){
 const t=parseCsv(text),res={file:name,rows:[],errors:[],notes:[]};
 if(!t.length){res.errors.push('The file is empty.');return res;}
 const head=t[0].map(h=>h.trim().toLowerCase()),ix=Object.fromEntries(head.map((h,i)=>[h,i]));
 const miss=REQUIRED.filter(c=>!(c in ix));
 if(miss.length){res.errors.push('Missing columns: '+miss.join(', ')+'.');return res;}
 const get=(r,k)=>k in ix?(r[ix[k]]??'').trim():'';
 const num=(v,line,k)=>{const n=Number(v);if(v===''||!isFinite(n))throw 'line '+line+': '+k+' is not a number ("'+v+'")';return n;};
 let noCost=false,noRegion=false,noClass=false;
 t.slice(1).forEach((r,i)=>{
  const line=i+2;
  try{
   const date=get(r,'date');if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||!parse(date))throw 'line '+line+': date must be YYYY-MM-DD ("'+date+'")';
   const agent=get(r,'agent'),platform=get(r,'platform');if(!agent||!platform)throw 'line '+line+': agent and platform are required';
   const calls=Math.trunc(num(get(r,'calls'),line,'calls')),ti=Math.trunc(num(get(r,'tokens_in'),line,'tokens_in')),to=Math.trunc(num(get(r,'tokens_out'),line,'tokens_out'));
   const retries=get(r,'retries')===''?0:Math.trunc(num(get(r,'retries'),line,'retries'));
   const costS=get(r,'cost_eur'),cost=costS===''?0:num(costS,line,'cost_eur');if(costS==='')noCost=true;
   const cls=(get(r,'model_class')||'large').toLowerCase();if(!get(r,'model_class'))noClass=true;
   if(!(cls in WH))throw 'line '+line+': model_class must be large, medium or small ("'+cls+'")';
   const region=get(r,'region')||'EU-West';if(!get(r,'region'))noRegion=true;
   if(!(region in regions))throw 'line '+line+': unknown region "'+region+'" (known: '+Object.keys(regions).join(', ')+')';
   const kwh=(ti+to)/1000*WH[cls]*PUE/1000;
   res.rows.push({date,agent,platform,calls,retries,tokens_in:ti,tokens_out:to,kwh:r4(kwh),co2_kg:r4(kwh*regions[region]/1000),cost_eur:Math.round(cost*100)/100,model:get(r,'model'),model_class:cls,region});
  }catch(e){if(res.errors.length<5)res.errors.push(String(e));else if(res.errors.length===5)res.errors.push('More errors not shown.');}
 });
 // Files dated in the original simulated period (e.g. from simulate-servicenow.py) move with the dashboard's dates.
 const G=window.glDates;
 if(G&&G.days&&res.rows.length&&res.rows.every(r=>G.inRange(r.date))){res.rows.forEach(r=>{r.date=G.shift(r.date);});res.notes.push('Dates moved by '+G.days+' days, like the simulated data, to match the current period.');}
 if(!res.rows.length&&!res.errors.length)res.errors.push('The file has a header but no rows.');
 if(noCost)res.notes.push('No cost_eur on some rows; cost counted as 0.');
 if(noClass)res.notes.push('No model_class on some rows; large assumed.');
 if(noRegion)res.notes.push('No region on some rows; EU-West assumed.');
 return res;
}

const totalsFrom=daily=>{const m=new Map();daily.forEach(r=>{const t=m.get(r.agent)||{agent:r.agent,platform:r.platform,kwh:0,co2_kg:0,calls:0,cost_eur:0,retries:0};
 ['kwh','co2_kg','calls','cost_eur','retries'].forEach(k=>{t[k]+=r[k]||0;});m.set(r.agent,t);});
 m.forEach(t=>{t.kwh=r1(t.kwh);t.co2_kg=r1(t.co2_kg);t.cost_eur=r1(t.cost_eur);});return m;};

// imported = [{file, rows, errors, notes}] for each loaded file
dash.calc('impCheck',{title:'Import check',description:'Problems and notes found in the loaded CSV files, including duplicate rows and a period that differs from the dashboard.',inputs:['imported','base_daily'],
 fn:(files,base)=>{
  const msgs=[];
  files.forEach(f=>{f.errors.forEach(e=>msgs.push({level:'error',message:f.file+': '+e}));f.notes.forEach(n=>msgs.push({level:'note',message:f.file+': '+n}));});
  const all=files.flatMap(f=>f.rows),seen=new Set(),dup=new Set();
  all.forEach(r=>{const k=r.date+'|'+r.agent;if(seen.has(k))dup.add(k);seen.add(k);});
  if(dup.size)msgs.push({level:'error',message:dup.size+' date and agent pairs appear more than once (e.g. '+[...dup][0].replace('|',', ')+'). Sum them into one row first.'});
  if(all.length&&base.length){const nd=all.map(r=>r.date).sort(),od=base.map(r=>r.date).sort();
   if(nd[0]!==od[0]||nd[nd.length-1]!==od[od.length-1])msgs.push({level:'note',message:'The files cover '+nd[0]+' to '+nd[nd.length-1]+'; the other agents cover '+od[0]+' to '+od[od.length-1]+'. Charts and 90-day totals will mix both periods.'});}
  return msgs;
 }});

dash.calc('impMerged',{title:'Data after import',description:'Daily rows, totals and recommendations after replacing the imported agents, as scripts/import-usage.py --apply would write them.',inputs:['imported','base_daily','base_totals','base_recs'],
 fn:(files,daily,totals,recs)=>{
  const neu=files.flatMap(f=>f.rows),agents=new Set(neu.map(r=>r.agent));
  const order=[...new Set(daily.map(r=>r.agent))];[...agents].sort().forEach(a=>{if(!order.includes(a))order.push(a);});
  const merged=daily.filter(r=>!agents.has(r.agent)).concat(neu.map(r=>{const o={};DAILY_FIELDS.forEach(k=>{o[k]=r[k];});return o;}))
   .sort((a,b)=>a.date<b.date?-1:a.date>b.date?1:order.indexOf(a.agent)-order.indexOf(b.agent));
  const before=totalsFrom(daily),after=totalsFrom(merged);
  const ratio=a=>before.has(a)&&before.get(a).kwh?after.get(a).kwh/before.get(a).kwh:1;
  const tOrder=totals.map(t=>t.agent);after.forEach((_,a)=>{if(!tOrder.includes(a))tOrder.push(a);});
  return [{daily:merged,totals:tOrder.filter(a=>after.has(a)).map(a=>after.get(a)),
   recs:recs.map(r=>agents.has(r.agent)?{...r,kwh_saved:r1(r.kwh_saved*ratio(r.agent))}:r),agents:[...agents],before,after}];
 }});

dash.calc('impAgents',{title:'Import preview per agent',description:'Energy per agent today and after the import, with the change and whether the agent is replaced or new.',inputs:['impMerged'],
 fn:([m])=>{
  const names=new Set([...m.before.keys(),...m.after.keys()]),imp=new Set(m.agents);
  return [...names].map(a=>{const b=m.before.get(a),n=m.after.get(a);
   return {agent:a,platform:(n||b).platform,status:imp.has(a)?(b?'replaced':'new'):'kept',calls:n?n.calls:0,kwh_now:b?b.kwh:0,kwh_after:n?n.kwh:0,chg:b&&b.kwh?(n?n.kwh:0)/b.kwh-1:null};
  }).sort((x,y)=>(y.status!=='kept')-(x.status!=='kept')||y.kwh_after-x.kwh_after);
 }});

dash.calc('impKpi',{title:'Import totals',description:'Rows, agents and energy imported; total, ServiceNow share and savings potential today and after the import.',inputs:['imported','impAgents','impMerged','base_recs'],
 fn:(files,ag,[m],recs)=>{
  const sum=(a,f)=>a.reduce((s,x)=>s+f(x),0),neu=files.flatMap(f=>f.rows);
  const tn=sum(ag,a=>a.kwh_now),ta=sum(ag,a=>a.kwh_after),sn=k=>sum(ag.filter(a=>a.platform==='ServiceNow'),a=>a[k]);
  return [{rows:neu.length,agents:m.agents.length,imported_kwh:sum(neu,r=>r.kwh),imported_co2:sum(neu,r=>r.co2_kg),
   total_now:tn,total_after:ta,total_chg:tn?ta/tn-1:0,share_now:tn?Math.round(sn('kwh_now')/tn*100):0,share_after:ta?Math.round(sn('kwh_after')/ta*100):0,
   saved_now:sum(recs,r=>r.kwh_saved),saved_after:sum(m.recs,r=>r.kwh_saved)}];
 }});

// Drawing
const K=(name,field,fmt)=>dash.draw(name,el=>{const r=rows('impKpi');el.textContent=r&&r[0]?fmt(r[0][field]):'—';});
K('imp_total','total_after',f1);K('imp_kwh','imported_kwh',f1);K('imp_rows','rows',f0);K('imp_agents','agents',f0);K('imp_co2','imported_co2',f1);
K('imp_share','share_after',f0);K('imp_share_now','share_now',f0);K('imp_saved','saved_after',f1);K('imp_saved_now','saved_now',f1);
dash.draw('imp_total_d',el=>{const r=rows('impKpi');el.className='em-ks';if(!r||!r[0]){el.textContent='—';return;}const k=r[0];
 if(Math.abs(k.total_chg)<.005){el.textContent='Same as today ('+f1(k.total_now)+')';return;}
 el.textContent=minus(pc(k.total_chg))+' vs today ('+f1(k.total_now)+')';el.classList.add(k.total_chg<0?'em-ok':'em-bad');});

dash.draw('impFilesBody',tb=>{
 tb.replaceChildren();(rows('imported')||[]).forEach(f=>{
  const tr=mk('tr');tr.dataset.key=encodeURIComponent(f.file);
  const ds=f.rows.map(r=>r.date).sort(),ag=[...new Set(f.rows.map(r=>r.agent))];
  const per=ds.length?(ds[0]===ds[ds.length-1]?dLong(parse(ds[0])):dLong(parse(ds[0]))+' – '+dLong(parse(ds[ds.length-1]))):'—';
  const st=mk('td');st.appendChild(mk('span','em-pill '+(f.errors.length?'p-x':'p-High'),f.errors.length?f.errors.length+' problem'+(f.errors.length>1?'s':''):'OK'));
  const at=mk('td','imp-agents',ag.length?ag.join(', '):'—');
  tr.append(mk('td',null,f.file),mk('td','num',f0(f.rows.length)),at,mk('td',null,per),st);tb.appendChild(tr);});
});
dash.draw('impMsgs',ul=>{
 ul.replaceChildren();const m=rows('impCheck')||[];ul.hidden=!m.length;
 m.forEach(x=>{const li=mk('li','imp-'+x.level);li.append(mk('b',null,x.level==='error'?'Fix: ':'Note: '),x.message);ul.appendChild(li);});
});
dash.draw('impAgentsBody',tb=>{
 tb.replaceChildren();const r=rows('impAgents');if(!r)return;
 r.forEach(a=>{const tr=mk('tr');tr.dataset.key=encodeURIComponent(a.agent);
  const n=mk('td');n.append(a.agent,' ',mk('span','em-plat',a.platform));
  const s=mk('td');s.appendChild(mk('span','em-pill '+(a.status==='new'?'p-est':a.status==='replaced'?'p-scn':'p-gap'),a.status));
  const c=mk('td','num');
  if(a.status==='new')c.textContent='new';else if(a.chg==null||Math.abs(a.chg)<.005)c.textContent='—';else{c.textContent=minus(pc(a.chg));c.className='num '+(a.chg<0?'em-ok':'em-bad');}
  tr.append(n,s,mk('td','num',f0(a.calls)),mk('td','num',a.status==='new'?'—':f1(a.kwh_now)),mk('td','num',f1(a.kwh_after)),c);tb.appendChild(tr);});
});

// Controls
const input=document.getElementById('imp-file'),drop=document.getElementById('imp-drop'),results=document.getElementById('imp-results');
const applyBtn=document.getElementById('imp-apply'),banner=document.getElementById('imp-banner'),badge=document.getElementById('em-badge-tag');
if(!input)return;
const badgeText=badge?badge.textContent:'';
let loaded=[],applied=false;
const regions=()=>Object.fromEntries((rows('regions')||[]).map(r=>[r.region,r.g_per_kwh]));
const hasErrors=()=>(rows('impCheck')||[]).some(m=>m.level==='error');

function render(){
 results.hidden=!loaded.length;
 const ok=loaded.length&&!hasErrors()&&loaded.some(f=>f.rows.length);
 applyBtn.disabled=!ok;applyBtn.title=ok?'':'Fix the problems above first';
 document.getElementById('imp-cmd').textContent=commands();
}
function setFiles(list){loaded=list;dash.set('imported',loaded);if(applied)unapply();render();}
async function addFiles(fileList){
 const reg=regions(),news=await Promise.all([...fileList].map(async f=>readFile(f.name,await f.text(),reg)));
 const names=new Set(news.map(f=>f.file));setFiles(loaded.filter(f=>!names.has(f.file)).concat(news));
}
input.addEventListener('change',()=>{if(input.files.length)addFiles(input.files);input.value='';});
['dragenter','dragover'].forEach(e=>drop.addEventListener(e,ev=>{ev.preventDefault();drop.classList.add('over');}));
['dragleave','drop'].forEach(e=>drop.addEventListener(e,ev=>{ev.preventDefault();drop.classList.remove('over');}));
drop.addEventListener('drop',ev=>{const fl=[...ev.dataTransfer.files].filter(f=>/\.csv$/i.test(f.name)||f.type==='text/csv');if(fl.length)addFiles(fl);});
document.getElementById('imp-clear').addEventListener('click',()=>setFiles([]));

const sampleBtn=document.getElementById('imp-sample');
sampleBtn.addEventListener('click',async()=>{
 const span=sampleBtn.querySelector('span'),label=span.textContent;
 try{const r=await fetch('data/import/servicenow-simulated.csv');if(!r.ok)throw 0;
  const reg=regions(),f=readFile('servicenow-simulated.csv',await r.text(),reg);setFiles(loaded.filter(x=>x.file!==f.file).concat([f]));}
 catch(e){span.textContent='Sample not available here';setTimeout(()=>{span.textContent=label;},2000);}
});

function apply(){
 const m=rows('impMerged');if(!m||!m[0]||hasErrors())return;
 dash.set('daily',m[0].daily);dash.set('totals',m[0].totals);dash.set('recs',m[0].recs);
 applied=true;banner.hidden=false;document.getElementById('imp-banner-files').textContent=loaded.map(f=>f.file).join(', ');
 if(badge){badge.textContent='Imported CSV · not saved';badge.hidden=false;}
 applyBtn.querySelector('span').textContent='Shown in dashboard';
 if(window.glSelectTab)window.glSelectTab('tabbtn-dash');
 window.scrollTo({top:0,behavior:'smooth'});
}
function unapply(){
 ['daily','totals','recs'].forEach(id=>dash.set(id,clone(rows('base_'+id))));
 applied=false;banner.hidden=true;if(badge){badge.textContent=badgeText;badge.hidden=true;}applyBtn.querySelector('span').textContent='Show in dashboard';
}
applyBtn.addEventListener('click',apply);
document.getElementById('imp-reset').addEventListener('click',unapply);

function commands(){
 const fs=loaded.map(f=>'data/import/'+f.file).join(' ')||'data/import/<file>.csv';
 return ['python3 scripts/import-usage.py '+fs+'  # preview','python3 scripts/import-usage.py '+fs+' --apply  # write data/'].join('\n');
}
const TEMPLATE=['date,agent,platform,model,model_class,calls,retries,tokens_in,tokens_out,cost_eur,region,source',
 '2026-11-20,ServiceNow KB AI,ServiceNow,now-llm-large,large,13870,416,45700000,6420000,214.10,EU-West,servicenow-export',
 '2026-11-20,Claude – Code Review,Claude,claude-sonnet-5-5,large,1200,24,9600000,840000,38.90,EU-West,billing-export'].join('\r\n');
function copier(id,get,label){
 const b=document.getElementById(id),span=b.querySelector('span');
 b.addEventListener('click',()=>{const text=get(),done=t=>{span.textContent=t;setTimeout(()=>{span.textContent=label;},1800);};
  const fallback=()=>{const ta=document.createElement('textarea');ta.value=text;ta.style.position='fixed';ta.style.opacity='0';document.body.appendChild(ta);ta.select();let ok=false;try{ok=document.execCommand('copy');}catch(e){}ta.remove();done(ok?'Copied':'Copy failed');};
  if(navigator.clipboard&&navigator.clipboard.writeText)navigator.clipboard.writeText(text).then(()=>done('Copied'),fallback);else fallback();});
}
copier('imp-template',()=>TEMPLATE,'Copy a template');copier('imp-copy-cmd',commands,'Copy commands');
window.glImportState=()=>applied?{shown_in_dashboard:true,files:loaded.map(f=>f.file),note:'The dashboard currently shows imported CSV data merged in for this visit; not saved.'}:(loaded.length?{shown_in_dashboard:false,files:loaded.map(f=>f.file)}:null);
render();
})();
