import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  COMMON_CAMERA_PROFILES,
  ISO_ID1_ASPECT_RATIO,
  projectedCardWidthPx,
  requiredDistanceMmForCardPx,
  pixelQuantizationBudget,
  projectParallelCardAtDepth,
  zParallaxEstimatedPdMm,
  convergenceNarrowingMm,
  yawForeshorteningErrorMm,
  prenticePrismDiopters,
  ansiHorizontalPdTolerance,
  sphericalLensProfile,
  roundMonocularHalfMm,
} from '../src/index.ts';

test('pinhole math proves 599px threshold is unreachable at 55 cm on standard cameras', () => {
  const byId = Object.fromEntries(COMMON_CAMERA_PROFILES.map((p) => [p.id, p]));

  const w720 = projectedCardWidthPx(550, byId['laptop-720p'].imageWidthPx, byId['laptop-720p'].horizontalFovDeg);
  const w1080 = projectedCardWidthPx(550, byId['webcam-1080p-70'].imageWidthPx, byId['webcam-1080p-70'].horizontalFovDeg);
  const wPhone = projectedCardWidthPx(550, byId['phone-12mp-portrait'].imageWidthPx, byId['phone-12mp-portrait'].horizontalFovDeg);

  assert.ok(Math.abs(w720 - 156.34) < 0.2, `720p card width ${w720}`);
  assert.ok(Math.abs(w1080 - 213.42) < 0.2, `1080p card width ${w1080}`);
  assert.ok(Math.abs(wPhone - 461.82) < 0.2, `12MP phone card width ${wPhone}`);
  assert.ok(w720 < 599 && w1080 < 599 && wPhone < 599);

  // Inverse distance forced by a naive 599px hard gate
  const d1080For599 = requiredDistanceMmForCardPx(599, 1920, 70);
  const d720For599 = requiredDistanceMmForCardPx(599, 1280, 65);
  assert.ok(Math.abs(d1080For599 - 195.96) < 0.3, `1080p forced distance ${d1080For599}`);
  assert.ok(Math.abs(d720For599 - 143.55) < 0.3, `720p forced distance ${d720For599}`);
});

test('parallel flat card aspect ratio is strictly invariant across Z-axis depth offsets', () => {
  for (const eyeD of [350, 500, 600]) {
    for (const zOffset of [-25, -15, -8, 0, 8, 15, 25]) {
      const proj = projectParallelCardAtDepth(eyeD, zOffset, 1920, 70);
      assert.ok(
        Math.abs(proj.aspectRatio - ISO_ID1_ASPECT_RATIO) < 1e-12,
        `Aspect ratio drifted at z=${zOffset}: ${proj.aspectRatio}`,
      );
    }
  }
});

test('Z-axis parallax and near-screen convergence error decomposition', () => {
  // Card 15mm closer to camera (zOffset = -15) at D = 500mm shrinks PD by 3% (-1.92 mm)
  const browClose = zParallaxEstimatedPdMm(64, 500, -15);
  assert.ok(Math.abs(browClose.errorMm - -1.92) < 1e-9);

  // Card 15mm farther at D = 350mm inflates PD by +2.743 mm
  const farCard = zParallaxEstimatedPdMm(64, 350, 15);
  assert.ok(Math.abs(farCard.errorMm - (64 * 15) / 350) < 1e-9);

  // Looking at screen 196 mm away (forced by 599px gate on 1080p) narrows 64 mm PD by ~-7.75 mm
  const closeConv = convergenceNarrowingMm(64, 196);
  assert.ok(Math.abs(closeConv.narrowingErrorMm - -7.7489) < 0.01);

  // Head yaw 5 deg with level card underestimates 64 mm by ~0.244 mm
  const yaw = yawForeshorteningErrorMm(64, 5, 0);
  assert.ok(Math.abs(yaw.errorMm - -0.2435) < 0.01);
});

test('pixel quantization band classification guards both too-small and too-close frames', () => {
  assert.equal(pixelQuantizationBudget(120, 1920).recommendedBand, 'reject');
  assert.equal(pixelQuantizationBudget(156, 1280).recommendedBand, 'moderate');
  assert.equal(pixelQuantizationBudget(213, 1920).recommendedBand, 'moderate');
  assert.equal(pixelQuantizationBudget(360, 1920).recommendedBand, 'good');
  assert.equal(pixelQuantizationBudget(900, 1920).recommendedBand, 'too-close');
});

test('Prentice Rule and ANSI Z80.1 horizontal prism cliff', () => {
  // -4.00 D with 2.0 mm total PD shift = 0.80 Δ (> 0.67 Δ ANSI limit)
  assert.ok(Math.abs(prenticePrismDiopters(2.0, -4.0) - 0.8) < 1e-12);

  const mild = ansiHorizontalPdTolerance(-1.5);
  assert.equal(mild.tier, 'wide');
  assert.equal(mild.maxTotalPdErrorMm, 2.5);

  const mid = ansiHorizontalPdTolerance(-3.0);
  assert.equal(mid.tier, 'moderate');
  assert.ok(Math.abs(mid.maxTotalPdErrorMm - 6.7 / 3) < 1e-9);

  const high = ansiHorizontalPdTolerance(-7.0);
  assert.equal(high.tier, 'tight');
  assert.ok(Math.abs(high.maxTotalPdErrorMm - 6.7 / 7) < 1e-9);
});

test('spherical sagitta includes 1.60 mid-index and guards hemisphere limit r >= R', () => {
  const p160 = sphericalLensProfile(-4.0, 25, 1.6);
  assert.ok(p160 !== null);
  assert.ok(Math.abs(p160.radiusOfCurvatureMm - 150) < 1e-12);
  assert.ok(Math.abs(p160.sagittaMm - 2.098005) < 1e-5);
  assert.ok(Math.abs(p160.edgeThicknessMm - 3.598005) < 1e-5);

  // At -10 D, n = 1.50 -> R = 50 mm; r = 50 mm reaches hemisphere limit -> null
  assert.equal(sphericalLensProfile(-10.0, 50, 1.5), null);
  assert.ok(sphericalLensProfile(-10.0, 50, 1.67) !== null);
});

test('half-mm monocular rounding preserves exact OD + OS === Total invariant', () => {
  for (let i = 0; i <= 50; i++) {
    for (let j = 0; j <= 50; j++) {
      const od = 29 + i * 0.04;
      const os = 33 + j * 0.04;
      const r = roundMonocularHalfMm(od, os);
      assert.equal(r.od + r.os, r.total);
      assert.equal(r.total, Math.round((od + os) * 2) / 2);
    }
  }
  // Tie favors OD deterministically
  assert.deepEqual(roundMonocularHalfMm(30.25, 34.25), { od: 30.5, os: 34, total: 64.5 });
});
