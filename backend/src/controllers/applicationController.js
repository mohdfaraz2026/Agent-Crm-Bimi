const { Application, Student, Counter, Counsellor, User, Notification, Agent } = require('../models');
const ResponseHandler = require('../utils/responseHandler');
const AuditService = require('../services/auditService');
const emailService = require('../services/emailService');
const StudentController = require('./studentController');
const logger = require('../utils/logger');
const mongoose = require('mongoose');
const path = require('path');
const fs = require('fs');

const getCounsellorAssignedDepartmentIds = async (req) => {
  let assignedDepartments = req.user?.assignedDepartments || [];

  if (!Array.isArray(assignedDepartments)) {
    assignedDepartments = [];
  }

  if (!assignedDepartments.length && req.userId) {
    const counsellor = await Counsellor.findById(req.userId).select('assignedDepartments').lean();
    assignedDepartments = counsellor?.assignedDepartments || [];
  }

  const normalizeDepartmentId = (value) => {
    if (!value) return '';
    if (typeof value === 'object') {
      const raw = value._id || value.id;
      return raw ? raw.toString() : '';
    }
    return value.toString();
  };

  return assignedDepartments
    .map(normalizeDepartmentId)
    .filter((id) => mongoose.Types.ObjectId.isValid(id));
};

const getCounsellorAssignedAgentIds = async (req) => {
  let assignedAgents = req.user?.assignedAgents || [];

  if (!Array.isArray(assignedAgents)) {
    assignedAgents = [];
  }

  if (!assignedAgents.length && req.userId) {
    const counsellor = await Counsellor.findById(req.userId).select('assignedAgents').lean();
    assignedAgents = counsellor?.assignedAgents || [];
  }

  const normalizeAgentId = (value) => {
    if (!value) return '';
    if (typeof value === 'object') {
      const raw = value._id || value.id;
      return raw ? raw.toString() : '';
    }
    return value.toString();
  };

  return assignedAgents
    .map(normalizeAgentId)
    .filter((id) => mongoose.Types.ObjectId.isValid(id));
};

const counsellorCanAccessDepartment = (assignedDepartmentIds, departmentRef) => {
  const departmentId = departmentRef ? departmentRef.toString() : '';
  return Boolean(departmentId && assignedDepartmentIds.includes(departmentId));
};

const counsellorIsAssignedToApplication = (application, counsellorId) => {
  const targetCounsellorId = counsellorId?.toString();
  if (!targetCounsellorId) return false;

  const assignedCounsellorIds = Array.isArray(application?.assignedCounsellorIds)
    ? application.assignedCounsellorIds.map((id) => id?.toString()).filter(Boolean)
    : [];
  if (assignedCounsellorIds.includes(targetCounsellorId)) return true;

  const legacyCounsellorId = application?.recruitmentCounsellorId
    ? application.recruitmentCounsellorId.toString()
    : '';
  return Boolean(legacyCounsellorId && legacyCounsellorId === targetCounsellorId);
};

const counsellorCanAccessByAssignedAgent = (assignedAgentIds, recruitmentAgentId) => {
  const agentId = recruitmentAgentId ? recruitmentAgentId.toString() : '';
  return Boolean(agentId && assignedAgentIds.includes(agentId));
};

const ensureCounsellorDepartmentAccess = async (req, application) => {
  if (req.userRole !== 'COUNSELLOR') return true;

  const assignedAgentIds = await getCounsellorAssignedAgentIds(req);
  const hasAgentAccess = counsellorCanAccessByAssignedAgent(assignedAgentIds, application?.recruitmentAgentId);
  if (hasAgentAccess) return true;

  const assignedDepartmentIds = await getCounsellorAssignedDepartmentIds(req);
  const hasDepartmentAccess = counsellorCanAccessDepartment(assignedDepartmentIds, application?.departmentRef);
  if (!hasDepartmentAccess) return false;
  return counsellorIsAssignedToApplication(application, req.userId);
};

const getStudentDocumentPath = (docInfo) => {
  if (!docInfo) return '';
  if (typeof docInfo === 'string') return docInfo.trim();
  if (typeof docInfo === 'object') {
    return String(docInfo.documentUrl || docInfo.path || docInfo.url || docInfo.filePath || docInfo.previewUrl || '').trim();
  }
  return '';
};

const STUDENT_DOCUMENT_LABELS = {
  photo: 'Student Photo',
  student_photo: 'Student Photo',
  idproof: 'Identity Proof',
  identity_proof: 'Identity Proof',
  marksheet_10: '10th Marksheet',
  marksheet_12: '12th Marksheet',
  resume: 'Student Resume',
  degreecertificate: 'Degree Certificate',
  degree_certificate: 'Degree Certificate',
  admission_letter: 'Admission Letter'
};

const getStudentDocumentDisplayName = (docKey) => {
  const normalizedKey = String(docKey || '').trim().toLowerCase();

  if (STUDENT_DOCUMENT_LABELS[normalizedKey]) {
    return STUDENT_DOCUMENT_LABELS[normalizedKey];
  }

  return normalizedKey
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (char) => char.toUpperCase()) || 'Document';
};

const getStudentDocumentOriginalName = (docKey, docInfo, docPath) => {
  const displayName = getStudentDocumentDisplayName(docKey);
  const extension = docPath ? path.extname(docPath) : '';

  if (extension) {
    return `${displayName}${extension}`;
  }

  if (docInfo && typeof docInfo === 'object') {
    const explicitName = String(docInfo.originalName || docInfo.fileName || docInfo.name || '').trim();
    if (explicitName) return explicitName;
  }

  return displayName;
};

const resolveStoredDocumentAbsolutePath = (docPath) => {
  if (!docPath) return '';

  const normalizedPath = String(docPath).replace(/\\/g, '/').replace(/^\/+/, '');
  const repoRoot = path.resolve(__dirname, '../../../');
  const backendRoot = path.resolve(__dirname, '../../');

  const candidates = [
    docPath,
    path.resolve(process.cwd(), normalizedPath),
    path.resolve(process.cwd(), '..', normalizedPath),
    path.resolve(repoRoot, normalizedPath),
    path.resolve(backendRoot, normalizedPath)
  ];

  return candidates.find((candidate) => candidate && fs.existsSync(candidate)) || '';
};

const getUserDisplayName = (user, fallback = 'User') => {
  if (!user || typeof user !== 'object') return fallback;
  const fullName = [user.firstName, user.lastName].filter(Boolean).join(' ').trim();
  return user.name || user.fullName || fullName || user.email || fallback;
};

const ACTIVE_APPLICATION_MATCH = { isDeleted: { $ne: true } };

class ApplicationController {
  static async getPendingStudents(req, res) {
    try {
      const { 
        page = 1, 
        limit = 10, 
        search, 
        role, 
        startDate, 
        endDate,
        country,
        state,
        city
      } = req.query;
      const skip = (parseInt(page) - 1) * parseInt(limit);
      const matchQuery = {};

      if (search) {
        const s = search.trim();
        matchQuery.$or = [
          { firstName: { $regex: s, $options: 'i' } },
          { lastName: { $regex: s, $options: 'i' } },
          { email: { $regex: s, $options: 'i' } },
          { phone: { $regex: s, $options: 'i' } },
          { uniqueId: { $regex: s, $options: 'i' } }
        ];
      }

      if (role && role !== 'All') {
        if (role === 'Direct') {
          matchQuery.referredBy = { $in: [null, ''] };
        } else if (role === 'Agent') {
          const agents = await Agent.find().select('_id uniqueId').lean();
          const targetIds = [];
          agents.forEach(a => {
            targetIds.push(a._id.toString());
            if (a.uniqueId) targetIds.push(a.uniqueId);
          });
          matchQuery.referredBy = { $in: targetIds };
        } else if (role === 'Admin' || role === 'Super Admin') {
          const mRole = role === 'Super Admin' ? 'SUPER_ADMIN' : 'ADMIN';
          const users = await User.find({ role: mRole }).select('_id uniqueId').lean();
          const targetIds = [];
          users.forEach(u => {
            targetIds.push(u._id.toString());
            if (u.uniqueId) targetIds.push(u.uniqueId);
          });
          matchQuery.referredBy = { $in: targetIds };
        } else if (role === 'Counsellor') {
          const counsellorsList = await Counsellor.find().select('_id uniqueId').lean();
          const targetIds = [];
          counsellorsList.forEach(c => {
            targetIds.push(c._id.toString());
            if (c.uniqueId) targetIds.push(c.uniqueId);
          });
          matchQuery.referredBy = { $in: targetIds };
        }
      }

      if (country) matchQuery.country = { $regex: new RegExp(`^${country}$`, 'i') };
      if (state) matchQuery.state = { $regex: new RegExp(`^${state}$`, 'i') };
      if (city) matchQuery.city = { $regex: new RegExp(`^${city}$`, 'i') };

      if (startDate || endDate) {
        matchQuery.createdAt = {};
        if (startDate) matchQuery.createdAt.$gte = new Date(startDate);
        if (endDate) {
          const eDate = new Date(endDate);
          eDate.setHours(23, 59, 59, 999);
          matchQuery.createdAt.$lte = eDate;
        }
      }

      const permissionMatch = {};
      if (req.userRole === 'AGENT') {
        const agentIdString = req.userId.toString();
        const agentId = new mongoose.Types.ObjectId(agentIdString);

        const agentDoc = await Agent.findById(agentIdString).select('uniqueId').lean();
        const agentUniqueId = agentDoc?.uniqueId;

        permissionMatch.$or = [
          { agentId: agentId },
          { referredBy: agentIdString }
        ];

        if (agentUniqueId) {
          permissionMatch.$or.push({ referredBy: agentUniqueId });
        }
      } else if (req.userRole === 'AGENT_STAFF') {
        const staffUniqueId = req.user.uniqueId;
        const staffId = req.userId.toString();

        permissionMatch.$or = [
          { addedBy: new mongoose.Types.ObjectId(staffId) },
          { referredBy: staffId }
        ];

        if (staffUniqueId) {
          permissionMatch.$or.push({ referredBy: staffUniqueId });
        }
      } else if (req.userRole === 'COUNSELLOR') {
        const counsellorIdString = req.userId.toString();
        const counsellorId = new mongoose.Types.ObjectId(counsellorIdString);

        const counsellorDoc = await Counsellor.findById(counsellorIdString).select('uniqueId').lean();
        const counsellorUniqueId = counsellorDoc?.uniqueId;

        permissionMatch.$or = [
          { counsellorId: counsellorId },
          { addedBy: counsellorId },
          { referredBy: counsellorIdString }
        ];

        if (counsellorUniqueId) {
          permissionMatch.$or.push({ referredBy: counsellorUniqueId });
        }
      }

      // Combine matchQuery (search/date) and permissionMatch using $and
      const finalMatch = { isCompleted: true };
      const andConditions = [];

      if (Object.keys(matchQuery).length > 0) {
        // Correctly apply all filters from matchQuery to finalMatch
        const { $or, createdAt, ...rest } = matchQuery;
        if ($or) andConditions.push({ $or });
        if (createdAt) finalMatch.createdAt = createdAt;
        Object.assign(finalMatch, rest);
      }

      if (Object.keys(permissionMatch).length > 0) {
        andConditions.push(permissionMatch);
      }

      if (andConditions.length > 0) {
        finalMatch.$and = andConditions;
      }

      const students = await Student.aggregate([
        {
          $match: finalMatch
        },
        {
          $lookup: {
            from: 'applications',
            let: { studentId: '$_id' },
            pipeline: [
              {
                $match: {
                  $expr: { $eq: ['$studentId', '$$studentId'] },
                  ...ACTIVE_APPLICATION_MATCH
                }
              }
            ],
            as: 'apps'
          }
        },
        {
          $addFields: {
            isApplied: { $gt: [{ $size: '$apps' }, 0] }
          }
        },
        // Only show students who haven't applied yet
        { $match: { isApplied: false } },
        { $project: { password: 0, apps: 0 } },
        { $skip: skip },
        { $limit: parseInt(limit) }
      ]);

      // Count total matching students for pagination metadata
      const totalStudentsCount = await Student.countDocuments(finalMatch);

      const pendingStudentsCount = await Student.aggregate([
        { $match: finalMatch },
        {
          $lookup: {
            from: 'applications',
            let: { studentId: '$_id' },
            pipeline: [
              {
                $match: {
                  $expr: { $eq: ['$studentId', '$$studentId'] },
                  ...ACTIVE_APPLICATION_MATCH
                }
              }
            ],
            as: 'apps'
          }
        },
        { $match: { 'apps.0': { $exists: false } } },
        { $count: "count" }
      ]);

      const totalItems = pendingStudentsCount[0]?.count || 0;

      // Resolve referrer names and roles using helper
      const referrerIds = students.map(s => s.referredBy).filter(Boolean);
      const referrerMap = await StudentController.resolveReferrerNames(referrerIds);

      // Map to frontend-friendly format matching StudentList and AppliedStudents
      const formattedStudents = students.map(student => {
        const refInfo = student.referredBy ? referrerMap[student.referredBy.toString()] : null;

        return {
          _id: student._id,
          id: student._id,
          studentId: student.studentId,
          uniqueId: student.uniqueId || 'N/A',
          firstName: student.firstName,
          lastName: student.lastName,
          name: `${student.firstName} ${student.lastName}`,
          email: student.email,
          mobile: student.phone,
          phone: student.phone,
          gender: student.gender,
          nationality: student.nationality,
          country: student.country,
          referredBy: student.referredBy,
          referredByName: refInfo ? refInfo.name : student.referredBy,
          referredByRole: refInfo ? refInfo.role : 'N/A',
          referrerEmail: refInfo ? refInfo.email : 'N/A',
          referrerUniqueId: refInfo ? refInfo.uniqueId : 'N/A',
          referrerObjectId: refInfo ? refInfo.objectId : null,
          addedBy: student.addedBy,
          isCompleted: student.isCompleted,
          documents: student.documents || {},
          createdAt: student.createdAt,
          updatedAt: student.updatedAt
        };
      });

      return ResponseHandler.paginated(res, 'Pending students retrieved successfully', formattedStudents, {
        page: parseInt(page),
        limit: parseInt(limit),
        totalItems: totalItems
      });
    } catch (error) {
      logger.error('Get Pending Students Error', { error: error.message });
      return ResponseHandler.serverError(res, 'Failed to fetch pending students', error);
    }
  }

