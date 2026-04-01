const mongoose = require('mongoose');

const mailTemplateSchema = new mongoose.Schema(
    {
        name: {
            type: String,
            required: [true, 'Template name is required'],
            trim: true,
        },
        description: {
            type: String,
            trim: true,
        },
        // 'program' = Program Template (API-based cascading), 'custom' = Custom Template (manual)
        templateType: {
            type: String,
            enum: ['program', 'custom'],
            default: 'program',
        },
        // --- Program Template Fields ---
        country: {
            type: String,
        },
        universityId: {
            type: String,
        },
        programId: {
            type: String,
        },
        // --- Custom Template Fields ---
        customProgramName: {
            type: String,
            trim: true,
        },
        // --- Shared ---
        subject: {
            type: String,
            required: [true, 'Template subject is required'],
            trim: true,
        },
        content: {
            type: String,
            required: [true, 'Template content is required'],
        },
        createdBy: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'User',
            required: true,
        },
        status: {
            type: String,
            enum: ['active', 'inactive'],
            default: 'active',
        },
        isDeleted: {
            type: Boolean,
            default: false,
            index: true,
        },
        deletedAt: {
            type: Date,
            default: null,
            index: true,
        },
        deletedById: {
            type: mongoose.Schema.Types.ObjectId,
            default: null,
        },
        deletedByRole: {
            type: String,
            default: null,
        },
        deletedByName: {
            type: String,
            default: null,
        },
    },
    {
        timestamps: true,
    }
);

mailTemplateSchema.index({ country: 1, universityId: 1, programId: 1 });
mailTemplateSchema.index({ templateType: 1, createdBy: 1 });
mailTemplateSchema.index({ isDeleted: 1, createdAt: -1 });

const MailTemplate = mongoose.model('MailTemplate', mailTemplateSchema);

module.exports = MailTemplate;
