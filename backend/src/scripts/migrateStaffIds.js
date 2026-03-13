const mongoose = require('mongoose');
require('dotenv').config();
const { AgentStaff } = require('../models');
const { generateStaffCode } = require('../utils/staffCodeGenerator');
const connectDB = require('../config/database');

const migrateStaffIds = async () => {
    try {
        await connectDB();
        console.log('🚀 Connected to MongoDB for staff ID migration');

        const staffWithoutIds = await AgentStaff.find({ 
            $or: [
                { uniqueId: { $exists: false } },
                { uniqueId: null },
                { uniqueId: '' }
            ]
        });

        console.log(`🔍 Found ${staffWithoutIds.length} staff members without unique IDs`);

        for (const staff of staffWithoutIds) {
            const newId = await generateStaffCode();
            staff.uniqueId = newId;
            await staff.save();
            console.log(`✅ Assigned ${newId} to ${staff.firstName} ${staff.lastName} (${staff.email})`);
        }

        console.log('\n✨ Migration completed.');
        process.exit(0);
    } catch (error) {
        console.error('❌ Error during migration:', error);
        process.exit(1);
    }
};

migrateStaffIds();
