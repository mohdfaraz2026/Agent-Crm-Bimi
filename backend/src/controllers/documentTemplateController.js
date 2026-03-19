const { DocumentTemplate } = require('../models');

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
                layout
            } = req.body;

            if (!templateName || !body) {
                return res.status(400).json({ success: false, message: 'Template name and body are required' });
            }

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
                    layout
                },
                { new: true, upsert: true, runValidators: true }
            );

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
            const result = await DocumentTemplate.findByIdAndDelete(id);
            if (!result) {
                return res.status(404).json({ success: false, message: 'Template not found' });
            }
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
