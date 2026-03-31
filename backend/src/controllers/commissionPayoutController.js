const mongoose = require('mongoose');
const path = require('path');
const { Application, Agent, Student, CommissionPayout, User } = require('../models');
const ResponseHandler = require('../utils/responseHandler');
const AuditService = require('../services/auditService');
const logger = require('../utils/logger');
const fs = require('fs');
const { moveFileToEntityFolder } = require('../services/storageService');

// ─────────────────────────────────────────────────────────────────────────────
// HELPER: Safe commission percent parser (Improvement #1)
// Handles: "15%", "15 %", "15 percent", null, undefined, ""
// Returns a numeric value (default 0 on failure)
// ─────────────────────────────────────────────────────────────────────────────
function parseCommissionPercent(raw) {
    if (!raw) return 0;
    const str = String(raw).toLowerCase().trim();
    // Strip known non-numeric suffixes
    const clean = str.replace(/\s*percent\s*/gi, '').replace(/\s*%\s*/g, '').trim();
    const num = parseFloat(clean);
    if (isNaN(num) || num < 0 || num > 100) return 0;
    return num;
}

// ─────────────────────────────────────────────────────────────────────────────
// HELPER: Calculate commission amount (Improvement #2)
// commissionAmount = (tuitionFee * commissionPercent) / 100
// Returns 0 if tuitionFee is missing or non-numeric
// ─────────────────────────────────────────────────────────────────────────────
function calculateCommissionAmount(tuitionFee, commissionPercent) {
    const fee = parseFloat(tuitionFee);
    if (!fee || isNaN(fee) || fee <= 0) return 0;
    return parseFloat(((fee * commissionPercent) / 100).toFixed(2));
}

// ─────────────────────────────────────────────────────────────────────────────
// HELPER: Generate invoice number (Improvement #3)
// Format: INV-YYYY-XXXX  e.g. INV-2026-0001
// Uses a MongoDB counter document to generate sequential numbers per year
// ─────────────────────────────────────────────────────────────────────────────
async function generateInvoiceNumber() {
    const year = new Date().getFullYear();
    const counterKey = `commission_invoice_${year}`;

    // Use Counter model (existing pattern in the project)
    const Counter = require('../models/Counter');

    // Step 1: Ensure counter doc exists (Avoid conflict between $setOnInsert and $inc on same field)
    await Counter.updateOne(
        { _id: counterKey },
        { $setOnInsert: { seq: 0 } },
        { upsert: true }
    );

    // Step 2: Atomically increment and return the new value
    const counter = await Counter.findOneAndUpdate(
        { _id: counterKey },
        { $inc: { seq: 1 } },
        { new: true }
    );

    const seq = String(counter.seq).padStart(4, '0');
    return `INV-${year}-${seq}`;
}

// ─────────────────────────────────────────────────────────────────────────────
// CONTROLLER CLASS
// ─────────────────────────────────────────────────────────────────────────────
class CommissionPayoutController {

