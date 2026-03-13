const mongoose = require('mongoose');

const brochureCountrySchema = new mongoose.Schema({
    name: {
        type: String,
        required: true,
        unique: true,
        trim: true
    },
    isActive: {
        type: Boolean,
        default: true
    }
}, {
    timestamps: true
});

brochureCountrySchema.index({ name: 1 }, { unique: true });

module.exports = mongoose.model('BrochureCountry', brochureCountrySchema);
