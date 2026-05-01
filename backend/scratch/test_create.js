const mongoose = require('mongoose');
const dotenv = require('dotenv');
dotenv.config();
const connectDB = require('../src/config/database');
const Student = require('../src/models/Student');
const { generateStudentCode } = require('../src/utils/studentCodeGenerator');

async function test() {
    await connectDB();
    try {
        const code = await generateStudentCode();
        console.log('Code generated:', code);

        const student = new Student({
            studentId: code,
            uniqueId: code,
            firstName: 'Test',
            lastName: 'Student',
            email: undefined,
            isCompleted: true,
            isDraft: false,
            addedByRole: 'SUPER_ADMIN',
            addedByModel: 'User'
        });

        await student.save();
        console.log('Student saved successfully!', student._id);
    } catch (err) {
        console.error('Error during test_create:', err);
    } finally {
        await mongoose.connection.close();
    }
}

test();
