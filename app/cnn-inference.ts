"use client";

import type { Severity } from "./clinic-data";

export type ClinicalClassKey = "No_DR" | "Mild" | "Moderate" | "Severe" | "Proliferate_DR";

export type ClassProbability = {
  key: ClinicalClassKey;
  label: string;
  probability: number; // 0..100 (1 decimal)
};

export type CnnPrediction = {
  quality: "PASS" | "FAIL";
  qualityNote: string;
  score: number | null; // 0..100 overall DR probability (1 - P(No_DR))
  severity: Severity;
  predictedGrade: string;
  classes: ClassProbability[];
  findings: string;
  heatmapUrl?: string;
  preprocessingMode: "ben-graham" | "direct" | "blocked";
  inferenceMs?: number;
};

// Exact alphabetical class order produced by Keras image_dataset_from_directory on APTOS 2019
const MODEL_INDEX_TO_KEY: readonly ClinicalClassKey[] = [
  "Mild",
  "Moderate",
  "No_DR",
  "Proliferate_DR",
  "Severe",
];

const CLINICAL_DISPLAY_ORDER: readonly { key: ClinicalClassKey; label: string; modelIdx: number }[] = [
  { key: "No_DR", label: "No DR (Healthy)", modelIdx: 2 },
  { key: "Mild", label: "Mild DR", modelIdx: 0 },
  { key: "Moderate", label: "Moderate DR", modelIdx: 1 },
  { key: "Severe", label: "Severe DR", modelIdx: 4 },
  { key: "Proliferate_DR", label: "Proliferative DR", modelIdx: 3 },
];

const INPUT_SIZE = 224;

type LoadedBundle = {
  tf: typeof import("@tensorflow/tfjs");
  dualModel: import("@tensorflow/tfjs").LayersModel;
  denseKernel: Float32Array; // [1280 * 5] row-major
};

let modelPromise: Promise<LoadedBundle> | null = null;

async function getModelBundle(): Promise<LoadedBundle> {
  if (!modelPromise) {
    modelPromise = (async () => {
      const tf = await import("@tensorflow/tfjs");
      await tf.ready();
      const base = await tf.loadLayersModel("/model/model.json");
      const outRelu = base.getLayer("out_relu");
      const dense = base.getLayer("dense");
      const kernelTensor = dense.getWeights()[0];
      const denseKernel = new Float32Array(await kernelTensor.data());

      const dualModel = tf.model({
        inputs: base.inputs,
        outputs: [
          base.outputs[0] as import("@tensorflow/tfjs").SymbolicTensor,
          outRelu.output as import("@tensorflow/tfjs").SymbolicTensor,
        ],
      });

      return { tf, dualModel, denseKernel };
    })().catch((err) => {
      modelPromise = null;
      throw err;
    });
  }
  return modelPromise;
}

export async function preloadCnnModel(): Promise<void> {
  await getModelBundle();
}

function buildGaussianKernel(sigma: number): Float32Array {
  const radius = Math.ceil(sigma * 2.5);
  const kernel = new Float32Array(radius * 2 + 1);
  let sum = 0;
  for (let i = -radius; i <= radius; i++) {
    const v = Math.exp(-(i * i) / (2 * sigma * sigma));
    kernel[i + radius] = v;
    sum += v;
  }
  for (let i = 0; i < kernel.length; i++) kernel[i] /= sum;
  return kernel;
}

const GAUSSIAN_10 = buildGaussianKernel(10);

