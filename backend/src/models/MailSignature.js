const mongoose = require('mongoose');

const mailSignatureSchema = new mongoose.Schema(
    {
        name: {
            type: String,
            required: [true, 'Signature name is required'],
            trim: true,
        },
        signatureContent: {
            type: String,
            required: [true, 'Signature content is required'],
        },
        isActive: {
            type: Boolean,
            default: true,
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

mailSignatureSchema.index({ isDeleted: 1, createdAt: -1 });

const MailSignature = mongoose.model('MailSignature', mailSignatureSchema);

module.exports = MailSignature;
