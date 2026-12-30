import test from 'node:test';
import assert from 'node:assert/strict';
import { auditProvenance } from '../provenance-audit-lib.mjs';

const validLink = { field_path: '$.url', url: 'https://example.org/source', status: 'REGISTERED-NOT-LIVE-CHECKED' };

function source(source_id, registry_metadata, overrides = {}) {
  return {
    source_id,
    title: registry_metadata.title ?? null,
    source_type: registry_metadata.source_type ?? null,
    year: registry_metadata.year ?? null,
    registry_metadata,
    external_links: [],
    local_links: [],
    usages: [],
    ...overrides,
  };
}

const fixture = {
  summary: { registered_sources: 4, cited_sources: 1 },
  sources: [
    source(
      'SRC-000001',
      {
        title: 'Complete source',
        authors: ['A. Author'],
        year: 2024,
        source_type: 'ARTICLE',
        retrieved: '2026-01-02',
        license: 'CC-BY-4.0',
        redistribution_rights: 'Attribution required',
        version: '1.0',
        doi: '10.1000/full',
      },
      { external_links: [validLink], usages: [{ path: 'docs/a.md', reference: 'SRC-000001' }] }
    ),
    source(
      'SRC-000002',
      {
        title: 'Partial source',
        year: 2020,
        source_type: 'DATASET',
        doi: 'https://doi.org/10.1000/duplicate',
      },
      { external_links: [validLink] }
    ),
    source(
      'SRC-000003',
      {
        title: 'Partial source',
        authors: ['B. Author'],
        year: 2021,
        source_type: 'DATASET',
        retrieved: '2026-02-03',
        license: 'UNKNOWN',
        redistribution_rights: 'UNKNOWN',
        version: 'UNKNOWN',
        doi: '10.1000/duplicate',
        same_work_as: 'SRC-000002',
      },
      {
        external_links: [validLink, { field_path: '$.url', url: 'not-a-url', status: 'INVALID-URL' }],
        local_links: [{ field_path: '$.local_path', path: 'data/missing.pdf', status: 'MISSING' }],
      }
    ),
    source(
      'SRC-000004',
      {
        title: 'Partial source',
        authors: ['C. Author'],
        organization: 'Example Lab',
        year: 2022,
        source_type: 'REPORT',
        retrieved: '2026-03-04',
        licence: 'Publisher terms',
        permission: 'Contact publisher',
        edition: '2',
      },
      { external_links: [validLink] }
    ),
  ],
  unresolved_references: [
    { source_id: 'SRC-999999', path: 'docs/x.md', kind: 'MARKDOWN-MENTION' },
    { source_id: 'SRC-999998', path: 'records/x.yaml', kind: 'STRUCTURED-REFERENCE' },
    { source_id: 'SRC-999999', path: 'docs/y.md', kind: 'MARKDOWN-MENTION' },
  ],
  missing_local_targets: [{ source_id: 'SRC-000003', path: 'data/missing.pdf', status: 'MISSING' }],
  issues: [{ path: 'docs/bad.md', type: 'PARSE-ERROR', message: 'bad yaml' }],
};

test('audit inventories provenance fields without admitting scientific values', () => {
  const report = auditProvenance(fixture);
  assert.equal(report.schema_version, '1.0.0');
  assert.equal(report.summary.registered_sources, 4);
  assert.equal(report.summary.cited_sources, 1);
  assert.equal(report.summary.uncited_sources, 3);
  assert.equal(report.summary.total_usage_occurrences, 1);
  // SRC-000004 has all nine metadata fields, including known publisher
  // terms and contact-publisher instructions. Complete metadata is not reuse permission.
  assert.equal(report.summary.complete_provenance_band, 2);
  assert.equal(report.summary.partial_provenance_band, 1);
  assert.equal(report.sources.find(s=>s.source_id==='SRC-000004').fields_met,9);
  assert.equal(report.sources.find(s=>s.source_id==='SRC-000004').provenance_band,'COMPLETE');
  assert.equal(report.summary.minimal_provenance_band, 1);
  assert.equal(report.summary.sources_with_known_licence, 2);
  assert.equal(report.summary.sources_with_unknown_licence_marker, 1);
  assert.equal(report.summary.sources_missing_licence_metadata, 1);
  assert.equal(report.summary.sources_with_known_redistribution_rights, 2);
  assert.equal(report.summary.sources_with_unknown_redistribution_rights_marker, 1);
  assert.equal(report.summary.sources_missing_redistribution_rights_metadata, 1);
  assert.equal(report.summary.sources_with_known_version_or_edition, 2);
  assert.equal(report.summary.sources_missing_version_or_edition, 1);
  assert.equal(report.summary.sources_missing_retrieval_or_access_date, 1);
  assert.equal(report.summary.sources_with_invalid_external_links, 1);
  assert.equal(report.summary.sources_with_local_target_problems, 1);
  assert.deepEqual(report.summary.unresolved_source_ids, ['SRC-999998', 'SRC-999999']);
  assert.equal(report.summary.unresolved_reference_occurrences, 3);
  assert.equal(report.summary.duplicate_doi_groups, 1);
  assert.equal(report.summary.duplicate_doi_groups_without_complete_justification, 1);
  assert.equal(report.summary.duplicate_title_groups, 1);
  assert.equal(report.summary.parse_issue_count, 1);
  assert.match(report.scope, /does not establish reuse permission or scientific accuracy/i);
});

