const CRequest = require('../models/CRequest');
const CRequestStage = require('../models/CRequestStage');
const { Counsellor, Agent } = require('../models');
const AuditService = require('../services/auditService');
const emailService = require('../services/emailService');
const logger = require('../utils/logger');

// ─── Helper ──────────────────────────────────────────────────────────────────
const getAgentRM = async (agentId) => {
  return Counsellor.findOne({ assignedAgents: agentId })
    .select('_id fullName firstName lastName email phone countryCode designation companyName');
};

// ─── STAGE MANAGEMENT (Admin only) ───────────────────────────────────────────

/**
 * GET /api/crequests/stages — get all stages
 */
const getStages = async (req, res) => {
  try {
    const stages = await CRequestStage.find({ isActive: true }).sort({ order: 1, createdAt: 1 });
    return res.json({ success: true, data: stages });
  } catch (error) {
    return res.status(500).json({ success: false, message: 'Failed to fetch stages.', error: error.message });
  }
};

/**
 * GET /api/crequests/stages/all — includes inactive stages (Admin)
 */
const getAllStages = async (req, res) => {
  try {
    const stages = await CRequestStage.find().sort({ order: 1, createdAt: 1 });
    return res.json({ success: true, data: stages });
  } catch (error) {
    return res.status(500).json({ success: false, message: 'Failed to fetch stages.' });
  }
};

/**
 * POST /api/crequests/stages — create a new stage (Admin)
 */
const createStage = async (req, res) => {
  try {
    const { label, color, description, isTerminal, order } = req.body;

    if (!label || !label.trim()) {
      return res.status(400).json({ success: false, message: 'Stage label is required.' });
    }

    // Auto-generate value from label (slug)
    const value = label.trim().toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');

    const existing = await CRequestStage.findOne({ value });
    if (existing) {
      return res.status(409).json({ success: false, message: 'A stage with this label already exists.' });
    }

    const stage = new CRequestStage({
      label: label.trim(),
      value,
      color: color || '#6366f1',
      description: description || '',
      isTerminal: isTerminal || false,
      order: order ?? (await CRequestStage.countDocuments()),
      createdBy: req.user._id
    });

    await stage.save();

    // Log audit event
    await AuditService.logCreate(
      req.user,
      'CRequestStage',
      stage._id,
      stage.toJSON(),
      req,
      `Counseling request stage '${label}' created by ${req.user.name || req.user.email}`
    );

    return res.status(201).json({ success: true, message: 'Stage created.', data: stage });
  } catch (error) {
    logger.error('createStage error', { error: error.message });
    return res.status(500).json({ success: false, message: 'Failed to create stage.', error: error.message });
  }
};

/**
 * PUT /api/crequests/stages/:id — update a stage (Admin)
 */
const updateStage = async (req, res) => {
  try {
    const { label, color, description, isTerminal, order, isActive } = req.body;
    const stage = await CRequestStage.findById(req.params.id);
    if (!stage) return res.status(404).json({ success: false, message: 'Stage not found.' });

    const oldStage = stage.toJSON();
    if (label) stage.label = label.trim();
    if (color) stage.color = color;
    if (description !== undefined) stage.description = description;
    if (isTerminal !== undefined) stage.isTerminal = isTerminal;
    if (order !== undefined) stage.order = order;
    if (isActive !== undefined) stage.isActive = isActive;

    await stage.save();

    // Log audit event
    await AuditService.logUpdate(
      req.user,
      'CRequestStage',
      stage._id,
      oldStage,
      stage.toJSON(),
      req,
      `Counseling request stage '${stage.label}' updated by ${req.user.name || req.user.email}`
    );

    return res.json({ success: true, message: 'Stage updated.', data: stage });
  } catch (error) {
    return res.status(500).json({ success: false, message: 'Failed to update stage.' });
  }
};

/**
 * DELETE /api/crequests/stages/:id — delete a stage (Admin)
 */