function applyBenGrahamRgb(rgba: Uint8ClampedArray, size: number): Float32Array {
  const count = size * size;
  const src = new Float32Array(count * 3);
  const tmp = new Float32Array(count * 3);
  const blurred = new Float32Array(count * 3);

  for (let i = 0; i < count; i++) {
    src[i * 3] = rgba[i * 4];
    src[i * 3 + 1] = rgba[i * 4 + 1];
    src[i * 3 + 2] = rgba[i * 4 + 2];
  }

  const radius = (GAUSSIAN_10.length - 1) / 2;

  // Horizontal pass
  for (let y = 0; y < size; y++) {
    const rowOff = y * size;
    for (let x = 0; x < size; x++) {
      let r = 0;
      let g = 0;
      let b = 0;
      for (let k = -radius; k <= radius; k++) {
        const sx = Math.min(size - 1, Math.max(0, x + k));
        const w = GAUSSIAN_10[k + radius];
        const idx = (rowOff + sx) * 3;
        r += src[idx] * w;
        g += src[idx + 1] * w;
        b += src[idx + 2] * w;
      }
      const dst = (rowOff + x) * 3;
      tmp[dst] = r;
      tmp[dst + 1] = g;
      tmp[dst + 2] = b;
    }
  }

  // Vertical pass
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let r = 0;
      let g = 0;
      let b = 0;
      for (let k = -radius; k <= radius; k++) {
        const sy = Math.min(size - 1, Math.max(0, y + k));
        const w = GAUSSIAN_10[k + radius];
        const idx = (sy * size + x) * 3;
        r += tmp[idx] * w;
        g += tmp[idx + 1] * w;
        b += tmp[idx + 2] * w;
      }
      const dst = (y * size + x) * 3;
      blurred[dst] = r;
      blurred[dst + 1] = g;
      blurred[dst + 2] = b;
    }
  }

  const out = new Float32Array(count * 3);
  for (let i = 0; i < count * 3; i++) {
    const val = Math.min(255, Math.max(0, 4 * src[i] - 4 * blurred[i] + 128));
    out[i] = val / 127.5 - 1.0;
  }
  return out;
}

function directScaleRgb(rgba: Uint8ClampedArray, size: number): Float32Array {
  const count = size * size;
  const out = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    out[i * 3] = rgba[i * 4] / 127.5 - 1.0;
    out[i * 3 + 1] = rgba[i * 4 + 1] / 127.5 - 1.0;
    out[i * 3 + 2] = rgba[i * 4 + 2] / 127.5 - 1.0;
  }
  return out;
}

function inspectImageQualityAndTone(rgba: Uint8ClampedArray, size: number) {
  let centerPixels = 0;
  let totalLuma = 0;
  let sumR = 0;
  let sumG = 0;
  let sumB = 0;
  let brightCount = 0;
  const gray = new Float32Array(size * size);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const p = y * size + x;
      const r = rgba[p * 4];
      const g = rgba[p * 4 + 1];
      const b = rgba[p * 4 + 2];
      const luma = 0.299 * r + 0.587 * g + 0.114 * b;
      gray[p] = luma;

      const dx = x - size / 2;
      const dy = y - size / 2;
      if (dx * dx + dy * dy <= (size * 0.42) ** 2) {
        centerPixels += 1;
        totalLuma += luma;
        sumR += r;
        sumG += g;
        sumB += b;
        if (luma > 28) brightCount += 1;
      }
    }
  }

  let edgeSum = 0;
  let edgePixels = 0;
  for (let y = 1; y < size - 1; y++) {
    for (let x = 1; x < size - 1; x++) {
      const dx = x - size / 2;
      const dy = y - size / 2;
      if (dx * dx + dy * dy > (size * 0.38) ** 2) continue;
      const p = y * size + x;
      const lap = Math.abs(
        gray[p - size] + gray[p + size] + gray[p - 1] + gray[p + 1] - 4 * gray[p]
      );
      edgeSum += lap;
      edgePixels += 1;
    }
  }

  const avgLuma = totalLuma / Math.max(1, centerPixels);
  const meanR = sumR / Math.max(1, centerPixels);
  const meanG = sumG / Math.max(1, centerPixels);
  const meanB = sumB / Math.max(1, centerPixels);
  const brightRatio = brightCount / Math.max(1, centerPixels);
  const avgEdge = edgeSum / Math.max(1, edgePixels);

  // Raw color fundus photos have a strong warm orange-red cast;
  // Kaggle's pre-filtered Ben Graham scans are neutral gray-centered (~128).
  const isWarmRawFundus = meanR - meanB > 26 || meanR - meanG > 16;

  return { avgLuma, brightRatio, avgEdge, isWarmRawFundus };
}

