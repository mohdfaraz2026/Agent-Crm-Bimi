const express = require('express');
const router = express.Router();
const LeafletController = require('../controllers/leafletController');
const authMiddleware = require('../middlewares/authMiddleware');
const { roleMiddleware, roles } = require('../middlewares/roleMiddleware');
const documentUpload = require('../middlewares/documentUploadMiddleware');

// Stats
router.get('/stats', authMiddleware, LeafletController.getStats);

// Leaflet Types
router.get('/types', authMiddleware, LeafletController.getAllLeafletTypes);
router.post('/types', authMiddleware, roleMiddleware(roles.ALL_ADMINS), LeafletController.createLeafletType);
router.put('/types/:id', authMiddleware, roleMiddleware(roles.ALL_ADMINS), LeafletController.updateLeafletType);
router.delete('/types/:id', authMiddleware, roleMiddleware(roles.ALL_ADMINS), LeafletController.deleteLeafletType);

// Leaflets / Documents
router.get('/', authMiddleware, LeafletController.getAllLeaflets);
router.get('/up/:upId', authMiddleware, LeafletController.getLeafletsByUP);
router.post('/up/:upId', authMiddleware, roleMiddleware(roles.ALL_ADMINS), documentUpload.single('file'), LeafletController.createLeaflet);
router.put('/:id', authMiddleware, roleMiddleware(roles.ALL_ADMINS), documentUpload.single('file'), LeafletController.updateLeaflet);
router.delete('/:id', authMiddleware, roleMiddleware(roles.ALL_ADMINS), LeafletController.deleteLeaflet);

module.exports = router;
