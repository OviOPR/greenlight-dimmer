// Minimal local stand-in for the `dash` API of Claude dashboards.
// Datasets are JSON files; calcs are derived lazily; draws re-run on resize.
(function(){
  const raw={}, calcs={}, cache={}, draws=new Map(), listeners=[];
  const status={};
  function data(id){
    if(id in raw) return {status:status[id]||'loading',data:raw[id]||[],message:null,refreshing:false,truncated:false,meta:null,
                          get columns(){return raw[id]&&raw[id][0]?Object.keys(raw[id][0]):[];}};
    if(id in calcs){
      if(!(id in cache)){
        const c=calcs[id], ins=c.inputs.map(data);
        const bad=ins.find(s=>s.status!=='ok');
        if(bad) return {status:bad.status,data:null};
        try{cache[id]=c.fn(...ins.map(s=>s.data));}catch(e){console.error('calc '+id,e);return {status:'error',data:null,message:String(e)};}
      }
      return {status:'ok',data:cache[id]};
    }
    return {status:'missing',data:[]};
  }
  function redraw(name){
    const run=(n,fn)=>document.querySelectorAll('[data-draw="'+n+'"]').forEach(el=>{try{fn(el);}catch(e){console.error('draw '+n,e);}});
    if(name) run(name,draws.get(name)); else draws.forEach((fn,n)=>run(n,fn));
    listeners.forEach(f=>f());
  }
  const palette=['#0A84FF','#30D158','#FF9F0A','#BF5AF2','#FF375F','#40C8E0','#FFD60A','#64D2FF'];
  window.dash={
    colors:palette,
    async load(map){
      await Promise.all(Object.entries(map).map(async([id,url])=>{
        try{const r=await fetch(url);raw[id]=await r.json();status[id]='ok';}
        catch(e){raw[id]=[];status[id]='error';console.error('load '+id,e);}
      }));
    },
    // Simulated data: move every date by the same number of days so the period ends today
    // (local time). Totals do not change. window.glDates keeps the shift for the other tabs.
    rollToToday(id){
      const rows=raw[id];if(!rows||!rows.length)return;
      const ms=d=>Date.UTC(+d.slice(0,4),+d.slice(5,7)-1,+d.slice(8,10)),iso=t=>new Date(t).toISOString().slice(0,10);
      const ds=rows.map(r=>r.date).sort(),from=ds[0],to=ds[ds.length-1],n=new Date();
      // Whole weeks only, so weekdays stay weekdays (weekend patterns and anomalies depend on it):
      // the period ends today or up to 6 days before.
      const days=Math.floor(Math.round((Date.UTC(n.getFullYear(),n.getMonth(),n.getDate())-ms(to))/864e5)/7)*7;
      const shift=d=>iso(ms(d)+days*864e5);
      window.glDates={days,from,to,shift,inRange:d=>d>=from&&d<=to};
      if(days)rows.forEach(r=>{r.date=shift(r.date);});
    },
    data, calc(id,def){calcs[id]=def;},
    // Replace a dataset in memory (used by the Import CSV tab); nothing is written to disk.
    set(id,rows){raw[id]=rows;status[id]='ok';this.refresh();},
    loader(){}, params(){return {};}, setParams(){}, resetParams(){}, setLink(){},
    refresh(){Object.keys(cache).forEach(k=>delete cache[k]);redraw();},
    draw(name,fn){ if(fn){draws.set(name,fn);queue();} else redraw(name); },
    onData(fn){listeners.push(fn);fn();}
  };
  let pending=false;
  function queue(){if(pending)return;pending=true;requestAnimationFrame(()=>{pending=false;redraw();});}
  let w=innerWidth;addEventListener('resize',()=>{if(innerWidth!==w){w=innerWidth;queue();}});
})();
