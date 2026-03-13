const express = require('express');
const router = express.Router();
const CommissionDocumentController = require('../controllers/commissionDocumentController');
const authMiddleware = require('../middlewares/authMiddleware');
const { roleMiddleware, roles } = require('../middlewares/roleMiddleware');
const upload = require('../middlewares/documentUploadMiddleware');

// Basic GET route is accessible to all authenticated users (filtered in controller)
router.get('/', authMiddleware, CommissionDocumentController.getAllDocuments);

// Admin-only routes
router.use(authMiddleware);
router.use(roleMiddleware(roles.ALL_ADMINS));

router.post('/:upId', upload.single('file'), CommissionDocumentController.uploadDocument);
router.delete('/:id', CommissionDocumentController.deleteDocument);

module.exports = router;
