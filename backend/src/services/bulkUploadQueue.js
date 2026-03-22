const { Queue, Worker } = require('bullmq');
const { getRedisClient, isRedisAvailable } = require('./redisClient');
const logger = require('../utils/logger');

const BULK_AGENT_QUEUE_NAME = 'bulk-agent-upload';

let bulkAgentQueue = null;

/**
 * ─── PLAN B: In-Memory Fallback ──────────────────────────────────────────
 * If Redis is not available, we use a simple in-memory queue to ensure
 * the bulk upload still works sequentially.
 */
const inMemoryQueue = {
  add: async (jobId, data, options) => {
    const delay = options.delay || 0;
    logger.info(`[InMemoryQueue] Job scheduled: ${jobId} | delay: ${delay}ms`);
    
    setTimeout(async () => {
      try {
        const { startBulkUploadWorker } = require('./bulkUploadWorker');
        // We'll manually call the processor logic for in-memory
        // Since we can't easily trigger the BullMQ worker without Redis,
        // we'll expose a 'processJob' helper in bulkUploadWorker.js
        const { processJobManually } = require('./bulkUploadWorker');
        await processJobManually({ id: jobId, data });
      } catch (err) {
        logger.error(`[InMemoryQueue] Job failed: ${jobId} | error: ${err.message}`);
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
function getBulkAgentQueue() {
  const client = getRedisClient();
  
  // If Redis is not currently ready, we must fall back to in-memory 
  // to avoid jobs disappearing into a reconnecting/failed Queue.
  if (client.status !== 'ready') {
    logger.warn('[BulkQueue] Redis not ready — using In-Memory Queue');
    return inMemoryQueue;
  }

  
  if (bulkAgentQueue) return bulkAgentQueue;

  bulkAgentQueue = new Queue(BULK_AGENT_QUEUE_NAME, {
    connection: getRedisClient(),
    defaultJobOptions: {
      attempts: 3,
      backoff: { type: 'exponential', delay: 60000 },
      removeOnComplete: { age: 24 * 60 * 60, count: 500 },
      removeOnFail: { age: 7 * 24 * 60 * 60 },
    },
  });

  logger.info('[BulkQueue] Redis-backed Queue initialized');
  return bulkAgentQueue;
}

/**
 * Add a job to the queue.
 */
async function addBulkAgentJob(jobId, payload, delayMs = 0) {
  const queue = getBulkAgentQueue();
  // No longer throwing error if queue is missing, as we use fallback
  return await queue.add(jobId, payload, { delay: delayMs, jobId });
}

module.exports = { getBulkAgentQueue, addBulkAgentJob, BULK_AGENT_QUEUE_NAME };
