const { AuthorizationLetter, Agent, DocumentTemplate } = require('../models');
const authLetterService = require('../services/authLetterService');
const AuditService = require('../services/auditService');
const path = require('path');
const fs = require('fs');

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

            const authorizationLetter = await authLetterService.issueLetter({
                agentId,
                templateId,
                id,
                date,
                refNoValue,
                issueDocument,
                sendInMail,
                actor: req.user,
                req
            });

            res.status(201).json({
                success: true,
                message: 'Authorization letter issued successfully. Email processing handled in background.',
                data: authorizationLetter
            });

        } catch (error) {
            console.error('Error issuing authorization letter:', error);
            if (!res.headersSent) {
                res.status(500).json({ success: false, message: error.message || 'Internal Server Error' });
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
