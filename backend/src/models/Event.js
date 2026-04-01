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
      maxlength: 100000,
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
      default: false,
    },
    includeStudents: {
      type: Boolean,
      default: false,
    },
    // Agent IDs – used when includeAgents is true
    agentIds: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Agent',
      },
    ],
    // Direct student IDs – used when includeStudents is true and includeAgents is false
    // (Admin/Superadmin direct-student targeting)
    studentIds: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Student',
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
    isDeleted: {
      type: Boolean,
      default: false,
      index: true,
    },
    deletedAt: {
      type: Date,
      default: null,
      index: true,
    },
    deletedById: {
      type: mongoose.Schema.Types.ObjectId,
      default: null,
    },
    deletedByRole: {
      type: String,
      default: null,
    },
    deletedByName: {
      type: String,
      default: null,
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

  // agentIds required only when targeting agents
  if (this.includeAgents && (!Array.isArray(this.agentIds) || this.agentIds.length === 0)) {
    throw new Error('At least one agent must be selected when targeting agents');
  }

  // studentIds required only when targeting students directly (no agents)
  if (!this.includeAgents && this.includeStudents && (!Array.isArray(this.studentIds) || this.studentIds.length === 0)) {
    throw new Error('At least one student must be selected when targeting students directly');
  }
});

eventSchema.index({ createdAt: -1 });
eventSchema.index({ agentIds: 1, scheduleDate: 1 });
eventSchema.index({ studentIds: 1, scheduleDate: 1 });
eventSchema.index({ title: 'text', description: 'text' });

module.exports = mongoose.model('Event', eventSchema);
