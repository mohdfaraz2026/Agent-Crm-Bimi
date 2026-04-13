const mongoose = require('mongoose');
const { MailTemplate, UniversityProgram, EduProgram, CustomUniversity, CustomProgram } = require('../models');
const AuditService = require('../services/auditService');
const ResponseHandler = require('../utils/responseHandler');
const logger = require('../utils/logger');

const getActorDisplayName = (user) => {
    if (!user || typeof user !== 'object') return 'User';
    const fullName = [user.firstName, user.lastName].filter(Boolean).join(' ').trim();
    return user.name || user.fullName || fullName || user.email || 'User';
};

class MailTemplateController {
    static async createTemplate(req, res) {
        try {
            const { name, description, templateType, country, universityId, programId, customProgramName, subject, content } = req.body;

            // Validate required fields based on template type
            if (templateType === 'program' && (!country || !universityId || !programId)) {
                return ResponseHandler.badRequest(res, 'Country, University, and Program are required for Program Templates.');
            }
            if (templateType === 'custom' && !customProgramName?.trim()) {
                return ResponseHandler.badRequest(res, 'Program name is required for Custom Templates.');
            }
            if (!subject?.trim()) {
                return ResponseHandler.badRequest(res, 'Template subject is required.');
            }

            const existingTemplate = await MailTemplate.findOne({
                name: { $regex: new RegExp(`^${name.trim()}$`, 'i') },
                isDeleted: { $ne: true },
            });
            if (existingTemplate) {
                return ResponseHandler.badRequest(res, 'A template with this name already exists.');
            }

            const template = await MailTemplate.create({
                name,
                description,
                templateType: templateType || 'program',
                country,
                universityId,
                programId,
                customProgramName,
                subject,
                content,
                createdBy: req.userId
            });

            logger.info(`Mail template created: ${template._id} by user ${req.userId}`);
            
            // Log audit event
            await AuditService.logCreate(
                req.user,
                'MailTemplate',
                template._id,
                template.toJSON(),
                req,
                `Email template '${template.name}' created by ${req.user.name || req.user.email}`
            );

            return ResponseHandler.success(res, 'Template created successfully', template);
        } catch (error) {
            logger.error('Create mail template error', { error: error.message });
            return ResponseHandler.serverError(res, 'Failed to create template', error);
        }
    }

    static async getTemplates(req, res) {
        try {
            const { type, onlyDeleted = 'false' } = req.query;
            const isTrashView = String(onlyDeleted).toLowerCase() === 'true';
            const filter = {
                isDeleted: isTrashView ? true : { $ne: true },
            };

            if (isTrashView && req.userRole !== 'SUPER_ADMIN') {
                return ResponseHandler.forbidden(res, 'Only super admin can access template trash');
            }

            if (type && ['program', 'custom'].includes(type)) {
                filter.templateType = type;
            }

            const templates = await MailTemplate.find(filter).sort({ createdAt: -1 }).lean();

            const populatedTemplates = await Promise.all(templates.map(async (tpl) => {
                const item = { ...tpl };
                
                // Resolve University
                if (tpl.universityId) {
                    if (tpl.universityId.startsWith('cuni_')) {
                        const actualId = tpl.universityId.replace('cuni_', '');
                        const uni = await CustomUniversity.findById(actualId);
                        item.universityId = uni ? { _id: tpl.universityId, name: uni.university_name } : { _id: tpl.universityId, name: 'Custom University' };
                    } else if (tpl.universityId.startsWith('vapi_')) {
                        item.universityId = { _id: tpl.universityId, name: 'Virtual University' };
                    } else {
                        const isValidId = mongoose.Types.ObjectId.isValid(tpl.universityId);
                        const uni = isValidId ? await UniversityProgram.findById(tpl.universityId) : null;
                        item.universityId = uni ? { _id: tpl.universityId, name: uni.name } : { _id: tpl.universityId, name: 'Unknown University' };
                    }
                }

                // Resolve Program
                if (tpl.programId) {
                    if (tpl.programId.startsWith('cpro_')) {
                        const actualId = tpl.programId.replace('cpro_', '');
                        const prog = await CustomProgram.findById(actualId);
                        item.programId = prog ? { _id: tpl.programId, name: prog.course_name } : { _id: tpl.programId, name: 'Custom Program' };
                    } else if (tpl.programId.startsWith('vprog_')) {
                        item.programId = { _id: tpl.programId, name: 'Virtual Program' };
                    } else {
                        const isValidId = mongoose.Types.ObjectId.isValid(tpl.programId);
                        const prog = isValidId ? await EduProgram.findById(tpl.programId) : null;
                        item.programId = prog ? { _id: tpl.programId, name: prog.name } : { _id: tpl.programId, name: 'Unknown Program' };
                    }
                }

                return item;
            }));

            return ResponseHandler.success(res, 'Templates retrieved successfully', populatedTemplates);
        } catch (error) {
            logger.error('Get mail templates error', { error: error.message });
            return ResponseHandler.serverError(res, 'Failed to retrieve templates', error);
        }
    }

