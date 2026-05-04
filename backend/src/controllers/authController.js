const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const crypto = require('crypto');
const { User, Agent, Student, Counsellor, AgentStaff, AgentSource } = require('../models');
const ResponseHandler = require('../utils/responseHandler');
const AuditService = require('../services/auditService');
const emailService = require('../services/emailService');
const logger = require('../utils/logger');
const { USER_ROLES, AGENT_APPROVAL_STATUS } = require('../utils/constants');
const { generateAgentCode } = require('../utils/agentCodeGenerator');
const { generateCounsellorCode } = require('../utils/counsellorCodeGenerator');
const { replicateAgentCreateToMain } = require('../services/mainCrmAgentReplicationService');
const { moveFileToEntityFolder } = require('../services/storageService');

const getRegistrationSourceId = async () => {
  let registrationSource = await AgentSource.findOne({ name: { $regex: /^Registration$/i } });
  if (registrationSource) return registrationSource._id;

  const maxOrderSource = await AgentSource.findOne().sort({ order: -1 });
  registrationSource = await AgentSource.create({
    name: 'Registration',
    order: maxOrderSource ? maxOrderSource.order + 1 : 0,
  });

  return registrationSource._id;
};

// In-memory ticket store for one-time webmail access
const webmailTickets = new Map();

class AuthController {
  /**
   * Login (Admin/Super Admin/Student only)
   * POST /api/auth/login
   */
  static async login(req, res) {
    try {
      const { email, password } = req.body;
      const role = req.body.role || req.query.role;
      console.log(`Login attempt for: ${email}, requested role: ${role}`); // DEBUG LOG

      let user;
      let modelName;

      // Check if the login request is for Agent Staff
      if (role === 'AGENT_STAFF') {
        const { AgentStaff, Agent } = require('../models');
        user = await AgentStaff.findOne({ email });
        modelName = 'AgentStaff';

        if (user) {
          // Staff validation
          if (user.deletedAt || user.isDeleted) {
            return ResponseHandler.forbidden(res, 'Account has been deleted');
          }
          if (user.status !== 'active') {
            return ResponseHandler.forbidden(res, 'Account is inactive');
          }

          // Also ensure parent Agent is active and has login permission
          const parentAgent = await Agent.findById(user.agent_id);
          if (!parentAgent || parentAgent.status !== 'active' || parentAgent.deletedAt || parentAgent.isDeleted || parentAgent.canLogin === false) {
            return ResponseHandler.forbidden(res, 'Associated Agent account is inactive or has login access disabled');
          }

          // Handle case where password hasn't been set yet via invitation
          if (!user.password) {
            return ResponseHandler.unauthorized(res, 'Please accept the invitation to set your password');
          }

          const isPasswordValid = await bcrypt.compare(password, user.password);
          if (!isPasswordValid) {
            console.log('Password invalid for Agent Staff'); // DEBUG LOG
            return ResponseHandler.unauthorized(res, 'Invalid credentials');
          }

          // Generate JWT token
          const token = jwt.sign(
            {
              id: user._id,
              email: user.email,
              role: user.role,
            },
            process.env.JWT_SECRET,
            { expiresIn: process.env.JWT_EXPIRES_IN || '7d' }
          );

          logger.info('AgentStaff logged in', { userId: user.id, email: user.email, role: user.role });

          return ResponseHandler.success(res, 'Welcome back! You have successfully logged in.', {
            token,
            user: {
              id: user._id,
              name: `${user.firstName} ${user.lastName}`,
              email: user.email,
              role: user.role,
              status: user.status,
              agent_id: user.agent_id,
              uniqueId: user.uniqueId,
              agent_uniqueId: parentAgent.uniqueId,
              relationalManager: await Counsellor.findOne({ assignedAgents: user.agent_id })
                .select('_id firstName lastName fullName email phone countryCode designation companyName')
            },
          });
        } else {
          return ResponseHandler.unauthorized(res, 'Invalid credentials');
        }
      }

      // Default flow for User (Admin/Super Admin only)
      user = await User.findOne({ email });

      if (!user) {
        console.log('User not found in DB'); // DEBUG LOG
        return ResponseHandler.unauthorized(res, 'Invalid credentials');
      }
      console.log(`User found: ${user.email}, Role in DB: ${user.role}`); // DEBUG LOG

      // Validate role matches (if role is provided)
      if (role && user.role !== role) {
        // Allow "Super Admin" to match "SUPER_ADMIN"
        const normalize = (r) => r.toUpperCase().replace(/\s+/g, '_');
        if (normalize(user.role) !== normalize(role)) {
          console.log(`Role mismatch! Requested: ${role}, Actual: ${user.role}`); // DEBUG LOG
          return ResponseHandler.forbidden(
            res,
            `You are not authorized to login as ${role}. Your account role is ${user.role}.`
          );
        }
      }

      // Check password
      const isPasswordValid = await user.comparePassword(password);
      if (!isPasswordValid) {
        console.log('Password invalid'); // DEBUG LOG
        return ResponseHandler.unauthorized(res, 'Invalid credentials');
      }

      // Check if user is active
      if (user.status !== 'active') {
        return ResponseHandler.forbidden(res, 'Account is inactive');
      }

      // Generate JWT token
      const token = jwt.sign(
        {
          id: user._id,
          email: user.email,
          role: user.role,
        },
        process.env.JWT_SECRET,
        { expiresIn: process.env.JWT_EXPIRES_IN || '7d' }
      );

      // Update last login
      user.lastLogin = new Date();
      await user.save();

      // Log audit
      await AuditService.logLogin(user, req);

      logger.info('User logged in', { userId: user.id, email: user.email, role: user.role });

      return ResponseHandler.success(res, 'Welcome back! You have successfully logged in.', {
        token,
        user: {
          id: user._id,
          name: user.name,
          email: user.email,
          role: user.role,
          phone: user.phone,
          status: user.status,
          uniqueId: user.uniqueId,
        },
      });
    } catch (error) {
      logger.error('Login error', { error: error.message });
      return ResponseHandler.serverError(res, 'Login failed', error);
    }
  }

