// MAT Matcalc — deterministic computational materials interface.
// Results are calculated model outputs, never measured or experimentally validated values.
export const EVIDENCE_CLASS = Object.freeze({
  CALCULATED: "calculated",
  SIMULATED: "simulated",
  MEASURED: "measured",
  ESTABLISHED: "established",
});

function finite(x, name) {
  if (typeof x !== "number" || !Number.isFinite(x)) throw new TypeError(`${name} must be a finite number`);
  return x;
}
function positive(x, name) {
  finite(x, name);
  if (x <= 0) throw new RangeError(`${name} must be > 0`);
  return x;
}
function nonempty(s, name) {
  if (typeof s !== "string" || !s.trim()) throw new TypeError(`${name} must be a non-empty string`);
  return s;
}

export const AVOGADRO = 6.02214076e23;
export const UNITS = Object.freeze({
  length_m: 1, length_cm: 0.01, length_mm: 0.001, length_pm: 1e-12,
  mass_kg: 1, mass_g: 0.001, force_N: 1, energy_J: 1, energy_kJ: 1000,
  temperature_K: 1,
});

export function convert(value, fromUnit, toUnit) {
  finite(value, "value");
  nonempty(fromUnit, "fromUnit");
  nonempty(toUnit, "toUnit");
  if (fromUnit in UNITS && toUnit in UNITS) {
    const dimFrom = fromUnit.split("_")[0], dimTo = toUnit.split("_")[0];
    if (dimFrom !== dimTo) throw new RangeError(`incompatible units: ${fromUnit} -> ${toUnit}`);
    return value * UNITS[fromUnit] / UNITS[toUnit];
  }
  if (fromUnit === "temperature_C" && toUnit === "temperature_K") return value + 273.15;
  if (fromUnit === "temperature_K" && toUnit === "temperature_C") return value - 273.15;
  throw new RangeError(`unsupported unit conversion: ${fromUnit} -> ${toUnit}`);
}

// Crystallographic density for a cubic cell: rho = Z*M/(N_A*a^3).
// molarMass in g/mol, latticeA in pm; returns kg/m^3.
export function cubicDensity({ molarMassGPerMol, latticeAPm, formulaUnits = 1 }) {
  positive(molarMassGPerMol, "molarMassGPerMol");
  positive(latticeAPm, "latticeAPm");
  positive(formulaUnits, "formulaUnits");
  const aM = latticeAPm * 1e-12;
  const cellMassKg = (formulaUnits * molarMassGPerMol / 1000) / AVOGADRO;
  return cellMassKg / Math.pow(aM, 3);
}

// Rule-of-mixtures and inverse rule-of-mixtures elastic bounds.
export function mixtureBounds({ fractions, properties, model = "youngs_modulus_pa" }) {
  if (!Array.isArray(fractions) || !Array.isArray(properties) || fractions.length !== properties.length || !fractions.length) {
    throw new TypeError("fractions and properties must be equal-length non-empty arrays");
  }
  let sum = 0, voigt = 0, reussInv = 0;
  for (let i = 0; i < fractions.length; i++) {
    const f = finite(fractions[i], `fractions[${i}]`), p = positive(properties[i], `properties[${i}]`);
    if (f < 0) throw new RangeError("fractions must be non-negative");
    sum += f; voigt += f * p; reussInv += f / p;
  }
  if (Math.abs(sum - 1) > 1e-9) throw new RangeError("fractions must sum to 1");
  return { model, evidenceClass: EVIDENCE_CLASS.CALCULATED,
    voigtUpper: voigt, reussLower: 1 / reussInv, fractionSum: sum };
}

export function gibbsFreeEnergy({ enthalpyJPerMol, entropyJPerMolK, temperatureK }) {
  finite(enthalpyJPerMol, "enthalpyJPerMol");
  finite(entropyJPerMolK, "entropyJPerMolK");
  positive(temperatureK, "temperatureK");
  return { gibbsJPerMol: enthalpyJPerMol - temperatureK * entropyJPerMolK,
    evidenceClass: EVIDENCE_CLASS.CALCULATED };
}

export function stressStrain({ forceN, areaM2, originalLengthM, extensionM }) {
  positive(areaM2, "areaM2"); positive(originalLengthM, "originalLengthM");
  finite(forceN, "forceN"); finite(extensionM, "extensionM");
  const stressPa = forceN / areaM2;
  const strain = extensionM / originalLengthM;
  return { stressPa, strain, youngsModulusPa: strain === 0 ? null : stressPa / strain,
    evidenceClass: EVIDENCE_CLASS.CALCULATED };
}

