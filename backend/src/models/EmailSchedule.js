const mongoose = require('mongoose');
require('./Agent'); // Ensure Agent model is registered for population

const emailScheduleSchema = new mongoose.Schema({
    type: {
        type: String,
        enum: ['chunk', 'single'],
        required: true
    },
    agents: [{
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Agent'
    }],
    customRecipients: [{
        type: String,
        trim: true,
        lowercase: true
    }],
    filterUsed: {
        type: mongoose.Schema.Types.Mixed,
        default: {}
    },
    includeBrochure: {
        type: Boolean,
        default: false
    },
    includeLeaflet: {
        type: Boolean,
        default: false
    },
    includeCommission: {
        type: Boolean,
        default: false
    },
    brochures: [{
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Brochure'
    }],
    commissions: [{
        type: mongoose.Schema.Types.ObjectId,
        ref: 'CommissionDocument'
    }],
    leaflets: [{
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Leaflet'
    }],
    mailSignature: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'MailSignature'
    },
    emailSubject: {
        type: String,
        required: true
    },
    emailBody: {
        type: String,
        required: true
    },
    scheduledTime: {
        type: Date,
        required: true
    },
    repeatDays: {
        type: Number,
        default: 0 // 0 means no repeat
    },
    emailInterval: {
        type: Number,
        default: 0 // delay in seconds between individual emails
    },
    status: {
        type: String,
        enum: ['pending', 'processing', 'sent', 'failed', 'paused'],
        default: 'pending'
    },
        results: [{
        agentId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'Agent'
        },
        email: String, // Store email for custom recipients tracking
        status: {
            type: String,
            enum: ['pass', 'fail', 'skip'],
            default: 'pass'
        },
        trackingId: {
            type: String,
            index: true
        },
        isOpened: {
            type: Boolean,
            default: false
        },
        openedAt: Date,
        error: String
    }],
    errorLog: String,
    processedAt: Date,
    groupId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'EmailSchedule'
    },
    customAttachments: [{
        fileName: String,
        path: String,
        originalName: String
    }]
}, {
    timestamps: true
});

// Indexes for scheduler efficiency
emailScheduleSchema.index({ scheduledTime: 1, status: 1 });
emailScheduleSchema.index({ groupId: 1 });

module.exports = mongoose.model('EmailSchedule', emailScheduleSchema);
