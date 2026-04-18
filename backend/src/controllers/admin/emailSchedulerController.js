const { Agent, EmailSchedule, EmailHistory, AgentUniversityAssignment, Brochure, CommissionDocument, Leaflet, UniversityProgram, Setting } = require('../../models');
const path = require('path');
const mongoose = require('mongoose');
const { getFrontendUrl, getAssetBaseUrl } = require('../../config/envConfig');
const { sendCustomEmail } = require('../../utils/emailService');
const { buildResourceCardHtml, buildPartnerEmailHtml } = require('../../services/schedulerWorker');
const AuditService = require('../../services/auditService');

const trimTrailingSlashes = (value = '') => String(value || '').trim().replace(/\/+$/, '');

const parseUrl = (value = '') => {
    const raw = String(value || '').trim();
    if (!raw) return null;

    try {
        return new URL(raw);
    } catch (error) {
        try {
            return new URL(`https://${raw}`);
        } catch (fallbackError) {
            return null;
        }
    }
};

const toOrigin = (value = '') => {
    const parsed = parseUrl(value);
    return parsed ? parsed.origin : '';
};

const resolveFrontendUrl = () => getFrontendUrl();
const resolveAssetBaseUrl = () => getAssetBaseUrl();

/**
 * Filter agents based on criteria with pagination
 */
exports.filterAgents = async (req, res) => {
    try {
        const { alphabet, state, city, uniqueIdStart, uniqueIdEnd, country, search, source } = req.body;
        const page = parseInt(req.body.page) || 1;
        const limit = parseInt(req.body.limit) || 50;
        const skip = (page - 1) * limit;
        
        let query = { 
            approvalStatus: 'approved',
            status: 'active'
        };

        if (search) {
            query.$or = [
                { uniqueId: { $regex: search, $options: 'i' } },
                { email: { $regex: search, $options: 'i' } },
                { phone: { $regex: search, $options: 'i' } },
                { firstName: { $regex: search, $options: 'i' } },
                { lastName: { $regex: search, $options: 'i' } }
            ];
        }

        if (alphabet) {
            query.firstName = { $regex: `^${alphabet}`, $options: 'i' };
        }

        if (state) {
            query.state = state;
        }

        if (city) {
            query.city = city;
        }

        if (country) {
            query.country = country;
        }

        if (source) {
            query.source = source;
        }

        if (uniqueIdStart || uniqueIdEnd) {
            query.uniqueId = query.uniqueId || {};
            if (uniqueIdStart) query.uniqueId.$gte = uniqueIdStart;
            if (uniqueIdEnd) query.uniqueId.$lte = uniqueIdEnd;
        }

        const totalAgents = await Agent.countDocuments(query);
        
        // Fetch all matching IDs for 'Select All' functionality
        const allMatchedAgents = await Agent.find(query).select('_id');
        const matchedIds = allMatchedAgents.map(a => a._id);

        const agents = await Agent.find(query)
            .select('firstName lastName email uniqueId state city country phone countryCode companyName company_name source')
            .populate('source', 'name')
            .skip(skip)
            .limit(limit);
        
        res.status(200).json({
            success: true,
            totalAgents,
            totalPages: Math.ceil(totalAgents / limit),
            currentPage: page,
            limit,
            matchedIds,
            agents
        });
    } catch (error) {
        console.error('Filter agents error:', error);
        res.status(500).json({ success: false, message: error.message });
    }
};

/**
 * Generate chunks from a list of agent IDs
 */
exports.generateChunks = async (req, res) => {
    try {
        const { agentIds, chunkSize } = req.body;
        
        if (!agentIds || !Array.isArray(agentIds)) {
            return res.status(400).json({ success: false, message: 'Invalid agent IDs' });
        }

        const size = parseInt(chunkSize) || 50;
        const chunks = [];
        
        for (let i = 0; i < agentIds.length; i += size) {
            chunks.push({
                chunkNumber: (i / size) + 1,
                agents: agentIds.slice(i, i + size)
            });
        }

        res.status(200).json({
            success: true,
            chunkCount: chunks.length,
            chunks
        });
    } catch (error) {
        console.error('Generate chunks error:', error);
        res.status(500).json({ success: false, message: error.message });
    }
};

