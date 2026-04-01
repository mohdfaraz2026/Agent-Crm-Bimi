const mongoose = require('mongoose');

const customCourseCategorySchema = new mongoose.Schema({
    category_name: { type: String, required: true, trim: true },
    isDeleted: { type: Boolean, default: false, index: true },
    deletedAt: { type: Date, default: null, index: true },
    deletedById: { type: mongoose.Schema.Types.ObjectId, default: null },
    deletedByRole: { type: String, default: null },
    deletedByName: { type: String, default: null },
}, { timestamps: true });

customCourseCategorySchema.index({ category_name: 1, isDeleted: 1 }, { unique: true });
customCourseCategorySchema.index({ isDeleted: 1, createdAt: -1 });

module.exports = mongoose.model('CustomCourseCategory', customCourseCategorySchema);
