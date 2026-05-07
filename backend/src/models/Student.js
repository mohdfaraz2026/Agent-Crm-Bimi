const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

// Sub-schema for student documents is no longer used for consistency with Agent module
// We now use a Map for flexible document storage

const studentSchema = new mongoose.Schema({
  // Authentication
  email: {
    type: String,
    required: false,
    lowercase: true,
    trim: true
    // unique constraint removed - handled by compound index with isCompleted
  },
  password: {
    type: String,
    required: false // Not required for drafts or until password is set
  },
  isPasswordSet: {
    type: Boolean,
    default: false
  },
  uniqueId: {
    type: String,
    unique: true,
    sparse: true,
    trim: true
  },

  // Password Setup (First-time)
  passwordSetupToken: String,
  passwordSetupExpires: Date,

  // Password Reset (OTP-based)
  passwordResetOTP: String,
  passwordResetOTPExpires: Date,
  passwordResetToken: String,
  passwordResetExpires: Date,

  // Email Verification
  isEmailVerified: {
    type: Boolean,
    default: false
  },
  emailVerifiedAt: Date,

  // Personal details
  firstName: {
    type: String,
    required: true,
    trim: true
  },
  lastName: {
    type: String,
    required: false,
    trim: true
  },
  phone: String,
  countryCode: String, // Phone country code
  fatherName: String,
  motherName: String,
  dateOfBirth: Date,
  firstLanguage: String,
  gender: {
    type: String,
    enum: ['Male', 'Female', 'Other']
  },
  nationality: String,
  passportNumber: String,
  passportExpiry: Date,
  maritalStatus: {
    type: String,
    enum: ['Single', 'Married', 'Divorced'],
    default: 'Single'
  },

  // Address
  address: String,
  city: String,
  state: String,
  country: String,
  postalCode: String,
  homeContactNumber: String,

  // Academic & Education
  academicLevel: String,
  educationCountry: String,
  highestLevel: String,
  gradingScheme: String,
  gradeAverage: String,

  // Nested Schools Attended
  schoolsAttended: [{
    country: String,
    institutionName: String,
    educationLevel: String,
    primaryLanguage: String,
    fromMonthYear: String,
    toMonthYear: String,
    degreeName: String,
    graduated: Boolean,
    graduationDate: Date,
    certificateAvailable: Boolean,
    address: String,
    city: String,
    province: String,
    zipCode: String
  }],

  // Test Scores (English Proficiency)
  examType: String,
  examDate: Date,
  listeningScore: String,
  readingScore: String,
  writingScore: String,
  speakingScore: String,
  overallScore: String,

  // Additional Qualifications (Detailed)
  additionalQualifications: {
    gre: {
      hasExam: { type: Boolean, default: false },
      examDate: Date,
      verbalScore: String,
      verbalRank: String,
      quantScore: String,
      quantRank: String,
      writingScore: String,
      writingRank: String
    },
    gmat: {
      hasExam: { type: Boolean, default: false },
      examDate: Date,
      verbalScore: String,
      verbalRank: String,
      quantScore: String,
      quantRank: String,
      writingScore: String,
      writingRank: String,
      irScore: String,
      irRank: String,
      totalScore: String,
      totalRank: String
    },
    sat: {
      hasExam: { type: Boolean, default: false },
      examDate: Date,
      reasoningPoint: String,
      subjectTestPoint: String
    }
  },

  // Background
  visaRefusal: String,
  visa_refusal: String, // Alias for frontend compatibility
  studyPermit: String,
  backgroundDetails: String,
  background_details: String, // Alias for frontend compatibility
  
  // NEET Details
  neet_year: String,
  neet_marks: String,
  neet_rank: String,
  neetYear: String,
  neetMarks: String,
  neetRank: String,

  // Transfer Student Details
  transfer_program: String,
  transfer_year: String,
  transfer_grade: String,
  transfer_country: String,
  transferProgram: String,
  transferYearSemester: String,
  transferGrade: String,
  transferCountry: String,

  // Academic Qualifications (10th/12th details)
  qualifications: [mongoose.Schema.Types.Mixed],

  // Agent reference
  agentId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Agent'
  },
  counsellorId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Counsellor'
  },

  // Referral tracking - who referred this student
  referredBy: {
    type: String, // Can be user ID, agent ID, or admin ID
    default: null
  },

  // Record Creation Tracking
  addedBy: {
    type: mongoose.Schema.Types.ObjectId,
    refPath: 'addedByModel'
  },
  addedByRole: {
    type: String,
    enum: ['SUPER_ADMIN', 'ADMIN', 'AGENT', 'AGENT_STAFF', 'COUNSELLOR']
  },
  addedByModel: {
    type: String,
    enum: ['User', 'Agent', 'AgentStaff', 'Counsellor']
  },

  // Draft/Resume tracking
  tempStudentId: {
    type: String,
    unique: true,
    sparse: true // Allows null values without uniqueness constraint
  },
  currentStep: {
    type: Number,
    default: 1,
    min: 1,
    max: 5
  },
  isCompleted: {
    type: Boolean,
    default: false,
    index: true
  },
  isDraft: {
    type: Boolean,
    default: true,
    index: true
  },
  lastSavedStep: {
    type: Number,
    default: 0,
    min: 0,
    max: 5
  },

  // Document Storage (Same Map pattern as Agent)
  documents: {
    type: Map,
    of: mongoose.Schema.Types.Mixed,
    default: {}
  },

  // Status
  status: {
    type: String,
    enum: ['active', 'inactive'],
    default: 'active'
  },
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
  },
  lastLogin: Date,
  
  // Student-specific Payment Overrides (Shared across applications)
  paymentOverrides: {
    eVisa: { type: Number, default: 0 },
    visaExtension: { type: Number, default: 0 },
    otc: { type: Number, default: 0 },
    commission: { type: Number, default: 0 }
  },
  customFees: [{
    label: { type: String, required: true },
    amount: { type: Number, required: true, default: 0 },
    scope: { type: String, default: 'all' }
  }],
  agentPayouts: [{
    amount: { type: Number, required: true, min: 0 },
    date: { type: String, default: '' },
    mode: { type: String, default: 'bank_transfer' },
    note: { type: String, default: '' },
    receiptName: { type: String, default: '' },
    receiptUrl: { type: String, default: '' }
  }],
  feePayments: [{
    feeType: { type: String, required: true },
    semester: { type: String, default: '' },
    frequency: { type: String, default: 'Semester' },
    amount: { type: Number, required: true, min: 0 },
    date: { type: String, default: '' },
    mode: { type: String, default: 'bank_transfer' },
    note: { type: String, default: '' },
    receiptName: { type: String, default: '' },
    receiptUrl: { type: String, default: '' },
    applicationId: { type: String, default: '' }
  }]
}, {
  timestamps: true,
  toJSON: { flattenMaps: true, getters: true, virtuals: true },
  toObject: { flattenMaps: true, getters: true, virtuals: true }
});

