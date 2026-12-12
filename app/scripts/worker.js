/* Generated with a per-build manifest. Never cache API, coordinates, or third-party tiles. */
const prefix='dhofar-offline-';
const name=prefix+version;
const root=self.registration.scope;
const paths=new Set(files.map(path=>new URL(path,root).href));
self.addEventListener('install',event=>event.waitUntil((async()=>{
  const cache=await caches.open(name);
  try {
    await cache.addAll([...paths].map(url=>new Request(url,{cache:'reload'})));
    const pointer=await cache.match(new URL('data/latest_release.json',root));
    if ((await pointer.json()).release_id!==releaseId) throw Error('Release changed');
  } catch (error) {
    await caches.delete(name);
    throw error;
  }
})()));
self.addEventListener('activate',event=>event.waitUntil((async()=>{
  for(const key of await caches.keys())if(key.startsWith(prefix)&&key!==name) await caches.delete(key);
  await self.clients.claim();
})()));
self.addEventListener('fetch',event=>{
  const req=event.request;
  if(req.method!=='GET'||!req.url.startsWith(root)) return;
  let key=req.url;
  if(req.mode==='navigate'){
    const relative=new URL(req.url).pathname.slice(new URL(root).pathname.length);
    const lang=/^(ar|en)(?:\/|$)/.exec(relative)?.[1];
    if(lang){
      const home=relative===lang||relative===lang+'/';
      key=new URL(lang+'/'+(home?'index.html':'route.html'),root).href;
    }else if(!relative)key=new URL('index.html',root).href;
  }
  if(!paths.has(key))return;
  event.respondWith(fetch(req).catch(async()=>{
    const hit=await (await caches.open(name)).match(key);
    return hit||Response.error();
  }));
});
