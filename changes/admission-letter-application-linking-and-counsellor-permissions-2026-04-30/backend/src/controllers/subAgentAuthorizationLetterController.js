const { SubAgentAuthorizationLetter, AgentStaff, DocumentTemplate } = require('../models');
const subAgentAuthLetterService = require('../services/subAgentAuthLetterService');
const AuditService = require('../services/auditService');
const path = require('path');
const fs = require('fs');

/**
 * Controller for handling Sub-Agent Authorization Letter Issuance
 */
class SubAgentAuthorizationLetterController {
    /**
     * Issue a new authorization letter to a sub-agent
     */
    async issueDocument(req, res) {
        try {
            const { id, subAgentId, templateId, date, refNoValue, generatePDF, sendInMail } = req.body;

            if (!subAgentId || !templateId || !date) {
                return res.status(400).json({ success: false, message: 'Missing required fields' });
            }

            const authorizationLetter = await subAgentAuthLetterService.issueLetter({
                subAgentId,
                templateId,
                id,
                date,
                refNoValue,
                generatePDF, // This flag will control if PDF is generated
                sendInMail,
                actor: req.user,
                req
            });

            res.status(201).json({
                success: true,
                message: 'Sub-Agent authorization letter issued successfully.',
                data: authorizationLetter
            });

        } catch (error) {
            console.error('Error issuing sub-agent authorization letter:', error);
            if (!res.headersSent) {
                res.status(500).json({ success: false, message: error.message || 'Internal Server Error' });
            }
        }
    }

    /**
     * Get all issued sub-agent authorization letters
     */
    async getIssuedDocuments(req, res) {
        try {
            const { subAgentId, agentId, status, search, page, limit } = req.query;
            const p = parseInt(page) || 1;
            const l = parseInt(limit) || 50;
            const skip = (p - 1) * l;

            const query = {};
            if (subAgentId) query.subAgentId = subAgentId;
            if (agentId) query.agentId = agentId;
            if (status) query.status = status;
            
            if (search && search.trim()) {
                const escapedSearch = search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
                query.$or = [
                    { subAgentName: { $regex: escapedSearch, $options: 'i' } },
                    { agentName: { $regex: escapedSearch, $options: 'i' } },
                    { templateName: { $regex: escapedSearch, $options: 'i' } }
                ];
            }

            const total = await SubAgentAuthorizationLetter.countDocuments(query);
            const letters = await SubAgentAuthorizationLetter.find(query)
                .sort({ createdAt: -1 })
                .populate('subAgentId', 'uniqueId firstName lastName email phone')
                .populate('agentId', 'uniqueId firstName lastName companyName email phone')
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
            console.error('Error fetching sub-agent authorization letters:', error);
            res.status(500).json({ success: false, message: 'Internal Server Error' });
        }
    }

    /**
     * Delete a sub-agent authorization letter
     */
    async deleteIssuedDocument(req, res) {
        try {
            const { id } = req.params;
            const letter = await SubAgentAuthorizationLetter.findById(id);

            if (!letter) {
                return res.status(404).json({ success: false, message: 'Authorization letter not found' });
            }

            // Remove file from storage
            const absolutePath = path.join(process.cwd(), letter.documentUrl);
            if (fs.existsSync(absolutePath)) {
                try { fs.unlinkSync(absolutePath); } catch (err) { console.warn('Failed to delete file:', err); }
            }

            await SubAgentAuthorizationLetter.findByIdAndDelete(id);

            // Log audit
            await AuditService.logDelete(
                req.user,
                'SubAgentAuthorizationLetter',
                id,
                {
                    subAgentName: letter.subAgentName,
                    agentName: letter.agentName,
                    templateName: letter.templateName,
                    documentUrl: letter.documentUrl
                },
                req,
                `Sub-Agent authorization letter for ${letter.subAgentName} deleted by ${req.user.name || req.user.email}`
            );

            res.status(200).json({ success: true, message: 'Authorization letter deleted successfully' });
        } catch (error) {
            console.error('Error deleting sub-agent authorization letter:', error);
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

            const baseRef = template.baseRefNo || 'BIMI19-STAFF-101';
            const match = baseRef.match(/^(.*?)(\d+)$/);
            if (!match) {
                return res.status(200).json({ success: true, nextRef: baseRef });
            }

            const prefix = match[1];
            const baseNum = parseInt(match[2]);
            const escapedPrefix = prefix.replace(/[-/\\^$*+?.()|[\]{}]/g, '\\$&');

            // Find latest in Sub-Agent letters
            const latestSub = await SubAgentAuthorizationLetter.findOne({
                refNoValue: { $regex: `^${escapedPrefix}` }
            }).sort({ createdAt: -1 });

            // Find latest in main Agent letters
            const { AuthorizationLetter } = require('../models');
            const latestAgent = await AuthorizationLetter.findOne({
                refNoValue: { $regex: `^${escapedPrefix}` }
            }).sort({ createdAt: -1 });

            let latestNum = 0;

            if (latestSub) {
                const m = latestSub.refNoValue.match(/(\d+)$/);
                if (m) latestNum = Math.max(latestNum, parseInt(m[1]));
            }

            if (latestAgent) {
                const m = latestAgent.refNoValue.match(/(\d+)$/);
                if (m) latestNum = Math.max(latestNum, parseInt(m[1]));
            }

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
     * Get the latest authorization letter for the logged-in agent staff (sub-agent)
     */
    async getMyAuthorizationLetter(req, res) {
        try {
            console.log('Fetching letter for sub-agent ID:', req.user._id);
            // Find the latest issued letter for this sub-agent
            const letter = await SubAgentAuthorizationLetter.findOne({ 
                subAgentId: req.user._id,
                status: 'issued'
            }).sort({ createdAt: -1 });

            console.log('Found letter:', letter ? letter.refNoValue : 'None');

            if (!letter) {
                return res.status(404).json({ success: false, message: 'No authorization letter found' });
            }

            res.status(200).json({ success: true, data: letter });
        } catch (error) {
            console.error('Error fetching own authorization letter:', error);
            res.status(500).json({ success: false, message: 'Internal Server Error' });
        }
    }
}

module.exports = new SubAgentAuthorizationLetterController();
