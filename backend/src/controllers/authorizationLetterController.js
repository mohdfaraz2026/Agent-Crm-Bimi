const { AuthorizationLetter, Agent, DocumentTemplate } = require('../models');
const AuditService = require('../services/auditService');
const pdfService = require('../services/pdfService');
const emailService = require('../services/emailService');
const path = require('path');
const fs = require('fs');
const moment = require('moment');
const { pathToFileURL } = require('url');

let authorizationLetterRendererPromise;

const cleanNamePart = (value) => {
    const normalized = String(value || '').trim();
    return normalized.toLowerCase() === 'n/a' ? '' : normalized;
};

const getAgentDisplayName = (agent) => {
    const fullName = cleanNamePart(agent.fullName);
    if (fullName) return fullName;

    const firstName = cleanNamePart(agent.firstName);
    const lastName = cleanNamePart(agent.lastName);
    return `${firstName} ${lastName}`.trim();
};

const getAuthorizationLetterRenderer = () => {
    if (!authorizationLetterRendererPromise) {
        const rendererPath = pathToFileURL(
            path.resolve(__dirname, '../../../frontend/src/utils/authorizationLetterRenderer.js')
        ).href;

        authorizationLetterRendererPromise = import(rendererPath);
    }

    return authorizationLetterRendererPromise;
};

/**
 * Controller for handling Authorization Letter Issuance
 */
class AuthorizationLetterController {
    /**
     * Issue a new authorization letter to an agent
     */
    async issueDocument(req, res) {
        try {
            const { id, agentId, templateId, date, refNoValue, issueDocument, sendInMail } = req.body;

            if (!agentId || !templateId || !date) {
                return res.status(400).json({ success: false, message: 'Missing required fields' });
            }

            // 1. Fetch Agent and Template
            const agent = await Agent.findById(agentId);
            if (!agent) {
                return res.status(404).json({ success: false, message: 'Agent not found' });
            }

            const template = await DocumentTemplate.findById(templateId);
            if (!template) {
                return res.status(404).json({ success: false, message: 'Template not found' });
            }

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
            } else {
                console.warn('Authorization letter frame not found at:', framePath);
            }

            const normalizedTemplate = normalizeAuthorizationLetterTemplate(
                typeof template.toObject === 'function' ? template.toObject() : template
            );
            const agentDisplayName = getAgentDisplayName(agent) || 'Agent';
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
                '{{REF_NO}}': refNoValue || '',
                '{{ref_no_var}}': refNoValue || '',
                '{{ref_no_value}}': refNoValue || '',
            };

            // 3. Generate HTML using the same renderer as the builder and preview pages
            const fullHTML = buildAuthorizationLetterHtml(normalizedTemplate, variables, { frameSrc });

            // 4. Generate PDF with zero margins to allow frame to reach edges
            const pdfBuffer = await pdfService.generatePdf(fullHTML, {
                margin: { top: 0, right: 0, bottom: 0, left: 0 },
                printBackground: true,
                preferCSSPageSize: true,
            });

            // 5. Save PDF to storage
            const filenameAgentName = getAgentDisplayName(agent) || 'Agent';
            const agentFilename = filenameAgentName.replace(/\s+/g, '_');
            const folderName = `${agent._id}_${agentFilename}`;
            const filename = `authorization_letter_${Date.now()}.pdf`;
            const relativePath = `uploads/documents/issued-documents/authoriztion/${folderName}/${filename}`;
            const savedPath = await pdfService.savePdfToFile(pdfBuffer, relativePath);

            // Optionally attach issued letter into agent profile documents map
            // so profile-level document checks can treat it as an issued authorization letter.
            if (issueDocument !== false) {
                if (!agent.documents || typeof agent.documents.set !== 'function') {
                    agent.documents = new Map(Object.entries(agent.documents || {}));
                }
                agent.documents.set('authorization_letter', savedPath);
                agent.markModified('documents');
                await agent.save();
            }