  /**
   * Agent Login (separate from users)
   * POST /api/auth/agent-login
   */
  static async agentLogin(req, res) {
    try {
      const { email, password } = req.body;
      const emailLower = email ? email.toLowerCase() : '';
      console.log(`Agent/Staff login attempt for: ${emailLower}`);

      const [agentUser, staffUser] = await Promise.all([
        Agent.findOne({ email: emailLower }),
        AgentStaff.findOne({ email: emailLower })
      ]);

      let user = null;
      let isStaff = false;

      if (agentUser) {
        // Try password for Agent first
        const isAgentPasswordValid = await agentUser.comparePassword(password);
        if (isAgentPasswordValid) {
          user = agentUser;
          isStaff = false;
        }
      }

      // If not found in Agent or password invalid, try Staff
      if (!user && staffUser) {
        const isStaffPasswordValid = await staffUser.comparePassword(password);
        if (isStaffPasswordValid) {
          user = staffUser;
          isStaff = true;
        }
      }

      // If still not found or both passwords invalid
      if (!user) {
        console.log('Agent/Staff not found or invalid credentials');
        return ResponseHandler.unauthorized(res, 'Invalid credentials');
      }

      console.log(`${isStaff ? 'Agent Staff' : 'Agent'} logged in: ${user.email}`);

      // If it's a staff member
      if (isStaff) {
        if (user.deletedAt || user.isDeleted) {
          return ResponseHandler.forbidden(res, 'Account has been deleted');
        }
        if (user.status !== 'active') {
          return ResponseHandler.forbidden(res, 'Account is inactive');
        }
        if (!user.password) {
          return ResponseHandler.unauthorized(res, 'Please accept the invitation to set your password');
        }

        // Verify parent agent is active and has login permission
        const parentAgent = await Agent.findById(user.agent_id);
        if (!parentAgent || parentAgent.status !== 'active' || parentAgent.deletedAt || parentAgent.isDeleted || parentAgent.canLogin === false) {
          return ResponseHandler.forbidden(res, 'Associated Agent account is inactive or has login access disabled');
        }

        // Password already checked above

        const token = jwt.sign(
          { id: user._id, email: user.email, role: 'AGENT_STAFF' },
          process.env.JWT_SECRET,
          { expiresIn: process.env.JWT_EXPIRES_IN || '7d' }
        );

        user.lastLogin = new Date();
        await user.save();

        await AuditService.logLogin(user, req, 'AgentStaff');
        logger.info('AgentStaff logged in', { staffId: user.id, email: user.email });

        return ResponseHandler.success(res, 'Welcome back! You have successfully logged in as staff.', {
          token,
          user: {
            id: user._id,
            name: `${user.firstName} ${user.lastName}`,
            email: user.email,
            role: 'AGENT_STAFF',
            status: user.status,
            agent_id: user.agent_id,
            uniqueId: user.uniqueId,
            agent_uniqueId: parentAgent.uniqueId,
            relationalManager: await Counsellor.findOne({ assignedAgents: user.agent_id })
                .select('_id firstName lastName fullName email phone countryCode designation companyName')
          },
        });
      }

      // If it's the main Agent
      // Password already checked above

      if (user.deletedAt || user.isDeleted) {
        return ResponseHandler.forbidden(res, 'Account has been deleted');
      }
      
      // Check if agent is active

      // Check if agent is active
      if (user.status !== 'active') {
        return ResponseHandler.forbidden(res, 'Account is inactive');
      }

      // Check agent approval status
      if (user.approvalStatus !== AGENT_APPROVAL_STATUS.APPROVED) {
        return ResponseHandler.forbidden(
          res,
          `Agent account is ${user.approvalStatus}. Please wait for admin approval.`
        );
      }

      // Check login permission
      if (user.canLogin === false) {
        return ResponseHandler.forbidden(res, 'Access denied. You do not have permission to login.');
      }

      // Generate JWT token
      const token = jwt.sign(
        {
          id: user._id,
          email: user.email,
          role: 'AGENT', // Fixed role
        },
        process.env.JWT_SECRET,
        { expiresIn: process.env.JWT_EXPIRES_IN || '7d' }
      );

      // Update last login
      user.lastLogin = new Date();
      await user.save();

      // Log audit
      await AuditService.logLogin(user, req, 'Agent');

      logger.info('Agent logged in', { agentId: user.id, email: user.email });

      return ResponseHandler.success(res, 'Welcome! You have successfully logged in as an agent.', {
        token,
        user: {
          id: user._id,
          name: `${user.firstName} ${user.lastName}`, // Construct full name
          email: user.email,
          role: 'AGENT',
          phone: user.phone,
          status: user.status,
          companyName: user.companyName,
          approvalStatus: user.approvalStatus,
          uniqueId: user.uniqueId,
          relationalManager: await Counsellor.findOne({ assignedAgents: user._id })
            .select('_id firstName lastName fullName email phone countryCode designation companyName')
        },
      });
    } catch (error) {
      logger.error('Agent login error', { error: error.message });
      return ResponseHandler.serverError(res, 'Login failed', error);
    }
  }

  /**
   * Counsellor Login
   * POST /api/auth/counsellor-login
   */
  static async counsellorLogin(req, res) {
    try {
      const { email, password } = req.body;
      console.log(`Counsellor login attempt for: ${email}`);

      let user = await Counsellor.findOne({ email });

      if (!user) {
        console.log('Counsellor not found in DB');
        return ResponseHandler.unauthorized(res, 'Invalid credentials');
      }

      const isPasswordValid = await user.comparePassword(password);
      if (!isPasswordValid) {
        return ResponseHandler.unauthorized(res, 'Invalid credentials');
      }

      if (user.status !== 'active') {
        return ResponseHandler.forbidden(res, 'Account is inactive');
      }

      if (user.approvalStatus !== AGENT_APPROVAL_STATUS.APPROVED) {
        return ResponseHandler.forbidden(
          res,
          `Counsellor account is ${user.approvalStatus}. Please wait for admin approval.`
        );
      }

      if (user.canLogin === false) {
        return ResponseHandler.forbidden(res, 'Access denied. You do not have permission to login.');
      }

      const token = jwt.sign(
        { id: user._id, email: user.email, role: 'COUNSELLOR' },
        process.env.JWT_SECRET,
        { expiresIn: process.env.JWT_EXPIRES_IN || '7d' }
      );

      user.lastLogin = new Date();
      await user.save();

      await AuditService.logLogin(user, req, 'Counsellor');
      logger.info('Counsellor logged in', { counsellorId: user.id, email: user.email });

      return ResponseHandler.success(res, 'Welcome! You have successfully logged in as a counsellor.', {
        token,
        user: {
          id: user._id,
          name: `${user.firstName} ${user.lastName}`,
          email: user.email,
          role: 'COUNSELLOR',
          phone: user.phone,
          status: user.status,
          companyName: user.companyName,
          approvalStatus: user.approvalStatus,
          uniqueId: user.uniqueId,
        },
      });
    } catch (error) {
      logger.error('Counsellor login error', { error: error.message });
      return ResponseHandler.serverError(res, 'Login failed', error);
    }
  }