    /**
     * GET /api/commission-payouts/pending
     *
     * Start from paid Applications → resolve agent (via recruitmentAgentId OR student.agentId)
     * → filter out apps with no agent → group by agent.
     * Only agents with at least one qualifying paid pending application are returned.
     */
    static async getPendingPayouts(req, res) {
        try {
            const page = parseInt(req.query.page) || 1;
            const limit = parseInt(req.query.limit) || 20;
            const skip = (page - 1) * limit;
            const agentSearch = req.query.agent || null;
            const universityFilter = req.query.university || null;

            // All applicationIds already commission-paid
            const paidApplicationIds = await CommissionPayout.distinct('applicationId');

            const matchStage = {
                paymentStatus: 'paid',
                _id: { $nin: paidApplicationIds },
            };
            if (universityFilter) {
                matchStage['programSnapshot.universityName'] = { $regex: universityFilter, $options: 'i' };
            }

            const pipeline = [
                // Step 1: all paid applications not yet commission-processed
                { $match: matchStage },

                // Step 2: join student to get student.agentId / student.referredBy
                {
                    $lookup: {
                        from: 'students',
                        localField: 'studentId',
                        foreignField: '_id',
                        as: 'student',
                    },
                },
                { $unwind: { path: '$student', preserveNullAndEmptyArrays: true } },

                // Step 3a: try to resolve agent by ObjectId (recruitmentAgentId OR student.agentId)
                {
                    $lookup: {
                        from: 'agents',
                        let: {
                            agentObjId: {
                                $ifNull: ['$recruitmentAgentId', '$student.agentId'],
                            },
                        },
                        pipeline: [
                            { $match: { $expr: { $and: [{ $ne: ['$$agentObjId', null] }, { $eq: ['$_id', '$$agentObjId'] }] } } },
                        ],
                        as: 'agentByObjectId',
                    },
                },

                // Step 3b: if no ObjectId match, try student.referredBy → Agent.uniqueId (string)
                {
                    $lookup: {
                        from: 'agents',
                        let: { referredBy: '$student.referredBy' },
                        pipeline: [
                            { $match: { $expr: { $and: [{ $ne: ['$$referredBy', null] }, { $eq: ['$uniqueId', '$$referredBy'] }] } } },
                        ],
                        as: 'agentByReferral',
                    },
                },

                // Step 4: pick first matched agent — ObjectId match wins, then referral
                {
                    $addFields: {
                        agentArr: {
                            $cond: {
                                if: { $gt: [{ $size: '$agentByObjectId' }, 0] },
                                then: '$agentByObjectId',
                                else: '$agentByReferral',
                            },
                        },
                    },
                },

                // Step 5: discard applications with no agent found under any method
                { $match: { 'agentArr.0': { $exists: true } } },
                { $unwind: '$agentArr' },

                // Filter by logged-in agent ID if the user is not an admin (Improvement #11 for specific query)
                ...(req.userRole === 'AGENT' || req.userRole === 'AGENT_STAFF'
                    ? [{
                        $match: {
                            'agentArr._id': new mongoose.Types.ObjectId(
                                req.userRole === 'AGENT_STAFF' ? req.user.agent_id : req.user._id
                            )
                        }
                    }]
                    : []),

                // Step 6: apply agent name/email search filter
                ...(agentSearch
                    ? [{
                        $match: {
                            $or: [
                                { 'agentArr.firstName': { $regex: agentSearch, $options: 'i' } },
                                { 'agentArr.lastName': { $regex: agentSearch, $options: 'i' } },
                                { 'agentArr.email': { $regex: agentSearch, $options: 'i' } },
                            ],
                        },
                    }]
                    : []),

                // Step 7: project clean fields before grouping
                {
                    $project: {
                        _id: 1,
                        applicationNo: 1,
                        paymentStatus: 1,
                        programSnapshot: 1,
                        createdAt: 1,
                        agent: {
                            _id: '$agentArr._id',
                            firstName: '$agentArr.firstName',
                            lastName: '$agentArr.lastName',
                            email: '$agentArr.email',
                            phone: '$agentArr.phone',
                        },
                        student: {
                            _id: '$student._id',
                            uniqueId: '$student.uniqueId',
                            firstName: '$student.firstName',
                            lastName: '$student.lastName',
                            email: '$student.email',
                            phone: '$student.phone',
                            nationality: '$student.nationality',
                            passportNumber: '$student.passportNumber',
                        },
                    },
                },

                // Step 8: group by agent
                {
                    $group: {
                        _id: '$agent._id',
                        agent: { $first: '$agent' },
                        applications: { $push: '$$ROOT' },
                    },
                },

                // Step 9: sort agents alphabetically
                { $sort: { 'agent.firstName': 1, 'agent.lastName': 1 } },
            ];

            // Run pipeline to get all matching groups (for count)
            const allGroups = await Application.aggregate(pipeline);
            const totalAgents = allGroups.length;
            const totalPendingApps = allGroups.reduce((sum, g) => sum + g.applications.length, 0);

            // Paginate in JS (groups are small, this avoids a second pipeline)
            const results = allGroups.slice(skip, skip + limit);

            return ResponseHandler.paginated(
                res,
                'Pending payouts retrieved successfully',
                results,
                { page, limit, totalItems: totalAgents, totalPendingApps }
            );
        } catch (error) {
            logger.error('Get pending payouts error', { error: error.message });
            return ResponseHandler.serverError(res, 'Failed to get pending payouts', error);
        }
    }
    static async processPayment(req, res) {
        // Helper to clean up temp file if error occurs
        const cleanupTemp = () => {
            if (req.file && fs.existsSync(req.file.path)) {
                try { fs.unlinkSync(req.file.path); } catch (e) { logger.error('Cleanup temp error', { error: e.message }); }
            }
        };

        try {
            const { applicationId } = req.params;

            // Validate objectId
            if (!mongoose.Types.ObjectId.isValid(applicationId)) {
                cleanupTemp();
                return ResponseHandler.error(res, 'Invalid application ID', 400);
            }

            // Fetch application with student
            const application = await Application.findById(applicationId)
                .populate({
                    path: 'studentId',
                    select: 'uniqueId firstName lastName email phone nationality passportNumber agentId referredBy',
                });

            if (!application) {
                cleanupTemp();
                return ResponseHandler.notFound(res, 'Application not found');
            }

            if (application.paymentStatus !== 'paid') {
                cleanupTemp();
                return ResponseHandler.error(
                    res,
                    'Application payment status is not "paid". Only paid applications are eligible for commission payout.',
                    400
                );
            }

            // Parse commission safely (Improvement #1)
            const commissionRaw = application.programSnapshot?.commission || '';
            const commissionPercent = parseCommissionPercent(commissionRaw);

            // Parse tuition fee (Improvement #2)
            const tuitionFeeRaw =
                application.programSnapshot?.tuitionFee ||
                application.programSnapshot?.totalTuitionFee ||
                application.programSnapshot?.totalFee ||
                0;
            const tuitionFee = parseFloat(String(tuitionFeeRaw).replace(/[^0-9.]/g, '')) || 0;
            const commissionAmount = calculateCommissionAmount(tuitionFee, commissionPercent);

            // Generate invoice number (Improvement #3)
            const invoiceNumber = await generateInvoiceNumber();

            // Resolve agent (3-path priority resolution)
            const studentDoc = application.studentId;
            let agentDoc = null;

            // Path 1 & 2: recruitmentAgentId OR student.agentId (ObjectId)
            const agentObjId = application.recruitmentAgentId || (studentDoc?.agentId || null);
            if (agentObjId) {
                agentDoc = await Agent.findById(agentObjId).select('firstName lastName email phone uniqueId');
            }

            // Path 3: student.referredBy → Agent.uniqueId (string)
            if (!agentDoc && studentDoc?.referredBy) {
                agentDoc = await Agent.findOne({ uniqueId: studentDoc.referredBy }).select('firstName lastName email phone uniqueId');
            }

            const agentSnapshot = agentDoc
                ? {
                    name: `${agentDoc.firstName} ${agentDoc.lastName}`.trim(),
                    email: agentDoc.email || '',
                    phone: agentDoc.phone || '',
                }
                : { name: 'No Agent', email: '', phone: '' };

            // Build student snapshot
            const studentSnapshot = {
                uniqueId: studentDoc?.uniqueId || '',
                name: `${studentDoc?.firstName || ''} ${studentDoc?.lastName || ''}`.trim(),
                email: studentDoc?.email || '',
                phone: studentDoc?.phone || '',
                nationality: studentDoc?.nationality || '',
                passportNumber: studentDoc?.passportNumber || '',
            };

            // Build program snapshot (Improvement #12 - Comprehensive Snapshot)
            const programSnapshot = {
                universityName: application.programSnapshot?.universityName || '',
                programName: application.programSnapshot?.programName || '',
                level: application.programSnapshot?.level || '',
                category: application.programSnapshot?.category || '',
                subCategory: application.programSnapshot?.subCategory || application.programSnapshot?.specialization || '',
                studyMode: application.programSnapshot?.studyMode || '',
                duration: application.programSnapshot?.duration || '',
                tuitionFee: tuitionFee,
                totalFee: parseFloat(String(application.programSnapshot?.totalFee).replace(/[^0-9.]/g, '')) || 0,
                totalTuitionFee: parseFloat(String(application.programSnapshot?.totalTuitionFee).replace(/[^0-9.]/g, '')) || 0,
                intakePeriod: application.programSnapshot?.intake || '',
                applicationDeadline: application.programSnapshot?.applicationDeadline || '',
                commissionRaw,
            };

            // Handle optional invoice upload proof
            let invoiceProof = null;
            if (req.file) {
                try {
                    // Use agent name or student name for folder structure
                    const folderEntity = agentDoc || studentDoc || { firstName: 'System', lastName: 'Payout' };
                    invoiceProof = moveFileToEntityFolder(
                        req.file,
                        folderEntity,
                        `commission_invoice_${application.applicationNo}_${Date.now()}`,
                        'payouts'
                    );
                } catch (storeError) {
                    logger.error('Failed to move invoice file', { error: storeError.message });
                    // Continue even if file move fails? No, let's treat it as error if they uploaded
                    throw new Error('Failed to save uploaded invoice file');
                }
            }

            // Create CommissionPayout record
            let payout;
            try {
                payout = await CommissionPayout.create({
                    applicationId: application._id,
                    agentId: agentDoc?._id || null,
                    commissionPercent,
                    commissionAmount,
                    currency: 'USD',
                    status: 'paid',
                    paidDate: new Date(),
                    invoiceNumber,
                    paidBy: req.userId || req.user?._id,
                    programSnapshot,
                    agentSnapshot,
                    studentSnapshot,
                    invoiceProof,
                });

                // Log audit event
                await AuditService.logCreate(
                    req.user,
                    'CommissionPayout',
                    payout._id,
                    payout.toJSON(),
                    req,
                    `Commission payout of ${commissionAmount} USD processed for application ${application.applicationNo} (Agent: ${agentSnapshot.name}) by ${req.user?.name || req.user?.email}`
                );
            } catch (err) {
                cleanupTemp();
                if (err.code === 11000) {
                    return res.status(409).json({
                        success: false,
                        message: 'Payout already processed for this application.',
                    });
                }
                throw err;
            }

            logger.info('Commission payout processed', {
                payoutId: payout._id,
                invoiceNumber,
                applicationId,
                agentId: agentDoc?._id,
                commissionAmount,
            });

            return ResponseHandler.created(res, 'Commission payout processed successfully', { payout });
        } catch (error) {
            cleanupTemp();
            logger.error('Process commission payment error', { error: error.message });
            return ResponseHandler.serverError(res, 'Failed to process commission payout', error);
        }
    }

