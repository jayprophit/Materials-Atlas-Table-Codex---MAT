import test from "node:test";
import assert from "node:assert/strict";
import { queryProperty, compareValues, loadPropertyRecords } from "../material-query.mjs";

test("MAT authoritative property query returns Sodium melting point with provenance", () => {
  const entries = loadPropertyRecords();
  assert.ok(entries.length > 0);
  const r = queryProperty("MAT:0011", "state_transition.melting_point", { entries });
  assert.equal(r.found, true);
  assert.equal(r.matches.length, 1);
  assert.equal(r.matches[0].value, 97.794);
  assert.equal(r.matches[0].unit, "degC");
  assert.equal(r.matches[0].provenance.source_id, "SRC-000226");
  assert.equal(r.matches[0].provenance.review_status, "NEEDS-SCIENTIFIC-REVIEW");
});

test("MAT query never fabricates missing properties or incompatible comparisons", () => {
  const missing = queryProperty("MAT:0011", "properties.thermal_expansion_coefficient");
  assert.equal(missing.found, false);
  assert.equal(missing.reason, "not_present_in_authoritative_records");
  assert.deepEqual(missing.matches, []);
  const same = compareValues({ value: 97.794, unit: "degC" }, { value: 100.0, unit: "degC" });
  assert.equal(same.comparable, true); assert.equal(same.delta, 2.206);
  const mismatch = compareValues({ value: 100, unit: "K" }, { value: 100, unit: "degC" });
  assert.equal(mismatch.comparable, false); assert.equal(mismatch.reason, "unit_mismatch");
  const noNum = compareValues({ value: null, unit: "degC" }, { value: 1, unit: "degC" });
  assert.equal(noNum.comparable, false);
});
