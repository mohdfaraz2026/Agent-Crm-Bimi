const mongoose = require('mongoose');

const commissionDocumentSchema = new mongoose.Schema({
    university_program_id: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'UniversityProgram',
        required: true
    },
    name: {
        type: String,
        required: true,
        trim: true,
        default: 'Commission'
    },
    fileUrl: {
        type: String,
        required: false
    },
    url: {
        type: String,
        trim: true
    },
    status: {
        type: String,
        enum: ['active', 'inactive'],
        default: 'active'
    },
    isDeleted: { type: Boolean, default: false, index: true },
    deletedAt: { type: Date, default: null, index: true },
    deletedById: { type: mongoose.Schema.Types.ObjectId, default: null },
    deletedByRole: { type: String, default: null },
    deletedByName: { type: String, default: null },
}, {
    timestamps: true
});

commissionDocumentSchema.index({ university_program_id: 1, name: 1, isDeleted: 1 });
commissionDocumentSchema.index({ isDeleted: 1, createdAt: -1 });

module.exports = mongoose.model('CommissionDocument', commissionDocumentSchema);
