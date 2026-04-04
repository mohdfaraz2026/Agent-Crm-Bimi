const Agent = require('../models/Agent');
const AgentStaff = require('../models/AgentStaff');
const Counsellor = require('../models/Counsellor');
const User = require('../models/User');
const emailService = require('../services/emailService');

/**
 * Resolves the referrer and sends registration notifications to Admin and potentially Agents.
 */
exports.resolveReferrerAndNotify = async (student) => {
    try {
        if (!student.referredBy) return;

        let referrer = null;
        let parentAgent = null;

        // 1. Try Agent
        referrer = await Agent.findOne({ uniqueId: student.referredBy }).lean();
        
        if (!referrer) {
            // 2. Try Agent Staff
            referrer = await AgentStaff.findOne({ uniqueId: student.referredBy }).lean();
            if (referrer) {
                // If it's a staff member, we also need their parent Agent
                parentAgent = await Agent.findById(referrer.agent_id).lean();
            }
        }

        if (!referrer) {
            // 3. Try Counsellor
            referrer = await Counsellor.findOne({ uniqueId: student.referredBy }).lean();
        }

        if (!referrer) {
            // 4. Try Admin/Superadmin (User model)
            referrer = await User.findOne({ uniqueId: student.referredBy }).lean();
        }

        // Send notification (always to admin, and to agent if referrer was staff)
        // This is handled inside emailService.sendStudentRegistrationNotification
        await emailService.sendStudentRegistrationNotification(student, referrer, parentAgent);
        
    } catch (error) {
        console.error('[RegistrationHelper] Notification Error:', error.message);
    }
};
