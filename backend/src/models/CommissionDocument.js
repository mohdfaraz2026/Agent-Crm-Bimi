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
    }
}, {
    timestamps: true
});

module.exports = mongoose.model('CommissionDocument', commissionDocumentSchema);