    /**
     * GET /api/commission-payouts/paid
     *
     * Returns all paid commission payouts, grouped by agent, with pagination.
     * Includes agent summary: totalStudentsPaid, totalCommission (Improvement #8).
     */
    static async getPaidPayouts(req, res) {
        try {
            const page = parseInt(req.query.page) || 1;
            const limit = parseInt(req.query.limit) || 20;
            const skip = (page - 1) * limit;

            const agentFilter = req.query.agentId || null;
            const search = req.query.search || null;

            const matchStage = { status: 'paid' };

            // If AGENT role, strictly filter by their own ID
            if (req.userRole === 'AGENT' || req.userRole === 'AGENT_STAFF') {
                const effectiveAgentId = req.userRole === 'AGENT_STAFF' ? req.user.agent_id : req.user._id;
                matchStage.agentId = new mongoose.Types.ObjectId(effectiveAgentId);
            } else if (agentFilter && mongoose.Types.ObjectId.isValid(agentFilter)) {
                matchStage.agentId = new mongoose.Types.ObjectId(agentFilter);
            }

            if (search) {
                const searchRegex = new RegExp(search, 'i');
                matchStage.$or = [
                    { 'agentSnapshot.name': searchRegex },
                    { 'studentSnapshot.name': searchRegex },
                    { 'studentSnapshot.uniqueId': searchRegex }
                ];
            }

            const pipeline = [
                { $match: matchStage },
                { $sort: { paidDate: -1 } },
                {
                    $group: {
                        _id: '$agentId',
                        agentSnapshot: { $first: '$agentSnapshot' },
                        agentId: { $first: '$agentId' },
                        payouts: { $push: '$$ROOT' },
                        totalStudentsPaid: { $sum: 1 },
                        totalCommission: { $sum: '$commissionAmount' },
                        currency: { $first: '$currency' },
                    },
                },
                { $sort: { 'agentSnapshot.name': 1 } },
                { $skip: skip },
                { $limit: limit },
            ];

            const countPipeline = [
                { $match: matchStage },
                { $group: { _id: '$agentId' } },
                { $count: 'total' },
            ];

            const [results, countResult] = await Promise.all([
                CommissionPayout.aggregate(pipeline),
                CommissionPayout.aggregate(countPipeline),
            ]);

            const totalAgents = countResult[0]?.total || 0;

            return ResponseHandler.paginated(
                res,
                'Paid payouts retrieved successfully',
                results,
                { page, limit, totalItems: totalAgents }
            );
        } catch (error) {
            logger.error('Get paid payouts error', { error: error.message });
            return ResponseHandler.serverError(res, 'Failed to get paid payouts', error);
        }
    }

