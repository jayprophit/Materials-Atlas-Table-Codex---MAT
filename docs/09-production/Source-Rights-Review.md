# Source rights evidence review — MAT-B03

Reviewed: 2026-12-30  
Base commit: `72b467ff282fe47e432700481e166a3112b61296`  
Machine-readable record: [`data/quality/source-rights-review.json`](../../data/quality/source-rights-review.json)

This review records external evidence for the four highest-use source IDs, covering 84,898 of 91,858 resolved navigation mentions (92.42%). It does not modify the source registry, scientific values, accessions or existing provenance records, and it does not grant permission for any use.

## Summary

| Source | Publication layer | Dataset/document layer |
|---|---|---|
| `SRC‑000304` AME2020 II | IOP page states CC-BY-3.0 with attribution | AMDC `mass_1.mas20.txt` header has no rights statement; dataset terms undetermined |
| `SRC‑000005` NIST ASD | SRD #78 version 5.12; NIST SRD copyright/licensing policy identified | Specific NIST SRD terms not retrieved; use permissions undetermined |
| `SRC‑000310` Rife Frequency List | No authoritative publisher or rights page located; local PDF SHA-256 matches registry | No licence/rights metadata; remain `TEXT-EXTRACTED-CLAIMS-UNVERIFIED` |
| `SRC‑000008` NUBASE2020 | IOP page states CC-BY-3.0 with attribution; accessions 223/254/278 preserved | AMDC `nubase_4.mas20.txt` SHA-256 matches registry; no rights statement in file header; dataset terms undetermined |

## Evidence notes

- **NUBASE2020 and AME2020 II**: both IOP article pages state: “Content from this work may be used under the terms of the Creative Commons Attribution 3.0 licence. Any further distribution of this work must maintain attribution to the author(s) and the title of the work, journal citation and DOI.” This is recorded as a publication-page statement only. It is not extended automatically to separate AMDC dataset files or derivative databases.
- **NIST ASD**: NIST page identifies Standard Reference Database 78, version 5.12, data update November 2024, DOI `10.18434/T4W30F`; footer states copyright by the U.S. Department of Commerce, all rights reserved, and NIST reserves the right to charge for data in the future. NIST’s policy page distinguishes Standard Reference Data from other NIST information. Specific ASD SRD licence terms were not retrieved, so all reuse dimensions remain subject to follow-up.
- **Rife Frequency List**: registry and repository file agree on SHA-256 `5a4f01ffb6cf41702f373fc3646b7e7dfad7f120d40b8464d1141ccbdd34b74f`; no licence metadata exists and no authoritative external rights statement was located. No permission was inferred. Existing `TEXT-EXTRACTED-CLAIMS-UNVERIFIED` classification is preserved.
- **AMDC portal**: portal index returned HTTP 403 Cloudflare challenge; dataset files themselves were retrievable and their headers provided citation/file metadata but no rights terms.

## Qualification register

The independently observed hosted workflow results are recorded in `data/quality/qualification-register.json`: 4 workflows, 12/12 jobs successful. These are software qualification outcomes only and do not constitute independent scientific acceptance. `production_ready: false`, `verified_implementation_fraction: null` and `independence: NOT_INDEPENDENT` remain unchanged.

## Remaining work

1. Obtain authoritative NIST SRD licensing terms applicable to NIST ASD.
2. Obtain IAEA/AMDC dataset terms or permission documentation for AME2020 and NUBASE2020 files.
3. Locate original Rife Frequency List authorship, publication and rights information.
4. Record any confirmed terms as source-specific evidence before updating registry metadata or permissions.
