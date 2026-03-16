const mongoose = require('mongoose');
const fs = require('fs');
const path = require('path');
require('dotenv').config();

// Ensure we are in the backend directory for relative paths to work during execution if called from root
process.chdir(path.join(__dirname, '../..'));

const Agent = require('../models/Agent');
const Student = require('../models/Student');
const Brochure = require('../models/Brochure');
const Leaflet = require('../models/Leaflet');

// Replicate sanitize logic used in old storageService
const sanitize = (str) => {
    if (!str) return '';
    return str.toLowerCase().replace(/[^a-z0-9]/g, '_').replace(/_+/g, '_');
};

const migrate = async () => {
    try {
        const mongoUri = process.env.MONGODB_URI || 'mongodb://localhost:27017/university-crm';
        await mongoose.connect(mongoUri);
        console.log('Connected to MongoDB');

        // 1. Migrate Agents
        const agents = await Agent.find({});
        console.log(`Migrating ${agents.length} agents...`);
        for (const agent of agents) {
            if (agent.documents && agent.documents.size > 0) {
                const entityName = sanitize(agent.firstName + ' ' + agent.lastName);
                const uniqueIdentifier = agent.email ? sanitize(agent.email) : agent._id.toString();
                const oldFolderName = `${entityName}_${uniqueIdentifier}`;
                const newFolderName = agent._id.toString();
                
                const baseDir = path.join(process.cwd(), 'uploads/documents/agents');
                const oldDirPath = path.join(baseDir, oldFolderName);
                const newDirPath = path.join(baseDir, newFolderName);

                if (fs.existsSync(oldDirPath)) {
                    if (oldDirPath !== newDirPath) {
                        // Merge if new dir already exists, otherwise rename
                        if (fs.existsSync(newDirPath)) {
                            console.log(`New directory ${newFolderName} already exists. Merging contents...`);
                            const files = fs.readdirSync(oldDirPath);
                            for (const file of files) {
                                fs.renameSync(path.join(oldDirPath, file), path.join(newDirPath, file));
                            }
                            fs.rmdirSync(oldDirPath);
                        } else {
                            fs.renameSync(oldDirPath, newDirPath);
                        }
                        console.log(`Moved agent folder: ${oldFolderName} -> ${newFolderName}`);
                    }
                }

                // Update paths in DB
                let modified = false;
                for (const [key, oldPath] of agent.documents) {
                    if (oldPath && typeof oldPath === 'string') {
                         // Normalize path to start with 'uploads/' and use the right folder name
                         const filename = path.basename(oldPath);
                         const newPath = `uploads/documents/agents/${newFolderName}/${filename}`;
                         if (agent.documents.get(key) !== newPath) {
                            agent.documents.set(key, newPath);
                            modified = true;
                         }
                    }
                }
                if (modified) {
                    agent.markModified('documents');
                    await agent.save();
                    console.log(`Updated DB paths for agent: ${agent.email}`);
                }
            }
        }

        // 2. Migrate Students
        const students = await Student.find({});
        console.log(`Migrating ${students.length} students...`);
        for (const student of students) {
            if (student.documents && student.documents.size > 0) {
                const entityName = sanitize(student.firstName + ' ' + student.lastName);
                const uniqueIdentifier = student.email ? sanitize(student.email) : student._id.toString();
                const oldFolderName = `${entityName}_${uniqueIdentifier}`;
                const newFolderName = student._id.toString();
                
                const baseDir = path.join(process.cwd(), 'uploads/documents/students');
                const oldDirPath = path.join(baseDir, oldFolderName);
                const newDirPath = path.join(baseDir, newFolderName);

                if (fs.existsSync(oldDirPath)) {
                    if (oldDirPath !== newDirPath) {
                         if (fs.existsSync(newDirPath)) {
                            const files = fs.readdirSync(oldDirPath);
                            for (const file of files) {
                                fs.renameSync(path.join(oldDirPath, file), path.join(newDirPath, file));
                            }
                            fs.rmdirSync(oldDirPath);
                        } else {
                            fs.renameSync(oldDirPath, newDirPath);
                        }
                        console.log(`Moved student folder: ${oldFolderName} -> ${newFolderName}`);
                    }
                }

                // Update paths in DB
                let modified = false;
                for (const [key, oldPath] of student.documents) {
                    if (oldPath && typeof oldPath === 'string') {
                         const filename = path.basename(oldPath);
                         const newPath = `uploads/documents/students/${newFolderName}/${filename}`;
                         if (student.documents.get(key) !== newPath) {
                            student.documents.set(key, newPath);
                            modified = true;
                         }
                    }
                }
                if (modified) {
                    student.markModified('documents');
                    await student.save();
                    console.log(`Updated DB paths for student: ${student.email}`);
                }
            }
        }

        // 3. Normalize Brochures
        const brochures = await Brochure.find({});
        console.log(`Normalizing ${brochures.length} brochures...`);
        for (const brochure of brochures) {
            if (brochure.fileUrl) {
                // Remove leading slashes and redundant 'uploads'
                let cleanUrl = brochure.fileUrl.replace(/^\/*/, '').replace(/^uploads\/*/, '');
                const newUrl = `uploads/${cleanUrl}`;
                if (brochure.fileUrl !== newUrl) {
                    brochure.fileUrl = newUrl;
                    await brochure.save();
                }
            }
        }

        // 4. Normalize Leaflets
        const leaflets = await Leaflet.find({});
        console.log(`Normalizing ${leaflets.length} leaflets...`);
        for (const leaflet of leaflets) {
            if (leaflet.fileUrl) {
                let cleanUrl = leaflet.fileUrl.replace(/^\/*/, '').replace(/^uploads\/*/, '');
                const newUrl = `uploads/${cleanUrl}`;
                if (leaflet.fileUrl !== newUrl) {
                    leaflet.fileUrl = newUrl;
                    await leaflet.save();
                }
            }
        }

        console.log('Migration completed successfully!');
        process.exit(0);
    } catch (err) {
        console.error('Migration failed:', err);
        process.exit(1);
    }
};

migrate();
