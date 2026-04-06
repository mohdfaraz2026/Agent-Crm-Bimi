const { DocumentTemplate } = require('../models');
const AuditService = require('../services/auditService');

class DocumentTemplateController {
    // Get all templates
    static async getAllTemplates(req, res) {
        try {
            const templates = await DocumentTemplate.find().sort({ createdAt: -1 });
            res.json({
                success: true,
                data: templates
            });
        } catch (error) {
            console.error('Error fetching document templates:', error);
            res.status(500).json({ success: false, message: 'Failed to fetch document templates' });
        }
    }

    // Get template by name (e.g., "Authorization Letter")
    static async getTemplateByName(req, res) {
        try {
            const { name } = req.params;
            const template = await DocumentTemplate.findOne({ templateName: name });
            if (!template) {
                return res.status(404).json({ success: false, message: 'Template not found' });
            }
            res.json({
                success: true,
                data: template
            });
        } catch (error) {
            console.error('Error fetching document template by name:', error);
            res.status(500).json({ success: false, message: 'Failed to fetch document template' });
        }
    }

    // Create or Update template (Upsert)
    static async upsertTemplate(req, res) {
        try {
            const {
                templateName,
                headerLeft,
                headerRight,
                body,
                footerLeft,
                footerRight,
                signature,
                logo,
                stamp,
                fontColor,
                layout,
                baseRefNo,
                refNoLabel
            } = req.body;

            if (!templateName || !body) {
                return res.status(400).json({ success: false, message: 'Template name and body are required' });
            }

            const oldTemplate = await DocumentTemplate.findOne({ templateName });

            const template = await DocumentTemplate.findOneAndUpdate(
                { templateName },
                {
                    headerLeft,
                    headerRight,
                    body,
                    footerLeft,
                    footerRight,
                    signature,
                    logo,
                    stamp,
                    fontColor,
                    layout,
                    baseRefNo,
                    refNoLabel
                },
                { new: true, upsert: true, runValidators: true }
            );

            // Log audit event
            if (oldTemplate) {
                await AuditService.logUpdate(
                    req.user,
                    'DocumentTemplate',
                    template._id,
                    oldTemplate.toJSON(),
                    template.toJSON(),
                    req,
                    `Document template '${templateName}' updated by ${req.user.name || req.user.email}`
                );
            } else {
                await AuditService.logCreate(
                    req.user,
                    'DocumentTemplate',
                    template._id,
                    template.toJSON(),
                    req,
                    `Document template '${templateName}' created by ${req.user.name || req.user.email}`
                );
            }

            res.json({
                success: true,
                message: 'Template saved successfully',
                data: template
            });
        } catch (error) {
            console.error('Error upserting document template:', error);
            res.status(500).json({ success: false, message: 'Failed to save document template' });
        }
    }

    // Delete template
    static async deleteTemplate(req, res) {
        try {
            const { id } = req.params;
            const result = await DocumentTemplate.findById(id);
            if (!result) {
                return res.status(404).json({ success: false, message: 'Template not found' });
            }

            await DocumentTemplate.findByIdAndDelete(id);

            // Log audit event
            await AuditService.logDelete(
                req.user,
                'DocumentTemplate',
                result._id,
                result.toJSON(),
                req,
                `Document template '${result.templateName}' deleted by ${req.user.name || req.user.email}`
            );

            res.json({
                success: true,
                message: 'Template deleted successfully'
            });
        } catch (error) {
            console.error('Error deleting document template:', error);
            res.status(500).json({ success: false, message: 'Failed to delete document template' });
        }
    }
}

module.exports = DocumentTemplateController;