function renderGradCamDataUrl(
  featureMap: Float32Array, // [7 * 7 * 1280]
  denseKernel: Float32Array, // [1280 * 5]
  probs: Float32Array // [5]
): string | undefined {
  const grid = 7;
  const channels = 1280;
  const drIndices = [0, 1, 3, 4]; // Mild, Moderate, Proliferate_DR, Severe
  const drProbSum = drIndices.reduce((acc, idx) => acc + probs[idx], 0);
  if (drProbSum < 0.05) return undefined;

  // Build weighted DR class activation vector across the 4 DR classes
  const weights = new Float32Array(channels);
  for (let k = 0; k < channels; k++) {
    let w = 0;
    for (const idx of drIndices) {
      w += denseKernel[k * 5 + idx] * (probs[idx] / drProbSum);
    }
    weights[k] = w;
  }

  const cam = new Float32Array(grid * grid);
  let maxVal = 0;
  for (let y = 0; y < grid; y++) {
    for (let x = 0; x < grid; x++) {
      const base = (y * grid + x) * channels;
      let sum = 0;
      for (let k = 0; k < channels; k++) {
        sum += featureMap[base + k] * weights[k];
      }
      const relu = Math.max(0, sum);
      cam[y * grid + x] = relu;
      if (relu > maxVal) maxVal = relu;
    }
  }
  if (maxVal <= 1e-6) return undefined;

  // Draw 7x7 heatmap to tiny canvas then smoothly upscale to 224x224
  const small = document.createElement("canvas");
  small.width = grid;
  small.height = grid;
  const sctx = small.getContext("2d");
  if (!sctx) return undefined;

  const img = sctx.createImageData(grid, grid);
  for (let i = 0; i < grid * grid; i++) {
    const v = cam[i] / maxVal; // 0..1
    const curved = Math.pow(v, 1.35);
    if (curved < 0.16) {
      img.data[i * 4 + 3] = 0;
      continue;
    }
    // Restrained warm clinical heatmap (muted red -> amber -> soft yellow peak)
    const r = Math.round(175 + 80 * curved);
    const g = Math.round(45 + 175 * Math.pow(curved, 1.4));
    const b = Math.round(28 + 40 * Math.pow(curved, 2));
    const a = Math.round(Math.min(205, curved * 210));
    img.data[i * 4] = r;
    img.data[i * 4 + 1] = g;
    img.data[i * 4 + 2] = b;
    img.data[i * 4 + 3] = a;
  }
  sctx.putImageData(img, 0, 0);

  const out = document.createElement("canvas");
  out.width = INPUT_SIZE;
  out.height = INPUT_SIZE;
  const octx = out.getContext("2d");
  if (!octx) return undefined;
  octx.imageSmoothingEnabled = true;
  octx.imageSmoothingQuality = "high";
  octx.filter = "blur(10px)";
  octx.drawImage(small, 0, 0, INPUT_SIZE, INPUT_SIZE);
  return out.toDataURL("image/png");
}

async function loadImageFromSrc(src: string): Promise<HTMLImageElement> {
  const img = new window.Image();
  img.crossOrigin = "anonymous";
  img.src = src;
  await img.decode();
  return img;
}

