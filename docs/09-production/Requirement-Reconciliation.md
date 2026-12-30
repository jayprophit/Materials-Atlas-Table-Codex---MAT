# Engineering requirement reconciliation

This note reconciles the proposed MAT work packages against existing MAT records before adding permanent engineering requirement identifiers. The machine-readable registry is [requirements-registry.json](../../data/quality/requirements-registry.json).

## Existing records reviewed

- `registry/SCOPE_REGISTER.json` and `registry/POL-SCOPE-0001.json` — owner-authorised scope policy and preserved scope targets.
- `data/quality/MAT-TODO.json` — generated gap ledger containing `MAT-UPDATE-*`, `MAT-####-DOMAIN-*`, `MAT-####-PANEL-*`, thermal and proposed-entry tasks.
- `docs/09-production/05-Advanced-Data-and-Readiness-Review.md` — legacy five-gate acceptance rubric.
- `scripts/build-acceptance-rating.mjs` and `data/quality/acceptance-rating.json` — acceptance-rating implementation and schema 2.0.0 assessment.
- `data/registries/` source registry and generated source navigation — existing provenance inputs, not a provenance-coverage requirement.

No existing permanent requirement ID was found that was equivalent to either the acceptance-methodology separation requirement or the provenance/licensing coverage audit. Historical identifiers remain unchanged. Two permanent engineering requirement IDs are therefore registered:

| Permanent ID | Work package | Status | Independent verification |
|---|---|---|---|
| `MAT-PROV-001` | Scientific provenance and licensing coverage audit | Implemented, self-attested | Not established |
| `MAT-QA-002` | Acceptance-rating methodology transparency and production-qualification separation | Implemented, self-attested | Not established |

## Lineage

- `MAT-QA-002` reconciles and extends the legacy five-gate rubric v1.0.0 rather than replacing it. The legacy summary remains at 5/5 for its defined local scope; schema 2.0.0 adds subsystem separation, `independence: NOT_INDEPENDENT`, `overall.production_ready: false`, and `verified_implementation_fraction: null`.
- `MAT-PROV-001` reads the generated source navigation and source registry metadata. It reports metadata coverage and gaps; it does not admit sources, alter scientific values, or infer redistribution permission from a metadata field.

`verified_implementation_fraction` remains unset (`null`) because independent verification is not established.
