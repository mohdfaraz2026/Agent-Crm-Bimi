const express = require('express');
const router = express.Router();
const authorizationLetterController = require('../controllers/authorizationLetterController');
const authMiddleware = require('../middlewares/authMiddleware');
const { roleMiddleware, roles } = require('../middlewares/roleMiddleware');

// Admin only routes
router.post('/issue', authMiddleware, roleMiddleware(roles.ALL_ADMINS), authorizationLetterController.issueDocument);
router.get('/next-ref-no', authMiddleware, roleMiddleware(roles.ALL_ADMINS), authorizationLetterController.getNextRefNo);
router.get('/list', authMiddleware, roleMiddleware(roles.ALL_ADMINS), authorizationLetterController.getIssuedDocuments);
router.delete('/:id', authMiddleware, roleMiddleware(roles.ALL_ADMINS), authorizationLetterController.deleteIssuedDocument);

// Agent specific routes
router.get('/my-documents', authMiddleware, roleMiddleware(roles.AGENT_ONLY), authorizationLetterController.getMyDocuments);

module.exports = router;
