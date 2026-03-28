const mongoose = require('mongoose');

/**
 * CRequestStage — Admin-defined stages/statuses for the request system.
 * These are shown as selectable stage options when counsellors reply to agent requests.
 * Admins can create, reorder, and delete stages.
 */
const crequestStageSchema = new mongoose.Schema({
  label: {
    type: String,
    required: true,
    trim: true,
    maxlength: 80
  },
  // Used as the actual status value stored in the request
  value: {
    type: String,
    required: true,
    trim: true,
    unique: true,
    lowercase: true
  },
  color: {
    type: String,
    default: '#6366f1'   // Any hex color for the badge
  },
  description: {
    type: String,
    trim: true,
    maxlength: 200,
    default: ''
  },
  // Is this a terminal/closed stage (prevents further replies)?
  isTerminal: {
    type: Boolean,
    default: false
  },
  // Order in which stages appear in the UI
  order: {
    type: Number,
    default: 0
  },
  isActive: {
    type: Boolean,
    default: true
  },
  createdBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User'
  }
}, {
  timestamps: true
});

crequestStageSchema.index({ order: 1, isActive: 1 });

module.exports = mongoose.model('CRequestStage', crequestStageSchema);