  /**
   * Register Counsellor
   * POST /api/auth/register-counsellor
   */
  static async registerCounsellor(req, res) {
    const fs = require('fs');
    try {
      const {
        firstName, lastName, email, phone, password,
        company_name, company_address, contact_person,
        country, city, years_of_experience, description,
        bank_name, account_number, account_holder_name,
        ifsc_code, swift_code, website, registration_number
      } = req.body;

      const files = req.files;
      if (!files || Object.keys(files).length === 0) {
        return ResponseHandler.badRequest(res, 'All documents are required for registration.');
      }

      const existingCounsellor = await Counsellor.findOne({ email });
      if (existingCounsellor) {
        Object.values(files).flat().forEach(file => { try { fs.unlinkSync(file.path); } catch (e) { } });
        return ResponseHandler.error(res, 'Email already exists', 400);
      }

      const uniqueId = await generateCounsellorCode();

      const counsellor = await Counsellor.create({
        uniqueId,
        firstName, lastName, email, phone, password,
        company_name, company_address, contact_person,
        country, city, years_of_experience, description,
        bank_name, account_number, account_holder_name,
        ifsc_code, swift_code, website,
        registrationNumber: registration_number,
        status: 'inactive',
        approvalStatus: AGENT_APPROVAL_STATUS.PENDING,
      });

      const documentPaths = new Map();
      if (files) {
        for (const [fieldName, fileArray] of Object.entries(files)) {
          const file = fileArray[0];
          const relativePath = moveFileToEntityFolder(file, counsellor, fieldName, 'counsellors');
          documentPaths.set(fieldName, relativePath);
        }
      }

      counsellor.documents = documentPaths;
      await counsellor.save();

      // Mirroring agent email for now, or could create separate one
      await emailService.sendAgentRegistrationEmail(counsellor); // Reusing for now
      
      // Notify Admin
      emailService.sendAgentRegistrationNotificationToAdmin(counsellor).catch(err => {
        logger.error('Failed to notify admins about new counsellor registration', { error: err.message, counsellorId: counsellor._id });
      });

      await AuditService.logCreate(null, 'Counsellor', counsellor._id, {
        counsellorName: counsellor.fullName,
        email: counsellor.email,
        description: 'Self-registration with documents'
      }, req);

      logger.info('Counsellor registered', { counsellorId: counsellor.id, email: counsellor.email });

      return ResponseHandler.created(
        res,
        'Counsellor registration successful. Please wait for admin approval.',
        {
          counsellorId: counsellor.id,
          email: counsellor.email,
          approvalStatus: counsellor.approvalStatus,
        }
      );
    } catch (error) {
      if (req.files) {
        Object.values(req.files).flat().forEach(file => { if (fs.existsSync(file.path)) fs.unlinkSync(file.path); });
      }
      logger.error('Counsellor registration error', { error: error.message });
      return ResponseHandler.serverError(res, 'Registration failed', error);
    }
  }

  /**
   * Register Agent
   * POST /api/auth/register-agent
   */
  static async registerAgent(req, res) {
    const fs = require('fs');
    const path = require('path');

    try {
      const {
        firstName,
        lastName,
        email,
        phone,
        password,
        company_name,
        company_address,
        contact_person,
        country,
        city,
        years_of_experience,
        description,
        bank_name,
        account_number,
        account_holder_name,
        ifsc_code,
        swift_code,
        website,
        registration_number,
        countryCode
      } = req.body;

      // Note: Frontend likely sends 'companyRegistrationNumber' or similar. 
      // User requirement: "Company Registration Number" and "Website Link" required.
      // We should check if these are present in body (express-validator checked some, ensuring here too if needed or mapping).

      const files = req.files;
      // Strict requirement: All documents mandatory for public registration
      // We can relax "All" to "At least ID/Company Proof" or strictly ALL.
      // User said: "Public Registration -> All fields + all documents strictly required."
      // Let's enforce presence of files.
      if (!files || Object.keys(files).length === 0) {
        return ResponseHandler.badRequest(res, 'All documents are required for registration.');
      }

      // Check if email exists
      const existingAgent = await Agent.findOne({ email });
      if (existingAgent) {
        // Cleanup files
        Object.values(files).flat().forEach(file => { try { fs.unlinkSync(file.path); } catch (e) { } });
        
        // Block rejected applications from re-registering with the same email
        if (existingAgent.approvalStatus === 'declined' || existingAgent.approvalStatus === 'rejected') {
          return ResponseHandler.error(res, 'Your application with this email address has been previously reviewed and rejected. Please use an alternative email address to re-apply.', 400);
        }
        
        return ResponseHandler.error(res, 'Email already exists', 400);
      }

      // Generate unique uniqueId
      const uniqueId = await generateAgentCode();

      // Create agent first to get ID
      const agent = await Agent.create({
        uniqueId,
        firstName,
        lastName,
        email,
        phone,
        password,
        company_name,
        company_address,
        contact_person,
        country,
        city,
        years_of_experience,
        description,
        bank_name,
        account_number,
        account_holder_name,
        ifsc_code,
        swift_code,
        website,
        registrationNumber: registration_number, // Map snake_case to model field camelCase
        countryCode,
        source: await getRegistrationSourceId(),
        status: 'inactive',
        approvalStatus: AGENT_APPROVAL_STATUS.PENDING,
      });

      // Handle Documents
      const documentPaths = new Map();
      if (files) {
        for (const [fieldName, fileArray] of Object.entries(files)) {
          const file = fileArray[0];
          // Use unified storage service
          const relativePath = moveFileToEntityFolder(file, agent, fieldName, 'agents');
          documentPaths.set(fieldName, relativePath);
        }
      }

      agent.documents = documentPaths;
      await agent.save();

      await replicateAgentCreateToMain(agent, {
        creationMode: 'public_register'
      });

      // Send registration email
      await emailService.sendAgentRegistrationEmail(agent);
      
      // Notify Admin
      emailService.sendAgentRegistrationNotificationToAdmin(agent).catch(err => {
        logger.error('Failed to notify admins about new agent registration', { error: err.message, agentId: agent._id });
      });

      // Log audit
      await AuditService.logCreate(null, 'Agent', agent._id, {
        agentName: `${agent.firstName} ${agent.lastName}`,
        email: agent.email,
        description: 'Self-registration with documents'
      }, req);

      logger.info('Agent registered', { agentId: agent.id, email: agent.email });

      return ResponseHandler.created(
        res,
        'Agent registration successful. Please wait for admin approval.',
        {
          agentId: agent.id,
          email: agent.email,
          approvalStatus: agent.approvalStatus,
        }
      );
    } catch (error) {
      // Cleanup temp files on error
      if (req.files) {
        Object.values(req.files).flat().forEach(file => {
          if (fs.existsSync(file.path)) fs.unlinkSync(file.path);
        });
      }
      logger.error('Agent registration error', { error: error.message });
      return ResponseHandler.serverError(res, 'Registration failed', error);
    }
  }

