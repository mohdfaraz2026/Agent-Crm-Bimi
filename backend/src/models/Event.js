const mongoose = require('mongoose');

const eventSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: true,
      trim: true,
      maxlength: 180,
    },
    description: {
      type: String,
      required: true,
      trim: true,
      maxlength: 5000,
    },
    scheduleDate: {
      type: Date,
      required: true,
      index: true,
    },
    imageUrl: {
      type: String,
      trim: true,
      default: '',
    },
    targetUrl: {
      type: String,
      required: true,
      trim: true,
    },
    includeAgents: {
      type: Boolean,
      default: true,
    },
    includeStudents: {
      type: Boolean,
      default: false,
    },
    agentIds: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Agent',
        required: true,
      },
    ],
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    isActive: {
      type: Boolean,
      default: true,
      index: true,
    },
  },
  {
    timestamps: true,
  }
);

eventSchema.pre('validate', function validateEvent() {
  if (!this.includeAgents && !this.includeStudents) {
    throw new Error('At least one audience (agent or student) must be enabled');
  }

  if (!Array.isArray(this.agentIds) || this.agentIds.length === 0) {
    throw new Error('At least one agent must be selected');
  }
});

eventSchema.index({ createdAt: -1 });
eventSchema.index({ agentIds: 1, scheduleDate: 1 });
eventSchema.index({ title: 'text', description: 'text' });

module.exports = mongoose.model('Event', eventSchema);
