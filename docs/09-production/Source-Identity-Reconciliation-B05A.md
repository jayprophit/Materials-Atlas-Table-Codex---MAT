# Source identity reconciliation — MAT-B05-A

Recorded: 2026-12-31
Base main: `54cb1a55d2b4b4f9c267e9a236d7193f5dc56261`
Machine-readable record: `data/quality/source-identity-reconciliation-b05a.json`

This batch reconciles all 21 recovered historical Neon bibliography definitions and their 7 explicit historical alias identifiers. No scientific values, permissions or prior evidence were modified or invented; identifiers use non-breaking hyphens here to avoid creating new navigation mentions.

## Dispositions

- **Confirmed canonical sources (19):** SRC‑000190, SRC‑000192, SRC‑000193, SRC‑000194, SRC‑000196, SRC‑000197, SRC‑000199, SRC‑000200, SRC‑000201, SRC‑000202, SRC‑000203, SRC‑000205, SRC‑000206, SRC‑000207, SRC‑000208, SRC‑000209, SRC‑000210, SRC‑000211, SRC‑000212. Each retains the exact recovered bibliographic fields and explicit unknown markers where the historical definition lacked metadata.
- **Confirmed historical aliases (2 definitions / 7 historical alias IDs):** SRC‑000195 and SRC‑NE‑006 map to SRC‑000320 after official NOAA page title and Neon entry verification; SRC‑000213 maps to SRC‑000196 by exact DOI/title/authors/year/journal/volume/pages match. SRC‑NE‑001, SRC‑NE‑003, SRC‑NE‑004, SRC‑NE‑005, SRC‑NE‑GEO‑001 and SRC‑NE‑LASER‑001 are attached as explicit aliases to their recovered definitions.
- **Same work, separate accession:** SRC‑000212 is linked `same_work_as` SRC‑000192 but retained separately because the historical definition supplied no URL/DOI or explicit alias declaration; no title-only merge was performed.
- **Existing work relationships preserved:** SRC‑000190 is linked `same_work_as` SRC‑000005 following the element-specific ASD precedent; SRC‑000194 is linked `same_work_as` SRC‑000300 after official NIST page verification; SRC‑000193 remains distinct from SRC‑000518 (later 2026 gas retrieval) and SRC‑000197 remains distinct from SRC‑000301 (BIPM CIPM recommendation).
- **Metadata limits:** SRC‑000207 and SRC‑000210 retain missing journal/author/date/identifier fields as unknown rather than inventing values.

## Remaining queue

After this batch the unresolved queue is 13 identifiers, 17 mentions and 15 groups: SRC‑000288 through SRC‑000299 (Genesis historical Neon/Aluminium recovery definitions without recovered original source definitions) and SRC‑000423 (documentation/diagnostic identifier). No merge or deletion was performed for these remaining identifiers.

## Boundaries

- `production_ready: false`
- `verified_implementation_fraction: null`
- `independence: NOT_INDEPENDENT`
- Additional expenditure: £0
- No external rights-holder contact, permission or scientific acceptance was inferred.
