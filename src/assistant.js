// "Ask the data" assistant: a chat panel that answers questions about the dashboard's
// numbers, where they come from, how they are calculated, and ESRS E1.
// It runs through the `sample` capability of a published Claude artifact (the viewer's own
// Claude account). Served locally (npm start) there is no `window.claude`, so the panel says so.
(function(){
const $=id=>document.getElementById(id);
const panel=$('ai-panel'),fab=$('ai-fab'),log=$('ai-log'),form=$('ai-form'),box=$('ai-input'),send=$('ai-send'),stop=$('ai-stop'),note=$('ai-note'),chips=$('ai-chips');
if(!panel)return;

const ESRS_NOTES=`ESRS E1 (Climate change), background knowledge:
- ESRS are the European Sustainability Reporting Standards under the CSRD. E1 covers climate change. Its disclosure requirements: E1-1 transition plan for climate change mitigation; E1-2 policies; E1-3 actions and resources; E1-4 targets; E1-5 energy consumption and mix; E1-6 gross Scope 1, 2, 3 and total GHG emissions; E1-7 GHG removals and carbon credits; E1-8 internal carbon pricing; E1-9 anticipated financial effects of material physical and transition risks and climate-related opportunities.
- E1-5 asks for total energy consumption from own operations (MWh), split by fossil, nuclear and renewable sources; high-climate-impact sectors also report energy intensity per net revenue.
- E1-6 asks for gross Scope 1, Scope 2 (location-based AND market-based) and significant Scope 3 categories, total GHG emissions, and GHG intensity per net revenue. It follows the GHG Protocol.
- Location-based uses the average grid emission factor where the electricity is consumed; market-based uses contractual instruments (PPAs, guarantees of origin, supplier-specific factors).
- Cloud and SaaS AI services that a company buys run in the provider's data centres, so for the buyer they are usually Scope 3 category 1 (purchased goods and services), not Scope 2. For the provider the same electricity is its own Scope 2.
- E1-4 targets should be measurable, time-bound, and preferably science-based; a modelled scenario is not a target until the company adopts it.
- E1 is subject to double materiality: a company reports it if climate change is material for it. ESRS were simplified by the EU "Omnibus" package from 2025 onwards (fewer datapoints, later dates for some companies); the exact current scope and dates depend on the latest delegated act, so say so when timing or thresholds matter.`;

const RULES=`You are the assistant inside "GreenLight Dimmer", a dashboard that estimates the energy (kWh) and CO2e of a company's AI agents, flags anomalies, ranks savings and maps the numbers to ESRS E1. Answer questions about this dashboard's data: what a number means, where it comes from, how it is calculated, and how it relates to ESRS E1.

Rules:
- Use only the DASHBOARD DATA below and the ESRS notes. Never invent figures. If the data does not answer the question, say so plainly.
- Always say which kind of figure you are quoting: "Simulated" (the 7-agent fleet: ServiceNow KB AI, ServiceNow LEAP, ServiceNow Duplicate Incidents, Claude, GPT, Copilot; 90 days, fixed seed), "Live, measured" (oceanv2 calls, tokens, cost and run status read from its database; ServiceNow live calls and tokens read from the ven07815 Generative AI logs), or "Estimated" (all energy and CO2e: they are calculated, never metered). Never present simulated or estimated numbers as measurements.
- When asked how something is calculated, give the formula with the actual numbers plugged in, and name the dashboard section where the figure appears.
- Reply in the language of the user's last message (Romanian if they write Romanian). Be concise: short paragraphs or a few bullets. Use plain text with "-" bullets and **bold** only; no tables, no headings.
- You are not a lawyer or an auditor. For filing decisions, say the figures need validation with real data and an assurance provider.

${ESRS_NOTES}`;

const r1=x=>Math.round(x*10)/10;
// The ESG tables are long: send the ten biggest of each with the fields that matter, and say how many
// there are. This roughly halves what every question sends to Claude (and its energy).
const ASSET_KEYS=['skill','type','model','calls','kwh','wh_per_call','waste_pct','failed_pct','acceptance_pct','feedback_given','e','s','g','status'];
const AGENT_KEYS=['agent','type','runs','runs_prev','terminated_pct','failed_steps_pct','steps','llm_tokens_avg','other_versions','e','g','status'];
const top=(r,keys)=>r?{total:r.length,acting:r.filter(x=>x.status==='Act').length,
 note:'The ten largest only. The rest are in the AI assets · ESG table on the Agents page.',
 rows:r.slice(0,10).map(x=>Object.fromEntries(keys.map(k=>[k,x[k]])))}:null;
function context(){
 const get=id=>{const s=dash.data(id);return s.status==='ok'?s.data:null;};
 const daily=get('daily')||[];
 // Monthly kWh per agent keeps the prompt small while still answering trend questions.
 const monthly={};daily.forEach(r=>{const k=r.agent+'|'+r.date.slice(0,7);monthly[k]=(monthly[k]||0)+r.kwh;});
 const months=Object.entries(monthly).map(([k,v])=>{const [agent,month]=k.split('|');return {agent,month,kwh:r1(v)};});
 const method=[...document.querySelectorAll('#em-method p, .sim-method p')].map(p=>p.textContent.trim()).join('\n');
 const data={
  key_indicators:get('kpi'),platforms:get('platform'),servicenow_footprint:get('sn'),
  per_agent_efficiency_and_savings:get('eff'),savings_by_action:get('bytype'),recommendations:get('recs'),
  anomalies:get('anom'),regions:get('region'),regions_grid_intensity:get('regions'),esrs_e1_table:get('esrs'),provider_energy_mix:get('mix'),energy_models_compared:get('models'),
  all_agents:get('agents'),oceanv2_totals:get('oceanKpi'),oceanv2_per_agent:get('ocean'),servicenow_live_totals:get('snliveKpi'),servicenow_live_by_model:get('snliveBy'),servicenow_quality:get('snq'),servicenow_assets_esg:top(get('assets'),ASSET_KEYS),servicenow_agents_esg:top(get('agentAssets'),AGENT_KEYS),
  simulated_monthly_kwh_per_agent:months,
  import_csv_tab:window.glImportState?window.glImportState():null,
  simulator_tab_current_scenario:{note:'What-if set in the Simulator tab; does not change the dashboard data',totals:get('simKpi'),per_agent:get('simAgents')},servicenow_volumes:get('scale'),
  simulated_period:daily.length?{from:daily[0].date,to:daily[daily.length-1].date,days:new Set(daily.map(r=>r.date)).size}:null
 };
 return `${RULES}\n\nMETHODOLOGY (as shown on the page):\n${method}\n\nPLANNING SCENARIO (deck, not in the data files): €130k to build, €12k a month to run, €10k per new agent, break-even in month 12, +€548k net after 3 years with 12 more agents, assuming 5x the simulated volume. A scenario, not a quote.\n\nDASHBOARD DATA (JSON):\n${JSON.stringify(data)}`;
}

// Minimal safe renderer: "-" bullets and **bold**, all text via textContent.
function render(el,text){
 el.replaceChildren();let list=null;
 const inline=(parent,s)=>{s.split(/(\*\*[^*]+\*\*)/g).forEach(part=>{if(!part)return;if(/^\*\*[^*]+\*\*$/.test(part)){const b=document.createElement('b');b.textContent=part.slice(2,-2);parent.appendChild(b);}else parent.appendChild(document.createTextNode(part));});};
 text.split('\n').forEach(line=>{
  const m=line.match(/^\s*[-•*]\s+(.*)$/);
  if(m){if(!list){list=document.createElement('ul');el.appendChild(list);}const li=document.createElement('li');inline(li,m[1]);list.appendChild(li);return;}
  list=null;if(!line.trim())return;const p=document.createElement('p');inline(p,line);el.appendChild(p);
 });
}
function bubble(role,text){
 const b=document.createElement('div');b.className='ai-msg ai-'+role;
 if(role==='user')b.textContent=text;else render(b,text);
 log.appendChild(b);log.scrollTop=log.scrollHeight;return b;
}

const turns=[];let sample=null,ctl=null,busy=false,closedFor=null;
const setBusy=v=>{busy=v;send.hidden=v;stop.hidden=!v;box.disabled=v||!!closedFor;send.disabled=!!closedFor;chips.querySelectorAll('button').forEach(b=>{b.disabled=v||!!closedFor;});};
const disable=msg=>{closedFor=msg;note.textContent=msg;note.hidden=false;setBusy(false);};
const COPY={
 rate_limited:'Too many questions at once, or your Claude usage limit is reached. Try again in a little while.',
 session_expired:'Your Claude session expired. Sign in again, then ask.',
 refused:'Claude declined that question. Try asking it another way.',
 empty_completion:'No answer came back. Try a shorter or more specific question.',
 prompt_too_large:'The question plus the dashboard data is too long. Try a shorter question.'
};

async function ask(q){
 q=q.trim();if(!q||busy||closedFor)return;
 if(!sample){disable('The assistant works in the published page, where it uses your Claude account. It is not available when the dashboard runs locally.');return;}
 bubble('user',q);turns.push({role:'user',content:q});
 while(turns.length>12)turns.splice(0,2); // keep the last 6 exchanges
 const out=bubble('assistant','');out.classList.add('ai-wait');out.textContent='Thinking…';
 ctl=new AbortController();setBusy(true);
 try{
  const ctx=context(),sent=ctx.length+turns.reduce((a,t)=>a+t.content.length,0);
  const {text,truncated}=await sample([{role:'user',content:ctx},...turns],{cache:false,signal:ctl.signal,onText:({text})=>{out.classList.remove('ai-wait');render(out,text);log.scrollTop=log.scrollHeight;}});
  out.classList.remove('ai-wait');render(out,text+(truncated?'\n(Answer cut short. Ask for less at a time.)':''));
  turns.push({role:'assistant',content:text});
  if(window.glFootprint)window.glFootprint.add('ask',sent,text.length);
 }catch(e){
  out.classList.remove('ai-wait');
  const code=e&&e.code;
  if(code==='refused'||!e||!e.text)out.textContent='';else render(out,e.text);
  if(['not_granted','sampling_disabled','not_declared','capability_disabled','capability_removed'].includes(code)){
   disable('The assistant is turned off for this page. Allow Claude for this artifact to use it.');
  }else if(code!=='cancelled'){
   const m=document.createElement('div');m.className='ai-err';m.textContent=COPY[code]||'Something went wrong. Try again.';out.appendChild(m);
  }
  if(e&&e.text)turns.push({role:'assistant',content:e.text});else turns.pop();
  if(!out.textContent.trim())out.remove();
 }finally{ctl=null;if(!closedFor)setBusy(false);box.focus();}
}

form.addEventListener('submit',e=>{e.preventDefault();const q=box.value;box.value='';ask(q);});
box.addEventListener('keydown',e=>{if(e.key==='Enter'&&!e.shiftKey){e.preventDefault();form.requestSubmit();}});
stop.addEventListener('click',()=>ctl&&ctl.abort());
chips.querySelectorAll('button').forEach(b=>b.addEventListener('click',()=>ask(b.textContent)));
const open=v=>{panel.hidden=!v;fab.setAttribute('aria-expanded',String(v));if(v)box.focus();};
fab.addEventListener('click',()=>open(panel.hidden));
$('ai-close').addEventListener('click',()=>{open(false);fab.focus();});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!panel.hidden){open(false);fab.focus();}});
// "Ask about this" buttons on the cards: open the panel and send that card's question.
window.glAskSize=()=>context().length;
window.glAsk=q=>{open(true);if(closedFor){box.value=q;return;}if(!busy)ask(q);};

(async()=>{
 if(!window.claude||typeof window.claude.use!=='function'){disable('The assistant works in the published page, where it uses your Claude account. It is not available when the dashboard runs locally.');return;}
 try{sample=await window.claude.use('sample');}catch(e){sample=null;}
 if(!sample)disable('The assistant is not available in this view.');
})();
})();
