/* MAT Codex reader: routes, TOC, search, studio, galleries, 3D links, offline. */
import "./offline-policy.js";
import { createTocPreferences } from "./modules/toc-preferences.mjs";
import { createReaderPreferences, createSuggestionStorage } from "./modules/reader-preferences.mjs";
import { favoriteNumber, resolveFavorite } from "./modules/saved-navigation.mjs";
import { createReadingPositionTracker, scrollPercent, scrollTarget } from "./modules/reading-position.mjs";
import {
  esc, canonicalId, route, parseRoute, recordOf, laneLabels,
  renderDocument, searchDocuments, snippet,
} from "./reader-core.mjs";
import {
  savePosition, getPosition, addToHistory, getHistory,
  removeBookmark, getBookmarks, isChapterBookmarked, toggleChapterBookmark,
  addNote, updateNote, deleteNote, getNotes,
  addHighlight, removeHighlight, getHighlights,
  addSearchHistory, getSearchHistory,
  setPref, getPref, removeFavorite, getFavorites, isRecordFavorited, toggleRecordFavorite, removeRecordFavorite,
  exportReaderData, importReaderData, clearTemporaryCache, clearReadingPreferences, deleteAllData,
} from "./modules/reading-memory.mjs";
import { initSearch as initSearchMod } from "./modules/search.mjs";
import { initAtlas as initAtlasMod } from "./modules/atlas.mjs";
import { initCharts } from "./modules/charts.mjs";
import { glossaryLookup, normalizeTerm } from "./modules/glossary.mjs";

const $ = (id) => document.getElementById(id);
const GUIDE = ["Start here", "Front matter", "Foundations", "Data", "Methodology", "Visualization", "Index", "Governance", "Migration", "Back matter"];
const ATLAS = "Material Atlas Table";
const statusEl = $("book-status");
const say = (t) => { if (statusEl) statusEl.textContent = t; };
const preferences = createReaderPreferences();
const suggestions = createSuggestionStorage();
const savePreference = (key,value) => {
  if (!preferences.set(key,value)) say("Setting applies in this page only; browser storage is unavailable.");
};

let flat = [], byId = new Map(), legacy = [];
let searchDocs = [], searchById = new Map(), related = [];
let visuals = [], elements = [], identities = {}, periodic = { cells: [] }, russellData = {}, combinedData = {};
let currentId = "";
let chapterRequest=0;
let chapterReady=false;
let requestedAnchor="";
let routeRevision=0;
let activeSpeech = null;
const speechAvailable = () => "speechSynthesis" in window && "SpeechSynthesisUtterance" in window;
function syncSpeechButton() {
  const btn = $("speak-btn");
  if (btn) btn.disabled = !chapterReady || !speechAvailable();
}
function cancelSpeech(message = "") {
  // Invalidate the session before cancel(), which can dispatch old callbacks.
  activeSpeech = null;
  if (speechAvailable()) {
    speechSynthesis.cancel();
    $("speech-status").textContent = message;
  }
  $("read-sel-status").textContent = "";
  if (!chapterReady) $("read-sel-controls").hidden = true;
}
function beginSpeech() {
  cancelSpeech();
  const session = {};
  activeSpeech = session;
  return session;
}
let translationRequest = null;
function syncTranslationButton() {
  const btn = $("translate-btn");
  if (!btn) return;
  btn.disabled = !chapterReady || !!translationRequest;
  btn.textContent = translationRequest ? "Translating…" : "Translate prose";
}
function clearTranslation() {
  const previous = translationRequest;
  translationRequest = null;
  previous?.abort();
  $("page").querySelectorAll(".mt-text").forEach(n => n.remove());
  $("mt-note").hidden = true;
  syncTranslationButton();
}
const readingPosition = createReadingPositionTracker({save: savePosition});
let clearingReaderData=false, searchController=null;
const historyWrites=new Set();
const scrollElement = () => document.scrollingElement || document.documentElement;
const reportProgress = percent => { $("progress").style.width = percent + "%"; };
const goToScrollTop = top => window.scrollTo({top, left: 0, behavior: "instant"});
function leaveReadingPosition() {
  // Capture the departing viewport even when a native scroll event is
  // queued but has not yet been delivered.
  if (chapterReady) readingPosition.observe(scrollElement());
  void readingPosition.leave().catch(() => {});
}
function focusAnchor(anchor) {
  const target = anchor && document.getElementById(anchor);
  const page = $("page");
  if (!target || !page.contains(target)) return false;
  // Generated chapter headings may live inside collapsed sections.
  // Open ancestor details first so deep links and keyboard focus are visible.
  for (let parent = target.parentElement; parent && parent !== page; parent = parent.parentElement) {
    if (parent.matches("details")) parent.open = true;
  }
  target.focus({preventScroll:true});
  target.scrollIntoView({block:"start", behavior:"instant"});
  return true;
}

/* ---------- data ---------- */
async function getJSON(path, fallback) {
  try {
    const r = await fetch(path);
    if (!r.ok) throw new Error(r.status);
    return await r.json();
  } catch { return fallback; }
}