  /**
   * Get Students with applications (Applied)
   * GET /api/applications/applied-students
   */
  static async getAppliedStudents(req, res) {
    try {
      const { 
        page = 1, 
        limit = 10, 
        search, 
        role, 
        startDate, 
        endDate,
        country,
        state,
        city,
        visaLetterStatus,
        offerLetterStatus,
        admissionLetterStatus
      } = req.query;
      const skip = (parseInt(page) - 1) * parseInt(limit);
      const matchQuery = {};

      if (search) {
        const s = search.trim();
        matchQuery.$or = [
          { firstName: { $regex: s, $options: 'i' } },
          { lastName: { $regex: s, $options: 'i' } },
          { email: { $regex: s, $options: 'i' } },
          { phone: { $regex: s, $options: 'i' } },
          { uniqueId: { $regex: s, $options: 'i' } }
        ];
      }

      if (startDate || endDate) {
        matchQuery.createdAt = {};
        if (startDate) matchQuery.createdAt.$gte = new Date(startDate);
        if (endDate) {
          const eDate = new Date(endDate);
          eDate.setHours(23, 59, 59, 999);
          matchQuery.createdAt.$lte = eDate;
        }
      }

      if (country) matchQuery.country = { $regex: new RegExp(`^${country}$`, 'i') };
      if (state) matchQuery.state = { $regex: new RegExp(`^${state}$`, 'i') };
      if (city) matchQuery.city = { $regex: new RegExp(`^${city}$`, 'i') };

      if (role && role !== 'All') {
        const roleCondition = await StudentController.getRoleFilterCondition(role);
        if (roleCondition) {
          Object.assign(matchQuery, roleCondition);
        }
      }

      // If Agent or Staff, only show their students (created directly OR referred)
      const permissionMatch = {};
      if (req.userRole === 'AGENT') {
        const agentIdString = req.userId.toString();
        const agentId = new mongoose.Types.ObjectId(agentIdString);

        const Agent = require('../models/Agent');
        const agentDoc = await Agent.findById(agentIdString).select('uniqueId').lean();
        const agentUniqueId = agentDoc?.uniqueId;

        permissionMatch.$or = [
          { agentId: agentId },
          { referredBy: agentIdString }
        ];

        if (agentUniqueId) {
          permissionMatch.$or.push({ referredBy: agentUniqueId });
        }
      } else if (req.userRole === 'AGENT_STAFF') {
        const staffUniqueId = req.user.uniqueId;
        const staffId = req.userId.toString();

        permissionMatch.$or = [
          { addedBy: new mongoose.Types.ObjectId(staffId) },
          { referredBy: staffId }
        ];

        if (staffUniqueId) {
          permissionMatch.$or.push({ referredBy: staffUniqueId });
        }
      } else if (req.userRole === 'COUNSELLOR') {
        const counsellorIdString = req.userId.toString();
        const counsellorId = new mongoose.Types.ObjectId(counsellorIdString);

        const Counsellor = require('../models/Counsellor');
        const counsellorDoc = await Counsellor.findById(counsellorIdString).select('uniqueId').lean();
        const counsellorUniqueId = counsellorDoc?.uniqueId;

        permissionMatch.$or = [
          { counsellorId: counsellorId },
          { addedBy: counsellorId },
          { referredBy: counsellorIdString }
        ];

        if (counsellorUniqueId) {
          permissionMatch.$or.push({ referredBy: counsellorUniqueId });
        }
      }

      // Combine matchQuery (search/date) and permissionMatch using $and
      const finalMatch = { isCompleted: true };
      const andConditions = [];

      if (Object.keys(matchQuery).length > 0) {
        if (matchQuery.$or) andConditions.push({ $or: matchQuery.$or });
        if (matchQuery.createdAt) finalMatch.createdAt = matchQuery.createdAt;
      }

      if (Object.keys(permissionMatch).length > 0) {
        andConditions.push(permissionMatch);
      }

      if (andConditions.length > 0) {
        finalMatch.$and = andConditions;
      }

      // Base aggregation pipeline
      const pipeline = [
        { $match: finalMatch },
        {
          $lookup: {
            from: 'applications',
            let: { studentId: '$_id' },
            pipeline: [
              {
                $match: {
                  $expr: { $eq: ['$studentId', '$$studentId'] },
                  ...ACTIVE_APPLICATION_MATCH
                }
              }
            ],
            as: 'applications'
          }
        },
        { $match: { 'applications.0': { $exists: true } } }
      ];

      // Add letter status filters to pipeline
      if (visaLetterStatus && visaLetterStatus !== 'All') {
        if (visaLetterStatus === 'Issued') {
          pipeline.push({ $match: { 'applications.visaLetter.0': { $exists: true } } });
        } else if (visaLetterStatus === 'Not Issued') {
          pipeline.push({ $match: { 'applications.visaLetter.0': { $exists: false } } });
        }
      }

      if (offerLetterStatus && offerLetterStatus !== 'All') {
        if (offerLetterStatus === 'Issued') {
          pipeline.push({ $match: { 'applications.offerLetter.0': { $exists: true } } });
        } else if (offerLetterStatus === 'Not Issued') {
          pipeline.push({ $match: { 'applications.offerLetter.0': { $exists: false } } });
        }
      }

      if (admissionLetterStatus && admissionLetterStatus !== 'All') {
        if (admissionLetterStatus === 'Issued') {
          pipeline.push({ $match: { 'documents.admission_letter': { $exists: true, $ne: null } } });
        } else if (admissionLetterStatus === 'Not Issued') {
          pipeline.push({ $match: { 'documents.admission_letter': { $exists: false } } });
        }
      }

      // Pagination and projected results
      const resultsPipeline = [
        ...pipeline,
        { $project: { password: 0 } },
        { $sort: { createdAt: -1 } },
        { $skip: skip },
        { $limit: parseInt(limit) }
      ];

      const students = await Student.aggregate(resultsPipeline);

      // Total count calculation
      const countPipeline = [
        ...pipeline,
        { $count: "count" }
      ];
      const totalAppliedCount = await Student.aggregate(countPipeline);

      const totalCount = totalAppliedCount[0]?.count || 0;

      // Resolve referrer names and roles using helper
      const referrerIds = students.map(s => s.referredBy).filter(Boolean);
      const referrerMap = await StudentController.resolveReferrerNames(referrerIds);

      // Map to frontend-friendly format matching StudentList
      const formattedStudents = students.map(student => {
        const refInfo = student.referredBy ? referrerMap[student.referredBy.toString()] : null;

        return {
          _id: student._id,
          id: student._id,
          studentId: student.studentId,
          uniqueId: student.uniqueId || 'N/A',
          firstName: student.firstName,
          lastName: student.lastName,
          name: `${student.firstName} ${student.lastName}`,
          email: student.email,
          mobile: student.phone,
          phone: student.phone,
          gender: student.gender,
          nationality: student.nationality,
          country: student.country,
          referredBy: student.referredBy,
          referredByName: refInfo ? refInfo.name : student.referredBy,
          referredByRole: refInfo ? refInfo.role : 'N/A',
          referrerEmail: refInfo ? refInfo.email : 'N/A',
          referrerUniqueId: refInfo ? refInfo.uniqueId : 'N/A',
          referrerObjectId: refInfo ? refInfo.objectId : null,
          addedBy: student.addedBy,
          applications: student.applications,
          applicationCount: student.applications ? student.applications.length : 0,
          documents: student.documents || {},
          createdAt: student.createdAt,
          updatedAt: student.updatedAt
        };
      });

      return ResponseHandler.paginated(res, 'Applied students retrieved successfully', formattedStudents, {
        page: parseInt(page),
        limit: parseInt(limit),
        totalItems: totalCount
      });
    } catch (error) {
      logger.error('Get Applied Students Error', { error: error.message });
      return ResponseHandler.serverError(res, 'Failed to fetch applied students', error);
    }
  }