  /**
   * Register Student
   * POST /api/auth/register-student
   */
  /**
   * Register Student (Public)
   * POST /api/auth/register-student
   */
  static async registerStudent(req, res) {
    try {
      const { name, email, phone, agent_id, date_of_birth, nationality, passport_number } = req.body;

      // Check if email exists
      const existingStudent = await Student.findOne({ email: email.toLowerCase() });
      if (existingStudent) {
        return ResponseHandler.error(res, 'Email already exists', 400);
      }

      // Generate setup token (expires in 24 hours)
      const crypto = require('crypto');
      const setupToken = crypto.randomBytes(32).toString('hex');
      const hashedToken = crypto.createHash('sha256').update(setupToken).digest('hex');
      const tokenExpires = new Date(Date.now() + 24 * 60 * 60 * 1000);

      // Create student
      const student = await Student.create({
        firstName: name?.split(' ')[0] || '',
        lastName: name?.split(' ').slice(1).join(' ') || '',
        email: email.toLowerCase(),
        phone,
        dateOfBirth: date_of_birth,
        nationality,
        passportNumber: passport_number,
        status: 'active',
        isCompleted: true, // If they reach here from public form
        passwordSetupToken: hashedToken,
        passwordSetupExpires: tokenExpires,
        isPasswordSet: false
      });

      // Set referredBy if agent_id looks like a uniqueId (from referral link)
      if (agent_id && typeof agent_id === 'string' && agent_id.length > 3) {
        student.referredBy = agent_id;
        
        // Resolve agentId/staff/counsellor for the record
        const Agent = require('../models/Agent');
        const AgentStaff = require('../models/AgentStaff');
        const Counsellor = require('../models/Counsellor');
        
        const agentDoc = await Agent.findOne({ uniqueId: agent_id }).select('_id').lean();
        if (agentDoc) {
          student.agentId = agentDoc._id;
          student.addedBy = agentDoc._id;
          student.addedByRole = 'AGENT';
          student.addedByModel = 'Agent';
        } else {
          const staffDoc = await AgentStaff.findOne({ uniqueId: agent_id }).select('agent_id _id').lean();
          if (staffDoc) {
            student.agentId = staffDoc.agent_id;
            student.addedBy = staffDoc._id;
            student.addedByRole = 'AGENT_STAFF';
            student.addedByModel = 'AgentStaff';
          } else {
            const counsellorDoc = await Counsellor.findOne({ uniqueId: agent_id }).select('_id').lean();
            if (counsellorDoc) {
              student.counsellorId = counsellorDoc._id;
              student.addedBy = counsellorDoc._id;
              student.addedByRole = 'COUNSELLOR';
              student.addedByModel = 'Counsellor';
            }
          }
        }
        await student.save();
      }

      // Send welcome email and admin notifications (background)
      try {
        emailService.sendStudentWelcomeEmail(student, setupToken).catch(err => 
          logger.error('Background Welcome Email Error', { error: err.message })
        );
        
        // Trigger internal admin/agent notifications
        if (student.referredBy) {
          (async () => {
            try {
              const { resolveReferrerAndNotify } = require('../utils/registrationHelpers');
              await resolveReferrerAndNotify(student);
            } catch (err) {
              logger.error('Background Notification Error', { error: err.message });
            }
          })();
        }
      } catch (error) {
        logger.error('Email trigger error', { error: error.message });
      }

      // Log audit
      await AuditService.logCreate(null, 'Student', student._id, {
        studentName: `${student.firstName} ${student.lastName}`,
        email: student.email,
        description: 'Self-registration'
      }, req);

      logger.info('Student registered via public URL', { studentId: student._id, email: student.email });

      return ResponseHandler.created(res, 'Registration successful. Please check your email to set your password.', {
        studentId: student._id,
        email: student.email
      });
    } catch (error) {
      logger.error('Student registration error', { error: error.message });
      return ResponseHandler.serverError(res, 'Registration failed', error);
    }
  }

  /**
   * Student Login
   * POST /api/auth/student-login
   */
  static async studentLogin(req, res) {
    try {
      const { email, password } = req.body;

      const student = await Student.findOne({ email: email.toLowerCase() });

      if (!student) {
        return ResponseHandler.unauthorized(res, 'Invalid credentials');
      }

      if (!student.isPasswordSet) {
        return ResponseHandler.forbidden(res, 'Please set your password using the link sent to your email.');
      }

      const isPasswordValid = await student.comparePassword(password);
      if (!isPasswordValid) {
        return ResponseHandler.unauthorized(res, 'Invalid credentials');
      }

      if (student.status !== 'active') {
        return ResponseHandler.forbidden(res, 'Account is inactive');
      }

      const token = jwt.sign(
        { id: student._id, email: student.email, role: 'STUDENT' },
        process.env.JWT_SECRET,
        { expiresIn: process.env.JWT_EXPIRES_IN || '7d' }
      );

      student.lastLogin = new Date();
      await student.save();

      // Log audit
      await AuditService.logLogin(student, req, 'Student');

      return ResponseHandler.success(res, 'Welcome back! You have successfully logged in.', {
        token,
        user: {
          id: student._id,
          name: `${student.firstName} ${student.lastName}`,
          email: student.email,
          role: 'STUDENT',
          status: student.status
        }
      });
    } catch (error) {
      logger.error('Student login error', { error: error.message });
      return ResponseHandler.serverError(res, 'Login failed', error);
    }
  }

