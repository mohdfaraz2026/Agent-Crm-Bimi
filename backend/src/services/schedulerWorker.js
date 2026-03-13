const { 
    EmailSchedule, 
    EmailHistory, 
    Agent, 
    AgentUniversityAssignment, 
    UniversityProgram, 
    Brochure, 
    CommissionDocument,
    Leaflet
} = require('../models');
const { sendCustomEmail } = require('../utils/emailService');
const path = require('path');
const fs = require('fs');

/**
 * Gather attachments for a specific agent based on their assigned universities
 */
const gatherAttachments = async (agentId, options) => {
    const { includeBrochure, includeCommission, includeLeaflet, universityIds } = options;
    const attachments = [];
    const leaflets = [];

    if (!universityIds || universityIds.length === 0) return { attachments, leaflets };

    // Standard base path for attachments (relative to backend root)
    const backendRoot = path.join(__dirname, '../../');

    try {
        // Helper to get absolute path from relative fileUrl
        const getAbsolutePath = (fileUrl) => {
            if (!fileUrl) return null;
            // Map /documents/ to uploads/documents/
            const relativePath = fileUrl.startsWith('/') ? fileUrl.substring(1) : fileUrl;
            let finalPath = relativePath;
            if (relativePath.startsWith('documents/')) {
                finalPath = path.join('uploads', relativePath);
            }
            return path.join(backendRoot, finalPath);
        };

        console.log(`[SCHEDULER DEBUG] gatherAttachments for universityIds: ${universityIds.join(', ')}`);

        // 1. Fetch Brochures
        if (includeBrochure) {
            const brochures = await Brochure.find({ 
                university_program_id: { $in: universityIds }
            });
            console.log(`[SCHEDULER DEBUG] Brochures found: ${brochures.length}`);

            for (const b of brochures) {
                const fullPath = getAbsolutePath(b.fileUrl);
                if (fullPath && fs.existsSync(fullPath)) {
                    attachments.push({
                        filename: b.title || path.basename(b.fileUrl),
                        path: fullPath
                    });
                }
            }
        }

        // 2. Fetch Commissions
        if (includeCommission) {
            const commissions = await CommissionDocument.find({ 
                university_program_id: { $in: universityIds }
            });
            console.log(`[SCHEDULER DEBUG] CommissionDocuments found: ${commissions.length}`);
            for (const c of commissions) {
                const fullPath = getAbsolutePath(c.fileUrl);
                if (fullPath && fs.existsSync(fullPath)) {
                    attachments.push({
                        filename: `Commission_${path.basename(c.fileUrl)}`,
                        path: fullPath
                    });
                }
            }
        }

        // 3. Fetch Leaflets
        if (includeLeaflet) {
            const foundLeaflets = await Leaflet.find({ 
                university_program_id: { $in: universityIds }
            });
            console.log(`[SCHEDULER DEBUG] Leaflets found: ${foundLeaflets.length}`);
            for (const l of foundLeaflets) {
                leaflets.push(l);
                const fullPath = getAbsolutePath(l.fileUrl);
                if (fullPath && fs.existsSync(fullPath)) {
                    attachments.push({
                        filename: l.title || path.basename(l.fileUrl),
                        path: fullPath
                    });
                }
            }
        }
    } catch (error) {
        console.error(`Error gathering attachments for agent ${agentId}:`, error);
    }

    return { attachments, leaflets };
};

/**
 * Process a single email schedule
 */
