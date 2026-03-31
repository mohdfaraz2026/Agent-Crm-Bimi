const mongoose = require('mongoose');

const emailHistorySchema = new mongoose.Schema({
    agentId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Agent',
        required: true
    },
    scheduleId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'EmailSchedule',
        required: true
    },
    sentAt: {
        type: Date,
        default: Date.now
    },
    nextEligibleAt: {
        type: Date,
        required: true
    },
    trackingId: {
        type: String,
        unique: true,
        sparse: true
    },
    isOpened: {
        type: Boolean,
        default: false
    },
    openedAt: {
        type: Date
    }
}, {
    timestamps: true
});

// Indexes for duplicate checking
emailHistorySchema.index({ agentId: 1, nextEligibleAt: -1 });

module.exports = mongoose.model('EmailHistory', emailHistorySchema);