  /**
   * Create new Application
   * POST /api/applications
   */
  static async createApplication(req, res) {
    try {
      const { studentId, programId, programSnapshot, notes } = req.body;

      // 1. Basic validation
      if (!studentId || !programId || !programSnapshot) {
        return ResponseHandler.badRequest(res, 'Missing required fields');
      }

      // 2. Authorization & Ownership Check
      const student = await Student.findById(studentId);
      if (!student) {
        return ResponseHandler.notFound(res, 'Student not found');
      }

      // Check if agent owns this student (either created directly OR referred)
      if (req.userRole === 'AGENT') {
        const agentIdString = req.userId.toString();
        const Agent = require('../models/Agent');
        const agentDoc = await Agent.findById(agentIdString).select('uniqueId').lean();
        const agentUniqueId = agentDoc?.uniqueId;

        const isOwner = student.agentId?.toString() === agentIdString;
        const isReferrer = student.referredBy?.toString() === agentIdString ||
          (agentUniqueId && student.referredBy === agentUniqueId);

        if (!isOwner && !isReferrer) {
          return ResponseHandler.forbidden(res, 'You can only apply for your own students');
        }
      } else if (req.userRole === 'AGENT_STAFF') {
        const staffUniqueId = req.user.uniqueId;
        const staffId = req.userId.toString();

        const isOwner = student.addedBy?.toString() === staffId;
        const isReferrer = student.referredBy?.toString() === staffId ||
          (staffUniqueId && student.referredBy === staffUniqueId);

        if (!isOwner && !isReferrer) {
          return ResponseHandler.forbidden(res, 'You can only apply for your own students');
        }
      } else if (req.userRole === 'COUNSELLOR') {
        // Counsellors can apply for any student now if they have "All Access" 
        // but we might want to log that they applied for a student they don't own.
        // For now, removing the restriction as requested.
      }

      // 3. Duplicate Check (Student + Program)
      const existingApp = await Application.findOne({ studentId, programId });
      if (existingApp) {
        return ResponseHandler.badRequest(res, 'Application already exists for this student and program');
      }

      // 3.5. Maximum Applications Limit Check
      const studentAppCount = await Application.countDocuments({ studentId });
      if (studentAppCount >= 3) {
        return ResponseHandler.badRequest(res, 'Maximum application limit reached (3 apps per student).');
      }

      // 4. Generate Application Number (APP-YYYY-XXXXX)
      const currentYear = new Date().getFullYear();
      const counterKey = `APP-${currentYear}`;

      // Ensure counter exists
      await Counter.findOneAndUpdate(
        { _id: counterKey },
        { $setOnInsert: { seq: 0 } },
        { upsert: true }
      );

      let isUnique = false;
      let applicationNo = '';

      while (!isUnique) {
        const counter = await Counter.findOneAndUpdate(
          { _id: counterKey },
          { $inc: { seq: 1 } },
          { new: true }
        );

        const seqNumber = counter.seq.toString().padStart(5, '0');
        applicationNo = `${counterKey}-${seqNumber}`;

        const exists = await Application.exists({ applicationNo });
        if (!exists) {
          isUnique = true;
        }
      }

      // 5. Create Application — use first DB stage as default
      const { Stage, SubStage } = require('../models');
      const firstStage = await Stage.findOne().sort({ order: 1 }).select('_id name').lean();

      let firstSubStage = null;
      if (firstStage) {
        firstSubStage = await SubStage.findOne({ stageId: firstStage._id })
          .sort({ order: 1 })
          .select('_id departmentId')
          .lean();
      }

      // 4. Resolve recruitment agent (for commissions and visibility)
      let recruitmentAgentId = null;
      if (req.userRole === 'AGENT') {
        recruitmentAgentId = req.userId;
      } else if (req.userRole === 'AGENT_STAFF') {
        recruitmentAgentId = req.user.agent_id;
      } else if (student.agentId) {
        recruitmentAgentId = student.agentId;
      } else if (student.referredBy) {
        // If student was referred, resolve the agent from the referral ID/UniqueId
        const Agent = require('../models/Agent');
        const isObjectId = mongoose.Types.ObjectId.isValid(student.referredBy);
        const agentDoc = await Agent.findOne({
          $or: [
            { _id: isObjectId ? student.referredBy : null },
            { uniqueId: student.referredBy }
          ].filter(q => q._id !== null || q.uniqueId !== undefined)
        }).select('_id').lean();
        if (agentDoc) recruitmentAgentId = agentDoc._id;
      }

      const initialCounsellorId = req.userRole === 'COUNSELLOR' ? req.userId : (student.counsellorId || null);

      const application = await Application.create({
        applicationNo,
        studentId,
        studentName: `${student.firstName} ${student.lastName}`,
        recruitmentAgentId,
        recruitmentCounsellorId: initialCounsellorId,
        assignedCounsellorIds: initialCounsellorId ? [initialCounsellorId] : [],
        programId,
        programSnapshot,
        notes,
        stage: firstStage?.name || 'Pre-Payment',
        stageRef: firstStage?._id || null,
        subStageRef: firstSubStage?._id || null,
        departmentRef: firstSubStage?.departmentId || null,
        universityEmail: req.body.universityEmail || null,
        universityCC: req.body.universityCC || null,
        paymentStatus: 'unpaid'
      });

      // 6. Audit & Logging
      await AuditService.logCreate(
        req.user,
        'Application',
        application._id,
        application.toJSON(),
        req,
        `Application ${applicationNo} created for student ${student.firstName} ${student.lastName} for ${programSnapshot.programName} at ${programSnapshot.universityName} by ${req.user.name || req.user.email}`
      );
      logger.info('Application created', { applicationNo, studentId, agentId: req.userId });

      return ResponseHandler.created(res, 'Application submitted successfully', application);
    } catch (error) {
      logger.error('Create Application Error', { error: error.message });
      return ResponseHandler.serverError(res, 'Failed to create application', error);
    }
  }

  /**
   * Get all Applications with filters
   * GET /api/applications
   */
  static async getApplications(req, res) {
    try {
      const { 
        page = 1, 
        limit = 10, 
        stage, 
        paymentStatus, 
        departmentId, 
        search, 
        startDate, 
        endDate,
        program,
        nationality,
        country,
        state,
        city,
        university,
        onlyDeleted = 'false'
      } = req.query;
      const skip = (page - 1) * limit;

      const query = {};
      const isTrashView = String(onlyDeleted).toLowerCase() === 'true';

      if (isTrashView && req.userRole !== 'SUPER_ADMIN') {
        return ResponseHandler.forbidden(res, 'Only super admin can access application trash');
      }

      query.isDeleted = isTrashView ? true : { $ne: true };
      if (stage) query.stage = stage;
      if (paymentStatus) query.paymentStatus = paymentStatus;
      if (departmentId) query.departmentRef = departmentId;
      
      // Advanced Filters (Program, University)
      if (program) query['programSnapshot.programName'] = { $regex: program, $options: 'i' };
      if (university) query['programSnapshot.universityName'] = { $regex: university, $options: 'i' };

      // Date Range Filter
      if (startDate || endDate) {
        query.createdAt = {};
        if (startDate) query.createdAt.$gte = new Date(startDate);
        if (endDate) {
          const eDate = new Date(endDate);
          eDate.setHours(23, 59, 59, 999);
          query.createdAt.$lte = eDate;
        }
      }

      // Role-based filtering
      if (req.userRole === 'AGENT') {
        const agentIdString = req.userId.toString();
        const agentId = new mongoose.Types.ObjectId(agentIdString);

        const Agent = require('../models/Agent');
        const agentDoc = await Agent.findById(agentIdString).select('uniqueId').lean();
        const agentUniqueId = agentDoc?.uniqueId;

        const studentMatch = {
          $or: [
            { agentId: agentId },
            { referredBy: agentIdString }
          ]
        };
        if (agentUniqueId) {
          studentMatch.$or.push({ referredBy: agentUniqueId });
        }

        const ownedStudentIds = await Student.find(studentMatch).distinct('_id');

        query.$or = [
          { recruitmentAgentId: agentId } ,
          { studentId: { $in: ownedStudentIds } }
        ];
      } else if (req.userRole === 'AGENT_STAFF') {
        const staffUniqueId = req.user.uniqueId;
        const staffId = req.userId.toString();

        const studentMatch = {
          $or: [
            { addedBy: new mongoose.Types.ObjectId(staffId) },
            { referredBy: staffId }
          ]
        };
        if (staffUniqueId) {
          studentMatch.$or.push({ referredBy: staffUniqueId });
        }

        const ownedStudentIds = await Student.find(studentMatch).distinct('_id');

        query.studentId = { $in: ownedStudentIds };
      } else if (req.userRole === 'COUNSELLOR') {
        const assignedDepartmentIds = await getCounsellorAssignedDepartmentIds(req);
        const assignedAgentIds = await getCounsellorAssignedAgentIds(req);

        if (!assignedDepartmentIds.length && !assignedAgentIds.length) {
          return ResponseHandler.paginated(res, 'Applications retrieved', [], {
            page: parseInt(page),
            limit: parseInt(limit),
            totalItems: 0
          });
        }

        if (departmentId) {
          if (!assignedDepartmentIds.includes(departmentId.toString())) {
            return ResponseHandler.paginated(res, 'Applications retrieved', [], {
              page: parseInt(page),
              limit: parseInt(limit),
              totalItems: 0
            });
          }
          query.departmentRef = departmentId;
          query.$or = [
            { assignedCounsellorIds: req.userId },
            { recruitmentCounsellorId: req.userId },
            ...(assignedAgentIds.length
              ? [{ recruitmentAgentId: { $in: assignedAgentIds } }]
              : [])
          ];
        } else if (assignedDepartmentIds.length && assignedAgentIds.length) {
          query.$or = [
            {
              $and: [
                { departmentRef: { $in: assignedDepartmentIds } },
                {
                  $or: [
                    { assignedCounsellorIds: req.userId },
                    { recruitmentCounsellorId: req.userId }
                  ]
                }
              ]
            },
            { recruitmentAgentId: { $in: assignedAgentIds } }
          ];
        } else if (assignedDepartmentIds.length) {
          query.departmentRef = { $in: assignedDepartmentIds };
          query.$or = [
            { assignedCounsellorIds: req.userId },
            { recruitmentCounsellorId: req.userId }
          ];
        } else {
          query.recruitmentAgentId = { $in: assignedAgentIds };
        }
      } else if (req.userRole === 'STUDENT') {
        query.studentId = req.userId;
      }

      // Multi-step query combination helper
      const combineQuery = (base, addition) => {
        if (Object.keys(base).length === 0) return addition;
        return { $and: [base, addition] };
      };

      // Location/Nationality Filters (require student lookup)
      if (nationality || country || state || city) {
        const studentFilter = {};
        if (nationality) studentFilter.nationality = nationality;
        if (country) studentFilter.country = { $regex: country, $options: 'i' };
        if (state) studentFilter.state = { $regex: state, $options: 'i' };
        if (city) studentFilter.city = { $regex: city, $options: 'i' };

        const matchedStudentIds = await Student.find(studentFilter).distinct('_id');
        const locationMatch = { studentId: { $in: matchedStudentIds } };
        
        // Wrap query
        const combined = combineQuery({ ...query }, locationMatch);
        Object.keys(query).forEach(k => delete query[k]);
        Object.assign(query, combined);
      }

      // Advanced Search (Student Name, Email, Unique ID, App No)
      if (search) {
        const s = search.trim();
        const searchRegex = { $regex: s, $options: 'i' };

        // 1. Search students first
        const matchedStudentIds = await Student.find({
          $or: [
            { firstName: searchRegex },
            { lastName: searchRegex },
            { email: searchRegex },
            { uniqueId: searchRegex }
          ]
        }).distinct('_id');

        // 2. Define search match criteria
        const searchCriteria = {
          $or: [
            { applicationNo: searchRegex },
            { studentId: { $in: matchedStudentIds } },
            { 'programSnapshot.programName': searchRegex },
            { 'programSnapshot.universityName': searchRegex }
          ]
        };

        const combined = combineQuery({ ...query }, searchCriteria);
        Object.keys(query).forEach(k => delete query[k]);
        Object.assign(query, combined);
      }

      const totalItems = await Application.countDocuments(query);
      const applications = await Application.find(query)
        .populate('studentId', 'firstName lastName email uniqueId phone passportNumber documents')
        .populate('stageRef', 'name')
        .populate('subStageRef', 'name')
        .populate('recruitmentCounsellorId', 'firstName lastName fullName uniqueId')
        .populate('assignedCounsellorIds', 'firstName lastName fullName uniqueId')
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(parseInt(limit));

      return ResponseHandler.paginated(res, 'Applications retrieved', applications, {
        page: parseInt(page),
        limit: parseInt(limit),
        totalItems
      });
    } catch (error) {
      logger.error('Get Applications Error', { error: error.message });
      return ResponseHandler.serverError(res, 'Failed to fetch applications', error);
    }
  }

