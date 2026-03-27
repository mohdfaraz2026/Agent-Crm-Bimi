const express = require('express');
const router = express.Router();
const agentSourceController = require('../controllers/agentSourceController');
const authMiddleware = require('../middlewares/authMiddleware');
const { roleMiddleware, roles } = require('../middlewares/roleMiddleware');

router.use(authMiddleware);

// Read route for admins only
router.get('/', roleMiddleware(roles.ALL_ADMINS), agentSourceController.getAllAgentSources);

// Management routes require admin roles only
router.use(roleMiddleware(roles.ALL_ADMINS));

router.post('/', agentSourceController.createAgentSource);
router.put('/reorder', agentSourceController.reorderAgentSources);
router.put('/:id', agentSourceController.updateAgentSource);
router.delete('/:id', agentSourceController.deleteAgentSource);

module.exports = router;
