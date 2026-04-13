const ffmpeg = require("fluent-ffmpeg");
const ffmpegStatic = require("ffmpeg-static");
const path = require("path");
const fs = require("fs");
const Video = require("../models/Video");
const Settings = require("../models/Settings");
const { classifyImage, aggregateScores } = require("./sensitivity.service");
const config = require("../config/env");
const { invalidateVideoCache } = require("./cache.service");
const { publishVideoEvent } = require("../config/videoEventBus");

ffmpeg.setFfmpegPath(ffmpegStatic);

const MAX_FRAMES = 200;

const emitProgress = (userId, videoId, progress, stage) => {
  publishVideoEvent({
    type: "progress",
    userId: userId.toString(),
    videoId: videoId.toString(),
    progress,
    stage,
  }).catch(() => {});
};

const emitComplete = (userId, videoId, result) => {
  publishVideoEvent({
    type: "complete",
    userId: userId.toString(),
    payload: { videoId: videoId.toString(), ...result },
  }).catch(() => {});
};

const emitError = (userId, videoId, error) => {
  publishVideoEvent({
    type: "error",
    userId: userId.toString(),
    payload: {
      videoId: videoId.toString(),
      error: error.message || "Processing failed",
    },
  }).catch(() => {});
};

const pushLog = async (video, entry) => {
  video.processingLogs = video.processingLogs || [];
  video.processingLogs.push({
    stage: entry.stage,
    message: entry.message,
    progress: entry.progress,
    at: new Date(),
  });
  await video.save();
};

const getVideoMetadata = (filePath) => {
  return new Promise((resolve, reject) => {
    ffmpeg.ffprobe(filePath, (err, metadata) => {
      if (err) return reject(err);
      const videoStream = metadata.streams.find(
        (s) => s.codec_type === "video",
      );
      resolve({
        duration: metadata.format.duration || 0,
        width: videoStream?.width || 0,
        height: videoStream?.height || 0,
        codec: videoStream?.codec_name || "unknown",
      });
    });
  });
};

const extractThumbnail = (filePath, outputPath) => {
  return new Promise((resolve, reject) => {
    ffmpeg(filePath)
      .screenshots({
        timestamps: ["00:00:01"],
        filename: path.basename(outputPath),
        folder: path.dirname(outputPath),
        size: "320x180",
      })
      .on("end", () => resolve())
      .on("error", (err) => reject(err));
  });
};

const extractFrames = (filePath, outputDir, intervalSeconds) => {
  return new Promise((resolve, reject) => {
    const framePattern = path.join(outputDir, "frame-%04d.jpg");
    ffmpeg(filePath)
      .outputOptions([`-vf fps=1/${intervalSeconds}`, "-q:v 2"])
      .output(framePattern)
      .on("end", () => {
        const frames = fs
          .readdirSync(outputDir)
          .filter((f) => f.startsWith("frame-") && f.endsWith(".jpg"))
          .sort()
          .map((f) => path.join(outputDir, f));
        resolve(frames);
      })
      .on("error", (err) => reject(err))
      .run();
  });
};

const subsampleFrames = (frames, max) => {
  if (frames.length <= max) return frames;
  const step = frames.length / max;
  const out = [];
  for (let i = 0; i < max; i++) {
    out.push(frames[Math.min(frames.length - 1, Math.floor(i * step))]);
  }
  return out;
};

const optimizeForStreaming = (inputPath) => {
  return new Promise((resolve, reject) => {
    const tempOutput = inputPath + ".tmp.mp4";
    ffmpeg(inputPath)
      .outputOptions(["-movflags", "+faststart", "-c", "copy"])
      .output(tempOutput)
      .on("end", () => {
        fs.renameSync(tempOutput, inputPath);
        resolve();
      })
      .on("error", (err) => {
        if (fs.existsSync(tempOutput)) fs.unlinkSync(tempOutput);
        resolve();
      })
      .run();
  });
};

const encode720p = (inputPath, outputPath) => {
  return new Promise((resolve) => {
    fs.mkdirSync(path.dirname(outputPath), { recursive: true });
    ffmpeg(inputPath)
      .outputOptions([
        "-vf",
        "scale=-2:720",
        "-c:v",
        "libx264",
        "-preset",
        "veryfast",
        "-b:v",
        "1000k",
        "-maxrate",
        "1200k",
        "-bufsize",
        "2400k",
        "-c:a",
        "aac",
        "-b:a",
        "128k",
        "-movflags",
        "+faststart",
      ])
      .output(outputPath)
      .on("end", () => resolve(true))
      .on("error", () => resolve(false))
      .run();
  });
};

