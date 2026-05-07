const Student = require('../models/Student');
const AdmissionLetter = require('../models/AdmissionLetter');
const Agent = require('../models/Agent');
const Counsellor = require('../models/Counsellor');
const User = require('../models/User');
const AgentStaff = require('../models/AgentStaff');
const Application = require('../models/Application');
const mongoose = require('mongoose');
const fs = require('fs');
const path = require('path');
const { moveFileToEntityFolder, sanitize } = require('../services/storageService');
const AuditService = require('../services/auditService');
const { generateStudentCode } = require('../utils/studentCodeGenerator');
const ResponseHandler = require('../utils/responseHandler');

const getActorDisplayName = (user) => {
  if (!user || typeof user !== 'object') return 'User';
  const fullName = [user.firstName, user.lastName].filter(Boolean).join(' ').trim();
  return user.name || user.fullName || fullName || user.email || 'User';
};

const deleteStudentDocuments = (student) => {
  if (!student || !student.documents || typeof student.documents.forEach !== 'function') return;

  student.documents.forEach((docPath) => {
    if (!docPath) return;

    const relativePathRaw =
      typeof docPath === 'string' ? docPath : docPath.documentUrl || docPath.path;
    if (!relativePathRaw) return;

    const relativePath = relativePathRaw.startsWith('/')
      ? relativePathRaw.slice(1)
      : relativePathRaw;
    const fullPath = path.join(process.cwd(), relativePath);

    if (fs.existsSync(fullPath)) {
      fs.unlinkSync(fullPath);
    }
  });
};

class StudentController {
  /**
   * Helper to resolve referrer names and roles
   */
  static async resolveReferrerNames(referredByIds) {
    // Filter out nulls/undefined but keep both ObjectIds and string Custom IDs
    const uniqueIds = [...new Set(referredByIds.filter(id => id).map(id => id.toString()))];

    if (uniqueIds.length === 0) return {};

    const objectIds = uniqueIds.filter(id => mongoose.isValidObjectId(id));
    const stringIds = uniqueIds.filter(id => !mongoose.isValidObjectId(id));

    const agentQuery = { $or: [] };
    if (objectIds.length > 0) agentQuery.$or.push({ _id: { $in: objectIds } });
    if (stringIds.length > 0) agentQuery.$or.push({ uniqueId: { $in: stringIds } });

    const userQuery = { $or: [] };
    if (objectIds.length > 0) userQuery.$or.push({ _id: { $in: objectIds } });
    if (stringIds.length > 0) userQuery.$or.push({ uniqueId: { $in: stringIds } });

    const counsellorQuery = { $or: [] };
    if (objectIds.length > 0) counsellorQuery.$or.push({ _id: { $in: objectIds } });
    if (stringIds.length > 0) counsellorQuery.$or.push({ uniqueId: { $in: stringIds } });

    try {
      const [agents, users, counsellors, staff] = await Promise.all([
        agentQuery.$or.length > 0 ? Agent.find(agentQuery).select('firstName lastName email phone uniqueId').lean() : [],
        userQuery.$or.length > 0 ? User.find(userQuery).select('name email role phone uniqueId').lean() : [],
        counsellorQuery.$or.length > 0 ? Counsellor.find(counsellorQuery).select('firstName lastName email phone uniqueId').lean() : [],
        (objectIds.length > 0 || stringIds.length > 0) ? AgentStaff.find({
          $or: [
            ...(objectIds.length > 0 ? [{ _id: { $in: objectIds } }] : []),
            ...(stringIds.length > 0 ? [{ uniqueId: { $in: stringIds } }] : [])
          ]
        }).select('firstName lastName email phone uniqueId agent_id').populate('agent_id', 'firstName lastName companyName uniqueId email phone').lean() : []
      ]);

      const resultMap = {};

      // Process Agents
      agents.forEach(a => {
        const name = `${a.firstName || ''} ${a.lastName || ''}`.trim();
        const role = 'Agent';
        const email = a.email || 'N/A';
        const phone = a.phone || 'N/A';
        const uniqueId = a.uniqueId || 'N/A';
        const objectId = a._id.toString();
        const payload = { name, role, email, phone, uniqueId, objectId };
        resultMap[a._id.toString()] = payload;
        if (a.uniqueId) resultMap[a.uniqueId] = payload;
      });

      // Process Users (Admins/Super Admins)
      users.forEach(u => {
        const name = u.name;
        const role = u.role === 'SUPER_ADMIN' ? 'Super Admin' : 'Admin';
        const email = u.email || 'N/A';
        const phone = u.phone || 'N/A';
        const uniqueId = u.uniqueId || 'N/A';
        const objectId = u._id.toString();
        const payload = { name, role, email, phone, uniqueId, objectId };
        resultMap[u._id.toString()] = payload;
        if (u.uniqueId) resultMap[u.uniqueId] = payload;
      });

      // Process Counsellors
      counsellors.forEach(c => {
        const name = `${c.firstName || ''} ${c.lastName || ''}`.trim();
        const role = 'Counsellor';
        const email = c.email || 'N/A';
        const phone = c.phone || 'N/A';
        const uniqueId = c.uniqueId || 'N/A';
        const objectId = c._id.toString();
        const payload = { name, role, email, phone, uniqueId, objectId };
        resultMap[c._id.toString()] = payload;
        if (c.uniqueId) resultMap[c.uniqueId] = payload;
      });

      // Process Agent Staff - Return ACTUAL staff details
      staff.forEach(s => {
        const name = `${s.firstName || ''} ${s.lastName || ''}`.trim();
        const role = 'Agent Staff';
        const email = s.email || 'N/A';
        const phone = s.phone || 'N/A';
        const uniqueId = s.uniqueId || 'N/A';
        const objectId = s._id.toString();
        
        // Parent Agent info for potential mapping
        const parentAgent = s.agent_id ? {
          name: (s.agent_id.companyName || `${s.agent_id.firstName || ''} ${s.agent_id.lastName || ''}`.trim()),
          email: s.agent_id.email || 'N/A',
          phone: s.agent_id.phone || 'N/A',
          uniqueId: s.agent_id.uniqueId || 'N/A',
          objectId: s.agent_id._id?.toString() || 'N/A'
        } : null;

        const payload = { name, role, email, phone, uniqueId, objectId, parentAgent };
        resultMap[s._id.toString()] = payload;
        if (s.uniqueId) resultMap[s.uniqueId] = payload;
      });

      return resultMap;
    } catch (error) {
      console.error('Error in resolveReferrerNames:', error);
      throw error;
    }
  }

