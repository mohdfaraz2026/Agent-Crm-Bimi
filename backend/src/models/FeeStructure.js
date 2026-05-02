const mongoose = require('mongoose');

const feeStructureSchema = new mongoose.Schema({
  university_id: {
    type: String,
    required: true,
    index: true,
  },
  university_name: {
    type: String,
    required: true,
    trim: true,
  },
  university_country: {
    type: String,
    required: true,
    trim: true,
  },
  type: {
    type: String,
    enum: ['b2b', 'b2c'],
    required: true,
  },
  version: {
    type: String,
    required: true,
    trim: true,
  },
  file_url: {
    type: String,
    required: true,
  },
  file_name: String,
  file_size: Number,
  is_current: {
    type: Boolean,
    default: true,
  },
}, { timestamps: true });

module.exports = mongoose.model('FeeStructure', feeStructureSchema);