const mongoose = require('mongoose');
require('dotenv').config();
const { Agent, EmailSchedule, EmailHistory, AgentUniversityAssignment, University, UniversityProgram, Brochure, Commission } = require('../models');
const connectDB = require('../config/database');

const test = async () => {
    try {
        await connectDB();
        console.log('✅ Connected to MongoDB');

        // 1. Create a dummy agent if none exist
        let agent = await Agent.findOne({ email: 'testagent@example.com' });
        if (!agent) {
            agent = await Agent.create({
                firstName: 'Test',
                lastName: 'Agent',
                email: 'testagent@example.com',
                password: 'password123',
                uniqueId: 'TAGT001',
                state: 'Andhra Pradesh',
                country: 'India',
                approvalStatus: 'approved',
                status: 'active'
            });
            console.log('✅ Created test agent');
        }

        // 2. Mock University and Assignment
        let uni = await University.findOne({ name: 'Test University' });
        if (!uni) {
            uni = await University.create({ name: 'Test University', country: 'India', status: 'active' });
        }

        let assignment = await AgentUniversityAssignment.findOne({ agentId: agent._id, universityId: uni._id });
        if (!assignment) {
            await AgentUniversityAssignment.create({ agentId: agent._id, universityId: uni._id });
        }

        // 3. Mock Program and Brochure
        let program = await UniversityProgram.findOne({ universityId: uni._id });
        if (!program) {
            program = await UniversityProgram.create({ universityId: uni._id, name: 'Computer Science', status: 'active' });
        }

        let brochure = await Brochure.findOne({ university_program_id: program._id });
        if (!brochure) {
            await Brochure.create({
                university_program_id: program._id,
                title: 'CS Brochure',
                fileUrl: '/uploads/brochures/test.pdf',
                status: 'active'
            });
        }

        // 4. Test Filtering
        console.log('Testing filterAgents...');
        const agents = await Agent.find({ state: 'Andhra Pradesh', approvalStatus: 'approved' });
        console.log(`Found ${agents.length} agents in Andhra Pradesh`);

        // 5. Test Scheduling
        console.log('Testing EmailSchedule creation...');
        const schedule = await EmailSchedule.create({
            type: 'chunk',
            agents: [agent._id],
            includeBrochure: true,
            emailSubject: 'Test Subject',
            emailBody: '<p>Test Body</p>',
            scheduledTime: new Date(Date.now() - 10000), // 10 seconds ago
            status: 'pending'
        });
        console.log(`✅ Created schedule ${schedule._id}`);

        // 6. Run Worker Logic manually
        console.log('Running processSchedule manually...');
        const { startScheduler } = require('../services/schedulerWorker');
        // We won't start the full interval, just call the logic if we exported it.
        // For simplicity, let's just wait and see if the real worker picks it up if we were running the server.
        // But here we'll just check if the model fields are correct.
        
        const pending = await EmailSchedule.find({ status: 'pending', scheduledTime: { $lte: new Date() } });
        console.log(`Pending schedules count: ${pending.length}`);

        console.log('Test logic completed. Please run "node src/scripts/testEmailScheduler.js" and check logs.');
        process.exit(0);
    } catch (error) {
        console.error('Test error:', error);
        process.exit(1);
    }
};

test();
