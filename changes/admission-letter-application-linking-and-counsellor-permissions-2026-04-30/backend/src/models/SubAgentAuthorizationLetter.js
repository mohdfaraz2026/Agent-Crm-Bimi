const mongoose = require('mongoose');

const subAgentAuthorizationLetterSchema = new mongoose.Schema({
    subAgentId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'AgentStaff',
        required: true
    },
    subAgentName: {
        type: String,
        required: true
    },
    agentId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Agent',
        required: true
    },
    agentName: {
        type: String,
        required: true
    },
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
subAgentAuthorizationLetterSchema.index({ subAgentId: 1 });
subAgentAuthorizationLetterSchema.index({ agentId: 1 });
subAgentAuthorizationLetterSchema.index({ date: -1 });

const SubAgentAuthorizationLetter = mongoose.model('SubAgentAuthorizationLetter', subAgentAuthorizationLetterSchema);

module.exports = SubAgentAuthorizationLetter;
