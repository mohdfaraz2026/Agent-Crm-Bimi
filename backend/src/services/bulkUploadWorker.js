const { Worker } = require('bullmq');
const crypto = require('crypto');
const { getRedisClient } = require('./redisClient');
const emailService = require('./emailService');
const { replicateAgentCreateToMain } = require('./mainCrmAgentReplicationService');
const logger = require('../utils/logger');

const BULK_AGENT_QUEUE_NAME = 'bulk-agent-upload';

let workerInstance = null;

/**
 * Initialize the BullMQ worker for processing bulk agent upload jobs.
 * The worker is a singleton — calling startBulkUploadWorker() multiple times is safe.
 */
function startBulkUploadWorker() {
  if (workerInstance) return workerInstance;

  const Agent = require('../models/Agent');
  const BulkAgentEmailJob = require('../models/BulkAgentEmailJob');

  const { isRedisAvailable } = require('./redisClient');

  if (!isRedisAvailable()) {
    logger.warn('[BulkWorker] Redis unavailable — starting in In-Memory Fallback mode.');
    // We don't instantiate the BullMQ Worker, because it will crash trying to connect.
    // The fallback logic in bulkUploadQueue.js will manually call processJobManually.
    return null;
  }

  workerInstance = new Worker(BULK_AGENT_QUEUE_NAME, processJobManually, {
    connection: getRedisClient(),
    concurrency: 1,
    limiter: {
      max: 1,
      duration: 500,
    },
  });

  // ─── Worker Event Listeners ──────────────────────────────────────────────
  workerInstance.on('completed', async (job, result) => {
    logger.info(`[BulkWorker] Job completed: ${job.id} | result: ${JSON.stringify(result)}`);
    await finalizeBulkEmailJobIfDone(job.data.emailJobId);
  });

  workerInstance.on('failed', async (job, err) => {
    logger.error(`[BulkWorker] Job permanently failed: ${job?.id} | error: ${err.message}`);
    if (job?.data?.emailJobId && job?.data?.email) {
      await updateRecipientSafe(job.data.emailJobId, job.data.email, 'failed', err.message || 'Job permanently failed');
      await finalizeBulkEmailJobIfDone(job.data.emailJobId);
    }
  });

  workerInstance.on('error', (err) => {
    logger.error('[BulkWorker] Worker error:', err.message);
  });

  logger.info('[BulkWorker] Redis-backed Worker started and listening for jobs');
  return workerInstance;
}

/**
 * ─── Core Logic (Exposed for In-Memory Fallback) ──────────────────────────
 */
async function processJobManually(job) {
  const Agent = require('../models/Agent');
  const BulkAgentEmailJob = require('../models/BulkAgentEmailJob');
  const { agentData, emailJobId, email, name } = job.data;

  logger.info(`[BulkWorker] Processing job: ${job.id} | email: ${email}`);

  // ─── Step 1: Check for duplicate ───────────────────────────────────
  const existingAgent = await Agent.findOne({ email: email.toLowerCase() });
  if (existingAgent) {
    logger.warn(`[BulkWorker] Skipping duplicate email: ${email}`);
    await updateRecipient(BulkAgentEmailJob, emailJobId, email, 'failed', 'Email already exists in database');
    return { status: 'skipped', reason: 'duplicate' };
  }

  // ─── Step 2: Insert agent into DB ──────────────────────────────────
  let newAgent;
  try {
    const { generateAgentCode } = require('../utils/agentCodeGenerator');
    if (!agentData.uniqueId) {
      agentData.uniqueId = await generateAgentCode();
    }
    newAgent = await Agent.create(agentData);
    await replicateAgentCreateToMain(newAgent, {
      creationMode: 'bulk_upload'
    });
    logger.info(`[BulkWorker] Agent created: ${email} with ID ${agentData.uniqueId}`);
  } catch (dbErr) {
    logger.error(`[BulkWorker] DB insert FAILED for ${email}: ${dbErr.message}`);
    await updateRecipient(BulkAgentEmailJob, emailJobId, email, 'failed', `DB error: ${dbErr.message}`);
    if (isTransientError(dbErr)) throw dbErr;
    return { status: 'failed', reason: 'db_error' };
  }

  // ─── Step 3: Send email ─────────────────────────────────────────────
  // Fetch this recipient's trackingId so we can embed it in the email pixel
  let recipientTrackingId = null;
  try {
    const jobDoc = await BulkAgentEmailJob.findById(emailJobId).select('recipients').lean();
    const recipientRecord = jobDoc?.recipients?.find(r => r.email === email);
    recipientTrackingId = recipientRecord?.trackingId || null;
  } catch (_) {}

  try {
    const timeoutPromise = new Promise((_, reject) =>
      setTimeout(() => reject(new Error('Email send timed out (3 min)')), 3 * 60 * 1000)
    );

    await Promise.race([
      emailService.sendBulkPartnerInvitationEmail(newAgent, recipientTrackingId),
      timeoutPromise,
    ]);

    logger.info(`[BulkWorker] Email sent: ${email}`);
    await updateRecipient(BulkAgentEmailJob, emailJobId, email, 'sent', null);
    await updateJobCounters(BulkAgentEmailJob, emailJobId, 'sent');
    return { status: 'success' };
  } catch (emailErr) {
    logger.error(`[BulkWorker] Email FAILED for ${email}: ${emailErr.message}`);
    await updateRecipient(BulkAgentEmailJob, emailJobId, email, 'email_failed', emailErr.message || 'Email send error');
    await updateJobCounters(BulkAgentEmailJob, emailJobId, 'email_failed');
    return { status: 'email_failed', reason: emailErr.message };
  } finally {
    // If running in-memory, we need to manually check if job is done
    if (!workerInstance) {
      await finalizeBulkEmailJobIfDone(emailJobId);
    }
  }

}

