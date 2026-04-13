const ALLOWED_VIDEO_MIMETYPES = [
  'video/mp4',
  'video/webm',
  'video/quicktime',
  'video/x-msvideo',
];

const isValidVideoMimetype = (mimetype) => ALLOWED_VIDEO_MIMETYPES.includes(mimetype);

const isValidObjectId = (id) => /^[0-9a-fA-F]{24}$/.test(id);

module.exports = { ALLOWED_VIDEO_MIMETYPES, isValidVideoMimetype, isValidObjectId };
