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
                    email: 'ritiksainiritiksaini6@gmail.com',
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
                    email: 'contact.ritiksaini@gmail.com',
                    password: '215488084@Temp',
                    name: 'Admin',
                    status: 'active'
                },
                label: 'Admin'
            },
            {
                model: Agent,
                data: {
                    email: 'sachin.britannica@gmail.com',
                    password: 'Sachin@2026',
                    firstName: 'Sachin',
                    lastName: 'Sharma',
                    phone: '9876543210',
                    companyName: 'Britannica',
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
                model: Student,
                data: {
                    email: '4hm3bf4r42@gmail.com',
                    password: 'Faraz@2026',
                    firstName: 'Faraz',
                    lastName: 'Ahmad',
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

        let seededAdminId = null;
        let seededAdminUniqueId = null;

        for (const user of usersToSeed) {
            let existing = await user.model.findOne({ email: user.data.email });
            
            // If email didn't match, check if we should update record by role for singleton users
            if (!existing && user.model === User && (user.data.role === 'SUPER_ADMIN' || user.data.role === 'ADMIN')) {
                // For super admins/admins, if the record email has changed, find by role
                existing = await user.model.findOne({ role: user.data.role });
            }

            if (existing) {
                if (user.data.role === 'SUPER_ADMIN' || user.data.role === 'ADMIN') {
                    existing.set({
                        email: user.data.email, // Explicitly update email if it changed
                        role: user.data.role,
                        password: user.data.password,
                        name: user.data.name,
                        status: user.data.status
                    });
                    await existing.save();
                    if (user.data.role === 'ADMIN') {
                        seededAdminId = existing._id;
                        seededAdminUniqueId = existing.uniqueId;
                    }
                    console.log(`♻️ Updated ${user.label} (Email/Data): ${user.data.email}`);
                } else {
                    if (user.model === User && user.data.role === 'ADMIN') {
                        seededAdminId = existing._id;
                        seededAdminUniqueId = existing.uniqueId;
                    }
                    console.log(`⏩ Skipping ${user.label}: Record with email ${user.data.email} already exists.`);
                }
            } else {
                // If this is a student, associate with seeded admin if available
                if (user.model === Student && seededAdminId) {
                    user.data.addedBy = seededAdminId;
                    user.data.addedByRole = 'ADMIN';
                    user.data.addedByModel = 'User';
                    user.data.referredBy = seededAdminUniqueId; // Associate readable uniqueId
                }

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
                const created = await user.model.create(user.data);
                if (user.model === User && user.data.role === 'ADMIN') {
                    seededAdminId = created._id;
                    seededAdminUniqueId = created.uniqueId;
                }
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
