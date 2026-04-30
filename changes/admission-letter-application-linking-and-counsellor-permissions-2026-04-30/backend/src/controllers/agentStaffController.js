const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const { AgentStaff, Agent, User, Student, Counsellor } = require('../models');
const AuditService = require('../services/auditService');
const emailService = require('../services/emailService');
const notificationService = require('../services/notificationService');
const { getFrontendUrl } = require('../config/envConfig');
const { sendAgentStaffInvitationEmail, sendAgentStaffWelcomeEmail } = require('../utils/emailService');
const { generateStaffCode } = require('../utils/staffCodeGenerator');

// ==========================================
// AGENT: Manage AgentStaff
// ==========================================

/**
 * @desc    Invite a new staff member
 * @route   POST /api/agent-staff/invite
 * @access  Private (AGENT only)
 */
exports.inviteAgentStaff = async (req, res) => {
    try {
        const { firstName, lastName, email, phone } = req.body;
        const agentId = req.userId;

        if (!firstName || !lastName || !email) {
            return res.status(400).json({ success: false, message: 'Please provide all required fields.' });
        }

        // Check if email already exists anywhere in the system
        const emailLower = email.toLowerCase();
        const existingUser = await User.findOne({ email: emailLower });
        const existingAgent = await Agent.findOne({ email: emailLower });
        const existingAgentStaff = await AgentStaff.findOne({ email: emailLower });

        if (existingUser || existingAgent || existingAgentStaff) {
            return res.status(400).json({ success: false, message: 'Email address is already in use.' });
        }

        const agent = await Agent.findById(agentId);
        if (!agent) {
            return res.status(404).json({ success: false, message: 'Agent not found.' });
        }

        // Generate invitation token
        const rawToken = crypto.randomBytes(32).toString('hex');
        const hashedToken = crypto.createHash('sha256').update(rawToken).digest('hex');

        // Generate staff unique ID
        const uniqueId = await generateStaffCode();

        // Create staff record
        const staff = await AgentStaff.create({
            agent_id: agentId,
            createdBy: agentId,
            firstName,
            lastName,
            email: emailLower,
            phone,
            uniqueId,
            role: 'AGENT_STAFF',
            status: 'inactive',
            invitationToken: hashedToken,
            invitationTokenExpires: Date.now() + 48 * 60 * 60 * 1000 // 48 hours
        });

        // Send email
        const frontEndUrl = getFrontendUrl();
        const inviteLink = `${frontEndUrl}/staff/accept-invitation/${rawToken}`;

        await sendAgentStaffInvitationEmail(staff.email, agent.companyName || agent.fullName, inviteLink);

        // Log audit event
        await AuditService.logCreate(
            req.user,
            'AgentStaff',
            staff._id,
            staff.toJSON(),
            req,
            `Agent staff invitation sent to ${firstName} ${lastName} (${emailLower}) by ${req.user.name || req.user.email}`
        );

        res.status(201).json({
            success: true,
            message: 'AgentStaff invitation sent successfully.',
            data: staff
        });

    } catch (error) {
        console.error('Error in inviteAgentStaff:', error);
        res.status(500).json({ success: false, message: 'Server error while inviting staff.', error: error.message });
    }
};

/**
 * @desc    Get all staff for the logged-in agent
 * @route   GET /api/agent-staff
 * @access  Private (AGENT only)
 */
exports.getAgentStaffList = async (req, res) => {
    try {
        // Only return staff not soft-deleted
        const staffList = await AgentStaff.find({
            agent_id: req.userId,
            deletedAt: null
        }).sort('-createdAt').select('-password');

        // Attach student counts
        const staffIds = staffList.map(s => s._id);

        const studentCounts = await Student.aggregate([
            { $match: { addedBy: { $in: staffIds }, addedByRole: 'AGENT_STAFF' } },
            { $group: { _id: '$addedBy', count: { $sum: 1 } } }
        ]);

        const countMap = {};
        studentCounts.forEach(item => {
            countMap[item._id.toString()] = item.count;
        });

        const enrichedAgentStaffList = staffList.map(staff => {
            const obj = staff.toObject();
            obj.totalStudentsAdded = countMap[staff._id.toString()] || 0;
            return obj;
        });

        res.status(200).json({
            success: true,
            data: enrichedAgentStaffList
        });

    } catch (error) {
        console.error('Error in getAgentStaffList:', error);
        res.status(500).json({ success: false, message: 'Server error fetching staff list.' });
    }
};

