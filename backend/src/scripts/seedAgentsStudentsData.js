const mongoose = require('mongoose');
require('dotenv').config();
const { Agent, Student, Counter } = require('../models');
const connectDB = require('../config/database');
const { generateAgentCode } = require('../utils/agentCodeGenerator');
const { generateStudentCode } = require('../utils/studentCodeGenerator');

const seedData = async () => {
    try {
        await connectDB();
        console.log('🚀 Connected to MongoDB for seeding Agents and Students');

        const states = ['Delhi', 'Punjab', 'Haryana', 'Maharashtra', 'Gujarat', 'Karnataka', 'Rajasthan', 'Uttar Pradesh', 'Bihar', 'West Bengal'];
        const companies = ['Global Education', 'Study Abroad Solutions', 'Career Pathfinders', 'Elite Consultants', 'Nexus Overseas', 'Horizon Immigration', 'Zenith Consultants', 'Pinnacle Education', 'Success Overseas', 'Brilliant Academy'];

        for (let i = 1; i <= 20; i++) {
            // 1. Create Agent
            const agentData = {
                email: `agent${i}_${Date.now()}@example.com`,
                password: 'Password@123',
                firstName: `AgentFirstName${i}`,
                lastName: `LastName${i}`,
                phone: `90000000${i.toString().padStart(2, '0')}`,
                // Only give company name to even-numbered agents to test the fallback logic
                companyName: i % i === 0 && i <= 10 ? companies[i % 10] : (i > 10 ? '' : companies[i % 10]), 
                status: 'active',
                approvalStatus: 'approved',
                termsAccepted: true,
                dataConsent: true,
                uniqueId: await generateAgentCode()
            };
            
            // Adjust companyName logic for variety
            if (i > 10) {
                agentData.companyName = ''; // No company name for these agents
            } else {
                agentData.companyName = `${companies[i % 10]} Ltd`;
            }

            const agent = await Agent.create(agentData);
            console.log(`✅ Seeded Agent ${i}: ${agent.companyName || agent.firstName} (${agent.uniqueId})`);

            // 2. Create 2 Students for this Agent
            for (let j = 1; j <= 2; j++) {
                const studentData = {
                    email: `student${i}_${j}_${Date.now()}@test.com`,
                    password: 'Password@123',
                    firstName: `Student${i}_${j}`,
                    lastName: `Test`,
                    phone: `8000000${i.toString().padStart(2, '0')}${j}`,
                    state: states[Math.floor(Math.random() * states.length)],
                    agentId: agent._id,
                    isCompleted: true,
                    status: 'active',
                    isDraft: false,
                    isEmailVerified: true,
                    isPasswordSet: true,
                    emailVerifiedAt: new Date(),
                    uniqueId: await generateStudentCode()
                };

                await Student.create(studentData);
                console.log(`   - Seeded Student ${j} for Agent ${i} in state ${studentData.state}`);
            }
        }

        console.log('\n✨ Seeding of 20 Agents and 40 Students completed successfully.');
        process.exit(0);
    } catch (error) {
        console.error('❌ Error seeding data:', error);
        process.exit(1);
    }
};

seedData();
