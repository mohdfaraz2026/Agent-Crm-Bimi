const mongoose = require('mongoose');

const admissionLetterSchema = new mongoose.Schema({
    studentId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Student',
        required: true
    },
    applicationId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Application',
        required: false
    },
    studentName: {
        type: String,
        required: true
    },
    passportNo: String,
    dob: Date,
    hexNo: {
        type: String,
        required: true
    },
    refNoLabel: {
        type: String,
        trim: true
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
    date: {
        type: Date,
        required: true
    },
    mailStatus: {
        type: String,
        enum: ['sent', 'pending', 'failed', 'n/a'],
        default: 'n/a'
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

admissionLetterSchema.index({ studentId: 1 });
admissionLetterSchema.index({ date: -1 });
admissionLetterSchema.index({ hexNo: 1 });

const AdmissionLetter = mongoose.model('AdmissionLetter', admissionLetterSchema);

module.exports = AdmissionLetter;
