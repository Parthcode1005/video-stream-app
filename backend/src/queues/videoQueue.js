const config = require('../config/env');

const useInlineProcessing = () =>
  process.env.NODE_ENV === 'test' || process.env.USE_INLINE_PROCESSING === '1';

let queue;

const getQueue = () => {
  if (useInlineProcessing()) return null;
  if (queue) return queue;
  try {
    // eslint-disable-next-line global-require
    const { Queue } = require('bullmq');
    // eslint-disable-next-line global-require
    const { createRedisConnection } = require('../config/redisClient');
    const connection = createRedisConnection();
    queue = new Queue('video-processing', { connection });
    return queue;
  } catch {
    return null;
  }
};

/**
 * Enqueue video processing; falls back to inline if test env or queue unavailable.
 */
const enqueueProcessVideo = async (videoId, userId) => {
  if (useInlineProcessing()) {
    const { processVideo } = require('../services/processing.service');
    processVideo(videoId, userId).catch((err) => console.error('Processing error:', err));
    return;
  }
  try {
    const q = getQueue();
    if (!q) throw new Error('no queue');
    await q.add(
      'process',
      { videoId: String(videoId), userId: String(userId) },
      { attempts: 3, backoff: { type: 'exponential', delay: 3000 }, removeOnComplete: 100 }
    );
  } catch (err) {
    console.warn('Queue enqueue failed, processing inline:', err.message);
    const { processVideo } = require('../services/processing.service');
    processVideo(videoId, userId).catch((e) => console.error('Processing error:', e));
  }
};

const enqueueRetryVideo = async (videoId, userId) => {
  if (useInlineProcessing()) {
    const { processVideo } = require('../services/processing.service');
    await processVideo(videoId, userId);
    return;
  }
  try {
    const q = getQueue();
    if (!q) throw new Error('no queue');
    await q.add(
      'process',
      { videoId: String(videoId), userId: String(userId) },
      { attempts: 3, backoff: { type: 'exponential', delay: 3000 }, removeOnComplete: 100 }
    );
  } catch (err) {
    console.warn('Queue retry failed, processing inline:', err.message);
    const { processVideo } = require('../services/processing.service');
    await processVideo(videoId, userId);
  }
};

module.exports = { enqueueProcessVideo, enqueueRetryVideo, getQueue };
