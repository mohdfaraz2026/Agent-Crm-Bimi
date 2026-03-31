const { Counsellor, User, Student, Application } = require('../models');
const { moveFileToEntityFolder } = require('../services/storageService');
const ResponseHandler = require('../utils/responseHandler');
const AuditService = require('../services/auditService');
const emailService = require('../services/emailService');
const logger = require('../utils/logger');
const { AGENT_APPROVAL_STATUS } = require('../utils/constants');
const { generateCounsellorCode } = require('../utils/counsellorCodeGenerator');
const bcrypt = require('bcryptjs');
const crypto = require('crypto');

const COUNSELLOR_PROFILE_ALLOWED_FIELDS = [
  'fullName',
  'firstName',
  'lastName',
  'email',
  'phone',
  'countryCode',
  'designation',
  'companyName'
];

class CounsellorController {
  /**
   * Get all counsellors
   * GET /api/counsellors
   */
  static async getAllCounsellors(req, res) {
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
          { fullName: { $regex: search, $options: 'i' } },
          { firstName: { $regex: search, $options: 'i' } },
          { lastName: { $regex: search, $options: 'i' } },
          { email: { $regex: search, $options: 'i' } },
          { companyName: { $regex: search, $options: 'i' } }
        ];
      }

      const counsellors = await Counsellor.find(query)
        .select('-password')
        .limit(parseInt(limit))
        .skip(skip)
        .sort({ createdAt: -1 });

      const count = await Counsellor.countDocuments(query);

      // Add activity status based on applications in last 30 days
      const thirtyDaysAgo = new Date();
      thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

      const counsellorsWithActivity = await Promise.all(
        counsellors.map(async (counsellor) => {
          const appCount = await Application.countDocuments({
            recruitmentCounsellorId: counsellor._id,
            createdAt: { $gte: thirtyDaysAgo }
          });

          let activityStatus = 'Inactive';
          if (appCount >= 5) activityStatus = 'Active';
          else if (appCount >= 2) activityStatus = 'Moderate';

          return {
            ...counsellor.toObject(),
            activityStatus,
            applicationCount30Days: appCount
          };
        })
      );

      return ResponseHandler.paginated(res, 'Counsellors retrieved successfully', counsellorsWithActivity, {
        page: parseInt(page),
        limit: parseInt(limit),
        totalItems: count,
      });
    } catch (error) {
      logger.error('Get counsellors error', { error: error.message });
      return ResponseHandler.serverError(res, 'Failed to get counsellors', error);
    }
  }

  /**
   * Toggle counsellor login permission
   * PATCH /api/counsellors/:id/toggle-permission
   */
  static async toggleLoginPermission(req, res) {
    try {
      const { id } = req.params;
      const { canLogin } = req.body;

      if (typeof canLogin !== 'boolean') {
        return ResponseHandler.badRequest(res, 'canLogin must be a boolean');
      }

      const counsellor = await Counsellor.findByIdAndUpdate(
        id,
        { canLogin },
        { new: true }
      ).select('-password');

      if (!counsellor) {
        return ResponseHandler.notFound(res, 'Counsellor not found');
      }

      // Log audit
      await AuditService.logUpdate(
        req.user,
        'Counsellor',
        counsellor._id,
        { canLogin: !canLogin },
        { canLogin },
        req,
        `Login permission ${canLogin ? 'enabled' : 'disabled'} for counsellor ${counsellor.firstName} ${counsellor.lastName} (${counsellor.uniqueId}) by ${req.user.name || req.user.email}`
      );

      return ResponseHandler.success(res, `Login permission ${canLogin ? 'enabled' : 'disabled'} for ${counsellor.firstName}`, counsellor);
    } catch (error) {
      console.error('Toggle permission error:', error);
      logger.error('Toggle permission error', { error: error.message });
      return ResponseHandler.serverError(res, 'Failed to toggle permission', error);
    }
  }

  /**
   * Get counsellor by ID
   * GET /api/counsellors/:id
   */
  static async getCounsellorById(req, res) {
    try {
      const { id } = req.params;

      const counsellor = await Counsellor.findById(id)
        .select('-password')
        .populate('approvedBy', 'id name email');

      if (!counsellor) {
        return ResponseHandler.notFound(res, 'Counsellor not found');
      }

      return ResponseHandler.success(res, 'Counsellor retrieved successfully', { counsellor });
    } catch (error) {
      logger.error('Get counsellor error', { error: error.message });
      return ResponseHandler.serverError(res, 'Failed to get counsellor', error);
    }
  }

  /**
   * Create counsellor (Registration)
   * POST /api/counsellors
   */
  static async createCounsellor(req, res) {
    try {
      const {
        fullName, firstName, lastName, email, phone, countryCode, designation, company_name, companyName, password: providedPassword
      } = req.body;

      const finalCompanyName = company_name || companyName;
      const trimmedPassword = String(providedPassword || '').trim();
      const normalizedFullName = String(fullName || '').trim();
      const normalizedFirstName = String(firstName || '').trim();
      const normalizedLastName = String(lastName || '').trim();

      const splitNameParts = normalizedFullName.split(/\s+/).filter(Boolean);
      const derivedFirstName = normalizedFirstName || splitNameParts[0] || '';
      const derivedLastName = normalizedLastName || splitNameParts.slice(1).join(' ') || '';
      const finalFullName = normalizedFullName || `${derivedFirstName} ${derivedLastName}`.trim();

      // 2. Check if email exists
      const existingCounsellor = await Counsellor.findOne({ email });
      if (existingCounsellor) {
        return ResponseHandler.badRequest(res, 'Email already exists');
      }

      // 3. Generate password setup token (only if password not provided)
      const setupToken = trimmedPassword ? null : crypto.randomBytes(32).toString('hex');
      const hashedToken = setupToken
        ? crypto.createHash('sha256').update(setupToken).digest('hex')
        : null;
      const setupTokenExpires = setupToken
        ? new Date(Date.now() + 24 * 60 * 60 * 1000)
        : null;

      // 4. Generate unique uniqueId
      const uniqueId = await generateCounsellorCode();

      // 5. Create counsellor
      const counsellorData = {
        uniqueId,
        fullName: finalFullName,
        firstName: derivedFirstName,
        lastName: derivedLastName,
        email,
        phone,
        countryCode: countryCode || '+91',
        designation: designation || '',
        companyName: finalCompanyName,
        password: trimmedPassword || crypto.randomBytes(16).toString('hex'),
        passwordSetupToken: hashedToken,
        passwordSetupExpires: setupTokenExpires,
        isPasswordSet: Boolean(trimmedPassword),
        status: 'active',
        approvalStatus: 'approved',
        approvedAt: new Date(),
        approvedBy: req.userId
      };

      const counsellor = await Counsellor.create(counsellorData);

      // 6. Send Password Setup Email only when password is not provided
      if (setupToken) {
        emailService.sendPasswordSetupEmail(counsellor, setupToken)
          .catch(emailError => {
            logger.error('Failed to send password setup email (Background)', { error: emailError.message, counsellorId: counsellor._id });
          });
      }

      // 7. Log audit
      await AuditService.logCreate(
        req.user,
        'Counsellor',
        counsellor._id,
        {
          counsellorName: counsellor.fullName,
          email: counsellor.email,
          companyName: counsellor.companyName,
          uniqueId: counsellor.uniqueId
        },
        req,
        `Counsellor ${counsellor.fullName} (${counsellor.uniqueId}) registered and approved by ${req.user.name || req.user.email}`
      );

      const message = setupToken
        ? 'Counsellor created successfully. Password setup link sent via email.'
        : 'Counsellor created successfully.';
      return ResponseHandler.created(res, message, { counsellor });
    } catch (error) {
      if (error.code === 11000) {
        return ResponseHandler.badRequest(res, 'Email already exists');
      }
      logger.error('Create counsellor error', { error: error.message });
      return ResponseHandler.serverError(res, 'Failed to register counsellor', error);
    }
  }

  /**
   * Update counsellor
   * PUT /api/counsellors/:id
   */
  static async updateCounsellor(req, res) {
    try {
      const { id } = req.params;

      const counsellor = await Counsellor.findById(id);
      if (!counsellor) {
        return ResponseHandler.notFound(res, 'Counsellor not found');
      }

      // Strict profile fields only
      const allowedFields = COUNSELLOR_PROFILE_ALLOWED_FIELDS;

      // Map snake_case fields to camelCase
      const fieldMapping = {
        first_name: 'firstName',
        firstName: 'firstName',
        last_name: 'lastName',
        lastName: 'lastName',
        email: 'email',
        phone: 'phone',
        designation: 'designation',
        company_name: 'companyName',
        companyName: 'companyName'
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
        counsellor.password = req.body.newPassword;
        counsellor.isPasswordSet = true;
      }

      Object.assign(counsellor, updates);
      await counsellor.save();

      // Log audit
      await AuditService.logUpdate(
        req.user,
        'Counsellor',
        counsellor._id,
        {},
        updates,
        req,
        `Counsellor ${counsellor.fullName} (${counsellor.uniqueId}) profile updated by ${req.user.name || req.user.email}`
      );

      return ResponseHandler.success(res, 'Counsellor updated successfully', { counsellor });
    } catch (error) {
      if (error.code === 11000) {
        return ResponseHandler.badRequest(res, 'Duplicate field value');
      }
      logger.error('Update counsellor error', { error: error.message });
      return ResponseHandler.serverError(res, 'Failed to update counsellor', error);
    }
  }

  /**
   * Delete counsellor
   * DELETE /api/counsellors/:id
   */
  static async deleteCounsellor(req, res) {
    try {
      const { id } = req.params;

      const counsellor = await Counsellor.findById(id);
      if (!counsellor) {
        return ResponseHandler.notFound(res, 'Counsellor not found');
      }

      // Delete associated physical documents
      try {
        const fs = require('fs');
        const path = require('path');
        const UPLOADS_BASE = 'uploads/documents/counsellors';
        const uploadsDir = path.join(process.cwd(), UPLOADS_BASE);

        if (fs.existsSync(uploadsDir)) {
          const folders = fs.readdirSync(uploadsDir);
          folders.forEach(folder => {
            // Folder naming convention: name_id_date (e.g. ritik_saini_65c3fd..._2024-02-13)
            if (folder.includes(`_${counsellor._id.toString()}_`)) {
              const folderPath = path.join(uploadsDir, folder);
              fs.rmSync(folderPath, { recursive: true, force: true });
            }
          });
        }
      } catch (fileError) {
        logger.error('Failed to delete counsellor documents', { error: fileError.message, counsellorId: id });
        // Continue with counsellor deletion even if file deletion fails
      }

      await counsellor.deleteOne();

      // Log audit
      await AuditService.logDelete(
        req.user,
        'Counsellor',
        id,
        {
          counsellorName: counsellor.name || `${counsellor.firstName} ${counsellor.lastName}`,
          email: counsellor.email,
          uniqueId: counsellor.uniqueId
        },
        req,
        `Counsellor ${counsellor.firstName} ${counsellor.lastName} (${counsellor.uniqueId}) deleted by ${req.user.name || req.user.email}`
      );

      return ResponseHandler.success(res, 'Counsellor deleted successfully');
    } catch (error) {
      logger.error('Delete counsellor error', { error: error.message });
      return ResponseHandler.serverError(res, 'Failed to delete counsellor', error);
    }
  }

  /**
   * Approve counsellor
   * PUT /api/counsellors/:id/approve
   */
  static async approveCounsellor(req, res) {
    try {
      const { id } = req.params;
      const { notes } = req.body;

      const counsellor = await Counsellor.findById(id);
      if (!counsellor) {
        return ResponseHandler.notFound(res, 'Counsellor not found');
      }

      if (counsellor.approvalStatus === 'approved') {
        return ResponseHandler.badRequest(res, 'Counsellor is already approved');
      }

      // 1. Generate unique uniqueId if not already assigned
      if (!counsellor.uniqueId) {
        counsellor.uniqueId = await generateCounsellorCode();
      }

      // 2. Generate secure password setup token (expires in 24 hours)
      const setupToken = crypto.randomBytes(32).toString('hex');
      const hashedToken = crypto.createHash('sha256').update(setupToken).digest('hex');
      const tokenExpires = new Date(Date.now() + 24 * 60 * 60 * 1000); // 24 hours

      // 3. Update counsellor status (instant approval)
      counsellor.approvalStatus = 'approved';
      counsellor.status = 'active';
      counsellor.approvedAt = new Date();
      counsellor.approvedBy = req.user.id;
      counsellor.approvalReason = notes;
      counsellor.passwordSetupToken = hashedToken;
      counsellor.passwordSetupExpires = tokenExpires;
      counsellor.isPasswordSet = false; // Ensure they must set it

      await counsellor.save();

      // 3. Log audit
      await AuditService.logApprove(
        req.user,
        'Counsellor',
        counsellor._id,
        {
          counsellorName: `${counsellor.firstName} ${counsellor.lastName}`,
          approvalReason: notes,
        },
        req,
        `Counsellor ${counsellor.firstName} ${counsellor.lastName} (${counsellor.uniqueId}) approved by ${req.user.name || req.user.email}. Reason: ${notes || 'N/A'}`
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
            await emailService.sendPasswordSetupEmail(counsellor, setupToken);
            logger.info('Password setup email sent successfully (Background)', {
              counsellorId: counsellor._id,
              email: counsellor.email,
              attempt
            });
            emailSent = true;
          } catch (emailError) {
            logger.error(`Failed to send password setup email (Background) - Attempt ${attempt}/${maxRetries}`, {
              counsellorId: counsellor._id,
              email: counsellor.email,
              error: emailError.message
            });

            // If not the last attempt, wait before retrying (exponential backoff)
            if (attempt < maxRetries) {
              const waitTime = Math.pow(2, attempt) * 1000; // 2s, 4s, 8s
              logger.info(`Retrying email send in ${waitTime}ms...`, { counsellorId: counsellor._id });
              await new Promise(resolve => setTimeout(resolve, waitTime));
            } else {
              logger.error('All email send attempts failed. Manual intervention required.', {
                counsellorId: counsellor._id,
                email: counsellor.email
              });
            }
          }
        }
      });

      // 5. Return success immediately (don't wait for email)
      return ResponseHandler.success(res, 'Counsellor approved successfully. Password setup email will be sent shortly.', { counsellor });
    } catch (error) {
      logger.error('Approve counsellor error', { error: error.message, stack: error.stack });
      return ResponseHandler.serverError(res, `Failed to approve counsellor: ${error.message}`, error);
    }
  }

  /**
   * Reject (Decline) counsellor
   * PUT /api/counsellors/:id/reject
   */
  static async rejectCounsellor(req, res) {
    try {
      const { id } = req.params;
      const { notes } = req.body;

      const counsellor = await Counsellor.findById(id);
      if (!counsellor) {
        return ResponseHandler.notFound(res, 'Counsellor not found');
      }

      counsellor.approvalStatus = 'declined'; // Consistent with 'pending', 'approved', 'declined'
      counsellor.approvedBy = req.user.id;
      counsellor.declinedAt = new Date();
      counsellor.approvalReason = notes;
      counsellor.status = 'inactive';

      await counsellor.save();

      // Send rejection/decline email
      try {
        await emailService.sendCounsellorRejectionEmail(counsellor, notes);
      } catch (emailError) {
        logger.error('Email notification failed', { error: emailError.message });
      }

      await AuditService.logReject(
        req.user,
        'Counsellor',
        counsellor._id,
        {
          counsellorName: `${counsellor.firstName} ${counsellor.lastName}`,
          approvalReason: notes,
        },
        req,
        `Counsellor ${counsellor.email} application declined by ${req.user.name || req.user.email}. Reason: ${notes || 'N/A'}`
      );

      return ResponseHandler.success(res, 'Counsellor application declined', { counsellor });
    } catch (error) {
      logger.error('Reject counsellor error', { error: error.message });
      return ResponseHandler.serverError(res, 'Failed to decline counsellor', error);
    }
  }

  /**
   * Toggle counsellor status
   * PUT /api/counsellors/:id/toggle-status
   */
  static async toggleStatus(req, res) {
    try {
      const { id } = req.params;

      const counsellor = await Counsellor.findById(id);
      if (!counsellor) {
        return ResponseHandler.notFound(res, 'Counsellor not found');
      }

      counsellor.status = counsellor.status === 'active' ? 'inactive' : 'active';
      await counsellor.save();

      await AuditService.logStatusChange(
        req.user,
        'Counsellor',
        counsellor._id,
        counsellor.status === 'active' ? 'inactive' : 'active',
        counsellor.status,
        req,
        `Counsellor ${counsellor.firstName} ${counsellor.lastName} (${counsellor.uniqueId}) status toggled to ${counsellor.status} by ${req.user.name || req.user.email}`
      );

      return ResponseHandler.success(res, 'Counsellor status updated successfully', { counsellor });
    } catch (error) {
      logger.error('Toggle status error', { error: error.message });
      return ResponseHandler.serverError(res, 'Failed to update status', error);
    }
  }

  /**
   * Get counsellor dashboard statistics
   * GET /api/counsellors/dashboard/stats
   */
  static async getDashboardStats(req, res) {
    try {
      const counsellorId = req.userRole === 'COUNSELLOR_STAFF' ? req.user.counsellor_id : req.userId;

      // Get student IDs for this counsellor once
      const studentIds = await Student.find({ counsellorId }).distinct('_id');

      // 1. Get totals and recent items
      const [totalStudents, totalApplications, recentStudents, recentApplications] = await Promise.all([
        Student.countDocuments({ counsellorId }),
        Application.countDocuments({ studentId: { $in: studentIds } }),
        Student.find({ counsellorId }).sort({ createdAt: -1 }).limit(5).select('firstName lastName email studentId status createdAt'),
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
      // For now, using the counsellor's stats field or a placeholder
      const counsellor = await Counsellor.findById(counsellorId).select('stats');

      const dashboardData = {
        stats: {
          totalStudents,
          totalApplications,
          totalEarnings: counsellor.stats?.lifetimeEarnings || 0,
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
      logger.error('Get Counsellor Dashboard Stats Error', { error: error.message });
      return ResponseHandler.serverError(res, 'Failed to fetch dashboard statistics', error);
    }
  }

  /**
   * Get counsellor statistics
   * GET /api/counsellors/:id/stats
   */
  static async getCounsellorStats(req, res) {
    try {
      const { id } = req.params;

      const counsellor = await Counsellor.findById(id).select('stats');
      if (!counsellor) {
        return ResponseHandler.notFound(res, 'Counsellor not found');
      }

      return ResponseHandler.success(res, 'Counsellor statistics retrieved', { stats: counsellor.stats });
    } catch (error) {
      logger.error('Get counsellor stats error', { error: error.message });
      return ResponseHandler.serverError(res, 'Failed to get statistics', error);
    }
  }

  /**
   * Get pending counsellors
   * GET /api/counsellors/pending
   */
  static async getPendingCounsellors(req, res) {
    try {
      const { page = 1, limit = 10 } = req.query;
      const skip = (page - 1) * limit;

      const counsellors = await Counsellor.find({ approvalStatus: 'pending' })
        .select('-password')
        .limit(parseInt(limit))
        .skip(skip)
        .sort({ createdAt: -1 });

      const count = await Counsellor.countDocuments({ approvalStatus: 'pending' });

      return ResponseHandler.paginated(res, 'Pending counsellors retrieved successfully', counsellors, {
        page: parseInt(page),
        limit: parseInt(limit),
        totalItems: count,
      });
    } catch (error) {
      logger.error('Get pending counsellors error', { error: error.message });
      return ResponseHandler.serverError(res, 'Failed to get pending counsellors', error);
    }
  }

  /**
   * Update bank details
   * PUT /api/counsellors/:id/bank-details
   */
  static async updateBankDetails(req, res) {
    try {
      const { id } = req.params;
      const { bank_name, account_number, account_holder_name, ifsc_code, branch } = req.body;

      const counsellor = await Counsellor.findById(id);
      if (!counsellor) {
        return ResponseHandler.notFound(res, 'Counsellor not found');
      }

      // Store bank details in documents field
      counsellor.documents = counsellor.documents || {};
      counsellor.documents.bank_details = {
        bankName: bank_name,
        accountNumber: account_number,
        accountHolderName: account_holder_name,
        ifscCode: ifsc_code,
        branch: branch,
      };

      await counsellor.save();

      // Log audit
      await AuditService.logUpdate(
        req.user,
        'Counsellor',
        counsellor._id,
        {},
        { bankDetails: counsellor.documents.bank_details },
        req,
        `Bank details updated for counsellor ${counsellor.firstName} ${counsellor.lastName} (${counsellor.uniqueId}) by ${req.user.name || req.user.email}`
      );

      return ResponseHandler.success(res, 'Bank details updated successfully', { counsellor });
    } catch (error) {
      logger.error('Update bank details error', { error: error.message });
      return ResponseHandler.serverError(res, 'Failed to update bank details', error);
    }
  }
  /**
   * Upload counsellor document
   * POST /api/counsellors/:id/documents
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
      const cleanupTemp = () => {
        if (file && fs.existsSync(file.path)) {
          fs.unlinkSync(file.path);
        }
      };

      if (!documentName) {
        cleanupTemp();
        return ResponseHandler.badRequest(res, 'Document name is required');
      }

      const counsellor = await Counsellor.findById(id);
      if (!counsellor) {
        cleanupTemp();
        return ResponseHandler.notFound(res, 'Counsellor not found');
      }

      // Use storage service to move file
      const relativePath = moveFileToEntityFolder(file, counsellor, documentName, 'counsellors');

      // Update the map
      if (!counsellor.documents) {
        counsellor.documents = new Map();
      }
      counsellor.documents.set(documentName, relativePath);
      counsellor.markModified('documents');

      await counsellor.save();

      // Log audit
      await AuditService.logUpdate(
        req.user,
        'Counsellor',
        counsellor._id,
        { action: 'upload_document', document: documentName },
        {},
        req,
        `Document '${documentName}' uploaded for counsellor ${counsellor.firstName} ${counsellor.lastName} (${counsellor.uniqueId}) by ${req.user.name || req.user.email}`
      );

      return ResponseHandler.success(res, 'Document uploaded successfully', {
        counsellor,
        documents: counsellor.documents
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
   * Delete counsellor document
   * DELETE /api/counsellors/:id/documents/:documentName
   */
  static async deleteDocument(req, res) {
    try {
      const { id, documentName } = req.params;

      const counsellor = await Counsellor.findById(id);
      if (!counsellor) {
        return ResponseHandler.notFound(res, 'Counsellor not found');
      }

      // Check if document exists
      if (!counsellor.documents || !counsellor.documents.get(documentName)) {
        return ResponseHandler.notFound(res, 'Document not found');
      }

      const filePath = counsellor.documents.get(documentName);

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
      counsellor.documents.delete(documentName);
      counsellor.markModified('documents');

      await counsellor.save();

      // Log audit
      await AuditService.logUpdate(
        req.user,
        'Counsellor',
        counsellor._id,
        { action: 'delete_document', document: documentName },
        {},
        req,
        `Document '${documentName}' deleted for counsellor ${counsellor.firstName} ${counsellor.lastName} (${counsellor.uniqueId}) by ${req.user.name || req.user.email}`
      );

      return ResponseHandler.success(res, 'Document deleted successfully', {
        counsellor,
        documents: counsellor.documents
      });

    } catch (error) {
      logger.error('Delete document error', { error: error.message });
      return ResponseHandler.serverError(res, 'Failed to delete document', error);
    }
  }

  /**
   * Upload multiple counsellor documents
   * POST /api/counsellors/:id/documents/bulk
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

      const counsellor = await Counsellor.findById(id);
      if (!counsellor) {
        cleanupAllTemp();
        return ResponseHandler.notFound(res, 'Counsellor not found');
      }

      const uploadedDocs = {};

      for (const [fieldName, fileArray] of Object.entries(files)) {
        const file = fileArray[0]; // Assuming maxCount 1 per field

        // Use storage service to move file
        // Pass fieldName as documentKey to format filename as 'idProof.pdf' etc.
        const relativePath = moveFileToEntityFolder(file, counsellor, fieldName, 'counsellors');

        // Update counsellor document map
        if (!counsellor.documents) counsellor.documents = new Map();
        counsellor.documents.set(fieldName, relativePath);
        uploadedDocs[fieldName] = relativePath;
      }

      counsellor.markModified('documents');
      await counsellor.save();

      // Log audit
      await AuditService.logUpdate(
        req.user,
        'Counsellor',
        counsellor._id,
        { action: 'bulk_upload_documents', count: Object.keys(uploadedDocs).length },
        {},
        req,
        `Bulk documents upload (${Object.keys(uploadedDocs).length} files) for counsellor ${counsellor.firstName} ${counsellor.lastName} (${counsellor.uniqueId}) by ${req.user.name || req.user.email}`
      );

      return ResponseHandler.success(res, 'Documents uploaded successfully', {
        counsellor,
        documents: counsellor.documents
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
   * Assign departments to counsellor
   * POST /api/counsellors/:id/assign-departments
   */
  static async assignDepartments(req, res) {
    try {
      const { id } = req.params;
      const { departmentIds } = req.body;

      if (!Array.isArray(departmentIds)) {
        return ResponseHandler.badRequest(res, 'departmentIds must be an array');
      }

      const counsellor = await Counsellor.findByIdAndUpdate(
        id,
        { assignedDepartments: departmentIds },
        { new: true }
      ).populate('assignedDepartments', 'name');

      if (!counsellor) {
        return ResponseHandler.notFound(res, 'Counsellor not found');
      }

      await AuditService.logUpdate(
        req.user,
        'Counsellor',
        counsellor._id,
        { action: 'assign_departments' },
        { departmentIds },
        req,
        `Departments [${counsellor.assignedDepartments.map(d => d.name).join(', ')}] assigned to counsellor ${counsellor.firstName} ${counsellor.lastName} (${counsellor.uniqueId}) by ${req.user.name || req.user.email}`
      );

      return ResponseHandler.success(res, 'Departments assigned successfully', { counsellor });
    } catch (error) {
      logger.error('Assign departments error', { error: error.message });
      return ResponseHandler.serverError(res, 'Failed to assign departments', error);
    }
  }

  /**
   * Assign agents to counsellor
   * POST /api/counsellors/:id/assign-agents
   */
  static async assignAgents(req, res) {
    try {
      const { id } = req.params;
      const { agentIds } = req.body;

      if (!Array.isArray(agentIds)) {
        return ResponseHandler.badRequest(res, 'agentIds must be an array');
      }

      const counsellor = await Counsellor.findByIdAndUpdate(
        id,
        { assignedAgents: agentIds },
        { new: true }
      ).populate({
        path: 'assignedAgents',
        select: 'firstName lastName email uniqueId phone countryCode country state city source',
        populate: { path: 'source', select: 'name' }
      });

      if (!counsellor) {
        return ResponseHandler.notFound(res, 'Counsellor not found');
      }

      await AuditService.logUpdate(
        req.user,
        'Counsellor',
        counsellor._id,
        { action: 'assign_agents' },
        { agentIds },
        req,
        `Agents [${counsellor.assignedAgents.map(a => `${a.firstName} ${a.lastName} (${a.uniqueId})`).join(', ')}] assigned to counsellor ${counsellor.firstName} ${counsellor.lastName} (${counsellor.uniqueId}) by ${req.user.name || req.user.email}`
      );

      return ResponseHandler.success(res, 'Agents assigned successfully', { counsellor });
    } catch (error) {
      logger.error('Assign agents error', { error: error.message });
      return ResponseHandler.serverError(res, 'Failed to assign agents', error);
    }
  }

  /**

   * Assign cities to counsellor (for future agents auto-assignment)
   * POST /api/counsellors/:id/assign-cities
   */
  static async assignCities(req, res) {
    try {
      const { id } = req.params;
      const { cities } = req.body; // array of "Country|State|City" strings

      if (!Array.isArray(cities)) {
        return ResponseHandler.badRequest(res, 'cities must be an array');
      }

      const counsellor = await Counsellor.findByIdAndUpdate(
        id,
        { assignedCities: cities },
        { new: true }
      );

      if (!counsellor) {
        return ResponseHandler.notFound(res, 'Counsellor not found');
      }

      await AuditService.logUpdate(
        req.user,
        'Counsellor',
        counsellor._id,
        { action: 'assign_cities' },
        { cities },
        req,
        `Cities [${cities.join(', ')}] assigned to counsellor ${counsellor.firstName} ${counsellor.lastName} (${counsellor.uniqueId}) by ${req.user.name || req.user.email}`
      );

      return ResponseHandler.success(res, 'Cities assigned successfully', { counsellor });
    } catch (error) {
      logger.error('Assign cities error', { error: error.message });
      return ResponseHandler.serverError(res, 'Failed to assign cities', error);
    }
  }

  /**
   * Get counsellor assignments
   * GET /api/counsellors/:id/assignments
   */
  static async getAssignments(req, res) {
    try {
      const { id } = req.params;

      const counsellor = await Counsellor.findById(id)
        .populate('assignedDepartments', 'name order')
        .populate({
          path: 'assignedAgents',
          select: 'firstName lastName email uniqueId phone countryCode country state city source',
          populate: { path: 'source', select: 'name' }
        });

      if (!counsellor) {
        return ResponseHandler.notFound(res, 'Counsellor not found');
      }

      return ResponseHandler.success(res, 'Assignments retrieved successfully', {
        assignedDepartments: counsellor.assignedDepartments || [],
        assignedAgents: counsellor.assignedAgents || [],
        assignedCities: counsellor.assignedCities || []
      });
    } catch (error) {
      logger.error('Get assignments error', { error: error.message });
      return ResponseHandler.serverError(res, 'Failed to get assignments', error);
    }
  }
}

module.exports = CounsellorController;
