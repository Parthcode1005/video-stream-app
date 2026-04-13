const mongoose = require('mongoose');

const videoSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: [true, 'Title is required'],
      trim: true,
      maxlength: 200,
    },
    description: {
      type: String,
      trim: true,
      default: '',
    },
    filename: {
      type: String,
      required: true,
    },
    originalName: {
      type: String,
      required: true,
    },
    mimetype: {
      type: String,
      required: true,
    },
    size: {
      type: Number,
      required: true,
    },
    duration: {
      type: Number,
      default: 0,
    },
    thumbnail: {
      type: String,
      default: '',
    },
    categories: {
      type: [String],
      default: [],
      validate: {
        validator(arr) {
          return !arr || arr.length <= 15;
        },
        message: 'Maximum 15 categories',
      },
    },
    variants: [
      {
        label: { type: String, required: true },
        filename: { type: String, required: true },
        size: { type: Number, default: 0 },
      },
    ],
    review: {
      state: {
        type: String,
        enum: ['none', 'pending_review', 'approved', 'rejected'],
        default: 'none',
      },
      reviewedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
      reviewedAt: Date,
      overrideClassification: {
        type: String,
        enum: ['safe', 'flagged'],
      },
      notes: { type: String, maxlength: 500, default: '' },
    },
    processingLogs: [
      {
        stage: String,
        message: String,
        progress: Number,
        at: { type: Date, default: Date.now },
      },
    ],
    uploadedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    organisation: {
      type: String,
      default: '',
    },
    status: {
      type: String,
      enum: ['uploading', 'processing', 'completed', 'failed'],
      default: 'uploading',
    },
    sensitivity: {
      classification: {
        type: String,
        enum: ['safe', 'flagged', 'pending'],
        default: 'pending',
      },
      score: {
        type: Number,
        default: 0,
      },
      details: [
        {
          timestamp: Number,
          scores: mongoose.Schema.Types.Mixed,
        },
      ],
      reasons: mongoose.Schema.Types.Mixed,
    },
    processingProgress: {
      type: Number,
      default: 0,
    },
    streamReady: {
      type: Boolean,
      default: false,
    },
  },
  { timestamps: true }
);

videoSchema.index({ uploadedBy: 1, createdAt: -1 });
videoSchema.index({ organisation: 1 });
videoSchema.index({ status: 1 });
videoSchema.index({ 'sensitivity.classification': 1 });
videoSchema.index({ categories: 1 });
videoSchema.index({ 'review.state': 1 });

module.exports = mongoose.model('Video', videoSchema);
