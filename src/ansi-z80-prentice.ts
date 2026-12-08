/**
 * Prentice's Rule, ANSI Z80.1 horizontal/vertical prism imbalance tolerances,
 * simplified spherical sagitta thickness, and remainder-preserving half-mm
 * monocular PD rounding.
 */

export const ANSI_Z80_1_HORIZONTAL_PRISM_LIMIT = 0.67;
export const ANSI_Z80_1_VERTICAL_PRISM_LIMIT = 0.33;
export const ANSI_Z80_1_HORIZONTAL_MM_CAP = 2.5;
export const ANSI_Z80_1_VERTICAL_MM_CAP = 1.0;

export interface AnsiHorizontalTolerance {
  absSph: number;
  prismPerMmTotalPd: number;
  maxTotalPdErrorMm: number;
  tier: 'wide' | 'moderate' | 'tight';
}

/**
 * Prentice's Rule: induced prism (in prism diopters, Δ) = (c_mm * |powerD|) / 10.
 */
export function prenticePrismDiopters(decentrationMm: number, powerDiopters: number): number {
  if (!Number.isFinite(decentrationMm) || !Number.isFinite(powerDiopters)) {
    throw new RangeError('decentrationMm and powerDiopters must be finite');
  }
  return (Math.abs(decentrationMm) * Math.abs(powerDiopters)) / 10;
}

/**
 * Evaluates horizontal total PD tolerance against ANSI Z80.1 (<= 0.67 Δ
 * horizontal imbalance, capped at ±2.5 mm for lower powers) along a spherical
 * meridian. Excludes cylinder power/axis and vertical progressive fitting height.
 */
export function ansiHorizontalPdTolerance(spherePowerD: number): AnsiHorizontalTolerance {
  if (!Number.isFinite(spherePowerD) || spherePowerD < -20 || spherePowerD > 20) {
    throw new RangeError('spherePowerD must be between -20 and +20 D');
  }
  const absSph = Math.abs(spherePowerD);
  const prismPerMmTotalPd = absSph / 10;
  const maxTotalPdErrorMm =
    absSph === 0
      ? ANSI_Z80_1_HORIZONTAL_MM_CAP
      : Math.min(ANSI_Z80_1_HORIZONTAL_MM_CAP, (ANSI_Z80_1_HORIZONTAL_PRISM_LIMIT * 10) / absSph);

  const tier = absSph <= 2.25 ? 'wide' : absSph < 4.0 ? 'moderate' : 'tight';

  return {
    absSph,
    prismPerMmTotalPd,
    maxTotalPdErrorMm,
    tier,
  };
}

export interface LensMaterialSpec {
  id: string;
  index: number;
  abbe: number;
  label: string;
}

export const COMMON_LENS_MATERIALS: readonly LensMaterialSpec[] = [
  { id: '1.50', index: 1.5, abbe: 58, label: '1.50 CR-39 Standard Resin' },
  { id: '1.59', index: 1.59, abbe: 30, label: '1.59 Polycarbonate' },
  { id: '1.60', index: 1.6, abbe: 42, label: '1.60 Mid-Index High Clarity' },
  { id: '1.67', index: 1.67, abbe: 32, label: '1.67 High-Index' },
  { id: '1.74', index: 1.74, abbe: 33, label: '1.74 Ultra High-Index' },
] as const;

export interface SagittaProfile {
  radiusOfCurvatureMm: number;
  sagittaMm: number;
  centerThicknessMm: number;
  edgeThicknessMm: number;
}

/**
 * Exact spherical sagitta for a simplified plano-concave / plano-convex
 * thin lens horizontal meridian in air:
 *   R = 1000 * (n - 1) / |SPH|
 *   s = R - sqrt(R^2 - r^2) = r^2 / (R + sqrt((R - r)(R + r)))
 * Returns null if semi-diameter r reaches or exceeds hemisphere limit R.
 */
export function sphericalLensProfile(
  spherePowerD: number,
  semiDiameterMm: number,
  refractiveIndex: number,
  baselineThicknessMm = 1.5,
): SagittaProfile | null {
  if (!Number.isFinite(spherePowerD) || !Number.isFinite(semiDiameterMm) || semiDiameterMm < 0) {
    throw new RangeError('Invalid sphere power or semi-diameter');
  }
  if (!Number.isFinite(refractiveIndex) || refractiveIndex <= 1.0) {
    throw new RangeError('refractiveIndex must be > 1.0');
  }
  if (spherePowerD === 0) {
    return {
      radiusOfCurvatureMm: Infinity,
      sagittaMm: 0,
      centerThicknessMm: baselineThicknessMm,
      edgeThicknessMm: baselineThicknessMm,
    };
  }
  const R = (1000 * (refractiveIndex - 1)) / Math.abs(spherePowerD);
  if (semiDiameterMm >= R) return null;
  const sag = (semiDiameterMm * semiDiameterMm) / (R + Math.sqrt((R - semiDiameterMm) * (R + semiDiameterMm)));
  return {
    radiusOfCurvatureMm: R,
    sagittaMm: sag,
    centerThicknessMm: baselineThicknessMm + (spherePowerD > 0 ? sag : 0),
    edgeThicknessMm: baselineThicknessMm + (spherePowerD < 0 ? sag : 0),
  };
}

/**
 * Remainder-preserving 0.5 mm rounding guaranteeing OD + OS === Total.
 * Ties deterministically favor OD.
 */
export function roundMonocularHalfMm(od: number, os: number): { od: number; os: number; total: number } {
  const rawTotal = od + os;
  const a = Math.floor(od * 2);
  const b = Math.floor(os * 2);
  const totalHalf = Math.round(rawTotal * 2);
  let odHalf = a;
  let osHalf = b;
  const rem = totalHalf - a - b;
  if (rem === 2) {
    odHalf++;
    osHalf++;
  } else if (rem === 1) {
    if (od * 2 - a >= os * 2 - b) odHalf++;
    else osHalf++;
  }
  return { od: odHalf / 2, os: osHalf / 2, total: totalHalf / 2 };
}