/**
 * Schedule emails for chunks
 */
exports.scheduleEmails = async (req, res) => {
    try {
        console.log('Schedule Emails Request Body:', JSON.stringify(req.body, null, 2));
        const { 
            chunks, 
            includeBrochure, 
            includeLeaflet, 
            includeCommission, 
            brochures,
            commissions,
            leaflets,
            mailSignature,
            emailSubject, 
            emailBody,
            repeatDays,
            emailInterval,
            customAttachments
        } = req.body;

        if (!chunks || !Array.isArray(chunks)) {
            console.error('Invalid chunks data:', chunks);
            return res.status(400).json({ success: false, message: 'Invalid chunks data' });
        }

        const now = new Date();
        const invalidChunk = chunks.find(chunk => new Date(chunk.scheduledTime) < now);
        if (invalidChunk) {
            return res.status(400).json({ 
                success: false, 
                message: `Schedule for Group ${invalidChunk.chunkNumber} is in the past. All schedules must be in the future.` 
            });
        }

        const schedules = [];
        for (const chunk of chunks) {
            try {
                const chunkRecipients = Array.isArray(chunk.agents) ? chunk.agents : [];
                const customRecipients = chunkRecipients
                    .filter(item => typeof item === 'string' && item.startsWith('custom:'))
                    .map(item => item.replace(/^custom:/, '').trim().toLowerCase())
                    .filter(email => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email));

                const agentIds = chunkRecipients
                    .filter(item => !(typeof item === 'string' && item.startsWith('custom:')))
                    .map(item => {
                        if (typeof item === 'string') return item.trim();
                        if (item && typeof item === 'object' && item._id) return item._id.toString();
                        return null;
                    })
                    .filter(id => id && mongoose.Types.ObjectId.isValid(id));

                if (agentIds.length === 0 && customRecipients.length === 0) {
                    throw new Error(`Chunk ${chunk.chunkNumber || ''} has no valid recipients`);
                }

                console.log(`Creating schedule for chunk ${chunk.chunkNumber} with ${agentIds.length} agents and ${customRecipients.length} custom recipients`);
                const schedule = await EmailSchedule.create({
                    type: 'chunk',
                    agents: agentIds,
                    customRecipients,
                    scheduledTime: new Date(chunk.scheduledTime),
                    includeBrochure,
                    includeLeaflet,
                    includeCommission,
                    brochures: brochures || [],
                    commissions: commissions || [],
                    leaflets: leaflets || [],
                    mailSignature: mailSignature || null,
                    emailSubject,
                    emailBody,
                    customAttachments: customAttachments || [],
                    repeatDays: repeatDays || 0,
                    emailInterval: emailInterval || 0,
                    status: 'pending'
                });
                
                // If it's recurring, set itself as the groupId
                if (parseInt(repeatDays) > 0) {
                    schedule.groupId = schedule._id;
                    await schedule.save();
                }
                
                schedules.push(schedule);
            } catch (createError) {
                console.error(`Error creating schedule for chunk ${chunk.chunkNumber}:`, createError);
                throw createError; // Re-throw to catch in the outer block
            }
        }

        // Populate the newly created schedules
        const populatedSchedules = await EmailSchedule.find({
            _id: { $in: schedules.map(s => s._id) }
        })
        .populate('agents', 'firstName lastName email uniqueId phone state city companyName')
        .populate('brochures', 'title fileUrl document_type')
        .populate('commissions', 'name fileUrl')
        .populate('leaflets', 'title name fileUrl')
        .populate('mailSignature', 'name');

        res.status(201).json({
            success: true,
            message: `${schedules.length} schedules created`,
            schedules: populatedSchedules
        });

        // Log audit event
        await AuditService.logCreate(
            req.user,
            'EmailSchedule',
            schedules.map(s => s._id),
            { count: schedules.length, subject: emailSubject },
            req,
            `${schedules.length} email schedules created by ${req.user.name || req.user.email} (Subject: ${emailSubject})`
        );
    } catch (error) {
        console.error('Schedule emails error:', error);
        res.status(500).json({ success: false, message: error.message });
    }
};

