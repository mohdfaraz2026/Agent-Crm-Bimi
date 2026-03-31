const { CommissionDocument, UniversityProgram, CustomUniversity, BrochureCountry, AgentUniversityAssignment } = require('../models');
const ResponseHandler = require('../utils/responseHandler');
const AuditService = require('../services/auditService');
const logger = require('../utils/logger');
const path = require('path');
const fs = require('fs');

const slugify = (text) => {
    return text
        .toString()
        .toLowerCase()
        .trim()
        .replace(/\s+/g, '-')
        .replace(/[^\w-]+/g, '')
        .replace(/--+/g, '-');
};

class CommissionDocumentController {
    /**
     * Create/Upload Commission Document
     * POST /api/commission-documents/:upId
     */
    static async uploadDocument(req, res) {
        try {
            let { upId } = req.params;
            const { name, url, upName, upCountry } = req.body;

            // Resolve Custom University ID if prefixed
            if (String(upId).startsWith('custom_uni_')) {
                const customUniId = upId.replace('custom_uni_', '');
                let customUni = await CustomUniversity.findById(customUniId);

                if (!customUni) {
                    return ResponseHandler.notFound(res, 'Custom University not found');
                }

                try {
                    // Find-or-create UniversityProgram record with robust logic
                    const externalId = `cu_${customUniId}`;
                    const uniName = customUni.university_name.trim();
                    const uniCountry = customUni.country.trim();

                    let existingUP = await UniversityProgram.findOne({
                        $or: [
                            { externalId },
                            { name: { $regex: new RegExp(`^${uniName}$`, 'i') }, country: uniCountry }
                        ]
                    });

                    if (!existingUP) {
                        existingUP = await UniversityProgram.create({
                            name: customUni.university_name,
                            country: customUni.country,
                            source: 'custom',
                            externalId,
                        });

                        // Ensure country exists in BrochureCountry for grouping
                        await BrochureCountry.findOneAndUpdate(
                            { name: new RegExp(`^${uniCountry}$`, 'i') },
                            { $setOnInsert: { name: customUni.country } },
                            { upsert: true, new: true }
                        );
                    } else if (!existingUP.externalId) {
                        existingUP.externalId = externalId;
                        if (existingUP.source !== 'custom') existingUP.source = 'custom';
                        await existingUP.save();
                    }
                    upId = existingUP._id;
                } catch (createError) {
                    if (createError.code === 11000) {
                        let fallbackUP = await UniversityProgram.findOne({
                            $or: [
                                { externalId: `cu_${customUniId}` },
                                { name: { $regex: new RegExp(`^${customUni.university_name.trim()}$`, 'i') }, country: customUni.country }
                            ]
                        });
                        if (fallbackUP) upId = fallbackUP._id;
                        else throw createError;
                    } else {
                        throw createError;
                    }
                }
            }

            // Handle file upload
            let fileUrl = '';
            let finalName = name || 'Commission';

            if (!req.file) {
                return ResponseHandler.badRequest(res, 'A physical file is required for commission documents');
            }

            const commissionsDir = path.join(process.cwd(), 'uploads', 'documents', 'commissions');
            if (!fs.existsSync(commissionsDir)) {
                fs.mkdirSync(commissionsDir, { recursive: true });
            }

            const extension = path.extname(req.file.originalname);
            const baseFileName = slugify(finalName);
            let fileName = `${baseFileName}${extension}`;
            let finalPath = path.join(commissionsDir, fileName);

            // Handle filename collisions
            if (fs.existsSync(finalPath)) {
                const timestamp = Date.now();
                fileName = `${baseFileName}_${timestamp}${extension}`;
                finalPath = path.join(commissionsDir, fileName);
            }

            fs.renameSync(req.file.path, finalPath);
            fileUrl = `/uploads/documents/commissions/${fileName}`;
            finalName = fileName; 

            // Check if document already exists for this university with same name
            const existingDoc = await CommissionDocument.findOne({ 
                university_program_id: upId,
                name: name || 'Commission'
            });

            if (existingDoc) {
                // Remove the newly uploaded file since it's a duplicate
                if (fs.existsSync(finalPath)) fs.unlinkSync(finalPath);
                return ResponseHandler.badRequest(res, `A commission document with the name "${name || 'Commission'}" already exists for this university.`);
            }

            // Create new document
            const commissionDoc = await CommissionDocument.create({
                university_program_id: upId,
                name: name || 'Commission',
                fileUrl,
                url: '', 
                status: 'active'
            });

            // Log activity
            await AuditService.logCreate(
                req.user,
                'CommissionDocument',
                commissionDoc._id,
                commissionDoc.toJSON(),
                req,
                `Commission document '${commissionDoc.name}' uploaded for university program ID ${upId} by ${req.user.name || req.user.email}`
            );

            return ResponseHandler.success(res, 'Commission document saved successfully', commissionDoc);
        } catch (error) {
            logger.error('Upload commission document error', { error: error.message, stack: error.stack });
            return ResponseHandler.serverError(res, `Failed to upload commission document: ${error.message}`, error);
        }
    }