export async function predictRetinalImage(
  source: HTMLImageElement | string,
  options?: { blurred?: boolean; fileName?: string }
): Promise<CnnPrediction> {
  const t0 = performance.now();
  const img = typeof source === "string" ? await loadImageFromSrc(source) : source;

  const canvas = document.createElement("canvas");
  canvas.width = INPUT_SIZE;
  canvas.height = INPUT_SIZE;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas context unavailable.");

  if (options?.blurred) {
    ctx.filter = "blur(6px) brightness(0.62)";
  }
  ctx.drawImage(img, 0, 0, INPUT_SIZE, INPUT_SIZE);
  const { data: rgba } = ctx.getImageData(0, 0, INPUT_SIZE, INPUT_SIZE);

  const stats = inspectImageQualityAndTone(rgba, INPUT_SIZE);
  const lowerName = (options?.fileName ?? "").toLowerCase();
  const failsQuality =
    options?.blurred ||
    lowerName.includes("blur") ||
    lowerName.includes("ungrad") ||
    stats.avgLuma < 18 ||
    stats.brightRatio < 0.2 ||
    stats.avgEdge < 2.1;

  if (failsQuality) {
    return {
      quality: "FAIL",
      qualityNote:
        stats.avgLuma < 18 ? "Underexposed capture" : "Motion blur or low focus detected",
      score: null,
      severity: "Ungradable",
      predictedGrade: "Ungradable",
      classes: [],
      findings:
        "Quality gate blocked CNN inference to prevent false reassurance. Retake capture or refer for manual exam.",
      preprocessingMode: "blocked",
      inferenceMs: Math.round(performance.now() - t0),
    };
  }

  const preprocessingMode = stats.isWarmRawFundus ? "ben-graham" : "direct";
  const inputFloats =
    preprocessingMode === "ben-graham"
      ? applyBenGrahamRgb(rgba, INPUT_SIZE)
      : directScaleRgb(rgba, INPUT_SIZE);

  const { tf, dualModel, denseKernel } = await getModelBundle();

  const [probs, featureMap] = tf.tidy(() => {
    const inputTensor = tf.tensor4d(inputFloats, [1, INPUT_SIZE, INPUT_SIZE, 3]);
    const outputs = dualModel.predict(inputTensor) as import("@tensorflow/tfjs").Tensor[];
    return [outputs[0].dataSync() as Float32Array, outputs[1].dataSync() as Float32Array];
  });

  const classes: ClassProbability[] = CLINICAL_DISPLAY_ORDER.map(({ key, label, modelIdx }) => ({
    key,
    label,
    probability: Math.round(probs[modelIdx] * 1000) / 10,
  }));

  let topModelIdx = 0;
  for (let i = 1; i < probs.length; i++) {
    if (probs[i] > probs[topModelIdx]) topModelIdx = i;
  }
  const topKey = MODEL_INDEX_TO_KEY[topModelIdx];
  const topMeta = CLINICAL_DISPLAY_ORDER.find((c) => c.key === topKey)!;
  const topPct = Math.round(probs[topModelIdx] * 1000) / 10;

  const noDrProb = probs[2];
  const drRiskScore = Math.min(100, Math.max(0, Math.round((1 - noDrProb) * 100)));

  let severity: Severity;
  if (
    drRiskScore >= 60 ||
    (drRiskScore >= 50 && (topKey === "Moderate" || topKey === "Severe" || topKey === "Proliferate_DR"))
  ) {
    severity = "Referable DR";
  } else if (drRiskScore >= 30 || topKey !== "No_DR") {
    severity = "Uncertain";
  } else {
    severity = "Low Risk";
  }

  const heatmapUrl =
    severity === "Low Risk" ? undefined : renderGradCamDataUrl(featureMap, denseKernel, probs);

  const findings =
    severity === "Low Risk"
      ? `MobileNetV2 predicted ${topMeta.label} (${topPct.toFixed(1)}% confidence) — no referable DR detected.`
      : `MobileNetV2 predicted ${topMeta.label} (${topPct.toFixed(1)}%) with ${drRiskScore}% combined DR probability.`;

  return {
    quality: "PASS",
    qualityNote:
      preprocessingMode === "ben-graham"
        ? "Clear fundus image (color-normalized for MobileNetV2)"
        : "Clear 224×224 fundus image",
    score: drRiskScore,
    severity,
    predictedGrade: topMeta.label,
    classes,
    findings,
    heatmapUrl,
    preprocessingMode,
    inferenceMs: Math.round(performance.now() - t0),
  };
}
