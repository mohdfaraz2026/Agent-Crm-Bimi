const mongoose = require('mongoose');
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '../.env') });

const cleanupOrphanedTrash = async () => {
    try {
        console.log('--- Trashed Data Consistency Check Started ---');
        console.log('Connecting to MongoDB...');
        await mongoose.connect(process.env.MONGODB_URI);
        console.log('Connected.');

        const Student = mongoose.connection.collection('students');
        const Agent = mongoose.connection.collection('agents');
        const Application = mongoose.connection.collection('applications');

        // 1. Find all deleted Agents
        console.log('1. Fetching deleted agents...');
        const deletedAgents = await Agent.find({ isDeleted: true }).toArray();
        const deletedAgentIds = deletedAgents.map(a => a._id);
        console.log(`Found ${deletedAgentIds.length} deleted agents.`);

        if (deletedAgentIds.length > 0) {
            // 2. Cleanup Students of deleted Agents
            console.log('2. Cleaning up students of deleted agents...');
            const studentResult = await Student.updateMany(
                { 
                    agentId: { $in: deletedAgentIds }, 
                    isDeleted: { $ne: true } 
                },
                { 
                    $set: { 
                        isDeleted: true, 
                        deletedAt: new Date(),
                        deletedByRole: 'SYSTEM_CLEANUP',
                        deletedByName: 'System Auto-Cleanup'
                    } 
                }
            );
            console.log(`Marked ${studentResult.modifiedCount} orphaned students as deleted.`);

            // 3. Cleanup Applications of deleted Agents
            console.log('3. Cleaning up applications of deleted agents...');
            const appResult = await Application.updateMany(
                { 
                    recruitmentAgentId: { $in: deletedAgentIds }, 
                    isDeleted: { $ne: true } 
                },
                { 
                    $set: { 
                        isDeleted: true, 
                        deletedAt: new Date(),
                        deletedByRole: 'SYSTEM_CLEANUP',
                        deletedByName: 'System Auto-Cleanup'
                    } 
                }
            );
            console.log(`Marked ${appResult.modifiedCount} orphaned applications as deleted.`);
        }

        // 4. Cleanup Applications of deleted Students
        console.log('4. Fetching deleted students...');
        const deletedStudents = await Student.find({ isDeleted: true }).toArray();
        const deletedStudentIds = deletedStudents.map(s => s._id);
        console.log(`Found ${deletedStudentIds.length} deleted students.`);

        if (deletedStudentIds.length > 0) {
            console.log('5. Cleaning up applications of deleted students...');
            const appStudentResult = await Application.updateMany(
                { 
                    studentId: { $in: deletedStudentIds }, 
                    isDeleted: { $ne: true } 
                },
                { 
                    $set: { 
                        isDeleted: true, 
                        deletedAt: new Date(),
                        deletedByRole: 'SYSTEM_CLEANUP',
                        deletedByName: 'System Auto-Cleanup'
                    } 
                }
            );
            console.log(`Marked ${appStudentResult.modifiedCount} orphaned applications (from students) as deleted.`);
        }

        console.log('\n--- Cleanup Complete ---');
        process.exit(0);
    } catch (error) {
        console.error('❌ Error during cleanup:', error);
        process.exit(1);
    }
};

cleanupOrphanedTrash();
