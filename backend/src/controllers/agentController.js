const { Agent, User, Student, Application, AuthorizationLetter, BulkAgentEmailJob, CountryDetail, AgentSource, Counsellor } = require('../models');
const { moveFileToEntityFolder, saveBulkBackup } = require('../services/storageService');
const ResponseHandler = require('../utils/responseHandler');
const AuditService = require('../services/auditService');
const emailService = require('../services/emailService');
const { addBulkAgentJob } = require('../services/bulkUploadQueue');
const { addAuthLetterReissueJob } = require('../services/authLetterQueue');
const { replicateAgentCreateToMain } = require('../services/mainCrmAgentReplicationService');
const { isRedisAvailable } = require('../services/redisClient');
const logger = require('../utils/logger');
const { AGENT_APPROVAL_STATUS } = require('../utils/constants');
const { generateAgentCode } = require('../utils/agentCodeGenerator');
const bcrypt = require('bcryptjs');
const crypto = require('crypto');
const mongoose = require('mongoose');
const fs = require('fs');
const path = require('path');

const getActorDisplayName = (user) => {
  if (!user || typeof user !== 'object') return 'User';
  const fullName = [user.firstName, user.lastName].filter(Boolean).join(' ').trim();
  return user.name || user.fullName || fullName || user.email || 'User';
};

const removeAgentDocumentFolders = (agentId) => {
  const UPLOADS_BASE = 'uploads/documents/agents';
  const uploadsDir = path.join(process.cwd(), UPLOADS_BASE);
  if (!fs.existsSync(uploadsDir)) return;

  const folders = fs.readdirSync(uploadsDir);
  folders.forEach((folder) => {
    if (folder.includes(`_${agentId.toString()}_`)) {
      const folderPath = path.join(uploadsDir, folder);
      fs.rmSync(folderPath, { recursive: true, force: true });
    }
  });
};

const normalizeDocumentKey = (value = '') =>
  String(value)
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');

const getAuthorizationLetterFromDocuments = (documents) => {
  if (!documents) return '';

  const entries = documents instanceof Map
    ? Array.from(documents.entries())
    : Object.entries(documents || {});

  for (const [key, value] of entries) {
    if (typeof value !== 'string' || !value.trim()) continue;

    const normalizedKey = normalizeDocumentKey(key);
    if (normalizedKey === 'authorization_letter' || normalizedKey === 'authorisation_letter') {
      return value.trim();
    }
  }

  return '';
};

const sanitizeCoordinate = (value) => {
  if (value === null || value === undefined || value === '') return undefined;
  if (typeof value === 'number') return Number.isFinite(value) ? value : undefined;

  const normalized = String(value).trim();
  if (!/^-?\d+(\.\d+)?$/.test(normalized)) return undefined;

  const parsed = Number(normalized);
  return Number.isFinite(parsed) ? parsed : undefined;
};

class AgentController {
  /**
   * Get all agents
   * GET /api/agents
   */
  static async getAllAgents(req, res) {
    try {
      const { page = 1, limit = 10, status, search, country, state, city, source, activityStatus, authLetterStatus, fromDate, toDate, onlyDeleted = 'false', excludeIssuedAuthLetters = 'false' } = req.query;
      const parsedPage = Math.max(parseInt(page, 10) || 1, 1);
      const parsedLimit = Math.max(parseInt(limit, 10) || 10, 1);
      const skip = (parsedPage - 1) * parsedLimit;
      const isTrashView = String(onlyDeleted).toLowerCase() === 'true';
      const normalizedActivityStatus = (() => {
        const normalized = String(activityStatus || '').trim().toLowerCase();
        if (normalized === 'active') return 'Active';
        if (normalized === 'moderate') return 'Moderate';
        if (normalized === 'inactive') return 'Inactive';
        return '';
      })();
      const shouldFilterByActivity = Boolean(normalizedActivityStatus);
      const shouldFilterByAuthLetter = authLetterStatus === 'issued' || authLetterStatus === 'not_issued';

      if (isTrashView && req.userRole !== 'SUPER_ADMIN') {
        return ResponseHandler.forbidden(res, 'Only super admin can access agent trash');
      }

      const query = {
        isDeleted: isTrashView ? true : { $ne: true }
      };

      if (fromDate || toDate) {
        query.createdAt = {};
        if (fromDate) query.createdAt.$gte = new Date(fromDate);
        if (toDate) {
          const endOfDay = new Date(toDate);
          endOfDay.setHours(23, 59, 59, 999);
          query.createdAt.$lte = endOfDay;
        }
      }

      if (!status && !isTrashView) {
        query.approvalStatus = 'approved';
      }
      if (status) {
        query.approvalStatus = status;
      }
      
      if (country) query.country = { $regex: new RegExp(`^${country}$`, 'i') };
      if (state) query.state = { $regex: new RegExp(`^${state}$`, 'i') };
      if (city) query.city = { $regex: new RegExp(`^${city}$`, 'i') };
      if (source) {
        // Safe Source Filtering: Resolve name to IDs to avoid CastError on ObjectId field
        const matchingSourceDocs = await AgentSource.find({ 
          $or: [
            { name: { $regex: new RegExp(`^${source}$`, 'i') } },
            ...(mongoose.Types.ObjectId.isValid(source) ? [{ _id: source }] : [])
          ]
        }).select('_id').lean();
        
        const sourceIds = matchingSourceDocs.map(doc => doc._id);
        
        // If it's a literal string that doesn't exist in AgentSource yet, 
        // we still want to match agents that have this literal string (if any exist)
        // BUT Mongoose will throw if we put a string in an ObjectId field query.
        // So we only query by IDs that actually exist in AgentSource.
        if (sourceIds.length > 0) {
          query.source = { $in: sourceIds };
        } else if (!mongoose.Types.ObjectId.isValid(source)) {
          // If no matching ID but it's a string, we can only match if we bypass Mongoose 
          // or if the field was defined as Mixed (which it isn't).
          // For now, we'll just search by the IDs we found.
          query.source = null; // No match possible for this string as an ObjectId
        } else {
          query.source = source;
        }
      }

      // Exclusion logic for authorization letters
      if (String(excludeIssuedAuthLetters).toLowerCase() === 'true') {
        const issuedLetters = await AuthorizationLetter.find({ status: 'issued' }).select('agentId').lean();
        const issuedAgentIds = issuedLetters.map(l => l.agentId);
        
        if (issuedAgentIds.length > 0) {
          query._id = { $nin: issuedAgentIds };
        }
      }

      // Counsellor restriction logic
      if (req.userRole === 'COUNSELLOR' && req.query.ignoreAssignment !== 'true') {
        const counsellor = await Counsellor.findById(req.userId);
        if (counsellor) {
          const assignmentConditions = [];
          
          // 1. Manually assigned agents
          if (counsellor.assignedAgents && counsellor.assignedAgents.length > 0) {
            assignmentConditions.push({ _id: { $in: counsellor.assignedAgents } });
          }
          
          // 2. City/Location based assignment
          if (counsellor.assignedCities && counsellor.assignedCities.length > 0) {
            counsellor.assignedCities.forEach(cityString => {
              const parts = cityString.split('|');
              if (parts.length === 3) {
                const [c, s, ct] = parts;
                const locCriteria = {};
                // If it's not '*', add to criteria
                if (c && c !== '*') locCriteria.country = { $regex: new RegExp(`^${c}$`, 'i') };
                if (s && s !== '*') locCriteria.state = { $regex: new RegExp(`^${s}$`, 'i') };
                if (ct && ct !== '*') locCriteria.city = { $regex: new RegExp(`^${ct}$`, 'i') };
                
                if (Object.keys(locCriteria).length > 0) {
                  assignmentConditions.push(locCriteria);
                }
              }
            });
          }
          
          if (assignmentConditions.length > 0) {
            // Apply assignments as a mandatory filter
            if (!query.$and) query.$and = [];
            query.$and.push({ $or: assignmentConditions });
          } else {
            // No assignments mean no access to any agents
            query._id = null;
          }
        }
      }

      if (search) {
        const searchOR = {
          $or: [
            { uniqueId: { $regex: search, $options: 'i' } },
            { firstName: { $regex: search, $options: 'i' } },
            { lastName: { $regex: search, $options: 'i' } },
            { email: { $regex: search, $options: 'i' } },
            { companyName: { $regex: search, $options: 'i' } },
            { city: { $regex: search, $options: 'i' } },
          ]
        };
        
        if (query.$and) {
          query.$and.push(searchOR);
        } else {
          query.$or = searchOR.$or;
        }
      }

      const allCountries = await CountryDetail.find({}).select('name phone').lean();
      const countryDialCodeMap = new Map();
      allCountries.forEach((country) => {
        const key = String(country?.name || '').trim().toLowerCase();
        const dialCode = country?.phone?.[0];
        if (!key || dialCode === undefined || dialCode === null) return;
        countryDialCodeMap.set(key, `+${String(dialCode).trim()}`);
      });

      // Add activity status based on applications in last 30 days
      const thirtyDaysAgo = new Date();
      thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

      const enrichAgents = async (agentDocs) => {
        const agentIds = agentDocs.map((agent) => agent._id);
        if (agentIds.length === 0) return [];

        const [applicationCounts, issuedLetters] = await Promise.all([
          Application.aggregate([
            {
              $match: {
                recruitmentAgentId: { $in: agentIds },
                isDeleted: { $ne: true },
                createdAt: { $gte: thirtyDaysAgo },
              },
            },
            {
              $group: {
                _id: '$recruitmentAgentId',
                count: { $sum: 1 },
              },
            },
          ]),
          AuthorizationLetter.find({
            agentId: { $in: agentIds },
            status: 'issued'
          })
            .sort({ createdAt: -1 })
            .select('agentId documentUrl')
            .lean(),
        ]);

        const appCountMap = new Map(
          applicationCounts.map((item) => [String(item._id), item.count || 0])
        );
        const issuedLetterMap = new Map();
        issuedLetters.forEach((letter) => {
          const key = String(letter.agentId);
          if (!issuedLetterMap.has(key) && letter.documentUrl) {
            issuedLetterMap.set(key, letter.documentUrl);
          }
        });

        return agentDocs.map((agent) => {
          const appCount = appCountMap.get(String(agent._id)) || 0;

          let activityStatus = 'Inactive';
          if (appCount >= 5) activityStatus = 'Active';
          else if (appCount >= 2) activityStatus = 'Moderate';

          const manualAuthorizationLetter = getAuthorizationLetterFromDocuments(agent.documents);
          const issuedAuthorizationLetter = issuedLetterMap.get(String(agent._id)) || '';
          const authorizationLetterUrl = manualAuthorizationLetter || issuedAuthorizationLetter || '';

          const agentObj = agent.toObject();
          const existingCountryCode = String(agentObj.countryCode || '').trim();
          if (!existingCountryCode) {
            const countryKey = String(agentObj.country || '').trim().toLowerCase();
            const mappedCountryCode = countryDialCodeMap.get(countryKey) || '';
            const phoneDigits = String(agentObj.phone || '').replace(/\D/g, '');
            const fallbackCountryCode = mappedCountryCode || (phoneDigits.length === 10 ? '+91' : '');
            if (fallbackCountryCode) {
              agentObj.countryCode = fallbackCountryCode;
            }
          }

          return {
            ...agentObj,
            activityStatus,
            applicationCount30Days: appCount,
            hasAuthorizationLetter: Boolean(authorizationLetterUrl),
            authorizationLetterUrl: authorizationLetterUrl || null,
            authorizationLetterSource: manualAuthorizationLetter
              ? 'profile'
              : issuedAuthorizationLetter
                ? 'issued'
                : null
          };
        });
      };

      if (shouldFilterByActivity || shouldFilterByAuthLetter) {
        const allAgentsForFilter = await Agent.find(query)
          .select('-password')
          .populate('source', 'name')
          .sort({ createdAt: -1 });

        const allAgentsEnriched = await enrichAgents(allAgentsForFilter);
        let filteredAgents = allAgentsEnriched;

        if (shouldFilterByActivity) {
          filteredAgents = filteredAgents.filter((agent) => agent.activityStatus === normalizedActivityStatus);
        }

        if (shouldFilterByAuthLetter) {
          const targetStatus = authLetterStatus === 'issued';
          filteredAgents = filteredAgents.filter((agent) => !!agent.hasAuthorizationLetter === targetStatus);
        }

        const paginatedAgents = filteredAgents.slice(skip, skip + parsedLimit);

        return ResponseHandler.paginated(res, 'Agents retrieved successfully', paginatedAgents, {
          page: parsedPage,
          limit: parsedLimit,
          totalItems: filteredAgents.length,
        });
      }

      const agents = await Agent.find(query)
        .select('-password')
        .populate('source', 'name')
        .limit(parsedLimit)
        .skip(skip)
        .sort({ createdAt: -1 });

      const count = await Agent.countDocuments(query);
      const agentsWithActivity = await enrichAgents(agents);

      return ResponseHandler.paginated(res, 'Agents retrieved successfully', agentsWithActivity, {
        page: parsedPage,
        limit: parsedLimit,
        totalItems: count,
      });
    } catch (error) {
      logger.error('Get agents error', { error: error.message });
      return ResponseHandler.serverError(res, 'Failed to get agents', error);
    }
  }

