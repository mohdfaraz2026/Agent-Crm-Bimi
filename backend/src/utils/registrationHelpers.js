const { 
    Agent, 
    AgentStaff, 
    Counsellor, 
    User, 
    Notification 
} = require('../models');
const mongoose = require('mongoose');
const emailService = require('../services/emailService');

/**
 * Resolves the referrer and sends registration notifications (Email + UI) to Admin and Recruitment Partners.
 */
exports.resolveReferrerAndNotify = async (student) => {
    try {
        let referrer = null;
        let parentAgent = null;

        // 1. Resolve Referrer/Agent from student data
        // Priority 1: Check if agentId is already linked (common in manual creation by staff/agent)
        if (student.agentId) {
            parentAgent = await Agent.findById(student.agentId).lean();
        }

        // Priority 2: Resolve from referredBy (common in public links and varied UI forms)
        if (student.referredBy) {
            const ref = student.referredBy.toString();
            const isObjectId = mongoose.isValidObjectId(ref);

            // A. Try resolving as Agent
            if (!parentAgent) {
                referrer = isObjectId 
                    ? await Agent.findById(ref).lean() 
                    : await Agent.findOne({ uniqueId: ref }).lean();
                if (referrer && (referrer.role === 'AGENT' || referrer.companyName)) {
                    parentAgent = referrer;
                }
            }

            // B. Try resolving as Agent Staff
            if (!referrer) {
                referrer = isObjectId 
                    ? await AgentStaff.findById(ref).lean() 
                    : await AgentStaff.findOne({ uniqueId: ref }).lean();
                
                if (referrer && referrer.agent_id) {
                    if (!parentAgent) {
                        parentAgent = await Agent.findById(referrer.agent_id).lean();
                    }
                }
            }

            // C. Try resolving as Counsellor (for tracking, not agent notification)
            if (!referrer) {
                referrer = isObjectId 
                    ? await Counsellor.findById(ref).lean() 
                    : await Counsellor.findOne({ uniqueId: ref }).lean();
            }

            // D. Try resolving as Admin
            if (!referrer) {
                referrer = isObjectId 
                    ? await User.findById(ref).lean() 
                    : await User.findOne({ uniqueId: ref }).lean();
            }
        }

        // 2. Send Email Notification (Background)
        emailService.sendStudentRegistrationNotification(student, referrer, parentAgent).catch(err => 
            console.error('[RegistrationHelper] Email Notification Error:', err.message)
        );

        // 3. Create UI Notifications (Database)
        const recipients = [];
        
        // A. Always notify all Super Admins and Admins
        const admins = await User.find({ 
            role: { $in: ['SUPER_ADMIN', 'ADMIN'] },
            isDeleted: { $ne: true },
            status: 'active'
        }).select('_id role').lean();
        
        admins.forEach(admin => {
            recipients.push({ id: admin._id, role: admin.role });
        });

        // B. Notify the Agent if applicable (Direct referral or Staff referral)
        if (parentAgent && parentAgent._id) {
            // Avoid duplicate if agent is also an admin (unlikely)
            if (!recipients.some(r => r.id.toString() === parentAgent._id.toString())) {
                recipients.push({ id: parentAgent._id, role: 'AGENT' });
            }
        }

        const studentName = `${student.firstName} ${student.lastName}`.trim();
        const sourceName = referrer ? (referrer.companyName || referrer.name || `${referrer.firstName || ''} ${referrer.lastName || ''}`.trim()) : 'Direct/Public';

        const notificationData = {
            title: 'New Student Registered',
            message: `${studentName} (${student.studentId}) has been registered via ${sourceName}.`,
            type: 'student_registration',
            metadata: {
                studentId: student._id,
                uniqueId: student.uniqueId,
                referralId: student.referredBy
            }
        };

        // Create notification records in bulk
        await Promise.all(recipients.map(async (recipient) => {
            try {
                return await Notification.create({
                    ...notificationData,
                    recipientId: recipient.id,
                    recipientRole: recipient.role
                });
            } catch (err) {
                console.error(`[RegistrationHelper] Error creating notification for ${recipient.id}:`, err.message);
            }
        }));

        // 4. Manual real-time emit could be added here if 'io' was accessible
        
    } catch (error) {
        console.error('[RegistrationHelper] Notification Error:', error.message);
    }
};
