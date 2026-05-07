const express = require('express');
const router = express.Router();
const ApplicationController = require('../controllers/applicationController');
const authMiddleware = require('../middlewares/authMiddleware');
const { roleMiddleware, roles } = require('../middlewares/roleMiddleware');
const { body } = require('express-validator');
const multer = require('multer');
const path = require('path');
const fs = require('fs');

// Shared multer helper for document uploads
const createDiskStorage = (prefix) => multer.diskStorage({
  destination: function (req, file, cb) {
    const tempDir = path.join(__dirname, '../../uploads/temp');
    if (!fs.existsSync(tempDir)) fs.mkdirSync(tempDir, { recursive: true });
    cb(null, tempDir);
  },
  filename: function (req, file, cb) {
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
    cb(null, `${prefix}-${uniqueSuffix}${path.extname(file.originalname)}`);
  }
});
const documentFileFilter = (req, file, cb) => {
  const allowed = ['image/jpeg', 'image/jpg', 'image/png', 'application/pdf'];
  if (allowed.includes(file.mimetype)) cb(null, true);
  else cb(new Error('Only JPG, PNG, PDF files are allowed'), false);
};
const paymentUpload = multer({ storage: createDiskStorage('pay'), limits: { fileSize: 10 * 1024 * 1024 }, fileFilter: documentFileFilter });
const visaLetterUpload = multer({ storage: createDiskStorage('visa'), limits: { fileSize: 10 * 1024 * 1024 }, fileFilter: documentFileFilter });
const offerLetterUpload = multer({ storage: createDiskStorage('offer'), limits: { fileSize: 10 * 1024 * 1024 }, fileFilter: documentFileFilter });
const admissionLetterUpload = multer({ storage: createDiskStorage('admission'), limits: { fileSize: 10 * 1024 * 1024 }, fileFilter: documentFileFilter });

const validateRequest = (req, res, next) => {
  const { validationResult } = require('express-validator');
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(422).json({ success: false, message: 'Validation failed', errors: errors.array() });
  }
  next();
};

// ── Static routes first (before :id param routes) ──

/**
 * @route   GET /api/applications/pending-students
 * @desc    Get students without any applications
 * @access  Private (Agent, Admin)
 */
router.get('/pending-students', authMiddleware, ApplicationController.getPendingStudents);

/**
 * @route   GET /api/applications/applied-students
 * @desc    Get students with existing applications
 * @access  Private (Agent, Admin)
 */
router.get('/applied-students', authMiddleware, ApplicationController.getAppliedStudents);

/**
 * @route   GET /api/applications/student/:studentId
 * @desc    Get all applications for a specific student
 * @access  Private
 */
router.get('/student/:studentId', authMiddleware, ApplicationController.getStudentApplications);

/**
 * @route   GET /api/applications/filter-options
 * @desc    Get dynamic filter options based on existing data
 * @access  Private
 */
router.get('/filter-options', authMiddleware, ApplicationController.getFilterOptions);

/**
 * @route   GET /api/applications/trash
 * @desc    Get deleted applications (trash)
 * @access  Private (Super Admin only)
 */
router.get(
  '/trash',
  authMiddleware,
  roleMiddleware(roles.SUPER_ADMIN_ONLY),
  (req, res, next) => {
    req.query.onlyDeleted = 'true';
    next();
  },
  ApplicationController.getApplications
);

/**
 * @route   GET /api/applications
 * @desc    Get all applications (filtered by role)
 * @access  Private
 */
router.get('/', authMiddleware, ApplicationController.getApplications);

/**
 * @route   PUT /api/applications/assign-counsellor
 * @desc    Bulk assign selected applications to a counsellor
 * @access  Private (Admin, Super Admin)
 */
router.put(
  '/assign-counsellor',
  authMiddleware,
  roleMiddleware(roles.ADMIN_AND_SUPER_ADMIN),
  [
    body('counsellorId').notEmpty().withMessage('Counsellor ID is required'),
    body('applicationIds').isArray({ min: 1 }).withMessage('applicationIds must be a non-empty array'),
  ],
  validateRequest,
  ApplicationController.assignCounsellorToApplications
);

/**
 * @route   POST /api/applications
 * @desc    Create new application
 * @access  Private (Agent, Admin)
 */
router.post(
  '/',
  authMiddleware,
  [
    body('studentId').notEmpty().withMessage('Student ID is required'),
    body('programId').notEmpty().withMessage('Program ID is required'),
    body('programSnapshot').isObject().withMessage('Program details snapshot is required'),
  ],
  validateRequest,
  ApplicationController.createApplication
);

// ── Param routes ──


/**
 * @route   DELETE /api/applications/:id/counsellors/:counsellorId
 * @desc    Unassign counsellor from an application
 * @access  Private (Admin, Super Admin)
 */