  /**
   * Setup Student Password
   * POST /api/auth/student/setup-password
   */
  static async studentSetupPassword(req, res) {
    try {
      const { token, password } = req.body;

      const hashedToken = crypto.createHash('sha256').update(token).digest('hex');

      const student = await Student.findOne({
        passwordSetupToken: hashedToken,
        passwordSetupExpires: { $gt: Date.now() }
      });

      if (!student) {
        return ResponseHandler.badRequest(res, 'Invalid or expired setup link');
      }

      student.password = password; // Will be hashed by pre-save
      student.isPasswordSet = true;
      student.passwordSetupToken = undefined;
      student.passwordSetupExpires = undefined;

      await student.save();

      // Log audit
      await AuditService.logUpdate(
        null, // System/Student
        'Student',
        student._id,
        { isPasswordSet: false },
        { isPasswordSet: true },
        req,
        `Student ${student.firstName} ${student.lastName} (${student.email}) completed password setup`
      );

      logger.info('Student password setup complete', { studentId: student._id });

      return ResponseHandler.success(res, 'Password set successfully. You can now login.');
    } catch (error) {
      logger.error('Student setup password error', { error: error.message });
      return ResponseHandler.serverError(res, 'Failed to setup password', error);
    }
  }

  /**
   * Student Forgot Password (Send OTP)
   * POST /api/auth/student/forgot-password
   */
  static async studentForgotPassword(req, res) {
    try {
      const { email } = req.body;
      const student = await Student.findOne({ email: email.toLowerCase() });

      if (!student) {
        // Silent fail for security
        return ResponseHandler.success(res, 'If your email is registered, you will receive an OTP.');
      }

      // Generate 6-digit OTP
      const { generateOTP } = require('../utils/otpGenerator');
      const otp = generateOTP();

      student.passwordResetOTP = otp;
      student.passwordResetOTPExpires = Date.now() + 10 * 60 * 1000; // 10 mins

      await student.save();

      await emailService.sendStudentPasswordResetOTP(student, otp);

      return ResponseHandler.success(res, 'OTP sent successfully.');
    } catch (error) {
      logger.error('Student forgot password error', { error: error.message });
      return ResponseHandler.serverError(res, 'Failed to process request', error);
    }
  }

  /**
   * Verify Student OTP
   * POST /api/auth/student/verify-otp
   */
  static async studentVerifyOTP(req, res) {
    try {
      const { email, otp } = req.body;
      const student = await Student.findOne({
        email: email.toLowerCase(),
        passwordResetOTP: otp,
        passwordResetOTPExpires: { $gt: Date.now() }
      });

      if (!student) {
        return ResponseHandler.badRequest(res, 'Invalid or expired OTP');
      }

      // Generate reset token
      const crypto = require('crypto');
      const resetToken = crypto.randomBytes(32).toString('hex');
      const hashedResetToken = crypto.createHash('sha256').update(resetToken).digest('hex');

      student.passwordResetToken = hashedResetToken; // store hashed
      student.passwordResetExpires = Date.now() + 1 * 60 * 60 * 1000; // 1 hour
      student.passwordResetOTP = undefined;
      student.passwordResetOTPExpires = undefined;

      await student.save();

      return ResponseHandler.success(res, 'OTP verified', { resetToken }); // send plain to frontend
    } catch (error) {
      logger.error('Student verify OTP error', { error: error.message });
      return ResponseHandler.serverError(res, 'Verification failed', error);
    }
  }

  /**
   * Student Reset Password (via Token)
   * POST /api/auth/student/reset-password
   */
  static async studentResetPassword(req, res) {
    try {
      const { token, password } = req.body;

      const hashedToken = crypto.createHash('sha256').update(token).digest('hex');

      const student = await Student.findOne({
        passwordResetToken: hashedToken,
        passwordResetExpires: { $gt: Date.now() }
      });

      if (!student) {
        return ResponseHandler.badRequest(res, 'Invalid or expired reset token');
      }

      student.password = password;
      student.passwordResetToken = undefined;
      student.passwordResetExpires = undefined;
      student.isPasswordSet = true; // In case they reset before setup (though unlikely)

      await student.save();

      // Log audit
      await AuditService.logUpdate(
        null, // System/Student
        'Student',
        student._id,
        { password: 'REDACTED' },
        { password: 'REDACTED' },
        req,
        `Student ${student.firstName} ${student.lastName} (${student.email}) successfully reset their password via token`
      );

      await emailService.sendStudentPasswordResetSuccess(student);

      return ResponseHandler.success(res, 'Password reset successful.');
    } catch (error) {
      logger.error('Student reset password error', { error: error.message });
      return ResponseHandler.serverError(res, 'Reset failed', error);
    }
  }

  /**
   * Get current user profile
   * GET /api/auth/me
   */
  static async getMe(req, res) {
    try {
      // Use req.user which is already accurately populated by authMiddleware based on role
      const user = req.user;
      const role = req.userRole;

      if (!user) {
        return ResponseHandler.notFound(res, 'User not found');
      }

      let uniqueId = user.uniqueId;
      if (role === 'AGENT_STAFF' && user.agent_id) {
        const { Agent } = require('../models');
        const parentAgent = await Agent.findById(user.agent_id);
        if (parentAgent) uniqueId = parentAgent.uniqueId;
      }

      // Attach role and uniqueId explicitly
      const userPayload = { 
        ...user.toObject(), 
        role, 
        uniqueId 
      };

      // If user is Agent or Agent Staff, find their Relationship Manager (Counsellor)
      if (role === 'AGENT' || role === 'AGENT_STAFF') {
        const { Counsellor } = require('../models');
        const agentId = role === 'AGENT' ? user._id : user.agent_id;
        
        if (agentId) {
          const counsellor = await Counsellor.findOne({ assignedAgents: agentId })
            .select('_id fullName firstName lastName email phone countryCode designation companyName');
          
          if (counsellor) {
            userPayload.relationalManager = {
              _id: counsellor._id,
              fullName: counsellor.fullName,
              firstName: counsellor.firstName,
              lastName: counsellor.lastName,
              email: counsellor.email,
              phone: counsellor.phone,
              countryCode: counsellor.countryCode,
              designation: counsellor.designation,
              companyName: counsellor.companyName
            };
          }
        }
      }

      return ResponseHandler.success(res, 'Profile retrieved successfully', { user: userPayload });
    } catch (error) {
      logger.error('Get me error', { error: error.message });
      return ResponseHandler.serverError(res, 'Failed to get profile', error);
    }
  }