// Ensure empty emails are completely unset so they are ignored by the index
studentSchema.pre('validate', function() {
  if (this.email === '') {
    this.email = undefined;
  }
});

studentSchema.pre('save', function() {
  if (this.email === '') {
    this.email = undefined;
  }
});

studentSchema.pre('findOneAndUpdate', function() {
  const update = this.getUpdate();
  if (update) {
    if (update.email === '') {
      delete update.email;
      if (!update.$unset) update.$unset = {};
      update.$unset.email = '';
    }
    if (update.$set && update.$set.email === '') {
      delete update.$set.email;
      if (!update.$unset) update.$unset = {};
      update.$unset.email = '';
    }
  }
});

// Compound index for email uniqueness (only for completed students AND only if email exists)
studentSchema.index(
  { email: 1, isCompleted: 1 }, 
  { 
    unique: true, 
    name: "idx_student_email_completed_v2",
    partialFilterExpression: { email: { $type: "string" } } 
  }
);

// Other indexes
studentSchema.index({ agentId: 1, status: 1 });
studentSchema.index({ isDeleted: 1, createdAt: -1 });
studentSchema.index({ passportNumber: 1 });
studentSchema.index({ isDraft: 1, createdAt: 1 }); // For cleanup jobs
// studentSchema.index({ tempStudentId: 1 }, { unique: true, sparse: true }); // Removed duplicate index

// Hash password before saving
studentSchema.pre('save', async function () {
  if (!this.isModified('password')) return;

  try {
    const salt = await bcrypt.genSalt(10);
    this.password = await bcrypt.hash(this.password, salt);
  } catch (error) {
    throw error;
  }
});

// Compare password method
studentSchema.methods.comparePassword = async function (candidatePassword) {
  return await bcrypt.compare(candidatePassword, this.password);
};

// Hide password in JSON responses
studentSchema.methods.toJSON = function () {
  const obj = this.toObject({ flattenMaps: true });
  delete obj.password;
  return obj;
};

module.exports = mongoose.model('Student', studentSchema);
