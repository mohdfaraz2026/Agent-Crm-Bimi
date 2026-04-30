const { Notification, User } = require('../models');
const logger = require('../utils/logger');

class NotificationService {
    /**
     * Notify all active Admins and SuperAdmins
     */
    async notifyAdmins(type, title, message, metadata = {}) {
        try {
            const adminUsers = await User.find({
                role: { $in: ['SUPER_ADMIN', 'ADMIN'] },
                status: 'active',
                isDeleted: { $ne: true }
            }).select('_id role').lean();

            if (adminUsers.length === 0) {
                logger.warn('No active Admin/SuperAdmin found for in-app notification', { type });
                return;
            }

            const notifications = adminUsers.map((admin) => ({
                recipientId: admin._id,
                recipientRole: admin.role,
                type,
                title,
                message,
                metadata
            }));

            await Notification.insertMany(notifications);
            logger.info(`In-app notifications sent to ${adminUsers.length} admins`, { type });
        } catch (error) {
            logger.error('Error sending in-app notifications to admins', { error: error.message, type });
        }
    }

    /**
     * Specific notification for Agent Staff Registration
     */
    async notifyAdminsAboutStaffRegistration(staff, agent) {
        const staffName = `${staff.firstName || ''} ${staff.lastName || ''}`.trim() || 'New Staff';
        const agentName = agent ? (agent.companyName || agent.fullName || `${agent.firstName || ''} ${agent.lastName || ''}`.trim()) : 'N/A';
        
        const title = 'New Agent Staff Registered';
        const message = `${staffName} has joined ${agentName} as a new staff member.`;
        
        const metadata = {
            staffId: staff._id,
            staffUniqueId: staff.uniqueId,
            agentId: agent?._id,
            agentUniqueId: agent?.uniqueId,
            link: `/agents/staff-for-agent` // Link to staff list
        };

        return this.notifyAdmins('agent_staff_registered', title, message, metadata);
    }
}

module.exports = new NotificationService();
