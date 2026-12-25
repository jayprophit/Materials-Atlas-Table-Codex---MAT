import test from "node:test";
import assert from "node:assert/strict";
import { calculate, cubicDensity, mixtureBounds, optimizeProtectiveLayers, EVIDENCE_CLASS, convert } from "../matcalc.mjs";

test("Matcalc reports calculated evidence and rejects non-finite inputs", () => {
  const r = calculate("gibbs_free_energy", { enthalpyJPerMol: -1000, entropyJPerMolK: 10, temperatureK: 300 });
  assert.equal(r.evidenceClass, EVIDENCE_CLASS.CALCULATED);
  assert.equal(r.experimentalValidation, false);
  assert.equal(r.gibbsJPerMol, -4000);
  assert.throws(() => calculate("gibbs_free_energy", { enthalpyJPerMol: NaN, entropyJPerMolK: 10, temperatureK: 300 }), TypeError);
});

test("cubic crystallographic density for diamond-cubic silicon is realistic", () => {
  // Silicon a=543.1 pm, M=28.0855 g/mol, Z=8 -> ~2329 kg/m^3
  const rho = cubicDensity({ molarMassGPerMol: 28.0855, latticeAPm: 543.1, formulaUnits: 8 });
  assert.ok(rho > 2300 && rho < 2360, `unexpected Si density ${rho}`);
});

test("rule-of-mixtures bounds are ordered and validate fraction sums", () => {
  const r = mixtureBounds({ fractions: [0.5, 0.5], properties: [100e9, 20e9] });
  assert.equal(r.voigtUpper, 60e9);
  assert.ok(r.reussLower > 0 && r.reussLower < r.voigtUpper);
  assert.throws(() => mixtureBounds({ fractions: [0.4, 0.4], properties: [1, 2] }), RangeError);
});

test("protective structure optimizer respects areal mass budget deterministically", () => {
  const r = optimizeProtectiveLayers({ maxArealMassKgM2: 20,
    candidates: [
      { id: "a", thicknessM: 0.01, densityKgM3: 1000, specificEnergyAbsorptionJPerKg: 500 },
      { id: "b", thicknessM: 0.005, densityKgM3: 1200, specificEnergyAbsorptionJPerKg: 900 },
      { id: "c", thicknessM: 0.01, densityKgM3: 2500, specificEnergyAbsorptionJPerKg: 100 },
    ] });
  assert.equal(r.evidenceClass, EVIDENCE_CLASS.CALCULATED);
  assert.ok(r.arealMassKgM2 <= 20 + 1e-9);
  assert.equal(r.arealMassKgM2, 16);
  assert.deepEqual(r.selectedLayerIds, ["a", "b"]);
  assert.equal(r.absorbedEnergyJPerM2, 10 * 500 + 6 * 900);
  assert.match(r.qualificationStatus, /not_experimentally_qualified/);
});

test("unit conversion enforces dimensions", () => {
  assert.equal(convert(1000, "length_mm", "length_m"), 1);
  assert.equal(convert(25, "temperature_C", "temperature_K"), 298.15);
  assert.throws(() => convert(1, "length_m", "mass_kg"), RangeError);
});
