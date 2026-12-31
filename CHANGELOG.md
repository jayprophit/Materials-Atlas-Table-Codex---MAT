# MAT Changelog

All significant changes to the Materials Atlas Table Codex are recorded here.

---

# Unreleased

## 31 December 2026 — MAT-B06-A recovery routes and MAT-NAV-F001

- Recorded attempted historical recovery routes for all 13 remaining unresolved identifiers; no original definitions were recovered and none were invented.
- Hardened source-reference parsing for Unicode hyphen variants and added explicit administrative-reference classification for governance documents.
- Added regression tests for canonical identifier normalisation and scientific/administrative reference separation.

## 31 December 2026 — MAT-B05-A recovered source reconciliation

- Reconciled all 21 recovered historical Neon bibliography definitions: 19 registered as canonical sources, 2 linked as historical aliases, and 7 explicit historical alias identifiers resolved.
- Linked SRC‑000195/SRC‑NE-006 to existing SRC‑000320 after NOAA page verification, linked SRC‑000213 to SRC‑000196 on exact DOI match, and retained SRC‑000212 as a separate accession related to SRC‑000192.
- Registered 19 distinct historical Neon sources without inventing missing metadata, rights, permissions or scientific values.
- Registered sources increased from 411 to 430; unresolved identifiers reduced from 41 to 13, unresolved mentions from 143 to 17, and unresolved groups from 79 to 15.

## 31 December 2026 — MAT-B04 initial source identity reconciliation

- Recovered SRC‑000191 as a distinct canonical NIST Neon atomic-weights source and recorded SRC‑NE‑002 as its historical alias.
- Recorded SRC‑000198 as an alias of the existing NUBASE2020 work SRC‑000008; retained SRC‑000223, SRC‑000254 and SRC‑000278 unchanged.
- Added a candidate-only source identity engine and committed candidate report. Unresolved source identifiers reduced from 44 to 41; unresolved mentions reduced from 195 to 143.
- No scientific values, permissions or historical evidence were changed or invented.

## 30 December 2026 — source rights follow-up and blocker remediation

- Recorded NIST Standard Reference Data terms and restrictions, the draft permission enquiry to data@nist.gov, and confirmation that no permission has been granted.
- Recorded AME2020 Part I ASCII and computational-use evidence, IAEA NRDC NUBASE2020 conversion evidence, AMDC file hash verification, and blocked alternative distribution attempts.
- Recorded post-merge hosted qualification outcomes and preserved all registry values, accessions and baseline navigation counts.

## 30 December 2026 — source rights evidence review and hosted qualification register

- Recorded the independently observed hosted qualification results for the four verified workflows (12/12 jobs successful) in `data/quality/qualification-register.json`.
- Added the MAT-B03 evidence review for the four highest-use sources in `data/quality/source-rights-review.json` and `docs/09-production/Source-Rights-Review.md`.
- Kept publication statements separate from dataset terms, preserved `TEXT-EXTRACTED-CLAIMS-UNVERIFIED` for SRC‑000310, made no registry changes and granted no permissions.

## 30 December 2026 — provenance field normalisation and rights model

- Normalised singular author and published fields into creator and publication-date coverage without weakening missing-field checks.
- Separated metadata presence from rights determination: explicit undetermined rights markers now report UNKNOWN and never count as known permission.
- Added the rights-assessment schema and field-normalisation review note. No source registry, scientific value or provenance record was altered.

## 30 December 2026 — provenance coverage (MAT-PROV-001)

- Recorded the metadata audit, its freshness check and the distinction between coverage and permission. MAT-QA-002 retains the separate production qualification assessment.
- Counted repeated source mentions within each navigation group and cross-checked the groups against the compressed occurrence index. Field coverage now uses two decimal places where needed.
- Preserved the source registry, intake and scientific records. Link availability, reuse rights and scientific accuracy remain unverified.

## 30 December 2026 — acceptance-rating methodology audit

- Separated the legacy five-gate reader/engineering summary from subsystem production qualification in `data/quality/acceptance-rating.json` (schema 2.0.0): scientific data is BLOCKED; reader acceptance is LOCAL_PASS only on self-attested evidence; accessibility and performance remain PARTIAL; security, interoperability and publication remain NOT_ESTABLISHED.
- Added explicit `independence: NOT_INDEPENDENT`, `overall.production_ready: false` and `verified_implementation_fraction: null`; no independent verification is claimed.
- Refactored rating computation into `scripts/acceptance-rating-lib.mjs` and added `scripts/tests/acceptance-rating.test.mjs`.

## 30 December 2026 — cross-browser reader qualification

- Reran the reader qualification in Chromium, Firefox and WebKit on current main; all six checks passed, resolving the prior Firefox timeout recorded in the internal acceptance evidence.
- Regenerated the internal five-gate engineering acceptance rating to 5/5. This remains a project-specific local engineering score, not an independent scientific, accessibility, or whole-product certification.
- Added a dedicated cross-browser reader qualification workflow for `studio/reader-e2e/reader.spec.ts`.
- Fixed duplicate click handlers that could invoke the visual viewer more than once for a reference image.
- Extended reader coverage to the periodic, Russell and overlay views at desktop and narrow viewports, and to visual viewer keyboard close, zoom, fit, download and new-tab controls.
- Updated the release-readiness checklist for the verified build, layout and visual-dialog gates.

## 10 September 2026 — advanced data and reader review

