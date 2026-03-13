const Counter = require('../models/Counter');

/**
 * Generates a unique Agent ID in the format AGT####
 * Starts from AGT1001.
 * Uses Counter.nextSequence for atomic, race-condition-safe generation.
 */
const generateAgentCode = async () => {
    const seq = await Counter.nextSequence('AGENT');
    return `AGT${seq}`;
};

module.exports = { generateAgentCode };
