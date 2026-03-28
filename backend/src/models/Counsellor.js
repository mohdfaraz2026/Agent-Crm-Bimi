const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

const counsellorSchema = new mongoose.Schema({
  // Authentication
  email: {
    type: String,
    required: true,
    unique: true,
    lowercase: true,
    trim: true
  },
  password: {
    type: String,
    required: true
  },
  uniqueId: {
    type: String,
    unique: true,
    sparse: true,
    trim: true
  },

  // Personal Information
  fullName: {
    type: String,
    required: true,
    trim: true
  },
  firstName: {
    type: String,
    trim: true
  },
  lastName: {
    type: String,
    trim: true
  },
  countryCode: {
    type: String,
    default: '+91'
  },
  phone: {
    type: String,
    required: true
  },
  designation: String,

  // Branch / Organization
  companyName: {
    type: String,
    required: true
  },

  // Document Storage Paths
  documents: {
    type: Map,
    of: mongoose.Schema.Types.Mixed,
    default: {}
  },



  // Status fields
  status: {
    type: String,
    enum: ['active', 'inactive'],
    default: 'inactive'
  },
  approvalStatus: {
    type: String,
    enum: ['pending', 'approved', 'declined'],
    default: 'pending'
  },
  approvalReason: String,
  approvedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User'
  },
  approvedAt: Date,
  declinedAt: Date,
  canLogin: {
    type: Boolean,
    default: true
  },
  lastLogin: Date,

  // Password Management
  isPasswordSet: {
    type: Boolean,
    default: false
  },
  passwordSetupToken: String,
  passwordSetupExpires: Date,
  passwordResetOTP: String,
  passwordResetOTPExpires: Date,
  passwordResetToken: String,
  passwordResetExpires: Date,

  // Assignments
  assignedDepartments: [{
    type: mongoose.Schema.Types.ObjectId,
    ref: 'ApplicationDepartment'
  }],
  assignedAgents: [{
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Agent'
  }],
  assignedCities: [{
    type: String, // format: "Country|State|City"
    trim: true
  }],


  // Stats (denormalized)
  stats: {
    totalStudents: { type: Number, default: 0 },
    totalApplications: { type: Number, default: 0 },
    totalCommissions: { type: Number, default: 0 },
    lifetimeEarnings: { type: Number, default: 0 }
  }
}, {
  timestamps: true,
  toJSON: { flattenMaps: true, virtuals: true, getters: true },
  toObject: { flattenMaps: true, virtuals: true, getters: true }
});

// Indexes (email is already indexed via unique: true)
counsellorSchema.index({ approvalStatus: 1, status: 1 });

// Pre-validate hook to ensure fullName is populated
counsellorSchema.pre('validate', async function () {
  if ((!this.fullName && (this.firstName || this.lastName)) || this.isModified('firstName') || this.isModified('lastName')) {
    this.fullName = `${this.firstName || ''} ${this.lastName || ''}`.trim();
  }
});

// Hash password before saving
counsellorSchema.pre('save', async function () {
  // Handle password
  if (!this.isModified('password')) return;

  try {
    const salt = await bcrypt.genSalt(10);
    this.password = await bcrypt.hash(this.password, salt);

  } catch (error) {
    throw error;
  }
});

// Compare password method
counsellorSchema.methods.comparePassword = async function (candidatePassword) {
  return await bcrypt.compare(candidatePassword, this.password);
};



// Hide password in JSON responses
counsellorSchema.methods.toJSON = function () {
  const obj = this.toObject({ flattenMaps: true });
  delete obj.password;
  return obj;
};

// Virtual for full name
// No additional virtuals needed since fullName is now a persistent field
// Ensure virtuals are included in toJSON
counsellorSchema.set('toJSON', { virtuals: true });
counsellorSchema.set('toObject', { virtuals: true });

module.exports = mongoose.model('Counsellor', counsellorSchema);
