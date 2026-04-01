const { BrochureCountry, BrochureType, BrochureCategory, UniversityProgram, Brochure, AgentUniversityAssignment, EduProgram, CustomUniversity } = require('../models');
const ResponseHandler = require('../utils/responseHandler');
const AuditService = require('../services/auditService');
const logger = require('../utils/logger');
const ExternalApiService = require('../services/externalApiService');
const fs = require('fs');
const path = require('path');
const moment = require('moment');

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

const isMultipleUniversityEnabled = () =>
    (process.env.MULTIPLE_UNIVERSITY || '').toString().trim().toLowerCase() === 'true';

const isTrashViewRequested = (value) => String(value).toLowerCase() === 'true';

const ensureTrashAccess = (req, res, isTrashView) => {
    if (isTrashView && req.userRole !== 'SUPER_ADMIN') {
        ResponseHandler.forbidden(res, 'Only super admin can access brochure trash');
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

class BrochureController {
    // Flag to enable/disable Search-and-Apply API integration
    static API_ENABLED = true;

    // ─────────────────────────────────────────
    // FRONTEND CONFIG
    // ─────────────────────────────────────────
    static async getConfig(req, res) {
        return ResponseHandler.success(res, 'Config fetched', {
            apiEnabled: BrochureController.API_ENABLED
        });
    }

    // ─────────────────────────────────────────
    // STATS (Dashboard Counts)
    // ─────────────────────────────────────────
    static async getStats(req, res) {
        try {
            const [
                totalCountries,
                totalUniversities,
                totalCategories,
                totalBrochureTypes,
                totalDocuments,
                totalFeeDocuments,
                totalPrograms,
            ] = await Promise.all([
                BrochureCountry.countDocuments({ isDeleted: { $ne: true } }),
                UniversityProgram.countDocuments({ isDeleted: { $ne: true } }),
                BrochureCategory.countDocuments({ isDeleted: { $ne: true } }),
                BrochureType.countDocuments({ isDeleted: { $ne: true } }),
                Brochure.countDocuments({ isDeleted: { $ne: true } }),
                Brochure.countDocuments({ document_type: 'fee', isDeleted: { $ne: true } }),
                EduProgram.countDocuments({ isDeleted: { $ne: true } }),
            ]);

            return ResponseHandler.success(res, 'Stats retrieved successfully', {
                totalCountries,
                totalUniversities,
                totalCategories,
                totalBrochureTypes,
                totalDocuments,
                totalFeeDocuments,
                totalPrograms,
            });
        } catch (error) {
            logger.error('Get stats error', { error: error.message });
            return ResponseHandler.serverError(res, 'Failed to get stats', error);
        }
    }

    // ─────────────────────────────────────────
    // BROCHURE TYPES
    // ─────────────────────────────────────────
    static async getAllBrochureTypes(req, res) {
        try {
            const { onlyDeleted = 'false' } = req.query;
            const isTrashView = isTrashViewRequested(onlyDeleted);
            if (!ensureTrashAccess(req, res, isTrashView)) return;

            const types = await BrochureType.find({
                isDeleted: isTrashView ? true : { $ne: true },
            }).sort({ name: 1 });

            const typesWithCounts = await Promise.all(types.map(async (type) => {
                const count = await UniversityProgram.countDocuments({
                    brochure_type_id: type._id,
                    isDeleted: isTrashView ? true : { $ne: true },
                });
                return { ...type.toObject(), upCount: count };
            }));

            return ResponseHandler.success(res, 'Brochure types retrieved successfully', typesWithCounts);
        } catch (error) {
            logger.error('Get brochure types error', { error: error.message });
            return ResponseHandler.serverError(res, 'Failed to get brochure types', error);
        }
    }

    static async createBrochureType(req, res) {
        try {
            const { name } = req.body;
            const trimmedName = String(name || '').trim();
            if (!trimmedName) return ResponseHandler.badRequest(res, 'Type name is required');

            const existing = await BrochureType.findOne({
                name: { $regex: new RegExp(`^${trimmedName}$`, 'i') },
                isDeleted: { $ne: true },
            });
            if (existing) return ResponseHandler.badRequest(res, 'Brochure type with this name already exists');

            const type = await BrochureType.create({ name: trimmedName });

            // Log audit event
            await AuditService.logCreate(
                req.user,
                'BrochureType',
                type._id,
                type.toJSON(),
                req,
                `Brochure type '${trimmedName}' created by ${req.user.name || req.user.email}`
            );

            return ResponseHandler.success(res, 'Brochure type created successfully', type);
        } catch (error) {
            logger.error('Create brochure type error', { error: error.message });
            return ResponseHandler.serverError(res, 'Failed to create brochure type', error);
        }
    }

    static async updateBrochureType(req, res) {
        try {
            const { id } = req.params;
            const { name } = req.body;
            const existingType = await BrochureType.findById(id);
            if (!existingType || existingType.isDeleted) return ResponseHandler.notFound(res, 'Brochure type not found');

            if (name) {
                const existing = await BrochureType.findOne({
                    _id: { $ne: id },
                    name: { $regex: new RegExp(`^${name.trim()}$`, 'i') },
                    isDeleted: { $ne: true },
                });
                if (existing) return ResponseHandler.badRequest(res, 'Brochure type with this name already exists');
            }

            const trimmedName = typeof name === 'string' ? name.trim() : '';
            if (trimmedName && trimmedName !== existingType.name) {
                await Brochure.updateMany(
                    { document_type: existingType.name, isDeleted: { $ne: true } },
                    { $set: { document_type: trimmedName } }
                );
            }

            const oldType = existingType.toJSON();
            const type = await BrochureType.findByIdAndUpdate(id, req.body, { new: true });

            // Log audit event
            await AuditService.logUpdate(
                req.user,
                'BrochureType',
                type._id,
                oldType,
                type.toJSON(),
                req,
                `Brochure type '${type.name}' updated by ${req.user.name || req.user.email}`
            );

            return ResponseHandler.success(res, 'Brochure type updated successfully', type);
        } catch (error) {
            logger.error('Update brochure type error', { error: error.message });
            return ResponseHandler.serverError(res, 'Failed to update brochure type', error);
        }
    }

    static async deleteBrochureType(req, res) {
        try {
            const { id } = req.params;
            const brochureType = await BrochureType.findById(id);
            if (!brochureType) return ResponseHandler.notFound(res, 'Brochure type not found');
            if (brochureType.isDeleted) return ResponseHandler.badRequest(res, 'Brochure type already in trash');

            const [programs, categories] = await Promise.all([
                UniversityProgram.find({ brochure_type_id: id, isDeleted: { $ne: true } }).select('_id'),
                BrochureCategory.find({ brochure_type_id: id, isDeleted: { $ne: true } }).select('_id'),
            ]);

            const programIds = programs.map(program => program._id);
            const categoryIds = categories.map(category => category._id);

            const brochureFilters = [{ document_type: brochureType.name, isDeleted: { $ne: true } }];
            if (programIds.length > 0) {
                brochureFilters.push({ university_program_id: { $in: programIds }, isDeleted: { $ne: true } });
            }
            if (categoryIds.length > 0) {
                brochureFilters.push({ brochure_category_id: { $in: categoryIds }, isDeleted: { $ne: true } });
            }

            const brochureQuery = brochureFilters.length === 1 ? brochureFilters[0] : { $or: brochureFilters };
            const brochureCount = await Brochure.countDocuments(brochureQuery);

            const [cascadedBrochures, cascadedPrograms, cascadedUniversities, cascadedCategories] = await Promise.all([
                softDeleteMany(Brochure, brochureQuery, req),
                programIds.length > 0 ? softDeleteMany(EduProgram, { university_program_id: { $in: programIds } }, req) : Promise.resolve(0),
                softDeleteMany(UniversityProgram, { brochure_type_id: id }, req),
                softDeleteMany(BrochureCategory, { brochure_type_id: id }, req),
            ]);
            await softDeleteDocument(brochureType, req);

            // Log audit event
            await AuditService.logDelete(
                req.user,
                'BrochureType',
                brochureType._id,
                brochureType.toJSON(),
                req,
                `Brochure type '${brochureType.name}' moved to trash by ${req.user.name || req.user.email} (cascade brochures: ${cascadedBrochures}, universities: ${cascadedUniversities}, categories: ${cascadedCategories}, programs: ${cascadedPrograms})`
            );

            return ResponseHandler.success(res, 'Brochure type moved to trash successfully', {
                deletedBrochureCount: brochureCount,
                deletedUniversityCount: cascadedUniversities,
                deletedCategoryCount: cascadedCategories,
                deletedProgramCount: cascadedPrograms,
            });
        } catch (error) {
            logger.error('Delete brochure type error', { error: error.message });
            return ResponseHandler.serverError(res, 'Failed to delete brochure type', error);
        }
    }

    static async restoreBrochureType(req, res) {
        try {
            const { id } = req.params;
            const brochureType = await BrochureType.findOne({ _id: id, isDeleted: true });
            if (!brochureType) return ResponseHandler.notFound(res, 'Brochure type not found in trash');

            const activeDuplicate = await BrochureType.findOne({
                _id: { $ne: id },
                name: { $regex: new RegExp(`^${brochureType.name}$`, 'i') },
                isDeleted: { $ne: true },
            });
            if (activeDuplicate) {
                return ResponseHandler.badRequest(res, 'An active brochure type with same name already exists');
            }

            const oldData = brochureType.toJSON();
            await restoreDeletedDocument(brochureType);

            await AuditService.logUpdate(
                req.user,
                'BrochureType',
                brochureType._id,
                oldData,
                brochureType.toJSON(),
                req,
                `Brochure type '${brochureType.name}' restored from trash by ${req.user.name || req.user.email}`
            );

            return ResponseHandler.success(res, 'Brochure type restored', brochureType);
        } catch (error) {
            logger.error('Restore brochure type error', { error: error.message });
            return ResponseHandler.serverError(res, 'Failed to restore brochure type', error);
        }
    }

    static async permanentlyDeleteBrochureType(req, res) {
        try {
            const { id } = req.params;
            const brochureType = await BrochureType.findOne({ _id: id, isDeleted: true });
            if (!brochureType) return ResponseHandler.notFound(res, 'Brochure type not found in trash');

            const oldData = brochureType.toJSON();

            const hasActiveUniversities = await hasActive(UniversityProgram, { brochure_type_id: id });
            const hasActiveCategories = await hasActive(BrochureCategory, { brochure_type_id: id });
            const hasActiveBrochures = await hasActive(Brochure, {
                $or: [
                    { document_type: brochureType.name },
                    { brochure_type_id: id },
                ],
            });

            if (hasActiveUniversities || hasActiveCategories || hasActiveBrochures) {
                return ResponseHandler.badRequest(res, 'Cannot permanently delete brochure type while active linked records exist');
            }

            const deletedUps = await UniversityProgram.find({
                brochure_type_id: id,
                isDeleted: true,
            }).select('_id');
            const upIds = deletedUps.map((up) => up._id);

            await Brochure.deleteMany({
                isDeleted: true,
                $or: [
                    { document_type: brochureType.name },
                    { brochure_type_id: id },
                    ...(upIds.length ? [{ university_program_id: { $in: upIds } }] : []),
                ],
            });
            if (upIds.length) {
                await EduProgram.deleteMany({ university_program_id: { $in: upIds }, isDeleted: true });
            }
            await UniversityProgram.deleteMany({ brochure_type_id: id, isDeleted: true });
            await BrochureCategory.deleteMany({ brochure_type_id: id, isDeleted: true });
            await BrochureType.deleteOne({ _id: id });

            await AuditService.logDelete(
                req.user,
                'BrochureType',
                brochureType._id,
                oldData,
                req,
                `Brochure type '${brochureType.name}' permanently deleted from trash by ${req.user.name || req.user.email}`
            );

            return ResponseHandler.success(res, 'Brochure type permanently deleted');
        } catch (error) {
            logger.error('Permanently delete brochure type error', { error: error.message });
            return ResponseHandler.serverError(res, 'Failed to permanently delete brochure type', error);
        }
    }

    // ─────────────────────────────────────────
    // BROCHURE CATEGORIES
    // ─────────────────────────────────────────
    static async getAllCategories(req, res) {
        try {
            const categories = await BrochureCategory.find({ isDeleted: { $ne: true } })
                .populate({ path: 'brochure_type_id', match: { isDeleted: { $ne: true } } })
                .sort({ name: 1 });
            return ResponseHandler.success(res, 'Categories retrieved successfully', categories);
        } catch (error) {
            logger.error('Get categories error', { error: error.message });
            return ResponseHandler.serverError(res, 'Failed to get categories', error);
        }
    }

    static async createCategory(req, res) {
        try {
            if (req.body.brochure_type_id === "") delete req.body.brochure_type_id;
            const name = String(req.body.name || '').trim();
            if (!name) return ResponseHandler.badRequest(res, 'Category name is required');

            const existing = await BrochureCategory.findOne({
                name: { $regex: new RegExp(`^${name}$`, 'i') },
                isDeleted: { $ne: true },
            });
            if (existing) return ResponseHandler.badRequest(res, 'Category with this name already exists');

            const category = await BrochureCategory.create(req.body);

            // Log audit event
            await AuditService.logCreate(
                req.user,
                'BrochureCategory',
                category._id,
                category.toJSON(),
                req,
                `Brochure category '${category.name}' created by ${req.user.name || req.user.email}`
            );

            return ResponseHandler.success(res, 'Category created successfully', category);
        } catch (error) {
            logger.error('Create category error', { error: error.message });
            return ResponseHandler.serverError(res, 'Failed to create category', error);
        }
    }

    static async updateCategory(req, res) {
        try {
            const { id } = req.params;
            const { name } = req.body;

            if (req.body.brochure_type_id === "") delete req.body.brochure_type_id;

            if (name) {
                const existing = await BrochureCategory.findOne({
                    _id: { $ne: id },
                    name: { $regex: new RegExp(`^${name.trim()}$`, 'i') },
                    isDeleted: { $ne: true },
                });
                if (existing) return ResponseHandler.badRequest(res, 'Category with this name already exists');
            }

            const oldCategory = await BrochureCategory.findById(id);
            if (!oldCategory || oldCategory.isDeleted) return ResponseHandler.notFound(res, 'Category not found');
            const category = await BrochureCategory.findByIdAndUpdate(id, req.body, { new: true });

            // Log audit event
            await AuditService.logUpdate(
                req.user,
                'BrochureCategory',
                category._id,
                oldCategory.toJSON(),
                category.toJSON(),
                req,
                `Brochure category '${category.name}' updated by ${req.user.name || req.user.email}`
            );

            return ResponseHandler.success(res, 'Category updated successfully', category);
        } catch (error) {
            logger.error('Update category error', { error: error.message });
            return ResponseHandler.serverError(res, 'Failed to update category', error);
        }
    }

    static async deleteCategory(req, res) {
        try {
            const { id } = req.params;
            const category = await BrochureCategory.findById(id);
            if (!category) return ResponseHandler.notFound(res, 'Category not found');
            if (category.isDeleted) return ResponseHandler.badRequest(res, 'Category already in trash');

            await softDeleteDocument(category, req);
            await softDeleteMany(Brochure, { brochure_category_id: id }, req);

            // Log audit event
            await AuditService.logDelete(
                req.user,
                'BrochureCategory',
                category._id,
                category.toJSON(),
                req,
                `Brochure category '${category.name}' moved to trash by ${req.user.name || req.user.email}`
            );

            return ResponseHandler.success(res, 'Category moved to trash successfully');
        } catch (error) {
            logger.error('Delete category error', { error: error.message });
            return ResponseHandler.serverError(res, 'Failed to delete category', error);
        }
    }

    // ─────────────────────────────────────────
    // BROCHURE COUNTRIES
    // ─────────────────────────────────────────
    static async getAllBrochureCountries(req, res) {
        try {
            const dbCountries = await BrochureCountry.find().sort({ name: 1 });
            let allCountriesMap = new Map();

            // 1. Populate map with DB countries
            dbCountries.forEach(c => {
                allCountriesMap.set(c.name.toLowerCase(), {
                    ...c.toObject(),
                    source: 'custom'
                });
            });

            // 2. Conditionally fetch and merge API countries
            if (BrochureController.API_ENABLED) {
                try {
                    const apiResponse = await ExternalApiService.fetchCountries();
                    const apiCountries = Array.isArray(apiResponse) ? apiResponse : (apiResponse.data || []);

                    apiCountries.forEach(apiC => {
                        const key = apiC.name.toLowerCase();
                        if (!allCountriesMap.has(key)) {
                            allCountriesMap.set(key, {
                                name: apiC.name,
                                website: apiC.website, // Store the code for university lookups
                                source: 'api',
                                isVirtual: true
                            });
                        } else {
                            // Even if it exists in DB, keep the website code for API lookups
                            const existing = allCountriesMap.get(key);
                            existing.website = apiC.website;
                            allCountriesMap.set(key, existing);
                        }
                    });
                } catch (apiError) {
                    logger.warn('Failed to fetch API countries in merge logic', { error: apiError.message });
                }
            }

            const mergedCountries = Array.from(allCountriesMap.values()).sort((a, b) => a.name.localeCompare(b.name));

            const countriesWithCounts = await Promise.all(mergedCountries.map(async (country) => {
                const [universitiesCount, categoriesCount] = await Promise.all([
                    UniversityProgram.countDocuments({ country: country.name, isDeleted: { $ne: true } }),
                    BrochureCategory.countDocuments({ isDeleted: { $ne: true } }),
                ]);
                return {
                    ...country,
                    upCount: universitiesCount,
                    universitiesCount,
                    categoriesCount,
                };
            }));

            return ResponseHandler.success(res, 'Brochure countries retrieved successfully', countriesWithCounts);
        } catch (error) {
            logger.error('Get brochure countries error', { error: error.message });
            return ResponseHandler.serverError(res, 'Failed to get brochure countries', error);
        }
    }

    static async createBrochureCountry(req, res) {
        try {
            const country = await BrochureCountry.create(req.body);

            // Log audit event
            await AuditService.logCreate(
                req.user,
                'BrochureCountry',
                country._id,
                country.toJSON(),
                req,
                `Brochure country '${country.name}' created by ${req.user.name || req.user.email}`
            );

            return ResponseHandler.success(res, 'Brochure country created successfully', country);
        } catch (error) {
            if (error.code === 11000) {
                return ResponseHandler.badRequest(res, 'Country already exists!');
            }
            logger.error('Create brochure country error', { error: error.message });
            return ResponseHandler.serverError(res, 'Failed to create brochure country', error);
        }
    }

    static async updateBrochureCountry(req, res) {
        try {
            const { id } = req.params;
            const { name } = req.body;

            const oldCountry = await BrochureCountry.findById(id);
            if (!oldCountry) return ResponseHandler.notFound(res, 'Brochure country not found');

            const oldName = oldCountry.name;

            if (name && name !== oldName) {
                const existing = await BrochureCountry.findOne({
                    _id: { $ne: id },
                    name: { $regex: new RegExp(`^${name.trim()}$`, 'i') }
                });
                if (existing) return ResponseHandler.badRequest(res, 'Country already exists!');
            }

            const country = await BrochureCountry.findByIdAndUpdate(id, req.body, { new: true });

            // Log audit event
            await AuditService.logUpdate(
                req.user,
                'BrochureCountry',
                country._id,
                oldCountry.toJSON(),
                country.toJSON(),
                req,
                `Brochure country '${country.name}' updated by ${req.user.name || req.user.email}`
            );

            // Cascade update for Universities linked by name
            if (name && name !== oldName) {
                await UniversityProgram.updateMany({ country: oldName }, { country: name });
            }

            return ResponseHandler.success(res, 'Brochure country updated successfully', country);
        } catch (error) {
            if (error.code === 11000) {
                return ResponseHandler.badRequest(res, 'Country already exists!');
            }
            logger.error('Update brochure country error', { error: error.message });
            return ResponseHandler.serverError(res, 'Failed to update brochure country', error);
        }
    }

    static async deleteBrochureCountry(req, res) {
        try {
            const { id } = req.params;
            const country = await BrochureCountry.findById(id);
            if (!country) return ResponseHandler.notFound(res, 'Brochure country not found');

            const upCount = await UniversityProgram.countDocuments({ country: country.name });

            if (upCount > 0) {
                if (req.query.force !== 'true') {
                    return ResponseHandler.badRequest(res, `Cannot delete country. It is linked to ${upCount} university program(s).`, { upCount });
                } else {
                    // CASCADE DELETE: Clear everything under this country
                    const ups = await UniversityProgram.find({ country: country.name });
                    for (const up of ups) {
                        const brochures = await Brochure.find({ university_program_id: up._id });
                        for (const b of brochures) {
                            if (b.fileUrl) {
                                try {
                                    const absPath = resolveUploadAbsolutePath(b.fileUrl);
                                    if (absPath && fs.existsSync(absPath)) {
                                        fs.unlinkSync(absPath);
                                        const parentDir = path.dirname(absPath);
                                        if (fs.readdirSync(parentDir).length === 0) fs.rmdirSync(parentDir);
                                        const grandParentDir = path.dirname(parentDir);
                                        if (grandParentDir.includes(path.join('uploads', 'documents', 'brochure')) && fs.readdirSync(grandParentDir).length === 0) fs.rmdirSync(grandParentDir);
                                    }
                                } catch (e) { logger.error('File cleanup error during cascade', { error: e.message }); }
                            }
                        }
                        await Brochure.deleteMany({ university_program_id: up._id });
                        await EduProgram.deleteMany({ university_program_id: up._id });
                    }
                    await UniversityProgram.deleteMany({ country: country.name });
                    logger.info(`Cascade deleted country ${country.name} and ${upCount} universities`);
                }
            }

            await BrochureCountry.findByIdAndDelete(id);

            // Log audit event
            await AuditService.logDelete(
                req.user,
                'BrochureCountry',
                country._id,
                country.toJSON(),
                req,
                `Brochure country '${country.name}' and its associated data deleted by ${req.user.name || req.user.email}`
            );

            return ResponseHandler.success(res, 'Brochure country and all associated data deleted successfully');
        } catch (error) {
            logger.error('Delete brochure country error', { error: error.message });
            return ResponseHandler.serverError(res, 'Failed to delete brochure country', error);
        }
    }

    // ─────────────────────────────────────────
    // UNIVERSITY PROGRAMS (UPs)
    // ─────────────────────────────────────────
    static async getUPById(req, res) {
        try {
            const up = await UniversityProgram.findOne({
                _id: req.params.id || req.params.upId,
                isDeleted: { $ne: true },
            })
                .populate('brochure_type_id');
            if (!up) return ResponseHandler.notFound(res, 'University program not found');
            return ResponseHandler.success(res, 'University program retrieved successfully', up);
        } catch (error) {
            logger.error('Get up by id error', { error: error.message });
            return ResponseHandler.serverError(res, 'Failed to get university program', error);
        }
    }

    static async getAllUniversityPrograms(req, res) {
        try {
            const { country } = req.query;
            let query = { isDeleted: { $ne: true } };
            if (country) query.country = country;

            const isMultipleUniv = isMultipleUniversityEnabled();
            if (isMultipleUniv && (req.userRole === 'AGENT' || req.userRole === 'AGENT_STAFF')) {
                const agentId = req.userRole === 'AGENT' ? req.userId : req.user.agent_id;
                const assignedUPs = await AgentUniversityAssignment.find({ agentId }).distinct('universityId');
                query._id = { $in: assignedUPs };
            }

            const dbUps = await UniversityProgram.find(query)
                .populate({ path: 'brochure_type_id', match: { isDeleted: { $ne: true } } })
                .sort({ name: 1 });
            let allUpsMap = new Map();

            // 1. Add DB universities to map (keyed by externalId OR name-country)
            dbUps.forEach(up => {
                const key = up.externalId || `${up.country.toLowerCase()}_${up.name.toLowerCase()}`;
                allUpsMap.set(key, {
                    ...up.toObject(),
                    isVirtual: false
                });
            });

            // 2. Merge API universities if country is provided and API is enabled
            if (BrochureController.API_ENABLED && country) {
                try {
                    // Resolve country name to API website code
                    const apiCountriesRes = await ExternalApiService.fetchCountries();
                    const apiCountries = Array.isArray(apiCountriesRes) ? apiCountriesRes : (apiCountriesRes.data || []);
                    const countryData = apiCountries.find(c => c.name.toLowerCase() === country.toLowerCase());

                    // The API requires the 'website' code (e.g., MYS, IND) for university lookups
                    const apiLookupParam = countryData ? (countryData.website || countryData.name) : country;

                    const apiResponse = await ExternalApiService.fetchUniversities(apiLookupParam);
                    const apiUnis = Array.isArray(apiResponse) ? apiResponse : (apiResponse.data || []);

                    apiUnis.forEach(apiU => {
                        const externalId = (apiU.id || apiU.university_id)?.toString();
                        if (!externalId) return;

                        // Case A: By ExternalID (Best match)
                        // Case B: By Name+Country (Fallback if externalId was not set previously)
                        const nameKey = `${country.toLowerCase()}_${apiU.name.toLowerCase()}`;

                        if (!allUpsMap.has(externalId) && !allUpsMap.has(nameKey)) {
                            allUpsMap.set(externalId, {
                                _id: `vapi_${externalId}`,
                                name: apiU.name,
                                country: country,
                                source: 'api',
                                externalId: externalId,
                                isVirtual: true
                            });
                        }
                    });
                } catch (apiError) {
                    logger.warn('Failed to fetch API universities for merge', { country, error: apiError.message });
                }
            }

            const mergedUps = Array.from(allUpsMap.values()).sort((a, b) => a.name.localeCompare(b.name));

            const upsWithCounts = await Promise.all(mergedUps.map(async (up) => {
                // If virtual, counts are 0 as no local documents exist yet
                if (up.isVirtual) {
                    return { ...up, brochureCount: 0, documentCount: 0, feeDocumentCount: 0, assignedAgentsCount: 0 };
                }

                const [brochureCount, documentCount, feeDocumentCount, assignedAgentsCount] = await Promise.all([
                    Brochure.countDocuments({ university_program_id: up._id, isDeleted: { $ne: true } }),
                    Brochure.countDocuments({ university_program_id: up._id, isDeleted: { $ne: true } }),
                    Brochure.countDocuments({ university_program_id: up._id, document_type: 'fee', isDeleted: { $ne: true } }),
                    AgentUniversityAssignment.countDocuments({ universityId: up._id }),
                ]);
                return {
                    ...up,
                    brochureCount,
                    documentCount,
                    feeDocumentCount,
                    assignedAgentsCount,
                };
            }));

            return ResponseHandler.success(res, 'University programs retrieved successfully', upsWithCounts);
        } catch (error) {
            logger.error('Get ups error', { error: error.message });
            return ResponseHandler.serverError(res, 'Failed to get university programs', error);
        }
    }

    static async getUniversityProgramsByType(req, res) {
        try {
            const { typeId } = req.params;
            let query = { brochure_type_id: typeId, isDeleted: { $ne: true } };

            const isMultipleUniv = isMultipleUniversityEnabled();
            if (isMultipleUniv && (req.userRole === 'AGENT' || req.userRole === 'AGENT_STAFF')) {
                const agentId = req.userRole === 'AGENT' ? req.userId : req.user.agent_id;
                const assignedUPs = await AgentUniversityAssignment.find({ agentId }).distinct('universityId');
                query._id = { $in: assignedUPs };
            }

            const ups = await UniversityProgram.find(query).sort({ name: 1 });

            const upsWithCounts = await Promise.all(ups.map(async (up) => {
                const [brochureCount, feeDocumentCount, assignedAgentsCount] = await Promise.all([
                    Brochure.countDocuments({ university_program_id: up._id, isDeleted: { $ne: true } }),
                    Brochure.countDocuments({ university_program_id: up._id, document_type: 'fee', isDeleted: { $ne: true } }),
                    AgentUniversityAssignment.countDocuments({ universityId: up._id }),
                ]);
                return { ...up.toObject(), brochureCount, feeDocumentCount, assignedAgentsCount };
            }));

            return ResponseHandler.success(res, 'University programs for type retrieved successfully', upsWithCounts);
        } catch (error) {
            logger.error('Get ups by type error', { error: error.message });
            return ResponseHandler.serverError(res, 'Failed to get university programs', error);
        }
    }

    static async createUniversityProgram(req, res) {
        try {
            // Clean up potentially empty values from frontend
            if (req.body.brochure_type_id === "") delete req.body.brochure_type_id;

            const { country, name } = req.body;

            // Prevent duplicate — same university name in same country
            if (country && name) {
                const existing = await UniversityProgram.findOne({
                    country: country.trim(),
                    name: { $regex: new RegExp(`^${name.trim()}$`, 'i') },
                    isDeleted: { $ne: true },
                });
                if (existing) {
                    return ResponseHandler.success(res, 'University already exists', existing);
                }
            }

            const up = await UniversityProgram.create(req.body);

            // Log audit event
            await AuditService.logCreate(
                req.user,
                'UniversityProgram',
                up._id,
                up.toJSON(),
                req,
                `University '${up.name}' (${up.country}) created by ${req.user.name || req.user.email}`
            );

            return ResponseHandler.success(res, 'University created successfully', up);
        } catch (error) {
            logger.error('Create up error', { error: error.message });
            return ResponseHandler.serverError(res, 'Failed to create university', error);
        }
    }

    static async updateUniversityProgram(req, res) {
        try {
            const { id } = req.params;

            // Clean up potentially empty values from frontend
            if (req.body.brochure_type_id === "") delete req.body.brochure_type_id;

            const { country, name } = req.body;

            const existingUP = await UniversityProgram.findById(id);
            if (!existingUP || existingUP.isDeleted) return ResponseHandler.notFound(res, 'University program not found');

            const finalCountry = country || existingUP.country;
            const finalName = name || existingUP.name;

            if (country || name) {
                const duplicate = await UniversityProgram.findOne({
                    _id: { $ne: id },
                    country: finalCountry,
                    name: { $regex: new RegExp(`^${finalName.trim()}$`, 'i') },
                    isDeleted: { $ne: true },
                });
                if (duplicate) return ResponseHandler.badRequest(res, `University "${finalName}" already exists in ${finalCountry}.`);
            }

            const oldUP = existingUP.toJSON();
            const up = await UniversityProgram.findByIdAndUpdate(id, req.body, { new: true });

            // Log audit event
            await AuditService.logUpdate(
                    req.user,
                    'UniversityProgram',
                    up._id,
                    oldUP,
                    up.toJSON(),
                    req,
                    `University '${up.name}' (${up.country}) updated by ${req.user.name || req.user.email}`
                );

            return ResponseHandler.success(res, 'University program updated successfully', up);
        } catch (error) {
            logger.error('Update up error', { error: error.message });
            return ResponseHandler.serverError(res, 'Failed to update university program', error);
        }
    }

    static async deleteUniversityProgram(req, res) {
        try {
            const { id } = req.params;
            const up = await UniversityProgram.findById(id);
            if (!up) return ResponseHandler.notFound(res, 'University program not found');
            if (up.isDeleted) return ResponseHandler.badRequest(res, 'University program already in trash');

            const brochures = await Brochure.find({ university_program_id: id, isDeleted: { $ne: true } });

            if (brochures.length > 0 && req.query.force !== 'true') {
                return ResponseHandler.badRequest(res, `Cannot delete university. It contains ${brochures.length} documents.`, { docCount: brochures.length });
            }

            // Perform deletion (either no brochures or force=true)
            await Promise.all([
                softDeleteMany(Brochure, { university_program_id: id }, req),
                softDeleteMany(EduProgram, { university_program_id: id }, req),
            ]);
            await softDeleteDocument(up, req);

            // Log audit event
            await AuditService.logDelete(
                req.user,
                'UniversityProgram',
                up._id,
                up.toJSON(),
                req,
                `University '${up.name}' (${up.country}) moved to trash by ${req.user.name || req.user.email}`
            );

            return ResponseHandler.success(res, 'University program moved to trash successfully');
        } catch (error) {
            logger.error('Delete up error', { error: error.message });
            return ResponseHandler.serverError(res, 'Failed to delete university program', error);
        }
    }

    // ─────────────────────────────────────────
    // EDU PROGRAMS (Custom Programs)
    // ─────────────────────────────────────────
    static async getAllPrograms(req, res) {
        try {
            const { upId } = req.query;
            const query = upId
                ? { university_program_id: upId, isDeleted: { $ne: true } }
                : { isDeleted: { $ne: true } };
            const programs = await EduProgram.find(query)
                .populate('university_program_id')
                .sort({ name: 1 });
            return ResponseHandler.success(res, 'Programs retrieved successfully', programs);
        } catch (error) {
            logger.error('Get programs error', { error: error.message });
            return ResponseHandler.serverError(res, 'Failed to get programs', error);
        }
    }

    static async createProgram(req, res) {
        try {
            if (req.body.university_program_id) {
                const up = await UniversityProgram.findOne({
                    _id: req.body.university_program_id,
                    isDeleted: { $ne: true },
                });
                if (!up) return ResponseHandler.badRequest(res, 'Selected university program not found or deleted');
            }
            const program = await EduProgram.create(req.body);

            // Log audit event
            await AuditService.logCreate(
                req.user,
                'EduProgram',
                program._id,
                program.toJSON(),
                req,
                `Custom program '${program.name}' created by ${req.user.name || req.user.email}`
            );

            return ResponseHandler.success(res, 'Program created successfully', program);
        } catch (error) {
            logger.error('Create program error', { error: error.message });
            return ResponseHandler.serverError(res, 'Failed to create program', error);
        }
    }

    static async updateProgram(req, res) {
        try {
            const { id } = req.params;
            const oldProg = await EduProgram.findById(id);
            if (!oldProg || oldProg.isDeleted) return ResponseHandler.notFound(res, 'Program not found');
            const program = await EduProgram.findByIdAndUpdate(id, req.body, { new: true });
            if (!program) return ResponseHandler.notFound(res, 'Program not found');

            // Log audit event
            await AuditService.logUpdate(
                req.user,
                'EduProgram',
                program._id,
                oldProg.toJSON(),
                program.toJSON(),
                req,
                `Custom program '${program.name}' updated by ${req.user.name || req.user.email}`
            );

            return ResponseHandler.success(res, 'Program updated successfully', program);
        } catch (error) {
            logger.error('Update program error', { error: error.message });
            return ResponseHandler.serverError(res, 'Failed to update program', error);
        }
    }

    static async deleteProgram(req, res) {
        try {
            const { id } = req.params;
            const program = await EduProgram.findById(id);
            if (!program) return ResponseHandler.notFound(res, 'Program not found');
            if (program.isDeleted) return ResponseHandler.badRequest(res, 'Program already in trash');

            await softDeleteDocument(program, req);

            // Log audit event
            await AuditService.logDelete(
                req.user,
                'EduProgram',
                program._id,
                program.toJSON(),
                req,
                `Custom program '${program.name}' moved to trash by ${req.user.name || req.user.email}`
            );

            return ResponseHandler.success(res, 'Program moved to trash successfully');
        } catch (error) {
            logger.error('Delete program error', { error: error.message });
            return ResponseHandler.serverError(res, 'Failed to delete program', error);
        }
    }

    // ─────────────────────────────────────────
    // ALL BROCHURES / DOCUMENTS
    // ─────────────────────────────────────────
    static async getAllBrochures(req, res) {
        try {
            const { onlyDeleted = 'false' } = req.query;
            const isTrashView = isTrashViewRequested(onlyDeleted);
            if (!ensureTrashAccess(req, res, isTrashView)) return;

            const brochures = await Brochure.find({
                isDeleted: isTrashView ? true : { $ne: true },
            })
                .populate('university_program_id')
                .populate('brochure_category_id')
                .sort({ createdAt: -1 });

            return ResponseHandler.success(res, 'All brochures retrieved successfully', brochures);
        } catch (error) {
            logger.error('Get all brochures error', { error: error.message });
            return ResponseHandler.serverError(res, 'Failed to get all brochures', error);
        }
    }

    // ─────────────────────────────────────────
    // BROCHURES / DOCUMENTS
    // ─────────────────────────────────────────
    static async getBrochuresByUP(req, res) {
        try {
            const { upId } = req.params;

            const isMultipleUniv = isMultipleUniversityEnabled();
            if (isMultipleUniv && (req.userRole === 'AGENT' || req.userRole === 'AGENT_STAFF')) {
                const agentId = req.userRole === 'AGENT' ? req.userId : req.user.agent_id;
                const isAssigned = await AgentUniversityAssignment.findOne({ agentId, universityId: upId });
                if (!isAssigned) return ResponseHandler.forbidden(res, 'You are not assigned to this university program');
            }

            const brochures = await Brochure.find({
                university_program_id: upId,
                isDeleted: { $ne: true },
            }).populate('brochure_category_id');
            return ResponseHandler.success(res, 'Brochures retrieved successfully', brochures);
        } catch (error) {
            logger.error('Get brochures error', { error: error.message });
            return ResponseHandler.serverError(res, 'Failed to get brochures', error);
        }
    }

    static async getDynamicStoragePath(upId, brochureTitle) {
        const up = await UniversityProgram.findOne({ _id: upId, isDeleted: { $ne: true } });
        if (!up) return null;

        const universityName = up.name || 'University';
        const folderName = `${slugify(universityName)}_${slugify(brochureTitle)}`;
        const relativePath = path.join('documents', 'brochure', folderName);
        const absolutePath = path.join(process.cwd(), 'uploads', relativePath);

        if (!fs.existsSync(absolutePath)) {
            fs.mkdirSync(absolutePath, { recursive: true });
        }

        return {
            relativePath: `uploads/${relativePath.replace(/\\/g, '/')}`,
            absolutePath
        };
    }

    static async createBrochure(req, res) {
        try {
            let { upId } = req.params;
            const { brochure_type_id, upName, upCountry } = req.body;
            let existingUP;

            // --- Phase: Custom Programs University ID Resolution ---
            // When user selects a university from Custom Programs in the Upload Doc tab,
            // the frontend sends upId as 'custom_uni_<mongoId>' (CustomUniversity._id).
            // We resolve it to a UniversityProgram record (find-or-create) so all existing
            // Brochure storage logic remains unchanged.
            if (upId.startsWith('custom_uni_')) {
                const customUniId = upId.replace('custom_uni_', '');
                let customUni;
                try {
                    customUni = await CustomUniversity.findById(customUniId);
                } catch (lookupErr) {
                    return ResponseHandler.badRequest(res, 'Invalid Custom University ID');
                }
                if (!customUni) {
                    return ResponseHandler.notFound(res, 'Custom University not found');
                }

                // Find-or-create a UniversityProgram for this custom university
                let existingUP = await UniversityProgram.findOne({
                    $or: [
                        { externalId: `cu_${customUniId}`, isDeleted: { $ne: true } },
                        { name: { $regex: new RegExp(`^${customUni.university_name.trim()}$`, 'i') }, country: customUni.country, isDeleted: { $ne: true } }
                    ]
                });
                if (!existingUP) {
                    existingUP = await UniversityProgram.create({
                        name: customUni.university_name,
                        country: customUni.country,
                        source: 'custom',
                        externalId: `cu_${customUniId}`,
                    });
                    // Ensure country exists in BrochureCountry for View All grouping
                    await BrochureCountry.findOneAndUpdate(
                        { name: new RegExp(`^${customUni.country.trim()}$`, 'i') },
                        { $setOnInsert: { name: customUni.country } },
                        { upsert: true, new: true }
                    );
                    logger.info(`Persisted CustomUniversity as UniversityProgram: ${customUni.university_name} (${customUni.country})`);
                }
                upId = existingUP._id;
            }

            // --- Phase 4: Virtual API ID Resolution & On-Demand Persistence ---
            if (String(upId).startsWith('vapi_')) {
                const externalId = upId.replace('vapi_', '');
                try {
                    const finalName = (upName || "Unknown University").trim();
                    const finalCountry = (upCountry || "Unknown Country").trim();

                    if (!finalName) {
                        return ResponseHandler.badRequest(res, 'University name is required for virtual persistence');
                    }

                    // Atomic find-or-create using name/country unique pair AND externalId
                    existingUP = await UniversityProgram.findOne({
                        $or: [
                            { externalId, isDeleted: { $ne: true } },
                            { name: { $regex: new RegExp(`^${finalName}$`, 'i') }, country: finalCountry, isDeleted: { $ne: true } }
                        ]
                    });

                    if (!existingUP) {
                        existingUP = await UniversityProgram.create({
                            name: finalName,
                            country: finalCountry,
                            source: 'api',
                            externalId,
                            brochure_type_id: brochure_type_id || undefined
                        });
                        logger.info(`Persisted virtual API university on-the-fly: ${finalName} (${externalId})`);
                    } else {
                        // Link existing record to this externalId if not already present
                        if (!existingUP.externalId) {
                            existingUP.externalId = externalId;
                            if (existingUP.source !== 'api') existingUP.source = 'api';
                            await existingUP.save();
                        }
                    }

                    // Also ensure the country exists in BrochureCountry so it
                    // remains visible even when API_ENABLED=false.
                    await BrochureCountry.findOneAndUpdate(
                        { name: new RegExp(`^${finalCountry.trim()}$`, 'i') },
                        { $setOnInsert: { name: finalCountry } },
                        { upsert: true, new: true }
                    );
                    logger.info(`Ensured country exists in BrochureCountry: ${finalCountry}`);
                } catch (createError) {
                    if (createError.code === 11000) {
                        existingUP = await UniversityProgram.findOne({
                            $or: [
                                { externalId, isDeleted: { $ne: true } },
                                { name: { $regex: new RegExp(`^${(upName || "").trim()}$`, 'i') }, country: (upCountry || "").trim(), isDeleted: { $ne: true } }
                            ]
                        });
                    } else {
                        throw createError;
                    }
                }

                if (existingUP) {
                    upId = existingUP._id;
                } else {
                    return ResponseHandler.badRequest(res, 'Failed to resolve or persist university record');
                }
            }

            const uploadedFiles = (Array.isArray(req.files) ? req.files : []).filter(
                (file) => file && (file.fieldname === 'file' || file.fieldname === 'files')
            );
            const hasPhysicalFiles = uploadedFiles.length > 0;
            const titleBase = typeof req.body.title === 'string' ? req.body.title.trim() : '';
            const defaultTitleBase = titleBase || 'Document';

            // Duplicate titles are intentionally allowed.

            // Strip helper fields not part of Brochure schema
            const sanitizedBody = { ...req.body };
            delete sanitizedBody.upName;
            delete sanitizedBody.upCountry;
            delete sanitizedBody.brochure_type_id; // belongs to UniversityProgram, not Brochure

            if (sanitizedBody.brochure_category_id === "") delete sanitizedBody.brochure_category_id;
            if (sanitizedBody.category_id === "") delete sanitizedBody.category_id;

            const baseBrochureData = {
                ...sanitizedBody,
                university_program_id: upId,
                brochure_category_id: sanitizedBody.brochure_category_id || sanitizedBody.category_id,
                document_type: sanitizedBody.document_type || 'general',
            };

            if (!baseBrochureData.date) delete baseBrochureData.date;

            if (hasPhysicalFiles) {
                const createdIds = [];

                for (let i = 0; i < uploadedFiles.length; i += 1) {
                    const file = uploadedFiles[i];
                    const generatedTitle = defaultTitleBase;
                    const brochureData = {
                        ...baseBrochureData,
                        title: generatedTitle
                    };

                    const storageInfo = await BrochureController.getDynamicStoragePath(upId, generatedTitle);

                    if (storageInfo) {
                        const extension = path.extname(file.originalname);
                        let baseFileName = slugify(generatedTitle);
                        let finalFileName = `${baseFileName}${extension}`;
                        let finalPath = path.join(storageInfo.absolutePath, finalFileName);

                        if (fs.existsSync(finalPath)) {
                            const timestamp = Math.floor(Date.now() / 1000);
                            finalFileName = `${baseFileName}_${timestamp}${extension}`;
                            finalPath = path.join(storageInfo.absolutePath, finalFileName);
                        }

                        fs.renameSync(file.path, finalPath);
                        const fileUrl = `${storageInfo.relativePath}/${finalFileName}`;
                        brochureData.fileUrl = fileUrl;
                        brochureData.url = fileUrl;
                        brochureData.name = finalFileName;
                    } else {
                        brochureData.fileUrl = `/uploads/temp/${file.filename}`;
                        brochureData.url = brochureData.fileUrl;
                        brochureData.name = file.filename;
                    }

                    const created = await Brochure.create(brochureData);
                    createdIds.push(created._id);
                }

                if (createdIds.length > 0) {
                    // Log consolidated audit for multi-file upload
                    await AuditService.logCreate(
                        req.user,
                        'Brochure',
                        null,
                        { createdIds },
                        req,
                        `${createdIds.length} brochures/documents uploaded for University ID ${upId} by ${req.user.name || req.user.email}`
                    );
                }

                const createdBrochures = await Brochure.find({ _id: { $in: createdIds } })
                    .populate('brochure_category_id')
                    .sort({ createdAt: -1 });

                const message = createdBrochures.length > 1
                    ? `${createdBrochures.length} documents uploaded successfully`
                    : 'Document uploaded successfully';

                return ResponseHandler.success(
                    res,
                    message,
                    createdBrochures.length === 1 ? createdBrochures[0] : createdBrochures
                );
            }

            const brochureData = {
                ...baseBrochureData,
                title: titleBase || defaultTitleBase
            };

            if (brochureData.url) {
                // URL-only upload — no physical file
                brochureData.fileUrl = null;
                brochureData.name = brochureData.title || 'External Link';
            } else {
                return ResponseHandler.badRequest(res, 'Either a file or a URL is required');
            }

            const brochure = await Brochure.create(brochureData);
            const populatedBrochure = await Brochure.findById(brochure._id).populate('brochure_category_id');

            // Log audit event
            await AuditService.logCreate(
                req.user,
                'Brochure',
                populatedBrochure._id,
                populatedBrochure.toJSON(),
                req,
                `Brochure '${populatedBrochure.title}' uploaded for University ID ${upId} by ${req.user.name || req.user.email}`
            );

            return ResponseHandler.success(res, 'Document uploaded successfully', populatedBrochure);
        } catch (error) {
            logger.error('Create brochure error', { error: error.message, stack: error.stack });
            return ResponseHandler.serverError(res, `Failed to upload document: ${error.message}`, error);
        }
    }

    static async updateBrochure(req, res) {
        try {
            const { id } = req.params;
            const updateData = { ...req.body };

            if (req.body.category_id) updateData.brochure_category_id = req.body.category_id;
            if (req.body.document_type) updateData.document_type = req.body.document_type;

            const existingBrochure = await Brochure.findById(id);
            if (!existingBrochure || existingBrochure.isDeleted) return ResponseHandler.notFound(res, 'Document not found');

            if (req.file) {
                const brochureTitle = updateData.title || existingBrochure.title || 'Brochure';
                const upId = existingBrochure.university_program_id;
                const storageInfo = await BrochureController.getDynamicStoragePath(upId, brochureTitle);

                if (storageInfo) {
                    const extension = path.extname(req.file.originalname);
                    let baseFileName = slugify(brochureTitle);
                    let finalFileName = `${baseFileName}${extension}`;
                    let finalPath = path.join(storageInfo.absolutePath, finalFileName);

                    if (fs.existsSync(finalPath)) {
                        const timestamp = Math.floor(Date.now() / 1000);
                        finalFileName = `${baseFileName}_${timestamp}${extension}`;
                        finalPath = path.join(storageInfo.absolutePath, finalFileName);
                    }

                    fs.renameSync(req.file.path, finalPath);
                    const fileUrl = `${storageInfo.relativePath}/${finalFileName}`;
                    updateData.fileUrl = fileUrl;
                    updateData.url = fileUrl; // Sync url field for frontend fallback
                    updateData.name = finalFileName;

                    if (existingBrochure.fileUrl && existingBrochure.fileUrl !== fileUrl) {
                        try {
                            const oldAbsolutePath = resolveUploadAbsolutePath(existingBrochure.fileUrl);
                            if (oldAbsolutePath && fs.existsSync(oldAbsolutePath)) fs.unlinkSync(oldAbsolutePath);
                        } catch (err) {
                            logger.error('Error deleting old file during update', { error: err.message });
                        }
                    }
                } else {
                    updateData.fileUrl = `/uploads/temp/${req.file.filename}`;
                    updateData.name = req.file.filename;
                }
            }

            const oldBrochure = existingBrochure.toJSON();
            const brochure = await Brochure.findByIdAndUpdate(id, updateData, { new: true }).populate('brochure_category_id');
            if (!brochure) return ResponseHandler.notFound(res, 'Document not found');

            // Log audit event
            await AuditService.logUpdate(
                req.user,
                'Brochure',
                brochure._id,
                oldBrochure,
                brochure.toJSON(),
                req,
                `Brochure '${brochure.title}' updated by ${req.user.name || req.user.email}`
            );

            return ResponseHandler.success(res, 'Document updated successfully', brochure);
        } catch (error) {
            logger.error('Update brochure error', { error: error.message });
            return ResponseHandler.serverError(res, 'Failed to update document', error);
        }
    }

    static async deleteBrochure(req, res) {
        try {
            const { id } = req.params;
            const brochure = await Brochure.findById(id);
            if (!brochure) return ResponseHandler.notFound(res, 'Document not found');
            if (brochure.isDeleted) return ResponseHandler.badRequest(res, 'Document already in trash');
            await softDeleteDocument(brochure, req);

            // Log audit event
            await AuditService.logDelete(
                req.user,
                'Brochure',
                brochure._id,
                brochure.toJSON(),
                req,
                `Brochure '${brochure.title}' moved to trash by ${req.user.name || req.user.email}`
            );

            return ResponseHandler.success(res, 'Document moved to trash successfully');
        } catch (error) {
            logger.error('Delete brochure error', { error: error.message });
            return ResponseHandler.serverError(res, 'Failed to delete document', error);
        }
    }

    static async restoreBrochure(req, res) {
        try {
            const { id } = req.params;
            const brochure = await Brochure.findOne({ _id: id, isDeleted: true });
            if (!brochure) return ResponseHandler.notFound(res, 'Document not found in trash');

            const up = await UniversityProgram.findOne({
                _id: brochure.university_program_id,
                isDeleted: { $ne: true },
            });
            if (!up) {
                return ResponseHandler.badRequest(res, 'Cannot restore document because parent university is deleted. Restore university/type first');
            }

            const oldData = brochure.toJSON();
            await restoreDeletedDocument(brochure);

            await AuditService.logUpdate(
                req.user,
                'Brochure',
                brochure._id,
                oldData,
                brochure.toJSON(),
                req,
                `Brochure '${brochure.title}' restored from trash by ${req.user.name || req.user.email}`
            );

            return ResponseHandler.success(res, 'Document restored', brochure);
        } catch (error) {
            logger.error('Restore brochure error', { error: error.message });
            return ResponseHandler.serverError(res, 'Failed to restore document', error);
        }
    }

    static async permanentlyDeleteBrochure(req, res) {
        try {
            const { id } = req.params;
            const brochure = await Brochure.findOne({ _id: id, isDeleted: true });
            if (!brochure) return ResponseHandler.notFound(res, 'Document not found in trash');
            const oldData = brochure.toJSON();

            if (brochure.fileUrl) {
                try {
                    const absolutePath = resolveUploadAbsolutePath(brochure.fileUrl);
                    if (absolutePath && fs.existsSync(absolutePath)) {
                        fs.unlinkSync(absolutePath);
                        const parentDir = path.dirname(absolutePath);
                        if (fs.existsSync(parentDir) && fs.readdirSync(parentDir).length === 0) fs.rmdirSync(parentDir);
                        const grandParentDir = path.dirname(parentDir);
                        if (
                            fs.existsSync(grandParentDir) &&
                            grandParentDir.includes(path.join('uploads', 'documents', 'brochure')) &&
                            fs.readdirSync(grandParentDir).length === 0
                        ) {
                            fs.rmdirSync(grandParentDir);
                        }
                    }
                } catch (fsError) {
                    logger.error('Error deleting brochure file', { error: fsError.message });
                }
            }

            await Brochure.deleteOne({ _id: id });

            await AuditService.logDelete(
                req.user,
                'Brochure',
                brochure._id,
                oldData,
                req,
                `Brochure '${brochure.title}' permanently deleted from trash by ${req.user.name || req.user.email}`
            );

            return ResponseHandler.success(res, 'Document permanently deleted');
        } catch (error) {
            logger.error('Permanently delete brochure error', { error: error.message });
            return ResponseHandler.serverError(res, 'Failed to permanently delete document', error);
        }
    }
}

module.exports = BrochureController;
