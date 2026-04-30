const mongoose = require('mongoose');
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '../.env') });

const checkOfferLetterData = async () => {
    try {
        console.log('Connecting to MongoDB...');
        await mongoose.connect(process.env.MONGODB_URI);
        console.log('Connected.');

        const Application = mongoose.connection.collection('applications');

        // Count how many applications have an offer letter (non-empty string or array)
        const countWithOfferLetter = await Application.countDocuments({
            $or: [
                { offerLetter: { $exists: true, $ne: null, $ne: "" } },
                { "documents.offerLetter": { $exists: true, $ne: null, $ne: "" } },
                { offerLetterUrl: { $exists: true, $ne: null, $ne: "" } }
            ]
        });

        console.log(`\n--- Offer Letter Data Audit ---`);
        console.log(`Total Applications with any Offer Letter data: ${countWithOfferLetter}`);

        if (countWithOfferLetter > 0) {
            console.log('Recommendation: Data exists! We should migrate it to Admission Letter before removing the field.');
        } else {
            console.log('Recommendation: No data found. Safe to remove the field directly.');
        }

        process.exit(0);
    } catch (error) {
        console.error('❌ Error:', error);
        process.exit(1);
    }
};

checkOfferLetterData();
