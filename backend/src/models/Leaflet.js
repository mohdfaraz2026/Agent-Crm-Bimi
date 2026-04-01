const mongoose = require('mongoose');

const leafletSchema = new mongoose.Schema({
    university_program_id: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'UniversityProgram',
        required: true
    },
    leaflet_type_id: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'LeafletType',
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
        required: true
    },
    url: {
        type: String,
        trim: true
    },
    document_type: {
        type: String,
        default: 'general'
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

leafletSchema.index({ isDeleted: 1, createdAt: -1 });

module.exports = mongoose.model('Leaflet', leafletSchema);
