const express = require('express');
const router = express.Router();
const stageController = require('../controllers/stageController');
const authMiddleware = require('../middlewares/authMiddleware');
const { roleMiddleware, roles } = require('../middlewares/roleMiddleware');

// Public route for all authenticated users (to show dynamic stages in application)
router.get('/with-substages', authMiddleware, stageController.getStagesWithSubStages);

// Management routes require admin roles only
const managementRoles = [...roles.ALL_ADMINS];
router.use(authMiddleware);
router.use(roleMiddleware(managementRoles));

// Stage Routes
router.get('/', stageController.getAllStages);
router.post('/', stageController.createStage);
router.put('/reorder', stageController.reorderStages);
router.put('/:id', stageController.updateStage);
router.delete('/:id', stageController.deleteStage);

// Sub-Stage Routes
router.get('/sub-stages', stageController.getAllSubStages);
router.post('/sub-stages', stageController.createSubStage);
router.put('/sub-stages/reorder', stageController.reorderSubStages);
router.put('/sub-stages/:id', stageController.updateSubStage);
router.delete('/sub-stages/:id', stageController.deleteSubStage);

module.exports = router;
