const { SubAgentAuthorizationLetter, AgentStaff, Agent, DocumentTemplate } = require('../models');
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

class SubAgentAuthLetterService {
    /**
     * Issue or Re-issue an authorization letter for a sub-agent (Agent Staff).
     */
    async issueLetter({
        subAgentId,
        templateId,
        id,
        date = new Date(),
        refNoValue,
        generatePDF,
        sendInMail = false,
        actor,
        req
    }) {
        try {
            // 1. Fetch Sub-Agent, Parent Agent and Template
            const subAgent = await AgentStaff.findById(subAgentId).populate('agent_id');
            if (!subAgent) throw new Error('Sub-Agent not found');
            
            const parentAgent = subAgent.agent_id;
            if (!parentAgent) throw new Error('Parent Agent not found');

            // If templateId is not provided, try to find the latest issued letter's template
            let effectiveTemplateId = templateId;
            let effectiveRefNo = refNoValue;
            let existingLetter = null;

            if (id) {
                existingLetter = await SubAgentAuthorizationLetter.findById(id);
                if (!existingLetter) throw new Error('Existing authorization letter not found');
                effectiveTemplateId = effectiveTemplateId || existingLetter.templateId;
                effectiveRefNo = effectiveRefNo || existingLetter.refNoValue;
            } else if (!effectiveTemplateId) {
                // Fallback: Use latest issued letter template for this sub-agent
                existingLetter = await SubAgentAuthorizationLetter.findOne({ subAgentId, status: 'issued' }).sort({ createdAt: -1 });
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
            
            const subAgentDisplayName = (subAgent.firstName + ' ' + (subAgent.lastName || '')).trim();
            const upperSubAgentName = escapeAuthorizationLetterText(subAgentDisplayName).toUpperCase();
            const upperParentAgentName = escapeAuthorizationLetterText(parentAgent.companyName || parentAgent.fullName).toUpperCase();
            const upperLocation = escapeAuthorizationLetterText(parentAgent.city || 'N/A').toUpperCase();
            const upperSubAgentId = escapeAuthorizationLetterText(subAgent.uniqueId || subAgent._id.toString()).toUpperCase();

            const variables = {
                '{{AGENT_NAME}}': `<strong>${upperSubAgentName}</strong>`,
                '{{agent_name}}': `<strong>${upperSubAgentName}</strong>`,
                '{{SUB_AGENT_NAME}}': `<strong>${upperSubAgentName}</strong>`,
                '{{sub_agent_name}}': `<strong>${upperSubAgentName}</strong>`,
                '{{COMPANY_NAME}}': `<strong>${upperSubAgentName}</strong>`,
                '{{company_name}}': `<strong>${upperSubAgentName}</strong>`,
                '{{AGENT_COMPANY}}': '',
                '{{agent_company}}': '',
                '{{PARENT_AGENT_NAME}}': upperParentAgentName,
                '{{parent_agent_name}}': upperParentAgentName,
                '{{LOCATION}}': upperLocation,
                '{{location}}': upperLocation,
                '{{DATE}}': formattedDate,
                '{{date}}': formattedDate,
                '{{AGENT_ID}}': upperSubAgentId,
                '{{agent_id}}': upperSubAgentId,
                '{{SUB_AGENT_ID}}': upperSubAgentId,
                '{{sub_agent_id}}': upperSubAgentId,
                '{{REF_NO}}': effectiveRefNo || '',
                '{{ref_no_var}}': effectiveRefNo || '',
                '{{ref_no_value}}': effectiveRefNo || '',
            };

            // 3. Generate HTML (always done for potential database record update, or skip if you want)
            const fullHTML = buildAuthorizationLetterHtml(normalizedTemplate, variables, { frameSrc });

            let savedPath = existingLetter?.documentUrl || null;
            let pdfBuffer = null;

            if (generatePDF !== false) {
                // 4. Generate PDF
                pdfBuffer = await pdfService.generatePdf(fullHTML, {
                    margin: { top: 0, right: 0, bottom: 0, left: 0 },
                    printBackground: true,
                    preferCSSPageSize: true,
                });

                // 5. Save PDF to storage
                const folderName = `sub_${subAgent._id.toString()}`;
                const filename = 'authorization_letter.pdf';
                const relativePath = `uploads/documents/issued-documents/sub-agent-authorization/${folderName}/${filename}`;
                
                savedPath = await pdfService.savePdfToFile(pdfBuffer, relativePath);
            }

            // 6. Save Record to DB
            let authorizationLetter = existingLetter;
            if (authorizationLetter) {
                if (authorizationLetter.documentUrl && authorizationLetter.documentUrl !== savedPath) {
                    const oldPath = path.join(process.cwd(), authorizationLetter.documentUrl);
                    if (fs.existsSync(oldPath)) {
                        try { fs.unlinkSync(oldPath); } catch (err) { console.warn('Failed to delete old file:', err); }
                    }
                }

                authorizationLetter.documentUrl = savedPath;
                authorizationLetter.subAgentName = subAgentDisplayName;
                authorizationLetter.agentName = parentAgent.companyName || parentAgent.fullName;
                authorizationLetter.date = new Date(date);
                authorizationLetter.refNoValue = effectiveRefNo;
                if (actor) authorizationLetter.issuedBy = actor._id;
                authorizationLetter.mailStatus = sendInMail ? 'pending' : (authorizationLetter.mailStatus || 'n/a');
                authorizationLetter.status = 'issued';
            } else {
                authorizationLetter = new SubAgentAuthorizationLetter({
                    subAgentId: subAgent._id,
                    subAgentName: subAgentDisplayName,
                    agentId: parentAgent._id,
                    agentName: parentAgent.companyName || parentAgent.fullName,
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

            // 7. Log audit
            const isReissue = !!existingLetter || !!id;
            const auditMsg = isReissue
                ? `Sub-Agent authorization letter re-issued to ${subAgentDisplayName} (${subAgent.uniqueId})`
                : `Sub-Agent authorization letter issued to ${subAgentDisplayName} (${subAgent.uniqueId})`;

            await AuditService.logCreate(
                actor || { name: 'System', role: 'SYSTEM' },
                'SubAgentAuthorizationLetter',
                authorizationLetter._id,
                {
                    subAgentName: subAgentDisplayName,
                    parentAgentName: parentAgent.companyName,
                    templateName: authorizationLetter.templateName,
                    date: authorizationLetter.date,
                    isReissue
                },
                req || {},
                `${auditMsg} using template '${authorizationLetter.templateName}'`
            );

            // 8. Send Email in Background if requested
            if (sendInMail && pdfBuffer) {
                (async () => {
                    try {
                        // Using subAgent email with specific options for direct authorization feel
                        await emailService.sendAuthorizationLetterEmail(subAgent, pdfBuffer, {
                            isSubAgent: true,
                            companyName: subAgentDisplayName
                        });
                        authorizationLetter.mailStatus = 'sent';
                        await authorizationLetter.save();
                    } catch (emailError) {
                        console.error('Failed to send background email to sub-agent:', emailError);
                        authorizationLetter.mailStatus = 'failed';
                        await authorizationLetter.save();
                    }
                })();
            }

            return authorizationLetter;

        } catch (error) {
            console.error('Error in SubAgentAuthLetterService.issueLetter:', error);
            throw error;
        }
    }
}

module.exports = new SubAgentAuthLetterService();
