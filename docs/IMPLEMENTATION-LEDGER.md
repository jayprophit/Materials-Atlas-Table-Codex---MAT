# Implementation Ledger — MAT tooling state

Tooling-only ledger. Scientific content is tracked by its own records;
this file tracks project-management/build artifacts only.

## 2026-12-31 — MAT-B06-A recovery routes and MAT-NAV-F001

Attempted historical recovery for the 13 remaining unresolved identifiers (SRC‑000288–000299 and SRC‑000423) across Genesis additions, archive transcripts, bibliography/batch intake, registry, GitHub search and governance documents. No definitions recovered; identifiers preserved. Implemented MAT-NAV-F001: source references canonicalise Unicode hyphen variants, governance-document non-ASCII references are separately classified, and regression tests cover normalisation and count stability. No scientific values, rights or permissions changed; additional expenditure £0.

## 2026-12-31 — MAT-B05-A recovered source reconciliation

Reconciled all 21 recovered Neon historical bibliography definitions and 7 historical alias identifiers. Registered 19 distinct canonical historical sources, linked SRC‑000195/SRC‑NE-006 as aliases of SRC‑000320 and SRC‑000213 as an alias of SRC‑000196, retained SRC‑000212 as a separate same-work accession relative to SRC‑000192, and preserved existing source relationships. Remaining queue is 13 identifiers (SRC‑000288 through SRC‑000299 and SRC‑000423), 17 unresolved mentions and 15 groups. No scientific values, permissions, rights, external contacts or deletions; additional expenditure £0.

## 2026-12-31 — MAT-B04 initial source identity reconciliation

Recovered SRC‑000191 from the historical bibliography as a distinct canonical NIST Neon atomic-weights source, with SRC‑NE‑002 as its explicit alias. Recorded SRC‑000198 as an alias of SRC‑000008 after matching DOI, title and authors against the existing NUBASE2020 record; retained the existing registered accessions SRC‑000223, SRC‑000254 and SRC‑000278 unchanged. Added `scripts/build-source-identity-candidates.mjs` and a candidate-only JSON report for exact DOI and normalized-title leads; candidate matching never auto-merges identities. Remaining queue: 41 identifiers, 143 unresolved mentions and 79 groups. No scientific values, permissions, source deletions or external contacts; additional expenditure £0.

## 2026-12-30 — MAT-B03A source-rights follow-up and permission-enquiry draft

Recorded NIST SRD general terms (reproduction, storage and transmission require prior permission; separate distributor and software-developer agreements), AME2020 and NUBASE2020 publication and computational-use evidence, IAEA NRDC conversion evidence, and AMDC file hash checks. Draft NIST permission enquiry prepared but not sent; no permission granted. ANL returned HTTP 403 and NDS3 failed TLS hostname validation; neither was bypassed. Post-merge runs 52852820534 and 52852820446 succeeded. Registry, accessions and baseline navigation counts preserved.

## 2026-12-30 — hosted qualification register and MAT-B03 source rights evidence review

Recorded independently observed hosted workflow outcomes (4 workflows, 12/12 jobs successful) without treating CI as scientific acceptance. Added read-only external evidence for SRC‑000304, SRC‑000005, SRC‑000310 and SRC‑000008 covering 84,898 resolved mentions. Publication CC-BY-3.0 statements for the two IOP articles are recorded separately from AMDC dataset terms; NIST SRD terms and Rife rights remain undetermined. No source registry, scientific value, accession or permission was changed.

## 2026-12-30 — MAT-PROV-001 metadata field normalisation and rights model

Resolved the 14 flagged field-definition cases in tooling only: singular author and published fields are normalised into coverage, while explicit undetermined licence/rights markers are UNKNOWN and not permission. Added separate metadata-presence and rights-determination counters and the rights-assessment schema. No scientific registry values, accessions or rights decisions were modified.

## 2026-12-30 — MAT-PROV-001 provenance audit and count reconciliation

The initial audit at `27eab3cc` failed validation in run `52803236016`.
PR #21 restored validation at `0f418d04` in run `52813805493`.
Both runs predate the count correction. MAT-QA-002 remains a separate assessment.

The follow-up checks compact groups against exact file and reference counts before
writing the bounded summaries. The original index contains 91,858 resolved
mentions in 4,791 groups and 195 unresolved mentions in 86 groups for 44 IDs.
These are navigation counts across intake and authored records. Metadata
presence alone establishes neither scientific accuracy nor permission to reuse.
No scientific record, source accession or rights decision was changed.