    /**
     * Get all commission documents
     * GET /api/commission-documents
     */
    static async getAllDocuments(req, res) {
        try {
            const { country, university_program_id } = req.query;
            const filter = {};

            // Normalize role for comparison
            const role = req.userRole?.toUpperCase();

            // If user is an agent, only show documents for assigned universities
            if (role === 'AGENT' || role === 'AGENT_STAFF') {
                const agentId = role === 'AGENT' ? req.userId : req.user.agent_id;

                if (!agentId) {
                    return ResponseHandler.success(res, 'No agent association found', []);
                }

                const assignments = await AgentUniversityAssignment.find({ agentId });
                const assignedUPIds = assignments.map(a => a.universityId.toString());

                if (assignedUPIds.length === 0) {
                    return ResponseHandler.success(res, 'No assigned universities found', []);
                }

                filter.university_program_id = { $in: assignedUPIds };
            }

            if (university_program_id) {
                // If university_program_id is provided, check if it's within assigned ones for agents
                if (filter.university_program_id?.$in) {
                    if (!filter.university_program_id.$in.includes(university_program_id.toString())) {
                        return ResponseHandler.success(res, 'University not assigned', []);
                    }
                }
                filter.university_program_id = university_program_id;
            }

            let documents = await CommissionDocument.find(filter)
                .populate('university_program_id')
                .sort({ createdAt: -1 });

            // Post-query filtering for country if needed
            if (country) {
                documents = documents.filter(doc =>
                    doc.university_program_id &&
                    doc.university_program_id.country &&
                    doc.university_program_id.country.toLowerCase() === country.toLowerCase()
                );
            }

            logger.info('Commission documents retrieved', { count: documents.length });
            return ResponseHandler.success(res, 'Commission documents retrieved', documents);
        } catch (error) {
            logger.error('Get commission documents error', { error: error.message, stack: error.stack });
            return ResponseHandler.serverError(res, 'Failed to get commission documents', error);
        }
    }

    /**
     * Delete commission document
     * DELETE /api/commission-documents/:id
     */
    static async deleteDocument(req, res) {
        try {
            const { id } = req.params;
            const doc = await CommissionDocument.findById(id);

            if (!doc) {
                return ResponseHandler.notFound(res, 'Document not found');
            }

            // Delete physical file if exists
            if (doc.fileUrl) {
                const filePath = path.join(process.cwd(), doc.fileUrl);
                if (fs.existsSync(filePath)) {
                    fs.unlinkSync(filePath);
                }
            }

            await doc.deleteOne();

            // Log activity
            await AuditService.logDelete(
                req.user,
                'CommissionDocument',
                id,
                doc.toJSON(),
                req,
                `Commission document '${doc.name}' deleted for university program ID ${doc.university_program_id} by ${req.user.name || req.user.email}`
            );

            return ResponseHandler.success(res, 'Document deleted successfully');
        } catch (error) {
            logger.error('Delete commission document error', { error: error.message });
            return ResponseHandler.serverError(res, 'Failed to delete commission document', error);
        }
    }
}

module.exports = CommissionDocumentController;
