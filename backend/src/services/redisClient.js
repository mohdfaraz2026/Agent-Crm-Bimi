const { Redis } = require('ioredis');
const logger = require('../utils/logger');

let redisClient = null;
let redisAvailable = false;

const REDIS_URL = process.env.REDIS_URL || 'redis://127.0.0.1:6379';

/**
 * Create and return a Redis connection.
 * The connection is created lazily and cached.
 */
function getRedisClient() {
  if (redisClient) return redisClient;

  redisClient = new Redis(REDIS_URL, {
    maxRetriesPerRequest: null, // BullMQ requires this
    enableReadyCheck: false,
    lazyConnect: true,
    retryStrategy: (times) => {
      if (times > 3) {
        logger.warn('[Redis] Max retries reached — bulk queue will be unavailable');
        return null; // stop retrying
      }
      return Math.min(times * 500, 2000);
    },
  });

  redisClient.on('connect', () => {
    redisAvailable = true;
    logger.info('[Redis] Connected successfully');
  });

  redisClient.on('ready', () => {
    redisAvailable = true;
    logger.info('[Redis] Ready');
  });

  redisClient.on('error', (err) => {
    redisAvailable = false;
    // Only log once, not on every retry
    if (err.code === 'ECONNREFUSED' || err.code === 'ENOTFOUND') {
      logger.warn(`[Redis] Connection failed (${err.code}) — bulk queue unavailable. Start Redis to enable it.`);
    } else {
      logger.warn('[Redis] Error:', err.message);
    }
  });

  redisClient.on('close', () => {
    redisAvailable = false;
  });

  // Attempt to connect (non-blocking)
  redisClient.connect().catch(() => {
    // Silently handled by the error listener above
  });

  return redisClient;
}

/**
 * Check if Redis is currently available.
 */
function isRedisAvailable() {
  return redisAvailable && redisClient?.status === 'ready';
}

module.exports = { getRedisClient, isRedisAvailable };
