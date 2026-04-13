const fs = require('fs');
const path = require('path');
const config = require('../config/env');

const ensureUploadDirs = () => {
  [config.uploadDir, config.thumbnailDir, config.tempDir, config.variantsDir].forEach((dir) => {
    fs.mkdirSync(path.resolve(dir), { recursive: true });
  });
};

module.exports = { ensureUploadDirs };
