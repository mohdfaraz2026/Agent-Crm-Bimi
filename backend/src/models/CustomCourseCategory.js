const mongoose = require('mongoose');

const customCourseCategorySchema = new mongoose.Schema({
    category_name: { type: String, required: true, trim: true, unique: true },
}, { timestamps: true });

module.exports = mongoose.model('CustomCourseCategory', customCourseCategorySchema);
