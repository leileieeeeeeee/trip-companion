const CACHE = 'trip-companion-public-west-2027-v2';
const PUBLIC_FILES = ['./index.html','./styles.css','./app.js','./config.js','./itinerary.js','./ideas.html','./route.html','./manifest.webmanifest'];
const publicUrls = new Set(PUBLIC_FILES.map(p=>new URL(p,self.location.href).href));
const indexUrl = new URL('./index.html',self.location.href).href;
const rootUrl = new URL('./',self.location.href).href;
self.addEventListener('install',event=>{
  event.waitUntil(caches.open(CACHE).then(cache=>cache.addAll(PUBLIC_FILES)).then(()=>self.skipWaiting()));
});
self.addEventListener('activate',event=>{
  event.waitUntil(caches.keys().then(keys=>Promise.all(keys
    .filter(key=>key!==CACHE && (key.startsWith('trip-') || key.startsWith('tripcompanion')))
    .map(key=>caches.delete(key)))).then(()=>self.clients.claim()));
});
self.addEventListener('fetch',event=>{
  const request=event.request;
  if(request.method!=='GET')return;
  const u=new URL(request.url);
  if(u.origin!==self.location.origin)return; // Never cache Supabase, OAuth or other external APIs.
  u.search='';u.hash='';
  let key=u.href;
  if(key===rootUrl)key=indexUrl;
  if(!publicUrls.has(key))return; // Admin/private routes and SDK are deliberately excluded.
  event.respondWith(fetch(request,{cache:'no-store'}).then(response=>{
    if(response.ok && response.type==='basic') {
      event.waitUntil(caches.open(CACHE).then(cache=>cache.put(key,response.clone())));
    }
    return response;
  }).catch(async()=>{
    const cached=await caches.match(key);
    return cached||new Response('暂时离线，请联网后重试。',{status:503,headers:{'Content-Type':'text/plain;charset=utf-8'}});
  }));
});
