const { Stage, SubStage } = require('../models');
const AuditService = require('../services/auditService');

/**
 * @desc Get all stages
 * @route GET /api/stages
 * @access Admin/SuperAdmin
 */
exports.getAllStages = async (req, res) => {
    try {
        const stages = await Stage.find().sort({ order: 1, createdAt: -1 });
        res.status(200).json({
            success: true,
            data: stages
        });
    } catch (error) {
        res.status(500).json({
            success: false,
            message: error.message
        });
    }
};

/**
 * @desc Get all stages with nested sub-stages (for application stage picker)
 * @route GET /api/stages/with-substages
 * @access All authenticated users
 */
exports.getStagesWithSubStages = async (req, res) => {
    try {
        const stages = await Stage.find().sort({ order: 1, createdAt: -1 });
        const subStages = await SubStage.find()
            .populate('departmentId', 'name')
            .sort({ order: 1, createdAt: -1 });

        const result = stages.map(stage => ({
            _id: stage._id,
            name: stage.name,
            order: stage.order,
            subStages: subStages.filter(ss => ss.stageId.toString() === stage._id.toString())
        }));

        res.status(200).json({
            success: true,
            data: result
        });
    } catch (error) {
        res.status(500).json({
            success: false,
            message: error.message
        });
    }
};

/**
 * @desc Create a new stage
 * @route POST /api/stages
 * @access Admin/SuperAdmin
 */
exports.createStage = async (req, res) => {
    try {
        const { name } = req.body;

        const existingStage = await Stage.findOne({ name: { $regex: new RegExp(`^${name}$`, 'i') } });
        if (existingStage) {
            return res.status(400).json({
                success: false,
                message: 'Stage with this name already exists'
            });
        }

        const maxOrderStage = await Stage.findOne().sort({ order: -1 });
        const order = maxOrderStage ? maxOrderStage.order + 1 : 0;

        const stage = await Stage.create({ name, order });

        // Log audit
        await AuditService.logCreate(
            req.user,
            'Stage',
            stage._id,
            stage.toJSON(),
            req,
            `New application stage '${name}' created by ${req.user.name || req.user.email}`
        );

        res.status(201).json({
            success: true,
            data: stage
        });
    } catch (error) {
        res.status(500).json({
            success: false,
            message: error.message
        });
    }
};

/**
 * @desc Update a stage
 * @route PUT /api/stages/:id
 * @access Admin/SuperAdmin
 */
exports.updateStage = async (req, res) => {
    try {
        const { id } = req.params;
        const { name } = req.body;

        let stage = await Stage.findById(id);
        if (!stage) {
            return res.status(404).json({
                success: false,
                message: 'Stage not found'
            });
        }

        if (name) {
            const existingStage = await Stage.findOne({
                name: { $regex: new RegExp(`^${name}$`, 'i') },
                _id: { $ne: id }
            });
            if (existingStage) {
                return res.status(400).json({
                    success: false,
                    message: 'Another stage with this name already exists'
                });
            }
            stage.name = name;
        }


        const oldStage = await Stage.findById(id);
        await stage.save();

        // Log audit
        await AuditService.logUpdate(
            req.user,
            'Stage',
            id,
            oldStage.toJSON(),
            stage.toJSON(),
            req,
            `Application stage '${oldStage.name}' renamed to '${stage.name}' by ${req.user.name || req.user.email}`
        );

        res.status(200).json({
            success: true,
            data: stage
        });
    } catch (error) {
        res.status(500).json({
            success: false,
            message: error.message
        });
    }
};

/**
 * @desc Delete a stage
 * @route DELETE /api/stages/:id
 * @access Admin/SuperAdmin
 */
exports.deleteStage = async (req, res) => {
    try {
        const { id } = req.params;

        const stage = await Stage.findById(id);
        if (!stage) {
            return res.status(404).json({
                success: false,
                message: 'Stage not found'
            });
        }

        // Check if sub-stages are linked to this stage
        const subStagesCount = await SubStage.countDocuments({ stageId: id });
        if (subStagesCount > 0) {
            return res.status(400).json({
                success: false,
                message: 'Cannot delete stage with linked sub-stages. Delete sub-stages first.'
            });
        }

        await Stage.findByIdAndDelete(id);

        // Log audit
        await AuditService.logDelete(
            req.user,
            'Stage',
            id,
            stage.toJSON(),
            req,
            `Application stage '${stage.name}' deleted by ${req.user.name || req.user.email}`
        );

        res.status(200).json({
            success: true,
            message: 'Stage deleted successfully'
        });
    } catch (error) {
        res.status(500).json({
            success: false,
            message: error.message
        });
    }
};

/**
 * @desc Reorder stages
 * @route PUT /api/stages/reorder
 * @access Admin/SuperAdmin
 */
exports.reorderStages = async (req, res) => {
    try {
        const { stages } = req.body; // Array of { id, order }

        const bulkOps = stages.map(s => ({
            updateOne: {
                filter: { _id: s.id },
                update: { $set: { order: s.order } }
            }
        }));

        await Stage.bulkWrite(bulkOps);

        // Log audit
        await AuditService.logUpdate(
            req.user,
            'Stage',
            null,
            { action: 'reorder_stages' },
            { stages },
            req,
            `Application stages reordered by ${req.user.name || req.user.email}`
        );

        res.status(200).json({
            success: true,
            message: 'Stages reordered successfully'
        });
    } catch (error) {
        res.status(500).json({
            success: false,
            message: error.message
        });
    }
};

/**
 * @desc Get all sub-stages with parent stage info
 * @route GET /api/stages/sub-stages
 * @access Admin/SuperAdmin
 */
