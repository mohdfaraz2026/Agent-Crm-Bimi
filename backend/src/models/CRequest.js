const mongoose = require('mongoose');

/**
 * CRequest — threaded chat-based request between Agent and their Relationship Manager (Counsellor)
 * The counsellor is always the agent's assigned RM, not selected from a list.
 */
const messageSchema = new mongoose.Schema({
  sender: {
    type: String,
    required: true,
    enum: ['agent', 'counsellor', 'admin', 'system']
  },
  type: {
    type: String,
    enum: ['text', 'status_change', 'handler_change'],
    default: 'text'
  },
  statusValue: {
    type: String
  },
  handlerValue: {
    type: String
  },
  senderId: {
    type: mongoose.Schema.Types.ObjectId,
    required: true
  },
  senderName: {
    type: String,
    required: true,
    trim: true
  },
  senderEmail: {
    type: String,
    required: true,
    trim: true,
    lowercase: true
  },
  message: {
    type: String,
    trim: true
  },
  attachments: [{
    url: String,
    originalName: String,
    fileType: String,
    size: Number
  }],
  isRead: {
    type: Boolean,
    default: false
  }
}, {
  timestamps: true,
  _id: true
});

const crequestSchema = new mongoose.Schema({
  // Unique reference used in email subjects
  referenceNumber: {
    type: String,
    unique: true,
    sparse: true,
    trim: true
  },

  // Agent who created the request
  agent: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Agent',
    required: true
  },
  agentName: { type: String, required: true, trim: true },
  agentEmail: { type: String, required: true, trim: true, lowercase: true },
  createdBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User'
  },

  // Counsellor (agent's RM) assigned to handle this
  counsellor: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Counsellor',
    required: true
  },
  counsellorName: { type: String, required: true, trim: true },
  counsellorEmail: { type: String, required: true, trim: true, lowercase: true },

  // Subject of the request
  subject: { type: String, required: true, trim: true, maxlength: 250 },

  // Dynamic status (value-key from CRequestStage or one of the built-in defaults)
  status: {
    type: String,
    default: 'open'
  },

  // Priority
  priority: {
    type: String,
    enum: ['low', 'normal', 'high'],
    default: 'normal'
  },

  // Unread badge tracking
  unreadCountAgent: { type: Number, default: 0 },
  unreadCountCounsellor: { type: Number, default: 0 },

  // Threaded messages (chat history)
  messages: [messageSchema],

  lastRepliedAt: { type: Date, default: null },
  resolvedAt: { type: Date, default: null },
  closedAt: { type: Date, default: null }
}, {
  timestamps: true
});

crequestSchema.index({ agent: 1, status: 1 });
crequestSchema.index({ counsellor: 1, status: 1 });
crequestSchema.index({ referenceNumber: 1 });

// Auto-generate referenceNumber before saving
crequestSchema.pre('save', async function () {
  if (!this.referenceNumber) {
    const count = await mongoose.model('CRequest').countDocuments();
    const pad = String(count + 1).padStart(5, '0');
    this.referenceNumber = `CRQ-${pad}`;
  }
});

module.exports = mongoose.model('CRequest', crequestSchema);
