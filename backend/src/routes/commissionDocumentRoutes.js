const express = require('express');
const router = express.Router();
const CommissionDocumentController = require('../controllers/commissionDocumentController');
const authMiddleware = require('../middlewares/authMiddleware');
const { roleMiddleware, roles } = require('../middlewares/roleMiddleware');
const upload = require('../middlewares/documentUploadMiddleware');

// Basic GET route is accessible to all authenticated users (filtered in controller)
router.get('/', authMiddleware, CommissionDocumentController.getAllDocuments);
router.get(
  '/trash',
  authMiddleware,
  roleMiddleware(roles.SUPER_ADMIN_ONLY),
  (req, res, next) => {
    req.query.onlyDeleted = 'true';
    next();
  },
  CommissionDocumentController.getAllDocuments
);

// Admin-only routes
router.use(authMiddleware);
router.use(roleMiddleware(roles.ALL_ADMINS));

router.post('/:upId', upload.single('file'), CommissionDocumentController.uploadDocument);
router.delete('/:id', CommissionDocumentController.deleteDocument);
router.put('/:id/restore', roleMiddleware(roles.SUPER_ADMIN_ONLY), CommissionDocumentController.restoreDocument);
router.delete('/:id/permanent', roleMiddleware(roles.SUPER_ADMIN_ONLY), CommissionDocumentController.permanentlyDeleteDocument);

module.exports = router;
