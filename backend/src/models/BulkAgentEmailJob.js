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
    emailFailedCount: {
      // Agent inserted in DB but email send failed
      type: Number,
      default: 0,
      min: 0,
    },
    pendingCount: {
      type: Number,
      default: 0,
      min: 0,
    },
    skippedCount: {
      // Invalid rows skipped during pre-upload validation
      type: Number,
      default: 0,
      min: 0,
    },
    intervalSeconds: {
      type: Number,
      default: 5,
      min: 1,
    },
    status: {
      type: String,
      enum: ['pending', 'processing', 'completed', 'completed_with_failures', 'failed'],
      default: 'pending',
    },
    // Per-agent recipient tracking
    recipients: [
      {
        email: { type: String, trim: true },
        name: { type: String, trim: true },
        phone: { type: String, trim: true, default: null },
        status: {
          type: String,
          enum: ['pending', 'sent', 'failed', 'email_failed'],
          default: 'pending',
        },
        errorMessage: { type: String, trim: true, default: null },
        processedAt: { type: Date, default: null },
        // Email open tracking
        trackingId: { type: String, default: null },
        isOpened: { type: Boolean, default: false },
        openedAt: { type: Date, default: null },
      },
    ],
    // Rows that were invalid and skipped during parsing
    invalidRows: [
      {
        row: { type: Number },
        email: { type: String, trim: true },
        phone: { type: String, trim: true, default: null },
        reason: { type: String, trim: true },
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
    // Human-readable label for this import batch e.g. "Import #4 - 06 Apr 2025"
    importLabel: {
      type: String,
      default: null,
    },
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
    backupFilePath: {
      type: String,
      default: null,
    },
  },
  { timestamps: true }
);

bulkAgentEmailJobSchema.index({ createdBy: 1, createdAt: -1 });
bulkAgentEmailJobSchema.index({ status: 1, createdAt: -1 });
// Index for fast tracking pixel lookups
bulkAgentEmailJobSchema.index({ 'recipients.trackingId': 1 });

module.exports = mongoose.model('BulkAgentEmailJob', bulkAgentEmailJobSchema);
