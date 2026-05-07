const express = require('express');
const router = express.Router();
const StudentController = require('../controllers/studentController');
const authMiddleware = require('../middlewares/authMiddleware');
const { roleMiddleware, roles } = require('../middlewares/roleMiddleware');
const { body } = require('express-validator');
const multer = require('multer');
const path = require('path');

const validateRequest = (req, res, next) => {
  const { validationResult } = require('express-validator');
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(422).json({ success: false, message: 'Validation failed', errors: errors.array() });
  }
  next();
};

const documentUpload = require('../middlewares/documentUploadMiddleware');

router.get('/', authMiddleware, StudentController.getAllStudents);
router.get('/locations/unique', authMiddleware, StudentController.getUniqueLocations);
router.get(
  '/trash',
  authMiddleware,
  roleMiddleware(roles.SUPER_ADMIN_ONLY),
  (req, res, next) => {
    req.query.onlyDeleted = 'true';
    next();
  },
  StudentController.getAllStudents
);

// Get current student's own profile (must be before /:id route)
router.get('/me', authMiddleware, StudentController.getMyProfile);

// Update current student's own profile
router.put('/me', authMiddleware, StudentController.updateMyProfile);

// Bulk Update Data (Admin/Super Admin only) - Must be before /:id route
router.get(
  '/bulk/unique-values',
  authMiddleware,
  roleMiddleware(roles.ALL_ADMINS),
  StudentController.getBulkUniqueValues
);
router.get(
  '/bulk/update-count',
  authMiddleware,
  roleMiddleware(roles.ALL_ADMINS),
  StudentController.getBulkUpdateCount
);
router.post(
  '/bulk/update-data',
  authMiddleware,
  roleMiddleware(roles.ALL_ADMINS),
  StudentController.bulkUpdateStudentData
);

router.get(
  '/bulk/possible-partners',
  authMiddleware,
  roleMiddleware(roles.ALL_ADMINS),
  StudentController.getAllPossiblePartners
);

router.get(
  '/bulk/recruitment-partner-history',
  authMiddleware,
  roleMiddleware(roles.ALL_ADMINS),
  StudentController.getRecruitmentPartnerHistory
);

router.put(
  '/:id/recruitment-partner',
  authMiddleware,
  roleMiddleware(roles.ALL_ADMINS),
  StudentController.changeRecruitmentPartner
);

router.post(
  '/create-for-agent',
  authMiddleware,
  roleMiddleware(roles.ALL_ADMINS),
  StudentController.createStudentForAgent
);

router.get('/:id', authMiddleware, StudentController.getStudentById);

router.post(
  '/',
  authMiddleware,
  [
    body('firstName').trim().notEmpty().withMessage('First name is required'),
    body('lastName').trim().optional({ checkFalsy: true }),
    body('email').isEmail().withMessage('Valid email is required'),
    body('password').optional().isLength({ min: 6 }).withMessage('Password must be at least 6 characters'),
  ],
  validateRequest,
  StudentController.createStudent
);

router.put('/:id', authMiddleware, StudentController.updateStudent);
router.put('/:id/payment-overrides', authMiddleware, StudentController.updatePaymentOverrides);
router.get('/:id/fee-payments', authMiddleware, StudentController.getFeePayments);
router.post('/:id/fee-payments', authMiddleware, documentUpload.single('receipt'), StudentController.createFeePayment);
router.delete('/:id/fee-payments/:paymentId', authMiddleware, StudentController.deleteFeePayment);
router.get('/:id/agent-payouts', authMiddleware, StudentController.getAgentPayouts);
router.post('/:id/agent-payouts', authMiddleware, documentUpload.single('receipt'), StudentController.createAgentPayout);
router.put('/:id/agent-payouts/:payoutId', authMiddleware, documentUpload.single('receipt'), StudentController.updateAgentPayout);
router.delete('/:id/agent-payouts/:payoutId', authMiddleware, StudentController.deleteAgentPayout);

router.delete(
  '/:id',
  authMiddleware,
  roleMiddleware([...roles.ALL_ADMINS, ...roles.AGENT_AND_STAFF]),
  StudentController.deleteStudent
);
router.put(
  '/:id/restore',
  authMiddleware,
  roleMiddleware(roles.SUPER_ADMIN_ONLY),
  StudentController.restoreStudent
);
router.delete(
  '/:id/permanent',
  authMiddleware,
  roleMiddleware(roles.SUPER_ADMIN_ONLY),
  StudentController.permanentlyDeleteStudent
);

// --- Student Document Management (Parity with Agents) ---

// Self-service (Student role)
router.post(
  '/me/documents',
  authMiddleware,
  documentUpload.single('file'),
  StudentController.uploadMyDocument
);

router.delete(
  '/me/documents/:documentName',
  authMiddleware,
  StudentController.deleteMyDocument
);

// Admin/AgentStaff/Agent service
router.post(
  '/:id/documents',
  authMiddleware,
  documentUpload.single('file'),
  StudentController.uploadDocument
);

router.delete(
  '/:id/documents/:documentName',
  authMiddleware,
  StudentController.deleteDocument
);

// Bulk upload
const docFields = [
  { name: 'photo', maxCount: 1 },
  { name: 'idProof', maxCount: 1 },
  { name: 'marksheet_10', maxCount: 1 },
  { name: 'marksheet_12', maxCount: 1 },
  { name: 'resume', maxCount: 1 },
  { name: 'degreeCertificate', maxCount: 1 },
  { name: 'identity_proof', maxCount: 1 },
];

router.post(
  '/:id/documents/bulk',
  authMiddleware,
  documentUpload.fields(docFields),
  StudentController.uploadBulkDocuments
);

module.exports = router;
