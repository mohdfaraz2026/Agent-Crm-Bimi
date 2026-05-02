const express = require('express');
const authMiddleware = require('../middlewares/authMiddleware');
const { roleMiddleware } = require('../middlewares/roleMiddleware');
const docUpload = require('../middlewares/docUploadMiddleware');
const mediaUpload = require('../middlewares/mediaUploadMiddleware');
const {
  uploadFeeStructure,
  getFeeStructures,
  deleteFeeStructure,
  getAllFeeStructures,
  getUniqueCountries,
  addManagedUniversity,
  getManagedUniversities,
  getManagedUniversityById,
  updateManagedUniversity,
  deleteManagedUniversity,
  assignCounsellors,
  assignAgents,
  uploadDocument,
  getDocuments,
  deleteDocument,
  uploadMedia,
  getMedia,
  deleteMedia,
  getMyUniversities,
} = require('../controllers/feeStructureController');

const router = express.Router();
const adminRoles = ['SUPER_ADMIN', 'ADMIN'];
const readRoles = ['SUPER_ADMIN', 'ADMIN', 'AGENT', 'AGENT_STAFF', 'COUNSELLOR'];

router.use(authMiddleware);

router.get('/my-universities', roleMiddleware(readRoles), getMyUniversities);

router.get('/all', roleMiddleware(adminRoles), getAllFeeStructures);
router.get('/countries', roleMiddleware(adminRoles), getUniqueCountries);
router.get('/university/:universityId', roleMiddleware(readRoles), getFeeStructures);

router.get('/universities', roleMiddleware(adminRoles), getManagedUniversities);
router.get('/universities/:universityId', roleMiddleware(readRoles), getManagedUniversityById);
router.post('/universities', roleMiddleware(adminRoles), addManagedUniversity);
router.post('/universities/:universityId/assign', roleMiddleware(adminRoles), assignCounsellors);
router.post('/universities/:universityId/assign-agents', roleMiddleware(adminRoles), assignAgents);
router.patch('/universities/:id', roleMiddleware(adminRoles), updateManagedUniversity);
router.delete('/universities/:id', roleMiddleware(adminRoles), deleteManagedUniversity);

router.get('/university/:universityId/documents', roleMiddleware(readRoles), getDocuments);
router.post('/university/:universityId/documents', roleMiddleware(adminRoles), docUpload.single('file'), uploadDocument);
router.delete('/documents/:id', roleMiddleware(adminRoles), deleteDocument);

router.get('/university/:universityId/media', roleMiddleware(readRoles), getMedia);
router.post('/university/:universityId/media', roleMiddleware(adminRoles), mediaUpload.single('file'), uploadMedia);
router.delete('/media/:id', roleMiddleware(adminRoles), deleteMedia);

router.post('/university/:universityId', roleMiddleware(adminRoles), docUpload.single('file'), uploadFeeStructure);
router.delete('/:id', roleMiddleware(adminRoles), deleteFeeStructure);

module.exports = router;