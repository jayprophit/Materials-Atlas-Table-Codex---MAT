import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const base = 'https://reader.example/book/sw.js';
const indexUrl = new URL('./offline-index.json', base).href;
const chapter = new URL('../docs/example.md', base).href;
const shell = new URL('./', base).href;
const cacheName = 'mat-codex-fixture';
const index = { cacheName, app: ['./', './offline-index.json'], all: ['./', './offline-index.json', '../docs/example.md'] };
const absolute = value => new URL(typeof value === 'string' ? value : value.url, base).href;
function fixture({ manifest = index } = {}) {
  const listeners = new Map(), entries = new Map(), removed = [];
  const requests = [];
  let failPut = false;
  let network = async url => url === indexUrl ? Response.json(manifest) : new Response('network');
  const cache = {
    async match(request) { return entries.get(absolute(request))?.clone(); },
    async put(request,response) { if(failPut)throw new Error("quota"); entries.set(absolute(request),response.clone()); },
    async addAll(requests) {
      for (const request of requests) {
        const response = await fetch(request);
        if (!response.ok) throw new Error('precache failed');
        await this.put(request,response);
      }
    },
  };
  const fetch = async request => { const url = absolute(request); requests.push(url); return network(url,request); };
  const self = {
    location: new URL(base), MAT_CACHE_NAME:cacheName,
    addEventListener(name,cb){listeners.set(name,cb);},
    skipWaiting:async()=>{}, clients:{claim:async()=>{}},
  };
  const caches = {open:async()=>cache,keys:async()=>[cacheName,'mat-codex-old','mat-other','unrelated'],
    delete:async key=>{removed.push(key);return true;}};
  const context=vm.createContext({self,caches,fetch,Request,Response,URL,AbortSignal,AbortController,setTimeout,clearTimeout,
    importScripts(...paths){for(const path of paths)if(path.endsWith('offline-policy.js'))
      vm.runInContext(readFileSync(new URL('../../book/offline-policy.js',import.meta.url),'utf8'),context);}});
  vm.runInContext(readFileSync(new URL('../../book/sw.js',import.meta.url),'utf8'),context);
  async function dispatch(type, request) {
    const wait=[];let response;
    listeners.get(type)({request,waitUntil(p){wait.push(Promise.resolve(p));},respondWith(p){response=Promise.resolve(p);}});
    const result = await response;
    // Asynchronous event code may extend lifetime after first await.
    for(let i=0;i<wait.length;i++) await wait[i];
    return result;
  }
  return {entries,requests,removed,dispatch,setNetwork(fn){network=fn;}, failCacheWrites(){failPut=true;}};
}

test('worker never caches a same-origin URL outside the exact public manifest',async()=>{
  const w=fixture();await w.dispatch('install');
  const other='https://reader.example/private/report.json';
  const urlWithQuery=chapter+'?session=fixture';
  for(const url of [other,urlWithQuery]){
    const r=await w.dispatch('fetch',new Request(url));
    assert.equal(await r.text(),'network');
    assert.equal(w.entries.has(url),false);
  }
});

test('saved chapter survives a transient HTTP failure, but not an explicit refusal',async()=>{
  const w=fixture();await w.dispatch('install');
  w.entries.set(chapter,new Response('previous chapter'));
  w.setNetwork(async()=>new Response('maintenance',{status:503}));
  const r=await w.dispatch('fetch',new Request(chapter));
  assert.equal(r.status,200);assert.equal(await r.text(),'previous chapter');
  w.setNetwork(async()=>new Response('forbidden',{status:403}));
  assert.equal((await w.dispatch('fetch',new Request(chapter))).status,403);
});

test('authorization, range and non-GET requests bypass the public cache',async()=>{
  const w=fixture();await w.dispatch('install');
  for(const request of [
    new Request(chapter,{headers:{authorization:'Bearer synthetic-test-value'}}),
    new Request(chapter,{headers:{range:'bytes=0-8'}}),
    new Request(chapter,{method:'POST'}),new Request('https://unrelated.example/example.md')
  ]) assert.equal(await w.dispatch('fetch',request),undefined);
});

test('private or no-store network responses are never retained',async()=>{
  const w=fixture();await w.dispatch('install');
  for(const directive of ['private, max-age=60','no-store']){
    w.setNetwork(async()=>new Response('account-specific fixture',{headers:{'Cache-Control':directive}}));
    const r=await w.dispatch('fetch',new Request(chapter));
    assert.equal(await r.text(),'account-specific fixture');assert.equal(w.entries.has(chapter),false);
  }
});

test('install rejects an index that is not bound to this cache version',async()=>{
  const w=fixture({manifest:{...index,cacheName:'mat-codex-other'}});
  await assert.rejects(w.dispatch('install'));
  assert.equal(w.entries.size,0);
});

test('activation removes only previous reader version caches',async()=>{
  const w=fixture();await w.dispatch('activate');
  assert.deepEqual(w.removed,['mat-codex-old']);
});

test('the installed index remains bound to its cache version',async()=>{
  const w=fixture();await w.dispatch('install');
  w.setNetwork(async()=>Response.json({...index,cacheName:'mat-codex-later'}));
  const r=await w.dispatch('fetch',new Request(indexUrl));
  assert.equal((await r.json()).cacheName,cacheName);
  assert.equal((await w.entries.get(indexUrl).json()).cacheName,cacheName);
});

test('manifest rejects hidden, escaped and out-of-publication paths and private shell responses',async()=>{
  for(const bad of ['./.secret','../../other.json','./%2e%2e%2fprivate','https://other.example/example.md']){
    const w=fixture({manifest:{...index,all:[...index.all,bad]}});
    await assert.rejects(w.dispatch('install'));
    assert.equal(w.entries.size,0);
  }
  const w=fixture();
  w.setNetwork(async url=>url===indexUrl ? Response.json(index) : new Response('private',{headers:{'cache-control':'private'}}));
  await assert.rejects(w.dispatch('install'));
  assert.equal(w.entries.size,0);
});
test('a quota failure cannot convert an online response into a reader error',async()=>{
  const w=fixture();await w.dispatch('install');w.failCacheWrites();
  const response=await w.dispatch('fetch',new Request(chapter));
  assert.equal(response.status,200);assert.equal(await response.text(),'network');
  assert.equal(w.entries.has(chapter),false);
});