- Reconciled both named Genesis conversations against existing paths; retained twelve complete missing research blocks in a source-recovery queue without duplicating the evaluated isotope catalogues.
- Added derived decay constants and mean lifetimes across all 118 nuclear datasets, preserving original units, estimates, bounds and unpropagated asymmetric uncertainty.
- Added the reviewed Neon air/vacuum wavelength correction and ten selected NIST optical lines with two primary-source accessions.
- Assigned canonical relationship identities with legacy aliases, added 5,614 evaluated-state membership links to 107 previously empty registries, and registered explicit concept endpoint labels with review limits.
- Fixed mixed-case identifier parsing and supplied three missing formal atomic/ionic reference targets.
- Described all seven previously undescribed generated-model slots without changing the binary meshes.
- Added a visible tour-skip control, dialog semantics, keyboard focus handling and a separate 44-pixel tour launcher.
- Added Chromium, Firefox and WebKit reader tests and a transparent five-gate internal engineering rating; independent scientific and industry ratings remain unassigned.

## Added

- Materials Atlas Table Codex project identity.
- MAT root documentation architecture.
- MAT front matter.
- MAT foundations.
- Causali E original-text preservation system.
- Causali E formalization framework.
- Causali E testable-hypothesis registry.
- Universal MAT schema.
- Field dictionary.
- Identifier system.
- Units and reference-condition standard.
- Evidence and provenance standard.
- Uncertainty and confidence standard.
- Null and missing-data standard.
- Knowledge-graph relationship system.
- Time, scale and environment model.
- MAT research methodology.
- Validation and replication methodology.
- Source, citation and patent methodology.
- Safety and dual-use standard.
- Scientific-principle library.
- Mathematics framework.
- Physics framework.
- Chemistry framework.
- Materials-science framework.
- Quantum-mechanics framework.
- Nuclear-science framework.
- Thermodynamics framework.
- Systems, causality and information framework.
- MAT visual system.
- Graph, image, table and 3D standards.
- Asset naming system.
- Reusable record templates.
- Master indexes.
- Contributor and intellectual-lineage system.
- Project governance.
- Data-quality rules.
- Genesis-to-MAT migration system.
- Glossary and symbol registry.
- Versioned machine-enforced JSON Schemas (`data/schema/1.0.0/`).
- Executable validation suite (`npm run validate`: records, sources, relationships, assets, links, identifiers, book sync).
- Canonical source-ID normalization (aliases retained, e.g. `SRC-H-*`, `SRC-000164`).
- Hydrogen record validated PASS (patches classified in its validation document).
- Element records 0001–0009 published with visual galleries, 3D scenes and search indexes.
- Reader regrouped: Material Atlas Table dominant; guide sections under one parent.
- Canonical Carbon source registrations SRC-000084–SRC-000090 (Hoyle state, thermochemistry, graphene, Raman, LiC6, fullerene, CNT).
- Byte-preserved intake of supplied MAT files 41–52, with source-line provenance, duplicate selection, claims ledger and 74 new bibliography accessions.
- Dated NUBASE2020 catalogues for all 118 elements: 5,842 nuclear states with raw source lines, uncertainty text, state indices and explicit null semantics.
- Machine-generated record coverage, source review, local benchmark and review-brief reconciliation artifacts.
- Five-page A4 publishing proof covering guide text, precision data, equations, evaluated nuclear states and explicit review gaps.

## Changed

- Project evolved from Genesis Periodic Table to Materials Atlas Table Codex.
- Primary record filenames no longer use the `G` prefix.
- `0000` reserved as MAT foundation/reference record.
- Project-level schema removed conceptually from numbered-record content and relocated into `docs/`.
- Legacy E0–E6 evidence classes replaced for new records by descriptive evidence types plus separate confidence and replication fields.
- Generic `N/A` replaced by explicit MAT null states.
- Generic "element frequency" concept replaced by mechanism-specific frequency/spectral categories.
- Intrinsic magnetic properties separated from engineered magnetization and field topology.
- The interactive reader now indexes full chapters, distinguishes three evidence collections, groups guide material under one parent and exposes all 118 element records as the dominant atlas.
- Baseline isotope sections link to their dated nuclear catalogues and remain PARTIAL rather than implying complete records.
- Offline saving now versions 2,315 local resources, including provenance, figures, 3D scenes, datasets and the linear edition.
- Existing image descriptions are surfaced in galleries; unregistered visuals and missing model descriptions remain visibly reviewable.

## Fixed

- Renamed How to Use MAT Codex routing, heading anchors, single-letter element search and generated-index references.
- Mobile sidebar focus, Escape handling, narrow-layout overflow and minimum control target sizes.
- Print expansion of collapsed chapter sections, repeated table headers and restored reading state after printing.
- Blank rendering of legacy 3D scene coordinates; all 24 retained scenes now pass structure checks.
- Publication rebuilds avoid rewriting identical chapters and use atomic replacement for changed generated files.
- Slow chapter requests can no longer overwrite a newer reader selection.
- The cascading contents tree now stays in document order, and a persistent burger control collapses or opens the sidebar on desktop and mobile.

## Preserved

- Original Causali E text.
- Legacy Genesis records pending migration.
- Historical evidence classifications for migration traceability.

## Pending

- Complete People and Intellectual Lineage records.
- Migrate remaining legacy Genesis records.
- 0000 final validation pass (record exists and is RESEARCHED; PATCH-009 tied to it).
- Curate the baseline prose and condition-specific engineering fields for records 0010–0118; their selectable identities and dated nuclear evaluations are published.
- Canonical relationship-ID migration (pre-API; legacy REL-* kept as aliases).