router.delete(
  '/:id/counsellors/:counsellorId',
  authMiddleware,
  roleMiddleware(roles.ADMIN_AND_SUPER_ADMIN),
  ApplicationController.unassignCounsellorFromApplication
);

/**
 * @route   GET /api/applications/:id
 * @desc    Get single application by ID
 * @access  Private
 */
router.get('/:id', authMiddleware, ApplicationController.getApplicationById);

/**
 * @route   DELETE /api/applications/:id
 * @desc    Delete application (only if not paid)
 * @access  Private
 */
router.delete(
  '/:id',
  authMiddleware,
  roleMiddleware([...roles.ALL_ADMINS, ...roles.AGENT_AND_STAFF]),
  ApplicationController.deleteApplication
);

/**
 * @route   PUT /api/applications/:id/restore
 * @desc    Restore trashed application
 * @access  Private (Super Admin only)
 */
router.put(
  '/:id/restore',
  authMiddleware,
  roleMiddleware(roles.SUPER_ADMIN_ONLY),
  ApplicationController.restoreApplication
);

/**
 * @route   DELETE /api/applications/:id/permanent
 * @desc    Permanently delete trashed application
 * @access  Private (Super Admin only)
 */
router.delete(
  '/:id/permanent',
  authMiddleware,
  roleMiddleware(roles.SUPER_ADMIN_ONLY),
  ApplicationController.permanentlyDeleteApplication
);

/**
 * @route   PUT /api/applications/:id/status
 * @desc    Update application payment status
 * @access  Private (Admin, SuperAdmin, Counsellor)
 */
router.put(
  '/:id/status',
  authMiddleware,
  roleMiddleware(['SUPER_ADMIN', 'ADMIN', 'COUNSELLOR']),
  [
    body('status').notEmpty().isIn(['paid', 'unpaid', 'cancelled']).withMessage('Status must be paid, unpaid, or cancelled'),
  ],
  validateRequest,
  ApplicationController.updateApplicationStatus
);
/**
 * @route   PUT /api/applications/:id/program-details
 * @desc    Update program details snapshot for application
 * @access  Private (Admin, SuperAdmin, Counsellor)
 */
router.put(
  '/:id/program-details',
  authMiddleware,
  roleMiddleware(['SUPER_ADMIN', 'ADMIN', 'COUNSELLOR']),
  ApplicationController.updateProgramDetails
);

/**
 * @route   PUT /api/applications/:id/stage
 * @desc    Update application stage
 * @access  Private (Admin, SuperAdmin, Counsellor)
 */
router.put(
  '/:id/stage',
  authMiddleware,
  roleMiddleware(['SUPER_ADMIN', 'ADMIN', 'COUNSELLOR']),
  [
    body('stageId').notEmpty().withMessage('stageId is required'),
  ],
  validateRequest,
  ApplicationController.updateApplicationStage
);

/**
 * @route   POST /api/applications/:id/send-mail
 * @desc    Send email for an application
 * @access  Private
 */
router.post(
  '/:id/send-mail',
  authMiddleware,
  [
    body('sentTo').notEmpty().isEmail().withMessage('Valid recipient email is required'),
    body('messageBody').notEmpty().withMessage('Message body is required'),
  ],
  validateRequest,
  ApplicationController.sendApplicationMail
);
/**
 * @route   PUT /api/applications/:id/pay
 * @desc    Update payment with proof files
 * @access  Private
 */
router.put(
  '/:id/pay',
  authMiddleware,
  paymentUpload.array('paymentProof', 5),
  ApplicationController.updatePayment
);

/**
 * @route   PUT /api/applications/:id/visa-letter
 * @desc    Upload visa letter documents for application
 * @access  Private
 */
router.put(
  '/:id/visa-letter',
  authMiddleware,
  visaLetterUpload.array('visaLetter', 5),
  ApplicationController.uploadVisaLetter
);

/**
 * @route   PUT /api/applications/:id/offer-letter
 * @desc    Upload offer letter documents for application
 * @access  Private
 */
router.put(
  '/:id/offer-letter',
  authMiddleware,
  offerLetterUpload.array('offerLetter', 5),
  ApplicationController.uploadOfferLetter
);

/**
 * @route   PUT /api/applications/:id/admission-letter
 * @desc    Upload admission letter documents for application
 * @access  Private
 */
router.put(
  '/:id/admission-letter',
  authMiddleware,
  admissionLetterUpload.array('admissionLetter', 5),
  ApplicationController.uploadAdmissionLetter
);

/**
 * @route   DELETE /api/applications/:id/admission-letter
 * @desc    Remove admission letter from application
 * @access  Private (Admin, SuperAdmin)
 */
router.delete(
  '/:id/admission-letter',
  authMiddleware,
  roleMiddleware(roles.ADMIN_AND_SUPER_ADMIN),
  ApplicationController.removeAdmissionLetter
);

module.exports = router;