/**
 * @desc    Toggle staff active status (Deactivate/Activate)
 * @route   PUT /api/agent-staff/:id/status
 * @access  Private (AGENT only)
 */
exports.toggleAgentStaffStatus = async (req, res) => {
    try {
        const agentId = req.userRole === 'AGENT' ? req.userId : req.user.agent_id;
        const staff = await AgentStaff.findOne({ _id: req.params.id, agent_id: agentId, deletedAt: null });

        if (!staff) {
            return res.status(404).json({ success: false, message: 'AgentStaff member not found.' });
        }

        // Cannot toggle status if they haven't accepted invitation yet
        if (!staff.acceptedAt) {
            return res.status(400).json({ success: false, message: 'Cannot modify status until staff accepts the invitation.' });
        }

        const oldStatus = staff.status === 'active' ? 'inactive' : 'active'; // This is actually the new status after toggle logic
        const currentStatus = staff.status;
        staff.status = staff.status === 'active' ? 'inactive' : 'active';
        await staff.save();

        // Log audit event
        await AuditService.logStatusChange(
            req.user,
            'AgentStaff',
            staff._id,
            currentStatus,
            staff.status,
            req,
            `Agent staff member ${staff.firstName} ${staff.lastName}'s status changed to ${staff.status} by ${req.user.name || req.user.email}`
        );

        res.status(200).json({
            success: true,
            message: `AgentStaff account is now ${staff.status}.`,
            data: staff
        });

    } catch (error) {
        console.error('Error in toggleAgentStaffStatus:', error);
        res.status(500).json({ success: false, message: 'Server error modifying staff status.' });
    }
};

/**
 * @desc    Soft delete staff
 * @route   DELETE /api/agent-staff/:id
 * @access  Private (AGENT only)
 */
exports.deleteAgentStaff = async (req, res) => {
    try {
        const isAdmin = ['ADMIN', 'SUPER_ADMIN', 'COUNSELLOR'].includes(req.userRole);
        const query = { _id: req.params.id, deletedAt: null };
        
        if (!isAdmin) {
            query.agent_id = req.userRole === 'AGENT' ? req.userId : req.user.agent_id;
        }

        const staff = await AgentStaff.findOne(query);

        if (!staff) {
            return res.status(404).json({ success: false, message: 'AgentStaff member not found.' });
        }

        await AgentStaff.deleteOne({ _id: staff._id });

        // Log audit event
        await AuditService.logDelete(
            req.user,
            'AgentStaff',
            staff._id,
            staff.toJSON(),
            req,
            `Agent staff member ${staff.firstName} ${staff.lastName} deleted by ${req.user.name || req.user.email}`
        );

        res.status(200).json({
            success: true,
            message: 'AgentStaff member deleted successfully. Exsting students remain preserved.'
        });

    } catch (error) {
        console.error('Error in deleteAgentStaff:', error);
        res.status(500).json({ success: false, message: 'Server error deleting staff.' });
    }
};


/**
 * @desc    Update staff details (Name & Password) by Agent
 * @route   PUT /api/agent-staff/:id
 * @access  Private (AGENT only)
 */
