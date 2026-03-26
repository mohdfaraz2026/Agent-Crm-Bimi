const { AgentSource } = require('../models');

/**
 * @desc Get all agent sources
 * @route GET /api/agent-sources
 * @access Admin/SuperAdmin
 */
exports.getAllAgentSources = async (req, res) => {
  try {
    const agentSources = await AgentSource.find().sort({ order: 1, createdAt: -1 });
    res.status(200).json({
      success: true,
      data: agentSources,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};

/**
 * @desc Create a new agent source
 * @route POST /api/agent-sources
 * @access Admin/SuperAdmin
 */
exports.createAgentSource = async (req, res) => {
  try {
    const { name } = req.body;

    const existingAgentSource = await AgentSource.findOne({
      name: { $regex: new RegExp(`^${name}$`, 'i') },
    });

    if (existingAgentSource) {
      return res.status(400).json({
        success: false,
        message: 'Agent source with this name already exists',
      });
    }

    const maxOrderAgentSource = await AgentSource.findOne().sort({ order: -1 });
    const order = maxOrderAgentSource ? maxOrderAgentSource.order + 1 : 0;

    const agentSource = await AgentSource.create({ name, order });

    res.status(201).json({
      success: true,
      data: agentSource,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};

/**
 * @desc Update an agent source
 * @route PUT /api/agent-sources/:id
 * @access Admin/SuperAdmin
 */
exports.updateAgentSource = async (req, res) => {
  try {
    const { id } = req.params;
    const { name } = req.body;

    const agentSource = await AgentSource.findById(id);

    if (!agentSource) {
      return res.status(404).json({
        success: false,
        message: 'Agent source not found',
      });
    }

    if (name) {
      const existingAgentSource = await AgentSource.findOne({
        name: { $regex: new RegExp(`^${name}$`, 'i') },
        _id: { $ne: id },
      });

      if (existingAgentSource) {
        return res.status(400).json({
          success: false,
          message: 'Another agent source with this name already exists',
        });
      }

      agentSource.name = name;
    }

    await agentSource.save();

    res.status(200).json({
      success: true,
      data: agentSource,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};

/**
 * @desc Delete an agent source
 * @route DELETE /api/agent-sources/:id
 * @access Admin/SuperAdmin
 */
exports.deleteAgentSource = async (req, res) => {
  try {
    const { id } = req.params;

    const agentSource = await AgentSource.findById(id);

    if (!agentSource) {
      return res.status(404).json({
        success: false,
        message: 'Agent source not found',
      });
    }

    await AgentSource.findByIdAndDelete(id);

    res.status(200).json({
      success: true,
      message: 'Agent source deleted successfully',
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};

/**
 * @desc Reorder agent sources
 * @route PUT /api/agent-sources/reorder
 * @access Admin/SuperAdmin
 */
exports.reorderAgentSources = async (req, res) => {
  try {
    const { agentSources } = req.body; // Array of { id, order }

    const bulkOps = agentSources.map((source) => ({
      updateOne: {
        filter: { _id: source.id },
        update: { $set: { order: source.order } },
      },
    }));

    await AgentSource.bulkWrite(bulkOps);

    res.status(200).json({
      success: true,
      message: 'Agent sources reordered successfully',
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};