  /**
   * Logout
   * POST /api/auth/logout
   */
  static async logout(req, res) {
    try {
      // Log audit
      const userType = req.userRole === 'AGENT' ? 'Agent' : (req.userRole === 'STUDENT' ? 'Student' : 'User');
      await AuditService.logLogout(req.user, req, userType);

      logger.info('User logged out', { userId: req.userId });

      return ResponseHandler.success(res, 'You have been successfully logged out. See you soon!');
    } catch (error) {
      logger.error('Logout error', { error: error.message });
      return ResponseHandler.serverError(res, 'Logout failed', error);
    }
  }

  /**
   * Setup Password (First-time)
   * POST /api/auth/setup-password
   */
  static async setupPassword(req, res) {
    try {
      const { token, password, confirmPassword } = req.body;

      // Validate inputs
      if (!token || !password || !confirmPassword) {
        return ResponseHandler.badRequest(res, 'Token and password are required');
      }

      if (password !== confirmPassword) {
        return ResponseHandler.badRequest(res, 'Passwords do not match');
      }

      // Validate password strength
      const { validatePassword } = require('../utils/passwordValidator');
      const validation = validatePassword(password);
      if (!validation.isValid) {
        return ResponseHandler.badRequest(res, validation.errors.join(', '));
      }

      const hashedToken = crypto.createHash('sha256').update(token).digest('hex');

      // Find agent by token
      const agent = await Agent.findOne({
        passwordSetupToken: hashedToken,
        passwordSetupExpires: { $gt: Date.now() }
      });

      if (!agent) {
        return ResponseHandler.badRequest(res, 'Invalid or expired token');
      }

      // Check if password already set
      if (agent.isPasswordSet) {
        return ResponseHandler.badRequest(res, 'Password already set. Use forgot password to reset.');
      }

      // Set password (will be hashed by pre-save hook)
      agent.password = password;
      agent.isPasswordSet = true;
      agent.passwordSetupToken = undefined;
      agent.passwordSetupExpires = undefined;
      agent.status = 'active';

      await agent.save();

      // Log audit
      await AuditService.logUpdate(
        null, // System/Agent
        'Agent',
        agent._id,
        { isPasswordSet: false, status: 'inactive' },
        { isPasswordSet: true, status: 'active' },
        req,
        `Agent ${agent.companyName || agent.firstName} completed password setup and account activation`
      );

      logger.info('Password setup completed', { agentId: agent._id, email: agent.email });

      return ResponseHandler.success(res, 'Password set successfully. You can now login.');
    } catch (error) {
      logger.error('Setup password error', { error: error.message });
      return ResponseHandler.serverError(res, 'Failed to setup password', error);
    }
  }

  /**
   * Forgot Password - Send OTP (Role-based routing)
   * POST /api/auth/forgot-password
   * Body: { email, role }
   */
  static async forgotPassword(req, res) {
    try {
      const { email, role } = req.body;

      if (!email) {
        return ResponseHandler.badRequest(res, 'Email is required');
      }

      if (!role) {
        return ResponseHandler.badRequest(res, 'Role is required');
      }

      let user = null;
      let tableName = '';

      // Route to correct table based on role
      if (role === 'STUDENT') {
        user = await Student.findOne({ email: email.toLowerCase() });
        tableName = 'Student';
      } else if (role === 'AGENT') {
        user = await Agent.findOne({ email: email.toLowerCase() });
        tableName = 'Agent';
      } else if (role === 'ADMIN' || role === 'SUPER_ADMIN') {
        user = await User.findOne({ email: email.toLowerCase(), role });
        tableName = 'User';
      } else if (role === 'COUNSELLOR') {
        user = await Counsellor.findOne({ email: email.toLowerCase() });
        tableName = 'Counsellor';
      } else {
        return ResponseHandler.badRequest(res, 'Invalid role');
      }

      // Don't reveal if email exists (security)
      if (!user) {
        return ResponseHandler.success(res, 'If the email exists, an OTP has been sent');
      }

      // Check if password is set (for Agent/Student)
      if ((role === 'AGENT' || role === 'STUDENT') && !user.isPasswordSet) {
        // Password not set yet - resend setup link instead of OTP
        const crypto = require('crypto');

        // Generate new password setup token (expires in 24 hours)
        const setupToken = crypto.randomBytes(32).toString('hex');
        const hashedToken = crypto.createHash('sha256').update(setupToken).digest('hex');
        const tokenExpires = new Date(Date.now() + 24 * 60 * 60 * 1000); // 24 hours

        // Update user with new token
        user.passwordSetupToken = hashedToken;
        user.passwordSetupExpires = tokenExpires;
        await user.save();

        // Send password setup email
        const maxRetries = 3;
        let attempt = 0;
        let emailSent = false;
        let lastError = null;

        while (attempt < maxRetries && !emailSent) {
          attempt++;
          try {
            if (role === 'STUDENT') {
              await emailService.sendStudentWelcomeEmail(user, setupToken);
            } else {
              await emailService.sendPasswordSetupEmail(user, setupToken);
            }
            emailSent = true;
            logger.info('Password setup link resent', {
              userId: user._id,
              email: user.email,
              role,
              attempt
            });
          } catch (emailError) {
            lastError = emailError;
            logger.error(`Failed to send setup email - Attempt ${attempt}/${maxRetries}`, {
              userId: user._id,
              error: emailError.message
            });

            if (attempt < maxRetries) {
              const waitTime = Math.pow(2, attempt) * 500;
              await new Promise(resolve => setTimeout(resolve, waitTime));
            }
          }
        }

        if (!emailSent) {
          logger.error('All setup email send attempts failed', {
            userId: user._id,
            error: lastError?.message
          });
          return ResponseHandler.serverError(res, 'Failed to send setup link. Please contact support.');
        }

        return ResponseHandler.success(res, 'Password setup link has been sent to your email (valid for 24 hours)');
      }

      // Generate OTP
      const { generateOTP } = require('../utils/otpGenerator');
      const otp = generateOTP();

      // Save OTP with 10 minute expiry
      user.passwordResetOTP = otp;
      user.passwordResetOTPExpires = Date.now() + 10 * 60 * 1000; // 10 minutes
      await user.save();

      // Send OTP email with retry mechanism
      const maxRetries = 3;
      let attempt = 0;
      let emailSent = false;
      let lastError = null;

      while (attempt < maxRetries && !emailSent) {
        attempt++;
        try {
          if (role === 'STUDENT') {
            await emailService.sendStudentPasswordResetOTP(user, otp);
          } else {
            await emailService.sendPasswordResetOTP(user, otp);
          }
          emailSent = true;
          logger.info('Password reset OTP sent', {
            userId: user._id,
            email: user.email,
            role,
            tableName,
            attempt
          });
        } catch (emailError) {
          lastError = emailError;
          logger.error(`Failed to send OTP email - Attempt ${attempt}/${maxRetries}`, {
            userId: user._id,
            error: emailError.message
          });

          // If not the last attempt, wait before retrying
          if (attempt < maxRetries) {
            const waitTime = Math.pow(2, attempt) * 500; // 1s, 2s, 4s
            await new Promise(resolve => setTimeout(resolve, waitTime));
          }
        }
      }

      // If all retries failed, return error
      if (!emailSent) {
        logger.error('All OTP email send attempts failed', {
          userId: user._id,
          error: lastError?.message
        });
        return ResponseHandler.serverError(res, 'Failed to send OTP email. Please try again later.');
      }

      return ResponseHandler.success(res, 'OTP has been sent to your email');
    } catch (error) {
      logger.error('Forgot password error', { error: error.message });
      return ResponseHandler.serverError(res, 'Failed to process request', error);
    }
  }

