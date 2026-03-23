const mongoose = require('mongoose');
const { Event, Agent, Student } = require('../models');
const ResponseHandler = require('../utils/responseHandler');
const logger = require('../utils/logger');
const fs = require('fs');
const path = require('path');

const escapeRegex = (value = '') =>
  String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const parseBoolean = (value, fallback = false) => {
  if (typeof value === 'boolean') return value;
  if (typeof value === 'string') {
    const normalized = value.trim().toLowerCase();
    if (normalized === 'true') return true;
    if (normalized === 'false') return false;
  }
  return fallback;
};

const isTruthyString = (value) => typeof value === 'string' && value.trim().length > 0;

const parseAgentIds = (rawAgentIds) => {
  let candidateIds = [];

  if (Array.isArray(rawAgentIds)) {
    candidateIds = rawAgentIds.flatMap((item) => {
      if (Array.isArray(item)) return item;
      if (typeof item === 'string' && item.trim().startsWith('[')) {
        try {
          const parsed = JSON.parse(item);
          return Array.isArray(parsed) ? parsed : [];
        } catch (error) {
          return [item];
        }
      }
      return [item];
    });
  } else if (typeof rawAgentIds === 'string') {
    const trimmed = rawAgentIds.trim();
    if (!trimmed) return [];

    if (trimmed.startsWith('[')) {
      try {
        const parsed = JSON.parse(trimmed);
        candidateIds = Array.isArray(parsed) ? parsed : [];
      } catch (error) {
        candidateIds = trimmed.split(',');
      }
    } else {
      candidateIds = trimmed.split(',');
    }
  }

  const uniqueValidIds = [
    ...new Set(
      candidateIds
        .map((id) => String(id || '').trim())
        .filter((id) => mongoose.Types.ObjectId.isValid(id))
    ),
  ];

  return uniqueValidIds;
};

const buildAgentQuery = ({ search, country, state, city }) => {
  const query = { approvalStatus: 'approved' };

  if (isTruthyString(country)) {
    query.country = { $regex: new RegExp(`^${escapeRegex(country.trim())}$`, 'i') };
  }
  if (isTruthyString(state)) {
    query.state = { $regex: new RegExp(`^${escapeRegex(state.trim())}$`, 'i') };
  }
  if (isTruthyString(city)) {
    query.city = { $regex: new RegExp(`^${escapeRegex(city.trim())}$`, 'i') };
  }

  if (isTruthyString(search)) {
    const safeSearch = escapeRegex(search.trim());
    query.$or = [
      { uniqueId: { $regex: safeSearch, $options: 'i' } },
      { firstName: { $regex: safeSearch, $options: 'i' } },
      { lastName: { $regex: safeSearch, $options: 'i' } },
      { email: { $regex: safeSearch, $options: 'i' } },
      { companyName: { $regex: safeSearch, $options: 'i' } },
      { city: { $regex: safeSearch, $options: 'i' } },
      { state: { $regex: safeSearch, $options: 'i' } },
      { country: { $regex: safeSearch, $options: 'i' } },
    ];
  }

  return query;
};

const normalizePagination = (page = 1, limit = 10, maxLimit = 200) => {
  const parsedPage = Number.parseInt(page, 10);
  const parsedLimit = Number.parseInt(limit, 10);

  return {
    page: Number.isFinite(parsedPage) && parsedPage > 0 ? parsedPage : 1,
    limit:
      Number.isFinite(parsedLimit) && parsedLimit > 0
        ? Math.min(parsedLimit, maxLimit)
        : 10,
  };
};

