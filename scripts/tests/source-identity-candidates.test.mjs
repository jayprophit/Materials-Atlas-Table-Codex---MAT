import test from 'node:test';
import assert from 'node:assert/strict';
import {
  analyzeSourceIdentities,
  collectDefinitions,
  normalizeDoi,
  normalizeTitle,
} from '../build-source-identity-candidates.mjs';

test('normalizes titles and DOIs without inventing identity', () => {
  assert.equal(normalizeTitle('The NUBASE2020 Evaluation — Nuclear Properties'), 'the nubase2020 evaluation nuclear properties');
  assert.equal(normalizeDoi('https://doi.org/10.1088/1674-1137/ABDDAE'), '10.1088/1674-1137/abddae');
  assert.equal(normalizeDoi('doi: 10.1088/1674-1137/abddae'), '10.1088/1674-1137/abddae');
});

test('collects only object-level source definitions from nested intake JSON', () => {
  const data = {
    files: [{ blocks: [{ source_ids: ['SRC-000198', 'SRC-000191'] }] }],
    sources: [
      { source: { source_id: 'SRC-000191', title: 'Atomic Weights and Isotopic Compositions for Neon', source_type: 'DATABASE' } },
      { source_id: 'SRC-000198', title: 'The NUBASE2020 evaluation of nuclear physics properties', doi: '10.1088/1674-1137/abddae' },
    ],
  };
  const definitions = collectDefinitions(data, '$');
  assert.equal(definitions.length, 2);
  assert.deepEqual(definitions.map((d) => d.source_id).sort(), ['SRC-000191', 'SRC-000198']);
});

test('candidate matches remain unconfirmed review leads and never auto-merge', () => {
  const report = analyzeSourceIdentities({
    registrySources: [
      { source_id: 'SRC-000008', source_aliases: ['SRC-H-004'], title: 'The NUBASE2020 Evaluation of Nuclear Physics Properties', doi: '10.1088/1674-1137/abddae' },
      { source_id: 'SRC-000191', source_aliases: ['SRC-NE-002'], title: 'Atomic Weights and Isotopic Compositions for Neon', organization: 'NIST' },
    ],
    unresolvedSourceIds: ['SRC-000198', 'SRC-NE-002', 'SRC-999999'],
    definitions: [
      { source_id: 'SRC-000198', path: 'fixture.json$.sources[0]', title: 'The NUBASE2020 evaluation of nuclear physics properties', doi: '10.1088/1674-1137/abddae' },
    ],
  });
  assert.equal(report.summary.unresolved_source_ids, 3);
  assert.equal(report.summary.with_recovered_definition, 1);
  assert.equal(report.summary.candidate_matches, 1);
  const nubase = report.entries.find((entry) => entry.source_id === 'SRC-000198');
  assert.equal(nubase.status, 'CANDIDATE-MATCH-NEEDS-REVIEW');
  assert.deepEqual(nubase.candidate_canonical_ids, ['SRC-000008']);
  assert.deepEqual(nubase.candidate_records[0].basis, ['DOI-EXACT', 'TITLE-NORMALIZED-EXACT']);
  assert.equal(nubase.auto_merged, false);
  assert.equal(report.entries.find((entry) => entry.source_id === 'SRC-NE-002').status, 'NO-RECOVERED-DEFINITION');
});

test('title-only similarity is flagged as a candidate, not confirmation', () => {
  const report = analyzeSourceIdentities({
    registrySources: [{ source_id: 'SRC-000001', title: 'Shared title' }],
    unresolvedSourceIds: ['SRC-000099'],
    definitions: [{ source_id: 'SRC-000099', path: 'fixture.json$.x', title: 'Shared Title', doi: null }],
  });
  const entry = report.entries[0];
  assert.equal(entry.status, 'CANDIDATE-MATCH-NEEDS-REVIEW');
  assert.deepEqual(entry.candidate_records[0].basis, ['TITLE-NORMALIZED-EXACT']);
  assert.equal(entry.auto_merged, false);
});