exports.updateAgentStaff = async (req, res) => {
    try {
        const { firstName, lastName, password } = req.body;
        const agentId = req.userId;

        const staff = await AgentStaff.findOne({ _id: req.params.id, agent_id: agentId, deletedAt: null });

        if (!staff) {
            return res.status(404).json({ success: false, message: 'AgentStaff member not found.' });
        }

        const oldStaffValues = staff.toJSON();
        if (firstName) staff.firstName = firstName;
        if (lastName) staff.lastName = lastName;
        if (req.body.phone !== undefined) staff.phone = req.body.phone;

        if (password) {
            if (password.length < 8) {
                return res.status(400).json({ success: false, message: 'Password must be at least 8 characters long.' });
            }
            staff.password = password;
        }

        await staff.save();

        // Log audit event
        await AuditService.logUpdate(
            req.user,
            'AgentStaff',
            staff._id,
            oldStaffValues,
            staff.toJSON(),
            req,
            `Agent staff member ${staff.firstName} ${staff.lastName} updated by ${req.user.name || req.user.email}`
        );

        res.status(200).json({
            success: true,
            message: 'Staff updated successfully.',
            data: {
                _id: staff._id,
                firstName: staff.firstName,
                lastName: staff.lastName,
                email: staff.email,
                status: staff.status
            }
        });

    } catch (error) {
        console.error('Error in updateAgentStaff:', error);
        res.status(500).json({ success: false, message: 'Server error updating staff.' });
    }
};


// ==========================================
// PUBLIC: Accept Invitation
// ==========================================

/**
 * @desc    Get invitation details via token
 * @route   GET /api/agent-staff/invitation/:token
 * @access  Public
 */
exports.getInvitationDetails = async (req, res) => {
    try {
        const rawToken = req.params.token;
        const hashedToken = crypto.createHash('sha256').update(rawToken).digest('hex');

        const staff = await AgentStaff.findOne({
            invitationToken: hashedToken,
            invitationTokenExpires: { $gt: Date.now() },
            deletedAt: null
        }).populate('agent_id', 'companyName fullName');

        if (!staff) {
            return res.status(400).json({ success: false, message: 'Invalid or expired invitation token.' });
        }

        res.status(200).json({
            success: true,
            data: {
                email: staff.email,
                firstName: staff.firstName,
                lastName: staff.lastName,
                agentName: staff.agent_id?.companyName || staff.agent_id?.fullName
            }
        });

    } catch (error) {
        console.error('Error in getInvitationDetails:', error);
        res.status(500).json({ success: false, message: 'Server error.' });
    }
};

/**
 * @desc    Accept invitation and set password
 * @route   POST /api/agent-staff/accept-invitation
 * @access  Public
 */
exports.acceptInvitation = async (req, res) => {
    try {
        const { token, password } = req.body;

        if (!token || !password) {
            return res.status(400).json({ success: false, message: 'Token and password are required.' });
        }

        if (password.length < 8) {
            return res.status(400).json({ success: false, message: 'Password must be at least 8 characters.' });
        }

        const hashedToken = crypto.createHash('sha256').update(token).digest('hex');

        const staff = await AgentStaff.findOne({
            invitationToken: hashedToken,
            invitationTokenExpires: { $gt: Date.now() },
            deletedAt: null
        });

        if (!staff) {
            return res.status(400).json({ success: false, message: 'Invalid or expired invitation token.' });
        }

        const oldStaffValues = staff.toJSON();
        // Set password and activate
        staff.password = password;
        staff.status = 'active';
        staff.acceptedAt = new Date();
        staff.invitationToken = undefined;
        staff.invitationTokenExpires = undefined;

        await staff.save();

        // Log audit event
        await AuditService.logUpdate(
            null, // System/Guest
            'AgentStaff',
            staff._id,
            oldStaffValues,
            staff.toJSON(),
            req,
            `Agent staff invitation accepted by ${staff.firstName} ${staff.lastName}`
        );

        // Send welcome email
        const frontEndUrl = getFrontendUrl();
        const loginLink = `${frontEndUrl}/login?role=AGENT`;
        await sendAgentStaffWelcomeEmail(staff.email, loginLink);
        
        // Notify Admins about staff registration
        const agent = await Agent.findById(staff.agent_id);
        emailService.sendAgentStaffRegistrationNotificationToAdmin(staff, agent).catch(err => 
            console.error(`[BackgroundEmail] Admin Notification Error: ${err.message}`)
        );
        notificationService.notifyAdminsAboutStaffRegistration(staff, agent).catch(err => 
            console.error(`[InAppNotification] Admin Notification Error: ${err.message}`)
        );

        res.status(200).json({
            success: true,
            message: 'Account activated successfully. You can now log in.'
        });

    } catch (error) {
        console.error('Error in acceptInvitation:', error);
        res.status(500).json({ success: false, message: 'Server error.' });
    }
};