/**
 * Schedule email for a single agent
 */
exports.scheduleSingleEmail = async (req, res) => {
    try {
        const { 
            agentId, 
            scheduledTime, 
            includeBrochure, 
            includeLeaflet, 
            includeCommission,
            mailSignature,
            emailSubject,
            emailBody,
            emailInterval
        } = req.body;

        const now = new Date();
        if (new Date(scheduledTime) < now) {
            return res.status(400).json({ success: false, message: 'Schedule time must be in the future' });
        }

        const schedule = await EmailSchedule.create({
            type: 'single',
            agents: [agentId],
            scheduledTime: new Date(scheduledTime),
            includeBrochure,
            includeLeaflet,
            includeCommission,
            mailSignature: mailSignature || null,
            emailSubject,
            emailBody,
            repeatDays: 0, // Single emails usually don't repeat, but good to set
            emailInterval: emailInterval || 0,
            status: 'pending'
        });

        // Even for single, if repeatDays > 0 were passed (though not standard via current flow)
        if (req.body.repeatDays && parseInt(req.body.repeatDays) > 0) {
            schedule.repeatDays = parseInt(req.body.repeatDays);
            schedule.groupId = schedule._id;
            await schedule.save();
        }

        res.status(201).json({
            success: true,
            message: 'Single email scheduled',
            schedule
        });

        // Log audit event
        await AuditService.logCreate(
            req.user,
            'EmailSchedule',
            schedule._id,
            schedule.toJSON(),
            req,
            `Single email schedule created for Agent (Subject: ${emailSubject}) by ${req.user.name || req.user.email}`
        );
    } catch (error) {
        console.error('Schedule single email error:', error);
        res.status(500).json({ success: false, message: error.message });
    }
};

/**
 * Send instant invite email to a manual recipient (non-registered flow)
 */
exports.sendManualSignupEmail = async (req, res) => {
    try {
        const { email } = req.body;

        if (!email || typeof email !== 'string') {
            return res.status(400).json({ success: false, message: 'Email is required' });
        }

        const recipient = email.trim().toLowerCase();
        const isValidEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(recipient);
        if (!isValidEmail) {
            return res.status(400).json({ success: false, message: 'Please enter a valid email address' });
        }

        const platformSetting = await Setting.findOne({ key: 'platform_name' });
        const platformName = platformSetting?.value || 'Britannica Overseas';
        const frontendUrl = resolveFrontendUrl();
        const signupUrl = `${frontendUrl}/agent-register`;
        const defaultBodyText = 'We are pleased to share the latest updates regarding the universities assigned to your agency. Below is the list of universities with their respective details attached for your reference.';

        const resourceCenterHtml = buildResourceCardHtml({}, {
            ctaUrl: signupUrl,
            ctaText: 'SIGNUP TO ACCESS ALL RESOURCES →',
            ctaFooterText: 'Signup to access all resources and brochures from the partner dashboard.',
            emptyStateFooterText: 'Signup to access all resources from the partner dashboard.'
        });

        const finalHtml = buildPartnerEmailHtml({
            platformName,
            fullName: 'Partner',
            bodyText: defaultBodyText,
            resourceCenterHtml,
            frontendUrl
        });

        const subject = `${platformName} - Signup to Access All Resources`;
        const sendResult = await sendCustomEmail(recipient, subject, finalHtml);

        if (!sendResult?.success) {
            return res.status(400).json({
                success: false,
                message: sendResult?.reason || 'Unable to send email to this address'
            });
        }

        const response = {
            success: true,
            message: 'Signup invite email sent successfully',
            messageId: sendResult.messageId
        };

        // Log audit event
        await AuditService.logCreate(
            req.user,
            'EmailHistory',
            null,
            { recipient: recipient, subject },
            req,
            `Manual signup invite email sent to ${recipient} by ${req.user.name || req.user.email}`
        );

        return res.status(200).json(response);
    } catch (error) {
        console.error('Send manual signup email error:', error);
        return res.status(500).json({ success: false, message: error.message });
    }
};