const isValidHttpUrl = (value = '') => {
  try {
    const parsed = new URL(value);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch (error) {
    return false;
  }
};

const mapEventPayload = (eventDoc) => {
  const event = eventDoc.toObject ? eventDoc.toObject() : eventDoc;
  return {
    ...event,
    assignedAgentCount: Array.isArray(event.agentIds) ? event.agentIds.length : 0,
  };
};

const resolveStudentLinkedAgentIds = async (studentDoc) => {
  const ids = new Set();

  if (studentDoc?.agentId && mongoose.Types.ObjectId.isValid(studentDoc.agentId)) {
    ids.add(String(studentDoc.agentId));
  }

  if (
    studentDoc?.addedByModel === 'Agent' &&
    studentDoc?.addedBy &&
    mongoose.Types.ObjectId.isValid(studentDoc.addedBy)
  ) {
    ids.add(String(studentDoc.addedBy));
  }

  const referredBy = String(studentDoc?.referredBy || '').trim();
  if (referredBy) {
    const [agentById, agentByUnique] = await Promise.all([
      mongoose.Types.ObjectId.isValid(referredBy)
        ? Agent.findById(referredBy).select('_id').lean()
        : Promise.resolve(null),
      Agent.findOne({ uniqueId: referredBy }).select('_id').lean(),
    ]);

    if (agentById?._id) ids.add(String(agentById._id));
    if (agentByUnique?._id) ids.add(String(agentByUnique._id));
  }

  return Array.from(ids);
};

const deleteEventImageFile = (imageUrl = '') => {
  if (typeof imageUrl !== 'string' || !imageUrl.trim()) return;

  const marker = '/uploads/events/';
  const markerIndex = imageUrl.indexOf(marker);
  if (markerIndex === -1) return;

  const filename = imageUrl.slice(markerIndex + marker.length).trim();
  if (!filename) return;

  const filePath = path.join(process.cwd(), 'uploads', 'events', filename);
  if (fs.existsSync(filePath)) {
    fs.unlinkSync(filePath);
  }
};

class EventController {
  static async createEvent(req, res) {
    try {
      const title = String(req.body.title || '').trim();
      const description = String(req.body.description || '').trim();
      const scheduleDate = req.body.scheduleDate;
      const targetUrl = String(req.body.targetUrl || req.body.url || '').trim();
      const includeAgents = parseBoolean(req.body.includeAgents, true);
      const includeStudents = parseBoolean(req.body.includeStudents, false);
      const agentIds = parseAgentIds(req.body.agentIds);

      if (!title || !description || !scheduleDate || !targetUrl) {
        return ResponseHandler.badRequest(
          res,
          'Title, description, schedule date and URL are required'
        );
      }

      if (!includeAgents && !includeStudents) {
        return ResponseHandler.badRequest(
          res,
          'At least one audience must be selected (agent or student)'
        );
      }

      if (!isValidHttpUrl(targetUrl)) {
        return ResponseHandler.badRequest(res, 'Please provide a valid URL (http/https)');
      }

      const parsedDate = new Date(scheduleDate);
      if (Number.isNaN(parsedDate.getTime())) {
        return ResponseHandler.badRequest(res, 'Invalid schedule date');
      }

      if (!agentIds.length) {
        return ResponseHandler.badRequest(res, 'Please select at least one agent');
      }

      const approvedAgents = await Agent.find({
        _id: { $in: agentIds },
        approvalStatus: 'approved',
      })
        .select('_id')
        .lean();

      if (approvedAgents.length !== agentIds.length) {
        return ResponseHandler.badRequest(
          res,
          'Some selected agents are invalid or not approved'
        );
      }

      const imageUrl = req.file ? `/uploads/events/${req.file.filename}` : '';

      const event = await Event.create({
        title,
        description,
        scheduleDate: parsedDate,
        targetUrl,
        includeAgents,
        includeStudents,
        agentIds,
        imageUrl,
        createdBy: req.userId,
      });

      const populatedEvent = await Event.findById(event._id)
        .populate('createdBy', 'name email role')
        .lean();

      return ResponseHandler.created(
        res,
        'Event created successfully',
        mapEventPayload(populatedEvent)
      );
    } catch (error) {
      if (error?.name === 'ValidationError' || error?.name === 'CastError') {
        return ResponseHandler.badRequest(res, error.message || 'Invalid event payload');
      }
      logger.error('Create event error', { error: error.message });
      return ResponseHandler.serverError(res, 'Failed to create event', error);
    }
  }

  static async getAdminEvents(req, res) {
    try {
      const { page, limit } = normalizePagination(req.query.page, req.query.limit, 100);
      const {
        search,
        country,
        state,
        city,
        includeAgents,
        includeStudents,
        startDate,
        endDate,
      } = req.query;

      const query = {};

      if (isTruthyString(search)) {
        const safeSearch = escapeRegex(search.trim());
        query.$or = [
          { title: { $regex: safeSearch, $options: 'i' } },
          { description: { $regex: safeSearch, $options: 'i' } },
        ];
      }

      if (typeof includeAgents !== 'undefined' && includeAgents !== 'all') {
        query.includeAgents = parseBoolean(includeAgents, true);
      }

      if (typeof includeStudents !== 'undefined' && includeStudents !== 'all') {
        query.includeStudents = parseBoolean(includeStudents, false);
      }

      if (startDate || endDate) {
        query.scheduleDate = {};
        if (startDate) {
          const parsedStartDate = new Date(startDate);
          if (!Number.isNaN(parsedStartDate.getTime())) {
            query.scheduleDate.$gte = parsedStartDate;
          }
        }
        if (endDate) {
          const parsedEndDate = new Date(endDate);
          if (!Number.isNaN(parsedEndDate.getTime())) {
            parsedEndDate.setHours(23, 59, 59, 999);
            query.scheduleDate.$lte = parsedEndDate;
          }
        }
      }

      if (isTruthyString(country) || isTruthyString(state) || isTruthyString(city)) {
        const locationAgentIds = await Agent.find(
          buildAgentQuery({ country, state, city })
        )
          .distinct('_id')
          .lean();

        if (!locationAgentIds.length) {
          return ResponseHandler.paginated(res, 'Events retrieved successfully', [], {
            page,
            limit,
            totalItems: 0,
          });
        }

        query.agentIds = { $in: locationAgentIds };
      }

      const skip = (page - 1) * limit;
      const [events, totalItems] = await Promise.all([
        Event.find(query)
          .populate('createdBy', 'name email role')
          .sort({ createdAt: -1 })
          .skip(skip)
          .limit(limit),
        Event.countDocuments(query),
      ]);

      return ResponseHandler.paginated(
        res,
        'Events retrieved successfully',
        events.map(mapEventPayload),
        {
          page,
          limit,
          totalItems,
        }
      );
    } catch (error) {
      logger.error('Get admin events error', { error: error.message });
      return ResponseHandler.serverError(res, 'Failed to get events', error);
    }
  }

  static async getEligibleAgents(req, res) {
    try {
      const { page, limit } = normalizePagination(req.query.page, req.query.limit, 200);
      const { search, country, state, city, idsOnly } = req.query;

      const query = buildAgentQuery({ search, country, state, city });

      if (parseBoolean(idsOnly, false)) {
        const agentIds = await Agent.find(query).distinct('_id').lean();
        return ResponseHandler.success(res, 'Eligible agents retrieved successfully', {
          agentIds,
          total: agentIds.length,
        });
      }

      const skip = (page - 1) * limit;
      const [agents, totalItems] = await Promise.all([
        Agent.find(query)
          .select(
            '_id uniqueId firstName lastName email companyName country state city approvalStatus status'
          )
          .sort({ createdAt: -1 })
          .skip(skip)
          .limit(limit)
          .lean(),
        Agent.countDocuments(query),
      ]);

      return ResponseHandler.paginated(res, 'Eligible agents retrieved successfully', agents, {
        page,
        limit,
        totalItems,
      });
    } catch (error) {
      logger.error('Get eligible agents error', { error: error.message });
      return ResponseHandler.serverError(res, 'Failed to fetch eligible agents', error);
    }
  }

  static async getAgentMyEvents(req, res) {
    try {
      const { page, limit } = normalizePagination(req.query.page, req.query.limit, 100);
      const search = String(req.query.search || '').trim();
      const skip = (page - 1) * limit;
      const agentId = req.userRole === 'AGENT_STAFF' ? req.user?.agent_id : req.userId;

      if (!agentId) {
        return ResponseHandler.badRequest(res, 'Agent context not found');
      }

      const query = {
        isActive: true,
        includeAgents: true,
        agentIds: mongoose.Types.ObjectId.isValid(agentId) ? agentId : null,
      };

      if (search) {
        const safeSearch = escapeRegex(search);
        query.$or = [
          { title: { $regex: safeSearch, $options: 'i' } },
          { description: { $regex: safeSearch, $options: 'i' } },
        ];
      }

      const [events, totalItems] = await Promise.all([
        Event.find(query)
          .sort({ scheduleDate: 1, createdAt: -1 })
          .skip(skip)
          .limit(limit)
          .lean(),
        Event.countDocuments(query),
      ]);

      return ResponseHandler.paginated(
        res,
        'My events retrieved successfully',
        events.map(mapEventPayload),
        { page, limit, totalItems }
      );
    } catch (error) {
      logger.error('Get agent events error', { error: error.message });
      return ResponseHandler.serverError(res, 'Failed to fetch agent events', error);
    }
  }

  static async getStudentMyEvents(req, res) {
    try {
      const { page, limit } = normalizePagination(req.query.page, req.query.limit, 100);
      const search = String(req.query.search || '').trim();
      const skip = (page - 1) * limit;

      const student = await Student.findById(req.userId)
        .select('agentId referredBy addedBy addedByModel')
        .lean();

      if (!student) {
        return ResponseHandler.notFound(res, 'Student not found');
      }

      const linkedAgentIds = await resolveStudentLinkedAgentIds(student);
      if (!linkedAgentIds.length) {
        return ResponseHandler.paginated(res, 'My events retrieved successfully', [], {
          page,
          limit,
          totalItems: 0,
        });
      }

      const query = {
        isActive: true,
        includeStudents: true,
        agentIds: { $in: linkedAgentIds },
      };

      if (search) {
        const safeSearch = escapeRegex(search);
        query.$or = [
          { title: { $regex: safeSearch, $options: 'i' } },
          { description: { $regex: safeSearch, $options: 'i' } },
        ];
      }

      const [events, totalItems] = await Promise.all([
        Event.find(query)
          .sort({ scheduleDate: 1, createdAt: -1 })
          .skip(skip)
          .limit(limit)
          .lean(),
        Event.countDocuments(query),
      ]);

      return ResponseHandler.paginated(
        res,
        'My events retrieved successfully',
        events.map(mapEventPayload),
        { page, limit, totalItems }
      );
    } catch (error) {
      logger.error('Get student events error', { error: error.message });
      return ResponseHandler.serverError(res, 'Failed to fetch student events', error);
    }
  }

  static async updateEvent(req, res) {
    try {
      const { id } = req.params;
      if (!mongoose.Types.ObjectId.isValid(id)) {
        return ResponseHandler.badRequest(res, 'Invalid event ID');
      }

      const existingEvent = await Event.findById(id);
      if (!existingEvent) {
        return ResponseHandler.notFound(res, 'Event not found');
      }

      const title = String(req.body.title || '').trim();
      const description = String(req.body.description || '').trim();
      const scheduleDate = req.body.scheduleDate;
      const targetUrl = String(req.body.targetUrl || req.body.url || '').trim();
      const includeAgents = parseBoolean(req.body.includeAgents, true);
      const includeStudents = parseBoolean(req.body.includeStudents, false);
      const agentIds = parseAgentIds(req.body.agentIds);

      if (!title || !description || !scheduleDate || !targetUrl) {
        return ResponseHandler.badRequest(
          res,
          'Title, description, schedule date and URL are required'
        );
      }

      if (!includeAgents && !includeStudents) {
        return ResponseHandler.badRequest(
          res,
          'At least one audience must be selected (agent or student)'
        );
      }

      if (!isValidHttpUrl(targetUrl)) {
        return ResponseHandler.badRequest(res, 'Please provide a valid URL (http/https)');
      }

      const parsedDate = new Date(scheduleDate);
      if (Number.isNaN(parsedDate.getTime())) {
        return ResponseHandler.badRequest(res, 'Invalid schedule date');
      }

      if (!agentIds.length) {
        return ResponseHandler.badRequest(res, 'Please select at least one agent');
      }

      const approvedAgents = await Agent.find({
        _id: { $in: agentIds },
        approvalStatus: 'approved',
      })
        .select('_id')
        .lean();

      if (approvedAgents.length !== agentIds.length) {
        return ResponseHandler.badRequest(
          res,
          'Some selected agents are invalid or not approved'
        );
      }

      let imageUrl = existingEvent.imageUrl || '';
      if (req.file) {
        if (existingEvent.imageUrl) {
          deleteEventImageFile(existingEvent.imageUrl);
        }
        imageUrl = `/uploads/events/${req.file.filename}`;
      }

      existingEvent.title = title;
      existingEvent.description = description;
      existingEvent.scheduleDate = parsedDate;
      existingEvent.targetUrl = targetUrl;
      existingEvent.includeAgents = includeAgents;
      existingEvent.includeStudents = includeStudents;
      existingEvent.agentIds = agentIds;
      existingEvent.imageUrl = imageUrl;

      await existingEvent.save();

      const updatedEvent = await Event.findById(existingEvent._id)
        .populate('createdBy', 'name email role')
        .lean();

      return ResponseHandler.success(
        res,
        'Event updated successfully',
        mapEventPayload(updatedEvent)
      );
    } catch (error) {
      if (error?.name === 'ValidationError' || error?.name === 'CastError') {
        return ResponseHandler.badRequest(res, error.message || 'Invalid event payload');
      }
      logger.error('Update event error', { error: error.message });
      return ResponseHandler.serverError(res, 'Failed to update event', error);
    }
  }

  static async deleteEvent(req, res) {
    try {
      const { id } = req.params;
      if (!mongoose.Types.ObjectId.isValid(id)) {
        return ResponseHandler.badRequest(res, 'Invalid event ID');
      }

      const event = await Event.findById(id);
      if (!event) {
        return ResponseHandler.notFound(res, 'Event not found');
      }

      if (event.imageUrl) {
        deleteEventImageFile(event.imageUrl);
      }

      await Event.findByIdAndDelete(id);
      return ResponseHandler.success(res, 'Event deleted successfully');
    } catch (error) {
      logger.error('Delete event error', { error: error.message });
      return ResponseHandler.serverError(res, 'Failed to delete event', error);
    }
  }

  static async getEventById(req, res) {
    try {
      const { id } = req.params;
      if (!mongoose.Types.ObjectId.isValid(id)) {
        return ResponseHandler.badRequest(res, 'Invalid event ID');
      }

      const event = await Event.findById(id)
        .populate('createdBy', 'name email role')
        .populate('agentIds', '_id firstName lastName companyName uniqueId email')
        .lean();

      if (!event) {
        return ResponseHandler.notFound(res, 'Event not found');
      }

      const role = req.userRole;
      if (role === 'SUPER_ADMIN' || role === 'ADMIN') {
        return ResponseHandler.success(res, 'Event retrieved successfully', mapEventPayload(event));
      }

      const assignedAgentIds = new Set((event.agentIds || []).map((agent) => String(agent._id || agent)));

      if (role === 'AGENT' || role === 'AGENT_STAFF') {
        const currentAgentId = role === 'AGENT_STAFF' ? req.user?.agent_id : req.userId;
        if (!event.includeAgents || !assignedAgentIds.has(String(currentAgentId))) {
          return ResponseHandler.forbidden(res, 'You are not allowed to access this event');
        }

        return ResponseHandler.success(res, 'Event retrieved successfully', mapEventPayload(event));
      }

      if (role === 'STUDENT') {
        if (!event.includeStudents) {
          return ResponseHandler.forbidden(res, 'You are not allowed to access this event');
        }

        const student = await Student.findById(req.userId)
          .select('agentId referredBy addedBy addedByModel')
          .lean();

        if (!student) {
          return ResponseHandler.notFound(res, 'Student not found');
        }

        const linkedAgentIds = await resolveStudentLinkedAgentIds(student);
        const hasAccess = linkedAgentIds.some((agentId) => assignedAgentIds.has(String(agentId)));

        if (!hasAccess) {
          return ResponseHandler.forbidden(res, 'You are not allowed to access this event');
        }

        return ResponseHandler.success(res, 'Event retrieved successfully', mapEventPayload(event));
      }

      return ResponseHandler.forbidden(res, 'You are not allowed to access this event');
    } catch (error) {
      logger.error('Get event by id error', { error: error.message });
      return ResponseHandler.serverError(res, 'Failed to fetch event details', error);
    }
  }
}

module.exports = EventController;
