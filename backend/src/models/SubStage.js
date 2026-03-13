const mongoose = require('mongoose');

const subStageSchema = new mongoose.Schema({
    name: {
        type: String,
        required: [true, 'Sub-Stage name is required'],
        trim: true
    },
    order: {
        type: Number,
        default: 0
    },
    stageId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Stage',
        required: [true, 'Parent Stage is required']
    },
    departmentId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'ApplicationDepartment',
        required: false
    }
}, {
    timestamps: true
});

// Ensure unique sub-stage name within the same stage
subStageSchema.index({ name: 1, stageId: 1 }, { unique: true });

module.exports = mongoose.model('SubStage', subStageSchema);