const deleteStage = async (req, res) => {
  try {
    const stage = await CRequestStage.findById(req.params.id);
    if (!stage) return res.status(404).json({ success: false, message: 'Stage not found.' });

    await CRequestStage.findByIdAndDelete(req.params.id);

    // Log audit event
    await AuditService.logDelete(
      req.user,
      'CRequestStage',
      stage._id,
      stage.toJSON(),
      req,
      `Counseling request stage '${stage.label}' deleted by ${req.user.name || req.user.email}`
    );

    return res.json({ success: true, message: 'Stage deleted.' });
  } catch (error) {
    return res.status(500).json({ success: false, message: 'Failed to delete stage.' });
  }
};

// ─── REQUEST MANAGEMENT ──────────────────────────────────────────────────────

/**
 * POST /api/crequests — create a new request (Agent/Agent Staff)
 * Counsellor is automatically the agent's RM
 */
const createRequest = async (req, res) => {
  try {
    const user = req.user;
    const { subject, message, priority } = req.body;

    if (!subject || !message) {
      return res.status(400).json({ success: false, message: 'Subject and message are required.' });
    }

    const isStaff = user?.role === 'AGENT_STAFF' || req.userRole === 'AGENT_STAFF';
    const agentId = isStaff ? (user?.agent || user?.agentId || user?.agent_id) : user?._id;

    if (!agentId) {
      return res.status(400).json({
        success: false,
        message: 'No parent agent found for this account.'
      });
    }

    // Get the agent's RM
    const counsellor = await getAgentRM(agentId);
    if (!counsellor) {
      return res.status(400).json({
        success: false,
        message: 'No relationship manager assigned to this account. Please contact admin.'
      });
    }

    let agentName, agentEmail;
    if (isStaff) {
      const parentAgent = await Agent.findById(agentId);
      agentName = parentAgent?.companyName || `${parentAgent?.firstName || ''} ${parentAgent?.lastName || ''}`.trim() || user?.email;
      agentEmail = parentAgent?.email || user?.email;
    } else {
      agentName = `${user?.firstName || ''} ${user?.lastName || ''}`.trim() || user?.email;
      agentEmail = user?.email;
    }

    const crequest = new CRequest({
      agent: agentId,
      agentName,
      agentEmail,
      createdBy: user?._id,
      counsellor: counsellor._id,
      counsellorName: counsellor.fullName || `${counsellor.firstName || ''} ${counsellor.lastName || ''}`.trim(),
      counsellorEmail: counsellor.email,
      subject: subject.trim(),
      priority: priority || 'normal',
      status: 'open',
      messages: [{
        sender: 'agent',
        senderId: user?._id,
        senderName: `${user?.firstName || ''} ${user?.lastName || ''}`.trim() || user?.email,
        senderEmail: user?.email,
        message: message.trim()
      }],
      lastRepliedAt: new Date()
    });

    await crequest.save();

    // Log audit event
    await AuditService.logCreate(
      req.user,
      'CRequest',
      crequest._id,
      crequest.toJSON(),
      req,
      `Counseling request '${subject}' (Ref: ${crequest.referenceNumber}) created by ${agentName}`
    );

    // Email counsellor
    try {
      await emailService.sendRequestCreatedToCounsellor(crequest, user);
    } catch (e) {
      logger.warn('Request creation email failed', { error: e.message });
    }

    return res.status(201).json({ success: true, message: 'Request sent to your relationship manager.', data: crequest });
  } catch (error) {
    logger.error('createRequest error', { error: error.message });
    return res.status(500).json({ success: false, message: 'Failed to create request.', error: error.message });
  }
};

/**
 * GET /api/crequests/my — agent's own requests
 */
const getAgentRequests = async (req, res) => {
  try {
    const { status, page = 1, limit = 50 } = req.query;
    const isStaff = req.user?.role === 'AGENT_STAFF' || req.userRole === 'AGENT_STAFF';

    let filter;
    if (isStaff) {
      filter = { createdBy: req.user?._id };
    } else {
      filter = {
        $or: [
          { createdBy: req.user?._id },
          { createdBy: { $exists: false }, agent: req.user?._id }
        ]
      };
    }

    if (status) filter.status = status;

    const total = await CRequest.countDocuments(filter);
    const requests = await CRequest.find(filter)
      .sort({ updatedAt: -1 })
      .skip((page - 1) * parseInt(limit))
      .limit(parseInt(limit))
      .select('-messages');

    return res.json({ success: true, data: requests, total });
  } catch (error) {
    return res.status(500).json({ success: false, message: 'Failed to fetch requests.' });
  }
};

