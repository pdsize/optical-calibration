/**
 * Pinhole camera imaging geometry and pixel quantization budgets for
 * ISO/IEC 7810 ID-1 card-calibrated browser pupillary distance (PD) tools.
 */

export const ISO_ID1_WIDTH_MM = 85.6;
export const ISO_ID1_HEIGHT_MM = 53.98;
export const ISO_ID1_ASPECT_RATIO = ISO_ID1_WIDTH_MM / ISO_ID1_HEIGHT_MM;

export interface CameraProfile {
  id: string;
  label: string;
  imageWidthPx: number;
  imageHeightPx: number;
  horizontalFovDeg: number;
}

export const COMMON_CAMERA_PROFILES: readonly CameraProfile[] = [
  {
    id: 'laptop-720p',
    label: '720p Laptop Webcam (65° HFOV)',
    imageWidthPx: 1280,
    imageHeightPx: 720,
    horizontalFovDeg: 65,
  },
  {
    id: 'webcam-1080p-70',
    label: '1080p Webcam (70° HFOV)',
    imageWidthPx: 1920,
    imageHeightPx: 1080,
    horizontalFovDeg: 70,
  },
  {
    id: 'webcam-1080p-78',
    label: '1080p Wide Webcam (78° HFOV)',
    imageWidthPx: 1920,
    imageHeightPx: 1080,
    horizontalFovDeg: 78,
  },
  {
    id: 'phone-12mp-portrait',
    label: '12MP Phone Portrait Selfie (54° HFOV)',
    imageWidthPx: 3024,
    imageHeightPx: 4032,
    horizontalFovDeg: 54,
  },
] as const;

function assertPositive(value: number, name: string): void {
  if (!Number.isFinite(value) || value <= 0) {
    throw new RangeError(`${name} must be a finite positive number`);
  }
}

/**
 * Horizontal pinhole focal length in pixels for an image width and horizontal FOV.
 */
export function focalLengthPx(imageWidthPx: number, horizontalFovDeg: number): number {
  assertPositive(imageWidthPx, 'imageWidthPx');
  if (!Number.isFinite(horizontalFovDeg) || horizontalFovDeg <= 0 || horizontalFovDeg >= 179) {
    throw new RangeError('horizontalFovDeg must be strictly between 0 and 179 degrees');
  }
  const halfRad = ((horizontalFovDeg / 2) * Math.PI) / 180;
  return imageWidthPx / (2 * Math.tan(halfRad));
}

/**
 * Projected pixel width of an ISO/IEC 7810 ID-1 card (85.60 mm) held parallel
 * to the sensor at axial distance `distanceMm`.
 */
export function projectedCardWidthPx(
  distanceMm: number,
  imageWidthPx: number,
  horizontalFovDeg: number,
  cardWidthMm = ISO_ID1_WIDTH_MM,
): number {
  assertPositive(distanceMm, 'distanceMm');
  assertPositive(cardWidthMm, 'cardWidthMm');
  const fPx = focalLengthPx(imageWidthPx, horizontalFovDeg);
  return (fPx * cardWidthMm) / distanceMm;
}

/**
 * Axial distance in millimeters required for an ID-1 card to span `targetCardPx` pixels.
 */
export function requiredDistanceMmForCardPx(
  targetCardPx: number,
  imageWidthPx: number,
  horizontalFovDeg: number,
  cardWidthMm = ISO_ID1_WIDTH_MM,
): number {
  assertPositive(targetCardPx, 'targetCardPx');
  assertPositive(cardWidthMm, 'cardWidthMm');
  const fPx = focalLengthPx(imageWidthPx, horizontalFovDeg);
  return (fPx * cardWidthMm) / targetCardPx;
}

export interface QuantizationBudget {
  mmPerPx: number;
  worstCasePdErrorMm: number;
  rmsPdErrorMm: number;
  recommendedBand: 'reject' | 'moderate' | 'good' | 'too-close';
}

/**
 * First-order pixel quantization sensitivity of card-scaled PD estimation:
 *   deltaP ≈ (C / c) * delta_p - (P / c) * delta_c
 * where C = 85.60 mm, c = card pixel width, P = true PD (mm).
 * Assumes independent endpoint localization uncertainty `endpointSigmaPx` on
 * both card edges and both pupil centers.
 */
export function pixelQuantizationBudget(
  cardWidthPx: number,
  imageWidthPx: number,
  truePdMm = 64,
  endpointSigmaPx = 1.0,
): QuantizationBudget {
  assertPositive(cardWidthPx, 'cardWidthPx');
  assertPositive(imageWidthPx, 'imageWidthPx');
  assertPositive(truePdMm, 'truePdMm');
  if (!Number.isFinite(endpointSigmaPx) || endpointSigmaPx < 0) {
    throw new RangeError('endpointSigmaPx must be finite and non-negative');
  }

  const mmPerPx = ISO_ID1_WIDTH_MM / cardWidthPx;
  const maxSpanErrPx = 2 * endpointSigmaPx;
  const rmsSpanErrPx = Math.SQRT2 * endpointSigmaPx;

  const worstCasePdErrorMm =
    (ISO_ID1_WIDTH_MM / cardWidthPx) * maxSpanErrPx + (truePdMm / cardWidthPx) * maxSpanErrPx;
  const rmsPdErrorMm = Math.hypot(
    (ISO_ID1_WIDTH_MM / cardWidthPx) * rmsSpanErrPx,
    (truePdMm / cardWidthPx) * rmsSpanErrPx,
  );

  const frameFraction = cardWidthPx / imageWidthPx;
  const recommendedBand =
    cardWidthPx < 140
      ? 'reject'
      : frameFraction > 0.45
        ? 'too-close'
        : cardWidthPx < 240
          ? 'moderate'
          : 'good';

  return {
    mmPerPx,
    worstCasePdErrorMm,
    rmsPdErrorMm,
    recommendedBand,
  };
}