/* ---------- table of contents ---------- */
function chapterLink(doc) {
  const a = document.createElement("a");
  a.className = "toc-item";
  a.href = route(doc.id);
  a.textContent = doc.title;
  a.dataset.doc = doc.id;
  return a;
}
function markActive() {
  document.querySelectorAll(".toc-item").forEach((a) => {
    if (a.dataset.doc === currentId) a.setAttribute("aria-current", "page");
    else a.removeAttribute("aria-current");
  });
}
function buildTOC(manifest) {
  const toc = $("toc");
  toc.innerHTML = "";
  flat = [];
  byId = new Map();
  legacy = [];
  manifest.chapters.forEach((sec) => sec.items.forEach((it) => {
    const doc = { ...it, section: sec.section };
    flat.push(doc);
    byId.set(doc.id, doc);
    legacy.push(doc.id);
  }));
  const { open, persist, detailKeys, bindDetail, setDetails, snapshot } = createTocPreferences();

  // Material Atlas Table first: one nested folder per record, with a
  // second level grouped from actual subdirectories (no empty groups).
  // The main NNNN chapter always comes first.
  const atlas = document.createElement("div");
  atlas.innerHTML = `<div class="atlas-head"><h2>${esc(ATLAS)}</h2><div class="atlas-controls"><button class="atlas-btn" data-action="expand" title="Expand all records">Expand all</button><button class="atlas-btn" data-action="collapse" title="Collapse all records">Collapse all</button><button class="atlas-btn" data-action="clear" title="Clear saved TOC state">Reset</button></div></div>`;
  const GROUP_OF = [
    [/\/calculations\//, "Calculations"],
    [/\/data\//, "Data & Properties"],
    [/\/(images|diagrams)\//, "Visuals & Diagrams"],
    [/\/(tables|graphs)\//, "Tables & Graphs"],
    [/\/models\//, "3D Models"],
    [/\/experiments\//, "Processes & Experiments"],
    [/People-and-Intellectual-Lineage/, "People / Lineage"],
    [/\/relationships\//, "Relationships"],
    [/\/sources\//, "Sources & Evidence"],
    [/-(Schema-Validation|Migration-Audit|Visual-Specification)\.md$/, "Validation & Migration"],
  ];
  const groupOf = (d) => {
    const hit = GROUP_OF.find(([re]) => re.test("/" + d.id));
    return hit ? hit[1] : "Record Companion";
  };
  const aDocs = flat.filter((d) => d.section === ATLAS);
  let lastRec = "";
  let recDetails = null, recBox = null, groups = null, mainCount = 0;
  const flushRecord = () => { recDetails = recBox = groups = null; };
  aDocs.forEach((d) => {
    const rec = recordOf(d.id);
    const key = rec ? rec.number : "other";
    if (key !== lastRec) {
      lastRec = key;
      mainCount = 0;
      recDetails = document.createElement("details");
      recDetails.className = "atlas-record";
      const detail = recDetails;
      bindDetail(detail, "rec-" + key);
      const label = rec ? `${rec.number} · ${rec.name}` : "Annex";
      recDetails.innerHTML = `<summary>${esc(label)}</summary>`;
      // Manual opening acts as an accordion; explicit Expand All and
      // restoration of saved expanded records remain independent.
      detail.querySelector("summary").addEventListener("click", () => {
        if (!detail.open) {
          setDetails([...atlas.querySelectorAll("details.atlas-record")].filter(d => d !== detail), false);
          persist();
        }
      });
      recBox = document.createElement("div");
      recDetails.appendChild(recBox);
      groups = new Map();
      atlas.appendChild(recDetails);
    }
    const isMain = rec && d.id === `${rec.dir}/${key}-${rec.name.replace(/ /g, "-")}-${rec.symbol}.md`;
    if (isMain && mainCount === 0) {
      mainCount++;
      const b = chapterLink(d);
      b.classList.add("toc-main");
      recBox.appendChild(b);
      return;
    }
    const g = groupOf(d);
    if (!groups.has(g)) {
      const det = document.createElement("details");
      det.className = "atlas-sub";
      bindDetail(det, `rec-${key}-${g}`);
      det.innerHTML = `<summary>${esc(g)}</summary>`;
      const box = document.createElement("div");
      det.appendChild(box);
      groups.set(g, box);
      recBox.appendChild(det);
    }
    groups.get(g).appendChild(chapterLink(d));
  });
  flushRecord();
  toc.appendChild(atlas);

  // Expand/Collapse/Reset controls
  atlas.querySelectorAll(".atlas-btn").forEach((btn) => btn.addEventListener("click", () => {
    const action = btn.dataset.action;
    const allRecords = atlas.querySelectorAll("details.atlas-record");
    const allSubs = atlas.querySelectorAll("details.atlas-sub");
    if (action === "expand") {
      setDetails([...allRecords, ...allSubs], true);
    } else if (action === "collapse") {
      setDetails([...allRecords, ...allSubs], false);
    } else if (action === "clear") {
      setDetails(detailKeys.keys(), false);
      Object.keys(open).forEach((k) => delete open[k]);
    }
    persist();
  }));

  // Guide, Reference & Book Information: the ten supporting sections as one group.
  const guide = document.createElement("details");
  guide.id = "guide-group";
  bindDetail(guide, "guide");
  guide.innerHTML = `<summary>Guide, Reference &amp; Book Information</summary>`;
  manifest.chapters.forEach((sec) => {
    if (sec.section === ATLAS || !GUIDE.includes(sec.section)) return;
    const sub = document.createElement("details");
    bindDetail(sub, "sec-" + sec.section);
    sub.innerHTML = `<summary>${esc(sec.section)}</summary>`;
    const box = document.createElement("div");
    flat.filter((d) => d.section === sec.section).forEach((d) => box.appendChild(chapterLink(d)));
    sub.appendChild(box);
    guide.appendChild(sub);
  });
  // Anything unexpected stays visible outside the guide group.
  manifest.chapters.forEach((sec) => {
    if (sec.section === ATLAS || GUIDE.includes(sec.section)) return;
    const h = document.createElement("div");
    h.className = "atlas-head";
    h.innerHTML = `<h2>${esc(sec.section)}</h2>`;
    toc.appendChild(h);
    flat.filter((d) => d.section === sec.section).forEach((d) => toc.appendChild(chapterLink(d)));
  });
  toc.appendChild(guide);
  $("count").textContent = `${flat.length} chapters · ${elements.length || ""} records`;
  // Preserve native summary pointer and keyboard behavior. The synchronous
  // lifecycle snapshot closes the gap between its default action and the
  // asynchronous toggle event without changing focus or intercepting inputs.
  window.addEventListener("pagehide", snapshot);
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") snapshot();
  });
}

/* ---------- chapter view ---------- */
function laneOf(doc) {
  return (searchById.get(doc.id) || {}).lane || "core";
}
function fillIdentity(doc) {
  const box = $("identity");
  box.innerHTML = "";
  const rec = recordOf(doc.id);
  if (!rec) return;
  const ident = identities[rec.number] || {};
  const lane = laneOf(doc);
  const sym = document.createElement("div");
  sym.className = "identity-symbol";
  sym.innerHTML = `<small>MAT · ${esc(rec.number)}</small>${esc(ident.symbol || rec.symbol || "")}`;
  const name = document.createElement("div");
  const rows = [
    ident.record_class ? esc(ident.record_class.replace(/_/g, " ")) : "",
    ident.status ? `Status: ${esc(ident.status.replace(/-/g, " "))}` : "",
    ident.migration ? `Migration: ${esc(ident.migration.replace(/-/g, " "))}` : "",
  ].filter(Boolean).join(" · ");
  name.innerHTML = `<div class="identity-name">${esc(ident.name || rec.name)}</div>` +
    `<div class="identity-desc">${rows}</div> ` +
    `<span class="evidence-label ${lane}">${laneLabels[lane]}</span>`;
  box.append(sym, name);
}
function fillGlance(doc) {
  const box = $("at-glance");
  box.innerHTML = "";
  const rec = recordOf(doc.id);
  if (!rec) return;
  const ident = identities[rec.number];
  if (!ident) return;
  const nums = [];
  if (ident.z) nums.push(["Atomic number", String(ident.z)]);
  if (ident.weight) nums.push(["Standard weight", ident.weight]);
  nums.push(["Tables", String(ident.tables)], ["Graphs", String(ident.graphs)],
    ["3D models", String(ident.models)], ["Calculations", String(ident.calculations)]);
  const g = document.createElement("div");
  g.className = "glance";
  g.innerHTML = `<h2>At a glance</h2><div class="key-numbers">` +
    nums.map(([k, v]) => `<div class="key-number"><small>${esc(k)}</small><strong>${esc(v)}</strong></div>`).join("") +
    `</div><p>Record values only — empty slots are shown as pending, never filled in.</p>`;
  box.appendChild(g);
}
function fillContext(doc) {
  const lane = laneOf(doc);
  const el = $("page-context");
  const notes = {
    core: "<strong>MAT Core Data.</strong> Reference properties, conditions and traceable sources. Collection membership is not a scientific validation result; individual values retain their evidence and review status.",
    research: "<strong>Research / Emerging.</strong> Models, predictions or developing results — validation limits apply.",
    claims: "<strong>Historical / Alternative / Claims.</strong> Preserved with provenance; not established measurement.",
  };
  el.className = "page-context " + (lane === "core" ? "" : lane);
  el.innerHTML = notes[lane];
}
function fillSummary(doc, outline) {
  const box = $("chapter-summary");
  box.innerHTML = "";
  const tops = outline.filter((o) => o.level <= 2).slice(0, 10);
  if (!tops.length) return;
  box.innerHTML = `<h2>In this chapter</h2><ul>` +
    tops.map((o) => `<li><a href="${route(doc.id, o.id)}">${esc(o.text.slice(0, 80))}</a></li>`).join("") + `</ul>`;
}
function fillSupplement(doc) {
  const sup = $("supplement");
  sup.innerHTML = "";
  const rec = recordOf(doc.id);
  // Record visuals gallery (GENERATED SVGs render; pending slots listed honestly).
  if (rec) {
    const entry = visuals.find((v) => v.record === rec.number);
    if (entry) {
      const gen = entry.items.filter((it) => it.found && /\.svg$/i.test(it.file));
      const pend = entry.items.filter((it) => !it.found);
      if (gen.length || pend.length) {
        const s = document.createElement("section");
        s.setAttribute("aria-label", "Record visuals");
        let html = `<h2>Record visuals — ${esc(rec.number)}</h2>`;
        if (gen.length) html += `<div class="vis-grid">` + gen.map((it) => {
          const cap = it.file.replace(/^.*-(FIG|DIAGRAM|GRAPH)-/, "").replace(/\.svg$/i, "").replace(/-/g, " ");
          return `<figure class="vis-cell"><button class="visual-open" type="button" aria-label="Open ${esc(cap)} in image viewer"><img src="../${entry.dir}/${it.path}${it.file}" alt="${esc(it.alt || cap)}"><figcaption>${esc(cap)}</figcaption></button></figure>`;
        }).join("") + `</div>`;
        if (pend.length) html += `<details class="vis-pend"><summary>Pending visuals (${pend.length}) — not yet generated</summary><ul>` +
          pend.map((it) => `<li>${esc(it.file)} — <em>${esc(String(it.status).replace(/-/g, " "))}</em></li>`).join("") + `</ul></details>`;
        s.innerHTML = html;
        sup.appendChild(s);
      }

    }
  }
  // External resources: encyclopedia, papers, video, chapter citations.
  {
    const sdoc = searchById.get(doc.id) || {};
    let topic = doc.title.replace(/^[0-9—\s–-]+/, "").split("—")[0].split(":")[0].trim();
    if (rec && rec.number !== "0000") topic = rec.name;
    if (rec && topic && !/^(MAT|G000|SRC|CALC|TEST)/i.test(topic)) {
      const q = encodeURIComponent(topic + " element");
      const items = [
        [`Wikipedia — ${topic}`, `https://en.wikipedia.org/wiki/Special:Search?search=${encodeURIComponent(topic)}`],
        [`Research papers — ${topic}`, `https://scholar.google.com/scholar?q=${q}`],
        [`Videos — ${topic}`, `https://www.youtube.com/results?search_query=${q}`],
        ...(sdoc.dois || []).slice(0, 4).map((d) => [`Citation ${d.slice(0, 34)}…`, `https://doi.org/${d}`]),
      ];
      const s = document.createElement("section");
      s.setAttribute("aria-label", "External resources");
      s.innerHTML = `<h2>External resources — ${esc(topic)}</h2><p class="tool-note">These links leave this book.</p><div class="related-links">` +
        items.map(([t, u]) => `<a href="${esc(u)}" target="_blank" rel="noopener noreferrer">${esc(t)} ↗</a>`).join("") + `</div>`;
      sup.appendChild(s);
    }
  }
  // Related chapters + local suggestions.
  {
    const idx = flat.findIndex((d) => d.id === doc.id);
    const ids = (related[idx] || []).slice(0, 4).map(Number).filter((j) => flat[j]);
    const s = document.createElement("section");
    s.setAttribute("aria-label", "Recommended and suggestions");
    let html = ids.length ? `<h2>Recommended next</h2><div class="related-links">` +
      ids.map((j) => `<a href="${route(flat[j].id)}">${esc(flat[j].title)}</a>`).join("") + `</div>` : "";
    html += `<details class="suggestions"><summary>Suggest a correction or addition (kept in this browser)</summary>
      <label>Your suggestion<textarea id="sugg" rows="3"></textarea></label>
      <div class="button-row"><button id="sugg-save">Save</button><button id="sugg-copy">Copy all</button></div>
      <ul id="sugg-list"></ul></details>`;
    s.innerHTML = html;
    sup.appendChild(s);
    const renderSugg = () => {
      const saved = suggestions.read();
      $("sugg-list").replaceChildren();
      $("sugg-save").disabled = !saved.ok;
      $("sugg-copy").disabled = !saved.ok && saved.raw===null;
      if (!saved.ok) {
        const notice = document.createElement("li");
        notice.textContent = saved.raw===null
          ? "Browser suggestions are unavailable; your chapter remains readable."
          : "Saved suggestions could not be read. The original has not been changed; Copy all can recover the raw text.";
        $("sugg-list").appendChild(notice);
        return;
      }
      for (const text of saved.data[doc.id] || []) {
        const item = document.createElement("li");
        item.textContent = text;
        $("sugg-list").appendChild(item);
      }
    };
    renderSugg();
    $("sugg-save").onclick = () => {
      const t = $("sugg").value.trim();
      if (!t) return;
      if (!suggestions.append(doc.id, `${new Date().toISOString().slice(0, 10)}: ${t}`)) {
        say("Suggestion was not saved. Your text is still in the input.");
        renderSugg();
        return;
      }
      $("sugg").value = "";
      renderSugg();
      say("Suggestion saved in this browser.");
    };
    $("sugg-copy").onclick = async () => {
      const saved = suggestions.read();
      const text = saved.ok ? JSON.stringify(saved.data,null,2) : saved.raw;
      try {
        if (text===null || !navigator.clipboard?.writeText) throw new Error("Clipboard unavailable");
        await navigator.clipboard.writeText(text);
        say("Suggestions copied.");
      } catch { say("Could not copy suggestions; nothing was deleted."); }
    };
  }
}
function enhanceChapterSections() {
  const page = $("page");
  const headings = [...page.children].filter((element) => element.matches("h2"));
  headings.forEach((heading, index) => {
    const parent = heading.parentNode;
    let next = heading.nextSibling;
    const details = document.createElement("details");
    details.className = "chapter-section";
    details.open = index === 0;
    const summary = document.createElement("summary");
    summary.appendChild(heading);
    details.appendChild(summary);
    while (next && !(next.nodeType === 1 && next.matches("h2"))) {
      const current = next;
      next = next.nextSibling;
      details.appendChild(current);
    }
    parent.insertBefore(details, next);
  });
}

function initVisualViewer() {
  const dlg = $("visual-dialog");
  const image = $("visual-image");
  const title = $("visual-title");
  const caption = $("visual-caption");
  const download = $("visual-download");
  const newTab = $("visual-new");
  let scale = 1;
  const update = () => { image.style.transform = `scale(${scale})`; image.dataset.zoom = `${Math.round(scale * 100)}%`; };
  const fit = () => {
    const stage = image.parentElement;
    if (!image.naturalWidth || !image.naturalHeight) return;
    scale = Math.min(1, (stage.clientWidth - 36) / image.naturalWidth, (stage.clientHeight - 36) / image.naturalHeight);
    update();
  };
  const open = (source) => {
    const sourceImage = source.querySelector("img") || source;
    const label = source.querySelector("figcaption")?.textContent?.trim() || sourceImage.alt || "Image";
    title.textContent = label;
    caption.textContent = sourceImage.alt && sourceImage.alt !== label ? sourceImage.alt : "Use the controls to zoom, fit, download, or open the original visual.";
    image.src = sourceImage.currentSrc || sourceImage.src;
    image.alt = sourceImage.alt || label;
    download.href = image.src;
    newTab.href = image.src;
    scale = 1;
    image.onload = fit;
    update();
    dlg.showModal();
  };
  $("page").addEventListener("click", (event) => {
    const target = event.target.closest("img");
    if (target && !target.closest("canvas")) { event.preventDefault(); open(target); }
  });
  $("supplement").addEventListener("click", (event) => {
    const target = event.target.closest(".visual-open");
    if (target) { event.preventDefault(); open(target); }
  });
  $("periodic-dialog")?.addEventListener("click", (event) => {
    const target = event.target.closest?.(".visual-open");
    if (target) { event.preventDefault(); open(target); }
  });
  document.addEventListener("click", (event) => {
    const target = event.target.closest?.("#periodic-dialog .visual-open");
    if (target) { event.preventDefault(); open(target); }
  });
  document.querySelectorAll("#periodic-dialog .visual-open").forEach((target) => {
    target.addEventListener("click", (event) => { event.preventDefault(); open(target); });
  });
  $("visual-close").onclick = () => dlg.close();
  dlg.addEventListener("click", (event) => { if (event.target === dlg) dlg.close(); });
  dlg.querySelectorAll("[data-visual-action]").forEach((button) => button.addEventListener("click", () => {
    const action = button.dataset.visualAction;
    if (action === "zoom-in") scale = Math.min(4, scale + 0.25);
    if (action === "zoom-out") scale = Math.max(0.25, scale - 0.25);
    if (action === "reset") scale = 1;
    if (action === "fit") fit();
    update();
  }));
  image.addEventListener("wheel", (event) => { event.preventDefault(); scale = Math.max(0.25, Math.min(4, scale + (event.deltaY < 0 ? 0.15 : -0.15))); update(); }, { passive: false });
}
function fillPagers(doc) {
  const i = flat.findIndex((d) => d.id === doc.id);
  const set = (el, j, label) => {
    const a = $(el);
    if (j < 0 || j >= flat.length) { a.removeAttribute("href"); a.innerHTML = ""; return; }
    a.href = route(flat[j].id);
    a.innerHTML = `<small>${label}</small>${esc(flat[j].title)}`;
  };
  set("prev", i - 1, "Previous page");
  set("next", i + 1, "Next page");
  // Element pager across main record chapters only.
  const mains = elements.map((e) => e.chapter);
  const k = mains.indexOf(doc.id);
  const pe = $("prev-element"), ne = $("next-element");
  const eset = (a, m, label) => {
    if (m < 0 || m >= mains.length) { a.removeAttribute("href"); a.innerHTML = ""; return; }
    a.href = route(mains[m]);
    a.innerHTML = `<small>${label}</small>${esc(elements[m].number + " · " + elements[m].name)}`;
  };
  eset(pe, k - 1, "Previous element");
  eset(ne, k + 1, "Next element");
  document.querySelector(".element-pager").hidden = k < 0;
}
function typeset() {
  try {
    const p = window.MathJax?.typesetPromise?.();
    if (p?.catch) p.catch(() => {});
  } catch {}
}
async function showChapter(id, anchor) {
  const doc = byId.get(canonicalId(id));
  if (!doc) { location.hash = "#cover"; return; }
  leaveReadingPosition();
  const request=++chapterRequest;
  chapterReady = false;
  closeNoteEditor();
  syncNoteButton();
  requestedAnchor = anchor || "";
  currentId = doc.id;
  updateBookmarkBtn();
  updateFavoriteBtn();
  reportProgress(0);
  goToScrollTop(0);
  markActive();
  $("cover").hidden = true;
  $("content").hidden = false;
  clearTranslation();
  cancelSpeech();
  syncSpeechButton();
  $("crumb").innerHTML = `${esc(doc.section)} · ${esc(doc.title)} <span class="evidence-label ${laneOf(doc)}">${laneLabels[laneOf(doc)]}</span>`;
  $("source-link").href = "../" + doc.id;
  $("studio-chapter").textContent = doc.title;
  fillIdentity(doc);
  fillContext(doc);
  fillGlance(doc);
  const page = $("page");
  page.setAttribute("aria-busy", "true");
  page.innerHTML = "<p>Loading…</p>";
  $("jump").innerHTML = '<option value="">On this page</option>';
  let loaded = false;
  try {
    const res = await fetch(doc.path);
    if (!res.ok) throw new Error(res.status);
    const source=await res.text();
    if(request!==chapterRequest)return;
    const { html, outline } = renderDocument(source, doc.id, { docs: flat });
    page.innerHTML = html;
    enhanceChapterSections();
    const jump = $("jump");
    jump.innerHTML = `<option value="">On this page</option>`;
    outline.forEach((o) => {
      const op = document.createElement("option");
      op.value = o.id;
      op.textContent = `${"–".repeat(Math.max(0, o.level - 1))} ${o.text.slice(0, 70)}`;
      jump.appendChild(op);
    });
    jump.onchange = () => {
      if (jump.value) {
        const destination = route(doc.id, jump.value);
        if (location.hash === destination) focusAnchor(jump.value);
        else location.hash = destination;
      }
      jump.value = "";
    };
    fillSummary(doc, outline);
    loaded = true;
  } catch {
    if(request!==chapterRequest)return;
    page.innerHTML = "<p><em>Could not load this chapter. Is the preview server running?</em></p>";
    $("chapter-summary").innerHTML = "";
  }
  page.setAttribute("aria-busy", "false");
  fillSupplement(doc);
  fillPagers(doc);
  renderCodexOverview(doc);
  renderMediaPlaceholders(doc);
  renderEvidencePanel(doc);
  renderDiscoveryLinks(doc);
  document.title = `${doc.title} — MAT Codex`;
  typeset();
  if (!loaded) {
    say(`Could not open ${doc.title}`);
    return;
  }
  say(`Opened ${doc.title}`);
  chapterReady = true;
  syncNoteButton();
  syncTranslationButton();
  syncSpeechButton();
  // The reader scrolls the document, not the unconstrained #reader element.
  // A new chapter starts at its beginning unless an explicit section exists.
  goToScrollTop(0);
  if (!requestedAnchor || !focusAnchor(requestedAnchor)) $("reader").focus({ preventScroll: true });
  if (!clearingReaderData) readingPosition.enter(doc.id, scrollElement());
  reportProgress(scrollPercent(scrollElement()) ?? 0);
  /* Reading memory: record history + restore position. An explicit section,
     a newer route or user scrolling always wins over delayed storage. */
  if (!clearingReaderData) {
    const write=addToHistory(doc.id,doc.title,recordOf(doc.id)?.number||null);
    historyWrites.add(write);
    write.catch(()=>{}).finally(()=>historyWrites.delete(write));
  }
  updateBookmarkBtn();
  updateFavoriteBtn();
  if (!requestedAnchor) {
    const revision = routeRevision;
    const initialTop = scrollElement().scrollTop;
    getPosition(doc.id).then((pos) => {
      const scroller = scrollElement();
      if (clearingReaderData || request !== chapterRequest || revision !== routeRevision || requestedAnchor ||
          readingPosition.hasChanged() || Math.abs(scroller.scrollTop - initialTop) > 1) return;
      if (pos && Number.isFinite(pos.scrollPct)) {
        goToScrollTop(scrollTarget(scroller, pos.scrollPct));
        readingPosition.rebase(scroller);
        reportProgress(scrollPercent(scroller) ?? 0);
      }
    }).catch(() => {});
  }
}
function showCover() {
  leaveReadingPosition();
  chapterRequest++;
  chapterReady = false;
  closeNoteEditor();
  syncNoteButton();
  requestedAnchor = "";
  currentId = "";
  clearTranslation();
  cancelSpeech();
  syncSpeechButton();
  updateBookmarkBtn();
  updateFavoriteBtn();
  markActive();
  $("content").hidden = true;
  $("cover").hidden = false;
  document.title = "MAT Codex — Materials Atlas Table";
  reportProgress(0);
  goToScrollTop(0);
  renderCoverHistory();
  renderMyReading();
}
function routeFromHash() {
  routeRevision++;
  const r = parseRoute(location.hash, legacy);
  if (!r || !r.id) { showCover(); return; }
  if (r.id !== currentId) showChapter(r.id, r.anchor);
  else {
    requestedAnchor = r.anchor || "";
    // A hash change during loading is applied when that chapter renders.
    if (chapterReady && requestedAnchor) focusAnchor(requestedAnchor);
  }
}

/* ---------- search ---------- */
/* ---------- search (delegated to modules/search.mjs) ---------- */
function initSearch() {
  searchController=initSearchMod({ $, searchDocs, related, flat, route: (id) => route(id), onHistoryChanged: renderMyReading });
}

/* ---------- studio: speech + translation ---------- */
function initStudio() {
  const voiceSel = $("voice"), rateSel = $("rate"), langSel = $("lang");
  if (!voiceSel || !rateSel || !langSel) return;
  rateSel.value = preferences.get("mat-rate");
  langSel.value = preferences.get("mat-lang");
  voiceSel.onchange = () => savePreference("mat-voice", voiceSel.value);
  rateSel.onchange = () => savePreference("mat-rate", rateSel.value);
  langSel.onchange = () => { clearTranslation(); savePreference("mat-lang", langSel.value); };
  function pickVoices() {
    if (!speechAvailable()) {
      $("speak-btn").disabled = true;
      $("speech-status").textContent = "Speech synthesis is not supported in this browser.";
      return;
    }
    const vs = speechSynthesis.getVoices().sort((a, b) => a.lang.localeCompare(b.lang));
    voiceSel.innerHTML = vs.map((v) =>
      `<option value="${esc(v.voiceURI)}">${esc(v.lang + " — " + v.name)}${v.default ? " ★" : ""}</option>`).join("") ||
      `<option value="">(no voices installed)</option>`;
    const saved = preferences.get("mat-voice");
    if (saved && [...voiceSel.options].some((o) => o.value === saved)) voiceSel.value = saved;
    else if (vs.find(v=>v.default)) voiceSel.value = vs.find(v=>v.default).voiceURI;
    voiceSel.title = `${vs.length} voices across ${new Set(vs.map((v) => v.lang)).size} languages`;
  }
  if (speechAvailable()) {
    pickVoices();
    speechSynthesis.onvoiceschanged = pickVoices;
  } else pickVoices();
  window.addEventListener("mat-preferences-reset", () => {
    rateSel.value = preferences.get("mat-rate");
    langSel.value = preferences.get("mat-lang");
    clearTranslation();
    cancelSpeech();
    pickVoices();
  });
  syncSpeechButton();
  $("speak-btn")?.addEventListener("click", () => {
    if (!chapterReady || !speechAvailable()) return;
    const session = beginSpeech();
    const mtLang = (!$("mt-note").hidden && langSel.value) || "";
    const vs = speechSynthesis.getVoices();
    let v = vs.find((x) => x.voiceURI === voiceSel.value);
    if (mtLang && (!v || !v.lang.toLowerCase().startsWith(mtLang.split("-")[0].toLowerCase()))) {
      v = vs.find((x) => x.lang.toLowerCase().startsWith(mtLang.split("-")[0].toLowerCase())) || v;
    }
    const text = ($("crumb").textContent || "") + ". " + $("page").innerText.slice(0, 20000);
    const queue = (text.match(/[^.!?]+[.!?]+|\S.{0,200}[.!? ]/g) || [text]).filter((c) => c.trim().length > 1).slice(0, 400);
    $("speech-status").textContent = `Reading aloud (${queue.length} passages).`;
    const next = () => {
      if (activeSpeech !== session) return;
      if (!queue.length) {
        activeSpeech = null;
        $("speech-status").textContent = "Finished reading.";
        return;
      }
      const u = new SpeechSynthesisUtterance(queue.shift());
      if (v) { u.voice = v; u.lang = v.lang; }
      else if (mtLang) u.lang = mtLang;
      u.rate = parseFloat(rateSel.value || "1");
      u.onend = next;
      u.onerror = () => {
        if (activeSpeech !== session) return;
        activeSpeech = null;
        $("speech-status").textContent = "Speech was interrupted.";
      };
      speechSynthesis.speak(u);
    };
    next();
  });
  $("stop-btn")?.addEventListener("click", () => {
    cancelSpeech("Stopped.");
  });
  syncTranslationButton();
  $("translate-btn")?.addEventListener("click", async () => {
    if (!chapterReady || translationRequest) return;
    const lang = langSel.value;
    if (!lang) { langSel.focus(); return; }
    clearTranslation();
    const request = new AbortController();
    translationRequest = request;
    const current = () => translationRequest === request && !request.signal.aborted;
    syncTranslationButton();
    try {
      const paras = [...document.querySelectorAll("#page p, #page li, #page h1, #page h2, #page h3")].slice(0, 60);
      for (const el of paras) {
        if (!current()) return;
        const q = el.innerText.trim().slice(0, 450);
        if (q.length < 2) continue;
        const r = await fetch("https://api.mymemory.translated.net/get?q=" + encodeURIComponent(q) + "&langpair=en|" + encodeURIComponent(lang), { signal: request.signal });
        if (!current()) return;
        if (!r.ok) throw new Error("HTTP " + r.status);
        const j = await r.json();
        if (!current()) return;
        const tr = j?.responseData?.translatedText;
        if (typeof tr === "string" && tr.toLowerCase() !== q.toLowerCase()) {
          const d = document.createElement("div");
          d.className = "mt-text";
          d.lang = lang;
          d.dir = "auto";
          d.innerText = tr;
          el.after(d);
        }
        await new Promise((res) => setTimeout(res, 350));
      }
      if (!current()) return;
      $("mt-note").hidden = false;
      $("mt-note").innerHTML = "<em>Machine translation — the English source remains authoritative.</em>";
    } catch {
      if (!current()) return;
      $("page").querySelectorAll(".mt-text").forEach(n => n.remove());
      $("mt-note").hidden = false;
      $("mt-note").innerHTML = "<em>Translation unavailable (network or quota). English source unchanged.</em>";
    } finally {
      if (current()) {
        translationRequest = null;
        syncTranslationButton();
      }
    }
  });
  $("clear-translation")?.addEventListener("click", clearTranslation);
}

/* ---------- periodic table + cover ---------- */
function elementChapter(number) {
  return (elements.find((e) => e.number === number) || {}).chapter || "";
}
function initAtlas() {
  // Cover element cards.
  const cards = $("element-cards");
  if (!cards) return;
  cards.innerHTML = "";
  const periodicByZ = new Map((periodic.cells || []).filter((cell) => cell.z).map((cell) => [cell.z, cell]));
  elements.forEach((e) => {
    const a = document.createElement("a");
    a.className = "element-card";
    a.dataset.search = `${e.number} ${e.z || ""} ${e.symbol} ${e.name}`.toLowerCase();
    a.href = route(e.chapter);
    a.innerHTML = `<small>${esc(e.number)}${e.z ? " · Z " + e.z : ""}</small><strong>${esc(e.symbol)}</strong><span>${esc(e.name)}</span>`;
    const cell = periodicByZ.get(Number(e.z));
    if (cell?.f) {
      a.classList.add("f-block");
      a.style.gridColumn = String(3 + cell.fOrder);
      a.style.gridRow = String(cell.f === "lanthanide" ? 9 : 10);
    } else if (cell?.group && cell?.period) {
      a.style.gridColumn = String(cell.group);
      a.style.gridRow = String(cell.period);
    } else {
      a.classList.add("atlas-origin");
      a.style.gridColumn = "1 / -1";
      a.style.gridRow = "11";
    }
    cards.appendChild(a);
  });
  const filter = $("atlas-filter");
  const filterStatus = $("atlas-filter-status");
  filter?.addEventListener("input", () => {
    const query = filter.value.trim().toLowerCase();
    let visible = 0;
    cards.querySelectorAll(".element-card").forEach((card) => {
      const matches = !query || card.dataset.search.includes(query);
      card.hidden = !matches;
      if (matches) visible++;
    });
    if (filterStatus) filterStatus.textContent = query ? `${visible} matching ${visible === 1 ? "entry" : "entries"}` : `${elements.length} entries`;
  });
  $("record-count").textContent = elements.length;
  const zs = elements.filter((e) => e.z).map((e) => parseInt(e.number, 10));
  if (zs.length) {
    const lo = Math.min(...zs);
    const hi = Math.max(...zs);
    $("cover-range").textContent = `${String(lo).padStart(4, "0")}–${String(hi).padStart(4, "0")}`;
  }
  const origin = identities["0000"];
  if (origin && origin.status) $("cover-origin").textContent = `origin reference · ${origin.status.toLowerCase().replace(/-/g, " ")}`;
  const howto = flat.find((d) => d.id.endsWith("03-How-to-Use-MAT-Codex.md"));
  if (howto) $("guide-link").href = route(howto.id);
  $("start-btn")?.addEventListener("click", () => { const c = elementChapter("0000") || (flat.find((d) => d.section === ATLAS) || {}).id; if (c) location.hash = route(c); });

  // Periodic grid: 118-element layout with heatmap support.
  const grid = $("periodic-grid");
  grid.innerHTML = "";
  const elByZ = new Map(elements118.map((e) => [e.z, e]));
  const allCells = periodic.cells || [];

  function heatClass(val, min, max) {
    if (val == null || val === 0) return "";
    const norm = Math.min(1, Math.max(0, (val - min) / (max - min || 1)));
    return "heat-" + Math.ceil(norm * 7);
  }

  function buildGrid(mode) {
    grid.innerHTML = "";
    let vals = [];
    if (mode) {
      vals = elements118.map((e) => e[mode]).filter((v) => v != null && v !== 0);
    }
    const min = vals.length ? Math.min(...vals) : 0;
    const max = vals.length ? Math.max(...vals) : 1;

    allCells.filter((c) => !c.f).forEach((c) => {
      const el = elByZ.get(c.z);
      const cell = document.createElement(c.published ? "a" : "span");
      cell.className = "periodic-cell";
      if (mode && el) {
        const hc = heatClass(el[mode], min, max);
        if (hc) cell.classList.add(hc);
      }
      cell.style.gridColumn = String(c.group);
      cell.style.gridRow = String(c.period);
      if (c.published) cell.href = route(c.chapter);
      else cell.setAttribute("aria-disabled", "true");
      cell.innerHTML = `<small>${c.z}</small><strong>${esc(c.symbol)}</strong>`;
      cell.title = c.published ? `${c.mat} · ${esc(c.name)}` : `${esc(c.name)} (Z ${c.z}) — baseline element`;
      cell.dataset.z = c.z;
      cell.addEventListener("click", (e) => { if (!c.published) { e.preventDefault(); showDossier(c.z); } });
      grid.appendChild(cell);
    });
    ["lanthanide", "actinide"].forEach((series, r) => {
      const label = document.createElement("div");
      label.className = "f-block-label";
      label.style.gridColumn = "1 / 3";
      label.style.gridRow = String(9 + r);
      label.textContent = series === "lanthanide" ? "Lanthanides" : "Actinides";
      grid.appendChild(label);
      allCells.filter((c) => c.f === series).forEach((c) => {
        const el = elByZ.get(c.z);
        const cell = document.createElement(c.published ? "a" : "span");
        cell.className = "periodic-cell f-block";
        if (mode && el) {
          const hc = heatClass(el[mode], min, max);
          if (hc) cell.classList.add(hc);
        }
        cell.style.gridColumn = String(3 + c.fOrder);
        cell.style.gridRow = String(9 + r);
        if (c.published) cell.href = route(c.chapter);
        else cell.setAttribute("aria-disabled", "true");
        cell.innerHTML = `<small>${c.z}</small><strong>${esc(c.symbol)}</strong>`;
        cell.title = c.published ? `${c.mat} · ${esc(c.name)}` : `${esc(c.name)} (Z ${c.z}) — baseline element`;
        cell.dataset.z = c.z;
        cell.addEventListener("click", (e) => { if (!c.published) { e.preventDefault(); showDossier(c.z); } });
        grid.appendChild(cell);
      });
    });
  }
  buildGrid("");

  // Heatmap mode switcher.
  $("heatmap-mode").onchange = (e) => buildGrid(e.target.value || null);

  // Element dossier (expandable details for unpublished elements).
  function showDossier(z) {
    const el = elByZ.get(z);
    const dossier = $("element-dossier");
    if (!el) { dossier.hidden = true; return; }
    dossier.hidden = false;
    const status = el.recordStatus === "CURATED" ? "Full MAT Record" : "Baseline Element";
    const statusClass = el.recordStatus === "CURATED" ? "color:var(--accent)" : "color:var(--muted)";
    const fields = [
      ["Symbol", el.symbol], ["Atomic Weight", el.atomicWeight],
      ["Electronegativity", el.electronegativity], ["Ionization Energy", el.ionizationEnergy ? el.ionizationEnergy + " eV" : null],
      ["Phase", el.phase], ["Category", el.category], ["Electron Config", el.electronConfiguration],
    ].filter(([k, v]) => v != null && v !== "");
    dossier.innerHTML = `<h3>${esc(el.name)} (Z=${z})</h3><p style="${statusClass};margin:4px 0 8px;font-size:0.75rem">${status}</p><div class="dossier-grid">${fields.map(([k, v]) => `<div class="dossier-item"><small>${esc(k)}</small><strong>${esc(String(v))}</strong></div>`).join("")}</div>`;
  }

  const dlg = $("periodic-dialog");
  if (dlg) {
    const open = () => { if (typeof dlg.showModal === "function") dlg.showModal(); };
    $("periodic-cover")?.addEventListener("click", open);
    $("periodic-btn")?.addEventListener("click", open);
    $("close-periodic")?.addEventListener("click", () => { dlg.close(); $("element-dossier").hidden = true; });
    dlg.addEventListener("click", (e) => { if (e.target === dlg) { dlg.close(); $("element-dossier").hidden = true; } });
  }
  const oc = elementChapter("0000");
  if (oc) $("origin-link").href = route(oc);

  // --- Russell periodic table ---
  function buildRussellTable() {
    const box = $("russell-table");
    if (!box) return;
    box.innerHTML = "";
    box.innerHTML = '<p role="note">Historical / alternative model. These octave mappings and frequency claims are unverified and must not be interpreted as measured element properties.</p>';
    const octaves = russellData.octaves || [];
    const freqRanges = russellData.frequency_ranges_hz || {};
    // Spectrum bar
    let barHTML = '<div class="freq-spectrum-bar">';
    for (let i = 1; i <= 9; i++) {
      const r = freqRanges[i];
      const label = r ? r.label : "";
      barHTML += `<div class="seg s${i}" title="${esc(label)}">${esc(label)}</div>`;
    }
    barHTML += "</div>";
    box.innerHTML += barHTML;
    // Legend
    box.innerHTML += `<div class="russell-legend"><span><span class="swatch w-swatch"></span>W — Wavelength (generative)</span><span><span class="swatch f-swatch"></span>F — Frequency (radiative)</span></div>`;
    // Octave rows
    octaves.forEach((oct) => {
      const elMap = new Map();
      oct.elements.forEach((el) => { elMap.set(el.z, el); });
      // Build grid cells for 118-element layout
      const grid = document.createElement("div");
      grid.className = "russell-table";
      // Octave header
      const hdr = document.createElement("div");
      hdr.className = "russell-octave-label";
      const wCount = oct.elements.filter((el) => el.russell_class.startsWith("W")).length;
      const fCount = oct.elements.length - wCount;
      hdr.innerHTML = `<span class="oct">Octave ${oct.octave}</span><span class="spectrum">${esc(oct.spectrum)}</span><span class="octave-count">${oct.elements.length} elements · W${wCount} / F${fCount}</span><span class="freq-range">${esc(oct.wavelength_range_m)} m · ${esc(oct.frequency_range_hz)} Hz</span>`;
      grid.appendChild(hdr);
      // Place elements
      const placed = new Set();
      oct.elements.forEach((el) => {
        const stdCell = (periodic.cells || []).find((c) => c.z === el.z);
        if (!stdCell) return;
        placed.add(el.z);
        const cell = document.createElement(stdCell.published ? "a" : "span");
        const cls = el.russell_class || "";
        cell.className = "russell-cell " + (cls.startsWith("W") ? "w-group" : "f-group");
        cell.style.gridColumn = String(stdCell.group);
        cell.style.gridRow = String(stdCell.period);
        if (stdCell.published) cell.href = route(stdCell.chapter);
        cell.innerHTML = `<span class="z">${el.z}</span><span class="sym">${esc(el.symbol)}</span><span class="freq">${esc(cls)}</span><span class="sr-only">${esc(el.frequency_note || "")}</span>`;
        cell.title = `${esc(el.name)} · ${esc(cls)} · ${esc(oct.spectrum)}`;
        cell.dataset.z = el.z;
        cell.dataset.octave = oct.octave;
        cell.dataset.note = el.frequency_note || "";
        grid.appendChild(cell);
      });
      // Fill empty slots
      const allStd = periodic.cells || [];
      allStd.filter((c) => !c.f && !placed.has(c.z)).forEach((c) => {
        const cell = document.createElement("span");
        cell.className = "russell-cell empty";
        cell.style.gridColumn = String(c.group);
        cell.style.gridRow = String(c.period);
        grid.appendChild(cell);
      });
      box.appendChild(grid);
    });
  }
  buildRussellTable();

  // --- Combined overlay table ---
  function buildOverlayTable() {
    const box = $("overlay-table");
    if (!box) return;
    box.innerHTML = "";
    box.innerHTML = '<p role="note">Exploratory historical overlay. Visual alignment does not establish a physical relationship or validate either model.</p>';
    const overlay = combinedData.overlay || [];
    const elByZ = new Map(elements118.map((e) => [e.z, e]));
    const byStd = new Map();
    overlay.forEach((o) => byStd.set(o.z, o));
    const grid = document.createElement("div");
    grid.className = "overlay-table";
    // Render main table cells
    (periodic.cells || []).filter((c) => !c.f).forEach((c) => {
      const ovr = byStd.get(c.z);
      const cell = document.createElement(c.published ? "a" : "span");
      const layer = ovr ? ovr.layer : "std-only";
      cell.className = "overlay-cell " + (layer === "both" ? "split" : layer === "russell" ? "russ-only" : "std-only");
      cell.style.gridColumn = String(c.group);
      cell.style.gridRow = String(c.period);
      if (c.published && layer !== "russ-only") cell.href = route(c.chapter);
      const stdLabel = `G${c.group}·P${c.period}`;
      const russLabel = ovr ? `O${ovr.russ.octave}·${ovr.russ.class}` : "";
      const russStrip = ovr ? `<div class="russ-strip ${ovr.russ.class.startsWith('W') ? 'w' : 'f'}"></div>` : "";
      const stdStrip = `<div class="std-strip"></div>`;
      cell.innerHTML = `${stdStrip}<span class="z">${c.z}</span><span class="sym">${esc(c.symbol)}</span><span class="std-label">${stdLabel}</span><span class="russ-label">${russLabel}</span>${russStrip}`;
      cell.title = `${esc(c.name)} · Std: G${c.group} P${c.period}${ovr ? ' · Russ: O' + ovr.russ.octave + ' ' + ovr.russ.class : ''}`;
      cell.dataset.z = c.z;
      cell.addEventListener("click", (e) => {
        if (!c.published && layer === "russ-only") { e.preventDefault(); showDossier(c.z); }
      });
      grid.appendChild(cell);
    });
    // Lanthanide row
    (periodic.cells || []).filter((c) => c.f === "lanthanide").forEach((c) => {
      const ovr = byStd.get(c.z);
      const cell = document.createElement(c.published ? "a" : "span");
      const layer = ovr ? ovr.layer : "std-only";
      cell.className = "overlay-cell " + (layer === "both" ? "split" : layer === "russell" ? "russ-only" : "std-only");
      cell.style.gridColumn = String(3 + c.fOrder);
      cell.style.gridRow = String(9);
      if (c.published && layer !== "russ-only") cell.href = route(c.chapter);
      const stdLabel = `Ln·${c.fOrder+1}`;
      const russLabel = ovr ? `O${ovr.russ.octave}·${ovr.russ.class}` : "";
      const russStrip = ovr ? `<div class="russ-strip ${ovr.russ.class.startsWith('W') ? 'w' : 'f'}"></div>` : "";
      cell.innerHTML += `<div class="std-strip"></div><span class="z">${c.z}</span><span class="sym">${esc(c.symbol)}</span><span class="std-label">${stdLabel}</span><span class="russ-label">${russLabel}</span>${russStrip}`;
      cell.title = `${esc(c.name)} · Lanthanide${ovr ? ' · Russ: O' + ovr.russ.octave + ' ' + ovr.russ.class : ''}`;
      cell.dataset.z = c.z;
      grid.appendChild(cell);
    });
    // Actinide row
    (periodic.cells || []).filter((c) => c.f === "actinide").forEach((c) => {
      const ovr = byStd.get(c.z);
      const cell = document.createElement(c.published ? "a" : "span");
      const layer = ovr ? ovr.layer : "std-only";
      cell.className = "overlay-cell " + (layer === "both" ? "split" : layer === "russell" ? "russ-only" : "std-only");
      cell.style.gridColumn = String(3 + c.fOrder);
      cell.style.gridRow = String(10);
      if (c.published && layer !== "russ-only") cell.href = route(c.chapter);
      const stdLabel = `Ac·${c.fOrder+1}`;
      const russLabel = ovr ? `O${ovr.russ.octave}·${ovr.russ.class}` : "";
      const russStrip = ovr ? `<div class="russ-strip ${ovr.russ.class.startsWith('W') ? 'w' : 'f'}"></div>` : "";
      cell.innerHTML += `<div class="std-strip"></div><span class="z">${c.z}</span><span class="sym">${esc(c.symbol)}</span><span class="std-label">${stdLabel}</span><span class="russ-label">${russLabel}</span>${russStrip}`;
      cell.title = `${esc(c.name)} · Actinide${ovr ? ' · Russ: O' + ovr.russ.octave + ' ' + ovr.russ.class : ''}`;
      cell.dataset.z = c.z;
      grid.appendChild(cell);
    });
    box.appendChild(grid);
  }
  buildOverlayTable();

  // Table mode switcher
  const modeBtns = document.querySelectorAll(".table-mode-bar button[data-table]");
  const gridEl = $("periodic-grid");
  const russBox = $("russell-table");
  const ovrBox = $("overlay-table");
  modeBtns.forEach((btn) => btn.addEventListener("click", () => {
    modeBtns.forEach((b) => b.classList.remove("active"));
    btn.classList.add("active");
    const mode = btn.dataset.table;
    gridEl.hidden = mode !== "standard";
    russBox.hidden = mode !== "russell";
    ovrBox.hidden = mode !== "overlay";
    $("heatmap-mode").hidden = mode !== "standard";
  }));
}

/* ---------- reading modes: Codex, Book, Focus ---------- */
function initReadingModes() {
  const modeBar = document.querySelector(".mode-bar"), exit = $("focus-exit-btn");
  if (!modeBar || !exit) return;
  const btns = modeBar.querySelectorAll("button[data-mode]");
  let previousMode = "codex";
  function setMode(mode,{persist=true,moveFocus=false}={}) {
    if (!["codex","book","focus"].includes(mode)) mode="codex";
    if (mode !== "focus") previousMode=mode;
    document.body.classList.remove("mode-codex", "mode-book", "mode-focus");
    document.body.classList.add("mode-" + mode);
    btns.forEach((b) => {
      b.classList.toggle("active", b.dataset.mode === mode);
      b.setAttribute("aria-pressed",String(b.dataset.mode===mode));
    });
    exit.hidden = mode !== "focus";
    $("toc-toggle").hidden = mode === "focus";
    if (persist) savePreference("mat-mode", mode);
    if (moveFocus) {
      if (mode==="focus") exit.focus({preventScroll:true});
      else if (chapterReady) modeBar.querySelector('button[data-mode="'+mode+'"]')?.focus({preventScroll:true});
      else $("reader").focus({preventScroll:true});
    }
  }
  function exitFocus() { setMode(previousMode,{moveFocus:true}); }
  btns.forEach((b) => b.addEventListener("click", () => setMode(b.dataset.mode,{moveFocus:b.dataset.mode==="focus"})));
  exit.addEventListener("click",exitFocus);
  document.addEventListener("keydown",event=>{
    if (event.key==="Escape" && !event.defaultPrevented && !document.querySelector("dialog[open]") &&
        !/^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName||"") &&
        document.body.classList.contains("mode-focus")) {
      event.preventDefault();
      exitFocus();
    }
  });
  setMode(preferences.get("mat-mode"),{persist:false});
  window.addEventListener("mat-preferences-reset",()=>setMode(preferences.get("mat-mode"),{persist:false}));
}

/* ---------- read-selection TTS ---------- */
function initReadSelection() {
  const btn = $("read-sel-btn");
  const status = $("read-sel-status");
  const controls = $("read-sel-controls");
  if (!btn) return;
  document.addEventListener("selectionchange", () => {
    const sel = window.getSelection();
    const text = sel?.toString().trim();
    controls.hidden = !speechAvailable() || !chapterReady || !(text && text.length > 2);
  });
  btn.addEventListener("click", () => {
    const sel = window.getSelection();
    const text = sel?.toString().trim();
    if (!text || !chapterReady || !speechAvailable()) return;
    const session = beginSpeech();
    const utter = new SpeechSynthesisUtterance(text);
    utter.rate = parseFloat(preferences.get("mat-rate"));
    const voiceName = preferences.get("mat-voice");
    if (voiceName) { const v = speechSynthesis.getVoices().find((v) => v.voiceURI === voiceName); if (v) utter.voice = v; }
    utter.onstart = () => { if (activeSpeech === session) status.textContent = "Reading selection…"; };
    utter.onend = () => {
      if (activeSpeech !== session) return;
      activeSpeech = null;
      status.textContent = "";
    };
    utter.onerror = () => {
      if (activeSpeech !== session) return;
      activeSpeech = null;
      status.textContent = "Speech was interrupted.";
    };
    speechSynthesis.speak(utter);
  });
}

/* ---------- codex chapter overview ---------- */
function renderCodexOverview(doc) {
  const box = $("codex-overview");
  const mapBox = $("codex-map");
  const infoBox = $("info-boxes");
  if (!box || !doc || !recordOf(doc.id)) { if (box) box.hidden = true; return; }
  box.hidden = false;
  const rec = recordOf(doc.id);
  const num = rec?.number || "";
  const ident = identities[num] || {};
  const sections = [
    { label: "Identity", desc: ident.record_class || "Element record" },
    { label: "Properties", desc: "Physical, chemical, and nuclear" },
    { label: "Data", desc: "Structured datasets, isotopes, spectra" },
    { label: "Relationships", desc: "Cross-references and transformations" },
    { label: "Evidence", desc: "Sources, calculations, experiments" },
    { label: "Visuals", desc: "Diagrams, graphs, models" },
  ];
  mapBox.innerHTML = sections.map((s) => `<div class="codex-map-item"><strong>${esc(s.label)}</strong><small>${esc(s.desc)}</small></div>`).join("");
  const infoItems = [
    { label: "Record", value: `MAT:${esc(num)}` },
    { label: "Section", value: esc(doc.section) },
    { label: "Status", value: esc(ident.status || "Unknown") },
    { label: "Symbol", value: esc(ident.symbol || "") },
  ];
  infoBox.innerHTML = infoItems.map((i) => `<div class="info-box-item"><small>${i.label}</small><strong>${i.value}</strong></div>`).join("");
}

/* ---------- media placeholders ---------- */
function renderMediaPlaceholders(doc) {
  const box = $("media-placeholders");
  if (!box || !doc || !recordOf(doc.id)) { if (box) box.innerHTML = ""; return; }
  const rec = recordOf(doc.id);
  const num = rec?.number || "";
  const types = [
    { icon: "📊", label: "Data Tables" },
    { icon: "📈", label: "Charts & Graphs" },
    { icon: "🔬", label: "Spectra & Diagrams" },
    { icon: "🧊", label: "3D Models" },
    { icon: "📐", label: "Schematics" },
  ];
  box.innerHTML = types.map((t) => `<div class="media-placeholder"><span class="media-icon">${t.icon}</span>${t.label}<br><span class="media-label">MAT:${esc(num)} — ${t.label}</span></div>`).join("");
}

/* ---------- evidence panel ---------- */
function renderEvidencePanel(doc) {
  const box = $("evidence-panel");
  const srcBox = $("evidence-sources");
  if (!box || !doc || !recordOf(doc.id)) { if (box) box.hidden = true; return; }
  box.hidden = false;
  const lane = laneOf(doc);
  const laneLabel = lane === "core" ? "Core Data" : lane === "research" ? "Research" : "Claims";
  const refs=[...new Set(($("page").textContent||'').match(/SRC-(?:\d{6}|[A-Z0-9]+-\d+)\b/g)||[])];
  const rec=recordOf(doc.id);
  const bibliography=flat.filter(d=>d.id.startsWith(rec.dir+'/sources/'));
  srcBox.innerHTML = `<div class="ev-source"><span class="ev-type ${lane}">${laneLabel}</span> ${esc(doc.title)}</div><p>${refs.length?`${refs.length} source identifiers referenced in this chapter: ${refs.map(esc).join(', ')}.`:'This chapter does not name source identifiers; consult its linked references and review status.'}</p><div class="related-links">${bibliography.map(d=>`<a href="${route(d.id)}">${esc(d.title)}</a>`).join('')}<a href="../data/registries/sources.yaml">Source registry ↗</a></div><p class="tool-note">A source identifier locates a reference. Support for each claim still requires review.</p>`;
}

/* ---------- discovery links ---------- */
function renderDiscoveryLinks(doc) {
  const box = $("discovery-panel");
  const linksBox = $("discovery-links");
  if (!box || !doc || !recordOf(doc.id)) { if (box) box.hidden = true; return; }
  box.hidden = false;
  const q = encodeURIComponent(doc.title || "");
  linksBox.innerHTML = [
    { href: `https://en.wikipedia.org/wiki/Special:Search?search=${q}`, label: "Wikipedia", type: "Encyclopedia" },
    { href: `https://scholar.google.com/scholar?q=${q}`, label: "Google Scholar", type: "Academic" },
    { href: `https://www.youtube.com/results?search_query=${q}`, label: "YouTube", type: "Video" },
    { href: `https://www.reddit.com/search/?q=${q}`, label: "Reddit", type: "Community" },
    { href: `https://pubmed.ncbi.nlm.nih.gov/?term=${q}`, label: "PubMed", type: "Biomedical" },
  ].map((l) => `<a href="${l.href}" target="_blank" rel="noopener"><span class="dl-label">${l.type}</span>${l.label}</a>`).join("");
}

/* ---------- publication previews ---------- */
function initPubPreviews() {
  $("preview-web")?.addEventListener("click", () => { alert("You are viewing the Web/PWA edition."); });
  $("preview-epub")?.addEventListener("click", () => { alert("EPUB 3.3 generation is planned. See docs/09-production/00-Ebook-Production-Standard.md"); });
  $("preview-6x9")?.addEventListener("click", () => { window.print(); });
  $("preview-a4")?.addEventListener("click", () => { window.print(); });
}

/* ---------- onboarding walkthrough tour ---------- */
function initOnboarding() {
  const SEEN_KEY = "mat-tour-seen";
  const TOUR_VERSION = 1;
  let currentStep = 0;
  let backdrop = null;
  let tip = null;
  let highlightEl = null;

  const steps = [
    {
      title: "Welcome to MAT Codex",
      body: "A living scientific reference covering elements, material states, and transformations. This quick tour will show you how to navigate the atlas.",
      target: null,
      position: "center",
      welcome: true,
    },
    {
      title: "Table of Contents",
      body: "Browse all records here. Each element has its own section with data, visuals, and sources. Click any chapter to open it.",
      target: "#toc",
      position: "right",
    },
    {
      title: "Periodic Table",
      body: "Open the interactive periodic table to jump to any element. Try the heatmap modes and the new Russell Octave view.",
      target: "#periodic-cover",
      position: "bottom",
    },
    {
      title: "Search Everything",
      body: "Full-text search across all chapters, properties, and sources. Use filters to narrow results by section or evidence level.",
      target: ".search-box",
      position: "right",
    },
    {
      title: "Reader Tools",
      body: "Text-to-speech, translation, bookmarks, highlights, and reading modes — all in the sidebar. Try Codex, Book, or Focus mode.",
      target: "#studio",
      position: "right",
    },
    {
      title: "My Reading",
      body: "Your bookmarks, notes, and reading history are saved here. Export or import your data anytime.",
      target: "#my-reading",
      position: "right",
    },
    {
      title: "Start Exploring",
      body: "Click \"Explore the atlas\" or open the periodic table to begin. Welcome to MAT Codex!",
      target: "#start-btn",
      position: "bottom",
      final: true,
    },
  ];

  function cleanup() {
    if (backdrop) { backdrop.remove(); backdrop = null; }
    if (tip) { tip.remove(); tip = null; }
    if (highlightEl) { highlightEl.classList.remove("tour-highlight"); highlightEl = null; }
  }

  function positionTip(targetEl) {
    if (!tip) return;
    const step = steps[currentStep];
    if (!targetEl || step.position === "center") {
      tip.style.top = "50%";
      tip.style.left = "50%";
      tip.style.transform = "translate(-50%, -50%)";
      return;
    }
    const rect = targetEl.getBoundingClientRect();
    const tipRect = tip.getBoundingClientRect();
    let top, left;
    switch (step.position) {
      case "right":
        top = rect.top + rect.height / 2 - tipRect.height / 2;
        left = rect.right + 16;
        break;
      case "left":
        top = rect.top + rect.height / 2 - tipRect.height / 2;
        left = rect.left - tipRect.width - 16;
        break;
      case "bottom":
        top = rect.bottom + 16;
        left = rect.left + rect.width / 2 - tipRect.width / 2;
        break;
      case "top":
        top = rect.top - tipRect.height - 16;
        left = rect.left + rect.width / 2 - tipRect.width / 2;
        break;
    }
    // Clamp to viewport
    top = Math.max(8, Math.min(top, window.innerHeight - tipRect.height - 8));
    left = Math.max(8, Math.min(left, window.innerWidth - tipRect.width - 8));
    tip.style.top = top + "px";
    tip.style.left = left + "px";
    tip.style.transform = "none";
  }

  function renderStep() {
    cleanup();
    const step = steps[currentStep];
    // Backdrop
    backdrop = document.createElement("div");
    backdrop.className = "tour-backdrop";
    backdrop.addEventListener("click", skipTour);
    document.body.appendChild(backdrop);
    // Tip
    tip = document.createElement("div");
    tip.className = "tour-tip";
    tip.setAttribute('role','dialog');
    tip.setAttribute('aria-modal','true');
    tip.setAttribute('aria-labelledby','tour-step-title');
    if (step.welcome) tip.innerHTML = `
      <div class="tour-welcome">
        <div class="tour-logo">MAT <span>Codex</span></div>
        <h2 id="tour-step-title">${esc(step.title)}</h2>
        <p>${esc(step.body)}</p>
        <button class="tour-start-btn" data-action="next">Begin Tour →</button>
        <button class="tour-skip" data-action="skip">Skip tour</button>
        <p style="margin-top:0.8rem;font-size:0.7rem;opacity:0.5">Press Esc to skip</p>
      </div>`;
    else {
      const arrowDir = step.position === "right" ? "left" : step.position === "left" ? "right" : step.position === "top" ? "bottom" : "top";
      tip.innerHTML = `
        <div class="tour-arrow ${arrowDir}"></div>
        <span class="tour-step-num">${currentStep + 1} / ${steps.length}</span>
        <h3 id="tour-step-title">${esc(step.title)}</h3>
        <p>${esc(step.body)}</p>
        <div class="tour-btns">
          <button class="tour-skip" data-action="skip">Skip tour</button>
          <div class="tour-nav">
            ${currentStep > 0 ? '<button class="tour-prev" data-action="prev">← Back</button>' : ''}
            <button class="tour-next" data-action="next">${step.final ? 'Finish ✓' : 'Next →'}</button>
          </div>
        </div>
        <div class="tour-progress">${steps.map((_, i) => `<span class="dot${i === currentStep ? " active" : ""}"></span>`).join("")}</div>`;
    }
    document.body.appendChild(tip);
    tip.querySelector('button')?.focus();
    // Highlight target
    if (step.target) {
      highlightEl = document.querySelector(step.target);
      if (highlightEl) {
        highlightEl.classList.add("tour-highlight");
        highlightEl.scrollIntoView({ behavior: "smooth", block: "center" });
      }
    }
    // Button handlers
    tip.querySelectorAll("[data-action]").forEach((btn) => btn.addEventListener("click", () => {
      const action = btn.dataset.action;
      if (action === "next") nextStep();
      else if (action === "prev") prevStep();
      else if (action === "skip") skipTour();
    }));
    // Position after render
    requestAnimationFrame(() => positionTip(step.target ? document.querySelector(step.target) : null));
  }

  function nextStep() {
    if (currentStep < steps.length - 1) {
      currentStep++;
      renderStep();
    } else {
      finishTour();
    }
  }
  function prevStep() {
    if (currentStep > 0) { currentStep--; renderStep(); }
  }
  function skipTour() { finishTour(); }
  function finishTour() {
    cleanup();
    try { localStorage.setItem(SEEN_KEY, JSON.stringify({ version: TOUR_VERSION, ts: Date.now() })); } catch {}
    document.getElementById('toc-toggle')?.focus();
  }
  function startTour() { currentStep = 0; renderStep(); }
  function hasSeenTour() {
    try { const d = JSON.parse(localStorage.getItem(SEEN_KEY)); return d && d.version === TOUR_VERSION; } catch { return false; }
  }

  // Keyboard nav
  document.addEventListener("keydown", (e) => {
    if (!tip) return;
    if (e.key === "Escape") {e.preventDefault();skipTour();}
    else if (e.key === "Tab") {
      const controls=[...tip.querySelectorAll('button:not([disabled]),a[href],[tabindex="0"]')];
      const first=controls[0],last=controls.at(-1);
      if(e.shiftKey&&document.activeElement===first){e.preventDefault();last?.focus();}
      else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first?.focus();}
    }
    else if (e.key === "ArrowRight") { e.preventDefault(); nextStep(); }
    else if (e.key === "ArrowLeft") { e.preventDefault(); prevStep(); }
  });

  // Re-launch button in sidebar
  const relBtn = document.createElement("button");
  relBtn.className = "relaunch-tour";
  relBtn.textContent = "Take the tour";
  relBtn.addEventListener("click", startTour);
  const brandEl = document.querySelector(".brand");
  if (brandEl) brandEl.insertAdjacentElement('afterend',relBtn);

  // Auto-start on first visit
  if (!hasSeenTour()) startTour();
}

function initChrome() {
  // Section filter options from the manifest.
  const secSel = $("opt-section");
  if (secSel) [...new Set(flat.map((d) => d.section))].forEach((s) => {
    const o = document.createElement("option");
    o.value = s;
    o.textContent = s === ATLAS ? s : s;
    secSel.appendChild(o);
  });
  $("print-btn")?.addEventListener("click", () => window.print());
  let printSections=null;
  window.addEventListener('beforeprint',()=>{
    if(printSections)return;
    printSections=[...document.querySelectorAll('#page details')].map(el=>({el,open:el.open}));
    printSections.forEach(({el})=>{el.open=true;});
  });
  window.addEventListener('afterprint',()=>{
    printSections?.forEach(({el,open})=>{el.open=open;});printSections=null;
  });
  const toggle = $("toc-toggle"), scrim = $("scrim");
  const narrow=window.matchMedia('(max-width:850px)');
  const savedDesktopOpen=()=>preferences.get('mat-sidebar-open')==='true';
  const setToc = (open,{persist=true}={}) => {
      document.body.classList.toggle("toc-open", open);
      document.body.classList.toggle('sidebar-closed',!narrow.matches&&!open);
      toggle?.setAttribute("aria-expanded", String(open));
      toggle?.setAttribute('aria-label',open?'Hide contents and search':'Show contents and search');
      if($('toc-toggle-label'))$('toc-toggle-label').textContent=open?'Hide contents':'Contents & search';
      if(scrim)scrim.hidden = !narrow.matches||!open;
      $('sidebar').inert=!open;
      if(!open&&$('sidebar').contains(document.activeElement))toggle?.focus();
      if(persist&&!narrow.matches)savePreference('mat-sidebar-open',String(open));
    };
  narrow.addEventListener('change',event=>setToc(event.matches?false:savedDesktopOpen(),{persist:false}));
  setToc(narrow.matches?false:savedDesktopOpen(),{persist:false});
  if (toggle && scrim) {
    toggle.onclick = () => setToc(narrow.matches?!document.body.classList.contains("toc-open"):document.body.classList.contains('sidebar-closed'));
    scrim.onclick = () => setToc(false);
  }
  $("goto-studio")?.addEventListener("click", () => {
    $("studio").open = true;
    $("studio").scrollIntoView({ behavior: "smooth", block: "nearest" });
  });
  const citeBtn = $("cite-btn");
  if (citeBtn) citeBtn.onclick = (e) => {
    e.preventDefault();
    const sdoc = searchById.get(currentId) || {};
    if ((sdoc.dois || []).length) fillSupplement(byId.get(currentId));
    $("supplement")?.scrollIntoView({ behavior: "smooth" });
  };
  document.addEventListener("keydown", (e) => {
    const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName || "");
    if (e.key === "Escape") {
      if (!document.body.classList.contains("mode-focus")) setToc(false);
      const d = $("periodic-dialog"); if (d?.open) d.close();
    }
    if (typing) return;
    if (e.key === "/" && document.activeElement !== $("search")) { e.preventDefault(); if(narrow.matches)setToc(true); $("search")?.focus(); }
    if(document.querySelector('dialog[open]'))return;
    if (e.key === "ArrowRight") $("next")?.click?.();
    if (e.key === "ArrowLeft") $("prev")?.click?.();
  });
  // Theme + font size (persisted).
  const applyTheme = () => {
    const light = preferences.get("mat-theme") !== "dark";
    document.body.classList.toggle("light", light);
    if ($("theme-btn")) {
      $("theme-btn").textContent = light ? "Dark theme" : "Light theme";
      $("theme-btn").setAttribute("aria-label", light ? "Switch to dark theme" : "Switch to light theme");
    }
  };
  applyTheme();
  $("theme-btn")?.addEventListener("click", () => {
    savePreference("mat-theme", document.body.classList.contains("light") ? "dark" : "light");
    applyTheme();
  });
  let fs = Number(preferences.get("mat-fs"));
  const applyFs = () => document.body.style.setProperty("--font-size", fs + "px");
  applyFs();
  $("font-inc")?.addEventListener("click", () => { fs = Math.min(fs + 1, 21); savePreference("mat-fs", String(fs)); applyFs(); });
  $("font-dec")?.addEventListener("click", () => { fs = Math.max(fs - 1, 14); savePreference("mat-fs", String(fs)); applyFs(); });
  window.addEventListener("mat-preferences-reset", () => {
    applyTheme();
    fs=Number(preferences.get("mat-fs"));
    applyFs();
    if (!narrow.matches) setToc(savedDesktopOpen(),{persist:false});
  });
  // Offline snapshot: the generated index lists every local resource so a
  // complete save caches chapters, figures, scenes and libraries — and says so honestly.
  $("offline-btn")?.addEventListener("click", async () => {
    const st = $("offline-status");
    $("offline-btn").disabled=true;
    try {
      const idx = await getJSON("./offline-index.json", null);
      const policy = self.MATOfflinePolicy;
      const indexUrl = new URL("./offline-index.json", location.href).href;
      const scriptUrl = new URL("./sw.js", location.href).href;
      if (!idx || typeof idx.cacheName !== 'string' || !/^mat-codex-[a-f0-9]{16}$/.test(idx.cacheName))
        throw new Error("no versioned index");
      const manifest = policy.validateIndex(idx, idx.cacheName, scriptUrl);
      if(!('serviceWorker' in navigator))throw new Error('Service worker unavailable');
      let readyTimeout;
      try {
        await Promise.race([navigator.serviceWorker.ready,new Promise((_,reject)=>{
          readyTimeout=setTimeout(()=>reject(new Error('Offline worker did not become ready')),15000);
        })]);
      } finally { clearTimeout(readyTimeout); }
      const c = await caches.open(idx.cacheName);
      const installed = await c.match(indexUrl);
      if (!installed) throw new Error('Installed offline index missing');
      const bound = policy.validateIndex(await installed.json(),idx.cacheName,scriptUrl);
      if (bound.all.size !== manifest.all.size || [...manifest.all].some(url=>!bound.all.has(url)))
        throw new Error('Offline edition changed; reload before saving');
      const urls = [...bound.all];
      let ok = 0;
      const failedUrls = [];
      let next=0;
      await Promise.all(Array.from({length:6},async()=>{
        while(next<urls.length){const u=urls[next++];
          try {
            const request = new Request(u,{cache:'reload',credentials:'omit'});
            const existing = await c.match(request);
            if (!existing || !policy.canStore(existing,location.origin)) {
              const response = await fetch(request);
              if (!policy.canStore(response,location.origin)) throw new Error('Not a public resource');
              await c.put(request,response);
            }
            ok++;
          } catch { failedUrls.push(u); }
          st.textContent=`Saving for offline reading: ${ok}/${urls.length} resources…`;
        }
      }));
      st.textContent = failedUrls.length
        ? `Partial save: ${ok}/${urls.length} cached (${failedUrls.length} failed).`
        : `Saved · complete book offline (${ok} resources).`;
      if (failedUrls.length) console.warn("offline failures", failedUrls);
    } catch { st.textContent = "Offline save failed in this browser. Keep this page online and try again."; }
    finally {$("offline-btn").disabled=false;}
  });
  if (!navigator.onLine) $("offline-status").textContent = "Offline · showing saved pages.";
  if ("serviceWorker" in navigator && location.protocol.startsWith("http")) {
    navigator.serviceWorker.register("./sw.js",{updateViaCache:'none'}).catch(() => {$("offline-status").textContent='Offline worker unavailable; online reading still works.';});
  }
}

/* ---------- reading memory: scroll position save ---------- */
function initScrollSave() {
  // Preserve the active SPA chapter when activating the keyboard skip link.
  document.querySelector(".skip-link")?.addEventListener("click", event => {
    event.preventDefault();
    $("reader").focus({preventScroll:true});
  });
  window.addEventListener("scroll", () => {
    reportProgress(readingPosition.observe(scrollElement()));
  }, {passive:true});
  // Flush the captured chapter/percentage on tab backgrounding and page
  // exit; IndexedDB completion at process shutdown remains best effort.
  const flush = () => { void readingPosition.flush().catch(() => {}); };
  window.addEventListener("pagehide", flush);
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") flush();
  });
}

/* ---------- citation export ---------- */
let pubMeta = { author: "Powe, Jay", year: 2025, title: "Materials Atlas Table Codex" };
function initCitations() {
  /* Load publication metadata */
  getJSON("./data/publication/metadata.json", pubMeta).then((m) => { if (m) pubMeta = m; }).catch(() => {});
  const dlg = $("cite-dialog");
  if (!dlg) return;
  $("cite-btn")?.addEventListener("click", () => {
    if (!currentId) return;
    const doc = byId.get(currentId);
    const rec = recordOf(currentId);
    const num = rec?.number || "0000";
    const a = pubMeta.author || "Powe, Jay";
    const y = pubMeta.year || 2025;
    $("cite-apa").onclick = () => {
      $("cite-output").value = `${a} (${y}). ${doc?.title || "MAT:" + num}. In ${pubMeta.title || "Materials Atlas Table Codex"}. MAT:${num}. Retrieved from ${location.href}`;
    };
    $("cite-bibtex").onclick = () => {
      const key = `powe${y}mat${num}`;
      $("cite-output").value = `@misc{${key},\n  author = {${a.split(", ").reverse().join(", ")}},\n  title = {${doc?.title || "MAT:" + num}},\n  year = {${y}},\n  howpublished = {${pubMeta.title || "Materials Atlas Table Codex"}, MAT:${num}},\n  url = {${location.href}}\n}`;
    };
    $("cite-ris").onclick = () => {
      $("cite-output").value = `TY  - GEN\nAU  - ${a}\nTI  - ${doc?.title || "MAT:" + num}\nPY  - ${y}\nPB  - ${pubMeta.title || "Materials Atlas Table Codex"}\nUR  - ${location.href}\nER  -`;
    };
    $("cite-apa").click();
    dlg.showModal();
  });
  $("cite-copy")?.addEventListener("click", () => { navigator.clipboard.writeText($("cite-output").value).catch(() => {}); $("cite-copy").textContent = "Copied!"; setTimeout(() => $("cite-copy").textContent = "Copy", 1500); });
  $("cite-close")?.addEventListener("click", () => dlg.close());
  dlg.addEventListener("click", (e) => { if (e.target === dlg) dlg.close(); });
}

/* ---------- hover glossary ---------- */
let glossaryTerms = new Map();
let glossaryTooltip = null;
function initGlossary() {
  getJSON('./data/glossary.json', null).then(data => {
    if (data) glossaryTerms = glossaryLookup(data);
  }).catch(error => console.error('MAT glossary unavailable:', error));
  glossaryTooltip = document.createElement("div");
  glossaryTooltip.className = "glossary-tooltip";
  glossaryTooltip.hidden = true;
  document.body.appendChild(glossaryTooltip);
  const reader = $("reader");
  reader.addEventListener("mouseover", (e) => {
    const text = e.target.textContent?.trim();
    const term = text ? glossaryTerms.get(normalizeTerm(text)) : null;
    if (term) {
      glossaryTooltip.textContent = term.definition + ' · ' + (term.domain === 'AUTHORED-FRAMEWORK' ? 'Authored conceptual framework; source review pending.' : 'MAT editorial definition; source review pending.');
      glossaryTooltip.dataset.termId = term.term_id;
      glossaryTooltip.hidden = false;
      const rect = e.target.getBoundingClientRect();
      glossaryTooltip.style.left = rect.left + "px";
      glossaryTooltip.style.top = (rect.bottom + 4) + "px";
    } else glossaryTooltip.hidden = true;
  });
  reader.addEventListener("mouseout", (e) => {
    if (glossaryTooltip) glossaryTooltip.hidden = true;
  });
}

/* ---------- reading memory: cover sections ---------- */
function timeAgo(iso) {
  const ms = Date.now() - new Date(iso).getTime();
  if (ms < 60000) return "just now";
  if (ms < 3600000) return `${Math.floor(ms / 60000)}m ago`;
  if (ms < 86400000) return `${Math.floor(ms / 3600000)}h ago`;
  return `${Math.floor(ms / 86400000)}d ago`;
}

let coverHistoryRevision=0;
async function renderCoverHistory() {
  const revision=++coverHistoryRevision;
  try {
    const hist = await getHistory();
    if (revision!==coverHistoryRevision) return;
    const last = hist[0];
    const contEl = $("continue-reading");
    const listEl = $("continue-list");
    if (last) {
      contEl.hidden = false;
      listEl.innerHTML = `<a class="continue-item" href="${route(last.chapterId)}"><small>${esc(last.record || last.chapterId)}</small><strong>${esc(last.title)}</strong></a>`;
    } else {
      contEl.hidden = true;
    }
    const recEl = $("recently-read");
    const recList = $("recent-list");
    if (hist.length > 1) {
      recEl.hidden = false;
      recList.innerHTML = hist.slice(1, 6).map((h) =>
        `<a class="recent-item" href="${route(h.chapterId)}"><span class="recent-time">${timeAgo(h.openedAt)}</span><small>${esc(h.record || h.chapterId)}</small><strong>${esc(h.title)}</strong></a>`
      ).join("");
    } else {
      recEl.hidden = true;
    }
  } catch {}
}

/* ---------- search history ---------- */
function trackSearch(query) {
  if (query.length >= 2) addSearchHistory(query).catch(() => {});
}

/* ---------- bookmarks, highlights, my reading panel ---------- */
let bookmarkRevision=0;
const pendingBookmarks=new Set();
function bookmarkAvailability(button,disabled) {
  // ARIA-disabled plus the explicit click guard keep keyboard focus on
  // this control while its IndexedDB operation is pending.
  button.setAttribute("aria-disabled",String(disabled));
}
function showBookmarkState(button,marked,disabled) {
  button.textContent=marked ? "★ Bookmarked" : "☆ Bookmark";
  button.classList.toggle("bookmarked",marked);
  button.setAttribute("aria-pressed",String(marked));
  button.title=marked ? "Remove this chapter bookmark" : "Bookmark this chapter";
  bookmarkAvailability(button,disabled);
}
async function updateBookmarkBtn() {
  const button=$("bookmark-btn"),id=currentId,revision=++bookmarkRevision;
  if (!button) return;
  if (!chapterReady || !id) {
    showBookmarkState(button,false,true);
    return;
  }
  bookmarkAvailability(button,true);
  try {
    const marked=await isChapterBookmarked(id,byId.get(id)?.title);
    if (revision!==bookmarkRevision || id!==currentId || !chapterReady) return;
    showBookmarkState(button,marked,pendingBookmarks.has(id));
  } catch {
    if (revision!==bookmarkRevision || id!==currentId) return;
    showBookmarkState(button,false,true);
    say("Bookmarks are unavailable in this browser.");
  }
}

// A favorite belongs to a canonical published record, not the current
// chapter's subpage or document path.
let favoriteRevision=0;
const pendingFavorites=new Set();
function currentFavoriteNumber() {
  if (!chapterReady || !currentId) return null;
  const number=recordOf(currentId)?.number;
  if (!number || !resolveFavorite(number,elements,id=>byId.has(id)).chapter) return null;
  return number;
}
function showFavoriteState(button,marked,disabled) {
  button.textContent=marked ? "♥ Favorited record" : "♡ Favorite record";
  button.setAttribute("aria-pressed",String(marked));
  button.setAttribute("aria-disabled",String(disabled));
  button.title=marked ? "Remove this record from favorites" : "Favorite this record";
}
async function updateFavoriteBtn() {
  const button=$("favorite-btn"), number=currentFavoriteNumber(), revision=++favoriteRevision;
  if (!button) return;
  button.hidden=!number;
  if (!number) {showFavoriteState(button,false,true);return;}
  button.setAttribute("aria-disabled","true");
  try {
    const marked=await isRecordFavorited(number);
    if (revision!==favoriteRevision || number!==currentFavoriteNumber()) return;
    showFavoriteState(button,marked,pendingFavorites.has(number));
  } catch {
    if (revision!==favoriteRevision || number!==currentFavoriteNumber()) return;
    showFavoriteState(button,false,true);
    say("Favorites are unavailable in this browser.");
  }
}
function initFavorites() {
  const button=$("favorite-btn");
  button.addEventListener("click",async()=>{
    const number=currentFavoriteNumber();
    if (!number || pendingFavorites.has(number) || button.getAttribute("aria-disabled")==="true") return;
    pendingFavorites.add(number);
    button.setAttribute("aria-disabled","true");
    try {
      const marked=await toggleRecordFavorite(number);
      if (number===currentFavoriteNumber()) say(marked?"Record favorited.":"Record removed from favorites.");
      await renderMyReading();
    } catch {if (number===currentFavoriteNumber()) say("Could not change favorite.");}
    finally {pendingFavorites.delete(number);await updateFavoriteBtn();}
  });
}

function initBookmarks() {
  const button=$("bookmark-btn");
  button?.addEventListener("click",async()=>{
    const id=currentId;
    if (!chapterReady || !id || pendingBookmarks.has(id) || button.getAttribute("aria-disabled")==="true") return;
    const title=byId.get(id)?.title, record=recordOf(id)?.number||null;
    pendingBookmarks.add(id);
    bookmarkAvailability(button,true);
    try {
      const marked=await toggleChapterBookmark(id,title,record);
      if (currentId===id && chapterReady) say(marked?"Chapter bookmarked.":"Chapter bookmark removed.");
      await renderMyReading();
    } catch {
      if (currentId===id) say("Could not change this chapter bookmark.");
    } finally {
      pendingBookmarks.delete(id);
      await updateBookmarkBtn();
    }
  });
}

function captureHighlight() {
  if (!chapterReady || !currentId) return null;
  const page = $("page"), sel = window.getSelection();
  if (!sel || sel.rangeCount !== 1 || sel.isCollapsed) return null;
  const range = sel.getRangeAt(0);
  if (!page.contains(range.startContainer) || !page.contains(range.endContainer)) return null;
  const text = sel.toString().trim();
  if (text.length < 2) return null;
  let anchor = null;
  // Find the heading preceding the selected text. The excerpt itself
  // stays separate from the authoritative chapter; navigation uses a
  // section anchor when one is available.
  for (const heading of page.querySelectorAll("h1[id],h2[id],h3[id],h4[id],h5[id],h6[id]")) {
    if (heading.contains(range.startContainer) ||
        (heading.compareDocumentPosition(range.startContainer) & Node.DOCUMENT_POSITION_FOLLOWING)) {
      anchor = heading.id;
    } else break;
  }
  return { chapterId: currentId, text, range: anchor ? {anchor} : null };
}

// Drafts remain chapter-scoped while the page is open; only explicit Save
// writes to the private reader database.
const noteDrafts = new Map();
const pendingNotes = new Set();
let noteChapter = null;
let noteEditorRevision = 0;
function syncNoteButton() {
  const button = $("add-note-btn");
  if (button) button.disabled = !chapterReady || !currentId || pendingNotes.has(currentId);
}
function closeNoteEditor({discard=false}={}) {
  const dialog = $("note-dialog");
  if (noteChapter) {
    if (discard) noteDrafts.delete(noteChapter);
    else noteDrafts.set(noteChapter,$("note-draft").value);
  }
  noteChapter = null;
  noteEditorRevision++;
  if (dialog?.open) dialog.close();
}
function initNotes() {
  const dialog = $("note-dialog"), input = $("note-draft"), status = $("note-status"), save = $("save-note-btn"), cancel=$("cancel-note-btn");
  $("add-note-btn").addEventListener("click", () => {
    if (!chapterReady || !currentId || pendingNotes.has(currentId)) return;
    noteChapter = currentId;
    noteEditorRevision++;
    $("note-chapter").textContent = byId.get(noteChapter)?.title || noteChapter;
    input.value = noteDrafts.get(noteChapter) || "";
    input.disabled = false;
    save.disabled = false;
    cancel.disabled = false;
    status.textContent = "";
    dialog.showModal();
    input.focus();
  });
  cancel.addEventListener("click",()=>{if (!pendingNotes.has(noteChapter)) closeNoteEditor({discard:true});});
  dialog.addEventListener("cancel",event=>{
    event.preventDefault();
    if (!pendingNotes.has(noteChapter)) closeNoteEditor({discard:true});
  });
  $("note-form").addEventListener("submit",async event=>{
    event.preventDefault();
    const id=noteChapter, revision=noteEditorRevision, text=input.value.trim();
    if (!id || id!==currentId || !chapterReady || pendingNotes.has(id)) return;
    if (!text) {status.textContent="Enter a note before saving.";input.focus();return;}
    const title=byId.get(id)?.title,record=recordOf(id)?.number||null;
    pendingNotes.add(id);
    input.disabled=true;save.disabled=true;cancel.disabled=true;
    status.textContent="Saving note…";
    syncNoteButton();
    try {
      await addNote(id,text,title,record);
      noteDrafts.delete(id);
      if (noteChapter===id && noteEditorRevision===revision) closeNoteEditor({discard:true});
      await renderMyReading();
      say("Note saved in My Reading.");
    } catch {
      if (noteChapter===id && noteEditorRevision===revision) {
        status.textContent="Could not save note. Your draft is still here.";
        input.disabled=false;save.disabled=false;cancel.disabled=false;
        input.focus();
      } else say("Could not save note. Reopen its chapter to retry your draft.");
    } finally {
      pendingNotes.delete(id);
      syncNoteButton();
    }
  });
}

// This editor is bound to an existing note ID and snapshot, not the
// currently viewed chapter. Imported notes remain editable on the cover.
let editingNote=null, editNotePending=false;
function openSavedNoteEditor(note) {
  if (editNotePending || $("edit-note-dialog").open) return;
  editingNote={...note};
  $("edit-note-chapter").textContent=note.heading || byId.get(canonicalId(note.chapterId))?.title || note.chapterId;
  $("edit-note-draft").value=note.text;
  $("edit-note-status").textContent="";
  $("edit-note-draft").disabled=false;
  $("save-edit-note").disabled=false;
  $("cancel-edit-note").disabled=false;
  $("edit-note-dialog").showModal();
  $("edit-note-draft").focus();
}
function initNoteEditing() {
  const dialog=$("edit-note-dialog"), input=$("edit-note-draft"), status=$("edit-note-status"),
    save=$("save-edit-note"),cancel=$("cancel-edit-note");
  async function refreshNoteList(id) {
    await renderMyReading();
    const button=[...$("notes-list").querySelectorAll("button[data-edit-note]")].find(b=>b.dataset.editNote===id);
    if (button) button.focus();
    else $("my-reading").querySelector("summary")?.focus();
  }
  const close=()=>{
    if (editNotePending) return;
    const id=editingNote?.id;
    editingNote=null;
    dialog.close();
    void refreshNoteList(id);
  };
  cancel.addEventListener("click",close);
  dialog.addEventListener("cancel",event=>{event.preventDefault();close();});
  $("edit-note-form").addEventListener("submit",async event=>{
    event.preventDefault();
    if (!editingNote || editNotePending) return;
    const original=editingNote,text=input.value.trim();
    if (!text) {status.textContent="Enter a note before saving.";input.focus();return;}
    editNotePending=true;
    input.disabled=true;save.disabled=true;cancel.disabled=true;
    status.textContent="Saving changes…";
    try {
      const updated=await updateNote(original.id,text,original);
      if (!updated) {
        status.textContent="This note was removed in another reader. Your draft is still here; copy it before closing.";
      } else {
        editingNote=null;
        dialog.close();
        await refreshNoteList(original.id);
        say("Saved note updated.");
      }
    } catch(error) {
      status.textContent=error?.code==="NOTE_CONFLICT"
        ? "This note changed in another reader. Your draft is still here; copy it before closing and reopen the current note."
        : "Could not save changes. Your draft is still here.";
    } finally {
      editNotePending=false;
      input.disabled=false;save.disabled=false;cancel.disabled=false;
      if (dialog.open) input.focus();
    }
  });
}

function initHighlights() {
  const button = $("highlight-btn");
  if (!button) return;
  let pointerSelection = null;
  // Pointer default focus may collapse the selection before click.
  button.addEventListener("pointerdown", () => { pointerSelection = captureHighlight(); });
  button.addEventListener("pointercancel", () => { pointerSelection = null; });
  button.addEventListener("click", async event => {
    const excerpt = captureHighlight() || (event.detail > 0 ? pointerSelection : null);
    pointerSelection = null;
    if (!excerpt || excerpt.chapterId !== currentId || !chapterReady) {
      say("Select text inside the open chapter before saving a highlight.");
      return;
    }
    try {
      await addHighlight(excerpt.chapterId, excerpt.text, excerpt.range, "#f0d887");
      await renderMyReading();
      say("Highlight saved in My Reading.");
    } catch { say("Could not save highlight. Your selection was not changed."); }
  });
}

/* ---------- export / import / reset ---------- */
function initDataManagement() {
  $("export-btn")?.addEventListener("click", async () => {
    try {
      const data = await exportReaderData();
      const blob = new Blob([data], { type: "application/json" });
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = `mat-reader-backup-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
      say("Reader backup downloaded.");
    } catch { say("Could not export reader data. Your saved data is unchanged."); }
  });
  $("import-btn")?.addEventListener("click", () => $("import-file")?.click());
  $("import-file")?.addEventListener("change", async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    try {
      const text = await file.text();
      await importReaderData(text);
      alert("Data imported successfully.");
      renderMyReading();
      renderCoverHistory();
      updateBookmarkBtn();
      updateFavoriteBtn();
    } catch (err) {
      alert("Import failed: " + err.message);
    }
    e.target.value = "";
  });
  $("clear-cache-btn")?.addEventListener("click", async () => {
    if (!confirm("Clear translation cache? This won't affect bookmarks or notes.")) return;
    await clearTemporaryCache();
    alert("Cache cleared.");
  });
  $("clear-prefs-btn")?.addEventListener("click", async () => {
    if (!confirm("Reset theme, font size, reading mode, desktop sidebar and speech/translation preferences? Your saved reading data and suggestions will be kept.")) return;
    let stored=true;
    try { await clearReadingPreferences(); } catch { stored=false; }
    const failed=preferences.reset();
    window.dispatchEvent(new Event("mat-preferences-reset"));
    if (!failed.length && stored) alert("Reading preferences reset.");
    else alert("Reading controls reset for this page, but some browser preferences could not be cleared. Saved reading data was not deleted.");
  });
  $("delete-all-btn")?.addEventListener("click", async () => {
    if (clearingReaderData) return;
    if (!confirm("Delete saved notes, highlights, bookmarks, favorites, reading/search history and private suggestions? Display preferences and the offline book will be kept. Copy suggestions and export a backup first if needed.")) return;
    if (!confirm("This cannot be undone. Close any other reader tabs first, as active tabs may save new data. Continue?")) return;
    clearingReaderData=true;
    const app=$("app"), previousInert=app.inert;
    app.inert=true;
    let cleared=false;
    try {
      // Stop delayed producers and wait for writes already in flight before
      // the atomic IndexedDB clear. Moving to the cover avoids making a new
      // reading position from a still-open chapter after deletion.
      await Promise.all([readingPosition.discard(),searchController?.pauseAndDrain(),Promise.allSettled([...historyWrites])]);
      await deleteAllData();
      cleared=true;
      const suggestionsCleared=suggestions.clear();
      noteDrafts.clear();
      location.hash="#cover";
      showCover();
      await Promise.all([renderMyReading(),renderCoverHistory(),updateBookmarkBtn(),updateFavoriteBtn()]);
      alert(suggestionsCleared ? "Saved reading data and suggestions deleted."
        : "Saved reading data deleted, but browser suggestions could not be cleared.");
    } catch {
      alert("Could not complete deletion. Saved data may remain; please try again.");
    } finally {
      clearingReaderData=false;
      searchController?.resume();
      app.inert=previousInert;
      if (!cleared && chapterReady && currentId) readingPosition.enter(currentId,scrollElement());
    }
  });
}

let readingRenderRevision=0;
async function renderMyReading() {
  const revision=++readingRenderRevision;
  try {
    const [bms,notes,highlights,favs,sh]=await Promise.all([
      getBookmarks(),getNotes(),getHighlights(),getFavorites(),getSearchHistory()
    ]);
    if (revision!==readingRenderRevision) return;
    const bmList = $("bookmarks-list");
    bmList.replaceChildren();
    if (!bms.length) {
      const empty=document.createElement("p");
      empty.className="empty-note";
      empty.textContent="No bookmarks yet.";
      bmList.appendChild(empty);
    }
    for (const bookmark of bms) {
      const row=document.createElement("div");
      row.className="bookmark-entry";
      const doc=byId.get(canonicalId(bookmark.chapterId));
      const destination=document.createElement(doc?"a":"span");
      if(doc) destination.href=route(doc.id);
      const title=document.createElement("strong");
      title.textContent=bookmark.heading || doc?.title || bookmark.chapterId;
      const record=document.createElement("span");
      record.textContent=bookmark.record || "";
      destination.append(title,record);
      if (!doc) {
        destination.title="Chapter unavailable in this edition";
        record.textContent += " · unavailable";
      }
      const remove=document.createElement("button");
      remove.textContent="✕";
      remove.dataset.bm=bookmark.id;
      remove.setAttribute("aria-label","Remove saved bookmark");
      remove.onclick=async()=>{
        remove.disabled=true;
        try {
          await removeBookmark(bookmark.id);
          await updateBookmarkBtn();
          await renderMyReading();
          say("Saved bookmark removed.");
        } catch {remove.disabled=false;say("Could not remove bookmark.");}
      };
      row.append(destination,remove);
      bmList.appendChild(row);
    }

    const notesList = $("notes-list");
    notesList.replaceChildren();
    if (!notes.length) {
      const empty=document.createElement("p");
      empty.className="empty-note";
      empty.textContent="No notes yet.";
      notesList.appendChild(empty);
    }
    for (const note of notes) {
      const row=document.createElement("div");
      row.className="note-entry saved-note-entry";
      const doc=byId.get(canonicalId(note.chapterId));
      const destination=document.createElement(doc?"a":"span");
      if (doc) destination.href=route(doc.id);
      else destination.title="Chapter unavailable in this edition";
      destination.style.minWidth="0";
      const title=document.createElement("strong");
      title.textContent=note.heading || doc?.title || note.chapterId;
      const text=document.createElement("span");
      text.className="note-text";
      text.style.whiteSpace="pre-wrap";
      text.style.maxWidth="100%";
      text.style.overflowWrap="anywhere";
      text.textContent=note.text;
      destination.append(title,text);
      const remove=document.createElement("button");
      remove.textContent="✕";
      remove.setAttribute("aria-label","Remove saved note");
      remove.onclick=async()=>{
        remove.disabled=true;
        try {await deleteNote(note.id);await renderMyReading();say("Saved note removed.");}
        catch {remove.disabled=false;say("Could not remove saved note.");}
      };
      const actions=document.createElement("div");
      actions.style.display="flex";
      actions.style.gap="4px";
      const edit=document.createElement("button");
      edit.textContent="Edit";
      edit.setAttribute("aria-label","Edit saved note");
      edit.dataset.editNote=note.id;
      edit.addEventListener("click",()=>openSavedNoteEditor(note));
      actions.append(edit,remove);
      row.append(destination,actions);
      notesList.appendChild(row);
    }

    const excerpts = highlights.sort((a,b) => String(b.createdAt).localeCompare(String(a.createdAt)));
    const highlightList = $("highlights-list");
    highlightList.replaceChildren();
    if (!excerpts.length) {
      const empty = document.createElement("p");
      empty.className = "empty-note";
      empty.textContent = "No saved highlights yet.";
      highlightList.appendChild(empty);
    }
    for (const excerpt of excerpts) {
      const row = document.createElement("div");
      row.className = "note-entry highlight-entry";
      const link = document.createElement("a");
      const anchor = typeof excerpt.range?.anchor === "string" ? excerpt.range.anchor : "";
      link.href = route(excerpt.chapterId, anchor);
      link.style.whiteSpace = "normal";
      link.style.minWidth = "0";
      link.style.overflowWrap = "anywhere";
      const title = document.createElement("strong");
      title.textContent = byId.get(canonicalId(excerpt.chapterId))?.title || excerpt.chapterId;
      const quote = document.createElement("span");
      quote.className = "note-text highlight-text";
      quote.style.whiteSpace = "normal";
      quote.style.maxWidth = "none";
      quote.style.overflowWrap = "anywhere";
      quote.textContent = excerpt.text;
      link.append(title, quote);
      const remove = document.createElement("button");
      remove.textContent = "✕";
      remove.setAttribute("aria-label", "Remove saved highlight");
      remove.addEventListener("click", async () => {
        try { await removeHighlight(excerpt.id); await renderMyReading(); say("Saved highlight removed."); }
        catch { say("Could not remove saved highlight."); }
      });
      row.append(link, remove);
      highlightList.appendChild(row);
    }

    const favList = $("favorites-list");
    favList.replaceChildren();
    if (!favs.length) {
      const empty=document.createElement("p");
      empty.className="empty-note";
      empty.textContent="No favorites yet.";
      favList.appendChild(empty);
    }
    const shownFavorites=new Set();
    for (const favorite of favs) {
      const number=favoriteNumber(favorite.recordNumber);
      const row=document.createElement("div");
      row.className="favorite-entry";
      const target=resolveFavorite(favorite.recordNumber,elements,id=>byId.has(id));
      if (target.chapter && shownFavorites.has(number)) continue;
      if (target.chapter) shownFavorites.add(number);
      const link=document.createElement(target.chapter?"a":"span");
      if (target.chapter) link.href=route(target.chapter);
      else link.title="Record unavailable in this edition";
      link.textContent=(target.name ? target.label+" · "+target.name : target.label)+(target.chapter?"":" · unavailable");
      const remove=document.createElement("button");
      remove.textContent="✕";
      remove.dataset.fav=String(favorite.recordNumber);
      remove.setAttribute("aria-label","Remove favorite");
      remove.onclick=async()=>{
        remove.disabled=true;
        try {
          // Published aliases represent one logical record; unavailable
          // imports remain removable using their original typed key.
          if (target.chapter) await removeRecordFavorite(number);
          else await removeFavorite(favorite.recordNumber);
          await renderMyReading();
          await updateFavoriteBtn();
          say("Favorite removed.");
        } catch {remove.disabled=false;say("Could not remove favorite.");}
      };
      row.append(link,remove);
      favList.appendChild(row);
    }

    const shList = $("search-history-list");
    if (sh.length) {
      shList.innerHTML = sh.map((s) =>
        `<div class="search-hist-entry"><a href="#" data-query="${esc(s.query)}">${esc(s.query)}</a></div>`
      ).join("");
      shList.querySelectorAll("a[data-query]").forEach(link => {
        link.addEventListener("click", event => {
          event.preventDefault();
          const search = $("search");
          search.value = link.dataset.query;
          search.focus();
          search.dispatchEvent(new Event("input"));
        });
      });
    } else {
      shList.innerHTML = `<p class="empty-note">No search history.</p>`;
    }
  } catch {}
}

/* ---------- 118-element data ---------- */
let elements118 = [];
let chartData = null;
async function loadElements118() {
  const d = await getJSON("./data/elements-118.json", { elements: [] });
  elements118 = d.elements || [];
}
async function loadChartData() {
  chartData = await getJSON("./data/chart-datasets.json", null);
}

/* ---------- init ---------- */
(async function init() {
  const [manifest, sidx, vidx, els, ids, per, russ, comb] = await Promise.all([
    getJSON("./manifest.json", null),
    getJSON("./search-index.json", { docs: [], related: [] }),
    getJSON("./visuals-index.json", { visuals: [] }),
    getJSON("./elements.json", { elements: [] }),
    getJSON("./identities.json", { identities: {} }),
    getJSON("./periodic.json", { cells: [] }),
    getJSON("./data/russell-periodic.json", { octaves: [], frequency_ranges_hz: {} }),
    getJSON("./data/combined-periodic.json", { overlay: [] }),
  ]);
  if (!manifest) {
    $("book-status").textContent = "Could not load the book manifest. Is the preview server running?";
    return;
  }
  searchDocs = sidx.docs || [];
  related = sidx.related || [];
  searchById = new Map(searchDocs.map((d) => [d.id, d]));
  visuals = (vidx.visuals || []).map((v) => ({ ...v, items: v.items || [] }));
  elements = els.elements || [];
  identities = ids.identities || {};
  periodic = per;
  russellData = russ;
  combinedData = comb;
  await loadElements118();
  await loadChartData();
  buildTOC(manifest);
  const safeInit = (fn, label) => { try { fn(); } catch (e) { console.error("MAT init error:", label, e); } };
  safeInit(initChrome, "initChrome");
  safeInit(initSearch, "initSearch");
  safeInit(initStudio, "initStudio");
  safeInit(initAtlas, "initAtlas");
  safeInit(initScrollSave, "initScrollSave");
  safeInit(initBookmarks, "initBookmarks");
  safeInit(initFavorites, "initFavorites");
  safeInit(initHighlights, "initHighlights");
  safeInit(initNotes, "initNotes");
  safeInit(initNoteEditing, "initNoteEditing");
  safeInit(initDataManagement, "initDataManagement");
  safeInit(initCitations, "initCitations");
  safeInit(initReadingModes, "initReadingModes");
  safeInit(initReadSelection, "initReadSelection");
  safeInit(initPubPreviews, "initPubPreviews");
  safeInit(initOnboarding, "initOnboarding");
  safeInit(initVisualViewer, "initVisualViewer");
  safeInit(initGlossary, "initGlossary");
  safeInit(() => {
    function tryInitCharts() {
      if (typeof Chart !== "undefined" && chartData) {
        const charts = initCharts({ $, chartData });
        if (charts && chartData.abundanceDatasets) {
          if (chartData.abundanceDatasets.universe) charts.renderAbundancePie("chart-cosmic", chartData.abundanceDatasets.universe);
          if (chartData.abundanceDatasets.crust) charts.renderAbundancePie("chart-crust", chartData.abundanceDatasets.crust);
          if (chartData.abundanceDatasets.ocean) charts.renderAbundancePie("chart-ocean", chartData.abundanceDatasets.ocean);
          if (chartData.abundanceDatasets.atmosphere) charts.renderAbundancePie("chart-atmosphere", chartData.abundanceDatasets.atmosphere);
          if (chartData.abundanceDatasets.human) charts.renderAbundancePie("chart-human", chartData.abundanceDatasets.human);
          charts.renderRadar("chart-radar");
        }
      } else {
        setTimeout(tryInitCharts, 200);
      }
    }
    tryInitCharts();
  }, "initCharts");
  window.addEventListener("hashchange", routeFromHash);
  routeFromHash();
  safeInit(renderCoverHistory, "renderCoverHistory");
  safeInit(renderMyReading, "renderMyReading");
})();