/**
 * GET /api/crequests/assigned — counsellor's assigned requests
 */
const getCounsellorRequests = async (req, res) => {
  try {
    const { status, search, page = 1, limit = 50 } = req.query;
    const filter = { counsellor: req.user._id };
    if (status) filter.status = status;
    if (search) {
      const rx = new RegExp(search, 'i');
      filter.$or = [{ subject: rx }, { agentName: rx }, { referenceNumber: rx }];
    }

    const total = await CRequest.countDocuments(filter);
    const requests = await CRequest.find(filter)
      .sort({ updatedAt: -1 })
      .skip((page - 1) * parseInt(limit))
      .limit(parseInt(limit))
      .select('-messages');

    return res.json({ success: true, data: requests, total });
  } catch (error) {
    return res.status(500).json({ success: false, message: 'Failed to fetch requests.' });
  }
};

/**
 * GET /api/crequests — all requests (Admin)
 */
const getAllRequests = async (req, res) => {
  try {
    const { status, agentId, counsellorId, search, page = 1, limit = 50 } = req.query;
    const filter = {};
    if (status) filter.status = status;
    if (agentId) filter.agent = agentId;
    if (counsellorId) filter.counsellor = counsellorId;
    if (search) {
      const rx = new RegExp(search, 'i');
      filter.$or = [{ subject: rx }, { agentName: rx }, { counsellorName: rx }, { referenceNumber: rx }];
    }

    const total = await CRequest.countDocuments(filter);
    const requests = await CRequest.find(filter)
      .sort({ updatedAt: -1 })
      .skip((page - 1) * parseInt(limit))
      .limit(parseInt(limit))
      .select('-messages');

    return res.json({ success: true, data: requests, total });
  } catch (error) {
    return res.status(500).json({ success: false, message: 'Failed to fetch requests.' });
  }
};

/**
 * GET /api/crequests/:id — single request with full messages
 */
const getRequestById = async (req, res) => {
  try {
    const crequest = await CRequest.findById(req.params.id);
    if (!crequest) return res.status(404).json({ success: false, message: 'Request not found.' });

    const role = req.userRole;
    let hasAccess = false;
    if (role === 'AGENT_STAFF') {
      hasAccess = crequest.createdBy && crequest.createdBy.toString() === req.user._id.toString();
    } else if (role === 'AGENT') {
      hasAccess = (crequest.createdBy && crequest.createdBy.toString() === req.user._id.toString()) ||
                  (!crequest.createdBy && crequest.agent.toString() === req.user._id.toString());
    } else {
      hasAccess = true;
    }

    if ((role === 'AGENT' || role === 'AGENT_STAFF') && !hasAccess) {
      return res.status(403).json({ success: false, message: 'Access denied.' });
    }
    if (role === 'COUNSELLOR' && crequest.counsellor.toString() !== req.user._id.toString()) {
      return res.status(403).json({ success: false, message: 'Access denied.' });
    }

    return res.json({ success: true, data: crequest });
  } catch (error) {
    return res.status(500).json({ success: false, message: 'Failed to fetch request.' });
  }
};

/**
 * POST /api/crequests/:id/reply — reply to a request
 */
