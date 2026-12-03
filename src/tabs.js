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
const start=btns.find(b=>hash[b.id]===location.hash);if(start)select(start);
})();
