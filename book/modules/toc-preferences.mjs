/* Persist only expanded TOC entries; storage remains optional. */
export function createTocPreferences(storage = () => localStorage) {
  // Preferences are optional; malformed or inaccessible storage must not
  // prevent a reader from browsing the authoritative content.
  const open = Object.create(null);
  try {
    const saved = JSON.parse(storage().getItem("mat-toc-open") || "{}");
    if (saved && typeof saved === "object" && !Array.isArray(saved)) {
      for (const [key, value] of Object.entries(saved)) if (value === true) open[key] = true;
    }
  } catch {}
  const persist = () => {
    try { storage().setItem("mat-toc-open", JSON.stringify(open)); } catch {}
  };
  const detailKeys = new Map();
  const remember = (detail, key) => {
    if (detail.open === (open[key] === true)) return;
    if (detail.open) open[key] = true;
    else delete open[key];
    persist();
  };
  const bindDetail = (detail, key) => {
    detailKeys.set(detail, key);
    detail.open = open[key] === true;
    detail.addEventListener("toggle", () => remember(detail, key));
  };
  // Bulk changes update storage synchronously, once, so delayed native
  // toggle events cannot undo Reset or reopen records on reloading.
  const setDetails = (details, expanded) => {
    for (const detail of details) {
      detail.open = expanded;
      const key = detailKeys.get(detail);
      if (expanded) open[key] = true;
      else delete open[key];
    }
  };
  // Native <details> changes its open property synchronously, then dispatches
  // a queued toggle event. A reload can occur before that event runs.
  // Capture the live state of every bound detail in one synchronous write
  // when the page goes into the background or is about to be left.
  const snapshot = () => {
    for (const [detail, key] of detailKeys) {
      if (detail.open) open[key] = true;
      else delete open[key];
    }
    persist();
  };
  return { open, persist, detailKeys, bindDetail, setDetails, snapshot };
}
