const express = require('express');
const router = express.Router();
const EventController = require('../controllers/eventController');
const authMiddleware = require('../middlewares/authMiddleware');
const { roleMiddleware, roles } = require('../middlewares/roleMiddleware');
const eventUpload = require('../middlewares/eventUploadMiddleware');

router.use(authMiddleware);

router.get('/eligible-agents', roleMiddleware(roles.ALL_ADMINS), EventController.getEligibleAgents);
router.get('/eligible-students', roleMiddleware(roles.ALL_ADMINS), EventController.getEligibleStudents);
router.get('/student-locations', roleMiddleware(roles.ALL_ADMINS), EventController.getStudentUniqueLocations);

router.get(
  '/trash',
  roleMiddleware(roles.SUPER_ADMIN_ONLY),
  (req, res, next) => {
    req.query.onlyDeleted = 'true';
    next();
  },
  EventController.getAdminEvents
);

router.post(
  '/',
  roleMiddleware(roles.ALL_ADMINS),
  eventUpload.single('image'),
  EventController.createEvent
);

router.put(
  '/:id',
  roleMiddleware(roles.ALL_ADMINS),
  eventUpload.single('image'),
  EventController.updateEvent
);

router.delete('/:id', roleMiddleware(roles.ALL_ADMINS), EventController.deleteEvent);
router.put('/:id/restore', roleMiddleware(roles.SUPER_ADMIN_ONLY), EventController.restoreEvent);
router.delete(
  '/:id/permanent',
  roleMiddleware(roles.SUPER_ADMIN_ONLY),
  EventController.permanentlyDeleteEvent
);

router.get('/', roleMiddleware(roles.ALL_ADMINS), EventController.getAdminEvents);

router.get(
  '/agent/my-events',
  roleMiddleware([...roles.AGENT_ONLY, ...roles.AGENT_STAFF_ONLY]),
  EventController.getAgentMyEvents
);

router.get('/student/my-events', roleMiddleware(roles.STUDENT_ONLY), EventController.getStudentMyEvents);

router.get('/:id', EventController.getEventById);

module.exports = router;
