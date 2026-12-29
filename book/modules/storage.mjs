/* MAT Reader: IndexedDB storage abstraction. */
const DB_NAME = "MATReaderDB";
const DB_VERSION = 1;

const STORES = [
  { name: "preferences", keyPath: "name" },
  { name: "readingPositions", keyPath: "chapterId" },
  { name: "history", keyPath: "id", indexes: [{ name: "timestamp", keyPath: "timestamp" }] },
  { name: "bookmarks", keyPath: "id", indexes: [{ name: "chapterId", keyPath: "chapterId" }, { name: "timestamp", keyPath: "timestamp" }] },
  { name: "notes", keyPath: "id", indexes: [{ name: "chapterId", keyPath: "chapterId" }, { name: "timestamp", keyPath: "timestamp" }] },
  { name: "highlights", keyPath: "id", indexes: [{ name: "chapterId", keyPath: "chapterId" }] },
  { name: "favorites", keyPath: "recordNumber" },
  { name: "searchHistory", keyPath: "id", indexes: [{ name: "timestamp", keyPath: "timestamp" }] },
  { name: "translations", keyPath: "contentHash" },
  { name: "cacheMetadata", keyPath: "buildId" },
  { name: "uiState", keyPath: "name" }
];

let dbInstance = null;

function openDB() {
  if (dbInstance) return Promise.resolve(dbInstance);
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = (e) => {
      const db = e.target.result;
      for (const s of STORES) {
        if (!db.objectStoreNames.contains(s.name)) {
          const store = db.createObjectStore(s.name, { keyPath: s.keyPath });
          for (const idx of s.indexes || []) {
            store.createIndex(idx.name, idx.keyPath, { unique: false });
          }
        }
      }
    };
    req.onsuccess = (e) => { dbInstance = e.target.result; resolve(dbInstance); };
    req.onerror = (e) => reject(e.target.error);
  });
}

async function get(storeName, key) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, "readonly");
    const req = tx.objectStore(storeName).get(key);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function put(storeName, value) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, "readwrite");
    const req = tx.objectStore(storeName).put(value);
    tx.oncomplete = () => resolve(req.result);
    tx.onabort = () => reject(tx.error || req.error || new Error("Reader write aborted"));
  });
}

// Commit the entire preflighted backup as one transaction. A request
// succeeding is not a commit; only transaction completion confirms writes.
async function putMany(batches) {
  if (!batches.length) return;
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(batches.map(b => b.storeName), "readwrite");
    let failure;
    tx.oncomplete = () => resolve();
    tx.onabort = () => reject(failure || tx.error || new Error("Reader backup transaction aborted"));
    try {
      for (const { storeName, records } of batches) {
        const target = tx.objectStore(storeName);
        for (const record of records) target.put(record);
      }
    } catch (error) {
      failure = error;
      // Synchronous failures (invalid keys, serialization) otherwise leave
      // already-enqueued writes live. Abort before reporting the error.
      try { tx.abort(); } catch { reject(error); }
    }
  });
}

async function del(storeName, key) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, "readwrite");
    const req = tx.objectStore(storeName).delete(key);
    tx.oncomplete = () => resolve();
    tx.onabort = () => reject(tx.error || req.error || new Error("Reader removal aborted"));
  });
}

async function getAll(storeName) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, "readonly");
    const req = tx.objectStore(storeName).getAll();
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

// A backup must observe all included stores in one read transaction, not
// a sequence of independently changing snapshots.
async function getAllMany(storeNames) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeNames, "readonly");
    const result = Object.create(null);
    let failure;
    tx.oncomplete = () => resolve(result);
    tx.onabort = () => reject(failure || tx.error || new Error("Reader backup snapshot aborted"));
    try {
      for (const name of storeNames) {
        const req = tx.objectStore(name).getAll();
        req.onsuccess = () => { result[name] = req.result; };
      }
    } catch (error) {
      failure = error;
      try { tx.abort(); } catch { reject(error); }
    }
  });
}

async function clear(storeName) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, "readwrite");
    const req = tx.objectStore(storeName).clear();
    tx.oncomplete = () => resolve();
    tx.onabort = () => reject(tx.error || req.error || new Error("Reader clear aborted"));
  });
}

async function clearAll() {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORES.map(s => s.name), "readwrite");
    for (const s of STORES) {
      tx.objectStore(s.name).clear();
    }
    tx.oncomplete = () => resolve();
    tx.onabort = () => reject(tx.error || new Error("Reader data clear aborted"));
  });
}

export const storage = { openDB, get, put, putMany, del, getAll, getAllMany, clear, clearAll, STORES };