  /**
   * Get all Applications for a specific student
   * GET /api/applications/student/:studentId
   */
  static async getStudentApplications(req, res) {
    try {
      const { studentId } = req.params;

      // Validate studentId
      if (!mongoose.Types.ObjectId.isValid(studentId)) {
        return ResponseHandler.badRequest(res, 'Invalid student ID');
      }

      // Check student exists
      const student = await Student.findById(studentId).select('firstName lastName email phone nationality passportNumber agentId referredBy documents');
      if (!student) {
        return ResponseHandler.notFound(res, 'Student not found');
      }

      // Role-based access
      if (req.userRole === 'AGENT' || req.userRole === 'AGENT_STAFF') {
        const agentIdString = req.userRole === 'AGENT' ? req.userId.toString() : req.user.agent_id.toString();
        const Agent = require('../models/Agent');
        const agentDoc = await Agent.findById(agentIdString).select('uniqueId').lean();
        const agentUniqueId = agentDoc?.uniqueId;

        const isOwner = student.agentId?.toString() === agentIdString;
        const isReferrer = student.referredBy?.toString() === agentIdString ||
          (agentUniqueId && student.referredBy === agentUniqueId);
        if (!isOwner && !isReferrer) {
          return ResponseHandler.forbidden(res, 'Access denied');
        }
      } else if (req.userRole === 'COUNSELLOR') {
        const assignedDepartmentIds = await getCounsellorAssignedDepartmentIds(req);
        const assignedAgentIds = await getCounsellorAssignedAgentIds(req);
        if (!assignedDepartmentIds.length && !assignedAgentIds.length) {
          return ResponseHandler.forbidden(res, 'Access denied');
        }

        const hasAnyAccessibleApplicationQuery = {
          ...ACTIVE_APPLICATION_MATCH,
          studentId,
          $or: [
            ...(assignedDepartmentIds.length
              ? [{
                departmentRef: { $in: assignedDepartmentIds },
                $or: [
                  { assignedCounsellorIds: req.userId },
                  { recruitmentCounsellorId: req.userId }
                ]
              }]
              : []),
            ...(assignedAgentIds.length
              ? [{ recruitmentAgentId: { $in: assignedAgentIds } }]
              : [])
          ]
        };

        const hasAnyAccessibleApplication = await Application.exists(hasAnyAccessibleApplicationQuery);
        if (!hasAnyAccessibleApplication) {
          return ResponseHandler.forbidden(res, 'Access denied');
        }
      }

      const appQuery = { studentId };
      appQuery.isDeleted = { $ne: true };
      if (req.userRole === 'COUNSELLOR') {
        const assignedDepartmentIds = await getCounsellorAssignedDepartmentIds(req);
        const assignedAgentIds = await getCounsellorAssignedAgentIds(req);
        appQuery.$or = [
          ...(assignedDepartmentIds.length
            ? [{
              departmentRef: { $in: assignedDepartmentIds },
              $or: [
                { assignedCounsellorIds: req.userId },
                { recruitmentCounsellorId: req.userId }
              ]
            }]
            : []),
          ...(assignedAgentIds.length
            ? [{ recruitmentAgentId: { $in: assignedAgentIds } }]
            : [])
        ];
      }

      const applications = await Application.find(appQuery)
        .populate('stageRef', 'name')
        .populate('subStageRef', 'name')
        .sort({ createdAt: -1 });

      return ResponseHandler.success(res, 'Student applications retrieved', {
        student,
        applications
      });
    } catch (error) {
      logger.error('Get Student Applications Error', { error: error.message });
      return ResponseHandler.serverError(res, 'Failed to fetch student applications', error);
    }
  }

  /**
   * Get single Application by ID
   * GET /api/applications/:id
   */
  static async getApplicationById(req, res) {
    try {
      const { id } = req.params;

      if (!mongoose.Types.ObjectId.isValid(id)) {
        return ResponseHandler.badRequest(res, 'Invalid application ID');
      }

      const application = await Application.findById(id)
        .populate('studentId', 'firstName lastName email uniqueId phone nationality passportNumber gender dateOfBirth address city state country postalCode documents')
        .populate('stageRef', 'name')
        .populate('subStageRef', 'name')
        .populate('departmentRef', 'name');

      if (!application || (application.isDeleted && req.userRole !== 'SUPER_ADMIN')) {
        return ResponseHandler.notFound(res, 'Application not found');
      }

      // Role-based access
      if (req.userRole === 'AGENT') {
        const agentIdString = req.userId.toString();
        if (application.recruitmentAgentId?.toString() !== agentIdString) {
          return ResponseHandler.forbidden(res, 'Access denied');
        }
      } else if (req.userRole === 'AGENT_STAFF') {
        const staffId = req.userId.toString();
        // Since application model doesn't store addedByStaff directly, 
        // we check the student's ownership
        const resolvedStudentId = application.studentId?._id || application.studentId;
        const student = resolvedStudentId
          ? await Student.findById(resolvedStudentId).select('addedBy referredBy')
          : null;
        const staffUniqueId = req.user.uniqueId;
        
        const isOwner = student?.addedBy?.toString() === staffId;
        const isReferrer = student?.referredBy?.toString() === staffId ||
          (staffUniqueId && student?.referredBy === staffUniqueId);
          
        if (!isOwner && !isReferrer) {
          return ResponseHandler.forbidden(res, 'Access denied');
        }
      } else if (req.userRole === 'COUNSELLOR') {
        const canAccess = await ensureCounsellorDepartmentAccess(req, application);
        if (!canAccess) {
          return ResponseHandler.forbidden(res, 'Access denied');
        }
      } else if (req.userRole === 'STUDENT') {
        const appStudentId = application.studentId?._id?.toString() || application.studentId?.toString();
        if (!appStudentId || appStudentId !== req.userId.toString()) {
          return ResponseHandler.forbidden(res, 'Access denied');
        }
      }

      return ResponseHandler.success(res, 'Application retrieved', application);
    } catch (error) {
      logger.error('Get Application By ID Error', { error: error.message });
      return ResponseHandler.serverError(res, 'Failed to fetch application', error);
    }
  }

  /**
   * Delete Application
   * DELETE /api/applications/:id
   * Only allowed when paymentStatus !== 'paid'
   */
  static async deleteApplication(req, res) {
    try {
      const { id } = req.params;

      if (!mongoose.Types.ObjectId.isValid(id)) {
        return ResponseHandler.badRequest(res, 'Invalid application ID');
      }

      const application = await Application.findById(id);
      if (!application) {
        return ResponseHandler.notFound(res, 'Application not found');
      }
      if (application.isDeleted) {
        return ResponseHandler.success(res, 'Application deleted successfully');
      }

      // Business Rule: Paid applications cannot be deleted
      if (application.paymentStatus === 'paid') {
        return ResponseHandler.forbidden(res, 'Paid applications cannot be deleted');
      }

      // Role-based access
      if (req.userRole === 'AGENT') {
        const agentIdString = req.userId.toString();
        if (application.recruitmentAgentId?.toString() !== agentIdString) {
          return ResponseHandler.forbidden(res, 'Access denied');
        }
      } else if (req.userRole === 'AGENT_STAFF') {
        const parentAgentId = req.user?.agent_id?.toString();
        if (!parentAgentId || application.recruitmentAgentId?.toString() !== parentAgentId) {
          return ResponseHandler.forbidden(res, 'Access denied');
        }
      } else if (req.userRole === 'COUNSELLOR') {
        const canAccess = await ensureCounsellorDepartmentAccess(req, application);
        if (!canAccess) {
          return ResponseHandler.forbidden(res, 'Access denied');
        }
      } else if (req.userRole !== 'SUPER_ADMIN' && req.userRole !== 'ADMIN') {
        return ResponseHandler.forbidden(res, 'Access denied');
      }

      const oldValues = application.toObject();

      application.isDeleted = true;
      application.deletedAt = new Date();
      application.deletedById = req.userId;
      application.deletedByRole = req.userRole;
      application.deletedByName = getUserDisplayName(req.user, req.user?.email || 'User');
      await application.save();

      await AuditService.logDelete(
        req.user,
        'Application',
        application._id,
        oldValues,
        req,
        `Application ${application.applicationNo} moved to trash by ${req.user.name || req.user.email}`
      );

      logger.info('Application moved to trash', { applicationNo: application.applicationNo, deletedBy: req.userId });
      return ResponseHandler.success(res, 'Application deleted successfully');
    } catch (error) {
      logger.error('Delete Application Error', { error: error.message });
      return ResponseHandler.serverError(res, 'Failed to delete application', error);
    }
  }

  /**
   * Restore trashed application
   * PUT /api/applications/:id/restore
   * Access: SUPER_ADMIN only (enforced in route)
   */
  static async restoreApplication(req, res) {
    try {
      const { id } = req.params;
      if (!mongoose.Types.ObjectId.isValid(id)) {
        return ResponseHandler.badRequest(res, 'Invalid application ID');
      }

      const application = await Application.findOne({ _id: id, isDeleted: true });
      if (!application) {
        return ResponseHandler.notFound(res, 'Application not found in trash');
      }

      const activeStudent = await Student.findOne({
        _id: application.studentId,
        isDeleted: { $ne: true }
      }).select('_id');
      if (!activeStudent) {
        return ResponseHandler.badRequest(
          res,
          'Cannot restore application because linked student is missing or deleted'
        );
      }

      if (application.recruitmentAgentId) {
        const activeAgent = await Agent.findOne({
          _id: application.recruitmentAgentId,
          isDeleted: { $ne: true }
        }).select('_id');
        if (!activeAgent) {
          return ResponseHandler.badRequest(
            res,
            'Cannot restore application because linked agent is missing or deleted'
          );
        }
      }

      const oldValues = application.toObject();

      application.isDeleted = false;
      application.deletedAt = null;
      application.deletedById = null;
      application.deletedByRole = null;
      application.deletedByName = null;
      await application.save();

      await AuditService.logUpdate(
        req.user,
        'Application',
        application._id,
        oldValues,
        application.toObject(),
        req,
        `Application ${application.applicationNo} restored from trash by ${req.user.name || req.user.email}`
      );

      return ResponseHandler.success(res, 'Application restored successfully', application);
    } catch (error) {
      logger.error('Restore Application Error', { error: error.message });
      return ResponseHandler.serverError(res, 'Failed to restore application', error);
    }
  }

