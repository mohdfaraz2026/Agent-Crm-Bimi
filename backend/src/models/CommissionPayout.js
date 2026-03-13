const mongoose = require('mongoose');

/**
 * CommissionPayout — tracks commission payments made to agents
 * after a student's application reaches paymentStatus = "paid".
 *
 * Key design decisions:
 *   - applicationId is UNIQUE → prevents duplicate payouts (race condition safe)
 *   - All agent/student/program data is snapshotted at payment time (immutable invoice data)
 *   - commissionPercent parsed from programSnapshot.commission at pay-time
 *   - commissionAmount = (tuitionFee * commissionPercent) / 100 (0 if fee unavailable)
 */

const commissionPayoutSchema = new mongoose.Schema(
    {
        // Core reference — unique enforces one payout per application
        applicationId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'Application',
            required: true,
            unique: true,
        },

        // Agent reference
        agentId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'Agent',
            required: true,
        },

        // Commission calculation
        commissionPercent: {
            type: Number,
            required: true,
            default: 0,
            min: 0,
        },
        commissionAmount: {
            type: Number,
            required: true,
            default: 0,
            min: 0,
        },
        currency: {
            type: String,
            default: 'USD',
        },

        // Status (only ever "paid" — records are created only when payment is processed)
        status: {
            type: String,
            enum: ['paid'],
            default: 'paid',
        },

        // Payment metadata
        paidDate: {
            type: Date,
            required: true,
            default: Date.now,
        },
        invoiceNumber: {
            type: String,
            required: true,
            unique: true,
        },
        paidBy: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'User',
        },

        // Immutable snapshot: program details at time of payment
        programSnapshot: {
            universityName: String,
            programName: String,
            level: String,
            category: String,
            subCategory: String, // Specialization in some contexts
            studyMode: String,
            duration: String,
            tuitionFee: Number,
            totalFee: Number,
            totalTuitionFee: Number,
            intakePeriod: String,
            applicationDeadline: String,
            commissionRaw: String, // original string e.g. "15%"
        },

        // Immutable snapshot: agent details at time of payment
        agentSnapshot: {
            name: String,
            email: String,
            phone: String,
        },

        // Immutable snapshot: student details at time of payment
        studentSnapshot: {
            uniqueId: String,
            name: String,
            email: String,
            phone: String,
            nationality: String,
            passportNumber: String,
        },
        // Optional Invoice Upload Proof
        invoiceProof: {
            type: String,
            default: null,
        },
    },
    {
        timestamps: true,
    }
);

// Performance indexes (improvement #10)
commissionPayoutSchema.index({ agentId: 1, createdAt: -1 });
commissionPayoutSchema.index({ status: 1 });
commissionPayoutSchema.index({ paidDate: -1 });
// applicationId unique index is declared above (unique: true) — covers improvement #6

module.exports = mongoose.model('CommissionPayout', commissionPayoutSchema);
