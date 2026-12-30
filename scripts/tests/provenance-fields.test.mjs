import test from 'node:test';
import assert from 'node:assert/strict';
import { auditProvenance } from '../provenance-audit-lib.mjs';

test('normalises singular author and published fields without weakening missing-field detection', () => {
  const report = auditProvenance({
    sources: [
      { source_id: 'SRC-000001', title: 'A', registry_metadata: { title: 'A', author: 'Solo Author', published: '2020-01-02', organization: '' } },
      { source_id: 'SRC-000002', title: 'B', registry_metadata: { title: 'B', author: '   ', published: '   ', organization: '' } },
      { source_id: 'SRC-000003', title: 'C', registry_metadata: { title: 'C', authors: ['A. Author', 'B. Author'], year: 2021 } },
    ],
  });
  assert.equal(report.field_coverage.creators.sources_with_field, 2);
  assert.equal(report.field_coverage.creators.sources_missing_field, 1);
  assert.equal(report.field_coverage.publication_date.sources_with_field, 2);
  assert.equal(report.field_coverage.publication_date.sources_missing_field, 1);
  assert.deepEqual(report.field_coverage.creators.missing_source_ids, ['SRC-000002']);
  assert.deepEqual(report.field_coverage.publication_date.missing_source_ids, ['SRC-000002']);
  assert.deepEqual(report.field_normalisation.creators, ['authors', 'author', 'organization']);
  assert.deepEqual(report.field_normalisation.publication_date, ['year', 'publication_date', 'date', 'published']);
});

test('separates metadata presence from rights determination and permission', () => {
  const report = auditProvenance({
    sources: [
      {
        source_id: 'SRC-000010', title: 'Undetermined', registry_metadata: {
          title: 'Undetermined',
          author: 'A. Author',
          published: 2020,
          retrieved: '2026-01-01',
          source_type: 'REPORT',
          doi: '10.1000/undetermined',
          licence: 'USER-SUPPLIED; EXTERNAL-RIGHTS-NOT-DETERMINED',
          redistribution_rights: 'EXTERNAL-RIGHTS-NOT-DETERMINED',
          version: '2',
        },
      },
      {
        source_id: 'SRC-000011', title: 'Determined', registry_metadata: {
          title: 'Determined',
          authors: ['B. Author'],
          year: 2021,
          retrieved: '2026-01-02',
          source_type: 'ARTICLE',
          doi: '10.1000/determined',
          license: 'CC-BY-4.0',
          redistribution_rights: 'Attribution required',
          version: '1.0',
        },
      },
      { source_id: 'SRC-000012', title: 'Absent', registry_metadata: { title: 'Absent' } },
    ],
  });

  assert.equal(report.field_coverage.licence_metadata.sources_with_field, 2);
  assert.equal(report.field_coverage.licence_metadata.sources_missing_field, 1);
  assert.equal(report.field_coverage.redistribution_rights_metadata.sources_with_field, 2);
  assert.equal(report.field_coverage.redistribution_rights_metadata.sources_missing_field, 1);

  assert.deepEqual(report.rights_assessment.licence, { metadata_present: 2, rights_determined: 1, undetermined: 1, missing: 1 });
  assert.deepEqual(report.rights_assessment.redistribution_rights, { metadata_present: 2, rights_determined: 1, undetermined: 1, missing: 1 });
  assert.equal(report.rights_assessment.permission, 'NOT_ASSESSED');
  assert.equal(report.summary.sources_with_licence_metadata_present, 2);
  assert.equal(report.summary.sources_with_licence_determined, 1);
  assert.equal(report.summary.sources_with_licence_undetermined, 1);
  assert.equal(report.summary.sources_with_known_licence, 1);
  assert.equal(report.summary.sources_with_unknown_licence_marker, 1);
  assert.equal(report.summary.sources_with_redistribution_rights_metadata_present, 2);
  assert.equal(report.summary.sources_with_redistribution_rights_determined, 1);
  assert.equal(report.summary.sources_with_redistribution_rights_undetermined, 1);
  assert.equal(report.summary.permission_inferred, false);

  const undetermined = report.sources.find(s => s.source_id === 'SRC-000010');
  assert.equal(undetermined.licence_metadata_present, true);
  assert.equal(undetermined.licence_determined, false);
  assert.equal(undetermined.licence_status, 'UNKNOWN');
  assert.equal(undetermined.has_known_licence, false);
  assert.equal(undetermined.redistribution_rights_metadata_present, true);
  assert.equal(undetermined.redistribution_rights_determined, false);
  assert.equal(undetermined.redistribution_rights_status, 'UNKNOWN');
  assert.equal(undetermined.permission_assessment, 'NOT_ASSESSED');
  assert.equal(undetermined.provenance_band, 'PARTIAL');

  const absent = report.sources.find(s => s.source_id === 'SRC-000012');
  assert.equal(absent.licence_status, 'MISSING');
  assert.equal(absent.redistribution_rights_status, 'MISSING');
  assert.equal(absent.licence_determined, false);
  assert.equal(absent.redistribution_rights_determined, false);
});
