const { CommissionRule, Commission, Agent, Counsellor, Course, University } = require('../models');
const { COMMISSION_TYPE, COMMISSION_PRIORITY } = require('../utils/constants');
const logger = require('../utils/logger');
const mongoose = require('mongoose');

class CommissionService {
  /**
   * Calculate commission based on priority rules
   * Priority: 1. (Agent/Counsellor)+Course, 2. (Agent/Counsellor)+University, 3. Course Default, 4. University Default
   */
  static async calculateCommission(entityId, entityType, courseId, universityId, tuitionFee) {
    try {
      logger.info('Calculating commission', { entityId, entityType, courseId, universityId, tuitionFee });

      const entityField = entityType === 'COUNSELLOR' ? 'counsellorId' : 'agentId';

      // Priority 1: Entity + Course specific
      let rule = await CommissionRule.findOne({
        [entityField]: entityId,
        courseId: courseId,
        status: 'active',
      }).sort({ priority: -1 });

      if (rule) {
        return this.applyCommissionRule(rule, tuitionFee, 'ENTITY_COURSE');
      }

      // Priority 2: Entity + University specific
      rule = await CommissionRule.findOne({
        [entityField]: entityId,
        universityId: universityId,
        courseId: null,
        status: 'active',
      }).sort({ priority: -1 });

      if (rule) {
        return this.applyCommissionRule(rule, tuitionFee, 'ENTITY_UNIVERSITY');
      }

      // Priority 3: Course default (no agent/counsellor)
      rule = await CommissionRule.findOne({
        agentId: null,
        counsellorId: null,
        courseId: courseId,
        status: 'active',
      }).sort({ priority: -1 });

      if (rule) {
        return this.applyCommissionRule(rule, tuitionFee, 'COURSE_DEFAULT');
      }

      // Priority 4: University default (no agent/counsellor, no course)
      rule = await CommissionRule.findOne({
        agentId: null,
        counsellorId: null,
        universityId: universityId,
        courseId: null,
        status: 'active',
      }).sort({ priority: -1 });

      if (rule) {
        return this.applyCommissionRule(rule, tuitionFee, 'UNIVERSITY_DEFAULT');
      }

      // No commission rule found
      logger.warn('No commission rule found', { entityId, entityType, courseId, universityId });
      return {
        commissionAmount: 0,
        commissionType: null,
        commissionValue: 0,
        ruleId: null,
        priority: null,
      };
    } catch (error) {
      logger.error('Error calculating commission', { error: error.message, stack: error.stack });
      throw error;
    }
  }

  /**
   * Apply commission rule to calculate amount
   */
  static applyCommissionRule(rule, tuitionFee, priorityLabel) {
    let commissionAmount = 0;
    const type = rule.commission.type;
    const value = rule.commission.value;

    if (type === 'percentage') {
      commissionAmount = (tuitionFee * value) / 100;
    } else if (type === 'fixed') {
      commissionAmount = parseFloat(value);
    }

    return {
      commissionAmount: parseFloat(commissionAmount.toFixed(2)),
      commissionType: type,
      commissionValue: parseFloat(value),
      ruleId: rule._id,
      priority: priorityLabel,
    };
  }

  /**
   * Create commission rule
   */
  static async createRule(ruleData) {
    try {
      const rule = await CommissionRule.create(ruleData);
      logger.info('Commission rule created', { ruleId: rule._id });
      return rule;
    } catch (error) {
      logger.error('Error creating commission rule', { error: error.message });
      throw error;
    }
  }

  /**
   * Get entity's total earnings (Agent or Counsellor)
   */
  static async getEarnings(entityId, entityType) {
    try {
      const field = entityType === 'COUNSELLOR' ? 'counsellorId' : 'agentId';
      const id = new mongoose.Types.ObjectId(entityId);

      const stats = await Commission.aggregate([
        { $match: { [field]: id } },
        {
          $group: {
            _id: null,
            totalEarnings: { $sum: '$calculatedAmount' },
            pendingEarnings: {
              $sum: { $cond: [{ $eq: ['$status', 'pending'] }, '$calculatedAmount', 0] }
            },
            approvedEarnings: {
              $sum: { $cond: [{ $eq: ['$status', 'approved'] }, '$calculatedAmount', 0] }
            },
            paidEarnings: {
              $sum: { $cond: [{ $eq: ['$status', 'paid'] }, '$calculatedAmount', 0] }
            },
          }
        }
      ]);

      if (stats.length === 0) {
        return {
          totalEarnings: 0,
          pendingEarnings: 0,
          approvedEarnings: 0,
          paidEarnings: 0,
        };
      }

      return {
        totalEarnings: parseFloat(stats[0].totalEarnings.toFixed(2)),
        pendingEarnings: parseFloat(stats[0].pendingEarnings.toFixed(2)),
        approvedEarnings: parseFloat(stats[0].approvedEarnings.toFixed(2)),
        paidEarnings: parseFloat(stats[0].paidEarnings.toFixed(2)),
      };
    } catch (error) {
      logger.error('Error getting earnings', { entityId, entityType, error: error.message });
      throw error;
    }
  }
}

module.exports = CommissionService;
