require('dotenv').config();
const connectDB = require('../src/config/database');
const Counsellor = require('../src/models/Counsellor');
const { generateCounsellorCode } = require('../src/utils/counsellorCodeGenerator');

const COUNSELLOR_EMAIL = 'counsellor@gmail.com';
const COUNSELLOR_PASSWORD = '215488084@Temp';

const seedCounsellor = async () => {
  try {
    await connectDB();
    console.log('✅ MongoDB Connected');

    const existingCounsellor = await Counsellor.findOne({ email: COUNSELLOR_EMAIL });

    if (existingCounsellor) {
      if (!existingCounsellor.uniqueId) {
        existingCounsellor.uniqueId = await generateCounsellorCode();
      }

      existingCounsellor.password = COUNSELLOR_PASSWORD;
      existingCounsellor.firstName = existingCounsellor.firstName || 'Academic';
      existingCounsellor.lastName = existingCounsellor.lastName || 'Counsellor';
      existingCounsellor.phone = existingCounsellor.phone || '9876543211';
      existingCounsellor.companyName = existingCounsellor.companyName || 'Academic Experts';
      existingCounsellor.companyType = existingCounsellor.companyType || 'Counselling Firm';
      existingCounsellor.establishedYear = existingCounsellor.establishedYear || 2024;
      existingCounsellor.status = 'active';
      existingCounsellor.approvalStatus = 'approved';
      existingCounsellor.canLogin = true;
      existingCounsellor.isPasswordSet = true;
      existingCounsellor.termsAccepted = true;
      existingCounsellor.dataConsent = true;
      existingCounsellor.termsAcceptedAt = existingCounsellor.termsAcceptedAt || new Date();
      existingCounsellor.dataConsentAt = existingCounsellor.dataConsentAt || new Date();

      await existingCounsellor.save();
      console.log('✅ Existing counsellor updated successfully.');
      console.log(`🆔 uniqueId: ${existingCounsellor.uniqueId}`);
    } else {
      const uniqueId = await generateCounsellorCode();
      const counsellor = await Counsellor.create({
        email: COUNSELLOR_EMAIL,
        password: COUNSELLOR_PASSWORD,
        uniqueId,
        firstName: 'Academic',
        lastName: 'Counsellor',
        phone: '9876543211',
        companyName: 'Academic Experts',
        companyType: 'Counselling Firm',
        establishedYear: 2024,
        status: 'active',
        approvalStatus: 'approved',
        canLogin: true,
        isPasswordSet: true,
        termsAccepted: true,
        dataConsent: true,
        termsAcceptedAt: new Date(),
        dataConsentAt: new Date()
      });

      console.log('✅ Counsellor created successfully.');
      console.log(`🆔 uniqueId: ${counsellor.uniqueId}`);
    }

    console.log('\n📧 Email:', COUNSELLOR_EMAIL);
    console.log('🔑 Password:', COUNSELLOR_PASSWORD);
    console.log('👤 Role: COUNSELLOR\n');
    process.exit(0);
  } catch (error) {
    console.error('❌ Error seeding counsellor:', error.message);
    process.exit(1);
  }
};

seedCounsellor();
