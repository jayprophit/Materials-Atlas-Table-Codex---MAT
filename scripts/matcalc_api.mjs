// MAT authentic computational-science API (matcalc-api/v1).
// Stdlib only. Requires MATCALC_API_TOKEN; no unauthenticated calculation or mutation.
import http from "node:http";
import { calculate } from "./matcalc.mjs";

export const API_VERSION = "matcalc-api/v1";
const MAX_BODY = 1_000_000;
export const SUPPORTED = ["unit_convert", "cubic_density", "mixture_bounds", "gibbs_free_energy", "stress_strain", "protective_structure_optimizer"];

export function authorized(req, token) {
  if (typeof token !== "string" || !token) return false;
  const h = req.headers && req.headers["authorization"];
  if (typeof h !== "string" || !h.startsWith("Bearer ")) return false;
  const supplied = h.slice(7);
  if (supplied.length !== token.length) return false;
  let diff = 0;
  for (let i = 0; i < token.length; i++) diff |= supplied.charCodeAt(i) ^ token.charCodeAt(i);
  return diff === 0;
}

function send(res, status, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(status, {"content-type": "application/json; charset=utf-8", "content-length": Buffer.byteLength(body), "cache-control": "no-store"});
  res.end(body);
}

export function createMatcalcServer(token) {
  if (typeof token !== "string" || !token) throw new Error("MATCALC_API_TOKEN required");
  return http.createServer((req, res) => {
    if (req.method === "GET" && req.url === "/health") return send(res, 200, {ok: true, service: "matcalc", api_version: API_VERSION});
    if (!authorized(req, token)) return send(res, 401, {ok: false, error: "unauthorized"});
    if (req.method === "GET" && req.url === "/api/v1/matcalc/capabilities") {
      return send(res, 200, {ok: true, api_version: API_VERSION, calculations: SUPPORTED, evidence_class: "calculated", experimental_validation: false});
    }
    if (req.method === "POST" && req.url === "/api/v1/matcalc/calculate") {
      let size = 0, chunks = [];
      req.on("data", c => { size += c.length; if (size <= MAX_BODY) chunks.push(c); });
      req.on("end", () => {
        if (size > MAX_BODY) return send(res, 413, {ok: false, error: "body_too_large"});
        let body;
        try { body = JSON.parse(Buffer.concat(chunks).toString("utf8")); }
        catch { return send(res, 400, {ok: false, error: "invalid_json"}); }
        if (!body || typeof body !== "object" || typeof body.calculation !== "string") return send(res, 400, {ok: false, error: "calculation_required"});
        if (!SUPPORTED.includes(body.calculation)) return send(res, 400, {ok: false, error: "unsupported_calculation"});
        try {
          const result = calculate(body.calculation, body.inputs || {});
          return send(res, 200, {ok: true, api_version: API_VERSION, request_id: body.request_id ?? null,
            service: "mat.matcalc", result});
        } catch (e) {
          return send(res, 400, {ok: false, error: "invalid_calculation_input", detail: {type: e.name}});
        }
      });
      return;
    }
    return send(res, 404, {ok: false, error: "not_found"});
  });
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const args = process.argv.slice(2);
  const host = args.includes("--host") ? args[args.indexOf("--host") + 1] : "127.0.0.1";
  const port = args.includes("--port") ? Number(args[args.indexOf("--port") + 1]) : 8765;
  const token = process.env.MATCALC_API_TOKEN;
  if (!token) { console.error("MATCALC_API_TOKEN required"); process.exit(2); }
  const server = createMatcalcServer(token);
  server.listen(port, host, () => console.log(`MAT Matcalc API listening on http://${host}:${port} (${API_VERSION})`));
}
