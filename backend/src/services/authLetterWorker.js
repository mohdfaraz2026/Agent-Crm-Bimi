const { Worker } = require('bullmq');
const { getRedisClient } = require('./redisClient');
const { AuthorizationLetter, Agent } = require('../models');
const authLetterService = require('./authLetterService');
const logger = require('../utils/logger');

const AUTH_LETTER_REISSUE_QUEUE_NAME = 'auth-letter-reissue';

let authLetterWorker = null;

/**
 * Core processing logic for reissuing authorization letters.
 * Can be called by BullMQ worker or directly by in-memory fallback.
 */
async function processReissueJobManually(job) {
    const { agentId } = job.data;
    logger.info(`[AuthLetterWorker] Processing reissue for agent ID: ${agentId}`);

    try {
        // Find the latest issued letter for this agent
        const latestLetter = await AuthorizationLetter.findOne({ 
            agentId, 
            status: 'issued' 
        }).sort({ createdAt: -1 });

        if (!latestLetter) {
            logger.info(`[AuthLetterWorker] No system-issued letter found for agent ${agentId}, skipping reissue.`);
            return;
        }

        // Fetch agent to ensure we have fresh data
        const agent = await Agent.findById(agentId);
        if (!agent) {
            logger.warn(`[AuthLetterWorker] Agent ${agentId} not found, skipping.`);
            return;
        }

        // Trigger reissue via service
        // Since it's a background auto-reissue, we use the same template and ref number.
        // We notify via email as well.
        await authLetterService.issueLetter({
            agentId,
            id: latestLetter._id, // Update existing record
            templateId: latestLetter.templateId,
            refNoValue: latestLetter.refNoValue,
            sendInMail: false, // Do not send email for background auto-reissues
            actor: { name: 'System', role: 'SYSTEM' }
        });

        logger.info(`[AuthLetterWorker] Successfully reissued letter for agent ${agentId}`);
    } catch (error) {
        logger.error(`[AuthLetterWorker] Failed to process job ${job.id}: ${error.message}`);
        throw error; // Let BullMQ handle retries
    }
}

/**
 * Start the BullMQ worker.
 */
function startAuthLetterWorker() {
    const connection = getRedisClient();
    
    // Safety check for Redis connection
    if (connection.status !== 'ready' && connection.status !== 'connecting') {
        logger.warn('[AuthLetterWorker] Redis connection not available, worker not started.');
        return null;
    }

    if (authLetterWorker) return authLetterWorker;

    authLetterWorker = new Worker(
        AUTH_LETTER_REISSUE_QUEUE_NAME,
        processReissueJobManually,
        {
            connection,
            concurrency: 2, // Process small batches
        }
    );

    authLetterWorker.on('completed', (job) => {
        logger.info(`[AuthLetterWorker] Job completed: ${job.id}`);
    });

    authLetterWorker.on('failed', (job, err) => {
        logger.error(`[AuthLetterWorker] Job ${job?.id} failed: ${err.message}`);
    });

    logger.info(`[AuthLetterWorker] Worker started on queue: ${AUTH_LETTER_REISSUE_QUEUE_NAME}`);
    return authLetterWorker;
}

/**
 * Stop the worker gracefully.
 */
async function stopAuthLetterWorker() {
    if (authLetterWorker) {
        await authLetterWorker.close();
        authLetterWorker = null;
        logger.info('[AuthLetterWorker] Worker stopped.');
    }
}

module.exports = { startAuthLetterWorker, stopAuthLetterWorker, processReissueJobManually };
