# Source-rights follow-up — MAT-B03A

Recorded: 2026-12-30
Base main: `8e7c536e086e8935473bda51326e11b3f6f6af47`
Machine-readable addendum: [`data/quality/source-rights-followup.json`](../../data/quality/source-rights-followup.json)
Previous review: [`docs/09-production/Source-Rights-Review.md`](Source-Rights-Review.md)

This addendum records newly located authoritative evidence and preserved blockers. No source registry, scientific value, provenance record, accession or permission was modified.

## Qualification observations

- Post-merge validation `52852820534` — **success**.
- Post-merge offline reader qualification `52852820446` — **success**.
- Both ran on main `8e7c536e086e8935473bda51326e11b3f6f6af47` / tree `3fec0b5d42d7e4eb3c388fbf05980875999b007d`.

## NIST Atomic Spectra Database

General NIST Standard Reference Data terms were located at `https://shop.nist.gov/apex/ccrz__CCPage?pageKey=SRDTC` and NIST's licensing policy page `https://www.nist.gov/open/license`.

Key recorded restrictions:
- SRD material may not be reproduced, stored or transmitted without prior permission.
- The general agreement does not grant a licence to distribute or redistribute SRD products; a separate SRD Distributor Agreement is required.
- Incorporation into internet/customer-facing software requires a separate Software Developer Agreement.
- The online subscription guidance prohibits systematic bulk downloading via scripts/web crawlers.

The NIST page identifies the Atomic Spectra Database as SRD 78, version 5.12, last data update November 2024, DOI `10.18434/T4W30F`. Specific applicability of the general terms to ASD 5.12 and intended distribution still requires confirmation. A permission enquiry draft addressed to `data@nist.gov` is prepared at [`NIST-ASD-Permission-Enquiry.md`](NIST-ASD-Permission-Enquiry.md); it has **not been sent** and no permission has been granted.

## AME2020 and NUBASE2020

- AME2020 Part I (`10.1088/1674-1137/abddb0`) explicitly states that the mass and reaction/separation tables are available in ASCII format to simplify input to computer programs, with format information in file headers.
- IAEA NRDC working paper WP2023-09 documents a program converting `nubase_4.mas20` into Dictionary 227 (Nuclides), providing computational-use evidence.
- AMDC files were retrieved and hashed: `mass_1.mas20.txt` SHA-256 `e8599c6d...a3307`; `nubase_4.mas20.txt` SHA-256 `1585a5ee...9859`, which matches the registry snapshot hash.
- Alternative distribution attempts: ANL atomic-mass-data-resources returned HTTP 403 Cloudflare challenge; NDS3 alternative failed TLS hostname validation and was not bypassed.
- Article CC-BY-3.0 statements are publication-page statements only. Dataset redistribution, commercial-use and AI-training terms remain undetermined.

## Rife Frequency List

No new authoritative authorship, publisher or rights evidence was located. The source remains classified `TEXT-EXTRACTED-CLAIMS-UNVERIFIED`; historical research provenance is preserved, and unverified therapeutic frequency claims must not be presented as established medical facts. If redistribution rights remain unresolved, only permitted metadata/references or authorised external access should be distributed.

## Blocker status

NIST general SRD terms located; NIST ASD-specific permission outstanding; AME2020/NUBASE2020 computational-use evidence located; AME2020/NUBASE2020 dataset redistribution permission outstanding; Rife authorship/rights outstanding; 44 unresolved source identities outstanding; 410 complete-provenance records outstanding; independent scientific acceptance outstanding; final-tree software validation passed.

`production_ready: false`, `verified_implementation_fraction: null` and `independence: NOT_INDEPENDENT` remain unchanged.
