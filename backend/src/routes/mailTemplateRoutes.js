const express = require('express');
const router = express.Router();
const mailTemplateController = require('../controllers/mailTemplateController');
const authMiddleware = require('../middlewares/authMiddleware');
const { roleMiddleware, roles } = require('../middlewares/roleMiddleware');

router.use(authMiddleware);
router.use(roleMiddleware(roles.ALL_ADMINS));

router.get('/', mailTemplateController.getTemplates);
router.get('/:id', mailTemplateController.getTemplateById);
router.post('/', mailTemplateController.createTemplate);
router.put('/:id', mailTemplateController.updateTemplate);
router.delete('/:id', mailTemplateController.deleteTemplate);

module.exports = router;
