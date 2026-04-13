const http = require('http');
const app = require('./src/app');
const connectDB = require('./src/config/db');
const { initSocket } = require('./src/config/socket');
const { initVideoEventSubscriber } = require('./src/config/videoEventBus');
const config = require('./src/config/env');
const { ensureUploadDirs } = require('./src/utils/ensureDirs');

const server = http.createServer(app);

initSocket(server);
initVideoEventSubscriber();

const start = async () => {
  await connectDB();
  ensureUploadDirs();

  server.listen(config.port, () => {
    console.log(`Server running on port ${config.port} in ${config.nodeEnv} mode`);
  });
};

start();
