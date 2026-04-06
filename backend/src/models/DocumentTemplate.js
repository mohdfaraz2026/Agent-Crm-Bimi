const mongoose = require('mongoose');

const documentTemplateSchema = new mongoose.Schema({
    templateName: {
        type: String,
        required: [true, 'Template name is required'],
        trim: true,
        unique: true
    },
    headerLeft: {
        type: String,
        trim: true
    },
    headerRight: {
        type: String,
        trim: true
    },
    body: {
        type: String,
        required: [true, 'Template body is required']
    },
    refNoLabel: {
        type: String,
        trim: true,
        default: 'Ref. No.'
    },
    baseRefNo: {
        type: String,
        trim: true,
        default: 'BIMI19-TS-101'
    },
    footerLeft: {
        type: String,
        trim: true
    },
    footerRight: {
        type: String,
        trim: true
    },
    signature: {
        type: String, // Store URL/path to signature image
        trim: true
    },
    logo: {
        type: String,
        trim: true
    },
    stamp: {
        type: String,
        trim: true
    },
    fontColor: {
        type: String,
        trim: true,
        default: '#1a3a6e'
    },
    layout: {
        type: Object, // Stores per-element CSS layout settings
        default: {}
    },
    isActive: {
        type: Boolean,
        default: true
    }
}, {
    timestamps: true
});

const DocumentTemplate = mongoose.model('DocumentTemplate', documentTemplateSchema);

module.exports = DocumentTemplate;