const replyToRequest = async (req, res) => {
  try {
    const { stage } = req.body; 
    let { message } = req.body;
    
    // Safeguard against message being an array or non-string
    if (message && typeof message !== 'string') {
      message = Array.isArray(message) ? message[0] : String(message);
    }
    const msgStr = message || '';

    if (!msgStr.trim() && (!req.files || req.files.length === 0)) {
      return res.status(400).json({ success: false, message: 'Message or attachment is required.' });
    }

    const crequest = await CRequest.findById(req.params.id);
    if (!crequest) return res.status(404).json({ success: false, message: 'Request not found.' });

    const role = req.userRole;
    const oldRequest = JSON.parse(JSON.stringify(crequest.toObject()));

    // Check if terminal stage
    if (role !== 'AGENT' && role !== 'AGENT_STAFF') {
      // Only non-agent can see terminal restriction
      const currentStage = await CRequestStage.findOne({ value: crequest.status });
      if (currentStage?.isTerminal) {
        return res.status(400).json({ success: false, message: 'This request is closed and cannot be replied to.' });
      }
    }

    // Access control
    let hasAccess = false;
    if (role === 'AGENT_STAFF') {
      hasAccess = crequest.createdBy && crequest.createdBy.toString() === req.user._id.toString();
    } else if (role === 'AGENT') {
      hasAccess = (crequest.createdBy && crequest.createdBy.toString() === req.user._id.toString()) ||
                  (!crequest.createdBy && crequest.agent.toString() === req.user._id.toString());
    } else {
      hasAccess = true;
    }

    if ((role === 'AGENT' || role === 'AGENT_STAFF') && !hasAccess) {
      return res.status(403).json({ success: false, message: 'Access denied.' });
    }
    if (role === 'COUNSELLOR' && crequest.counsellor.toString() !== req.user._id.toString()) {
      return res.status(403).json({ success: false, message: 'Access denied.' });
    }

    let senderType, senderName;
    if (role === 'AGENT' || role === 'AGENT_STAFF') {
      senderType = 'agent';
      senderName = `${req.user.firstName || ''} ${req.user.lastName || ''}`.trim() || req.user.email;
    } else if (role === 'COUNSELLOR') {
      senderType = 'counsellor';
      senderName = req.user.fullName || `${req.user.firstName || ''} ${req.user.lastName || ''}`.trim() || req.user.email;
    } else {
      senderType = 'admin';
      senderName = 'Admin';
    }

    // Process attachments
    const attachments = [];
    if (req.files && req.files.length > 0) {
      for (const file of req.files) {
        attachments.push({
          url: `/uploads/crequests/${file.filename}`,
          originalName: file.originalname,
          fileType: file.mimetype,
          size: file.size
        });
      }
    }

    const newMessage = {
      sender: senderType,
      senderId: req.user._id,
      senderName,
      senderEmail: req.user.email,
      message: msgStr.trim(),
      attachments
    };

    // Detect Admin / Counsellor handler change
    const isSenderAdmin = role === 'ADMIN' || role === 'SUPER_ADMIN';
    const isSenderCounsellor = role === 'COUNSELLOR';
    
    if (isSenderAdmin || isSenderCounsellor) {
      // Look for the last message sent by someone acting as support (not agent, not system)
      const lastSupportMsg = [...crequest.messages].reverse().find(m => m.sender !== 'agent' && m.sender !== 'system');
      
      const wasLastAdmin = lastSupportMsg && (lastSupportMsg.sender === 'admin' || lastSupportMsg.sender === 'superadmin');
      const wasLastCounsellor = lastSupportMsg && lastSupportMsg.sender === 'counsellor';

      if (isSenderAdmin && wasLastCounsellor) {
        crequest.messages.push({
          sender: 'system',
          senderId: req.user._id,
          senderName: 'System',
          senderEmail: 'system@crm.com',
          message: `Request moved to Admin`,
          type: 'handler_change',
          handlerValue: 'Admin'
        });
      } else if (isSenderCounsellor && wasLastAdmin) {
        crequest.messages.push({
          sender: 'system',
          senderId: req.user._id,
          senderName: 'System',
          senderEmail: 'system@crm.com',
          message: `Request moved to ${senderName}`,
          type: 'handler_change',
          handlerValue: 'Counsellor'
        });
      }
    }

    crequest.messages.push(newMessage);
    crequest.lastRepliedAt = new Date();

    // Update unread badges
    if (role === 'AGENT') {
      crequest.unreadCountCounsellor = (crequest.unreadCountCounsellor || 0) + 1;
      crequest.unreadCountAgent = 0;
    } else if (role === 'COUNSELLOR') {
      crequest.unreadCountAgent = (crequest.unreadCountAgent || 0) + 1;
      crequest.unreadCountCounsellor = 0;
    } else {
      crequest.unreadCountAgent = (crequest.unreadCountAgent || 0) + 1;
      crequest.unreadCountCounsellor = (crequest.unreadCountCounsellor || 0) + 1;
    }

    // If counsellor sends a reply with a stage update
    if ((role === 'COUNSELLOR' || role === 'SUPER_ADMIN' || role === 'ADMIN') && stage && stage !== crequest.status) {
      crequest.status = stage;
      
      crequest.messages.push({
        sender: 'system',
        senderId: req.user._id,
        senderName: 'System',
        senderEmail: 'system@crm.com',
        message: 'Stage changed',
        type: 'status_change',
        statusValue: stage
      });

      // Check if it's a terminal stage
      const stageDoc = await CRequestStage.findOne({ value: stage });
      if (stageDoc?.isTerminal) {
        crequest.closedAt = new Date();
      }
    }

    await crequest.save();

    // Log audit event
    await AuditService.logUpdate(
      req.user,
      'CRequest',
      crequest._id,
      oldRequest,
      crequest.toJSON(),
      req,
      `${senderName} replied to request '${crequest.subject}' (Ref: ${crequest.referenceNumber})`
    );

    // Emit Socket event to both parties
    const io = req.app.get('io');
    if (io) {
      io.to(crequest._id.toString()).emit('request_updated', { requestId: crequest._id });
      io.to(crequest.agent.toString()).emit('request_updated', { requestId: crequest._id });
      io.to(crequest.counsellor.toString()).emit('request_updated', { requestId: crequest._id });
    }

    // Email notifications
    try {
      if (role === 'COUNSELLOR') {
        await emailService.sendRequestRepliedToAgent(crequest, req.user, newMessage);
      } else if (role === 'AGENT') {
        await emailService.sendRequestRepliedToCounsellor(crequest, req.user, newMessage);
      }
    } catch (e) {
      logger.warn('Reply email failed', { error: e.message });
    }

    return res.json({ success: true, message: 'Reply sent.', data: crequest });
  } catch (error) {
    logger.error('replyToRequest error', { error: error.message });
    return res.status(500).json({ success: false, message: 'Failed to send reply.' });
  }
};