  /**
   * Get all students
   * GET /api/students
   */
  static async getAllStudents(req, res) {
    try {
      const {
        page = 1,
        limit = 100,
        search,
        startDate,
        endDate,
        role,
        gender,
        status,
        mine,
        agent_id,
        country,
        state,
        city,
        onlyDeleted = 'false',
        visaLetterStatus,
        admissionLetterStatus,
      } = req.query;
      const skip = (page - 1) * limit;
      const isMultipleUniversityEnabled =
        String(process.env.MULTIPLE_UNIVERSITY || '')
          .trim()
          .toLowerCase() === 'true';

      // Build query
      const isTrashView = String(onlyDeleted).toLowerCase() === 'true';
      if (isTrashView && req.userRole !== 'SUPER_ADMIN') {
        return res.status(403).json({
          success: false,
          message: 'Only super admin can access student trash'
        });
      }

      const query = {
        isDeleted: isTrashView ? true : { $ne: true },
      };

      // ROLE BASED FILTERING: 
      // Agents see ALL their own students (completed or not)
      // Admins see all COMPLETED students by default
      if (req.userRole === 'AGENT' || req.userRole === 'AGENT_STAFF') {
        const agentIdString = req.userRole === 'AGENT' ? req.userId.toString() : req.user?.agent_id?.toString();

        if (!agentIdString) {
          console.error('Missing agent ID for AGENT/AGENT_STAFF role');
          throw new Error('Access denied: Agent ID not found');
        }

        // AGENT_STAFF: Only see their own students (added by them or referred by their uniqueId)
        if (req.userRole === 'AGENT_STAFF') {
          const staffUniqueId = req.user.uniqueId;
          const staffId = req.userId.toString();

          query.$or = [
            { addedBy: new mongoose.Types.ObjectId(staffId) },
            { referredBy: staffId }
          ];

          if (staffUniqueId) {
            query.$or.push({ referredBy: staffUniqueId });
          }
        } else {
          // AGENT: See all students of the agency
          query.$or = [
            { referredBy: agentIdString } // Matches if created via Agent Dashboard
          ];

          try {
            if (mongoose.isValidObjectId(agentIdString)) {
              query.$or.push({ agentId: new mongoose.Types.ObjectId(agentIdString) });
            }
          } catch (e) {
            console.warn('Invalid agentId for ObjectId conversion:', agentIdString);
          }

          // Fetch agent's uniqueId (e.g., AGT1003) since public registrations save this instead of ObjectId
          const agentDoc = await Agent.findById(mongoose.isValidObjectId(agentIdString) ? agentIdString : null).select('uniqueId').lean();

          if (agentDoc && agentDoc.uniqueId) {
            query.$or.push({ referredBy: agentDoc.uniqueId }); // Matches if created via Public Link
          }
        }
      } else if (req.userRole === 'COUNSELLOR') {
        const counsellorIdString = req.userId.toString();

        query.$or = [
          { referredBy: counsellorIdString }
        ];

        try {
          if (mongoose.isValidObjectId(counsellorIdString)) {
            const counsellorObjectId = new mongoose.Types.ObjectId(counsellorIdString);
            query.$or.push({ counsellorId: counsellorObjectId });
            query.$or.push({ addedBy: counsellorObjectId });
          }
        } catch (e) {
          console.warn('Invalid counsellorId for ObjectId conversion:', counsellorIdString);
        }

        const counsellorDoc = await Counsellor.findById(mongoose.isValidObjectId(counsellorIdString) ? counsellorIdString : null).select('uniqueId').lean();

        if (counsellorDoc && counsellorDoc.uniqueId) {
          query.$or.push({ referredBy: counsellorDoc.uniqueId });
        }
      }

      // Additional filters for location and recruitment partner
      if (country) query.country = { $regex: new RegExp(`^${country}$`, 'i') };
      if (state) query.state = { $regex: new RegExp(`^${state}$`, 'i') };
      if (city) query.city = { $regex: new RegExp(`^${city}$`, 'i') };

      if (agent_id) {
        const agentFilter = {
          $or: [
            { agentId: mongoose.isValidObjectId(agent_id) ? new mongoose.Types.ObjectId(agent_id) : null },
            { referredBy: agent_id }
          ]
        };

        if (query.$or) {
          const existingOr = { $or: query.$or };
          delete query.$or;
          query.$and = [existingOr, agentFilter];
        } else if (query.$and) {
          query.$and.push(agentFilter);
        } else {
          query.$or = agentFilter.$or;
        }
      } else if (req.userRole === 'STUDENT') {
        query._id = req.userId;
      }

      // Add search functionality (ensuring it doesn't overwrite agent filter)
      if (search) {
        const searchFilter = {
          $or: [
            { firstName: { $regex: search, $options: 'i' } },
            { lastName: { $regex: search, $options: 'i' } },
            { email: { $regex: search, $options: 'i' } },
            { phone: { $regex: search, $options: 'i' } },
            { studentId: { $regex: search, $options: 'i' } }
          ]
        };

        if (query.$or) {
          // If we already have an $or (from agent filter), we must use $and
          const agentFilter = { $or: query.$or };
          delete query.$or;
          query.$and = [agentFilter, searchFilter];
        } else {
          query.$or = searchFilter.$or;
        }
      }

      // Date range filter
      if (startDate || endDate) {
        query.createdAt = {};
        if (startDate) query.createdAt.$gte = new Date(startDate);
        if (endDate) {
          const end = new Date(endDate);
          end.setHours(23, 59, 59, 999);
          query.createdAt.$lte = end;
        }
      }

      // Role filter
      if (role && role !== 'All') {
        if (role === 'Direct') {
          query.referredBy = { $in: [null, ''] };
        } else if (role === 'Agent') {
          const agents = await Agent.find().select('_id uniqueId').lean();
          const targetIds = [];
          agents.forEach(a => {
            targetIds.push(a._id.toString());
            if (a.uniqueId) targetIds.push(a.uniqueId);
          });
          query.referredBy = { $in: targetIds };
        } else if (role === 'Admin' || role === 'Super Admin') {
          const mRole = role === 'Super Admin' ? 'SUPER_ADMIN' : 'ADMIN';
          const users = await User.find({ role: mRole }).select('_id uniqueId').lean();
          const targetIds = [];
          users.forEach(u => {
            targetIds.push(u._id.toString());
            if (u.uniqueId) targetIds.push(u.uniqueId);
          });
          query.referredBy = { $in: targetIds };
        } else if (role === 'Counsellor') {
          const counsellorsList = await Counsellor.find().select('_id uniqueId').lean();
          const targetIds = [];
          counsellorsList.forEach(c => {
            targetIds.push(c._id.toString());
            if (c.uniqueId) targetIds.push(c.uniqueId);
          });
          query.referredBy = { $in: targetIds };
        }
      }

      // Gender filter
      if (gender && gender !== 'All') {
        query.gender = gender;
      }

      // Application Status filter
      if (status && status !== 'All') {
        const appliedStudentIds = await Application.distinct('studentId');
        
        const condition = status === 'Applied'
          ? { _id: { $in: appliedStudentIds } }
          : { _id: { $nin: appliedStudentIds } };
          
        if (query.$and) {
          query.$and.push(condition);
        } else if (query._id) {
          const oldIdFilter = { _id: query._id };
          delete query._id;
          query.$and = [oldIdFilter, condition];
        } else {
          query._id = condition._id;
        }
      }
      
      // Visa Letter Filter
      if (visaLetterStatus && visaLetterStatus !== 'All') {
        const matchingAppStudentIds = await Application.distinct('studentId', {
          visaLetter: { $exists: true, $not: { $size: 0 } }
        });
        
        const condition = visaLetterStatus === 'Issued' 
          ? { _id: { $in: matchingAppStudentIds } }
          : { _id: { $nin: matchingAppStudentIds } };
          
        if (query.$and) {
          query.$and.push(condition);
        } else if (query._id) {
          const oldIdFilter = { _id: query._id };
          delete query._id;
          query.$and = [oldIdFilter, condition];
        } else {
          query._id = condition._id;
        }
      }


      // Admission Letter Filter (Stored in student.documents map)
      if (admissionLetterStatus && admissionLetterStatus !== 'All') {
        const isIssued = admissionLetterStatus === 'Issued';
        
        let condition;
        if (isIssued) {
          condition = {
            $or: [
              { 'documents.admission_letter': { $exists: true, $ne: null } },
              { 'documents.admissionLetter': { $exists: true, $ne: null } },
              { 'documents.Admission Letter': { $exists: true, $ne: null } }
            ]
          };
        } else {
          condition = {
            $and: [
              { 'documents.admission_letter': { $not: { $exists: true, $ne: null } } },
              { 'documents.admissionLetter': { $not: { $exists: true, $ne: null } } },
              { 'documents.Admission Letter': { $not: { $exists: true, $ne: null } } }
            ]
          };
        }

        if (query.$and) {
          query.$and.push(condition);
        } else {
          // If we had $or or other things, it gets complex, but mostly query is flat or uses $and now
          const existingQuery = { ...query };
          // If query had keys like firstName, etc, we want to keep them.
          // Admission letter check is just another field.
          Object.assign(query, condition);
        }
      }

      // Get students
      const students = await Student.find(query)
        .select('-password -__v')
        .populate('agentId', 'companyName firstName lastName uniqueId email')
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(parseInt(limit))
        .lean();

      const count = await Student.countDocuments(query);
      
      // Get current agent's uniqueId for attribution comparison
      let currentAgentUniqueId = null;
      if (req.userRole === 'AGENT') {
          const agentDoc = await Agent.findById(req.userId).select('uniqueId').lean();
          currentAgentUniqueId = agentDoc?.uniqueId;
      }

      // Resolve referrer and addedBy names and roles using helper
      const referrerIds = students.map(s => s.referredBy).filter(Boolean);
      const addedByIds = students.map(s => s.addedBy?._id || s.addedBy).filter(Boolean);
      const allResolveIds = [...new Set([...referrerIds, ...addedByIds])];
      const resolveMap = await StudentController.resolveReferrerNames(allResolveIds);

      // Check which students have applications and letters
      const studentIds = students.map(s => s._id);
      const appData = await Application.aggregate([
        { $match: { studentId: { $in: studentIds } } },
        { 
          $group: { 
            _id: '$studentId', 
            count: { $sum: 1 },
            hasVisaLetter: { 
              $max: { 
                $cond: [
                  { $and: [{ $isArray: '$visaLetter' }, { $gt: [{ $size: '$visaLetter' }, 0] }] }, 
                  true, 
                  false 
                ] 
              } 
            },
            visaLetterPath: {
              $max: {
                $cond: [
                  { $and: [{ $isArray: '$visaLetter' }, { $gt: [{ $size: '$visaLetter' }, 0] }] },
                  { $arrayElemAt: ['$visaLetter.path', 0] },
                  null
                ]
              }
            }
          } 
        }
      ]);

      const appDataMap = {};
      appData.forEach(app => {
        appDataMap[app._id.toString()] = {
          count: app.count,
          hasVisaLetter: app.hasVisaLetter,
          visaLetterPath: app.visaLetterPath
        };
      });

      // Map to frontend-friendly format
      const formattedStudents = students.map(student => {
        let refInfo = student.referredBy ? (resolveMap[student.referredBy.toString()] || resolveMap[student.referredBy]) : null;
        
        const studentAppData = appDataMap[student._id.toString()] || { count: 0, hasVisaLetter: false, hasOfferLetter: false };
        const appCount = studentAppData.count;

        return {
          _id: student._id,
          id: student._id,
          agentId: student.agentId,
          studentId: student.studentId,
          uniqueId: student.uniqueId || 'N/A',
          firstName: student.firstName,
          lastName: student.lastName,
          name: `${student.firstName} ${student.lastName}`,
          email: student.email,
          mobile: student.phone,
          phone: student.phone,
          countryCode: student.countryCode || student.c_code || '',
          gender: student.gender,
          nationality: student.nationality,
          country: student.country,
          referredBy: student.referredBy,
          referredByName: refInfo ? refInfo.name : student.referredBy,
          referredByRole: refInfo ? refInfo.role : 'N/A',
          referrerEmail: refInfo ? refInfo.email : 'N/A',
          referrerPhone: refInfo ? refInfo.phone : 'N/A',
          referrerUniqueId: refInfo ? refInfo.uniqueId : 'N/A',
          referrerObjectId: refInfo ? refInfo.objectId : null,
          addedBy: student.addedBy,
          hasVisaLetter: studentAppData.hasVisaLetter,
          visaLetterPath: studentAppData.visaLetterPath,

          // Refined Added By Logic for Agent Panel
          addedByDetails: (() => {
            const addedById = student.addedBy?.toString();
            const referredByVal = student.referredBy;
            const resolveEntry = resolveMap[addedById] || resolveMap[referredByVal];

            if (!resolveEntry) return null;

            return {
              uniqueId: resolveEntry.uniqueId,
              name: resolveEntry.name,
              email: resolveEntry.email,
              phone: resolveEntry.phone || 'N/A',
              role: resolveEntry.role,
              parentAgent: resolveEntry.parentAgent || null,
              isSelf: req.userRole === 'AGENT' && addedById === req.userId.toString()
            };
          })(),
          addedByName: (() => {
            if (req.userRole !== 'AGENT') {
                return student.addedBy ? (
                    (req.userRole === 'AGENT' && student.addedBy.toString() === req.userId?.toString())
                      ? 'Self'
                      : (resolveMap[student.addedBy.toString()]
                        ? (resolveMap[student.addedBy.toString()].uniqueId !== 'N/A' 
                            ? `${resolveMap[student.addedBy.toString()].uniqueId} - ${resolveMap[student.addedBy.toString()].name} (${resolveMap[student.addedBy.toString()].email})`.trim()
                            : resolveMap[student.addedBy.toString()].name
                          )
                        : student.addedBy.toString()
                      )
                  ) : 'Direct/Public';
            }

            // For AGENT role: Strictly "Self" or "Staff Info"
            const addedById = student.addedBy?.toString();
            const referredByVal = student.referredBy;
            const agentUserId = req.userId.toString();

            const staffInfo = (resolveMap[addedById] && resolveMap[addedById].role === 'Agent Staff') ? resolveMap[addedById]
                             : (resolveMap[referredByVal] && resolveMap[referredByVal].role === 'Agent Staff' ? resolveMap[referredByVal] : null);

            return staffInfo ? `${staffInfo.uniqueId} - ${staffInfo.name}` : 'Self';
          })(),
          isApplied: appCount > 0,
          applicationCount: appCount,
          documents: (function() {
            const docs = student.documents;
            if (!docs) return {};
            if (docs instanceof Map) return Object.fromEntries(docs);
            if (typeof docs.toObject === 'function') return docs.toObject();
            return docs;
          })(),
          createdAt: student.createdAt,
          updatedAt: student.updatedAt
        };
      });

      return res.status(200).json({
        success: true,
        data: formattedStudents,
        featureFlags: {
          multipleUniversity: isMultipleUniversityEnabled
        },
        pagination: {
          page: parseInt(page),
          limit: parseInt(limit),
          total: count,
          totalItems: count,
          pages: Math.ceil(count / limit)
        }
      });
    } catch (error) {
      console.error('Error in getAllStudents:', error);
      return res.status(500).json({ success: false, message: 'Failed to get students', error: error.message });
    }
  }

