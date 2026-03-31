const { AgentUniversityAssignment, Agent, UniversityProgram, Brochure, AuditLog } = require('../models');
const AuditService = require('../services/auditService');
const ResponseHandler = require('../utils/responseHandler');
const logger = require('../utils/logger');
const emailService = require('../services/emailService');

class AgentUniversityController {
    /**
     * Bulk assign universities to agents
     * POST /api/agent-university/bulk-assign
     * Payload: { universityIds: [], agentIds: [] }
     */
    static async bulkAssign(req, res) {
        try {
            const { universityIds, agentIds } = req.body;

            if (!universityIds || !Array.isArray(universityIds) || universityIds.length === 0) {
                return ResponseHandler.badRequest(res, 'University IDs are required');
            }

            if (!agentIds || !Array.isArray(agentIds) || agentIds.length === 0) {
                return ResponseHandler.badRequest(res, 'Agent IDs are required');
            }

            const assignedBy = req.userId; // From auth middleware

            logger.info('bulkAssign called', { universityCount: universityIds.length, agentCount: agentIds.length });

            // --- Determine truly NEW assignments (to avoid re-sending emails) ---
            const existingAssignments = await AgentUniversityAssignment.find({
                universityId: { $in: universityIds },
                agentId: { $in: agentIds }
            }).lean();

            const existingSet = new Set(
                existingAssignments.map(a => `${a.agentId}_${a.universityId}`)
            );

            logger.info('bulkAssign existing check', { existing: existingAssignments.length, total: universityIds.length * agentIds.length });

            const assignments = [];
            const newPairs = []; // { agentId, universityId }

            for (const universityId of universityIds) {
                for (const agentId of agentIds) {
                    assignments.push({ universityId, agentId, assignedBy });
                    if (!existingSet.has(`${agentId}_${universityId}`)) {
                        newPairs.push({ agentId, universityId });
                    }
                }
            }

            logger.info('bulkAssign newPairs count', { newPairs: newPairs.length });

            // Using bulkWrite with upsert to avoid duplicate keys error and skip existing
            const bulkOps = assignments.map(assignment => ({
                updateOne: {
                    filter: { agentId: assignment.agentId, universityId: assignment.universityId },
                    update: { $setOnInsert: assignment },
                    upsert: true
                }
            }));

            await AgentUniversityAssignment.bulkWrite(bulkOps);

            // Log audit
            await AuditService.logUpdate(
                req.user,
                'AgentUniversityAssignment',
                null,
                { action: 'bulk_assign', universityIds, agentIds },
                {},
                req,
                `Bulk assigned ${universityIds.length} universities to ${agentIds.length} agents by ${req.user.name || req.user.email}`
            );

            return ResponseHandler.success(res, 'Bulk assignment completed successfully');
            if (newPairs.length > 0) {
                logger.info('bulkAssign: triggering email for new pairs', { count: newPairs.length });
                setImmediate(async () => {
                    // Cache university + brochure data per universityId
                    const uniCache = {};
                    const brochureCache = {};

                    // Group newPairs by agentId so each agent gets one email with ALL universities
                    const byAgent = {};
                    for (const { agentId, universityId } of newPairs) {
                        if (!byAgent[agentId]) byAgent[agentId] = [];
                        byAgent[agentId].push(universityId);
                    }

                    for (const [agentId, uniIds] of Object.entries(byAgent)) {
                        try {
                            const agent = await Agent.findById(agentId).lean();
                            if (!agent) { logger.warn('bulkAssign email: agent not found', { agentId }); continue; }
                            if (!agent.email) { logger.warn('bulkAssign email: agent has no email', { agentId }); continue; }

                            // Build universitiesData array for this agent
                            const universitiesData = [];
                            for (const universityId of uniIds) {
                                if (!uniCache[universityId]) {
                                    uniCache[universityId] = await UniversityProgram.findById(universityId).lean();
                                }
                                const university = uniCache[universityId];
                                if (!university) { logger.warn('bulkAssign email: university not found', { universityId }); continue; }

                                if (!brochureCache[universityId]) {
                                    brochureCache[universityId] = await Brochure.find({
                                        university_program_id: universityId,
                                        status: { $ne: 'inactive' }
                                    }).lean();
                                }
                                logger.info('bulkAssign email: brochures found', { universityId, brochureCount: brochureCache[universityId].length });
                                universitiesData.push({ university, brochures: brochureCache[universityId] });
                            }

                            if (universitiesData.length === 0) { logger.warn('bulkAssign email: no universitiesData', { agentId }); continue; }

                            logger.info('bulkAssign email: sending', { agentId, to: agent.email, universities: universitiesData.length });
                            await emailService.sendBrochureAssignmentEmail(agent, universitiesData);
                            logger.info('Brochure assignment email sent', { agentId, universities: uniIds.length });
                        } catch (emailErr) {
                            logger.error('Failed to send brochure assignment email', {
                                agentId, error: emailErr.message
                            });
                        }
                    }
                });
            } else {
                logger.info('bulkAssign: no new pairs — all already assigned, skipping email');
            }

            return ResponseHandler.success(res, 'Bulk assignment completed successfully');
        } catch (error) {
            logger.error('Bulk assign error', { error: error.message });
            return ResponseHandler.serverError(res, 'Failed to perform bulk assignment', error);
        }
    }

