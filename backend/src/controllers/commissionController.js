const { Commission, CommissionRule, Application, Agent, Counsellor, User } = require('../models');
const ResponseHandler = require('../utils/responseHandler');
const CommissionService = require('../services/commissionService');
const AuditService = require('../services/auditService');
const logger = require('../utils/logger');
const mongoose = require('mongoose');

class CommissionController {
  /**
   * Get all commissions
   * GET /api/commissions
   */
  static async getAllCommissions(req, res) {
    try {
      const { page = 1, limit = 10, agent_id, counsellor_id, status } = req.query;
      const skip = (page - 1) * limit;

      const where = {};
      if (agent_id) where.agentId = agent_id;
      if (counsellor_id) where.counsellorId = counsellor_id;
      if (status) where.status = status;

      // Role-based filtering
      if (req.userRole === 'AGENT') {
        where.agentId = req.user.agent._id || req.user.agent.id;
      } else if (req.userRole === 'COUNSELLOR') {
        where.counsellorId = req.user.counsellor._id || req.user.counsellor.id;
      }

      const commissions = await Commission.find(where)
        .populate({
          path: 'applicationId',
          populate: ['studentId', 'courseId', 'universityId']
        })
        .populate('agentId', 'firstName lastName email companyName')
        .populate('counsellorId', 'firstName lastName email companyName')
        .limit(parseInt(limit))
        .skip(skip)
        .sort({ createdAt: -1 });

      const count = await Commission.countDocuments(where);

      return ResponseHandler.paginated(res, 'Commissions retrieved successfully', commissions, {
        page: parseInt(page),
        limit: parseInt(limit),
        totalItems: count,
      });
    } catch (error) {
      logger.error('Get commissions error', { error: error.message });
      return ResponseHandler.serverError(res, 'Failed to get commissions', error);
    }
  }

  /**
   * Get commission rules
   * GET /api/commissions/rules
   */
  static async getRules(req, res) {
    try {
      const { agent_id, counsellor_id, university_id, course_id } = req.query;

      const where = { status: 'active' };
      if (agent_id) where.agentId = agent_id;
      if (counsellor_id) where.counsellorId = counsellor_id;
      if (university_id) where.universityId = university_id;
      if (course_id) where.courseId = course_id;

      const rules = await CommissionRule.find(where)
        .populate('agentId', 'firstName lastName companyName')
        .populate('counsellorId', 'firstName lastName companyName')
        .populate('universityId', 'name')
        .populate('courseId', 'name')
        .sort({ priority: -1 });

      return ResponseHandler.success(res, 'Commission rules retrieved successfully', { rules });
    } catch (error) {
      logger.error('Get commission rules error', { error: error.message });
      return ResponseHandler.serverError(res, 'Failed to get commission rules', error);
    }
  }

  /**
   * Create commission rule
   * POST /api/commissions/rules
   */
  static async createRule(req, res) {
    try {
      const { agent_id, counsellor_id, university_id, course_id, commission_type, commission_value, priority } = req.body;

      const ruleData = {
        universityId: university_id,
        courseId: course_id,
        commission: {
          type: commission_type || 'percentage',
          value: commission_value,
        },
        priority: priority || 0,
        status: 'active',
      };

      if (agent_id) ruleData.agentId = agent_id;
      if (counsellor_id) ruleData.counsellorId = counsellor_id;

      const rule = await CommissionService.createRule(ruleData);

      await AuditService.logCreate(
        req.user,
        'CommissionRule',
        rule._id,
        rule.toJSON(),
        req,
        `Commission rule created for university ID ${university_id} at ${commission_value}${commission_type === 'percentage' ? '%' : ' fixed'} by ${req.user.name || req.user.email}`
      );

      logger.info('Commission rule created', { ruleId: rule._id });

      return ResponseHandler.created(res, 'Commission rule created successfully', { rule });
    } catch (error) {
      logger.error('Create commission rule error', { error: error.message });
      return ResponseHandler.serverError(res, 'Failed to create commission rule', error);
    }
  }

  /**
   * Update commission rule
   * PUT /api/commissions/rules/:id
   */
  static async updateRule(req, res) {
    try {
      const { id } = req.params;
      const updateData = req.body;

      // Map incoming fields to schema
      const mappedData = {};
      if (updateData.commission_type || updateData.commission_value) {
        mappedData.commission = {
          type: updateData.commission_type,
          value: updateData.commission_value
        };
      }
      if (updateData.status) mappedData.status = updateData.status;
      if (updateData.priority !== undefined) mappedData.priority = updateData.priority;

      const rule = await CommissionRule.findByIdAndUpdate(id, mappedData, { new: true });
      if (!rule) {
        return ResponseHandler.notFound(res, 'Commission rule not found');
      }

      const oldRule = await CommissionRule.findById(id);
      await AuditService.logUpdate(
        req.user,
        'CommissionRule',
        rule._id,
        oldRule.toJSON(),
        rule.toJSON(),
        req,
        `Commission rule ID ${id} updated by ${req.user.name || req.user.email}`
      );

      logger.info('Commission rule updated', { ruleId: id });

      return ResponseHandler.success(res, 'Commission rule updated successfully', { rule });
    } catch (error) {
      logger.error('Update commission rule error', { error: error.message });
      return ResponseHandler.serverError(res, 'Failed to update commission rule', error);
    }
  }

  /**
   * Delete commission rule
   * DELETE /api/commissions/rules/:id
   */
  static async deleteRule(req, res) {
    try {
      const { id } = req.params;

      const rule = await CommissionRule.findById(id);
      if (!rule) {
        return ResponseHandler.notFound(res, 'Commission rule not found');
      }

      await AuditService.logDelete(
        req.user,
        'CommissionRule',
        id,
        rule.toJSON(),
        req,
        `Commission rule ID ${id} deleted by ${req.user.name || req.user.email}`
      );
      await rule.deleteOne();

      logger.info('Commission rule deleted', { ruleId: id });

      return ResponseHandler.success(res, 'Commission rule deleted successfully');
    } catch (error) {
      logger.error('Delete commission rule error', { error: error.message });
      return ResponseHandler.serverError(res, 'Failed to delete commission rule', error);
    }
  }

  /**
   * Approve commission
   * PUT /api/commissions/:id/approve
   */
  static async approveCommission(req, res) {
    try {
      const { id } = req.params;

      const commission = await Commission.findById(id);
      if (!commission) {
        return ResponseHandler.notFound(res, 'Commission not found');
      }

      await commission.updateOne({
        status: 'approved',
        approvedBy: req.userId,
        approvedAt: new Date(),
      });

      await AuditService.logApprove(
        req.user,
        'Commission',
        commission._id,
        { approvedBy: req.userId },
        req,
        `Commission ID ${id} approved by ${req.user.name || req.user.email}`
      );

      logger.info('Commission approved', { commissionId: id });

      return ResponseHandler.success(res, 'Commission approved successfully', { commission });
    } catch (error) {
      logger.error('Approve commission error', { error: error.message });
      return ResponseHandler.serverError(res, 'Failed to approve commission', error);
    }
  }
}

module.exports = CommissionController;
