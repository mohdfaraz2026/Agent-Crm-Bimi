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
      const totalApplications = await Application.countDocuments({ isDeleted: { $ne: true } });
      const totalAgents = await Agent.countDocuments({ approvalStatus: 'approved', isDeleted: { $ne: true } });
      const totalStudents = await Student.countDocuments({ isDeleted: { $ne: true } });
      const totalUniversities = await University.countDocuments({ status: 'active' });
      const totalCourses = await Course.countDocuments({ status: 'active' });
      
      // Additional stats for Super Admin
      let totalCounsellors = 0;
      let totalAdminStaff = 0;
      if (isSuperAdmin) {
        totalCounsellors = await Counsellor.countDocuments({ status: 'active' });
        totalAdminStaff = await User.countDocuments({ role: 'ADMIN' });
      }

      // Application Stages Breakdown
      const applicationsByStatusRaw = await Application.aggregate([
        { $match: { isDeleted: { $ne: true } } },
        { $group: { _id: '$stage', count: { $sum: 1 } } }
      ]);

      const applicationsByStatus = applicationsByStatusRaw.reduce((acc, item) => {
        const stage = item._id || 'Pending';
        acc[stage] = item.count;
        return acc;
      }, {});

      // Regional Distribution (States)
      const stateDistributionRaw = await Student.aggregate([
        { $match: { isDeleted: { $ne: true } } },
        { $group: { _id: '$state', count: { $sum: 1 } } },
        { $sort: { count: -1 } },
        { $limit: 10 }
      ]);
      const stateDistribution = stateDistributionRaw.map(item => ({
        name: item._id || 'Unknown',
        value: item.count
      }));

      // Application Trend (Last 6 Months)
      const sixMonthsAgo = new Date();
      sixMonthsAgo.setMonth(sixMonthsAgo.getMonth() - 5);
      sixMonthsAgo.setDate(1);
      sixMonthsAgo.setHours(0, 0, 0, 0);

      const trendRaw = await Application.aggregate([
        { $match: { createdAt: { $gte: sixMonthsAgo }, isDeleted: { $ne: true } } },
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
        
        const trendEntry = trendRaw.find(t => t._id.month === month && t._id.year === year);
        applicationTrend.push({
          name: monthNames[d.getMonth()],
          applications: trendEntry ? trendEntry.count : 0
        });
      }

      // --- AGENT DISTRIBUTION LOGIC (FULL SYSTEM DATA) ---
      // Get counts and metadata for ALL agents with students
      const studentsByAgent = await Student.aggregate([
        { $match: { agentId: { $ne: null }, isDeleted: { $ne: true } } },
        {
          $lookup: {
            from: 'agents',
            localField: 'agentId',
            foreignField: '_id',
            as: 'agentInfo'
          }
        },
        { $unwind: '$agentInfo' },
        { 
          $match: { 
            'agentInfo.isDeleted': { $ne: true },
            'agentInfo.approvalStatus': 'approved'
          } 
        },
        { $group: { _id: '$agentId', count: { $sum: 1 }, agentInfo: { $first: '$agentInfo' } } },
        { $sort: { count: -1 } },
        {
          $project: {
            count: 1,
            name: { 
              $cond: [
                { $and: [{ $ne: ["$agentInfo.companyName", ""] }, { $ne: ["$agentInfo.companyName", null] }] },
                { $concat: ["$agentInfo.companyName", " (", "$agentInfo.firstName", " ", { $ifNull: ["$agentInfo.lastName", ""] }, ")"] }, 
                { $trim: { input: { $concat: ["$agentInfo.firstName", " ", { $ifNull: ["$agentInfo.lastName", ""] }] } } }
              ]
            }
          }
        }
      ]);

      const activeAgentsCount = studentsByAgent.filter(a => a.count >= 5).length;
      const moderateAgentsCount = studentsByAgent.filter(a => a.count >= 2 && a.count <= 4).length;
      const atLeastOneStudentAgentsCount = studentsByAgent.length;
      
      // Zero student agents are also part of the general population
      const approvedAgentsCount = await Agent.countDocuments({ approvalStatus: 'approved', isDeleted: { $ne: true } });
      const zeroStudentAgentsCount = Math.max(0, approvedAgentsCount - atLeastOneStudentAgentsCount);
      const inactiveAgentsCount = zeroStudentAgentsCount + studentsByAgent.filter(a => a.count <= 1).length;
      // --- END FULL SYSTEM LOGIC ---

      // Payout Stats
      const pendingPayoutsCount = await Payout.countDocuments({ status: 'pending' });
      const paidPayoutsCount = await Payout.countDocuments({ status: 'paid' });
      
      const pendingAgents = await Agent.countDocuments({ approvalStatus: 'pending', isDeleted: { $ne: true } });

      // Recent Activity
      const recentApplications = await Application.find({ isDeleted: { $ne: true } })
        .limit(5)
        .sort({ createdAt: -1 })
        .populate('studentId', 'firstName lastName email')
        .populate('recruitmentAgentId', 'companyName firstName lastName');

      const recentActivity = await AuditLog.find()
        .limit(10)
        .sort({ createdAt: -1 })
        .populate('userId', 'firstName lastName role');

      const stats = {
        totalApplications,
        totalAgents,
        totalStudents,
        activeAgents: activeAgentsCount,
        moderateAgents: moderateAgentsCount,
        inactiveAgents: inactiveAgentsCount,
        totalUniversities,
        totalCourses,
        totalCounsellors,
        totalAdminStaff,
        pendingPayoutsCount,
        paidPayoutsCount,
        pendingAgents,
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
      return ResponseHandler.serverError(res, 'Failed to get admin dashboard stats', error);
    }
  }

  /**
   * Helper to calculate date intervals for performance tracking
   */
  static getPerformanceIntervals() {
    const now = new Date();
    
    // Today
    const todayStart = new Date(now);
    todayStart.setHours(0, 0, 0, 0);

    // This Week (starting Monday)
    const thisWeekStart = new Date(now);
    const day = thisWeekStart.getDay();
    const diff = thisWeekStart.getDate() - day + (day === 0 ? -6 : 1); 
    thisWeekStart.setDate(diff);
    thisWeekStart.setHours(0, 0, 0, 0);

    // Last Week
    const lastWeekStart = new Date(thisWeekStart);
    lastWeekStart.setDate(lastWeekStart.getDate() - 7);
    const lastWeekEnd = new Date(thisWeekStart);

    // This Month
    const thisMonthStart = new Date(now.getFullYear(), now.getMonth(), 1);

    // Last Month
    const lastMonthStart = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    const lastMonthEnd = new Date(now.getFullYear(), now.getMonth(), 0, 23, 59, 59, 999);

    // This Year
    const thisYearStart = new Date(now.getFullYear(), 0, 1);

    // Last Year
    const lastYearStart = new Date(now.getFullYear() - 1, 0, 1);
    const lastYearEnd = new Date(now.getFullYear() - 1, 11, 31, 23, 59, 59, 999);

    return {
      todayStart, thisWeekStart, lastWeekStart, lastWeekEnd,
      thisMonthStart, lastMonthStart, lastMonthEnd,
      thisYearStart, lastYearStart, lastYearEnd
    };
  }

  /**
   * Get agent student performance
   * GET /api/dashboard/agent-performance
   */
  static async getAgentPerformance(req, res) {
    try {
      const page = parseInt(req.query.page) || 1;
      const limit = parseInt(req.query.limit) || 25;
      const skip = (page - 1) * limit;

      const intervals = DashboardController.getPerformanceIntervals();
      const { 
        todayStart, thisWeekStart, lastWeekStart, lastWeekEnd, 
        thisMonthStart, lastMonthStart, lastMonthEnd, 
        thisYearStart, lastYearStart, lastYearEnd 
      } = intervals;

      // Aggregation Pipeline for Agent Table
      const agentAggregation = [
        { 
          $match: { 
            isDeleted: { $ne: true }, 
            agentId: { $ne: null } 
          } 
        },
        {
          $group: {
            _id: '$agentId',
            today: { $sum: { $cond: [{ $gte: ['$createdAt', todayStart] }, 1, 0] } },
            thisWeek: { $sum: { $cond: [{ $gte: ['$createdAt', thisWeekStart] }, 1, 0] } },
            lastWeek: { $sum: { $cond: [{ $and: [{ $gte: ['$createdAt', lastWeekStart] }, { $lt: ['$createdAt', lastWeekEnd] }] }, 1, 0] } },
            thisMonth: { $sum: { $cond: [{ $gte: ['$createdAt', thisMonthStart] }, 1, 0] } },
            lastMonth: { $sum: { $cond: [{ $and: [{ $gte: ['$createdAt', lastMonthStart] }, { $lt: ['$createdAt', lastMonthEnd] }] }, 1, 0] } },
            thisYear: { $sum: { $cond: [{ $gte: ['$createdAt', thisYearStart] }, 1, 0] } },
            lastYear: { $sum: { $cond: [{ $and: [{ $gte: ['$createdAt', lastYearStart] }, { $lt: ['$createdAt', lastYearEnd] }] }, 1, 0] } },
            total: { $sum: 1 }
          }
        },
        {
          $lookup: {
            from: 'agents',
            localField: '_id',
            foreignField: '_id',
            as: 'agentInfo'
          }
        },
        { $unwind: '$agentInfo' },
        { $match: { 'agentInfo.isDeleted': { $ne: true } } },
        {
          $project: {
            _id: 1,
            agentName: { $trim: { input: { $concat: ['$agentInfo.firstName', ' ', { $ifNull: ['$agentInfo.lastName', ''] }] } } },
            companyName: { $ifNull: ['$agentInfo.companyName', 'Unknown Company'] },
            today: 1,
            thisWeek: 1,
            lastWeek: 1,
            thisMonth: 1,
            lastMonth: 1,
            thisYear: 1,
            lastYear: 1,
            total: 1
          }
        },
        { $sort: { total: -1 } }
      ];

      const totalAgentsCount = await Student.aggregate([
        { $match: { agentId: { $ne: null }, isDeleted: { $ne: true } } },
        { $group: { _id: '$agentId' } },
        { $count: 'count' }
      ]);
      const totalAgents = totalAgentsCount.length > 0 ? totalAgentsCount[0].count : 0;

      const agents = await Student.aggregate([
        ...agentAggregation,
        { $skip: skip },
        { $limit: limit }
      ]);

      // Summary indicators (Overall for all students)
      const summaryAggregation = await Student.aggregate([
        { $match: { isDeleted: { $ne: true } } },
        {
          $group: {
            _id: null,
            today: { $sum: { $cond: [{ $gte: ['$createdAt', todayStart] }, 1, 0] } },
            thisWeek: { $sum: { $cond: [{ $gte: ['$createdAt', thisWeekStart] }, 1, 0] } },
            lastWeek: { $sum: { $cond: [{ $and: [{ $gte: ['$createdAt', lastWeekStart] }, { $lt: ['$createdAt', lastWeekEnd] }] }, 1, 0] } },
            thisMonth: { $sum: { $cond: [{ $gte: ['$createdAt', thisMonthStart] }, 1, 0] } },
            lastMonth: { $sum: { $cond: [{ $and: [{ $gte: ['$createdAt', lastMonthStart] }, { $lt: ['$createdAt', lastMonthEnd] }] }, 1, 0] } },
            thisYear: { $sum: { $cond: [{ $gte: ['$createdAt', thisYearStart] }, 1, 0] } },
            lastYear: { $sum: { $cond: [{ $and: [{ $gte: ['$createdAt', lastYearStart] }, { $lt: ['$createdAt', lastYearEnd] }] }, 1, 0] } },
            total: { $sum: 1 }
          }
        }
      ]);

      const summary = summaryAggregation.length > 0 ? summaryAggregation[0] : {
        today: 0, thisWeek: 0, lastWeek: 0, thisMonth: 0, lastMonth: 0, thisYear: 0, lastYear: 0, total: 0
      };

      return ResponseHandler.success(res, 'Agent performance data retrieved successfully', {
        summary,
        agents,
        pagination: {
          total: totalAgents,
          page,
          limit,
          totalPages: Math.ceil(totalAgents / limit)
        }
      });
    } catch (error) {
      logger.error('Get agent performance error', { error: error.message });
      return ResponseHandler.serverError(res, 'Failed to get agent performance statistics', error);
    }
  }

  /**
   * Export all agent performance data (with optional date filtering)
   * GET /api/dashboard/agent-performance/export
   */
  static async exportAgentPerformance(req, res) {
    try {
      const { startDate, endDate } = req.query;
      
      // Base match filter
      const matchFilter = { 
        isDeleted: { $ne: true }, 
        agentId: { $ne: null } 
      };

      // Add custom date range if provided
      if (startDate || endDate) {
        matchFilter.createdAt = {};
        if (startDate) matchFilter.createdAt.$gte = new Date(startDate);
        if (endDate) {
          const end = new Date(endDate);
          end.setHours(23, 59, 59, 999);
          matchFilter.createdAt.$lte = end;
        }
      }

      // Aggregation Pipeline for Export (filtered by selected range)
      const agentAggregation = [
        { $match: matchFilter },
        {
          $group: {
            _id: '$agentId',
            total: { $sum: 1 }
          }
        },
        {
          $lookup: {
            from: 'agents',
            localField: '_id',
            foreignField: '_id',
            as: 'agentInfo'
          }
        },
        { $unwind: { path: '$agentInfo', preserveNullAndEmptyArrays: true } },
        {
          $project: {
            _id: 1,
            agentName: { $trim: { input: { $concat: ['$agentInfo.firstName', ' ', { $ifNull: ['$agentInfo.lastName', ''] }] } } },
            companyName: { $ifNull: ['$agentInfo.companyName', 'Unknown Company'] },
            agentEmail: { $ifNull: ['$agentInfo.email', 'N/A'] },
            agentPhone: { $ifNull: ['$agentInfo.phone', 'N/A'] },
            total: 1
          }
        },
        { $sort: { total: -1 } }
      ];

      const agents = await Student.aggregate(agentAggregation);

      return ResponseHandler.success(res, 'Agent performance data exported successfully', { agents });
    } catch (error) {
      logger.error('Export agent performance error', { error: error.message });
      return ResponseHandler.serverError(res, 'Failed to export agent performance data', error);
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

      // My students (either assigned or referred) - Exclude deleted
      let studentQuery = { isDeleted: { $ne: true } };
      if (isStaffOnly) {
        const staffId = req.userId.toString();
        const staffUniqueId = req.user.uniqueId;
        studentQuery.$or = [
          { addedBy: new mongoose.Types.ObjectId(staffId) },
          { referredBy: staffId }
        ];
        if (staffUniqueId) {
          studentQuery.$or.push({ referredBy: staffUniqueId });
        }
      } else {
        studentQuery.$or = [
          isAgent ? { agentId: entityId } : { counsellorId: entityId },
          { referredBy: entityIdString }
        ];
        if (entityUniqueId) {
          studentQuery.$or.push({ referredBy: entityUniqueId });
        }
      }

      const myStudents = await Student.countDocuments(studentQuery);

      // Get all student IDs for this entity to find applications more inclusively
      const studentIds = await Student.find(studentQuery).distinct('_id');

      // My applications (All applications where the agent/counsellor is linked OR applications for their students)
      const applicationQuery = { isDeleted: { $ne: true } };
      if (isStaffOnly) {
        applicationQuery.studentId = { $in: studentIds };
      } else {
        applicationQuery.$or = [
          isAgent ? { recruitmentAgentId: entityId } : { recruitmentCounsellorId: entityId },
          { studentId: { $in: studentIds } }
        ];
      }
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
          { 
            $match: { 
              agentId: entityId,
              isDeleted: { $ne: true }
            } 
          },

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