  /**
   * Get student by ID
   * GET /api/students/:id
   */
  static async getStudentById(req, res) {
    try {
      const { id } = req.params;

      let query = {};
      if (mongoose.isValidObjectId(id)) {
        query = { $or: [{ _id: id }, { studentId: id }, { tempStudentId: id }] };
      } else {
        query = { $or: [{ studentId: id }, { tempStudentId: id }] };
      }

      const student = await Student.findOne(query).select('-password -__v');

      if (!student) {
        return res.status(404).json({
          success: false,
          message: 'Student not found'
        });
      }
      if (student.isDeleted && req.userRole !== 'SUPER_ADMIN') {
        return res.status(404).json({
          success: false,
          message: 'Student not found'
        });
      }

      // Authorization check
      if (req.userRole === 'STUDENT') {
        if (student._id.toString() !== req.userId.toString()) {
          return res.status(403).json({
            success: false,
            message: 'Unauthorized access to student details'
          });
        }
      } else if (req.userRole === 'AGENT' || req.userRole === 'AGENT_STAFF') {
        const checkAgentId = req.userRole === 'AGENT' ? req.userId.toString() : req.user?.agent_id?.toString();
        const agentDoc = await Agent.findById(checkAgentId).select('uniqueId').lean();
        const agentUniqueId = agentDoc?.uniqueId;

        const isAuthorized = student.agentId?.toString() === checkAgentId ||
          student.referredBy?.toString() === checkAgentId ||
          (agentUniqueId && student.referredBy === agentUniqueId);

        // EXTRA RESTRICTION for STAFF: Can only view if they added or referred
        if (req.userRole === 'AGENT_STAFF' && isAuthorized) {
          const staffId = req.userId.toString();
          const staffUniqueId = req.user.uniqueId;
          const isStaffOwner = student.addedBy?.toString() === staffId || 
                               student.referredBy?.toString() === staffId ||
                               (staffUniqueId && student.referredBy === staffUniqueId);
          
          if (!isStaffOwner) {
            return res.status(403).json({
              success: false,
              message: 'Unauthorized access: You can only view students you have added.'
            });
          }
        }

        if (!isAuthorized) {
          return res.status(403).json({
            success: false,
            message: 'Unauthorized access to student details'
          });
        }
      } else if (req.userRole === 'COUNSELLOR') {
        const checkCounsellorId = req.userId.toString();
        const counsellorDoc = await Counsellor.findById(checkCounsellorId).select('uniqueId').lean();
        const counsellorUniqueId = counsellorDoc?.uniqueId;

        const isAuthorized = student.counsellorId?.toString() === checkCounsellorId ||
          student.referredBy?.toString() === checkCounsellorId ||
          (counsellorUniqueId && student.referredBy === counsellorUniqueId);

        if (!isAuthorized) {
          return res.status(403).json({
            success: false,
            message: 'Unauthorized access to student details'
          });
        }
      }

      // Resolve referrer and addedBy names for single student
      const resolveIds = [student.referredBy, student.addedBy].filter(id => id);
      const resolveMap = await StudentController.resolveReferrerNames(resolveIds);
      let refInfo = student.referredBy ? (resolveMap[student.referredBy.toString()] || resolveMap[student.referredBy]) : null;
      let addedByInfo = student.addedBy ? (resolveMap[student.addedBy.toString()] || resolveMap[student.addedBy]) : null;

      // Fetch applications for this student
      const applications = await Application.find({ studentId: id })
        .populate('stageRef', 'name')
        .populate('subStageRef', 'name')
        .sort({ createdAt: -1 });

      return res.status(200).json({
        success: true,
        data: {
          student: {
            ...student.toObject({ getters: true, virtuals: true }),
            documents: Object.fromEntries(student.documents || new Map()),
            referredByName: refInfo ? refInfo.name : student.referredBy,
            referredByRole: refInfo ? refInfo.role : 'N/A',
            referrerEmail: refInfo ? refInfo.email : 'N/A',
            referrerUniqueId: refInfo ? refInfo.uniqueId : 'N/A',
            referrerObjectId: refInfo ? refInfo.objectId : null,
            addedByName: (() => {
              if (req.userRole !== 'AGENT') {
                return student.addedBy ? (
                  (req.userRole === 'AGENT' && student.addedBy.toString() === req.userId?.toString())
                    ? 'Self'
                    : (addedByInfo
                      ? (addedByInfo.uniqueId !== 'N/A' 
                          ? `${addedByInfo.uniqueId} - ${addedByInfo.name} (${addedByInfo.email})`.trim()
                          : addedByInfo.name
                        )
                      : student.addedBy.toString()
                    )
                ) : 'Direct/Public';
              }
              const addedById = student.addedBy?.toString();
              const referredByVal = student.referredBy;
              const staffInfo = (resolveMap[addedById] && resolveMap[addedById].role === 'Agent Staff') ? resolveMap[addedById]
                               : (resolveMap[referredByVal] && resolveMap[referredByVal].role === 'Agent Staff' ? resolveMap[referredByVal] : null);
              return staffInfo ? `${staffInfo.uniqueId} - ${staffInfo.name}` : 'Self';
            })(),
            addedByDetails: (() => {
              if (req.userRole !== 'AGENT') return addedByInfo ? {
                  uniqueId: addedByInfo.uniqueId,
                  name: addedByInfo.name,
                  email: addedByInfo.email,
                  isSelf: (req.userRole === 'AGENT' && student.addedBy?.toString() === req.userId?.toString())
                } : null;

              const addedById = student.addedBy?.toString();
              const referredByVal = student.referredBy;
              const staffInfo = (resolveMap[addedById] && resolveMap[addedById].role === 'Agent Staff') ? resolveMap[addedById]
                               : (resolveMap[referredByVal] && resolveMap[referredByVal].role === 'Agent Staff' ? resolveMap[referredByVal] : null);

              if (staffInfo) {
                  return {
                      uniqueId: staffInfo.uniqueId,
                      name: staffInfo.name,
                      email: staffInfo.email,
                      isSelf: false
                  };
              }
              return null;
            })(),
            applications // Include applications in the response
          }
        }
      });
    } catch (error) {
      console.error('Get student error:', error);
      return res.status(500).json({
        success: false,
        message: 'Failed to get student',
        error: error.message
      });
    }
  }

  /**
   * Get current student's own profile (for logged in students)
   * GET /api/students/me
   */
  static async getMyProfile(req, res) {
    try {
      // req.user is already populated by authMiddleware and contains the student data
      const student = req.user;

      if (!student) {
        return res.status(404).json({
          success: false,
          message: 'Student profile not found'
        });
      }

      // Remove sensitive referral data before sending to student
      const studentData = student.toObject({ getters: true, virtuals: true });
      delete studentData.referredBy;
      delete studentData.referredByName;
      delete studentData.referredByRole;
      delete studentData.password;
      delete studentData.__v;

      return res.status(200).json({
        success: true,
        data: {
          student: {
            ...studentData,
            documents: Object.fromEntries(student.documents || new Map())
          }
        }
      });
    } catch (error) {
      console.error('Get my profile error:', error);
      return res.status(500).json({
        success: false,
        message: 'Failed to get profile',
        error: error.message
      });
    }
  }

  /**
   * Update current student's own profile
   * PUT /api/students/me
   */
  static async updateMyProfile(req, res) {
    try {
      const studentId = req.user._id;
      const updateData = req.body;

      // Remove fields that shouldn't be updated by student
      delete updateData.password;
      delete updateData.email; // Email shouldn't be changed directly
      delete updateData.firstName; // First Name shouldn't be changed directly
      delete updateData.referredBy;
      delete updateData.referredByName;
      delete updateData.referredByRole;
      delete updateData.isEmailVerified;
      delete updateData.role;
      delete updateData._id;

      // Update student
      const student = await Student.findByIdAndUpdate(
        studentId,
        { $set: updateData },
        { new: true, runValidators: true }
      );

      if (!student) {
        return res.status(404).json({
          success: false,
          message: 'Student not found'
        });
      }

      // Remove sensitive data
      const studentData = student.toObject({ getters: true, virtuals: true });
      delete studentData.referredBy;
      delete studentData.referredByName;
      delete studentData.referredByRole;
      delete studentData.password;
      delete studentData.__v;

      // Log audit
      await AuditService.logUpdate(
        req.user,
        'Student',
        student._id,
        {},
        updateData,
        req,
        `Student profile updated by student self (${student.firstName} ${student.lastName})`
      );

      return res.status(200).json({
        success: true,
        message: 'Profile updated successfully',
        data: {
          student: studentData
        }
      });
    } catch (error) {
      console.error('Update my profile error:', error);
      return res.status(500).json({
        success: false,
        message: 'Failed to update profile',
        error: error.message
      });
    }
  }

  /**
   * Delete student
   * DELETE /api/students/:id
   */
  static async deleteStudent(req, res) {
    try {
      const { id } = req.params;

      const student = await Student.findById(id);

      if (!student) {
        return res.status(404).json({
          success: false,
          message: 'Student not found'
        });
      }
      if (student.isDeleted) {
        return res.status(200).json({
          success: true,
          message: 'Student deleted successfully'
        });
      }

      // Authorization check (Agents and Staff can delete parent Agent's students)
      if (req.userRole === 'AGENT' || req.userRole === 'AGENT_STAFF') {
        const agentIdCheck = req.userRole === 'AGENT' ? req.userId.toString() : req.user?.agent_id?.toString();
        const isOwner = student.referredBy?.toString() === agentIdCheck ||
          student.agentId?.toString() === agentIdCheck;

        // EXTRA RESTRICTION for STAFF: Can only delete if they added or referred
        if (req.userRole === 'AGENT_STAFF' && isOwner) {
          const staffId = req.userId.toString();
          const staffUniqueId = req.user.uniqueId;
          const isStaffOwner = student.addedBy?.toString() === staffId || 
                               student.referredBy?.toString() === staffId ||
                               (staffUniqueId && student.referredBy === staffUniqueId);
          
          if (!isStaffOwner) {
            return res.status(403).json({
              success: false,
              message: 'Unauthorized: You can only delete students you have added.'
            });
          }
        }

        if (!isOwner) {
          return res.status(403).json({
            success: false,
            message: 'Unauthorized: You can only delete students belonging to your agency'
          });
        }
      } else if (req.userRole === 'COUNSELLOR') {
        const counsellorIdCheck = req.userId.toString();
        const counsellorDoc = await Counsellor.findById(counsellorIdCheck).select('uniqueId').lean();
        const counsellorUniqueId = counsellorDoc?.uniqueId;

        const isOwner = student.referredBy?.toString() === counsellorIdCheck ||
          student.counsellorId?.toString() === counsellorIdCheck ||
          (counsellorUniqueId && student.referredBy === counsellorUniqueId);

        if (!isOwner) {
          return res.status(403).json({
            success: false,
            message: 'Unauthorized: You can only delete students assigned to you'
          });
        }
      }

      // Check for paid applications
      const paidApplicationsCount = await Application.countDocuments({
        studentId: id,
        paymentStatus: 'paid'
      });

      if (paidApplicationsCount > 0) {
        return res.status(400).json({
          success: false,
          message: 'Cannot delete student: This student has one or more paid applications.'
        });
      }

      student.isDeleted = true;
      student.deletedAt = new Date();
      student.deletedById = req.userId;
      student.deletedByRole = req.userRole;
      student.deletedByName = getActorDisplayName(req.user);
      student.status = 'inactive';
      await student.save();
      await Application.updateMany(
        {
          studentId: student._id,
          isDeleted: { $ne: true },
        },
        {
          $set: {
            isDeleted: true,
            deletedAt: new Date(),
            deletedById: req.userId,
            deletedByRole: req.userRole,
            deletedByName: getActorDisplayName(req.user),
          },
        }
      );

      // Log audit
      await AuditService.logDelete(
        req.user,
        'Student',
        id,
        {
          studentName: `${student.firstName} ${student.lastName}`,
          email: student.email,
          studentId: student.studentId
        },
        req,
        `Student '${student.firstName} ${student.lastName}' (${student.studentId}) moved to trash by ${req.user.name || req.user.email}`
      );

      return res.status(200).json({
        success: true,
        message: 'Student deleted successfully'
      });
    } catch (error) {
      console.error('Delete student error:', error);
      return res.status(500).json({
        success: false,
        message: 'Failed to delete student',
        error: error.message
      });
    }
  }

