const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

const agentSchema = new mongoose.Schema({
  // Authentication
  email: {
    type: String,
    required: true,
    unique: true,
    lowercase: true,
    trim: true
  },
  email2: {
    type: String,
    lowercase: true,
    trim: true
  },
  email3: {
    type: String,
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
  firstName: {
    type: String,
    trim: true
  },
  lastName: {
    type: String,
    trim: true
  },
  phone: {
    type: String
  },
  countryCode: {
    type: String,
    trim: true
  },
  alternatePhone: String,
  alternatePhone2: String,
  alternateCountryCode: {
    type: String,
    trim: true
  },
  alternateCountryCode2: {
    type: String,
    trim: true
  },
  designation: String,
  experience: String,
  qualification: String,

  // Company Information
  companyName: {
    type: String
  },
  companyType: {
    type: String
  },
  registrationNumber: String,
  establishedYear: {
    type: Number
  },
  website: String,
  address: String,
  city: String,
  state: String,
  pincode: String,
  country: {
    type: String,
    default: 'India'
  },
  latitude: {
    type: Number,
    min: -90,
    max: 90
  },
  longitude: {
    type: Number,
    min: -180,
    max: 180
  },

  // Specialization & Services
  specialization: [{
    type: String
  }],
  servicesOffered: [{
    type: String
  }],

  // Business Metrics
  currentStudents: String,
  teamSize: String,
  annualRevenue: String,

  // Partnership Details
  partnershipType: String,
  expectedStudents: String,
  marketingBudget: String,
  whyPartner: String,
  references: String,
  additionalInfo: String,
  source: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'AgentSource'
  },

  // Consent & Terms
  termsAccepted: {
    type: Boolean,
    default: false
  },
  dataConsent: {
    type: Boolean,
    default: false
  },
  termsAcceptedAt: Date,
  dataConsentAt: Date,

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

  // Tracking Fields
  ipAddress: String,
  browser: String,
  os: String,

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

  // Application Tracking
  trackingToken: {
    type: String,
    unique: true,
    sparse: true
  },
  trackingTokenExpires: Date,



  // Access Control for external API data
  accessibleCountries: [{
    type: String,
    trim: true
  }],
  accessibleUniversities: [{
    type: String,
    trim: true
  }],

  // Stats (denormalized)
  stats: {
    totalStudents: { type: Number, default: 0 },
    totalApplications: { type: Number, default: 0 },
    totalCommissions: { type: Number, default: 0 },
    lifetimeEarnings: { type: Number, default: 0 }
  },

  // Soft-delete / Trash metadata
  isDeleted: {
    type: Boolean,
    default: false,
    index: true
  },
  deletedAt: {
    type: Date,
    default: null,
    index: true
  },
  deletedById: {
    type: mongoose.Schema.Types.ObjectId,
    default: null
  },
  deletedByRole: {
    type: String,
    default: null
  },
  deletedByName: {
    type: String,
    default: null
  }
}, {
  timestamps: true,
  toJSON: { flattenMaps: true, virtuals: true, getters: true },
  toObject: { flattenMaps: true, virtuals: true, getters: true }
});

// Indexes (email is already indexed via unique: true)
agentSchema.index({ approvalStatus: 1, status: 1 });
agentSchema.index({ country: 1, city: 1 });

// Hash password before saving
agentSchema.pre('save', async function () {
  // Handle password
  if (!this.isModified('password')) return;

  try {
    const salt = await bcrypt.genSalt(10);
    this.password = await bcrypt.hash(this.password, salt);

    // Set consent timestamps
    if (this.isModified('termsAccepted') && this.termsAccepted && !this.termsAcceptedAt) {
      this.termsAcceptedAt = new Date();
    }
    if (this.isModified('dataConsent') && this.dataConsent && !this.dataConsentAt) {
      this.dataConsentAt = new Date();
    }
  } catch (error) {
    throw error;
  }
});

// Compare password method
agentSchema.methods.comparePassword = async function (candidatePassword) {
  return await bcrypt.compare(candidatePassword, this.password);
};



// Hide password in JSON responses
agentSchema.methods.toJSON = function () {
  const obj = this.toObject({ flattenMaps: true });
  delete obj.password;
  return obj;
};

// Virtual for full name
agentSchema.virtual('fullName').get(function () {
  return `${this.firstName || ''} ${this.lastName || ''}`.trim();
});

// Ensure virtuals are included in toJSON
agentSchema.set('toJSON', { virtuals: true });
agentSchema.set('toObject', { virtuals: true });

module.exports = mongoose.model('Agent', agentSchema);