    static async getTemplateById(req, res) {
        try {
            const template = await MailTemplate.findOne({ _id: req.params.id }).lean();

            if (!template) return ResponseHandler.notFound(res, 'Template not found');
            if (template.isDeleted && req.userRole !== 'SUPER_ADMIN') {
                return ResponseHandler.notFound(res, 'Template not found');
            }

            // Resolve University
            if (template.universityId) {
                if (template.universityId.startsWith('cuni_')) {
                    const actualId = template.universityId.replace('cuni_', '');
                    const uni = await CustomUniversity.findById(actualId);
                    template.universityId = uni ? { _id: template.universityId, name: uni.university_name } : { _id: template.universityId, name: 'Custom University' };
                } else if (template.universityId.startsWith('vapi_')) {
                    template.universityId = { _id: template.universityId, name: 'Virtual University' };
                } else {
                    const isValidId = mongoose.Types.ObjectId.isValid(template.universityId);
                    const uni = isValidId ? await UniversityProgram.findById(template.universityId) : null;
                    template.universityId = uni ? { _id: template.universityId, name: uni.name } : { _id: template.universityId, name: 'Unknown University' };
                }
            }

            // Resolve Program
            if (template.programId) {
                if (template.programId.startsWith('cpro_')) {
                    const actualId = template.programId.replace('cpro_', '');
                    const prog = await CustomProgram.findById(actualId);
                    template.programId = prog ? { _id: template.programId, name: prog.course_name } : { _id: template.programId, name: 'Custom Program' };
                } else if (template.programId.startsWith('vprog_')) {
                    template.programId = { _id: template.programId, name: 'Virtual Program' };
                } else {
                    const isValidId = mongoose.Types.ObjectId.isValid(template.programId);
                    const prog = isValidId ? await EduProgram.findById(template.programId) : null;
                    template.programId = prog ? { _id: template.programId, name: prog.name } : { _id: template.programId, name: 'Unknown Program' };
                }
            }

            return ResponseHandler.success(res, 'Template retrieved successfully', template);
        } catch (error) {
            logger.error('Get mail template by id error', { error: error.message });
            return ResponseHandler.serverError(res, 'Failed to retrieve template', error);
        }
    }