test('field and source evidence identify exact gaps', () => {
  const report = auditProvenance(fixture);
  assert.equal(report.field_coverage.title.sources_with_field, 4);
  assert.equal(report.field_coverage.creators.sources_missing_field, 1);
  assert.equal(report.field_coverage.licence_metadata.sources_missing_field, 1);
  assert.equal(report.field_coverage.redistribution_rights_metadata.sources_with_field, 3);
  assert.equal(report.field_coverage.version_or_edition.sources_missing_field, 1);
  assert.deepEqual(report.licence_status.missing_source_ids, ['SRC-000002']);
  assert.deepEqual(report.licence_status.unknown_marker_source_ids, ['SRC-000003']);
  assert.deepEqual(report.redistribution_rights_status.missing_source_ids, ['SRC-000002']);
  assert.deepEqual(report.redistribution_rights_status.unknown_marker_source_ids, ['SRC-000003']);
  assert.deepEqual(report.retrieval_date.missing_source_ids, ['SRC-000002']);

  const complete = report.sources.find((entry) => entry.source_id === 'SRC-000001');
  assert.equal(complete.fields_met, 9);
  assert.equal(complete.provenance_band, 'COMPLETE');
  assert.equal(complete.licence_status, 'KNOWN');
  assert.equal(complete.has_unresolved_references, false);

  const absent = report.sources.find((entry) => entry.source_id === 'SRC-000002');
  assert.equal(absent.fields_met, 4);
  assert.equal(absent.provenance_band, 'MINIMAL');
  assert.equal(absent.licence_status, 'MISSING');
  assert.deepEqual(absent.missing_fields, [
    'creators',
    'retrieval_or_access_date',
    'licence_metadata',
    'redistribution_rights_metadata',
    'version_or_edition',
  ]);

  const partial = report.sources.find((entry) => entry.source_id === 'SRC-000003');
  assert.equal(partial.provenance_band, 'PARTIAL');
  assert.equal(partial.licence_status, 'UNKNOWN');
  assert.equal(partial.invalid_links.length, 1);
  assert.equal(partial.local_target_problems.length, 1);

  assert.equal(report.duplicate_dois[0].normalized_doi, '10.1000/duplicate');
  assert.equal(report.duplicate_dois[0].justification_present_for_all_but_one, false);
  assert.equal(report.duplicate_titles[0].normalized_title, 'partial source');
  assert.equal(report.unresolved_references.by_source_id['SRC-999999'], 2);
  assert.equal(report.missing_local_targets.length, 1);
  assert.equal(report.parse_issues.length, 1);
  assert.equal(report.limitations.length, 4);
});


test('total usage occurrences sums every source rather than counting cited source IDs',()=>{
 const nav=structuredClone(fixture);
 nav.sources[0].usages.push({path:'docs/b.md',reference:'SRC-000001'});
 nav.sources[1].usages.push({path:'docs/c.md',reference:'SRC-000002'},{path:'docs/d.md',reference:'SRC-000002'});
 const report=auditProvenance(nav);
 assert.equal(report.summary.cited_sources,2);
 assert.equal(report.summary.total_usage_occurrences,4);
});
