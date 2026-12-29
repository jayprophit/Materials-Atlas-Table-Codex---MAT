import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createReaderPreferences, READER_PREFERENCE_KEYS, createSuggestionStorage, SUGGESTIONS_KEY } from '../../book/modules/reader-preferences.mjs';

function storage(values={}) {
 const map=new Map(Object.entries(values));
 return {map,getItem:key=>map.get(key)??null,setItem:(key,val)=>map.set(key,val),removeItem:key=>map.delete(key)};
}

test('invalid persisted presentation values fall back without rewriting unrelated user data',()=>{
 const s=storage({'mat-theme':'bad','mat-fs':'99999','mat-mode':'unknown mode','mat-sidebar-open':'bad','mat-rate':'NaN','mat-lang':'invalid','mat-voice':'voice-uri','mat-studio-project-v1':'studio'});
 const p=createReaderPreferences(()=>s);
 assert.deepEqual(READER_PREFERENCE_KEYS.map(k=>p.get(k)),['light','17','codex','true','voice-uri','1','']);
 assert.equal(s.getItem('mat-fs'),'99999');
 assert.equal(s.getItem('mat-studio-project-v1'),'studio');
 assert.equal(p.set('mat-fs','21'),true);
 assert.equal(p.get('mat-fs'),'21');
 assert.equal(p.set('mat-fs','1000'),false);
 assert.equal(p.get('mat-fs'),'21');
});

test('preference reset actually removes only reader display/speech keys, leaves user data intact',()=>{
 const keep={'mat-toc-open':'{"guide":true}',[SUGGESTIONS_KEY]:'{"guide":["Keep this"]}','mat-tour-seen':'seen','mat-studio-project-v1':'studio','unrelated':'untouched'};
 const s=storage({...keep,'mat-theme':'dark','mat-fs':'21','mat-mode':'focus','mat-sidebar-open':'false','mat-voice':'v','mat-rate':'1.5','mat-lang':'fr'});
 const p=createReaderPreferences(()=>s);
 assert.equal(p.get('mat-mode'),'focus');
 assert.deepEqual(p.reset(),[]);
 assert.deepEqual(Object.fromEntries(s.map),keep);
 assert.deepEqual(READER_PREFERENCE_KEYS.map(k=>p.get(k)),['light','17','codex','true','','1','']);
 assert.equal(createReaderPreferences(()=>s).get('mat-theme'),'light');
});

test('blocked or partially failing localStorage leaves session controls usable and reports unpersisted reset',()=>{
 const p=createReaderPreferences(()=>{throw new Error('blocked')});
 assert.equal(p.get('mat-theme'),'light');
 assert.equal(p.set('mat-theme','dark'),false);
 assert.equal(p.get('mat-theme'),'dark');
 assert.deepEqual(p.reset(),READER_PREFERENCE_KEYS);
 assert.equal(p.get('mat-theme'),'light');
 const s=storage({'mat-theme':'dark','mat-fs':'21'});
 const remove=s.removeItem;
 s.removeItem=k=>{if(k==='mat-fs')throw new Error('blocked');remove(k)};
 const partial=createReaderPreferences(()=>s);
 assert.deepEqual(partial.reset(),['mat-fs']);
 assert.equal(partial.get('mat-fs'),'17');
 assert.equal(s.getItem('mat-fs'),'21');
 assert.equal(s.getItem('mat-theme'),null);
});

test('malformed suggestions never get overwritten and valid suggestions append without changing other chapters',()=>{
 for(const raw of ['{malformed','null','{"chapter":42}','{"chapter":[42]}']){
  const s=storage({[SUGGESTIONS_KEY]:raw});
  const suggestions=createSuggestionStorage(()=>s);
  assert.deepEqual(suggestions.read(),{ok:false,raw});
  assert.equal(suggestions.append('chapter','new'),false);
  assert.equal(s.getItem(SUGGESTIONS_KEY),raw);
 }
 const s=storage({[SUGGESTIONS_KEY]:'{"chapter":["original"],"other":["preserve"]}'});
 const suggestions=createSuggestionStorage(()=>s);
 assert.equal(suggestions.append('chapter','new'),true);
 assert.deepEqual(JSON.parse(s.getItem(SUGGESTIONS_KEY)),{chapter:['original','new'],other:['preserve']});
 const denied=createSuggestionStorage(()=>{throw new Error('blocked')});
 assert.deepEqual(denied.read(),{ok:false,raw:null});
 assert.equal(denied.append('chapter','new'),false);
});
