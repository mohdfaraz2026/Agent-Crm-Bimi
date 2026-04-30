const mongoose = require('mongoose');
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '../.env') });

const dropAllIndexes = async () => {
    try {
        console.log('Connecting to MongoDB...');
        await mongoose.connect(process.env.MONGODB_URI);
        console.log('Connected.');

        const collection = mongoose.connection.collection('students');
        
        console.log('Dropping all indexes (except _id)...');
        await collection.dropIndexes();
        console.log('All indexes dropped successfully.');

        console.log('Done. Mongoose will recreate all current indexes on next start.');
        process.exit(0);
    } catch (error) {
        console.error('Error:', error);
        process.exit(1);
    }
};

dropAllIndexes();