const processSchedule = async (schedule) => {
    console.log(`Processing schedule ${schedule._id}...`);
    schedule.status = 'processing';
    await schedule.save();

    let successCount = 0;
    let skipCount = 0;
    let errorCount = 0;
    const historyEntries = [];

    let results = [];

    try {
        for (const agentId of schedule.agents) {
            try {
                // Check if agent is eligible (Repeat logic)
                // One-time emails (repeatDays = 0) ALWAYS bypass the cooldown check
                const isOneTime = !schedule.repeatDays || parseInt(schedule.repeatDays) === 0;
                const now = new Date();
                const lastHistory = await EmailHistory.findOne({ agentId }).sort({ nextEligibleAt: -1 });

                if (!isOneTime && lastHistory && lastHistory.nextEligibleAt > now) {
                    console.log(`Skipping agent ${agentId} - not eligible yet until ${lastHistory.nextEligibleAt}`);
                    skipCount++;
                    results.push({ agentId, status: 'skip' });
                    continue;
                }

                const agent = await Agent.findById(agentId);
                if (!agent || !agent.email) {
                    console.log(`Agent ${agentId} not found or has no email`);
                    errorCount++;
                    results.push({ agentId, status: 'fail', error: 'Agent not found or no email' });
                    continue;
                }

                // 2. Gather university details for body replacement
                const assignments = await AgentUniversityAssignment.find({ agentId }).populate('universityId');
                const universities = assignments.map(a => a.universityId).filter(u => u != null);
                const universityIds = universities.map(u => u._id);

                console.log(`[SCHEDULER DEBUG] Agent ${agentId} has ${universities.length} universities: ${universities.map(u=>u.name).join(', ')}`);
                console.log(`[SCHEDULER DEBUG] University IDs: ${universityIds.join(', ')}`);

                // 3. Gather dynamic attachments and leaflets for grid
                const { attachments, leaflets } = await gatherAttachments(agentId, {
                    universityIds,
                    includeBrochure: schedule.includeBrochure,
                    includeLeaflet: schedule.includeLeaflet,
                    includeCommission: schedule.includeCommission
                });

                console.log(`[SCHEDULER DEBUG] Total attachments: ${attachments.length}, leaflets: ${leaflets.length}`);

                // 4. Per-university doc counts for HTML generation
                const perUniversityDocs = {};
                for (const uid of universityIds) {
                    const ub = await Brochure.find({ university_program_id: uid });
                    const uc = await CommissionDocument.find({ university_program_id: uid });
                    const ul = await Leaflet.find({ university_program_id: uid });
                    console.log(`[SCHEDULER DEBUG] Uni ${uid}: brochures=${ub.length}, commissions=${uc.length}, leaflets=${ul.length}`);
                }

                // 4. Group universities by country
                const universityGroups = {};
                for (const u of universities) {
                    const country = u.country || 'International';
                    if (!universityGroups[country]) universityGroups[country] = [];
                    universityGroups[country].push(u);
                }
                const countries = Object.keys(universityGroups).sort();

                // 5. Generate Enhanced HTML
                const baseUrl = process.env.BACKEND_URL || `http://localhost:${process.env.PORT || 5000}`;
                const getFullUrl = (relativeUrl) => {
                    if (!relativeUrl) return '#';
                    if (relativeUrl.startsWith('http')) return relativeUrl;
                    return `${baseUrl}${relativeUrl.startsWith('/') ? '' : '/'}${relativeUrl}`;
                };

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
                        const uBrochures = schedule.includeBrochure ? await Brochure.find({ university_program_id: u._id }) : [];
                        const uCommissions = schedule.includeCommission ? await CommissionDocument.find({ university_program_id: u._id }) : [];
                        const uLeaflets = schedule.includeLeaflet ? await Leaflet.find({ university_program_id: u._id }) : [];
                        console.log(`[SCHEDULER DEBUG] HTML Gen - Uni: ${u.name} | Brochures: ${uBrochures.length} | Commissions: ${uCommissions.length} | Leaflets: ${uLeaflets.length}`);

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
                            const link = (doc.url && doc.url.startsWith('http')) ? doc.url : getFullUrl(doc.fileUrl);
                            return `
                                <tr>
                                    <td style="padding: 12px 14px; font-size: 12px; font-weight: 600; color: #64748b; border-bottom: 1px solid #f1f5f9;">${String(idx + 1).padStart(2, '0')}</td>
                                    <td style="padding: 12px 10px; font-size: 13px; font-weight: 600; color: #1e293b; border-bottom: 1px solid #f1f5f9;">${doc.name || path.basename(doc.fileUrl || 'Document')}</td>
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
                                                            let leafletUrl = (l.url && l.url.startsWith('http')) ? l.url : getFullUrl(l.fileUrl);
                                                            if (leafletUrl.includes('picsum.photos')) leafletUrl = 'https://via.placeholder.com/400x300.png?text=Sample+Leaflet';
                                                            let cellHtml = `
                                                                <td width="50%" style="padding:5px; vertical-align:top;">
                                                                    <div style="background:#ffffff; border:1px solid #eef2ff; padding:8px; border-radius:12px; text-align:center; box-shadow: 0 2px 4px rgba(0,0,0,0.02);">
                                                                        <a href="${leafletUrl}" target="_blank" style="display:block; text-decoration:none;">
                                                                            <img src="${leafletUrl}" style="width:100%; height:160px; object-fit:contain; background:#f8fafc; border-radius:8px; border:1px solid #f1f5f9;" />
                                                                            <div style="font-size:11px; font-weight:800; color:#374151; margin-top:8px; padding:4px;">${l.title || l.name}</div>
                                                                        </a>
                                                                    </div>
                                                                </td>`;
                                                            if (index % 2 === 1) cellHtml += `</tr><tr>`;
                                                            return cellHtml;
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
                    universitySectionsHtml += `
                                    </table>
                                </td>
                            </tr>
                        </table>
                    `;
                }

                let customBody = (schedule.emailBody || '').replace(/\n/g, '<br/>');
                customBody = customBody.replace(/\[AgentName\]/g, `<strong>${agent.firstName} ${agent.lastName || ''}</strong>`.trim() || 'Partner');
                
                if (!universities.length) {
                    universitySectionsHtml = `<div style="padding:20px; color:#94a3b8; font-size:14px; font-style:italic; border:1px dashed #e5e7eb; border-radius:8px; text-align:center;">📭 No universities currently assigned to your agency.</div>`;
                }
                
                customBody = customBody.replace(/\[UniversityDetails\]/g, universitySectionsHtml);

                // Standard Full-Width Template
                const finalHtml = `
                    <!DOCTYPE html>
                    <html lang="en">
                    <head>
                        <meta charset="UTF-8">
                        <meta name="viewport" content="width=device-width, initial-scale=1.0">
                        <title>${schedule.emailSubject}</title>
                        <style>
                            body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; margin: 0; padding: 0; background-color: #f3f4f6; }
                            .wrapper { width: 100%; table-layout: fixed; background-color: #f3f4f6; }
                            .container { width: 100%; max-width: 900px; margin: 0 auto; background-color: #ffffff; }
                            .header { background: linear-gradient(135deg, #4f46e5 0%, #312e81 100%); color: white; padding: 40px 20px; text-align: center; }
                            .logo-text { font-size: 32px; font-weight: 900; letter-spacing: -0.02em; margin: 0; text-transform: uppercase; }
                            .sub-header { font-size: 16px; opacity: 0.9; margin: 10px 0 0 0; }
                            .content { padding: 40px 30px; }
                            .footer { background: #111827; color: #9ca3af; padding: 30px; text-align: center; font-size: 12px; }
                            @media only screen and (max-width: 600px) {
                                .content { padding: 20px !important; }
                                .logo-text { font-size: 24px !important; }
                            }
                        </style>
                    </head>
                    <body>
                        <table class="wrapper" width="100%" cellpadding="0" cellspacing="0" border="0">
                            <tr>
                                <td align="center">
                                    <table class="container" width="100%" cellpadding="0" cellspacing="0" border="0">
                                        <!-- Header -->
                                        <tr>
                                            <td class="header">
                                                <h1 class="logo-text">Britannica Overseas</h1>
                                                <p class="sub-header">Bespoke Updates for Your Educational Agency</p>
                                            </td>
                                        </tr>
                                        <!-- Body -->
                                        <tr>
                                            <td class="content">
                                                <p style="font-size:16px;">Hello,</p>
                                                <div style="font-size:15px; color:#4b5563; line-height:1.6;">
                                                    ${customBody}
                                                </div>
                                                
                                                <div style="margin-top:40px; border-top:1px solid #e5e7eb; padding-top:20px;">
                                                    <p style="font-size:14px; color:#6b7280; margin:0;">Best Regards,</p>
                                                    <p style="font-size:18px; font-weight:bold; color:#4f46e5; margin:5px 0 0 0;">Britannica Overseas Team</p>
                                                </div>
                                            </td>
                                        </tr>
                                        <!-- Footer -->
                                        <tr>
                                            <td class="footer">
                                                <p style="margin:0;">&copy; ${new Date().getFullYear()} Britannica Overseas. All Rights Reserved.</p>
                                                <p style="margin:10px 0 0 0;">This is an automated campaign update. Please contact support for any queries.</p>
                                            </td>
                                        </tr>
                                    </table>
                                </td>
                            </tr>
                        </table>
                    </body>
                    </html>
                `;

                // 6. Send email
                console.log(`Email Sending Attempt: To=${agent.email}, Subject="${schedule.emailSubject}", AttachmentsCount=${attachments.length}`);
                try {
                    const emailResult = await sendCustomEmail(
                        agent.email,
                        schedule.emailSubject,
                        finalHtml,
                        attachments
                    );
                    console.log(`Email Sent Result: Success=${emailResult?.success}, MessageId=${emailResult?.messageId}`);
                } catch (sendError) {
                    console.error(`SMTP ERROR for ${agent.email}:`, sendError);
                    throw sendError; // Re-throw to be caught by the outer loop
                }

                // Record history
                const nextEligibleAt = new Date();
                nextEligibleAt.setDate(nextEligibleAt.getDate() + (schedule.repeatDays || 0));

                await EmailHistory.create({
                    agentId,
                    scheduleId: schedule._id,
                    sentAt: now,
                    nextEligibleAt
                });

                successCount++;
                results.push({ agentId, status: 'pass' });
            } catch (err) {
                console.error(`Error processing agent ${agentId} for schedule ${schedule._id}:`, err);
                errorCount++;
                results.push({ agentId, status: 'fail', error: err.message });
            }
        }

        schedule.status = 'sent';
        schedule.processedAt = new Date();
        schedule.errorLog = `Success: ${successCount}, Skipped: ${skipCount}, Errors: ${errorCount}`;
        schedule.results = results;
        await schedule.save();
        console.log(`Finished schedule ${schedule._id}. ${schedule.errorLog}`);

        // Handle Recurrence: Create NEXT schedule if repeatDays > 0
        const repeatDaysNum = parseInt(schedule.repeatDays) || 0;
        if (repeatDaysNum > 0) {
            console.log(`Setting up recurrence for ${schedule._id} every ${repeatDaysNum} days`);
            try {
                const nextScheduledTime = new Date(schedule.scheduledTime);
                nextScheduledTime.setDate(nextScheduledTime.getDate() + repeatDaysNum);

                // Ensure agents are IDs even if they were populated
                const agentIds = schedule.agents.map(a => a._id || a);

                const nextSchedule = new EmailSchedule({
                    type: schedule.type || 'chunk',
                    agents: agentIds,
                    emailSubject: schedule.emailSubject,
                    emailBody: schedule.emailBody,
                    scheduledTime: nextScheduledTime,
                    repeatDays: repeatDaysNum,
                    includeBrochure: schedule.includeBrochure,
                    includeLeaflet: schedule.includeLeaflet,
                    includeCommission: schedule.includeCommission,
                    groupId: schedule.groupId || schedule._id,
                    status: 'pending'
                });

                await nextSchedule.save();
                console.log(`SUCCESS: Created next recurring occurrence (${nextSchedule._id}) for ${nextScheduledTime.toLocaleString()}`);
            } catch (recurrenceError) {
                console.error(`ERROR: Failed to create next recurring occurrence for ${schedule._id}:`, recurrenceError);
            }
        }

    } catch (error) {
        console.error(`Critical error processing schedule ${schedule._id}:`, error);
        schedule.status = 'failed';
        schedule.errorLog = error.message;
        await schedule.save();
    }
};

/**
 * Start the scheduler worker loop
 */
const startScheduler = () => {
    console.log('🚀 Email Scheduler Worker Started');
    
    // Run every 1 minute
    setInterval(async () => {
        try {
            const pendingSchedules = await EmailSchedule.find({
                status: 'pending',
                scheduledTime: { $lte: new Date() }
            });

            if (pendingSchedules.length > 0) {
                console.log(`Found ${pendingSchedules.length} pending schedules to process`);
                for (const schedule of pendingSchedules) {
                    await processSchedule(schedule);
                }
            }
        } catch (error) {
            console.error('Scheduler worker error:', error);
        }
    }, 60000); // 60 seconds
};

module.exports = { startScheduler };
