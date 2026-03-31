const { Payout, Agent, Counsellor, User, Commission } = require('../models');
const ResponseHandler = require('../utils/responseHandler');
const CommissionService = require('../services/commissionService');
const AuditService = require('../services/auditService');
const emailService = require('../services/emailService');
const logger = require('../utils/logger');
const mongoose = require('mongoose');

class PayoutController {
  /**
   * Get all payouts
   * GET /api/payouts
   */
  static async getAllPayouts(req, res) {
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

      const payouts = await Payout.find(where)
        .populate('agentId', 'firstName lastName email companyName')
        .populate('counsellorId', 'firstName lastName email companyName')
        .populate('processedBy', 'id name email')
        .limit(parseInt(limit))
        .skip(skip)
        .sort({ createdAt: -1 });

      const count = await Payout.countDocuments(where);

      return ResponseHandler.paginated(res, 'Payouts retrieved successfully', payouts, {
        page: parseInt(page),
        limit: parseInt(limit),
        totalItems: count,
      });
    } catch (error) {
      logger.error('Get payouts error', { error: error.message });
      return ResponseHandler.serverError(res, 'Failed to get payouts', error);
    }
  }

  /**
   * Get earnings
   * GET /api/payouts/earnings
   */
  static async getEarnings(req, res) {
    try {
      let entityId = req.query.agent_id || req.query.counsellor_id;
      let entityType = req.query.agent_id ? 'AGENT' : 'COUNSELLOR';

      // Role-based overrides
      if (req.userRole === 'AGENT') {
        entityId = req.user.agent._id || req.user.agent.id;
        entityType = 'AGENT';
      } else if (req.userRole === 'COUNSELLOR') {
        entityId = req.user.counsellor._id || req.user.counsellor.id;
        entityType = 'COUNSELLOR';
      }

      if (!entityId) {
        return ResponseHandler.error(res, 'Agent or Counsellor ID is required');
      }

      const earnings = await CommissionService.getEarnings(entityId, entityType);

      return ResponseHandler.success(res, 'Earnings retrieved successfully', { earnings });
    } catch (error) {
      logger.error('Get earnings error', { error: error.message });
      return ResponseHandler.serverError(res, 'Failed to get earnings', error);
    }
  }

  /**
   * Request payout
   * POST /api/payouts/request
   */
  static async requestPayout(req, res) {
    try {
      const { amount, notes } = req.body;
      let entityId, entityType, entityName;

      if (req.userRole === 'AGENT') {
        entityId = req.user.agent._id || req.user.agent.id;
        entityType = 'AGENT';
        entityName = `${req.user.agent.firstName} ${req.user.agent.lastName}`;
      } else if (req.userRole === 'COUNSELLOR') {
        entityId = req.user.counsellor._id || req.user.counsellor.id;
        entityType = 'COUNSELLOR';
        entityName = `${req.user.counsellor.firstName} ${req.user.counsellor.lastName}`;
      } else {
        return ResponseHandler.forbidden(res, 'Only agents or counsellors can request payouts');
      }

      // Check approved earnings
      const earnings = await CommissionService.getEarnings(entityId, entityType);

      if (earnings.approvedEarnings < amount) {
        return ResponseHandler.error(res, 'Insufficient approved earnings for payout');
      }

      // Generate payout number
      const payoutNumber = `PAY-${Date.now()}-${entityId.toString().substring(0, 5)}`;

      const payoutData = {
        payout_number: payoutNumber,
        totalAmount: amount,
        status: 'pending',
        notes,
      };

      if (entityType === 'AGENT') {
        payoutData.agentId = entityId;
        payoutData.agentName = entityName;
      } else {
        payoutData.counsellorId = entityId;
        payoutData.counsellorName = entityName;
      }

      const payout = await Payout.create(payoutData);

      await AuditService.logCreate(
        req.user,
        'Payout',
        payout._id,
        payout.toJSON(),
        req,
        `Payout request of ${amount} submitted by ${entityName} (${entityType})`
      );

      logger.info('Payout requested', { payoutId: payout._id, entityId });

      return ResponseHandler.created(res, 'Payout request submitted successfully', { payout });
    } catch (error) {
      logger.error('Request payout error', { error: error.message });
      return ResponseHandler.serverError(res, 'Failed to request payout', error);
    }
  }

  /**
   * Approve payout
   * PUT /api/payouts/:id/approve
   */
  static async approvePayout(req, res) {
    try {
      const { id } = req.params;
      const { payment_reference, payment_method } = req.body;

      const payout = await Payout.findById(id)
        .populate('agentId')
        .populate('counsellorId');

      if (!payout) {
        return ResponseHandler.notFound(res, 'Payout not found');
      }

      if (payout.status !== 'pending') {
        return ResponseHandler.error(res, 'Payout cannot be approved (already processed)');
      }

      await payout.updateOne({
        status: 'processing',
        processedBy: req.userId,
        processedAt: new Date(),
        transactionId: payment_reference,
        paymentMethod: payment_method,
      });

      // Update related commissions to 'paid'
      const entityField = payout.agentId ? 'agentId' : 'counsellorId';
      const entityId = payout.agentId ? payout.agentId._id : payout.counsellorId._id;

      await Commission.updateMany(
        { [entityField]: entityId, status: 'approved' },
        { status: 'paid' }
      );

      // Final status update to completed
      await payout.updateOne({ status: 'completed' });

      // Send approval email (logic might need tailoring for counsellor)
      const recipient = payout.agentId || payout.counsellorId;
      // emailService.sendPayoutApprovedEmail(payout, recipient, recipient.user); // Assuming user is populated or available

      await AuditService.logApprove(
        req.user,
        'Payout',
        payout._id,
        { approvedBy: req.userId },
        req,
        `Payout ID ${id} (${payout.payout_number}) approved and completed by ${req.user.name || req.user.email}`
      );

      logger.info('Payout approved and completed', { payoutId: id });

      return ResponseHandler.success(res, 'Payout approved successfully', { payout });
    } catch (error) {
      logger.error('Approve payout error', { error: error.message });
      return ResponseHandler.serverError(res, 'Failed to approve payout', error);
    }
  }

  /**
   * Reject payout
   * PUT /api/payouts/:id/reject
   */
  static async rejectPayout(req, res) {
    try {
      const { id } = req.params;
      const { notes } = req.body;

      const payout = await Payout.findById(id);
      if (!payout) {
        return ResponseHandler.notFound(res, 'Payout not found');
      }

      await payout.updateOne({
        status: 'failed',
        processedBy: req.userId,
        processedAt: new Date(),
        notes,
      });

      await AuditService.logReject(
        req.user,
        'Payout',
        payout._id,
        { rejectedBy: req.userId, notes },
        req,
        `Payout ID ${id} (${payout.payout_number}) rejected by ${req.user.name || req.user.email}. Reason: ${notes || 'No notes provided'}`
      );

      logger.info('Payout rejected', { payoutId: id });

      return ResponseHandler.success(res, 'Payout rejected', { payout });
    } catch (error) {
      logger.error('Reject payout error', { error: error.message });
      return ResponseHandler.serverError(res, 'Failed to reject payout', error);
    }
  }

  /**
   * Mark payout as paid (same as approve but simplified)
   */
  static async markAsPaid(req, res) {
    return this.approvePayout(req, res);
  }
}

module.exports = PayoutController;
