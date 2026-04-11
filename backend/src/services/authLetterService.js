const { AuthorizationLetter, Agent, DocumentTemplate } = require('../models');
const AuditService = require('../services/auditService');
const pdfService = require('../services/pdfService');
const emailService = require('../services/emailService');
const path = require('path');
const fs = require('fs');
const moment = require('moment');
const { pathToFileURL } = require('url');

let authorizationLetterRendererPromise;

/**
 * Dynamically imports the authorization letter renderer from the frontend.
 */
const getAuthorizationLetterRenderer = () => {
    if (!authorizationLetterRendererPromise) {
        const rendererPath = pathToFileURL(
            path.resolve(__dirname, '../../../frontend/src/utils/authorizationLetterRenderer.js')
        ).href;

        authorizationLetterRendererPromise = import(rendererPath);
    }

    return authorizationLetterRendererPromise;
};

class AuthLetterService {
    /**
     * Issue or Re-issue an authorization letter.
     * 
     * @param {Object} params 
     * @param {string} params.agentId - The agent ID
     * @param {string} [params.templateId] - The template ID (required for new, optional for reissue if latest used)
     * @param {string} [params.id] - Existing AuthorizationLetter ID (for update/reissue)
     * @param {string} [params.date] - The letter date (defaults to now)
     * @param {string} [params.refNoValue] - The reference number
     * @param {boolean} [params.issueDocument=true] - Whether to update agent profile with document path
     * @param {boolean} [params.sendInMail=false] - Whether to send via email
     * @param {Object} [params.actor] - The user performing the action (for audit)
     * @param {Object} [params.req] - Express request object (for audit)
     * @returns {Promise<Object>} The issued AuthorizationLetter record
     */
    async issueLetter({
        agentId,
        templateId,
        id,
        date = new Date(),
        refNoValue,
        issueDocument = true,
        sendInMail = false,
        actor,
        req
    }) {
        try {
            // 1. Fetch Agent and Template
            const agent = await Agent.findById(agentId);
            if (!agent) throw new Error('Agent not found');

            // If templateId is not provided, try to find the latest issued letter's template
            let effectiveTemplateId = templateId;
            let effectiveRefNo = refNoValue;
            let existingLetter = null;

            if (id) {
                existingLetter = await AuthorizationLetter.findById(id);
                if (!existingLetter) throw new Error('Existing authorization letter not found');
                effectiveTemplateId = effectiveTemplateId || existingLetter.templateId;
                effectiveRefNo = effectiveRefNo || existingLetter.refNoValue;
            } else if (!effectiveTemplateId) {
                // Fallback: Use latest issued letter template for this agent
                existingLetter = await AuthorizationLetter.findOne({ agentId, status: 'issued' }).sort({ createdAt: -1 });
                if (!existingLetter) throw new Error('Template ID is required for new issuance');
                effectiveTemplateId = existingLetter.templateId;
                effectiveRefNo = effectiveRefNo || existingLetter.refNoValue;
            }

            const template = await DocumentTemplate.findById(effectiveTemplateId);
            if (!template) throw new Error('Template not found');

            // 2. Prepare Variables
            const formattedDate = moment(date).format('DD/MM/YYYY');
            const {
                buildAuthorizationLetterHtml,
                escapeAuthorizationLetterText,
                normalizeAuthorizationLetterTemplate,
            } = await getAuthorizationLetterRenderer();

            const framePath = path.resolve(__dirname, '../../public/docs/auth-letter/frame.png');
            let frameSrc = null;
            if (fs.existsSync(framePath)) {
                const frameBuffer = fs.readFileSync(framePath);
                frameSrc = `data:image/png;base64,${frameBuffer.toString('base64')}`;
            }

            const normalizedTemplate = normalizeAuthorizationLetterTemplate(
                template.toObject ? template.toObject() : template
            );
            
            const cleanLastName = (agent.lastName || '').trim();
            const cleanFirstName = (agent.firstName || '').trim();
            const filteredLastName = cleanLastName.toUpperCase() === 'N/A' ? '' : cleanLastName;
            
            const agentDisplayName = (cleanFirstName + ' ' + filteredLastName).trim() || 'Agent';
            const upperAgentName = escapeAuthorizationLetterText(agentDisplayName).toUpperCase();
            const upperCompanyName = escapeAuthorizationLetterText(agent.companyName || agentDisplayName).toUpperCase();
            const upperLocation = escapeAuthorizationLetterText(agent.city || agent.location || 'N/A').toUpperCase();
            const upperAgentId = escapeAuthorizationLetterText(agent.uniqueId || agent._id.toString()).toUpperCase();

            const variables = {
                '{{AGENT_NAME}}': `<strong>${upperAgentName}</strong>`,
                '{{agent_name}}': `<strong>${upperAgentName}</strong>`,
                '{{AGENT_COMPANY}}': upperCompanyName,
                '{{agent_company}}': upperCompanyName,
                '{{COMPANY_NAME}}': upperCompanyName,
                '{{company_name}}': upperCompanyName,
                '{{LOCATION}}': upperLocation,
                '{{location}}': upperLocation,
                '{{DATE}}': formattedDate,
                '{{date}}': formattedDate,
                '{{AGENT_ID}}': upperAgentId,
                '{{agent_id}}': upperAgentId,
                '{{REF_NO}}': effectiveRefNo || '',
                '{{ref_no_var}}': effectiveRefNo || '',
                '{{ref_no_value}}': effectiveRefNo || '',
            };

            // 3. Generate HTML
            const fullHTML = buildAuthorizationLetterHtml(normalizedTemplate, variables, { frameSrc });

            // 4. Generate PDF
            const pdfBuffer = await pdfService.generatePdf(fullHTML, {
                margin: { top: 0, right: 0, bottom: 0, left: 0 },
                printBackground: true,
                preferCSSPageSize: true,
            });

            // 5. Save PDF to storage
            const folderName = agent._id.toString();
            const filename = 'authorization_letter.pdf';
            const relativePath = `uploads/documents/issued-documents/authoriztion/${folderName}/${filename}`;
            
            console.log(`[AuthLetterService] Generating letter for Agent: ${agent.uniqueId} | Path: ${relativePath}`);
            
            const savedPath = await pdfService.savePdfToFile(pdfBuffer, relativePath);

            // 6. Update Agent Profile
            if (issueDocument !== false) {
                if (!agent.documents || typeof agent.documents.set !== 'function') {
                    agent.documents = new Map(Object.entries(agent.documents || {}));
                }
                agent.documents.set('authorization_letter', savedPath);
                agent.markModified('documents');
                await agent.save();
            }

            // 7. Save Record to DB
            let authorizationLetter = existingLetter;
            if (authorizationLetter) {
                // Delete old file if updating and path is different
                if (authorizationLetter.documentUrl && authorizationLetter.documentUrl !== savedPath) {
                    const oldPath = path.join(process.cwd(), authorizationLetter.documentUrl);
                    if (fs.existsSync(oldPath)) {
                        try { fs.unlinkSync(oldPath); } catch (err) { console.warn('Failed to delete old file:', err); }
                    }
                }

                authorizationLetter.documentUrl = savedPath;
                authorizationLetter.agentName = agentDisplayName;
                authorizationLetter.companyName = agent.companyName;
                authorizationLetter.location = agent.city || agent.location;
                authorizationLetter.contact = agent.phone;
                authorizationLetter.email = agent.email;
                authorizationLetter.date = new Date(date);
                authorizationLetter.refNoValue = effectiveRefNo;
                if (actor) authorizationLetter.issuedBy = actor._id;
                authorizationLetter.mailStatus = sendInMail ? 'pending' : (authorizationLetter.mailStatus || 'n/a');
                authorizationLetter.status = 'issued';
            } else {
                authorizationLetter = new AuthorizationLetter({
                    agentId: agent._id,
                    agentName: agentDisplayName,
                    companyName: agent.companyName,
                    location: agent.city || agent.location,
                    contact: agent.phone,
                    email: agent.email,
                    templateId: template._id,
                    templateName: template.templateName,
                    documentUrl: savedPath,
                    date: new Date(date),
                    refNoLabel: template.refNoLabel || 'Ref. No.',
                    refNoValue: effectiveRefNo,
                    issuedBy: actor?._id,
                    mailStatus: sendInMail ? 'pending' : 'n/a'
                });
            }

            await authorizationLetter.save();

            // 8. Log audit
            const isReissue = !!existingLetter || !!id;
            const auditMsg = isReissue
                ? `Authorization letter re-issued to agent ${authorizationLetter.agentName} (${agent.uniqueId})`
                : `Authorization letter issued to agent ${authorizationLetter.agentName} (${agent.uniqueId})`;

            await AuditService.logCreate(
                actor || { name: 'System', role: 'SYSTEM' },
                'AuthorizationLetter',
                authorizationLetter._id,
                {
                    agentName: authorizationLetter.agentName,
                    templateName: authorizationLetter.templateName,
                    date: authorizationLetter.date,
                    isReissue
                },
                req || {},
                `${auditMsg} using template '${authorizationLetter.templateName}'`
            );

            // 9. Send Email in Background if requested
            if (sendInMail) {
                (async () => {
                    try {
                        await emailService.sendAuthorizationLetterEmail(agent, pdfBuffer);
                        authorizationLetter.mailStatus = 'sent';
                        await authorizationLetter.save();
                    } catch (emailError) {
                        console.error('Failed to send background email:', emailError);
                        authorizationLetter.mailStatus = 'failed';
                        await authorizationLetter.save();
                    }
                })();
            }

            return authorizationLetter;

        } catch (error) {
            console.error('Error in AuthLetterService.issueLetter:', error);
            throw error;
        }
    }
}

module.exports = new AuthLetterService();
