import { build } from "vite";
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
await build({ configFile: "vite.local.config.ts" });
fs.renameSync("local/local.html", "local/index.html");
const list = (dir: string): string[] =>
  fs
    .readdirSync(dir, { withFileTypes: true })
    .flatMap((entry) =>
      entry.isDirectory()
        ? list(path.join(dir, entry.name))
        : [path.join(dir, entry.name)],
    );
const files = list("local").sort();
const digest = crypto.createHash("sha256");
for (const file of files) digest.update(fs.readFileSync(file));
const version = digest.digest("hex").slice(0, 16);
const assets = files.map((file) => "./" + file.replace(/^local\//, ""));
fs.writeFileSync(
  "local/sw.js",
  `const VERSION=${JSON.stringify(version)};const PREFIX='construir-local:'+self.registration.scope+':';const NAME=PREFIX+VERSION;const ASSETS=${JSON.stringify(["./", ...assets])};
self.addEventListener('install',event=>{event.waitUntil(caches.open(NAME).then(cache=>cache.addAll(ASSETS)).then(()=>self.skipWaiting()));});
self.addEventListener('activate',event=>{event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(key=>key.startsWith(PREFIX)&&key!==NAME).map(key=>caches.delete(key)))).then(()=>self.clients.claim()));});
self.addEventListener('fetch',event=>{const url=new URL(event.request.url);if(event.request.method!=='GET'||url.origin!==self.location.origin||!url.href.startsWith(self.registration.scope)||url.pathname.includes('/api/'))return;event.respondWith(caches.open(NAME).then(async cache=>{if(event.request.mode==='navigate'){try{const fresh=await fetch(event.request,{cache:'no-cache'});if(fresh.ok)return fresh}catch{}return(await cache.match(event.request))||cache.match('./index.html')}const saved=await cache.match(event.request);if(saved)return saved;try{return await fetch(event.request)}catch(error){if(event.request.mode==='navigate')return await cache.match('./index.html');throw error}}));});
`,
);
console.log(
  "Arquivos da loja e PDV gerados em local/index.html; cache offline " +
    version,
);
