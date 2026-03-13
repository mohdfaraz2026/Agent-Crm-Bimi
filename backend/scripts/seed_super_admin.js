require('dotenv').config();
const mongoose = require('mongoose');
const User = require('../src/models/User');

const seedSuperAdmin = async () => {
    try {
        // Connect to MongoDB
        await mongoose.connect(process.env.MONGODB_URI);
        console.log('✅ MongoDB Connected');

        // Super Admin credentials
        const superAdminData = {
            email: 'superadmin@gmail.com',
            password: '0562950@Temp', // Will be automatically hashed by User model pre-save hook
            name: 'Super Admin',
            role: 'SUPER_ADMIN',
            phone: '9999999999',
            status: 'active'
        };

        // Check if super admin already exists
        const existingAdmin = await User.findOne({ email: superAdminData.email });

        if (existingAdmin) {
            console.log('⚠️  Super Admin already exists.');

            // Assign uniqueId only if missing — never overwrite
            if (!existingAdmin.uniqueId) {
                existingAdmin.uniqueId = 'SAD1001';
                await existingAdmin.save();
                console.log('✅ uniqueId assigned: SAD1001');
            } else {
                console.log(`ℹ️  uniqueId already set: ${existingAdmin.uniqueId} — skipping.`);
            }
        } else {
            // Create new super admin with fixed uniqueId
            const newAdmin = new User({ ...superAdminData, uniqueId: 'SAD1001' });
            await newAdmin.save();
            console.log('✅ Super Admin created successfully!');
            console.log('🆔 uniqueId: SAD1001');
        }

        console.log('\n📧 Email:', superAdminData.email);
        console.log('🔑 Password:', superAdminData.password);
        console.log('👤 Role: SUPER_ADMIN\n');

        process.exit(0);
    } catch (error) {
        console.error('❌ Error seeding super admin:', error.message);
        process.exit(1);
    }
};

// Run the seed function
seedSuperAdmin();