  /**
   * Verify OTP
   * POST /api/auth/verify-otp
   */
  static async verifyOTP(req, res) {
    try {
      const { email, otp, role } = req.body;

      if (!email || !otp) {
        return ResponseHandler.badRequest(res, 'Email and OTP are required');
      }

      if (!role) {
        return ResponseHandler.badRequest(res, 'Role is required');
      }

      let user = null;
      let tableName = '';

      // Route to correct table based on role
      if (role === 'STUDENT') {
        user = await Student.findOne({
          email: email.toLowerCase(),
          passwordResetOTP: otp,
          passwordResetOTPExpires: { $gt: Date.now() }
        });
        tableName = 'Student';
      } else if (role === 'AGENT') {
        user = await Agent.findOne({
          email: email.toLowerCase(),
          passwordResetOTP: otp,
          passwordResetOTPExpires: { $gt: Date.now() }
        });
        tableName = 'Agent';
      } else if (role === 'ADMIN' || role === 'SUPER_ADMIN') {
        user = await User.findOne({
          email: email.toLowerCase(),
          role,
          passwordResetOTP: otp,
          passwordResetOTPExpires: { $gt: Date.now() }
        });
        tableName = 'User';
      } else if (role === 'COUNSELLOR') {
        user = await Counsellor.findOne({
          email: email.toLowerCase(),
          passwordResetOTP: otp,
          passwordResetOTPExpires: { $gt: Date.now() }
        });
        tableName = 'Counsellor';
      } else {
        return ResponseHandler.badRequest(res, 'Invalid role');
      }

      if (!user) {
        return ResponseHandler.badRequest(res, 'Invalid or expired OTP');
      }

      // Generate reset token (valid for 1 hour)
      const { generateToken } = require('../utils/otpGenerator');
      const resetToken = generateToken();
      const hashedResetToken = crypto.createHash('sha256').update(resetToken).digest('hex');

      user.passwordResetToken = hashedResetToken; // store hashed so resetPassword query matches
      user.passwordResetExpires = Date.now() + 60 * 60 * 1000; // 1 hour
      user.passwordResetOTP = undefined; // Clear OTP after verification
      user.passwordResetOTPExpires = undefined;

      await user.save();

      logger.info('OTP verified successfully', { userId: user._id, email: user.email, role, tableName });

      return ResponseHandler.success(res, 'OTP verified successfully', { resetToken });
    } catch (error) {
      logger.error('Verify OTP error', { error: error.message });
      return ResponseHandler.serverError(res, 'Failed to verify OTP', error);
    }
  }

  /**
   * Reset Password (Role-based)
   * POST /api/auth/reset-password
   * Body: { token, password, confirmPassword, role }
   */
  static async resetPassword(req, res) {
    try {
      const { token, password, confirmPassword, role } = req.body;

      if (!token || !password || !confirmPassword) {
        return ResponseHandler.badRequest(res, 'Token and password are required');
      }

      if (password !== confirmPassword) {
        return ResponseHandler.badRequest(res, 'Passwords do not match');
      }

      // Validate password strength
      const { validatePassword } = require('../utils/passwordValidator');
      const validation = validatePassword(password);
      if (!validation.isValid) {
        return ResponseHandler.badRequest(res, validation.errors.join(', '));
      }

      let user = null;
      let tableName = '';
      const hashedToken = crypto.createHash('sha256').update(token).digest('hex');

      // Find user by reset token based on role
      if (role === 'STUDENT') {
        user = await Student.findOne({
          passwordResetToken: hashedToken,
          passwordResetExpires: { $gt: Date.now() }
        });
        tableName = 'Student';
      } else if (role === 'AGENT') {
        user = await Agent.findOne({
          passwordResetToken: hashedToken,
          passwordResetExpires: { $gt: Date.now() }
        });
        tableName = 'Agent';
      } else if (role === 'ADMIN' || role === 'SUPER_ADMIN') {
        user = await User.findOne({
          passwordResetToken: hashedToken,
          passwordResetExpires: { $gt: Date.now() }
        });
        tableName = 'User';
      } else if (role === 'COUNSELLOR') {
        user = await Counsellor.findOne({
          passwordResetToken: hashedToken,
          passwordResetExpires: { $gt: Date.now() }
        });
        tableName = 'Counsellor';
      } else {
        // If no role provided, try all tables (backward compatibility)
        user = await Agent.findOne({
          passwordResetToken: hashedToken,
          passwordResetExpires: { $gt: Date.now() }
        });
        if (user) {
          tableName = 'Agent';
        } else {
          user = await Student.findOne({
            passwordResetToken: hashedToken,
            passwordResetExpires: { $gt: Date.now() }
          });
          if (user) {
            tableName = 'Student';
          } else {
            user = await User.findOne({
              passwordResetToken: hashedToken,
              passwordResetExpires: { $gt: Date.now() }
            });
            if (user) {
              tableName = 'User';
            } else {
              user = await Counsellor.findOne({
                passwordResetToken: hashedToken,
                passwordResetExpires: { $gt: Date.now() }
              });
              if (user) tableName = 'Counsellor';
            }
          }
        }
      }

      if (!user) {
        return ResponseHandler.badRequest(res, 'Invalid or expired reset token');
      }

      await user.save();

      // Log audit
      await AuditService.logUpdate(
        null, // System/Public
        tableName,
        user._id,
        { password: 'REDACTED' },
        { password: 'REDACTED' },
        req,
        `${tableName} ${user.firstName || user.name} successfully reset their password via ${role || 'token'}`
      );

      // Send success email
      try {
        if (tableName === 'Student') {
          await emailService.sendStudentPasswordResetSuccess(user);
        } else {
          await emailService.sendPasswordResetSuccess(user);
        }
      } catch (emailError) {
        logger.error('Failed to send password reset success email', { error: emailError.message });
        // Don't fail the request if email fails
      }

      logger.info('Password reset successful', { userId: user._id, email: user.email, role, tableName });

      return ResponseHandler.success(res, 'Password reset successfully. You can now login with your new password.');
    } catch (error) {
      logger.error('Reset password error', { error: error.message });
      return ResponseHandler.serverError(res, 'Failed to reset password', error);
    }
  }

