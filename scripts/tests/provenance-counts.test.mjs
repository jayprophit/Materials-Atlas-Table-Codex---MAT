import test from 'node:test';
import assert from 'node:assert/strict';
import { auditProvenance } from '../provenance-audit-lib.mjs';
import { verifyNavigationDetail } from '../provenance-counts.mjs';

function fixture() {
  const a = { path: 'a.md', reference: 'SRC-000001' };
  const b = { path: 'b.md', reference: 'SRC-ALIAS' };
  const u = { path: 'c.json', reference: 'SRC-000002', source_id: 'SRC-000002' };
  const v = { ...u, path: 'd.json' };
  const common = { schema_version: '1.0.0', registry: { sha256: 'fixture' } };
  return {
    nav: {
      ...common,
      summary: {
        registered_sources: 1, cited_sources: 1, citation_occurrences: 5,
        unresolved_citation_occurrences: 6, unresolved_source_ids: [u.source_id],
      },
      detail_index: { path: 'fixture.gz' },
      sources: [{ source_id: a.reference, usages: [
        { ...a, occurrence_count: 3 }, { ...b, occurrence_count: 2 },
      ] }],
      unresolved_references: [{ ...u, occurrence_count: 4 }, { ...v, occurrence_count: 2 }],
    },
    detail: {
      ...common, sources: { [a.reference]: { usages: [a, b, a, a, b] } },
      unresolved_references: [u, u, v, u, v, u],
    },
  };
}

test('compact and raw navigation produce the same occurrence and group totals', () => {
  const { nav, detail } = fixture();
  verifyNavigationDetail(nav, detail);
  const compact = auditProvenance(nav);
  const raw = auditProvenance({
    sources: [{ source_id: 'SRC-000001', usages: detail.sources['SRC-000001'].usages }],
    unresolved_references: detail.unresolved_references,
  });
  assert.deepEqual(compact.summary, raw.summary);
  assert.equal(compact.sources[0].usage_count, 5);
  assert.equal(compact.sources[0].usage_group_count, 2);
  assert.equal(compact.summary.total_usage_occurrences, 5);
  assert.equal(compact.summary.total_usage_groups, 2);
  assert.equal(compact.summary.unresolved_reference_occurrences, 6);
  assert.equal(compact.summary.unresolved_reference_groups, 2);
  assert.deepEqual(compact.unresolved_references.by_source_id, { 'SRC-000002': 6 });
});

test('reject malformed weights and missing weights on both compact paths', () => {
  for (const value of [0, -2, 1.3, true, '3', null, undefined, NaN, Infinity, Number.MAX_SAFE_INTEGER + 1]) {
    for (const choose of [nav => nav.sources[0].usages[0], nav => nav.unresolved_references[1]]) {
      const { nav } = fixture();
      const row = choose(nav);
      if (value === undefined) delete row.occurrence_count;
      else row.occurrence_count = value;
      assert.throws(() => auditProvenance(nav), /Invalid occurrence_count/);
    }
  }
  const { nav } = fixture();
  nav.sources[0].usages[0].occurrence_count = Number.MAX_SAFE_INTEGER;
  assert.throws(() => auditProvenance(nav), /Unsafe occurrence total/);
});

test('reject drift in the summary and registered source list', () => {
  for (const field of ['registered_sources', 'cited_sources', 'citation_occurrences',
    'unresolved_citation_occurrences', 'unresolved_source_ids']) {
    const { nav } = fixture();
    nav.summary[field] = 0;
    assert.throws(() => auditProvenance(nav), /Navigation summary mismatch/);
  }
  const { nav } = fixture();
  nav.sources.push(nav.sources[0]);
  assert.throws(() => auditProvenance(nav), /duplicate source ID/);
});

test('equal totals cannot conceal transfers between paths or changes to references', () => {
  for (const choose of [nav => nav.sources[0].usages, nav => nav.unresolved_references]) {
    const { nav, detail } = fixture();
    const rows = choose(nav);
    rows[0].occurrence_count--;
    rows[1].occurrence_count++;
    assert.doesNotThrow(() => auditProvenance(nav));
    assert.throws(() => verifyNavigationDetail(nav, detail), /Occurrence group mismatch/);
  }
  const { nav, detail } = fixture();
  nav.sources[0].usages[1].reference = 'SRC-OTHER';
  assert.throws(() => verifyNavigationDetail(nav, detail), /Occurrence group mismatch/);
});

test('duplicate, absent and misclassified groups fail verification', () => {
  const { nav, detail } = fixture();
  nav.unresolved_references[1].source_id = 'SRC-000003';
  assert.throws(() => verifyNavigationDetail(nav, detail), /Invalid reference/);
  const duplicate = fixture();
  duplicate.nav.sources[0].usages[1] = duplicate.nav.sources[0].usages[0];
  assert.throws(() => auditProvenance(duplicate.nav), /Duplicate navigation group/);
  const missing = fixture();
  missing.nav.sources[0].usages.pop();
  assert.throws(() => verifyNavigationDetail(missing.nav, missing.detail), /Missing occurrence group/);
  const stale = fixture();
  stale.detail.registry = { sha256: 'other' };
  assert.throws(() => verifyNavigationDetail(stale.nav, stale.detail), /metadata mismatch/);
});

test('two missing titles in 410 records stay visible in coverage', () => {
  const sources = Array.from({ length: 410 }, (_, i) => ({
    source_id: 'SRC-' + String(i + 1).padStart(6, '0'), title: i < 408 ? 'Title ' + i : null,
  }));
  const report = auditProvenance({ sources });
  assert.equal(report.field_coverage.title.coverage_percent, 99.51);
  assert.equal(report.field_coverage.title.sources_missing_field, 2);
  assert.equal(report.summary.sources_with_known_redistribution_rights, 0);
});
