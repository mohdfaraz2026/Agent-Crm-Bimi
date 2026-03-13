const mongoose = require('mongoose');

/**
 * Counter model for auto-incrementing unique IDs.
 * Each entity type (e.g. "ADMIN", "AGENT") gets its own document.
 */
const counterSchema = new mongoose.Schema({
    _id: { type: String, required: true },
    seq: { type: Number, default: 1000 }
});

counterSchema.statics.nextSequence = async function (name) {
    // Ensure counter doc exists with seq = 1000 (only on first creation)
    await this.findOneAndUpdate(
        { _id: name },
        { $setOnInsert: { seq: 1000 } },
        { upsert: true }
    );
    // Atomically increment and return the new value
    const doc = await this.findOneAndUpdate(
        { _id: name },
        { $inc: { seq: 1 } },
        { new: true }
    );
    return doc.seq;
};

module.exports = mongoose.model('Counter', counterSchema);
