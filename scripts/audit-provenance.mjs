// Read-only provenance and licensing coverage audit.
import { readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { auditProvenance } from './provenance-audit-lib.mjs';

const args = process.argv.slice(2);
const check = args.includes('--check');
const input = 'data/indexes/source-navigation.json';
const output = 'data/quality/provenance-coverage.json';
const markdown = 'docs/09-production/Provenance-Coverage.md';
const navigationBytes = readFileSync(input);
const navigation = JSON.parse(navigationBytes.toString('utf8'));
const report = auditProvenance(navigation, { sourceNavigationPath: input });
report.source_navigation_sha256 = createHash('sha256').update(navigationBytes).digest('hex');

const json = JSON.stringify(report, null, 2) + '\n';
const summary = report.summary;
const fieldRows = Object.entries(report.field_coverage)
  .map(([field, value]) => `| ${field} | ${value.sources_with_field} | ${value.sources_missing_field} | ${value.coverage_percent}% |`)
  .join('\n');
const md = `# Provenance and licensing coverage audit

This read-only audit summarises provenance metadata coverage in the generated source navigation report. It does not admit scientific values or sources, verify scientific accuracy, or establish redistribution permission. A licence or rights field marked KNOWN may still contain publisher-specific conditions requiring review.

- Registered sources: ${summary.registered_sources}
- Cited sources: ${summary.cited_sources}
- Uncited sources: ${summary.uncited_sources}
- Total citation occurrences: ${summary.total_usage_occurrences}
- Complete provenance band: ${summary.complete_provenance_band}
- Partial provenance band: ${summary.partial_provenance_band}
- Minimal provenance band: ${summary.minimal_provenance_band}
- Known licence metadata: ${summary.sources_with_known_licence}
- Missing licence metadata: ${summary.sources_missing_licence_metadata}
- Unknown licence marker: ${summary.sources_with_unknown_licence_marker}
- Known redistribution-rights metadata: ${summary.sources_with_known_redistribution_rights}
- Missing redistribution-rights metadata: ${summary.sources_missing_redistribution_rights_metadata}
- Unknown redistribution-rights marker: ${summary.sources_with_unknown_redistribution_rights_marker}
- Known version/edition metadata: ${summary.sources_with_known_version_or_edition}
- Missing version/edition metadata: ${summary.sources_missing_version_or_edition}
- Missing retrieval/access date: ${summary.sources_missing_retrieval_or_access_date}
- Sources with invalid external links: ${summary.sources_with_invalid_external_links}
- Sources with local target problems: ${summary.sources_with_local_target_problems}
- Unresolved source IDs: ${summary.unresolved_source_ids.length} (${summary.unresolved_reference_occurrences} occurrences)
- Duplicate DOI groups: ${summary.duplicate_doi_groups} (${summary.duplicate_doi_groups_without_complete_justification} without complete justification)
- Duplicate title groups: ${summary.duplicate_title_groups}
- Parse issues: ${summary.parse_issue_count}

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
  console.log(`Provenance coverage written: ${summary.registered_sources} sources, ${summary.sources_missing_licence_metadata} missing licence metadata, ${summary.sources_missing_redistribution_rights_metadata} missing rights metadata, ${summary.unresolved_source_ids} missing unresolved source IDs.`);
}
