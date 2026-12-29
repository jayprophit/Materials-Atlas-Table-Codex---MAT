/* Resolve reader-owned navigation records without inventing chapter paths. */
import { canonicalId } from "../reader-core.mjs";

export function chapterBookmarkMatches(bookmark, chapterId, chapterTitle) {
  if (typeof bookmark?.chapterId !== "string" || canonicalId(bookmark.chapterId)!==canonicalId(chapterId)) return false;
  // Current chapter marks use null. Older readers stored the displayed
  // chapter title as heading; keep those reversible without removing
  // imported bookmarks with a different, section-specific heading.
  return bookmark.heading==null || bookmark.heading==="" || (typeof chapterTitle==="string" && bookmark.heading===chapterTitle);
}

export function favoriteNumber(recordNumber) {
  if (typeof recordNumber==="number") {
    if (!Number.isSafeInteger(recordNumber) || recordNumber<0 || recordNumber>9999) return null;
    return String(recordNumber).padStart(4,"0");
  }
  if (typeof recordNumber!=="string") return null;
  const match=/^(?:MAT:)?(\d{1,4})$/i.exec(recordNumber);
  return match ? match[1].padStart(4,"0") : null;
}

export function resolveFavorite(recordNumber,elements,hasChapter) {
  const number=favoriteNumber(recordNumber);
  const entry=number && elements.find(e=>e.number===number);
  return {
    label:number ? "MAT:"+number : String(recordNumber),
    chapter:entry && typeof entry.chapter==="string" && hasChapter(entry.chapter) ? entry.chapter : null,
    name:entry?.name || "",
  };
}