            // 6. Save Record to DB (Update if ID exists, else create new)
            let authorizationLetter;
            if (id) {
                authorizationLetter = await AuthorizationLetter.findById(id);
                if (!authorizationLetter) {
                    return res.status(404).json({ success: false, message: 'Existing authorization letter not found.' });
                }

                // Delete old file if updating
                if (authorizationLetter.documentUrl) {
                    const oldPath = path.join(process.cwd(), authorizationLetter.documentUrl);
                    if (fs.existsSync(oldPath)) {
                        try {
                            fs.unlinkSync(oldPath);
                        } catch (err) {
                            console.warn('Failed to delete old authorization letter file:', err);
                        }
                    }
                }

                authorizationLetter.agentId = agent._id;
                authorizationLetter.agentName = getAgentDisplayName(agent) || 'Agent';
                authorizationLetter.companyName = agent.companyName;
                authorizationLetter.location = agent.city || agent.location;
                authorizationLetter.contact = agent.phone;
                authorizationLetter.email = agent.email;
                authorizationLetter.templateId = template._id;
                authorizationLetter.templateName = template.templateName;
                authorizationLetter.documentUrl = savedPath;
                authorizationLetter.date = new Date(date);
                authorizationLetter.refNoLabel = template.refNoLabel || 'Ref. No.';
                authorizationLetter.refNoValue = refNoValue;
                authorizationLetter.issuedBy = req.user?._id;
                authorizationLetter.mailStatus = sendInMail ? 'pending' : (authorizationLetter.mailStatus || 'n/a');
                authorizationLetter.status = 'issued';
            } else {
                authorizationLetter = new AuthorizationLetter({
                    agentId: agent._id,
                    agentName: getAgentDisplayName(agent) || 'Agent',
                    companyName: agent.companyName,
                    location: agent.city || agent.location,
                    contact: agent.phone,
                    email: agent.email,
                    templateId: template._id,
                    templateName: template.templateName,
                    documentUrl: savedPath,
                    date: new Date(date),
                    refNoLabel: template.refNoLabel || 'Ref. No.',
                    refNoValue: refNoValue,
                    issuedBy: req.user?._id,
                    mailStatus: sendInMail ? 'pending' : 'n/a'
                });
            }

            await authorizationLetter.save();

            // 7. Log audit
            const auditMsg = id 
                ? `Authorization letter re-issued to agent ${authorizationLetter.agentName} (${agent.uniqueId})`
                : `Authorization letter issued to agent ${authorizationLetter.agentName} (${agent.uniqueId})`;

            await AuditService.logCreate(
                req.user,
                'AuthorizationLetter',
                authorizationLetter._id,
                {
                    agentName: authorizationLetter.agentName,
                    templateName: authorizationLetter.templateName,
                    date: authorizationLetter.date,
                    isReissue: !!id
                },
                req,
                `${auditMsg} using template '${authorizationLetter.templateName}' by ${req.user.name || req.user.email}`
            );

            // 7. Send Response Immediately
            res.status(201).json({
                success: true,
                message: 'Authorization letter issued successfully. Email will be sent in the background.',
                data: authorizationLetter
            });

