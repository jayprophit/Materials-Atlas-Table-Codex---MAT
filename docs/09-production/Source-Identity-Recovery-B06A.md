# Historical source recovery — MAT-B06-A

Recorded: 2026-12-31
Base main: `a0f73ec988052efd995d070b3bd990b17ce7a16d`
Machine-readable record: `data/quality/source-identity-recovery-b06a.json`

Attempted recovery routes for the 13 remaining unresolved identifiers. No definitions were recovered and no source metadata was invented.

## Identifiers investigated

SRC‑000288 through SRC‑000299 and SRC‑000423.

## Routes attempted and outcomes

- Genesis recovered additions rows reference SRC‑000288–SRC‑000299 only through `source_ids`; no bibliographic definitions.
- Four referenced archive transcripts in `archive/source-intake/genesis-recovered/` were retrieved; they contain source-ID arrays only.
- Historical bibliography and user-reference batch files contain SRC‑000423 as a structured reference twice but no definition for it or the Genesis identifiers.
- Canonical registry has no canonical or alias entries for these identifiers.
- GitHub code and commit search found no matching definitions; code search reported incomplete indexing.
- Governance documents reference SRC‑000423 only as a diagnostic/documentation identifier.

## Disposition

- SRC‑000288–SRC‑000299: insufficient evidence; preserved as unresolved pending recovery from original research/conversation archives.
- SRC‑000423: administrative or diagnostic identifier, not admitted as a scientific source without owner confirmation.

## Navigation defect MAT-NAV-F001

Implemented candidate fix: Unicode hyphen variants are canonicalised to ASCII source identifiers; non-ASCII administrative references in governance documents are recorded separately instead of being counted as scientific citations. ASCII governance references retain their historical counting behaviour. Regression tests cover scalar/array references, scientific versus administrative classification and count stability.

## Boundaries

`production_ready: false`, `verified_implementation_fraction: null`, `independence: NOT_INDEPENDENT`, additional expenditure £0.
