const Counter = require('../models/Counter');

/**
 * Generates a unique Student ID in the format STU#####
 * Starts from STU10001.
 * Uses Counter.nextSequence for atomic, race-condition-safe generation.
 *
 * NOTE: Counter defaults to seq=1000, but we need to start from 10001.
 * So we ensure the STUDENT counter is initialized with seq=10000 on first use.
 */
const mongoose = require('mongoose');

const generateStudentCode = async () => {
    // Lazy load Student model to avoid circular dependency
    const Student = mongoose.model('Student');

    // Ensure counter starts at 10000 (so first increment = 10001)
    await Counter.findOneAndUpdate(
        { _id: 'STUDENT' },
        { $setOnInsert: { seq: 10000 } },
        { upsert: true }
    );

    let isUnique = false;
    let newCode = '';

    while (!isUnique) {
        // Atomically increment and return
        const doc = await Counter.findOneAndUpdate(
            { _id: 'STUDENT' },
            { $inc: { seq: 1 } },
            { new: true }
        );
        
        if (!doc) {
            throw new Error('Failed to increment student counter');
        }
        
        newCode = `STU${doc.seq}`;

        // Check if this ID is already taken in the database
        const exists = await Student.exists({ uniqueId: newCode });
        if (!exists) {
            isUnique = true;
        }
    }

    return newCode;
};

module.exports = { generateStudentCode };
