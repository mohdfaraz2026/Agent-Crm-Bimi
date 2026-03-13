const Counter = require('../models/Counter');

/**
 * Generates a unique Counsellor ID in the format CNS####
 * Starts from CNS1001.
 * Uses Counter.nextSequence for atomic, race-condition-safe generation.
 */
const generateCounsellorCode = async () => {
    const seq = await Counter.nextSequence('COUNSELLOR');
    return `CNS${seq}`;
};

module.exports = { generateCounsellorCode };
