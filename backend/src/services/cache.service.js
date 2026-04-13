const { getRedis } = require('../config/redisClient');

const metaKey = (id) => `video:meta:${id}`;

const isTest = () => process.env.NODE_ENV === 'test';

const getCachedVideoJson = async (id) => {
  if (isTest()) return null;
  try {
    const redis = getRedis();
    if (redis.status !== 'ready') await redis.connect().catch(() => null);
    const raw = await redis.get(metaKey(id));
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
};

const setCachedVideoJson = async (id, obj, ttlSec = 600) => {
  if (isTest()) return;
  try {
    const redis = getRedis();
    if (redis.status !== 'ready') await redis.connect().catch(() => null);
    await redis.set(metaKey(id), JSON.stringify(obj), 'EX', ttlSec);
  } catch {
    /* ignore cache failures */
  }
};

const invalidateVideoCache = async (id) => {
  if (isTest()) return;
  try {
    const redis = getRedis();
    if (redis.status !== 'ready') await redis.connect().catch(() => null);
    await redis.del(metaKey(id));
  } catch {
    /* ignore */
  }
};

module.exports = {
  getCachedVideoJson,
  setCachedVideoJson,
  invalidateVideoCache,
};