  /**
   * Restore student from trash
   * PUT /api/students/:id/restore
   */
  static async restoreStudent(req, res) {
    try {
      const { id } = req.params;
      const student = await Student.findOne({ _id: id, isDeleted: true });

      if (!student) {
        return res.status(404).json({
          success: false,
          message: 'Student not found in trash'
        });
      }

      student.isDeleted = false;
      student.deletedAt = null;
      student.deletedById = null;
      student.deletedByRole = null;
      student.deletedByName = null;
      student.status = 'active';
      await student.save();

      await AuditService.logUpdate(
        req.user,
        'Student',
        student._id,
        {},
        { restored: true },
        req,
        `Student '${student.firstName} ${student.lastName}' (${student.studentId}) restored from trash by ${req.user.name || req.user.email}`
      );

      return res.status(200).json({
        success: true,
        message: 'Student restored successfully',
        data: { student }
      });
    } catch (error) {
      console.error('Restore student error:', error);
      return res.status(500).json({
        success: false,
        message: 'Failed to restore student',
        error: error.message
      });
    }
  }

  /**
   * Permanently delete student from trash
   * DELETE /api/students/:id/permanent
   */
  static async permanentlyDeleteStudent(req, res) {
    try {
      const { id } = req.params;
      const student = await Student.findOne({ _id: id, isDeleted: true });

      if (!student) {
        return res.status(404).json({
          success: false,
          message: 'Student not found in trash'
        });
      }

      const linkedApplicationsCount = await Application.countDocuments({ studentId: student._id });
      if (linkedApplicationsCount > 0) {
        return res.status(400).json({
          success: false,
          message: 'Cannot permanently delete student while linked applications exist. Delete those applications first.'
        });
      }

      try {
        deleteStudentDocuments(student);
      } catch (err) {
        console.error('Error deleting student documents during permanent delete:', err);
      }

      await Student.deleteOne({ _id: student._id });

      await AuditService.logDelete(
        req.user,
        'Student',
        student._id,
        {
          studentName: `${student.firstName} ${student.lastName}`,
          email: student.email,
          studentId: student.studentId
        },
        req,
        `Student '${student.firstName} ${student.lastName}' (${student.studentId}) permanently deleted from trash by ${req.user.name || req.user.email}`
      );

      return res.status(200).json({
        success: true,
        message: 'Student permanently deleted successfully'
      });
    } catch (error) {
      console.error('Permanent delete student error:', error);
      return res.status(500).json({
        success: false,
        message: 'Failed to permanently delete student',
        error: error.message
      });
    }
  }

  /**
   * Create student (Admin/Agent Manual Creation)
   * POST /api/students
   */
  static async createStudent(req, res) {
    try {
      const {
        name,
        firstName,
        lastName,
        email,
        phone,
        password = 'Student@123',
        dateOfBirth,
        gender,
        nationality,
        passportNumber,
        passportExpiry,
        maritalStatus,
        address,
        city,
        state,
        country,
        postalCode,
        homeContactNumber,
        referredBy,
        countryCode,
        fatherName,
        motherName,
        // Education
        educationCountry,
        highestLevel,
        gradingScheme,
        gradeAverage,
        // Test Scores
        examType,
        examDate,
        listeningScore,
        readingScore,
        writingScore,
        speakingScore,
        overallScore,
        visaRefusal,
        visa_refusal,
        studyPermit,
        backgroundDetails,
        background_details,
        // New Fields (Both casings for resilience)
        qualifications,
        neetYear,
        neetMarks,
        neetRank,
        neet_year,
        neet_marks,
        neet_rank,
        transferProgram,
        transferYear,
        transferGrade,
        transferCountry,
        transfer_program,
        transfer_year,
        transfer_grade,
        transfer_country
      } = req.body;
 
      /**
       * VALIDATION LOGIC:
       * For Admin, Superadmin, and Counsellor roles, only First Name and Email are mandatory.
       * If NEED_STU_CREATE_VALIDATION is false (in .env), they can skip other details like phone, dob, etc.
       * The student record will still be marked as 'completed' so they can log in.
       */

      // Check if email exists
      const existingStudent = await Student.findOne({ email: email.toLowerCase() });
      if (existingStudent) {
        return res.status(400).json({
          success: false,
          message: 'Email already exists'
        });
      }

      // Import generateStudentCode
      const { generateStudentCode } = require('../utils/studentCodeGenerator');

      // Generate sequential student unique ID (STU10001, STU10002, ...)
      const studentUniqueId = await generateStudentCode();

      // Generate setup token (expires in 24 hours)
      const crypto = require('crypto');
      const setupToken = crypto.randomBytes(32).toString('hex');
      const hashedToken = crypto.createHash('sha256').update(setupToken).digest('hex');
      const tokenExpires = new Date(Date.now() + 24 * 60 * 60 * 1000);

      // Resolve creator's uniqueId for referredBy (instead of raw ObjectId)
      let resolvedReferredBy = referredBy || null;
      if (req.userRole === 'AGENT') {
        const agentDoc = await Agent.findById(req.userId).select('uniqueId').lean();
        resolvedReferredBy = agentDoc?.uniqueId || req.userId.toString();
      } else if (req.userRole === 'AGENT_STAFF') {
        const agentDoc = await Agent.findById(req.user.agent_id).select('uniqueId').lean();
        resolvedReferredBy = agentDoc?.uniqueId || req.user.agent_id.toString();
      } else if (req.userRole === 'COUNSELLOR') {
        const counsellorDoc = await Counsellor.findById(req.userId).select('uniqueId').lean();
        resolvedReferredBy = counsellorDoc?.uniqueId || req.userId.toString();
      } else if (['ADMIN', 'SUPER_ADMIN'].includes(req.userRole)) {
        resolvedReferredBy = req.user.uniqueId || req.userId.toString();
      }

      // Create student
      const student = new Student({
        studentId: studentUniqueId,
        uniqueId: studentUniqueId,
        firstName: firstName || name?.split(' ')[0],
        lastName: lastName || name?.split(' ').slice(1).join(' ') || '',
        email: email.toLowerCase(),
        phone,
        // System generated students don't have password yet, they set it via link
        isPasswordSet: false,
        passwordSetupToken: hashedToken,
        passwordSetupExpires: tokenExpires,
        dateOfBirth,
        gender,
        nationality,
        passportNumber,
        passportExpiry,
        maritalStatus,
        address,
        city,
        state,
        country,
        postalCode,
        countryCode,
        fatherName,
        motherName,
        referredBy: resolvedReferredBy,
        agentId: req.userRole === 'AGENT' ? req.userId : (req.userRole === 'AGENT_STAFF' ? req.user.agent_id : null),
        counsellorId: req.userRole === 'COUNSELLOR' ? req.userId : null,
        addedBy: req.userId,
        addedByRole: req.userRole,
        addedByModel: req.userRole === 'AGENT' ? 'Agent' : req.userRole === 'AGENT_STAFF' ? 'AgentStaff' : req.userRole === 'COUNSELLOR' ? 'Counsellor' : 'User',
        isCompleted: true, // Manual creation is always completed
        isDraft: false,
        isEmailVerified: true, // Admin created students don't need email verification
        emailVerifiedAt: new Date(),
        // New Fields
        educationCountry,
        highestLevel,
        gradingScheme,
        gradeAverage,
        examType,
        examDate,
        listeningScore,
        readingScore,
        writingScore,
        speakingScore,
        overallScore,
        visaRefusal: visaRefusal || visa_refusal,
        visa_refusal: visa_refusal || visaRefusal,
        studyPermit,
        backgroundDetails: backgroundDetails || background_details,
        background_details: background_details || backgroundDetails,
        // Added New Fields
        qualifications: qualifications || [],
        neet_year: neet_year || neetYear,
        neet_marks: neet_marks || neetMarks,
        neet_rank: neet_rank || neetRank,
        neetYear: neetYear || neet_year,
        neetMarks: neetMarks || neet_marks,
        neetRank: neetRank || neet_rank,
        transfer_program: transfer_program || transferProgram,
        transfer_year: transfer_year || transferYear,
        transfer_grade: transfer_grade || transferGrade,
        transfer_country: transfer_country || transferCountry,
        transferProgram: transferProgram || transfer_program,
        transferYearSemester: transferYear || transfer_year,
        transferGrade: transferGrade || transfer_grade,
        transferCountry: transferCountry || transfer_country
      });

      await student.save();

      // Extract necessary data from req for background tasks (to avoid req context issues post-response)
      const actorData = req.user;
      const ip = req.ip;
      const userAgent = req.get('user-agent');
      // Create a minimal fake req object for services that expect one
      const minimalReq = { ip, get: (header) => header === 'user-agent' ? userAgent : null };

      // Send response first for instant feedback (Background tasks follow)
      res.status(201).json({
        success: true,
        message: 'Student created successfully',
        data: { student: student.toObject({ getters: true, virtuals: false }) }
      });

      // Background Tasks (Executed after response)
      setImmediate(async () => {
        try {
          // Log audit
          await AuditService.logCreate(
            actorData,
            'Student',
            student._id,
            {
              studentName: `${student.firstName} ${student.lastName}`,
              email: student.email,
              description: 'Manual registration'
            },
            minimalReq
          );

          // Trigger internal notifications
          const { resolveReferrerAndNotify } = require('../utils/registrationHelpers');
          await resolveReferrerAndNotify(student);

          // Send welcome email
          const emailService = require('../services/emailService');
          await emailService.sendStudentWelcomeEmail(student, setupToken);

          console.log('Background tasks (Audit, Notify, Email) completed for student:', student.studentId);
        } catch (bgError) {
          console.error('Error in background student creation tasks:', bgError);
        }
      });

      return;
    } catch (error) {
      console.error('Create student error:', error);
      return res.status(500).json({
        success: false,
        message: 'Failed to create student',
        error: error.message
      });
    }
  }

