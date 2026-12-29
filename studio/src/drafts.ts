export interface Draft {body:string;baseHash:string;updated:string}
export interface Project {version:1;drafts:Record<string,Draft>;theme:'paper'|'parchment'|'night';fontSize:number;bookmarks:string[];locale:'en'|'fr'|'es'}
export const emptyProject=():Project=>({version:1,drafts:{},theme:'parchment',fontSize:17,bookmarks:[],locale:'en'});
const MAX_PROJECT=15_000_000;
export const STORAGE_KEY='mat-studio-project-v1';
export const RECOVERY_PREFIX=STORAGE_KEY+'-recovery-';
type ProjectStorage=Pick<Storage,'getItem'|'setItem'>;
type GetStorage=()=>ProjectStorage;
const browserStorage:GetStorage=()=>localStorage;

function validateProject(value:unknown):asserts value is Project {
 if(!value||typeof value!=='object'||Array.isArray(value))throw new Error('Unsupported MAT project format.');
 const p=value as Partial<Project>;
 if(p.version!==1||!p.drafts||typeof p.drafts!=='object'||Array.isArray(p.drafts))throw new Error('Unsupported MAT project format.');
 for(const [id,v] of Object.entries(p.drafts)){
  if(!id.endsWith('.md')||!v||typeof v.body!=='string'||v.body.length>2_000_000||typeof v.baseHash!=='string'||typeof v.updated!=='string')throw new Error('Invalid chapter draft.');
 }
 if(!['paper','parchment','night'].includes(p.theme||'')||typeof p.fontSize!=='number'||!Number.isFinite(p.fontSize)||p.fontSize<14||p.fontSize>24||!Array.isArray(p.bookmarks)||!p.bookmarks.every(x=>typeof x==='string')||!['en','fr','es'].includes(p.locale||''))throw new Error('Invalid project preferences.');
}
export function parseProject(text:string):Project {
 if(text.length>MAX_PROJECT)throw new Error('Project exceeds 15 MB limit.');
 const p:unknown=JSON.parse(text);validateProject(p);return p;
}
function encodeProject(project:Project):string{
 validateProject(project);
 const raw=JSON.stringify(project);
 if(raw.length>MAX_PROJECT)throw new Error('Project exceeds 15 MB limit.');
 return raw;
}
export type Recovery={kind:'unreadable';raw:string}|{kind:'unavailable'};
export interface LoadedProject {project:Project;raw:string|null;recovery:Recovery|null}

/** Reading a malformed saved project must never implicitly replace it. */
export function readStoredProject(getStorage:GetStorage=browserStorage):LoadedProject {
 let raw:string|null;
 try{raw=getStorage().getItem(STORAGE_KEY)}catch{return {project:emptyProject(),raw:null,recovery:{kind:'unavailable'}}}
 if(raw===null)return {project:emptyProject(),raw,recovery:null};
 try{return {project:parseProject(raw),raw,recovery:null}}catch{return {project:emptyProject(),raw,recovery:{kind:'unreadable',raw}}}
}

/** Synchronous, optimistic storage check; never overwrite an unexpected saved version. */
export function writeStoredProject(project:Project,expectedRaw:string|null,getStorage:GetStorage=browserStorage):string{
 const raw=encodeProject(project),storage=getStorage();
 if(storage.getItem(STORAGE_KEY)!==expectedRaw)throw new Error('Saved project changed outside this workspace.');
 storage.setItem(STORAGE_KEY,raw);
 return raw;
}

/** Explicit recovery: preserve original bytes at a unique key before replacement. */
export function replaceUnreadableProject(project:Project,original:string,getStorage:GetStorage=browserStorage,backupKey=RECOVERY_PREFIX+Date.now()+'-'+Math.random().toString(36).slice(2)):string {
 const raw=encodeProject(project),storage=getStorage();
 if(storage.getItem(STORAGE_KEY)!==original)throw new Error('Saved project changed outside this workspace.');
 if(!backupKey.startsWith(RECOVERY_PREFIX)||storage.getItem(backupKey)!==null)throw new Error('Recovery backup key is unavailable.');
 // If quota/security prevents preserving the original, fail closed.
 storage.setItem(backupKey,original);
 if(storage.getItem(backupKey)!==original)throw new Error('Could not preserve the original saved project.');
 if(storage.getItem(STORAGE_KEY)!==original)throw new Error('Saved project changed during recovery.');
 storage.setItem(STORAGE_KEY,raw);
 return raw;
}

/** Merge against the actual current state, including canonical draft lineage. */
export function mergeProjects(current:Project,imported:Project):Project {
 const clashes=Object.keys(imported.drafts).filter(k=>{
  const existing=current.drafts[k],incoming=imported.drafts[k];
  return existing&&(existing.body!==incoming.body||existing.baseHash!==incoming.baseHash);
 });
 if(clashes.length)throw new Error('Import conflicts with '+clashes.length+' existing drafts. Your current work was preserved.');
 return {...imported,drafts:{...imported.drafts,...current.drafts},
  bookmarks:[...new Set([...current.bookmarks,...imported.bookmarks])]};
}
