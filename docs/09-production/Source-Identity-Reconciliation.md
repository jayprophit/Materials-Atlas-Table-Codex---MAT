# Source identity reconciliation — MAT-B04

Recorded: 2026-12-31  
Base main: `ed16b89e5136e36784a7f9a6de17b8bc73ec3143`  
Machine-readable record: `data/quality/source-identity-reconciliation.json`  
Candidate engine output: `data/quality/source-identity-candidates.json`

This first MAT-B04 checkpoint reconciles the Neon/NUBASE2020 identity groups from the historical intake records. It preserves every previously registered source and every permanent identifier. Identifiers use non-breaking hyphens in this note to avoid creating new navigation mentions; the canonical records retain their exact ASCII identifiers.

## Resolved in this checkpoint

| Historical identifier | Disposition | Canonical destination | Evidence |
| --- | --- | --- | --- |
| SRC‑000198 | Historical alias of an existing work | SRC‑000008 | Historical bibliography definition matches the registered NUBASE2020 DOI, title, authors, journal and year; Crossref metadata for DOI `10.1088/1674-1137/abddae` checked 2026-12-31. Existing registered accessions SRC‑000223, SRC‑000254 and SRC‑000278 retain their `same_work_as` relationship and are not deleted. |
| SRC‑000191 | Recovered as a distinct canonical source | SRC‑000191 | Historical bibliography `$.sources[175].source` defines the NIST “Atomic Weights and Isotopic Compositions for Neon”; the official NIST page retrieved 2026-12-31 carries the exact title and organization. This is a distinct evaluated isotope database source, not NUBASE2020. |
| SRC‑NE‑002 | Historical alias | SRC‑000191 | Explicit historical `source_aliases` entry; no independent work is defined under this identifier. |

Publication year/edition and dataset-specific rights for SRC‑000191 remain explicitly unknown. The recovered page title and organization are bibliographic identity evidence, not scientific validation or reuse permission.

## Historical and related records preserved

- SRC‑000008 remains the canonical NUBASE2020 record with its existing aliases and dataset hash.
- SRC‑000223, SRC‑000254 and SRC‑000278 remain separate registered accessions with their existing `same_work_as` relation to SRC‑000008.
- No source registry entry, scientific value, accession or historical intake file was deleted or rewritten.
- Historical intake references to the resolved identifiers remain in place as historical evidence; navigation resolves them through the canonical/alias index.

## Automated candidate processing

`scripts/build-source-identity-candidates.mjs` scans the canonical registry, source-navigation unresolved identifiers and structured intake definitions. It emits `data/quality/source-identity-candidates.json` with:

- exact DOI and normalized-title candidate matches;
- recovered definition locations;
- explicit status labels for no recovered definition, recovered definition without match, and candidate match needing review;
- `auto_merged: false` on every entry.

Candidate matches are review leads only. They never establish canonical identity, scientific accuracy or rights. The engine has no write path to the registry or intake records.

## Remaining queue

After this checkpoint, 3 of the 44 unresolved identifiers are resolved, covering 52 of the 195 unresolved mentions. The remaining queue is 41 identifiers, 143 unresolved mentions and 79 occurrence groups. All remaining identifiers stay explicitly unresolved; title similarity alone is never treated as sufficient grounds for merging.

## Boundaries

- `production_ready: false`
- `verified_implementation_fraction: null`
- `independence: NOT_INDEPENDENT`
- Additional expenditure: £0
- No external rights-holder contact or permission was sent or inferred.
- No HTTP access control or TLS validation was bypassed.
