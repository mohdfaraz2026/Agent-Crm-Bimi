const express = require('express');
const router = express.Router();
const DashboardController = require('../controllers/dashboardController');
const authMiddleware = require('../middlewares/authMiddleware');
const { roleMiddleware, roles } = require('../middlewares/roleMiddleware');

/**
 * @route   GET /api/dashboard/admin
 * @desc    Get admin dashboard stats
 * @access  Private (Admin only)
 */
router.get('/admin', authMiddleware, roleMiddleware(roles.ALL_ADMINS), DashboardController.getAdminStats);

/**
 * @route   GET /api/dashboard/agent-performance
 * @desc    Get agent student performance statistics (Today, Week, Month, Year, etc.)
 * @access  Private (Admin only)
 */
router.get('/agent-performance', authMiddleware, roleMiddleware(roles.ALL_ADMINS), DashboardController.getAgentPerformance);
router.get('/agent-performance/export', authMiddleware, roleMiddleware(roles.ALL_ADMINS), DashboardController.exportAgentPerformance);

/**
 * @route   GET /api/dashboard/agent
 * @desc    Get agent dashboard stats (Students, Earnings, Applications)
 * @access  Private (Agent and Staff only)
 */
router.get('/agent', authMiddleware, roleMiddleware([...roles.AGENT_AND_STAFF, 'COUNSELLOR', 'COUNSELLOR_STAFF']), DashboardController.getAgentStats);

/**
 * @route   GET /api/dashboard/student
 * @desc    Get student dashboard stats (My applications)
 * @access  Private (Student only)
 */
router.get('/student', authMiddleware, roleMiddleware(roles.STUDENT_ONLY), DashboardController.getStudentStats);

module.exports = router;
