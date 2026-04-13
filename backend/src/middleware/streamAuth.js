const jwt = require('jsonwebtoken');
const User = require('../models/User');
const config = require('../config/env');
const { verifyStreamToken } = require('../services/streamToken.service');

/**
 * Auth for HTML5 video: Bearer access JWT, legacy ?token= access JWT, or short-lived ?st= stream JWT.
 */
const verifyVideoStreamAccess = async (req, res, next) => {
  try {
    const useStreamToken = Boolean(req.query.st);
    const raw = useStreamToken
      ? String(req.query.st)
      : req.headers.authorization?.split(' ')[1] || (req.query.token ? String(req.query.token) : null);

    if (!raw) {
      return res.status(401).json({ success: false, message: 'Access token required' });
    }

    if (useStreamToken) {
      const { userId, videoId } = verifyStreamToken(raw);
      if (videoId !== req.params.id) {
        return res.status(403).json({ success: false, message: 'Token does not match video' });
      }
      const user = await User.findById(userId);
      if (!user) {
        return res.status(401).json({ success: false, message: 'User not found' });
      }
      req.user = user;
      return next();
    }

    const decoded = jwt.verify(raw, config.jwtSecret);
    const user = await User.findById(decoded.id);
    if (!user) {
      return res.status(401).json({ success: false, message: 'User not found' });
    }
    req.user = user;
    return next();
  } catch (error) {
    if (error.name === 'TokenExpiredError') {
      return res.status(401).json({ success: false, message: 'Token expired' });
    }
    return res.status(401).json({ success: false, message: 'Invalid token' });
  }
};

module.exports = { verifyVideoStreamAccess };
