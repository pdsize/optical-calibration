/**
 * Z-axis depth parallax, parallel-plane aspect-ratio invariance proof,
 * and near-target binocular convergence modeling for webcam PD estimation.
 */

import {
  ISO_ID1_HEIGHT_MM,
  ISO_ID1_WIDTH_MM,
  focalLengthPx,
} from './pinhole.ts';

export const DEFAULT_OCULAR_ROTATION_OFFSET_MM = 27;

export interface ProjectedCardDimensions {
  widthPx: number;
  heightPx: number;
  aspectRatio: number;
  cardDistanceMm: number;
}

/**
 * Projects a flat ISO/IEC 7810 ID-1 card held parallel to the camera sensor
 * at depth `eyeDistanceMm + zOffsetMm`.
 *
 * Notice that `aspectRatio` is identically `85.60 / 53.98` for EVERY finite
 * depth offset `zOffsetMm` where `eyeDistanceMm + zOffsetMm > 0`.
 * Consequently, 2D card aspect-ratio checks detect card tilt/foreshortening,
 * NOT forehead-vs-cornea Z-axis parallax.
 */
export function projectParallelCardAtDepth(
  eyeDistanceMm: number,
  zOffsetMm: number,
  imageWidthPx: number,
  horizontalFovDeg: number,
): ProjectedCardDimensions {
  const cardDistanceMm = eyeDistanceMm + zOffsetMm;
  if (!Number.isFinite(cardDistanceMm) || cardDistanceMm <= 0) {
    throw new RangeError('eyeDistanceMm + zOffsetMm must be strictly positive');
  }
  const fPx = focalLengthPx(imageWidthPx, horizontalFovDeg);
  const widthPx = (fPx * ISO_ID1_WIDTH_MM) / cardDistanceMm;
  const heightPx = (fPx * ISO_ID1_HEIGHT_MM) / cardDistanceMm;
  return {
    widthPx,
    heightPx,
    aspectRatio: widthPx / heightPx,
    cardDistanceMm,
  };
}

/**
 * Estimated PD error induced solely by axial depth separation between the
 * reference card plane and the corneal/pupil plane:
 *   P_hat = P * (1 + zOffsetMm / eyeDistanceMm)
 * Convention: zOffsetMm = Z_card - D_eye.
 *   - zOffsetMm < 0: card is CLOSER to the camera than the pupils -> card looks larger -> PD UNDERESTIMATED.
 *   - zOffsetMm > 0: card is FARTHER from the camera than the pupils -> card looks smaller -> PD OVERESTIMATED.
 */
export function zParallaxEstimatedPdMm(
  truePdMm: number,
  eyeDistanceMm: number,
  zOffsetMm: number,
): { estimatedPdMm: number; errorMm: number; relativeError: number } {
  if (!Number.isFinite(truePdMm) || truePdMm <= 0) {
    throw new RangeError('truePdMm must be positive');
  }
  if (!Number.isFinite(eyeDistanceMm) || eyeDistanceMm <= 0) {
    throw new RangeError('eyeDistanceMm must be positive');
  }
  if (!Number.isFinite(zOffsetMm) || eyeDistanceMm + zOffsetMm <= 0) {
    throw new RangeError('eyeDistanceMm + zOffsetMm must be positive');
  }
  const relativeError = zOffsetMm / eyeDistanceMm;
  const estimatedPdMm = truePdMm * (1 + relativeError);
  return {
    estimatedPdMm,
    errorMm: estimatedPdMm - truePdMm,
    relativeError,
  };
}

/**
 * Similar-triangles spectacle-plane convergence model:
 *   P_near(L) = P_distance * L / (L + s)
 * where L is the axial target distance in mm and s ≈ 27 mm is the ocular
 * center-of-rotation to spectacle/reference plane offset.
 */
export function convergenceNarrowingMm(
  distancePdMm: number,
  gazeDistanceMm: number,
  rotationOffsetMm = DEFAULT_OCULAR_ROTATION_OFFSET_MM,
): { apparentPdMm: number; narrowingErrorMm: number } {
  if (!Number.isFinite(distancePdMm) || distancePdMm <= 0) {
    throw new RangeError('distancePdMm must be positive');
  }
  if (!Number.isFinite(gazeDistanceMm) || gazeDistanceMm <= 0) {
    throw new RangeError('gazeDistanceMm must be positive');
  }
  if (!Number.isFinite(rotationOffsetMm) || rotationOffsetMm < 0) {
    throw new RangeError('rotationOffsetMm must be non-negative');
  }
  const apparentPdMm = (distancePdMm * gazeDistanceMm) / (gazeDistanceMm + rotationOffsetMm);
  return {
    apparentPdMm,
    narrowingErrorMm: apparentPdMm - distancePdMm,
  };
}

/**
 * Paraxial yaw foreshortening factor when the head and card have independent
 * horizontal yaw angles (degrees): scale = cos(headYaw) / cos(cardYaw).
 */
export function yawForeshorteningErrorMm(
  truePdMm: number,
  headYawDeg: number,
  cardYawDeg: number,
): { apparentPdMm: number; errorMm: number } {
  const toRad = Math.PI / 180;
  const cosHead = Math.cos(headYawDeg * toRad);
  const cosCard = Math.cos(cardYawDeg * toRad);
  if (Math.abs(cosCard) < 1e-6) {
    throw new RangeError('cardYawDeg cannot be ±90 degrees');
  }
  const apparentPdMm = truePdMm * (cosHead / cosCard);
  return {
    apparentPdMm,
    errorMm: apparentPdMm - truePdMm,
  };
}