  /**
   * Update student
   * PUT /api/students/:id
   */
  static async updateStudent(req, res) {
    try {
      const { id } = req.params;
      const updateData = req.body;

      // Remove fields that shouldn't be updated directly
      delete updateData.password;
      delete updateData.studentId;
      delete updateData._id;

      const student = await Student.findById(id);

      if (!student || student.isDeleted) {
        return res.status(404).json({
          success: false,
          message: 'Student not found'
        });
      }

      // Authorization check: Agents and Staff can update students belonging to their agency
      if (req.userRole === 'AGENT' || req.userRole === 'AGENT_STAFF') {
        const checkAgentId = req.userRole === 'AGENT' ? req.userId.toString() : req.user?.agent_id?.toString();
        const agentDoc = await Agent.findById(checkAgentId).select('uniqueId').lean();
        const agentUniqueId = agentDoc?.uniqueId;

        const isOwner = student.referredBy?.toString() === checkAgentId ||
          student.agentId?.toString() === checkAgentId ||
          (agentUniqueId && student.referredBy === agentUniqueId);

        if (!isOwner) {
          return res.status(403).json({
            success: false,
            message: 'Unauthorized: You can only update students belonging to your agency'
          });
        }
      } else if (req.userRole === 'COUNSELLOR') {
        const checkCounsellorId = req.userId.toString();
        const counsellorDoc = await Counsellor.findById(checkCounsellorId).select('uniqueId').lean();
        const counsellorUniqueId = counsellorDoc?.uniqueId;

        const isOwner = student.counsellorId?.toString() === checkCounsellorId ||
          student.referredBy?.toString() === checkCounsellorId ||
          (counsellorUniqueId && student.referredBy === counsellorUniqueId);

        if (!isOwner) {
          return res.status(403).json({
            success: false,
            message: 'Unauthorized: You can only update students assigned to you'
          });
        }
      }

      const updatedStudent = await Student.findByIdAndUpdate(
        id,
        { $set: updateData },
        { new: true, runValidators: true }
      ).select('-password -__v');

      // Log audit
      await AuditService.logUpdate(
        req.user,
        'Student',
        id,
        {},
        updateData,
        req,
        `Student '${updatedStudent.firstName} ${updatedStudent.lastName}' (${updatedStudent.studentId}) updated by ${req.user.name || req.user.email}`
      );

      console.log('Student updated:', id);

      return res.status(200).json({
        success: true,
        message: 'Student updated successfully',
        data: { student: updatedStudent }
      });
    } catch (error) {
      console.error('Update student error:', error);
      return res.status(500).json({
        success: false,
        message: 'Failed to update student',
        error: error.message
      });
    }
  }

  /**
   * Upload student document
   * POST /api/students/:id/documents
   */
  static async uploadDocument(req, res) {
    try {
      const { id } = req.params;
      const documentName = (req.body.documentName || '').toLowerCase().replace(/[^a-z0-9]/g, '_').replace(/_+/g, '_');
      const file = req.file;

      if (!file) {
        return res.status(400).json({ success: false, message: 'No file uploaded' });
      }

      const student = await Student.findById(id);
      if (!student) {
        if (file && fs.existsSync(file.path)) fs.unlinkSync(file.path);
        return res.status(404).json({ success: false, message: 'Student not found' });
      }

      // Authorization check (same as before)
      if (req.userRole === 'AGENT' || req.userRole === 'AGENT_STAFF') {
        const checkAgentId = req.userRole === 'AGENT' ? req.userId.toString() : req.user?.agent_id?.toString();
        const agentDoc = await Agent.findById(checkAgentId).select('uniqueId').lean();
        const agentUniqueId = agentDoc?.uniqueId;

        const isOwner = student.agentId?.toString() === checkAgentId ||
          student.referredBy?.toString() === checkAgentId ||
          (agentUniqueId && student.referredBy === agentUniqueId);

        if (!isOwner) {
          if (file && fs.existsSync(file.path)) fs.unlinkSync(file.path);
          return res.status(403).json({ success: false, message: 'Unauthorized' });
        }
      } else if (req.userRole === 'COUNSELLOR') {
        const checkCounsellorId = req.userId.toString();
        const counsellorDoc = await Counsellor.findById(checkCounsellorId).select('uniqueId').lean();
        const counsellorUniqueId = counsellorDoc?.uniqueId;

        const isAuthorized = student.counsellorId?.toString() === checkCounsellorId ||
          student.referredBy?.toString() === checkCounsellorId ||
          (counsellorUniqueId && student.referredBy === counsellorUniqueId);

        if (!isAuthorized) {
          if (file && fs.existsSync(file.path)) fs.unlinkSync(file.path);
          return res.status(403).json({ success: false, message: 'Unauthorized' });
        }
      }

      // 1. Handle Overwrite: Delete old file if exists
      if (student.documents && student.documents.has(documentName)) {
        const oldRelativePath = student.documents.get(documentName);
        const oldFullPath = path.join(process.cwd(), oldRelativePath);
        try {
          if (fs.existsSync(oldFullPath)) fs.unlinkSync(oldFullPath);
        } catch (err) {
          console.error('Failed to delete old file:', err);
        }
      }

      // 2. Clear potential duplicate logic:
      // We already handle overwrite by deleting student.documents.get(documentName) path above.
      // This works even if the old path was in a dated folder and the new one is not.

      const relativePath = moveFileToEntityFolder(file, student, documentName, 'students');

      if (!student.documents) student.documents = new Map();
      student.documents.set(documentName, relativePath);
      student.markModified('documents');
      await student.save();

      // Log audit
      await AuditService.logUpdate(
        req.user,
        'Student',
        id,
        { action: 'upload_document', document: documentName },
        {},
        req,
        `Document '${documentName}' uploaded for student '${student.firstName} ${student.lastName}' by ${req.user.name || req.user.email}`
      );

      console.log('Document uploaded for student:', id);

      return res.status(201).json({
        success: true,
        message: 'Document uploaded successfully',
        data: {
          student,
          documents: Object.fromEntries(student.documents),
          document: {
            documentName: documentName,
            documentUrl: relativePath,
            verified: false
          }
        }
      });
    } catch (error) {
      console.error('Upload document error:', error);
      return res.status(500).json({
        success: false,
        message: 'Failed to upload document',
        error: error.message
      });
    }
  }

  /**
   * Upload current student's own document
   * POST /api/students/me/documents
   */
  static async uploadMyDocument(req, res) {
    try {
      const documentName = (req.body.documentName || '').toLowerCase().replace(/[^a-z0-9]/g, '_').replace(/_+/g, '_');
      const file = req.file;

      if (!file) {
        return res.status(400).json({ success: false, message: 'No file uploaded' });
      }

      const student = await Student.findById(req.userId);
      if (!student) {
        if (file && fs.existsSync(file.path)) fs.unlinkSync(file.path);
        return res.status(404).json({ success: false, message: 'Student not found' });
      }

      // 1. Handle Overwrite
      if (student.documents && student.documents.has(documentName)) {
        const oldRelativePath = student.documents.get(documentName);
        const oldFullPath = path.join(process.cwd(), oldRelativePath);
        try { if (fs.existsSync(oldFullPath)) fs.unlinkSync(oldFullPath); } catch (e) { }
      }

      const relativePath = moveFileToEntityFolder(file, student, documentName, 'students');

      if (!student.documents) student.documents = new Map();
      student.documents.set(documentName, relativePath);
      student.markModified('documents');
      await student.save();

      // Log audit
      await AuditService.logUpdate(
        student,
        'Student',
        student._id,
        { action: 'upload_document_by_student', document: documentName },
        {},
        req,
        `Document '${documentName}' uploaded by student self (${student.firstName} ${student.lastName})`
      );

      return res.status(201).json({
        success: true,
        message: 'Document uploaded successfully',
        data: {
          student,
          documents: Object.fromEntries(student.documents)
        }
      });

      console.log('Document uploaded by student:', student._id);
    } catch (error) {
      console.error('Upload my document error:', error);
      return res.status(500).json({
        success: false,
        message: 'Failed to upload document',
        error: error.message
      });
    }
  }

  /**
   * Delete student document
   * DELETE /api/students/:id/documents/:documentName
   */
  static async deleteDocument(req, res) {
    try {
      const { id, documentName } = req.params;

      const student = await Student.findById(id);
      if (!student) {
        return res.status(404).json({ success: false, message: 'Student not found' });
      }

      // Authorization check
      if (req.userRole === 'AGENT' || req.userRole === 'AGENT_STAFF') {
        const checkAgentId = req.userRole === 'AGENT' ? req.userId.toString() : req.user?.agent_id?.toString();
        const agentDoc = await Agent.findById(checkAgentId).select('uniqueId').lean();
        const agentUniqueId = agentDoc?.uniqueId;

        const isOwner = student.agentId?.toString() === checkAgentId ||
          student.referredBy?.toString() === checkAgentId ||
          (agentUniqueId && student.referredBy === agentUniqueId);

        if (!isOwner) {
          return res.status(403).json({ success: false, message: 'Unauthorized' });
        }
      }

      if (!student.documents || !student.documents.get(documentName)) {
        return res.status(404).json({ success: false, message: 'Document not found' });
      }

      const filePath = student.documents.get(documentName);
      try {
        const absolutePath = path.join(process.cwd(), filePath);
        if (fs.existsSync(absolutePath)) fs.unlinkSync(absolutePath);
      } catch (err) {
        console.error('File delete error:', err);
      }

      // If document is admission_letter, also remove from AdmissionLetter records
      if (documentName === 'admission_letter') {
        try {
          await AdmissionLetter.deleteMany({ studentId: id });
        } catch (err) {
          console.error('Error deleting AdmissionLetter records:', err);
        }
      }

      student.documents.delete(documentName);
      student.markModified('documents');
      await student.save();

      // Log audit
      await AuditService.logUpdate(
        req.user,
        'Student',
        id,
        { action: 'delete_document', document: documentName },
        {},
        req,
        `Document '${documentName}' deleted for student '${student.firstName} ${student.lastName}' by ${req.user.name || req.user.email}`
      );

      return res.status(200).json({ success: true, message: 'Document deleted successfully', data: { documents: student.documents } });
    } catch (error) {
      console.error('Error in getAllStudents:', error);
      res.status(500).json({
        message: 'Internal Server Error',
        error: error.message,
        stack: process.env.NODE_ENV === 'development' ? error.stack : undefined
      });
    }
  }
  /**
   * Delete current student's own document
   * DELETE /api/students/me/documents/:documentName
   */
  static async deleteMyDocument(req, res) {
    try {
      const { documentName } = req.params;
      const studentId = req.userId;

      const student = await Student.findById(studentId);
      if (!student) {
        return res.status(404).json({ success: false, message: 'Student not found' });
      }

      if (!student.documents || !student.documents.get(documentName)) {
        return res.status(404).json({ success: false, message: 'Document not found' });
      }

      const filePath = student.documents.get(documentName);
      try {
        const absolutePath = path.join(process.cwd(), filePath);
        if (fs.existsSync(absolutePath)) fs.unlinkSync(absolutePath);
      } catch (err) {
        console.error('File delete error:', err);
      }

      // If document is admission_letter, also remove from AdmissionLetter records
      if (documentName === 'admission_letter') {
        try {
          await AdmissionLetter.deleteMany({ studentId: studentId });
        } catch (err) {
          console.error('Error deleting AdmissionLetter records:', err);
        }
      }

      student.documents.delete(documentName);
      student.markModified('documents');
      await student.save();

      // Log audit
      await AuditService.logUpdate(
        student,
        'Student',
        student._id,
        { action: 'delete_document_by_student', document: documentName },
        {},
        req,
        `Document '${documentName}' deleted by student self (${student.firstName} ${student.lastName})`
      );

      return res.status(200).json({ success: true, message: 'Document deleted successfully', data: { documents: student.documents } });
    } catch (error) {
      console.error('Delete my document error:', error);
      return res.status(500).json({ success: false, message: 'Failed to delete document', error: error.message });
    }
  }