## 2026-12-30 — acceptance-rating methodology audit

Separated production qualification from the legacy five-gate summary (schema 2.0.0). The rating now exposes subsystem states, `independence: NOT_INDEPENDENT`, `overall.production_ready: false`, `verified_implementation_fraction: null`, and explicit NOT_ESTABLISHED limits. Scientific data is BLOCKED; reader acceptance is LOCAL_PASS only on self-attested browser evidence; accessibility and performance are PARTIAL; security, interoperability and publication are NOT_ESTABLISHED. Added pure evaluation code and four regression tests; regenerated the rating and derived indexes. No scientific data or independent-verification claim changed.

## 2026-12-30 — cross-browser reader qualification and acceptance rating

Re-ran `studio/reader-e2e/reader.spec.ts` in Chromium, Firefox and WebKit on current main (Playwright 1.63): all six checks passed. Updated `data/quality/reader-browser-results.json` with the actual run and regenerated the internal five-gate acceptance rating at 5/5 (`data/quality/acceptance-rating.json`). Added a dedicated cross-browser qualification workflow for the reader spec. This is a local engineering score only; independent scientific review, real assistive-technology testing, production load, rights clearance and full publication certification remain open. No scientific content changed.

Follow-up 30 December 2026: removed duplicate visual-viewer click handlers, added cross-browser tests for periodic, Russell and overlay layouts at 1280x900 and 390x844 plus visual-viewer keyboard close, zoom, fit, download and new-tab controls. The expanded reader spec passed 15/15 across Chromium, Firefox and WebKit; the investigator-facing rating remains 5/5 local engineering acceptance. Release-readiness checkboxes were updated only for these verified gates; scientific, accessibility and publication blockers remain open.

## 2026-10-13 — neutral Hydrogen universal bridge

The [explicit atomic adapter](../scripts/mat-atomic.mjs) reuses Hydrogen's existing neutral atomic child and first-ionisation binding, retaining the reviewed NIST ASD 5.12 source row, hashes, theoretical classification and displayed uncertainty. An additive ATOM class and empty generic projection bring universal coverage to 192 objects. The existing owner ground-state locator supplies the reading reference while full state and unreported conditions remain unresolved. The separate read-only atom endpoint, validator and publication intake preserve the five-reading and material payloads. [The universal guide](02-data/12-Universal-Core-Stage-1.md) records the contract; exact tests, preservation, builds and independent review must be verified from the [current handoff](../MAT_CODEX_CONTINUATION_HANDOFF.md). No scientific owner/value/source/state identity or rights is added; task 130 and the Hydrogen domain remain partial.

## 2026-10-12 — material owner binding

The [existing material adapter](../scripts/mat-material.mjs) now verifies its supplied document against the current owner file/pointer/hash and retains nested owner prefixes on reading/process provenance. Unsupported top-level property/readings extensions are refused. The [source-bound material guide](02-data/13-Source-Bound-Materials.md) records the compatible SRM 126c contract and S100a source-review limits. Focused regressions cover stale/misdirected owners, altered values, nested escaped pointers and omitted-property prevention, including the existing API export. Actual integration receipts and independent review are recorded in the [continuation handoff](../MAT_CODEX_CONTINUATION_HANDOFF.md). No scientific owner, source ID, schema or numerical accession changed; tasks 018/020/095/105/131 remain partial.

## 2026-09-14 — audit baseline (read-only inspection)

- `AGENTS.md`: created (was missing).
- `.mat-local/`: present (intake/, logs, proofs). Local-only.
- `docs/`: asset drops present; no prior ledger (this file seeds it).
- `records/`, `archive/`, `book/`, `data/`: present, untouched.
- `dist/`, `output/`, `node_modules/`: build artifacts, disposable.
- `.github/`: CI present.

## 2026-09-19 — MAT Query Service tooling addition

- `scripts/mat-query-service.mjs`: created (tooling-only CLI and programmatic query interface for element lookups, comparisons, and NIST/NUBASE evaluations with provenance tags).
- `records/`, `archive/`, `book/`, `data/`: untouched (strictly READ-ONLY per `AGENTS.md`).

## Open tooling items

