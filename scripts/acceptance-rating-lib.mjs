// Pure acceptance-rating evaluation. Self-attested local evidence only.
export const RUBRIC_VERSION = '2.0.0';
export const BROWSER_PROJECTS = ['chromium', 'firefox', 'webkit'];

function collectSpecs(browsers) {
  const specs = [];
  function visit(suite) {
    for (const spec of suite.specs || []) specs.push(spec);
    for (const child of suite.suites || []) visit(child);
  }
  for (const suite of browsers?.suites || []) visit(suite);
  return specs;
}

export function collectBrowserTests(browsers) {
  return collectSpecs(browsers).flatMap((spec) =>
    (spec.tests || []).map((test) => ({
      title: spec.title || '',
      project: test.projectName || '',
      status: (test.results || [])[test.results?.length ? test.results.length - 1 : 0]?.status ?? test.status,
    }))
  );
}

function successful(tests, title) {
  return BROWSER_PROJECTS.every((project) =>
    tests.some((test) => test.project === project && test.title.includes(title) && test.status === 'passed')
  );
}

export function evaluateAcceptance({ benchmark, browsers, assessedAt = new Date().toISOString() }) {
  if (!benchmark || typeof benchmark !== 'object') throw new Error('benchmark evidence is required');
  if (!browsers || typeof browsers !== 'object') throw new Error('browser evidence is required');

  const tests = collectBrowserTests(browsers);
  const validation = (benchmark.checks || []).filter((check) => check.name !== 'unit');
  const unitPassed = (benchmark.checks || []).some((check) => check.name === 'unit' && check.passed === true);
  const structuralPassed =
    validation.length >= 8 &&
    validation.every((check) => check.passed === true && !(check.summary || []).some((line) => /[1-9]\d* (?:error|warning)\(s\)/.test(line)));
  const searchPassed = benchmark.search?.passed === true && benchmark.search?.p95_ms <= benchmark.search?.budget_p95_ms;
  const contentPassed = successful(tests, 'reviewed Neon optics');
  const accessibilityPassed = successful(tests, 'cascading contents');

  const gates = [
    {
      name: 'Automated data and reader invariants',
      passed: unitPassed,
      evidence: 'benchmark.json: unit',
    },
    {
      name: 'Structural validation without errors or warnings',
      passed: structuralPassed,
      evidence: 'benchmark.json: validation checks',
    },
    {
      name: 'Local search latency budget',
      passed: searchPassed,
      evidence: benchmark.search
        ? `${benchmark.search.samples ?? '?'} local samples; p95 ${benchmark.search.p95_ms ?? '?'} ms; target ${benchmark.search.budget_p95_ms ?? '?'} ms`
        : 'benchmark.json: search evidence missing',
    },
    {
      name: 'Reader content across three browser engines',
      passed: contentPassed,
      evidence: 'reader-browser-results.json: Chromium, Firefox and WebKit',
    },
    {
      name: 'Keyboard, cascading navigation and scoped automated accessibility',
      passed: accessibilityPassed,
      evidence: 'reader-browser-results.json: desktop/sidebar and mobile/cover scans; WCAG-tagged automated rules',
    },
  ];

  const stars = gates.filter((gate) => gate.passed).length;

  const browserProjects = BROWSER_PROJECTS.map((project) => ({
    project,
    tests_seen: tests.filter((test) => test.project === project).length,
    content_passed: tests.some(
      (test) => test.project === project && test.title.includes('reviewed Neon optics') && test.status === 'passed'
    ),
    navigation_accessibility_passed: tests.some(
      (test) => test.project === project && test.title.includes('cascading contents') && test.status === 'passed'
    ),
  }));

  const subsystems = [
    {
      id: 'engineering-invariants',
      title: 'Automated invariants and structural validation',
      status: unitPassed && structuralPassed ? 'LOCAL_PASS' : 'FAIL',
      independently_verified: false,
      gates: gates.slice(0, 2),
      limitations: ['Local self-attested benchmark; independent reproduction has not been established.'],
    },
    {
      id: 'reader-acceptance',
      title: 'Reader browser and layout acceptance',
      status: contentPassed && accessibilityPassed ? 'LOCAL_PASS' : 'FAIL',
      independently_verified: false,
      browser_run_at: browsers.stats?.startTime ?? null,
      browser_projects: browserProjects,
      gates: gates.slice(3),
      limitations: [
        'Playwright browser emulation is not physical-device qualification.',
        'Offline, touch, orientation and physical tablet qualification remain separate evidence.',
      ],
    },
    {
      id: 'reader-accessibility',
      title: 'Accessibility qualification',
      status: accessibilityPassed ? 'PARTIAL' : 'FAIL',
      independently_verified: false,
      gates: [
        { id: 'scoped-automated-wcag-subset', status: accessibilityPassed ? 'LOCAL_PASS' : 'FAIL' },
        { id: 'assistive-technology-review', status: 'NOT_ESTABLISHED' },
      ],
      limitations: ['Automated WCAG-tagged checks do not replace assistive-technology testing.'],
    },
    {
      id: 'performance',
      title: 'Performance and capacity',
      status: searchPassed ? 'PARTIAL' : 'FAIL',
      independently_verified: false,
      gates: [
        { id: 'local-search-latency-budget', status: searchPassed ? 'LOCAL_PASS' : 'FAIL' },
        { id: 'real-user-core-web-vitals', status: 'NOT_ESTABLISHED' },
        { id: 'production-load-and-capacity', status: 'NOT_ESTABLISHED' },
      ],
      limitations: ['Local search timing is not real-user or production-load performance.'],
    },
    {
      id: 'scientific-data',
      title: 'Scientific data completeness and accuracy',
      status: 'BLOCKED',
      independently_verified: false,
      gates: [
        { id: 'independent-element-by-element-scientific-review', status: 'NOT_ESTABLISHED' },
        { id: 'claim-level-source-and-uncertainty-audit', status: 'NOT_ESTABLISHED' },
        { id: 'independent-replication', status: 'NOT_ESTABLISHED' },
      ],
      limitations: ['Structural record coverage and generated charts do not establish scientific accuracy or completeness.'],
    },
    {
      id: 'security',
      title: 'Security and dependency posture',
      status: 'NOT_ESTABLISHED',
      independently_verified: false,
      gates: [
        { id: 'dependency-audit-resolution', status: 'NOT_ESTABLISHED' },
        { id: 'independent-security-review', status: 'NOT_ESTABLISHED' },
      ],
      limitations: ['No independent security review is recorded for this assessment.'],
    },
    {
      id: 'interoperability',
      title: 'Ecosystem interoperability',
      status: 'NOT_ESTABLISHED',
      independently_verified: false,
      gates: [
        { id: 'published-federation-contracts', status: 'NOT_ESTABLISHED' },
        { id: 'cross-project-integration-tests', status: 'NOT_ESTABLISHED' },
      ],
      limitations: ['Proposed ecosystem work packages are not evidence of working integration.'],
    },
    {
      id: 'publication',
      title: 'Publication and release artifacts',
      status: 'NOT_ESTABLISHED',
      independently_verified: false,
      gates: [
        { id: 'clean-checkout-reproducibility', status: 'NOT_ESTABLISHED' },
        { id: 'epub-and-kindle-open-check', status: 'NOT_ESTABLISHED' },
        { id: 'release-metadata-and-known-limitations', status: 'NOT_ESTABLISHED' },
        { id: 'tagged-pdf-and-rights-review', status: 'NOT_ESTABLISHED' },
      ],
      limitations: ['Local build checks do not establish a production release.'],
    },
  ];

  return {
    schema_version: '2.0.0',
    assessed_at: assessedAt,
    assessor: 'MAT automated local assessment (self-attested; not independent)',
    rating_type: 'INTERNAL-ENGINEERING-ACCEPTANCE',
    independence: 'NOT_INDEPENDENT',
    rubric_version: RUBRIC_VERSION,
    method:
      'The legacy five-gate summary is retained for continuity and scores only its defined local engineering scope. Production qualification is reported separately by subsystem; self-attested local evidence cannot establish independent verification or production readiness.',
    stars,
    maximum_stars: 5,
    gates,
    legacy_summary: {
      stars,
      maximum_stars: 5,
      rubric_version: '1.0.0',
      gates,
      whole_product_rating: null,
    },
    subsystem_status: Object.fromEntries(subsystems.map((subsystem) => [subsystem.id, subsystem.status])),
    subsystems,
    overall: {
      production_ready: false,
      verified_implementation_fraction: null,
      reason:
        'Independent scientific, accessibility, security, interoperability, device and publication evidence remains outstanding; self-attested local checks cannot establish production readiness.',
    },
    source_runs: {
      benchmark: benchmark.run_at ?? null,
      browsers: browsers.stats?.startTime ?? null,
    },
    whole_product_rating: null,
    independent_rating: null,
    verified_implementation_fraction: null,
    not_established: [
      'Independent scientific review of all elements',
      'Complete advanced engineering and material-state data for every element',
      'Physical tablet and phone qualification',
      'Real-user performance and production load',
      'Screen-reader and assistive-technology testing',
      'Independent security review',
      'Ecosystem federation integration tests',
      'Tagged PDF and visual rights clearance',
      'Independent industry certification or adoption rating',
    ],
  };
}
