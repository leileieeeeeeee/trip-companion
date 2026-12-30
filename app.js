/* Public shared itinerary. Private trips are never requested or cached here. */
(() => {
  'use strict';
  const plan = window.TRIP_PLAN;
  const $ = q => document.querySelector(q);
  const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  if (!plan) { $('#syncStatus').textContent = '行程文件暂未加载，请刷新页面。'; return; }
  const seedEvents = plan.days.flatMap(d => d.events);
  const metaById = new Map(seedEvents.map((e,i) => [e.id, {...e, order:i}]));
  const state = {events:seedEvents.map(e=>({...e})), stays:plan.days.map(d=>({...d.stay,stay_date:d.date})), view:'overview', syncing:false, revision:0, cloudLoaded:false};
  const requestTimeout = 7000;
  const safeUrl = v => { try { const u = new URL(v); return /^https?:$/.test(u.protocol) ? u.href : ''; } catch { return ''; } };
  const mapUrl = q => safeUrl(q) || 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(q || '');
  const ext = (url,label,classes='') => '<a target="_blank" rel="noopener noreferrer" class="'+classes+'" href="'+esc(safeUrl(url)||'#')+'">'+esc(label)+'</a>';
  const shortDate = d => Number(d.slice(5,7))+'/'+Number(d.slice(8,10));
  const weekday = d => new Intl.DateTimeFormat('zh-CN',{weekday:'short',timeZone:'UTC'}).format(new Date(d+'T12:00:00Z'));
  const dayByDate = d => plan.days.find(x => x.date === d);
  const clock = e => e.event_time ? String(e.event_time).slice(0,5) : '';
  const eventsFor = d => state.events.filter(e=>e.event_date===d).sort((a,b) => {
    return String(a.event_time || '99:99').localeCompare(String(b.event_time || '99:99')) ||
      (metaById.get(a.id)?.order ?? 9999) - (metaById.get(b.id)?.order ?? 9999);
  });
  const stayFor = d => state.stays.find(s=>s.stay_date===d.date) || d.stay;
  const stayName = (d,s=stayFor(d)) => s.no_stay ? '还车后返程，不安排住宿' : (s.hotel_name || d.stay.area || '住宿待确认');
  function routeUrl(day) {
    const r = day.route;
    if(!r?.destination) return '';
    const u = new URL('https://www.google.com/maps/dir/');
    u.searchParams.set('api','1');u.searchParams.set('travelmode','driving');
    if(r.origin)u.searchParams.set('origin',r.origin);
    u.searchParams.set('destination',r.destination);
    if(r.waypoints?.length)u.searchParams.set('waypoints',r.waypoints.slice(0,3).join('|'));
    return u.href;
  }
  function toast(message) {
    $('#toast').textContent=message;$('#toast').classList.add('show');
    clearTimeout(toast.timer);toast.timer=setTimeout(()=>$('#toast').classList.remove('show'),3200);
  }
  function parseView() {
    const h=location.hash.slice(1);
    if(['overview','plans','stays'].includes(h)) return h;
    if(h.startsWith('day=') && dayByDate(h.slice(4))) return h.slice(4);
    return 'overview';
  }
  function go(view,scroll=false) {
    state.view=view;
    const hash=dayByDate(view)?'day='+view:view;
    if(location.hash!=='#'+hash)history.replaceState(null,'','#'+hash);
    render();
    if(scroll)$('#content').scrollIntoView({behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth',block:'start'});
  }
  function summaryCard(day,index) {
    const items=eventsFor(day.date).filter(e=>!metaById.get(e.id)?.optional);
    const titles=items.slice(0,4).map(e=>e.title).join(' · ');
    return '<a class="day-summary" href="#day='+day.date+'" data-day="'+day.date+'"><div class="day-stamp"><b>'+esc(day.date.slice(8))+'</b><small>2 月 / '+esc(weekday(day.date))+'</small></div><div><div class="summary-top"><h3>'+esc(day.title)+'</h3><span class="mini-tag">DAY '+String(index+1).padStart(2,'0')+'</span></div><p class="summary-copy">'+esc(titles)+'</p><p class="summary-stay">住宿 · '+esc(stayName(day))+'</p><div class="summary-labels">'+(day.drive?'<span class="mini-tag">'+esc(day.drive)+'</span>':'')+(day.date>='2027-02-11'?'<span class="mini-tag warm">随返程方案调整</span>':'')+(day.warnings?.length?'<span class="mini-tag warm">有行前提示</span>':'')+'</div></div></a>';
  }
  function renderOverview() {
    return '<div class="section-heading"><div><h2>12 天，先看完整路线</h2><p>点击某一天查看途经点、导航和住宿；路线图可按天高亮。</p></div><span class="caption">3,185 km · 37.5 h</span></div><div class="overview-layout"><section class="timeline" aria-label="完整行程">'+plan.days.map(summaryCard).join('')+'</section><aside class="sidebar"><section class="panel info-panel"><p class="side-eyebrow">一起决定</p><h3>2/11—13 分头返程</h3><p class="side-note">共同SUV按新表走完海岸线返回LA，1位旅伴当晚自行前往LV。</p><ul class="side-list"><li>2/12：2位旅伴分别从LV、LAX早班机离开。</li><li>其余3位留在LA；2/12晚上看球，2/13离境。</li><li>海岸公路若封闭改走US-101；硅谷顺序待定。</li></ul><button type="button" class="button" data-view="plans">协调关键事项</button></section><section class="panel"><p class="side-eyebrow">每个人的愿望，都先记下来</p><h3>收集旅伴想法</h3><p class="side-note">填写想去的地点与已定行程，复制到微信群。收齐后，一次交给 AI 梳理。</p><a class="button button-soft" href="./ideas.html">填写与汇总想法</a><p class="fine-print">打不开网页时，直接在群里按文字模板回复。</p></section><section class="panel"><h3>出发前查这里</h3><div class="source-list">'+plan.sources.slice(0,5).map(s=>ext(s.url,s.name||s.title)).join('')+'</div><p class="fine-print">链接为官方当前信息；请按实际出行日期复核。</p></section></aside></div>';
  }
  function eventHtml(e) {
    const meta=metaById.get(e.id)||{};
    const t=clock(e)||meta.period||'时间待定';
    const target=e.map_url||e.place_name;
    return '<li class="event'+(e.completed?' completed':'')+'"><div class="event-time"><strong>'+esc(t)+'</strong>'+(clock(e)?'<small>当地时间</small>':'')+'</div><div><div class="event-head"><h3>'+esc(e.title)+'</h3>'+(meta.optional?'<span class="mini-tag warm">可选</span>':'')+(e.completed?'<span class="completed-label">已完成</span>':'')+'</div>'+(e.notes?'<p>'+esc(e.notes)+'</p>':'')+(e.place_name?'<p class="event-location">'+esc(e.place_name)+'</p>':'')+(target?ext(mapUrl(target),'查看地点'):'')+'</div></li>';
  }
  function warningsHtml(day) {
    return (day.warnings||[]).map(w=>'<aside class="warning-panel"><h3>行前提示</h3><p>'+esc(w.text)+'</p>'+(w.url?ext(w.url,w.label||'查看官方说明'):'')+'</aside>').join('');
  }
  function renderDay(day) {
    const i=plan.days.indexOf(day),stay=stayFor(day),route=routeUrl(day);
    return '<section class="day-head"><div><div class="day-breadcrumb">DAY '+String(i+1).padStart(2,'0')+' / '+shortDate(day.date)+' '+esc(weekday(day.date))+'</div><h2>'+esc(day.title)+'</h2><p>'+(day.drive?'车程 '+esc(day.drive)+'，含停靠的实际时间需另核':'按当天节奏安排，具体时间待确认')+'</p></div><button type="button" class="button button-outline" data-view="overview">查看完整行程</button></section>'+(day.date>='2027-02-11'?'<section class="panel info-panel"><p>共同SUV 2/11 返回LA；一位旅伴当天晚间自行前往LV，单人交通不计共同驾驶里程。</p><button type="button" class="text-button" data-view="plans">查看分组返程方案</button></section>':'')+'<div class="day-layout"><div><section class="panel"><h3>今天的安排</h3><p class="fine-print">未填写具体钟点的项目仅表示顺序；预约以确认单为准。</p><ol class="event-list">'+eventsFor(day.date).map(eventHtml).join('')+'</ol></section>'+warningsHtml(day)+'</div><aside><section class="panel lodging"><h3>今晚住哪</h3><div class="stay-area">'+esc(stayName(day,stay))+'</div><p>'+esc(stay.notes||day.stay.notes||'具体酒店待确认。')+'</p>'+(!stay.no_stay?'<p class="fine-print">'+(stay.hotel_name?'酒店名称已填写；预订状态请核对。':'当前为住宿区域建议，尚未填写具体酒店。')+'</p>':'')+(!stay.no_stay&&(stay.map_target||day.stay.map_target)?ext(mapUrl(stay.map_target||day.stay.map_target),stay.hotel_name?'酒店导航':'查看住宿区域','button button-soft'):'')+'</section><section class="panel map-panel"><h3>当天驾驶路线</h3><p>'+esc(day.route?.label||'路线以实时导航为准。')+'</p>'+ '<a class="button button-soft" href="./route.html?day='+(Number(day.date.slice(8))-1)+'">查看当天线路地图</a>'+(route?ext(route,'打开 Google Maps','button'):'')+'<p class="fine-print">可选景点需单独核算时间；导航可能按路况绕行。</p></section><section class="panel weather-panel" id="weatherPanel"><h3>当地天气</h3><p class="weather-meta">正在确认预报日期…</p></section></aside></div><div class="day-pagination">'+(i>0?'<button type="button" data-day="'+plan.days[i-1].date+'">前一天 · '+shortDate(plan.days[i-1].date)+'</button>':'<span></span>')+(i<plan.days.length-1?'<button type="button" data-day="'+plan.days[i+1].date+'">后一天 · '+shortDate(plan.days[i+1].date)+'</button>':'<button type="button" data-view="plans">查看返程方案</button>')+'</div>';
  }
  function renderPlans() {
    return '<div class="section-heading"><div><h2>3 项关键行程协调</h2><p>未决交通、住宿及封路备选均在这里核对。</p></div><span class="caption">2/11 单人分流 · 余3人看球</span></div><section class="panel info-panel"><p>已按12月30日新表更新共同路线；原表里程不含额外分流和封路绕行。</p></section><div class="plans-grid">'+plan.plans.map(p=>'<article class="plan-card"><div class="plan-top"><p class="plan-kicker">方案 '+esc(p.id)+' · 待定</p><h3>'+esc(p.title)+'</h3></div><div class="plan-body"><p>'+esc(p.summary)+'</p><ul class="plan-groups">'+p.groups.map(g=>'<li>'+esc(g)+'</li>').join('')+'</ul><p class="plan-note">'+esc(p.note)+'</p></div></article>').join('')+'</div><section class="panel" style="margin-top:20px"><h3>决定前，先收齐每个人的约束</h3><p class="side-note">把已订机票、必去地点、预算和驾驶意愿分开写。AI 才能区分“必须满足”和“可以取舍”。</p><a class="button button-soft" style="margin-top:14px" href="./ideas.html#organizer">汇总给 AI</a></section>';
  }
  function renderStays() {
    return '<div class="section-heading"><div><h2>每一晚，住在哪里</h2><p>先确定住宿区域，再补具体酒店。区域导航不代表已预订。</p></div></div><div class="table-wrap"><table class="stays-table"><thead><tr><th scope="col">日期</th><th scope="col">住宿区域 / 酒店</th><th scope="col">备注</th><th scope="col">地图</th></tr></thead><tbody>'+plan.days.map(d=>{const s=stayFor(d);return '<tr><td class="date-cell"><a href="#day='+d.date+'" data-day="'+d.date+'">'+shortDate(d.date)+'</a></td><td>'+esc(stayName(d,s))+(s.hotel_name?'':'<div class="stay-note">'+(s.no_stay?'返程日':'酒店待定')+'</div>')+'</td><td>'+esc(s.notes||d.stay.notes||'待确认')+'</td><td>'+(!s.no_stay&&(s.map_target||d.stay.map_target)?ext(mapUrl(s.map_target||d.stay.map_target),'查看地图','stay-link'):'—')+'</td></tr>';}).join('')+'</tbody></table></div><p class="fine-print">2/10 硅谷与蒙特雷住宿顺序尚待确认；2/11 个别旅伴分流，其他人回LA。</p>';
  }
  function printHtml() {
    return '<section class="print-only"><h1 class="print-title">美西冬日自驾 · 5 人共享行程</h1><p class="print-intro">2027 年 2 月 2 日至 13 日 · 12月30日行程表 · 车程与里程为原表估计 · 酒店尚待确认</p>'+plan.days.map(d=>'<article class="print-day"><h3>'+shortDate(d.date)+' '+esc(d.title)+'</h3>'+(d.drive?'<p>车程：'+esc(d.drive)+'（原表估计）</p>':'')+'<ul>'+eventsFor(d.date).map(e=>'<li>'+esc(clock(e)||metaById.get(e.id)?.period||'待定')+' · '+esc(e.title)+(metaById.get(e.id)?.optional?'（可选）':'')+(e.notes?'：'+esc(e.notes):'')+'</li>').join('')+'</ul><p>住宿：'+esc(stayName(d))+'</p>'+(d.warnings||[]).map(w=>'<p class="print-warning">'+esc(w.text)+'</p>').join('')+'</article>').join('')+'<section class="print-plans"><h2>行程协调事项</h2>'+plan.plans.map(p=>'<article><h3>方案 '+esc(p.id)+' · '+esc(p.title)+'</h3><p>'+esc(p.summary)+'</p><ul>'+p.groups.map(g=>'<li>'+esc(g)+'</li>').join('')+'</ul><p>'+esc(p.note)+'</p></article>').join('')+'</section></section>';
  }
  function render() {
    state.revision++;
    document.querySelectorAll('.section-button').forEach(b=>{const active=b.dataset.view===state.view;b.classList.toggle('active',active);if(active)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current');});
    document.querySelectorAll('.date-button').forEach(b=>{const active=b.dataset.day===state.view;b.classList.toggle('active',active);b.setAttribute('aria-pressed',String(active));});
    let html;
    const d=dayByDate(state.view);
    if(d)html=renderDay(d);else if(state.view==='plans')html=renderPlans();else if(state.view==='stays')html=renderStays();else html=renderOverview();
    $('#content').innerHTML='<div class="screen-only">'+html+'</div>'+printHtml();
    if(d)updateWeather(d,state.revision);
  }
  async function getJSON(url,headers={}) {
    const c=new AbortController();const timer=setTimeout(()=>c.abort(),requestTimeout);
    try {const r=await fetch(url,{headers,signal:c.signal,cache:'no-store'});if(!r.ok)throw new Error('HTTP '+r.status);return await r.json();}
    finally{clearTimeout(timer);}
  }
  async function sync() {
    if(state.syncing)return;state.syncing=true;$('#refreshButton').disabled=true;
    $('#syncStatus').textContent='正在同步共享行程…';
    try {
      const config=window.TRIP_CONFIG;
      if(!config?.SUPABASE_URL||!config?.SUPABASE_PUBLISHABLE_KEY)throw new Error('Configuration unavailable');
      const base=config.SUPABASE_URL+'/rest/v1',headers={apikey:config.SUPABASE_PUBLISHABLE_KEY};
      const trips=await getJSON(base+'/trips?slug=eq.'+encodeURIComponent(plan.slug)+'&select=id&limit=1',headers);
      if(!trips[0])throw new Error('Public trip not ready');
      const [events,stays]=await Promise.all([
        getJSON(base+'/events?trip_id=eq.'+encodeURIComponent(trips[0].id)+'&select=id,event_date,event_time,title,place_name,map_url,notes,completed&order=event_date.asc,event_time.asc.nullslast',headers),
        getJSON(base+'/trip_stays?trip_id=eq.'+encodeURIComponent(trips[0].id)+'&select=stay_date,hotel_name,map_target,notes,no_stay',headers)
      ]);
      if(!Array.isArray(events)||!events.length||!Array.isArray(stays))throw new Error('No itinerary data');
      state.events=events;state.stays=stays;state.cloudLoaded=true;
      $('#syncStatus').textContent='已同步 · '+events.length+' 项安排 · 所有人查看同一份行程';
      $('#syncStatus').classList.remove('error');
      render();
    } catch {
      $('#syncStatus').textContent='正在显示'+(state.cloudLoaded?'已同步过的':'12 月 30 日新版发布')+'行程 · 2027 云端编辑尚未同步';
      $('#syncStatus').classList.add('error');
    } finally {state.syncing=false;$('#refreshButton').disabled=false;}
  }
  async function updateWeather(day,revision) {
    const panel=$('#weatherPanel');if(!panel)return;
    const [lat,lon]=day.coordinates;
    const weatherLink='https://forecast.weather.gov/MapClick.php?lat='+lat+'&lon='+lon;
    const localToday=new Intl.DateTimeFormat('en-CA',{timeZone:day.timeZone}).format(new Date());
    const daysAhead=Math.round((Date.parse(day.date+'T12:00:00Z')-Date.parse(localToday+'T12:00:00Z'))/86400000);
    const currentLink=ext(weatherLink,'查看当地最新气象','button button-soft');
    const base='<h3>当地天气</h3><p class="weather-meta">'+esc(day.city)+' · '+esc(day.timeZone)+'</p>';
    if(daysAhead<0||daysAhead>15) {
      panel.innerHTML=base+'<p class="weather-meta">行程日期不在近期预报范围内，暂不显示逐日天气。以下链接为当前气象。</p>'+currentLink;return;
    }
    try {
      const u=new URL('https://api.open-meteo.com/v1/forecast');
      Object.entries({latitude:lat,longitude:lon,daily:'temperature_2m_max,temperature_2m_min,precipitation_probability_max',timezone:day.timeZone,start_date:day.date,end_date:day.date}).forEach(([k,v])=>u.searchParams.set(k,String(v)));
      const j=await getJSON(u.href),daily=j.daily;
      if(!daily?.time?.length)throw new Error('No forecast');
      if(revision!==state.revision||state.view!==day.date)return;
      panel.innerHTML=base+'<div class="weather-stats"><div><b>'+esc(daily.temperature_2m_min[0])+'–'+esc(daily.temperature_2m_max[0])+'°</b><span>最低 / 最高温</span></div><div><b>'+esc(daily.precipitation_probability_max[0])+'%</b><span>降水概率</span></div></div><p class="weather-meta">Open-Meteo 预报 · 行前再复核</p>'+currentLink;
    } catch {
      if(revision!==state.revision)return;
      panel.innerHTML=base+'<p class="weather-meta">天气暂不可用，可打开官方气象页面。</p>'+currentLink;
    }
  }
  async function share() {
    const u=new URL(location.href);u.search='';u.hash=location.hash||'#overview';
    try {await navigator.clipboard.writeText(u.href);toast('链接已复制，可以发到微信群。');}
    catch { window.prompt('复制这个链接发给旅伴：',u.href); }
  }
  $('#dateNav').innerHTML=plan.days.map((d,i)=>'<button type="button" class="date-button" data-day="'+d.date+'" aria-pressed="false">'+shortDate(d.date)+'<small>DAY '+String(i+1).padStart(2,'0')+'</small></button>').join('');
  document.addEventListener('click',e=>{
    const day=e.target.closest('[data-day]');if(day){e.preventDefault();go(day.dataset.day,true);return;}
    const view=e.target.closest('[data-view]');if(view){e.preventDefault();go(view.dataset.view,true);}
  });
  window.addEventListener('hashchange',()=>{state.view=parseView();render();});
  $('#refreshButton').addEventListener('click',sync);
  $('#shareButton').addEventListener('click',share);
  $('#printButton').addEventListener('click',()=>window.print());
  state.view=parseView();render();sync();
  if('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) {
    navigator.serviceWorker.register('./sw.js').catch(()=>{});
  }
})();