// Protective Structure Optimizer: bounded 0/1 selection of candidate layers under
// an areal-mass budget, maximising absorbed energy per unit area. Deterministic;
// calculated model only, requiring experimental qualification before engineering use.
export function optimizeProtectiveLayers({ candidates, maxArealMassKgM2 }) {
  positive(maxArealMassKgM2, "maxArealMassKgM2");
  if (!Array.isArray(candidates) || !candidates.length) throw new TypeError("candidates must be a non-empty array");
  const items = candidates.map((c, i) => {
    if (!c || typeof c !== "object") throw new TypeError(`candidates[${i}] must be an object`);
    const thicknessM = positive(c.thicknessM, `candidates[${i}].thicknessM`);
    const densityKgM3 = positive(c.densityKgM3, `candidates[${i}].densityKgM3`);
    const specificEnergyAbsorptionJPerKg = finite(c.specificEnergyAbsorptionJPerKg, `candidates[${i}].specificEnergyAbsorptionJPerKg`);
    if (specificEnergyAbsorptionJPerKg < 0) throw new RangeError("specificEnergyAbsorptionJPerKg must be >= 0");
    const arealMassKgM2 = thicknessM * densityKgM3;
    return { id: c.id ?? `layer-${i}`, arealMassKgM2,
      energyJPerM2: arealMassKgM2 * specificEnergyAbsorptionJPerKg,
      specificEnergyAbsorptionJPerKg };
  });
  // Discretise mass in 0.1 g/m^2 units for exact bounded dynamic programming.
  const scale = 10000; // kg/m^2 -> 0.1 g/m^2
  const capacity = Math.floor(maxArealMassKgM2 * scale);
  const dp = new Array(capacity + 1).fill(null);
  dp[0] = { energy: 0, pick: [] };
  for (const item of items) {
    const w = Math.ceil(item.arealMassKgM2 * scale);
    if (w > capacity) continue;
    for (let c = capacity; c >= w; c--) {
      if (dp[c - w] === null) continue;
      const cand = { energy: dp[c - w].energy + item.energyJPerM2, pick: dp[c - w].pick.concat([item.id]) };
      if (dp[c] === null || cand.energy > dp[c].energy + 1e-12) dp[c] = cand;
    }
  }
  let best = dp[0];
  for (const entry of dp) if (entry && entry.energy > best.energy + 1e-12) best = entry;
  const selected = items.filter(it => best.pick.includes(it.id));
  const arealMassKgM2 = selected.reduce((s, it) => s + it.arealMassKgM2, 0);
  return {
    selectedLayerIds: selected.map(it => it.id),
    arealMassKgM2,
    absorbedEnergyJPerM2: best.energy,
    maxArealMassKgM2,
    evidenceClass: EVIDENCE_CLASS.CALCULATED,
    qualificationStatus: "calculated_model_only_not_experimentally_qualified",
    warning: "Structural and ballistic designs require validated material data, standards and independent experimental qualification.",
  };
}

export function calculate(calculation, inputs) {
  nonempty(calculation, "calculation");
  if (!inputs || typeof inputs !== "object") throw new TypeError("inputs must be an object");
  const base = { schema: "matcalc-result/v1", calculation, evidenceClass: EVIDENCE_CLASS.CALCULATED,
    provenance: { source: "MAT Matcalc deterministic model", sourceRevision: inputs.sourceRevision ?? null },
    experimentalValidation: false };
  switch (calculation) {
    case "unit_convert": {
      if (!("value" in inputs) || !inputs.fromUnit || !inputs.toUnit) throw new TypeError("unit_convert requires value, fromUnit, toUnit");
      return { ...base, value: convert(inputs.value, inputs.fromUnit, inputs.toUnit), fromUnit: inputs.fromUnit, toUnit: inputs.toUnit };
    }
    case "cubic_density": return { ...base, densityKgM3: cubicDensity(inputs) };
    case "mixture_bounds": return { ...base, ...mixtureBounds(inputs) };
    case "gibbs_free_energy": return { ...base, ...gibbsFreeEnergy(inputs) };
    case "stress_strain": return { ...base, ...stressStrain(inputs) };
    case "protective_structure_optimizer": return { ...base, ...optimizeProtectiveLayers(inputs) };
    default: throw new RangeError(`unknown Matcalc calculation: ${calculation}`);
  }
}