    static async updateTemplate(req, res) {
        try {
            const { name, description, templateType, country, universityId, programId, customProgramName, subject, content, status } = req.body;

            const template = await MailTemplate.findById(req.params.id);
            if (!template || template.isDeleted) return ResponseHandler.notFound(res, 'Template not found');

            if (name && name !== template.name) {
                const existing = await MailTemplate.findOne({
                    _id: { $ne: req.params.id },
                    name: { $regex: new RegExp(`^${name.trim()}$`, 'i') },
                    isDeleted: { $ne: true },
                });
                if (existing) return ResponseHandler.badRequest(res, 'Another template with this name already exists.');
            }
            if (!subject?.trim()) {
                return ResponseHandler.badRequest(res, 'Template subject is required.');
            }

            const updatedTemplate = await MailTemplate.findByIdAndUpdate(
                req.params.id,
                { name, description, templateType, country, universityId, programId, customProgramName, subject, content, status },
                { new: true }
            );

            logger.info(`Mail template updated: ${updatedTemplate._id} by user ${req.userId}`);

            // Log audit event
            await AuditService.logUpdate(
                req.user,
                'MailTemplate',
                updatedTemplate._id,
                template.toJSON(), // template is the old version before update
                updatedTemplate.toJSON(),
                req,
                `Email template '${updatedTemplate.name}' updated by ${req.user.name || req.user.email}`
            );

            return ResponseHandler.success(res, 'Template updated successfully', updatedTemplate);
        } catch (error) {
            logger.error('Update mail template error', { error: error.message });
            return ResponseHandler.serverError(res, 'Failed to update template', error);
        }
    }

    static async deleteTemplate(req, res) {
        try {
            const template = await MailTemplate.findById(req.params.id);
            if (!template) return ResponseHandler.notFound(res, 'Template not found');
            if (template.isDeleted) return ResponseHandler.success(res, 'Template deleted successfully');

            const oldTemplate = template.toJSON();
            template.isDeleted = true;
            template.deletedAt = new Date();
            template.deletedById = req.userId;
            template.deletedByRole = req.userRole;
            template.deletedByName = getActorDisplayName(req.user);
            await template.save();

            logger.info(`Mail template deleted: ${req.params.id} by user ${req.userId}`);

            // Log audit event
            await AuditService.logDelete(
                req.user,
                'MailTemplate',
                template._id,
                oldTemplate,
                req,
                `Email template '${template.name}' deleted by ${req.user.name || req.user.email}`
            );

            return ResponseHandler.success(res, 'Template deleted successfully');
        } catch (error) {
            logger.error('Delete mail template error', { error: error.message });
            return ResponseHandler.serverError(res, 'Failed to delete template', error);
        }
    }

    static async restoreTemplate(req, res) {
        try {
            const template = await MailTemplate.findOne({ _id: req.params.id, isDeleted: true });
            if (!template) return ResponseHandler.notFound(res, 'Template not found in trash');

            const oldTemplate = template.toJSON();
            template.isDeleted = false;
            template.deletedAt = null;
            template.deletedById = null;
            template.deletedByRole = null;
            template.deletedByName = null;
            await template.save();

            await AuditService.logUpdate(
                req.user,
                'MailTemplate',
                template._id,
                oldTemplate,
                template.toJSON(),
                req,
                `Email template '${template.name}' restored from trash by ${req.user.name || req.user.email}`
            );

            return ResponseHandler.success(res, 'Template restored successfully', template);
        } catch (error) {
            logger.error('Restore mail template error', { error: error.message });
            return ResponseHandler.serverError(res, 'Failed to restore template', error);
        }
    }

    static async permanentlyDeleteTemplate(req, res) {
        try {
            const template = await MailTemplate.findOne({ _id: req.params.id, isDeleted: true });
            if (!template) return ResponseHandler.notFound(res, 'Template not found in trash');

            const oldTemplate = template.toJSON();
            await MailTemplate.deleteOne({ _id: template._id });

            await AuditService.logDelete(
                req.user,
                'MailTemplate',
                template._id,
                oldTemplate,
                req,
                `Email template '${template.name}' permanently deleted from trash by ${req.user.name || req.user.email}`
            );

            return ResponseHandler.success(res, 'Template permanently deleted successfully');
        } catch (error) {
            logger.error('Permanent delete mail template error', { error: error.message });
            return ResponseHandler.serverError(res, 'Failed to permanently delete template', error);
        }
    }
}

module.exports = MailTemplateController;
