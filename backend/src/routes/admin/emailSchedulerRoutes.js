const express = require('express');
const router = express.Router();
const emailSchedulerController = require('../../controllers/admin/emailSchedulerController');
const authMiddleware = require('../../middlewares/authMiddleware');
const { roleMiddleware, roles } = require('../../middlewares/roleMiddleware');

// Public preview route (no auth needed - for browser testing only)
router.get('/preview-email', emailSchedulerController.previewEmail);

// All routes below are protected and restricted to admin
router.use(authMiddleware);
router.use(roleMiddleware(roles.ALL_ADMINS));

router.post('/filter-agents', emailSchedulerController.filterAgents);
router.post('/generate-chunks', emailSchedulerController.generateChunks);
router.post('/schedule', emailSchedulerController.scheduleEmails);
router.post('/schedule-single', emailSchedulerController.scheduleSingleEmail);
router.get('/schedules', emailSchedulerController.getSchedules);
router.get('/get-stats', emailSchedulerController.getFilterStats);
router.delete('/schedule/:id', emailSchedulerController.deleteSchedule);
router.post('/schedule/:id/toggle-pause', emailSchedulerController.togglePause);

module.exports = router;


