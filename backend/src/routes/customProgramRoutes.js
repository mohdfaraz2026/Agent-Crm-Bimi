const express = require('express');
const router = express.Router();
const CustomProgramController = require('../controllers/customProgramController');
const authenticate = require('../middlewares/authMiddleware');
const { roleMiddleware, roles } = require('../middlewares/roleMiddleware');

// ── Public (authenticated) search endpoint — used by frontend to merge with API results
router.get('/search', authenticate, CustomProgramController.getCustomProgramsForSearch);

// ── Countries (distinct values from CustomUniversity — used by Brochure Upload Doc) ──
router.get('/countries', authenticate, CustomProgramController.getDistinctCountries);

// ── Universities ── (supports ?country=X query param for filtering)
router.get(
  '/universities/trash',
  authenticate,
  roleMiddleware(roles.SUPER_ADMIN_ONLY),
  (req, res, next) => {
    req.query.onlyDeleted = 'true';
    next();
  },
  CustomProgramController.getAllUniversities
);
router.get('/universities', authenticate, CustomProgramController.getAllUniversities);
router.post('/universities', authenticate, CustomProgramController.createUniversity);
router.put('/universities/:id', authenticate, CustomProgramController.updateUniversity);
router.delete('/universities/:id', authenticate, CustomProgramController.deleteUniversity);
router.put('/universities/:id/restore', authenticate, roleMiddleware(roles.SUPER_ADMIN_ONLY), CustomProgramController.restoreUniversity);
router.delete('/universities/:id/permanent', authenticate, roleMiddleware(roles.SUPER_ADMIN_ONLY), CustomProgramController.permanentlyDeleteUniversity);

// ── Categories ──
router.get(
  '/categories/trash',
  authenticate,
  roleMiddleware(roles.SUPER_ADMIN_ONLY),
  (req, res, next) => {
    req.query.onlyDeleted = 'true';
    next();
  },
  CustomProgramController.getAllCategories
);
router.get('/categories', authenticate, CustomProgramController.getAllCategories);
router.post('/categories', authenticate, CustomProgramController.createCategory);
router.put('/categories/:id', authenticate, CustomProgramController.updateCategory);
router.delete('/categories/:id', authenticate, CustomProgramController.deleteCategory);
router.put('/categories/:id/restore', authenticate, roleMiddleware(roles.SUPER_ADMIN_ONLY), CustomProgramController.restoreCategory);
router.delete('/categories/:id/permanent', authenticate, roleMiddleware(roles.SUPER_ADMIN_ONLY), CustomProgramController.permanentlyDeleteCategory);

// ── Specializations ──
router.get(
  '/specializations/trash',
  authenticate,
  roleMiddleware(roles.SUPER_ADMIN_ONLY),
  (req, res, next) => {
    req.query.onlyDeleted = 'true';
    next();
  },
  CustomProgramController.getAllSpecializations
);
router.get('/specializations', authenticate, CustomProgramController.getAllSpecializations);
router.post('/specializations', authenticate, CustomProgramController.createSpecialization);
router.put('/specializations/:id', authenticate, CustomProgramController.updateSpecialization);
router.delete('/specializations/:id', authenticate, CustomProgramController.deleteSpecialization);
router.put('/specializations/:id/restore', authenticate, roleMiddleware(roles.SUPER_ADMIN_ONLY), CustomProgramController.restoreSpecialization);
router.delete('/specializations/:id/permanent', authenticate, roleMiddleware(roles.SUPER_ADMIN_ONLY), CustomProgramController.permanentlyDeleteSpecialization);

// ── Programs ──
router.get(
  '/programs/trash',
  authenticate,
  roleMiddleware(roles.SUPER_ADMIN_ONLY),
  (req, res, next) => {
    req.query.onlyDeleted = 'true';
    next();
  },
  CustomProgramController.getAllPrograms
);
router.get('/programs', authenticate, CustomProgramController.getAllPrograms);
router.post('/programs', authenticate, CustomProgramController.createProgram);
router.put('/programs/:id', authenticate, CustomProgramController.updateProgram);
router.delete('/programs/:id', authenticate, CustomProgramController.deleteProgram);
router.put('/programs/:id/restore', authenticate, roleMiddleware(roles.SUPER_ADMIN_ONLY), CustomProgramController.restoreProgram);
router.delete('/programs/:id/permanent', authenticate, roleMiddleware(roles.SUPER_ADMIN_ONLY), CustomProgramController.permanentlyDeleteProgram);

module.exports = router;
