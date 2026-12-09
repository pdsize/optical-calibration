import assert from 'node:assert/strict';
import test from 'node:test';
import {
  calculateMinimumBlankSize,
  prenticeMatrixTabo,
  transposeSpectacleRx,
  progressiveVerticalMargin,
} from '../src/index.ts';

test('MBS supports outward and monocular decentration and rejects impossible ED', () => {
  const outward = calculateMinimumBlankSize({ lensWidthA: 48, bridgeDbl: 16, effectiveDiameterEd: 55, binocularPd: 70 });
  assert.equal(outward.decentrationOdMm, -3);
  assert.equal(outward.limitingMbsMm, 63);
  assert.equal(outward.exampleStockBlankMm, 65);

  const mono = calculateMinimumBlankSize({ lensWidthA: 48, bridgeDbl: 16, effectiveDiameterEd: 55, monocularOd: 30, monocularOs: 35 });
  assert.equal(mono.mbsOdMm, 61);
  assert.equal(mono.mbsOsMm, 63);
  assert.equal(mono.limitingEye, 'OS');

  assert.throws(() => calculateMinimumBlankSize({ lensWidthA: 52, bridgeDbl: 18, effectiveDiameterEd: 50, binocularPd: 64 }));
  assert.throws(() => calculateMinimumBlankSize({ lensWidthA: 30, bridgeDbl: 18, lensHeightB: 40, effectiveDiameterEd: 50.4, binocularPd: 60 }));
});

test('2x2 TABO Prentice matrix captures oblique cylinder cross-prism', () => {
  const r45 = prenticeMatrixTabo({ sphereD: 1, cylinderD: -2, axisDeg: 45, eye: 'OD', vxMm: 5 });
  assert.equal(r45.horizMag, 0);
  assert.equal(r45.vertMag, 0.5);
  assert.equal(r45.vertBase, 'BU');

  const r135 = prenticeMatrixTabo({ sphereD: 1, cylinderD: -2, axisDeg: 135, eye: 'OD', vxMm: 5 });
  assert.equal(r135.vertMag, 0.5);
  assert.equal(r135.vertBase, 'BD');
});

test('Exact quarter-diopter transposition wraps axis 90/180 and preserves high sums', () => {
  const t = transposeSpectacleRx(-3.5, 1.25, 90);
  assert.deepEqual(t, { sphereD: -2.25, cylinderD: -1.25, axisDeg: 180, sphericalEquivalentD: -2.875 });

  const hi = transposeSpectacleRx(18, 3, 120);
  assert.deepEqual(hi, { sphereD: 21, cylinderD: -3, axisDeg: 30, sphericalEquivalentD: 19.5 });

  assert.throws(() => transposeSpectacleRx(30, 10, 90));
});

test('Progressive vertical margin rejects FH > B and computes headroom', () => {
  const m = progressiveVerticalMargin(40, 22, 18);
  assert.deepEqual(m, { fhMarginMm: 4, meetsStatedMinimum: true, boxingHeadroomMm: 18 });
  assert.throws(() => progressiveVerticalMargin(30, 32, 18));
});
