const express = require('express');
const router = express.Router();
const BrochureController = require('../controllers/brochureController');
const authMiddleware = require('../middlewares/authMiddleware');
const { roleMiddleware, roles } = require('../middlewares/roleMiddleware');
const documentUpload = require('../middlewares/documentUploadMiddleware');

// Frontend Config (API enabled flag)
router.get('/config', authMiddleware, BrochureController.getConfig);

// Stats
router.get('/stats', authMiddleware, BrochureController.getStats);

// Brochure Types
router.get('/types', authMiddleware, BrochureController.getAllBrochureTypes);
router.post('/types', authMiddleware, roleMiddleware(roles.ALL_ADMINS), BrochureController.createBrochureType);
router.put('/types/:id', authMiddleware, roleMiddleware(roles.ALL_ADMINS), BrochureController.updateBrochureType);
router.delete('/types/:id', authMiddleware, roleMiddleware(roles.ALL_ADMINS), BrochureController.deleteBrochureType);

// Brochure Categories
router.get('/categories', authMiddleware, BrochureController.getAllCategories);
router.post('/categories', authMiddleware, roleMiddleware(roles.ALL_ADMINS), BrochureController.createCategory);
router.put('/categories/:id', authMiddleware, roleMiddleware(roles.ALL_ADMINS), BrochureController.updateCategory);
router.delete('/categories/:id', authMiddleware, roleMiddleware(roles.ALL_ADMINS), BrochureController.deleteCategory);

// Brochure Countries
router.get('/countries', authMiddleware, BrochureController.getAllBrochureCountries);
router.post('/countries', authMiddleware, roleMiddleware(roles.ALL_ADMINS), BrochureController.createBrochureCountry);
router.put('/countries/:id', authMiddleware, roleMiddleware(roles.ALL_ADMINS), BrochureController.updateBrochureCountry);
router.delete('/countries/:id', authMiddleware, roleMiddleware(roles.ALL_ADMINS), BrochureController.deleteBrochureCountry);

// University Programs (ups)
router.get('/ups', authMiddleware, BrochureController.getAllUniversityPrograms);
router.get('/ups/:id', authMiddleware, BrochureController.getUPById);
router.get('/types/:typeId/ups', authMiddleware, BrochureController.getUniversityProgramsByType);
router.post('/ups', authMiddleware, roleMiddleware(roles.ALL_ADMINS), BrochureController.createUniversityProgram);
router.put('/ups/:id', authMiddleware, roleMiddleware(roles.ALL_ADMINS), BrochureController.updateUniversityProgram);
router.delete('/ups/:id', authMiddleware, roleMiddleware(roles.ALL_ADMINS), BrochureController.deleteUniversityProgram);

// Edu Programs (Custom Programs under a University)
router.get('/programs', authMiddleware, BrochureController.getAllPrograms);
router.post('/programs', authMiddleware, roleMiddleware(roles.ALL_ADMINS), BrochureController.createProgram);
router.put('/programs/:id', authMiddleware, roleMiddleware(roles.ALL_ADMINS), BrochureController.updateProgram);
router.delete('/programs/:id', authMiddleware, roleMiddleware(roles.ALL_ADMINS), BrochureController.deleteProgram);

// Brochures / Documents
router.get('/all-documents', authMiddleware, BrochureController.getAllBrochures);
router.get('/ups/:upId/brochures', authMiddleware, BrochureController.getBrochuresByUP);
router.post('/ups/:upId/brochures', authMiddleware, roleMiddleware(roles.ALL_ADMINS), documentUpload.single('file'), BrochureController.createBrochure);
router.put('/brochures/:id', authMiddleware, roleMiddleware(roles.ALL_ADMINS), documentUpload.single('file'), BrochureController.updateBrochure);
router.delete('/brochures/:id', authMiddleware, roleMiddleware(roles.ALL_ADMINS), BrochureController.deleteBrochure);

module.exports = router;

