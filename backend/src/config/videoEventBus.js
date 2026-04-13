const { getRedis, createRedisConnection } = require('./redisClient');
const { getIO } = require('./socket');

const CHANNEL = 'video:streamapp:events';

const directEmit = (event) => {
  try {
    const io = getIO();
    if (event.type === 'progress') {
      io.to(`user:${event.userId}`).emit('video:processing-progress', {
        videoId: event.videoId,
        progress: Math.round(event.progress),
        stage: event.stage,
      });
    } else if (event.type === 'complete') {
      io.to(`user:${event.userId}`).emit('video:processing-complete', event.payload);
    } else if (event.type === 'error') {
      io.to(`user:${event.userId}`).emit('video:processing-error', event.payload);
    }
  } catch {
    /* no Socket.io (e.g. worker process) */
  }
};

const publishVideoEvent = async (event) => {
  if (process.env.NODE_ENV === 'test') {
    directEmit(event);
    return;
  }
  try {
    const redis = getRedis();
    if (redis.status !== 'ready') await redis.connect().catch(() => null);
    await redis.publish(CHANNEL, JSON.stringify(event));
  } catch {
    directEmit(event);
  }
};

let subscriberStarted = false;

const initVideoEventSubscriber = () => {
  if (process.env.NODE_ENV === 'test' || subscriberStarted) return;
  subscriberStarted = true;
  try {
    const sub = createRedisConnection();
    sub.on('message', (channel, message) => {
      if (channel !== CHANNEL) return;
      let event;
      try {
        event = JSON.parse(message);
      } catch {
        return;
      }
      directEmit(event);
    });
    sub.subscribe(CHANNEL).catch((err) => {
      console.warn('Redis subscribe failed (real-time from worker disabled):', err.message);
    });
  } catch (e) {
    console.warn('Video event subscriber not started:', e.message);
  }
};

module.exports = { publishVideoEvent, initVideoEventSubscriber, CHANNEL };
