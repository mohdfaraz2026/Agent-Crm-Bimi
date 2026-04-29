const express = require('express');
const router = express.Router();
const agentStaffController = require('../controllers/agentStaffController');
const authMiddleware = require('../middlewares/authMiddleware');
const { roleMiddleware, roles } = require('../middlewares/roleMiddleware');
const { body, validationResult } = require('express-validator');

// Validation middleware
const validateRequest = (req, res, next) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
        return res.status(422).json({
            success: false,
            message: 'Validation failed',
            errors: errors.array(),
        });
    }
    next();
};

// ==========================================
// PUBLIC ROUTES
// ==========================================

// Get invitation details via token
router.get('/invitation/:token', agentStaffController.getInvitationDetails);

// Validate team referral link
router.get('/team-referral/:referralCode', agentStaffController.getTeamReferralDetails);

// Accept invitation & set password
router.post(
    '/accept-invitation',
    [
        body('token').notEmpty().withMessage('Token is required'),
        body('password').isLength({ min: 8 }).withMessage('Password must be at least 8 characters')
    ],
    validateRequest,
    agentStaffController.acceptInvitation
);

// Register team member from public referral link
router.post(
    '/team-register',
    [
        body('referralCode').trim().notEmpty().withMessage('Referral code is required'),
        body('firstName').trim().notEmpty().withMessage('First Name is required'),
        body('lastName').trim().notEmpty().withMessage('Last Name is required'),
        body('email').isEmail().withMessage('Valid email is required'),
        body('password').isLength({ min: 8 }).withMessage('Password must be at least 8 characters')
    ],
    validateRequest,
    agentStaffController.registerTeamFromReferral
);

// ==========================================
// PRIVATE ROUTES
// ==========================================

// Admin Actions (ADMIN/SUPER_ADMIN only)
router.get('/admin/all', authMiddleware, roleMiddleware(roles.ALL_ADMINS), agentStaffController.getStaffForAdmin);
router.post('/admin/create-for-agent', authMiddleware, roleMiddleware(roles.ALL_ADMINS), agentStaffController.createAgentStaffByAdmin);

// AgentStaff Profile Management (AGENT_STAFF only)
router.get('/me', authMiddleware, roleMiddleware(roles.AGENT_STAFF_ONLY), agentStaffController.getAgentStaffProfile);
router.put(
    '/me',
    authMiddleware,
    roleMiddleware(roles.AGENT_STAFF_ONLY),
    [
        body('firstName').optional().trim().notEmpty().withMessage('First Name cannot be empty'),
        body('lastName').optional().trim().notEmpty().withMessage('Last Name cannot be empty'),
        body('password').optional().isLength({ min: 8 }).withMessage('Password must be at least 8 characters')
    ],
    validateRequest,
    agentStaffController.updateAgentStaffProfile
);

// Agent Management (AGENT only)
router.post(
    '/invite',
    authMiddleware,
    roleMiddleware(roles.AGENT_ONLY),
    [
        body('firstName').trim().notEmpty().withMessage('First Name is required'),
        body('lastName').trim().notEmpty().withMessage('Last Name is required'),
        body('email').isEmail().withMessage('Valid email is required')
    ],
    validateRequest,
    agentStaffController.inviteAgentStaff
);
router.get('/', authMiddleware, roleMiddleware(roles.AGENT_ONLY), agentStaffController.getAgentStaffList);
router.put('/:id', authMiddleware, roleMiddleware(roles.AGENT_ONLY), agentStaffController.updateAgentStaff);
router.put('/:id/status', authMiddleware, roleMiddleware(roles.AGENT_ONLY), agentStaffController.toggleAgentStaffStatus);
router.delete('/:id', authMiddleware, roleMiddleware([...roles.ALL_ADMINS, ...roles.AGENT_ONLY]), agentStaffController.deleteAgentStaff);

module.exports = router;
