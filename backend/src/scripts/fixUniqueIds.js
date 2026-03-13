const mongoose = require('mongoose');
require('dotenv').config();
const { User, Agent, Counsellor, Student, Counter } = require('../models');
const connectDB = require('../config/database');
const { generateAgentCode } = require('../utils/agentCodeGenerator');
const { generateCounsellorCode } = require('../utils/counsellorCodeGenerator');
const { generateStudentCode } = require('../utils/studentCodeGenerator');

const fixUniqueIds = async () => {
    try {
        await connectDB();
        console.log('🚀 Connected to MongoDB for fixing uniqueIds');

        // 1. Fix Users (Admin/Super Admin)
        const users = await User.find({ uniqueId: { $in: [null, ''] } });
        for (const user of users) {
            const prefix = user.role === 'SUPER_ADMIN' ? 'SAD' : 'ADM';
            const seq = await Counter.nextSequence(user.role);
            user.uniqueId = `${prefix}${seq}`;
            await user.save();
            console.log(`✅ Fixed User (${user.role}): ${user.email} -> ${user.uniqueId}`);
        }

        // 2. Fix Agents
        const agents = await Agent.find({ uniqueId: { $in: [null, ''] } });
        for (const agent of agents) {
            agent.uniqueId = await generateAgentCode();
            await agent.save();
            console.log(`✅ Fixed Agent: ${agent.email} -> ${agent.uniqueId}`);
        }

        // 3. Fix Counsellors
        const counsellors = await Counsellor.find({ uniqueId: { $in: [null, ''] } });
        for (const counsellor of counsellors) {
            counsellor.uniqueId = await generateCounsellorCode();
            await counsellor.save();
            console.log(`✅ Fixed Counsellor: ${counsellor.email} -> ${counsellor.uniqueId}`);
        }

        // 4. Fix Students
        const students = await Student.find({ uniqueId: { $in: [null, ''] }, isCompleted: true });
        for (const student of students) {
            student.uniqueId = await generateStudentCode();
            await student.save();
            console.log(`✅ Fixed Student: ${student.email} -> ${student.uniqueId}`);
        }

        console.log('\n✨ All uniqueId fix operations completed.');
        process.exit(0);
    } catch (error) {
        console.error('❌ Error fixing uniqueIds:', error);
        process.exit(1);
    }
};

fixUniqueIds();
