const { Leaflet, LeafletType, UniversityProgram, BrochureCountry, CustomUniversity, AgentUniversityAssignment } = require('../models');
const ResponseHandler = require('../utils/responseHandler');
const AuditService = require('../services/auditService');
const logger = require('../utils/logger');
const fs = require('fs');
const path = require('path');

const slugify = (text) => {
    return text
        .toString()
        .toLowerCase()
        .trim()
        .replace(/\s+/g, '-')
        .replace(/[^\w-]+/g, '')
        .replace(/--+/g, '-');
};

class LeafletController {
    // ─────────────────────────────────────────
    // STATS (Dashboard Counts)
    // ─────────────────────────────────────────
    static async getStats(req, res) {
        try {
            const [
                totalCountries,
                totalLeafletTypes,
                totalDocuments,
            ] = await Promise.all([
                BrochureCountry.countDocuments(),
                LeafletType.countDocuments(),
                Leaflet.countDocuments(),
            ]);

            return ResponseHandler.success(res, 'Stats retrieved successfully', {
                totalCountries,
                totalLeafletTypes,
                totalDocuments,
            });
        } catch (error) {
            logger.error('Get leaflet stats error', { error: error.message });
            return ResponseHandler.serverError(res, 'Failed to get stats', error);
        }
    }

    // ─────────────────────────────────────────
    // LEAFLET TYPES
    // ─────────────────────────────────────────
    static async getAllLeafletTypes(req, res) {
        try {
            const types = await LeafletType.find().sort({ name: 1 });
            return ResponseHandler.success(res, 'Leaflet types retrieved successfully', types);
        } catch (error) {
            logger.error('Get leaflet types error', { error: error.message });
            return ResponseHandler.serverError(res, 'Failed to get leaflet types', error);
        }
    }

    static async createLeafletType(req, res) {
        try {
            const { name } = req.body;
            const type = await LeafletType.create({ name });

            // Log audit event
            await AuditService.logCreate(
                req.user,
                'LeafletType',
                type._id,
                type.toJSON(),
                req,
                `Leaflet type '${name}' created by ${req.user.name || req.user.email}`
            );

            return ResponseHandler.success(res, 'Leaflet type created successfully', type);
        } catch (error) {
            logger.error('Create leaflet type error', { error: error.message });
            return ResponseHandler.serverError(res, 'Failed to create leaflet type', error);
        }
    }

    static async updateLeafletType(req, res) {
        try {
            const { id } = req.params;
            const { name } = req.body;

            if (name) {
                const existing = await LeafletType.findOne({
                    _id: { $ne: id },
                    name: { $regex: new RegExp(`^${name.trim()}$`, 'i') }
                });
                if (existing) return ResponseHandler.badRequest(res, 'Leaflet type already exists');
            }

            const oldType = await LeafletType.findById(id);
            const type = await LeafletType.findByIdAndUpdate(id, req.body, { new: true });

            // Log audit event
            await AuditService.logUpdate(
                req.user,
                'LeafletType',
                type._id,
                oldType.toJSON(),
                type.toJSON(),
                req,
                `Leaflet type '${type.name}' updated by ${req.user.name || req.user.email}`
            );

            return ResponseHandler.success(res, 'Leaflet type updated successfully', type);
        } catch (error) {
            logger.error('Update leaflet type error', { error: error.message });
            return ResponseHandler.serverError(res, 'Failed to update leaflet type', error);
        }
    }

    static async deleteLeafletType(req, res) {
        try {
            const { id } = req.params;
            const leafletType = await LeafletType.findById(id);
            if (!leafletType) return ResponseHandler.notFound(res, 'Leaflet type not found');

            // Cleanup files associated with this type
            const leaflets = await Leaflet.find({ leaflet_type_id: id });
            for (const leaflet of leaflets) {
                if (leaflet.fileUrl) {
                    try {
                        const normalizedPath = leaflet.fileUrl.startsWith('/uploads/') ? leaflet.fileUrl.replace('/uploads/', '/') : leaflet.fileUrl;
                        const absolutePath = path.join(process.cwd(), 'uploads', normalizedPath);
                        if (fs.existsSync(absolutePath)) {
                            fs.unlinkSync(absolutePath);
                            const parentDir = path.dirname(absolutePath);
                            if (fs.readdirSync(parentDir).length === 0) fs.rmdirSync(parentDir);
                        }
                    } catch (err) { logger.error('File cleanup error during Type deletion', { error: err.message }); }
                }
            }

            await Leaflet.deleteMany({ leaflet_type_id: id });
            await LeafletType.findByIdAndDelete(id);

            // Log audit event
            await AuditService.logDelete(
                req.user,
                'LeafletType',
                leafletType._id,
                leafletType.toJSON(),
                req,
                `Leaflet type '${leafletType.name}' and associated data deleted by ${req.user.name || req.user.email}`
            );

            return ResponseHandler.success(res, 'Leaflet type and associated data deleted');
        } catch (error) {
            logger.error('Delete leaflet type error', { error: error.message });
            return ResponseHandler.serverError(res, 'Failed to delete leaflet type', error);
        }
    }

