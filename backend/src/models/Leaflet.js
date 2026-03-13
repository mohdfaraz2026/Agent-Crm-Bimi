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
    }
}, {
    timestamps: true
});

module.exports = mongoose.model('Leaflet', leafletSchema);
