const mongoose = require('mongoose');

const authorizationLetterSchema = new mongoose.Schema({
    agentId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Agent',
        required: true
    },
    agentName: {
        type: String,
        required: true
    },
    companyName: String,
    location: String,
    contact: String,
    email: String,
    templateId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'DocumentTemplate',
        required: true
    },
    templateName: String,
    documentUrl: {
        type: String,
        required: true
    },
    refNoLabel: String,
    refNoValue: String,
    date: {
        type: Date,
        required: true
    },
    mailStatus: {
        type: String,
        enum: ['sent', 'pending', 'failed', 'n/a'],
        default: 'pending'
    },
    status: {
        type: String,
        enum: ['issued', 'revoked'],
        default: 'issued'
    },
    issuedBy: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User'
    }
}, {
    timestamps: true
});

// Indexing for faster lookups
authorizationLetterSchema.index({ agentId: 1 });
authorizationLetterSchema.index({ date: -1 });

const AuthorizationLetter = mongoose.model('AuthorizationLetter', authorizationLetterSchema);

module.exports = AuthorizationLetter;