// ─── Helpers ─────────────────────────────────────────────────────────────────

/**
 * Update a single recipient's status in the BulkAgentEmailJob.
 */
async function updateRecipient(BulkAgentEmailJob, emailJobId, email, status, errorMessage) {
  try {
    await BulkAgentEmailJob.findByIdAndUpdate(
      emailJobId,
      {
        $set: {
          [`recipients.$[elem].status`]: status,
          [`recipients.$[elem].errorMessage`]: errorMessage,
          [`recipients.$[elem].processedAt`]: new Date(),
          lastProcessedAt: new Date(),
        },
        $inc: { pendingCount: -1 },
      },
      { arrayFilters: [{ 'elem.email': email }] }
    );
  } catch (err) {
    logger.error(`[BulkWorker] Failed to update recipient status for ${email}: ${err.message}`);
  }
}

/**
 * Increment success/failed/emailFailed counters on the job document.
 */
async function updateJobCounters(BulkAgentEmailJob, emailJobId, resultType) {
  try {
    const inc = {};
    if (resultType === 'sent') inc.sentCount = 1;
    else if (resultType === 'failed') inc.failedCount = 1;
    else if (resultType === 'email_failed') inc.emailFailedCount = 1;

    await BulkAgentEmailJob.findByIdAndUpdate(emailJobId, { $inc: inc });
  } catch (err) {
    logger.error(`[BulkWorker] Failed to update job counters: ${err.message}`);
  }
}

/**
 * Safe version of updateRecipient — uses lazy-loaded models (for error handler context).
 */
async function updateRecipientSafe(emailJobId, email, status, errorMessage) {
  try {
    const BulkAgentEmailJob = require('../models/BulkAgentEmailJob');
    await updateRecipient(BulkAgentEmailJob, emailJobId, email, status, errorMessage);
    await updateJobCounters(BulkAgentEmailJob, emailJobId, 'failed');
  } catch (_) {}
}

/**
 * Finalize the bulk email job if all recipients have been processed.
 */
async function finalizeBulkEmailJobIfDone(emailJobId) {
  try {
    const BulkAgentEmailJob = require('../models/BulkAgentEmailJob');
    const job = await BulkAgentEmailJob.findById(emailJobId)
      .select('pendingCount sentCount failedCount emailFailedCount totalEmails status');

    if (!job || job.pendingCount > 0) return;

    let finalStatus = 'completed';
    const totalFailed = (job.failedCount || 0) + (job.emailFailedCount || 0);
    if (totalFailed > 0 && (job.sentCount || 0) > 0) finalStatus = 'completed_with_failures';
    else if (totalFailed > 0 && (job.sentCount || 0) === 0) finalStatus = 'failed';

    if (job.status === finalStatus) return;

    await BulkAgentEmailJob.findByIdAndUpdate(emailJobId, {
      status: finalStatus,
      completedAt: new Date(),
      lastProcessedAt: new Date(),
    });

    logger.info(`[BulkWorker] Job finalized: ${emailJobId} → ${finalStatus}`);
  } catch (err) {
    logger.error(`[BulkWorker] finalize error: ${err.message}`);
  }
}

/**
 * Detect transient errors that are worth retrying.
 */
function isTransientError(err) {
  const msg = (err.message || '').toLowerCase();
  const code = err.code || '';
  return (
    msg.includes('timeout') ||
    msg.includes('econnreset') ||
    msg.includes('socket') ||
    ['ETIMEDOUT', 'ECONNRESET', 'ECONNREFUSED'].includes(code)
  );
}

/**
 * Stop the BullMQ worker for processing bulk agent upload jobs.
 */
async function stopBulkUploadWorker() {
  if (workerInstance) {
    await workerInstance.close();
    workerInstance = null;
    logger.info('🛑 Bulk Upload Worker Stopped');
  }
}

module.exports = { startBulkUploadWorker, stopBulkUploadWorker, finalizeBulkEmailJobIfDone, processJobManually };