    /**
     * GET /api/commission-payouts/invoice/:payoutId
     *
     * Returns the full CommissionPayout document for PDF invoice generation.
     * Contains all snapshotted data needed by the frontend (Improvement #9).
     */
    static async getInvoice(req, res) {
        try {
            const { payoutId } = req.params;

            if (!mongoose.Types.ObjectId.isValid(payoutId)) {
                return ResponseHandler.error(res, 'Invalid payout ID', 400);
            }

            const payout = await CommissionPayout.findById(payoutId).lean();

            if (!payout) {
                return ResponseHandler.notFound(res, 'Payout record not found');
            }

            // If AGENT role, verify ownership (Improvement #11 security)
            if (req.userRole === 'AGENT' || req.userRole === 'AGENT_STAFF') {
                const effectiveAgentId = req.userRole === 'AGENT_STAFF' ? req.user.agent_id : req.user._id;
                if (String(payout.agentId) !== String(effectiveAgentId)) {
                    return ResponseHandler.forbidden(res, 'Access denied. You can only view your own invoices.');
                }
            }

            // Backfill missing program details from Application for older records (Improvement #13)
            // If some crucial fields like universityName or level are missing/empty in payout snapshot
            if (payout.applicationId && (!payout.programSnapshot?.level || !payout.programSnapshot?.category)) {
                try {
                    const Application = require('../models/Application');
                    const application = await Application.findById(payout.applicationId).lean();
                    if (application && application.programSnapshot) {
                        payout.programSnapshot = {
                            ...application.programSnapshot,
                            ...payout.programSnapshot, // Keep existing fields if they exist
                            intakePeriod: payout.programSnapshot?.intakePeriod || application.programSnapshot?.intake,
                            subCategory: payout.programSnapshot?.subCategory || application.programSnapshot?.subCategory || application.programSnapshot?.specialization
                        };
                    }
                } catch (backfillError) {
                    logger.warn('Failed to backfill invoice data', { error: backfillError.message });
                }
            }

            return ResponseHandler.success(res, 'Invoice data retrieved successfully', { payout });
        } catch (error) {
            logger.error('Get invoice error', { error: error.message });
            return ResponseHandler.serverError(res, 'Failed to get invoice data', error);
        }
    }

