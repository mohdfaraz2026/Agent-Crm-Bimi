const mongoose = require('mongoose');

const eduProgramSchema = new mongoose.Schema({
    name: {
        type: String,
        required: true,
        trim: true
    },
    university_program_id: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'UniversityProgram',
        required: true
    },
    description: {
        type: String,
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

eduProgramSchema.index({ university_program_id: 1, name: 1 });
eduProgramSchema.index({ isDeleted: 1, createdAt: -1 });

module.exports = mongoose.model('EduProgram', eduProgramSchema);
