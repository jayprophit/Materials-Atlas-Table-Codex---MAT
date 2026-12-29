# Reader offline cache boundary

The standalone MAT web reader caches its **public publication resources**, not arbitrary same-origin GETs. The generated offline index is bound to its cache version, and exact local URLs are constrained to the publication root. Authorization and range requests are bypassed. Private/no-store responses are not retained by the reader runtime or explicit save action. Public fetches omit credentials. A transient 5xx/network outage can use an already saved chapter, while explicit 4xx responses are not silently changed into success. Cache quota errors do not convert a successful online read into an error.

The worker and the save button use a common public URL/response policy. The save button checks its candidate index against the exact installed edition before adding resources, counts canonical unique URLs, and reports a partial save if public resources cannot be cached. Installation retains the exact validated index response rather than refetching it mid-install. The worker source and policy are included in the deterministic versioned offline index, and activation removes only older MAT Codex edition caches.

These checks are about software reliability and public publication scope only; the scientific datasets, source citations and evidence lanes are unchanged. The browser qualification is a bounded, real Chromium test of the standalone reader and controlled offline network, not a proof that every resource in a large edition is always available or every operating system/browser is supported. Full offline packaging is still subject to browser storage quota and publication-server availability.

Verification:
- `node --test scripts/tests/reader-offline-worker.test.mjs` (synthetic Cache/Fetch event harness, including malformed indexes, private responses, unknown URLs, explicit 4xx, transient 5xx, and quota failure).
- `npm run build:book` (generated version and index).
- `npm test` (full existing test suite).
- Hosted `MAT reader offline qualification` runs a separate real Chromium service-worker test in addition to the existing scientific validation and book/studio builds.
