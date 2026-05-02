const mongoose = require('mongoose');

const feeDocumentSchema = new mongoose.Schema({
    university_id: {
        type: String,
        required: true
    },
    doc_type: {
        type: String,
        required: true,
        enum: ['hostel_application', 'admission_form', 'brochure', 'invitation_letter', 'other']
    },
    doc_label: {
        type: String,
        required: true
    },
    file_url: {
        type: String,
        required: true
    },
    file_name: {
        type: String
    },
    file_size: {
        type: Number
    },
    visibility: {
        type: String,
        enum: ['all', 'b2b', 'b2c', 'counsellor'],
        default: 'all'
    },
    uploaded_by: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User'
    }
}, { timestamps: true });

module.exports = mongoose.model('FeeDocument', feeDocumentSchema);
