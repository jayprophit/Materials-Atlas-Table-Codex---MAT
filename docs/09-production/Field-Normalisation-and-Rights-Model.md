# Field normalisation and rights model

This note records the MAT-PROV-001 follow-up to the 14 open metadata-definition cases. The changes are tooling and reporting definitions only. No source registry entry, scientific value, provenance record or intake file was altered.

## Field normalisation

- `creators` now accepts a non-empty `authors` array, a non-empty singular `author` field, or a non-empty `organization` field. This resolves the five singular-author cases: `SRC-000062`, `SRC-000078`, `SRC-000139`, `SRC-000149` and `SRC-000185`. Blank or whitespace-only values still count as missing.
- `publication_date` now accepts non-empty `year`, `publication_date`, `date` or `published` fields. This resolves the four published-date cases: `SRC-000309`, `SRC-000310`, `SRC-000311` and `SRC-000324`. A populated field is metadata presence only and does not validate historical accuracy.
- `licence_metadata` and `redistribution_rights_metadata` continue to measure whether metadata is present. Presence is separate from whether a licence or rights position has been determined.

## Rights determination

- Explicit undetermined markers such as `EXTERNAL-RIGHTS-NOT-DETERMINED`, `NOT-DETERMINED`, `UNKNOWN` and `N/A` are reported as `UNKNOWN`, not `KNOWN`. This resolves the five affected licence records: `SRC-000342`, `SRC-000343`, `SRC-000344`, `SRC-000345` and `SRC-000514`.
- The provenance coverage report now separates `metadata_present`, `rights_determined`, `undetermined` and `missing` counts for licence and redistribution-rights metadata.
- Permission is reported as `NOT_ASSESSED`; the audit never infers a reuse grant from a populated field.
- The reusable rights-assessment schema at `data/schema/1.0.0/mat-rights-assessment.schema.json` defines separate fields for metadata presence, metadata validity, legal determination, licence/terms, research use, commercial use, redistribution, modification, attribution, restrictions, evidence and review status. It rejects permission values when `rights_determined` is false and requires rights determination for independent acceptance.

## Review boundary

The audit validates consistency with the local source navigation and compressed detail index. It does not perform live link or DOI checks, legal review, independent scientific review, source admission or scientific value edits. Independent scientific acceptance remains outstanding, and the existing `production_ready: false`, `verified_implementation_fraction: null` and `NOT_INDEPENDENT` statuses remain unchanged.
