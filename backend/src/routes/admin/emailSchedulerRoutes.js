const express = require('express');
const router = express.Router();
const emailSchedulerController = require('../../controllers/admin/emailSchedulerController');
const authMiddleware = require('../../middlewares/authMiddleware');
const { roleMiddleware, roles } = require('../../middlewares/roleMiddleware');
const docUpload = require('../../middlewares/docUploadMiddleware');

// Public preview route (no auth needed - for browser testing only)
router.get('/preview-email', emailSchedulerController.previewEmail);

// All routes below are protected and restricted to admin
router.use(authMiddleware);
router.use(roleMiddleware(roles.ALL_ADMINS));

router.post('/upload-attachment', docUpload.single('file'), (req, res) => {
    if (!req.file) {
        return res.status(400).json({ success: false, message: 'No file uploaded' });
    }
    res.json({
        success: true,
        message: 'Attachment uploaded successfully',
        file: {
            fileName: req.file.filename,
            path: req.file.path,
            originalName: req.file.originalname
        }
    });
});

router.post('/filter-agents', emailSchedulerController.filterAgents);
router.post('/generate-chunks', emailSchedulerController.generateChunks);
router.post('/schedule', emailSchedulerController.scheduleEmails);
router.post('/schedule-single', emailSchedulerController.scheduleSingleEmail);
router.post('/send-manual-signup-email', emailSchedulerController.sendManualSignupEmail);
router.get('/schedules', emailSchedulerController.getSchedules);
router.get('/get-stats', emailSchedulerController.getFilterStats);
router.delete('/schedule/:id', emailSchedulerController.deleteSchedule);
router.post('/schedule/:id/toggle-pause', emailSchedulerController.togglePause);

module.exports = router;

