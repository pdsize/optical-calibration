/**
 * Deterministic ophthalmic dispensing geometry primitives:
 * - Minimum Blank Size (MBS = ED + 2|d| + k) for binocular & monocular PD
 * - Exact paraxial 2x2 TABO Prentice's Rule power matrix (including oblique CYL cross-prism)
 * - ANSI Z80.1-2020/2025 mounted-pair prism imbalance branch reference
 * - Exact integer quarter-diopter spectacle cylinder transposition (+CYL <-> -CYL)
 * - Progressive lens vertical boxing height (B) and fitting height (FH) margin check
 */

export const STANDARD_SV_STOCK_BLANKS_MM = [65, 70, 75, 80] as const;

export interface MbsCalculationResult {
  framePdMm: number;
  decentrationOdMm: number;
  decentrationOsMm: number;
  mbsOdMm: number;
  mbsOsMm: number;
  limitingMbsMm: number;
  limitingEye: 'OD' | 'OS' | 'equal';
  exampleStockBlankMm: number | null;
}

export function calculateMinimumBlankSize(params: {
  lensWidthA: number;
  bridgeDbl: number;
  effectiveDiameterEd: number;
  lensHeightB?: number;
  binocularPd?: number;
  monocularOd?: number;
  monocularOs?: number;
  edgingAllowanceMm?: number;
}): MbsCalculationResult {
  const { lensWidthA: a, bridgeDbl: dbl, effectiveDiameterEd: ed, lensHeightB: b } = params;
  const k = params.edgingAllowanceMm ?? 2;
  if (![a, dbl, ed, k].every(Number.isFinite) || a < 30 || a > 75 || dbl < 8 || dbl > 35 || ed < 30 || ed > 85 || k < 1 || k > 4) {
    throw new RangeError('Frame or allowance parameters out of valid optical range');
  }
  const minEd = b !== undefined ? Math.max(a, b) : a;
  if (ed < minEd - 1e-6) throw new RangeError('ED cannot be smaller than max(A, B)');
  if (b !== undefined && ed > Math.hypot(a, b) + 1e-6) {
    throw new RangeError('ED cannot exceed frame boxing diagonal sqrt(A^2 + B^2)');
  }

  const framePdMm = a + dbl;
  let dOd: number;
  let dOs: number;

  if (params.monocularOd !== undefined || params.monocularOs !== undefined) {
    if (params.monocularOd === undefined || params.monocularOs === undefined) {
      throw new RangeError('Both monocularOd and monocularOs are required');
    }
    if (params.monocularOd < 20 || params.monocularOd > 45 || params.monocularOs < 20 || params.monocularOs > 45) {
      throw new RangeError('Monocular PD must be between 20 and 45 mm');
    }
    dOd = framePdMm / 2 - params.monocularOd;
    dOs = framePdMm / 2 - params.monocularOs;
  } else {
    if (params.binocularPd === undefined || params.binocularPd < 45 || params.binocularPd > 80) {
      throw new RangeError('Binocular PD must be between 45 and 80 mm');
    }
    const d = (framePdMm - params.binocularPd) / 2;
    dOd = d;
    dOs = d;
  }

  const mbsOdMm = ed + 2 * Math.abs(dOd) + k;
  const mbsOsMm = ed + 2 * Math.abs(dOs) + k;
  const limitingMbsMm = Math.max(mbsOdMm, mbsOsMm);
  const limitingEye =
    Math.abs(mbsOdMm - mbsOsMm) <= 1e-9 ? 'equal' : mbsOdMm > mbsOsMm ? 'OD' : 'OS';
  const needed = Math.ceil(limitingMbsMm - 1e-9);
  const exampleStockBlankMm = STANDARD_SV_STOCK_BLANKS_MM.find((s) => s >= needed) ?? null;

  return {
    framePdMm,
    decentrationOdMm: dOd,
    decentrationOsMm: dOs,
    mbsOdMm,
    mbsOsMm,
    limitingMbsMm,
    limitingEye,
    exampleStockBlankMm,
  };
}

export interface TaboPrenticeResult {
  fxx: number;
  fyy: number;
  fxy: number;
  px: number;
  py: number;
  horizMag: number;
  horizBase: 'BI' | 'BO' | 'None';
  vertMag: number;
  vertBase: 'BU' | 'BD' | 'None';
  resultant: number;
}

/**
 * Exact paraxial 2x2 Prentice's Rule in front-facing ISO 8429 TABO coordinates:
 * +x = examiner's right (BI for OD, BO for OS), +y = up (BU for both).
 * Displacement vector v = (vx, vy) points from viewing point to optical center (mm).
 */
