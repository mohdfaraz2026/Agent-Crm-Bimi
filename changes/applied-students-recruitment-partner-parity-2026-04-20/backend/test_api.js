const mongoose = require('mongoose');
const StudentController = require('./src/controllers/studentController');
const { Student } = require('./src/models');
require('dotenv').config();

async function test() {
  await mongoose.connect(process.env.MONGODB_URI);
  console.log('Connected');

  const req = {
    query: { limit: 10 },
    userRole: 'SUPER_ADMIN',
    userId: '65e70868f0b7c93e4492bf18', // Dummy Admin ID
  };

  const res = {
    status: () => res,
    json: (data) => {
      const staffStudents = data.data.students.filter(s => s.addedByDetails?.parentAgent);
      console.log('Students with parent agent:', JSON.stringify(staffStudents, null, 2));
      process.exit(0);
    }
  };

  await StudentController.getAllStudents(req, res);
}

test().catch(err => {
  console.error(err);
  process.exit(1);
});
