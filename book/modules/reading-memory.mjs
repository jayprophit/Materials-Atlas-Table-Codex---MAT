/* MAT Reader: Reading memory — positions, history, bookmarks, notes. */
import { storage } from "./storage.mjs";
import { prepareReaderBackup, READER_BACKUP_STORES } from "./reader-backup.mjs";
import { chapterBookmarkMatches, favoriteNumber } from "./saved-navigation.mjs";

const MAX_HISTORY = 50;
const MAX_SEARCH_HISTORY = 20;

function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 8); }

/* --- Reading Positions --- */
export async function savePosition(chapterId, scrollPct, anchor) {
  if (typeof chapterId !== "string" || !chapterId || !Number.isFinite(scrollPct)) {
    throw new Error("Invalid reading position");
  }
  await storage.put("readingPositions", {
    chapterId,
    scrollPct: Math.max(0, Math.min(100, Math.round(scrollPct))),
    anchor: anchor || null,
    updatedAt: new Date().toISOString()
  });
}

export async function getPosition(chapterId) {
  return storage.get("readingPositions", chapterId);
}

/* --- Reading History --- */
// Old imports and concurrent readers may have stored multiple entries for a
// chapter. Keep the latest occurrence, and use the same ordering for display
// and retention.
function uniqueHistory(entries) {
  const seen = new Set();
  return [...entries].sort((a,b) => new Date(b.openedAt) - new Date(a.openedAt) ||
    String(b.id).localeCompare(String(a.id))).filter(entry => {
    if (seen.has(entry.chapterId)) return false;
    seen.add(entry.chapterId);
    return true;
  });
}

export async function addToHistory(chapterId, title, record) {
  const db = await storage.openDB();
  return new Promise((resolve,reject) => {
    // Read, decide, update and trim in one transaction. Two open reader tabs
    // cannot independently decide that the same chapter has no history.
    const tx = db.transaction("history","readwrite");
    const store = tx.objectStore("history");
    const request = store.getAll();
    let failure;
    tx.oncomplete = () => resolve();
    tx.onabort = () => reject(failure || tx.error || new Error("History transaction aborted"));
    request.onsuccess = () => {
      try {
        const all = request.result;
        const unique = uniqueHistory(all);
        const existing = unique.find(h => h.chapterId === chapterId);
        const entry = { id: existing?.id || uid(), chapterId, title, record: record || null,
          openedAt: new Date().toISOString() };
        const retained = [entry, ...unique.filter(h => h.chapterId !== chapterId)].slice(0, MAX_HISTORY);
        const keep = new Set(retained.map(h => h.id));
        // add() on a new key fails closed rather than overwriting a collision.
        if (existing) store.put(entry); else store.add(entry);
        for (const previous of all) if (!keep.has(previous.id)) store.delete(previous.id);
      } catch(error) {
        failure = error;
        try { tx.abort(); } catch { reject(error); }
      }
    };
  });
}

export async function getHistory() {
  return uniqueHistory(await storage.getAll("history")).slice(0, MAX_HISTORY);
}

export async function getLastChapter() {
  const hist = await getHistory();
  return hist[0] || null;
}

export async function clearHistory() {
  await storage.clear("history");
}

/* --- Bookmarks --- */
export async function addBookmark(chapterId, heading, record) {
  const all = await storage.getAll("bookmarks");
  const exists = all.find(b => b.chapterId === chapterId && b.heading === (heading || null));
  if (exists) return exists;
  const bm = { id: uid(), chapterId, heading: heading || null, record: record || null, createdAt: new Date().toISOString() };
  await storage.put("bookmarks", bm);
  return bm;
}

export async function removeBookmark(id) {
  await storage.del("bookmarks", id);
}

export async function getBookmarks() {
  const all = await storage.getAll("bookmarks");
  return all.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
}

export async function isBookmarked(chapterId, heading) {
  const all = await storage.getAll("bookmarks");
  return all.find(b => b.chapterId === chapterId && b.heading === (heading || null)) || null;
}

/** Chapter button state understands null-heading and legacy title-heading marks. */
export async function isChapterBookmarked(chapterId, chapterTitle) {
  const all = await storage.getAll("bookmarks");
  return all.some(b=>chapterBookmarkMatches(b,chapterId,chapterTitle));
}

