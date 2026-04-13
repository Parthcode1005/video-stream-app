const router = require('express').Router();
const { verifyToken } = require('../middleware/auth');
const { authorize } = require('../middleware/rbac');
const adminController = require('../controllers/admin.controller');

router.use(verifyToken);
router.use(authorize('admin'));

router.get('/users', adminController.getUsers);
router.patch('/users/:id/role', adminController.updateUserRole);
router.get('/videos', adminController.getAllVideos);
router.delete('/videos/:id', adminController.deleteVideo);
router.get('/settings', adminController.getSettings);
router.patch('/settings', adminController.updateSettings);

module.exports = router;
