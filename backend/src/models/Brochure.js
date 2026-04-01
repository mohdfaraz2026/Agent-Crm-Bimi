const mongoose = require('mongoose');

const brochureSchema = new mongoose.Schema({
    university_program_id: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'UniversityProgram',
        required: true
    },
    brochure_category_id: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'BrochureCategory',
        required: false
    },
    title: {
        type: String,
        trim: true
    },
    name: {
        type: String,
        required: true,
        trim: true
    },
    fileUrl: {
        type: String,
        required: false
    },
    url: {
        type: String,
        trim: true
    },
    document_type: {
        type: String,
        default: 'general'
    },
    date: {
        type: Date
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

brochureSchema.index({ isDeleted: 1, createdAt: -1 });

module.exports = mongoose.model('Brochure', brochureSchema);
