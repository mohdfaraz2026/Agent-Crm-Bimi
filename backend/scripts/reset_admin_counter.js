require('dotenv').config();
const mongoose = require('mongoose');

const reset = async () => {
    try {
        await mongoose.connect(process.env.MONGODB_URI);
        console.log('✅ MongoDB Connected');

        const db = mongoose.connection.db;

        // Reset ADMIN counter to 1000 (next nextSequence() call will return 1001)
        await db.collection('counters').updateOne(
            { _id: 'ADMIN' },
            { $set: { seq: 1000 } },
            { upsert: true }
        );
        console.log('✅ ADMIN counter reset to 1000');

        // Delete any admin user with wrong uniqueId format (ADM1, ADM2 etc. — not ADM1001+)
        const result = await db.collection('users').deleteMany({
            role: 'ADMIN',
            uniqueId: { $exists: true, $not: /^ADM\d{4,}$/ }
        });
        console.log(`✅ Deleted ${result.deletedCount} admin(s) with invalid uniqueId format`);

        console.log('\n🎯 Ready! Next admin created will get uniqueId: ADM1001\n');
        process.exit(0);
    } catch (err) {
        console.error('❌ Error:', err.message);
        process.exit(1);
    }
};

reset();
    