  /**
   * Upload multiple student documents
   * POST /api/students/:id/documents/bulk
   */
  static async uploadBulkDocuments(req, res) {
    try {
      const { id } = req.params;
      const files = req.files;

      if (!files || Object.keys(files).length === 0) {
        return res.status(400).json({ success: false, message: 'No files uploaded' });
      }

      const student = await Student.findById(id);
      if (!student) {
        Object.values(files).flat().forEach(file => {
          if (file && fs.existsSync(file.path)) fs.unlinkSync(file.path);
        });
        return res.status(404).json({ success: false, message: 'Student not found' });
      }

      // Authorization check
      if (req.userRole === 'AGENT' || req.userRole === 'AGENT_STAFF') {
        const checkAgentId = req.userRole === 'AGENT' ? req.userId.toString() : req.user?.agent_id?.toString();
        const agentDoc = await Agent.findById(checkAgentId).select('uniqueId').lean();
        const agentUniqueId = agentDoc?.uniqueId;

        const isOwner = student.agentId?.toString() === checkAgentId ||
          student.referredBy?.toString() === checkAgentId ||
          (agentUniqueId && student.referredBy === agentUniqueId);

        if (!isOwner) {
          Object.values(files).flat().forEach(file => {
            if (fs.existsSync(file.path)) fs.unlinkSync(file.path);
          });
          return res.status(403).json({ success: false, message: 'Unauthorized' });
        }
      }

      const uploadedDocs = {};
      for (const [fieldName, fileArray] of Object.entries(files)) {
        const file = fileArray[0];

        // Handle Overwrite
        if (student.documents && student.documents.has(fieldName)) {
          const oldRelativePath = student.documents.get(fieldName);
          const oldFullPath = path.join(process.cwd(), oldRelativePath);
          try { if (fs.existsSync(oldFullPath)) fs.unlinkSync(oldFullPath); } catch (e) { }
        }

        const relativePath = moveFileToEntityFolder(file, student, fieldName, 'students');

        if (!student.documents) student.documents = new Map();
        student.documents.set(fieldName, relativePath);
        uploadedDocs[fieldName] = relativePath;
      }

      student.markModified('documents');
      await student.save();

      // Log audit
      await AuditService.logUpdate(
        req.user,
        'Student',
        id,
        { action: 'bulk_upload_documents', documents: Object.keys(uploadedDocs) },
        {},
        req,
        `Bulk documents upload (${Object.keys(uploadedDocs).join(', ')}) for student '${student.firstName} ${student.lastName}' by ${req.user.name || req.user.email}`
      );

      return res.status(200).json({
        success: true,
        message: 'Documents uploaded successfully',
        data: {
          student,
          documents: Object.fromEntries(student.documents)
        }
      });
    } catch (error) {
      if (req.files) {
        Object.values(req.files).flat().forEach(file => {
          try { if (fs.existsSync(file.path)) fs.unlinkSync(file.path); } catch (e) { }
        });
      }
      console.error('Bulk upload student docs error:', error);
      return res.status(500).json({ success: false, message: 'Failed to upload documents', error: error.message });
    }
  }
  /**
   * Get unique countries, states, and cities of students
   * GET /api/students/locations/unique
   */
  static async getUniqueLocations(req, res) {
    try {
      const { country, state, city, onlyDeleted = 'false' } = req.query;
      const isTrashView = String(onlyDeleted).toLowerCase() === 'true';

      if (isTrashView && req.userRole !== 'SUPER_ADMIN') {
        return res.status(403).json({ success: false, message: 'Only super admin can access student trash locations' });
      }

      const baseQuery = { isDeleted: isTrashView ? true : { $ne: true } };

      // Role based filtering for unique locations (Consistent with getAllStudents)
      if (req.userRole === 'AGENT' || req.userRole === 'AGENT_STAFF') {
        const agentIdString = req.userRole === 'AGENT' ? req.userId.toString() : req.user?.agent_id?.toString();

        if (req.userRole === 'AGENT_STAFF') {
          const staffUniqueId = req.user.uniqueId;
          const staffId = req.userId.toString();
          baseQuery.$or = [
            { addedBy: new mongoose.Types.ObjectId(staffId) },
            { referredBy: staffId }
          ];
          if (staffUniqueId) baseQuery.$or.push({ referredBy: staffUniqueId });
        } else {
          baseQuery.$or = [{ referredBy: agentIdString }];
          if (mongoose.isValidObjectId(agentIdString)) {
            baseQuery.$or.push({ agentId: new mongoose.Types.ObjectId(agentIdString) });
          }
          const agentDoc = await Agent.findById(mongoose.isValidObjectId(agentIdString) ? agentIdString : null).select('uniqueId').lean();
          if (agentDoc && agentDoc.uniqueId) baseQuery.$or.push({ referredBy: agentDoc.uniqueId });
        }
      } else if (req.userRole === 'COUNSELLOR') {
        const counsellorIdString = req.userId.toString();
        baseQuery.$or = [{ referredBy: counsellorIdString }];
        if (mongoose.isValidObjectId(counsellorIdString)) {
          const counsellorObjectId = new mongoose.Types.ObjectId(counsellorIdString);
          baseQuery.$or.push({ counsellorId: counsellorObjectId });
          baseQuery.$or.push({ addedBy: counsellorObjectId });
        }
        const counsellorDoc = await Counsellor.findById(mongoose.isValidObjectId(counsellorIdString) ? counsellorIdString : null).select('uniqueId').lean();
        if (counsellorDoc && counsellorDoc.uniqueId) baseQuery.$or.push({ referredBy: counsellorDoc.uniqueId });
      }

      const stateQuery = { ...baseQuery };
      if (country) stateQuery.country = { $regex: new RegExp(`^${country}$`, 'i') };

      const cityQuery = { ...stateQuery };
      if (state) cityQuery.state = { $regex: new RegExp(`^${state}$`, 'i') };

      const [countries, states, cities] = await Promise.all([
        Student.distinct('country', baseQuery),
        Student.distinct('state', stateQuery),
        Student.distinct('city', { ...cityQuery, ...(city && { city }) })
      ]);

      return res.status(200).json({
        success: true,
        data: {
          countries: countries.filter(Boolean).sort(),
          states: states.filter(Boolean).sort(),
          cities: cities.filter(Boolean).sort()
        }
      });
    } catch (error) {
      console.error('Get unique student locations error:', error);
      return res.status(500).json({ success: false, message: 'Failed to fetch unique locations' });
    }
  }

  /**
   * Get unique values for a field (Bulk Update Tool)
   * GET /api/students/bulk/unique-values?field=<field>
   */
  static async getBulkUniqueValues(req, res) {
    try {
      const { field } = req.query;
      const validFields = ['country', 'state', 'city'];

      if (!field || !validFields.includes(field)) {
        return res.status(400).json({ success: false, message: 'Invalid or missing field' });
      }

      // Ensure no caching for this administrative tool
      res.set('Cache-Control', 'no-store, no-cache, must-revalidate, private');

      // Get every single unique value in the collection
      const values = await Student.distinct(field);

      // Keep everything that isn't null/undefined, ensuring test records show up
      const filteredValues = values
        .map(v => typeof v === 'string' ? v.trim() : v)
        .filter(v => v !== null && v !== undefined)
        .sort((a, b) => String(a).localeCompare(String(b)));

      // Remove duplicates that might have been caused by extra spaces
      const uniqueValues = [...new Set(filteredValues)];

      return res.status(200).json({
        success: true,
        message: `Unique ${field} values retrieved`,
        data: uniqueValues
      });
    } catch (error) {
      console.error('Get bulk unique values error', { error: error.message });
      return res.status(500).json({ success: false, message: 'Failed to fetch unique values', error: error.message });
    }
  }

  /**
   * Get count of records that will be updated
   * GET /api/students/bulk/update-count?field=<field>&values[]=<value>
   */
  static async getBulkUpdateCount(req, res) {
    try {
      const { field, values } = req.query;
      const validFields = ['country', 'state', 'city'];

      if (!field || !validFields.includes(field)) {
        return res.status(400).json({ success: false, message: 'Invalid or missing field' });
      }

      const oldValues = Array.isArray(values) ? values : [values];
      if (!oldValues.length) {
        return res.status(200).json({ success: true, message: 'Matching record count', data: { count: 0 } });
      }

      const query = { [field]: { $in: oldValues } };
      const count = await Student.countDocuments(query);

      return res.status(200).json({
        success: true,
        message: 'Matching record count',
        data: { count }
      });
    } catch (error) {
      console.error('Get bulk update count error', { error: error.message });
      return res.status(500).json({ success: false, message: 'Failed to fetch record count', error: error.message });
    }
  }

  /**
   * Perform bulk field update
   * POST /api/students/bulk/update-data
   */
  static async bulkUpdateStudentData(req, res) {
    try {
      const { field, oldValues, newValue } = req.body;
      const validFields = ['country', 'state', 'city'];

      if (!field || !validFields.includes(field)) {
        return res.status(400).json({ success: false, message: 'Invalid or missing field' });
      }

      if (!Array.isArray(oldValues) || !oldValues.length) {
        return res.status(400).json({ success: false, message: 'Old values list is required' });
      }

      if (!newValue || typeof newValue !== 'string') {
        return res.status(400).json({ success: false, message: 'New value string is required' });
      }

      const status = await Student.updateMany(
        { [field]: { $in: oldValues } },
        { $set: { [field]: newValue.trim() } }
      );

      // Add audit log
      const auditData = {
        action: 'BULK_UPDATE_STUDENT_DATA',
        entityType: 'Student',
        description: `Bulk updated ${field} from [${oldValues.join(', ')}] to "${newValue}" for ${status.modifiedCount} students.`,
        oldValues: { [field]: oldValues },
        newValues: { [field]: newValue }
      };

      // Populate actor data from authenticated user
      if (req.user) {
        AuditService._populateActorData(auditData, req.user);
      }

      await AuditService.log(auditData);

      return res.status(200).json({
        success: true,
        message: 'Bulk update successful',
        data: { modifiedCount: status.modifiedCount }
      });
    } catch (error) {
      console.error('Bulk update student data error', { error: error.message });
      return ResponseHandler.serverError(res, 'Failed to perform bulk update', error);
    }
  }

