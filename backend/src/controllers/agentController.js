const { Agent, User, Student, Application, BulkAgentEmailJob } = require('../models');
const { moveFileToEntityFolder } = require('../services/storageService');
const ResponseHandler = require('../utils/responseHandler');
const AuditService = require('../services/auditService');
const emailService = require('../services/emailService');
const logger = require('../utils/logger');
const { AGENT_APPROVAL_STATUS } = require('../utils/constants');
const { generateAgentCode } = require('../utils/agentCodeGenerator');
const bcrypt = require('bcryptjs');
const crypto = require('crypto');

class AgentController {
  /**
   * Get all agents
   * GET /api/agents
   */
  static async getAllAgents(req, res) {
    try {
      const { page = 1, limit = 10, status, search } = req.query;
      const skip = (page - 1) * limit;

      const query = { approvalStatus: 'approved' };
      if (status) {
        query.approvalStatus = status;
      }

      if (search) {
        query.$or = [
          { uniqueId: { $regex: search, $options: 'i' } },
          { firstName: { $regex: search, $options: 'i' } },
          { lastName: { $regex: search, $options: 'i' } },
          { email: { $regex: search, $options: 'i' } },
          { companyName: { $regex: search, $options: 'i' } },
          { city: { $regex: search, $options: 'i' } },
        ];
      }

      const agents = await Agent.find(query)
        .select('-password')
        .limit(parseInt(limit))
        .skip(skip)
        .sort({ createdAt: -1 });

      const count = await Agent.countDocuments(query);

      // Add activity status based on applications in last 30 days
      const thirtyDaysAgo = new Date();
      thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

      const agentsWithActivity = await Promise.all(
        agents.map(async (agent) => {
          const appCount = await Application.countDocuments({
            recruitmentAgentId: agent._id,
            createdAt: { $gte: thirtyDaysAgo }
          });

          let activityStatus = 'Inactive';
          if (appCount >= 5) activityStatus = 'Active';
          else if (appCount >= 2) activityStatus = 'Moderate';

          return {
            ...agent.toObject(),
            activityStatus,
            applicationCount30Days: appCount
          };
        })
      );

      return ResponseHandler.paginated(res, 'Agents retrieved successfully', agentsWithActivity, {
        page: parseInt(page),
        limit: parseInt(limit),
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
      await AuditService.logUpdate(req.user, 'Agent', agent._id,
        { canLogin: !canLogin },
        { canLogin },
        req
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
        .populate('approvedBy', 'id name email');

      if (!agent) {
        return ResponseHandler.notFound(res, 'Agent not found');
      }

      return ResponseHandler.success(res, 'Agent retrieved successfully', { agent });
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
        firstName, lastName, email, phone, company_name, companyName
      } = req.body;

      const finalCompanyName = company_name || companyName;

      // 2. Check if email exists
      const existingAgent = await Agent.findOne({ email });
      if (existingAgent) {
        return ResponseHandler.badRequest(res, 'Email already exists');
      }

      // 3. Generate password setup token
      const setupToken = crypto.randomBytes(32).toString('hex');
      const hashedToken = crypto.createHash('sha256').update(setupToken).digest('hex');
      const setupTokenExpires = new Date(Date.now() + 24 * 60 * 60 * 1000); // 24 hours

      // 4. Generate unique uniqueId
      const uniqueId = await generateAgentCode();

      // 5. Create agent
      const agentData = {
        ...req.body,
        uniqueId,
        firstName,
        lastName,
        email,
        phone,
        companyName: finalCompanyName,
        password: crypto.randomBytes(16).toString('hex'), // Temporary password
        passwordSetupToken: hashedToken,
        passwordSetupExpires: setupTokenExpires,
        isPasswordSet: false,
        status: 'active',
        approvalStatus: 'approved',
        approvedAt: new Date(),
        approvedBy: req.userId
      };

      const agent = await Agent.create(agentData);

      // 6. Send Password Setup Email
      if (req.body.sendEmail !== false) {
        // Fire and forget email (with logging)
        emailService.sendPasswordSetupEmail(agent, setupToken)
          .catch(emailError => {
            logger.error('Failed to send password setup email (Background)', { error: emailError.message, agentId: agent._id });
          });
      }

      // 7. Log audit
      await AuditService.logCreate(req.user, 'Agent', agent._id, {
        agentName: `${firstName} ${lastName}`,
        email: agent.email,
        companyName: agent.companyName
      }, req);

      const message = req.body.sendEmail !== false
        ? 'Agent created successfully. Password setup link sent via email.'
        : 'Agent created successfully. No email was sent as requested.';

      return ResponseHandler.created(res, message, { agent });
    } catch (error) {
      if (error.code === 11000) {
        return ResponseHandler.badRequest(res, 'Email already exists');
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
        'firstName', 'lastName', 'email', 'phone', 'alternatePhone', 'designation',
        'experience', 'qualification', 'companyName', 'companyType',
        'registrationNumber', 'establishedYear', 'website', 'address',
        'city', 'state', 'pincode', 'country', 'specialization',
        'servicesOffered', 'currentStudents', 'teamSize', 'annualRevenue',
        'partnershipType', 'expectedStudents', 'marketingBudget',
        'whyPartner', 'references', 'additionalInfo', 'documents',
        'accessibleCountries', 'accessibleUniversities'
      ];

      // Map snake_case fields to camelCase
      const fieldMapping = {
        first_name: 'firstName',
        last_name: 'lastName',
        phone: 'phone',
        alternate_phone: 'alternatePhone',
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
        accessible_universities: 'accessibleUniversities'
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

      // Handle password update separately (admin only)
      if (req.body.newPassword && req.body.newPassword.trim()) {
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

      Object.assign(agent, updates);
      await agent.save();

      // Log audit
      await AuditService.logUpdate(req.user, 'Agent', agent._id, {}, updates, req);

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

      // Delete associated physical documents
      try {
        const fs = require('fs');
        const path = require('path');
        const UPLOADS_BASE = 'uploads/documents/agents';
        const uploadsDir = path.join(process.cwd(), UPLOADS_BASE);

        if (fs.existsSync(uploadsDir)) {
          const folders = fs.readdirSync(uploadsDir);
          folders.forEach(folder => {
            // Folder naming convention: name_id_date (e.g. ritik_saini_65c3fd..._2024-02-13)
            if (folder.includes(`_${agent._id.toString()}_`)) {
              const folderPath = path.join(uploadsDir, folder);
              fs.rmSync(folderPath, { recursive: true, force: true });
            }
          });
        }
      } catch (fileError) {
        logger.error('Failed to delete agent documents', { error: fileError.message, agentId: id });
        // Continue with agent deletion even if file deletion fails
      }

      await agent.deleteOne();

      // Log audit
      await AuditService.logDelete(req.user, 'Agent', id, {
        agentName: agent.name || `${agent.firstName} ${agent.lastName}`,
        email: agent.email
      }, req);

      return ResponseHandler.success(res, 'Agent deleted successfully');
    } catch (error) {
      logger.error('Delete agent error', { error: error.message });
      return ResponseHandler.serverError(res, 'Failed to delete agent', error);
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
      await AuditService.logApprove(req.user, 'Agent', agent._id, {
        agentName: `${agent.firstName} ${agent.lastName}`,
        approvalReason: notes,
      }, req);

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

      await AuditService.logReject(req.user, 'Agent', agent._id, {
        agentName: `${agent.firstName} ${agent.lastName}`,
        approvalReason: notes,
      }, req);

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

      await AuditService.logStatusChange(req.user, 'Agent', agent._id,
        agent.status === 'active' ? 'inactive' : 'active',
        agent.status,
        req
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

      const agents = await Agent.find({ approvalStatus: 'pending' })
        .select('-password')
        .limit(parseInt(limit))
        .skip(skip)
        .sort({ createdAt: -1 });

      const count = await Agent.countDocuments({ approvalStatus: 'pending' });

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
      await AuditService.logUpdate(req.user, 'Agent', agent._id, { action: 'upload_document', document: documentName }, {}, req);

      return ResponseHandler.success(res, 'Document uploaded successfully', {
        agent,
        documents: agent.documents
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

      // Check if document exists
      if (!agent.documents || !agent.documents.get(documentName)) {
        return ResponseHandler.notFound(res, 'Document not found');
      }

      const filePath = agent.documents.get(documentName);

      // Create a promise-based unlink to handle file deletion
      const fs = require('fs');
      const util = require('util');
      const unlink = util.promisify(fs.unlink);

      try {
        // Check if file exists before trying to delete
        if (fs.existsSync(filePath)) {
          await unlink(filePath);
        } else {
          console.warn(`File not found at path: ${filePath}, removing reference from DB anyway.`);
        }
      } catch (err) {
        console.error('Error deleting file properties:', err);
        // Continue to remove from DB even if file delete fails (or maybe it was already gone)
      }

      // Remove from map
      agent.documents.delete(documentName);
      agent.markModified('documents');

      await agent.save();

      // Log audit
      await AuditService.logUpdate(req.user, 'Agent', agent._id, { action: 'delete_document', document: documentName }, {}, req);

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
      await AuditService.logUpdate(req.user, 'Agent', agent._id, { action: 'bulk_upload_documents', count: Object.keys(uploadedDocs).length }, {}, req);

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
        'Andhra Pradesh', 'Arunachal Pradesh', 'Assam', 'Bihar', 'Chhattisgarh', 'Delhi', 'Goa', 'Gujarat', 
        'Haryana', 'Himachal Pradesh', 'Jharkhand', 'Karnataka', 'Kerala', 'Madhya Pradesh', 'Maharashtra', 
        'Manipur', 'Meghalaya', 'Mizoram', 'Nagaland', 'Odisha', 'Punjab', 'Rajasthan', 'Sikkim', 'Tamil Nadu', 
        'Telangana', 'Tripura', 'Uttar Pradesh', 'Uttarakhand', 'West Bengal'
      ];
      dropDownSheet.getColumn(1).values = states;

      // Import the country details directly or query the DB. Quering DB since it's seeded.
      const { CountryDetail } = require('../models');
      const allCountries = await CountryDetail.find({}).lean();
      
      const countryNames = allCountries.map(c => c.name).sort();
      const allPhoneCodes = [...new Set(allCountries.flatMap(c => c.phone))].sort((a,b) => a-b).map(code => `+${code}`);

      dropDownSheet.getColumn(2).values = countryNames;
      dropDownSheet.getColumn(3).values = allPhoneCodes;

      const headers = [
        'First Name *', 'Last Name *', 'Email Address *', 'Legal Company Name *', 
        'Country *', 'State *', 'City *', 'PIN Code *', 'Country Code *', 'Phone Number *',
        'Alternate Country Code', 'Alternate Phone Optional', 
        'Highest Qualification', 'Designation', 'Years of Experience', 
        'Company Type', 'Registration Number', 'Year Established', 'Company Website',
        'Office Address', 
        'Student Base', 'Team Size', 'Annual Revenue',
        'Partnership Type', 'Students Target/Year', 'Annual Marketing Budget', 'Any Additional Info', 'Why partner with us?', 'Professional References'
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

      const sampleRow = [
        'Harsh', 'Saini', 'harsh@gmail.com', 'Unibridgecrm', 
        'India', 'Uttar Pradesh', 'Saharanpur', 247231, '+91', '9999999999',
        '', '', 
        'MBA', 'CEO', '3-5 years',
        'Private Limited', 'ABCD1234', 2018, 'https://bimi.unibridgecrm.com',
        'xyz zyx',
        '51-100 students', '6-10 members', '10-25 Lakhs',
        'Authorized Representative', '10-25 students', 'Under 1 Lakh', 'test', 'csdc', 'dssd'
      ];

      worksheet.addRow(sampleRow);

      const countryCol = 5;
      const stateCol = 6;
      const countryCodeCol = 9;
      const altCountryCodeCol = 11;
      const experienceCol = 15;
      const companyTypeCol = 16;
      const studentBaseCol = 21;
      const teamSizeCol = 22;
      const annualRevenueCol = 23;
      const partnershipTypeCol = 24;
      const studentsTargetCol = 25;
      const marketingBudgetCol = 26;

      const cLen = Math.max(countryNames.length, 1);
      const pLen = Math.max(allPhoneCodes.length, 1);
      const sLen = Math.max(states.length, 1);

      for (let i = 2; i <= 500; i++) {
         // Country & Phone dropdowns
         worksheet.getCell(i, countryCol).dataValidation = { type: 'list', allowBlank: true, formulae: [`DropdownData!$B$1:$B$${cLen}`] };
         worksheet.getCell(i, countryCodeCol).dataValidation = { type: 'list', allowBlank: true, formulae: [`DropdownData!$C$1:$C$${pLen}`] };
         worksheet.getCell(i, altCountryCodeCol).dataValidation = { type: 'list', allowBlank: true, formulae: [`DropdownData!$C$1:$C$${pLen}`] };
         
         // State is dependent. We use a formula that returns the state list if India, or a single empty cell D1 otherwise.
         worksheet.getCell(i, stateCol).dataValidation = { 
           type: 'list', 
           allowBlank: true, 
           formulae: [`IF(E${i}="India", DropdownData!$A$1:$A$${sLen}, DropdownData!$D$1:$D$1)`],
           showErrorMessage: false,
           errorTitle: 'State not in list',
           error: 'For India, please use the dropdown. For other countries, you may type the state manually.'
         };

         worksheet.getCell(i, experienceCol).dataValidation = { type: 'list', allowBlank: true, formulae: ['"1-2 years,3-5 years,6-10 years,11-15 years,15+ years"'] };
         worksheet.getCell(i, companyTypeCol).dataValidation = { type: 'list', allowBlank: true, formulae: ['"Private Limited,Public Limited,Partnership,Proprietorship,LLP,NGO / Trust"'] };
         
         worksheet.getCell(i, studentBaseCol).dataValidation = { type: 'list', allowBlank: true, formulae: ['"1-50 students,51-100 students,101-250 students,251-500 students,500+ students"'] };
         worksheet.getCell(i, teamSizeCol).dataValidation = { type: 'list', allowBlank: true, formulae: ['"1-5 members,6-10 members,11-25 members,26-50 members,50+ members"'] };
         worksheet.getCell(i, annualRevenueCol).dataValidation = { type: 'list', allowBlank: true, formulae: ['"Under 10 Lakhs,10-25 Lakhs,25-50 Lakhs,50 Lakhs - 1 Crore,1-5 Crores,5+ Crores"'] };
         worksheet.getCell(i, partnershipTypeCol).dataValidation = { type: 'list', allowBlank: true, formulae: ['"Authorized Representative,Regional Partner,Referral Partner,Franchise Partner"'] };
         worksheet.getCell(i, studentsTargetCol).dataValidation = { type: 'list', allowBlank: true, formulae: ['"10-25 students,26-50 students,51-100 students,100+ students"'] };
         worksheet.getCell(i, marketingBudgetCol).dataValidation = { type: 'list', allowBlank: true, formulae: ['"Under 1 Lakh,1-5 Lakhs,5-10 Lakhs,10+ Lakhs"'] };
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
   * Bulk upload agents
   * POST /api/agents/bulk
   */
  static async bulkUploadAgents(req, res) {
    try {
      if (!req.file) {
        return ResponseHandler.badRequest(res, 'No file uploaded');
      }

      const requestedInterval = Number.parseInt(req.body?.intervalMinutes, 10);
      const intervalMinutes = Number.isFinite(requestedInterval) && requestedInterval > 0 ? requestedInterval : 2;
      const intervalMs = intervalMinutes * 60 * 1000;

      const xlsx = require('xlsx');
      const workbook = xlsx.readFile(req.file.path);
      const sheetName = workbook.SheetNames[0];
      const worksheet = workbook.Sheets[sheetName];
      const data = xlsx.utils.sheet_to_json(worksheet, { defval: '' });

      if (!data || data.length === 0) {
        return ResponseHandler.badRequest(res, 'Uploaded file is empty or invalid format');
      }

      let successCount = 0;
      let failureCount = 0;
      const errors = [];
      const createdAgentsForEmail = [];

      for (let i = 0; i < data.length; i++) {
        const row = data[i];
        const rowNum = i + 2; // +1 for 0-index, +1 for header
        
        try {
          const firstName = String(row['First Name *'] || row['First Name'] || row['firstName'] || '').trim();
          const lastName = String(row['Last Name *'] || row['Last Name'] || row['lastName'] || '').trim();
          const email = String(row['Email Address *'] || row['Email Address'] || row['Email'] || row['email'] || '').trim();
          const companyName = String(row['Legal Company Name *'] || row['Legal Company Name'] || row['Company Name'] || row['companyName'] || '').trim();
          const country = String(row['Country *'] || row['Country'] || row['country'] || '').trim();
          const state = String(row['State *'] || row['State'] || row['state'] || '').trim();
          const city = String(row['City *'] || row['City'] || row['city'] || '').trim();
          const pincode = String(row['PIN Code *'] || row['PIN Code'] || row['pincode'] || '').trim();
          const countryCode = String(row['Country Code *'] || row['Country Code'] || row['countryCode'] || '').trim();
          const phone = String(row['Phone Number *'] || row['Phone Number'] || row['Phone'] || row['phone'] || '').trim();

          if (!firstName || !lastName || !email || !companyName || !country || !state || !city || !pincode || !countryCode || !phone) {
            errors.push(`Row ${rowNum}: Missing required core fields (First Name, Last Name, Email, Legal Company Name, Country, State, City, PIN Code, Country Code, Phone Number).`);
            failureCount++;
            continue;
          }

          // Email validation
          const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
          if (!emailRegex.test(email)) {
            errors.push(`Row ${rowNum}: Invalid email format "${email}".`);
            failureCount++;
            continue;
          }

          const existingAgent = await Agent.findOne({ email: email.toLowerCase() });
          if (existingAgent) {
            errors.push(`Row ${rowNum}: Email ${email} already exists.`);
            failureCount++;
            continue;
          }

          const uniqueId = await generateAgentCode();
          const setupToken = crypto.randomBytes(32).toString('hex');
          const hashedToken = crypto.createHash('sha256').update(setupToken).digest('hex');
          const tokenExpires = new Date(Date.now() + 24 * 60 * 60 * 1000);

          const parseNum = (val, isFloat = false) => {
             if (val === '' || val === null || val === undefined) return undefined;
             const num = isFloat ? parseFloat(val) : parseInt(val, 10);
             return isNaN(num) ? undefined : num;
          };

          const agentData = {
            uniqueId,
            firstName,
            lastName,
            email: email.toLowerCase(),
            countryCode,
            phone,
            alternateCountryCode: String(row['Alternate Country Code'] || row['alternateCountryCode'] || '').trim(),
            alternatePhone: String(row['Alternate Phone Optional'] || row['Alternate Phone'] || row['alternatePhone'] || '').trim(),
            designation: String(row['Designation'] || row['designation'] || '').trim(),
            experience: String(row['Years of Experience'] || row['experience'] || '').trim(),
            qualification: String(row['Highest Qualification'] || row['qualification'] || '').trim(),
            
            companyName,
            companyType: String(row['Company Type'] || row['companyType'] || '').trim(),
            registrationNumber: String(row['Registration Number'] || row['registrationNumber'] || '').trim(),
            establishedYear: parseNum(row['Year Established'] || row['establishedYear']),
            website: String(row['Company Website'] || row['website'] || '').trim(),
            address: String(row['Office Address'] || row['address'] || '').trim(),
            city,
            state,
            pincode,
            country,
            
            currentStudents: String(row['Student Base'] || row['currentStudents'] || '').trim(),
            teamSize: String(row['Team Size'] || row['teamSize'] || '').trim(),
            annualRevenue: String(row['Annual Revenue'] || row['annualRevenue'] || '').trim(),
            
            partnershipType: String(row['Partnership Type'] || row['partnershipType'] || '').trim(),
            expectedStudents: String(row['Students Target/Year'] || row['expectedStudents'] || '').trim(),
            marketingBudget: String(row['Annual Marketing Budget'] || row['marketingBudget'] || '').trim(),
            whyPartner: String(row['Why partner with us?'] || row['whyPartner'] || '').trim(),
            references: String(row['Professional References'] || row['references'] || '').trim(),
            additionalInfo: String(row['Any Additional Info'] || row['additionalInfo'] || '').trim(),
            
            canLogin: true,
            status: 'active',
            approvalStatus: 'approved',
            approvedAt: new Date(),
            approvedBy: req.user.id,
            isPasswordSet: false,
            password: crypto.randomBytes(16).toString('hex'),
            passwordSetupToken: hashedToken,
            passwordSetupExpires: tokenExpires,
          };

          const newAgent = await Agent.create(agentData);
          createdAgentsForEmail.push({ agent: newAgent, email: newAgent.email });

          successCount++;
        } catch (err) {
            logger.error(`Row ${rowNum} save error: `, err.message);
            errors.push(`Row ${rowNum}: Error saving agent - ${err.message}`);
            failureCount++;
        }
      }

      let emailJob = null;
      if (createdAgentsForEmail.length > 0) {
        // Clear previous bulk email history as requested
        await BulkAgentEmailJob.deleteMany({});

        emailJob = await BulkAgentEmailJob.create({
          createdBy: req.user.id,
          totalEmails: createdAgentsForEmail.length,
          sentCount: 0,
          failedCount: 0,
          pendingCount: createdAgentsForEmail.length,
          intervalMinutes,
          status: 'processing',
          startedAt: new Date(),
          // Populate per-agent recipient records
          recipients: createdAgentsForEmail.map(({ agent }) => ({
            email: agent.email,
            name: `${agent.firstName || ''} ${agent.lastName || ''}`.trim() || agent.email,
            status: 'pending',
            errorMessage: null,
            processedAt: null,
          })),
        });

        createdAgentsForEmail.forEach(({ agent, email }, index) => {
          const delayMs = index * intervalMs;
          setTimeout(async () => {
            try {
              // Timeout safeguard: interval + 2 minutes (safe zone)
              const safeZoneMinutes = intervalMinutes + 2;
              const timeoutMs = safeZoneMinutes * 60 * 1000;
              
              const timeoutPromise = new Promise((_, reject) => 
                setTimeout(() => reject(new Error(`Email send timed out (${safeZoneMinutes} min safe zone reached)`)), timeoutMs)
              );

              await Promise.race([
                emailService.sendBulkPartnerInvitationEmail(agent),
                timeoutPromise
              ]);

              const updatedJob = await BulkAgentEmailJob.findByIdAndUpdate(
                emailJob._id,
                {
                  $inc: { sentCount: 1, pendingCount: -1 },
                  $set: {
                    lastProcessedAt: new Date(),
                    'recipients.$[elem].status': 'sent',
                    'recipients.$[elem].processedAt': new Date(),
                  },
                },
                {
                  new: true,
                  select: 'pendingCount sentCount failedCount status',
                  arrayFilters: [{ 'elem.email': email }],
                }
              );

              await AgentController.finalizeBulkEmailJobIfDone(emailJob._id, updatedJob);
            } catch (err) {
              logger.error(`Bulk upload invitation email failed for ${email}`, { error: err.message });

              const updatedJob = await BulkAgentEmailJob.findByIdAndUpdate(
                emailJob._id,
                {
                  $inc: { failedCount: 1, pendingCount: -1 },
                  $set: {
                    lastProcessedAt: new Date(),
                    'recipients.$[elem].status': 'failed',
                    'recipients.$[elem].errorMessage': err.message || 'Unknown email error',
                    'recipients.$[elem].processedAt': new Date(),
                  },
                  $push: {
                    failures: {
                      email,
                      error: err.message || 'Unknown email error',
                      at: new Date(),
                    },
                  },
                },
                {
                  new: true,
                  select: 'pendingCount sentCount failedCount status',
                  arrayFilters: [{ 'elem.email': email }],
                }
              );

              await AgentController.finalizeBulkEmailJobIfDone(emailJob._id, updatedJob);
            }
          }, delayMs);
        });
      }

      await AuditService.logCreate(req.user, 'Agent(Bulk)', null, {
        successCount,
        failureCount,
        intervalMinutes
      }, req);

      return ResponseHandler.success(res, `Bulk upload processing complete. Successful: ${successCount}, Failed: ${failureCount}. Emails scheduled every ${intervalMinutes} minute(s).`, {
        successCount,
        failureCount,
        intervalMinutes,
        emailJobId: emailJob?._id || null,
        emailProgress: emailJob
          ? {
              totalEmails: emailJob.totalEmails,
              sentCount: emailJob.sentCount,
              failedCount: emailJob.failedCount,
              pendingCount: emailJob.pendingCount,
              status: emailJob.status,
            }
          : null,
        errors
      });

    } catch (error) {
      logger.error('Bulk upload agents error', { error: error.message });
      return ResponseHandler.serverError(res, 'Failed to process bulk upload', error);
    } finally {
      // Clean up the uploaded temporary file
      if (req.file && req.file.path) {
        const fs = require('fs');
        if (fs.existsSync(req.file.path)) {
          fs.unlinkSync(req.file.path);
        }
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
      const processed = (job.sentCount || 0) + (job.failedCount || 0);
      const progressPercent = total === 0 ? 100 : Math.min(100, Math.round((processed / total) * 100));

      return ResponseHandler.success(res, 'Bulk email progress fetched successfully', {
        ...job,
        progressPercent,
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
        const processed = (job.sentCount || 0) + (job.failedCount || 0);
        const progressPercent = job.totalEmails === 0
          ? 100
          : Math.min(100, Math.round((processed / job.totalEmails) * 100));
        return { ...job, progressPercent };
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
   * Resend failed emails for a bulk job
   * POST /api/agents/bulk/jobs/:jobId/resend
   */
  static async resendFailedEmails(req, res) {
    try {
      const { jobId } = req.params;
      const { email } = req.body; // Optional: resend specifically for this email

      const job = await BulkAgentEmailJob.findById(jobId);
      if (!job) {
        return ResponseHandler.notFound(res, 'Bulk email job not found');
      }

      // Filter recipients to resend
      let toResend = job.recipients.filter(r => r.status === 'failed');
      if (email) {
        toResend = toResend.filter(r => r.email === email);
      }

      if (toResend.length === 0) {
        return ResponseHandler.badRequest(res, 'No failed emails found to resend');
      }

      // Update job status to processing if it was completed
      if (job.status !== 'processing') {
        job.status = 'processing';
        await job.save();
      }

      // Process resends
      // We'll use a small interval (e.g., 5 seconds) to avoid rate limiting but keep it faster than bulk
      const intervalMs = 5000; 

      toResend.forEach((recipient, index) => {
        const delayMs = index * intervalMs;
        setTimeout(async () => {
          try {
            // Find the agent in DB to get full details
            const agent = await Agent.findOne({ email: recipient.email });
            if (!agent) throw new Error('Agent not found in database');

            // Timeout safeguard for resend: 2 minutes safe zone
            const safeZoneMinutes = 2;
            const timeoutMs = safeZoneMinutes * 60 * 1000;
            
            const timeoutPromise = new Promise((_, reject) => 
              setTimeout(() => reject(new Error(`Resend timed out (${safeZoneMinutes} min safe zone reached)`)), timeoutMs)
            );

            await Promise.race([
              emailService.sendBulkPartnerInvitationEmail(agent),
              timeoutPromise
            ]);

            // Update recipient status to sent
            await BulkAgentEmailJob.updateOne(
              { _id: jobId, 'recipients.email': recipient.email },
              {
                $set: {
                  'recipients.$.status': 'sent',
                  'recipients.$.errorMessage': null,
                  'recipients.$.processedAt': new Date(),
                  lastProcessedAt: new Date(),
                },
                $inc: { sentCount: 1, failedCount: -1 }
              }
            );
          } catch (err) {
            logger.error(`Resend failed for ${recipient.email}: ${err.message}`);
            // Update recipient error message
            await BulkAgentEmailJob.updateOne(
              { _id: jobId, 'recipients.email': recipient.email },
              {
                $set: {
                  'recipients.$.errorMessage': err.message,
                  'recipients.$.processedAt': new Date(),
                  lastProcessedAt: new Date(),
                }
              }
            );
          } finally {
            // Check if job is finished
            const updatedJob = await BulkAgentEmailJob.findById(jobId).select('pendingCount sentCount failedCount status totalEmails');
            const processed = (updatedJob.sentCount || 0) + (updatedJob.failedCount || 0);
            if (processed === updatedJob.totalEmails) {
                await AgentController.finalizeBulkEmailJobIfDone(jobId, updatedJob);
            }
          }
        }, delayMs);
      });

      return ResponseHandler.success(res, `Resending ${toResend.length} failed email(s) initiated.`);
    } catch (error) {
      logger.error('Resend failed emails error', { error: error.message });
      return ResponseHandler.serverError(res, 'Failed to resend emails', error);
    }
  }

  static async finalizeBulkEmailJobIfDone(jobId, updatedJobSnapshot = null) {
    const jobSnapshot = updatedJobSnapshot || await BulkAgentEmailJob.findById(jobId).select('pendingCount sentCount failedCount status');
    if (!jobSnapshot || jobSnapshot.pendingCount > 0) {
      return;
    }

    let finalStatus = 'completed';
    if (jobSnapshot.failedCount > 0 && jobSnapshot.sentCount > 0) {
      finalStatus = 'completed_with_failures';
    } else if (jobSnapshot.failedCount > 0 && jobSnapshot.sentCount === 0) {
      finalStatus = 'failed';
    }

    if (jobSnapshot.status === finalStatus) {
      return;
    }

    await BulkAgentEmailJob.findByIdAndUpdate(jobId, {
      status: finalStatus,
      completedAt: new Date(),
      lastProcessedAt: new Date(),
    });
  }
}

module.exports = AgentController;