    // ─────────────────────────────────────────
    // LEAFLETS / DOCUMENTS
    // ─────────────────────────────────────────
    static async getAllLeaflets(req, res) {
        try {
            const leaflets = await Leaflet.find()
                .populate('university_program_id')
                .populate('leaflet_type_id')
                .sort({ createdAt: -1 });
            return ResponseHandler.success(res, 'Leaflets retrieved successfully', leaflets);
        } catch (error) {
            logger.error('Get all leaflets error', { error: error.message });
            return ResponseHandler.serverError(res, 'Failed to get leaflets', error);
        }
    }

    static async getLeafletsByUP(req, res) {
        try {
            const { upId } = req.params;

            if (req.userRole?.toUpperCase() === 'AGENT') {
                const isAssigned = await AgentUniversityAssignment.findOne({ agentId: req.userId, universityId: upId });
                if (!isAssigned) return ResponseHandler.forbidden(res, 'You are not assigned to this university program');
            }

            const leaflets = await Leaflet.find({ university_program_id: upId }).populate('leaflet_type_id');
            return ResponseHandler.success(res, 'Leaflets retrieved successfully', leaflets);
        } catch (error) {
            logger.error('Get leaflets by UP error', { error: error.message });
            return ResponseHandler.serverError(res, 'Failed to get leaflets', error);
        }
    }

    static async getDynamicStoragePath(upId, title) {
        const up = await UniversityProgram.findById(upId);
        const uniSlug = up ? slugify(up.name) : 'university';
        const docSlug = slugify(title || 'leaflet');

        const folderName = `${uniSlug}_${docSlug}`;
        const relativePath = path.join('documents', 'leaflet', folderName);
        const absolutePath = path.join(process.cwd(), 'uploads', relativePath);

        if (!fs.existsSync(absolutePath)) {
            fs.mkdirSync(absolutePath, { recursive: true });
        }

        return {
            relativePath: `/uploads/${relativePath.replace(/\\/g, '/')}`,
            absolutePath
        };
    }

    static async createLeaflet(req, res) {
        try {
            let { upId } = req.params;
            const { leaflet_type_id, upName, upCountry } = req.body;
            const leafletData = { ...req.body };

            // Resolve Custom University if needed (Logic from brochureController)
            if (upId.startsWith('custom_uni_')) {
                const customUniId = upId.replace('custom_uni_', '');
                let customUni = await CustomUniversity.findById(customUniId);
                if (!customUni) return ResponseHandler.notFound(res, 'Custom University not found');

                let existingUP = await UniversityProgram.findOne({
                    name: { $regex: new RegExp(`^${customUni.university_name.trim()}$`, 'i') },
                    country: customUni.country,
                });

                if (!existingUP) {
                    existingUP = await UniversityProgram.create({
                        name: customUni.university_name,
                        country: customUni.country,
                        source: 'custom',
                        externalId: `cu_${customUniId}`,
                    });
                    await BrochureCountry.findOneAndUpdate(
                        { name: new RegExp(`^${customUni.country.trim()}$`, 'i') },
                        { $setOnInsert: { name: customUni.country } },
                        { upsert: true, new: true }
                    );
                }
                upId = existingUP._id;
            }

            leafletData.university_program_id = upId;

            if (req.file) {
                const storageInfo = await LeafletController.getDynamicStoragePath(upId, leafletData.title);
                const extension = path.extname(req.file.originalname);
                let baseFileName = slugify(leafletData.title || 'leaflet');
                let finalFileName = `${baseFileName}${extension}`;
                let finalPath = path.join(storageInfo.absolutePath, finalFileName);

                if (fs.existsSync(finalPath)) {
                    finalFileName = `${baseFileName}_${Date.now()}${extension}`;
                    finalPath = path.join(storageInfo.absolutePath, finalFileName);
                }

                fs.renameSync(req.file.path, finalPath);
                leafletData.fileUrl = `${storageInfo.relativePath}/${finalFileName}`;
                leafletData.name = finalFileName;
                if (!leafletData.url) leafletData.url = leafletData.fileUrl;
            } else if (leafletData.url) {
                leafletData.fileUrl = leafletData.url;
                leafletData.name = leafletData.title || 'Document';
            } else {
                return ResponseHandler.badRequest(res, 'File or URL required');
            }

            const leaflet = await Leaflet.create(leafletData);
            const populated = await Leaflet.findById(leaflet._id)
                .populate('university_program_id')
                .populate('leaflet_type_id');

            // Log audit event
            await AuditService.logCreate(
                req.user,
                'Leaflet',
                populated._id,
                populated.toJSON(),
                req,
                `Leaflet '${populated.title}' uploaded by ${req.user.name || req.user.email}`
            );

            return ResponseHandler.success(res, 'Leaflet uploaded successfully', populated);
        } catch (error) {
            logger.error('Create leaflet error', { error: error.message });
            return ResponseHandler.serverError(res, 'Failed to upload leaflet', error);
        }
    }

