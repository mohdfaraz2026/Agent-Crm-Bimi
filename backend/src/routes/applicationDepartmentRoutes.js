const express = require('express');
const router = express.Router();
const departmentController = require('../controllers/applicationDepartmentController');
const authMiddleware = require('../middlewares/authMiddleware');
const { roleMiddleware, roles } = require('../middlewares/roleMiddleware');

// All management routes require Admin or SuperAdmin
router.use(authMiddleware);
router.use(roleMiddleware(roles.ALL_ADMINS));

// Department Routes
router.get('/', departmentController.getAllDepartments);
router.post('/', departmentController.createDepartment);
router.put('/reorder', departmentController.reorderDepartments);
router.put('/:id', departmentController.updateDepartment);
router.delete('/:id', departmentController.deleteDepartment);

module.exports = router;