- 2026-10-03 continuation: [Documentation comparison](05-index/Documentation-Gap-Analysis-2026-10-03.md), reverse source navigation from the existing registry, safe HTML/EPUB link preservation and [source-bound material adapter](02-data/13-Source-Bound-Materials.md) added. Current selector is MAT-PROGRAMME-DOCUMENTATION, PARTIAL; next unify glossary projections and source-specific citations. Scientific tasks 018/020/131 remain partial. Results and source limits are in the root handoff; no scientific completeness is inferred from tooling tests.

- 2026-09-29: Universal core stage 1 implemented as additive owner/state projections and composition constraints. See [contract and migration](02-data/12-Universal-Core-Stage-1.md) and [continuation handoff](../MAT_CODEX_CONTINUATION_HANDOFF.md). Existing MAT-UPDATE section 018 is the exact current requirement; scientific acceptance stays OPEN. No canonical scientific record was rewritten.
- 2026-10-03: [Knowledge integration](09-production/MAT-Knowledge-Integration-2026-10-03.md) preserves and reconciles the two supplied handoffs, strengthens recognition validation, and adds an existing-experiment/relationship comparison to the reader and query service. Current task is section 130 (Hydrogen acceptance), PARTIAL; section 018 remains open. Source verification and software tests are recorded separately from scientific replication.


- 2026-10-03: [Terminology consolidation](02-data/14-Canonical-Terminology.md) adds one owner for prose/hover/publication definitions, exact origin preservation and fail-closed freshness checks; source-specific citation exports use actual registry metadata. Programme documentation remains PARTIAL and scientific source review remains pending. See the [handoff](../MAT_CODEX_CONTINUATION_HANDOFF.md) for actual executed validation.

- 2026-10-04: [Source-backed tables and charts](09-production/Data-Tables-and-Charts-2026-10-04.md) continues the existing DATA-FIRST programme. Copper/Zinc receive two bounded NIST thermal accessions; selected generation preserves unrelated owners/receipts. The Studio gallery covers all 119 canonical confirmed/foundation identities and retains unavailable data, source links and uncertainty. SRM126c has a separate partial-composition table/bar and source-reported preparation diagram. Whole scientific acceptance and remaining standalone image slots stay open. Current exact continuation and actual tests are in the [handoff](../MAT_CODEX_CONTINUATION_HANDOFF.md); deferred documentation work is retained.

- 2026-10-04 continuation: [Gallium accession/Germanium gap](09-production/Thermal-Gallium-Germanium-2026-10-04.md) adds one phase-specific thermal accession and one bounded source review using existing owners. All 85 prior thermal files/17 receipts and scientific/raw data are preserved. New source-aware gallery tests guard against invented or omitted curves. The DATA-FIRST selector stays PARTIAL; next review Arsenic0033 then Selenium0034. Actual tests/build and source limits are in the [handoff](../MAT_CODEX_CONTINUATION_HANDOFF.md).

- 2026-10-05: [Arsenic/Selenium source-gap reviews](09-production/Thermal-Arsenic-Selenium-2026-10-05.md) retain two exact primary pages and source-specific absence results through existing owners, without invented thermal curves. All 837 prior package files and thermal receipt remain unchanged. Gap-only generation and reader regressions strengthened; DATA-FIRST remains PARTIAL. Next review Bromine species/basis before fit accession, then Krypton. Actual checks and limits are in the [handoff](../MAT_CODEX_CONTINUATION_HANDOFF.md).

- 2026-10-05 remaining-element sweep: [0035–0118 thermal reviews](09-production/Thermal-Remaining-Elements-2026-10-05.md) adds 17 fit owners / 67 explicit gaps through existing accession and source owners, preserves previous science and strengthens molecular/lookup/rounding/asset-slot gates. DATA-FIRST remains PARTIAL; next adapt curated Hydrogen H2 without replacing authored early records. Actual terminal tests and limits are in the [handoff](../MAT_CODEX_CONTINUATION_HANDOFF.md).

- 2026-10-05: [Curated Hydrogen H2 thermal supplement](09-production/Thermal-Hydrogen-2026-10-05.md) adds the existing molecular child/owner hash binding and append-only parent/manifests adapter. Earlier scientific owners and source retrievals are preserved. The data-first programme remains PARTIAL; final test/integration evidence is in the [handoff](../MAT_CODEX_CONTINUATION_HANDOFF.md) and stage receipt.

