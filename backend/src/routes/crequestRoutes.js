const express = require('express');
const router = express.Router();
const authMiddleware = require('../middlewares/authMiddleware');
const { roleMiddleware } = require('../middlewares/roleMiddleware');
const {
  getStages, getAllStages, createStage, updateStage, deleteStage,
  createRequest, getAgentRequests, getCounsellorRequests, getAllRequests,
  getRequestById, replyToRequest, updateRequestStatus, getMyRM, markAsRead, deleteRequest
} = require('../controllers/crequestController');

const multer = require('multer');
const path = require('path');
const fs = require('fs');
const upload = multer({
  storage: multer.diskStorage({
    destination: (req, file, cb) => {
      const dir = path.join(__dirname, '../../uploads/crequests');
      if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
      cb(null, dir);
    },
    filename: (req, file, cb) => {
      cb(null, Date.now() + '-' + Math.round(Math.random() * 1E9) + path.extname(file.originalname));
    }
  }),
  limits: { fileSize: 10 * 1024 * 1024 } // 10MB limit for attachments
});

router.use(authMiddleware);

// ─── Stage Management (Admin) ─────────────────────────────────────────────────
router.get('/stages', getStages); // all authenticated can read stages (for dropdown)
router.get('/stages/all', roleMiddleware(['SUPER_ADMIN', 'ADMIN']), getAllStages);
router.post('/stages', roleMiddleware(['SUPER_ADMIN', 'ADMIN']), createStage);
router.put('/stages/:id', roleMiddleware(['SUPER_ADMIN', 'ADMIN']), updateStage);
router.delete('/stages/:id', roleMiddleware(['SUPER_ADMIN', 'ADMIN']), deleteStage);

// ─── Agent Routes ─────────────────────────────────────────────────────────────
router.get('/my', roleMiddleware(['AGENT', 'AGENT_STAFF']), getAgentRequests);
router.get('/rm-info', roleMiddleware(['AGENT', 'AGENT_STAFF']), getMyRM);
router.post('/', roleMiddleware(['AGENT', 'AGENT_STAFF']), createRequest);

// ─── Counsellor Routes ────────────────────────────────────────────────────────
router.get('/assigned', roleMiddleware(['COUNSELLOR']), getCounsellorRequests);

// ─── Admin Routes ─────────────────────────────────────────────────────────────
router.get('/', roleMiddleware(['SUPER_ADMIN', 'ADMIN']), getAllRequests);

// ─── Shared (by role-checked in controller) ──────────────────────────────────
router.put('/:id/status', roleMiddleware(['COUNSELLOR', 'SUPER_ADMIN', 'ADMIN']), updateRequestStatus);
router.get('/:id', roleMiddleware(['AGENT', 'AGENT_STAFF', 'COUNSELLOR', 'SUPER_ADMIN', 'ADMIN']), getRequestById);
router.post('/:id/reply', roleMiddleware(['AGENT', 'AGENT_STAFF', 'COUNSELLOR', 'SUPER_ADMIN', 'ADMIN']), upload.array('attachments', 5), replyToRequest);
router.post('/:id/read', roleMiddleware(['AGENT', 'AGENT_STAFF', 'COUNSELLOR']), markAsRead);
router.delete('/:id', roleMiddleware(['COUNSELLOR', 'SUPER_ADMIN', 'ADMIN']), deleteRequest);

module.exports = router;
