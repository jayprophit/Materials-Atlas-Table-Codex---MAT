import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,mkdirSync,writeFileSync,rmSync} from 'node:fs';
import {join,dirname} from 'node:path';
import {tmpdir} from 'node:os';
import {canonicalizeSourceReference,isCanonicalSourceReference,sourceReferences} from '../source-references.mjs';
import {buildSourceNavigation} from '../build-source-navigation.mjs';

const NB = '\u2011';
test('canonicalises Unicode hyphen variants without changing plain identifiers', () => {
  for (const h of ['\u2010','\u2011','\u2012','\u2013']) {
    assert.equal(canonicalizeSourceReference('SRC' + h + '000190'), 'SRC-000190');
  }
  assert.equal(canonicalizeSourceReference('SRC-000190'), 'SRC-000190');
  assert.equal(canonicalizeSourceReference('SRC-NE' + NB + '001'), 'SRC-NE-001');
  assert.equal(isCanonicalSourceReference('SRC' + NB + '000190'), true);
  assert.equal(isCanonicalSourceReference('not a source'), false);
});
test('structured references normalise Unicode hyphens in scalars and arrays', () => {
  const defs = sourceReferences({source_id:'SRC' + NB + '000001', source_ids:['SRC' + NB + 'NE' + NB + '002','SRC-000003'], text:'see SRC' + NB + '000001'});
  assert.deepEqual(defs.map(d=>d.value), ['SRC-000001','SRC-NE-002','SRC-000003']);
  assert.equal(defs[0].path, '$.source_id');
  assert.equal(defs[1].path, '$.source_ids[0]');
});
test('scientific unicode reference resolves while governance reference is administrative', () => {
  const repo = mkdtempSync(join(tmpdir(), 'mat-nav-'));
  try {
    mkdirSync(join(repo, 'data/registries'), {recursive:true});
    mkdirSync(join(repo, 'docs'), {recursive:true});
    writeFileSync(join(repo, 'data/registries/sources.yaml'), 'sources:\n  - source_id: "SRC-000001"\n    title: "Test"\n    source_type: "TEST"\n');
    writeFileSync(join(repo, 'docs/science.md'), '# Science\n\nReference SRC' + NB + '000001.\n');
    writeFileSync(join(repo, 'CHANGELOG.md'), '# Unreleased\n\nAdministrative SRC' + NB + '000001.\n');
    const report = buildSourceNavigation({repoRoot:repo, files:['docs/science.md','CHANGELOG.md'], registryFile:'data/registries/sources.yaml'});
    assert.equal(report.sources.find(s=>s.source_id==='SRC-000001').usages.length, 1);
    assert.equal(report.sources.find(s=>s.source_id==='SRC-000001').usages[0].reference, 'SRC-000001');
    assert.equal(report.summary.unresolved_citation_occurrences, 0);
    assert.equal(report.administrative_references.length, 1);
    assert.equal(report.administrative_references[0].reference, 'SRC-000001');
    assert.equal(report.administrative_references[0].classification, 'ADMINISTRATIVE-REFERENCE');
  } finally { rmSync(repo, {recursive:true, force:true}); }
});
test('ASCII governance references retain existing counting behaviour', () => {
  const repo = mkdtempSync(join(tmpdir(), 'mat-nav-'));
  try {
    mkdirSync(join(repo, 'data/registries'), {recursive:true});
    writeFileSync(join(repo, 'data/registries/sources.yaml'), 'sources:\n  - source_id: "SRC-000001"\n    title: "Test"\n    source_type: "TEST"\n');
    writeFileSync(join(repo, 'CHANGELOG.md'), '# Unreleased\n\nHistorical SRC-000001.\n');
    const report = buildSourceNavigation({repoRoot:repo, files:['CHANGELOG.md'], registryFile:'data/registries/sources.yaml'});
    assert.equal(report.sources[0].usages.length, 1);
    assert.equal(report.administrative_references.length, 0);
  } finally { rmSync(repo, {recursive:true, force:true}); }
});
