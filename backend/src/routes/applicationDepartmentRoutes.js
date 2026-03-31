const express = require('express');
const router = express.Router();
const departmentController = require('../controllers/applicationDepartmentController');
const authMiddleware = require('../middlewares/authMiddleware');
const { roleMiddleware, roles } = require('../middlewares/roleMiddleware');

router.use(authMiddleware);

// Department Routes
router.get('/', roleMiddleware([...roles.ALL_ADMINS, 'COUNSELLOR', 'AGENT', 'AGENT_STAFF']), departmentController.getAllDepartments);

// Management routes require admin roles only
router.use(roleMiddleware(roles.ALL_ADMINS));

router.post('/', departmentController.createDepartment);
router.put('/reorder', departmentController.reorderDepartments);
router.put('/:id', departmentController.updateDepartment);
router.delete('/:id', departmentController.deleteDepartment);

module.exports = router;
