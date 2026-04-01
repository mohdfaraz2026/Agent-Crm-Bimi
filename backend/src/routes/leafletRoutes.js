const express = require('express');
const router = express.Router();
const LeafletController = require('../controllers/leafletController');
const authMiddleware = require('../middlewares/authMiddleware');
const { roleMiddleware, roles } = require('../middlewares/roleMiddleware');
const documentUpload = require('../middlewares/documentUploadMiddleware');

// Stats
router.get('/stats', authMiddleware, LeafletController.getStats);

// Leaflet Types
router.get(
  '/types/trash',
  authMiddleware,
  roleMiddleware(roles.SUPER_ADMIN_ONLY),
  (req, res, next) => {
    req.query.onlyDeleted = 'true';
    next();
  },
  LeafletController.getAllLeafletTypes
);
router.get('/types', authMiddleware, LeafletController.getAllLeafletTypes);
router.post('/types', authMiddleware, roleMiddleware(roles.ALL_ADMINS), LeafletController.createLeafletType);
router.put('/types/:id', authMiddleware, roleMiddleware(roles.ALL_ADMINS), LeafletController.updateLeafletType);
router.delete('/types/:id', authMiddleware, roleMiddleware(roles.ALL_ADMINS), LeafletController.deleteLeafletType);
router.put('/types/:id/restore', authMiddleware, roleMiddleware(roles.SUPER_ADMIN_ONLY), LeafletController.restoreLeafletType);
router.delete('/types/:id/permanent', authMiddleware, roleMiddleware(roles.SUPER_ADMIN_ONLY), LeafletController.permanentlyDeleteLeafletType);

// Leaflets / Documents
router.get(
  '/trash',
  authMiddleware,
  roleMiddleware(roles.SUPER_ADMIN_ONLY),
  (req, res, next) => {
    req.query.onlyDeleted = 'true';
    next();
  },
  LeafletController.getAllLeaflets
);
router.get('/', authMiddleware, LeafletController.getAllLeaflets);
router.get('/up/:upId', authMiddleware, LeafletController.getLeafletsByUP);
router.post('/up/:upId', authMiddleware, roleMiddleware(roles.ALL_ADMINS), documentUpload.single('file'), LeafletController.createLeaflet);
router.put('/:id', authMiddleware, roleMiddleware(roles.ALL_ADMINS), documentUpload.single('file'), LeafletController.updateLeaflet);
router.delete('/:id', authMiddleware, roleMiddleware(roles.ALL_ADMINS), LeafletController.deleteLeaflet);
router.put('/:id/restore', authMiddleware, roleMiddleware(roles.SUPER_ADMIN_ONLY), LeafletController.restoreLeaflet);
router.delete('/:id/permanent', authMiddleware, roleMiddleware(roles.SUPER_ADMIN_ONLY), LeafletController.permanentlyDeleteLeaflet);

module.exports = router;