const processVideo = async (videoId, userId) => {
  const video = await Video.findById(videoId);
  if (!video) throw new Error("Video not found");

  const filePath = path.resolve(config.uploadDir, video.filename);
  const tempDir = path.resolve(config.tempDir, videoId.toString());
  const thumbnailDir = path.resolve(config.thumbnailDir);
  const variantsBase = path.resolve(config.variantsDir);

  try {
    if (!fs.existsSync(tempDir)) fs.mkdirSync(tempDir, { recursive: true });
    if (!fs.existsSync(thumbnailDir))
      fs.mkdirSync(thumbnailDir, { recursive: true });
    if (!fs.existsSync(variantsBase))
      fs.mkdirSync(variantsBase, { recursive: true });

    emitProgress(userId, videoId, 5, "Extracting metadata...");
    await pushLog(video, {
      stage: "metadata",
      message: "Extracting metadata",
      progress: 5,
    });
    const metadata = await getVideoMetadata(filePath);
    video.duration = metadata.duration;
    video.processingProgress = 10;
    await video.save();
    emitProgress(userId, videoId, 10, "Metadata extracted");
    await pushLog(video, {
      stage: "metadata",
      message: "Metadata extracted",
      progress: 10,
    });

    emitProgress(userId, videoId, 15, "Generating thumbnail...");
    await pushLog(video, {
      stage: "thumbnail",
      message: "Generating thumbnail",
      progress: 15,
    });
    const thumbnailName = `${videoId}.jpg`;
    const thumbnailPath = path.join(thumbnailDir, thumbnailName);
    try {
      await extractThumbnail(filePath, thumbnailPath);
      video.thumbnail = thumbnailName;
    } catch {
      // Non-critical
    }
    video.processingProgress = 20;
    await video.save();
    emitProgress(userId, videoId, 20, "Thumbnail generated");

    const duration = Math.max(metadata.duration || 1, 1);
    const intervalSeconds = Math.max(2, duration / MAX_FRAMES);

    emitProgress(userId, videoId, 25, "Extracting keyframes...");
    await pushLog(video, {
      stage: "keyframes",
      message: `Extracting keyframes (interval ~${intervalSeconds.toFixed(1)}s, max ${MAX_FRAMES})`,
      progress: 25,
    });
    let frames = await extractFrames(filePath, tempDir, intervalSeconds);
    frames = subsampleFrames(frames, MAX_FRAMES);
    video.processingProgress = 50;
    await video.save();
    emitProgress(userId, videoId, 50, `Extracted ${frames.length} frames`);

    emitProgress(userId, videoId, 55, "Analyzing content sensitivity...");
    await pushLog(video, {
      stage: "nsfw",
      message: "Running sensitivity analysis",
      progress: 55,
    });
    const frameResults = [];
    const timeStep = duration / Math.max(frames.length, 1);
    for (let i = 0; i < frames.length; i++) {
      try {
        const scores = await classifyImage(frames[i]);
        frameResults.push({
          timestamp: Math.round(i * timeStep),
          scores,
        });
      } catch {
        // skip
      }
      const classifyProgress = 55 + ((i + 1) / frames.length) * 30;
      emitProgress(
        userId,
        videoId,
        classifyProgress,
        `Analyzing frame ${i + 1}/${frames.length}`,
      );
    }

    video.processingProgress = 85;
    await video.save();

    emitProgress(userId, videoId, 87, "Aggregating results...");
    const settings = await Settings.findOne().lean();
    const { classification, score, reasons } = aggregateScores(frameResults, {
      title: video.title,
      description: video.description,
      nsfwMax: settings?.sensitivityThreshold,
      nsfwAvg: settings?.averageThreshold,
    });
    video.sensitivity = {
      classification,
      score,
      details: frameResults,
      ...(reasons && Object.keys(reasons).length ? { reasons } : {}),
    };
    if (classification === "flagged") {
      video.review = {
        ...(video.review || {}),
        state: "pending_review",
        reviewedBy: undefined,
        reviewedAt: undefined,
        overrideClassification: undefined,
        notes: video.review?.notes || "",
      };
    } else {
      video.review = {
        state: "none",
        notes: video.review?.notes || "",
      };
    }
    video.processingProgress = 90;
    await video.save();
    emitProgress(userId, videoId, 90, "Analysis complete");
    await pushLog(video, {
      stage: "aggregate",
      message: `Classification: ${classification}`,
      progress: 90,
    });

    emitProgress(userId, videoId, 92, "Optimizing for streaming...");
    await optimizeForStreaming(filePath);
    video.processingProgress = 93;
    await video.save();
    await pushLog(video, {
      stage: "optimize",
      message: "Faststart optimization",
      progress: 93,
    });

    emitProgress(userId, videoId, 94, "Encoding 720p variant...");
    const rel720 = path.join(videoId.toString(), "720p.mp4");
    const out720 = path.join(variantsBase, rel720);
    const ok720 = await encode720p(filePath, out720);
    if (ok720 && fs.existsSync(out720)) {
      const stat = fs.statSync(out720);
      video.variants = [
        {
          label: "720p",
          filename: rel720.replace(/\\/g, "/"),
          size: stat.size,
        },
      ];
    }
    video.processingProgress = 96;
    await video.save();
    await pushLog(video, {
      stage: "transcode",
      message: ok720 ? "720p variant ready" : "720p variant skipped",
      progress: 96,
    });

    emitProgress(userId, videoId, 98, "Finalizing...");
    video.status = "completed";
    video.streamReady = true;
    video.processingProgress = 100;
    await video.save();
    await pushLog(video, {
      stage: "done",
      message: "Processing complete",
      progress: 100,
    });

    emitProgress(userId, videoId, 100, "Complete");
    emitComplete(userId, videoId, { classification, score });
    await invalidateVideoCache(videoId);
  } catch (error) {
    console.error("Processing failed:", error);
    video.status = "failed";
    video.processingProgress = 0;
    await pushLog(video, {
      stage: "error",
      message: error.message || "Processing failed",
      progress: 0,
    }).catch(() => {});
    await video.save();
    emitError(userId, videoId, error);
    await invalidateVideoCache(videoId);
  } finally {
    if (fs.existsSync(tempDir)) {
      fs.rmSync(tempDir, { recursive: true, force: true });
    }
  }
};

module.exports = { processVideo };
