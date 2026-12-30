const C='faculdade-1',A=['/','/app.js','/icone-192.png','/manifest.webmanifest'];
addEventListener('install',e=>{skipWaiting();e.waitUntil(caches.open(C).then(c=>c.addAll(A)))});
addEventListener('activate',e=>e.waitUntil(clients.claim()));
addEventListener('fetch',e=>{const u=new URL(e.request.url);if(e.request.method!=='GET'||u.origin!==location.origin||!A.includes(u.pathname))return;
 e.respondWith(fetch(e.request).then(r=>{if(r.ok){const k=r.clone();e.waitUntil(caches.open(C).then(c=>c.put(u.pathname,k)))}return r}).catch(()=>caches.match(u.pathname)))});
addEventListener('push',e=>{let d={};try{d=e.data.json()}catch(x){}e.waitUntil(registration.showNotification(d.titulo||'Minha faculdade',{body:d.corpo||'',icon:'/icone-192.png',tag:d.tag,data:{url:d.url||'/'}}))});
addEventListener('notificationclick',e=>{e.notification.close();const u=new URL(e.notification.data?.url||'/',location.origin).href;e.waitUntil(clients.matchAll({type:'window'}).then(async w=>{if(w[0]){await w[0].focus();return w[0].navigate(u)}return clients.openWindow(u)}))});