/** Decide and commit within the same IndexedDB transaction, including across
 *  tabs. Never remove a separate section bookmark on the same chapter. */
export async function toggleChapterBookmark(chapterId, chapterTitle, record) {
  if (typeof chapterId !== "string" || !chapterId) throw new Error("Invalid bookmarked chapter");
  const db = await storage.openDB();
  return new Promise((resolve,reject)=>{
    const tx = db.transaction("bookmarks","readwrite");
    let bookmarked=false, failure;
    tx.oncomplete=()=>resolve(bookmarked);
    tx.onabort=()=>reject(failure || tx.error || new Error("Bookmark transaction aborted"));
    const store=tx.objectStore("bookmarks");
    const request=store.getAll();
    request.onsuccess=()=>{
      try {
        const matches=request.result.filter(b=>chapterBookmarkMatches(b,chapterId,chapterTitle));
        bookmarked=matches.length===0;
        if (bookmarked) {
          // add() avoids silently overwriting an unrelated ID on collision.
          store.add({id:uid(),chapterId,heading:null,record:record||null,createdAt:new Date().toISOString()});
        } else {
          for (const bookmark of matches) store.delete(bookmark.id);
        }
      } catch(error) {
        failure=error;
        try {tx.abort();} catch {reject(error);}
      }
    };
  });
}

/* --- Notes --- */
export async function addNote(chapterId, text, heading, record) {
  const note = {
    id: uid(), chapterId, text, heading: heading || null, record: record || null,
    createdAt: new Date().toISOString(), updatedAt: new Date().toISOString()
  };
  await storage.put("notes", note);
  return note;
}

// Edit under one transaction so a simultaneous delete cannot resurrect a note.
// A supplied snapshot also prevents a second reader overwriting newer text.
export async function updateNote(id, text, expected=null) {
  const db=await storage.openDB();
  return new Promise((resolve,reject)=>{
    const tx=db.transaction("notes","readwrite");
    const store=tx.objectStore("notes"),request=store.get(id);
    let updated=null,failure;
    tx.oncomplete=()=>resolve(updated);
    tx.onabort=()=>reject(failure || tx.error || new Error("Note edit aborted"));
    request.onsuccess=()=>{
      try {
        const note=request.result;
        if (!note) return;
        if (expected && (note.updatedAt!==expected.updatedAt || note.text!==expected.text ||
            note.chapterId!==expected.chapterId || note.createdAt!==expected.createdAt)) {
          failure=new Error("Note changed in another reader");
          failure.code="NOTE_CONFLICT";
          tx.abort();
          return;
        }
        updated={...note,text,updatedAt:new Date().toISOString()};
        store.put(updated);
      } catch(error) {
        failure=error;
        try {tx.abort();} catch {reject(error);}
      }
    };
  });
}

export async function deleteNote(id) {
  await storage.del("notes", id);
}

export async function getNotes(chapterId) {
  const all = await storage.getAll("notes");
  const filtered = chapterId ? all.filter(n => n.chapterId === chapterId) : all;
  return filtered.sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt));
}

/* --- Highlights --- */
export async function addHighlight(chapterId, text, range, color) {
  const hl = { id: uid(), chapterId, text, range, color: color || "#f0d887", createdAt: new Date().toISOString() };
  await storage.put("highlights", hl);
  return hl;
}

export async function removeHighlight(id) {
  await storage.del("highlights", id);
}

export async function getHighlights(chapterId) {
  const all = await storage.getAll("highlights");
  return chapterId ? all.filter(h => h.chapterId === chapterId) : all;
}

/* --- Search History --- */
// Display and writes use one deterministic recency policy. In particular,
// repeated literal queries (ignoring surrounding whitespace) are one entry.
// Keep case and internal whitespace intact: the search UI owns query semantics.
export function uniqueSearchHistory(entries) {
  const seen=new Set();
  return entries.filter(entry=>entry && typeof entry.id==="string" && typeof entry.timestamp==="string" && Number.isFinite(Date.parse(entry.timestamp))).sort((a,b)=>(Date.parse(b.timestamp)-Date.parse(a.timestamp)) ||
    String(b.id).localeCompare(String(a.id))).filter(entry=>{
    const query=typeof entry.query==="string" ? entry.query.trim() : "";
    if (query.length<2 || seen.has(query)) return false;
    seen.add(query);return true;
  }).map(entry=>({...entry,query:entry.query.trim()}));
}