exports.getAllSubStages = async (req, res) => {
    try {
        const subStages = await SubStage.find()
            .populate('stageId', 'name')
            .sort({ order: 1, createdAt: -1 });

        res.status(200).json({
            success: true,
            data: subStages
        });
    } catch (error) {
        res.status(500).json({
            success: false,
            message: error.message
        });
    }
};

/**
 * @desc Create a new sub-stage
 * @route POST /api/stages/sub-stages
 * @access Admin/SuperAdmin
 */
exports.createSubStage = async (req, res) => {
    try {
        const { name, stageId, departmentId } = req.body;

        // Check if parent stage exists
        const stage = await Stage.findById(stageId);
        if (!stage) {
            return res.status(404).json({
                success: false,
                message: 'Parent stage not found'
            });
        }

        // Check for duplicate name within the same stage
        const existingSubStage = await SubStage.findOne({
            name: { $regex: new RegExp(`^${name}$`, 'i') },
            stageId
        });
        if (existingSubStage) {
            return res.status(400).json({
                success: false,
                message: 'Sub-stage with this name already exists in this stage'
            });
        }

        const maxOrderSubStage = await SubStage.findOne({ stageId }).sort({ order: -1 });
        const order = maxOrderSubStage ? maxOrderSubStage.order + 1 : 0;

        const subStage = await SubStage.create({ name, stageId, departmentId, order });

        // Log audit
        await AuditService.logCreate(
            req.user,
            'SubStage',
            subStage._id,
            subStage.toJSON(),
            req,
            `New sub-stage '${name}' created for parent stage '${stage.name}' by ${req.user.name || req.user.email}`
        );

        // Return populated sub-stage
        const populatedSubStage = await SubStage.findById(subStage._id)
            .populate('stageId', 'name')
            .populate('departmentId', 'name');

        res.status(201).json({
            success: true,
            data: populatedSubStage
        });
    } catch (error) {
        res.status(500).json({
            success: false,
            message: error.message
        });
    }
};

/**
 * @desc Update a sub-stage
 * @route PUT /api/stages/sub-stages/:id
 * @access Admin/SuperAdmin
 */
exports.updateSubStage = async (req, res) => {
    try {
        const { id } = req.params;
        const { name, stageId, departmentId } = req.body;

        let subStage = await SubStage.findById(id);
        if (!subStage) {
            return res.status(404).json({
                success: false,
                message: 'Sub-stage not found'
            });
        }

        if (stageId) {
            const stage = await Stage.findById(stageId);
            if (!stage) {
                return res.status(404).json({
                    success: false,
                    message: 'Parent stage not found'
                });
            }
            subStage.stageId = stageId;
        }

        if (name) {
            const checkStageId = stageId || subStage.stageId;
            const existingSubStage = await SubStage.findOne({
                name: { $regex: new RegExp(`^${name}$`, 'i') },
                stageId: checkStageId,
                _id: { $ne: id }
            });
            if (existingSubStage) {
                return res.status(400).json({
                    success: false,
                    message: 'Another sub-stage with this name already exists in this stage'
                });
            }
            subStage.name = name;
        }


        if (departmentId !== undefined) {
            subStage.departmentId = departmentId || null;
        }

        const oldSubStage = await SubStage.findById(id);
        await subStage.save();

        // Log audit
        await AuditService.logUpdate(
            req.user,
            'SubStage',
            id,
            oldSubStage.toJSON(),
            subStage.toJSON(),
            req,
            `Sub-stage '${oldSubStage.name}' updated by ${req.user.name || req.user.email}`
        );

        const populatedSubStage = await SubStage.findById(id)
            .populate('stageId', 'name')
            .populate('departmentId', 'name');

        res.status(200).json({
            success: true,
            data: populatedSubStage
        });
    } catch (error) {
        res.status(500).json({
            success: false,
            message: error.message
        });
    }
};

/**
 * @desc Delete a sub-stage
 * @route DELETE /api/stages/sub-stages/:id
 * @access Admin/SuperAdmin
 */
exports.deleteSubStage = async (req, res) => {
    try {
        const { id } = req.params;

        const subStage = await SubStage.findById(id);
        if (!subStage) {
            return res.status(404).json({
                success: false,
                message: 'Sub-stage not found'
            });
        }

        await SubStage.findByIdAndDelete(id);

        // Log audit
        await AuditService.logDelete(
            req.user,
            'SubStage',
            id,
            subStage.toJSON(),
            req,
            `Sub-stage '${subStage.name}' deleted by ${req.user.name || req.user.email}`
        );

        res.status(200).json({
            success: true,
            message: 'Sub-stage deleted successfully'
        });
    } catch (error) {
        res.status(500).json({
            success: false,
            message: error.message
        });
    }
};

/**
 * @desc Reorder sub-stages
 * @route PUT /api/stages/sub-stages/reorder
 * @access Admin/SuperAdmin
 */
exports.reorderSubStages = async (req, res) => {
    try {
        const { subStages } = req.body; // Array of { id, order }

        const bulkOps = subStages.map(ss => ({
            updateOne: {
                filter: { _id: ss.id },
                update: { $set: { order: ss.order } }
            }
        }));

        await SubStage.bulkWrite(bulkOps);

        // Log audit
        await AuditService.logUpdate(
            req.user,
            'SubStage',
            null,
            { action: 'reorder_substages' },
            { subStages },
            req,
            `Sub-stages reordered by ${req.user.name || req.user.email}`
        );

        res.status(200).json({
            success: true,
            message: 'Sub-stages reordered successfully'
        });
    } catch (error) {
        res.status(500).json({
            success: false,
            message: error.message
        });
    }
};