/**
 * @desc    Validate agent team referral link
 * @route   GET /api/agent-staff/team-referral/:referralCode
 * @access  Public
 */
exports.getTeamReferralDetails = async (req, res) => {
    try {
        const referralCode = (req.params.referralCode || '').trim();

        if (!referralCode) {
            return res.status(400).json({ success: false, message: 'Referral code is required.' });
        }

        const agent = await Agent.findOne({
            uniqueId: referralCode,
            status: 'active',
            approvalStatus: 'approved',
            canLogin: { $ne: false }
        }).select('firstName lastName companyName uniqueId');

        if (!agent) {
            return res.status(404).json({
                success: false,
                message: 'This team invite link is invalid or no longer active.'
            });
        }

        res.status(200).json({
            success: true,
            data: {
                agentName: agent.companyName || agent.fullName || `${agent.firstName || ''} ${agent.lastName || ''}`.trim(),
                agentUniqueId: agent.uniqueId
            }
        });
    } catch (error) {
        console.error('Error in getTeamReferralDetails:', error);
        res.status(500).json({ success: false, message: 'Server error while validating team invite link.' });
    }
};

/**
 * @desc    Register team member using public referral link
 * @route   POST /api/agent-staff/team-register
 * @access  Public
 */
exports.registerTeamFromReferral = async (req, res) => {
    try {
        const { referralCode, firstName, lastName, email, password, phone } = req.body;
        
        if (!referralCode || !firstName || !lastName || !email || !password) {
            return res.status(400).json({ success: false, message: 'Please provide all required fields.' });
        }

        if (password.length < 8) {
            return res.status(400).json({ success: false, message: 'Password must be at least 8 characters long.' });
        }

        const agent = await Agent.findOne({
            uniqueId: referralCode.trim(),
            status: 'active',
            approvalStatus: 'approved',
            canLogin: { $ne: false }
        }).select('_id firstName lastName companyName uniqueId email');

        if (!agent) {
            return res.status(404).json({
                success: false,
                message: 'This team invite link is invalid or no longer active.'
            });
        }

        const emailLower = email.toLowerCase().trim();
        const existingUser = await User.findOne({ email: emailLower });
        const existingAgent = await Agent.findOne({ email: emailLower });
        const existingAgentStaff = await AgentStaff.findOne({ email: emailLower });

        if (existingUser || existingAgent || existingAgentStaff) {
            return res.status(400).json({ success: false, message: 'Email address is already in use.' });
        }

        const uniqueId = await generateStaffCode();

        const staff = await AgentStaff.create({
            agent_id: agent._id,
            createdBy: agent._id,
            firstName: firstName.trim(),
            lastName: lastName.trim(),
            email: emailLower,
            phone,
            password,
            uniqueId,
            role: 'AGENT_STAFF',
            status: 'active',
            acceptedAt: new Date(),
            invitedAt: new Date()
        });

        const frontEndUrl = getFrontendUrl();
        const loginLink = `${frontEndUrl}/login?role=AGENT`;
        
        // Send emails in background for near-zero registration delay
        sendAgentStaffWelcomeEmail(staff.email, loginLink).catch(err => 
            console.error(`[BackgroundEmail] Welcome Email Error: ${err.message}`)
        );

        // Notify referring agent about new team member registration using default layout
        if (agent.email) {
            emailService.sendTeamMemberRegistrationNotification(agent, staff).catch(err => 
                console.error(`[BackgroundEmail] Agent Notification Error: ${err.message}`)
            );
        }

        // Notify Admins about staff registration
        emailService.sendAgentStaffRegistrationNotificationToAdmin(staff, agent).catch(err => 
            console.error(`[BackgroundEmail] Admin Notification Error: ${err.message}`)
        );
        notificationService.notifyAdminsAboutStaffRegistration(staff, agent).catch(err => 
            console.error(`[InAppNotification] Admin Notification Error: ${err.message}`)
        );

        // Log audit event
        await AuditService.logCreate(
            null, // System/Guest
            'AgentStaff',
            staff._id,
            staff.toJSON(),
            req,
            `New team member ${firstName} ${lastName} registered via referral code ${referralCode}`
        );

        res.status(201).json({
            success: true,
            message: 'Team account created successfully. You can now log in.',
            data: {
                _id: staff._id,
                firstName: staff.firstName,
                lastName: staff.lastName,
                email: staff.email,
                uniqueId: staff.uniqueId,
                agentName: agent.companyName || `${agent.firstName || ''} ${agent.lastName || ''}`.trim()
            }
        });
    } catch (error) {
        console.error('Error in registerTeamFromReferral:', error);
        res.status(500).json({ success: false, message: 'Server error while creating team account.' });
    }
};


