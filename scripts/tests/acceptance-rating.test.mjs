import test from 'node:test';
import assert from 'node:assert/strict';
import { collectBrowserTests, evaluateAcceptance, RUBRIC_VERSION } from '../acceptance-rating-lib.mjs';

const passingBenchmark = {
  run_at: '2026-12-30T00:00:00.000Z',
  checks: [
    { name: 'unit', passed: true, summary: [] },
    ...Array.from({ length: 8 }, (_, index) => ({ name: `validator-${index}`, passed: true, summary: ['0 error(s), 0 warning(s)'] })),
  ],
  search: { samples: 270, p95_ms: 33.59, budget_p95_ms: 100, passed: true },
};

function browserResults(status = 'passed') {
  return {
    stats: { startTime: '2026-12-30T06:03:59.283Z' },
    suites: [{
      title: 'reader.spec.ts',
      specs: [
        ['cascading contents, responsive keyboard and themes', status],
        ['reviewed Neon optics and derived nuclear data are readable', 'passed'],
      ].flatMap(([title, testStatus]) => ['chromium', 'firefox', 'webkit'].map((project) => ({
        title,
        tests: [{ projectName: project, results: [{ status: testStatus }] }],
      }))),
    }],
  };
}

test('legacy five-gate summary remains compatible while production readiness stays false', () => {
  const report = evaluateAcceptance({
    benchmark: passingBenchmark,
    browsers: browserResults(),
    assessedAt: '2026-12-30T12:00:00.000Z',
  });
  assert.equal(report.rubric_version, RUBRIC_VERSION);
  assert.equal(report.stars, 5);
  assert.equal(report.maximum_stars, 5);
  assert.equal(report.gates.every((gate) => gate.passed), true);
  assert.equal(report.legacy_summary.stars, 5);
  assert.equal(report.overall.production_ready, false);
  assert.equal(report.overall.verified_implementation_fraction, null);
  assert.equal(report.verified_implementation_fraction, null);
  assert.equal(report.independence, 'NOT_INDEPENDENT');
  assert.equal(report.whole_product_rating, null);
  assert.equal(report.independent_rating, null);
});

test('subsystems remain separated and conservative when legacy gates pass', () => {
  const report = evaluateAcceptance({ benchmark: passingBenchmark, browsers: browserResults() });
  assert.equal(report.subsystem_status['engineering-invariants'], 'LOCAL_PASS');
  assert.equal(report.subsystem_status['reader-acceptance'], 'LOCAL_PASS');
  assert.equal(report.subsystem_status['reader-accessibility'], 'PARTIAL');
  assert.equal(report.subsystem_status.performance, 'PARTIAL');
  assert.equal(report.subsystem_status['scientific-data'], 'BLOCKED');
  assert.equal(report.subsystem_status.security, 'NOT_ESTABLISHED');
  assert.equal(report.subsystem_status.interoperability, 'NOT_ESTABLISHED');
  assert.equal(report.subsystem_status.publication, 'NOT_ESTABLISHED');
  for (const subsystem of report.subsystems) assert.equal(subsystem.independently_verified, false);
});

test('a failing browser engine lowers the legacy score and reader subsystem status', () => {
  const browsers = browserResults('failed');
  const report = evaluateAcceptance({ benchmark: passingBenchmark, browsers });
  assert.equal(report.stars, 3);
  assert.equal(report.subsystem_status['reader-acceptance'], 'FAIL');
  assert.equal(report.subsystem_status['reader-accessibility'], 'FAIL');
  const chromium = report.subsystems.find((subsystem) => subsystem.id === 'reader-acceptance').browser_projects.find((project) => project.project === 'chromium');
  assert.equal(chromium.content_passed, true);
  assert.equal(chromium.navigation_accessibility_passed, false);
  assert.equal(collectBrowserTests(browsers).length, 6);
});

test('missing or failed benchmark evidence cannot preserve a perfect legacy score', () => {
  const failingBenchmark = {
    ...passingBenchmark,
    checks: passingBenchmark.checks.map((check) => check.name === 'unit' ? { ...check, passed: false } : check),
    search: { ...passingBenchmark.search, p95_ms: 150, passed: false },
  };
  const report = evaluateAcceptance({ benchmark: failingBenchmark, browsers: browserResults() });
  assert.equal(report.stars, 3);
  assert.equal(report.subsystem_status['engineering-invariants'], 'FAIL');
  assert.equal(report.subsystem_status.performance, 'FAIL');
  assert.equal(report.overall.production_ready, false);
});