    /**
     * GET /api/commission-payouts/invoice-file/:payoutId
     *
     * Serves the original uploaded invoice file (Improvement #11).
     */
    static async getInvoiceFile(req, res) {
        try {
            const { payoutId } = req.params;

            if (!mongoose.Types.ObjectId.isValid(payoutId)) {
                return ResponseHandler.error(res, 'Invalid payout ID', 400);
            }

            const payout = await CommissionPayout.findById(payoutId);

            if (!payout) {
                return ResponseHandler.notFound(res, 'Payout record not found');
            }

            // If AGENT role, verify ownership (Improvement #11 security)
            if (req.userRole === 'AGENT' || req.userRole === 'AGENT_STAFF') {
                const effectiveAgentId = req.userRole === 'AGENT_STAFF' ? req.user.agent_id : req.user._id;
                if (String(payout.agentId) !== String(effectiveAgentId)) {
                    return ResponseHandler.forbidden(res, 'Access denied. You can only view your own proof files.');
                }
            }

            if (!payout.invoiceProof) {
                return ResponseHandler.notFound(res, 'Invoice file not found for this payout');
            }

            // Ensure we resolve the path correctly relative to project root
            const relativePath = payout.invoiceProof.startsWith('/')
                ? payout.invoiceProof.substring(1)
                : payout.invoiceProof;

            const filePath = path.join(process.cwd(), relativePath);
            const normalizedPath = path.normalize(filePath);

            if (!fs.existsSync(normalizedPath)) {
                logger.error('Physical file not found', { path: normalizedPath });
                return ResponseHandler.notFound(res, 'Physical file not found on disk');
            }

            return res.sendFile(normalizedPath);
        } catch (error) {
            logger.error('Serve invoice file error', { error: error.message });
            return ResponseHandler.serverError(res, 'Failed to serve invoice file', error);
        }
    }
}

module.exports = CommissionPayoutController;