export async function addSearchHistory(query) {
  if (typeof query!=="string" || query.trim().length<2) throw new Error("Invalid search history query");
  const normalized=query.trim(),db=await storage.openDB();
  return new Promise((resolve,reject)=>{
    // Commit the refresh, deduplication and retention in one transaction. A
    // second tab cannot observe an intermediate history or duplicate a query.
    const tx=db.transaction("searchHistory","readwrite"),store=tx.objectStore("searchHistory");
    const request=store.getAll();
    let failure;
    tx.oncomplete=()=>resolve();
    tx.onabort=()=>reject(failure || tx.error || new Error("Search history transaction aborted"));
    request.onsuccess=()=>{
      try {
        const all=request.result,unique=uniqueSearchHistory(all);
        const existing=unique.find(entry=>entry.query===normalized);
        const entry={id:existing?.id || uid(),query:normalized,timestamp:new Date().toISOString()};
        const retained=[entry,...unique.filter(row=>row.query!==normalized)].slice(0,MAX_SEARCH_HISTORY);
        const keep=new Set(retained.map(row=>row.id));
        if(existing) store.put(entry); else store.add(entry);
        for(const previous of all) if(!keep.has(previous.id)) store.delete(previous.id);
      } catch(error) {
        failure=error;
        try {tx.abort();} catch {reject(error);}
      }
    };
  });
}

export async function getSearchHistory() {
  return uniqueSearchHistory(await storage.getAll("searchHistory")).slice(0,MAX_SEARCH_HISTORY);
}

/* --- Preferences --- */
export async function setPref(name, value) {
  await storage.put("preferences", { name, value });
}

export async function getPref(name, fallback) {
  const p = await storage.get("preferences", name);
  return p ? p.value : fallback;
}

/* --- Favorites --- */
export async function addFavorite(recordNumber) {
  await storage.put("favorites", { recordNumber, addedAt: new Date().toISOString() });
}

export async function removeFavorite(recordNumber) {
  await storage.del("favorites", recordNumber);
}

export async function getFavorites() {
  return storage.getAll("favorites");
}

export async function isRecordFavorited(recordNumber) {
  const number=favoriteNumber(recordNumber);
  if (!number) return false;
  return (await storage.getAll("favorites")).some(f=>favoriteNumber(f.recordNumber)===number);
}

// Treat the numeric, padded and MAT-prefixed variants as one logical record,
// while preserving the original key types of old imports until removal.
async function changeRecordFavorite(recordNumber, toggle) {
  const number=favoriteNumber(recordNumber);
  if (!number) throw new Error("Invalid favorite record");
  const db=await storage.openDB();
  return new Promise((resolve,reject)=>{
    const tx=db.transaction("favorites","readwrite");
    const store=tx.objectStore("favorites");
    const request=store.getAll();
    let marked=false,failure;
    tx.oncomplete=()=>resolve(marked);
    tx.onabort=()=>reject(failure || tx.error || new Error("Favorite transaction aborted"));
    request.onsuccess=()=>{
      try {
        const matches=request.result.filter(f=>favoriteNumber(f.recordNumber)===number);
        marked=toggle && matches.length===0;
        if (marked) store.add({recordNumber:number,addedAt:new Date().toISOString()});
        else for (const match of matches) store.delete(match.recordNumber);
      } catch(error) {
        failure=error;
        try {tx.abort();} catch {reject(error);}
      }
    };
  });
}
export const toggleRecordFavorite=number=>changeRecordFavorite(number,true);
export const removeRecordFavorite=number=>changeRecordFavorite(number,false);


/* --- Export / Import --- */
export async function exportReaderData() {
  const snapshot = await storage.getAllMany(READER_BACKUP_STORES);
  return JSON.stringify({ version: 1, exportedAt: new Date().toISOString(), ...snapshot }, null, 2);
}

export async function importReaderData(jsonStr) {
  const batches = prepareReaderBackup(jsonStr);
  await storage.putMany(batches);
  return true;
}

/* --- Reset Controls --- */
export async function clearTemporaryCache() { await storage.clear("translations"); await storage.clear("cacheMetadata"); }
export async function clearReadingPreferences() { await storage.clear("preferences"); }
export async function deleteAllData() { await storage.clearAll(); }
