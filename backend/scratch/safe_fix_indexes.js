const mongoose = require('mongoose');
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '../.env') });

const fixDatabaseIndexes = async () => {
    try {
        console.log('--- Database Index Fix Started ---');
        console.log('1. Connecting to MongoDB...');
        await mongoose.connect(process.env.MONGODB_URI);
        console.log('Connected.');

        const collection = mongoose.connection.collection('students');
        
        // Count before change
        const countBefore = await collection.countDocuments();
        console.log(`2. Total Students currently in database: ${countBefore}`);

        console.log('3. Analyzing current indexes...');
        const indexes = await collection.indexes();
        
        // Identify problematic indexes
        const problematicIndexes = indexes.filter(idx => 
            idx.name === 'email_1' || 
            idx.name === 'email_1_isCompleted_1'
        ).map(idx => idx.name);

        if (problematicIndexes.length === 0) {
            console.log('No problematic indexes found. Your database might already be up to date.');
        } else {
            console.log(`4. Found problematic indexes: ${problematicIndexes.join(', ')}`);
            for (const name of problematicIndexes) {
                console.log(`Dropping index: ${name}...`);
                await collection.dropIndex(name);
                console.log(`Successfully dropped ${name}.`);
            }
        }

        // Count after change
        const countAfter = await collection.countDocuments();
        console.log(`5. Total Students in database after fix: ${countAfter}`);
        
        if (countBefore === countAfter) {
            console.log('✅ PROOF: Total students count remains identical. NO data was deleted.');
        } else {
            console.log('⚠️ WARNING: Student count changed. This is unexpected.');
        }

        console.log('\n--- Fix Complete ---');
        console.log('Mongoose will now recreate the correct sparse indexes on the next server restart.');
        process.exit(0);
    } catch (error) {
        console.error('❌ Error during fix:', error);
        process.exit(1);
    }
};

fixDatabaseIndexes();
