const mongoose = require('mongoose');
const { addBulkAgentJob } = require('./src/services/bulkUploadQueue');
const BulkAgentEmailJob = require('./src/models/BulkAgentEmailJob');
require('dotenv').config();

async function testQueue() {
  await mongoose.connect(process.env.MONGODB_URI);
  
  // Clean up old
  await BulkAgentEmailJob.deleteMany({});
  
  const emailJob = await BulkAgentEmailJob.create({
    createdBy: new mongoose.Types.ObjectId(),
    totalEmails: 1,
    sentCount: 0,
    failedCount: 0,
    emailFailedCount: 0,
    pendingCount: 1,
    skippedCount: 0,
    intervalMinutes: 1,
    status: 'pending',
    recipients: [{
       email: 'test@example.com',
       name: 'Test',
       status: 'pending'
    }]
  });

  console.log('Sending to queue...');
  
  // Delay 5 seconds for test
  await addBulkAgentJob(
    `test-${Date.now()}`,
    { agentData: { name: 'Test', email: 'test@example.com', phone: '1234567890' }, emailJobId: emailJob._id.toString(), email: 'test@example.com', name: 'Test' },
    5000 
  );

  console.log('Queued. Waiting 10 seconds to see if it processes...');
  setTimeout(() => process.exit(0), 10000);
}
testQueue();
