const mongoose = require('mongoose');
const { Application, Agent, AgentStaff, Student, University, Course, Commission, Payout, User, Counsellor, AuditLog } = require('../models');
const ResponseHandler = require('../utils/responseHandler');
const logger = require('../utils/logger');

class DashboardController {
  /**
   * Get admin dashboard stats
   * GET /api/dashboard/admin
   */
  static async getAdminStats(req, res) {
    try {
      const isSuperAdmin = req.user.role === 'SUPER_ADMIN';

      // Total counts - Basic stats for all admins
      const totalApplications = await Application.countDocuments();
      const totalAgents = await Agent.countDocuments({ approvalStatus: 'approved' });
      const totalStudents = await Student.countDocuments();
      const totalUniversities = await University.countDocuments({ status: 'active' });
      const totalCourses = await Course.countDocuments({ status: 'active' });

      // Agent Activity Status Calculation (Last 30 days)
      const thirtyDaysAgo = new Date();
      thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

      const approvedAgents = await Agent.find({ approvalStatus: 'approved' }).select('_id');
      const agentIds = approvedAgents.map(a => a._id);

      const agentAppCounts = await Application.aggregate([
        {
          $match: {
            recruitmentAgentId: { $in: agentIds },
            createdAt: { $gte: thirtyDaysAgo }
          }
        },
        { $group: { _id: '$recruitmentAgentId', count: { $sum: 1 } } }
      ]);

      const countsMap = agentAppCounts.reduce((acc, curr) => {
        acc[curr._id.toString()] = curr.count;
        return acc;
      }, {});

      let activeAgents = 0;
      let moderateAgents = 0;
      let inactiveAgents = 0;

      agentIds.forEach(id => {
        const count = countsMap[id.toString()] || 0;
        if (count >= 5) activeAgents++;
        else if (count >= 2) moderateAgents++;
        else inactiveAgents++;
      });

      // Extended counts - Only for Super Admin
      let totalAdminStaff = 0;
      let totalAgentStaff = 0;
      let totalCounsellors = 0;
      let pendingAgents = await Agent.countDocuments({ approvalStatus: 'pending' });
      let pendingCounsellors = 0;

      if (isSuperAdmin) {
        totalAdminStaff = await User.countDocuments({ role: 'ADMIN' });
        totalAgentStaff = await AgentStaff.countDocuments({ status: 'active' });
        totalCounsellors = await Counsellor.countDocuments({ approvalStatus: 'approved' });
        pendingCounsellors = await Counsellor.countDocuments({ approvalStatus: 'pending' });
      }

      // Applications by status using aggregation
      const applicationsByStatusRaw = await Application.aggregate([
        { $group: { _id: '$stage', count: { $sum: 1 } } }
      ]);

      const applicationsByStatus = applicationsByStatusRaw.reduce((acc, item) => {
        acc[item._id] = item.count;
        return acc;
      }, {});

      // State distribution
      const stateDistributionRaw = await Student.aggregate([
        { $group: { _id: '$state', count: { $sum: 1 } } },
        { $sort: { count: -1 } },
        { $limit: 10 }
      ]);
      const stateDistribution = stateDistributionRaw.map(item => ({
        name: item._id || 'Unknown',
        value: item.count
      }));

      // Total revenue (commissions) - Super Admin only or refined? User asked for Super Admin panel parity.
      // Let's keep revenue/payouts for Super Admin for now as they are sensitive.
      let totalRevenue = 0;
      let pendingPayoutsAmount = 0;

      const pendingPayoutsCount = await Payout.countDocuments({ status: 'pending' });
      const paidPayoutsCount = await Payout.countDocuments({ status: 'paid' });

      if (isSuperAdmin) {
        const revenueRaw = await Commission.aggregate([
          { $group: { _id: null, total: { $sum: '$calculatedAmount' } } }
        ]);
        totalRevenue = revenueRaw.length > 0 ? revenueRaw[0].total : 0;

        const pendingPayoutsRaw = await Payout.aggregate([
          { $match: { status: 'pending' } },
          { $group: { _id: null, total: { $sum: '$totalAmount' } } }
        ]);
        pendingPayoutsAmount = pendingPayoutsRaw.length > 0 ? pendingPayoutsRaw[0].total : 0;
      }

      // Application Trend (last 6 months)
      const sixMonthsAgo = new Date();
      sixMonthsAgo.setMonth(sixMonthsAgo.getMonth() - 5);
      sixMonthsAgo.setDate(1);
      sixMonthsAgo.setHours(0, 0, 0, 0);

      const trendResults = await Application.aggregate([
        { $match: { createdAt: { $gte: sixMonthsAgo } } },
        {
          $group: {
            _id: {
              month: { $month: "$createdAt" },
              year: { $year: "$createdAt" }
            },
            count: { $sum: 1 }
          }
        },
        { $sort: { "_id.year": 1, "_id.month": 1 } }
      ]);

      const monthNames = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "July", "Aug", "Sep", "Oct", "Nov", "Dec"];
      const applicationTrend = [];

      for (let i = 0; i < 6; i++) {
        const d = new Date();
        d.setMonth(d.getMonth() - (5 - i));
        const month = d.getMonth() + 1;
        const year = d.getFullYear();

        const trendEntry = trendResults.find(r => r._id.month === month && r._id.year === year);
        applicationTrend.push({
          name: monthNames[month - 1],
          applications: trendEntry ? trendEntry.count : 0
        });
      }

      // Recent applications
      const recentApplications = await Application.find()
        .limit(10)
        .sort({ createdAt: -1 })
        .populate('studentId', 'firstName lastName email')
        .populate('recruitmentAgentId', 'firstName lastName email uniqueId')
        .populate('recruitmentCounsellorId', 'firstName lastName email uniqueId');

      // Students by Agent - Aggregation with Company Name / Full Name logic
      const studentsByAgent = await Student.aggregate([
        { $match: { agentId: { $ne: null }, isDeleted: false } },
        { $group: { _id: '$agentId', count: { $sum: 1 } } },
        { $sort: { count: -1 } },
        {
          $lookup: {
            from: 'agents',
            localField: '_id',
            foreignField: '_id',
            as: 'agentDetails'
          }
        },
        { $unwind: '$agentDetails' },
        {
          $project: {
            _id: 0,
            name: {
              $cond: [
                { $and: [{ $ne: ['$agentDetails.companyName', ''] }, { $ne: ['$agentDetails.companyName', null] }] },
                '$agentDetails.companyName',
                {
                  $trim: {
                    input: {
                      $concat: [
                        { $ifNull: ['$agentDetails.firstName', 'Agent'] },
                        ' ',
                        { $ifNull: ['$agentDetails.lastName', ''] }
                      ]
                    }
                  }
                }
              ]
            },
            count: 1
          }
        }
      ]);

      // Recent activity - Super Admin only
      let recentActivity = [];
      if (isSuperAdmin) {
        recentActivity = await AuditLog.find()
          .sort({ createdAt: -1 })
          .limit(10)
          .populate('userId', 'firstName lastName role')
          .populate('agentId', 'personalInfo.firstName personalInfo.lastName')
          .populate('studentId', 'firstName lastName');
      }

      const stats = {
        totalApplications,
        totalAgents,
        totalCounsellors,
        totalStudents,
        totalCourses,
        activeAgents,
        moderateAgents,
        inactiveAgents,
        totalAdminStaff,
        totalAgentStaff,
        totalRevenue,
        pendingPayouts: pendingPayoutsAmount,
        pendingPayoutsCount,
        paidPayoutsCount,
        pendingAgents,
        pendingCounsellors,
        applicationsByStatus,
        recentApplications,
        applicationTrend,
        stateDistribution,
        studentsByAgent,
        recentActivity,
      };

      return ResponseHandler.success(res, 'Admin dashboard stats retrieved successfully', stats);
    } catch (error) {
      logger.error('Get admin stats error', { error: error.message });
      return ResponseHandler.serverError(res, 'Failed to get admin stats', error);
    }
  }

  /**
   * Get agent dashboard stats
   * GET /api/dashboard/agent
   */
  static async getAgentStats(req, res) {
    try {
      const isAgent = req.userRole === 'AGENT' || req.userRole === 'AGENT_STAFF';
      const isCounsellor = req.userRole === 'COUNSELLOR' || req.userRole === 'COUNSELLOR_STAFF';

      // Resolve the main entity ID (Agent ID or Counsellor ID)
      let entityId;
      const isStaffOnly = req.userRole === 'AGENT_STAFF';
      if (req.userRole === 'AGENT_STAFF') {
        entityId = req.user.agent_id;
      } else if (req.userRole === 'COUNSELLOR_STAFF') {
        entityId = req.user.counsellor_id;
      } else {
        entityId = req.userId;
      }

      const entityIdString = entityId.toString();

      // Get unique ID for referral matching
      let entityUniqueId = null;
      if (isAgent) {
        const agentDoc = await Agent.findById(entityIdString).select('uniqueId').lean();
        entityUniqueId = agentDoc?.uniqueId;
      } else if (isCounsellor) {
        const counsellorDoc = await Counsellor.findById(entityIdString).select('uniqueId').lean();
        entityUniqueId = counsellorDoc?.uniqueId;
      }

      // My students (either assigned or referred)
      let studentQuery;
      if (isStaffOnly) {
        const staffId = req.userId.toString();
        const staffUniqueId = req.user.uniqueId;
        studentQuery = {
          $or: [
            { addedBy: new mongoose.Types.ObjectId(staffId) },
            { referredBy: staffId }
          ]
        };
        if (staffUniqueId) {
          studentQuery.$or.push({ referredBy: staffUniqueId });
        }
      } else {
        studentQuery = {
          $or: [
            isAgent ? { agentId: entityId } : { counsellorId: entityId },
            { referredBy: entityIdString }
          ]
        };
        if (entityUniqueId) {
          studentQuery.$or.push({ referredBy: entityUniqueId });
        }
      }

      const myStudents = await Student.countDocuments(studentQuery);

      // Get all student IDs for this entity to find applications more inclusively
      const studentIds = await Student.find(studentQuery).distinct('_id');

      // My applications (All applications where the agent/counsellor is linked OR applications for their students)
      const applicationQuery = isStaffOnly ? { studentId: { $in: studentIds } } : {
        $or: [
          isAgent ? { recruitmentAgentId: entityId } : { recruitmentCounsellorId: entityId },
          { studentId: { $in: studentIds } }
        ]
      };
      const myApplications = await Application.countDocuments(applicationQuery);

      // Applications by status
      const applicationsByStatusRaw = await Application.aggregate([
        { $match: applicationQuery },
        { $group: { _id: '$stage', count: { $sum: 1 } } }
      ]);

      const applicationsByStatus = applicationsByStatusRaw.reduce((acc, item) => {
        acc[item._id] = item.count;
        return acc;
      }, {});

      // Earnings - fix field name to calculatedAmount
      // Note: Counsellors might not have commissions in the same way, but we query if the model exists
      const earningsStats = await Commission.aggregate([
        {
          $match: isAgent ? { agentId: entityId } : { counsellorId: entityId }
        },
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
            pendingPayoutCount: {
              $sum: { $cond: [{ $eq: ['$status', 'pending'] }, 1, 0] }
            },
            paidPayoutCount: {
              $sum: { $cond: [{ $eq: ['$status', 'paid'] }, 1, 0] }
            }
          }
        }
      ]);

      const earnings = earningsStats.length > 0 ? earningsStats[0] : {
        totalEarnings: 0,
        pendingEarnings: 0,
        approvedEarnings: 0,
        paidEarnings: 0,
        pendingPayoutCount: 0,
        paidPayoutCount: 0
      };

      // Recent applications
      const recentApplications = await Application.find(applicationQuery)
        .limit(10)
        .sort({ createdAt: -1 })
        .populate('studentId', 'firstName lastName email');

      // Recent students
      const recentStudents = await Student.find(studentQuery)
        .limit(5)
        .sort({ createdAt: -1 })
        .select('firstName lastName email passportNumber nationality createdAt');

      // Application trend (last 6 months)
      const sixMonthsAgo = new Date();
      sixMonthsAgo.setMonth(sixMonthsAgo.getMonth() - 5);
      sixMonthsAgo.setDate(1);
      sixMonthsAgo.setHours(0, 0, 0, 0);

      const trendRaw = await Application.aggregate([
        {
          $match: {
            ...applicationQuery,
            createdAt: { $gte: sixMonthsAgo }
          }
        },
        {
          $group: {
            _id: {
              month: { $month: "$createdAt" },
              year: { $year: "$createdAt" }
            },
            count: { $sum: 1 }
          }
        },
        { $sort: { "_id.year": 1, "_id.month": 1 } }
      ]);

      const monthNames = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
      const applicationTrend = [];

      for (let i = 0; i < 6; i++) {
        const d = new Date();
        d.setMonth(d.getMonth() - (5 - i));
        const month = d.getMonth() + 1;
        const year = d.getFullYear();
        const monthName = monthNames[d.getMonth()];

        const trendItem = trendRaw.find(t => t._id.month === month && t._id.year === year);
        applicationTrend.push({
          name: monthName,
          applications: trendItem ? trendItem.count : 0
        });
      }

      // Staff Breakdowns (Mainly for Agent admins)
      let staffBreakdown = [];
      if (req.userRole === 'AGENT') {
        const staffCollection = 'agentstaffs';

        staffBreakdown = await Student.aggregate([
          { $match: { agentId: entityId } },
          {
            $group: {
              _id: "$addedBy",
              totalStudentsAdded: { $sum: 1 }
            }
          },
          {
            $lookup: {
              from: staffCollection,
              localField: "_id",
              foreignField: "_id",
              as: "staffDetails"
            }
          },
          {
            $project: {
              _id: 1,
              totalStudentsAdded: 1,
              staffName: { $concat: [{ $arrayElemAt: ["$staffDetails.firstName", 0] }, " ", { $arrayElemAt: ["$staffDetails.lastName", 0] }] },
              status: { $arrayElemAt: ["$staffDetails.status", 0] },
              staffEmail: { $arrayElemAt: ["$staffDetails.email", 0] }
            }
          }
        ]);
      }

      // State distribution
      const stateDistributionRaw = await Student.aggregate([
        { $match: studentQuery },
        { $group: { _id: '$state', count: { $sum: 1 } } },
        { $sort: { count: -1 } },
        { $limit: 10 }
      ]);
      const stateDistribution = stateDistributionRaw.map(item => ({
        name: item._id || 'Unknown',
        value: item.count
      }));

      const stats = {
        myStudents,
        myApplications,
        totalEarnings: earnings.totalEarnings,
        pendingEarnings: earnings.pendingEarnings,
        approvedEarnings: earnings.approvedEarnings,
        paidEarnings: earnings.paidEarnings,
        pendingPayoutCount: earnings.pendingPayoutCount,
        paidPayoutCount: earnings.paidPayoutCount,
        applicationsByStatus,
        recentApplications,
        recentStudents,
        applicationTrend,
        staffBreakdown,
        stateDistribution
      };

      return ResponseHandler.success(res, 'Stats retrieved successfully', stats);
    } catch (error) {
      logger.error('Get partner stats error', { error: error.message });
      return ResponseHandler.serverError(res, 'Failed to get stats', error);
    }
  }
  /**
   * Get student dashboard stats
   * GET /api/dashboard/student
   */
  static async getStudentStats(req, res) {
    try {
      const studentId = req.user.student?._id || req.user.id;

      // My applications
      const applications = await Application.find({ studentId })
        .sort({ createdAt: -1 })
        .populate('recruitmentAgentId', 'personalInfo.firstName personalInfo.lastName personalInfo.email agentId');

      // Applications by status
      const applicationsByStatus = applications.reduce((acc, app) => {
        acc[app.status] = (acc[app.status] || 0) + 1;
        return acc;
      }, {});

      const stats = {
        totalApplications: applications.length,
        applicationsByStatus,
        applications,
      };

      return ResponseHandler.success(res, 'Student dashboard stats retrieved successfully', stats);
    } catch (error) {
      logger.error('Get student stats error', { error: error.message });
      return ResponseHandler.serverError(res, 'Failed to get student stats', error);
    }
  }
}

module.exports = DashboardController;
