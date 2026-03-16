const express = require('express');
const router = express.Router();
const termController = require('../controllers/termController');
const authMiddleware = require('../middlewares/authMiddleware');
const { roleMiddleware, roles } = require('../middlewares/roleMiddleware');

/**
 * Public Route: Get Terms
 */
router.get('/', termController.getTerms);

/**
 * Protected Routes: Create/Update Terms
 * Access: Super Admin and Admin only
 */
router.post('/', 
    authMiddleware, 
    roleMiddleware(roles.ADMIN_AND_SUPER_ADMIN), 
    termController.updateTerms
);

module.exports = router;