/**
 * PUT /api/crequests/:id/status — update status only (Counsellor/Admin)
 */
const updateRequestStatus = async (req, res) => {
  try {
    const { status } = req.body;
    if (!status) return res.status(400).json({ success: false, message: 'Status is required.' });

    const crequest = await CRequest.findById(req.params.id);
    if (!crequest) return res.status(404).json({ success: false, message: 'Request not found.' });

    const role = req.userRole;
    if (role === 'COUNSELLOR' && crequest.counsellor.toString() !== req.user._id.toString()) {
      return res.status(403).json({ success: false, message: 'Access denied.' });
    }

    if (crequest.status !== status) {
      const oldRequest = crequest.toJSON();
      crequest.status = status;

      crequest.messages.push({
        sender: 'system',
        senderId: req.user._id,
        senderName: 'System',
        senderEmail: 'system@crm.com',
        message: 'Stage changed',
        type: 'status_change',
        statusValue: status
      });

      // Check if terminal
      const stageDoc = await CRequestStage.findOne({ value: status });
      if (stageDoc?.isTerminal) crequest.closedAt = new Date();

      await crequest.save();

      // Log audit event
      await AuditService.logStatusChange(
        req.user,
        'CRequest',
        crequest._id,
        oldRequest.status,
        status,
        req,
        `Request '${crequest.subject}' status changed to '${status}' by ${req.user.name || req.user.email}`
      );

      try {
        await emailService.sendRequestStatusChanged(crequest, req.user);
      } catch (e) {
        logger.warn('Status change email failed', { error: e.message });
      }
    }

    return res.json({ success: true, message: 'Status updated.', data: crequest });
  } catch (error) {
    return res.status(500).json({ success: false, message: 'Failed to update status.' });
  }
};

