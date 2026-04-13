const dotenv = require('dotenv');
const path = require('path');

dotenv.config({ path: path.join(__dirname, '..', '..', '.env') });

module.exports = {
  port: process.env.PORT || 5000,
  nodeEnv: process.env.NODE_ENV || 'development',
  mongoUri: process.env.MONGODB_URI,
  jwtSecret: process.env.JWT_SECRET,
  jwtRefreshSecret: process.env.JWT_REFRESH_SECRET,
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '15m',
  jwtRefreshExpiresIn: process.env.JWT_REFRESH_EXPIRES_IN || '7d',
  jwtStreamSecret: process.env.JWT_STREAM_SECRET || process.env.JWT_SECRET,
  jwtStreamExpiresIn: process.env.JWT_STREAM_EXPIRES_IN || '5m',
  redisUrl: process.env.REDIS_URL || 'redis://127.0.0.1:6379',
  publicApiUrl: process.env.PUBLIC_API_URL || `http://localhost:${process.env.PORT || 5000}/api`,
  uploadDir: process.env.UPLOAD_DIR || './uploads',
  thumbnailDir: process.env.THUMBNAIL_DIR || './thumbnails',
  tempDir: process.env.TEMP_DIR || './temp',
  variantsDir: process.env.VARIANTS_DIR || './variants',
  maxFileSize: parseInt(process.env.MAX_FILE_SIZE) || 524288000,
  clientUrl: process.env.CLIENT_URL || 'http://localhost:5173',
};
