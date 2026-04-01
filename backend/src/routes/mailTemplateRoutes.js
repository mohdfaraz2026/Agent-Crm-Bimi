const express = require('express');
const router = express.Router();
const mailTemplateController = require('../controllers/mailTemplateController');
const authMiddleware = require('../middlewares/authMiddleware');
const { roleMiddleware, roles } = require('../middlewares/roleMiddleware');

router.use(authMiddleware);
router.use(roleMiddleware(roles.ALL_ADMINS));

router.get(
  '/trash',
  roleMiddleware(roles.SUPER_ADMIN_ONLY),
  (req, res, next) => {
    req.query.onlyDeleted = 'true';
    next();
  },
  mailTemplateController.getTemplates
);
router.get('/', mailTemplateController.getTemplates);
router.get('/:id', mailTemplateController.getTemplateById);
router.post('/', mailTemplateController.createTemplate);
router.put('/:id', mailTemplateController.updateTemplate);
router.delete('/:id', mailTemplateController.deleteTemplate);
router.put('/:id/restore', roleMiddleware(roles.SUPER_ADMIN_ONLY), mailTemplateController.restoreTemplate);
router.delete(
  '/:id/permanent',
  roleMiddleware(roles.SUPER_ADMIN_ONLY),
  mailTemplateController.permanentlyDeleteTemplate
);

module.exports = router;
