const Video = require('../models/Video');
const path = require('path');
const fs = require('fs');
const config = require('../config/env');
const { signStreamToken } = require('../services/streamToken.service');
const jwt = require('jsonwebtoken');
const { streamFile } = require('../services/stream.service');
const { enqueueProcessVideo, enqueueRetryVideo } = require('../queues/videoQueue');
const {
  getCachedVideoJson,
  setCachedVideoJson,
  invalidateVideoCache,
} = require('../services/cache.service');

const ownerId = (video) =>
  video.uploadedBy?._id?.toString() || video.uploadedBy?.toString();

const canAccessVideo = (user, video) => {
  if (user.role === 'admin') return true;
  return ownerId(video) === user._id.toString();
};

const canReviewVideo = (user, video) => {
  if (user.role === 'admin') return true;
  if (user.role === 'editor' && ownerId(video) === user._id.toString()) return true;
  return false;
};

const parseCategories = (raw) => {
  if (raw == null || raw === '') return [];
  if (Array.isArray(raw)) {
    return raw.map((s) => String(s).trim()).filter(Boolean).slice(0, 15);
  }
  try {
    const arr = JSON.parse(raw);
    if (Array.isArray(arr)) {
      return arr.map((s) => String(s).trim()).filter(Boolean).slice(0, 15);
    }
  } catch {
    return String(raw)
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, 15);
  }
  return [];
};

exports.upload = async (req, res, next) => {
  try {
    if (!req.file) {
      return res.status(400).json({ success: false, message: 'No video file provided' });
    }

    const categories = parseCategories(req.body.categories);

    const video = await Video.create({
      title: req.body.title || req.file.originalname,
      description: req.body.description || '',
      filename: req.file.filename,
      originalName: req.file.originalname,
      mimetype: req.file.mimetype,
      size: req.file.size,
      uploadedBy: req.user._id,
      organisation: req.user.organisation || '',
      status: 'processing',
      categories,
      processingLogs: [
        { stage: 'upload', message: 'Upload received', progress: 0, at: new Date() },
      ],
    });

    await enqueueProcessVideo(video._id, req.user._id);

    res.status(201).json({ success: true, video });
  } catch (error) {
    next(error);
  }
};

exports.getVideoStats = async (req, res, next) => {
  try {
    const match = {};
    if (req.user.role !== 'admin') {
      match.uploadedBy = req.user._id;
    }

    const [row] = await Video.aggregate([
      { $match: match },
      {
        $group: {
          _id: null,
          total: { $sum: 1 },
          processing: { $sum: { $cond: [{ $eq: ['$status', 'processing'] }, 1, 0] } },
          safe: { $sum: { $cond: [{ $eq: ['$sensitivity.classification', 'safe'] }, 1, 0] } },
          flagged: { $sum: { $cond: [{ $eq: ['$sensitivity.classification', 'flagged'] }, 1, 0] } },
          pending: { $sum: { $cond: [{ $eq: ['$sensitivity.classification', 'pending'] }, 1, 0] } },
        },
      },
    ]);

    const stats = row
      ? {
          total: row.total,
          processing: row.processing,
          safe: row.safe,
          flagged: row.flagged,
          pending: row.pending,
        }
      : { total: 0, processing: 0, safe: 0, flagged: 0, pending: 0 };

    res.json({ success: true, stats });
  } catch (error) {
    next(error);
  }
};

