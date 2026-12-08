import {
  COMMON_CAMERA_PROFILES,
  projectedCardWidthPx,
  requiredDistanceMmForCardPx,
  convergenceNarrowingMm,
  zParallaxEstimatedPdMm,
  ansiHorizontalPdTolerance,
} from '../src/index.ts';

console.log('=== 1. Pinhole Card Width at 55 cm vs. Naive 599 px Gate ===');
for (const cam of COMMON_CAMERA_PROFILES) {
  const w55 = projectedCardWidthPx(550, cam.imageWidthPx, cam.horizontalFovDeg);
  const d599 = requiredDistanceMmForCardPx(599, cam.imageWidthPx, cam.horizontalFovDeg);
  const conv599 = convergenceNarrowingMm(64, d599);
  const z8At599 = zParallaxEstimatedPdMm(64, d599, 8);
  console.log(
    `${cam.label.padEnd(38)} | @55cm: ${w55.toFixed(1).padStart(5)} px | D(599px): ${(d599 / 10).toFixed(1).padStart(4)} cm | Conv bias: ${conv599.narrowingErrorMm.toFixed(2).padStart(6)} mm | +8mm Z err: +${z8At599.errorMm.toFixed(2)} mm`,
  );
}

console.log('\n=== 2. ANSI Z80.1 Horizontal PD Tolerance Cliff (Prentice Rule, <= 0.67 delta / +/-2.5 mm cap) ===');
for (const sph of [-1.0, -2.0, -3.0, -4.0, -6.0, -8.0, -10.0]) {
  const t = ansiHorizontalPdTolerance(sph);
  console.log(
    `SPH ${sph.toFixed(2).padStart(6)} D | Induced prism per 1 mm PD shift: ${t.prismPerMmTotalPd.toFixed(2)} delta | Max total PD error: +/-${t.maxTotalPdErrorMm.toFixed(2)} mm | Tier: ${t.tier}`,
  );
}
