const mongoose = require('mongoose');

const customCourseSpecializationSchema = new mongoose.Schema({
    specialization_name: { type: String, required: true, trim: true },
    category_id: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'CustomCourseCategory',
        required: true,
    },
    isDeleted: { type: Boolean, default: false, index: true },
    deletedAt: { type: Date, default: null, index: true },
    deletedById: { type: mongoose.Schema.Types.ObjectId, default: null },
    deletedByRole: { type: String, default: null },
    deletedByName: { type: String, default: null },
}, { timestamps: true });

customCourseSpecializationSchema.index(
    { specialization_name: 1, category_id: 1, isDeleted: 1 },
    { unique: true }
);
customCourseSpecializationSchema.index({ isDeleted: 1, createdAt: -1 });

module.exports = mongoose.model('CustomCourseSpecialization', customCourseSpecializationSchema);
