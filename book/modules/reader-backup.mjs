/* Version-one reader backups: preflight all imported records before storage. */
const MAX_BACKUP_CHARS = 16 * 1024 * 1024;
const object = v => v !== null && typeof v === "object" && !Array.isArray(v);
const key = v => typeof v === "string" && v.length > 0 && v.length <= 4096;
const optionalText = v => v == null || typeof v === "string";
const date = v => typeof v === "string" && Number.isFinite(Date.parse(v));
const record = v => key(v) || (Number.isSafeInteger(v) && v >= 0);
const fields = {
  bookmarks: { key: "id", valid: b => key(b.id) && key(b.chapterId) &&
    optionalText(b.heading) && optionalText(b.record) && date(b.createdAt),
    allowed: ["id", "chapterId", "heading", "record", "createdAt"] },
  notes: { key: "id", valid: n => key(n.id) && key(n.chapterId) &&
    typeof n.text === "string" && optionalText(n.heading) && optionalText(n.record) &&
    date(n.createdAt) && date(n.updatedAt),
    allowed: ["id", "chapterId", "text", "heading", "record", "createdAt", "updatedAt"] },
  favorites: { key: "recordNumber", valid: f => record(f.recordNumber) && date(f.addedAt),
    allowed: ["recordNumber", "addedAt"] },
  readingPositions: { key: "chapterId", valid: p => key(p.chapterId) &&
    Number.isFinite(p.scrollPct) && p.scrollPct >= 0 && p.scrollPct <= 100 &&
    optionalText(p.anchor) && date(p.updatedAt),
    allowed: ["chapterId", "scrollPct", "anchor", "updatedAt"] },
  preferences: { key: "name", valid: p => key(p.name) && Object.hasOwn(p, "value"),
    allowed: ["name", "value"] },
  highlights: { key: "id", valid: h => key(h.id) && key(h.chapterId) &&
    typeof h.text === "string" && (h.range == null || object(h.range)) &&
    optionalText(h.color) && date(h.createdAt),
    allowed: ["id", "chapterId", "text", "range", "color", "createdAt"] },
  history: { key: "id", valid: h => key(h.id) && key(h.chapterId) &&
    typeof h.title === "string" && optionalText(h.record) && date(h.openedAt),
    allowed: ["id", "chapterId", "title", "record", "openedAt"] },
  searchHistory: { key: "id", valid: h => key(h.id) && typeof h.query === "string" && date(h.timestamp),
    allowed: ["id", "query", "timestamp"] },
};

export const READER_BACKUP_STORES = Object.freeze(Object.keys(fields));

export function prepareReaderBackup(jsonStr) {
  if (typeof jsonStr !== "string" || jsonStr.length > MAX_BACKUP_CHARS) {
    throw new Error("Reader backup is too large or not text");
  }
  const data = JSON.parse(jsonStr);
  if (!object(data) || data.version !== 1) throw new Error("Invalid import version");
  const batches = [];
  for (const [storeName, spec] of Object.entries(fields)) {
    if (!Object.hasOwn(data, storeName)) continue;
    const entries = data[storeName];
    if (!Array.isArray(entries)) throw new Error("Invalid backup section: " + storeName);
    const seen = new Set();
    const records = entries.map((entry, idx) => {
      if (!object(entry) || !spec.valid(entry)) {
        throw new Error("Invalid backup record: " + storeName + "[" + idx + "]");
      }
      const id = entry[spec.key];
      if (seen.has(id)) throw new Error("Duplicate backup key: " + storeName);
      seen.add(id);
      // Only the fields produced by the reader's version-one exporter
      // become persisted state, including optional compatibility fields.
      return Object.fromEntries(spec.allowed.filter(k => Object.hasOwn(entry, k)).map(k => [k, entry[k]]));
    });
    if (records.length) batches.push({ storeName, records });
  }
  return batches;
}