  /**
   * Toggle agent login permission
   * PATCH /api/agents/:id/toggle-permission
   */
  static async toggleLoginPermission(req, res) {
    try {
      const { id } = req.params;
      const { canLogin } = req.body;

      if (typeof canLogin !== 'boolean') {
        return ResponseHandler.badRequest(res, 'canLogin must be a boolean');
      }

      const agent = await Agent.findByIdAndUpdate(
        id,
        { canLogin },
        { new: true }
      ).select('-password');

      if (!agent) {
        return ResponseHandler.notFound(res, 'Agent not found');
      }

      // Log audit
      await AuditService.logUpdate(
        req.user,
        'Agent',
        agent._id,
        { canLogin: !canLogin },
        { canLogin },
        req,
        `Login permission ${canLogin ? 'enabled' : 'disabled'} for agent ${agent.firstName} ${agent.lastName} (${agent.uniqueId}) by ${req.user.name || req.user.email}`
      );

      return ResponseHandler.success(res, `Login permission ${canLogin ? 'enabled' : 'disabled'} for ${agent.firstName}`, agent);
    } catch (error) {
      console.error('Toggle permission error:', error);
      logger.error('Toggle permission error', { error: error.message });
      return ResponseHandler.serverError(res, 'Failed to toggle permission', error);
    }
  }

  /**
   * Get agent by ID
   * GET /api/agents/:id
   */
  static async getAgentById(req, res) {
    try {
      const { id } = req.params;

      const agent = await Agent.findById(id)
        .select('-password')
        .populate('approvedBy', 'id name email')
        .populate('source', 'name');

      if (!agent) {
        return ResponseHandler.notFound(res, 'Agent not found');
      }
      if (agent.isDeleted && req.userRole !== 'SUPER_ADMIN') {
        return ResponseHandler.notFound(res, 'Agent not found');
      }

      const manualAuthorizationLetter = getAuthorizationLetterFromDocuments(agent.documents);
      const latestIssuedAuthorizationLetter = await AuthorizationLetter.findOne({
        agentId: agent._id,
        status: 'issued'
      })
        .sort({ createdAt: -1 })
        .select('documentUrl')
        .lean();

      const issuedAuthorizationLetter = latestIssuedAuthorizationLetter?.documentUrl || '';
      const authorizationLetterUrl = manualAuthorizationLetter || issuedAuthorizationLetter || '';

      const agentData = agent.toObject();
      if (agentData.documents instanceof Map) {
        agentData.documents = Object.fromEntries(agentData.documents);
      } else if (!agentData.documents) {
        agentData.documents = {};
      }
      agentData.hasAuthorizationLetter = Boolean(authorizationLetterUrl);
      agentData.authorizationLetterUrl = authorizationLetterUrl || null;
      agentData.authorizationLetterSource = manualAuthorizationLetter
        ? 'profile'
        : issuedAuthorizationLetter
          ? 'issued'
          : null;

      return ResponseHandler.success(res, 'Agent retrieved successfully', { agent: agentData });
    } catch (error) {
      logger.error('Get agent error', { error: error.message });
      return ResponseHandler.serverError(res, 'Failed to get agent', error);
    }
  }

  /**
   * Get current logged in agent profile
   * GET /api/agents/me
   */
  static async getMe(req, res) {
    try {
      // For staff, we want the parent agent ID
      const agentId = req.userRole === 'AGENT_STAFF' ? req.user.agent_id : req.userId;

      const agent = await Agent.findById(agentId)
        .select('-password')
        .populate('approvedBy', 'id name email');

      if (!agent) {
        return ResponseHandler.notFound(res, 'Agent not found');
      }

      return ResponseHandler.success(res, 'Profile retrieved successfully', { agent });
    } catch (error) {
      logger.error('Get me error', { error: error.message });
      return ResponseHandler.serverError(res, 'Failed to get profile', error);
    }
  }

  /**
   * Update current logged in agent profile
   * PUT /api/agents/me
   */
  static async updateMe(req, res) {
    try {
      // Set the ID in params so updateAgent logic can be reused
      const agentId = req.userRole === 'AGENT_STAFF' ? req.user.agent_id : req.userId;
      req.params.id = agentId;

      // Strictly prevent agent from updating their own First Name and Primary Email
      delete req.body.firstName;
      delete req.body.first_name;
      delete req.body.email;
      // We keep email2, email3 as they are not primary

      // Call updateAgent logic
      return AgentController.updateAgent(req, res);
    } catch (error) {
      logger.error('Update me error', { error: error.message });
      return ResponseHandler.serverError(res, 'Failed to update profile', error);
    }
  }

  /**
   * Create agent (Registration)
   * POST /api/agents
   */
  static async createAgent(req, res) {
    try {
      const {
        firstName, lastName, email, phone, company_name, companyName,
        countryCode, alternatePhone, alternateCountryCode, source
      } = req.body;

      const finalCompanyName = company_name || companyName;
      const latitude = sanitizeCoordinate(req.body.latitude);
      const longitude = sanitizeCoordinate(req.body.longitude);
      const normalizedEmail = String(email || '').trim().toLowerCase();

      if (!normalizedEmail) {
        return ResponseHandler.badRequest(res, 'Email is required');
      }

      // 2. Check if email exists
      const existingAgent = await Agent.findOne({ email: normalizedEmail })
        .select('_id email uniqueId isDeleted deletedAt')
        .lean();
      if (existingAgent) {
        const duplicateMessage = existingAgent.isDeleted || existingAgent.deletedAt
          ? 'Email already exists in trash. Restore that agent or use a different email.'
          : 'Email already exists';
        return ResponseHandler.badRequest(res, duplicateMessage, {
          existingAgentId: existingAgent._id,
          existingAgentUniqueId: existingAgent.uniqueId || null,
        });
      }

      // 3. Generate password setup token
      const setupToken = crypto.randomBytes(32).toString('hex');
      const hashedToken = crypto.createHash('sha256').update(setupToken).digest('hex');
      const setupTokenExpires = new Date(Date.now() + 24 * 60 * 60 * 1000); // 24 hours

      // 4. Build base payload (uniqueId may be regenerated on collision)
      const baseAgentData = {
        ...req.body,
        firstName,
        lastName,
        email: normalizedEmail,
        phone,
        countryCode,
        alternatePhone,
        alternateCountryCode,
        companyName: finalCompanyName,
        password: crypto.randomBytes(16).toString('hex'), // Temporary password
        passwordSetupToken: hashedToken,
        passwordSetupExpires: setupTokenExpires,
        isPasswordSet: false,
        status: 'active',
        approvalStatus: 'approved',
        approvedAt: new Date(),
        approvedBy: req.userId,
        latitude,
        longitude,
        source
      };

      // 5. Create agent with safe retry for rare uniqueId collisions
      let agent;
      let nextUniqueId = await generateAgentCode();
      for (let attempt = 0; attempt < 3; attempt += 1) {
        try {
          agent = await Agent.create({ ...baseAgentData, uniqueId: nextUniqueId });
          break;
        } catch (createError) {
          if (createError?.code === 11000 && createError?.keyPattern?.uniqueId) {
            nextUniqueId = await generateAgentCode();
            continue;
          }
          throw createError;
        }
      }

      if (!agent) {
        return ResponseHandler.serverError(res, 'Failed to generate a unique Agent ID. Please retry.');
      }

      const replicationTraceId = `bimi-admin-create-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`;
      logger.info('[AgentCreateFlow] Stage: bimi_create_success', {
        traceId: replicationTraceId,
        agentId: String(agent._id),
        uniqueId: agent.uniqueId,
        email: agent.email,
        source: agent.source,
      });

      const replicationResult = await replicateAgentCreateToMain(agent, {
        creationMode: 'admin_create',
        traceId: replicationTraceId,
      });

      logger.info('[AgentCreateFlow] Stage: replication_result', {
        traceId: replicationResult?.traceId || replicationTraceId,
        agentId: String(agent._id),
        uniqueId: agent.uniqueId,
        email: agent.email,
        ok: Boolean(replicationResult?.ok),
        skipped: Boolean(replicationResult?.skipped),
        reason: replicationResult?.reason || null,
        status: replicationResult?.status || null,
        mainStatus: replicationResult?.responseBody?.data?.status || null,
        mainAgentId: replicationResult?.responseBody?.data?.agentId || null,
      });

      // 6. Send Password Setup Email
      if (req.body.sendEmail !== false) {
        // Fire and forget email (with logging)
        emailService.sendPasswordSetupEmail(agent, setupToken)
          .catch(emailError => {
            logger.error('Failed to send password setup email (Background)', { error: emailError.message, agentId: agent._id });
          });
      }

      // 7. Log audit
      await AuditService.logCreate(
        req.user,
        'Agent',
        agent._id,
        {
          agentName: [firstName, lastName].filter(Boolean).join(' ') || email,
          email: agent.email,
          companyName: agent.companyName,
          uniqueId: agent.uniqueId
        },
        req,
        `Agent ${agent.firstName} ${agent.lastName} (${agent.uniqueId}) registered and approved by ${req.user.name || req.user.email}`
      );

      const message = req.body.sendEmail !== false
        ? 'Agent created successfully. Password setup link sent via email.'
        : 'Agent created successfully. No email was sent as requested.';

      return ResponseHandler.created(res, message, {
        agent,
        replication: {
          traceId: replicationResult?.traceId || replicationTraceId,
          ok: Boolean(replicationResult?.ok),
          skipped: Boolean(replicationResult?.skipped),
          reason: replicationResult?.reason || null,
          status: replicationResult?.status || null,
          mainStatus: replicationResult?.responseBody?.data?.status || null,
          mainAgentId: replicationResult?.responseBody?.data?.agentId || null,
        },
      });
    } catch (error) {
      if (error?.code === 11000) {
        const duplicateField = Object.keys(error.keyPattern || {})[0] || 'field';
        if (duplicateField === 'email') {
          return ResponseHandler.badRequest(res, 'Email already exists');
        }
        if (duplicateField === 'uniqueId') {
          return ResponseHandler.badRequest(res, 'Agent ID collision detected. Please retry.');
        }
        return ResponseHandler.badRequest(res, `Duplicate value for ${duplicateField}`);
      }
      logger.error('Create agent error', { error: error.message });
      return ResponseHandler.serverError(res, 'Failed to register agent', error);
    }
  }

