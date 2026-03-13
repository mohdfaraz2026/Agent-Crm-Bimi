const express = require('express');
const router = express.Router();
const CustomProgramController = require('../controllers/customProgramController');
const authenticate = require('../middlewares/authMiddleware');

// ── Public (authenticated) search endpoint — used by frontend to merge with API results
router.get('/search', authenticate, CustomProgramController.getCustomProgramsForSearch);

// ── Countries (distinct values from CustomUniversity — used by Brochure Upload Doc) ──
router.get('/countries', authenticate, CustomProgramController.getDistinctCountries);

// ── Universities ── (supports ?country=X query param for filtering)
router.get('/universities', authenticate, CustomProgramController.getAllUniversities);
router.post('/universities', authenticate, CustomProgramController.createUniversity);
router.put('/universities/:id', authenticate, CustomProgramController.updateUniversity);
router.delete('/universities/:id', authenticate, CustomProgramController.deleteUniversity);

// ── Categories ──
router.get('/categories', authenticate, CustomProgramController.getAllCategories);
router.post('/categories', authenticate, CustomProgramController.createCategory);
router.put('/categories/:id', authenticate, CustomProgramController.updateCategory);
router.delete('/categories/:id', authenticate, CustomProgramController.deleteCategory);

// ── Specializations ──
router.get('/specializations', authenticate, CustomProgramController.getAllSpecializations);
router.post('/specializations', authenticate, CustomProgramController.createSpecialization);
router.put('/specializations/:id', authenticate, CustomProgramController.updateSpecialization);
router.delete('/specializations/:id', authenticate, CustomProgramController.deleteSpecialization);

// ── Programs ──
router.get('/programs', authenticate, CustomProgramController.getAllPrograms);
router.post('/programs', authenticate, CustomProgramController.createProgram);
router.put('/programs/:id', authenticate, CustomProgramController.updateProgram);
router.delete('/programs/:id', authenticate, CustomProgramController.deleteProgram);

module.exports = router;