  /**
   * @route   POST /api/students/create-for-agent
   * @desc    Admin creates a student and attributes them to a specific agent
   * @access  Private (Admin, Super Admin)
   */
  static async createStudentForAgent(req, res) {
    try {
      const {
        firstName,
        lastName,
        email,
        phone,
        agentId,
        staffId,
        referredBy, // Optionally passed uniqueId
        countryCode,
        fatherName,
        motherName,
        dateOfBirth,
        gender,
        nationality,
        passportNumber,
        passportExpiry,
        maritalStatus,
        address,
        city,
        state,
        country,
        postalCode,
        educationCountry,
        highestLevel,
        gradingScheme,
        gradeAverage,
        examType,
        examDate,
        listeningScore,
        readingScore,
        writingScore,
        speakingScore,
        overallScore,
        visaRefusal,
        backgroundDetails,
        qualifications,
        neetYear,
        neetMarks,
        neetRank,
        transferProgram,
        transferYear,
        transferGrade,
        transferCountry,
        sendNotification,
      } = req.body;

      // 1. Mandatory Validation
      if (!firstName || !agentId) {
        return ResponseHandler.badRequest(res, 'First name and agentId are required');
      }

      // 2. Check if email exists
      if (email && email.trim() !== '') {
        const existingStudent = await Student.findOne({ email: email.trim().toLowerCase() });
        if (existingStudent) {
          return ResponseHandler.badRequest(res, 'Email already exists');
        }
      }

      // 3. Resolve Agent and optional Staff
      const targetAgent = await Agent.findById(agentId).select('uniqueId').lean();
      if (!targetAgent) {
        return ResponseHandler.notFound(res, 'Selected agent not found');
      }

      let referralId = targetAgent.uniqueId;
      if (staffId) {
        const { AgentStaff } = require('../models');
        const targetStaff = await AgentStaff.findOne({ _id: staffId, agent_id: agentId, deletedAt: null }).select('uniqueId').lean();
        if (targetStaff) {
          referralId = targetStaff.uniqueId;
        }
      }

      // 4. Generate Student IDs and Tokens
      const { generateStudentCode } = require('../utils/studentCodeGenerator');
      const studentUniqueId = await generateStudentCode();
      const crypto = require('crypto');
      const setupToken = crypto.randomBytes(32).toString('hex');
      const hashedToken = crypto.createHash('sha256').update(setupToken).digest('hex');
      const tokenExpires = new Date(Date.now() + 24 * 60 * 60 * 1000);

      // 5. Create Student Instance
      const studentData = {
        studentId: studentUniqueId,
        uniqueId: studentUniqueId,
        firstName,
        lastName: lastName || '',
        phone,
        countryCode,
        isPasswordSet: false,
        passwordSetupToken: hashedToken,
        passwordSetupExpires: tokenExpires,
        dateOfBirth,
        gender,
        nationality,
        passportNumber,
        passportExpiry,
        maritalStatus,
        address,
        city,
        state,
        country,
        postalCode,
        fatherName,
        motherName,
        referredBy: referralId,   // Student is referred by either Agent or Agent Staff
        agentId: targetAgent._id, // Student always belongs to the parent agent
        addedBy: req.userId,
        addedByRole: req.userRole,
        addedByModel: 'User',
        isCompleted: true,
        isDraft: false,
        isEmailVerified: true,
        emailVerifiedAt: new Date(),
        // Academic & Background
        educationCountry,
        highestLevel,
        gradingScheme,
        gradeAverage,
        examType,
        examDate,
        listeningScore,
        readingScore,
        writingScore,
        speakingScore,
        overallScore,
        visaRefusal,
        backgroundDetails,
        qualifications: qualifications || [],
        neetYear,
        neetMarks,
        neetRank,
        transferProgram,
        transferYear,
        transferGrade,
        transferCountry,
      };

      if (email && email.trim() !== '') {
        studentData.email = email.trim().toLowerCase();
      }

      const student = new Student(studentData);

      await student.save();

      // 6. Background tasks (Audit & Email)
      const auditData = {
        action: 'REGISTER_STUDENT_FOR_AGENT',
        entityType: 'Student',
        entityId: student._id,
        description: `Admin registered student ${student.firstName} and attributed to agent ${targetAgent.uniqueId}`
      };
      AuditService._populateActorData(auditData, req.user);
      await AuditService.log(auditData);

      // 7. Background Notifications (If enabled)
      if (sendNotification !== false) {
        setImmediate(async () => {
          try {
            // Trigger internal notifications and referrer email
            const { resolveReferrerAndNotify } = require('../utils/registrationHelpers');
            await resolveReferrerAndNotify(student);

            // Send welcome email to student (using the setupToken generated earlier)
            const emailService = require('../services/emailService');
            await emailService.sendStudentWelcomeEmail(student, setupToken);
            
            console.log('Background notifications sent for student:', student.studentId);
          } catch (bgError) {
            console.error('Error in background student creation tasks:', bgError);
          }
        });
      }

      return ResponseHandler.created(res, 'Student registered for agent successfully', {
        student: student.toObject({ getters: true, virtuals: false })
      });

    } catch (error) {
      console.error('Create student for agent error:', error);
      return ResponseHandler.serverError(res, 'Failed to register student for agent', error);
    }
  }

  static async getAllPossiblePartners(req, res) {
    try {
      const [agents, staff, counsellors, users] = await Promise.all([
        Agent.find({ isDeleted: { $ne: true } }).select('_id uniqueId firstName lastName companyName email phone').lean(),
        AgentStaff.find({ isDeleted: { $ne: true } }).select('_id uniqueId firstName lastName email phone agent_id').populate('agent_id', 'companyName').lean(),
        Counsellor.find({ isDeleted: { $ne: true } }).select('_id uniqueId firstName lastName email phone').lean(),
        User.find({ isDeleted: { $ne: true } }).select('_id uniqueId name email phone role').lean()
      ]);

      const formattedPartners = [
        ...agents.map(a => ({
          _id: a._id,
          id: a._id,
          uniqueId: a.uniqueId || 'N/A',
          name: `${a.firstName || ''} ${a.lastName || ''}`.trim() || a.companyName || 'N/A',
          companyName: a.companyName || 'N/A',
          email: a.email || 'N/A',
          phone: a.phone || 'N/A',
          role: 'Agent'
        })),
        ...staff.map(s => ({
          _id: s._id,
          id: s._id,
          uniqueId: s.uniqueId || 'N/A',
          name: `${s.firstName || ''} ${s.lastName || ''}`.trim() || 'N/A',
          companyName: s.agent_id?.companyName || 'N/A',
          email: s.email || 'N/A',
          phone: s.phone || 'N/A',
          role: 'Agent Staff'
        })),
        ...counsellors.map(c => ({
          _id: c._id,
          id: c._id,
          uniqueId: c.uniqueId || 'N/A',
          name: `${c.firstName || ''} ${c.lastName || ''}`.trim() || 'N/A',
          email: c.email || 'N/A',
          phone: c.phone || 'N/A',
          role: 'Counsellor'
        })),
        ...users.map(u => ({
          _id: u._id,
          id: u._id,
          uniqueId: u.uniqueId || 'N/A',
          name: u.name || 'N/A',
          email: u.email || 'N/A',
          phone: u.phone || 'N/A',
          role: u.role === 'SUPER_ADMIN' ? 'Super Admin' : 'Admin'
        }))
      ];

      return res.status(200).json({ success: true, data: formattedPartners });
    } catch (error) {
      console.error('Failed to get all possible partners:', error);
      return res.status(500).json({ success: false, message: 'Failed to get possible partners', error: error.message });
    }
  }

  static async changeRecruitmentPartner(req, res) {
    try {
      const { id } = req.params;
      const { newReferrerId } = req.body;

      if (!newReferrerId) {
        return res.status(400).json({ success: false, message: 'New recruitment partner ID is required' });
      }

      const student = await Student.findById(id);
      if (!student) {
        return res.status(404).json({ success: false, message: 'Student not found' });
      }

      let foundPartner = null;
      let partnerRole = null;
      let agentId = null;
      let counsellorId = null;

      // 1. Check if it's an Agent
      let agentQuery = { $or: [] };
      if (mongoose.isValidObjectId(newReferrerId)) agentQuery.$or.push({ _id: newReferrerId });
      agentQuery.$or.push({ uniqueId: newReferrerId });
      const agentDoc = await Agent.findOne(agentQuery).select('_id uniqueId companyName firstName lastName').lean();
      if (agentDoc) {
        foundPartner = agentDoc;
        partnerRole = 'Agent';
        agentId = agentDoc._id;
      }

      // 2. Check if it's an Agent Staff
      if (!foundPartner) {
        let staffQuery = { $or: [] };
        if (mongoose.isValidObjectId(newReferrerId)) staffQuery.$or.push({ _id: newReferrerId });
        staffQuery.$or.push({ uniqueId: newReferrerId });
        const staffDoc = await AgentStaff.findOne(staffQuery).select('_id uniqueId firstName lastName agent_id').lean();
        if (staffDoc) {
          foundPartner = staffDoc;
          partnerRole = 'Agent Staff';
          agentId = staffDoc.agent_id;
        }
      }

      // 3. Check if it's a Counsellor
      if (!foundPartner) {
        let counsellorQuery = { $or: [] };
        if (mongoose.isValidObjectId(newReferrerId)) counsellorQuery.$or.push({ _id: newReferrerId });
        counsellorQuery.$or.push({ uniqueId: newReferrerId });
        const counsellorDoc = await Counsellor.findOne(counsellorQuery).select('_id uniqueId firstName lastName').lean();
        if (counsellorDoc) {
          foundPartner = counsellorDoc;
          partnerRole = 'Counsellor';
          counsellorId = counsellorDoc._id;
        }
      }

      // 4. Check if it's a User (Admin/Super Admin)
      if (!foundPartner) {
        let userQuery = { $or: [] };
        if (mongoose.isValidObjectId(newReferrerId)) userQuery.$or.push({ _id: newReferrerId });
        userQuery.$or.push({ uniqueId: newReferrerId });
        const userDoc = await User.findOne(userQuery).select('_id uniqueId name role').lean();
        if (userDoc) {
          foundPartner = userDoc;
          partnerRole = userDoc.role === 'SUPER_ADMIN' ? 'Super Admin' : 'Admin';
        }
      }

      if (!foundPartner) {
        return res.status(404).json({ success: false, message: 'New recruitment partner not found in the system' });
      }

      // Update student document
      student.referredBy = foundPartner.uniqueId || foundPartner._id.toString();
      student.agentId = agentId || undefined;
      student.counsellorId = counsellorId || undefined;

      await student.save();

      // Log audit
      const auditData = {
        action: 'CHANGE_RECRUITMENT_PARTNER',
        entityType: 'Student',
        entityId: student._id,
        description: `Admin changed recruitment partner for student ${student.firstName} ${student.lastName} to ${partnerRole} (${foundPartner.uniqueId || 'N/A'})`
      };
      AuditService._populateActorData(auditData, req.user);
      await AuditService.log(auditData);

      return res.status(200).json({
        success: true,
        message: 'Recruitment partner updated successfully',
        student
      });

    } catch (error) {
      console.error('Change recruitment partner error:', error);
      return res.status(500).json({ success: false, message: 'Failed to change recruitment partner', error: error.message });
    }
  }

