const jwt = require('jsonwebtoken');
const config = require('../config/env');

const STREAM_TYP = 'stream';

const signStreamToken = (userId, role, videoId) => {
  const payload = {
    typ: STREAM_TYP,
    sub: userId.toString(),
    role,
    vid: videoId.toString(),
  };
  return jwt.sign(payload, config.jwtStreamSecret, { expiresIn: config.jwtStreamExpiresIn });
};

const verifyStreamToken = (token) => {
  const decoded = jwt.verify(token, config.jwtStreamSecret);
  if (decoded.typ !== STREAM_TYP || !decoded.vid || !decoded.sub) {
    throw new Error('Invalid stream token');
  }
  return {
    userId: decoded.sub,
    role: decoded.role,
    videoId: decoded.vid,
  };
};

module.exports = { signStreamToken, verifyStreamToken };
