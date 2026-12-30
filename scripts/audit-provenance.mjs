// Read-only provenance and licensing coverage audit.
import { readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { gunzipSync } from 'node:zlib';
import { verifyNavigationDetail } from './provenance-counts.mjs';
import { auditProvenance } from './provenance-audit-lib.mjs';

const args = process.argv.slice(2);
const check = args.includes('--check');
const input = 'data/indexes/source-navigation.json';
const output = 'data/quality/provenance-coverage.json';
const markdown = 'data/quality/provenance-coverage.md';
const navigationBytes = readFileSync(input);
const navigation = JSON.parse(navigationBytes.toString('utf8'));
// Pin local paths instead of opening arbitrary locations from the index.
const detailPath = 'data/indexes/source-navigation-occurrences.json.gz';
const registryPath = 'data/registries/sources.yaml';
function readBoundFile(path, descriptor) {
  if (descriptor?.path !== path) throw new Error('Missing or unexpected input path for ' + path);
  const bytes = readFileSync(path);
  if (createHash('sha256').update(bytes).digest('hex') !== descriptor.sha256) {
    throw new Error('Input digest mismatch for ' + path);
  }
  return bytes;
}
readBoundFile(registryPath, navigation.registry);
const detailBytes = readBoundFile(detailPath, navigation.detail_index);
const detail = JSON.parse(gunzipSync(detailBytes).toString('utf8'));
verifyNavigationDetail(navigation, detail);
const fullReport = auditProvenance(navigation, { sourceNavigationPath: input });
fullReport.source_navigation_sha256 = createHash('sha256').update(navigationBytes).digest('hex');
const report = {
  schema_version: fullReport.schema_version,
  generated_by: fullReport.generated_by,
  source_navigation_path: fullReport.source_navigation_path,
  source_navigation_sha256: fullReport.source_navigation_sha256,
  source_navigation_summary: fullReport.source_navigation_summary,
  source_navigation_detail_sha256: navigation.detail_index.sha256,
  source_registry_sha256: navigation.registry.sha256,
  scope: fullReport.scope,
  field_definitions: fullReport.field_definitions,
  summary: fullReport.summary,
  field_coverage: Object.fromEntries(Object.entries(fullReport.field_coverage).map(([field, value]) => [field, {
    sources_with_field: value.sources_with_field,
    sources_missing_field: value.sources_missing_field,
    coverage_percent: value.coverage_percent,
  }])),
  field_normalisation: fullReport.field_normalisation,
  rights_assessment: fullReport.rights_assessment,
  provenance_bands: fullReport.provenance_bands,
  licence_status: { counts: fullReport.licence_status.counts },
  redistribution_rights_status: { counts: fullReport.redistribution_rights_status.counts },
  version_or_edition_status: { counts: fullReport.version_or_edition_status.counts },
  retrieval_date: { missing_count: fullReport.retrieval_date.missing_source_ids.length },
  unresolved_references: {
    total_occurrences: fullReport.unresolved_references.total_occurrences,
    total_groups: fullReport.unresolved_references.total_groups,
    by_source_id: fullReport.unresolved_references.by_source_id,
  },
  missing_local_targets: fullReport.missing_local_targets,
  local_target_problem_count: fullReport.local_target_problems.length,
  invalid_external_link_count: fullReport.invalid_external_links.length,
  duplicate_dois: fullReport.duplicate_dois.map(({ entries, ...rest }) => rest),
  duplicate_titles: fullReport.duplicate_titles,
  parse_issues: fullReport.parse_issues,
  limitations: fullReport.limitations,
  detailed_report_note: 'Per-source records and full gap lists are produced in memory by provenance-audit-lib.mjs; this committed summary is bounded for review.',
};

const json = JSON.stringify(report, null, 2) + '\n';
const summary = report.summary;
const fieldRows = Object.entries(report.field_coverage)
  .map(([field, value]) => `| ${field} | ${value.sources_with_field} | ${value.sources_missing_field} | ${value.coverage_percent}% |`)
  .join('\n');
const md = `# Provenance and licensing coverage audit

This read-only audit summarises provenance metadata coverage in the generated source navigation report. It does not admit scientific values or sources, verify scientific accuracy, or establish redistribution permission. A licence or rights field marked KNOWN may still contain publisher-specific conditions requiring review. Explicit undetermined markers are reported as UNKNOWN and are not permission.

- Registered sources: ${summary.registered_sources}
- Cited sources: ${summary.cited_sources}
- Uncited sources: ${summary.uncited_sources}
- Resolved navigation mentions: ${summary.total_usage_occurrences} in ${summary.total_usage_groups} groups
- Complete provenance band: ${summary.complete_provenance_band}
- Partial provenance band: ${summary.partial_provenance_band}
- Minimal provenance band: ${summary.minimal_provenance_band}
- Licence metadata present: ${summary.sources_with_licence_metadata_present}
- Licence status determined: ${summary.sources_with_licence_determined}
- Licence status undetermined: ${summary.sources_with_licence_undetermined}
- Missing licence metadata: ${summary.sources_missing_licence_metadata}
- Redistribution-rights metadata present: ${summary.sources_with_redistribution_rights_metadata_present}
- Redistribution-rights status determined: ${summary.sources_with_redistribution_rights_determined}
- Redistribution-rights status undetermined: ${summary.sources_with_redistribution_rights_undetermined}
- Missing redistribution-rights metadata: ${summary.sources_missing_redistribution_rights_metadata}
- Permission inference: NOT_ASSESSED
- Known version/edition metadata: ${summary.sources_with_known_version_or_edition}
- Missing version/edition metadata: ${summary.sources_missing_version_or_edition}
- Missing retrieval/access date: ${summary.sources_missing_retrieval_or_access_date}
- Sources with invalid external links: ${summary.sources_with_invalid_external_links}
- Sources with local target problems: ${summary.sources_with_local_target_problems}
- Unresolved source IDs: ${summary.unresolved_source_ids.length} (${summary.unresolved_reference_occurrences} mentions in ${summary.unresolved_reference_groups} groups)
- Duplicate DOI groups: ${summary.duplicate_doi_groups} (${summary.duplicate_doi_groups_without_complete_justification} without complete justification)
- Duplicate title groups: ${summary.duplicate_title_groups}
- Parse issues: ${summary.parse_issue_count}

Navigation groups combine repeated references in one file for a given source. Mentions include intake records and documentation. They do not measure the number of scientific claims.

## Field coverage

| Field | Present | Missing | Coverage |
|---|---:|---:|---:|
${fieldRows}

Machine-readable evidence: [\`${output}\`](../../data/quality/provenance-coverage.json).

Baseline note: source navigation is generated from the current repository at \`${input}\` (SHA-256 \`${report.source_navigation_sha256}\`). External destinations were not live-checked.
`;

if (check) {
  const currentJson = readFileSync(output, 'utf8');
  const currentMd = readFileSync(markdown, 'utf8');
  if (currentJson !== json || currentMd !== md) {
    console.error('Provenance coverage report is stale. Run npm run audit:provenance.');
    process.exit(1);
  }
  console.log(`Provenance coverage fresh: ${summary.registered_sources} sources, ${summary.sources_missing_licence_metadata} missing licence metadata, ${summary.unresolved_source_ids.length} unresolved source IDs.`);
} else {
  writeFileSync(output, json);
  writeFileSync(markdown, md);
  console.log(`Provenance coverage written: ${summary.registered_sources} sources, ${summary.sources_missing_licence_metadata} missing licence metadata, ${summary.sources_missing_redistribution_rights_metadata} missing rights metadata, ${summary.unresolved_source_ids.length} unresolved source IDs.`);
}