- 2026-10-05: [Curated monatomic Helium supplement](09-production/Thermal-Helium-2026-10-05.md) extends reviewed allocation/species guards and reconciles the existing authored table manifest. Source, master, dimer and prior thermal owners retained. Final integration evidence belongs to the [handoff](../MAT_CODEX_CONTINUATION_HANDOFF.md); the programme remains PARTIAL.

- 2026-10-06: [Curated monatomic Lithium gas supplement](09-production/Thermal-Lithium-2026-10-06.md) reuses the existing species/slots/append contracts. Extractor admission now rejects curated condensed/mixed fits and non-JANAFG comparisons before publishing its catalogue, preserving legacy behavior. No schema migration; actual integration checks are in the [handoff](../MAT_CODEX_CONTINUATION_HANDOFF.md). MAT remains PARTIAL.

## 6 October 2026 — Beryllium neutral-gas thermochemistry

Reuse the existing curated atomic GAS owner, append-only integration, reviewed graph/table slots and source/arithmetic guards without changing production code or schema. Source/state/units/UNKNOWN context and legacy assets retained. Implementation and actual verification: [stage](09-production/Thermal-Beryllium-2026-10-06.md), [receipt](../data/quality/thermal-beryllium-batch-2026-10-06.json). Full programme remains PARTIAL.

## 6 October 2026 — Boron neutral-gas thermochemistry

Reuse the existing curated atomic GAS owner, append-only integration, reviewed graph/table slots and source/arithmetic guards without changing production code or schema. Source/state/units/UNKNOWN context and legacy assets retained. Implementation and actual verification: [stage](09-production/Thermal-Boron-2026-10-06.md), [receipt](../data/quality/thermal-boron-batch-2026-10-06.json). Full programme remains PARTIAL.

## 6 October 2026 — Carbon table inventory and neutral gas supplement

Existing tooling/contracts reused; no production-code or schema change. Ten existing table IDs/files linked without scientific reclassification; additive table011/graph013, neutral GAS/mol C and source513 preserve authored owners and unknowns. [Stage](09-production/Thermal-Carbon-2026-10-06.md), [receipt](../data/quality/thermal-carbon-batch-2026-10-06.json). Auxiliary independent review unavailable due to account usage limit; full MAT remains PARTIAL.

## 6 October 2026 — Continuous cycle and bounded chat reconciliation

[Stage](09-production/Continuous-Completion-and-Chat-Reconciliation-2026-10-06.md), [receipt](../data/intake/chat-reconciliation-2026-10-06.json): existing ALL-CHAT-INTAKE/DATA-FIRST owners reused; bounded message provenance, unknown truncation and source/task resolution guards added, with a frequency physical-comparison admission gate. Hourly thread cycle ACTIVE; scientific data and image acceptance remain PARTIAL. Actual checks are recorded in the [handoff](../MAT_CODEX_CONTINUATION_HANDOFF.md).

## 7 October 2026 — Bounded scientific catalogue intake tooling

`scripts/scientific-catalogue-intake.mjs` abstracts already captured NIST RMM and CERN Open Data catalogue pages into private metadata receipts under the existing `.mat-local/intake/` convention. It preserves native identities, raw capture hashes, UTC/HTTP/truncation evidence, JSON locators, source-reported versions/licences and exact next requests. NIST uses empirically advancing one-based pages; advertised skip/offset probes remain refused. Response duplicates, reordered pages containing no new identities, changed record identities, escaped cursors, stale raw captures and invalid resumes fail closed. Exact last-page resume overlap remains permitted. The tool neither downloads data files nor allocates scientific source IDs or accepts scientific values.

Twenty-one offline regressions passed. Actual replay accepted two pages and ten metadata records per provider, with explicit remaining catalogue coverage and no snapshot or whole-site completeness claim. Four CLI checks confirmed private default output, idempotent replay, refusal of a public destination, and refusal to replace an existing differing receipt. Original 20-test and 246-test proofs are retained as history; revised proof files cover the added permutation guard. Private evidence: `.mat-local/intake/scientific-catalogue-tool-2026-10-07/`. Public scientific intake reconciliation, selector and continuation evidence remain owned by the root programme stage.

## 7 October 2026 — scientific catalogue page 3 continuation

