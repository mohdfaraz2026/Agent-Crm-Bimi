const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

const agentStaffSchema = new mongoose.Schema({
    agent_id: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Agent',
        required: true,
        index: true
    },
    firstName: {
        type: String,
        required: true,
        trim: true
    },
    lastName: {
        type: String,
        trim: true
    },
    email: {
        type: String,
        required: true,
        unique: true,
        lowercase: true,
        trim: true
    },
    phone: {
        type: String,
        trim: true
    },
    password: {
        type: String, // Optional until accepted
    },
    role: {
        type: String,
        default: 'AGENT_STAFF',
        enum: ['AGENT_STAFF'] // Fixed
    },
    status: {
        type: String,
        enum: ['active', 'inactive'],
        default: 'inactive'
    },
    invitedAt: {
        type: Date,
        default: Date.now
    },
    acceptedAt: Date,
    createdBy: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Agent',
        required: true
    },

    // Invitation Token
    invitationToken: String,
    invitationTokenExpires: Date,

    // Password Reset
    passwordResetToken: String,
    passwordResetExpires: Date,

    deletedAt: {
        type: Date,
        default: null,
        index: true // Useful for filtering out soft-deleted records
    },
    uniqueId: {
        type: String,
        unique: true,
        sparse: true,
        trim: true
    }
}, {
    timestamps: true,
    toJSON: { virtuals: true },
    toObject: { virtuals: true }
});

// Indexes
agentStaffSchema.index({ agent_id: 1, status: 1, deletedAt: 1 });
agentStaffSchema.index({ invitationToken: 1 }, { sparse: true });

// Hash password before saving
agentStaffSchema.pre('save', async function () {
    if (!this.isModified('password') || !this.password) return;

    try {
        const salt = await bcrypt.genSalt(10);
        this.password = await bcrypt.hash(this.password, salt);
    } catch (error) {
        throw error;
    }
});

// Compare password
agentStaffSchema.methods.comparePassword = async function (candidatePassword) {
    if (!this.password) return false;
    return await bcrypt.compare(candidatePassword, this.password);
};

// Hide password in JSON responses
agentStaffSchema.methods.toJSON = function () {
    const obj = this.toObject();
    delete obj.password;
    delete obj.invitationToken;
    delete obj.passwordResetToken;
    return obj;
};

// Virtual for full name
agentStaffSchema.virtual('fullName').get(function () {
    return `${this.firstName || ''} ${this.lastName || ''}`.trim();
});

module.exports = mongoose.model('AgentStaff', agentStaffSchema);
