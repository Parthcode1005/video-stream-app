const Redis = require('ioredis');
const config = require('./env');

let shared = null;

/** BullMQ requires maxRetriesPerRequest: null */
const createRedisConnection = () =>
  new Redis(config.redisUrl, {
    maxRetriesPerRequest: null,
    enableReadyCheck: false,
    lazyConnect: true,
  });

const getRedis = () => {
  if (!shared) {
    shared = createRedisConnection();
  }
  return shared;
};

module.exports = { getRedis, createRedisConnection };
