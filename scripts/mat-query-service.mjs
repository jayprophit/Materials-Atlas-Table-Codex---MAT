// MAT query service (P6). Read-only queries over MAT record YAML with
// evidence-preserving responses: every value carries its raw evidence_type,
// a mapped evidence_class, and provenance. ML/ranking outputs built on top
// must use PREDICTED and never rewrite a record's own class.
// Run: node scripts/mat-query-service.mjs --symbol H --property ionization.first
//      node scripts/mat-query-service.mjs --search iron --json
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import YAML from "yaml";
import { getOwnDotted, regularWithin } from "./query-boundary.mjs";
import {loadReadingComparison} from './mat-reading.mjs';
import {loadMaterialExample} from './mat-material.mjs';
import {loadNeutralHydrogen} from './mat-atomic.mjs';

export const SERVICE_VERSION = "1.0.0";
const root = join(import.meta.dirname, "..");

// Raw evidence_type -> required evidence class. PREDICTED is reserved for
// service-computed outputs; DISPUTED requires an explicit dispute flag.
const CLASS_MAP = {
  MEASURED: ["MEASURED", "REPLICATED", "EARLY-EXPERIMENTAL"],
  CALCULATED: ["THEORETICAL", "COMPUTATIONAL", "DERIVED", "EVALUATED", "ESTABLISHED"],
  HYPOTHESIZED: ["HYPOTHESIS", "UNVERIFIED"],
  TRADITIONAL: ["HISTORICAL"],
};

export function evidenceClass(evidenceType) {
  for (const [cls, members] of Object.entries(CLASS_MAP)) {
    if (members.includes(evidenceType)) return cls;
  }
  return "UNKNOWN";
}

let indexCache = null;
function recordIndex() {
  if (indexCache) return indexCache;
  const out = [];
  const recordsDir = join(root, "records");
  for (const dir of readdirSync(recordsDir, { withFileTypes: true })) {
    if (!dir.isDirectory()) continue;
    const structured = join(recordsDir, dir.name, "data", "structured");
    if (!regularWithin(root, structured, "dir")) continue;
    for (const file of readdirSync(structured)) {
      if (!file.endsWith(".yaml")) continue;
      const rel = `records/${dir.name}/data/structured/${file}`;
      if (!regularWithin(root, join(root, rel))) continue;
      try {
        const doc = YAML.parse(readFileSync(join(root, rel), "utf8"));
        // Two header layouts exist: flat (mat_id/record_name/symbol) and
        // registry-style (record_id/identity.canonical_name/identity.symbol).
        const mat_id = doc.mat_id || doc.record_id || "";
        if (doc && typeof mat_id === "string" && mat_id) {
          out.push({
            mat_id,
            record_name: doc.record_name || doc.identity?.canonical_name || "",
            symbol: doc.symbol || doc.identity?.symbol || "",
            path: rel,
          });
        }
      } catch {
        // Corrupt YAML is a validation issue, not a query issue; skip here.
      }
    }
  }
  indexCache = out;
  return out;
}

export function findRecord({ symbol, mat_id } = {}) {
  const wantSym = typeof symbol === "string" && symbol.length <= 128 ? symbol.toLowerCase() : "";
  const wantId = typeof mat_id === "string" && mat_id.length <= 128 ? mat_id.toUpperCase() : "";
  if ((symbol != null && !wantSym) || (mat_id != null && !wantId)) return null;
  if (!wantSym && !wantId) throw new Error("findRecord needs symbol or mat_id");
  const hits = recordIndex().filter(
    (r) =>
      (!wantSym || r.symbol.toLowerCase() === wantSym) &&
      (!wantId || r.mat_id.toUpperCase() === wantId),
  );
  if (hits.length === 0) return null;
  // Prefer the main record file (<dirname>.yaml) over manifests/evaluations.
  const hit =
    hits.find((h) => {
      const file = h.path.split("/").pop();
      const dir = h.path.split("/")[1];
      return file === `${dir}.yaml`;
    }) || hits[0];
  if (!regularWithin(root, join(root, hit.path))) return null;
  const doc = YAML.parse(readFileSync(join(root, hit.path), "utf8"));
  return { ...hit, doc };
}

export function search(text) {
  const q = (text || "").toLowerCase();
  if (!q) return [];
  return recordIndex()
    .filter(
      (r) =>
        r.record_name.toLowerCase().includes(q) ||
        r.symbol.toLowerCase() === q ||
        r.mat_id.toLowerCase().includes(q),
    )
    .map(({ mat_id, record_name, symbol, path }) => ({ mat_id, record_name, symbol, path }));
}

function resolvePath(doc, path) {
  const node = getOwnDotted(doc, path);
  return node === undefined ? {found:false} : {found:true,node};
}

export function readProperty(doc, path) {
  const resolved = resolvePath(doc, path);
  if (!resolved.found || resolved.node == null) {
    return { property: path, found: false, evidence_class: "UNKNOWN" };
  }
  const node = resolved.node;
  if (typeof node !== "object") {
    return { property: path, found: true, kind: "scalar", value: node, evidence_class: "UNKNOWN" };
  }
  const isMeasurement =
    ["value","frequency","minimum","maximum","evidence_type"].some(key => Object.hasOwn(node,key));
  if (!isMeasurement) {
    return {
      property: path,
      found: true,
      kind: "group",
      children: Object.keys(node),
      evidence_class: "UNKNOWN",
    };
  }
  const own = key => Object.hasOwn(node,key) ? node[key] ?? null : null;
  const evidence_type = own("evidence_type");
  return {
    property: path,
    found: true,
    kind: "measurement",
    value: Object.hasOwn(node,'value') ? node.value??null : node.frequency??null,
    value_field: Object.hasOwn(node,'value')?'value':Object.hasOwn(node,'frequency')?'frequency':null,
    minimum: own("minimum"),
    maximum: own("maximum"),
    unit: own("unit"),
    uncertainty: own("uncertainty"),
    confidence: own("confidence"),
    evidence_type,
    evidence_class: evidence_type ? evidenceClass(evidence_type) : "UNKNOWN",
    source_id: own("source_id"),
    source_alias: own("source_alias"),
    source_locator: own("source_locator"),
    method: own("method"),
    conditions: own("conditions"),
    mechanism: own("mechanism"),
  };
}

