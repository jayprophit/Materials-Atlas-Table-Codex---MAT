// Internal self-attested engineering acceptance assessment. Never label this as independent certification.
import { readFileSync, writeFileSync } from 'node:fs';
import { evaluateAcceptance } from './acceptance-rating-lib.mjs';

const benchmark = JSON.parse(readFileSync('data/quality/benchmark.json', 'utf8'));
const browsers = JSON.parse(readFileSync('data/quality/reader-browser-results.json', 'utf8'));
const report = evaluateAcceptance({ benchmark, browsers, assessedAt: new Date().toISOString() });
writeFileSync('data/quality/acceptance-rating.json', JSON.stringify(report, null, 2) + '\n');
console.log(JSON.stringify(report, null, 2));