  /**
   * Permanently delete trashed application
   * DELETE /api/applications/:id/permanent
   * Access: SUPER_ADMIN only (enforced in route)
   */
  static async permanentlyDeleteApplication(req, res) {
    try {
      const { id } = req.params;
      if (!mongoose.Types.ObjectId.isValid(id)) {
        return ResponseHandler.badRequest(res, 'Invalid application ID');
      }

      const application = await Application.findOne({ _id: id, isDeleted: true });
      if (!application) {
        return ResponseHandler.notFound(res, 'Application not found in trash');
      }

      const oldValues = application.toObject();

      await Application.deleteOne({ _id: id });

      await AuditService.logDelete(
        req.user,
        'Application',
        application._id,
        oldValues,
        req,
        `Application ${application.applicationNo} permanently deleted from trash by ${req.user.name || req.user.email}`
      );

      return ResponseHandler.success(res, 'Application permanently deleted successfully');
    } catch (error) {
      logger.error('Permanent Delete Application Error', { error: error.message });
      return ResponseHandler.serverError(res, 'Failed to permanently delete application', error);
    }
  }

  /**
   * Update Application Payment Status
   * PUT /api/applications/:id/status
   * Options: paid, unpaid, cancelled
   */
  static async updateApplicationStatus(req, res) {
    try {
      const { id } = req.params;
      const { status, notes } = req.body;

      if (!mongoose.Types.ObjectId.isValid(id)) {
        return ResponseHandler.badRequest(res, 'Invalid application ID');
      }

      const validStatuses = ['paid', 'unpaid', 'cancelled'];
      if (!validStatuses.includes(status)) {
        return ResponseHandler.badRequest(res, `Invalid status. Must be one of: ${validStatuses.join(', ')}`);
      }

      const application = await Application.findById(id);
      if (!application || application.isDeleted) {
        return ResponseHandler.notFound(res, 'Application not found');
      }

      const canAccess = await ensureCounsellorDepartmentAccess(req, application);
      if (!canAccess) {
        return ResponseHandler.forbidden(res, 'Access denied');
      }

      const oldStatus = application.paymentStatus;

      // Update status
      application.paymentStatus = status;
      if (status === 'paid') {
        application.paymentDate = new Date();
      }

      // Add to status history
      const userName = req.user?.name || req.user?.firstName
        ? `${req.user.firstName || ''} ${req.user.lastName || ''}`.trim()
        : 'System';

      application.statusHistory.push({
        actionType: 'status',
        oldValue: oldStatus,
        newValue: status,
        oldStatus: oldStatus,
        newStatus: status,
        changedBy: req.userId,
        changedByName: userName,
        notes: notes || `Payment status changed from ${oldStatus} to ${status}`,
        changedAt: new Date()
      });

      await application.save();

      await AuditService.logStatusChange(
        req.user,
        'Application',
        application._id,
        oldStatus,
        status,
        req,
        `Application ${application.applicationNo} payment status changed from ${oldStatus} to ${status} by ${req.user.name || req.user.email}`
      );
      logger.info('Application status updated', { applicationNo: application.applicationNo, oldStatus, newStatus: status });

      return ResponseHandler.success(res, 'Payment status updated successfully', application);
    } catch (error) {
      logger.error('Update Application Status Error', { error: error.message });
      return ResponseHandler.serverError(res, 'Failed to update status', error);
    }
  }

  /**
   * Update Application Stage (Dynamic)
   * PUT /api/applications/:id/stage
   */
  static async updateApplicationStage(req, res) {
    try {
      const { id } = req.params;
      const { stageId, subStageId, notes } = req.body;

      if (!mongoose.Types.ObjectId.isValid(id)) {
        return ResponseHandler.badRequest(res, 'Invalid application ID');
      }

      if (!stageId) {
        return ResponseHandler.badRequest(res, 'stageId is required');
      }

      const { Stage, SubStage } = require('../models');

      const orderedStages = await Stage.find()
        .sort({ order: 1, createdAt: -1 })
        .lean();

      const orderedSubStages = await SubStage.find()
        .sort({ order: 1, createdAt: -1 })
        .lean();

      const subStagesByStageId = orderedSubStages.reduce((acc, item) => {
        const key = item.stageId?.toString();
        if (!key) return acc;
        if (!acc[key]) acc[key] = [];
        acc[key].push(item);
        return acc;
      }, {});

      const getStagePosition = (candidateStageId, candidateSubStageId) => {
        if (!candidateStageId) return -1;

        const stageIndex = orderedStages.findIndex(
          (stage) => stage._id.toString() === candidateStageId.toString()
        );

        if (stageIndex < 0) return -1;

        const relatedSubStages = subStagesByStageId[candidateStageId.toString()] || [];

        let subStageOffset = 0;
        if (candidateSubStageId) {
          const subIndex = relatedSubStages.findIndex(
            (item) => item._id.toString() === candidateSubStageId.toString()
          );
          subStageOffset = subIndex >= 0 ? subIndex + 1 : 0;
        }

        return (stageIndex * 1000) + subStageOffset;
      };

      // Validate stage exists
      const stageDoc = await Stage.findById(stageId);
      if (!stageDoc) {
        return ResponseHandler.notFound(res, 'Stage not found');
      }

      // Validate sub-stage if provided
      let subStageDoc = null;
      if (subStageId) {
        subStageDoc = await SubStage.findById(subStageId);
        if (!subStageDoc) {
          return ResponseHandler.notFound(res, 'Sub-stage not found');
        }
        if (subStageDoc.stageId.toString() !== stageId) {
          return ResponseHandler.badRequest(res, 'Sub-stage does not belong to the selected stage');
        }
      }

      const application = await Application.findById(id);
      if (!application || application.isDeleted) {
        return ResponseHandler.notFound(res, 'Application not found');
      }

      const canAccess = await ensureCounsellorDepartmentAccess(req, application);
      if (!canAccess) {
        return ResponseHandler.forbidden(res, 'Access denied');
      }

      const currentStagePosition = getStagePosition(application.stageRef, application.subStageRef);
      const requestedStagePosition = getStagePosition(stageId, subStageId || null);

      if (currentStagePosition >= 0 && requestedStagePosition >= 0 && requestedStagePosition < currentStagePosition) {
        return ResponseHandler.badRequest(
          res,
          'Backward stage movement is not allowed. You can move only forward.'
        );
      }

      const oldStageLabel = application.stage || 'None';
      const newStageLabel = subStageDoc
        ? `${stageDoc.name} → ${subStageDoc.name}`
        : stageDoc.name;

      // Update references
      application.stageRef = stageId;
      application.subStageRef = subStageId || null;
      application.stage = newStageLabel; // Keep string for display

      // Sync department if sub-stage has one
      if (subStageDoc && subStageDoc.departmentId) {
        application.departmentRef = subStageDoc.departmentId;
      }

      // Add to status history
      const userName = req.user?.firstName
        ? `${req.user.firstName || ''} ${req.user.lastName || ''}`.trim()
        : 'System';

      application.statusHistory.push({
        actionType: 'stage',
        oldValue: oldStageLabel,
        newValue: newStageLabel,
        changedBy: req.userId,
        changedByName: userName,
        notes: notes || `Stage changed from ${oldStageLabel} to ${newStageLabel}`,
        changedAt: new Date()
      });

      await application.save();

      const populated = await Application.findById(id)
        .populate('stageRef', 'name')
        .populate('subStageRef', 'name');

      await AuditService.logStatusChange(
        req.user,
        'Application',
        application._id,
        oldStageLabel,
        newStageLabel,
        req,
        `Application ${application.applicationNo} stage updated from '${oldStageLabel}' to '${newStageLabel}' by ${req.user.name || req.user.email}`
      );
      logger.info('Application stage updated', { applicationNo: application.applicationNo, oldStageLabel, newStageLabel });

      return ResponseHandler.success(res, 'Stage updated successfully', populated);
    } catch (error) {
      logger.error('Update Application Stage Error', { error: error.message });
      return ResponseHandler.serverError(res, 'Failed to update stage', error);
    }
  }

  /**
   * Send Application Mail — Professional HTML Template
   * POST /api/applications/:id/send-mail
   */
  static async sendApplicationMail(req, res) {
    try {
      const { id } = req.params;
      const { sentTo, cc, greeting, messageBody, footer, attachedDocumentKeys } = req.body;

      if (!mongoose.Types.ObjectId.isValid(id)) {
        return ResponseHandler.badRequest(res, 'Invalid application ID');
      }

      if (!sentTo || !messageBody) {
        return ResponseHandler.badRequest(res, 'Recipient email and message body are required');
      }

      const application = await Application.findById(id)
        .populate('studentId');

      if (!application || application.isDeleted) {
        return ResponseHandler.notFound(res, 'Application not found');
      }

      const canAccess = await ensureCounsellorDepartmentAccess(req, application);
      if (!canAccess) {
        return ResponseHandler.forbidden(res, 'Access denied');
      }

      const student = application.studentId || {};
      const snapshot = application.programSnapshot || {};
      const studentName = `${student.firstName || ''} ${student.lastName || ''}`.trim();

      // Helper: format date
      const fmtDate = (d) => {
        if (!d) return '';
        try { return new Date(d).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }); }
        catch { return ''; }
      };

      // Helper: build table row
      const row = (label, value) => `
        <tr>
          <td style="padding:8px 12px;border:1px solid #e2e8f0;font-weight:600;color:#374151;width:200px;background:#f8fafc;">${label}</td>
          <td style="padding:8px 12px;border:1px solid #e2e8f0;color:#1f2937;">${value || ''}</td>
        </tr>`;

      // Helper: section header
      const sectionHeader = (title) => `
        <tr><td colspan="2" style="padding:12px;background:#1e40af;color:white;font-weight:700;font-size:14px;border:none;">${title}</td></tr>`;

      // Build document attachment list in body
      const attachments = [];
      const attachedDocs = [];
      let attachmentListHtml = '';

      if (attachedDocumentKeys && attachedDocumentKeys.length > 0 && student.documents) {
        const studentDocs = student.documents instanceof Map ? Object.fromEntries(student.documents) : student.documents;

        for (const key of attachedDocumentKeys) {
          const docInfo = studentDocs[key];
          if (!docInfo) continue;

          const docPath = getStudentDocumentPath(docInfo);
          if (!docPath) continue;

          const docDisplayName = getStudentDocumentDisplayName(key);
          const docOriginalName = getStudentDocumentOriginalName(key, docInfo, docPath);
          const filePath = resolveStoredDocumentAbsolutePath(docPath);

          if (filePath) {
            attachments.push({ filename: docOriginalName, path: filePath });
            attachedDocs.push({ documentKey: key, fileName: docOriginalName, displayName: docDisplayName, filePath: docPath });
          } else {
            logger.warn('Selected student document could not be resolved for email attachment', {
              applicationId: application._id?.toString(),
              studentId: student._id?.toString(),
              documentKey: key,
              storedPath: docPath
            });
          }
        }

        if (attachedDocs.length > 0) {
          attachmentListHtml = `
            <table width="100%" cellpadding="0" cellspacing="0" style="margin-top:16px;">
              <tr><td colspan="2" style="padding:10px 12px;background:#f0fdf4;border:1px solid #bbf7d0;font-weight:700;color:#059669;font-size:13px;">
                📎 Attachments (${attachedDocs.length})
              </td></tr>
              ${attachedDocs.map(d => `<tr><td colspan="2" style="padding:6px 12px;border:1px solid #e2e8f0;font-size:13px;color:#374151;">• ${d.displayName || d.fileName}</td></tr>`).join('')}
            </table>`;
        }
      }

