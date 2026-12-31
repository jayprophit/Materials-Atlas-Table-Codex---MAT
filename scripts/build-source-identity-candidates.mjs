// Candidate-only source identity engine. It never mutates the registry.
// Run: node scripts/build-source-identity-candidates.mjs [--check]
import { readFileSync, writeFileSync, readdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import YAML from 'yaml';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const REGISTRY = 'data/registries/sources.yaml';
const NAVIGATION = 'data/indexes/source-navigation.json';
const OUTPUT = 'data/quality/source-identity-candidates.json';

const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex');

export function normalizeTitle(value) {
  return String(value ?? '')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .replace(/\s+/g, ' ');
}

export function normalizeDoi(value) {
  return String(value ?? '')
    .trim()
    .replace(/^https?:\/\/(?:dx\.)?doi\.org\//i, '')
    .replace(/^doi:\s*/i, '')
    .toLowerCase();
}

export function collectDefinitions(value, path = '$', out = [], seen = new Set()) {
  if (Array.isArray(value)) {
    value.forEach((child, index) => collectDefinitions(child, `${path}[${index}]`, out, seen));
    return out;
  }
  if (!value || typeof value !== 'object') return out;
  if (typeof value.source_id === 'string' && (typeof value.title === 'string' || typeof value.doi === 'string')) {
    const key = `${path}|${value.source_id}`;
    if (!seen.has(key)) {
      seen.add(key);
      out.push({
        source_id: value.source_id,
        path,
        title: typeof value.title === 'string' ? value.title : null,
        doi: typeof value.doi === 'string' ? value.doi : null,
        authors: Array.isArray(value.authors) ? value.authors : null,
        year: value.year ?? null,
        organization: typeof value.organization === 'string' ? value.organization : null,
        source_type: typeof value.source_type === 'string' ? value.source_type : null,
      });
    }
  }
  for (const [key, child] of Object.entries(value)) {
    collectDefinitions(child, `${path}.${key}`, out, seen);
  }
  return out;
}

export function analyzeSourceIdentities({ registrySources, unresolvedSourceIds, definitions }) {
  const canonical = new Map();
  const aliasToCanonical = new Map();
  const byDoi = new Map();
  const byTitle = new Map();
  const push = (map, key, sourceId) => {
    if (!key) return;
    if (!map.has(key)) map.set(key, new Set());
    map.get(key).add(sourceId);
  };
  for (const source of registrySources) {
    canonical.set(source.source_id, source);
    for (const alias of source.source_aliases || []) aliasToCanonical.set(alias, source.source_id);
    push(byDoi, normalizeDoi(source.doi), source.source_id);
    push(byTitle, normalizeTitle(source.title), source.source_id);
  }
  const unresolved = [...new Set(unresolvedSourceIds)].sort();
  const entries = unresolved.map((sourceId) => {
    const sourceDefinitions = definitions.filter((definition) => definition.source_id === sourceId);
    if (!sourceDefinitions.length) {
      return {
        source_id: sourceId,
        status: 'NO-RECOVERED-DEFINITION',
        definition_locations: [],
        candidate_canonical_ids: [],
        match_bases: [],
        auto_merged: false,
      };
    }
    const candidateBases = new Map();
    for (const definition of sourceDefinitions) {
      for (const id of byDoi.get(normalizeDoi(definition.doi)) || []) {
        if (id === sourceId) continue;
        if (!candidateBases.has(id)) candidateBases.set(id, new Set());
        candidateBases.get(id).add('DOI-EXACT');
      }
      for (const id of byTitle.get(normalizeTitle(definition.title)) || []) {
        if (id === sourceId) continue;
        if (!candidateBases.has(id)) candidateBases.set(id, new Set());
        candidateBases.get(id).add('TITLE-NORMALIZED-EXACT');
      }
    }
    const candidateIds = [...candidateBases.keys()].sort();
    return {
      source_id: sourceId,
      status: candidateIds.length ? 'CANDIDATE-MATCH-NEEDS-REVIEW' : 'DEFINITION-RECOVERED-NO_MATCH',
      definition_locations: sourceDefinitions.map((definition) => definition.path).sort(),
      candidate_canonical_ids: candidateIds,
      candidate_records: candidateIds.map((id) => ({
        canonical_id: id,
        basis: [...candidateBases.get(id)].sort(),
        status: 'CANDIDATE-ONLY-NOT-CONFIRMED',
      })),
      auto_merged: false,
    };
  });
  return {
    schema_version: '1.0.0',
    generated_by: 'scripts/build-source-identity-candidates.mjs',
    policy: 'Candidate-only output. Bibliographic similarity and exact identifiers are review leads, not canonical identity resolution. No source is merged, renumbered or deleted by this engine.',
    summary: {
      unresolved_source_ids: unresolved.length,
      with_recovered_definition: entries.filter((entry) => entry.status !== 'NO-RECOVERED-DEFINITION').length,
      without_recovered_definition: entries.filter((entry) => entry.status === 'NO-RECOVERED-DEFINITION').length,
      candidate_matches: entries.filter((entry) => entry.status === 'CANDIDATE-MATCH-NEEDS-REVIEW').length,
      recovered_without_match: entries.filter((entry) => entry.status === 'DEFINITION-RECOVERED-NO_MATCH').length,
    },
    entries,
  };
}

export function buildCandidateReport({ root = ROOT } = {}) {
  const registryBytes = readFileSync(join(root, REGISTRY));
  const navigationBytes = readFileSync(join(root, NAVIGATION));
  const registry = YAML.parse(registryBytes.toString('utf8'));
  const navigation = JSON.parse(navigationBytes.toString('utf8'));
  const unresolvedSourceIds = navigation.summary?.unresolved_source_ids || [];
  const intakeDir = join(root, 'data/intake');
  const intakeFiles = existsSync(intakeDir)
    ? readdirSync(intakeDir).filter((name) => name.endsWith('.json')).sort()
    : [];
  const definitions = [];
  const inputs = [
    { path: REGISTRY, sha256: sha256(registryBytes) },
    { path: NAVIGATION, sha256: sha256(navigationBytes) },
  ];
  for (const name of intakeFiles) {
    const path = `data/intake/${name}`;
    const bytes = readFileSync(join(root, path));
    inputs.push({ path, sha256: sha256(bytes) });
    let parsed;
    try { parsed = JSON.parse(bytes.toString('utf8')); } catch { continue; }
    definitions.push(...collectDefinitions(parsed, '$').map((definition) => ({ ...definition, path: `${path} ${definition.path}` })));
  }
  const report = analyzeSourceIdentities({
    registrySources: registry.sources || [],
    unresolvedSourceIds,
    definitions,
  });
  return { ...report, inputs };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const check = process.argv.includes('--check');
  const text = `${JSON.stringify(buildCandidateReport(), null, 2)}\n`;
  const target = join(ROOT, OUTPUT);
  if (check) {
    const current = existsSync(target) ? readFileSync(target, 'utf8') : '';
    if (current !== text) {
      console.error(`${OUTPUT} is not current; run node scripts/build-source-identity-candidates.mjs`);
      process.exitCode = 1;
    }
  } else {
    writeFileSync(target, text);
    console.log(`wrote ${OUTPUT}`);
  }
}
