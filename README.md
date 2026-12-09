# `@pdsize/optical-calibration`

Zero-dependency analytical optics primitives for browser-based pupillary distance (PD) measurement, pinhole card-width budgeting, Z-axis depth parallax proofs, near-target convergence bias modeling, and ANSI Z80.1 / Prentice's Rule horizontal prism tolerances.

Extracted from the browser-local calibration engine behind **[PDSize (`pdsize.com`)](https://pdsize.com/)** (see [Methodology & Reference Sources](https://pdsize.com/methodology/)).

---

## Why This Package Exists (3 Counter-Intuitive Failure Modes in Browser PD Tools)

While building a 100% client-side MediaPipe WebAssembly PD tool (`pdsize.com`), pure analytical optics surfaced three traps that break naive webcam card-calibration implementations:

### 1. The "599 px Card Gate" Paradox
If you budget worst-case pixel quantization across 4 endpoints (±1 px per edge/pupil) and require pixel error `<= 0.50 mm` for a 64 mm PD, first-order error propagation gives a minimum card width of **599 px**.

On real hardware at the standard **55 cm** viewing distance, an ISO/IEC 7810 ID-1 card (`85.60 × 53.98 mm`) never comes close to 599 px:

| Camera Profile | Card Width @ 55 cm | Distance Forced by `599 px` Gate | Convergence Bias (if looking at screen) | `+8 mm` Z-Offset Error at Forced Distance |
|---|---:|---:|---:|---:|
| 720p Laptop (65° HFOV) | `156.3 px` | **`14.4 cm`** | **`-10.13 mm`** | **`+3.57 mm`** |
| 1080p Webcam (70° HFOV) | `213.4 px` | **`19.6 cm`** | **`-7.75 mm`** | **`+2.61 mm`** |
| 1080p Wide Webcam (78° HFOV) | `184.5 px` | **`16.9 cm`** | **`-8.80 mm`** | **`+3.02 mm`** |
| 12MP Phone Portrait (54° HFOV) | `461.8 px` | `42.4 cm` | `-3.83 mm` | `+1.21 mm` |

Enforcing a 599 px gate forces webcam users to press their face within 14–20 cm of the lens, trading a `0.5 mm` quantization gain for an **`8–10 mm` near-convergence collapse** plus `2.6–3.6 mm` of depth parallax amplification. Lowering the hard floor to `140 px` with tiered guidance and a **too-close guard** (`cardWidthPx / imageWidthPx > 0.45`) keeps users safely in the 50–60 cm zone.

### 2. Why Card Aspect Ratio (`1.5858`) Cannot Detect Forehead Z-Axis Parallax
A common misconception in CV calibration is that checking a bank card's projected aspect ratio (`85.60 / 53.98 ≈ 1.5858`) detects whether the card is held in front of the corneal plane (e.g., resting on a protruding brow ridge `Δ = -15 mm`).

Under a pinhole camera, a flat card held parallel to the sensor at depth $D + \Delta$ scales **both** width and height by the exact same factor $f / (D + \Delta)$:

$$\frac{w_{\text{px}}}{h_{\text{px}}} = \frac{f \cdot 85.60 / (D + \Delta)}{f \cdot 53.98 / (D + \Delta)} = \frac{85.60}{53.98} \equiv 1.5857725\dots$$

2D aspect-ratio and opposite-edge checks detect **card tilt / foreshortening**, never axial depth separation $\Delta$. Mitigating Z-parallax requires increasing viewing distance $D$ (since relative error is $\Delta / D$) and holding the card coplanar with the pupil plane (e.g., under the nose rather than pressed onto forehead skin).

### 3. Prentice's Rule Prism Sensitivity vs. ANSI Z80.1 Mounted-Pair Tolerances
A `2.0 mm` total PD error does not affect all prescriptions equally. By Prentice's Rule ($\Delta = \frac{c_{\text{mm}} \cdot |F|}{10}$), the table below shows induced horizontal prism per `1 mm` symmetric total PD shift alongside the offset reaching a `0.67 Δ` single-vision prism benchmark (capped at `±2.50 mm` for illustration). Note that mounted-pair ANSI Z80.1-2020 §6 (superseded by ANSI Z80.1-2025) applies `<= 0.67 Δ` through `±2.75 D` and `<= ±2.5 mm` from specified distance PD above `±2.75 D` for single vision (`<= 1.0 mm` from monocular PD above `±3.375 D` for progressives). For oblique astigmatism, use `prenticeMatrixTabo()` in `dispensing-geometry.ts` to compute exact 2x2 horizontal and cross-vertical prism components.

| Sphere Power `|SPH|` | Induced Horizontal Prism per `1 mm` Total PD Shift | Max Allowable Total PD Error (`<= 0.67 Δ`) | Risk Tier |
|---:|---:|---:|---|
| `1.00 D` | `0.10 Δ` | `±2.50 mm` | `wide` |
| `2.00 D` | `0.20 Δ` | `±2.50 mm` | `wide` |
| `3.00 D` | `0.30 Δ` | `±2.23 mm` | `moderate` |
| `4.00 D` | `0.40 Δ` | `±1.68 mm` | `tight` |
| `6.00 D` | `0.60 Δ` | `±1.12 mm` | `tight` |
| `8.00 D` | `0.80 Δ` | `±0.84 mm` | `tight` |
| `10.00 D` | `1.00 Δ` | `±0.67 mm` | `tight` |

---

## Quick Start (Zero Dependencies, Node 22.6+)

```bash
npm test
npm run bench
```

Open `index.html` locally — or try the [live browser simulator](https://pdsize.github.io/optical-calibration/) — for the interactive zero-dependency error-budget explorer.

## API Overview

- **`pinhole.ts`**: `focalLengthPx`, `projectedCardWidthPx`, `requiredDistanceMmForCardPx`, `pixelQuantizationBudget`, `COMMON_CAMERA_PROFILES`
- **`parallax-and-convergence.ts`**: `projectParallelCardAtDepth`, `zParallaxEstimatedPdMm`, `convergenceNarrowingMm`, `yawForeshorteningErrorMm`
- **`ansi-z80-prentice.ts`**: `prenticePrismDiopters`, `ansiHorizontalPdTolerance`, `sphericalLensProfile`, `roundMonocularHalfMm`, `COMMON_LENS_MATERIALS`
- **`dispensing-geometry.ts`**: `calculateMinimumBlankSize` (inward/outward & monocular OD/OS MBS), `prenticeMatrixTabo` (exact 2x2 TABO power matrix with oblique cylinder cross-prism), `transposeSpectacleRx` (integer quarter-diopter `+CYL <-> -CYL`), `progressiveVerticalMargin` (`FH - minFH` & `B - FH` headroom)

## Scope Note

All functions in this package implement deterministic analytical optical geometry and published ophthalmic standards (`ISO/IEC 7810:2019`, `ANSI Z80.1`, `Edmund Optics` spherical sagitta). They are non-medical engineering utilities and do not replace clinical optometry or lab dispensing.

## License

MIT — see [LICENSE](./LICENSE).