// ==========================================
// STAFF: Profile Management
// ==========================================

/**
 * @desc    Get staff profile
 * @route   GET /api/agent-staff/me
 * @access  Private (AGENT_STAFF only)
 */
exports.getAgentStaffProfile = async (req, res) => {
    try {
        const staff = await AgentStaff.findById(req.userId)
            .populate('agent_id', 'companyName fullName email phone countryCode')
            .select('-password');

        if (!staff) {
            return res.status(404).json({ success: false, message: 'AgentStaff profile not found.' });
        }

        // Get count of students added by this staff
        const studentCount = await Student.countDocuments({ addedBy: req.userId, addedByRole: 'AGENT_STAFF' });

        const staffObj = staff.toObject();
        staffObj.totalStudentsAdded = studentCount;

        res.status(200).json({
            success: true,
            data: staffObj
        });

    } catch (error) {
        console.error('Error in getAgentStaffProfile:', error);
        res.status(500).json({ success: false, message: 'Server error retrieving profile.' });
    }
};

/**
 * @desc    Update staff profile
 * @route   PUT /api/agent-staff/me
 * @access  Private (AGENT_STAFF only)
 */
exports.updateAgentStaffProfile = async (req, res) => {
    try {
        const { firstName, lastName, password } = req.body;

        const staff = await AgentStaff.findById(req.userId);
        if (!staff) {
            return res.status(404).json({ success: false, message: 'AgentStaff profile not found.' });
        }

        const oldStaffValues = staff.toJSON();
        if (firstName) staff.firstName = firstName;
        if (lastName) staff.lastName = lastName;
        if (req.body.phone !== undefined) staff.phone = req.body.phone;

        if (password && password.length >= 8) {
            staff.password = password;
        }

        // explicitly protecting email and agent_id from being updated via this route

        await staff.save();

        // Log audit event
        await AuditService.logUpdate(
            req.user,
            'AgentStaff',
            staff._id,
            oldStaffValues,
            staff.toJSON(),
            req,
            `Staff member ${staff.firstName} ${staff.lastName} updated their own profile`
        );

        res.status(200).json({
            success: true,
            message: 'Profile updated successfully.',
            data: {
                firstName: staff.firstName,
                lastName: staff.lastName,
                email: staff.email
            }
        });

    } catch (error) {
        console.error('Error in updateAgentStaffProfile:', error);
        res.status(500).json({ success: false, message: 'Server error updating profile.' });
    }
};

/**
 * @desc    Get all staff across all agents (For Admin)
 * @route   GET /api/agent-staff/admin/all
 * @access  Private (Admin, Super Admin)
 */
