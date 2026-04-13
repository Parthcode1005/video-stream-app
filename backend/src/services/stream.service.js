const fs = require('fs');
const path = require('path');
const config = require('../config/env');

/**
 * Parse the Range header and build streaming response params.
 * Returns { start, end, chunkSize, fileSize } or null if no range.
 */
const parseRange = (rangeHeader, fileSize) => {
  if (!rangeHeader) return null;

  const parts = rangeHeader.replace(/bytes=/, '').split('-');
  const start = parseInt(parts[0], 10);
  const end = parts[1] ? parseInt(parts[1], 10) : fileSize - 1;
  const chunkSize = end - start + 1;

  return { start, end, chunkSize, fileSize };
};

/**
 * Stream a video file with proper range request support.
 */
const streamFile = (res, filePath, mimetype, rangeHeader) => {
  const stat = fs.statSync(filePath);
  const fileSize = stat.size;
  const range = parseRange(rangeHeader, fileSize);

  if (range) {
    const { start, end, chunkSize } = range;
    const stream = fs.createReadStream(filePath, { start, end });
    res.writeHead(206, {
      'Content-Range': `bytes ${start}-${end}/${fileSize}`,
      'Accept-Ranges': 'bytes',
      'Content-Length': chunkSize,
      'Content-Type': mimetype,
    });
    stream.pipe(res);
  } else {
    res.writeHead(200, {
      'Content-Length': fileSize,
      'Content-Type': mimetype,
      'Accept-Ranges': 'bytes',
    });
    fs.createReadStream(filePath).pipe(res);
  }
};

module.exports = { parseRange, streamFile };
