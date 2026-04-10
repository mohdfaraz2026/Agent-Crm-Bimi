const express = require('express');
const router = express.Router();
const admissionLetterController = require('../controllers/admissionLetterController');
const authMiddleware = require('../middlewares/authMiddleware');
const { roleMiddleware, roles } = require('../middlewares/roleMiddleware');

// Admin only routes
router.post('/issue', authMiddleware, roleMiddleware(roles.ALL_ADMINS), admissionLetterController.issueDocument);
router.get('/list', authMiddleware, roleMiddleware(roles.ALL_ADMINS), admissionLetterController.getIssuedDocuments);
router.get('/next-ref-no', authMiddleware, roleMiddleware(roles.ALL_ADMINS), admissionLetterController.getNextRefNo);
router.get('/:id', authMiddleware, roleMiddleware(roles.ALL_ADMINS), admissionLetterController.getIssuedDocumentById);
router.delete('/:id', authMiddleware, roleMiddleware(roles.ALL_ADMINS), admissionLetterController.deleteIssuedDocument);

module.exports = router;
