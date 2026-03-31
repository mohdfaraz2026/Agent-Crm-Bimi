const { 
    EmailSchedule, 
    EmailHistory, 
    Agent, 
    Brochure, 
    CommissionDocument,
    Leaflet,
    Setting,
    BulkAgentEmailJob
} = require('../models');
const crypto = require('crypto');
const { sendCustomEmail } = require('../utils/emailService');

const LOCAL_HOSTNAMES = new Set(['localhost', '127.0.0.1', '0.0.0.0', '::1']);
const HTML_TAG_REGEX = /<\/?[a-z][\s\S]*>/i;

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

const resolveFrontendUrl = () => {
    const configuredFrontend = trimTrailingSlashes(process.env.FRONTEND_URL || '');
    if (configuredFrontend) return configuredFrontend;

    const backendOrigin = toOrigin(process.env.BACKEND_PUBLIC_URL || process.env.BACKEND_URL || '');
    if (backendOrigin) return backendOrigin;

    return 'http://localhost:5173';
};

const resolveAssetBaseUrl = () => {
    const explicitAssetOrigin = toOrigin(process.env.BACKEND_PUBLIC_URL || process.env.PUBLIC_BASE_URL || '');
    if (explicitAssetOrigin) return explicitAssetOrigin;

    const backendOrigin = toOrigin(process.env.BACKEND_URL || '');
    if (backendOrigin) return backendOrigin;

    const frontendParsed = parseUrl(process.env.FRONTEND_URL || '');
    if (frontendParsed) {
        const cloned = new URL(frontendParsed.origin);

        // Local dev convenience: frontend may run on 5173/3000 while uploads are served by backend port.
        if (LOCAL_HOSTNAMES.has(cloned.hostname) && ['5173', '4173', '3000'].includes(cloned.port)) {
            cloned.port = String(process.env.PORT || 5050);
        }

        return cloned.origin;
    }

    return `http://localhost:${process.env.PORT || 5050}`;
};

/**
 * Helper to get the full public URL of an asset
 */