      // ══════════════════════════════════════════════
      // BUILD PROFESSIONAL HTML EMAIL
      // ══════════════════════════════════════════════
      const htmlContent = `
<!DOCTYPE html>
<html>
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;padding:0;background:#f3f4f6;font-family:Arial,Helvetica,sans-serif;">
<table width="100%" cellpadding="0" cellspacing="0" style="background:#f3f4f6;padding:20px 0;">
<tr><td align="center">
<table width="650" cellpadding="0" cellspacing="0" style="background:#ffffff;border-radius:8px;overflow:hidden;box-shadow:0 2px 8px rgba(0,0,0,0.08);">

  <!-- Header -->
  <tr>
    <td style="background:linear-gradient(135deg,#1e3a8a,#2563eb);padding:24px 30px;text-align:center;">
      <h1 style="margin:0;color:#ffffff;font-size:24px;font-weight:700;letter-spacing:0.5px;">Britannica Overseas</h1>
      <p style="margin:4px 0 0;color:rgba(255,255,255,0.8);font-size:12px;">Education Consultancy</p>
    </td>
  </tr>

  <!-- Greeting & Message -->
  <tr>
    <td style="padding:28px 30px 20px;">
      <p style="margin:0 0 16px;font-size:15px;color:#1f2937;">${greeting || 'Dear Sir/Madam'},</p>
      <div style="font-size:14px;color:#374151;line-height:1.7;white-space:pre-wrap;">${messageBody}</div>
    </td>
  </tr>

  <!-- Program Table -->
  <tr>
    <td style="padding:0 30px 20px;">
      <table width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;border-radius:6px;overflow:hidden;">
        ${sectionHeader('Program')}
        ${row('Program', snapshot.programName || '')}
        ${row('University', snapshot.universityName || '')}
        ${snapshot.level ? row('Level', snapshot.level) : ''}
        ${snapshot.duration ? row('Duration', snapshot.duration) : ''}
        ${snapshot.specialization ? row('Specialization', snapshot.specialization) : ''}
      </table>
    </td>
  </tr>

  <!-- Personal Info Table -->
  <tr>
    <td style="padding:0 30px 20px;">
      <table width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;border-radius:6px;overflow:hidden;">
        ${sectionHeader('Personal Info')}
        ${row('Student Name', studentName)}
        ${row('Father Name', student.fatherName || '')}
        ${row('Mother Name', student.motherName || '')}
        ${row('Country of Citizenship', student.nationality || '')}
        ${row('Gender', student.gender || '')}
        ${row('D.O.B', fmtDate(student.dateOfBirth))}
        ${row('First Language', student.firstLanguage || '')}
        ${row('Marital Status', student.maritalStatus || '')}
        ${row('Passport Number', student.passportNumber || '')}
        ${row('Passport Expiry', fmtDate(student.passportExpiry))}
      </table>
    </td>
  </tr>

  <!-- Address Details -->
  <tr>
    <td style="padding:0 30px 20px;">
      <table width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;border-radius:6px;overflow:hidden;">
        ${sectionHeader('Address Details')}
        ${row('Address', student.address || '')}
        ${row('City', student.city || '')}
        ${row('State/Province', student.state || '')}
        ${row('Country', student.country || '')}
        ${row('Postal/Zipcode', student.postalCode || '')}
      </table>
    </td>
  </tr>

  <!-- Education Summary -->
  <tr>
    <td style="padding:0 30px 20px;">
      <table width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;border-radius:6px;overflow:hidden;">
        ${sectionHeader('Education Summary')}
        ${row('Country of Education', student.educationCountry || '')}
        ${row('Highest Level of Education', student.highestLevel || '')}
        ${row('Grading Scheme', student.gradingScheme || '')}
        ${row('Grade Average', student.gradeAverage || '')}
      </table>
    </td>
  </tr>

  <!-- Attachment List -->
  ${attachmentListHtml ? `<tr><td style="padding:0 30px 20px;">${attachmentListHtml}</td></tr>` : ''}

  <!-- Footer Signature -->
  <tr>
    <td style="padding:20px 30px 24px;border-top:2px solid #e5e7eb;">
      <div style="font-size:13px;color:#374151;line-height:1.8;white-space:pre-wrap;">${(footer || '').replace(/\n/g, '<br>')}</div>
    </td>
  </tr>

  <!-- Bottom Bar -->
  <tr>
    <td style="background:#1e3a8a;padding:12px 30px;text-align:center;">
      <p style="margin:0;font-size:11px;color:rgba(255,255,255,0.7);">
        &copy; ${new Date().getFullYear()} Britannica Overseas Education. All rights reserved.
      </p>
    </td>
  </tr>

</table>
</td></tr></table>
</body>
</html>`;

      // Send email
      const subject = `Application ${application.applicationNo} - ${snapshot.programName || 'Program Application'} - ${studentName}`;

      await emailService.sendEmail(sentTo, subject, htmlContent, attachments, { cc });

      // Get user name
      const userName = req.user?.name || req.user?.firstName
        ? `${req.user.firstName || ''} ${req.user.lastName || ''}`.trim()
        : 'System';

      // Add to mail history
      application.mailHistory.push({
        sentTo,
        cc: cc || '',
        subject,
        greeting: greeting || 'Dear Sir/Madam',
        messageBody,
        htmlSnapshot: htmlContent,
        attachedDocuments: attachedDocs,
        sentBy: req.userId,
        sentByName: userName,
        sentAt: new Date()
      });

      // Also add to status history timeline
      application.statusHistory.push({
        actionType: 'mail',
        newValue: `Email sent to ${sentTo}`,
        changedBy: req.userId,
        changedByName: userName,
        notes: `Email sent to ${sentTo}${attachedDocs.length > 0 ? ` with ${attachedDocs.length} attachment(s)` : ''}`,
        changedAt: new Date()
      });

      // Update isSent flag
      application.isSent = true;

      await application.save();

      logger.info('Application mail sent', { applicationNo: application.applicationNo, sentTo, attachments: attachedDocs.length });

