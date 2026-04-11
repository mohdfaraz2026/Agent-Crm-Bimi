const { Queue } = require('bullmq');
const { getRedisClient } = require('./redisClient');
const logger = require('../utils/logger');

const AUTH_LETTER_REISSUE_QUEUE_NAME = 'auth-letter-reissue';

let authLetterQueue = null;

// In-Memory Fallback for when Redis is unavailable
const inMemoryQueue = {
  add: async (jobId, data, options) => {
    const delay = options.delay || 0;
    logger.info(`[AuthLetterQueue][InMemory] Job scheduled: ${jobId} | delay: ${delay}ms`);
    
    setTimeout(async () => {
      try {
        const { processReissueJobManually } = require('./authLetterWorker');
        await processReissueJobManually({ id: jobId, data });
      } catch (err) {
        logger.error(`[AuthLetterQueue][InMemory] Job failed: ${jobId} | error: ${err.message}`);
      }
    }, delay);
    
    return { id: jobId };
  },
  getJobCounts: async () => ({ waiting: 0, active: 0, completed: 0, failed: 0, delayed: 0 })
};

/**
 * Get the Queue instance.
 * Falls back to inMemoryQueue if Redis is unavailable.
 */
function getAuthLetterQueue() {
  const client = getRedisClient();
  
  if (client.status !== 'ready') {
    logger.warn('[AuthLetterQueue] Redis not ready — using In-Memory Queue');
    return inMemoryQueue;
  }

  if (authLetterQueue) return authLetterQueue;

  authLetterQueue = new Queue(AUTH_LETTER_REISSUE_QUEUE_NAME, {
    connection: getRedisClient(),
    defaultJobOptions: {
      attempts: 3,
      backoff: { type: 'exponential', delay: 60000 },
      removeOnComplete: { age: 24 * 60 * 60, count: 500 },
      removeOnFail: { age: 7 * 24 * 60 * 60 },
    },
  });

  logger.info('[AuthLetterQueue] Redis-backed Queue initialized');
  return authLetterQueue;
}

/**
 * Add an auto-reissue job to the queue.
 * @param {string} agentId - The ID of the agent whose letter needs reissuing.
 */
async function addAuthLetterReissueJob(agentId) {
  const queue = getAuthLetterQueue();
  const jobId = `reissue_${agentId}_${Date.now()}`;
  return await queue.add(jobId, { agentId }, { jobId });
}

module.exports = { getAuthLetterQueue, addAuthLetterReissueJob, AUTH_LETTER_REISSUE_QUEUE_NAME };