/**
 * GET /api/crequests/rm-info — agent's RM info
 */
const getMyRM = async (req, res) => {
  try {
    const isStaff = req.user?.role === 'AGENT_STAFF' || req.userRole === 'AGENT_STAFF';
    const agentId = isStaff ? (req.user?.agent || req.user?.agentId || req.user?.agent_id) : req.user?._id;

    const counsellor = await getAgentRM(agentId);
    return res.json({ success: true, data: counsellor || null });
  } catch (error) {
    return res.status(500).json({ success: false, message: 'Failed to fetch RM info.' });
  }
};

/**
 * POST /api/crequests/:id/read — mark thread as read
 */
const markAsRead = async (req, res) => {
  try {
    const crequest = await CRequest.findById(req.params.id);
    if (!crequest) return res.status(404).json({ success: false, message: 'Request not found.' });

    const role = req.userRole;
    let hasAccess = false;
    if (role === 'AGENT_STAFF') {
      hasAccess = crequest.createdBy && crequest.createdBy.toString() === req.user._id.toString();
    } else if (role === 'AGENT') {
      hasAccess = (crequest.createdBy && crequest.createdBy.toString() === req.user._id.toString()) ||
                  (!crequest.createdBy && crequest.agent.toString() === req.user._id.toString());
    } else {
      hasAccess = true;
    }

    if ((role === 'AGENT' || role === 'AGENT_STAFF')) {
      if (!hasAccess) return res.status(403).json({ success: false });
      crequest.unreadCountAgent = 0;
    } else if (role === 'COUNSELLOR') {
      if (crequest.counsellor.toString() !== req.user._id.toString()) return res.status(403).json({ success: false });
      crequest.unreadCountCounsellor = 0;
    }

    await crequest.save();
    
    // Broadcast unread clear to sync tabs
    const io = req.app.get('io');
    if (io) {
      io.to(req.user._id.toString()).emit('unread_cleared', { requestId: crequest._id });
    }

    return res.json({ success: true, data: crequest });
  } catch (error) {
    return res.status(500).json({ success: false });
  }
};

/**
 * DELETE /api/crequests/:id — Delete a closed request
 */
const deleteRequest = async (req, res) => {
  try {
    const crequest = await CRequest.findById(req.params.id);
    if (!crequest) return res.status(404).json({ success: false, message: 'Request not found.' });

    const role = req.userRole;
    if (role === 'COUNSELLOR' && crequest.counsellor.toString() !== req.user._id.toString()) {
      return res.status(403).json({ success: false, message: 'Access denied.' });
    }

    // Verify terminal state
    const currentStage = await CRequestStage.findOne({ value: crequest.status });
    if (!currentStage?.isTerminal && crequest.status?.toLowerCase() !== 'closed' && crequest.status?.toLowerCase() !== 'resolved') {
      return res.status(400).json({ success: false, message: 'Only closed requests can be deleted.' });
    }

    await CRequest.findByIdAndDelete(req.params.id);

    // Log audit event
    await AuditService.logDelete(
      req.user,
      'CRequest',
      crequest._id,
      crequest.toJSON(),
      req,
      `Counseling request '${crequest.subject}' (Ref: ${crequest.referenceNumber}) deleted by ${req.user.name || req.user.email}`
    );

    return res.json({ success: true, message: 'Request deleted successfully.' });
  } catch (error) {
    logger.error('deleteRequest error', { error: error.message });
    return res.status(500).json({ success: false, message: 'Failed to delete request.' });
  }
};

module.exports = {
  // Stages
  getStages,
  getAllStages,
  createStage,
  updateStage,
  deleteStage,
  // Requests
  createRequest,
  getAgentRequests,
  getCounsellorRequests,
  getAllRequests,
  getRequestById,
  replyToRequest,
  updateRequestStatus,
  getMyRM,
  markAsRead,
  deleteRequest
};