Existing metadata intake resumed to 30 native records/six pages; original receipt bytes and records/pages preserved. NIST total changes are retained rather than converted into completion percentages. No production tooling/scientific schema changed, source IDs or scientific values admitted. Original source/material preflight for SRD124 retained separately; Publication, reader and copy verification are recorded in the root continuation checkpoint and private cycle proof. Existing selector095/105 and deferred Neon action reused.

## 8 October 2026 — bounded scientific catalogue pages 4–8 (captured 7 October)

Existing intake resumed to 80 native metadata records/16 pages, preserving the original 30/6 and refused capture evidence. 50 entries were added without scientific values, source IDs, material/owner admission or illustration credit. Both actual resumptions and 21 targeted regressions passed; final integration/publication/browser/copy checks remain pending until root records actual evidence. Historical SRD124 preflight is unchanged, with a separate bibliography/rights/material admission review and exact page 9 continuation. Existing 095/105 and deferred Neon/documentation/chat mechanisms were reused; production tooling and scientific schemas were unchanged.


## 8 October 2026 — Neutral definition binding and catalogue page9

Implemented a tested explicit two-owner tooling contract in six files; retained master-owned compatibility and exact identity bytes. Added ten unscreened catalogue records through existing intake, selector and reader programme. 21 targeted/254 root tests passed; final integration gates pending. No scientific source IDs, values, owner admissions, slots or image credit. [Programme checkpoint](09-production/Data-Tables-and-Charts-2026-10-04.md) and [source catalogue](09-production/Scientific-Catalogues-2026-10-07.md).


8October verification closure:15 baseline/21 targeted/254 root tests; full TypeScript/Vite/948-chapter build;27 integrity suites with40 retained warnings; three actual Chromium cases and six local viewport reviews. Independent preservation:5588 scientific files/40Neon/294prior evidence unchanged, exactly six authorized tooling changes. Source/identity owner admission remains false,0new scientific IDs/values/slots/panels,095PARTIAL. Initial complete metadata verification actually passed: source-navigation freshness, internal links, book synchronization, working/staged whitespace and 3746 public/distribution copies from 1873 canonical owners, with zero mismatches. The closure-note copies receive acceptance only through the subsequent repeated freshness/copy gates in the sealed private final-cycle-proof.json.

## 10 October 2026 — legacy intake preservation

The existing intake publisher now stages and preflights proposed writes and changes only its exact generated nuclear-reference paragraph. Existing unrelated file changes are refused before writes. Targeted regression: 14/14, including pure checks against all 118 published element parents. Live scientific regeneration was not run. Integration evidence and exact continuation: [production note](09-production/Intake-Preservation-2026-10-10.md).


## 12 October 2026 — publisher temperature interpretation guard

Implemented and targeted-tested a shared source-row guard and explicit INTERPRETATION tagging for new endpoint comparison choices. Future bounded generation carries local review notes into model and chapter; legacy rows remain readable without rewriting stored scientific owners. Raw temperature/property identity and false MEASURED/EXACT labels are checked before output planning. See [implementation and acceptance limits](09-production/Temperature-Interpretation-2026-10-12.md) and actual private stage receipts. Broader audit, publication, full validation and output-copy gates passed at 11:00:17 UTC; 286 core tests and 16 independent targeted tests passed, with all 439 protected scientific files unchanged. Current metadata projection has separate actual receipts under `.mat-local/temperature-interpretation-2026-10-12/closure-progress.json` and `seal-proof.json`. No scientific accession or image credit.


### 12 October 2026 — standalone production-note reference links

The temperature-interpretation note linked seven source/test files that existed in the repository but were absent from the standalone reader. Added an explicit static seven-file copy helper to the existing publication producer; unrelated tooling is excluded. Seven focused temporary-fixture tests passed, covering actual note links, exact bytes, no partial writes on missing sources, and path/junction boundaries. Both public copies match all seven source files; seven actual Vite preview requests returned HTTP 200 with identical hashes and no HTML fallback. Evidence is retained under `.mat-local/temperature-interpretation-2026-10-12/` (publication-links-test-report.json, reference-link-copy-proof.json, reference-link-http-proof.json). The actual updated publication producer and final current-copy checkpoint have separate receipts in reference-checkpoint-progress.json/reference-checkpoint-proof.json. No scientific data, source ID, experiment or panel was added.
