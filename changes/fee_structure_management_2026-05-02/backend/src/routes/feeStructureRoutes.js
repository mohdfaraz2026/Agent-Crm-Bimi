const express = require('express');
const router = express.Router();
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
    getMyUniversities
} = require('../controllers/feeStructureController');

router.use(authMiddleware);

// Agent / Counsellor panel: assigned universities
router.get('/my-universities', getMyUniversities);

// Fee Structure Routes
router.get('/all', getAllFeeStructures);
router.get('/countries', getUniqueCountries);
router.get('/university/:universityId', getFeeStructures);

// Managed University Routes
router.get('/universities', getManagedUniversities);
router.get('/universities/:universityId', getManagedUniversityById);
router.post('/universities', addManagedUniversity);
router.post('/universities/:universityId/assign', assignCounsellors);
router.post('/universities/:universityId/assign-agents', assignAgents);
router.patch('/universities/:id', updateManagedUniversity);
router.delete('/universities/:id', deleteManagedUniversity);

// Document Routes
router.get('/university/:universityId/documents', getDocuments);
router.post('/university/:universityId/documents', roleMiddleware(['SUPER_ADMIN', 'ADMIN']), docUpload.single('file'), uploadDocument);
router.delete('/documents/:id', roleMiddleware(['SUPER_ADMIN', 'ADMIN']), deleteDocument);

// Media Routes
router.get('/university/:universityId/media', getMedia);
router.post('/university/:universityId/media', roleMiddleware(['SUPER_ADMIN', 'ADMIN']), mediaUpload.single('file'), uploadMedia);
router.delete('/media/:id', roleMiddleware(['SUPER_ADMIN', 'ADMIN']), deleteMedia);

router.post(
    '/university/:universityId',
    roleMiddleware(['SUPER_ADMIN', 'ADMIN', 'COUNSELLOR']),
    docUpload.single('file'),
    uploadFeeStructure
);

router.delete(
    '/:id',
    roleMiddleware(['SUPER_ADMIN', 'ADMIN', 'COUNSELLOR']),
    deleteFeeStructure
);

module.exports = router;
