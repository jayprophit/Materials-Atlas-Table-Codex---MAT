/* MAT Reader: Search module — full-text search with filters. */
import { esc, searchDocuments, snippet } from "../reader-core.mjs";
import { addSearchHistory } from "./reading-memory.mjs";

export function initSearch({ $, searchDocs, related, flat, route, onHistoryChanged=()=>{} }) {
  const input = $("search"), box = $("results"), live = $("search-status");
  let t = null, paused=false;
  const writes=new Set();
  function cancelPending() {
    const pending=t!==null;
    if (pending) clearTimeout(t);
    t=null;
    return pending;
  }
  function dismiss() {cancelPending();box.hidden=true;live.textContent="";}
  input.addEventListener("input", () => {
    cancelPending();
    if (paused || !input.value.trim()) {dismiss();return;}
    t=setTimeout(()=>{t=null;run(true);},180);
  });
  document.addEventListener("keydown",e=>{
    if (e.key==="Escape" && (t!==null || !box.hidden)) dismiss();
  });
  box.addEventListener("click",e=>{if (e.target.closest("a.res-item")) dismiss();});
  $("adv-toggle").onclick = () => {
    const adv = $("adv"), open = adv.hidden;
    adv.hidden = !open;
    $("adv-toggle").setAttribute("aria-expanded", String(open));
  };
  function run(recordHistory=false) {
    if (paused) return;
    const q = input.value.trim();
    if (!q.length) { box.hidden = true; live.textContent=''; return; }
    if (recordHistory && q.length >= 2) {
      const write=addSearchHistory(q);
      writes.add(write);
      write.then(()=>{if(!paused)onHistoryChanged();}).catch(()=>{}).finally(()=>writes.delete(write));
    }
    const hits = searchDocuments(searchDocs, q, {
      titleOnly: $("opt-title").checked,
      section: $("opt-section").value,
      lane: $("opt-lane").value,
      sort: $("opt-sort").value === "title" ? "title" : "relevance",
    }).slice(0, +$("opt-count").value || 8);
    if (!hits.length) {
      box.innerHTML = `<div class="res-sec">No matches</div>`;
      box.hidden = false;
      live.textContent = "No matches";
      return;
    }
    let html = `<div class="res-sec">Matches</div>`;
    let lastDs = null;
    hits.forEach(({ d }) => {
      if (d.dataset && d.dataset !== lastDs) { html += `<div class="res-sec">${esc("Dataset " + d.dataset)}</div>`; lastDs = d.dataset; }
      else if (!d.dataset) lastDs = null;
      const target = d.id;
      html += `<a class="res-item" href="${route(target)}"><strong>${esc(d.title)}</strong><span>${esc(snippet(d.text, q).slice(0, 140))}</span></a>`;
    });
    if ($("opt-related").checked) {
      const rel = (related[hits[0].d.i] || []).filter((j) => !hits.some((h) => h.d.i === j)).slice(0, 4);
      if (rel.length) {
        html += `<div class="res-sec">Related in this book</div>`;
        rel.forEach((j) => {
          const f = flat[j];
          if (f) html += `<a class="res-item" href="${route(f.id)}"><strong>${esc(f.title)}</strong><span>${esc(f.section)} · shares record references</span></a>`;
        });
      }
    }
    box.innerHTML = html;
    box.hidden = false;
    live.textContent = `${hits.length} matches`;
  }
  for(const id of ['opt-title','opt-section','opt-lane','opt-sort','opt-count','opt-related']) $(id).addEventListener('change',()=>run(cancelPending()));
  return {
    pauseAndDrain() {paused=true;dismiss();input.value="";return Promise.allSettled([...writes]);},
    resume() {paused=false;},
  };
}