export function prenticeMatrixTabo(params: {
  sphereD: number;
  cylinderD?: number;
  axisDeg?: number;
  eye: 'OD' | 'OS';
  vxMm: number;
  vyMm?: number;
}): TaboPrenticeResult {
  const { sphereD: s, eye, vxMm: vx } = params;
  const c = params.cylinderD ?? 0;
  const vy = params.vyMm ?? 0;
  if (![s, c, vx, vy].every(Number.isFinite)) throw new RangeError('Inputs must be finite');
  if (c !== 0 && (params.axisDeg === undefined || !Number.isInteger(params.axisDeg) || params.axisDeg < 1 || params.axisDeg > 180)) {
    throw new RangeError('Axis must be an integer 1..180 when cylinder is non-zero');
  }
  const rad = c !== 0 ? ((params.axisDeg as number) * Math.PI) / 180 : 0;
  const sinA = Math.sin(rad);
  const cosA = Math.cos(rad);
  const z = (n: number) => (Math.abs(n) < 1e-12 ? 0 : n);
  const fxx = z(s + c * sinA * sinA);
  const fyy = z(s + c * cosA * cosA);
  const fxy = z(-c * sinA * cosA);
  const px = z((fxx * vx + fxy * vy) / 10);
  const py = z((fxy * vx + fyy * vy) / 10);
  const horizMag = Math.abs(px);
  const vertMag = Math.abs(py);
  const horizBase =
    horizMag === 0 ? 'None' : eye === 'OD' ? (px > 0 ? 'BI' : 'BO') : px > 0 ? 'BO' : 'BI';
  const vertBase = vertMag === 0 ? 'None' : py > 0 ? 'BU' : 'BD';
  return { fxx, fyy, fxy, px, py, horizMag, horizBase, vertMag, vertBase, resultant: Math.hypot(horizMag, vertMag) };
}

export interface TransposedSpectacleRx {
  sphereD: number;
  cylinderD: number;
  axisDeg: number | null;
  sphericalEquivalentD: number;
}

/**
 * Exact quarter-diopter spectacle cylinder transposition (+CYL <-> -CYL).
 * Spectacle notation only (not contact lens or vertex-compensated conversion).
 */
export function transposeSpectacleRx(sphereD: number, cylinderD = 0, axisDeg?: number | null, maxMeridianD = 30): TransposedSpectacleRx {
  if (!Number.isFinite(sphereD) || !Number.isFinite(cylinderD)) throw new RangeError('Power must be finite');
  const s4 = Math.round(sphereD * 4);
  const c4 = Math.round(cylinderD * 4);
  if (Math.abs(sphereD * 4 - s4) > 1e-6 || Math.abs(cylinderD * 4 - c4) > 1e-6) {
    throw new RangeError('Powers must be in 0.25 D steps');
  }
  if (Math.abs(s4) > maxMeridianD * 4 || Math.abs(c4) > 40 || Math.abs(s4 + c4) > maxMeridianD * 4) {
    throw new RangeError('Both principal meridians must stay within ±maxMeridianD and |CYL| <= 10 D');
  }
  const norm = (q4: number) => (q4 === 0 ? 0 : q4 / 4);
  if (c4 === 0) {
    return { sphereD: norm(s4), cylinderD: 0, axisDeg: null, sphericalEquivalentD: norm(s4) };
  }
  if (axisDeg === undefined || axisDeg === null || !Number.isInteger(axisDeg) || axisDeg < 1 || axisDeg > 180) {
    throw new RangeError('Axis must be an integer 1..180');
  }
  const outAxis = axisDeg <= 90 ? axisDeg + 90 : axisDeg - 90;
  return {
    sphereD: norm(s4 + c4),
    cylinderD: norm(-c4),
    axisDeg: outAxis,
    sphericalEquivalentD: (2 * s4 + c4) / 8 || 0,
  };
}

export function progressiveVerticalMargin(lensHeightB: number, fittingHeightFh: number, designMinFh: number) {
  if (![lensHeightB, fittingHeightFh, designMinFh].every(Number.isFinite)) {
    throw new RangeError('Dimensions must be finite');
  }
  if (fittingHeightFh > lensHeightB) throw new RangeError('Fitting height FH cannot exceed lens height B');
  return {
    fhMarginMm: fittingHeightFh - designMinFh,
    meetsStatedMinimum: fittingHeightFh >= designMinFh - 1e-9,
    boxingHeadroomMm: lensHeightB - fittingHeightFh,
  };
}
