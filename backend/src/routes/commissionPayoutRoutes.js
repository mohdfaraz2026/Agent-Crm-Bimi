const express = require('express');
const router = express.Router();
const CommissionPayoutController = require('../controllers/commissionPayoutController');
const authMiddleware = require('../middlewares/authMiddleware');
const { roleMiddleware, roles } = require('../middlewares/roleMiddleware');
const { upload } = require('../config/multer');

// All commission payout routes require authentication
// Improvement #5: Role-based security — only SUPER_ADMIN and ADMIN can access

// GET /api/commission-payouts/pending — list pending payouts grouped by agent
router.get(
    '/pending',
    authMiddleware,
    roleMiddleware([...roles.ALL_ADMINS, ...roles.AGENT_AND_STAFF]),
    CommissionPayoutController.getPendingPayouts
);

// POST /api/commission-payouts/pay/:applicationId — process a commission payout
router.post(
    '/pay/:applicationId',
    authMiddleware,
    roleMiddleware(roles.ALL_ADMINS),
    upload.single('invoice'),
    CommissionPayoutController.processPayment
);

// GET /api/commission-payouts/paid — list paid payouts grouped by agent
router.get(
    '/paid',
    authMiddleware,
    roleMiddleware([...roles.ALL_ADMINS, ...roles.AGENT_AND_STAFF]),
    CommissionPayoutController.getPaidPayouts
);

// GET /api/commission-payouts/invoice/:payoutId — get invoice data for PDF generation
router.get(
    '/invoice/:payoutId',
    authMiddleware,
    roleMiddleware([...roles.ALL_ADMINS, ...roles.AGENT_AND_STAFF]),
    CommissionPayoutController.getInvoice
);

// GET /api/commission-payouts/invoice-file/:payoutId — serve the uploaded invoice file
router.get(
    '/invoice-file/:payoutId',
    authMiddleware,
    roleMiddleware([...roles.ALL_ADMINS, ...roles.AGENT_AND_STAFF]),
    CommissionPayoutController.getInvoiceFile
);

module.exports = router;
