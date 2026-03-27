const mongoose = require('mongoose');

const agentSourceSchema = new mongoose.Schema({
  name: {
    type: String,
    required: [true, 'Agent source name is required'],
    unique: true,
    trim: true,
  },
  order: {
    type: Number,
    default: 0,
  },
}, {
  timestamps: true,
});

module.exports = mongoose.model('AgentSource', agentSourceSchema);
