const mongoose = require('mongoose');

const settingsSchema = new mongoose.Schema(
  {
    maxFileSize: {
      type: Number,
      default: 524288000, // 500MB
    },
    sensitivityThreshold: {
      type: Number,
      default: 0.6,
    },
    averageThreshold: {
      type: Number,
      default: 0.4,
    },
    allowedFormats: {
      type: [String],
      default: ['video/mp4', 'video/webm', 'video/quicktime', 'video/x-msvideo'],
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Settings', settingsSchema);
