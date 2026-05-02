const mongoose = require('mongoose');

const feeUniversitySchema = new mongoose.Schema({
    university_id: {
        type: String,
        required: true,
        unique: true
    },
    name: {
        type: String,
        required: true
    },
    country: {
        type: String,
        required: true
    },
    added_by: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User'
    },
    assigned_counsellors: [{
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Counsellor'
    }],
    assigned_agents: [{
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Agent'
    }]
}, { timestamps: true });

module.exports = mongoose.model('FeeUniversity', feeUniversitySchema);