    static async updateLeaflet(req, res) {
        try {
            const { id } = req.params;
            const updateData = { ...req.body };

            if (req.file) {
                const existing = await Leaflet.findById(id);
                if (!existing) return ResponseHandler.notFound(res, 'Leaflet not found');

                const storageInfo = await LeafletController.getDynamicStoragePath(existing.university_program_id, updateData.title || existing.title);
                const extension = path.extname(req.file.originalname);
                let finalFileName = `${slugify(updateData.title || existing.title || 'leaflet')}_${Date.now()}${extension}`;
                let finalPath = path.join(storageInfo.absolutePath, finalFileName);

                fs.renameSync(req.file.path, finalPath);
                updateData.fileUrl = `${storageInfo.relativePath}/${finalFileName}`;
                updateData.name = finalFileName;
                if (!updateData.url) updateData.url = updateData.fileUrl;

                if (existing.fileUrl && !existing.fileUrl.startsWith('http')) {
                    try {
                        const normalizedPath = existing.fileUrl.startsWith('/uploads/') ? existing.fileUrl.replace('/uploads/', '/') : existing.fileUrl;
                        const oldPath = path.join(process.cwd(), 'uploads', normalizedPath);
                        if (fs.existsSync(oldPath)) fs.unlinkSync(oldPath);
                    } catch (err) { logger.error('Old file cleanup error', { error: err.message }); }
                }
            }

            const oldLeaflet = await Leaflet.findById(id);
            if (!oldLeaflet) return ResponseHandler.notFound(res, 'Leaflet not found');

            const leaflet = await Leaflet.findByIdAndUpdate(id, updateData, { new: true })
                .populate('university_program_id')
                .populate('leaflet_type_id');
            
            // Log audit event
            await AuditService.logUpdate(
                req.user,
                'Leaflet',
                leaflet._id,
                oldLeaflet.toJSON(),
                leaflet.toJSON(),
                req,
                `Leaflet '${leaflet.title}' updated by ${req.user.name || req.user.email}`
            );

            return ResponseHandler.success(res, 'Leaflet updated successfully', leaflet);
        } catch (error) {
            logger.error('Update leaflet error', { error: error.message });
            return ResponseHandler.serverError(res, 'Failed to update leaflet', error);
        }
    }

    static async deleteLeaflet(req, res) {
        try {
            const { id } = req.params;
            const leaflet = await Leaflet.findById(id);
            if (!leaflet) return ResponseHandler.notFound(res, 'Leaflet not found');

            if (leaflet.fileUrl && !leaflet.fileUrl.startsWith('http')) {
                try {
                    const normalizedPath = leaflet.fileUrl.startsWith('/uploads/') ? leaflet.fileUrl.replace('/uploads/', '/') : leaflet.fileUrl;
                    const absolutePath = path.join(process.cwd(), 'uploads', normalizedPath);
                    if (fs.existsSync(absolutePath)) {
                        fs.unlinkSync(absolutePath);
                        const parentDir = path.dirname(absolutePath);
                        if (fs.readdirSync(parentDir).length === 0) fs.rmdirSync(parentDir);
                    }
                } catch (err) { logger.error('Delete leaflet file error', { error: err.message }); }
            }

            await Leaflet.findByIdAndDelete(id);

            // Log audit event
            await AuditService.logDelete(
                req.user,
                'Leaflet',
                leaflet._id,
                leaflet.toJSON(),
                req,
                `Leaflet '${leaflet.title}' deleted by ${req.user.name || req.user.email}`
            );

            return ResponseHandler.success(res, 'Leaflet deleted successfully');
        } catch (error) {
            logger.error('Delete leaflet error', { error: error.message });
            return ResponseHandler.serverError(res, 'Failed to delete leaflet', error);
        }
    }
}

module.exports = LeafletController;