  /**
   * Update agent
   * PUT /api/agents/:id
   */
  static async updateAgent(req, res) {
    try {
      const { id } = req.params;

      const agent = await Agent.findById(id);
      if (!agent) {
        return ResponseHandler.notFound(res, 'Agent not found');
      }

      // Define allowed fields to update (prevent updating sensitive fields like password, _id, etc.)
      const allowedFields = [
        'firstName', 'lastName', 'email', 'phone', 'countryCode',
        'email2', 'email3', 'alternatePhone', 'alternatePhone2', 'alternateCountryCode', 'alternateCountryCode2', 'designation',
        'experience', 'qualification', 'companyName', 'companyType',
        'registrationNumber', 'establishedYear', 'website', 'address',
        'city', 'state', 'pincode', 'country', 'specialization',
        'servicesOffered', 'currentStudents', 'teamSize', 'annualRevenue',
        'partnershipType', 'expectedStudents', 'marketingBudget',
        'whyPartner', 'references', 'additionalInfo', 'documents',
        'accessibleCountries', 'accessibleUniversities', 'source'
      ];

      // Map snake_case fields to camelCase
      const fieldMapping = {
        first_name: 'firstName',
        last_name: 'lastName',
        email2: 'email2',
        email_2: 'email2',
        email3: 'email3',
        email_3: 'email3',
        phone: 'phone',
        country_code: 'countryCode',
        countryCode: 'countryCode',
        alternate_phone: 'alternatePhone',
        alternatePhone: 'alternatePhone',
        alternate_phone2: 'alternatePhone2',
        alternatePhone2: 'alternatePhone2',
        alternate_country_code: 'alternateCountryCode',
        alternateCountryCode: 'alternateCountryCode',
        alternate_country_code2: 'alternateCountryCode2',
        alternateCountryCode2: 'alternateCountryCode2',
        designation: 'designation',
        experience: 'experience',
        qualification: 'qualification',
        company_name: 'companyName',
        company_type: 'companyType',
        registration_number: 'registrationNumber',
        established_year: 'establishedYear',
        website: 'website',
        address: 'address',
        city: 'city',
        state: 'state',
        pincode: 'pincode',
        country: 'country',
        specialization: 'specialization',
        services_offered: 'servicesOffered',
        current_students: 'currentStudents',
        team_size: 'teamSize',
        annual_revenue: 'annualRevenue',
        partnership_type: 'partnershipType',
        expected_students: 'expectedStudents',
        marketing_budget: 'marketingBudget',
        why_partner: 'whyPartner',
        references: 'references',
        additional_info: 'additionalInfo',
        documents: 'documents',
        accessible_countries: 'accessibleCountries',
        accessible_universities: 'accessibleUniversities',
        source: 'source'
      };

      const updates = {};

      // Process each field in request body
      Object.keys(req.body).forEach(key => {
        // If it's a snake_case key, map it to camelCase
        if (fieldMapping[key]) {
          const camelCaseKey = fieldMapping[key];
          if (allowedFields.includes(camelCaseKey) && req.body[key] !== undefined) {
            updates[camelCaseKey] = req.body[key];
          }
        }
        // If it's already camelCase and allowed, use it directly
        else if (allowedFields.includes(key) && req.body[key] !== undefined) {
          updates[key] = req.body[key];
        }
      });

      // Handle password update separately (Admin/Super Admin only)
      if (req.body.newPassword && req.body.newPassword.trim()) {
        if (req.userRole !== 'SUPER_ADMIN' && req.userRole !== 'ADMIN') {
          return ResponseHandler.forbidden(res, 'Only Admin or Super Admin can update agent password');
        }

        // Validate password strength
        const { validatePassword } = require('../utils/passwordValidator');
        const validation = validatePassword(req.body.newPassword);

        if (!validation.isValid) {
          return ResponseHandler.badRequest(res, validation.errors.join(', '));
        }

        // Update password (will be hashed by pre-save hook)
        agent.password = req.body.newPassword;
        agent.isPasswordSet = true;
      }

      // Last name is optional in UI flows; prevent mongoose required validation failure.
      if (Object.prototype.hasOwnProperty.call(updates, 'lastName') && !String(updates.lastName || '').trim()) {
        updates.lastName = 'N/A';
      }

      Object.assign(agent, updates);
      await agent.save();

      // Trigger auto-reissue of authorization letter if any system-issued letter exists
      const hasSystemIssuedLetter = await AuthorizationLetter.exists({ 
        agentId: agent._id, 
        status: 'issued' 
      });

      if (hasSystemIssuedLetter) {
        logger.info(`[AgentController] Queueing auto-reissue for agent ${agent.uniqueId}`);
        addAuthLetterReissueJob(agent._id).catch(err => {
          logger.error(`[AgentController] Failed to queue auto-reissue: ${err.message}`);
        });
      }

      // Log audit
      await AuditService.logUpdate(
        req.user,
        'Agent',
        agent._id,
        {},
        updates,
        req,
        `Agent ${agent.firstName} ${agent.lastName} (${agent.uniqueId}) profile updated by ${req.user.name || req.user.email}`
      );

      return ResponseHandler.success(res, 'Agent updated successfully', { agent });
    } catch (error) {
      if (error.code === 11000) {
        return ResponseHandler.badRequest(res, 'Duplicate field value');
      }
      logger.error('Update agent error', { error: error.message });
      return ResponseHandler.serverError(res, 'Failed to update agent', error);
    }
  }

