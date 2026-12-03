// Simulator tab: a ServiceNow scenario model, the in-page twin of scripts/simulate-servicenow.py.
// It never changes the datasets: the scenario is a calc derived from `daily`, so "Today" equals the dashboard.
(function(){
const f0=d3.format(',.0f'),f1=window.glFq||d3.format(',.1f'),f2=d3.format(',.2f'),pc=d3.format('+.0%');
const parse=d3.utcParse('%Y-%m-%d'),dShort=d3.utcFormat('%b %-d'),dLong=d3.utcFormat('%b %-d, %Y');
const rows=id=>{const s=dash.data(id);return s.status==='ok'?s.data:null;};
const mk=(tag,cls,txt)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(txt!=null)e.textContent=txt;return e;};

// Same coefficients as scripts/import-usage.py and the simulator script.
const WH={large:.16,medium:.065,small:.053},PUE=1.2;
const PRICE={large:[3,12],medium:[1,2.9],small:[1,2]};
// Retry-loop days of the simulated data, moved with the rest of the dates (see dash.rollToToday).
const LOOP=new Set(['2026-10-24','2026-10-25','2026-10-26','2026-10-27','2026-10-28'].map(d=>window.glDates?window.glDates.shift(d):d));
const DEF={articles:53000,duplicates:9000,kbQueries:13870,kbModel:'large',incidents:2000000,leapRescan:1.24,leapModel:'medium',newIncidents:17000,dupModel:'small',retryLoop:true,region:'EU-West'};
const PRESETS={today:{},dups:{duplicates:0},loop:{retryLoop:false},models:{kbModel:'medium',leapModel:'small'},all:{duplicates:0,retryLoop:false,kbModel:'medium',leapModel:'small'}};
let P={...DEF};

const spec=p=>({
 'ServiceNow KB AI':{cls:p.kbModel,base:p.kbQueries,tin:2820*(1+(p.articles?p.duplicates/p.articles:0)),tout:463,retry:.03},
 'ServiceNow LEAP':{cls:p.leapModel,base:p.incidents*p.leapRescan/100,tin:2244,tout:306,retry:.02},
 'ServiceNow Duplicate Incidents':{cls:p.dupModel,base:p.newIncidents,tin:985,tout:66,retry:.03,loop:p.retryLoop}
});
// Expected usage of one agent on one day (the script adds ±8% noise on top).
function day(s,date){
 const g=parse(date).getUTCDay();let calls=s.base*(g===0||g===6?.35:1),r=s.retry;
 if(s.loop&&LOOP.has(date)){r=.55;calls*=1.8;}
 const ti=calls*s.tin,to=calls*s.tout,[pi,po]=PRICE[s.cls];
 return {calls,retries:calls*r,ti,to,kwh:(ti+to)/1e6*WH[s.cls]*PUE,cost:(ti*pi+to*po)/1e6};
}

dash.calc('sim',{title:'ServiceNow scenario, daily',description:'Daily usage of every agent with the ServiceNow agents scaled by the scenario: today\'s data × (scenario model ÷ today\'s model).',inputs:['daily','regions'],
 fn:(daily,regions)=>{
  const g=Object.fromEntries(regions.map(r=>[r.region,r.g_per_kwh])),now=spec(P),base=spec(DEF),q=(a,b)=>b?a/b:0;
  return daily.map(r=>{
   const s=now[r.agent];if(!s)return {...r,changed:false};
   const a=day(s,r.date),b=day(base[r.agent],r.date),rk=q(a.kwh,b.kwh),kwh=r.kwh*rk;
   return {date:r.date,agent:r.agent,platform:r.platform,calls:r.calls*q(a.calls,b.calls),retries:r.retries*q(a.retries,b.retries),
    tokens_in:r.tokens_in*q(a.ti,b.ti),tokens_out:r.tokens_out*q(a.to,b.to),kwh,
    co2_kg:P.region===DEF.region?r.co2_kg*rk:kwh*(g[P.region]||0)/1000,cost_eur:r.cost_eur*q(a.cost,b.cost),model_class:s.cls,region:P.region,changed:true};
  });
 }});

dash.calc('simAgents',{title:'Scenario per agent',description:'kWh, CO₂e and cost per agent over 90 days, today and in the scenario.',inputs:['daily','sim'],
 fn:(daily,sim)=>{
  const m=new Map(),add=(r,k)=>{const o=m.get(r.agent)||{agent:r.agent,platform:r.platform,changed:false,kwh_now:0,kwh_sim:0,co2_now:0,co2_sim:0,cost_now:0,cost_sim:0};
   o['kwh_'+k]+=r.kwh;o['co2_'+k]+=r.co2_kg;o['cost_'+k]+=r.cost_eur;if(r.changed)o.changed=true;m.set(r.agent,o);};
  daily.forEach(r=>add(r,'now'));sim.forEach(r=>add(r,'sim'));
  return [...m.values()].map(o=>({...o,chg:o.kwh_now?o.kwh_sim/o.kwh_now-1:0})).sort((a,b)=>b.kwh_now-a.kwh_now);
 }});

dash.calc('simKpi',{title:'Scenario totals',description:'Totals today and in the scenario, ServiceNow share, and the savings still possible from the recommendations.',inputs:['simAgents','recs'],
 fn:(ag,recs)=>{
  const sum=(a,f)=>a.reduce((s,x)=>s+f(x),0),sn=ag.filter(a=>a.platform==='ServiceNow');
  const ratio=new Map(ag.map(a=>[a.agent,a.kwh_now?a.kwh_sim/a.kwh_now:1]));
  const tn=sum(ag,a=>a.kwh_now),ts=sum(ag,a=>a.kwh_sim),sn0=sum(sn,a=>a.kwh_now),sn1=sum(sn,a=>a.kwh_sim);
  const cn=sum(ag,a=>a.co2_now),cs=sum(ag,a=>a.co2_sim),en=sum(ag,a=>a.cost_now),es=sum(ag,a=>a.cost_sim);
  return [{total_now:tn,total_sim:ts,total_chg:ts/tn-1,sn_now:sn0,sn_sim:sn1,sn_chg:sn1/sn0-1,co2_now:cn,co2_sim:cs,co2_chg:cs/cn-1,
   cost_now:en,cost_sim:es,cost_chg:es/en-1,share_now:Math.round(sn0/tn*100),share_sim:Math.round(sn1/ts*100),
   saved_now:sum(recs,r=>r.kwh_saved),saved_sim:sum(recs,r=>r.kwh_saved*(ratio.get(r.agent)??1))}];
 }});

dash.calc('simDaily',{title:'Scenario per day',description:'Total kWh per day across all agents, today and in the scenario.',inputs:['daily','sim'],
 fn:(daily,sim)=>{
  const m=new Map();daily.forEach(r=>{const o=m.get(r.date)||{date:r.date,kwh_now:0,kwh_sim:0};o.kwh_now+=r.kwh;m.set(r.date,o);});
  sim.forEach(r=>{m.get(r.date).kwh_sim+=r.kwh;});
  return [...m.values()].sort((a,b)=>a.date<b.date?-1:1);
 }});

// Tiles
const kpi=()=>{const r=rows('simKpi');return r&&r[0];};
const V=(name,field,fmt)=>dash.draw(name,el=>{const k=kpi();el.textContent=k?fmt(k[field]):'—';});
V('sim_total','total_sim',f1);V('sim_sn','sn_sim',f1);V('sim_co2','co2_sim',f1);V('sim_cost','cost_sim',f0);
V('sim_share','share_sim',f0);V('sim_share_now','share_now',f0);V('sim_saved','saved_sim',f1);
const D=(name,field,now,fmt)=>dash.draw(name,el=>{
 const k=kpi();el.className='em-ks';if(!k){el.textContent='—';return;}
 const v=k[field];
 if(Math.abs(v)<.005){el.textContent='Same as today ('+fmt(k[now])+')';return;}
 el.textContent=pc(v).replace('-','−')+' vs today ('+fmt(k[now])+')';el.classList.add(v<0?'em-ok':'em-bad');
});
D('sim_total_d','total_chg','total_now',f1);D('sim_sn_d','sn_chg','sn_now',f1);D('sim_co2_d','co2_chg','co2_now',f1);D('sim_cost_d','cost_chg','cost_now',v=>'€'+f0(v));

// Daily chart: today (grey) and scenario (green)
dash.draw('simLine',box=>{
 const d=rows('simDaily');if(!d){box.textContent='—';return;}
 const W=Math.max(box.clientWidth,260),H=240,mt=12,mr=12,mb=24,ml=40,dts=d.map(r=>parse(r.date));
 box.replaceChildren();
 const svg=d3.select(box).append('svg').attr('viewBox','0 0 '+W+' '+H).attr('role','img').attr('aria-label','Line chart: daily energy today and in the scenario').style('width','100%').style('height',H+'px').style('display','block');
 const y=d3.scaleLinear().domain([0,d3.max(d,r=>Math.max(r.kwh_now,r.kwh_sim))*1.08||1]).nice().range([H-mb,mt]);
 const x=d3.scaleUtc().domain(d3.extent(dts)).range([ml,W-mr]);
 svg.append('g').selectAll('line').data(y.ticks(4)).join('line').attr('x1',ml).attr('x2',W-mr).attr('y1',v=>y(v)).attr('y2',v=>y(v)).style('stroke','var(--cds-chart-grid)');
 svg.append('g').selectAll('text').data(y.ticks(4)).join('text').attr('class','em-tick').attr('x',ml-6).attr('y',v=>y(v)+4).attr('text-anchor','end').text(f0);
 svg.append('g').selectAll('text').data(x.ticks(Math.max(2,Math.floor((W-ml)/90)))).join('text').attr('class','em-tick').attr('x',v=>x(v)).attr('y',H-6).attr('text-anchor','middle').text(dShort);
 const area=d3.area().x((r,i)=>x(dts[i])).y0(r=>y(r.kwh_now)).y1(r=>y(r.kwh_sim));
 svg.append('path').datum(d).attr('d',area).style('fill','var(--em-green)').style('opacity',.14);
 const line=k=>d3.line().x((r,i)=>x(dts[i])).y(r=>y(r[k]));
 svg.append('path').datum(d).attr('fill','none').attr('stroke-width',1.6).attr('stroke-dasharray','4 3').style('stroke','var(--cds-chart-muted)').attr('d',line('kwh_now'));
 svg.append('path').datum(d).attr('fill','none').attr('stroke-width',2).style('stroke','var(--em-green)').attr('d',line('kwh_sim'));
 const rule=svg.append('line').attr('y1',mt).attr('y2',H-mb).style('stroke','var(--cds-chart-reference)').attr('visibility','hidden');
 const tip=mk('div','em-tip');tip.hidden=true;box.appendChild(tip);const bis=d3.bisector(t=>t).center;
 svg.append('rect').attr('x',ml).attr('y',0).attr('width',W-ml-mr).attr('height',H-mb).attr('fill','transparent')
  .on('pointermove',e=>{const [mx]=d3.pointer(e),i=bis(dts,x.invert(mx)),r=d[i];
   rule.attr('x1',x(dts[i])).attr('x2',x(dts[i])).attr('visibility','visible');
   tip.replaceChildren(mk('b',null,dLong(dts[i])),mk('div',null,'Today: '+f1(r.kwh_now)+' kWh'),mk('div',null,'Scenario: '+f1(r.kwh_sim)+' kWh'));tip.hidden=false;
   const sb=svg.node().getBoundingClientRect(),bb=box.getBoundingClientRect(),w=tip.offsetWidth;
   tip.style.left=Math.max(0,Math.min(x(dts[i])*sb.width/W+12,bb.width-w))+'px';tip.style.top=Math.max(0,y(Math.max(r.kwh_now,r.kwh_sim))*sb.height/H-tip.offsetHeight-8)+'px';})
  .on('pointerleave',()=>{rule.attr('visibility','hidden');tip.hidden=true;});
 const lg=mk('div','em-leg'),it=(c,t,dash_)=>{const s=mk('span'),dt=mk('span','em-dot');dt.style.background=c;if(dash_)dt.style.opacity=.7;s.append(dt,t);return s;};
 lg.append(it('var(--cds-chart-muted)','Today (dashboard data)',true),it('var(--em-green)','Scenario'));box.appendChild(lg);
});

// Per-agent table
dash.draw('simBody',tb=>{
 tb.replaceChildren();const r=rows('simAgents');if(!r)return;
 r.forEach(a=>{const tr=mk('tr');tr.dataset.key=encodeURIComponent(a.agent);
  const n=mk('td');n.append(a.agent);if(a.changed)n.append(' ',mk('span','em-pill p-scn','scenario'));
  const c=mk('td','num');
  if(Math.abs(a.chg)<.005)c.textContent='—';else{c.textContent=pc(a.chg).replace('-','−');c.className='num '+(a.chg<0?'em-ok':'em-bad');}
  tr.append(n,mk('td','num',f1(a.kwh_now)),mk('td','num',f1(a.kwh_sim)),c);tb.appendChild(tr);});
});

// Controls
const form=document.getElementById('sim-form');if(!form)return;
const inputs=[...form.querySelectorAll('[data-key]')];
const regionSel=document.getElementById('s-region');
(rows('regions')||[]).forEach(r=>{const o=mk('option',null,r.region+' · '+r.g_per_kwh+' g/kWh');o.value=r.region;regionSel.appendChild(o);});
const show={articles:f0,duplicates:f0,kbQueries:f0,incidents:f0,newIncidents:f0,leapRescan:v=>f2(v)+'%'};
function sync(){
 inputs.forEach(el=>{const k=el.dataset.key;if(el.type==='checkbox')el.checked=P[k];else el.value=P[k];const o=document.getElementById('o-'+k);if(o)o.textContent=show[k](P[k]);});
 const dup=document.getElementById('s-duplicates');dup.max=P.articles;
 const same=(a,b)=>Object.keys(DEF).every(k=>a[k]===b[k]);
 document.querySelectorAll('#sim-presets button').forEach(b=>b.classList.toggle('on',same(P,{...DEF,...PRESETS[b.dataset.preset]})));
 document.getElementById('sim-cmd').textContent=commands();
}
function update(){sync();dash.refresh();}
inputs.forEach(el=>el.addEventListener('input',()=>{
 const k=el.dataset.key;P[k]=el.type==='checkbox'?el.checked:el.tagName==='SELECT'?el.value:+el.value;
 if(P.duplicates>P.articles)P.duplicates=P.articles;update();
}));
document.querySelectorAll('#sim-presets button').forEach(b=>b.addEventListener('click',()=>{P={...DEF,...PRESETS[b.dataset.preset]};update();}));
document.getElementById('sim-reset').addEventListener('click',()=>{P={...DEF};update();});

// Commands for the scripts, and the scenario as a usage CSV
const FLAGS={articles:'--articles',duplicates:'--duplicates',kbQueries:'--kb-queries',kbModel:'--kb-model',incidents:'--incidents',leapRescan:'--leap-rescan',leapModel:'--leap-model',newIncidents:'--new-incidents',dupModel:'--dup-model',region:'--region'};
function commands(){
 const a=Object.keys(FLAGS).filter(k=>P[k]!==DEF[k]).map(k=>FLAGS[k]+' '+(k==='leapRescan'?+(P[k]/100).toFixed(6):P[k]));
 if(!P.retryLoop)a.push('--no-retry-loop');
 const out='data/import/sn-scenario.csv';
 return ['python3 scripts/simulate-servicenow.py '+a.concat('--out '+out).join(' '),
  'python3 scripts/import-usage.py '+out+'  # preview',
  'python3 scripts/import-usage.py '+out+' --apply  # write data/'].join('\n');
}
function usageCsv(){
 const r=rows('sim');if(!r)return null;
 const head=['date','agent','platform','model','model_class','calls','retries','tokens_in','tokens_out','cost_eur','region','source'];
 return [head.join(',')].concat(r.filter(x=>x.changed).map(x=>[x.date,x.agent,x.platform,'now-llm-'+x.model_class,x.model_class,Math.round(x.calls),Math.round(x.retries),Math.round(x.tokens_in),Math.round(x.tokens_out),x.cost_eur.toFixed(2),x.region,'simulator-tab'].join(','))).join('\r\n');
}
function copyBtn(id,get,label){
 const b=document.getElementById(id);if(!b)return;const span=b.querySelector('span');
 b.addEventListener('click',()=>{
  const text=get();if(text==null)return;const done=t=>{span.textContent=t;setTimeout(()=>{span.textContent=label;},1800);};
  const fallback=()=>{const ta=document.createElement('textarea');ta.value=text;ta.style.position='fixed';ta.style.opacity='0';document.body.appendChild(ta);ta.select();let ok=false;try{ok=document.execCommand('copy');}catch(e){}ta.remove();done(ok?'Copied':'Copy failed');};
  if(navigator.clipboard&&navigator.clipboard.writeText)navigator.clipboard.writeText(text).then(()=>done('Copied'),fallback);else fallback();
 });
}
copyBtn('sim-copy-cmd',commands,'Copy commands');copyBtn('sim-copy-csv',usageCsv,'Copy CSV');

sync();
})();