      return ResponseHandler.success(res, 'Email sent successfully', {
        mailEntry: application.mailHistory[application.mailHistory.length - 1]
      });
    } catch (error) {
      logger.error('Send Application Mail Error', { error: error.message });
      return ResponseHandler.serverError(res, 'Failed to send email', error);
    }
  }

  /**
   * Update Payment with proof upload
   * PUT /api/applications/:id/pay
   */
  static async updatePayment(req, res) {
    try {
      const { id } = req.params;
      const { paymentDate, notes } = req.body;

      if (!mongoose.Types.ObjectId.isValid(id)) {
        return ResponseHandler.badRequest(res, 'Invalid application ID');
      }

      const application = await Application.findById(id);
      if (!application || application.isDeleted) {
        return ResponseHandler.notFound(res, 'Application not found');
      }

      const canAccess = await ensureCounsellorDepartmentAccess(req, application);
      if (!canAccess) {
        return ResponseHandler.forbidden(res, 'Access denied');
      }

      const oldStatus = application.paymentStatus;

      // We ONLY update the paymentDate, we DO NOT change the paymentStatus to 'paid' anymore.
      application.paymentDate = paymentDate ? new Date(paymentDate) : new Date();

      // Handle uploaded files
      const uploadedProofEmailAttachments = [];
      if (req.files && req.files.length > 0) {
        const paymentDir = path.join(process.cwd(), 'uploads', 'payments', application.applicationNo);
        if (!fs.existsSync(paymentDir)) {
          fs.mkdirSync(paymentDir, { recursive: true });
        }

        let fileCount = 1;
        for (const file of req.files) {
          const ext = path.extname(file.originalname);
          const safeName = req.files.length > 1 ? `invoice_${fileCount++}${ext}` : `invoice${ext}`;
          const targetPath = path.join(paymentDir, safeName);

          // Move from temp to payment folder
          try {
            fs.renameSync(file.path, targetPath);
          } catch (e) {
            fs.copyFileSync(file.path, targetPath);
            fs.unlinkSync(file.path);
          }

          const relativePath = path.join('uploads', 'payments', application.applicationNo, safeName);

          application.paymentProof.push({
            fileName: safeName,
            originalName: file.originalname,
            path: relativePath,
            mimeType: file.mimetype,
            size: file.size,
            uploadedAt: new Date()
          });

          uploadedProofEmailAttachments.push({
            filename: file.originalname || safeName,
            path: targetPath,
            contentType: file.mimetype || undefined
          });
        }
      }

      // History entry
      const userName = req.user?.name || req.user?.firstName
        ? `${req.user.firstName || ''} ${req.user.lastName || ''}`.trim()
        : 'System';

      application.statusHistory.push({
        actionType: 'status',
        oldValue: oldStatus,
        newValue: oldStatus, // Status remains the same
        oldStatus: oldStatus,
        newStatus: oldStatus, // Status remains the same
        changedBy: req.userId,
        changedByName: userName,
        notes: notes || `Invoice uploaded`,
        changedAt: new Date()
      });

      await application.save();

      await AuditService.logUpdate(
        req.user,
        'Application',
        application._id,
        { paymentProof: [] },
        { paymentProof: application.paymentProof },
        req,
        `Payment receipt(s) uploaded for application ${application.applicationNo} by ${req.user.name || req.user.email}`
      );

      const uploadedProofCount = req.files?.length || 0;
      const isAgentUploader = req.userRole === 'AGENT';

      if (isAgentUploader && uploadedProofCount > 0) {
        try {
          const assignedCounsellorIds = [
            ...(Array.isArray(application.assignedCounsellorIds) ? application.assignedCounsellorIds : []),
            application.recruitmentCounsellorId
          ]
            .filter(Boolean)
            .map((id) => id.toString());

          const uniqueAssignedCounsellorIds = [...new Set(assignedCounsellorIds)];

          const [adminUsers, assignedCounsellors, fallbackAgentCounsellors] = await Promise.all([
            User.find({
              role: { $in: ['ADMIN', 'SUPER_ADMIN'] },
              status: 'active'
            })
              .select('_id role name firstName lastName fullName email')
              .lean(),
            uniqueAssignedCounsellorIds.length
              ? Counsellor.find({
                _id: { $in: uniqueAssignedCounsellorIds },
                status: 'active'
              })
                .select('_id fullName firstName lastName email')
                .lean()
              : [],
            !uniqueAssignedCounsellorIds.length && application.recruitmentAgentId
              ? Counsellor.find({
                assignedAgents: application.recruitmentAgentId,
                status: 'active'
              })
                .select('_id fullName firstName lastName email')
                .lean()
              : []
          ]);

          const recipientMap = new Map();

          adminUsers.forEach((admin) => {
            recipientMap.set(`${admin._id.toString()}_${admin.role}`, {
              recipientId: admin._id,
              recipientRole: admin.role,
              email: admin.email,
              name: getUserDisplayName(admin, admin.role)
            });
          });

          [...assignedCounsellors, ...fallbackAgentCounsellors].forEach((counsellor) => {
            recipientMap.set(`${counsellor._id.toString()}_COUNSELLOR`, {
              recipientId: counsellor._id,
              recipientRole: 'COUNSELLOR',
              email: counsellor.email,
              name: getUserDisplayName(counsellor, 'Counsellor')
            });
          });

          const recipients = Array.from(recipientMap.values());
          const uploaderName = getUserDisplayName(req.user, 'Agent');
          const studentName = application.studentName || 'Student';
          const universityName = application.programSnapshot?.universityName || 'N/A';
          const programName = application.programSnapshot?.programName || 'N/A';

          if (recipients.length > 0) {
            const notificationTitle = 'Payment Receipt Uploaded';
            const notificationMessage = `${uploaderName} uploaded payment receipt for ${studentName} (${application.applicationNo}).`;

            await Notification.insertMany(
              recipients.map((recipient) => ({
                recipientId: recipient.recipientId,
                recipientRole: recipient.recipientRole,
                type: 'application_payment_receipt_uploaded',
                title: notificationTitle,
                message: notificationMessage,
                metadata: {
                  applicationId: application._id,
                  applicationNo: application.applicationNo,
                  studentId: application.studentId,
                  studentName,
                  programName,
                  universityName,
                  uploadedById: req.userId,
                  uploadedByRole: req.userRole,
                  uploadedByName: uploaderName,
                  proofCount: uploadedProofCount
                }
              }))
            );

            await Promise.allSettled(
              recipients
                .filter((recipient) => Boolean(recipient.email))
                .map((recipient) =>
                  emailService.sendPaymentReceiptUploadedEmail({
                    to: recipient.email,
                    recipientName: recipient.name,
                    applicationNo: application.applicationNo,
                    studentName,
                    programName,
                    universityName,
                    uploaderName,
                    uploaderRole: req.userRole,
                    paymentDate: application.paymentDate,
                    proofCount: uploadedProofCount,
                    attachments: uploadedProofEmailAttachments
                  })
                )
            );
          }
        } catch (notifyError) {
          logger.error('Payment upload notification/email dispatch failed', {
            applicationId: application._id,
            error: notifyError.message
          });
        }
      }

      logger.info('Payment updated', {
        applicationNo: application.applicationNo,
        proofCount: uploadedProofCount
      });

      return ResponseHandler.success(res, 'Payment updated successfully', application);
    } catch (error) {
      logger.error('Update Payment Error', { error: error.message });
      return ResponseHandler.serverError(res, 'Failed to update payment', error);
    }
  }

  /**
   * Upload Visa Letter
   * PUT /api/applications/:id/visa-letter
   */
  static async uploadVisaLetter(req, res) {
    return ApplicationController._uploadLetterDocument(req, res, 'visaLetter', 'visa-letters', 'Visa Letter');
  }

  /**
   * Upload Offer Letter
   * PUT /api/applications/:id/offer-letter
   */
  static async uploadOfferLetter(req, res) {
    return ApplicationController._uploadLetterDocument(req, res, 'offerLetter', 'offer-letters', 'Offer Letter');
  }

  static async uploadAdmissionLetter(req, res) {
    return ApplicationController._uploadLetterDocument(req, res, 'admissionLetter', 'admission-letters', 'Admission Letter');
  }

  static async removeAdmissionLetter(req, res) {
    try {
      const { id } = req.params;
      if (!mongoose.Types.ObjectId.isValid(id)) {
        return ResponseHandler.badRequest(res, 'Invalid application ID');
      }

      const application = await Application.findById(id);
      if (!application || application.isDeleted) {
        return ResponseHandler.notFound(res, 'Application not found');
      }

      // Record old value for audit/history
      const oldValue = [...(application.admissionLetter || [])];

      // Remove files from storage
      for (const file of (application.admissionLetter || [])) {
        const fullPath = path.join(process.cwd(), file.path);
        if (fs.existsSync(fullPath)) {
          fs.unlinkSync(fullPath);
        }
      }

      // Clear the array
      application.admissionLetter = [];

      // Record in status history
      const userName = req.user?.firstName
        ? `${req.user.firstName || ''} ${req.user.lastName || ''}`.trim()
        : 'System';

      application.statusHistory.push({
        actionType: 'status',
        oldStatus: application.paymentStatus,
        newStatus: application.paymentStatus,
        changedBy: req.userId,
        changedByName: userName,
        notes: 'Admission Letter removed',
        changedAt: new Date()
      });

      await application.save();

      // Audit Log
      await AuditService.logUpdate(
        req.user,
        'Application',
        application._id,
        { admissionLetter: oldValue },
        { admissionLetter: [] },
        req,
        `Admission Letter removed for application ${application.applicationNo} by ${req.user.name || req.user.email}`
      );

      return ResponseHandler.success(res, 'Admission Letter removed successfully');
    } catch (error) {
      logger.error('Remove Admission Letter Error', { error: error.message });
      return ResponseHandler.serverError(res, 'Failed to remove admission letter', error);
    }
  }

  /**
   * Shared helper for visa/offer letter uploads
   */
  static async _uploadLetterDocument(req, res, fieldName, folderName, displayName) {
    try {
      const { id } = req.params;
      const { notes, sendToStudent } = req.body;
      const shouldSendToStudent = typeof sendToStudent === 'undefined'
        ? true
        : ['true', '1', 'yes', 'on'].includes(String(sendToStudent).trim().toLowerCase());

      if (!mongoose.Types.ObjectId.isValid(id)) {
        return ResponseHandler.badRequest(res, 'Invalid application ID');
      }

      const application = await Application.findById(id)
        .populate('studentId', 'firstName lastName email phone referredBy')
        .populate('recruitmentAgentId', 'firstName lastName email');

      if (!application || application.isDeleted) {
        return ResponseHandler.notFound(res, 'Application not found');
      }

      // Move uploaded files from temp to final folder
      const uploadedFiles = [];
      if (req.files && req.files.length > 0) {
        const destDir = path.join(process.cwd(), 'uploads', folderName, application.applicationNo);
        if (!fs.existsSync(destDir)) fs.mkdirSync(destDir, { recursive: true });

        let fileCount = 1;
        for (const file of req.files) {
          const ext = path.extname(file.originalname);
          // Rename based on user request (visa_letter, offer_letter)
          const prefix = fieldName === 'visaLetter' ? 'visa_letter' : (fieldName === 'offerLetter' ? 'offer_letter' : fieldName);
          const safeName = req.files.length > 1 ? `${prefix}_${fileCount++}${ext}` : `${prefix}${ext}`;
          const targetPath = path.join(destDir, safeName);

          try { fs.renameSync(file.path, targetPath); }
          catch (e) { fs.copyFileSync(file.path, targetPath); fs.unlinkSync(file.path); }

          const relativePath = path.join('uploads', folderName, application.applicationNo, safeName);
          const fileEntry = {
            fileName: safeName,
            path: relativePath,
            mimeType: file.mimetype,
            size: file.size,
            uploadedAt: new Date()
          };

          application[fieldName].push(fileEntry);
          uploadedFiles.push({
            filename: file.originalname || safeName,
            path: targetPath,
            contentType: file.mimetype
          });
        }
      }

      // Record in status history
      const userName = req.user?.firstName
        ? `${req.user.firstName || ''} ${req.user.lastName || ''}`.trim()
        : 'System';

      application.statusHistory.push({
        actionType: 'status',
        oldValue: application.paymentStatus,
        newValue: application.paymentStatus,
        oldStatus: application.paymentStatus,
        newStatus: application.paymentStatus,
        changedBy: req.userId,
        changedByName: userName,
        notes: notes || `${displayName} uploaded`,
        changedAt: new Date()
      });

      await application.save();

      // Audit Log
      await AuditService.logUpdate(
        req.user,
        'Application',
        application._id,
        {},
        { [fieldName]: application[fieldName] },
        req,
        `${displayName} uploaded for application ${application.applicationNo} by ${req.user.name || req.user.email}`
      );

      // Send notification emails to student and agent
      try {
        const student = application.studentId;
        const agent = application.recruitmentAgentId;
        const studentName = student ? `${student.firstName || ''} ${student.lastName || ''}`.trim() : (application.studentName || 'Student');
        
        const emailPromises = [];
        const sentEmailSet = new Set();

        // Determine which email service method to use
        const sendEmailMethod = fieldName === 'visaLetter' ? 'sendVisaLetterEmail' : 'sendOfferLetterEmail';
        const mapReferrerRoleToLoginRole = (roleLabel = '') => {
          const normalized = String(roleLabel || '').trim().toUpperCase();
          if (normalized === 'SUPER ADMIN') return 'SUPER_ADMIN';
          if (normalized === 'ADMIN') return 'ADMIN';
          if (normalized === 'COUNSELLOR') return 'COUNSELLOR';
          if (normalized === 'AGENT') return 'AGENT';
          if (normalized === 'AGENT STAFF') return 'AGENT';
          return '';
        };

        const queueRecipientEmail = (email, recipientLabel, recipientRole = '') => {
          const normalizedEmail = String(email || '').trim().toLowerCase();
          if (!normalizedEmail || sentEmailSet.has(normalizedEmail)) return;
          sentEmailSet.add(normalizedEmail);
          emailPromises.push(
            emailService[sendEmailMethod](email, recipientLabel, studentName, application, uploadedFiles, { recipientRole })
              .catch(err => logger.error(`Failed to send ${displayName} email`, {
                recipient: email,
                role: recipientLabel,
                error: err.message
              }))
          );
        };

        // Send to student only when explicitly enabled from upload form
        if (shouldSendToStudent && student?.email) {
          const studentRecipient = student.firstName || 'Student';
          queueRecipientEmail(student.email, studentRecipient, 'STUDENT');
        }

        // Send to recruitment agent
        if (agent?.email) {
          const agentRecipient = `${agent.firstName || ''} ${agent.lastName || ''}`.trim() || 'Agent';
          queueRecipientEmail(agent.email, agentRecipient, 'AGENT');
        }

        // Send to role user whose uniqueId/ObjectId was used while registering student (Agent/Counsellor/Admin/etc)
        if (student?.referredBy) {
          try {
            const referrerMap = await StudentController.resolveReferrerNames([student.referredBy]);
            const referrer = referrerMap[student.referredBy?.toString()] || referrerMap[student.referredBy];

            if (referrer?.email && referrer.email !== 'N/A') {
              const referrerRecipient = referrer.name || referrer.role || 'Referrer';
              const referrerRole = mapReferrerRoleToLoginRole(referrer.role);
              queueRecipientEmail(referrer.email, referrerRecipient, referrerRole);
            }
          } catch (referrerError) {
            logger.error(`${displayName} — referrer resolve failed`, {
              applicationId: application._id,
              referredBy: student.referredBy,
              error: referrerError.message
            });
          }
        }

        await Promise.allSettled(emailPromises);
      } catch (emailErr) {
        logger.error(`${displayName} — email dispatch failed`, { applicationId: application._id, error: emailErr.message });
      }

      logger.info(`${displayName} uploaded`, { applicationNo: application.applicationNo, count: uploadedFiles.length });
      return ResponseHandler.success(res, `${displayName} uploaded successfully`, application);
    } catch (error) {
      logger.error(`Upload ${displayName} Error`, { error: error.message });
      return ResponseHandler.serverError(res, `Failed to upload ${displayName}`, error);
    }
  }

  /**
   * Get unique values for filters based on existing applications
   * GET /api/applications/filter-options
   */
  static async getFilterOptions(req, res) {
    try {
      const query = { ...ACTIVE_APPLICATION_MATCH };
      
      // Role-based filtering (same as getApplications)
      if (req.userRole === 'AGENT') {
        const agentId = new mongoose.Types.ObjectId(req.userId);
        const OwnedStudentIds = await Student.find({
          $or: [{ agentId: agentId }, { referredBy: agentId.toString() }]
        }).distinct('_id');
        query.$or = [{ recruitmentAgentId: agentId }, { studentId: { $in: OwnedStudentIds } }];
      } else if (req.userRole === 'AGENT_STAFF') {
        const staffId = req.userId.toString();
        const staffUniqueId = req.user.uniqueId;
        const studentMatch = { $or: [{ addedBy: new mongoose.Types.ObjectId(staffId) }, { referredBy: staffId }] };
        if (staffUniqueId) studentMatch.$or.push({ referredBy: staffUniqueId });
        const ownedStudentIds = await Student.find(studentMatch).distinct('_id');
        query.studentId = { $in: ownedStudentIds };
      } else if (req.userRole === 'COUNSELLOR') {
        const assignedDepartmentIds = await getCounsellorAssignedDepartmentIds(req);
        query.departmentRef = assignedDepartmentIds.length
          ? { $in: assignedDepartmentIds }
          : { $in: [] };
        query.$or = [
          { assignedCounsellorIds: req.userId },
          { recruitmentCounsellorId: req.userId }
        ];
      } else if (req.userRole === 'STUDENT') {
        query.studentId = req.userId;
      }

      // Aggregation to get unique values
      const filterOptions = await Application.aggregate([
        { $match: query },
        {
          $lookup: {
            from: 'students',
            localField: 'studentId',
            foreignField: '_id',
            as: 'student'
          }
        },
        { $unwind: { path: '$student', preserveNullAndEmptyArrays: true } },
        {
          $facet: {
            programs: [
              { $match: { 'programSnapshot.programName': { $ne: null } } },
              { $group: { _id: '$programSnapshot.programName' } },
              { $sort: { _id: 1 } }
            ],
            universities: [
              { $match: { 'programSnapshot.universityName': { $ne: null } } },
              { $group: { _id: '$programSnapshot.universityName' } },
              { $sort: { _id: 1 } }
            ],
            nationalities: [
              { $match: { 'student.nationality': { $ne: null } } },
              { $group: { _id: '$student.nationality' } },
              { $sort: { _id: 1 } }
            ],
            countries: [
              { $match: { 'student.country': { $ne: null } } },
              { $group: { _id: '$student.country' } },
              { $sort: { _id: 1 } }
            ],
            states: [
              { $match: { 'student.state': { $ne: null } } },
              { $group: { _id: '$student.state' } },
              { $sort: { _id: 1 } }
            ],
            cities: [
              { $match: { 'student.city': { $ne: null } } },
              { $group: { _id: '$student.city' } },
              { $sort: { _id: 1 } }
            ]
          }
        }
      ]);

      const result = filterOptions[0];
      const formatted = {
        programs: result.programs?.map(i => i._id).filter(Boolean) || [],
        universities: result.universities?.map(i => i._id).filter(Boolean) || [],
        nationalities: result.nationalities?.map(i => i._id).filter(Boolean) || [],
        countries: result.countries?.map(i => i._id).filter(Boolean) || [],
        states: result.states?.map(i => i._id).filter(Boolean) || [],
        cities: result.cities?.map(i => i._id).filter(Boolean) || []
      };

      return ResponseHandler.success(res, 'Filter options retrieved', formatted);
    } catch (error) {
      logger.error('Get Filter Options Error', { error: error.message });
      return ResponseHandler.serverError(res, 'Failed to fetch filter options', error);
    }
  }

  /**
   * Bulk assign applications to a counsellor
   * PUT /api/applications/assign-counsellor
   */
  static async assignCounsellorToApplications(req, res) {
    try {
      const { applicationIds, counsellorId } = req.body;

      if (!Array.isArray(applicationIds) || applicationIds.length === 0) {
        return ResponseHandler.badRequest(res, 'applicationIds must be a non-empty array');
      }

      if (!mongoose.Types.ObjectId.isValid(counsellorId)) {
        return ResponseHandler.badRequest(res, 'Invalid counsellorId');
      }

      const uniqueApplicationIds = [...new Set(applicationIds.map((id) => id?.toString()).filter(Boolean))];
      const invalidIds = uniqueApplicationIds.filter((id) => !mongoose.Types.ObjectId.isValid(id));
      if (invalidIds.length > 0) {
        return ResponseHandler.badRequest(res, 'One or more applicationIds are invalid', { invalidIds });
      }

      const counsellor = await Counsellor.findOne({
        _id: counsellorId,
        approvalStatus: 'approved'
      }).select('_id firstName lastName fullName assignedDepartments').lean();

      if (!counsellor) {
        return ResponseHandler.notFound(res, 'Counsellor not found or not approved');
      }

      const allowedDepartmentIds = (counsellor.assignedDepartments || []).map((id) => id.toString());
      if (!allowedDepartmentIds.length) {
        return ResponseHandler.badRequest(
          res,
          'Selected counsellor has no assigned departments. Please assign department(s) first.'
        );
      }

      const applications = await Application.find({
        _id: { $in: uniqueApplicationIds },
        ...ACTIVE_APPLICATION_MATCH
      }).select('_id applicationNo departmentRef').lean();

      if (!applications.length) {
        return ResponseHandler.notFound(res, 'No applications found for the provided IDs');
      }

      const assignable = [];
      const skipped = [];

      for (const app of applications) {
        const appDepartmentId = app.departmentRef ? app.departmentRef.toString() : null;
        if (!appDepartmentId) {
          skipped.push({
            applicationId: app._id,
            applicationNo: app.applicationNo,
            reason: 'Application has no mapped department'
          });
          continue;
        }

        if (!allowedDepartmentIds.includes(appDepartmentId)) {
          skipped.push({
            applicationId: app._id,
            applicationNo: app.applicationNo,
            reason: 'Counsellor is not assigned to this application department'
          });
          continue;
        }

        assignable.push(app._id);
      }

      if (!assignable.length) {
        return ResponseHandler.badRequest(res, 'No selected applications can be assigned to this counsellor', { skipped });
      }

      await Application.updateMany(
        { _id: { $in: assignable }, ...ACTIVE_APPLICATION_MATCH },
        { $addToSet: { assignedCounsellorIds: counsellor._id } }
      );

      // Audit Log for Bulk Assignment
      for (const appId of assignable) {
        const app = applications.find(a => a._id.toString() === appId.toString());
        await AuditService.logUpdate(
          req.user,
          'Application',
          appId,
          {},
          { assignedCounsellorIds: [counsellorId] },
          req,
          `Application ${app?.applicationNo || appId} assigned to counsellor ${counsellor.fullName || counsellor.firstName} by ${req.user.name || req.user.email}`
        );
      }

      await Application.updateMany(
        {
          _id: { $in: assignable },
          ...ACTIVE_APPLICATION_MATCH,
          $or: [
            { recruitmentCounsellorId: { $exists: false } },
            { recruitmentCounsellorId: null }
          ]
        },
        { $set: { recruitmentCounsellorId: counsellor._id } }
      );

      const counsellorName = counsellor.fullName || `${counsellor.firstName || ''} ${counsellor.lastName || ''}`.trim();
      return ResponseHandler.success(res, 'Applications assigned successfully', {
        assignedCount: assignable.length,
        requestedCount: uniqueApplicationIds.length,
        counsellor: {
          _id: counsellor._id,
          name: counsellorName
        },
        skipped
      });
    } catch (error) {
      logger.error('Assign Counsellor To Applications Error', { error: error.message });
      return ResponseHandler.serverError(res, 'Failed to assign applications', error);
    }
  }

  /**
   * Unassign a counsellor from an application
   * DELETE /api/applications/:id/counsellors/:counsellorId
   */
  static async unassignCounsellorFromApplication(req, res) {
    try {
      const { id, counsellorId } = req.params;

      if (!mongoose.Types.ObjectId.isValid(id)) {
        return ResponseHandler.badRequest(res, 'Invalid application ID');
      }

      if (!mongoose.Types.ObjectId.isValid(counsellorId)) {
        return ResponseHandler.badRequest(res, 'Invalid counsellor ID');
      }

      const application = await Application.findById(id).select('_id applicationNo assignedCounsellorIds recruitmentCounsellorId isDeleted');
      if (!application || application.isDeleted) {
        return ResponseHandler.notFound(res, 'Application not found');
      }

      const targetCounsellorId = counsellorId.toString();
      const assignedCounsellorIds = Array.isArray(application.assignedCounsellorIds)
        ? application.assignedCounsellorIds.map((item) => item?.toString()).filter(Boolean)
        : [];
      const recruitmentCounsellorId = application.recruitmentCounsellorId ? application.recruitmentCounsellorId.toString() : '';

      const isAssigned = assignedCounsellorIds.includes(targetCounsellorId);
      const isRecruitmentCounsellor = recruitmentCounsellorId === targetCounsellorId;

      if (!isAssigned && !isRecruitmentCounsellor) {
        return ResponseHandler.badRequest(res, 'Selected counsellor is not assigned to this application');
      }

      application.assignedCounsellorIds = application.assignedCounsellorIds.filter(
        (item) => item?.toString() !== targetCounsellorId
      );

      if (isRecruitmentCounsellor) {
        const remainingCounsellor = application.assignedCounsellorIds.length > 0
          ? application.assignedCounsellorIds[0]
          : null;
        application.recruitmentCounsellorId = remainingCounsellor;
      }

      await application.save();

      // Audit Log
      await AuditService.logUpdate(
        req.user,
        'Application',
        application._id,
        { counsellorId: targetCounsellorId },
        { counsellorId: null },
        req,
        `Counsellor ${targetCounsellorId} unassigned from application ${application.applicationNo} by ${req.user.name || req.user.email}`
      );

      return ResponseHandler.success(res, 'Counsellor unassigned successfully', {
        applicationId: application._id,
        applicationNo: application.applicationNo,
        assignedCounsellorIds: application.assignedCounsellorIds,
        recruitmentCounsellorId: application.recruitmentCounsellorId
      });
    } catch (error) {
      logger.error('Unassign Counsellor From Application Error', { error: error.message });
      return ResponseHandler.serverError(res, 'Failed to unassign counsellor', error);
    }
  }

  /**
   * Update Application Program Details (Snapshot overrides)
   * PUT /api/applications/:id/program-details
   */
  static async updateProgramDetails(req, res) {
    try {
      const { id } = req.params;
      const { programSnapshot } = req.body;

      if (!mongoose.Types.ObjectId.isValid(id)) {
        return ResponseHandler.badRequest(res, 'Invalid application ID');
      }

      const application = await Application.findById(id);
      if (!application) {
        return ResponseHandler.notFound(res, 'Application not found');
      }

      // Merge new snapshot details into existing one
      application.programSnapshot = {
        ...(application.programSnapshot || {}),
        ...programSnapshot
      };

      await application.save();

      return ResponseHandler.success(res, 'Program details updated successfully', application.programSnapshot);
    } catch (error) {
      logger.error('Update Program Details Error', { error: error.message });
      return ResponseHandler.serverError(res, 'Failed to update program details', error);
    }
  }
}

module.exports = ApplicationController;
