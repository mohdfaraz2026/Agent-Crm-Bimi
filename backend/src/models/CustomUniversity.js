const mongoose = require('mongoose');

const customUniversitySchema = new mongoose.Schema({
    university_name: { type: String, required: true, trim: true },
    country: { type: String, required: true, trim: true },
    city: { type: String, trim: true },
    state: { type: String, trim: true },
    institute_type: { type: String, trim: true },
    university_email: { type: String, trim: true },
    university_email_cc: { type: String, trim: true },
    logo: { type: String, trim: true },
    isDeleted: { type: Boolean, default: false, index: true },
    deletedAt: { type: Date, default: null, index: true },
    deletedById: { type: mongoose.Schema.Types.ObjectId, default: null },
    deletedByRole: { type: String, default: null },
    deletedByName: { type: String, default: null },
}, { timestamps: true });

customUniversitySchema.index(
    { university_name: 1, country: 1, isDeleted: 1 },
    { unique: true }
);
customUniversitySchema.index({ isDeleted: 1, createdAt: -1 });

module.exports = mongoose.model('CustomUniversity', customUniversitySchema);
