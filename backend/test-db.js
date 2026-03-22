const mongoose = require('mongoose');
const BulkAgentEmailJob = require('./src/models/BulkAgentEmailJob');
require('dotenv').config();

async function checkJobs() {
  await mongoose.connect(process.env.MONGODB_URI);
  const jobs = await BulkAgentEmailJob.find().sort({ createdAt: -1 }).limit(2);
  console.log(JSON.stringify(jobs, null, 2));
  process.exit(0);
}
checkJobs();
