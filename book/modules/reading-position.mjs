/* A scroll sample belongs to the document that produced it, not a later route. */
export function scrollPercent({ scrollTop, scrollHeight, clientHeight }) {
  const range = scrollHeight - clientHeight;
  if (!Number.isFinite(range) || range <= 10 || !Number.isFinite(scrollTop)) return null;
  return Math.max(0, Math.min(100, Math.round(100 * scrollTop / range)));
}

export function scrollTarget(metrics, percent) {
  const range = metrics.scrollHeight - metrics.clientHeight;
  if (!Number.isFinite(range) || range <= 10 || !Number.isFinite(percent)) return 0;
  return Math.round(range * Math.max(0, Math.min(100, percent)) / 100);
}

/* Inject timing and persistence so navigation races can be tested precisely. */
export function createReadingPositionTracker({
  save, schedule = setTimeout, cancel = clearTimeout, delay = 800,
}) {
  let chapterId = null, last = null, pending = null, timer = null;
  let changed = false, writes = Promise.resolve();

  function flush() {
    if (timer !== null) { cancel(timer); timer = null; }
    const sample = pending;
    pending = null;
    if (sample) {
      // Keep save order even if a storage operation is still in flight or
      // failed; a late previous write must never replace a newer position.
      const write = () => save(sample.chapterId, sample.percent);
      writes = writes.then(write, write);
    }
    return writes;
  }

  function leave() {
    const result = flush();
    chapterId = null;
    last = null;
    changed = false;
    return result;
  }

  // Deletion must not flush a pending sample after the user's clear.
  // Already-queued writes drain before the clear transaction starts.
  function discard() {
    if (timer!==null) cancel(timer);
    timer=null;pending=null;chapterId=null;last=null;changed=false;
    return writes.catch(()=>{});
  }

  function enter(id, metrics) {
    void leave().catch(() => {});
    chapterId = id;
    last = scrollPercent(metrics);
  }

  function observe(metrics) {
    if (!chapterId) return 0;
    const percent = scrollPercent(metrics);
    if (percent === null) return 0;
    if (percent === last) return percent;
    last = percent;
    changed = true;
    pending = { chapterId, percent };
    if (timer !== null) cancel(timer);
    timer = schedule(() => { void flush().catch(() => {}); }, delay);
    return percent;
  }

  // Restore changes the viewport programmatically before the scroll event;
  // it must not be treated as a new user reading position.
  function rebase(metrics) { last = scrollPercent(metrics); }
  return { enter, leave, observe, flush, discard, rebase, hasChanged: () => changed };
}
