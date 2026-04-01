const mongoose = require('mongoose');
const { Event, Agent, Student } = require('../models');
const User = require('../models/User');
const ResponseHandler = require('../utils/responseHandler');
const AuditService = require('../services/auditService');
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
const getActorDisplayName = (user) => {
  if (!user || typeof user !== 'object') return 'User';
  const fullName = [user.firstName, user.lastName].filter(Boolean).join(' ').trim();
  return user.name || user.fullName || fullName || user.email || 'User';
};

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

const buildAgentQuery = ({ search, country, state, city, source }) => {
  const query = { approvalStatus: 'approved', isDeleted: { $ne: true } };

  if (isTruthyString(source) && mongoose.Types.ObjectId.isValid(source.trim())) {
    query.source = source.trim();
  }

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
      const includeAgents = parseBoolean(req.body.includeAgents, false);
      const includeStudents = parseBoolean(req.body.includeStudents, false);
      const agentIds = parseAgentIds(req.body.agentIds);
      const studentIds = parseAgentIds(req.body.studentIds); // reuse same helper for ObjectId validation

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

      // Validate based on mode
      if (includeAgents) {
        if (!agentIds.length) {
          return ResponseHandler.badRequest(res, 'Please select at least one agent when targeting agents');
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
      } else if (includeStudents) {
        // Direct student targeting mode
        if (!studentIds.length) {
          return ResponseHandler.badRequest(res, 'Please select at least one student when targeting students directly');
        }
      }

      const imageUrl = req.file ? `/uploads/events/${req.file.filename}` : '';

      const event = await Event.create({
        title,
        description,
        scheduleDate: parsedDate,
        targetUrl,
        includeAgents,
        includeStudents,
        agentIds: includeAgents ? agentIds : [],
        studentIds: !includeAgents && includeStudents ? studentIds : [],
        imageUrl,
        createdBy: req.userId,
      });

      const populatedEvent = await Event.findById(event._id)
        .populate('createdBy', 'name email role')
        .lean();

      // Log audit event
      await AuditService.logCreate(
        req.user,
        'Event',
        event._id,
        event.toJSON(),
        req,
        `Event '${title}' scheduled for ${new Date(scheduleDate).toLocaleDateString()} created by ${req.user.name || req.user.email}`
      );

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
        source,
        country,
        state,
        city,
        includeAgents,
        includeStudents,
        startDate,
        endDate,
        timeStatus,
        onlyDeleted = 'false',
      } = req.query;

      const isTrashView = String(onlyDeleted).toLowerCase() === 'true';
      if (isTrashView && req.userRole !== 'SUPER_ADMIN') {
        return ResponseHandler.forbidden(res, 'Only super admin can access event trash');
      }

      const query = {
        isDeleted: isTrashView ? true : { $ne: true },
      };

      if (timeStatus === 'upcoming') {
        query.scheduleDate = { $gte: new Date() };
      } else if (timeStatus === 'past') {
        query.scheduleDate = { $lt: new Date() };
      }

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

      if (isTruthyString(source) || isTruthyString(country) || isTruthyString(state) || isTruthyString(city)) {
        const locationAgentIds = await Agent.find(
          buildAgentQuery({ source, country, state, city })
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

  static async getEligibleStudents(req, res) {
    try {
      const { page, limit } = normalizePagination(req.query.page, req.query.limit, 200);
      const search = String(req.query.search || '').trim();
      const allStudents = parseBoolean(req.query.allStudents, false);
      const country = String(req.query.country || '').trim();
      const state = String(req.query.state || '').trim();
      const city = String(req.query.city || '').trim();

      let query = { isCompleted: true, status: 'active' };

      if (!allStudents) {
        // Only admin/superadmin-added students
        const adminUsers = await User.find({ role: { $in: ['ADMIN', 'SUPER_ADMIN'] }, status: 'active' })
          .select('_id').lean();
        const adminUserIds = adminUsers.map((u) => u._id);
        query.$or = [
          { addedByModel: 'User', addedBy: { $in: adminUserIds } },
          { addedByRole: { $in: ['ADMIN', 'SUPER_ADMIN'] } },
        ];
      }

      // Apply location filters
      if (country) query.country = country;
      if (state) query.state = state;
      if (city) query.city = city;

      if (search) {
        const safeSearch = escapeRegex(search);
        const searchCond = {
          $or: [
            { firstName: { $regex: safeSearch, $options: 'i' } },
            { lastName: { $regex: safeSearch, $options: 'i' } },
            { email: { $regex: safeSearch, $options: 'i' } },
            { uniqueId: { $regex: safeSearch, $options: 'i' } },
          ],
        };
        if (query.$or) {
          query = { ...query, $and: [{ $or: query.$or }, searchCond] };
          delete query.$or;
        } else {
          Object.assign(query, searchCond);
        }
      }

      const skip = (page - 1) * limit;
      const [students, totalItems] = await Promise.all([
        Student.find(query)
          .select('_id uniqueId firstName lastName email country city addedByRole')
          .sort({ createdAt: -1 })
          .skip(skip)
          .limit(limit)
          .lean(),
        Student.countDocuments(query),
      ]);

      return ResponseHandler.paginated(res, 'Students retrieved successfully', students, {
        page,
        limit,
        totalItems,
      });
    } catch (error) {
      logger.error('Get eligible students error', { error: error.message });
      return ResponseHandler.serverError(res, 'Failed to fetch students', error);
    }
  }


  static async getStudentUniqueLocations(req, res) {
    try {
      const country = String(req.query.country || '').trim();
      const state = String(req.query.state || '').trim();

      const baseQuery = { isCompleted: true, status: 'active' };

      const stateQuery = { ...baseQuery };
      if (country) stateQuery.country = country;

      const cityQuery = { ...stateQuery };
      if (state) cityQuery.state = state;

      const [countries, states, cities] = await Promise.all([
        Student.distinct('country', baseQuery),
        Student.distinct('state', stateQuery),
        Student.distinct('city', cityQuery),
      ]);

      return res.status(200).json({
        success: true,
        data: {
          countries: countries.filter(Boolean).sort(),
          states: states.filter(Boolean).sort(),
          cities: cities.filter(Boolean).sort(),
        },
      });
    } catch (error) {
      logger.error('Get student unique locations error', { error: error.message });
      return res.status(500).json({ success: false, message: 'Failed to fetch student locations' });
    }
  }

  static async getEligibleAgents(req, res) {
    try {
      const { page, limit } = normalizePagination(req.query.page, req.query.limit, 200);
      const { search, country, state, city, idsOnly } = req.query;

      const query = buildAgentQuery({ search, country, state, city, source: req.query.source });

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
            '_id uniqueId firstName lastName email phone countryCode companyName country state city approvalStatus status'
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

      const { timeStatus } = req.query;
      const query = {
        isActive: true,
        isDeleted: { $ne: true },
        includeAgents: true,
        agentIds: mongoose.Types.ObjectId.isValid(agentId) ? agentId : null,
      };

      if (timeStatus === 'upcoming') {
        query.scheduleDate = { $gte: new Date() };
      } else if (timeStatus === 'past') {
        query.scheduleDate = { $lt: new Date() };
      }

      if (search) {
        const safeSearch = escapeRegex(search);
        query.$or = [
          { title: { $regex: safeSearch, $options: 'i' } },
          { description: { $regex: safeSearch, $options: 'i' } },
        ];
      }

      const sortOrder = timeStatus === 'past' ? -1 : 1;

      const [events, totalItems] = await Promise.all([
        Event.find(query)
          .sort({ scheduleDate: sortOrder, createdAt: -1 })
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
      const studentId = req.userId;

      const { timeStatus } = req.query;

      // Build OR condition:
      // 1. Events targeting agents -> this student's linked agents
      // 2. Events targeting students directly -> this student's ID in studentIds
      const orConditions = [];

      if (linkedAgentIds.length) {
        orConditions.push({
          isActive: true,
          includeStudents: true,
          includeAgents: true,
          agentIds: { $in: linkedAgentIds },
        });
      }

      // Direct admin targeting
      orConditions.push({
        isActive: true,
        includeStudents: true,
        includeAgents: false,
        studentIds: mongoose.Types.ObjectId.isValid(studentId) ? studentId : null,
      });

      const dateFilter = {};
      if (timeStatus === 'upcoming') {
        dateFilter.scheduleDate = { $gte: new Date() };
      } else if (timeStatus === 'past') {
        dateFilter.scheduleDate = { $lt: new Date() };
      }

      let searchFilter = {};
      if (search) {
        const safeSearch = escapeRegex(search);
        searchFilter.$or = [
          { title: { $regex: safeSearch, $options: 'i' } },
          { description: { $regex: safeSearch, $options: 'i' } },
        ];
      }

      const query = {
        ...dateFilter,
        ...searchFilter,
        isDeleted: { $ne: true },
        $or: orConditions,
      };

      const sortOrder = timeStatus === 'past' ? -1 : 1;

      const [events, totalItems] = await Promise.all([
        Event.find(query)
          .sort({ scheduleDate: sortOrder, createdAt: -1 })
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
      if (!existingEvent || existingEvent.isDeleted) {
        return ResponseHandler.notFound(res, 'Event not found');
      }

      const title = String(req.body.title || '').trim();
      const description = String(req.body.description || '').trim();
      const scheduleDate = req.body.scheduleDate;
      const targetUrl = String(req.body.targetUrl || req.body.url || '').trim();
      const includeAgents = parseBoolean(req.body.includeAgents, false);
      const includeStudents = parseBoolean(req.body.includeStudents, false);
      const agentIds = parseAgentIds(req.body.agentIds);
      const studentIds = parseAgentIds(req.body.studentIds);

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

      if (includeAgents) {
        if (!agentIds.length) {
          return ResponseHandler.badRequest(res, 'Please select at least one agent when targeting agents');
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
      } else if (includeStudents) {
        if (!studentIds.length) {
          return ResponseHandler.badRequest(res, 'Please select at least one student when targeting students directly');
        }
      }

      let imageUrl = existingEvent.imageUrl || '';
      if (req.file) {
        if (existingEvent.imageUrl) {
          deleteEventImageFile(existingEvent.imageUrl);
        }
        imageUrl = `/uploads/events/${req.file.filename}`;
      }

      const oldEvent = existingEvent.toJSON();
      existingEvent.title = title;
      existingEvent.description = description;
      existingEvent.scheduleDate = parsedDate;
      existingEvent.targetUrl = targetUrl;
      existingEvent.includeAgents = includeAgents;
      existingEvent.includeStudents = includeStudents;
      existingEvent.agentIds = includeAgents ? agentIds : [];
      existingEvent.studentIds = !includeAgents && includeStudents ? studentIds : [];
      existingEvent.imageUrl = imageUrl;

      await existingEvent.save();

      const updatedEvent = await Event.findById(existingEvent._id)
        .populate('createdBy', 'name email role')
        .lean();

      // Log audit event
      await AuditService.logUpdate(
        req.user,
        'Event',
        existingEvent._id,
        oldEvent,
        existingEvent.toJSON(),
        req,
        `Event '${title}' updated by ${req.user.name || req.user.email}`
      );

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
      if (event.isDeleted) {
        return ResponseHandler.success(res, 'Event deleted successfully');
      }

      const oldEvent = event.toJSON();
      event.isDeleted = true;
      event.deletedAt = new Date();
      event.deletedById = req.userId;
      event.deletedByRole = req.userRole;
      event.deletedByName = getActorDisplayName(req.user);
      event.isActive = false;
      await event.save();

      // Log audit event
      await AuditService.logDelete(
        req.user,
        'Event',
        event._id,
        oldEvent,
        req,
        `Event '${event.title}' moved to trash by ${req.user.name || req.user.email}`
      );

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

      if (!event || (event.isDeleted && req.userRole !== 'SUPER_ADMIN')) {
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

  static async restoreEvent(req, res) {
    try {
      const { id } = req.params;
      if (!mongoose.Types.ObjectId.isValid(id)) {
        return ResponseHandler.badRequest(res, 'Invalid event ID');
      }

      const event = await Event.findOne({ _id: id, isDeleted: true });
      if (!event) {
        return ResponseHandler.notFound(res, 'Event not found in trash');
      }

      const oldEvent = event.toJSON();
      event.isDeleted = false;
      event.deletedAt = null;
      event.deletedById = null;
      event.deletedByRole = null;
      event.deletedByName = null;
      event.isActive = true;
      await event.save();

      await AuditService.logUpdate(
        req.user,
        'Event',
        event._id,
        oldEvent,
        event.toJSON(),
        req,
        `Event '${event.title}' restored from trash by ${req.user.name || req.user.email}`
      );

      return ResponseHandler.success(res, 'Event restored successfully', mapEventPayload(event));
    } catch (error) {
      logger.error('Restore event error', { error: error.message });
      return ResponseHandler.serverError(res, 'Failed to restore event', error);
    }
  }

  static async permanentlyDeleteEvent(req, res) {
    try {
      const { id } = req.params;
      if (!mongoose.Types.ObjectId.isValid(id)) {
        return ResponseHandler.badRequest(res, 'Invalid event ID');
      }

      const event = await Event.findOne({ _id: id, isDeleted: true });
      if (!event) {
        return ResponseHandler.notFound(res, 'Event not found in trash');
      }

      const oldEvent = event.toJSON();
      if (event.imageUrl) {
        deleteEventImageFile(event.imageUrl);
      }
      await Event.deleteOne({ _id: id });

      await AuditService.logDelete(
        req.user,
        'Event',
        event._id,
        oldEvent,
        req,
        `Event '${event.title}' permanently deleted from trash by ${req.user.name || req.user.email}`
      );

      return ResponseHandler.success(res, 'Event permanently deleted successfully');
    } catch (error) {
      logger.error('Permanent delete event error', { error: error.message });
      return ResponseHandler.serverError(res, 'Failed to permanently delete event', error);
    }
  }
}

module.exports = EventController;
