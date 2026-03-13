const mongoose = require('mongoose');

const brochureCategorySchema = new mongoose.Schema({
    brochure_type_id: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'BrochureType',
        required: false
    },
    name: {
        type: String,
        required: true,
        unique: true,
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

brochureCategorySchema.index({ name: 1 }, { unique: true });

module.exports = mongoose.model('BrochureCategory', brochureCategorySchema);
