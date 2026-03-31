const { Notification } = require('../models');
const ResponseHandler = require('../utils/responseHandler');
const AuditService = require('../services/auditService');
const logger = require('../utils/logger');

class NotificationController {
  static buildDateRange(fromDate, toDate, withDefaultLast30Days = false) {
    const createdAt = {};

    if (fromDate) {
      const from = new Date(fromDate);
      if (!Number.isNaN(from.getTime())) {
        from.setHours(0, 0, 0, 0);
        createdAt.$gte = from;
      }
    }

    if (toDate) {
      const to = new Date(toDate);
      if (!Number.isNaN(to.getTime())) {
        to.setHours(23, 59, 59, 999);
        createdAt.$lte = to;
      }
    }

    if (!createdAt.$gte && !createdAt.$lte && withDefaultLast30Days) {
      const from = new Date();
      from.setDate(from.getDate() - 30);
      from.setHours(0, 0, 0, 0);
      createdAt.$gte = from;
    }

    return Object.keys(createdAt).length ? createdAt : null;
  }

  static async getMyNotifications(req, res) {
    try {
      const limitRaw = Number(req.query.limit);
      const limit = Number.isFinite(limitRaw) && limitRaw > 0
        ? Math.min(limitRaw, 100)
        : 20;

      const createdAt = NotificationController.buildDateRange(
        req.query.fromDate,
        req.query.toDate,
        false
      );

      const baseQuery = {
        recipientId: req.userId,
        recipientRole: req.userRole,
        ...(createdAt ? { createdAt } : {})
      };

      const notifications = await Notification.find(baseQuery)
        .sort({ createdAt: -1 })
        .limit(limit)
        .lean();

      const unreadCount = await Notification.countDocuments({ ...baseQuery, isRead: false });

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

      // Log audit event (minor)
      await AuditService.logUpdate(
        req.user,
        'Notification',
        null,
        { action: 'mark_all_read' },
        null,
        req,
        `All notifications marked as read by ${req.user.name || req.user.email}`
      );

      return ResponseHandler.success(res, 'All notifications marked as read', null);
    } catch (error) {
      logger.error('Mark All Notifications Read Error', { error: error.message });
      return ResponseHandler.serverError(res, 'Failed to mark all notifications as read', error);
    }
  }

  static async getNotificationHistory(req, res) {
    try {
      const pageRaw = Number(req.query.page);
      const limitRaw = Number(req.query.limit);

      const page = Number.isFinite(pageRaw) && pageRaw > 0 ? pageRaw : 1;
      const limit = Number.isFinite(limitRaw) && limitRaw > 0
        ? Math.min(limitRaw, 100)
        : 20;
      const skip = (page - 1) * limit;

      const createdAt = NotificationController.buildDateRange(
        req.query.fromDate,
        req.query.toDate,
        true
      );

      const baseQuery = {
        recipientId: req.userId,
        recipientRole: req.userRole,
        ...(createdAt ? { createdAt } : {})
      };

      const [notifications, totalItems, unreadCount] = await Promise.all([
        Notification.find(baseQuery)
          .sort({ createdAt: -1 })
          .skip(skip)
          .limit(limit)
          .lean(),
        Notification.countDocuments(baseQuery),
        Notification.countDocuments({ ...baseQuery, isRead: false })
      ]);

      return ResponseHandler.paginated(res, 'Notification history fetched successfully', notifications, {
        page,
        limit,
        totalItems,
        unreadCount
      });
    } catch (error) {
      logger.error('Get Notification History Error', { error: error.message });
      return ResponseHandler.serverError(res, 'Failed to fetch notification history', error);
    }
  }
}

module.exports = NotificationController;
