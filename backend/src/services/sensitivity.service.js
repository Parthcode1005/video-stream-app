const fs = require('fs').promises;
const path = require('path');

/** Lazy TensorFlow + NSFW.js (first classify loads model from network unless cached). */
let tf;
let nsfwjs;
let loadModelPromise;
let tfReadyPromise;

const tryLoadTf = () => {
  if (tf) return;
  try {
    // eslint-disable-next-line global-require
    tf = require('@tensorflow/tfjs');
  } catch (e) {
    throw new Error('TensorFlow.js failed to load. ' + e.message);
  }
  // eslint-disable-next-line global-require
  nsfwjs = require('nsfwjs');
};

const ensureTfReady = async () => {
  tryLoadTf();
  if (!tfReadyPromise) {
    tfReadyPromise = (async () => {
      await tf.setBackend('cpu');
      await tf.ready();
    })();
  }
  await tfReadyPromise;
};

/**
 * Decode JPEG/PNG bytes to an HWC RGB tensor (replaces tfjs-node decodeImage for portable installs).
 * @param {Uint8Array} uint8
 */
const decodeImageBuffer = (uint8) => {
  if (uint8.length >= 2 && uint8[0] === 0xff && uint8[1] === 0xd8) {
    return tf.decodeJpeg(uint8, 3);
  }
  if (
    uint8.length >= 8 &&
    uint8[0] === 0x89 &&
    uint8[1] === 0x50 &&
    uint8[2] === 0x4e &&
    uint8[3] === 0x47
  ) {
    return tf.decodePng(uint8, 3);
  }
  throw new Error('Unsupported image format (expected JPEG or PNG)');
};

const getModel = async () => {
  await ensureTfReady();
  if (!loadModelPromise) {
    loadModelPromise = nsfwjs.load();
  }
  return loadModelPromise;
};

/** NSFW frame thresholds (same spirit as previous defaults). */
const DEFAULT_NSFW_MAX = 0.6;
const DEFAULT_NSFW_AVG = 0.4;

/** Rage-bait / sensational content (metadata + “shouting” thumbnail colours). */
const RAGE_META_STRONG = 0.72;
const RAGE_FRAME_MAX = 0.62;
const RAGE_COMBO_META = 0.42;
const RAGE_COMBO_FRAME_AVG = 0.38;