    /**
     * Get agents assigned to a specific university
     * GET /api/agent-university/university/:universityId/agents
     */
    static async getAssignedAgentsByUniversity(req, res) {
        try {
            const { universityId } = req.params;
            const assignments = await AgentUniversityAssignment.find({ universityId })
                .populate('agentId', 'firstName lastName email companyName status');

            return ResponseHandler.success(res, 'Assigned agents retrieved successfully', assignments);
        } catch (error) {
            logger.error('Get assigned agents error', { error: error.message });
            return ResponseHandler.serverError(res, 'Failed to get assigned agents', error);
        }
    }

    /**
     * Get summary of assignment counts for multiple universities
     * GET /api/agent-university/stats/assignment-counts
     */
    static async getAssignmentCounts(req, res) {
        try {
            const stats = await AgentUniversityAssignment.aggregate([
                {
                    $group: {
                        _id: '$universityId',
                        count: { $sum: 1 },
                        agents: { $push: '$agentId' }
                    }
                }
            ]);

            return ResponseHandler.success(res, 'Assignment counts retrieved successfully', stats);
        } catch (error) {
            logger.error('Get assignment counts error', { error: error.message });
            return ResponseHandler.serverError(res, 'Failed to get assignment counts', error);
        }
    }

    /**
     * Sync agents for a specific university (Add new, remove missing)
     * POST /api/agent-university/university/:universityId/sync-agents
     * Payload: { agentIds: [] }
     */
    static async syncUniversityAgents(req, res) {
        try {
            const { universityId } = req.params;
            const { agentIds } = req.body;
            const assignedBy = req.userId;

            if (!universityId) {
                return ResponseHandler.badRequest(res, 'University ID is required');
            }

            if (!agentIds || !Array.isArray(agentIds)) {
                return ResponseHandler.badRequest(res, 'Agent IDs must be an array');
            }

            // Get current assignments
            const existingAssignments = await AgentUniversityAssignment.find({ universityId });
            const existingAgentIds = existingAssignments.map(a => a.agentId.toString());

            // Agents to remove: Exist but not in the new list
            const agentsToRemove = existingAgentIds.filter(id => !agentIds.includes(id));

            // Agents to add: In the new list but don't exist
            const agentsToAdd = agentIds.filter(id => !existingAgentIds.includes(id));

            // Perform deletions
            if (agentsToRemove.length > 0) {
                await AgentUniversityAssignment.deleteMany({
                    universityId,
                    agentId: { $in: agentsToRemove }
                });
            }

            // Perform additions
            if (agentsToAdd.length > 0) {
                const newAssignments = agentsToAdd.map(agentId => ({
                    universityId,
                    agentId,
                    assignedBy
                }));
                await AgentUniversityAssignment.insertMany(newAssignments);
            }

            logger.info('University agents synced', {
                universityId,
                added: agentsToAdd.length,
                removed: agentsToRemove.length
            });

            // --- Send notification emails for newly added agents (fire-and-forget) ---
            if (agentsToAdd.length > 0) {
                setImmediate(async () => {
                    try {
                        const university = await UniversityProgram.findById(universityId).lean();
                        const brochures = university
                            ? await Brochure.find({
                                university_program_id: universityId,
                                status: { $ne: 'inactive' }
                            }).lean()
                            : [];

                        // Build universitiesData for a single university (sync is always one university)
                        const universitiesData = university
                            ? [{ university, brochures }]
                            : [];

                        for (const agentId of agentsToAdd) {
                            try {
                                const agent = await Agent.findById(agentId).lean();
                                if (!agent || !agent.email) continue;

                                await emailService.sendBrochureAssignmentEmail(agent, universitiesData);
                                logger.info('Brochure assignment email sent', { agentId, universityId });
                            } catch (emailErr) {
                                logger.error('Failed to send brochure assignment email', {
                                    agentId, universityId, error: emailErr.message
                                });
                            }
                        }
                    } catch (fetchErr) {
                        logger.error('Failed to fetch data for brochure assignment emails', {
                            universityId, error: fetchErr.message
                        });
                    }
                });
            }

            // Log audit
            await AuditService.logUpdate(
                req.user,
                'AgentUniversityAssignment',
                universityId,
                { action: 'sync_university_agents' },
                { added: agentsToAdd.length, removed: agentsToRemove.length },
                req,
                `Synced agents for university ID ${universityId}: Added ${agentsToAdd.length}, Removed ${agentsToRemove.length} by ${req.user.name || req.user.email}`
            );

            return ResponseHandler.success(res, 'Agents synced successfully', {
                added: agentsToAdd.length,
                removed: agentsToRemove.length
            });
        } catch (error) {
            logger.error('Sync university agents error', { error: error.message });
            return ResponseHandler.serverError(res, 'Failed to sync agents', error);
        }
    }
}

module.exports = AgentUniversityController;

