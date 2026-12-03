// Tabs: Dashboard, Simulator, Import CSV. Charts in a hidden panel have no width, so switching redraws.
(function(){
const btns=[...document.querySelectorAll('.em-tabs [role="tab"]')];
const hash={'tabbtn-agents':'#agents','tabbtn-savings':'#savings','tabbtn-report':'#report','tabbtn-sim':'#simulator','tabbtn-imp':'#import'};
function select(btn,focus){
 btns.forEach(b=>{const on=b===btn;b.setAttribute('aria-selected',on);b.tabIndex=on?0:-1;document.getElementById(b.getAttribute('aria-controls')).hidden=!on;});
 if(focus)btn.focus();
 try{history.replaceState(null,'',hash[btn.id]||location.pathname+location.search);}catch(e){}
 dash.refresh();
}
btns.forEach((b,i)=>{
 b.addEventListener('click',()=>{select(b);window.scrollTo({top:0,behavior:'smooth'});});
 b.addEventListener('keydown',e=>{const d=e.key==='ArrowRight'||e.key==='ArrowDown'?1:e.key==='ArrowLeft'||e.key==='ArrowUp'?-1:0;if(d){e.preventDefault();select(btns[(i+d+btns.length)%btns.length],true);}});
});
window.glSelectTab=id=>{const b=document.getElementById(id);if(b)select(b);};
// Rail actions: assistant, methodology, light/dark theme
const ai=document.getElementById('rail-ai'),help=document.getElementById('rail-help'),theme=document.getElementById('rail-theme');
if(ai)ai.addEventListener('click',()=>{const f=document.getElementById('ai-fab');if(f)f.click();});
if(help)help.addEventListener('click',()=>{select(document.getElementById('tabbtn-report'));const m=document.getElementById('em-method');if(m){m.open=true;m.scrollIntoView({behavior:'smooth',block:'start'});}});
if(theme){
 const root=document.documentElement,mq=matchMedia('(prefers-color-scheme: light)');
 const isLight=()=>root.dataset.theme?root.dataset.theme==='light':mq.matches;
 const paint=()=>{const l=isLight();document.getElementById('rail-theme-ic').setAttribute('href',l?'#i-moon':'#i-sun');
  document.getElementById('rail-theme-label').textContent=l?'Dark mode':'Light mode';theme.setAttribute('aria-label',l?'Switch to dark mode':'Switch to light mode');};
 try{const saved=localStorage.getItem('gl-theme');if(saved)root.dataset.theme=saved;}catch(e){}
 theme.addEventListener('click',()=>{root.dataset.theme=isLight()?'dark':'light';try{localStorage.setItem('gl-theme',root.dataset.theme);}catch(e){}paint();dash.refresh();});
 mq.addEventListener('change',paint);paint();
}
const plan=document.getElementById('see-plan');
if(plan)plan.addEventListener('click',()=>{select(document.getElementById('tabbtn-savings'));window.scrollTo({top:0,behavior:'smooth'});});
// "Ask about this": one small button per card that sends the card's question to the assistant.
const askBtn=(q,label)=>{const b=document.createElement('button');b.type='button';b.className='em-ask';b.setAttribute('aria-label','Ask about '+label);b.title='Ask about this';
 b.innerHTML='<svg class="ic" aria-hidden="true"><use href="#i-spark"/></svg>';
 b.addEventListener('click',()=>{if(window.glAsk)window.glAsk(q);});return b;};
document.querySelectorAll('.em-card .em-ch').forEach(ch=>{
 const h=ch.querySelector('h2');if(!h)return;const name=h.textContent.trim(),sub=(ch.querySelector('p')||{}).textContent||'';
 const b=askBtn('Explain the "'+name+'" card'+(sub?' ('+sub.trim()+')':'')+': what it shows, where the data comes from and how it is calculated. Keep it short.',name);
 const ctl=ch.querySelector('.em-ctl');if(ctl)ctl.appendChild(b);else{b.classList.add('em-ask-end');ch.appendChild(b);}
});
const hero=document.getElementById('em-hero');
if(hero){const b=askBtn('Explain the Overview headline, the 90-day total, the equivalents and the 72% that can be saved: where each number comes from and how it is calculated. Keep it short.','the overview');b.classList.add('em-ask-hero');hero.appendChild(b);}

// Presentation mode: Overview → Agents → Savings → Report, one section per step.
const SLIDES=['tabbtn-dash','tabbtn-agents','tabbtn-savings','tabbtn-report'].map(id=>document.getElementById(id)).filter(Boolean);
const bar=document.getElementById('present-bar'),presentBtn=document.getElementById('rail-present');
let slide=0,presenting=false,ownFs=false;
function go(i){
 slide=Math.max(0,Math.min(SLIDES.length-1,i));select(SLIDES[slide]);window.scrollTo({top:0,behavior:'smooth'});
 document.getElementById('pb-step').textContent=(slide+1)+' / '+SLIDES.length;
 document.getElementById('pb-name').textContent=SLIDES[slide].querySelector('.em-rail-label').textContent;
 document.getElementById('pb-prev').disabled=slide===0;document.getElementById('pb-next').disabled=slide===SLIDES.length-1;
}
function present(on){
 presenting=on;document.body.classList.toggle('em-presenting',on);bar.hidden=!on;
 if(on){const cur=SLIDES.findIndex(b=>b.getAttribute('aria-selected')==='true');go(cur<0?0:cur);
  const el=document.documentElement;if(el.requestFullscreen&&!document.fullscreenElement){el.requestFullscreen().then(()=>{ownFs=true;}).catch(()=>{});}
  document.getElementById('pb-next').focus();}
 else{if(ownFs&&document.fullscreenElement&&document.exitFullscreen)document.exitFullscreen().catch(()=>{});ownFs=false;if(presentBtn)presentBtn.focus();dash.refresh();}
}
if(presentBtn&&bar){
 presentBtn.addEventListener('click',()=>present(true));
 document.getElementById('pb-prev').addEventListener('click',()=>go(slide-1));
 document.getElementById('pb-next').addEventListener('click',()=>go(slide+1));
 document.getElementById('pb-exit').addEventListener('click',()=>present(false));
 document.addEventListener('keydown',e=>{
  if(!presenting||(e.target.closest&&e.target.closest('input,textarea,select,.ai-panel')))return;
  if(e.key==='ArrowRight'||e.key==='PageDown'){e.preventDefault();go(slide+1);}
  else if(e.key==='ArrowLeft'||e.key==='PageUp'){e.preventDefault();go(slide-1);}
  else if(e.key==='Escape'){present(false);}
 });
 document.addEventListener('fullscreenchange',()=>{if(!document.fullscreenElement&&ownFs&&presenting){ownFs=false;present(false);}});
}
// Loading skeleton: drop it once the first draws have run (or after 8 s, so it never sticks).
const root=document.getElementById('em-root');
const loaded=()=>{if(root){root.classList.remove('em-loading');root.removeAttribute('aria-busy');}};
let firstCall=true;dash.onData(()=>{if(firstCall){firstCall=false;return;}loaded();}); // runs after each full redraw
setTimeout(loaded,8000);
const start=btns.find(b=>hash[b.id]===location.hash);if(start)select(start);
})();
