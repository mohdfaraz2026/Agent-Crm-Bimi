const express = require('express');
const router = express.Router();

const NotificationController = require('../controllers/notificationController');
const authMiddleware = require('../middlewares/authMiddleware');

router.get('/', authMiddleware, NotificationController.getMyNotifications);
router.get('/history', authMiddleware, NotificationController.getNotificationHistory);
router.patch('/read-all', authMiddleware, NotificationController.markAllAsRead);
router.patch('/:id/read', authMiddleware, NotificationController.markAsRead);

module.exports = router;
