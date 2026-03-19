const express = require('express');
const router = express.Router();
const DocumentTemplateController = require('../controllers/documentTemplateController');
const authMiddleware = require('../middlewares/authMiddleware');
const { roleMiddleware } = require('../middlewares/roleMiddleware');
const { USER_ROLES } = require('../utils/constants');

// Apply protection to all routes
router.use(authMiddleware);
router.use(roleMiddleware([USER_ROLES.SUPER_ADMIN, USER_ROLES.ADMIN]));

router.get('/', DocumentTemplateController.getAllTemplates);
router.get('/:name', DocumentTemplateController.getTemplateByName);
router.post('/upsert', DocumentTemplateController.upsertTemplate);
router.delete('/:id', DocumentTemplateController.deleteTemplate);

module.exports = router;
