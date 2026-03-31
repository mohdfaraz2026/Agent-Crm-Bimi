const { AuditLog, User, Agent } = require('../models');
const ResponseHandler = require('../utils/responseHandler');
const logger = require('../utils/logger');

class AuditLogController {
  /**
   * Get all audit logs with filtering
   * GET /api/audit-logs
   */
  static async getAllLogs(req, res) {
    try {
      const {
        page = 1,
        limit = 20,
        userRole,
        action,
        entityType,
        startDate,
        endDate,
        searchTerm,
      } = req.query;

      const pageNum = parseInt(page) || 1;
      const limitNum = parseInt(limit) || 20;
      const skip = (pageNum - 1) * limitNum;
      const query = {};

      // Filter by role
      if (userRole) {
        query.userRole = userRole;
      }

      // Filter by action
      if (action) {
        query.action = action;
      }

      // Filter by entity type
      if (entityType) {
        query.entityType = entityType;
      }

      // Filter by date range
      if (startDate && endDate) {
        query.createdAt = {
          $gte: new Date(startDate),
          $lte: new Date(endDate),
        };
      }

      // Filter by search term (userName or agentName)
      if (searchTerm) {
        query.$or = [
          { userName: { $regex: searchTerm, $options: 'i' } },
          { agentName: { $regex: searchTerm, $options: 'i' } },
          { description: { $regex: searchTerm, $options: 'i' } }
        ];
      }

      const logs = await AuditLog.find(query)
        .populate('userId', 'name email role')
        .populate('agentId', 'firstName lastName email')
        .limit(limitNum)
        .skip(skip)
        .sort({ createdAt: -1 });

      const count = await AuditLog.countDocuments(query);

      // Debug logging
      logger.info('Audit logs fetched', {
        count: logs.length,
        totalCount: count,
        firstLog: logs[0] ? {
          id: logs[0]._id,
          action: logs[0].action,
          userRole: logs[0].userRole,
          userName: logs[0].userName,
          userId: logs[0].userId,
          entityType: logs[0].entityType,
          ipAddress: logs[0].ipAddress,
        } : null,
      });

      return ResponseHandler.paginated(res, 'Audit logs retrieved successfully', logs, {
        page: pageNum,
        limit: limitNum,
        totalItems: count,
        totalPages: Math.ceil(count / limitNum),
      });
    } catch (error) {
      logger.error('Get audit logs error', { error: error.message });
      return ResponseHandler.serverError(res, 'Failed to get audit logs', error);
    }
  }

  /**
   * Get audit log by ID
   * GET /api/audit-logs/:id
   */
  static async getLogById(req, res) {
    try {
      const { id } = req.params;

      const log = await AuditLog.findById(id)
        .populate('userId', 'name email role')
        .populate('agentId', 'firstName lastName email');

      if (!log) {
        return ResponseHandler.notFound(res, 'Audit log not found');
      }

      return ResponseHandler.success(res, 'Audit log retrieved successfully', { log });
    } catch (error) {
      logger.error('Get audit log error', { error: error.message });
      return ResponseHandler.serverError(res, 'Failed to get audit log', error);
    }
  }

  /**
   * Get audit logs for specific entity
   * GET /api/audit-logs/entity/:entityType/:entityId
   */
  static async getEntityLogs(req, res) {
    try {
      const { entityType, entityId } = req.params;

      const logs = await AuditLog.find({
        entityType,
        entityId,
      })
        .populate('userId', 'name email role')
        .populate('agentId', 'firstName lastName email')
        .sort({ createdAt: -1 });

      return ResponseHandler.success(res, 'Entity audit logs retrieved successfully', { logs });
    } catch (error) {
      logger.error('Get entity logs error', { error: error.message });
      return ResponseHandler.serverError(res, 'Failed to get entity logs', error);
    }
  }

  /**
   * Clear audit logs (Selective or Full)
   * DELETE /api/audit-logs/clear
   */
  static async clearAllLogs(req, res) {
    try {
      // Security check
      if (req.userRole !== 'SUPER_ADMIN') {
        return ResponseHandler.forbidden(res, 'Only SuperAdmins can perform log maintenance');
      }

      const { olderThan } = req.query; // in days
      let query = {};
      let message = 'All audit logs cleared successfully';

      if (olderThan) {
        const days = parseInt(olderThan);
        if (isNaN(days) || days < 0) {
          return ResponseHandler.badRequest(res, 'Invalid olderThan parameter');
        }
        
        const cutoffDate = new Date();
        cutoffDate.setDate(cutoffDate.getDate() - days);
        query = { createdAt: { $lt: cutoffDate } };
        message = `Audit logs older than ${days} days cleared successfully`;
      }

      const result = await AuditLog.deleteMany(query);

      logger.info('Audit logs cleared', { 
        clearedBy: req.userId, 
        olderThan: olderThan || 'ALL',
        count: result.deletedCount 
      });

      return ResponseHandler.success(res, message, { count: result.deletedCount });
    } catch (error) {
      logger.error('Clear audit logs error', { error: error.message });
      return ResponseHandler.serverError(res, 'Failed to clear audit logs', error);
    }
  }
}

module.exports = AuditLogController;