const RAGE_TITLE_PATTERNS = [
  /\b(you won'?t believe|doctors hate|one weird trick|gone wrong|destroyed|exposed|must watch|watch till|watched till|number \d+ will|too far|lost it|insane|unbelievable)\b/i,
  /\b(rage|angry|furious|worst|terrible|nightmare|worst mistake)\b/i,
  /\b(they don'?t want you|what happens next|i can'?t believe)\b/i,
  /\b(shocking|disturbing|graphic|warning:)\b/i,
  /[!?]{4,}/,
  /\b(no way|what the|wtf|omg)\b.*\b(reaction|respond)\b/i,
];

/**
 * Title / description signals common in rage-bait and clickbait (0–1).
 */
const scoreRageBaitMetadata = (title = '', description = '') => {
  const text = `${title}\n${description}`.trim();
  if (!text) return 0;

  let score = 0;
  for (const re of RAGE_TITLE_PATTERNS) {
    if (re.test(text)) score += 0.22;
  }

  const letters = text.replace(/[^a-zA-Z]/g, '');
  if (letters.length > 8) {
    const upper = (text.match(/[A-Z]/g) || []).length;
    const capsRatio = upper / letters.length;
    if (capsRatio > 0.45) score += 0.28;
    else if (capsRatio > 0.28) score += 0.14;
  }

  const words = text.split(/\s+/).filter(Boolean).length;
  if (words > 0) {
    const exc = (text.match(/!/g) || []).length;
    if (exc / words > 0.35) score += 0.18;
  }

  return Math.min(1, score);
};

/**
 * “Shouting” thumbnail palette: high saturation + warm / red-heavy frames (0–1).
 */
const scoreRageBaitFrameVisual = (imageTensor) => {
  let small;
  try {
    small = tf.image.resizeBilinear(imageTensor, [72, 72]);
    const d = small.dataSync();
    const n = (d.length / 3) | 0;
    if (n === 0) return 0;
    let sumS = 0;
    let sumR = 0;
    let sumY = 0;
    for (let i = 0; i < d.length; i += 3) {
      const r = d[i] / 255;
      const g = d[i + 1] / 255;
      const b = d[i + 2] / 255;
      const mx = Math.max(r, g, b);
      const mn = Math.min(r, g, b);
      const sat = mx < 1e-6 ? 0 : (mx - mn) / mx;
      sumS += sat;
      sumR += r;
      sumY += 0.299 * r + 0.587 * g + 0.114 * b;
    }
    const meanS = sumS / n;
    const meanR = sumR / n;
    const meanY = sumY / n;
    const punchy = meanS * 0.42 + meanR * 0.28 + (meanY > 0.55 ? 0.18 : 0);
    return Math.min(1, Math.max(0, (punchy - 0.28) / 0.62));
  } finally {
    if (small) small.dispose();
  }
};

/**
 * Classify one frame with NSFW.js + a supplemental rage-bait visual score.
 * @returns {Promise<{ neutral, drawing, sexy, porn, hentai, rageBait: number }>}
 */
const classifyImage = async (imagePath) => {
  const model = await getModel();

  const buf = await fs.readFile(imagePath);
  let imageTensor = decodeImageBuffer(new Uint8Array(buf));
  if (imageTensor.shape.length === 4) {
    const squeezed = imageTensor.squeeze([0]);
    imageTensor.dispose();
    imageTensor = squeezed;
  }

  let rageBaitVisual = 0;
  let predictions;
  try {
    try {
      rageBaitVisual = scoreRageBaitFrameVisual(imageTensor);
    } catch {
      rageBaitVisual = 0;
    }
    predictions = await model.classify(imageTensor);
  } finally {
    imageTensor.dispose();
  }

  const scores = {
    neutral: 0,
    drawing: 0,
    sexy: 0,
    porn: 0,
    hentai: 0,
    rageBait: rageBaitVisual,
  };

  for (const p of predictions || []) {
    const key = String(p.className || '').toLowerCase();
    if (key !== 'ragebait' && Object.prototype.hasOwnProperty.call(scores, key)) {
      scores[key] = typeof p.probability === 'number' ? p.probability : 0;
    }
  }

  scores.rageBait = Math.min(1, Math.max(scores.rageBait, rageBaitVisual));
  return scores;
};

/**
 * Aggregate NSFW.js frame scores + optional title/description rage-bait signals.
 * @param {{ timestamp: number, scores: object }[]} frameResults
 * @param {{ title?: string, description?: string, nsfwMax?: number, nsfwAvg?: number }} [opts]
 */
const aggregateScores = (frameResults, opts = {}) => {
  const nsfwMaxT = opts.nsfwMax ?? DEFAULT_NSFW_MAX;
  const nsfwAvgT = opts.nsfwAvg ?? DEFAULT_NSFW_AVG;
  const title = opts.title ?? '';
  const description = opts.description ?? '';

  if (frameResults.length === 0) {
    const metaOnly = scoreRageBaitMetadata(title, description);
    if (metaOnly >= RAGE_META_STRONG) {
      return { classification: 'flagged', score: parseFloat(metaOnly.toFixed(4)), reasons: { rageMeta: metaOnly } };
    }
    return { classification: 'safe', score: 0, reasons: {} };
  }

  const unsafeCategories = ['porn', 'sexy', 'hentai'];

  let maxUnsafe = 0;
  let totalUnsafe = 0;
  let maxRageFrame = 0;
  let totalRageFrame = 0;

  frameResults.forEach((frame) => {
    const frameUnsafe = unsafeCategories.reduce((sum, cat) => sum + (frame.scores[cat] || 0), 0);
    maxUnsafe = Math.max(maxUnsafe, frameUnsafe);
    totalUnsafe += frameUnsafe;
    const r = frame.scores.rageBait ?? 0;
    maxRageFrame = Math.max(maxRageFrame, r);
    totalRageFrame += r;
  });

  const avgUnsafe = totalUnsafe / frameResults.length;
  const avgRageFrame = totalRageFrame / frameResults.length;
  const nsfwFlag = maxUnsafe > nsfwMaxT || avgUnsafe > nsfwAvgT;

  const rageMeta = scoreRageBaitMetadata(title, description);
  const rageFromFrames =
    maxRageFrame >= RAGE_FRAME_MAX ||
    (rageMeta >= RAGE_COMBO_META && avgRageFrame >= RAGE_COMBO_FRAME_AVG) ||
    (rageMeta >= 0.55 && maxRageFrame >= 0.48);

  const rageFlag = rageMeta >= RAGE_META_STRONG || rageFromFrames;

  const nsfwScore = Math.max(maxUnsafe, avgUnsafe);
  const rageScore = Math.max(rageMeta, maxRageFrame * 0.75 + avgRageFrame * 0.25);
  const combinedScore = Math.max(nsfwScore, rageScore);

  const classification = nsfwFlag || rageFlag ? 'flagged' : 'safe';

  return {
    classification,
    score: parseFloat(combinedScore.toFixed(4)),
    reasons: {
      nsfwMax: maxUnsafe,
      nsfwAvg: avgUnsafe,
      rageMeta,
      rageFrameMax: maxRageFrame,
      rageFrameAvg: avgRageFrame,
      thresholdsUsed: { nsfwMax: nsfwMaxT, nsfwAvg: nsfwAvgT },
    },
  };
};

module.exports = {
  classifyImage,
  aggregateScores,
  scoreRageBaitMetadata,
};
