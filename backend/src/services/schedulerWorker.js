const { 
    EmailSchedule, 
    EmailHistory, 
    Agent, 
    AgentUniversityAssignment, 
    UniversityProgram, 
    Brochure, 
    CommissionDocument,
    Leaflet,
    Setting
} = require('../models');
const { sendCustomEmail } = require('../utils/emailService');
const path = require('path');
const fs = require('fs');

/**
 * Helper to get the full public URL of an asset
 */
const getFullUrl = (relativeUrl) => {
    if (!relativeUrl) return '';
    if (relativeUrl.startsWith('http')) return relativeUrl;
    // Assuming the app base URL is stored in environment or can be inferred
    // For now, we use a standard relative mapping or placeholder
    const baseUrl = process.env.BACKEND_URL || 'http://localhost:5050';
    const path = relativeUrl.startsWith('/') ? relativeUrl : `/${relativeUrl}`;
    return `${baseUrl}${path}`;
};

const isMultipleUniversityEnabled = () =>
    (process.env.MULTIPLE_UNIVERSITY || '').toString().trim().toLowerCase() === 'true';

/**
 * Gather resource links for a specific agent, grouped by Country > University > Category
 */
const gatherAttachments = async (agentId, options) => {
    const { brochureIds, commissionIds, leafletIds } = options;
    const grouped = {}; // { Country: { University: { Category: [Docs] } } }
    let totalDocs = 0;
    const universitySet = new Set();
    const countrySet = new Set();

    try {
        // Fetch all docs with populated UniversityProgram
        const [brochures, commissions, leaflets] = await Promise.all([
            brochureIds?.length ? Brochure.find({ _id: { $in: brochureIds } }).populate('university_program_id') : [],
            commissionIds?.length ? CommissionDocument.find({ _id: { $in: commissionIds } }).populate('university_program_id') : [],
            leafletIds?.length ? Leaflet.find({ _id: { $in: leafletIds } }).populate('university_program_id') : []
        ]);

        const addDoc = (doc, category) => {
            const uni = doc.university_program_id || { name: 'General Resources', country: 'Other' };
            const countryName = uni.country || 'Other';
            const uniName = uni.name || 'General Resources';
            
            if (!grouped[countryName]) grouped[countryName] = {};
            if (!grouped[countryName][uniName]) grouped[countryName][uniName] = {};
            if (!grouped[countryName][uniName][category]) grouped[countryName][uniName][category] = [];
            
            grouped[countryName][uniName][category].push({
                title: doc.title || doc.name || 'Document',
                url: getFullUrl(doc.fileUrl),
                date: doc.date ? new Date(doc.date).toLocaleDateString() : (doc.createdAt ? new Date(doc.createdAt).toLocaleDateString() : 'N/A')
            });
            
            totalDocs++;
            universitySet.add(uniName);
            countrySet.add(countryName);
        };

        brochures.forEach(b => addDoc(b, b.document_type || 'General Brochure'));
        commissions.forEach(c => addDoc(c, 'Commission Sheets'));
        leaflets.forEach(l => addDoc(l, 'University Leaflets'));

    } catch (error) {
        console.error(`Error gathering manual resources for agent ${agentId}:`, error);
    }

    return { 
        grouped, 
        totalDocs, 
        universityCount: universitySet.size, 
        countryCount: countrySet.size 
    };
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
    const results = [];

    try {
        for (const agentId of schedule.agents) {
            try {
                // Eligibility check
                const isOneTime = !schedule.repeatDays || parseInt(schedule.repeatDays) === 0;
                const now = new Date();
                const lastHistory = await EmailHistory.findOne({ agentId }).sort({ nextEligibleAt: -1 });

                if (!isOneTime && lastHistory && lastHistory.nextEligibleAt > now) {
                    skipCount++;
                    results.push({ agentId, status: 'skip' });
                    continue;
                }

                const agent = await Agent.findById(agentId);
                if (!agent || !agent.email) {
                    errorCount++;
                    results.push({ agentId, status: 'fail', error: 'Agent not found or no email' });
                    continue;
                }

                // Fetch platform name from settings
                const platformSetting = await Setting.findOne({ key: 'platform_name' });
                const platformName = platformSetting?.value || 'Britannica';
                const platformNameUpper = platformName.toUpperCase();

                // 2. Gather resource links instead of physical attachments
                const resources = await gatherAttachments(agentId, {
                    brochureIds: schedule.brochures,
                    commissionIds: schedule.commissions,
                    leafletIds: schedule.leaflets
                });

                const isMultiUni = isMultipleUniversityEnabled();

                // 3. Generate Resource Center HTML (Premium Layout)
                let resourceCenterHtml = '';
                if (resources.totalDocs > 0) {
                    resourceCenterHtml = `
                        <!-- Stats Row (Commented out temporarily) -->
                        <p style="font-size:11px; color:#a5b4fc; font-weight:900; text-transform:uppercase; margin:25px 0 15px 5px; letter-spacing:0.1em;">🗂️ Important Resources</p>
                    `;

                    if (isMultiUni) {
                        resourceCenterHtml += Object.entries(resources.grouped).map(([country, unis]) => `
                            <!-- Country Group -->
                            <div style="margin-bottom:30px; border:1px solid #e0e7ff; border-radius:12px; overflow:hidden; background:#ffffff; box-shadow:0 4px 6px -1px rgba(0,0,0,0.05);">
                                <table width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#1e1b4b;">
                                    <tr>
                                        <td style="padding:12px 20px; color:#ffffff; font-size:14px; font-weight:bold;">🌏 ${country}</td>
                                        <td style="padding:12px 20px; text-align:right;">
                                            <span style="font-size:10px; color:#ffffff; background:rgba(255,255,255,0.1); padding:2px 8px; border-radius:100px; text-transform:uppercase; font-weight:bold;">${Object.keys(unis).length} Universities</span>
                                        </td>
                                    </tr>
                                </table>
                                <div style="padding:15px;">
                                    ${Object.entries(unis).map(([uniName, categories]) => {
                                        const uniDocsCount = Object.values(categories).reduce((acc, curr) => acc + curr.length, 0);
                                        return `
                                        <!-- University Block -->
                                        <div style="margin-bottom:25px; border-radius:8px; border:1px solid #f1f5f9; background:#ffffff; overflow:hidden;">
                                            <table width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#f8fafc; border-bottom:1px solid #f1f5f9;">
                                                <tr>
                                                    <td style="padding:12px 15px; font-size:15px; font-weight:800; color:#1e1b4b;">🏛️ ${uniName}</td>
                                                    <td style="padding:12px 15px; text-align:right; font-size:10px; font-weight:bold; color:#6366f1; text-transform:uppercase;">${uniDocsCount} DOCUMENTS</td>
                                                </tr>
                                            </table>
                                            <div style="padding:15px;">
                                                ${Object.entries(categories).map(([catName, docs]) => `
                                                    <!-- Category Table -->
                                                    <div style="margin-bottom:20px;">
                                                        <table width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#8b5cf6; color:white; border-radius:8px 8px 0 0;">
                                                            <tr>
                                                                <td style="padding:10px 15px; font-size:12px; font-weight:900; text-transform:uppercase; letter-spacing:0.02em;">${catName}</td>
                                                                <td style="padding:10px 15px; text-align:right; font-size:10px; font-weight:bold; opacity:0.9;">${docs.length} FILES</td>
                                                            </tr>
                                                        </table>
                                                        <table width="100%" cellpadding="0" cellspacing="0" border="0" style="background:white; border:1px solid #ede9fe; border-top:none; border-radius:0 0 8px 8px; border-spacing:0;">
                                                            <tr style="background:#f5f3ff;">
                                                                <td class="responsive-th" style="padding:10px 12px; font-size:10px; font-weight:800; color:#a78bfa; text-transform:uppercase; width:45px; border-bottom:1px solid #ede9fe; text-align:center;">SR.</td>
                                                                <td class="responsive-th" style="padding:10px 12px; font-size:10px; font-weight:800; color:#a78bfa; text-transform:uppercase; width:90px; border-bottom:1px solid #ede9fe;">DATE</td>
                                                                <td class="responsive-th" style="padding:10px 12px; font-size:10px; font-weight:800; color:#a78bfa; text-transform:uppercase; border-bottom:1px solid #ede9fe;">TITLE</td>
                                                                <td class="responsive-th" style="padding:10px 12px; font-size:10px; font-weight:800; color:#a78bfa; text-transform:uppercase; text-align:right; width:80px; border-bottom:1px solid #ede9fe;">ACTION</td>
                                                            </tr>
                                                            ${docs.map((doc, dIdx) => `
                                                                <tr>
                                                                    <td class="responsive-td" style="padding:12px; font-size:12px; color:#64748b; font-weight:bold; border-bottom:1px solid #f5f3ff; text-align:center;">${String(dIdx + 1).padStart(2, '0')}</td>
                                                                    <td class="responsive-td" style="padding:12px; font-size:11px; color:#64748b; border-bottom:1px solid #f5f3ff;">${doc.date}</td>
                                                                    <td class="responsive-title" style="padding:12px; font-size:13px; font-weight:700; color:#1e293b; border-bottom:1px solid #f5f3ff;">${doc.title}</td>
                                                                    <td class="responsive-td" style="padding:12px; text-align:right; border-bottom:1px solid #f5f3ff;">
                                                                        <a href="${doc.url}" target="_blank" class="responsive-btn" style="display:inline-block; background:#6366f1; color:white; padding:6px 14px; border-radius:6px; font-size:11px; font-weight:bold; text-decoration:none;">View</a>
                                                                    </td>
                                                                </tr>
                                                            `).join('')}
                                                        </table>
                                                    </div>
                                                `).join('')}
                                            </div>
                                        </div>`;
                                    }).join('')}
                                </div>
                            </div>
                        `).join('');
                    } else {
                        // Flatten categories
                        const flatCategories = {};
                        Object.values(resources.grouped).forEach(unis => {
                            Object.values(unis).forEach(categories => {
                                Object.entries(categories).forEach(([catName, docs]) => {
                                    if (!flatCategories[catName]) flatCategories[catName] = [];
                                    flatCategories[catName].push(...docs);
                                });
                            });
                        });
                        
                        resourceCenterHtml += `
                            <div style="margin-bottom:30px; border-radius:8px; border:1px solid #f1f5f9; background:#ffffff; overflow:hidden; box-shadow:0 4px 6px -1px rgba(0,0,0,0.05);">
                                <div style="padding:15px;">
                                    ${Object.entries(flatCategories).map(([catName, docs]) => `
                                        <!-- Category Table -->
                                        <div style="margin-bottom:20px;">
                                            <table width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#8b5cf6; color:white; border-radius:8px 8px 0 0;">
                                                <tr>
                                                    <td style="padding:10px 15px; font-size:12px; font-weight:900; text-transform:uppercase; letter-spacing:0.02em;">${catName}</td>
                                                    <td style="padding:10px 15px; text-align:right; font-size:10px; font-weight:bold; opacity:0.9;">${docs.length} FILES</td>
                                                </tr>
                                            </table>
                                            <table width="100%" cellpadding="0" cellspacing="0" border="0" style="background:white; border:1px solid #ede9fe; border-top:none; border-radius:0 0 8px 8px; border-spacing:0;">
                                                <tr style="background:#f5f3ff;">
                                                    <td class="responsive-th" style="padding:10px 12px; font-size:10px; font-weight:800; color:#a78bfa; text-transform:uppercase; width:45px; border-bottom:1px solid #ede9fe; text-align:center;">SR.</td>
                                                    <td class="responsive-th" style="padding:10px 12px; font-size:10px; font-weight:800; color:#a78bfa; text-transform:uppercase; width:90px; border-bottom:1px solid #ede9fe;">DATE</td>
                                                    <td class="responsive-th" style="padding:10px 12px; font-size:10px; font-weight:800; color:#a78bfa; text-transform:uppercase; border-bottom:1px solid #ede9fe;">TITLE</td>
                                                    <td class="responsive-th" style="padding:10px 12px; font-size:10px; font-weight:800; color:#a78bfa; text-transform:uppercase; text-align:right; width:80px; border-bottom:1px solid #ede9fe;">ACTION</td>
                                                </tr>
                                                ${docs.map((doc, dIdx) => `
                                                    <tr>
                                                        <td class="responsive-td" style="padding:12px; font-size:12px; color:#64748b; font-weight:bold; border-bottom:1px solid #f5f3ff; text-align:center;">${String(dIdx + 1).padStart(2, '0')}</td>
                                                        <td class="responsive-td" style="padding:12px; font-size:11px; color:#64748b; border-bottom:1px solid #f5f3ff;">${doc.date}</td>
                                                        <td class="responsive-title" style="padding:12px; font-size:13px; font-weight:700; color:#1e293b; border-bottom:1px solid #f5f3ff;">${doc.title}</td>
                                                        <td class="responsive-td" style="padding:12px; text-align:right; border-bottom:1px solid #f5f3ff;">
                                                            <a href="${doc.url}" target="_blank" class="responsive-btn" style="display:inline-block; background:#6366f1; color:white; padding:6px 14px; border-radius:6px; font-size:11px; font-weight:bold; text-decoration:none;">View</a>
                                                        </td>
                                                    </tr>
                                                `).join('')}
                                            </table>
                                        </div>
                                    `).join('')}
                                </div>
                            </div>
                        `;
                    }

                    resourceCenterHtml += `
                        <!-- Bottom CTA -->
                        <div style="text-align:center; margin-top:45px; margin-bottom:20px;">
                            <a href="http://localhost:5173/login?role=AGENT" style="display:inline-block; padding:16px 45px; background:#6366f1; color:white; font-size:16px; font-weight:bold; text-decoration:none; border-radius:12px; box-shadow:0 10px 15px -3px rgba(99,102,241,0.3);">LOGIN TO YOUR PORTAL →</a>
                            <p style="font-size:12px; color:#94a3b8; margin-top:18px; font-style:italic;">Access all your resources and brochures anytime from the partner dashboard.</p>
                        </div>
                    `;
                }

                // Replace placeholders
                let customBody = (schedule.emailBody || '');
                customBody = customBody.replace(/\[AgentName\]/g, `<strong>${agent.firstName} ${agent.lastName || ''}</strong>`.trim() || 'Partner');
                customBody = customBody.replace(/\[UniversityDetails\]/g, resourceCenterHtml);

                // Add resource center at the bottom if [UniversityDetails] placeholder wasn't used
                if (!schedule.emailBody?.includes('[UniversityDetails]') && resourceCenterHtml) {
                    customBody += resourceCenterHtml;
                }

                // Append Mail Signature if it exists
                if (schedule.mailSignature && schedule.mailSignature.signatureContent) {
                    customBody += `\n<div style="margin-top: 30px;">${schedule.mailSignature.signatureContent}</div>`;
                }

                // 4. Update the HTML Template for responsiveness and branding
                const finalHtml = `
                    <!DOCTYPE html>
                    <html>
                    <head>
                        <meta charset="UTF-8">
                        <meta name="viewport" content="width=device-width, initial-scale=1.0">
                        <style>
                            body { font-family: 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; line-height: 1.6; color: #1e1b4b; margin: 0; padding: 0; background-color: #f1f5f9; }
                            .wrapper { width: 100%; table-layout: fixed; background-color: #f1f5f9; padding: 40px 0; }
                            .container { width: 95%; max-width: 680px; margin: 0 auto; background-color: #ffffff; border-radius: 20px; overflow: hidden; box-shadow: 0 20px 25px -5px rgba(0,0,0,0.1), 0 10px 10px -5px rgba(0,0,0,0.04); }
                            .header { background-color: #312e81; color: white; padding: 50px 30px; text-align: center; }
                            .logo-icon { font-size: 32px; font-weight: 900; letter-spacing: -0.01em; text-transform: uppercase; margin-bottom: 8px; font-family: 'Helvetica Neue', Helvetica, Arial, sans-serif; }
                            .logo-text { font-size: 26px; font-weight: 800; color: #ffffff; opacity: 0.95; }
                            .content { padding: 45px 50px; background-color: #ffffff; }
                            .email-body { 
                                font-size: 16px; 
                                color: #334155; 
                                line-height: 1.8;
                                word-break: break-word;
                                overflow-wrap: break-word;
                            }
                            .footer { background-color: #1e1b4b; color: #94a3b8; padding: 35px 30px; text-align: center; font-size: 12px; }
                            .footer p { margin: 5px 0; }
                            .footer a { color: #6366f1; text-decoration: none; font-weight: bold; }
                            
                            @media only screen and (max-width: 600px) {
                                .content { padding: 30px 15px !important; }
                                .container { width: 100% !important; border-radius: 0 !important; }
                                .header { padding: 40px 15px !important; }
                                .responsive-th { font-size: 11px !important; padding: 12px 6px !important; }
                                .responsive-td { font-size: 13px !important; padding: 12px 6px !important; }
                                .responsive-title { font-size: 14px !important; padding: 12px 6px !important; }
                                .responsive-btn { padding: 8px 12px !important; font-size: 13px !important; }
                            }
                        </style>
                    </head>
                    <body>
                        <center class="wrapper">
                        <table class="container" cellpadding="0" cellspacing="0" border="0">
                            <tr>
                                <td class="header">
                                    <div class="logo-icon">${platformNameUpper}</div>
                                    <div class="logo-text">${platformNameUpper} UNIVERSITY</div>
                                </td>
                            </tr>
                            <tr>
                                <td class="content">
                                    <div class="email-body">
                                        ${customBody}
                                    </div>
                                    
                                    <div style="margin-top:50px; border-top:1px solid #f1f5f9; padding-top:30px;">
                                        <p style="font-size:14px; color:#94a3b8; margin:0;">Best Regards,</p>
                                        <p style="font-size:18px; font-weight:bold; color:#4f46e5; margin:5px 0 0 0;">${platformName} Team</p>
                                        <p style="font-size:12px; color:#64748b; margin:2px 0 0 0;">${platformName} University Education Specialist</p>
                                    </div>
                                </td>
                            </tr>
                            <tr>
                                <td class="footer">
                                    <p style="margin-bottom:15px; font-weight:bold; color:#ffffff;">&copy; ${new Date().getFullYear()} ${platformNameUpper}. All Rights Reserved.</p>
                                    <p>This is an automated notification from your partner account.</p>
                                    <p><a href="http://localhost:5173">Visit our website</a></p>
                                </td>
                            </tr>
                        </table>
                        </center>
                    </body>
                    </html>
                `;

                // 5. Send custom email with 0 attachments (since we use links now)
                try {
                    const emailResult = await sendCustomEmail(
                        agent.email,
                        schedule.emailSubject,
                        finalHtml,
                        [] // No physical attachments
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
                    brochures: schedule.brochures,
                    commissions: schedule.commissions,
                    leaflets: schedule.leaflets,
                    mailSignature: schedule.mailSignature?._id || schedule.mailSignature,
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
            }).populate('mailSignature');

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