  /**
   * Change Password (Authenticated)
   * PUT /api/auth/change-password
   * Body: { oldPassword, newPassword }
   */
  static async changePassword(req, res) {
    try {
      const { oldPassword, newPassword } = req.body;
      const userId = req.userId;
      const userRole = req.userRole;

      if (!oldPassword || !newPassword) {
        return ResponseHandler.badRequest(res, 'Old and new passwords are required');
      }

      // Validate new password strength
      const { validatePassword } = require('../utils/passwordValidator');
      const validation = validatePassword(newPassword);
      if (!validation.isValid) {
        return ResponseHandler.badRequest(res, validation.errors.join(', '));
      }

      let user = null;

      // Find user based on role
      if (userRole === 'STUDENT') {
        user = await Student.findById(userId);
      } else if (userRole === 'AGENT') {
        user = await Agent.findById(userId);
      } else if (userRole === 'COUNSELLOR') {
        user = await Counsellor.findById(userId);
      } else {
        user = await User.findById(userId);
      }

      if (!user) {
        return ResponseHandler.notFound(res, 'User not found');
      }

      // Verify old password
      const isPasswordValid = await user.comparePassword(oldPassword);
      if (!isPasswordValid) {
        return ResponseHandler.badRequest(res, 'Invalid current password');
      }

      // Update password (will be hashed by pre-save hook)
      user.password = newPassword;
      await user.save();

      // Log audit
      await AuditService.logUpdate(
        user,
        req.userRole === 'STUDENT' ? 'Student' : (req.userRole === 'AGENT' ? 'Agent' : (req.userRole === 'COUNSELLOR' ? 'Counsellor' : 'User')),
        user._id,
        { password: 'REDACTED' },
        { password: 'REDACTED' },
        req,
        `${req.userRole} ${user.firstName || user.name} changed their password while logged in`
      );

      logger.info('Password changed successfully', { userId, role: userRole });

      return ResponseHandler.success(res, 'Password updated successfully');
    } catch (error) {
      logger.error('Change password error', { error: error.message });
      return ResponseHandler.serverError(res, 'Failed to update password', error);
    }
  }

  /**
   * Generate Webmail Login Ticket
   * POST /api/auth/webmail-ticket
   */
  static async generateWebmailTicket(req, res) {
    try {
      const ticketId = crypto.randomBytes(16).toString('hex');
      const expiry = Date.now() + 60000; // 60 seconds TTL

      // Store ticket with metadata
      webmailTickets.set(ticketId, {
        userId: req.userId,
        userRole: req.userRole,
        expiry
      });

      // Cleanup expired tickets occasionally (simple leak prevention)
      if (webmailTickets.size > 100) {
        const now = Date.now();
        for (const [id, data] of webmailTickets.entries()) {
          if (data.expiry < now) webmailTickets.delete(id);
        }
      }

      // Log audit
      await AuditService.log({
        userId: req.userId,
        userRole: req.userRole,
        action: 'WEBMAIL_ACCESS_INITIATED',
        entityType: 'Authentication',
        description: `${req.userRole} initiated one-click webmail login session.`
      });

      return ResponseHandler.success(res, 'Ticket generated successfully', { ticketId });
    } catch (error) {
      logger.error('Webmail ticket error', { error: error.message });
      return ResponseHandler.serverError(res, 'Failed to generate webmail ticket');
    }
  }

  /**
   * Webmail Auto-login Redirection (via Ticket/URL)
   * GET /api/auth/webmail-login/:ticketId
   */
  static async getWebmailLogin(req, res) {
    try {
      const { ticketId } = req.params;
      const ticket = webmailTickets.get(ticketId);

      // Validate ticket
      if (!ticket) {
        return res.status(403).send('Invalid or expired login ticket.');
      }
      if (ticket.expiry < Date.now()) {
        webmailTickets.delete(ticketId);
        return res.status(403).send('Login ticket has expired.');
      }

      // Consume ticket (one-time use)
      webmailTickets.delete(ticketId);

      const user = process.env.SMTP_USER || 'support@unibridgecrm.com';
      const pass = process.env.SMTP_PASSWORD || 'Rohit@2026';
      
      // Perform direct URL-based login (Bypasses cookie checks on some cPanel setups)
      // Note: This is less secure as credentials are in the URL, but used per USER request.
      const loginUrl = `https://vector.herosite.pro:2096/login/?user=${encodeURIComponent(user)}&pass=${encodeURIComponent(pass)}&login_theme=cpanel&goto_uri=%2F`;

      return res.redirect(loginUrl);
    } catch (error) {
      logger.error('Webmail login error', { error: error.message });
      return res.status(500).send('Failed to initiate webmail session');
    }
  }
}

module.exports = AuthController;
