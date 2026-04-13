const User = require('../models/User');
const Video = require('../models/Video');
const Settings = require('../models/Settings');
const fs = require('fs');
const path = require('path');
const config = require('../config/env');
const { invalidateVideoCache } = require('../services/cache.service');

exports.getUsers = async (req, res, next) => {
  try {
    const { page = 1, limit = 20 } = req.query;
    const skip = (parseInt(page) - 1) * parseInt(limit);
    const total = await User.countDocuments();
    const users = await User.find()
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(parseInt(limit));

    res.json({ success: true, users, total, totalPages: Math.ceil(total / parseInt(limit)) });
  } catch (error) {
    next(error);
  }
};

exports.updateUserRole = async (req, res, next) => {
  try {
    const { role } = req.body;
    if (!['viewer', 'editor', 'admin'].includes(role)) {
      return res.status(400).json({ success: false, message: 'Invalid role' });
    }

    const user = await User.findByIdAndUpdate(
      req.params.id,
      { role },
      { new: true }
    );

    if (!user) {
      return res.status(404).json({ success: false, message: 'User not found' });
    }

    res.json({ success: true, user });
  } catch (error) {
    next(error);
  }
};

exports.getAllVideos = async (req, res, next) => {
  try {
    const { page = 1, limit = 20, status, sensitivity, search } = req.query;
    const query = {};
    if (status) query.status = status;
    if (sensitivity) query['sensitivity.classification'] = sensitivity;
    if (search) query.title = { $regex: search, $options: 'i' };

    const skip = (parseInt(page) - 1) * parseInt(limit);
    const total = await Video.countDocuments(query);
    const videos = await Video.find(query)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(parseInt(limit))
      .populate('uploadedBy', 'name email organisation');

    res.json({ success: true, videos, total, totalPages: Math.ceil(total / parseInt(limit)) });
  } catch (error) {
    next(error);
  }
};

exports.deleteVideo = async (req, res, next) => {
  try {
    const video = await Video.findById(req.params.id);
    if (!video) {
      return res.status(404).json({ success: false, message: 'Video not found' });
    }

    const filePath = path.resolve(config.uploadDir, video.filename);
    if (fs.existsSync(filePath)) fs.unlinkSync(filePath);

    if (video.thumbnail) {
      const thumbPath = path.resolve(config.thumbnailDir, video.thumbnail);
      if (fs.existsSync(thumbPath)) fs.unlinkSync(thumbPath);
    }

    if (video.variants?.length) {
      const variantDir = path.resolve(config.variantsDir, req.params.id);
      if (fs.existsSync(variantDir)) fs.rmSync(variantDir, { recursive: true, force: true });
    }

    await Video.findByIdAndDelete(req.params.id);
    await invalidateVideoCache(req.params.id);
    res.json({ success: true, message: 'Video deleted' });
  } catch (error) {
    next(error);
  }
};

exports.getSettings = async (req, res, next) => {
  try {
    let settings = await Settings.findOne();
    if (!settings) {
      settings = await Settings.create({});
    }
    res.json({ success: true, settings });
  } catch (error) {
    next(error);
  }
};

exports.updateSettings = async (req, res, next) => {
  try {
    const { maxFileSize, sensitivityThreshold, averageThreshold, allowedFormats } = req.body;
    let settings = await Settings.findOne();
    if (!settings) settings = new Settings();

    if (maxFileSize !== undefined) settings.maxFileSize = maxFileSize;
    if (sensitivityThreshold !== undefined) settings.sensitivityThreshold = sensitivityThreshold;
    if (averageThreshold !== undefined) settings.averageThreshold = averageThreshold;
    if (allowedFormats) settings.allowedFormats = allowedFormats;

    await settings.save();
    res.json({ success: true, settings });
  } catch (error) {
    next(error);
  }
};
