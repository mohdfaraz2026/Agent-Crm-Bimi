require('dotenv').config();
const mongoose = require('mongoose');
const User = require('../src/models/User');

const seedAdmin = async () => {
    try {
        // Connect to MongoDB
        await mongoose.connect(process.env.MONGODB_URI);
        console.log('✅ MongoDB Connected');

        // Admin credentials
        const adminData = {
            email: 'admin@gmail.com',
            password: '0562950@Temp', // Will be automatically hashed by User model pre-save hook
            name: 'Admin',
            role: 'ADMIN',
            phone: '9999999998',
            status: 'active'
        };

        // Check if admin already exists
        const existingAdmin = await User.findOne({ email: adminData.email });

        if (existingAdmin) {
            console.log('⚠️  Admin already exists.');

            // Assign uniqueId only if missing — never overwrite
            if (!existingAdmin.uniqueId) {
                existingAdmin.uniqueId = 'ADM1001';
                await existingAdmin.save();
                console.log('✅ uniqueId assigned: ADM1001');
            } else {
                console.log(`ℹ️  uniqueId already set: ${existingAdmin.uniqueId} — skipping.`);
            }
        } else {
            // Create new admin with fixed uniqueId
            const newAdmin = new User({ ...adminData, uniqueId: 'ADM1001' });
            await newAdmin.save();
            console.log('✅ Admin created successfully!');
            console.log('🆔 uniqueId: ADM1001');
        }

        console.log('\n📧 Email:', adminData.email);
        console.log('🔑 Password:', adminData.password);
        console.log('👤 Role: ADMIN\n');

        process.exit(0);
    } catch (error) {
        console.error('❌ Error seeding admin:', error.message);
        process.exit(1);
    }
};

// Run the seed function
seedAdmin();