exports.getStaffForAdmin = async (req, res) => {
    try {
        const { agentId, country, state, city, activityStatus, authLetterStatus, search, fromDate, toDate, page = 1, limit = 10 } = req.query;
        const query = { deletedAt: null };

        // If user is a counsellor, only show staff of agents assigned to them
        if (req.userRole === 'COUNSELLOR') {
            const counsellor = await Counsellor.findById(req.userId).select('assignedAgents').lean();
            if (!counsellor || !counsellor.assignedAgents || counsellor.assignedAgents.length === 0) {
                return res.status(200).json({
                    success: true,
                    data: [],
                    pagination: { page: 1, limit: 10, total: 0, totalPages: 0 }
                });
            }
            query.agent_id = { $in: counsellor.assignedAgents };
        }

        if (fromDate || toDate) {
            query.createdAt = {};
            if (fromDate) query.createdAt.$gte = new Date(fromDate);
            if (toDate) {
                const endOfDay = new Date(toDate);
                endOfDay.setHours(23, 59, 59, 999);
                query.createdAt.$lte = endOfDay;
            }
        }

        if (agentId) {
            // Safe way to handle existing agent_id query (intersection)
            if (query.agent_id && query.agent_id.$in) {
                const assignedIds = query.agent_id.$in.map(id => id.toString());
                if (!assignedIds.includes(agentId.toString())) {
                    return res.status(200).json({
                        success: true,
                        data: [],
                        pagination: { page: 1, limit: 10, total: 0, totalPages: 0 }
                    });
                }
            }
            query.agent_id = agentId;
        }

        // Parent Agent Filters (Location, Status, etc.)
        if (country || state || city || activityStatus || authLetterStatus) {
            const agentQuery = { isDeleted: false };
            if (country) agentQuery.country = country;
            if (state) agentQuery.state = state;
            if (city) agentQuery.city = city;
            // Note: Agents model doesn't have activityStatus/authLetterStatus in schema, 
            // but keeping them if they are handled elsewhere or planned.
            if (activityStatus) agentQuery.activityStatus = activityStatus;
            if (authLetterStatus) agentQuery.authLetterStatus = authLetterStatus;

            const matchingAgents = await Agent.find(agentQuery).select('_id');
            const agentIds = matchingAgents.map(a => a._id);
            
            if (query.agent_id) {
                // Intersect with existing agent_id
                const currentIds = Array.isArray(query.agent_id.$in) 
                    ? query.agent_id.$in.map(id => id.toString())
                    : [query.agent_id.toString()];
                
                const filteredIds = agentIds.filter(id => currentIds.includes(id.toString()));
                if (filteredIds.length === 0) {
                    return res.status(200).json({ success: true, data: [], pagination: { page: 1, limit: 10, total: 0, totalPages: 0 } });
                }
                query.agent_id = { $in: filteredIds };
            } else {
                query.agent_id = { $in: agentIds };
            }
        }

        // Search logic (Global search across Staff and Parent Agent)
        if (search && search.trim()) {
            const escapedSearch = search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
            const searchRegex = new RegExp(escapedSearch, 'i');
            
            // Find parent agents matching the search
            const agentsMatchingSearch = await Agent.find({
                $or: [
                    { companyName: searchRegex },
                    { firstName: searchRegex },
                    { lastName: searchRegex },
                    { email: searchRegex },
                    { uniqueId: searchRegex }
                ]
            }).select('_id');
            const agentIdsMatchingSearch = agentsMatchingSearch.map(a => a._id);

            query.$or = [
                { firstName: searchRegex },
                { lastName: searchRegex },
                { email: searchRegex },
                { uniqueId: searchRegex },
                { agent_id: { $in: agentIdsMatchingSearch } }
            ];
        }

        const parsedPage = Math.max(parseInt(page, 10) || 1, 1);
        const parsedLimit = Math.max(parseInt(limit, 10) || 10, 1);
        const skip = (parsedPage - 1) * parsedLimit;

        const totalItems = await AgentStaff.countDocuments(query);
        const totalPages = Math.ceil(totalItems / parsedLimit);

        const staffList = await AgentStaff.find(query)
            .populate('agent_id', 'fullName companyName email uniqueId country state city phone firstName lastName')
            .sort('-createdAt')
            .skip(skip)
            .limit(parsedLimit)
            .select('-password')
            .lean();

        // Add student count to each staff member
        const staffWithStudentCount = await Promise.all(staffList.map(async (s) => {
            try {
                const studentCount = await Student.countDocuments({
                    addedBy: s._id,
                    addedByRole: 'AGENT_STAFF',
                    isDeleted: false
                });
                return {
                    ...s,
                    studentCount
                };
            } catch (err) {
                console.error(`Error counting students for staff ${s._id}:`, err);
                return { ...s, studentCount: 0 };
            }
        }));

        res.status(200).json({
            success: true,
            data: staffWithStudentCount,
            pagination: {
                page: parsedPage,
                limit: parsedLimit,
                total: totalItems,
                totalPages: totalPages
            }
        });

    } catch (error) {
        console.error('Error in getStaffForAdmin:', error);
        res.status(500).json({ 
            success: false, 
            message: 'Server error fetching staff list.', 
            error: error.message,
            stack: process.env.NODE_ENV === 'development' ? error.stack : undefined
        });
    }
};

