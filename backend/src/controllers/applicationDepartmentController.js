const { ApplicationDepartment, Counsellor } = require('../models');
const AuditService = require('../services/auditService');

/**
 * @desc Get all application departments
 * @route GET /api/application-departments
 * @access Admin/SuperAdmin
 */
exports.getAllDepartments = async (req, res) => {
    try {
        // Counsellors should only see departments explicitly assigned to them.
        if (req.userRole === 'COUNSELLOR') {
            let assignedDepartments = req.user?.assignedDepartments || [];

            if (!Array.isArray(assignedDepartments)) {
                assignedDepartments = [];
            }

            if (assignedDepartments.length === 0 && req.userId) {
                const counsellor = await Counsellor.findById(req.userId).select('assignedDepartments').lean();
                assignedDepartments = counsellor?.assignedDepartments || [];
            }

            if (!assignedDepartments.length) {
                return res.status(200).json({
                    success: true,
                    data: []
                });
            }

            const departmentIds = assignedDepartments.map((id) => id.toString());
            const departments = await ApplicationDepartment.find({ _id: { $in: departmentIds } })
                .sort({ order: 1, createdAt: -1 });

            return res.status(200).json({
                success: true,
                data: departments
            });
        }

        const departments = await ApplicationDepartment.find().sort({ order: 1, createdAt: -1 });
        res.status(200).json({
            success: true,
            data: departments
        });
    } catch (error) {
        res.status(500).json({
            success: false,
            message: error.message
        });
    }
};

/**
 * @desc Create a new application department
 * @route POST /api/application-departments
 * @access Admin/SuperAdmin
 */
exports.createDepartment = async (req, res) => {
    try {
        const { name } = req.body;

        const existingDept = await ApplicationDepartment.findOne({ name: { $regex: new RegExp(`^${name}$`, 'i') } });
        if (existingDept) {
            return res.status(400).json({
                success: false,
                message: 'Department with this name already exists'
            });
        }

        const maxOrderDept = await ApplicationDepartment.findOne().sort({ order: -1 });
        const order = maxOrderDept ? maxOrderDept.order + 1 : 0;

        const department = await ApplicationDepartment.create({ name, order });

        // Log audit
        await AuditService.logCreate(
            req.user,
            'ApplicationDepartment',
            department._id,
            department.toJSON(),
            req,
            `Application department '${name}' created by ${req.user.name || req.user.email}`
        );

        res.status(201).json({
            success: true,
            data: department
        });
    } catch (error) {
        res.status(500).json({
            success: false,
            message: error.message
        });
    }
};

/**
 * @desc Update a department
 * @route PUT /api/application-departments/:id
 * @access Admin/SuperAdmin
 */
exports.updateDepartment = async (req, res) => {
    try {
        const { id } = req.params;
        const { name } = req.body;

        let department = await ApplicationDepartment.findById(id);
        if (!department) {
            return res.status(404).json({
                success: false,
                message: 'Department not found'
            });
        }

        if (name) {
            const existingDept = await ApplicationDepartment.findOne({
                name: { $regex: new RegExp(`^${name}$`, 'i') },
                _id: { $ne: id }
            });
            if (existingDept) {
                return res.status(400).json({
                    success: false,
                    message: 'Another department with this name already exists'
                });
            }
            department.name = name;
        }

        const oldDept = department.toJSON();
        await department.save();

        // Log audit
        await AuditService.logUpdate(
            req.user,
            'ApplicationDepartment',
            id,
            oldDept,
            department.toJSON(),
            req,
            `Application department '${department.name}' updated by ${req.user.name || req.user.email}`
        );

        res.status(200).json({
            success: true,
            data: department
        });
    } catch (error) {
        res.status(500).json({
            success: false,
            message: error.message
        });
    }
};

/**
 * @desc Delete a department
 * @route DELETE /api/application-departments/:id
 * @access Admin/SuperAdmin
 */
exports.deleteDepartment = async (req, res) => {
    try {
        const { id } = req.params;

        const department = await ApplicationDepartment.findById(id);
        if (!department) {
            return res.status(404).json({
                success: false,
                message: 'Department not found'
            });
        }

        await ApplicationDepartment.findByIdAndDelete(id);

        // Log audit
        await AuditService.logDelete(
            req.user,
            'ApplicationDepartment',
            id,
            department.toJSON(),
            req,
            `Application department '${department.name}' deleted by ${req.user.name || req.user.email}`
        );

        res.status(200).json({
            success: true,
            message: 'Department deleted successfully'
        });
    } catch (error) {
        res.status(500).json({
            success: false,
            message: error.message
        });
    }
};

/**
 * @desc Reorder departments
 * @route PUT /api/application-departments/reorder
 * @access Admin/SuperAdmin
 */
exports.reorderDepartments = async (req, res) => {
    try {
        const { departments } = req.body; // Array of { id, order }

        const bulkOps = departments.map(d => ({
            updateOne: {
                filter: { _id: d.id },
                update: { $set: { order: d.order } }
            }
        }));

        await ApplicationDepartment.bulkWrite(bulkOps);

        // Log audit
        await AuditService.logUpdate(
            req.user,
            'ApplicationDepartment',
            null,
            { action: 'reorder', departments },
            {},
            req,
            `Application departments reordered by ${req.user.name || req.user.email}`
        );

        res.status(200).json({
            success: true,
            message: 'Departments reordered successfully'
        });
    } catch (error) {
        res.status(500).json({
            success: false,
            message: error.message
        });
    }
};
