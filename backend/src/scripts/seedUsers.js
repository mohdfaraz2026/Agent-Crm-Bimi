const mongoose = require('mongoose');
require('dotenv').config();
const { User, Agent, Counsellor, Student, AgentStaff } = require('../models');
const connectDB = require('../config/database');

const seedUsers = async () => {
    try {
        await connectDB();
        console.log('🚀 Connected to MongoDB for seeding users');

        const usersToSeed = [
            {
                model: User,
                data: {
                    role: 'SUPER_ADMIN',
                    email: 'superadmin@gmail.com',
                    password: '215488084@Temp',
                    name: 'Super Admin',
                    status: 'active'
                },
                label: 'Super Admin'
            },
            {
                model: User,
                data: {
                    role: 'ADMIN',
                    email: 'ritiksainiritiksaini6@gmail.com',
                    password: '12345678',
                    name: 'Admin',
                    status: 'active'
                },
                label: 'Admin'
            },
            {
                model: Agent,
                data: {
                    email: 'contact.ritiksaini@gmail.com',
                    password: '215488084@Temp',
                    firstName: 'Agent',
                    lastName: 'Partner',
                    phone: '9876543210',
                    companyName: 'Britannica Agent Network',
                    companyType: 'Educational Agency',
                    establishedYear: 2024,
                    status: 'active',
                    approvalStatus: 'approved',
                    termsAccepted: true,
                    dataConsent: true
                },
                label: 'Agent'
            },
            {
                model: Counsellor,
                data: {
                    email: 'counsellor@gmail.com',
                    password: '12345678',
                    firstName: 'Academic',
                    lastName: 'Counsellor',
                    phone: '9876543211',
                    companyName: 'Academic Experts',
                    companyType: 'Counselling Firm',
                    establishedYear: 2024,
                    status: 'active',
                    approvalStatus: 'approved',
                    termsAccepted: true,
                    dataConsent: true
                },
                label: 'Counsellor'
            },
            {
                model: Student,
                data: {
                    email: 'saini001ritik6@gmail.com',
                    password: '215488084@Temp',
                    firstName: 'Test',
                    lastName: 'Student',
                    isCompleted: true,
                    status: 'active',
                    isDraft: false,
                    isEmailVerified: true,
                    isPasswordSet: true,
                    emailVerifiedAt: new Date()
                },
                label: 'Student'
            }
        ];

        for (const user of usersToSeed) {
            const existing = await user.model.findOne({ email: user.data.email });
            if (existing) {
                if (user.data.role === 'SUPER_ADMIN') {
                    existing.set({
                        role: user.data.role,
                        password: user.data.password,
                        name: user.data.name,
                        status: user.data.status
                    });
                    await existing.save();
                    console.log(`♻️ Updated ${user.label}: ${user.data.email}`);
                } else {
                    console.log(`⏩ Skipping ${user.label}: Record with email ${user.data.email} already exists.`);
                }
            } else {
                // Generate uniqueId if not provided
                if (!user.data.uniqueId) {
                    if (user.model === User) {
                        const prefix = user.data.role === 'SUPER_ADMIN' ? 'SAD' : 'ADM';
                        const { Counter } = require('../models');
                        const seq = await Counter.nextSequence(user.data.role);
                        user.data.uniqueId = `${prefix}${seq}`;
                    } else if (user.model === Agent) {
                        const { generateAgentCode } = require('../utils/agentCodeGenerator');
                        user.data.uniqueId = await generateAgentCode();
                    } else if (user.model === Counsellor) {
                        const { generateCounsellorCode } = require('../utils/counsellorCodeGenerator');
                        user.data.uniqueId = await generateCounsellorCode();
                    } else if (user.model === Student) {
                        const { generateStudentCode } = require('../utils/studentCodeGenerator');
                        user.data.uniqueId = await generateStudentCode();
                    } else if (user.model === AgentStaff) {
                        const { generateStaffCode } = require('../utils/staffCodeGenerator');
                        user.data.uniqueId = await generateStaffCode();
                    }
                }
                await user.model.create(user.data);
                console.log(`✅ Successfully seeded ${user.label}: ${user.data.email} (${user.data.uniqueId})`);
            }
        }

        console.log('\n✨ All seeding operations completed.');
        process.exit(0);
    } catch (error) {
        console.error('❌ Error seeding users:', error);
        process.exit(1);
    }
};

seedUsers();