/**
 * Get schedules (for monitoring)
 */
exports.getSchedules = async (req, res) => {
    try {
        const schedules = await EmailSchedule.find()
            .populate('agents', 'firstName lastName email uniqueId phone state city country companyName')
            .populate('results.agentId', 'firstName lastName email uniqueId phone')
            .populate('brochures', 'title fileUrl document_type')
            .populate('commissions', 'name fileUrl')
            .populate('leaflets', 'title name fileUrl')
            .populate('mailSignature', 'name signatureContent')
            .sort({ scheduledTime: -1 })
            .limit(50);
        
        res.status(200).json({ success: true, schedules });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
};
/**
 * Get stats for filters (counts per state and alphabet)
 */
exports.getFilterStats = async (req, res) => {
    try {
        const normalizeText = (value) => (typeof value === 'string' ? value.trim() : '');
        const source = normalizeText(req.query.source);
        const country = normalizeText(req.query.country);
        const state = normalizeText(req.query.state);
        const city = normalizeText(req.query.city);
        const normalizeTextField = (fieldPath) => ({
            $trim: { input: { $ifNull: [fieldPath, ''] } }
        });

        const baseMatch = { 
            approvalStatus: 'approved',
            status: 'active'
        };

        const sourceMatch = { ...baseMatch };

        const countryMatch = { ...baseMatch };
        if (source && mongoose.Types.ObjectId.isValid(source)) {
            countryMatch.source = new mongoose.Types.ObjectId(source);
        }

        const stateMatch = { ...countryMatch };
        if (country) {
            stateMatch.country = country;
        }

        const cityMatch = { ...stateMatch };
        if (state) {
            cityMatch.state = state;
        }

        const alphabetMatch = { ...cityMatch };
        if (city) {
            alphabetMatch.city = city;
        }

        const sourceStats = await Agent.aggregate([
            { $match: baseMatch },
            { $match: { source: { $ne: null } } },
            { $group: { _id: "$source", count: { $sum: 1 } } },
            { $lookup: { from: 'agentsources', localField: '_id', foreignField: '_id', as: 'sourceDetails' } },
            { $unwind: '$sourceDetails' },
            { $project: { name: '$sourceDetails.name', count: 1 } },
            { $sort: { name: 1 } }
        ]);

        const countryStats = await Agent.aggregate([
            { $match: countryMatch },
            { $project: { normalizedValue: normalizeTextField('$country') } },
            { $match: { normalizedValue: { $ne: '' } } },
            { $group: { _id: "$normalizedValue", count: { $sum: 1 } } },
            { $sort: { _id: 1 } }
        ]);

        const stateStats = await Agent.aggregate([
            { $match: stateMatch },
            { $project: { normalizedValue: normalizeTextField('$state') } },
            { $match: { normalizedValue: { $ne: '' } } },
            { $group: { _id: "$normalizedValue", count: { $sum: 1 } } },
            { $sort: { _id: 1 } }
        ]);

        const cityStats = await Agent.aggregate([
            { $match: cityMatch },
            { $project: { normalizedValue: normalizeTextField('$city') } },
            { $match: { normalizedValue: { $ne: '' } } },
            { $group: { _id: "$normalizedValue", count: { $sum: 1 } } },
            { $sort: { _id: 1 } }
        ]);

        const alphabetStats = await Agent.aggregate([
            { $match: alphabetMatch },
            { 
                $project: { 
                    firstChar: { $toUpper: { $substrCP: [{ $ifNull: ["$firstName", ""] }, 0, 1] } } 
                } 
            },
            { $group: { _id: "$firstChar", count: { $sum: 1 } } },
            { $sort: { _id: 1 } }
        ]);

        res.status(200).json({
            success: true,
            sources: sourceStats.map(s => ({ id: s._id, name: s.name, count: s.count })),
            countries: countryStats.map(c => ({ name: c._id, count: c.count })),
            states: stateStats.map(s => ({ name: s._id, count: s.count })),
            cities: cityStats.map(c => ({ name: c._id, count: c.count })),
            alphabets: alphabetStats.map(a => ({ char: a._id || '?', count: a.count }))
        });
    } catch (error) {
        console.error('Get filter stats error:', error);
        res.status(500).json({ success: false, message: error.message });
    }
};

exports.deleteSchedule = async (req, res) => {
    try {
        const { id } = req.params;
        const schedule = await EmailSchedule.findById(id);
        if (!schedule) {
            return res.status(404).json({ success: false, message: 'Schedule not found' });
        }
        await EmailSchedule.findByIdAndDelete(id);

        // Log audit event
        await AuditService.logDelete(
            req.user,
            'EmailSchedule',
            schedule._id,
            schedule.toJSON(),
            req,
            `Email schedule (ID: ${id}) deleted by ${req.user.name || req.user.email}`
        );

        res.status(200).json({ success: true, message: 'Schedule deleted successfully' });
    } catch (error) {
        res.status(500).json({ success: false, message: 'Error deleting schedule', error: error.message });
    }
};

/**
 * Preview email HTML in browser without sending
 * GET /api/admin/email-scheduler/preview-email?agentId=xxx
 */
exports.previewEmail = async (req, res) => {
    try {
        const agentId = req.query.agentId;
        if (!agentId) {
            return res.status(400).send('<h2>Error: agentId query param required. Use ?agentId=YOUR_AGENT_ID</h2>');
        }

        const agent = await Agent.findById(agentId);
        if (!agent) return res.status(404).send('<h2>Agent not found</h2>');

        // Optional flags for selection (useful for accurate live-preview)
        const includeBrochure = req.query.includeBrochure !== 'false';
        const includeCommission = req.query.includeCommission !== 'false';
        const includeLeaflet = req.query.includeLeaflet !== 'false';

        const baseUrl = resolveAssetBaseUrl();
        const getFullUrl = (relativeUrl) => {
            if (!relativeUrl) return '#';
            if (/^https?:\/\//i.test(relativeUrl)) return relativeUrl;
            const normalizedPath = relativeUrl.startsWith('/') ? relativeUrl : `/${relativeUrl}`;
            return `${baseUrl}${normalizedPath}`;
        };

        const assignments = await AgentUniversityAssignment.find({ agentId }).populate('universityId');
        const universities = assignments.map(a => a.universityId).filter(u => u != null);

        // Group by country
        const universityGroups = {};
        for (const u of universities) {
            const country = u.country || 'International';
            if (!universityGroups[country]) universityGroups[country] = [];
            universityGroups[country].push(u);
        }
        const countries = Object.keys(universityGroups).sort();

        let universitySectionsHtml = '';
        for (const country of countries) {
            universitySectionsHtml += `
                <table width="100%" cellpadding="0" cellspacing="0" border="0" style="margin-bottom:30px; border:1px solid #e5e7eb; border-radius:12px; overflow:hidden;">
                    <tr>
                        <td style="padding: 15px 20px; background:#1e3a8a; color:#ffffff; font-size:18px; font-weight:bold;">
                            🌏 ${country.toUpperCase()}
                        </td>
                    </tr>
                    <tr>
                        <td style="padding: 15px; background:#ffffff;">
                            <table width="100%" cellpadding="0" cellspacing="0" border="0">
            `;

            for (const u of universityGroups[country]) {
                const uBrochures = includeBrochure ? await Brochure.find({ university_program_id: u._id }) : [];
                const uCommissions = includeCommission ? await CommissionDocument.find({ university_program_id: u._id }) : [];
                const uLeaflets = includeLeaflet ? await Leaflet.find({ university_program_id: u._id }) : [];

                // Group brochures
                const groupedBrochures = {};
                uBrochures.forEach(doc => {
                    const t = doc.document_type || 'General';
                    if (!groupedBrochures[t]) groupedBrochures[t] = [];
                    groupedBrochures[t].push(doc);
                });

                const buildDocRow = (doc, idx) => {
                    const link = getFullUrl(doc.url || doc.fileUrl);
                    const title = doc.title || doc.name || 'Document';
                    return `
                        <tr>
                            <td style="padding: 12px 14px; font-size: 12px; font-weight: 600; color: #64748b; border-bottom: 1px solid #f1f5f9;">${String(idx + 1).padStart(2, '0')}</td>
                            <td style="padding: 12px 10px; font-size: 13px; font-weight: 600; color: #1e293b; border-bottom: 1px solid #f1f5f9;">${title}</td>
                            <td style="padding: 12px 14px; text-align: right; border-bottom: 1px solid #f1f5f9;">
                                <a href="${link}" target="_blank" style="display:inline-block; padding:6px 14px; background:#eff6ff; color:#4f46e5; text-decoration:none; border-radius:4px; font-size:11px; font-weight:700; border:1px solid #e0e7ff;">View</a>
                            </td>
                        </tr>`;
                };

                const buildCommRow = (doc, idx) => {
                    const link = getFullUrl(doc.url || doc.fileUrl);
                    return `
                        <tr>
                            <td style="padding: 12px 14px; font-size: 12px; font-weight: 600; color: #64748b; border-bottom: 1px solid #f1f5f9;">${String(idx + 1).padStart(2, '0')}</td>
                            <td style="padding: 12px 10px; font-size: 13px; font-weight: 600; color: #1e293b; border-bottom: 1px solid #f1f5f9;">${doc.name || require('path').basename(doc.fileUrl || 'Document')}</td>
                            <td style="padding: 12px 14px; text-align: right; border-bottom: 1px solid #f1f5f9;">
                                <a href="${link}" target="_blank" style="display:inline-block; padding:6px 14px; background:#ecfdf5; color:#059669; text-decoration:none; border-radius:4px; font-size:11px; font-weight:700; border:1px solid #d1fae5;">View</a>
                            </td>
                        </tr>`;
                };

                universitySectionsHtml += `
                    <tr>
                        <td style="padding: 10px 0;">
                            <table width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#f8fafc; border-left:5px solid #4f46e5; border-radius:4px;">
                                <tr>
                                    <td style="padding: 12px 15px; font-weight:bold; color:#1e1b4b; font-size:16px;">
                                        🏛️ ${u.name}
                                        <span style="float:right; font-size:12px; color:#6b7280; font-weight:normal;">${u.state || 'N/A'}, ${country}</span>
                                    </td>
                                </tr>
                                <tr>
                                    <td style="padding: 10px 15px;">
                                        ${uBrochures.length === 0 && uCommissions.length === 0 ? 
                                            `<p style="color:#94a3b8; font-size:12px; font-style:italic;">📭 No Brochures or Commissions uploaded for this university yet.</p>` 
                                        : ''}

                                        ${Object.entries(groupedBrochures).map(([typeName, docs]) => `
                                            <table width="100%" cellpadding="0" cellspacing="0" border="0" style="margin-bottom: 12px; margin-top: 10px;">
                                                <tr>
                                                    <td width="3" style="background-color: #4f46e5; border-radius: 2px;"></td>
                                                    <td width="12"></td>
                                                    <td style="font-size: 16px; font-weight: 700; color: #1e293b; white-space: nowrap; width: 1%; padding-right: 12px;">${typeName}</td>
                                                    <td style="text-align: left;">
                                                        <span style="background-color: #eff6ff; color: #4f46e5; padding: 4px 8px; border-radius: 4px; font-size: 11px; font-weight: 600;">${docs.length} Total</span>
                                                    </td>
                                                </tr>
                                            </table>
                                            <table width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#ffffff;border:1px solid #f1f5f9;border-radius:8px;margin-bottom:24px; border-spacing: 0;">
                                                <tr>
                                                    <td style="padding:12px 14px;font-size:10px;font-weight:700;color:#94a3b8;text-transform:uppercase;letter-spacing:0.05em;border-bottom:1px solid #f1f5f9;width:50px;">SR. NO.</td>
                                                    <td style="padding:12px 10px;font-size:10px;font-weight:700;color:#94a3b8;text-transform:uppercase;letter-spacing:0.05em;border-bottom:1px solid #f1f5f9;">TITLE</td>
                                                    <td style="padding:12px 14px;font-size:10px;font-weight:700;color:#94a3b8;text-transform:uppercase;letter-spacing:0.05em;border-bottom:1px solid #f1f5f9;text-align:right;">ACTION</td>
                                                </tr>
                                                ${docs.map((doc, idx) => buildDocRow(doc, idx)).join('')}
                                            </table>
                                        `).join('')}

                                        ${uCommissions.length > 0 ? `
                                            <table width="100%" cellpadding="0" cellspacing="0" border="0" style="margin-bottom: 12px; margin-top: 10px;">
                                                <tr>
                                                    <td width="3" style="background-color: #059669; border-radius: 2px;"></td>
                                                    <td width="12"></td>
                                                    <td style="font-size: 16px; font-weight: 700; color: #1e293b; white-space: nowrap; width: 1%; padding-right: 12px;">Commissions</td>
                                                    <td style="text-align: left;">
                                                        <span style="background-color: #ecfdf5; color: #059669; padding: 4px 8px; border-radius: 4px; font-size: 11px; font-weight: 600;">${uCommissions.length} Total</span>
                                                    </td>
                                                </tr>
                                            </table>
                                            <table width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#ffffff;border:1px solid #f1f5f9;border-radius:8px;margin-bottom:24px; border-spacing: 0;">
                                                <tr>
                                                    <td style="padding:12px 14px;font-size:10px;font-weight:700;color:#94a3b8;text-transform:uppercase;letter-spacing:0.05em;border-bottom:1px solid #f1f5f9;width:50px;">SR. NO.</td>
                                                    <td style="padding:12px 10px;font-size:10px;font-weight:700;color:#94a3b8;text-transform:uppercase;letter-spacing:0.05em;border-bottom:1px solid #f1f5f9;">TITLE</td>
                                                    <td style="padding:12px 14px;font-size:10px;font-weight:700;color:#94a3b8;text-transform:uppercase;letter-spacing:0.05em;border-bottom:1px solid #f1f5f9;text-align:right;">ACTION</td>
                                                </tr>
                                                ${uCommissions.map((doc, idx) => buildCommRow(doc, idx)).join('')}
                                            </table>
                                        ` : ''}
                                    </td>
                                </tr>

                                ${uLeaflets.length > 0 ? `
                                <tr>
                                    <td style="padding: 10px 15px;">
                                        <p style="margin: 0 0 10px 0; font-size: 13px; font-weight: 900; color: #4F46E5; text-transform: uppercase;">🖼️ Leaflets for ${u.name}</p>
                                        <table width="100%" cellpadding="0" cellspacing="0" border="0">
                                            <tr>
                                                ${uLeaflets.map((l, index) => {
                                                    let imgSrc = getFullUrl(l.url || l.fileUrl);
                                                    if (imgSrc.includes('picsum.photos')) {
                                                        imgSrc = 'https://via.placeholder.com/400x300.png?text=Sample+Leaflet';
                                                    }
                                                    let cell = `
                                                        <td width="50%" style="padding:5px; vertical-align:top;">
                                                            <div style="background:#ffffff; border:1px solid #eef2ff; padding:8px; border-radius:12px; text-align:center; box-shadow: 0 2px 4px rgba(0,0,0,0.02);">
                                                                <a href="${imgSrc}" target="_blank" style="display:block; text-decoration:none;">
                                                                    <img src="${imgSrc}" style="width:100%; height:160px; object-fit:contain; background:#f8fafc; border-radius:8px; border:1px solid #f1f5f9;" />
                                                                    <div style="font-size:11px; font-weight:800; color:#374151; margin-top:8px; padding:4px;">${l.title || l.name}</div>
                                                                </a>
                                                            </div>
                                                        </td>`;
                                                    if (index % 2 === 1) cell += `</tr><tr>`;
                                                    return cell;
                                                }).join('')}
                                            </tr>
                                        </table>
                                    </td>
                                </tr>
                                ` : ''}
                            </table>
                        </td>
                    </tr>
                `;
            }

            universitySectionsHtml += `</table></td></tr></table>`;
        }

        if (!universities.length) {
            universitySectionsHtml = `<div style="padding:20px; color:#94a3b8; font-style:italic;">No universities assigned to this agent.</div>`;
        }

        const fullName = `${agent.firstName || ''} ${agent.lastName || ''}`.trim() || 'Agent';
        const html = `<!DOCTYPE html>
<html>
<head>
    <meta charset="UTF-8">
    <title>Email Preview - ${fullName}</title>
    <style>
        body { font-family: Arial, sans-serif; margin: 0; padding: 0; background: #f3f4f6; }
        .preview-bar { background: #1e3a8a; color: white; padding: 12px 20px; font-size: 13px; font-weight: bold; position: sticky; top: 0; z-index: 100; display: flex; align-items: center; justify-content: space-between; }
        .preview-bar a { color: #93c5fd; font-size: 12px; }
        .email-wrapper { max-width: 900px; margin: 20px auto; background: white; border-radius: 12px; overflow: hidden; box-shadow: 0 4px 24px rgba(0,0,0,0.1); }
        .email-header { background: linear-gradient(135deg, #1e3a8a 0%, #4f46e5 100%); color: white; padding: 40px 40px 30px; }
        .email-header h1 { margin: 0 0 5px; font-size: 28px; }
        .email-header p { margin: 0; opacity: 0.8; font-size: 14px; }
        .email-body { padding: 32px 40px; }
        .email-footer { background: #f8fafc; border-top: 1px solid #e5e7eb; padding: 20px 40px; text-align: center; font-size: 12px; color: #6b7280; }
    </style>
</head>
<body>
    <div class="preview-bar">
        🔍 EMAIL PREVIEW — ${fullName} (${agent.email})
        <span>${universities.length} Universities | Debug: all docs shown (no status filter)</span>
    </div>
    <div class="email-wrapper">
        <div class="email-header">
            <h1>Britannica Overseas</h1>
            <p>Bespoke Updates for Your Educational Agency</p>
        </div>
        <div class="email-body">
            <h3 style="font-size:18px;color:#1e293b;">Hello ${fullName},</h3>
            <p style="color:#475569;">We are pleased to share the latest updates regarding the universities assigned to your agency. Below is the list of universities with their respective details:</p>
            <div style="margin-top:24px;">
                ${universitySectionsHtml}
            </div>
            <p style="color:#475569; margin-top:24px;">Please find the Brochures, Commissions, and Leaflets attached to this email.</p>
            <p><strong>Best Regards,<br/>Britannica Overseas Team</strong></p>
        </div>
        <div class="email-footer">© 2025 Britannica Overseas. All Rights Reserved.</div>
    </div>
</body>
</html>`;

        res.setHeader('Content-Type', 'text/html');
        res.send(html);
    } catch (error) {
        console.error('Preview email error:', error);
        res.status(500).send(`<pre>Error: ${error.message}</pre>`);
    }
};

/**
 * Toggle pause status for a schedule
 */
exports.togglePause = async (req, res) => {
    try {
        const { id } = req.params;
        const schedule = await EmailSchedule.findById(id);
        
        if (!schedule) {
            return res.status(404).json({ message: 'Schedule not found' });
        }

        if (schedule.status === 'sent' || schedule.status === 'failed' || schedule.status === 'processing') {
            return res.status(400).json({ message: `Cannot pause/resume a schedule with status: ${schedule.status}` });
        }

        // Toggle logic
        if (schedule.status === 'paused') {
            schedule.status = 'pending';
        } else {
            schedule.status = 'paused';
        }

        await schedule.save();

        // Log audit event
        await AuditService.logUpdate(
            req.user,
            'EmailSchedule',
            schedule._id,
            { status: schedule.status === 'paused' ? 'pending' : 'paused' },
            { status: schedule.status },
            req,
            `Email schedule (ID: ${id}) ${schedule.status === 'paused' ? 'paused' : 'resumed'} by ${req.user.name || req.user.email}`
        );

        res.json({ message: `Schedule ${schedule.status === 'paused' ? 'paused' : 'resumed'} successfully`, schedule });
    } catch (error) {
        console.error('Toggle pause error:', error);
        res.status(500).json({ message: error.message });
    }
};
