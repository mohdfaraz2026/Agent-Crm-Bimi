const mongoose = require('mongoose');

const universityProgramSchema = new mongoose.Schema({
    brochure_type_id: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'BrochureType',
        required: false
    },
    name: {
        type: String,
        required: true,
        trim: true
    },
    country: {
        type: String,
        required: true,
        trim: true
    },
    // New fields for Search-and-Apply API integration
    source: {
        type: String,
        enum: ['custom', 'api'],
        default: 'custom'
    },
    externalId: {
        type: String,
        sparse: true
    }
}, {
    timestamps: true
});

// Index for filtering and uniqueness
universityProgramSchema.index({ country: 1, name: 1 }, { unique: true });
universityProgramSchema.index({ brochure_type_id: 1, country: 1 });
universityProgramSchema.index({ externalId: 1 }, { unique: true, sparse: true });

module.exports = mongoose.model('UniversityProgram', universityProgramSchema);
