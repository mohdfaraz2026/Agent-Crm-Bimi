const mongoose = require('mongoose');

const feeMediaSchema = new mongoose.Schema({
    university_id: {
        type: String,
        required: true
    },
    media_type: {
        type: String,
        required: true,
        enum: ['image', 'video']
    },
    title: {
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
    uploaded_by: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User'
    }
}, { timestamps: true });

module.exports = mongoose.model('FeeMedia', feeMediaSchema);
