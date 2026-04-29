const mongoose = require('mongoose');
const { AgentStaff, Agent } = require('./backend/src/models');
require('dotenv').config({ path: './backend/.env' });

async function test() {
    try {
        await mongoose.connect(process.env.MONGODB_URI);
        console.log('Connected to MongoDB');
        
        const staff = await AgentStaff.find({ deletedAt: null })
            .populate('agent_id', 'companyName firstName lastName uniqueId email phone')
            .limit(1);
        
        console.log('Found staff:', staff.length);
        if (staff.length > 0) {
            console.log('Sample staff agent_id:', staff[0].agent_id);
        }
        
        await mongoose.disconnect();
    } catch (err) {
        console.error('Error:', err);
    }
}

test();
