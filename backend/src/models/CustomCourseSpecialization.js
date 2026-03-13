const mongoose = require('mongoose');

const customCourseSpecializationSchema = new mongoose.Schema({
    specialization_name: { type: String, required: true, trim: true },
    category_id: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'CustomCourseCategory',
        required: true,
    },
}, { timestamps: true });

customCourseSpecializationSchema.index({ specialization_name: 1, category_id: 1 }, { unique: true });

module.exports = mongoose.model('CustomCourseSpecialization', customCourseSpecializationSchema);
