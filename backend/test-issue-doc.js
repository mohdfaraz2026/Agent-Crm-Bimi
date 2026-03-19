const mongoose = require('mongoose');
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '.env') });

const { Agent, DocumentTemplate, IssuedDocument, User } = require('./src/models');
const issuedDocumentController = require('./src/controllers/issuedDocumentController');

async function test() {
    try {
        await mongoose.connect(process.env.MONGODB_URI);
        console.log('Connected to MongoDB');

        // Find an active agent
        const agent = await Agent.findOne({ status: 'active' });
        if (!agent) {
            console.error('No active agent found');
            process.exit(1);
        }
        console.log('Found agent:', agent.fullName || agent.firstName);

        // Find a template
        const template = await DocumentTemplate.findOne();
        if (!template) {
            console.error('No document template found');
            process.exit(1);
        }
        console.log('Found template:', template.templateName);

        // Find a user (admin)
        const user = await User.findOne({ role: 'SUPER_ADMIN' });
        if (!user) {
            console.error('No Super Admin found');
            process.exit(1);
        }

        // Mock request and response
        const req = {
            body: {
                agentId: agent._id.toString(),
                templateId: template._id.toString(),
                date: new Date().toISOString().split('T')[0],
                issueDocument: true,
                sendInMail: false
            },
            user: { _id: user._id }
        };

        const res = {
            status: (code) => {
                console.log('Status Code:', code);
                return {
                    json: (data) => {
                        console.log('Response JSON:', JSON.stringify(data, null, 2));
                        if (data.success) {
                            console.log('✅ SUCCESS: Document issued successfully');
                        } else {
                            console.log('❌ FAILURE:', data.message);
                        }
                    }
                };
            }
        };

        await issuedDocumentController.issueDocument(req, res);

    } catch (error) {
        console.error('Test failed:', error);
    } finally {
        await mongoose.disconnect();
    }
}

test();
