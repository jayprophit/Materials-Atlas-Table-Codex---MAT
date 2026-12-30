// Navigation compacts repeated mentions within one source by (path, reference).
// Keep both measures. No classification of scientific claims is made here.
function add(a, b) {
  if (!Number.isSafeInteger(a + b)) throw new Error('Unsafe occurrence total');
  return a + b;
}

function groupKey(row) {
  return JSON.stringify([row.path, row.reference ?? row.source_id]);
}

function countRows(rows, compact, byId) {
  if (!Array.isArray(rows)) throw new Error('Expected an array of navigation rows');
  const groups = new Set();
  let count = 0;
  for (const row of rows) {
    const n = Object.hasOwn(row, 'occurrence_count') ? row.occurrence_count : compact ? null : 1;
    if (!Number.isSafeInteger(n) || n < 1) throw new Error('Invalid occurrence_count');
    const key = groupKey(row);
    if (compact && groups.has(key)) throw new Error('Duplicate navigation group');
    groups.add(key);
    count = add(count, n);
    if (byId) {
      if (typeof row.source_id !== 'string' || !row.source_id.trim()) throw new Error('Missing unresolved ID');
      byId.set(row.source_id, add(byId.get(row.source_id) ?? 0, n));
    }
  }
  return { count, groups: groups.size };
}

export function countNavigation(nav) {
  const compact = nav.detail_index != null;
  if (!Array.isArray(nav.sources)) throw new Error('Missing source list');
  const usage = new Map();
  let total = 0, groups = 0;
  for (const source of nav.sources) {
    const id = source.source_id;
    if (typeof id !== 'string' || !id.trim() || usage.has(id)) throw new Error('Missing or duplicate source ID');
    const counts = countRows(compact ? source.usages : source.usages ?? [], compact);
    usage.set(id, counts);
    total = add(total, counts.count);
    groups = add(groups, counts.groups);
  }
  const unresolvedBy = new Map();
  const rows = compact ? nav.unresolved_references : nav.unresolved_references ?? [];
  const unresolved = countRows(rows, compact, unresolvedBy);
  for (const id of unresolvedBy.keys()) if (usage.has(id)) throw new Error('Registered source marked unresolved');
  const expected = {
    citation_occurrences: total,
    unresolved_citation_occurrences: unresolved.count,
  };
  if (compact) {
    expected.registered_sources = usage.size;
    expected.cited_sources = [...usage.values()].filter(x => x.count > 0).length;
    if (JSON.stringify(nav.summary?.unresolved_source_ids) !== JSON.stringify([...unresolvedBy.keys()].sort())) {
      throw new Error('Navigation summary mismatch for unresolved_source_ids');
    }
  }
  for (const [field, value] of Object.entries(expected)) {
    if ((compact || Object.hasOwn(nav.summary ?? {}, field)) && nav.summary?.[field] !== value) {
      throw new Error('Navigation summary mismatch for ' + field);
    }
  }
  return { usage, total, groups, unresolved, bySourceId: Object.fromEntries(unresolvedBy) };
}

// Check every compact group against the raw detail. Equal grand totals alone
// cannot detect mentions shifted between references or paths.
export function verifyNavigationDetail(nav, detail) {
  if (nav.schema_version !== detail.schema_version || nav.registry?.sha256 !== detail.registry?.sha256) {
    throw new Error('Navigation detail metadata mismatch');
  }
  if (Object.keys(detail.sources).length !== nav.sources.length) throw new Error('Detail source count mismatch');
  function compare(groups, rows, label, unresolved = false) {
    if (!Array.isArray(rows) || !Array.isArray(groups)) throw new Error('Missing rows for ' + label);
    const actual = new Map();
    const key = row => {
      if (typeof row.path !== 'string' || !row.path || typeof row.reference !== 'string' || !row.reference ||
          (unresolved && row.source_id !== row.reference)) throw new Error('Invalid reference for ' + label);
      return groupKey(row);
    };
    for (const row of rows) {
      if (Object.hasOwn(row, 'occurrence_count')) throw new Error('Expected raw detail rows');
      const k = key(row);
      actual.set(k, (actual.get(k) ?? 0) + 1);
    }
    for (const group of groups) {
      const k = key(group);
      if (!actual.has(k) || actual.get(k) !== group.occurrence_count) {
        throw new Error('Occurrence group mismatch for ' + label);
      }
      actual.delete(k);
    }
    if (actual.size) throw new Error('Missing occurrence group for ' + label);
  }
  for (const source of nav.sources) {
    compare(source.usages, detail.sources[source.source_id]?.usages, source.source_id);
  }
  compare(nav.unresolved_references, detail.unresolved_references, 'unresolved references', true);
}
