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

const resolveUploadAbsolutePath = (fileUrl) => {
    if (!fileUrl || typeof fileUrl !== 'string') return null;
    if (/^https?:\/\//i.test(fileUrl)) return null;

    const normalized = fileUrl.replace(/\\/g, '/').replace(/^\/+/, '');
    const relative = normalized.startsWith('uploads/')
        ? normalized.slice('uploads/'.length)
        : normalized;

    return path.join(process.cwd(), 'uploads', relative);
};

const isTrashViewRequested = (value) => String(value).toLowerCase() === 'true';

const ensureTrashAccess = (req, res, isTrashView) => {
    if (isTrashView && req.userRole !== 'SUPER_ADMIN') {
        ResponseHandler.forbidden(res, 'Only super admin can access leaflet trash');
        return false;
    }
    return true;
};

const getActorDisplayName = (user) => {
    if (!user || typeof user !== 'object') return 'User';
    const fullName = [user.firstName, user.lastName].filter(Boolean).join(' ').trim();
    return user.name || user.fullName || fullName || user.email || 'User';
};

const getDeleteMeta = (req) => ({
    isDeleted: true,
    deletedAt: new Date(),
    deletedById: req.userId,
    deletedByRole: req.userRole,
    deletedByName: getActorDisplayName(req.user),
});

const clearDeleteMeta = () => ({
    isDeleted: false,
    deletedAt: null,
    deletedById: null,
    deletedByRole: null,
    deletedByName: null,
});

const softDeleteDocument = async (doc, req) => {
    if (doc.isDeleted) return;
    Object.assign(doc, getDeleteMeta(req));
    await doc.save();
};

const softDeleteMany = async (Model, query, req) => {
    const result = await Model.updateMany(
        { ...query, isDeleted: { $ne: true } },
        { $set: getDeleteMeta(req) }
    );
    return result.modifiedCount || 0;
};

const restoreDeletedDocument = async (doc) => {
    Object.assign(doc, clearDeleteMeta());
    await doc.save();
};

const hasActive = async (Model, query) => (
    (await Model.countDocuments({ ...query, isDeleted: { $ne: true } })) > 0
);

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
                BrochureCountry.countDocuments({ isDeleted: { $ne: true } }),
                LeafletType.countDocuments({ isDeleted: { $ne: true } }),
                Leaflet.countDocuments({ isDeleted: { $ne: true } }),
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
            const { onlyDeleted = 'false' } = req.query;
            const isTrashView = isTrashViewRequested(onlyDeleted);
            if (!ensureTrashAccess(req, res, isTrashView)) return;

            const types = await LeafletType.find({
                isDeleted: isTrashView ? true : { $ne: true },
            }).sort({ name: 1 });
            return ResponseHandler.success(res, 'Leaflet types retrieved successfully', types);
        } catch (error) {
            logger.error('Get leaflet types error', { error: error.message });
            return ResponseHandler.serverError(res, 'Failed to get leaflet types', error);
        }
    }

    static async createLeafletType(req, res) {
        try {
            const trimmedName = String(req.body?.name || '').trim();
            if (!trimmedName) return ResponseHandler.badRequest(res, 'Type name is required');

            const existing = await LeafletType.findOne({
                name: { $regex: new RegExp(`^${trimmedName}$`, 'i') },
                isDeleted: { $ne: true },
            });
            if (existing) return ResponseHandler.badRequest(res, 'Leaflet type already exists');

            const type = await LeafletType.create({ name: trimmedName });

            await AuditService.logCreate(
                req.user,
                'LeafletType',
                type._id,
                type.toJSON(),
                req,
                `Leaflet type '${trimmedName}' created by ${req.user.name || req.user.email}`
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

            const oldType = await LeafletType.findById(id);
            if (!oldType || oldType.isDeleted) return ResponseHandler.notFound(res, 'Leaflet type not found');

            if (name) {
                const existing = await LeafletType.findOne({
                    _id: { $ne: id },
                    name: { $regex: new RegExp(`^${name.trim()}$`, 'i') },
                    isDeleted: { $ne: true },
                });
                if (existing) return ResponseHandler.badRequest(res, 'Leaflet type already exists');
            }

            const type = await LeafletType.findByIdAndUpdate(id, req.body, { new: true });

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
            if (leafletType.isDeleted) return ResponseHandler.badRequest(res, 'Leaflet type already in trash');

            const cascadedLeaflets = await softDeleteMany(
                Leaflet,
                {
                    $or: [
                        { leaflet_type_id: id },
                        { document_type: leafletType.name },
                    ],
                },
                req
            );
            await softDeleteDocument(leafletType, req);

            await AuditService.logDelete(
                req.user,
                'LeafletType',
                leafletType._id,
                leafletType.toJSON(),
                req,
                `Leaflet type '${leafletType.name}' moved to trash by ${req.user.name || req.user.email} (cascade leaflets: ${cascadedLeaflets})`
            );

            return ResponseHandler.success(res, 'Leaflet type moved to trash successfully', { cascadedLeaflets });
        } catch (error) {
            logger.error('Delete leaflet type error', { error: error.message });
            return ResponseHandler.serverError(res, 'Failed to delete leaflet type', error);
        }
    }

    static async restoreLeafletType(req, res) {
        try {
            const { id } = req.params;
            const leafletType = await LeafletType.findOne({ _id: id, isDeleted: true });
            if (!leafletType) return ResponseHandler.notFound(res, 'Leaflet type not found in trash');

            const activeDuplicate = await LeafletType.findOne({
                _id: { $ne: id },
                name: { $regex: new RegExp(`^${leafletType.name}$`, 'i') },
                isDeleted: { $ne: true },
            });
            if (activeDuplicate) {
                return ResponseHandler.badRequest(res, 'An active leaflet type with same name already exists');
            }

            const oldData = leafletType.toJSON();
            await restoreDeletedDocument(leafletType);

            await AuditService.logUpdate(
                req.user,
                'LeafletType',
                leafletType._id,
                oldData,
                leafletType.toJSON(),
                req,
                `Leaflet type '${leafletType.name}' restored from trash by ${req.user.name || req.user.email}`
            );

            return ResponseHandler.success(res, 'Leaflet type restored', leafletType);
        } catch (error) {
            logger.error('Restore leaflet type error', { error: error.message });
            return ResponseHandler.serverError(res, 'Failed to restore leaflet type', error);
        }
    }

    static async permanentlyDeleteLeafletType(req, res) {
        try {
            const { id } = req.params;
            const leafletType = await LeafletType.findOne({ _id: id, isDeleted: true });
            if (!leafletType) return ResponseHandler.notFound(res, 'Leaflet type not found in trash');

            const hasActiveLeaflets = await hasActive(Leaflet, {
                $or: [
                    { leaflet_type_id: id },
                    { document_type: leafletType.name },
                ],
            });
            if (hasActiveLeaflets) {
                return ResponseHandler.badRequest(res, 'Cannot permanently delete type while active linked leaflets exist');
            }

            const oldData = leafletType.toJSON();
            const leafletsToDelete = await Leaflet.find({
                isDeleted: true,
                $or: [
                    { leaflet_type_id: id },
                    { document_type: leafletType.name },
                ],
            });

            for (const leaflet of leafletsToDelete) {
                if (leaflet.fileUrl && !/^https?:\/\//i.test(leaflet.fileUrl)) {
                    try {
                        const absolutePath = resolveUploadAbsolutePath(leaflet.fileUrl);
                        if (absolutePath && fs.existsSync(absolutePath)) {
                            fs.unlinkSync(absolutePath);
                            const parentDir = path.dirname(absolutePath);
                            if (fs.existsSync(parentDir) && fs.readdirSync(parentDir).length === 0) fs.rmdirSync(parentDir);
                        }
                    } catch (err) {
                        logger.error('File cleanup error during leaflet type permanent deletion', { error: err.message });
                    }
                }
            }

            await Leaflet.deleteMany({
                isDeleted: true,
                $or: [
                    { leaflet_type_id: id },
                    { document_type: leafletType.name },
                ],
            });
            await LeafletType.deleteOne({ _id: id });

            await AuditService.logDelete(
                req.user,
                'LeafletType',
                leafletType._id,
                oldData,
                req,
                `Leaflet type '${leafletType.name}' permanently deleted from trash by ${req.user.name || req.user.email}`
            );

            return ResponseHandler.success(res, 'Leaflet type permanently deleted');
        } catch (error) {
            logger.error('Permanently delete leaflet type error', { error: error.message });
            return ResponseHandler.serverError(res, 'Failed to permanently delete leaflet type', error);
        }
    }

    // ─────────────────────────────────────────
    // LEAFLETS / DOCUMENTS
    // ─────────────────────────────────────────
    static async getAllLeaflets(req, res) {
        try {
            const { onlyDeleted = 'false' } = req.query;
            const isTrashView = isTrashViewRequested(onlyDeleted);
            if (!ensureTrashAccess(req, res, isTrashView)) return;

            const leaflets = await Leaflet.find({
                isDeleted: isTrashView ? true : { $ne: true },
            })
                .populate({ path: 'university_program_id', match: { isDeleted: { $ne: true } } })
                .populate({ path: 'leaflet_type_id', match: { isDeleted: { $ne: true } } })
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

            const leaflets = await Leaflet.find({
                university_program_id: upId,
                isDeleted: { $ne: true },
            }).populate({ path: 'leaflet_type_id', match: { isDeleted: { $ne: true } } });
            return ResponseHandler.success(res, 'Leaflets retrieved successfully', leaflets);
        } catch (error) {
            logger.error('Get leaflets by UP error', { error: error.message });
            return ResponseHandler.serverError(res, 'Failed to get leaflets', error);
        }
    }

    static async getDynamicStoragePath(upId, title) {
        const up = await UniversityProgram.findOne({ _id: upId, isDeleted: { $ne: true } });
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
            absolutePath,
        };
    }

    static async createLeaflet(req, res) {
        try {
            let { upId } = req.params;
            const { leaflet_type_id } = req.body;
            const leafletData = { ...req.body };

            if (upId.startsWith('custom_uni_')) {
                const customUniId = upId.replace('custom_uni_', '');
                const customUni = await CustomUniversity.findOne({ _id: customUniId, isDeleted: { $ne: true } });
                if (!customUni) return ResponseHandler.notFound(res, 'Custom University not found');

                let existingUP = await UniversityProgram.findOne({
                    name: { $regex: new RegExp(`^${customUni.university_name.trim()}$`, 'i') },
                    country: customUni.country,
                    isDeleted: { $ne: true },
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

            const up = await UniversityProgram.findOne({ _id: upId, isDeleted: { $ne: true } });
            if (!up) return ResponseHandler.notFound(res, 'University program not found');

            if (leaflet_type_id) {
                const type = await LeafletType.findOne({ _id: leaflet_type_id, isDeleted: { $ne: true } });
                if (!type) return ResponseHandler.badRequest(res, 'Selected leaflet type not found or deleted');
            }

            leafletData.university_program_id = upId;

            if (req.file) {
                const storageInfo = await LeafletController.getDynamicStoragePath(upId, leafletData.title);
                const extension = path.extname(req.file.originalname);
                const baseFileName = slugify(leafletData.title || 'leaflet');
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
            const oldLeaflet = await Leaflet.findById(id);
            if (!oldLeaflet || oldLeaflet.isDeleted) return ResponseHandler.notFound(res, 'Leaflet not found');

            if (updateData.leaflet_type_id) {
                const type = await LeafletType.findOne({ _id: updateData.leaflet_type_id, isDeleted: { $ne: true } });
                if (!type) return ResponseHandler.badRequest(res, 'Selected leaflet type not found or deleted');
            }

            if (req.file) {
                const storageInfo = await LeafletController.getDynamicStoragePath(oldLeaflet.university_program_id, updateData.title || oldLeaflet.title);
                const extension = path.extname(req.file.originalname);
                const finalFileName = `${slugify(updateData.title || oldLeaflet.title || 'leaflet')}_${Date.now()}${extension}`;
                const finalPath = path.join(storageInfo.absolutePath, finalFileName);

                fs.renameSync(req.file.path, finalPath);
                updateData.fileUrl = `${storageInfo.relativePath}/${finalFileName}`;
                updateData.name = finalFileName;
                if (!updateData.url) updateData.url = updateData.fileUrl;

                if (oldLeaflet.fileUrl && !oldLeaflet.fileUrl.startsWith('http')) {
                    try {
                        const oldPath = resolveUploadAbsolutePath(oldLeaflet.fileUrl);
                        if (oldPath && fs.existsSync(oldPath)) fs.unlinkSync(oldPath);
                    } catch (err) {
                        logger.error('Old file cleanup error', { error: err.message });
                    }
                }
            }

            const leaflet = await Leaflet.findByIdAndUpdate(id, updateData, { new: true })
                .populate('university_program_id')
                .populate('leaflet_type_id');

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
            if (leaflet.isDeleted) return ResponseHandler.badRequest(res, 'Leaflet already in trash');

            await softDeleteDocument(leaflet, req);

            await AuditService.logDelete(
                req.user,
                'Leaflet',
                leaflet._id,
                leaflet.toJSON(),
                req,
                `Leaflet '${leaflet.title}' moved to trash by ${req.user.name || req.user.email}`
            );

            return ResponseHandler.success(res, 'Leaflet moved to trash successfully');
        } catch (error) {
            logger.error('Delete leaflet error', { error: error.message });
            return ResponseHandler.serverError(res, 'Failed to delete leaflet', error);
        }
    }

    static async restoreLeaflet(req, res) {
        try {
            const { id } = req.params;
            const leaflet = await Leaflet.findOne({ _id: id, isDeleted: true });
            if (!leaflet) return ResponseHandler.notFound(res, 'Leaflet not found in trash');

            const up = await UniversityProgram.findOne({ _id: leaflet.university_program_id, isDeleted: { $ne: true } });
            if (!up) {
                return ResponseHandler.badRequest(res, 'Cannot restore leaflet because parent university is deleted');
            }

            if (leaflet.leaflet_type_id) {
                const type = await LeafletType.findOne({ _id: leaflet.leaflet_type_id, isDeleted: { $ne: true } });
                if (!type) {
                    return ResponseHandler.badRequest(res, 'Cannot restore leaflet because parent leaflet type is deleted');
                }
            }

            const oldData = leaflet.toJSON();
            await restoreDeletedDocument(leaflet);

            await AuditService.logUpdate(
                req.user,
                'Leaflet',
                leaflet._id,
                oldData,
                leaflet.toJSON(),
                req,
                `Leaflet '${leaflet.title}' restored from trash by ${req.user.name || req.user.email}`
            );

            return ResponseHandler.success(res, 'Leaflet restored', leaflet);
        } catch (error) {
            logger.error('Restore leaflet error', { error: error.message });
            return ResponseHandler.serverError(res, 'Failed to restore leaflet', error);
        }
    }

    static async permanentlyDeleteLeaflet(req, res) {
        try {
            const { id } = req.params;
            const leaflet = await Leaflet.findOne({ _id: id, isDeleted: true });
            if (!leaflet) return ResponseHandler.notFound(res, 'Leaflet not found in trash');
            const oldData = leaflet.toJSON();

            if (leaflet.fileUrl && !leaflet.fileUrl.startsWith('http')) {
                try {
                    const absolutePath = resolveUploadAbsolutePath(leaflet.fileUrl);
                    if (absolutePath && fs.existsSync(absolutePath)) {
                        fs.unlinkSync(absolutePath);
                        const parentDir = path.dirname(absolutePath);
                        if (fs.existsSync(parentDir) && fs.readdirSync(parentDir).length === 0) fs.rmdirSync(parentDir);
                    }
                } catch (err) {
                    logger.error('Delete leaflet file error', { error: err.message });
                }
            }

            await Leaflet.deleteOne({ _id: id });

            await AuditService.logDelete(
                req.user,
                'Leaflet',
                leaflet._id,
                oldData,
                req,
                `Leaflet '${leaflet.title}' permanently deleted from trash by ${req.user.name || req.user.email}`
            );

            return ResponseHandler.success(res, 'Leaflet permanently deleted');
        } catch (error) {
            logger.error('Permanently delete leaflet error', { error: error.message });
            return ResponseHandler.serverError(res, 'Failed to permanently delete leaflet', error);
        }
    }
}

module.exports = LeafletController;
