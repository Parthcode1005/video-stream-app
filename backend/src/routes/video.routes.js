const router = require('express').Router();
const { verifyToken } = require('../middleware/auth');
const { verifyVideoStreamAccess } = require('../middleware/streamAuth');
const { authorize } = require('../middleware/rbac');
const upload = require('../middleware/upload');
const videoController = require('../controllers/video.controller');

router.post('/upload', verifyToken, authorize('editor', 'admin'), upload.single('video'), videoController.upload);
router.get('/stats', verifyToken, videoController.getVideoStats);
router.get('/', verifyToken, videoController.getVideos);
router.post('/:id/stream-token', verifyToken, videoController.createStreamToken);
router.get('/:id/stream', verifyVideoStreamAccess, videoController.streamVideo);
router.post('/:id/retry', verifyToken, authorize('editor', 'admin'), videoController.retryProcessing);
router.patch('/:id/review', verifyToken, authorize('editor', 'admin'), videoController.reviewVideo);
router.get('/:id', verifyToken, videoController.getVideo);
router.patch('/:id', verifyToken, authorize('editor', 'admin'), videoController.updateVideo);
router.delete('/:id', verifyToken, authorize('editor', 'admin'), videoController.deleteVideo);

module.exports = router;
