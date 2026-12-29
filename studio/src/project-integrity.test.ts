import {describe,it,expect} from 'vitest';
import {
 emptyProject,mergeProjects,readStoredProject,replaceUnreadableProject,writeStoredProject,
 STORAGE_KEY,RECOVERY_PREFIX,
} from './drafts';

const id='records/test.md';
const draft=(body:string,baseHash='base',updated='2026-12-29')=>({body,baseHash,updated});
const fakeStorage=(raw:string|null=null)=>{
 const values=new Map<string,string>();
 if(raw!==null)values.set(STORAGE_KEY,raw);
 const writes:string[]=[];
 const storage={getItem:(key:string)=>values.get(key)??null,setItem:(key:string,value:string)=>{writes.push(key);values.set(key,value)}};
 return {values,writes,storage,get:()=>storage};
};

describe('local Studio project recovery and version integrity',()=>{
 it('never rewrites malformed or unreadable saved data during initial load',()=>{
  const original='{"version":1,"drafts":{"records/test.md":';
  const f=fakeStorage(original);
  const loaded=readStoredProject(f.get);
  expect(loaded.recovery).toEqual({kind:'unreadable',raw:original});
  expect(loaded.project).toEqual(emptyProject());
  expect(f.storage.getItem(STORAGE_KEY)).toBe(original);
  expect(f.writes).toEqual([]);
  expect(readStoredProject(()=>{throw new Error('blocked')}).recovery).toEqual({kind:'unavailable'});
 });
 it('preserves original recovery data before explicitly writing the current project',()=>{
  const original='malformed original content';
  const f=fakeStorage(original),p=emptyProject(),backup=RECOVERY_PREFIX+'test';
  p.drafts[id]=draft('current working text');
  const saved=replaceUnreadableProject(p,original,f.get,backup);
  expect(f.writes).toEqual([backup,STORAGE_KEY]);
  expect(f.storage.getItem(backup)).toBe(original);
  expect(f.storage.getItem(STORAGE_KEY)).toBe(saved);
  expect(readStoredProject(f.get).project).toEqual(p);
 });
 it('fails closed if recovery cannot preserve the original or it changed meanwhile',()=>{
  const f=fakeStorage('original'),p=emptyProject(),key=RECOVERY_PREFIX+'test';
  const quotaStorage={...f.storage,setItem:()=>{throw new Error('quota')}};
  expect(()=>replaceUnreadableProject(p,'original',()=>quotaStorage,key)).toThrow('quota');
  expect(f.storage.getItem(STORAGE_KEY)).toBe('original');
  f.values.set(STORAGE_KEY,'changed outside tab');
  expect(()=>replaceUnreadableProject(p,'original',f.get,key)).toThrow('changed');
  expect(f.writes).toEqual([]);
 });
 it('rejects unexpected saved version and malformed new project without overwriting',()=>{
  const f=fakeStorage(),p=emptyProject();
  const raw=writeStoredProject(p,null,f.get);
  const changed={...p,fontSize:20};
  expect(()=>writeStoredProject(changed,null,f.get)).toThrow('changed');
  expect(()=>writeStoredProject({...p,fontSize:1000},raw,f.get)).toThrow('preferences');
  expect(f.storage.getItem(STORAGE_KEY)).toBe(raw);
  expect(writeStoredProject(changed,raw,f.get)).not.toBe(raw);
 });
});

describe('import merges latest project without losing text, lineage or bookmarks',()=>{
 it('rejects body clashes and same-body different canonical baseHash',()=>{
  const current=emptyProject(),incoming=emptyProject();
  current.drafts[id]=draft('latest edit');
  incoming.drafts[id]=draft('older file');
  expect(()=>mergeProjects(current,incoming)).toThrow('conflicts');
  incoming.drafts[id]=draft('latest edit','different canonical revision');
  expect(()=>mergeProjects(current,incoming)).toThrow('conflicts');
  expect(current.drafts[id]).toEqual(draft('latest edit'));
 });
 it('preserves matching existing draft metadata and unions current and incoming bookmarks',()=>{
  const current=emptyProject(),incoming=emptyProject();
  current.drafts[id]=draft('same','base','newer');incoming.drafts[id]=draft('same','base','older');
  incoming.drafts['records/other.md']=draft('other');
  current.bookmarks=['records/current.md'];incoming.bookmarks=['records/incoming.md','records/current.md'];
  incoming.theme='night';
  const result=mergeProjects(current,incoming);
  expect(result.drafts[id].updated).toBe('newer');
  expect(result.drafts['records/other.md']).toEqual(draft('other'));
  expect(result.bookmarks).toEqual(['records/current.md','records/incoming.md']);
  expect(result.theme).toBe('night');
  expect(current.drafts['records/other.md']).toBeUndefined();
 });
});
