import test from "node:test";
import assert from "node:assert/strict";
import { createMatcalcServer } from "../matcalc_api.mjs";

async function withServer(fn) {
  const token = "test-" + "token-123456";
  const server = createMatcalcServer(token);
  await new Promise(r => server.listen(0, "127.0.0.1", r));
  try { return await fn(`http://127.0.0.1:${server.address().port}`, token); }
  finally { await new Promise(r => server.close(r)); }
}

test("Matcalc API rejects unauthenticated requests", async () => {
  await withServer(async (base) => {
    const r = await fetch(base + "/api/v1/matcalc/capabilities");
    assert.equal(r.status, 401);
    const body = await r.json();
    assert.equal(body.ok, false);
  });
});

test("Matcalc API lists capabilities and calculates with evidence metadata", async () => {
  await withServer(async (base, token) => {
    const headers = { authorization: `Bearer ${token}`, "content-type": "application/json" };
    const caps = await (await fetch(base + "/api/v1/matcalc/capabilities", { headers })).json();
    assert.equal(caps.ok, true);
    assert.ok(caps.calculations.includes("cubic_density"));
    const resp = await fetch(base + "/api/v1/matcalc/calculate", { method: "POST", headers,
      body: JSON.stringify({ calculation: "cubic_density", inputs: { molarMassGPerMol: 28.0855, latticeAPm: 543.1, formulaUnits: 8 } }) });
    assert.equal(resp.status, 200);
    const out = await resp.json();
    assert.equal(out.ok, true);
    assert.equal(out.result.evidenceClass, "calculated");
    assert.equal(out.result.experimentalValidation, false);
    assert.ok(out.result.densityKgM3 > 2300);
  });
});

test("Matcalc API fails closed on unsupported calculation", async () => {
  await withServer(async (base, token) => {
    const resp = await fetch(base + "/api/v1/matcalc/calculate", { method: "POST",
      headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
      body: JSON.stringify({ calculation: "arbitrary_code", inputs: {} }) });
    assert.equal(resp.status, 400);
    const out = await resp.json();
    assert.equal(out.ok, false);
  });
});