exports.getVideos = async (req, res, next) => {
  try {
    const { status, sensitivity, search, sortBy, page = 1, limit = 12, category } = req.query;

    const query = {};

    if (req.user.role !== 'admin') {
      query.uploadedBy = req.user._id;
    }

    if (status) query.status = status;
    if (sensitivity) query['sensitivity.classification'] = sensitivity;
    if (search) query.title = { $regex: search, $options: 'i' };
    if (category) {
      query.categories = { $elemMatch: { $regex: new RegExp(`^${category.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i') } };
    }

    let sort = { createdAt: -1 };
    if (sortBy) {
      const [field, order] = sortBy.split(':');
      sort = { [field]: order === 'asc' ? 1 : -1 };
    }

    const skip = (parseInt(page, 10) - 1) * parseInt(limit, 10);
    const total = await Video.countDocuments(query);
    const videos = await Video.find(query)
      .sort(sort)
      .skip(skip)
      .limit(parseInt(limit, 10))
      .populate('uploadedBy', 'name email');

    res.json({
      success: true,
      videos,
      total,
      page: parseInt(page, 10),
      totalPages: Math.ceil(total / parseInt(limit, 10)),
    });
  } catch (error) {
    next(error);
  }
};

exports.getVideo = async (req, res, next) => {
  try {
    const cached = await getCachedVideoJson(req.params.id);
    if (cached) {
      const uid = String(cached.uploadedBy?._id || cached.uploadedBy || '');
      if (req.user.role !== 'admin' && uid !== req.user._id.toString()) {
        return res.status(403).json({ success: false, message: 'Access denied' });
      }
      return res.json({ success: true, video: cached });
    }

    const video = await Video.findById(req.params.id).populate('uploadedBy', 'name email');
    if (!video) {
      return res.status(404).json({ success: false, message: 'Video not found' });
    }

    if (!canAccessVideo(req.user, video)) {
      return res.status(403).json({ success: false, message: 'Access denied' });
    }

    const plain = video.toObject();
    plain.uploadedBy = video.uploadedBy;
    await setCachedVideoJson(req.params.id, plain);

    res.json({ success: true, video });
  } catch (error) {
    next(error);
  }
};

exports.updateVideo = async (req, res, next) => {
  try {
    const video = await Video.findById(req.params.id);
    if (!video) {
      return res.status(404).json({ success: false, message: 'Video not found' });
    }

    if (req.user.role !== 'admin' && video.uploadedBy.toString() !== req.user._id.toString()) {
      return res.status(403).json({ success: false, message: 'Access denied' });
    }

    const { title, description, categories } = req.body;
    if (title) video.title = title;
    if (description !== undefined) video.description = description;
    if (categories !== undefined) video.categories = parseCategories(categories);
    await video.save();
    await invalidateVideoCache(req.params.id);

    res.json({ success: true, video });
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

    if (req.user.role !== 'admin' && video.uploadedBy.toString() !== req.user._id.toString()) {
      return res.status(403).json({ success: false, message: 'Access denied' });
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

exports.createStreamToken = async (req, res, next) => {
  try {
    const video = await Video.findById(req.params.id);
    if (!video) {
      return res.status(404).json({ success: false, message: 'Video not found' });
    }
    if (!canAccessVideo(req.user, video)) {
      return res.status(403).json({ success: false, message: 'Access denied' });
    }
    if (!video.streamReady) {
      return res.status(400).json({ success: false, message: 'Video not ready for streaming' });
    }

    const token = signStreamToken(req.user._id, req.user.role, video._id);
    const decoded = jwt.decode(token);
    const expiresAt = decoded?.exp ? new Date(decoded.exp * 1000).toISOString() : null;

    const base = config.publicApiUrl.replace(/\/$/, '');
    const url = `${base}/videos/${video._id}/stream?st=${encodeURIComponent(token)}`;

    res.json({ success: true, url, expiresAt });
  } catch (error) {
    next(error);
  }
};

exports.streamVideo = async (req, res, next) => {
  try {
    const video = await Video.findById(req.params.id);
    if (!video) {
      return res.status(404).json({ success: false, message: 'Video not found' });
    }

    if (!canAccessVideo(req.user, video)) {
      return res.status(403).json({ success: false, message: 'Access denied' });
    }

    if (!video.streamReady) {
      return res.status(400).json({ success: false, message: 'Video not ready for streaming' });
    }

    const quality = req.query.quality;
    let filePath = path.resolve(config.uploadDir, video.filename);
    let mimetype = video.mimetype;

    if (quality === '720p' && video.variants?.length) {
      const v = video.variants.find((x) => x.label === '720p');
      if (v) {
        const normalized = v.filename.split('/').join(path.sep);
        filePath = path.resolve(config.variantsDir, normalized);
        mimetype = 'video/mp4';
      }
    }

    if (!fs.existsSync(filePath)) {
      return res.status(404).json({ success: false, message: 'Video file not found' });
    }

    streamFile(res, filePath, mimetype, req.headers.range);
  } catch (error) {
    next(error);
  }
};

exports.reviewVideo = async (req, res, next) => {
  try {
    const { action, classification, notes } = req.body;
    const video = await Video.findById(req.params.id);
    if (!video) {
      return res.status(404).json({ success: false, message: 'Video not found' });
    }
    if (!canReviewVideo(req.user, video)) {
      return res.status(403).json({ success: false, message: 'Access denied' });
    }

    if (action === 'approve') {
      video.review = {
        state: 'approved',
        reviewedBy: req.user._id,
        reviewedAt: new Date(),
        notes: notes != null ? String(notes).slice(0, 500) : video.review?.notes || '',
      };
      video.sensitivity.classification = 'safe';
      await video.save();
      await invalidateVideoCache(req.params.id);
      return res.json({ success: true, video });
    }

    if (action === 'reject') {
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
      return res.json({ success: true, message: 'Video rejected and removed' });
    }

    if (action === 'override') {
      if (!classification || !['safe', 'flagged'].includes(classification)) {
        return res.status(400).json({ success: false, message: 'classification must be safe or flagged' });
      }
      video.review = {
        state: 'approved',
        reviewedBy: req.user._id,
        reviewedAt: new Date(),
        overrideClassification: classification,
        notes: notes != null ? String(notes).slice(0, 500) : video.review?.notes || '',
      };
      video.sensitivity.classification = classification;
      await video.save();
      await invalidateVideoCache(req.params.id);
      return res.json({ success: true, video });
    }

    return res.status(400).json({ success: false, message: 'Invalid action' });
  } catch (error) {
    next(error);
  }
};

exports.retryProcessing = async (req, res, next) => {
  try {
    const video = await Video.findById(req.params.id);
    if (!video) {
      return res.status(404).json({ success: false, message: 'Video not found' });
    }
    if (req.user.role !== 'admin' && video.uploadedBy.toString() !== req.user._id.toString()) {
      return res.status(403).json({ success: false, message: 'Access denied' });
    }
    if (video.status !== 'failed') {
      return res.status(400).json({ success: false, message: 'Video is not in failed state' });
    }

    video.status = 'processing';
    video.processingProgress = 0;
    video.streamReady = false;
    video.processingLogs = video.processingLogs || [];
    video.processingLogs.push({ stage: 'retry', message: 'Retry requested', progress: 0, at: new Date() });
    await video.save();
    await invalidateVideoCache(req.params.id);

    await enqueueRetryVideo(video._id, req.user._id);

    res.json({ success: true, video });
  } catch (error) {
    next(error);
  }
};