export function query({ symbol, mat_id, properties = [] } = {}) {
  const record = findRecord({ symbol, mat_id });
  if (!record) {
    return {
      found: false,
      query: { symbol: symbol || null, mat_id: mat_id || null },
      provenance: { service: `mat-query-service/${SERVICE_VERSION}`, generated_at: new Date().toISOString() },
    };
  }
  return {
    found: true,
    mat_id: record.mat_id,
    record_name: record.record_name,
    symbol: record.symbol,
    results: properties.map((p) => readProperty(record.doc, p)),
    provenance: {
      service: `mat-query-service/${SERVICE_VERSION}`,
      record_path: record.path,
      generated_at: new Date().toISOString(),
    },
  };
}

export function startServer({ port = 8472, host = "127.0.0.1" } = {}) {
  // Read-only loopback HTTP surface for the Aetherius MAT provider (P10).
  // Binds loopback only; no writes, no query execution beyond record reads.
  if (!["127.0.0.1","::1"].includes(host) || !Number.isInteger(port) || port < 0 || port > 65535) return Promise.reject(new Error("loopback address and valid port required"));
  return import("node:http").then(({ createServer }) => {
    const server = createServer((req, res) => {
      const send = (status, obj) => {
        res.writeHead(status, { "content-type": "application/json" });
        res.end(JSON.stringify(obj));
      };
      try {
        if (req.method !== "GET") return send(405, { error: "read-only service" });
        if ((req.url || "").length > 4096) return send(414,{error:"request target too long"});
        const url = new URL(req.url || "/", "http://localhost");
        if (url.pathname === "/health") {
          return send(200, { ok: true, service: `mat-query-service/${SERVICE_VERSION}` });
        }
        if (url.pathname === "/query") {
          const properties = url.searchParams.getAll("property");
          if (properties.length > 32 || properties.some(p=>p.length>512)) return send(400,{error:"query exceeds bounds"});
          if (!url.searchParams.get("symbol") && !url.searchParams.get("mat_id")) return send(400,{error:"record selector required"});
          return send(
            200,
            query({
              symbol: url.searchParams.get("symbol"),
              mat_id: url.searchParams.get("mat_id"),
              properties,
            }),
          );
        }
        if (url.pathname === "/search") {
          return send(200, { results: search(url.searchParams.get("q") || "") });
        }
        if (url.pathname === "/readings") return send(200,loadReadingComparison());
        if (url.pathname === "/materials") return send(200,{materials:[loadMaterialExample()]});
        if (url.pathname === "/atoms") return send(200,{atoms:[loadNeutralHydrogen()]});
        return send(404, { error: "unknown endpoint" });
      } catch (error) {
        return send(500, { error: "query failed" });
      }
    });
    // Warm the record index before accepting traffic so the first
    // query does not pay the full scan cost under a client timeout.
    recordIndex();
    return new Promise((resolve, reject) => {
      server.on("error", reject);
      server.listen(port, host, () => resolve(server));
    });
  });
}

function printUsage() {
  console.log(`mat-query-service/${SERVICE_VERSION}
Usage:
  node scripts/mat-query-service.mjs --symbol H --property ionization.first [--property atomic_weight]
  node scripts/mat-query-service.mjs --mat-id MAT:0026 --property density
  node scripts/mat-query-service.mjs --search iron [--json]
  node scripts/mat-query-service.mjs --readings [--pretty]
  node scripts/mat-query-service.mjs --materials [--pretty]
  node scripts/mat-query-service.mjs --atoms [--pretty]
  node scripts/mat-query-service.mjs --serve [--port 8472]
Options: --json (default pretty), --pretty`);
}

const isMain = process.argv[1] && process.argv[1].endsWith("mat-query-service.mjs");
if (isMain) {
  const argv = process.argv.slice(2);
  const getAll = (flag) => argv.filter((a, i) => argv[i - 1] === flag);
  const get = (flag) => {
    const i = argv.indexOf(flag);
    return i >= 0 && i + 1 < argv.length ? argv[i + 1] : null;
  };
  const asJson = !argv.includes("--pretty");
  const out = (obj) => console.log(asJson ? JSON.stringify(obj) : JSON.stringify(obj, null, 2));
  if (argv.includes("--help") || argv.includes("-h")) {
    printUsage();
  } else if (argv.includes('--materials')) {
    out({materials:[loadMaterialExample()]});
  } else if (argv.includes('--atoms')) {
    out({atoms:[loadNeutralHydrogen()]});
  } else if (argv.includes('--readings')) {
    out(loadReadingComparison());
  } else if (get("--search")) {
    out({ results: search(get("--search")) });
  } else if (get("--symbol") || get("--mat-id")) {
    const properties = getAll("--property");
    out(query({ symbol: get("--symbol"), mat_id: get("--mat-id"), properties }));
  } else if (argv.includes("--serve")) {
    const portIndex = argv.indexOf("--port");
    const port = portIndex >= 0 ? Number(argv[portIndex + 1]) || 8472 : 8472;
    startServer({ port }).then((server) => {
      const address = server.address();
      console.log(`mat-query-service listening on 127.0.0.1:${address.port}`);
    });
  } else {
    printUsage();
    process.exitCode = 2;
  }
}
