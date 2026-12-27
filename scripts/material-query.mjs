#!/usr/bin/env node
/**
 * Material property query over MAT's authoritative records.
 * Reads record data/properties YAML files; never invents properties, units,
 * uncertainties or review status. Returns provenance with every value.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import YAML from "yaml";

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

function walk(dir, out = []) {
  let entries = [];
  try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch { return out; }
  for (const e of entries) {
    const abs = path.join(dir, e.name);
    if (e.isDirectory()) walk(abs, out);
    else if (e.isFile() && e.name.endsWith(".yaml")) out.push(abs);
  }
  return out;
}

export function loadPropertyRecords(root = ROOT) {
  const base = path.join(root, "records");
  const files = [];
  if (fs.existsSync(base)) {
    for (const rec of fs.readdirSync(base, { withFileTypes: true })) {
      if (!rec.isDirectory()) continue;
      const propDir = path.join(base, rec.name, "data", "properties");
      if (fs.existsSync(propDir)) files.push(...walk(propDir));
    }
  }
  files.sort();
  return files.map((file) => {
    const data = YAML.parse(fs.readFileSync(file, "utf8"));
    return { file: path.relative(root, file).split(path.sep).join("/"), record_id: data?.record_id, registry_id: data?.registry_id, data };
  });
}

export function getByPath(obj, dotted) {
  let cur = obj;
  for (const part of String(dotted).split(".")) {
    if (cur === null || typeof cur !== "object" || !(part in cur)) return undefined;
    cur = cur[part];
  }
  return cur;
}

function provenanceFor(entry, parent) {
  const p = entry?.data?.intake_provenance || entry?.data?.provenance || null;
  return {
    source_file: entry.file,
    record_id: entry.record_id,
    registry_id: entry.registry_id,
    source_id: entry.data?.source_id ?? null,
    intake_provenance: p,
    review_status: p?.review_status ?? "unspecified_in_record",
  };
}

export function queryProperty(recordId, dottedPath, { root = ROOT, entries = null } = {}) {
  const all = entries || loadPropertyRecords(root);
  const matches = [];
  for (const entry of all) {
    if (entry.record_id !== recordId) continue;
    const raw = getByPath(entry.data, dottedPath);
    if (raw === undefined) continue;
    if (raw !== null && typeof raw === "object" && !Array.isArray(raw)) {
      const hasValue = "value" in raw || "approximate_value" in raw || "typical_value" in raw;
      if (hasValue) {
        matches.push({ value: raw.value ?? raw.approximate_value ?? raw.typical_value,
          unit: raw.unit ?? null, reference_conditions: raw.conditions ?? raw.reference_conditions ?? null,
          uncertainty: raw.uncertainty ?? null, provenance: provenanceFor(entry, raw) });
      }
    } else {
      matches.push({ value: raw, unit: null, reference_conditions: null, uncertainty: null, provenance: provenanceFor(entry, null) });
    }
  }
  if (!matches.length) return { found: false, record_id: recordId, path: dottedPath, reason: "not_present_in_authoritative_records", matches: [] };
  return { found: true, record_id: recordId, path: dottedPath, matches };
}

export function compareValues(a, b) {
  if (!a || !b || a.value === null || b.value === null || typeof a.value !== "number" || typeof b.value !== "number") {
    return { comparable: false, reason: "missing_numeric_value" };
  }
  if ((a.unit ?? null) !== (b.unit ?? null)) return { comparable: false, reason: "unit_mismatch", unit_a: a.unit ?? null, unit_b: b.unit ?? null };
  const delta = Number((b.value - a.value).toFixed(12));
  return { comparable: true, unit: a.unit ?? null, value_a: a.value, value_b: b.value, delta,
    note: "Comparison is arithmetic only; reference conditions/uncertainty must be reviewed." };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const get = (flag) => { const i = args.indexOf(flag); return i >= 0 ? args[i + 1] : null; };
  const record = get("--record"); const prop = get("--path");
  if (!record || !prop) { console.error("usage: material-query.mjs --record MAT:0011 --path state_transition.melting_point"); process.exit(2); }
  console.log(JSON.stringify(queryProperty(record, prop), null, 2));
}