  /**
   * Delete agent
   * DELETE /api/agents/:id
   */
  static async deleteAgent(req, res) {
    try {
      const { id } = req.params;

      const agent = await Agent.findById(id);
      if (!agent) {
        return ResponseHandler.notFound(res, 'Agent not found');
      }
      if (agent.isDeleted) {
        return ResponseHandler.success(res, 'Agent deleted successfully');
      }

      const oldValues = agent.toObject();

      agent.isDeleted = true;
      agent.deletedAt = new Date();
      agent.deletedById = req.userId;
      agent.deletedByRole = req.userRole;
      agent.deletedByName = getActorDisplayName(req.user);
      agent.canLogin = false;
      agent.status = 'inactive';
      await agent.save();
      const applicationCascadeResult = await Application.updateMany(
        {
          recruitmentAgentId: agent._id,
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

      // Cascade to Students
      const studentCascadeResult = await Student.updateMany(
        {
          agentId: agent._id,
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
        'Agent',
        id,
        oldValues,
        req,
        `Agent ${agent.firstName} ${agent.lastName} (${agent.uniqueId}) moved to trash by ${req.user.name || req.user.email} (cascade applications: ${applicationCascadeResult.modifiedCount || 0})`
      );

      return ResponseHandler.success(res, 'Agent deleted successfully');
    } catch (error) {
      logger.error('Delete agent error', { error: error.message });
      return ResponseHandler.serverError(res, 'Failed to delete agent', error);
    }
  }

  /**
   * Restore trashed agent
   * PUT /api/agents/:id/restore
   * Access: Super Admin only
   */
  static async restoreAgent(req, res) {
    try {
      const { id } = req.params;
      const agent = await Agent.findOne({ _id: id, isDeleted: true });
      if (!agent) {
        return ResponseHandler.notFound(res, 'Agent not found in trash');
      }

      const oldValues = agent.toObject();

      agent.isDeleted = false;
      agent.deletedAt = null;
      agent.deletedById = null;
      agent.deletedByRole = null;
      agent.deletedByName = null;
      agent.canLogin = agent.approvalStatus === 'approved';
      if (agent.approvalStatus === 'approved') {
        agent.status = 'active';
      }
      await agent.save();

      await AuditService.logUpdate(
        req.user,
        'Agent',
        agent._id,
        oldValues,
        agent.toObject(),
        req,
        `Agent ${agent.firstName} ${agent.lastName} (${agent.uniqueId}) restored from trash by ${req.user.name || req.user.email}`
      );

      return ResponseHandler.success(res, 'Agent restored successfully', { agent });
    } catch (error) {
      logger.error('Restore agent error', { error: error.message });
      return ResponseHandler.serverError(res, 'Failed to restore agent', error);
    }
  }

  /**
   * Permanently delete trashed agent
   * DELETE /api/agents/:id/permanent
   * Access: Super Admin only
   */
  static async permanentlyDeleteAgent(req, res) {
    try {
      const { id } = req.params;
      const agent = await Agent.findOne({ _id: id, isDeleted: true });
      if (!agent) {
        return ResponseHandler.notFound(res, 'Agent not found in trash');
      }

      const studentOwnershipFilters = [
        { agentId: agent._id },
        { referredBy: String(agent._id) }
      ];
      if (agent.uniqueId) {
        studentOwnershipFilters.push({ referredBy: agent.uniqueId });
      }

      const activeLinkedStudents = await Student.countDocuments({
        $or: studentOwnershipFilters,
      });
      if (activeLinkedStudents > 0) {
        return ResponseHandler.badRequest(
          res,
          'Cannot permanently delete agent while linked students exist'
        );
      }

      const activeLinkedApplications = await Application.countDocuments({
        recruitmentAgentId: agent._id,
      });
      if (activeLinkedApplications > 0) {
        return ResponseHandler.badRequest(
          res,
          'Cannot permanently delete agent while linked applications exist'
        );
      }

      const oldValues = agent.toObject();

      try {
        removeAgentDocumentFolders(agent._id);
      } catch (fileError) {
        logger.error('Failed to delete agent documents during permanent delete', { error: fileError.message, agentId: id });
      }

      await Agent.deleteOne({ _id: id });

      await AuditService.logDelete(
        req.user,
        'Agent',
        id,
        oldValues,
        req,
        `Agent ${agent.firstName} ${agent.lastName} (${agent.uniqueId}) permanently deleted from trash by ${req.user.name || req.user.email}`
      );

      return ResponseHandler.success(res, 'Agent permanently deleted successfully');
    } catch (error) {
      logger.error('Permanent delete agent error', { error: error.message });
      return ResponseHandler.serverError(res, 'Failed to permanently delete agent', error);
    }
  }

  /**
   * Approve agent
   * PUT /api/agents/:id/approve
   */
  static async approveAgent(req, res) {
    try {
      const { id } = req.params;
      const { notes } = req.body;

      const agent = await Agent.findById(id);
      if (!agent) {
        return ResponseHandler.notFound(res, 'Agent not found');
      }

      if (agent.approvalStatus === 'approved') {
        return ResponseHandler.badRequest(res, 'Agent is already approved');
      }

      // 1. Generate unique uniqueId if not already assigned
      if (!agent.uniqueId) {
        agent.uniqueId = await generateAgentCode();
      }

      // 2. Generate secure password setup token (expires in 24 hours)
      const setupToken = crypto.randomBytes(32).toString('hex');
      const hashedToken = crypto.createHash('sha256').update(setupToken).digest('hex');
      const tokenExpires = new Date(Date.now() + 24 * 60 * 60 * 1000); // 24 hours

      // 3. Update agent status (instant approval)
      agent.approvalStatus = 'approved';
      agent.status = 'active';
      agent.approvedAt = new Date();
      agent.approvedBy = req.user.id;
      agent.approvalReason = notes;
      agent.passwordSetupToken = hashedToken;
      agent.passwordSetupExpires = tokenExpires;
      agent.isPasswordSet = false; // Ensure they must set it

      await agent.save();

      // 3. Log audit
      await AuditService.logApprove(
        req.user,
        'Agent',
        agent._id,
        {
          agentName: `${agent.firstName} ${agent.lastName}`,
          approvalReason: notes,
        },
        req,
        `Agent ${agent.firstName} ${agent.lastName} (${agent.uniqueId}) approved by ${req.user.name || req.user.email}. Reason: ${notes || 'N/A'}`
      );

      // 4. Send password setup email in BACKGROUND with RETRY (non-blocking)
      // Using setImmediate to run after response is sent
      setImmediate(async () => {
        const maxRetries = 3;
        let attempt = 0;
        let emailSent = false;

        while (attempt < maxRetries && !emailSent) {
          attempt++;
          try {
            await emailService.sendPasswordSetupEmail(agent, setupToken);
            logger.info('Password setup email sent successfully (Background)', {
              agentId: agent._id,
              email: agent.email,
              attempt
            });
            emailSent = true;
          } catch (emailError) {
            logger.error(`Failed to send password setup email (Background) - Attempt ${attempt}/${maxRetries}`, {
              agentId: agent._id,
              email: agent.email,
              error: emailError.message
            });

            // If not the last attempt, wait before retrying (exponential backoff)
            if (attempt < maxRetries) {
              const waitTime = Math.pow(2, attempt) * 1000; // 2s, 4s, 8s
              logger.info(`Retrying email send in ${waitTime}ms...`, { agentId: agent._id });
              await new Promise(resolve => setTimeout(resolve, waitTime));
            } else {
              logger.error('All email send attempts failed. Manual intervention required.', {
                agentId: agent._id,
                email: agent.email
              });
            }
          }
        }
      });

      // 5. Return success immediately (don't wait for email)
      return ResponseHandler.success(res, 'Agent approved successfully. Password setup email will be sent shortly.', { agent });
    } catch (error) {
      logger.error('Approve agent error', { error: error.message, stack: error.stack });
      return ResponseHandler.serverError(res, `Failed to approve agent: ${error.message}`, error);
    }
  }

  /**
   * Reject (Decline) agent
   * PUT /api/agents/:id/reject
   */
  static async rejectAgent(req, res) {
    try {
      const { id } = req.params;
      const { notes } = req.body;

      const agent = await Agent.findById(id);
      if (!agent) {
        return ResponseHandler.notFound(res, 'Agent not found');
      }

      agent.approvalStatus = 'declined'; // Consistent with 'pending', 'approved', 'declined'
      agent.approvedBy = req.user.id;
      agent.declinedAt = new Date();
      agent.approvalReason = notes;
      agent.status = 'inactive';

      await agent.save();

      // Send rejection/decline email
      try {
        await emailService.sendAgentRejectionEmail(agent, notes);
      } catch (emailError) {
        logger.error('Email notification failed', { error: emailError.message });
      }

      await AuditService.logReject(
        req.user,
        'Agent',
        agent._id,
        {
          agentName: `${agent.firstName} ${agent.lastName}`,
          approvalReason: notes,
        },
        req,
        `Agent ${agent.firstName} ${agent.lastName} (${agent.email}) registration declined by ${req.user.name || req.user.email}. Reason: ${notes || 'N/A'}`
      );

      return ResponseHandler.success(res, 'Agent application declined', { agent });
    } catch (error) {
      logger.error('Reject agent error', { error: error.message });
      return ResponseHandler.serverError(res, 'Failed to decline agent', error);
    }
  }

  /**
   * Toggle agent status
   * PUT /api/agents/:id/toggle-status
   */
  static async toggleStatus(req, res) {
    try {
      const { id } = req.params;

      const agent = await Agent.findById(id);
      if (!agent) {
        return ResponseHandler.notFound(res, 'Agent not found');
      }

      agent.status = agent.status === 'active' ? 'inactive' : 'active';
      await agent.save();

      await AuditService.logStatusChange(
        req.user,
        'Agent',
        agent._id,
        agent.status === 'active' ? 'inactive' : 'active',
        agent.status,
        req,
        `Agent ${agent.firstName} ${agent.lastName} (${agent.uniqueId}) status toggled to ${agent.status} by ${req.user.name || req.user.email}`
      );

      return ResponseHandler.success(res, 'Agent status updated successfully', { agent });
    } catch (error) {
      logger.error('Toggle status error', { error: error.message });
      return ResponseHandler.serverError(res, 'Failed to update status', error);
    }
  }

  /**
   * Get agent dashboard statistics
   * GET /api/agents/dashboard/stats
   */
  static async getDashboardStats(req, res) {
    try {
      const agentId = req.userRole === 'AGENT_STAFF' ? req.user.agent_id : req.userId;

      // Get student IDs for this agent once
      const studentIds = await Student.find({ agentId }).distinct('_id');

      // 1. Get totals and recent items
      const [totalStudents, totalApplications, recentStudents, recentApplications] = await Promise.all([
        Student.countDocuments({ agentId }),
        Application.countDocuments({ studentId: { $in: studentIds } }),
        Student.find({ agentId }).sort({ createdAt: -1 }).limit(5).select('firstName lastName email studentId status createdAt'),
        Application.find({ studentId: { $in: studentIds } })
          .populate('studentId', 'firstName lastName')
          .sort({ createdAt: -1 })
          .limit(5)
      ]);

      // 2. Get applications by stage
      const stageStats = await Application.aggregate([
        { $match: { studentId: { $in: studentIds } } },
        { $group: { _id: '$stage', count: { $sum: 1 } } }
      ]);

      // 3. Get earnings summary (if payout model exists, otherwise mock or use commissions)
      // For now, using the agent's stats field or a placeholder
      const agent = await Agent.findById(agentId).select('stats');

      const dashboardData = {
        stats: {
          totalStudents,
          totalApplications,
          totalEarnings: agent.stats?.lifetimeEarnings || 0,
          pendingApplications: stageStats.find(s => s._id === 'Pre-Payment')?.count || 0,
        },
        recentStudents,
        recentApplications,
        stageBreakdown: stageStats.reduce((acc, curr) => {
          acc[curr._id] = curr.count;
          return acc;
        }, {}),
      };

      return ResponseHandler.success(res, 'Dashboard statistics retrieved successfully', dashboardData);
    } catch (error) {
      logger.error('Get Agent Dashboard Stats Error', { error: error.message });
      return ResponseHandler.serverError(res, 'Failed to fetch dashboard statistics', error);
    }
  }

  /**
   * Get agent statistics
   * GET /api/agents/:id/stats
   */
  static async getAgentStats(req, res) {
    try {
      const { id } = req.params;

      const agent = await Agent.findById(id).select('stats');
      if (!agent) {
        return ResponseHandler.notFound(res, 'Agent not found');
      }

      return ResponseHandler.success(res, 'Agent statistics retrieved', { stats: agent.stats });
    } catch (error) {
      logger.error('Get agent stats error', { error: error.message });
      return ResponseHandler.serverError(res, 'Failed to get statistics', error);
    }
  }

  /**
   * Get pending agents
   * GET /api/agents/pending
   */
  static async getPendingAgents(req, res) {
    try {
      const { page = 1, limit = 10 } = req.query;
      const skip = (page - 1) * limit;

      const pendingQuery = { approvalStatus: 'pending', isDeleted: { $ne: true } };

      const agents = await Agent.find(pendingQuery)
        .select('-password')
        .limit(parseInt(limit))
        .skip(skip)
        .sort({ createdAt: -1 });

      const count = await Agent.countDocuments(pendingQuery);

      return ResponseHandler.paginated(res, 'Pending agents retrieved successfully', agents, {
        page: parseInt(page),
        limit: parseInt(limit),
        totalItems: count,
      });
    } catch (error) {
      logger.error('Get pending agents error', { error: error.message });
      return ResponseHandler.serverError(res, 'Failed to get pending agents', error);
    }
  }

  /**
   * Update bank details
   * PUT /api/agents/:id/bank-details
   */
  static async updateBankDetails(req, res) {
    try {
      const { id } = req.params;
      const { bank_name, account_number, account_holder_name, ifsc_code, branch } = req.body;

      const agent = await Agent.findById(id);
      if (!agent) {
        return ResponseHandler.notFound(res, 'Agent not found');
      }

      // Store bank details in documents field
      agent.documents = agent.documents || {};
      agent.documents.bank_details = {
        bankName: bank_name,
        accountNumber: account_number,
        accountHolderName: account_holder_name,
        ifscCode: ifsc_code,
        branch: branch,
      };

      await agent.save();

      // Log audit
      await AuditService.logUpdate(
        req.user,
        'Agent',
        agent._id,
        {},
        { bankDetails: agent.documents.bank_details },
        req,
        `Bank details updated for agent ${agent.firstName} ${agent.lastName} (${agent.uniqueId}) by ${req.user.name || req.user.email}`
      );

      return ResponseHandler.success(res, 'Bank details updated successfully', { agent });
    } catch (error) {
      logger.error('Update bank details error', { error: error.message });
      return ResponseHandler.serverError(res, 'Failed to update bank details', error);
    }
  }
  /**
   * Upload agent document
   * POST /api/agents/:id/documents
   */
  static async uploadDocument(req, res) {
    try {
      const { id } = req.params;
      const { documentName } = req.body;
      const file = req.file;

      if (!file) {
        return ResponseHandler.badRequest(res, 'No file uploaded');
      }

      // Helper to clean up temp file
      const fs = require('fs');
      const cleanupTemp = () => {
        if (file && fs.existsSync(file.path)) {
          fs.unlinkSync(file.path);
        }
      };

      if (!documentName) {
        cleanupTemp();
        return ResponseHandler.badRequest(res, 'Document name is required');
      }

      const agent = await Agent.findById(id);
      if (!agent) {
        cleanupTemp();
        return ResponseHandler.notFound(res, 'Agent not found');
      }

      // Use storage service to move file
      const relativePath = moveFileToEntityFolder(file, agent, documentName, 'agents');

      // Update the map
      if (!agent.documents) {
        agent.documents = new Map();
      }
      agent.documents.set(documentName, relativePath);
      agent.markModified('documents');

      await agent.save();

      // Log audit
      await AuditService.logUpdate(
        req.user,
        'Agent',
        agent._id,
        { action: 'upload_document', document: documentName },
        {},
        req,
        `Document '${documentName}' uploaded for agent ${agent.firstName} ${agent.lastName} (${agent.uniqueId}) by ${req.user.name || req.user.email}`
      );

      const normalizedUploadedDocumentName = normalizeDocumentKey(documentName);
      const isAuthorizationLetterUpload =
        normalizedUploadedDocumentName === 'authorization_letter' ||
        normalizedUploadedDocumentName === 'authorisation_letter';

      if (isAuthorizationLetterUpload && relativePath) {
        (async () => {
          try {
            const absolutePath = path.isAbsolute(relativePath)
              ? relativePath
              : path.join(process.cwd(), relativePath);

            const uploadedFileBuffer = await fs.promises.readFile(absolutePath);
            const originalName = String(file?.originalname || '').trim();
            const safeOriginalName = originalName || `Authorization_Letter_${(agent.companyName || 'Agent').replace(/\s+/g, '_')}.pdf`;

            await emailService.sendAuthorizationLetterEmail(agent, uploadedFileBuffer, {
              filename: safeOriginalName,
              contentType: file?.mimetype || 'application/pdf'
            });
          } catch (emailError) {
            logger.error('Manual authorization letter email error', {
              error: emailError.message,
              agentId: agent._id,
              documentName
            });
          }
        })();
      }

      const responseDocuments = agent.documents instanceof Map 
        ? Object.fromEntries(agent.documents) 
        : (agent.documents || {});

      return ResponseHandler.success(res, 'Document uploaded successfully', {
        agent: agent.toObject(),
        documents: responseDocuments
      });

    } catch (error) {
      // Cleanup temp file if error occurs
      if (req.file && fs.existsSync(req.file.path)) {
        try {
          fs.unlinkSync(req.file.path);
        } catch (e) {
          console.error('Failed to delete file after error', e);
        }
      }

      logger.error('Upload document error', { error: error.message });
      return ResponseHandler.serverError(res, 'Failed to upload document', error);
    }
  }
  /**
   * Delete agent document
   * DELETE /api/agents/:id/documents/:documentName
   */
  static async deleteDocument(req, res) {
    try {
      const { id, documentName } = req.params;

      const agent = await Agent.findById(id);
      if (!agent) {
        return ResponseHandler.notFound(res, 'Agent not found');
      }

      if (!agent.documents || typeof agent.documents.get !== 'function') {
        agent.documents = new Map(Object.entries(agent.documents || {}));
      }

      const normalizedDocumentName = normalizeDocumentKey(documentName);
      const isAuthorizationLetterDelete =
        normalizedDocumentName === 'authorization_letter' ||
        normalizedDocumentName === 'authorisation_letter';

      // Check if document exists
      if (!agent.documents || !agent.documents.get(documentName)) {
        return ResponseHandler.notFound(res, 'Document not found');
      }

      const deleteStoredFile = async (storedPath) => {
        const relativePath = String(storedPath || '').trim();
        if (!relativePath) return;

        const absolutePath = path.isAbsolute(relativePath)
          ? relativePath
          : path.join(process.cwd(), relativePath);

        try {
          if (fs.existsSync(absolutePath)) {
            await fs.promises.unlink(absolutePath);
          }
        } catch (err) {
          console.error('Error deleting file:', err);
        }
      };

      let deletedIssuedCount = 0;

      if (isAuthorizationLetterDelete) {
        // Remove every auth-letter variant key from profile documents
        const authKeysToDelete = [];
        for (const [key, value] of agent.documents.entries()) {
          const normalizedKey = normalizeDocumentKey(key);
          if (normalizedKey === 'authorization_letter' || normalizedKey === 'authorisation_letter') {
            await deleteStoredFile(value);
            authKeysToDelete.push(key);
          }
        }
        authKeysToDelete.forEach((key) => agent.documents.delete(key));

        // Remove all issued authorization letters for this agent so fallback doesn't reappear
        const issuedLetters = await AuthorizationLetter.find({
          agentId: agent._id,
          status: 'issued'
        }).select('_id documentUrl');

        for (const issuedLetter of issuedLetters) {
          await deleteStoredFile(issuedLetter.documentUrl);
        }

        if (issuedLetters.length > 0) {
          await AuthorizationLetter.deleteMany({
            _id: { $in: issuedLetters.map((letter) => letter._id) }
          });
          deletedIssuedCount = issuedLetters.length;
        }
      } else {
        const filePath = agent.documents.get(documentName);
        await deleteStoredFile(filePath);
        agent.documents.delete(documentName);
      }

      agent.markModified('documents');

      await agent.save();

      // Log audit
      await AuditService.logUpdate(
        req.user,
        'Agent',
        agent._id,
        {
          action: 'delete_document',
          document: documentName,
          deletedIssuedAuthorizationLetters: deletedIssuedCount
        },
        {},
        req,
        `Document '${documentName}' deleted for agent ${agent.firstName} ${agent.lastName} (${agent.uniqueId}) by ${req.user.name || req.user.email}`
      );

      return ResponseHandler.success(res, 'Document deleted successfully', {
        agent,
        documents: agent.documents
      });

    } catch (error) {
      logger.error('Delete document error', { error: error.message });
      return ResponseHandler.serverError(res, 'Failed to delete document', error);
    }
  }

  /**
   * Upload multiple agent documents
   * POST /api/agents/:id/documents/bulk
   */
  static async uploadBulkDocuments(req, res) {
    const fs = require('fs');

    try {
      const { id } = req.params;
      const files = req.files;

      if (!files || Object.keys(files).length === 0) {
        return ResponseHandler.badRequest(res, 'No files uploaded');
      }

      // Helper to cleanup all temp files
      const cleanupAllTemp = () => {
        Object.values(files).flat().forEach(file => {
          if (file && fs.existsSync(file.path)) {
            try { fs.unlinkSync(file.path); } catch (e) { }
          }
        });
      };

      const agent = await Agent.findById(id);
      if (!agent) {
        cleanupAllTemp();
        return ResponseHandler.notFound(res, 'Agent not found');
      }

      const uploadedDocs = {};

      for (const [fieldName, fileArray] of Object.entries(files)) {
        const file = fileArray[0]; // Assuming maxCount 1 per field

        // Use storage service to move file
        // Pass fieldName as documentKey to format filename as 'idProof.pdf' etc.
        const relativePath = moveFileToEntityFolder(file, agent, fieldName, 'agents');

        // Update agent document map
        if (!agent.documents) agent.documents = new Map();
        agent.documents.set(fieldName, relativePath);
        uploadedDocs[fieldName] = relativePath;
      }

      agent.markModified('documents');
      await agent.save();

      // Log audit
      await AuditService.logUpdate(
        req.user,
        'Agent',
        agent._id,
        { action: 'bulk_upload_documents', count: Object.keys(uploadedDocs).length },
        {},
        req,
        `Bulk documents upload (${Object.keys(uploadedDocs).length} files) for agent ${agent.firstName} ${agent.lastName} (${agent.uniqueId}) by ${req.user.name || req.user.email}`
      );

      return ResponseHandler.success(res, 'Documents uploaded successfully', {
        agent,
        documents: agent.documents
      });

    } catch (error) {
      // Cleanup files on error
      if (req.files) {
        Object.values(req.files).flat().forEach(file => {
          try { if (fs.existsSync(file.path)) fs.unlinkSync(file.path); } catch (e) { }
        });
      }
      logger.error('Bulk upload documents error', { error: error.message });
      return ResponseHandler.serverError(res, 'Failed to upload documents', error);
    }
  }
  /**
   * Download bulk agent upload template
   * GET /api/agents/bulk/template
   */
  static async downloadBulkTemplate(req, res) {
    try {
      const ExcelJS = require('exceljs');
      const workbook = new ExcelJS.Workbook();
      const worksheet = workbook.addWorksheet('Agents');
      
      const dropDownSheet = workbook.addWorksheet('DropdownData', { state: 'hidden' });
      const states = [
        'Andhra Pradesh',
        'Arunachal Pradesh',
        'Assam',
        'Bihar',
        'Chhattisgarh',
        'Goa',
        'Gujarat',
        'Haryana',
        'Himachal Pradesh',
        'Jharkhand',
        'Karnataka',
        'Kerala',
        'Madhya Pradesh',
        'Maharashtra',
        'Manipur',
        'Meghalaya',
        'Mizoram',
        'Nagaland',
        'Odisha',
        'Punjab',
        'Rajasthan',
        'Sikkim',
        'Tamil Nadu',
        'Telangana',
        'Tripura',
        'Uttar Pradesh',
        'Uttarakhand',
        'West Bengal',
        'Andaman and Nicobar Islands',
        'Chandigarh',
        'Dadra and Nagar Haveli and Daman and Diu',
        'Delhi (NCT)',
        'Jammu and Kashmir',
        'Ladakh',
        'Lakshadweep',
        'Puducherry'
      ];
      dropDownSheet.getColumn(1).values = states;

      // Import the country details directly or query the DB. Quering DB since it's seeded.
      const { CountryDetail } = require('../models');
      const allCountries = await CountryDetail.find({}).lean();
      
      const countryNames = allCountries.map(c => c.name).sort();
      const allPhoneCodes = [...new Set(allCountries.flatMap(c => c.phone))].sort((a,b) => a-b).map(code => `+${code}`);
      const allAgentSources = await AgentSource.find({}).sort({ order: 1, createdAt: -1 }).lean();
      const sourceNames = allAgentSources.map((source) => String(source?.name || '').trim()).filter(Boolean);

      dropDownSheet.getColumn(2).values = countryNames;
      dropDownSheet.getColumn(3).values = allPhoneCodes;
      dropDownSheet.getColumn(5).values = sourceNames;

      const headers = [
        // Personal Information
        'Source *',
        'First Name',
        'Last Name',
        'Email Address 1 *',
        'Email Address 2',
        'Email Address 3',
        'Country Code',
        'Phone Number 1',
        'Phone Number 2',
        'Phone Number 3',

        // Location
        'Country',
        'State',
        'City',
        'PIN Code',

        // Company Information
        'Company Name',
        'Company Type',
        'Registration Number',
        'Year Established',
        'Company Website',
        'Office Address',
        'Designation',
        'Highest Qualification',
        'Years of Experience',

        // Business & Partnership
        'Student Base',
        'Team Size',
        'Annual Revenue',
        'Partnership Type',
        'Students Target/Year',
        'Annual Marketing Budget',
        'Professional References',
        'Any Additional Info',
        'Why partner with us?'
      ];

      worksheet.addRow(headers);

      // Make first row bold and larger
      const headerRow = worksheet.getRow(1);
      headerRow.font = { bold: true, size: 12 };
      
      // Also add some background color to header for better visibility
      headerRow.fill = {
        type: 'pattern',
        pattern: 'solid',
        fgColor: { argb: 'FFE0E0E0' }
      };

      // Set column widths
      worksheet.columns.forEach(column => {
        column.width = 25;
      });

      // Keep template data rows empty; only headers should be present.

      const sourceCol = 1;
      const countryCode1Col = 7;
      const countryCol = 11;
      const stateCol = 12;
      const companyTypeCol = 16;
      const experienceCol = 23;
      const studentBaseCol = 24;
      const teamSizeCol = 25;
      const annualRevenueCol = 26;
      const partnershipTypeCol = 27;
      const studentsTargetCol = 28;
      const marketingBudgetCol = 29;

      const cLen = Math.max(countryNames.length, 1);
      const pLen = Math.max(allPhoneCodes.length, 1);
      const sLen = Math.max(states.length, 1);
      const sourceLen = Math.max(sourceNames.length, 1);
      const buildListValidation = (formulae, errorMessage) => ({
        type: 'list',
        allowBlank: true,
        formulae,
        showInputMessage: false,
        promptTitle: 'Dropdown + Custom',
        prompt: 'You can choose from dropdown or type a custom value.',
        showErrorMessage: true,
        errorStyle: 'warning',
        errorTitle: 'Keep custom value?',
        error: errorMessage
      });

      for (let i = 2; i <= 500; i++) {
         worksheet.getCell(i, sourceCol).dataValidation = buildListValidation(
           [`DropdownData!$E$1:$E$${sourceLen}`],
           'Custom source allowed. Click Yes to keep it, or No to select from dropdown.'
         );
         // Country & Phone dropdowns
         worksheet.getCell(i, countryCol).dataValidation = buildListValidation(
           [`DropdownData!$B$1:$B$${cLen}`],
           'Custom country allowed. Click Yes to keep it, or No to select from dropdown.'
         );
         worksheet.getCell(i, countryCode1Col).dataValidation = buildListValidation(
           [`DropdownData!$C$1:$C$${pLen}`],
           'Custom country code allowed. Click Yes to keep it, or No to select from dropdown.'
         );
         
         // State is dependent. We use a formula that returns the state list if India, or a single empty cell D1 otherwise.
         worksheet.getCell(i, stateCol).dataValidation = { 
           type: 'list', 
           allowBlank: true, 
           formulae: [`IF(LOWER(K${i})="india", DropdownData!$A$1:$A$${sLen}, DropdownData!$D$1:$D$1)`],
           showInputMessage: false,
           promptTitle: 'State hint',
           prompt: 'Choose from dropdown or type your custom state.',
           showErrorMessage: true,
           errorStyle: 'warning',
           errorTitle: 'Keep custom value?',
           error: 'Custom state allowed. Click Yes to keep it, or No to select from dropdown.'
         };

         worksheet.getCell(i, experienceCol).dataValidation = buildListValidation(
           ['"1-2 years,3-5 years,6-10 years,11-15 years,15+ years"'],
           'Custom value allowed. Click Yes to keep it, or No to select from dropdown.'
         );
         worksheet.getCell(i, companyTypeCol).dataValidation = buildListValidation(
           ['"Private Limited,Public Limited,Partnership,Proprietorship,LLP,NGO / Trust"'],
           'Custom value allowed. Click Yes to keep it, or No to select from dropdown.'
         );
         
         worksheet.getCell(i, studentBaseCol).dataValidation = buildListValidation(
           ['"1-50 students,51-100 students,101-250 students,251-500 students,500+ students"'],
           'Custom value allowed. Click Yes to keep it, or No to select from dropdown.'
         );
         worksheet.getCell(i, teamSizeCol).dataValidation = buildListValidation(
           ['"1-5 members,6-10 members,11-25 members,26-50 members,50+ members"'],
           'Custom value allowed. Click Yes to keep it, or No to select from dropdown.'
         );
         worksheet.getCell(i, annualRevenueCol).dataValidation = buildListValidation(
           ['"Under 10 Lakhs,10-25 Lakhs,25-50 Lakhs,50 Lakhs - 1 Crore,1-5 Crores,5+ Crores"'],
           'Custom value allowed. Click Yes to keep it, or No to select from dropdown.'
         );
         worksheet.getCell(i, partnershipTypeCol).dataValidation = buildListValidation(
           ['"Authorized Representative,Regional Partner,Referral Partner,Franchise Partner"'],
           'Custom value allowed. Click Yes to keep it, or No to select from dropdown.'
         );
         worksheet.getCell(i, studentsTargetCol).dataValidation = buildListValidation(
           ['"10-25 students,26-50 students,51-100 students,100+ students"'],
           'Custom value allowed. Click Yes to keep it, or No to select from dropdown.'
         );
         worksheet.getCell(i, marketingBudgetCol).dataValidation = buildListValidation(
           ['"Under 1 Lakh,1-5 Lakhs,5-10 Lakhs,10+ Lakhs"'],
           'Custom value allowed. Click Yes to keep it, or No to select from dropdown.'
         );
      }

      res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
      res.setHeader('Content-Disposition', 'attachment; filename="Agents_Bulk_Upload_Template.xlsx"');

      await workbook.xlsx.write(res);
      res.end();
    } catch (error) {
      logger.error('Download template error', { error: error.message });
      return ResponseHandler.serverError(res, 'Failed to download template', error);
    }
  }

  /**
   * Bulk upload agents (queue-based)
   * POST /api/agents/bulk
   */
  static async bulkUploadAgents(req, res) {
    const fs = require('fs');
    try {
      if (!req.file) {
        return ResponseHandler.badRequest(res, 'No file uploaded');
      }

      const requestedInterval = Number.parseInt(req.body?.intervalSeconds, 10);
      const intervalSeconds = Number.isFinite(requestedInterval) && requestedInterval > 0 ? requestedInterval : 5;
      const intervalMs = intervalSeconds * 1000;

      // ── 1. Parse Excel file ──────────────────────────────────────────────
      const xlsx = require('xlsx');
      const workbook = xlsx.readFile(req.file.path);
      const sheetName = workbook.SheetNames[0];
      const worksheet = workbook.Sheets[sheetName];
      const data = xlsx.utils.sheet_to_json(worksheet, { defval: '' });

      if (!data || data.length === 0) {
        return ResponseHandler.badRequest(res, 'Uploaded file is empty or has no data rows');
      }

      // ── 2. Pre-validate all rows ─────────────────────────────────────────
      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      const validRows = [];
      const invalidRows = [];
      const seenEmails = new Set();
      const sourceList = await AgentSource.find({}).select('_id name').lean();
      const normalizeImportedCountryCode = (value) => {
        const raw = String(value || '').trim();
        if (!raw) return '';
        const digits = raw.replace(/\D/g, '');
        if (!digits) return '';
        // Allow custom dial codes too; keep a sane upper bound.
        if (digits.length > 5) return null;
        return `+${digits}`;
      };
      const escapeRegex = (value = '') => String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const sourceMapByName = new Map();
      const sourceMapById = new Map();
      sourceList.forEach((source) => {
        const sourceId = String(source?._id || '').trim();
        const sourceName = String(source?.name || '').trim();
        if (sourceId) sourceMapById.set(sourceId, sourceId);
        if (sourceName) sourceMapByName.set(sourceName.toLowerCase(), sourceId);
      });
      const getOrCreateSourceId = async (rawSource) => {
        const normalized = String(rawSource || '').trim();
        if (!normalized) return '';

        const cachedId =
          sourceMapById.get(normalized) ||
          sourceMapByName.get(normalized.toLowerCase());
        if (cachedId) return cachedId;

        const existing = await AgentSource.findOne({
          name: { $regex: new RegExp(`^${escapeRegex(normalized)}$`, 'i') },
        }).select('_id name').lean();
        if (existing?._id) {
          const existingId = String(existing._id);
          const existingName = String(existing.name || normalized).trim();
          sourceMapById.set(existingId, existingId);
          if (existingName) sourceMapByName.set(existingName.toLowerCase(), existingId);
          sourceMapByName.set(normalized.toLowerCase(), existingId);
          return existingId;
        }

        try {
          const created = await AgentSource.create({ name: normalized });
          const createdId = String(created._id);
          sourceMapById.set(createdId, createdId);
          sourceMapByName.set(normalized.toLowerCase(), createdId);
          return createdId;
        } catch (error) {
          if (error?.code === 11000) {
            const duplicate = await AgentSource.findOne({
              name: { $regex: new RegExp(`^${escapeRegex(normalized)}$`, 'i') },
            }).select('_id name').lean();
            if (duplicate?._id) {
              const duplicateId = String(duplicate._id);
              sourceMapById.set(duplicateId, duplicateId);
              sourceMapByName.set(normalized.toLowerCase(), duplicateId);
              return duplicateId;
            }
          }
          throw error;
        }
      };

      for (let i = 0; i < data.length; i++) {
        const row = data[i];
        const rowNum = i + 2; // +1 for 0-index, +1 for header

        const rawSource = String(row['Source *'] || row['Source'] || row['source'] || '').trim();
        const firstName = String(row['First Name *'] || row['First Name'] || row['firstName'] || '').trim();
        const lastName  = String(row['Last Name *']  || row['Last Name']  || row['lastName']  || '').trim();
        const normalizedLastName = lastName || '';
        const email     = String(row['Email Address 1 *'] || row['Email Address *'] || row['Email Address 1'] || row['Email Address'] || row['Email'] || row['email'] || '').trim().toLowerCase();
        const email2    = String(row['Email Address 2'] || row['Email 2'] || row['email2'] || row['email_2'] || '').trim().toLowerCase();
        const email3    = String(row['Email Address 3'] || row['Email 3'] || row['email3'] || row['email_3'] || '').trim().toLowerCase();
        const companyName = String(row['Legal Company Name *'] || row['Legal Company Name'] || row['Company Name'] || row['companyName'] || '').trim();
        const country   = String(row['Country *'] || row['Country'] || row['country'] || '').trim();
        const state     = String(row['State *']   || row['State']   || row['state']   || '').trim();
        const city      = String(row['City *']    || row['City']    || row['city']    || '').trim();
        const pincode   = String(row['PIN Code *'] || row['PIN Code'] || row['pincode'] || '').trim();
        const countryCodeRaw = String(row['Country Code *'] || row['Country Code 1 *'] || row['Country Code 1'] || row['Country Code'] || row['countryCode'] || '').trim();
        const phone     = String(row['Phone Number 1 *'] || row['Phone Number *'] || row['Phone Number 1'] || row['Phone Number'] || row['Phone'] || row['phone'] || '').trim();
        const alternatePhone = String(row['Phone Number 2'] || row['Alternate Phone Optional'] || row['Alternate Phone'] || row['alternatePhone'] || row['alternate_phone'] || '').trim();
        const alternatePhone2 = String(row['Phone Number 3'] || row['alternatePhone2'] || row['alternate_phone2'] || '').trim();
        const sourceId = await getOrCreateSourceId(rawSource);

        const isCompletelyBlankRow = !rawSource && !email;
        if (isCompletelyBlankRow) {
          continue;
        }

        const countryCode = countryCodeRaw ? normalizeImportedCountryCode(countryCodeRaw) : '';
        const alternateCountryCode = alternatePhone ? countryCode : '';
        const alternateCountryCode2 = alternatePhone2 ? countryCode : '';

        // Only Source and Email are required
        if (!rawSource || !email) {
          invalidRows.push({ row: rowNum, email: email || '(empty)', phone: phone || null, reason: 'Missing required fields (Source, Email Address 1)' });
          continue;
        }

        if (!sourceId) {
          invalidRows.push({ row: rowNum, email, phone: phone || null, reason: `Invalid source "${rawSource}".` });
          continue;
        }

        if (countryCodeRaw && !countryCode) {
          invalidRows.push({ row: rowNum, email, phone: phone || null, reason: `Invalid Country Code "${countryCodeRaw}". Please enter a valid dialing code (example: +91 or 91).` });
          continue;
        }

        // Email format
        if (!emailRegex.test(email)) {
          invalidRows.push({ row: rowNum, email, phone: phone || null, reason: `Invalid email format` });
          continue;
        }

        // Duplicate within file
        if (seenEmails.has(email)) {
          invalidRows.push({ row: rowNum, email, phone: phone || null, reason: 'Duplicate email within this file' });
          continue;
        }
        seenEmails.add(email);

        const parseNum = (val) => {
          const num = parseInt(val, 10);
          return isNaN(num) ? undefined : num;
        };

        validRows.push({
          rowNum,
          email,
          name: `${firstName || ''} ${normalizedLastName}`.trim(),
          phone,
          agentData: {
            firstName: firstName || '',
            lastName: normalizedLastName,
            email,
            email2,
            email3,
            countryCode,
            phone: phone || '',
            alternateCountryCode,
            alternatePhone,
            alternateCountryCode2,
            alternatePhone2,
            designation: String(row['Designation'] || '').trim(),
            experience: String(row['Years of Experience'] || '').trim(),
            qualification: String(row['Highest Qualification'] || '').trim(),
            companyName: companyName || '',
            companyType: String(row['Company Type'] || '').trim(),
            registrationNumber: String(row['Registration Number'] || '').trim(),
            establishedYear: parseNum(row['Year Established']),
            website: String(row['Company Website'] || '').trim(),
            address: String(row['Office Address'] || '').trim(),
            city: city || '',
            state: state || '',
            pincode: pincode || '',
            country: country || 'India',
            currentStudents: String(row['Student Base'] || '').trim(),
            teamSize: String(row['Team Size'] || '').trim(),
            annualRevenue: String(row['Annual Revenue'] || '').trim(),
            partnershipType: String(row['Partnership Type'] || '').trim(),
            expectedStudents: String(row['Students Target/Year'] || '').trim(),
            marketingBudget: String(row['Annual Marketing Budget'] || '').trim(),
            whyPartner: String(row['Why partner with us?'] || '').trim(),
            references: String(row['Professional References'] || '').trim(),
            additionalInfo: String(row['Any Additional Info'] || '').trim(),
            source: sourceId,
            canLogin: true,
            status: 'active',
            approvalStatus: 'approved',
            approvedAt: new Date(),
            approvedBy: req.user.id,
            isPasswordSet: false,
            password: crypto.randomBytes(16).toString('hex'),
          },
        });
      }

      // ── 3. Respond early if no valid rows ────────────────────────────────
      if (validRows.length === 0) {
        return ResponseHandler.badRequest(res, 'No valid rows found. All rows had validation errors.', { invalidRows });
      }

      // ── 4. Create BulkAgentEmailJob in DB (keep last 5 imports) ─────────
      // Prune imports older than the 4 most recent so we keep max 5 total
      const existingJobs = await BulkAgentEmailJob.find({}).sort({ createdAt: 1 }).select('_id').lean();
      const MAX_IMPORT_HISTORY = 5;
      if (existingJobs.length >= MAX_IMPORT_HISTORY) {
        const toDelete = existingJobs.slice(0, existingJobs.length - (MAX_IMPORT_HISTORY - 1));
        await BulkAgentEmailJob.deleteMany({ _id: { $in: toDelete.map(j => j._id) } });
        logger.info(`[BulkUpload] Pruned ${toDelete.length} old import job(s) to stay within history limit`);
      }

      // Build importLabel from filename or serial number
      const importCount = await BulkAgentEmailJob.countDocuments();
      const originalFilename = req.file.originalname ? req.file.originalname.replace(/\.[^.]+$/, '') : '';
      const dateStr = new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
      const importLabel = originalFilename
        ? `${originalFilename} — ${dateStr}`
        : `Import #${importCount + 1} — ${dateStr}`;

      const emailJob = await BulkAgentEmailJob.create({
        createdBy: req.user.id,
        totalEmails: validRows.length + invalidRows.length,
        sentCount: 0,
        failedCount: 0,
        emailFailedCount: 0,
        pendingCount: validRows.length,
        skippedCount: invalidRows.length,
        intervalSeconds,
        status: 'pending',
        startedAt: new Date(),
        importLabel,
        invalidRows,
        recipients: validRows.map(({ email, name, phone }) => ({
          email,
          name,
          phone: phone || null,
          status: 'pending',
          errorMessage: null,
          processedAt: null,
          // Unique tracking token for email open pixel
          trackingId: crypto.randomUUID(),
          isOpened: false,
          openedAt: null,
        })),
      });

      // ── 4.1. Permanent Backup of original file ──────────────────────────
      let backupFilePath = null;
      if (req.file) {
        try {
          backupFilePath = saveBulkBackup(req.file);
          await BulkAgentEmailJob.findByIdAndUpdate(emailJob._id, { backupFilePath });
          logger.info(`[BulkUpload] Original file backed up to: ${backupFilePath}`);
        } catch (backupErr) {
          logger.error(`[BulkUpload] Failed to save permanent backup: ${backupErr.message}`);
        }
      }

      // ── 5. Push valid rows to BullMQ queue with interval delays ──────────
      let queueErrors = 0;
      for (let i = 0; i < validRows.length; i++) {
        const { email, name, agentData } = validRows[i];
        const chunkIndex = Math.floor(i / 50);
        const chunkDelayMs = chunkIndex * 3600000; // 1 hour per chunk after the first
        const delayMs = (i * intervalMs) + chunkDelayMs;
        try {
          await addBulkAgentJob(
            `bulk-${emailJob._id}-${email}`,
            { agentData, emailJobId: emailJob._id.toString(), email, name },
            delayMs
          );
        } catch (qErr) {
          logger.error(`[BulkUpload] Failed to queue job for ${email}: ${qErr.message}`);
          queueErrors++;
        }
      }

      // Mark job as processing
      await BulkAgentEmailJob.findByIdAndUpdate(emailJob._id, { status: 'processing' });

      await AuditService.logCreate(
        req.user,
        'Agent(Bulk)',
        null,
        {
          validCount: validRows.length,
          skippedCount: invalidRows.length,
          intervalSeconds,
        },
        req,
        `Bulk agent upload project started (${validRows.length} valid rows, ${invalidRows.length} skipped) by ${req.user.name || req.user.email}`
      );

      // ── 6. Return immediately — processing happens in background ─────────
      return ResponseHandler.success(
        res,
        `Bulk upload queued. ${validRows.length} agents will be processed one every ${intervalSeconds} second(s). ${invalidRows.length} row(s) skipped due to errors.`,
        {
          emailJobId: emailJob._id,
          validCount: validRows.length,
          skippedCount: invalidRows.length,
          intervalSeconds,
          estimatedCompletionSeconds: validRows.length * intervalSeconds,
          invalidRows,
          queueErrors,
        }
      );

    } catch (error) {
      logger.error('Bulk upload agents error', { error: error.message });
      return ResponseHandler.serverError(res, 'Failed to process bulk upload', error);
    } finally {
      if (req.file && req.file.path) {
        const fs = require('fs');
        if (fs.existsSync(req.file.path)) fs.unlinkSync(req.file.path);
      }
    }
  }

  /**
   * Get bulk upload email progress
   * GET /api/agents/bulk/jobs/:jobId/progress
   */
  static async getBulkUploadEmailProgress(req, res) {
    try {
      const { jobId } = req.params;
      const job = await BulkAgentEmailJob.findById(jobId).lean();

      if (!job) {
        return ResponseHandler.notFound(res, 'Bulk email progress job not found');
      }

      const total = job.totalEmails || 0;
      const processed = (job.sentCount || 0) + (job.failedCount || 0) + (job.emailFailedCount || 0);
      const progressPercent = total === 0 ? 100 : Math.min(100, Math.round((processed / total) * 100));

      return ResponseHandler.success(res, 'Bulk email progress fetched successfully', {
        ...job,
        progressPercent,
        processed,
      });
    } catch (error) {
      logger.error('Get bulk upload email progress error', { error: error.message });
      return ResponseHandler.serverError(res, 'Failed to get bulk email progress', error);
    }
  }

  /**
   * Get all bulk email jobs list
   * GET /api/agents/bulk/jobs
   */
  static async getAllBulkEmailJobs(req, res) {
    try {
      const { page = 1, limit = 20 } = req.query;
      const skip = (parseInt(page) - 1) * parseInt(limit);

      const [jobs, total] = await Promise.all([
        BulkAgentEmailJob.find()
          .sort({ createdAt: -1 })
          .skip(skip)
          .limit(parseInt(limit))
          .lean(),
        BulkAgentEmailJob.countDocuments(),
      ]);

      const jobsWithProgress = jobs.map((job) => {
        const processed = (job.sentCount || 0) + (job.failedCount || 0) + (job.emailFailedCount || 0);
        const progressPercent = job.totalEmails === 0
          ? 100
          : Math.min(100, Math.round((processed / job.totalEmails) * 100));
        return { ...job, progressPercent, processed };
      });

      return ResponseHandler.paginated(res, 'Bulk email jobs fetched successfully', jobsWithProgress, {
        page: parseInt(page),
        limit: parseInt(limit),
        totalItems: total,
      });
    } catch (error) {
      logger.error('Get all bulk email jobs error', { error: error.message });
      return ResponseHandler.serverError(res, 'Failed to get bulk email jobs', error);
    }
  }

  /**
   * Resend failed emails for a bulk job (Queue-based)
   * POST /api/agents/bulk/jobs/:jobId/resend
   */
  static async resendFailedEmails(req, res) {
    try {
      const { jobId } = req.params;
      const { email } = req.body; 

      const job = await BulkAgentEmailJob.findById(jobId);
      if (!job) {
        return ResponseHandler.notFound(res, 'Bulk email job not found');
      }

      // Filter recipients to resend (both failed and email_failed)
      let toResend = job.recipients.filter(r => ['failed', 'email_failed'].includes(r.status));
      if (email) {
        toResend = toResend.filter(r => r.email === email);
      }

      if (toResend.length === 0) {
        return ResponseHandler.badRequest(res, 'No failed emails found to resend');
      }

      // Update job status
      await BulkAgentEmailJob.findByIdAndUpdate(jobId, { 
        status: 'processing',
        $inc: { 
          pendingCount: toResend.length,
          failedCount: -toResend.filter(r => r.status === 'failed').length,
          emailFailedCount: -toResend.filter(r => r.status === 'email_failed').length 
        }
      });

      // Reset recipient status to pending before queuing
      for (const recipient of toResend) {
        await BulkAgentEmailJob.updateOne(
          { _id: jobId, 'recipients.email': recipient.email },
          { $set: { 'recipients.$.status': 'pending', 'recipients.$.errorMessage': null } }
        );

        // Queue for resending
        const agent = await Agent.findOne({ email: recipient.email });
        if (agent) {
          // Use a fixed 5s interval for resends to keep it safe but fast
          await addBulkAgentJob(
            `resend-${jobId}-${recipient.email}-${Date.now()}`,
            { 
              agentData: agent.toObject(), 
              emailJobId: jobId, 
              email: recipient.email, 
              name: recipient.name 
            },
            5000 
          );
        }
      }

      return ResponseHandler.success(res, `Resending ${toResend.length} failed email(s) queued.`);
    } catch (error) {
      logger.error('Resend failed emails error', { error: error.message });
      return ResponseHandler.serverError(res, 'Failed to resend emails', error);
    }
  }

  /**
   * Get unique countries, states, and cities of approved agents
   * GET /api/agents/locations/unique
   */
  static async getUniqueLocations(req, res) {
    try {
      const { country, state, city, source, status, onlyDeleted = 'false' } = req.query;
      const isTrashView = String(onlyDeleted).toLowerCase() === 'true';

      if (isTrashView && req.userRole !== 'SUPER_ADMIN') {
        return ResponseHandler.forbidden(res, 'Only super admin can access agent trash locations');
      }
      
      const baseQuery = { isDeleted: isTrashView ? true : { $ne: true } };
      if (!isTrashView && status) {
        baseQuery.approvalStatus = status;
      } else if (!isTrashView) {
        baseQuery.approvalStatus = 'approved';
      }
      if (source && mongoose.Types.ObjectId.isValid(source)) {
        baseQuery.source = source;
      }
      
      // Counsellor assignment filtering
      if (req.userRole === 'COUNSELLOR') {
        const counsellor = await Counsellor.findById(req.userId);
        if (counsellor) {
          const assignmentConditions = [];
          if (counsellor.assignedAgents?.length > 0) {
            assignmentConditions.push({ _id: { $in: counsellor.assignedAgents } });
          }
          if (counsellor.assignedCities?.length > 0) {
            counsellor.assignedCities.forEach(cityString => {
              const parts = cityString.split('|');
              if (parts.length === 3) {
                const [c, s, ct] = parts;
                const locCriteria = {};
                if (c && c !== '*') locCriteria.country = { $regex: new RegExp(`^${c}$`, 'i') };
                if (s && s !== '*') locCriteria.state = { $regex: new RegExp(`^${s}$`, 'i') };
                if (ct && ct !== '*') locCriteria.city = { $regex: new RegExp(`^${ct}$`, 'i') };
                if (Object.keys(locCriteria).length > 0) assignmentConditions.push(locCriteria);
              }
            });
          }
          if (assignmentConditions.length > 0) {
            baseQuery.$or = assignmentConditions;
          } else {
            baseQuery._id = null;
          }
        }
      }
      
      const stateQuery = { ...baseQuery };
      if (country) {
          stateQuery.country = country;
      }
      
      const cityQuery = { ...stateQuery };
      if (state) {
          cityQuery.state = state;
      }

      const [countries, states, cities, rawSources] = await Promise.all([
        Agent.distinct('country', baseQuery),
        Agent.distinct('state', stateQuery),
        Agent.distinct('city', { ...cityQuery, ...(city && { city }) }),
        Agent.distinct('source', baseQuery)
      ]);

      // Resolve sources (similar to bulk update logic)
      const sourceIds = [];
      const literalStrings = [];
      rawSources.forEach(val => {
        if (mongoose.Types.ObjectId.isValid(val)) {
          sourceIds.push(val);
        } else if (val) {
          literalStrings.push(val);
        }
      });

      const sourceDocs = await AgentSource.find({ _id: { $in: sourceIds } }).select('name').lean();
      const resolvedNames = sourceDocs.map(s => s.name);
      const allUniqueSources = [...new Set([...resolvedNames, ...literalStrings])].filter(Boolean).sort();

      return res.status(200).json({
        success: true,
        data: {
          countries: countries.filter(Boolean).sort(),
          states: states.filter(Boolean).sort(),
          cities: cities.filter(Boolean).sort(),
          sources: allUniqueSources
        }
      });
    } catch (error) {
      logger.error('Get unique locations error', { error: error.message });
      // Fallback if ResponseHandler isn't available or doesn't support this
      return res.status(500).json({ success: false, message: 'Failed to fetch unique locations' });
    }
  }

  /**
   * Get unique values for a field (Bulk Update Tool)
   * GET /api/agents/bulk/unique-values?field=<field>
   */
  static async getBulkUniqueValues(req, res) {
    try {
      const { field } = req.query;
      const validFields = ['country', 'state', 'city', 'source'];
      
      if (!field || !validFields.includes(field)) {
        return ResponseHandler.badRequest(res, 'Invalid or missing field');
      }

      // Ensure no caching for this administrative tool
      res.set('Cache-Control', 'no-store, no-cache, must-revalidate, private');

      if (field === 'source') {
        // Get all distinct values from Agent.source (could be IDs or strings)
        const distinctSources = await Agent.distinct('source');
        
        // Segregate ObjectIds from strings
        const sourceIds = [];
        const literalStrings = [];
        
        distinctSources.forEach(val => {
          if (mongoose.Types.ObjectId.isValid(val)) {
            sourceIds.push(val);
          } else if (val) {
            literalStrings.push(val);
          }
        });

        // Fetch names for the ObjectIds
        const sourceDocs = await AgentSource.find({ _id: { $in: sourceIds } }).select('name').lean();
        const resolvedNames = sourceDocs.map(s => s.name);
        
        // Combine names from IDs and the literal strings found in Agent.source
        const allUniqueSources = [...new Set([...resolvedNames, ...literalStrings])].filter(Boolean).sort();
        
        return ResponseHandler.success(res, 'Unique sources retrieved', allUniqueSources);
      }

      // Get every single unique value in the collection
      const values = await Agent.distinct(field);
      
      // Keep everything that isn't null/undefined, ensuring test records show up
      const filteredValues = values
        .map(v => typeof v === 'string' ? v.trim() : v)
        .filter(v => v !== null && v !== undefined)
        .sort((a, b) => String(a).localeCompare(String(b)));
      
      // Remove duplicates that might have been caused by extra spaces
      const uniqueValues = [...new Set(filteredValues)];
      
      return ResponseHandler.success(res, `Unique ${field} values retrieved`, uniqueValues);
    } catch (error) {
      logger.error('Get bulk unique values error', { error: error.message });
      return ResponseHandler.serverError(res, 'Failed to fetch unique values', error);
    }
  }

  /**
   * Get count of records that will be updated
   * GET /api/agents/bulk/update-count?field=<field>&values[]=<value>
   */
  static async getBulkUpdateCount(req, res) {
    try {
      const { field, values } = req.query;
      const validFields = ['country', 'state', 'city', 'source'];
      
      if (!field || !validFields.includes(field)) {
        return ResponseHandler.badRequest(res, 'Invalid or missing field');
      }

      const oldValues = Array.isArray(values) ? values : [values];
      if (!oldValues.length) {
        return ResponseHandler.success(res, 'Matching record count', { count: 0 });
      }

      let query = {};
      
      if (field === 'source') {
        // Resolve all possible IDs for these source names
        const matchingSources = await AgentSource.find({ 
          $or: [
            { name: { $in: oldValues } },
            { _id: { $in: oldValues.filter(v => mongoose.Types.ObjectId.isValid(v)) } }
          ]
        }).select('_id').lean();
        const sourceIds = matchingSources.map(s => s._id);
        
        query.source = { $in: sourceIds };
      } else {
        query[field] = { $in: oldValues };
      }

      const count = await Agent.countDocuments(query);
      return ResponseHandler.success(res, 'Matching record count', { count });
    } catch (error) {
      logger.error('Get bulk update count error', { error: error.message });
      return ResponseHandler.serverError(res, 'Failed to fetch record count', error);
    }
  }

  /**
   * Perform bulk field update
   * POST /api/agents/bulk/update-data
   */
  static async bulkUpdateAgentData(req, res) {
    try {
      const { field, oldValues, newValue } = req.body;
      const validFields = ['country', 'state', 'city', 'source'];
      
      if (!field || !validFields.includes(field)) {
        return ResponseHandler.badRequest(res, 'Invalid or missing field');
      }

      if (!Array.isArray(oldValues) || !oldValues.length) {
        return ResponseHandler.badRequest(res, 'Old values list is required');
      }

      if (!newValue || typeof newValue !== 'string') {
        return ResponseHandler.badRequest(res, 'New value string is required');
      }

      let status;
      if (field === 'source') {
        // 1. Resolve target source (create if not exists)
        const targetName = String(newValue || '').trim();
        let targetSource = await AgentSource.findOne({ name: new RegExp(`^${targetName}$`, 'i') });
        if (!targetSource) {
          targetSource = await AgentSource.create({ name: targetName });
        }

        // 2. Resolve all possible IDs for the old source values
        const oldSources = await AgentSource.find({ 
          $or: [
            { name: { $in: oldValues } },
            { _id: { $in: oldValues.filter(v => mongoose.Types.ObjectId.isValid(v)) } }
          ]
        }).select('_id').lean();
        const oldSourceIds = oldSources.map(s => s._id);

        // 3. Update using ONLY valid IDs to avoid CastError
        status = await Agent.updateMany(
          { source: { $in: oldSourceIds } },
          { $set: { source: targetSource._id } }
        );

        // 4. Cleanup old source records if they are now empty
        if (oldSourceIds.length > 0) {
          for (const oldId of oldSourceIds) {
            // Skip if the old ID is the same as the target ID (shouldn't happen with proper frontend filtering, but safe to check)
            if (oldId.toString() === targetSource._id.toString()) {
              continue;
            }
            
            const stillUsed = await Agent.countDocuments({ source: oldId });
            if (stillUsed === 0) {
              await AgentSource.findByIdAndDelete(oldId);
            }
          }
        }
      } else {
        status = await Agent.updateMany(
          { [field]: { $in: oldValues } },
          { $set: { [field]: newValue.trim() } }
        );
      }

      // Add audit log
      const auditData = {
        action: 'BULK_UPDATE_AGENT_DATA',
        entityType: 'Agent',
        description: `Bulk updated ${field} from [${oldValues.join(', ')}] to "${newValue}" for ${status.modifiedCount} agents.`,
        oldValues: { [field]: oldValues },
        newValues: { [field]: newValue }
      };
      
      // Populate actor data from authenticated user
      if (req.user) {
        AuditService._populateActorData(auditData, req.user);
      }
      
      await AuditService.log(auditData);

      return ResponseHandler.success(res, 'Bulk update successful', {
        modifiedCount: status.modifiedCount
      });
    } catch (error) {
      console.error('Bulk update agent data error details:', error);
      logger.error('Bulk update agent data error', { error: error.message, stack: error.stack });
      return ResponseHandler.serverError(res, 'Failed to perform bulk update', error);
    }
  }
  /**
   * Generate password reset token for an agent
   * POST /api/agents/:id/generate-reset-token
   */
  static async generateResetToken(req, res) {
    try {
      const { id } = req.params;
      const agent = await Agent.findById(id);

      if (!agent) {
        return ResponseHandler.notFound(res, 'Agent not found');
      }

      // Generate reset token
      const resetToken = crypto.randomBytes(32).toString('hex');
      const hashedResetToken = crypto.createHash('sha256').update(resetToken).digest('hex');

      // Set token and expiry (24 hours)
      agent.passwordResetToken = hashedResetToken;
      agent.passwordResetExpires = Date.now() + 24 * 60 * 60 * 1000;

      await agent.save();

      // Log audit
      await AuditService.logUpdate(
        req.user,
        'Agent',
        agent._id,
        { passwordResetToken: 'REDACTED' },
        { passwordResetToken: 'GENERATED' },
        req,
        `Admin generated a password reset token for agent ${agent.firstName} ${agent.lastName} (${agent.email})`
      );

      return ResponseHandler.success(res, 'Reset token generated successfully', { resetToken });
    } catch (error) {
      logger.error('Generate reset token error', { error: error.message });
      return ResponseHandler.serverError(res, 'Failed to generate reset token', error);
    }
  }
}

module.exports = AgentController;