  static async getRecruitmentPartnerHistory(req, res) {
    try {
      const AuditLog = require('../models/AuditLog');
      const logs = await AuditLog.find({ action: 'CHANGE_RECRUITMENT_PARTNER' })
        .sort({ createdAt: -1 })
        .lean();

      return res.status(200).json({
        success: true,
        data: logs
      });
    } catch (error) {
      console.error('Failed to get recruitment partner history:', error);
      return res.status(500).json({ success: false, message: 'Failed to fetch history', error: error.message });
    }
  }

  /**
   * Update student-specific payment overrides (eVisa, OTC, etc.)
   * PUT /api/students/:id/payment-overrides
   */
  static async updatePaymentOverrides(req, res) {
    try {
      const { id } = req.params;
      const { paymentOverrides, customFees } = req.body;

      if (!mongoose.Types.ObjectId.isValid(id)) {
        return ResponseHandler.badRequest(res, 'Invalid student ID');
      }

      const student = await Student.findById(id);
      if (!student) {
        return ResponseHandler.notFound(res, 'Student not found');
      }

      // Merge new overrides into existing ones
      if (paymentOverrides) {
        student.paymentOverrides = {
          ...(student.paymentOverrides || {}),
          ...paymentOverrides
        };
      }

      // Update custom fees if provided
      if (customFees) {
        student.customFees = customFees;
      }

      await student.save();

      return ResponseHandler.success(res, 'Payment details updated successfully', {
        paymentOverrides: student.paymentOverrides,
        customFees: student.customFees
      });
    } catch (error) {
      console.error('Update Payment Overrides Error:', error);
      return ResponseHandler.serverError(res, 'Failed to update payment overrides', error);
    }
  }

  /**
   * Get student fee payments
   * GET /api/students/:id/fee-payments
   */
  static async getFeePayments(req, res) {
    try {
      const { id } = req.params;
      if (!mongoose.Types.ObjectId.isValid(id)) {
        return ResponseHandler.badRequest(res, 'Invalid student ID');
      }
      const student = await Student.findById(id).select('feePayments');
      if (!student) return ResponseHandler.notFound(res, 'Student not found');
      return ResponseHandler.success(res, 'Fee payments retrieved successfully', student.feePayments || []);
    } catch (error) {
      console.error('Get Fee Payments Error:', error);
      return ResponseHandler.serverError(res, 'Failed to fetch fee payments', error);
    }
  }

  /**
   * Create student fee payment
   * POST /api/students/:id/fee-payments
   */
  static async createFeePayment(req, res) {
    try {
      const { id } = req.params;
      const { feeType, semester, frequency, amount, date, mode, note, applicationId } = req.body;

      if (!mongoose.Types.ObjectId.isValid(id)) {
        return ResponseHandler.badRequest(res, 'Invalid student ID');
      }
      const student = await Student.findById(id);
      if (!student) return ResponseHandler.notFound(res, 'Student not found');

      const parsedAmount = parseFloat(amount);
      if (!parsedAmount || parsedAmount <= 0) {
        return ResponseHandler.badRequest(res, 'Valid payment amount is required');
      }
      if (!feeType) {
        return ResponseHandler.badRequest(res, 'Fee type is required');
      }

      let receiptUrl = '';
      let receiptName = '';
      if (req.file) {
        receiptUrl = moveFileToEntityFolder(req.file, student, `fee_payment_${Date.now()}`, 'students');
        receiptName = req.file.originalname || '';
      }

      student.feePayments = student.feePayments || [];
      student.feePayments.push({
        feeType,
        semester: semester || '',
        frequency: frequency || 'Semester',
        amount: parsedAmount,
        date: date || '',
        mode: mode || 'bank_transfer',
        note: note || '',
        receiptName,
        receiptUrl,
        applicationId: applicationId || ''
      });

      await student.save();
      const created = student.feePayments[student.feePayments.length - 1];
      return ResponseHandler.created(res, 'Fee payment recorded successfully', created);
    } catch (error) {
      console.error('Create Fee Payment Error:', error);
      return ResponseHandler.serverError(res, 'Failed to record fee payment', error);
    }
  }

  /**
   * Delete student fee payment
   * DELETE /api/students/:id/fee-payments/:paymentId
   */
  static async deleteFeePayment(req, res) {
    try {
      const { id, paymentId } = req.params;
      if (!mongoose.Types.ObjectId.isValid(id) || !mongoose.Types.ObjectId.isValid(paymentId)) {
        return ResponseHandler.badRequest(res, 'Invalid ID provided');
      }
      const student = await Student.findById(id);
      if (!student) return ResponseHandler.notFound(res, 'Student not found');

      const payment = (student.feePayments || []).id(paymentId);
      if (!payment) return ResponseHandler.notFound(res, 'Fee payment not found');

      if (payment.receiptUrl) {
        const filePath = payment.receiptUrl.startsWith('/') ? payment.receiptUrl.slice(1) : payment.receiptUrl;
        const fullPath = path.join(process.cwd(), filePath);
        if (fs.existsSync(fullPath)) fs.unlinkSync(fullPath);
      }

      payment.deleteOne();
      await student.save();
      return ResponseHandler.success(res, 'Fee payment deleted successfully');
    } catch (error) {
      console.error('Delete Fee Payment Error:', error);
      return ResponseHandler.serverError(res, 'Failed to delete fee payment', error);
    }
  }

  /**
   * Get student agent payout history
   * GET /api/students/:id/agent-payouts
   */
  static async getAgentPayouts(req, res) {
    try {
      const { id } = req.params;
      if (!mongoose.Types.ObjectId.isValid(id)) {
        return ResponseHandler.badRequest(res, 'Invalid student ID');
      }

      const student = await Student.findById(id).select('agentPayouts');
      if (!student) {
        return ResponseHandler.notFound(res, 'Student not found');
      }

      return ResponseHandler.success(res, 'Agent payouts retrieved successfully', student.agentPayouts || []);
    } catch (error) {
      console.error('Get Agent Payouts Error:', error);
      return ResponseHandler.serverError(res, 'Failed to fetch agent payouts', error);
    }
  }

  /**
   * Create student agent payout
   * POST /api/students/:id/agent-payouts
   */
  static async createAgentPayout(req, res) {
    try {
      const { id } = req.params;
      const { amount, date, mode, note } = req.body;

      if (!mongoose.Types.ObjectId.isValid(id)) {
        return ResponseHandler.badRequest(res, 'Invalid student ID');
      }

      const student = await Student.findById(id);
      if (!student) {
        return ResponseHandler.notFound(res, 'Student not found');
      }

      const parsedAmount = parseFloat(amount);
      if (!parsedAmount || parsedAmount <= 0) {
        return ResponseHandler.badRequest(res, 'Valid payout amount is required');
      }

      let receiptUrl = '';
      let receiptName = '';
      if (req.file) {
        receiptUrl = moveFileToEntityFolder(req.file, student, `agent_payout_${Date.now()}`, 'students');
        receiptName = req.file.originalname || '';
      }

      student.agentPayouts = student.agentPayouts || [];
      student.agentPayouts.push({
        amount: parsedAmount,
        date: date || '',
        mode: mode || 'bank_transfer',
        note: note || '',
        receiptName,
        receiptUrl
      });

      await student.save();
      const createdPayout = student.agentPayouts[student.agentPayouts.length - 1];

      return ResponseHandler.created(res, 'Agent payout created successfully', createdPayout);
    } catch (error) {
      console.error('Create Agent Payout Error:', error);
      return ResponseHandler.serverError(res, 'Failed to create agent payout', error);
    }
  }

  /**
   * Update student agent payout
   * PUT /api/students/:id/agent-payouts/:payoutId
   */
  static async updateAgentPayout(req, res) {
    try {
      const { id, payoutId } = req.params;
      const { amount, date, mode, note } = req.body;

      if (!mongoose.Types.ObjectId.isValid(id) || !mongoose.Types.ObjectId.isValid(payoutId)) {
        return ResponseHandler.badRequest(res, 'Invalid ID provided');
      }

      const student = await Student.findById(id);
      if (!student) {
        return ResponseHandler.notFound(res, 'Student not found');
      }

      const payout = (student.agentPayouts || []).id(payoutId);
      if (!payout) {
        return ResponseHandler.notFound(res, 'Payout entry not found');
      }

      if (amount !== undefined) {
        const parsedAmount = parseFloat(amount);
        if (!parsedAmount || parsedAmount <= 0) {
          return ResponseHandler.badRequest(res, 'Valid payout amount is required');
        }
        payout.amount = parsedAmount;
      }
      if (date !== undefined) payout.date = date;
      if (mode !== undefined) payout.mode = mode;
      if (note !== undefined) payout.note = note;

      if (req.file) {
        if (payout.receiptUrl) {
          const oldPath = payout.receiptUrl.startsWith('/') ? payout.receiptUrl.slice(1) : payout.receiptUrl;
          const fullOldPath = path.join(process.cwd(), oldPath);
          if (fs.existsSync(fullOldPath)) fs.unlinkSync(fullOldPath);
        }
        payout.receiptUrl = moveFileToEntityFolder(req.file, student, `agent_payout_${Date.now()}`, 'students');
        payout.receiptName = req.file.originalname || '';
      }

      await student.save();
      return ResponseHandler.success(res, 'Agent payout updated successfully', payout);
    } catch (error) {
      console.error('Update Agent Payout Error:', error);
      return ResponseHandler.serverError(res, 'Failed to update agent payout', error);
    }
  }

  /**
   * Delete student agent payout
   * DELETE /api/students/:id/agent-payouts/:payoutId
   */
  static async deleteAgentPayout(req, res) {
    try {
      const { id, payoutId } = req.params;

      if (!mongoose.Types.ObjectId.isValid(id) || !mongoose.Types.ObjectId.isValid(payoutId)) {
        return ResponseHandler.badRequest(res, 'Invalid ID provided');
      }

      const student = await Student.findById(id);
      if (!student) {
        return ResponseHandler.notFound(res, 'Student not found');
      }

      const payout = (student.agentPayouts || []).id(payoutId);
      if (!payout) {
        return ResponseHandler.notFound(res, 'Payout entry not found');
      }

      if (payout.receiptUrl) {
        const filePath = payout.receiptUrl.startsWith('/') ? payout.receiptUrl.slice(1) : payout.receiptUrl;
        const fullPath = path.join(process.cwd(), filePath);
        if (fs.existsSync(fullPath)) fs.unlinkSync(fullPath);
      }

      payout.deleteOne();
      await student.save();
      return ResponseHandler.success(res, 'Agent payout deleted successfully');
    } catch (error) {
      console.error('Delete Agent Payout Error:', error);
      return ResponseHandler.serverError(res, 'Failed to delete agent payout', error);
    }
  }
}

module.exports = StudentController;
