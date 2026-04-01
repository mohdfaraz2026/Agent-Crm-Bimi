const mongoose = require('mongoose');

const leafletTypeSchema = new mongoose.Schema({
    name: {
        type: String,
        required: true,
        trim: true
    },
    status: {
        type: String,
        enum: ['active', 'inactive'],
        default: 'active'
    },
    isDeleted: { type: Boolean, default: false, index: true },
    deletedAt: { type: Date, default: null, index: true },
    deletedById: { type: mongoose.Schema.Types.ObjectId, default: null },
    deletedByRole: { type: String, default: null },
    deletedByName: { type: String, default: null },
}, {
    timestamps: true
});

leafletTypeSchema.index({ name: 1, isDeleted: 1 }, { unique: true });
leafletTypeSchema.index({ isDeleted: 1, createdAt: -1 });

module.exports = mongoose.model('LeafletType', leafletTypeSchema);
