const mongoose = require('mongoose');
const User = require('../models/User');
const Agent = require('../models/Agent');
const Counsellor = require('../models/Counsellor');
const { generateSignedToken } = require('../utils/tokenUtils');

/**
 * Middleware to validate referral ID and set secure cookie
 * Validates:
 * 1. Referral ID exists in request
 * 2. Format is valid (Mongo ObjectId or uniqueId like CNS1001/AGT1001)
 * 3. Referrer exists in database
 * 4. Referrer is active
 */
const validateReferral = async (req, res, next) => {
    try {
        const referralId = req.query.ref || req.body.referralId;

        // Check if referral ID exists
        if (!referralId) {
            return res.status(404).json({
                success: false,
                message: 'Referral ID is required to access this page'
            });
        }

        // Determine if referralId is a legacy ObjectId or a new uniqueId pattern
        const isObjectId = mongoose.Types.ObjectId.isValid(referralId);
        const query = isObjectId ? { _id: referralId } : { uniqueId: referralId };

        // Check if referrer exists in database (User -> Agent -> Counsellor -> AgentStaff)
        let referrer = await User.findOne(query);
        let referrerRole = '';
        let referrerName = '';

        if (!referrer) {
            referrer = await Agent.findOne(query);
            if (!referrer) {
                referrer = await Counsellor.findOne(query);
                if (!referrer) {
                    // Check AgentStaff
                    const AgentStaff = require('../models/AgentStaff');
                    referrer = await AgentStaff.findOne(query);

                    if (!referrer) {
                        console.warn(`Referral user/agent/counsellor/staff not found: ${referralId}`);
                        return res.status(404).json({
                            success: false,
                            message: 'Referral link is invalid or expired'
                        });
                    }
                    referrerRole = 'AGENT_STAFF';
                    referrerName = `${referrer.firstName || ''} ${referrer.lastName || ''}`.trim();
                } else {
                    referrerRole = 'COUNSELLOR';
                    referrerName = `${referrer.firstName || ''} ${referrer.lastName || ''}`.trim();
                }
            } else {
                referrerRole = 'AGENT';
                referrerName = `${referrer.firstName || ''} ${referrer.lastName || ''}`.trim();
            }
        } else {
            referrerRole = referrer.role;
            referrerName = referrer.name;
        }

        // Check if user is active
        if (referrer.status !== 'active') {
            console.warn(`Inactive referrer: ${referralId}, status: ${referrer.status}`);
            return res.status(403).json({
                success: false,
                message: 'This referral link is no longer active'
            });
        }

        // Generate signed token
        const cookieSecret = process.env.REFERRAL_COOKIE_SECRET || 'default-secret-change-in-production';
        const token = generateSignedToken({
            referralId: referrer._id.toString(),
            userRole: referrerRole,
            userName: referrerName
        }, cookieSecret);

        // Set HTTP-only cookie
        const cookieExpiry = parseInt(process.env.REFERRAL_COOKIE_EXPIRY_DAYS) || 30;
        res.cookie('student_referral', token, {
            httpOnly: true,
            secure: process.env.NODE_ENV === 'production', // HTTPS only in production
            sameSite: process.env.NODE_ENV === 'production' ? 'none' : 'lax', // 'none' for cross-site (if needed), 'lax' for local
            maxAge: cookieExpiry * 24 * 60 * 60 * 1000, // Convert days to milliseconds
            path: '/'
        });

        // Attach referral info to request for downstream use
        req.referralInfo = {
            id: referrer._id.toString(),
            role: referrerRole,
            name: referrerName
        };

        next();
    } catch (error) {
        console.error('Error in referral validation:', error);
        return res.status(500).json({
            success: false,
            message: 'Failed to validate referral'
        });
    }
};

/**
 * Middleware to verify referral cookie on subsequent requests
 * Used for multi-step form validation
 */
const verifyReferralCookie = (req, res, next) => {
    try {
        const token = req.cookies.student_referral;

        if (!token) {
            return res.status(403).json({
                success: false,
                message: 'Referral session expired. Please use your referral link again.'
            });
        }

        const { verifySignedToken } = require('../utils/tokenUtils');
        const cookieSecret = process.env.REFERRAL_COOKIE_SECRET || 'default-secret-change-in-production';
        const decoded = verifySignedToken(token, cookieSecret);

        if (!decoded) {
            return res.status(403).json({
                success: false,
                message: 'Invalid or tampered referral session'
            });
        }

        // Attach referral info to request
        req.referralInfo = {
            id: decoded.referralId,
            role: decoded.userRole,
            name: decoded.userName
        };

        next();
    } catch (error) {
        console.error('Error verifying referral cookie:', error);
        return res.status(500).json({
            success: false,
            message: 'Failed to verify referral session'
        });
    }
};

module.exports = {
    validateReferral,
    verifyReferralCookie
};