            // 8. Send Email in Background if requested
            if (sendInMail) {
                // Background execution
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

        } catch (error) {
            console.error('Error issuing authorization letter:', error);
            if (!res.headersSent) {
                res.status(500).json({ success: false, message: 'Internal Server Error' });
            }
        }
    }

    /**
     * Get all issued authorization letters (with filtering and pagination)
     */
    async getIssuedDocuments(req, res) {
        try {
            const { agentId, status, search, page, limit } = req.query;
            const p = parseInt(page) || 1;
            const l = parseInt(limit) || 50;
            const skip = (p - 1) * l;

            const query = {};
            if (agentId) query.agentId = agentId;
            if (status) query.status = status;
            
            if (search) {
                query.$or = [
                    { agentName: { $regex: search, $options: 'i' } },
                    { companyName: { $regex: search, $options: 'i' } },
                    { templateName: { $regex: search, $options: 'i' } },
                    { email: { $regex: search, $options: 'i' } }
                ];
            }

            const total = await AuthorizationLetter.countDocuments(query);
            const letters = await AuthorizationLetter.find(query)
                .sort({ createdAt: -1 })
                .populate('agentId', 'uniqueId firstName lastName email phone companyName')
                .populate('issuedBy', 'name email')
                .skip(skip)
                .limit(l);

            res.status(200).json({ 
                success: true, 
                data: letters,
                pagination: {
                    total,
                    totalPages: Math.ceil(total / l),
                    currentPage: p,
                    limit: l
                }
            });
        } catch (error) {
            console.error('Error fetching authorization letters:', error);
            res.status(500).json({ success: false, message: 'Internal Server Error' });
        }
    }

    /**
     * Delete an authorization letter
     */
    async deleteIssuedDocument(req, res) {
        try {
            const { id } = req.params;
            const letter = await AuthorizationLetter.findById(id);

            if (!letter) {
                return res.status(404).json({ success: false, message: 'Authorization letter not found' });
            }

            // Remove file from storage
            const absolutePath = path.join(process.cwd(), letter.documentUrl);
            if (fs.existsSync(absolutePath)) {
                fs.unlinkSync(absolutePath);
            }

            // Keep agent profile document map in sync with issued-letter deletion
            const agent = await Agent.findById(letter.agentId);
            if (agent?.documents) {
                if (typeof agent.documents.get !== 'function') {
                    agent.documents = new Map(Object.entries(agent.documents || {}));
                }

                let documentRefRemoved = false;
                const letterUrl = String(letter.documentUrl || '').trim();

                for (const [key, value] of agent.documents.entries()) {
                    const normalizedKey = String(key)
                        .toLowerCase()
                        .replace(/[^a-z0-9]+/g, '_')
                        .replace(/^_+|_+$/g, '');

                    const isAuthorizationKey = normalizedKey === 'authorization_letter' || normalizedKey === 'authorisation_letter';
                    const isSameFile = String(value || '').trim() === letterUrl;

                    if (isAuthorizationKey && isSameFile) {
                        agent.documents.delete(key);
                        documentRefRemoved = true;
                    }
                }

                if (documentRefRemoved) {
                    agent.markModified('documents');
                    await agent.save();
                }
            }

            await AuthorizationLetter.findByIdAndDelete(id);

            // Log audit
            await AuditService.logDelete(
                req.user,
                'AuthorizationLetter',
                id,
                {
                    agentName: letter.agentName,
                    templateName: letter.templateName,
                    documentUrl: letter.documentUrl
                },
                req,
                `Authorization letter for agent ${letter.agentName} deleted by ${req.user.name || req.user.email}`
            );

            res.status(200).json({ success: true, message: 'Authorization letter deleted successfully' });
        } catch (error) {
            console.error('Error deleting authorization letter:', error);
            res.status(500).json({ success: false, message: 'Internal Server Error' });
        }
    }

    /**
     * Get the next available reference number for a given template
     */
    async getNextRefNo(req, res) {
        try {
            const { templateId } = req.query;
            if (!templateId) {
                return res.status(400).json({ success: false, message: 'Template ID is required' });
            }

            const template = await DocumentTemplate.findById(templateId);
            if (!template) {
                return res.status(404).json({ success: false, message: 'Template not found' });
            }

            const baseRef = template.baseRefNo || 'BIMI19-TS-101';
            
            // Regex to split BIMI19-TS- and 101
            const match = baseRef.match(/^(.*?)(\d+)$/);
            if (!match) {
                return res.status(200).json({ success: true, nextRef: baseRef });
            }

            const prefix = match[1];
            const baseNum = parseInt(match[2]);

            // Find the highest issued number with this prefix
            const latest = await AuthorizationLetter.findOne({
                refNoValue: { $regex: `^${prefix.replace(/[-/\\^$*+?.()|[\]{}]/g, '\\$&')}` }
            }).sort({ createdAt: -1 });

            if (!latest) {
                return res.status(200).json({ success: true, nextRef: baseRef });
            }

            // Extract numeric part from issued ref (e.g., 102 from BIMI19-TS-102)
            const latestMatch = latest.refNoValue.match(/(\d+)$/);
            const latestNum = latestMatch ? parseInt(latestMatch[1]) : 0;
            
            // Suggest max of base number and latest issued + 1
            const nextNum = Math.max(baseNum, latestNum + 1);
            
            res.status(200).json({ 
                success: true, 
                nextRef: `${prefix}${nextNum}` 
            });
        } catch (error) {
            console.error('Error getting next reference number:', error);
            res.status(500).json({ success: false, message: 'Internal Server Error' });
        }
    }

    /**
     * Get authorization letters for the logged-in agent
     */
    async getMyDocuments(req, res) {
        try {
            const agentId = req.user._id;
            const letters = await AuthorizationLetter.find({ agentId, status: 'issued' })
                .sort({ date: -1 });

            // Fetch profile documents from the Agent model
            const agent = await Agent.findById(agentId).select('documents').lean();
            
            // Normalize profile documents from Map/Object to Array
            const profileDocs = [];
            if (agent && agent.documents) {
                // Using lean() converts Map to a plain object
                Object.entries(agent.documents).forEach(([key, url]) => {
                    if (url && typeof url === 'string') {
                        profileDocs.push({
                            _id: key, // Use key as placeholder ID
                            templateName: key, // Will be mapped to label on frontend
                            documentUrl: url,
                            date: agent.updatedAt || new Date(),
                            type: 'profile'
                        });
                    }
                });
            }

            res.status(200).json({ 
                success: true, 
                data: {
                    issued: letters,
                    profile: profileDocs
                }
            });
        } catch (error) {
            console.error('Error fetching my documents:', error);
            res.status(500).json({ success: false, message: 'Internal Server Error' });
        }
    }
}

module.exports = new AuthorizationLetterController();
