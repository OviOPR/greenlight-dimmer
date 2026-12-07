// Charts and calculated values for the GreenLight Dimmer dashboard.
// Ported from the Claude dashboard artifact; runs on the local `dash` runtime in dash-runtime.js.
(function(){
const f0=d3.format(',.0f'),f1=d3.format(',.1f'),f2=d3.format(',.2f'),f3=d3.format(',.3f'),s1=d3.format('+,.1f');
const fq=v=>{const a=Math.abs(v);return a>=100?f0(v):a>=1||a===0?f1(v):f2(v);}; // kWh, Wh, kg, g: one rule everywhere
window.glFq=fq;
const dShort=d3.utcFormat('%b %-d'),dLong=d3.utcFormat('%b %-d, %Y'),parse=d3.utcParse('%Y-%m-%d');
const enc=encodeURIComponent,NS='http://www.w3.org/2000/svg';
const rows=id=>{const s=dash.data(id);return s.status==='ok'?s.data:null;};
const stat=id=>dash.data(id).status==='error'?'The data could not be loaded.':'—';
const mk=(tag,cls,txt)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(txt!=null)e.textContent=txt;return e;};
const col=i=>dash.colors[i%dash.colors.length];
const icon=name=>{const s=document.createElementNS(NS,'svg');s.setAttribute('class','ic');s.setAttribute('aria-hidden','true');const u=document.createElementNS(NS,'use');u.setAttribute('href','#i-'+name);s.appendChild(u);return s;};
const actIcon=a=>/route/i.test(a)?'split':/cache/i.test(a)?'db':/retr/i.test(a)?'refresh':/prompt/i.test(a)?'scissors':/shift|window/i.test(a)?'clock':/merge|retire|cluster/i.test(a)?'layers':/re-index|process only/i.test(a)?'pulse':/pre-filter/i.test(a)?'cpu':'bolt';

dash.calc('anom',{title:'Anomalous consumption days',description:'Days when an agent consumes more than 2× its median; weekdays and weekends are compared separately.',inputs:['daily'],
 fn:(daily)=>{
  const med=a=>{const s=a.slice().sort((x,y)=>x-y),m=s.length>>1;return s.length%2?s[m]:(s[m-1]+s[m])/2;};
  const key=r=>{const g=new Date(r.date+'T00:00:00Z').getUTCDay();return r.agent+'|'+(g===0||g===6?'w':'d');};
  const by={};daily.forEach(r=>{(by[key(r)]=by[key(r)]||[]).push(r.kwh);});
  const base={};Object.keys(by).forEach(k=>{base[k]=med(by[k]);});
  return daily.filter(r=>r.kwh>2*base[key(r)]).map(r=>({agent:r.agent,date:r.date,kwh:Math.round(r.kwh*100)/100,baseline:Math.round(base[key(r)]*100)/100,ratio:Math.round(r.kwh/base[key(r)]*10)/10})).sort((a,b)=>a.date<b.date?-1:a.date>b.date?1:0);
 }});

// The current calendar month (local time): how many of its days are in the data, and any anomalies in them.
dash.calc('anomMonth',{title:'Anomalies this month',description:'Days of the current month covered by the data, and the anomalies found in them.',inputs:['daily','anom'],
 fn:(daily,anom)=>{
  const n=new Date(),p=n.getFullYear()+'-'+String(n.getMonth()+1).padStart(2,'0');
  const days=[...new Set(daily.map(r=>r.date))].filter(d=>d.startsWith(p)).sort(),hits=anom.filter(a=>a.date.startsWith(p));
  const last=daily.reduce((m,r)=>r.date>m?r.date:m,'');
  return [{month:new Date(n.getFullYear(),n.getMonth(),1).toLocaleDateString('en-US',{month:'long',year:'numeric'}),days_checked:days.length,anomalies:hits.length,data_end:last}];
 }});

dash.calc('kpi',{title:'Key indicators',description:'Totals, biggest consumer, potential savings, cost, retry share and the change over the last 30 days.',inputs:['daily','totals','recs','anom'],
 fn:(daily,totals,recs,anom)=>{
  const sum=(a,f)=>a.reduce((s,x)=>s+f(x),0),r1=x=>Math.round(x*10)/10;
  const tot=sum(totals,t=>t.kwh),co2=sum(totals,t=>t.co2_kg),saved=sum(recs,r=>r.kwh_saved);
  const top=totals.slice().sort((a,b)=>b.kwh-a.kwh)[0];
  const dates=[...new Set(daily.map(r=>r.date))].sort();
  const last=new Set(dates.slice(-30)),prev=new Set(dates.slice(-60,-30));
  const l=sum(daily.filter(r=>last.has(r.date)),r=>r.kwh),p=sum(daily.filter(r=>prev.has(r.date)),r=>r.kwh);
  return [{n_agents:totals.length,total_kwh:r1(tot),total_co2:r1(co2),top_agent:top.agent,top_share:Math.round(top.kwh/tot*100),saved_kwh:r1(saved),saved_pct:Math.round(saved/tot*100),last30_kwh:r1(l),delta30_pct:r1((l/p-1)*100),n_anom:anom.length,cost_eur:Math.round(sum(totals,t=>t.cost_eur)),retry_pct:r1(sum(totals,t=>t.retries)/sum(totals,t=>t.calls)*100)}];
 }});

dash.calc('platform',{title:'Energy by platform',description:'Total kWh and CO₂e per platform, with share of the total.',inputs:['totals'],
 fn:(totals)=>{
  const tot=totals.reduce((s,x)=>s+x.kwh,0),m=new Map();
  totals.forEach(x=>{const o=m.get(x.platform)||{kwh:0,co2:0,n:0};o.kwh+=x.kwh;o.co2+=x.co2_kg;o.n++;m.set(x.platform,o);});
  return [...m].map(([platform,o])=>({platform,kwh:Math.round(o.kwh*10)/10,co2_kg:Math.round(o.co2*10)/10,agents:o.n,share:Math.round(o.kwh/tot*100)})).sort((a,b)=>b.kwh-a.kwh);
 }});

dash.calc('eff',{title:'Efficiency and savings per agent',description:'Watt-hours per request, retry share, and kWh before and after applying the recommendations.',inputs:['totals','recs'],
 fn:(totals,recs)=>totals.map(t=>{
  const s=recs.filter(r=>r.agent===t.agent).reduce((a,r)=>a+r.kwh_saved,0);
  return {agent:t.agent,platform:t.platform,kwh:t.kwh,saved_kwh:Math.round(s*10)/10,after_kwh:Math.round((t.kwh-s)*10)/10,wh_per_call:Math.round(t.kwh*1000/t.calls*100)/100,retry_pct:Math.round(t.retries/t.calls*1000)/10};
 }).sort((a,b)=>b.kwh-a.kwh)});

dash.calc('bytype',{title:'Savings by action type',description:'Estimated kWh saved, grouped by recommended action.',inputs:['recs'],
 fn:(recs)=>{const m=new Map();recs.forEach(r=>{const o=m.get(r.action)||{kwh:0,n:0};o.kwh+=r.kwh_saved;o.n++;m.set(r.action,o);});
  return [...m].map(([action,o])=>({action,kwh_saved:Math.round(o.kwh*10)/10,agents:o.n})).sort((a,b)=>b.kwh_saved-a.kwh_saved);}});

dash.calc('heat',{title:'Weekly energy by agent',description:'kWh per agent in consecutive 7-day blocks over the last 84 days.',inputs:['daily'],
 fn:(daily)=>{
  const dates=[...new Set(daily.map(r=>r.date))].sort().slice(-84),idx=new Map(dates.map((d,i)=>[d,i])),m=new Map();
  daily.forEach(r=>{if(!idx.has(r.date))return;const w=Math.floor(idx.get(r.date)/7),k=r.agent+'|'+w;m.set(k,(m.get(k)||0)+r.kwh);});
  return [...m].map(([k,v])=>{const p=k.split('|');return {agent:p[0],week:+p[1],week_start:dates[+p[1]*7],kwh:Math.round(v*100)/100};});
 }});

const K=(name,field,fn)=>dash.draw(name,el=>{const r=rows('kpi');el.textContent=r&&r.length?fn(r[0][field]):'—';});
K('t_n','n_agents',f0);K('t_total','total_kwh',fq);K('t_co2','total_co2',fq);K('t_top','top_agent',String);K('t_share','top_share',f0);K('t_saved','saved_kwh',fq);K('t_pct','saved_pct',f0);
K('k_total','total_kwh',fq);K('k_co2','total_co2',fq);K('k_saved','saved_kwh',fq);K('k_pct','saved_pct',f0);K('k_cost','cost_eur',f0);K('k_retry','retry_pct',f1);K('k_anom','n_anom',f0);
dash.draw('k_d30',el=>{const r=rows('kpi');if(!r||!r.length){el.textContent='—';return;}const v=r[0].delta30_pct;el.textContent=s1(v);el.classList.toggle('em-bad',v>0);el.classList.toggle('em-ok',v<=0);});

dash.calc('sn',{title:'ServiceNow footprint',description:'Energy share and reduction potential of the ServiceNow agents, with the scale of the content they process.',inputs:['eff','scale'],
 fn:(eff,scale)=>{
  const all=eff.reduce((s,e)=>s+e.kwh,0),s=eff.filter(e=>e.platform==='ServiceNow');
  const now=s.reduce((a,e)=>a+e.kwh,0),saved=s.reduce((a,e)=>a+e.saved_kwh,0);
  const v=n=>(scale.find(x=>x.item===n)||{}).value||0;
  const art=v('Live knowledge articles'),dup=v('Duplicate articles'),inc=v('Incidents in scope');
  return [{now_kwh:Math.round(now*10)/10,share_pct:Math.round(now/all*100),saved_kwh:Math.round(saved*10)/10,red_pct:Math.round(saved/now*100),live_articles:art,duplicate_articles:dup,dup_pct:Math.round(dup/art*100),incidents_m:inc/1e6}];
 }});
const KS=(name,field,fn)=>dash.draw(name,el=>{const r=rows('sn');el.textContent=r&&r.length?fn(r[0][field]):'—';});
KS('sn_share','share_pct',f0);KS('sn_kwh','now_kwh',fq);KS('sn_art','live_articles',f0);KS('sn_dup','duplicate_articles',f0);KS('sn_duppct','dup_pct',f0);KS('sn_inc','incidents_m',f0);KS('sn_red','red_pct',f0);KS('sn_saved','saved_kwh',fq);

dash.draw('bridge',box=>{
 const t=rows('bytype'),k=rows('kpi');if(!t||!k||!k.length){box.textContent=stat('bytype');return;}
 box.replaceChildren();box.setAttribute('role','img');box.setAttribute('aria-label','Waterfall: energy today, each optimization step, and the optimized level');
 const total=k[0].total_kwh,tip=mkTip(box);let rem=total;
 const add=(label,ic,from,to,color,text,lines)=>{
  const row=mk('div','em-wf-row'),lab=mk('div','em-wf-lab');if(ic)lab.appendChild(icon(ic));lab.append(label);
  const tr=mk('div','em-wf-track'),bar=mk('div','em-wf-bar');bar.style.left=(from/total*100)+'%';bar.style.width=Math.max(.8,(to-from)/total*100)+'%';bar.style.background=color;tr.appendChild(bar);
  row.append(lab,tr,mk('div','em-wf-val',text));box.appendChild(row);
  row.addEventListener('pointermove',e=>{const b=box.getBoundingClientRect();tip.show(lines,e.clientX-b.left,e.clientY-b.top);});
  row.addEventListener('pointerleave',()=>tip.hide());};
 add('Today','bolt',0,total,'var(--cds-chart-muted)',fq(total)+' kWh',['Today',fq(total)+' kWh in 90 days']);
 t.forEach(d=>{const from=rem-d.kwh_saved;
  add(d.action,actIcon(d.action),from,rem,'var(--em-green)','−'+fq(d.kwh_saved)+' kWh · '+f0(d.kwh_saved/total*100)+'% of today',[d.action,'−'+fq(d.kwh_saved)+' kWh','Leaves '+fq(from)+' kWh']);rem=from;});
 add('Optimized','check',0,rem,'var(--em-blue)',fq(rem)+' kWh · −'+f0((total-rem)/total*100)+'%',['Optimized',fq(rem)+' kWh','−'+f0((total-rem)/total*100)+'% vs today']);
 box.appendChild(tip.el);
});

dash.draw('ring',box=>{
 const r=rows('kpi');box.replaceChildren();if(!r||!r.length)return;
 const p=r[0].saved_pct,S=120,R=48,C=2*Math.PI*R;
 const svg=d3.select(box).append('svg').attr('viewBox','0 0 '+S+' '+S).attr('role','img').attr('aria-label','Savings potential: '+p+' percent of total energy').style('width','100%').style('height','100%');
 svg.append('circle').attr('cx',S/2).attr('cy',S/2).attr('r',R).attr('fill','none').attr('stroke','rgba(120,120,128,.2)').attr('stroke-width',13);
 svg.append('circle').attr('cx',S/2).attr('cy',S/2).attr('r',R).attr('fill','none').attr('stroke','#30D158').attr('stroke-width',13).attr('stroke-linecap','round').attr('stroke-dasharray',(C*p/100)+' '+C).attr('transform','rotate(-90 '+S/2+' '+S/2+')');
 svg.append('text').attr('x',S/2).attr('y',S/2+4).attr('text-anchor','middle').style('font-size','26px').style('font-weight',700).style('fill','var(--color-fg)').text(f0(p)+'%');
 svg.append('text').attr('x',S/2).attr('y',S/2+22).attr('text-anchor','middle').attr('class','em-tick').text('can be saved');
});

function mkTip(box){const t=mk('div','em-tip');t.hidden=true;box.appendChild(t);
 return {el:t,show(lines,x,y){t.replaceChildren();lines.forEach((s,i)=>t.appendChild(i===0?mk('b',null,s):mk('div',null,s)));t.hidden=false;
  const w=t.offsetWidth,h=t.offsetHeight,bw=box.clientWidth;t.style.left=Math.max(0,Math.min(x+12,bw-w))+'px';t.style.top=Math.max(0,y-h-8)+'px';},hide(){t.hidden=true;}};}
function hbars(box,items,max){
 const tip=mkTip(box);
 items.forEach(it=>{
  const row=mk('div','em-bar-row'),lab=mk('div','em-bar-lab');
  if(it.ic)lab.appendChild(icon(it.ic));lab.append(it.label);if(it.sub)lab.append(' ',mk('span','em-plat',it.sub));
  row.appendChild(lab);
  (it.bars||[{v:it.v,text:it.text,color:it.color}]).forEach(b=>{const tr=mk('div','em-bar-track'),f=mk('div','em-bar-fill');f.style.width=Math.max(1,b.v/max*68)+'%';f.style.background=b.color;if(it.thin)f.style.height='9px';tr.append(f,mk('span','em-bar-val',b.text));row.appendChild(tr);});
  box.appendChild(row);
  row.addEventListener('pointermove',e=>{const b=box.getBoundingClientRect();tip.show(it.tip,e.clientX-b.left,e.clientY-b.top);});
  row.addEventListener('pointerleave',()=>tip.hide());
 });
 box.appendChild(tip.el);
}

dash.draw('bars',box=>{
 const t=rows('totals');if(!t){box.textContent=stat('totals');return;}
 const names=t.slice().sort((a,b)=>b.kwh-a.kwh);box.replaceChildren();
 box.setAttribute('role','img');box.setAttribute('aria-label','Energy consumption in kWh for each agent over the last 90 days');
 hbars(box,names.map((d,i)=>({label:d.agent,sub:d.platform,v:d.kwh,text:fq(d.kwh)+' kWh',color:col(i),tip:[d.agent,fq(d.kwh)+' kWh · '+fq(d.co2_kg)+' kg CO₂e',f0(d.calls)+' calls, '+f0(d.retries)+' retries','€'+f0(d.cost_eur)+' API cost']})),d3.max(names,d=>d.kwh));
});

dash.draw('eff',box=>{
 const e=rows('eff');if(!e){box.textContent=stat('eff');return;}
 const s=e.slice().sort((a,b)=>b.wh_per_call-a.wh_per_call);box.replaceChildren();
 box.setAttribute('role','img');box.setAttribute('aria-label','Watt-hours per request for each agent');
 hbars(box,s.map(d=>({label:d.agent,sub:d.platform,v:d.wh_per_call,text:f2(d.wh_per_call)+' Wh · '+f1(d.retry_pct)+'% retries',color:d.retry_pct>=5?'var(--em-orange)':'var(--em-teal)',tip:[d.agent,f2(d.wh_per_call)+' Wh per request',f1(d.retry_pct)+'% of calls are retries']})),d3.max(s,d=>d.wh_per_call));
 box.appendChild(mk('div','em-leg')).append('Orange: retry share of 5% or more.');
});

dash.draw('ba',box=>{
 const e=rows('eff');if(!e){box.textContent=stat('eff');return;}
 box.replaceChildren();
 box.setAttribute('role','img');box.setAttribute('aria-label','Energy per agent now versus after applying all recommendations');
 hbars(box,e.map(d=>({label:d.agent,thin:true,tip:[d.agent,'Now '+fq(d.kwh)+' kWh','Optimized '+fq(d.after_kwh)+' kWh','Saves '+fq(d.saved_kwh)+' kWh'],bars:[{v:d.kwh,text:fq(d.kwh)+' kWh',color:'var(--cds-chart-muted)'},{v:d.after_kwh,text:fq(d.after_kwh)+' kWh',color:'var(--em-green)'}]})),d3.max(e,d=>d.kwh));
 const lg=mk('div','em-leg'),a=mk('span');a.append(mk('span','em-dot'),'Now');a.firstChild.style.background='var(--cds-chart-muted)';const b=mk('span');b.append(mk('span','em-dot'),'Optimized');b.firstChild.style.background='var(--em-green)';lg.append(a,b);box.appendChild(lg);
});

dash.draw('types',box=>{
 const t=rows('bytype');if(!t){box.textContent=stat('bytype');return;}
 box.replaceChildren();
 box.setAttribute('role','img');box.setAttribute('aria-label','Estimated energy savings by recommended action');
 hbars(box,t.map(d=>({label:d.action,ic:actIcon(d.action),v:d.kwh_saved,text:fq(d.kwh_saved)+' kWh',color:'var(--em-green)',tip:[d.action,fq(d.kwh_saved)+' kWh saved','Applies to '+d.agents+(d.agents===1?' agent':' agents')]})),d3.max(t,d=>d.kwh_saved));
});

dash.draw('donut',box=>{
 const p=rows('platform'),k=rows('kpi');if(!p||!k||!k.length){box.textContent=stat('platform');return;}
 box.replaceChildren();
 const S=176,R=S/2,tip=mkTip(box),wrap=mk('div','em-donut');
 const svg=d3.select(wrap).append('svg').attr('viewBox','0 0 '+S+' '+S).attr('role','img').attr('aria-label','Donut chart: energy share by platform').style('width',S+'px').style('height',S+'px').style('flex','0 0 auto');
 const g=svg.append('g').attr('transform','translate('+R+','+R+')');
 const arcs=d3.pie().value(d=>d.kwh).sort(null).padAngle(.025)(p),arc=d3.arc().innerRadius(R*.64).outerRadius(R-2).cornerRadius(5);
 g.selectAll('path').data(arcs).join('path').attr('d',arc).style('fill',(d,i)=>col(i))
  .on('pointermove',(e,d)=>{const b=box.getBoundingClientRect();tip.show([d.data.platform,fq(d.data.kwh)+' kWh · '+d.data.share+'%',fq(d.data.co2_kg)+' kg CO₂e'],e.clientX-b.left,e.clientY-b.top);})
  .on('pointerleave',()=>tip.hide());
 g.append('text').attr('text-anchor','middle').attr('y',2).style('font-size','24px').style('font-weight',700).style('fill','var(--color-fg)').text(p.length);
 g.append('text').attr('text-anchor','middle').attr('y',20).attr('class','em-tick').text(p.length===1?'platform':'platforms');
 const dl=mk('div','em-dl');
 p.forEach((d,i)=>{const r=mk('div');const dot=mk('span','em-dot');dot.style.background=col(i);r.append(dot,mk('span',null,d.platform),mk('span',null,fq(d.kwh)+' kWh · '+d.share+'%'));dl.appendChild(r);});
 wrap.appendChild(dl);box.append(wrap,tip.el);
});

let range=90,mode='kwh';const hid=new Set();
document.querySelectorAll('#em-range button').forEach(b=>{b.addEventListener('click',()=>{range=+b.dataset.range;document.querySelectorAll('#em-range button').forEach(x=>x.classList.toggle('on',x===b));dash.draw('stack');});});
document.querySelectorAll('#em-mode button').forEach(b=>{b.addEventListener('click',()=>{mode=b.dataset.mode;document.querySelectorAll('#em-mode button').forEach(x=>x.classList.toggle('on',x===b));dash.draw('stack');});});

dash.draw('stack',box=>{
 const d=rows('daily'),a=rows('anom'),t=rows('totals');
 if(!d||!t){box.textContent=stat('daily');return;}
 const agents=t.slice().sort((p,q)=>q.kwh-p.kwh).map(x=>x.agent);
 const dates=[...new Set(d.map(r=>r.date))].sort().slice(-range),dset=new Set(dates),dts=dates.map(parse);
 const base=new Map(agents.map(n=>[n,d3.median(d.filter(r=>r.agent===n),r=>r.kwh)]));
 const series=agents.map((n,i)=>({name:n,i,pts:d.filter(r=>r.agent===n&&dset.has(r.date)).map(r=>({date:r.date,t:parse(r.date),kwh:r.kwh,v:mode==='idx'?r.kwh/base.get(n):r.kwh})).sort((p,q)=>p.t-q.t)}));
 series.forEach(s=>{s.by=new Map(s.pts.map(p=>[p.date,p]));});
 const vis=series.filter(s=>!hid.has(s.name));
 const flag=new Set((a||[]).filter(r=>dset.has(r.date)).map(r=>r.agent+'|'+r.date));
 const W=Math.max(box.clientWidth,260),H=290,mt=14,mr=12,mb=24;
 box.replaceChildren();
 const svg=d3.select(box).append('svg').attr('viewBox','0 0 '+W+' '+H).attr('role','img').attr('aria-label','Line chart: daily energy by agent, with anomalous days marked').style('width','100%').style('height',H+'px').style('display','block');
 const ymax=d3.max(vis,s=>d3.max(s.pts,p=>p.v))||1;
 const y=d3.scaleLinear().domain([0,ymax*1.08]).nice().range([H-mb,mt]);
 const yt=y.ticks(5),step=yt.length>1?yt[1]-yt[0]:1;
 const yf=mode==='idx'?(v=>(step>=1?f0(v):fq(v))+'×'):(step>=1?f0:f1);
 const probe=svg.append('text').attr('class','em-tick');let ml=0;
 yt.forEach(v=>{probe.text(yf(v));ml=Math.max(ml,probe.node().getComputedTextLength());});probe.remove();ml=Math.ceil(ml)+10;
 const x=d3.scaleUtc().domain(d3.extent(dts)).range([ml,W-mr]);
 const xt=x.ticks(Math.max(2,Math.floor((W-ml)/90)));
 svg.append('g').selectAll('line').data(yt).join('line').attr('x1',ml).attr('x2',W-mr).attr('y1',v=>y(v)).attr('y2',v=>y(v)).style('stroke','var(--cds-chart-grid)');
 svg.append('g').selectAll('text').data(yt).join('text').attr('class','em-tick').attr('x',ml-6).attr('y',v=>y(v)+4).attr('text-anchor','end').text(yf);
 svg.append('g').selectAll('text').data(xt).join('text').attr('class','em-tick').attr('x',v=>x(v)).attr('y',H-6).attr('text-anchor','middle').text(dShort);
 if(mode==='idx'&&y.domain()[1]>2){
  svg.append('line').attr('x1',ml).attr('x2',W-mr).attr('y1',y(2)).attr('y2',y(2)).attr('stroke-dasharray','4 4').style('stroke','var(--cds-chart-status-critical)');
  svg.append('text').attr('class','em-tick').attr('x',W-mr).attr('y',y(2)-5).attr('text-anchor','end').text('2× = anomaly threshold');
 }
 const line=d3.line().x(p=>x(p.t)).y(p=>y(p.v));
 vis.forEach(s=>svg.append('path').datum(s.pts).attr('fill','none').attr('stroke-width',1.7).attr('stroke-linejoin','round').style('stroke',col(s.i)).attr('d',line));
 vis.forEach(s=>svg.append('g').selectAll('circle').data(s.pts.filter(p=>flag.has(s.name+'|'+p.date))).join('circle').attr('cx',p=>x(p.t)).attr('cy',p=>y(p.v)).attr('r',5).attr('stroke-width',1.5).style('stroke','var(--color-panel)').style('fill','var(--cds-chart-status-critical)'));
 const rule=svg.append('line').attr('y1',mt).attr('y2',H-mb).style('stroke','var(--cds-chart-reference)').attr('visibility','hidden');
 const tip=mkTip(box),bis=d3.bisector(p=>p).center;
 svg.append('rect').attr('x',ml).attr('y',0).attr('width',W-ml-mr).attr('height',H-mb).attr('fill','transparent')
  .on('pointermove',e=>{const [mx]=d3.pointer(e);const i=bis(dts,x.invert(mx)),dt=dates[i];
   rule.attr('x1',x(dts[i])).attr('x2',x(dts[i])).attr('visibility','visible');
   const list=vis.map(s=>[s,s.by.get(dt)]).filter(q=>q[1]).sort((u,v)=>v[1].v-u[1].v).slice(0,5);
   const lines=list.map(([s,p])=>s.name+': '+(mode==='idx'?f1(p.v)+'× · ':'')+fq(p.kwh)+' kWh'+(flag.has(s.name+'|'+dt)?' · anomaly':''));
   const b=box.getBoundingClientRect(),sb=svg.node().getBoundingClientRect(),top=list.length?list[0][1].v:0;
   tip.show([dLong(dts[i])].concat(lines),x(dts[i])+sb.left-b.left,y(top)+sb.top-b.top);})
  .on('pointerleave',()=>{rule.attr('visibility','hidden');tip.hide();});
 const lg=mk('div','em-leg');
 agents.forEach((n,i)=>{const bt=mk('button','em-chipbtn'+(hid.has(n)?' off':'')),dot=mk('span','em-dot');bt.type='button';dot.style.background=col(i);bt.append(dot,n);
  bt.addEventListener('click',()=>{if(hid.has(n))hid.delete(n);else hid.add(n);if(hid.size>=agents.length)hid.clear();dash.draw('stack');});lg.appendChild(bt);});
 const cs=mk('span'),cd=mk('span','em-dot');cd.style.background='var(--cds-chart-status-critical)';cs.append(cd,'Anomalous day');lg.appendChild(cs);
 box.appendChild(lg);
});

let hscale='agent';
document.querySelectorAll('#em-hscale button').forEach(b=>{b.addEventListener('click',()=>{hscale=b.dataset.scale;document.querySelectorAll('#em-hscale button').forEach(x=>x.classList.toggle('on',x===b));dash.draw('heat');});});

dash.draw('heat',box=>{
 const h=rows('heat');if(!h){box.textContent=stat('heat');return;}
 const agents=[...d3.rollup(h,v=>d3.sum(v,x=>x.kwh),x=>x.agent)].sort((p,q)=>q[1]-p[1]).map(x=>x[0]);
 const weeks=[...new Set(h.map(x=>x.week))].sort((p,q)=>p-q),ws=new Map(h.map(x=>[x.week,x.week_start]));
 const cell=new Map(h.map(x=>[x.agent+'|'+x.week,x.kwh])),rmax=new Map(agents.map(a=>[a,d3.max(h.filter(x=>x.agent===a),x=>x.kwh)])),gmax=d3.max(h,x=>x.kwh);
 const ref=a=>hscale==='agent'?rmax.get(a):gmax,base=col(0);
 const W=Math.max(box.clientWidth,260),narrow=W<520,ml=narrow?96:170,mt=22,ch=30,H=mt+agents.length*ch+4,cw=(W-ml)/weeks.length;
 const lab=n=>{const m=narrow?13:26;return n.length>m?n.slice(0,m-1)+'…':n;};
 box.replaceChildren();
 const svg=d3.select(box).append('svg').attr('viewBox','0 0 '+W+' '+H).attr('role','img').attr('aria-label','Heatmap: weekly energy per agent. Darker means more energy.').style('width','100%').style('height',H+'px').style('display','block');
 const tip=mkTip(box);
 svg.append('g').selectAll('text').data(weeks.filter((w,i)=>i%(narrow?3:2)===0)).join('text').attr('class','em-tick').attr('x',w=>ml+weeks.indexOf(w)*cw+cw/2).attr('y',12).attr('text-anchor','middle').text(w=>dShort(parse(ws.get(w))));
 agents.forEach((a,r)=>{
  svg.append('text').attr('class','em-tick').attr('x',ml-8).attr('y',mt+r*ch+ch/2+3).attr('text-anchor','end').text(lab(a));
  weeks.forEach((w,c)=>{const v=cell.get(a+'|'+w)||0,k=v/ref(a);
   svg.append('rect').attr('x',ml+c*cw+1.5).attr('y',mt+r*ch+1.5).attr('width',Math.max(2,cw-3)).attr('height',ch-3).attr('rx',6).style('fill',base).attr('fill-opacity',.08+.92*k)
    .on('pointermove',e=>{const b=box.getBoundingClientRect();tip.show([a,'Week of '+dShort(parse(ws.get(w))),fq(v)+' kWh',Math.round(v/rmax.get(a)*100)+'% of this agent\'s peak week'],e.clientX-b.left,e.clientY-b.top);})
    .on('pointerleave',()=>tip.hide());
   if(cw>=34)svg.append('text').attr('class','em-tick').attr('x',ml+c*cw+cw/2).attr('y',mt+r*ch+ch/2+3).attr('text-anchor','middle').attr('pointer-events','none').style('fill',k>.55?'#fff':'var(--color-fg)').text(v>=10?f0(v):fq(v));});
 });
 const lg=mk('div','em-leg'),g=mk('span','em-grad');g.style.background='linear-gradient(90deg,color-mix(in srgb,'+base+' 8%,transparent),'+base+')';
 lg.append(hscale==='agent'?'Lightest: quiet week':'0 kWh',g,hscale==='agent'?'Darkest: this agent\'s peak week':fq(gmax)+' kWh, the busiest cell');
 const nt=mk('div','em-note',hscale==='agent'?'Each row is compared with itself, so a row getting darker over time means that agent is using more energy. Numbers in the cells are kWh per week.':'All rows share one scale, so the biggest consumers look darkest. Numbers in the cells are kWh per week.');
 nt.style.marginTop='6px';
 box.append(lg,nt,tip.el);
});

// ---- All agents: simulated fleet + live oceanv2 agents ----
// An agent counts as active when it made calls in the last 7 days of its own data source.
dash.calc('agents',{title:'All agents',description:'Every agent the dashboard tracks, simulated and live, with platform, model, region, last activity, calls and energy.',inputs:['daily','totals','region','oceanv2','snlive'],
 fn:(daily,totals,region,ocean,snl)=>{
  const DAY=864e5,iso=t=>new Date(t).toISOString().slice(0,10);
  const regionOf=new Map();region.forEach(r=>{if(r.agents)r.agents.split(', ').forEach(a=>regionOf.set(a,r.region));});
  const lastOf=(rows,agent)=>rows.filter(r=>r.agent===agent&&r.calls>0).reduce((m,r)=>r.date>m?r.date:m,'');
  const simEnd=daily.reduce((m,r)=>r.date>m?r.date:m,''),ocEnd=ocean.reduce((m,r)=>r.date>m?r.date:m,'');
  const active=(last,end)=>!!last&&(Date.parse(end)-Date.parse(last))/DAY<7;
  const sim=totals.map(t=>{const last=lastOf(daily,t.agent);return {agent:t.agent,platform:t.platform,model:'—',region:regionOf.get(t.agent)||'—',source:'Demo',last_seen:last,calls:t.calls,kwh:t.kwh,status:active(last,simEnd)?'Active':'Idle'};});
  const om=new Map();ocean.forEach(r=>{const o=om.get(r.agent)||{agent:r.agent,platform:'oceanv2',model:r.model,region:r.region,source:'Live',last_seen:'',calls:0,kwh:0};o.calls+=r.calls;o.kwh+=r.kwh;if(r.calls>0&&r.date>o.last_seen)o.last_seen=r.date;om.set(r.agent,o);});
  const live=[...om.values()].map(o=>({...o,kwh:Math.round(o.kwh*1e6)/1e6,status:active(o.last_seen,ocEnd)?'Active':'Idle'}));
  // ServiceNow live: the top skills by energy are listed as agents, the rest grouped (95 skills would drown the table).
  const snEnd=snl.reduce((m,r)=>r.date>m?r.date:m,''),sm=new Map();
  snl.forEach(r=>{const o=sm.get(r.skill)||{skill:r.skill,region:r.region,calls:0,kwh:0,last_seen:'',models:new Map()};o.calls+=r.calls;o.kwh+=r.kwh;
   if(r.calls>0&&r.date>o.last_seen)o.last_seen=r.date;o.models.set(r.model,(o.models.get(r.model)||0)+r.tokens_in+r.tokens_out);sm.set(r.skill,o);});
  const sk=[...sm.values()].sort((a,b)=>b.kwh-a.kwh),SNTOP=6,topModel=o=>[...o.models].sort((a,b)=>b[1]-a[1])[0][0];
  const snRow=(name,o,model)=>({agent:name,platform:'ServiceNow live',model,region:o.region+' (assumed)',source:'Live',last_seen:o.last_seen,calls:o.calls,kwh:Math.round(o.kwh*1e6)/1e6,status:active(o.last_seen,snEnd)?'Active':'Idle'});
  sk.slice(0,SNTOP).forEach(o=>live.push(snRow(o.skill,o,topModel(o))));
  const rest=sk.slice(SNTOP);
  if(rest.length)live.push(snRow(rest.length+' other skills',{region:rest[0].region,calls:d3.sum(rest,o=>o.calls),kwh:d3.sum(rest,o=>o.kwh),last_seen:rest.reduce((m,o)=>o.last_seen>m?o.last_seen:m,'')},'various'));
  const by=(a,b)=>b.kwh-a.kwh;
  return live.sort(by).concat(sim.sort(by));
 }});
// Hero: how many Live rows the All agents table lists, so the demo count is not read as every agent.
dash.draw('t_live',el=>{const r=rows('agents');el.textContent=r?f0(r.filter(a=>a.source==='Live').length):'—';});
const fmtEnergy=k=>k>=1?fq(k)+' kWh':fq(k*1000)+' Wh';
// Overview equivalents (rough comparisons; sources in Methodology).
dash.calc('equiv',{title:'Energy equivalents',description:'The 90-day total compared with EU homes (300 kWh a month each, ODYSSEE-MURE) and electric-car driving (19 kWh per 100 km, ICCT).',inputs:['kpi'],
 fn:([k])=>[{total_kwh:k.total_kwh,home_months:Math.round(k.total_kwh/300),ev_km:Math.round(k.total_kwh/0.19/100)*100}]});
dash.draw('eq_homes',el=>{const r=rows('equiv');el.textContent=r&&r[0]?'≈ '+f0(r[0].home_months):'—';});
dash.draw('eq_km',el=>{const r=rows('equiv');el.textContent=r&&r[0]?'≈ '+f0(r[0].ev_km):'—';});
// Header pill: the period the data covers.
dash.draw('period',el=>{const d=rows('daily');if(!d||!d.length){el.textContent='Data · last 90 days';return;}
 const ds=d.map(r=>r.date).sort(),a=parse(ds[0]),b=parse(ds[ds.length-1]),y=d3.utcFormat('%Y');
 el.textContent='Data · '+(y(a)===y(b)?dShort(a):dLong(a))+' – '+dLong(b);});
// Overview headline: the one sentence the page is about.
dash.draw('headline',el=>{const s=rows('sn'),k=rows('kpi');if(!s||!k||!s.length||!k.length){el.textContent='—';return;}
 el.replaceChildren('ServiceNow uses ',mk('span','em-hl-warn',s[0].share_pct+'%'),' of the energy. The plan cuts ',mk('span','em-hl-green',k[0].saved_pct+'%'),'.');});
dash.draw('agentsSummary',el=>{
 const a=rows('agents');el.replaceChildren();if(!a)return;
 const n=s=>a.filter(s).length,chip=(txt,cls)=>{const c=mk('span','em-pill '+cls,txt);return c;};
 el.append(chip(n(x=>x.status==='Active')+' active of '+a.length,'p-High'),chip(n(x=>x.source==='Live')+' live','p-live'),chip(n(x=>x.source==='Demo')+' demo','p-gap'));
});
dash.draw('agentsBody',tb=>{
 tb.replaceChildren();const a=rows('agents');if(!a)return;
 a.forEach(x=>{const tr=mk('tr');tr.dataset.key=enc(x.source)+','+enc(x.agent);
  const st=mk('td'),src=mk('td'),nm=mk('td');
  const dot=mk('span','em-dot');dot.style.background=x.status==='Active'?'var(--em-green)':'var(--cds-chart-muted)';st.append(dot,x.status);
  src.appendChild(mk('span','em-pill '+(x.source==='Live'?'p-live':'p-gap'),x.source));
  nm.append(mk('div',null,x.agent),mk('div','em-plat',x.platform+(x.model!=='—'?' · '+x.model:'')));
  tr.append(st,nm,src,mk('td',null,x.region),mk('td',null,x.last_seen?dShort(parse(x.last_seen)):'—'),mk('td','num',f0(x.calls)),mk('td','num',fmtEnergy(x.kwh)));tb.appendChild(tr);});
});

// ---- Live pilot: oceanv2 agents (real usage logs, estimated energy) ----
dash.calc('ocean',{title:'oceanv2 agents',description:'Real model calls, tokens and cost logged by the oceanv2 agents, summed per agent, with estimated energy and CO₂e.',inputs:['oceanv2'],
 fn:(rows)=>{
  const m=new Map();
  rows.forEach(r=>{const o=m.get(r.agent)||{agent:r.agent,model:r.model,runs:0,failed_runs:0,calls:0,tokens_in:0,tokens_out:0,cost_usd:0,kwh:0,co2_kg:0};
   ['runs','failed_runs','calls','tokens_in','tokens_out','cost_usd','kwh','co2_kg'].forEach(k=>{o[k]+=r[k];});m.set(r.agent,o);});
  return [...m.values()].map(o=>({...o,wh:Math.round(o.kwh*1e4)/10,wh_per_call:Math.round(o.kwh*1e5/o.calls)/100,co2_g:Math.round(o.co2_kg*1e4)/10,cost_usd:Math.round(o.cost_usd*1e4)/1e4})).sort((a,b)=>b.wh-a.wh);
 }});
dash.calc('oceanKpi',{title:'oceanv2 totals',description:'Totals over all logged oceanv2 runs.',inputs:['oceanv2'],
 fn:(rows)=>{
  const s=k=>rows.reduce((a,r)=>a+r[k],0),dates=[...new Set(rows.map(r=>r.date))].sort(),kwh=s('kwh'),calls=s('calls');
  return [{n_agents:new Set(rows.map(r=>r.agent)).size,runs:s('runs'),failed_runs:s('failed_runs'),calls,tokens_out:s('tokens_out'),cost_usd:Math.round(s('cost_usd')*100)/100,
   wh:Math.round(kwh*1e4)/10,co2_g:Math.round(s('co2_kg')*1e4)/10,wh_per_call:calls?Math.round(kwh*1e5/calls)/100:0,first:dates[0]||null,last:dates[dates.length-1]||null,region:rows[0]?rows[0].region:'—'}];
 }});
const KO=(name,field,fn)=>dash.draw(name,el=>{const r=rows('oceanKpi');el.textContent=r&&r.length&&r[0][field]!=null?fn(r[0][field]):'—';});
KO('o_runs','runs',f0);KO('o_calls','calls',f0);KO('o_tok','tokens_out',f0);KO('o_cost','cost_usd',f2);KO('o_wh','wh',fq);KO('o_co2','co2_g',fq);KO('o_whc','wh_per_call',f2);KO('o_n','n_agents',f0);KO('o_fail','failed_runs',f0);KO('o_region','region',String);
dash.draw('o_period',el=>{const r=rows('oceanKpi');if(!r||!r.length||!r[0].first){el.textContent='—';return;}const a=dLong(parse(r[0].first)),b=dLong(parse(r[0].last));el.textContent=a===b?a:a+' – '+b;});
dash.draw('oceanBars',box=>{
 const o=rows('ocean');if(!o){box.textContent=stat('oceanv2');return;}
 box.replaceChildren();if(!o.length){box.textContent='No oceanv2 runs logged yet.';return;}
 box.setAttribute('role','img');box.setAttribute('aria-label','Estimated energy per oceanv2 agent, in watt-hours');
 hbars(box,o.map(d=>({label:d.agent,sub:d.model,v:d.wh,text:fq(d.wh)+' Wh · '+f0(d.calls)+(d.calls===1?' call':' calls')+' · $'+f2(d.cost_usd),color:'var(--em-teal)',
  tip:[d.agent,fq(d.wh)+' Wh · '+fq(d.co2_g)+' g CO₂e (estimated)',f0(d.runs)+' runs, '+f0(d.calls)+' model calls'+(d.failed_runs?', '+d.failed_runs+' failed':''),f0(d.tokens_out)+' output tokens · $'+f2(d.cost_usd)+' (logged)']})),d3.max(o,d=>d.wh));
});

// ---- ServiceNow live: real Now Assist usage from the instance's REST API (estimated energy) ----
// data/servicenow-live.json is written by scripts/import-servicenow.py; its dates are real and never shifted.
let slBy='model'; // energy per skill lives in AI assets · ESG, so this card shows models only
dash.calc('snliveBy',{title:'ServiceNow live usage',description:'Real Now Assist calls and tokens from the ServiceNow Generative AI logs, summed per model, with estimated energy and CO₂e.',inputs:['snlive'],
 fn:(rows)=>{
  const group=k=>{const m=new Map();
   rows.forEach(r=>{const o=m.get(r[k])||{key:r[k],calls:0,tokens:0,kwh:0,co2_kg:0,models:new Map(),provider:r.provider};
    o.calls+=r.calls;o.tokens+=r.tokens_in+r.tokens_out;o.kwh+=r.kwh;o.co2_kg+=r.co2_kg;
    const sub=k==='skill'?r.model:r.provider;o.models.set(sub,(o.models.get(sub)||0)+r.tokens_in+r.tokens_out);m.set(r[k],o);});
   return [...m.values()].map(o=>({by:k,key:o.key,sub:[...o.models].sort((a,b)=>b[1]-a[1])[0][0],calls:o.calls,tokens:o.tokens,kwh:Math.round(o.kwh*1e4)/1e4,co2_kg:Math.round(o.co2_kg*1e4)/1e4})).sort((a,b)=>b.kwh-a.kwh);};
  return group('model');
 }});
dash.calc('snliveKpi',{title:'ServiceNow live totals',description:'Totals over the ServiceNow Generative AI logs read from the instance.',inputs:['snlive'],
 fn:(rows)=>{
  const s=k=>rows.reduce((a,r)=>a+r[k],0),dates=[...new Set(rows.map(r=>r.date))].sort(),kwh=s('kwh'),calls=s('calls'),tin=s('tokens_in'),tok=tin+s('tokens_out');
  return [{instance:rows[0]&&rows[0].instance?rows[0].instance:'—',calls,tokens:tok,in_pct:tok?Math.round(tin/tok*100):0,kwh:Math.round(kwh*100)/100,wh_per_call:calls?Math.round(kwh*1e5/calls)/100:0,
   co2_kg:Math.round(s('co2_kg')*100)/100,co2_mkt_kg:Math.round(s('co2_mkt_kg')*100)/100,n_skills:new Set(rows.map(r=>r.skill)).size,n_models:new Set(rows.map(r=>r.model)).size,
   first:dates[0]||null,last:dates[dates.length-1]||null,region:rows[0]?rows[0].region:'—'}];
 }});
const KL=(name,field,fn)=>dash.draw(name,el=>{const r=rows('snliveKpi');el.textContent=r&&r.length&&r[0][field]!=null?fn(r[0][field]):'—';});
KL('sl_instance','instance',String);KL('sl_calls','calls',f0);KL('sl_skills','n_skills',f0);KL('sl_models','n_models',f0);KL('sl_tok','tokens',v=>v>=1e6?f1(v/1e6)+' M':f0(v));KL('sl_inpct','in_pct',f0);
KL('sl_kwh','kwh',f2);KL('sl_whc','wh_per_call',f2);KL('sl_co2','co2_kg',f2);KL('sl_mkt','co2_mkt_kg',f2);KL('sl_region','region',String);
dash.draw('sl_period',el=>{const r=rows('snliveKpi');if(!r||!r.length||!r[0].first){el.textContent='—';return;}el.textContent=dLong(parse(r[0].first))+' – '+dLong(parse(r[0].last));});
dash.draw('snliveBars',box=>{
 const all=rows('snliveBy');if(!all){box.textContent=stat('snliveBy');return;}
 box.replaceChildren();const o=all.filter(d=>d.by===slBy);if(!o.length){box.textContent='No ServiceNow usage read yet. Run scripts/import-servicenow.py.';return;}
 const top=o.slice(0,8),rest=o.slice(8);
 if(rest.length)top.push({key:rest.length+' more '+(slBy==='skill'?'skills':'models'),sub:'',calls:d3.sum(rest,d=>d.calls),tokens:d3.sum(rest,d=>d.tokens),kwh:d3.sum(rest,d=>d.kwh),co2_kg:d3.sum(rest,d=>d.co2_kg)});
 box.setAttribute('role','img');box.setAttribute('aria-label','Estimated energy per ServiceNow '+slBy+', in kilowatt-hours');
 hbars(box,top.map(d=>({label:d.key,sub:d.sub,v:d.kwh,text:f2(d.kwh)+' kWh · '+f0(d.calls)+(d.calls===1?' call':' calls'),color:'var(--em-teal)',
  tip:[d.key,f2(d.kwh)+' kWh · '+f2(d.co2_kg)+' kg CO₂e (estimated)',f0(d.calls)+' model calls · '+f0(d.tokens)+' tokens (logged)']})),d3.max(top,d=>d.kwh));
});

// ---- Overview: live agents, grouped by the app they run in, with a Sync button ----
dash.draw('liveAgents',box=>{
 const a=rows('agents');if(!a){box.textContent=stat('agents');return;}
 const live=a.filter(x=>x.source==='Live');box.replaceChildren();
 if(!live.length){box.textContent='No live agents yet.';return;}
 const apps=[{key:'ServiceNow live',name:'ServiceNow',sub:(rows('snliveKpi')||[{}])[0].instance||'',mono:'SN'},{key:'oceanv2',name:'oceanv2',sub:'Claude agents',mono:'oc'}];
 apps.forEach(app=>{
  const grouped=x=>/^\d+ other skills$/.test(x.agent),list=live.filter(x=>x.platform===app.key&&!grouped(x)).concat(live.filter(x=>x.platform===app.key&&grouped(x)));if(!list.length)return;
  const g=mk('section','em-live-app'),h=mk('div','em-live-h'),m=mk('span','em-live-mono',app.mono),t=mk('div');
  t.append(mk('div','em-live-an',app.name),mk('div','em-live-as',[app.sub,list.length+(list.length===1?' agent':' agents')].filter(Boolean).join(' · ')));
  h.append(m,t);const grid=mk('div','em-live-grid');
  list.forEach(x=>{const c=mk('div','em-live-ag'),st=mk('div','em-live-st'),dot=mk('span','em-dot');
   dot.style.background=x.status==='Active'?'var(--em-green)':'var(--cds-chart-muted)';
   st.append(dot,x.status+(x.last_seen?' · '+dShort(parse(x.last_seen)):''));
   const nm=mk('div','em-live-nm',x.agent);nm.title=x.agent;c.append(nm,mk('div','em-live-md',x.model==='various'?'Several models':x.model),st);grid.appendChild(c);});
  g.append(h,grid);box.appendChild(g);});
});
// Sync: only the local server (scripts/serve.py) can read ServiceNow; elsewhere the button explains that.
(function(){
 const btn=document.getElementById('live-sync'),note=document.getElementById('live-synced');if(!btn)return;
 const label=btn.querySelector('span'),when=t=>{const d=new Date(t);return d.toLocaleDateString('en-GB',{day:'numeric',month:'short'})+', '+d.toLocaleTimeString('en-GB',{hour:'2-digit',minute:'2-digit'});};
 let local=false;
 const show=s=>{
  btn.disabled=!!s.running;btn.classList.toggle('busy',!!s.running);label.textContent=s.running?'Syncing…':'Sync';
  note.textContent=s.running?'Reading ServiceNow…':s.ok===false?'Last sync failed: '+s.message:s.synced_at?'Last update '+when(s.synced_at):'';
  note.classList.toggle('bad',s.ok===false);};
 const get=()=>fetch('api/sync',{cache:'no-store'}).then(r=>r.ok?r.json():null).catch(()=>null);
 get().then(s=>{if(s&&s.available){local=true;show(s);}else{btn.title='Sync runs in the local version: npm start, then open http://localhost:8080';dash.onData(()=>{const r=rows('snliveKpi');if(!local&&r&&r[0]&&r[0].last&&!note.textContent)note.textContent='Last update '+dShort(parse(r[0].last));});}});
 btn.addEventListener('click',async()=>{
  if(!local){note.textContent='Sync works in the local version (npm start)';return;}
  const r=await fetch('api/sync',{method:'POST',headers:{'X-GreenLight-Sync':'1'}}).catch(()=>null);
  if(!r||(r.status!==202&&r.status!==409)){show({ok:false,message:r?'HTTP '+r.status:'server not reachable'});return;}
  show({running:true});
  let s;do{await new Promise(f=>setTimeout(f,2000));s=await get();}while(s&&s.running);
  if(!s){show({ok:false,message:'server not reachable'});return;}
  if(s.ok){const t=Date.now();await dash.load({snlive:'data/servicenow-live.json?t='+t,snsum:'data/servicenow-summary.json?t='+t});dash.refresh();}
  show(s);
 });
})();

// ---- Regions and ESRS E1 ----
// The daily data has no region column; each agent's region is the one whose grid intensity
// matches the agent's CO₂e/kWh ratio (regions.json holds the intensities used by the model).
dash.calc('region',{title:'Energy and emissions by region',description:'kWh and CO₂e per hosting region, now and after the recommendations, with grid intensity.',inputs:['totals','eff','regions'],
 fn:(totals,eff,regions)=>{
  const tot=totals.reduce((s,t)=>s+t.kwh,0),after=new Map(eff.map(e=>[e.agent,e.after_kwh]));
  const m=new Map(regions.map(r=>[r.region,{region:r.region,g_per_kwh:r.g_per_kwh,kwh:0,co2:0,after_kwh:0,agents:[]}]));
  totals.forEach(t=>{const g=t.co2_kg/t.kwh*1000,r=regions.reduce((b,x)=>Math.abs(x.g_per_kwh-g)<Math.abs(b.g_per_kwh-g)?x:b),o=m.get(r.region);
   o.kwh+=t.kwh;o.co2+=t.co2_kg;o.after_kwh+=after.get(t.agent)??t.kwh;o.agents.push(t.agent);});
  const r1=x=>Math.round(x*10)/10;
  return [...m.values()].map(o=>({region:o.region,g_per_kwh:o.g_per_kwh,kwh:r1(o.kwh),co2_kg:r1(o.co2),after_kwh:r1(o.after_kwh),after_co2_kg:r1(o.after_kwh*o.g_per_kwh/1000),share:Math.round(o.kwh/tot*100),n_agents:o.agents.length,agents:o.agents.join(', ')})).sort((a,b)=>b.kwh-a.kwh||a.g_per_kwh-b.g_per_kwh);
 }});

// Same tokens, every energy model in data/coefficients.json: what the totals would be under each.
dash.calc('models',{title:'Energy models compared',description:'90-day energy and location-based CO₂e of the simulated agents under each coefficient set (baseline and EcoLogits), from the same tokens.',inputs:['daily','totals','coefficients'],
 fn:(daily,totals,coef)=>{
  const c=Array.isArray(coef)?coef[0]:coef,ac=c.agent_class,g=new Map(totals.map(t=>[t.agent,t.co2_kg/t.kwh]));
  return c.models.map(m=>{const out=m.basis.startsWith('output');let kwh=0,co2=0,big=0;
   daily.forEach(r=>{const cls=ac[r.agent];if(!cls)return;const k=(out?r.tokens_out:r.tokens_in+r.tokens_out)/1000*m.wh_per_1k[cls]*c.pue/1000;kwh+=k;co2+=k*(g.get(r.agent)||0);if(cls==='large')big+=k;});
   // The model in use is the one the data was built with: take its totals as they are.
   if(m.id===c.default){kwh=totals.reduce((a,t)=>a+t.kwh,0);co2=totals.reduce((a,t)=>a+t.co2_kg,0);}
   return {id:m.id,name:m.name,basis:m.basis,active:m.id===c.default,kwh,co2_kg:co2,large_pct:kwh?big/kwh*100:0,
    wh_large:m.wh_per_1k.large,wh_medium:m.wh_per_1k.medium,wh_small:m.wh_per_1k.small,source:m.source};});
 }});
dash.calc('modelsKpi',{title:'Energy model range',description:'How far the EcoLogits estimate sits from the baseline the dashboard uses.',inputs:['models'],
 fn:models=>{const b=models.find(m=>m.active)||models[0],e=models.find(m=>m.id==='ecologits')||b;
  return [{baseline_kwh:b.kwh,ecologits_kwh:e.kwh,ratio:b.kwh?e.kwh/b.kwh:0}];}});

// Market-based emissions and renewable share, from what each provider publishes (data/providers.json).
// Market-based ≈ location-based × the provider's own market/location Scope 2 ratio.
dash.calc('mix',{title:'Provider energy mix',description:'Per platform: hosting provider, renewable share, location- and market-based CO₂e for the 90 days.',inputs:['totals','providers'],
 fn:(totals,providers)=>{
  const p=new Map(providers.map(x=>[x.platform,x])),m=new Map();
  totals.forEach(t=>{const q=p.get(t.platform);const o=m.get(t.platform)||{platform:t.platform,provider:q?q.provider:'Unknown',year:q?q.year:null,renewable_pct:q?q.renewable_pct:null,market_ratio:q?q.market_ratio:null,basis:q?q.basis:'No provider data',source:q?q.source:'',kwh:0,co2_loc:0};
   o.kwh+=t.kwh;o.co2_loc+=t.co2_kg;m.set(t.platform,o);});
  return [...m.values()].map(o=>({...o,co2_mkt:o.market_ratio==null?null:o.co2_loc*o.market_ratio,renewable_kwh:o.renewable_pct==null?null:o.kwh*o.renewable_pct/100})).sort((a,b)=>b.kwh-a.kwh);
 }});

dash.calc('esrs',{title:'ESRS E1 datapoints',description:'Climate-change datapoints (ESRS E1-3 to E1-6) derived from the dashboard, with the basis of each value.',inputs:['kpi','region','totals','recs','daily','mix'],
 fn:(kpi,region,totals,recs,daily,mix)=>{
  const known=mix.filter(x=>x.co2_mkt!=null),mkt=known.reduce((s,x)=>s+x.co2_mkt,0),ren=mix.filter(x=>x.renewable_kwh!=null).reduce((s,x)=>s+x.renewable_kwh,0),full=known.length===mix.length;
  const k=kpi[0],days=new Set(daily.map(r=>r.date)).size,ann=365/days;
  const co2=region.reduce((s,r)=>s+r.co2_kg,0),co2After=region.reduce((s,r)=>s+r.after_co2_kg,0),kwhAfter=region.reduce((s,r)=>s+r.after_kwh,0);
  const calls=totals.reduce((s,t)=>s+t.calls,0),high=region.filter(r=>r.g_per_kwh>=300).reduce((s,r)=>s+r.co2_kg,0);
  const R=(ref,datapoint,value,unit,dp,basis,note)=>({ref,datapoint,value,unit,dp,basis,note});
  return [
   R('E1-5','Energy used by AI services, '+days+' days',k.total_kwh/1000,'MWh',2,'Estimated','Tokens × coefficient per model class × PUE 1.2'),
   R('E1-5','Energy, annualized run-rate',k.total_kwh/1000*ann,'MWh',1,'Estimated',days+'-day total × 365/'+days),
   R('E1-5','Share from renewable sources',full?ren/k.total_kwh*100:null,'%',0,full?'Provider reports':'Needs provider data','Renewable electricity the providers match to their use, annual basis; not hourly and not specific to this customer'),
   R('E1-6','Scope 3 Cat. 1 GHG, location-based, '+days+' days',co2/1000,'t CO₂e',2,'Estimated','kWh × grid intensity of the hosting region'),
   R('E1-6','Scope 3 Cat. 1 GHG, annualized',co2/1000*ann,'t CO₂e',2,'Estimated',days+'-day total × 365/'+days),
   R('E1-6','Scope 3 Cat. 1 GHG, market-based, '+days+' days',full?mkt/1000:null,'t CO₂e',2,full?'Provider reports':'Needs provider data','Location-based × each provider\'s market/location Scope 2 ratio (PPAs, certificates)'),
   R('E1-6','Emissions per 1,000 AI requests',co2*1000/calls*1000,'g CO₂e',1,'Estimated','Internal intensity metric; ESRS intensity per net revenue is reported at company level'),
   R('E1-6','Emissions from high-carbon grids (≥300 g/kWh)',high/co2*100,'%',0,'Estimated',region.filter(r=>r.g_per_kwh>=300&&r.kwh>0).map(r=>r.region).join(', ')||'None'),
   R('E1-3','Decarbonisation actions identified',recs.length,'actions',0,'Scenario','From the recommendations table'),
   R('E1-4','Energy reduction if all actions are applied',(1-kwhAfter/k.total_kwh)*100,'%',0,'Scenario','Planning scenario, not an adopted target'),
   R('E1-4','GHG reduction if all actions are applied',(1-co2After/co2)*100,'%',0,'Scenario','Same scenario, at today\'s grid intensities')
  ];
 }});

// ESRS E1 for the ServiceNow live usage only, annualized; kept out of the fleet datapoints above.
dash.calc('esrsLive',{title:'ESRS E1 datapoints, ServiceNow live',description:'The same E1-5 and E1-6 datapoints for the real ServiceNow usage alone, annualized from the days read.',inputs:['snlive'],
 fn:(rows)=>{
  if(!rows.length)return [];
  const days=new Set(rows.map(r=>r.date)).size,ann=365/days,s=k=>rows.reduce((a,r)=>a+r[k],0),kwh=s('kwh'),co2=s('co2_kg'),mkt=s('co2_mkt_kg'),calls=s('calls');
  const R=(ref,datapoint,value,unit,dp,basis,note)=>({ref,datapoint,value,unit,dp,basis,note});
  return [
   R('E1-5','Energy used by Now Assist, annualized',kwh/1000*ann,'MWh',3,'Estimated','Logged tokens × coefficient per model class × PUE 1.2; '+days+' days × 365/'+days),
   R('E1-6','Scope 3 Cat. 1 GHG, location-based, annualized',co2/1000*ann,'t CO₂e',3,'Estimated','Region assumed '+rows[0].region+'; the instance does not expose it'),
   R('E1-6','Scope 3 Cat. 1 GHG, market-based, annualized',mkt/1000*ann,'t CO₂e',3,'Provider reports','Location-based × each model provider\'s market/location Scope 2 ratio'),
   R('E1-6','Emissions per 1,000 AI requests',calls?co2*1000/calls*1000:null,'g CO₂e',1,'Estimated','Logged model calls on the instance')
  ];
 }});
dash.draw('esrsLiveBody',tb=>{
 tb.replaceChildren();const r=rows('esrsLive');if(!r)return;
 if(!r.length){const tr=mk('tr'),td=mk('td',null,'No ServiceNow usage read yet. Run scripts/import-servicenow.py.');td.colSpan=5;tr.appendChild(td);tb.appendChild(tr);return;}
 r.forEach(x=>{const tr=mk('tr');tr.dataset.key=enc(x.ref)+','+enc(x.datapoint);
  const dp=mk('td'),bs=mk('td');dp.append(mk('div',null,x.datapoint),mk('div','em-plat',x.note));
  bs.appendChild(mk('span','em-pill '+basisCls[x.basis],x.basis));
  tr.append(mk('td',null,x.ref),dp,mk('td','num',esrsVal(x)),mk('td',null,x.unit),bs);tb.appendChild(tr);});
});

dash.draw('regionBars',box=>{
 const r=rows('region');if(!r){box.textContent=stat('regions');return;}
 box.replaceChildren();
 box.setAttribute('role','img');box.setAttribute('aria-label','Energy per hosting region now versus after applying all recommendations');
 const max=d3.max(r,d=>d.kwh)||1;
 hbars(box,r.map(d=>({label:d.region,sub:d.g_per_kwh+' g CO₂e/kWh',thin:true,
  tip:d.kwh?[d.region,fq(d.kwh)+' kWh · '+fq(d.co2_kg)+' kg CO₂e · '+d.share+'%','Optimized '+fq(d.after_kwh)+' kWh · '+fq(d.after_co2_kg)+' kg CO₂e',d.n_agents+(d.n_agents===1?' agent: ':' agents: ')+d.agents]:[d.region,'No agents hosted here today',d.g_per_kwh+' g CO₂e/kWh: the cleanest grid for shifting batch work'],
  bars:d.kwh?[{v:d.kwh,text:fq(d.kwh)+' kWh · '+fq(d.co2_kg)+' kg CO₂e',color:'var(--cds-chart-muted)'},{v:d.after_kwh,text:fq(d.after_kwh)+' kWh · '+fq(d.after_co2_kg)+' kg CO₂e',color:'var(--em-green)'}]:[{v:0,text:'No agents today',color:'var(--cds-chart-muted)'}]})),max);
 const lg=mk('div','em-leg'),a=mk('span');a.append(mk('span','em-dot'),'Now');a.firstChild.style.background='var(--cds-chart-muted)';const b=mk('span');b.append(mk('span','em-dot'),'Optimized');b.firstChild.style.background='var(--em-green)';lg.append(a,b);box.appendChild(lg);
});

// Report: provider energy mix and energy models
const srcLink=(url,txt)=>{if(!/^https:\/\//.test(url||''))return mk('span',null,txt);const a=mk('a','em-src',txt);a.href=url;a.target='_blank';a.rel='noopener';return a;};
dash.draw('mixBody',tb=>{
 tb.replaceChildren();const r=rows('mix');if(!r)return;
 r.forEach(x=>{const tr=mk('tr');tr.dataset.key=enc(x.platform);
  const pl=mk('td'),note=mk('div','em-plat');note.append(srcLink(x.source,x.provider+(x.year?' · '+x.year:'')));pl.append(mk('div',null,x.platform),note,mk('div','em-plat',x.basis));
  tr.append(pl,mk('td','num',fq(x.kwh)),mk('td','num',x.renewable_pct==null?'—':f0(x.renewable_pct)+'%'),mk('td','num',fq(x.co2_loc)+' kg'),mk('td','num',x.co2_mkt==null?'—':(x.co2_mkt?fq(x.co2_mkt):'0')+' kg'));tb.appendChild(tr);});
});
const MK=(name,field,fmt)=>dash.draw(name,el=>{const r=rows('modelsKpi');el.textContent=r?fmt(r[0][field]):stat('daily');});
MK('mdl_eco','ecologits_kwh',fq);MK('mdl_ratio','ratio',f1);
dash.draw('modelsBody',tb=>{
 tb.replaceChildren();const r=rows('models');if(!r)return;
 r.forEach(x=>{const tr=mk('tr');tr.dataset.key=enc(x.id);const n=mk('td');n.append(mk('div',null,x.name+(x.active?' · in use':'')),mk('div','em-plat','Wh per 1,000 '+x.basis+'. '+x.source));
  tr.append(n,mk('td','num',f3(x.wh_large)),mk('td','num',f3(x.wh_medium)),mk('td','num',f3(x.wh_small)));tb.appendChild(tr);});
});

dash.draw('anomMonth',el=>{
 const r=rows('anomMonth');el.replaceChildren();if(!r)return;const m=r[0],end=new Date(m.data_end+'T00:00:00');
 const endTxt=end.toLocaleDateString('en-US',{month:'short',day:'numeric'});
 el.className='em-month '+(m.anomalies?'bad':m.days_checked?'ok':'wait');
 el.append(mk('span','em-month-dot'),mk('b',null,m.month));
 el.append(document.createTextNode(m.anomalies?' · '+m.anomalies+' anomal'+(m.anomalies===1?'y':'ies')+' so far':m.days_checked?' · no anomalies in the '+m.days_checked+' day'+(m.days_checked===1?'':'s')+' checked':' · not checked yet. The data ends '+endTxt+' and moves forward every week.'));
});
const esrsVal=x=>x.value==null?'—':d3.format(',.'+x.dp+'f')(x.value);
const basisCls={'Estimated':'p-est','Scenario':'p-scn','Provider reports':'p-prov','Needs provider data':'p-gap'};
dash.draw('esrsBody',tb=>{
 tb.replaceChildren();const r=rows('esrs');if(!r)return;
 r.forEach(x=>{const tr=mk('tr');tr.dataset.key=enc(x.ref)+','+enc(x.datapoint);
  const dp=mk('td'),bs=mk('td');dp.append(mk('div',null,x.datapoint),mk('div','em-plat',x.note));
  bs.appendChild(mk('span','em-pill '+basisCls[x.basis],x.basis));
  tr.append(mk('td',null,x.ref),dp,mk('td','num',esrsVal(x)),mk('td',null,x.unit),bs);tb.appendChild(tr);});
});

const esrsCsv=()=>{
 const r=rows('esrs');if(!r)return null;
 const q=s=>'"'+String(s).replace(/"/g,'""')+'"';
 const lines=[['ESRS','Datapoint','Value','Unit','Basis','Note'].map(q).join(',')].concat(r.map(x=>[x.ref,x.datapoint,x.value==null?'':x.value.toFixed(x.dp),x.unit,x.basis,x.note].map(q).join(',')));
 lines.push('',q('Simulated data. Estimates for a planning scenario, not measured or assured values.'));
 return lines.join('\r\n');
};
// Download CSV. In a published Claude artifact the page cannot download directly: it asks the viewer
// through the artifact's downloads capability, and the button shows only once that is available.
const csvBtn=document.getElementById('esrs-csv'),copyBtn=document.getElementById('esrs-copy');
const framed=(()=>{try{return window.self!==window.top;}catch(e){return true;}})();
let esrsDl=null;
if(csvBtn&&framed){csvBtn.hidden=true;
 if(window.claude&&typeof window.claude.use==='function')window.claude.use('downloads').then(d=>{if(d&&typeof d.save==='function'){esrsDl=d;csvBtn.hidden=false;}}).catch(()=>{});}
if(csvBtn)csvBtn.addEventListener('click',()=>{
 const csv=esrsCsv();if(csv==null)return;
 if(framed){if(!esrsDl)return;const label=csvBtn.querySelector('span'),orig=label?label.textContent:'';
  esrsDl.save({filename:'greenlight-dimmer-esrs-e1.csv',data:'\ufeff'+csv}).catch(e=>{const c=e&&e.code;
   if(c==='declined'||c==='rate_limited')return;if(label)label.textContent=c==='host_unavailable'?'Open in a browser to save':'Not available here';
   setTimeout(()=>{if(label)label.textContent=orig;csvBtn.hidden=true;},2500);});return;}
 const url=URL.createObjectURL(new Blob(['﻿'+csv],{type:'text/csv;charset=utf-8'})),a=document.createElement('a');
 a.href=url;a.download='greenlight-dimmer-esrs-e1.csv';document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
});
if(copyBtn)copyBtn.addEventListener('click',()=>{
 const csv=esrsCsv();if(csv==null)return;
 const label=copyBtn.querySelector('span'),done=t=>{label.textContent=t;setTimeout(()=>{label.textContent='Copy CSV';},1800);};
 const fallback=()=>{const ta=document.createElement('textarea');ta.value=csv;ta.style.position='fixed';ta.style.opacity='0';document.body.appendChild(ta);ta.select();let ok=false;try{ok=document.execCommand('copy');}catch(e){}ta.remove();done(ok?'Copied':'Copy failed');};
 if(navigator.clipboard&&navigator.clipboard.writeText)navigator.clipboard.writeText(csv).then(()=>done('Copied'),fallback);else fallback();
});

dash.draw('anomBody',tb=>{
 tb.replaceChildren();const r=rows('anom');if(!r)return;
 if(!r.length){const tr=mk('tr'),td=mk('td',null,'No anomalies detected.');td.colSpan=5;tr.appendChild(td);tb.appendChild(tr);return;}
 r.forEach(x=>{const tr=mk('tr');tr.dataset.key=enc(x.agent)+','+enc(x.date);const dt=parse(x.date),rt=mk('td','num');rt.appendChild(mk('span','em-pill p-x',f1(x.ratio)));
  tr.append(mk('td',null,x.agent),mk('td',null,dt?dLong(dt):x.date),mk('td','num',fq(x.kwh)),mk('td','num',fq(x.baseline)),rt);tb.appendChild(tr);});
});

dash.draw('recsBody',tb=>{
 tb.replaceChildren();const r=rows('recs');if(!r)return;
 const max=d3.max(r,x=>x.kwh_saved)||1;
 r.forEach(x=>{const tr=mk('tr');tr.dataset.key=enc(x.agent)+','+enc(x.action);
  const w=Math.round(x.kwh_saved/max*100),n=mk('td','num',fq(x.kwh_saved));
  n.style.background='linear-gradient(90deg,color-mix(in srgb,'+col(0)+' 28%,transparent) '+w+'%,transparent '+w+'%)';
  const ac=mk('td'),box=mk('div','em-act');box.append(icon(actIcon(x.action)),x.action);ac.appendChild(box);
  const ef=mk('td'),cf=mk('td');ef.appendChild(mk('span','em-pill p-'+x.effort,x.effort));cf.appendChild(mk('span','em-pill p-'+x.confidence,x.confidence));
  tr.append(mk('td',null,x.agent),ac,n,ef,cf);tb.appendChild(tr);});
});
// Shared with src/assets.js, which is loaded next.
// ---- Our own footprint: the energy this dashboard's own AI use costs ----
// Counted in the page only, for this visit; nothing is stored or sent. Tokens are estimated from text
// length (about 3.5 characters per token) and priced with the baseline large-model coefficient × PUE.
const ownUse={calls:0,ask:0,suggest:0,tokens:0};
const ownWh=t=>{const c=rows('coefficients'),m=c&&c[0]&&c[0].models?c[0].models.find(x=>x.id==='baseline'):null;
 return t/1000*((m&&m.wh_per_1k.large)||0.16)*((c&&c[0]&&c[0].pue)||1.2);};
window.glFootprint={
 add:(kind,inChars,outChars)=>{ownUse.calls++;ownUse[kind]=(ownUse[kind]||0)+1;ownUse.tokens+=Math.round((inChars+outChars)/3.5);dash.draw('ownFootprint');},
 estimate:chars=>ownWh(chars/3.5)
};
dash.draw('ownFootprint',box=>{
 const per=(fn,out)=>{try{const n=fn&&fn();return n?ownWh((n+out)/3.5):null;}catch(e){return null;}};
 const q=per(window.glAskSize,1500),sg=per(window.glSuggestSize,1200),wh=ownWh(ownUse.tokens);
 const fmt=v=>v==null?'—':v===0?'0':v<1?f2(v):v<10?f1(v):f0(v);
 box.replaceChildren();
 const t=(label,val,unit,sub)=>{const d=mk('div','em-tile');d.append(mk('div','em-tl',label));const kv=mk('div','em-kv');kv.append(mk('span',null,val));if(unit)kv.append(mk('small',null,unit));d.append(kv,mk('div','em-ks',sub));return d;};
 const g=mk('div','em-sn em-own');
 g.append(t('Sync','0',' AI tokens','Reads counts from ServiceNow; no model runs'),
  t('This visit',fmt(wh),' Wh',ownUse.calls?f0(ownUse.calls)+' Claude call'+(ownUse.calls>1?'s':'')+' · counted in this page only':'No Claude calls yet · counted in this page only'),
  t('Ask the data','≈ '+fmt(q),' Wh','per question, mostly the dashboard data sent with it'),
  t('How to improve','≈ '+fmt(sg),' Wh','per suggestion; kept for the visit, so asking again is free'));
 const rec=mk('ul','em-own-rec');
 ['Read the cards first: the figures there cost nothing to show.','Ask one precise question rather than several broad ones; each question sends the data again.','Use Regenerate only when a suggestion misses the point.','Sync when you need fresh data, not by habit: it is cheap, but it still loads ServiceNow.']
  .forEach(x=>rec.appendChild(mk('li',null,x)));
 box.append(g,mk('div','em-own-h','How to keep it low'),rec);
});

window.glHelpers={rows,mk,hbars,mkTip,f0,f1,f2,fq,stat,enc,fmtEnergy};
})();
