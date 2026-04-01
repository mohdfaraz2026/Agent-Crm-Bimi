const mongoose = require('mongoose');

const customProgramSchema = new mongoose.Schema({
    course_name: { type: String, required: true, trim: true },

    // Remote or Local University
    university_id: { type: String, required: true },
    university_type: { type: String, enum: ['custom', 'external'], default: 'custom' },

    // Remote or Local Category
    course_category_id: { type: String },
    category_type: { type: String, enum: ['custom', 'external'], default: 'custom' },

    // Remote or Local Specialization
    specialization_id: { type: String },
    specialization_type: { type: String, enum: ['custom', 'external'], default: 'custom' },

    level: { type: String, trim: true },
    duration: { type: String, trim: true },
    study_mode: { type: String, trim: true },
    intake: { type: String, trim: true },
    application_deadline: { type: String, trim: true },
    tuition_fee: { type: String, trim: true },
    total_tuition_fee: { type: String, trim: true },
    total_fee: { type: String, trim: true },
    commission: { type: String, trim: true },
    status: { type: String, enum: ['active', 'inactive'], default: 'active' },
    isDeleted: { type: Boolean, default: false, index: true },
    deletedAt: { type: Date, default: null, index: true },
    deletedById: { type: mongoose.Schema.Types.ObjectId, default: null },
    deletedByRole: { type: String, default: null },
    deletedByName: { type: String, default: null },
}, { timestamps: true });

customProgramSchema.index({ university_id: 1, course_name: 1 });
customProgramSchema.index({ isDeleted: 1, createdAt: -1 });

module.exports = mongoose.model('CustomProgram', customProgramSchema);
