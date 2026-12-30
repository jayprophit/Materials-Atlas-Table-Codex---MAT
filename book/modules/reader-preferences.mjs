/* Browser display/speech preferences are independent of saved reading data. */
const choice = (...values) => value => values.includes(value);
const languages = ["","ar","zh-CN","zh-TW","nl","fr","de","hi","id","it","ja","ko","pl","pt","ru","es","tr","uk"];
const fields = {
  "mat-theme": {fallback:"light", valid:choice("light","dark")},
  "mat-fs": {fallback:"17", valid:value=>/^(?:1[4-9]|2[01])$/.test(value)},
  "mat-mode": {fallback:"codex", valid:choice("codex","book","focus")},
  "mat-sidebar-open": {fallback:"true", valid:choice("true","false")},
  "mat-voice": {fallback:"", valid:value=>typeof value==="string" && value.length<=4096},
  "mat-rate": {fallback:"1", valid:choice("0.9","1","1.25","1.5")},
  "mat-lang": {fallback:"", valid:choice(...languages)},
};
export const READER_PREFERENCE_KEYS = Object.freeze(Object.keys(fields));

/** Keep usable in-session controls even when a browser blocks localStorage. */
export function createReaderPreferences(storage=()=>localStorage) {
  const memory = new Map();
  function get(key) {
    const field = fields[key];
    if (!Object.hasOwn(fields,key)) throw new Error("Unknown reader preference");
    if (!memory.has(key)) {
      let value;
      try { value=storage().getItem(key); } catch {}
      memory.set(key, typeof value==="string" && field.valid(value) ? value : field.fallback);
    }
    return memory.get(key);
  }
  function set(key,value) {
    if (!Object.hasOwn(fields,key)) throw new Error("Unknown reader preference");
    if (typeof value!=="string" || !fields[key].valid(value)) return false;
    memory.set(key,value);
    try { storage().setItem(key,value); return true; } catch { return false; }
  }
  function reset() {
    const failed=[];
    for (const key of READER_PREFERENCE_KEYS) {
      memory.set(key,fields[key].fallback);
      try { storage().removeItem(key); } catch { failed.push(key); }
    }
    return failed;
  }
  return {get,set,reset};
}

/** Suggestions are user data, not disposable display preferences. */
export const SUGGESTIONS_KEY = "mat-suggestions-v2";
export function createSuggestionStorage(storage=()=>localStorage) {
  function read() {
    let raw;
    try { raw=storage().getItem(SUGGESTIONS_KEY); }
    catch { return {ok:false,raw:null}; }
    if (raw===null) return {ok:true,raw,data:Object.create(null)};
    try {
      const data=JSON.parse(raw);
      if (!data || typeof data!=="object" || Array.isArray(data) ||
          Object.values(data).some(entries=>!Array.isArray(entries)||entries.some(t=>typeof t!=="string"))) {
        return {ok:false,raw};
      }
      return {ok:true,raw,data:Object.assign(Object.create(null),data)};
    } catch { return {ok:false,raw}; }
  }
  function append(chapterId,text) {
    const current=read();
    if (!current.ok) return false;
    (current.data[chapterId]??=[]).push(text);
    try { storage().setItem(SUGGESTIONS_KEY,JSON.stringify(current.data)); return true; }
    catch { return false; }
  }
  function clear() {
    try {storage().removeItem(SUGGESTIONS_KEY);return true;} catch {return false;}
  }
  return {read,append,clear};
}
