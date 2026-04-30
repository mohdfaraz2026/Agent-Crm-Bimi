const express = require('express');
const router = express.Router();
const subAgentAuthLetterController = require('../controllers/subAgentAuthorizationLetterController');
const authMiddleware = require('../middlewares/authMiddleware');
const { roleMiddleware } = require('../middlewares/roleMiddleware');

// Protect all routes
router.use(authMiddleware);

/**
 * @route   POST /api/sub-agent-authorization-letters/issue
 * @desc    Issue a new sub-agent authorization letter
 * @access  Private (Admin/SuperAdmin)
 */
router.post(
    '/issue',
    roleMiddleware(['SUPER_ADMIN', 'ADMIN']),
    subAgentAuthLetterController.issueDocument
);

/**
 * @route   GET /api/sub-agent-authorization-letters/list
 * @desc    Get all issued sub-agent authorization letters
 * @access  Private (Admin/SuperAdmin)
 */
router.get(
    '/list',
    roleMiddleware(['SUPER_ADMIN', 'ADMIN']),
    subAgentAuthLetterController.getIssuedDocuments
);

/**
 * @route   DELETE /api/sub-agent-authorization-letters/:id
 * @desc    Delete a sub-agent authorization letter
 * @access  Private (Admin/SuperAdmin)
 */
router.delete(
    '/:id',
    roleMiddleware(['SUPER_ADMIN', 'ADMIN']),
    subAgentAuthLetterController.deleteIssuedDocument
);

/**
 * @route   GET /api/sub-agent-authorization-letters/next-ref
 * @desc    Get the next available reference number
 * @access  Private (Admin/SuperAdmin)
 */
router.get(
    '/next-ref',
    roleMiddleware(['SUPER_ADMIN', 'ADMIN']),
    subAgentAuthLetterController.getNextRefNo
);

/**
 * @route   GET /api/sub-agent-authorization-letters/my-letter
 * @desc    Get latest authorization letter for logged-in sub-agent
 * @access  Private (Agent Staff)
 */
router.get(
    '/my-letter',
    roleMiddleware(['AGENT_STAFF']),
    subAgentAuthLetterController.getMyAuthorizationLetter
);

module.exports = router;
