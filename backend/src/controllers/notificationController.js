const { Notification } = require('../models');
const ResponseHandler = require('../utils/responseHandler');
const logger = require('../utils/logger');

class NotificationController {
  static async getMyNotifications(req, res) {
    try {
      const limitRaw = Number(req.query.limit);
      const limit = Number.isFinite(limitRaw) && limitRaw > 0
        ? Math.min(limitRaw, 100)
        : 20;

      const notifications = await Notification.find({
        recipientId: req.userId,
        recipientRole: req.userRole
      })
        .sort({ createdAt: -1 })
        .limit(limit)
        .lean();

      const unreadCount = await Notification.countDocuments({
        recipientId: req.userId,
        recipientRole: req.userRole,
        isRead: false
      });

      return ResponseHandler.success(res, 'Notifications fetched successfully', {
        notifications,
        unreadCount
      });
    } catch (error) {
      logger.error('Get Notifications Error', { error: error.message });
      return ResponseHandler.serverError(res, 'Failed to fetch notifications', error);
    }
  }

  static async markAsRead(req, res) {
    try {
      const { id } = req.params;
      const notification = await Notification.findOneAndUpdate(
        {
          _id: id,
          recipientId: req.userId,
          recipientRole: req.userRole
        },
        {
          $set: {
            isRead: true,
            readAt: new Date()
          }
        },
        { new: true }
      );

      if (!notification) {
        return ResponseHandler.notFound(res, 'Notification not found');
      }

      return ResponseHandler.success(res, 'Notification marked as read', notification);
    } catch (error) {
      logger.error('Mark Notification Read Error', { error: error.message });
      return ResponseHandler.serverError(res, 'Failed to mark notification as read', error);
    }
  }

  static async markAllAsRead(req, res) {
    try {
      await Notification.updateMany(
        {
          recipientId: req.userId,
          recipientRole: req.userRole,
          isRead: false
        },
        {
          $set: {
            isRead: true,
            readAt: new Date()
          }
        }
      );

      return ResponseHandler.success(res, 'All notifications marked as read', null);
    } catch (error) {
      logger.error('Mark All Notifications Read Error', { error: error.message });
      return ResponseHandler.serverError(res, 'Failed to mark all notifications as read', error);
    }
  }
}

module.exports = NotificationController;
