const mongoose = require('mongoose');
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '../.env') });

const dropIndex = async () => {
    try {
        console.log('Connecting to MongoDB...');
        await mongoose.connect(process.env.MONGODB_URI);
        console.log('Connected.');

        const collection = mongoose.connection.collection('students');
        
        const indexesToDrop = ['email_1_isCompleted_1'];
        
        for (const name of indexesToDrop) {
            console.log(`Dropping index ${name}...`);
            try {
                await collection.dropIndex(name);
                console.log(`Dropped ${name} successfully.`);
            } catch (e) {
                console.log(`Could not drop ${name}:`, e.message);
            }
        }

        console.log('Done.');
        process.exit(0);
    } catch (error) {
        console.error('Error:', error);
        process.exit(1);
    }
};

dropIndex();
