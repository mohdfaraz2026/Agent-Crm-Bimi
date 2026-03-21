const mongoose = require('mongoose');

const bulkAgentEmailJobSchema = new mongoose.Schema(
  {
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    totalEmails: {
      type: Number,
      required: true,
      default: 0,
      min: 0,
    },
    sentCount: {
      type: Number,
      default: 0,
      min: 0,
    },
    failedCount: {
      type: Number,
      default: 0,
      min: 0,
    },
    pendingCount: {
      type: Number,
      default: 0,
      min: 0,
    },
    intervalMinutes: {
      type: Number,
      default: 2,
      min: 1,
    },
    status: {
      type: String,
      enum: ['processing', 'completed', 'completed_with_failures', 'failed'],
      default: 'processing',
    },
    // Per-agent recipient tracking
    recipients: [
      {
        email: { type: String, trim: true },
        name: { type: String, trim: true },
        status: {
          type: String,
          enum: ['pending', 'sent', 'failed'],
          default: 'pending',
        },
        errorMessage: { type: String, trim: true, default: null },
        processedAt: { type: Date, default: null },
      },
    ],
    // Legacy failures array (kept for backward compat)
    failures: [
      {
        email: { type: String, trim: true },
        error: { type: String, trim: true },
        at: { type: Date, default: Date.now },
      },
    ],
    startedAt: {
      type: Date,
      default: Date.now,
    },
    completedAt: {
      type: Date,
      default: null,
    },
    lastProcessedAt: {
      type: Date,
      default: null,
    },
  },
  { timestamps: true }
);

bulkAgentEmailJobSchema.index({ createdBy: 1, createdAt: -1 });
bulkAgentEmailJobSchema.index({ status: 1, createdAt: -1 });

module.exports = mongoose.model('BulkAgentEmailJob', bulkAgentEmailJobSchema);
