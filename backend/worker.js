require('dotenv').config({ path: require('path').join(__dirname, '.env') });

const { Worker } = require('bullmq');
const { createRedisConnection } = require('./src/config/redisClient');
const connectDB = require('./src/config/db');
const { processVideo } = require('./src/services/processing.service');
const { ensureUploadDirs } = require('./src/utils/ensureDirs');

const connection = createRedisConnection();

const start = async () => {
  await connectDB();
  ensureUploadDirs();
  // eslint-disable-next-line no-console
  console.log('Video worker started');

  const worker = new Worker(
    'video-processing',
    async (job) => {
      const { videoId, userId } = job.data;
      await processVideo(videoId, userId);
    },
    { connection }
  );

  worker.on('failed', (job, err) => {
    console.error('Job failed', job?.id, err);
  });
};

start().catch((e) => {
  console.error(e);
  process.exit(1);
});