const getFullUrl = (relativeUrl, baseUrl = resolveAssetBaseUrl()) => {
    if (!relativeUrl) return '';

    const rawUrl = String(relativeUrl).trim();
    if (/^https?:\/\//i.test(rawUrl)) return rawUrl;
    if (rawUrl.startsWith('//')) return `https:${rawUrl}`;

    const normalizedBase = trimTrailingSlashes(baseUrl);
    const normalizedPath = rawUrl.startsWith('/') ? rawUrl : `/${rawUrl}`;
    return `${normalizedBase}${normalizedPath}`;
};

const renderEmailBodyContent = (rawBody = '') => {
    const body = String(rawBody || '').replace(/\r\n/g, '\n');
    if (!body.trim()) return '';

    // Preserve editor HTML exactly as stored in template.
    if (HTML_TAG_REGEX.test(body)) return body;

    // Plain text fallback: keep line breaks as user wrote them.
    return escapeHtml(body).replace(/\n/g, '<br />');
};

/**
 * Basic email validation
 */
const isValidEmail = (email) => {
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
};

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
                url: getFullUrl(doc.url || doc.fileUrl),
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

const escapeHtml = (value = '') =>
    String(value)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');

const buildResourceCardHtml = (groupedResources = {}, options = {}) => {
    const {
        ctaUrl = '#',
        ctaText = 'LOGIN TO YOUR PORTAL →',
        ctaFooterText = 'Access all your resources and brochures anytime from the partner dashboard.',
        emptyStateFooterText = 'Access your partner dashboard anytime.'
    } = options;

    const sectionMap = {
        brochure: { label: 'BROCHURES', icon: '📄', docs: [] },
        commission: { label: 'COMMISSIONS', icon: '💲', docs: [] }, 
        leaflet: { label: 'LEAFLETS', icon: '🖻', docs: [] }
    };

    const resolveSectionKey = (categoryName = '') => {
        const normalized = categoryName.toLowerCase();
        if (normalized.includes('commission')) return 'commission';
        if (normalized.includes('leaflet')) return 'leaflet';
        return 'brochure';
    };

    Object.entries(groupedResources).forEach(([countryName, universities]) => {
        Object.entries(universities).forEach(([universityName, categories]) => {
            Object.entries(categories).forEach(([categoryName, docs]) => {
                const sectionKey = resolveSectionKey(categoryName);
                docs.forEach(doc => {
                    sectionMap[sectionKey].docs.push({
                        ...doc,
                        country: countryName,
                        university: universityName,
                        categoryName
                    });
                });
            });
        });
    });

    const categorySections = Object.values(sectionMap)
        .filter(section => section.docs.length > 0)
        .map(section => `
        <div class="resource-section">
            <div class="section-subheader">${section.label} (${section.docs.length})</div>
            <div class="resource-list">
            ${section.docs.map(doc => {
                const title = escapeHtml(doc.title || 'Document');
                const metadataParts = [];
                if (doc.university && doc.university !== 'General Resources') metadataParts.push(escapeHtml(doc.university));
                if (doc.country && doc.country !== 'Other') metadataParts.push(escapeHtml(doc.country));
                const metadata = metadataParts.join(' • ');
                const href = doc.url || '#';

                return `
                    <table class="resource-item-table" width="94%" align="center" cellpadding="0" cellspacing="0" border="0" role="presentation">
                        <tr>
                            <td class="item-icon-cell" width="44">
                                <span class="item-icon">${section.icon}</span>
                            </td>
                            <td class="item-content-cell">
                                <div class="item-text">${title}</div>
                                ${metadata ? `<div class="item-meta">${metadata}</div>` : ''}
                            </td>
                            <td class="item-action-cell" width="36">
                                <a href="${href}" target="_blank" rel="noopener noreferrer" class="item-eye-link" aria-label="View document">&#128065;&#65038;</a>
                            </td>
                        </tr>
                    </table>
                `;
            }).join('')}
            </div>
        </div>
    `).join('');

    if (!categorySections) {
        return `
            <div class="action-button-container" style="margin-top: 30px; text-align: center;">
                <a href="${ctaUrl}" class="login-button">${ctaText}</a>
                <div class="footer-text" style="margin-top: 15px;">${emptyStateFooterText}</div>
            </div>
        `;
    }

    return `
        <div class="resources-card" style="margin-top: 25px;">
            <div class="card-header">IMPORTANT RESOURCES</div>
            ${categorySections}
            <div class="action-button-container">
                <a href="${ctaUrl}" class="login-button">${ctaText}</a>
            </div>
        </div>
        <div class="footer-text">${ctaFooterText}</div>
    `;
};

const buildPartnerEmailHtml = ({
    platformName = 'Britannica Overseas',
    fullName = 'Partner',
    bodyText = '',
    resourceCenterHtml = '',
    signatureHtml = '',
    frontendUrl = resolveFrontendUrl(),
    trackingId = null
}) => {
    const platformNameUpper = platformName.toUpperCase();
    const isBimiBrand = /bimi/i.test(platformName || '');
    const headerBrandName = isBimiBrand
        ? 'Bishkek International Medical Institute (BIMI)'
        : platformName;
    const headerLocation = isBimiBrand ? 'Bishkek, Kyrgyzstan' : '';
    const bodyHtml = renderEmailBodyContent(bodyText);

    const backendUrl = trimTrailingSlashes(process.env.BACKEND_PUBLIC_URL || process.env.BACKEND_URL || '');
    const trackingPixelHtml = trackingId && backendUrl
        ? `<img src="${backendUrl}/api/track/open/${trackingId}" width="1" height="1" style="display:none !important;" alt="" />`
        : '';

    return `
        <!DOCTYPE html>
        <html>
        <head>
            <meta charset="UTF-8">
            <meta name="viewport" content="width=device-width, initial-scale=1.0">
            <title>${platformName} Partner Resources</title>
            <style>
                body { font-family: 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; line-height: 1.6; color: #1e1b4b; margin: 0; padding: 0; background-color: #f1f5f9; }
                .wrapper { width: 100%; table-layout: fixed; background-color: #f1f5f9; padding: 40px 0; }
                .container { width: 95%; max-width: 680px; margin: 0 auto; background-color: #ffffff; border-radius: 20px; overflow: hidden; box-shadow: 0 20px 25px -5px rgba(0,0,0,0.1), 0 10px 10px -5px rgba(0,0,0,0.04); }
                .header { background-color: #312e81; color: white; padding: 50px 30px; text-align: center; }
                .logo-icon { font-size: 28px; font-weight: 900; letter-spacing: -0.01em; margin-bottom: 6px; font-family: 'Helvetica Neue', Helvetica, Arial, sans-serif; line-height: 1.25; }
                .logo-location { font-size: 15px; font-weight: 600; color: #dbeafe; letter-spacing: 0.02em; }
                .content { padding: 32px 30px; background-color: #ffffff; }

                .greeting { font-size: 19px; font-weight: bold; margin-bottom: 10px; color: #000; }
                .body-text { color: #555; margin-bottom: 25px; font-size: 15px; line-height: 1.75; }
                .body-text p, .body-text div, .body-text li, .body-text blockquote { margin: 0 0 0.9em 0; line-height: 1.75; }
                .body-text p:last-child, .body-text div:last-child, .body-text li:last-child, .body-text blockquote:last-child { margin-bottom: 0; }
                .resources-card { background: #ffffff; border-radius: 12px; border: 1px solid #eaeaea; overflow: hidden; margin-bottom: 25px; box-shadow: 0 2px 6px rgba(0,0,0,0.03); }
                .card-header { text-align: center; padding: 20px 15px; background: #132440; color: #e1eaf7; border-bottom: 1px solid #eaeaea; font-size: 17px; font-weight: bold; letter-spacing: 0.5px; text-transform: uppercase; }
                .resource-section { border-bottom: 1px solid #eaeaea; padding: 15px 15px 10px; }
                .resource-section:last-child { border-bottom: none; }
                .section-subheader { font-size: 13px; text-transform: uppercase; letter-spacing: 1px; color: #777; margin-bottom: 10px; }
                .resource-list { text-align: center; }
                .resource-item-table { background: rgba(0,0,0,0.02); border-radius: 8px; margin: 0 auto 10px auto; }
                .item-icon-cell { padding: 10px 0 10px 10px; vertical-align: middle; }
                .item-content-cell { padding: 10px 8px; text-align: left; vertical-align: middle; }
                .item-action-cell { padding: 10px 10px 10px 0; text-align: right; vertical-align: middle; }
                .item-icon { display: inline-block; width: 32px; height: 32px; line-height: 32px; text-align: center; border-radius: 6px; background: rgba(0,0,0,0.05); font-size: 18px; }
                .item-text { font-size: 15px; font-weight: 500; color: #222; }
                .item-meta { font-size: 12px; color: #777; margin-top: 2px; line-height: 1.45; }
                .item-eye-link { display: inline-block; width: 22px; height: 22px; line-height: 22px; text-align: center; border-radius: 999px; color: #132440; text-decoration: none; font-size: 13px; font-weight: 700; border: 1px solid #132440; }
                .item-eye-link:hover { background: #132440; color: #ffffff; }
                .action-button-container { text-align: center; padding: 20px; background: #fafafa; }
                .login-button { display: inline-block; padding: 12px 30px; border: 1px solid #132440; color: #132440; text-decoration: none; border-radius: 6px; font-size: 15px; font-weight: bold; transition: background 0.2s ease, color 0.2s ease; }
                .login-button:hover { background: #132440; color: #ffffff; }
                .footer-text { font-size: 14px; text-align: center; color: #999; line-height: 1.5; padding: 0 10px; }
                .footer { background-color: #1e1b4b; color: #94a3b8; padding: 35px 30px; text-align: center; font-size: 14px; }
                .footer p { margin: 5px 0; }
                .footer a { color: #6366f1; text-decoration: none; font-weight: bold; }

                @media only screen and (max-width: 600px) {
                    .content { padding: 22px 14px !important; }
                    .container { width: 100% !important; border-radius: 0 !important; }
                    .header { padding: 40px 15px !important; }
                    .resource-section { padding-left: 10px !important; padding-right: 10px !important; }
                    .resource-item-table { width: 100% !important; }
                    .item-content-cell { padding-right: 6px !important; }
                    .item-action-cell { width: 30px !important; padding-right: 8px !important; }
                }
            </style>
        </head>
        <body>
            <center class="wrapper">
            <table class="container" cellpadding="0" cellspacing="0" border="0">
                <tr>
                    <td class="header">
                        <div class="logo-icon">${escapeHtml(headerBrandName)}</div>
                        ${headerLocation ? `<div class="logo-location">${escapeHtml(headerLocation)}</div>` : ''}
                    </td>
                </tr>
                <tr>
                    <td class="content">
                        <div class="greeting">Hello ${escapeHtml(fullName)},</div>
                        <div class="body-text">${bodyHtml}</div>
                        ${resourceCenterHtml}
                        ${signatureHtml}
                        ${trackingPixelHtml}
                    </td>
                </tr>
                <tr>
                    <td class="footer">
                        <p style="margin-bottom:15px; font-weight:bold; color:#ffffff;">&copy; ${new Date().getFullYear()} ${platformNameUpper}. All Rights Reserved.</p>
                        <p>This is an automated notification from your partner account.</p>
                        <p><a href="${frontendUrl}">Visit our website</a></p>
                    </td>
                </tr>
            </table>
            </center>
        </body>
        </html>
    `;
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
        const agentRecipients = Array.isArray(schedule.agents) ? schedule.agents : [];
        const customRecipients = (Array.isArray(schedule.customRecipients) ? schedule.customRecipients : [])
            .map(email => String(email || '').trim().toLowerCase())
            .filter(Boolean);

        const recipientQueue = [
            ...agentRecipients.map(agentRef => ({ type: 'agent', agentRef })),
            ...customRecipients.map(email => ({ type: 'custom', email }))
        ];

        for (const recipient of recipientQueue) {
            try {
                const isCustomRecipient = recipient.type === 'custom';
                const now = new Date();
                const isOneTime = !schedule.repeatDays || parseInt(schedule.repeatDays) === 0;

                let agentId = null;
                let recipientEmail = '';
                let fullName = 'Partner';
                const trackingId = crypto.randomUUID();

                if (isCustomRecipient) {
                    recipientEmail = recipient.email;
                    if (!isValidEmail(recipientEmail)) {
                        errorCount++;
                        results.push({ status: 'fail', email: recipientEmail, reason: `Invalid email format: ${recipientEmail}`, timestamp: new Date().toISOString() });
                        console.error(`[SchedulerWorker] FAILED: custom recipient ${recipientEmail} — invalid email format`);
                        continue;
                    }
                } else {
                    agentId = recipient.agentRef?._id || recipient.agentRef;

                    // Eligibility check (PER CAMPAIGN GROUP)
                    // If it's a recurring schedule, we check if this specific agent already received this campaign group recently.
                    const lastHistory = await EmailHistory.findOne({
                        agentId,
                        $or: [
                            { scheduleId: schedule._id },
                            { scheduleId: { $in: await EmailSchedule.find({ groupId: schedule.groupId || schedule._id }).distinct('_id') } }
                        ]
                    }).sort({ nextEligibleAt: -1 });

                    if (!isOneTime && lastHistory && lastHistory.nextEligibleAt > now) {
                        skipCount++;
                        results.push({ agentId, status: 'skip', reason: 'Already sent in this campaign (cooldown active)', nextEligibleAt: lastHistory.nextEligibleAt, timestamp: new Date().toISOString() });
                        continue;
                    }

                    const agent = await Agent.findById(agentId);
                    if (!agent || !agent.email) {
                        errorCount++;
                        results.push({ agentId, status: 'fail', reason: 'Agent not found or no email', timestamp: new Date().toISOString() });
                        console.error(`[SchedulerWorker] FAILED: Agent ${agentId} — not found or missing email`);
                        continue;
                    }

                    if (!isValidEmail(agent.email)) {
                        errorCount++;
                        results.push({ agentId, status: 'fail', reason: `Invalid email format: ${agent.email}`, timestamp: new Date().toISOString() });
                        console.error(`[SchedulerWorker] FAILED: Agent ${agentId} (${agent.email}) — invalid email format`);
                        continue;
                    }

                    recipientEmail = agent.email;
                    fullName = `${agent.firstName || ''} ${agent.lastName || ''}`.trim() || 'Partner';
                }

                // ... (rest of the gathering and HTML construction)
                const resources = await gatherAttachments(agentId, {
                    brochureIds: schedule.brochures,
                    commissionIds: schedule.commissions,
                    leafletIds: schedule.leaflets
                });

                // Fetch platform name from settings
                const platformSetting = await Setting.findOne({ key: 'platform_name' });
                const platformName = platformSetting?.value || 'Britannica Overseas';
                const frontendUrl = resolveFrontendUrl();
                const loginUrl = `${frontendUrl}/login?role=AGENT`;
                const signupUrl = `${frontendUrl}/agent-register`;
                const defaultBodyText = 'We are pleased to share the latest updates regarding the universities assigned to your agency. Below is the list of universities with their respective details attached for your reference.';

                const emailBody = schedule.emailBody || '';
                let bodyText = emailBody.replace(/\[AgentName\]/g, fullName).replace(/\[UniversityDetails\]/g, '');
                if (!bodyText || !bodyText.trim()) bodyText = defaultBodyText;

                const resourceCenterHtml = buildResourceCardHtml(
                    resources.grouped,
                    isCustomRecipient
                        ? {
                            ctaUrl: signupUrl,
                            ctaText: 'SIGNUP TO ACCESS ALL RESOURCES →',
                            ctaFooterText: 'Signup to access all resources and brochures from the partner dashboard.',
                            emptyStateFooterText: 'Signup to access all resources from the partner dashboard.'
                        }
                        : { ctaUrl: loginUrl }
                );
                const signatureHtml = schedule.mailSignature?.signatureContent
                    ? `<div style="margin-top: 24px;">${schedule.mailSignature.signatureContent}</div>`
                    : '';
                const finalHtml = buildPartnerEmailHtml({
                    platformName,
                    fullName,
                    bodyText,
                    resourceCenterHtml,
                    signatureHtml,
                    frontendUrl,
                    trackingId
                });

                // 5. Send custom email with attachments & 3min TIMEOUT
                try {
                    const nodemailerAttachments = (schedule.customAttachments || []).map(att => ({
                        filename: att.originalName,
                        path: att.path
                    }));

                    const sendWithTimeout = Promise.race([
                        sendCustomEmail(recipientEmail, schedule.emailSubject, finalHtml, nodemailerAttachments),
                        new Promise((_, reject) => setTimeout(() => reject(new Error('SYSTEM_TIMEOUT')), 180000))
                    ]);

                    const emailResult = await sendWithTimeout;
                    
                    if (emailResult && emailResult.success) {
                        successCount++;
                        results.push({
                            agentId,
                            email: recipientEmail,
                            status: 'pass',
                            messageId: emailResult.messageId,
                            trackingId,
                            timestamp: new Date().toISOString()
                        });
                        console.log(`[SchedulerWorker] SUCCESS: ${recipientEmail} | MessageId: ${emailResult.messageId}`);

                        if (!isCustomRecipient) {
                            // Record history for registered agents only
                            const nextEligibleAt = new Date();
                            nextEligibleAt.setDate(nextEligibleAt.getDate() + (schedule.repeatDays || 0));
                            await EmailHistory.create({
                                agentId,
                                scheduleId: schedule._id,
                                sentAt: now,
                                nextEligibleAt,
                                trackingId
                            });
                        }
                    } else {
                        // sendCustomEmail returned { success: false } without throwing
                        const reason = emailResult?.reason || emailResult?.message || 'SMTP logic failure: email not accepted';
                        throw new Error(reason);
                    }
                } catch (sendError) {
                    const errorMsg = sendError.message === 'SYSTEM_TIMEOUT'
                        ? 'System timeout (180s) — SMTP server not responding'
                        : sendError.message;
                    const resultStatus = 'fail';
                    console.error(`[SchedulerWorker] fail for ${recipientEmail}: ${errorMsg}`);
                    errorCount++;
                    results.push({
                        agentId,
                        email: recipientEmail,
                        status: resultStatus,
                        reason: errorMsg,
                        code: sendError.code || undefined,
                        timestamp: new Date().toISOString()
                    });
                }
            } catch (err) {
                console.error(`[SchedulerWorker] ERROR processing recipient for schedule ${schedule._id}:`, err.message);
                errorCount++;
                results.push({
                    status: 'fail',
                    reason: err.message,
                    timestamp: new Date().toISOString()
                });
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
                    customRecipients: schedule.customRecipients || [],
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
                    customAttachments: schedule.customAttachments,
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

let schedulerInterval = null;

/**
 * Start the scheduler worker loop
 */
const startScheduler = () => {
    if (schedulerInterval) return;
    console.log('🚀 Email Scheduler Worker Started');
    
    // Run every 1 minute
    schedulerInterval = setInterval(async () => {
        try {
            // A. Cleanup stuck jobs (Status: processing for > 5 mins)
            const fiveMinsAgo = new Date(Date.now() - 5 * 60 * 1000);
            const stuckJobs = await EmailSchedule.find({
                status: 'processing',
                updatedAt: { $lt: fiveMinsAgo }
            });

            for (const stuckJob of stuckJobs) {
                console.warn(`System timeout: Marking stuck job ${stuckJob._id} as failed.`);
                stuckJob.status = 'failed';
                stuckJob.errorLog = 'System timeout: Job was processing for more than 5 minutes and was auto-terminated.';
                await stuckJob.save();
            }

            // A2. Cleanup stuck BulkAgentEmailJobs (Status: processing for > 15 mins - larger buffer for bulk)
            const fifteenMinsAgo = new Date(Date.now() - 15 * 60 * 1000);
            const stuckBulkJobs = await BulkAgentEmailJob.find({
                status: 'processing',
                updatedAt: { $lt: fifteenMinsAgo }
            });

            for (const stuckBulkJob of stuckBulkJobs) {
                console.warn(`System timeout: Marking stuck bulk job ${stuckBulkJob._id} as failed.`);
                stuckBulkJob.status = 'failed';
                // Mark all pending recipients as failed too
                stuckBulkJob.recipients.forEach(r => {
                    if (r.status === 'pending') {
                        r.status = 'failed';
                        r.errorMessage = 'System timeout: Job auto-terminated.';
                    }
                });
                await stuckBulkJob.save();
            }

            // B. Process pending jobs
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

/**
 * Stop the scheduler worker loop
 */
const stopScheduler = () => {
    if (schedulerInterval) {
        clearInterval(schedulerInterval);
        schedulerInterval = null;
        console.log('🛑 Email Scheduler Worker Stopped');
    }
};

module.exports = { 
    startScheduler, 
    stopScheduler,
    buildResourceCardHtml,
    buildPartnerEmailHtml
};