/**
 * @desc    Directly create staff for an agent (Admin/Super Admin only)
 * @route   POST /api/agent-staff/admin/create-for-agent
 * @access  Private (Admin, Super Admin)
 */
exports.createAgentStaffByAdmin = async (req, res) => {
    try {
        const { agent_id, firstName, lastName, email, password, sendEmail = true } = req.body;

        if (!agent_id || !firstName || !email || !password) {
            return res.status(400).json({ success: false, message: 'Please provide all required fields.' });
        }

        if (password.length < 8) {
            return res.status(400).json({ success: false, message: 'Password must be at least 8 characters long.' });
        }

        // Check if agent exists
        const agent = await Agent.findById(agent_id);
        if (!agent) {
            return res.status(404).json({ success: false, message: 'Agent not found.' });
        }

        const emailLower = email.toLowerCase().trim();

        // Check if email already exists
        const existingUser = await User.findOne({ email: emailLower });
        const existingAgent = await Agent.findOne({ email: emailLower });
        const existingAgentStaff = await AgentStaff.findOne({ email: emailLower });

        if (existingUser || existingAgent || existingAgentStaff) {
            return res.status(400).json({ success: false, message: 'Email address is already in use.' });
        }

        // Generate staff unique ID
        const uniqueId = await generateStaffCode();

        // Create staff record
        // Note: hashing is handled by pre-save hook in the model
        const staff = await AgentStaff.create({
            agent_id,
            createdBy: req.userId, // Admin
            firstName: firstName.trim(),
            lastName: lastName ? lastName.trim() : null,
            email: emailLower,
            phone: req.body.phone || null,
            password: password,
            uniqueId,
            role: 'AGENT_STAFF',
            status: 'active',
            acceptedAt: new Date(),
            invitedAt: new Date()
        });

        if (sendEmail) {
            // Notify staff (Welcome Email)
            const frontEndUrl = getFrontendUrl();
            const loginLink = `${frontEndUrl}/login?role=AGENT`;
            
            sendAgentStaffWelcomeEmail(staff.email, loginLink).catch(err => 
                console.error(`[BackgroundEmail] Welcome Email Error (Admin Create): ${err.message}`)
            );

            // Notify referring agent
            if (agent.email) {
                emailService.sendTeamMemberRegistrationNotification(agent, staff).catch(err => 
                    console.error(`[BackgroundEmail] Agent Notification Error (Admin Create): ${err.message}`)
                );
            }
        }

        // Log audit event
        await AuditService.logCreate(
            req.user,
            'AgentStaff',
            staff._id,
            staff.toJSON(),
            req,
            `New team member ${firstName} ${lastName} created directly for agent ${agent.companyName || agent.fullName} by ${req.user.name || req.user.email} (Email Sent: ${sendEmail})`
        );

        res.status(201).json({
            success: true,
            message: 'Team account created successfully.',
            data: {
                _id: staff._id,
                firstName: staff.firstName,
                lastName: staff.lastName,
                email: staff.email,
                uniqueId: staff.uniqueId,
                agentName: agent.companyName || `${agent.firstName || ''} ${agent.lastName || ''}`.trim()
            }
        });

    } catch (error) {
        console.error('Error in createAgentStaffByAdmin:', error);
        res.status(500).json({ success: false, message: 'Server error while creating team account.' });
    }
};
