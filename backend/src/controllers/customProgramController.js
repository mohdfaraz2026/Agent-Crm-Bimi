const {
    CustomUniversity,
    CustomCourseCategory,
    CustomCourseSpecialization,
    CustomProgram,
} = require('../models');
const ResponseHandler = require('../utils/responseHandler');
const AuditService = require('../services/auditService');
const logger = require('../utils/logger');

const isTrashViewRequested = (value) => String(value).toLowerCase() === 'true';

const ensureTrashAccess = (req, res, isTrashView) => {
    if (isTrashView && req.userRole !== 'SUPER_ADMIN') {
        ResponseHandler.forbidden(res, 'Only super admin can access custom program trash');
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
    doc.isDeleted = false;
    doc.deletedAt = null;
    doc.deletedById = null;
    doc.deletedByRole = null;
    doc.deletedByName = null;
    await doc.save();
};

const hasActive = async (Model, query) => (
    (await Model.countDocuments({ ...query, isDeleted: { $ne: true } })) > 0
);

const validateProgramReferences = async (programData) => {
    if (programData.university_type === 'custom') {
        const university = await CustomUniversity.findOne({
            _id: programData.university_id,
            isDeleted: { $ne: true },
        });
        if (!university) {
            return { ok: false, message: 'Selected custom university not found or deleted' };
        }
    }

    if (programData.category_type === 'custom' && programData.course_category_id) {
        const category = await CustomCourseCategory.findOne({
            _id: programData.course_category_id,
            isDeleted: { $ne: true },
        });
        if (!category) {
            return { ok: false, message: 'Selected custom category not found or deleted' };
        }
    }

    if (programData.specialization_type === 'custom' && programData.specialization_id) {
        const specialization = await CustomCourseSpecialization.findOne({
            _id: programData.specialization_id,
            isDeleted: { $ne: true },
        });
        if (!specialization) {
            return { ok: false, message: 'Selected custom specialization not found or deleted' };
        }

        if (programData.category_type === 'custom' && programData.course_category_id) {
            if (specialization.category_id?.toString() !== String(programData.course_category_id)) {
                return { ok: false, message: 'Specialization does not belong to selected category' };
            }
        }
    }

    return { ok: true };
};

class CustomProgramController {

    // ─────────────────────────────────────────
    // CUSTOM UNIVERSITIES
    // ─────────────────────────────────────────

    static async getAllUniversities(req, res) {
        try {
            const { country, onlyDeleted = 'false' } = req.query;
            const isTrashView = isTrashViewRequested(onlyDeleted);
            if (!ensureTrashAccess(req, res, isTrashView)) return;

            const query = {
                isDeleted: isTrashView ? true : { $ne: true },
            };
            if (country) {
                query.country = { $regex: new RegExp(`^${country.trim()}$`, 'i') };
            }

            const universities = await CustomUniversity.find(query).sort({ university_name: 1 });
            logger.info('Universities retrieved', { country, count: universities.length, isTrashView });
            return ResponseHandler.success(res, 'Universities retrieved', universities);
        } catch (err) {
            logger.error('GetAllUniversities error', { error: err.message });
            return ResponseHandler.serverError(res, 'Failed to get universities', err);
        }
    }

    // ─────────────────────────────────────────
    // DISTINCT COUNTRIES (for Brochure Upload Doc tab)
    // ─────────────────────────────────────────
    static async getDistinctCountries(req, res) {
        try {
            const countries = await CustomUniversity.distinct('country', { isDeleted: { $ne: true } });
            const sorted = countries.filter(Boolean).sort((a, b) => a.localeCompare(b));
            logger.info('Distinct countries retrieved', { count: sorted.length, countries: sorted });
            return ResponseHandler.success(res, 'Countries retrieved', sorted);
        } catch (err) {
            logger.error('GetDistinctCountries error', { error: err.message });
            return ResponseHandler.serverError(res, 'Failed to get countries', err);
        }
    }

    static async createUniversity(req, res) {
        try {
            const existing = await CustomUniversity.findOne({
                university_name: { $regex: new RegExp(`^${req.body.university_name?.trim()}$`, 'i') },
                country: req.body.country?.trim(),
                isDeleted: { $ne: true },
            });
            if (existing) return ResponseHandler.badRequest(res, 'University already exists in this country');
            const university = await CustomUniversity.create(req.body);

            await AuditService.logCreate(
                req.user,
                'CustomUniversity',
                university._id,
                university.toJSON(),
                req,
                `Custom university '${university.university_name}' (${university.country}) created by ${req.user.name || req.user.email}`
            );

            return ResponseHandler.success(res, 'University created', university);
        } catch (err) {
            logger.error('CreateUniversity error', { error: err.message });
            return ResponseHandler.serverError(res, 'Failed to create university', err);
        }
    }

    static async updateUniversity(req, res) {
        try {
            const { id } = req.params;
            const oldUni = await CustomUniversity.findById(id);
            if (!oldUni || oldUni.isDeleted) return ResponseHandler.notFound(res, 'University not found');

            const university = await CustomUniversity.findByIdAndUpdate(id, req.body, { new: true });

            await AuditService.logUpdate(
                req.user,
                'CustomUniversity',
                id,
                oldUni.toJSON(),
                university.toJSON(),
                req,
                `Custom university '${university.university_name}' updated by ${req.user.name || req.user.email}`
            );

            return ResponseHandler.success(res, 'University updated', university);
        } catch (err) {
            logger.error('UpdateUniversity error', { error: err.message });
            return ResponseHandler.serverError(res, 'Failed to update university', err);
        }
    }

    static async deleteUniversity(req, res) {
        try {
            const { id } = req.params;
            const university = await CustomUniversity.findById(id);
            if (!university) return ResponseHandler.notFound(res, 'University not found');

            await softDeleteDocument(university, req);
            const cascadedPrograms = await softDeleteMany(
                CustomProgram,
                { university_type: 'custom', university_id: id },
                req
            );

            await AuditService.logDelete(
                req.user,
                'CustomUniversity',
                id,
                university.toJSON(),
                req,
                `Custom university '${university.university_name}' moved to trash by ${req.user.name || req.user.email} (cascade programs: ${cascadedPrograms})`
            );

            return ResponseHandler.success(res, 'University deleted');
        } catch (err) {
            logger.error('DeleteUniversity error', { error: err.message });
            return ResponseHandler.serverError(res, 'Failed to delete university', err);
        }
    }

    static async restoreUniversity(req, res) {
        try {
            const { id } = req.params;
            const university = await CustomUniversity.findOne({ _id: id, isDeleted: true });
            if (!university) return ResponseHandler.notFound(res, 'University not found in trash');

            const activeDuplicate = await CustomUniversity.findOne({
                _id: { $ne: id },
                university_name: { $regex: new RegExp(`^${university.university_name}$`, 'i') },
                country: { $regex: new RegExp(`^${university.country}$`, 'i') },
                isDeleted: { $ne: true },
            });
            if (activeDuplicate) {
                return ResponseHandler.badRequest(res, 'An active university with same name and country already exists');
            }

            const oldData = university.toJSON();
            await restoreDeletedDocument(university);

            await AuditService.logUpdate(
                req.user,
                'CustomUniversity',
                id,
                oldData,
                university.toJSON(),
                req,
                `Custom university '${university.university_name}' restored from trash by ${req.user.name || req.user.email}`
            );

            return ResponseHandler.success(res, 'University restored', university);
        } catch (err) {
            logger.error('RestoreUniversity error', { error: err.message });
            return ResponseHandler.serverError(res, 'Failed to restore university', err);
        }
    }

    static async permanentlyDeleteUniversity(req, res) {
        try {
            const { id } = req.params;
            const university = await CustomUniversity.findOne({ _id: id, isDeleted: true });
            if (!university) return ResponseHandler.notFound(res, 'University not found in trash');

            const oldData = university.toJSON();

            const hasActivePrograms = await hasActive(CustomProgram, {
                university_type: 'custom',
                university_id: id,
            });
            if (hasActivePrograms) {
                return ResponseHandler.badRequest(res, 'Cannot permanently delete university while active linked programs exist');
            }

            await CustomProgram.deleteMany({ university_type: 'custom', university_id: id, isDeleted: true });
            await CustomUniversity.deleteOne({ _id: id });

            await AuditService.logDelete(
                req.user,
                'CustomUniversity',
                id,
                oldData,
                req,
                `Custom university '${university.university_name}' permanently deleted from trash by ${req.user.name || req.user.email}`
            );

            return ResponseHandler.success(res, 'University permanently deleted');
        } catch (err) {
            logger.error('PermanentlyDeleteUniversity error', { error: err.message });
            return ResponseHandler.serverError(res, 'Failed to permanently delete university', err);
        }
    }

    // ─────────────────────────────────────────
    // CUSTOM COURSE CATEGORIES
    // ─────────────────────────────────────────

    static async getAllCategories(req, res) {
        try {
            const { onlyDeleted = 'false' } = req.query;
            const isTrashView = isTrashViewRequested(onlyDeleted);
            if (!ensureTrashAccess(req, res, isTrashView)) return;

            const categories = await CustomCourseCategory.find({
                isDeleted: isTrashView ? true : { $ne: true },
            }).sort({ category_name: 1 });
            return ResponseHandler.success(res, 'Categories retrieved', categories);
        } catch (err) {
            logger.error('GetAllCategories error', { error: err.message });
            return ResponseHandler.serverError(res, 'Failed to get categories', err);
        }
    }

    static async createCategory(req, res) {
        try {
            const categoryName = req.body.category_name?.trim();
            const existing = await CustomCourseCategory.findOne({
                category_name: { $regex: new RegExp(`^${categoryName}$`, 'i') },
                isDeleted: { $ne: true },
            });
            if (existing) return ResponseHandler.badRequest(res, 'Category already exists');

            const category = await CustomCourseCategory.create(req.body);

            await AuditService.logCreate(
                req.user,
                'CustomCourseCategory',
                category._id,
                category.toJSON(),
                req,
                `Custom course category '${category.category_name}' created by ${req.user.name || req.user.email}`
            );

            return ResponseHandler.success(res, 'Category created', category);
        } catch (err) {
            if (err.code === 11000) return ResponseHandler.badRequest(res, 'Category already exists');
            logger.error('CreateCategory error', { error: err.message });
            return ResponseHandler.serverError(res, 'Failed to create category', err);
        }
    }

    static async updateCategory(req, res) {
        try {
            const { id } = req.params;
            const oldCat = await CustomCourseCategory.findById(id);
            if (!oldCat || oldCat.isDeleted) return ResponseHandler.notFound(res, 'Category not found');

            const category = await CustomCourseCategory.findByIdAndUpdate(id, req.body, { new: true });

            await AuditService.logUpdate(
                req.user,
                'CustomCourseCategory',
                id,
                oldCat.toJSON(),
                category.toJSON(),
                req,
                `Custom course category '${category.category_name}' updated by ${req.user.name || req.user.email}`
            );

            return ResponseHandler.success(res, 'Category updated', category);
        } catch (err) {
            logger.error('UpdateCategory error', { error: err.message });
            return ResponseHandler.serverError(res, 'Failed to update category', err);
        }
    }

    static async deleteCategory(req, res) {
        try {
            const { id } = req.params;
            const category = await CustomCourseCategory.findById(id);
            if (!category) return ResponseHandler.notFound(res, 'Category not found');

            await softDeleteDocument(category, req);
            const cascadedSpecializations = await softDeleteMany(
                CustomCourseSpecialization,
                { category_id: id },
                req
            );
            const cascadedPrograms = await softDeleteMany(
                CustomProgram,
                { category_type: 'custom', course_category_id: id },
                req
            );

            await AuditService.logDelete(
                req.user,
                'CustomCourseCategory',
                id,
                category.toJSON(),
                req,
                `Custom course category '${category.category_name}' moved to trash by ${req.user.name || req.user.email} (cascade specializations: ${cascadedSpecializations}, programs: ${cascadedPrograms})`
            );

            return ResponseHandler.success(res, 'Category deleted');
        } catch (err) {
            logger.error('DeleteCategory error', { error: err.message });
            return ResponseHandler.serverError(res, 'Failed to delete category', err);
        }
    }

    static async restoreCategory(req, res) {
        try {
            const { id } = req.params;
            const category = await CustomCourseCategory.findOne({ _id: id, isDeleted: true });
            if (!category) return ResponseHandler.notFound(res, 'Category not found in trash');

            const activeDuplicate = await CustomCourseCategory.findOne({
                _id: { $ne: id },
                category_name: { $regex: new RegExp(`^${category.category_name}$`, 'i') },
                isDeleted: { $ne: true },
            });
            if (activeDuplicate) {
                return ResponseHandler.badRequest(res, 'An active category with same name already exists');
            }

            const oldData = category.toJSON();
            await restoreDeletedDocument(category);

            await AuditService.logUpdate(
                req.user,
                'CustomCourseCategory',
                id,
                oldData,
                category.toJSON(),
                req,
                `Custom course category '${category.category_name}' restored from trash by ${req.user.name || req.user.email}`
            );

            return ResponseHandler.success(res, 'Category restored', category);
        } catch (err) {
            logger.error('RestoreCategory error', { error: err.message });
            return ResponseHandler.serverError(res, 'Failed to restore category', err);
        }
    }

    static async permanentlyDeleteCategory(req, res) {
        try {
            const { id } = req.params;
            const category = await CustomCourseCategory.findOne({ _id: id, isDeleted: true });
            if (!category) return ResponseHandler.notFound(res, 'Category not found in trash');

            const oldData = category.toJSON();

            const hasActiveSpecializations = await hasActive(CustomCourseSpecialization, { category_id: id });
            const hasActivePrograms = await hasActive(CustomProgram, {
                category_type: 'custom',
                course_category_id: id,
            });
            if (hasActiveSpecializations || hasActivePrograms) {
                return ResponseHandler.badRequest(res, 'Cannot permanently delete category while active linked records exist');
            }

            await CustomCourseSpecialization.deleteMany({ category_id: id, isDeleted: true });
            await CustomProgram.updateMany(
                { category_type: 'custom', course_category_id: id, isDeleted: true },
                { $unset: { course_category_id: 1, specialization_id: 1 } }
            );
            await CustomCourseCategory.deleteOne({ _id: id });

            await AuditService.logDelete(
                req.user,
                'CustomCourseCategory',
                id,
                oldData,
                req,
                `Custom course category '${category.category_name}' permanently deleted from trash by ${req.user.name || req.user.email}`
            );

            return ResponseHandler.success(res, 'Category permanently deleted');
        } catch (err) {
            logger.error('PermanentlyDeleteCategory error', { error: err.message });
            return ResponseHandler.serverError(res, 'Failed to permanently delete category', err);
        }
    }

    // ─────────────────────────────────────────
    // CUSTOM COURSE SPECIALIZATIONS
    // ─────────────────────────────────────────

    static async getAllSpecializations(req, res) {
        try {
            const { category_id, onlyDeleted = 'false' } = req.query;
            const isTrashView = isTrashViewRequested(onlyDeleted);
            if (!ensureTrashAccess(req, res, isTrashView)) return;

            const query = {
                isDeleted: isTrashView ? true : { $ne: true },
            };
            if (category_id) query.category_id = category_id;

            const specializations = await CustomCourseSpecialization.find(query)
                .populate({ path: 'category_id', select: 'category_name isDeleted' })
                .sort({ specialization_name: 1 });
            return ResponseHandler.success(res, 'Specializations retrieved', specializations);
        } catch (err) {
            logger.error('GetAllSpecializations error', { error: err.message });
            return ResponseHandler.serverError(res, 'Failed to get specializations', err);
        }
    }

    static async createSpecialization(req, res) {
        try {
            const category = await CustomCourseCategory.findOne({
                _id: req.body.category_id,
                isDeleted: { $ne: true },
            });
            if (!category) return ResponseHandler.badRequest(res, 'Parent category not found or deleted');

            const specializationName = req.body.specialization_name?.trim();
            const existing = await CustomCourseSpecialization.findOne({
                category_id: req.body.category_id,
                specialization_name: { $regex: new RegExp(`^${specializationName}$`, 'i') },
                isDeleted: { $ne: true },
            });
            if (existing) return ResponseHandler.badRequest(res, 'Specialization already exists in this category');

            const specialization = await CustomCourseSpecialization.create(req.body);

            await AuditService.logCreate(
                req.user,
                'CustomCourseSpecialization',
                specialization._id,
                specialization.toJSON(),
                req,
                `Custom course specialization '${specialization.specialization_name}' created by ${req.user.name || req.user.email}`
            );

            return ResponseHandler.success(res, 'Specialization created', specialization);
        } catch (err) {
            if (err.code === 11000) return ResponseHandler.badRequest(res, 'Specialization already exists in this category');
            logger.error('CreateSpecialization error', { error: err.message });
            return ResponseHandler.serverError(res, 'Failed to create specialization', err);
        }
    }

    static async updateSpecialization(req, res) {
        try {
            const { id } = req.params;
            const oldSpec = await CustomCourseSpecialization.findById(id);
            if (!oldSpec || oldSpec.isDeleted) return ResponseHandler.notFound(res, 'Specialization not found');

            if (req.body.category_id) {
                const parentCategory = await CustomCourseCategory.findOne({
                    _id: req.body.category_id,
                    isDeleted: { $ne: true },
                });
                if (!parentCategory) return ResponseHandler.badRequest(res, 'Parent category not found or deleted');
            }

            const specialization = await CustomCourseSpecialization.findByIdAndUpdate(id, req.body, { new: true });

            await AuditService.logUpdate(
                req.user,
                'CustomCourseSpecialization',
                id,
                oldSpec.toJSON(),
                specialization.toJSON(),
                req,
                `Custom course specialization '${specialization.specialization_name}' updated by ${req.user.name || req.user.email}`
            );

            return ResponseHandler.success(res, 'Specialization updated', specialization);
        } catch (err) {
            logger.error('UpdateSpecialization error', { error: err.message });
            return ResponseHandler.serverError(res, 'Failed to update specialization', err);
        }
    }

    static async deleteSpecialization(req, res) {
        try {
            const { id } = req.params;
            const specialization = await CustomCourseSpecialization.findById(id);
            if (!specialization) return ResponseHandler.notFound(res, 'Specialization not found');

            await softDeleteDocument(specialization, req);
            const cascadedPrograms = await softDeleteMany(
                CustomProgram,
                { specialization_type: 'custom', specialization_id: id },
                req
            );

            await AuditService.logDelete(
                req.user,
                'CustomCourseSpecialization',
                id,
                specialization.toJSON(),
                req,
                `Custom course specialization '${specialization.specialization_name}' moved to trash by ${req.user.name || req.user.email} (cascade programs: ${cascadedPrograms})`
            );

            return ResponseHandler.success(res, 'Specialization deleted');
        } catch (err) {
            logger.error('DeleteSpecialization error', { error: err.message });
            return ResponseHandler.serverError(res, 'Failed to delete specialization', err);
        }
    }

    static async restoreSpecialization(req, res) {
        try {
            const { id } = req.params;
            const specialization = await CustomCourseSpecialization.findOne({ _id: id, isDeleted: true });
            if (!specialization) return ResponseHandler.notFound(res, 'Specialization not found in trash');

            const parentCategory = await CustomCourseCategory.findOne({
                _id: specialization.category_id,
                isDeleted: { $ne: true },
            });
            if (!parentCategory) {
                return ResponseHandler.badRequest(res, 'Cannot restore specialization because parent category is deleted. Restore category first');
            }

            const activeDuplicate = await CustomCourseSpecialization.findOne({
                _id: { $ne: id },
                category_id: specialization.category_id,
                specialization_name: { $regex: new RegExp(`^${specialization.specialization_name}$`, 'i') },
                isDeleted: { $ne: true },
            });
            if (activeDuplicate) {
                return ResponseHandler.badRequest(res, 'An active specialization with same name already exists in this category');
            }

            const oldData = specialization.toJSON();
            await restoreDeletedDocument(specialization);

            await AuditService.logUpdate(
                req.user,
                'CustomCourseSpecialization',
                id,
                oldData,
                specialization.toJSON(),
                req,
                `Custom course specialization '${specialization.specialization_name}' restored from trash by ${req.user.name || req.user.email}`
            );

            return ResponseHandler.success(res, 'Specialization restored', specialization);
        } catch (err) {
            logger.error('RestoreSpecialization error', { error: err.message });
            return ResponseHandler.serverError(res, 'Failed to restore specialization', err);
        }
    }

    static async permanentlyDeleteSpecialization(req, res) {
        try {
            const { id } = req.params;
            const specialization = await CustomCourseSpecialization.findOne({ _id: id, isDeleted: true });
            if (!specialization) return ResponseHandler.notFound(res, 'Specialization not found in trash');

            const oldData = specialization.toJSON();

            const hasActivePrograms = await hasActive(CustomProgram, {
                specialization_type: 'custom',
                specialization_id: id,
            });
            if (hasActivePrograms) {
                return ResponseHandler.badRequest(res, 'Cannot permanently delete specialization while active linked programs exist');
            }

            await CustomProgram.updateMany(
                { specialization_type: 'custom', specialization_id: id, isDeleted: true },
                { $unset: { specialization_id: 1 } }
            );
            await CustomCourseSpecialization.deleteOne({ _id: id });

            await AuditService.logDelete(
                req.user,
                'CustomCourseSpecialization',
                id,
                oldData,
                req,
                `Custom course specialization '${specialization.specialization_name}' permanently deleted from trash by ${req.user.name || req.user.email}`
            );

            return ResponseHandler.success(res, 'Specialization permanently deleted');
        } catch (err) {
            logger.error('PermanentlyDeleteSpecialization error', { error: err.message });
            return ResponseHandler.serverError(res, 'Failed to permanently delete specialization', err);
        }
    }

    // ─────────────────────────────────────────
    // CUSTOM PROGRAMS
    // ─────────────────────────────────────────

    static async getAllPrograms(req, res) {
        try {
            const { university_id, category_id, specialization_id, onlyDeleted = 'false' } = req.query;
            const isTrashView = isTrashViewRequested(onlyDeleted);
            if (!ensureTrashAccess(req, res, isTrashView)) return;

            const query = {
                isDeleted: isTrashView ? true : { $ne: true },
            };
            if (university_id) query.university_id = university_id;
            if (category_id) query.course_category_id = category_id;
            if (specialization_id) query.specialization_id = specialization_id;

            const programs = await CustomProgram.find(query).sort({ course_name: 1 }).lean();

            const populated = await Promise.all(programs.map(async (p) => {
                const item = { ...p };

                if (p.university_type === 'custom') {
                    item.university_id = await CustomUniversity.findOne({
                        _id: p.university_id,
                        ...(isTrashView ? {} : { isDeleted: { $ne: true } }),
                    });
                } else {
                    item.university_id = { id: p.university_id, university_name: 'External University', country: 'External' };
                }

                if (p.course_category_id) {
                    if (p.category_type === 'custom') {
                        item.course_category_id = await CustomCourseCategory.findOne({
                            _id: p.course_category_id,
                            ...(isTrashView ? {} : { isDeleted: { $ne: true } }),
                        });
                    } else {
                        item.course_category_id = { id: p.course_category_id, category_name: 'External Category' };
                    }
                }

                if (p.specialization_id) {
                    if (p.specialization_type === 'custom') {
                        item.specialization_id = await CustomCourseSpecialization.findOne({
                            _id: p.specialization_id,
                            ...(isTrashView ? {} : { isDeleted: { $ne: true } }),
                        });
                    } else {
                        item.specialization_id = { id: p.specialization_id, specialization_name: 'External Specialization' };
                    }
                }

                return item;
            }));

            return ResponseHandler.success(res, 'Programs retrieved', populated);
        } catch (err) {
            logger.error('GetAllPrograms error', { error: err.message });
            return ResponseHandler.serverError(res, 'Failed to get programs', err);
        }
    }

    static async createProgram(req, res) {
        try {
            const validation = await validateProgramReferences(req.body);
            if (!validation.ok) return ResponseHandler.badRequest(res, validation.message);

            const program = await CustomProgram.create(req.body);

            await AuditService.logCreate(
                req.user,
                'CustomProgram',
                program._id,
                program.toJSON(),
                req,
                `Custom program '${program.course_name}' created by ${req.user.name || req.user.email}`
            );

            return ResponseHandler.success(res, 'Program created', program);
        } catch (err) {
            logger.error('CreateProgram error', { error: err.message });
            return ResponseHandler.serverError(res, 'Failed to create program', err);
        }
    }

    static async updateProgram(req, res) {
        try {
            const { id } = req.params;
            const oldProg = await CustomProgram.findById(id);
            if (!oldProg || oldProg.isDeleted) return ResponseHandler.notFound(res, 'Program not found');

            const mergedPayload = {
                ...oldProg.toObject(),
                ...req.body,
            };
            const validation = await validateProgramReferences(mergedPayload);
            if (!validation.ok) return ResponseHandler.badRequest(res, validation.message);

            const program = await CustomProgram.findByIdAndUpdate(id, req.body, { new: true });

            await AuditService.logUpdate(
                req.user,
                'CustomProgram',
                id,
                oldProg.toJSON(),
                program.toJSON(),
                req,
                `Custom program '${program.course_name}' updated by ${req.user.name || req.user.email}`
            );

            return ResponseHandler.success(res, 'Program updated', program);
        } catch (err) {
            logger.error('UpdateProgram error', { error: err.message });
            return ResponseHandler.serverError(res, 'Failed to update program', err);
        }
    }

    static async deleteProgram(req, res) {
        try {
            const { id } = req.params;
            const program = await CustomProgram.findById(id);
            if (!program) return ResponseHandler.notFound(res, 'Program not found');

            await softDeleteDocument(program, req);

            await AuditService.logDelete(
                req.user,
                'CustomProgram',
                id,
                program.toJSON(),
                req,
                `Custom program '${program.course_name}' moved to trash by ${req.user.name || req.user.email}`
            );

            return ResponseHandler.success(res, 'Program deleted');
        } catch (err) {
            logger.error('DeleteProgram error', { error: err.message });
            return ResponseHandler.serverError(res, 'Failed to delete program', err);
        }
    }

    static async restoreProgram(req, res) {
        try {
            const { id } = req.params;
            const program = await CustomProgram.findOne({ _id: id, isDeleted: true });
            if (!program) return ResponseHandler.notFound(res, 'Program not found in trash');

            const validation = await validateProgramReferences(program.toObject());
            if (!validation.ok) {
                return ResponseHandler.badRequest(res, `Cannot restore program: ${validation.message}`);
            }

            const oldData = program.toJSON();
            await restoreDeletedDocument(program);

            await AuditService.logUpdate(
                req.user,
                'CustomProgram',
                id,
                oldData,
                program.toJSON(),
                req,
                `Custom program '${program.course_name}' restored from trash by ${req.user.name || req.user.email}`
            );

            return ResponseHandler.success(res, 'Program restored', program);
        } catch (err) {
            logger.error('RestoreProgram error', { error: err.message });
            return ResponseHandler.serverError(res, 'Failed to restore program', err);
        }
    }

    static async permanentlyDeleteProgram(req, res) {
        try {
            const { id } = req.params;
            const program = await CustomProgram.findOne({ _id: id, isDeleted: true });
            if (!program) return ResponseHandler.notFound(res, 'Program not found in trash');

            const oldData = program.toJSON();
            await CustomProgram.deleteOne({ _id: id });

            await AuditService.logDelete(
                req.user,
                'CustomProgram',
                id,
                oldData,
                req,
                `Custom program '${program.course_name}' permanently deleted from trash by ${req.user.name || req.user.email}`
            );

            return ResponseHandler.success(res, 'Program permanently deleted');
        } catch (err) {
            logger.error('PermanentlyDeleteProgram error', { error: err.message });
            return ResponseHandler.serverError(res, 'Failed to permanently delete program', err);
        }
    }

    /**
     * GET /api/custom-programs/search
     * Returns active custom programs normalized to match the external API shape.
     * The frontend merges these with external API results for seamless display.
     */
    static async getCustomProgramsForSearch(req, res) {
        try {
            const programs = await CustomProgram.find({ status: 'active', isDeleted: { $ne: true } }).lean();

            const normalized = await Promise.all(programs.map(async (p) => {
                let univData = null;
                let catData = null;
                let specData = null;

                if (p.university_type === 'custom') {
                    const u = await CustomUniversity.findOne({ _id: p.university_id, isDeleted: { $ne: true } });
                    if (u) {
                        univData = {
                            id: u._id?.toString(),
                            name: u.university_name,
                            country: u.country,
                            email: u.university_email || null,
                            cc: u.university_email_cc || null,
                        };
                    }
                } else {
                    univData = { id: p.university_id, is_external: true };
                }

                if (p.course_category_id) {
                    if (p.category_type === 'custom') {
                        const c = await CustomCourseCategory.findOne({ _id: p.course_category_id, isDeleted: { $ne: true } });
                        if (c) catData = { id: c._id?.toString(), name: c.category_name };
                    } else {
                        catData = { id: p.course_category_id, is_external: true };
                    }
                }

                if (p.specialization_id) {
                    if (p.specialization_type === 'custom') {
                        const s = await CustomCourseSpecialization.findOne({ _id: p.specialization_id, isDeleted: { $ne: true } });
                        if (s) specData = { id: s._id?.toString(), name: s.specialization_name };
                    } else {
                        specData = { id: p.specialization_id, is_external: true };
                    }
                }

                return {
                    id: `custom_${p._id}`,
                    university_id: p.university_id,
                    course_category_id: p.course_category_id,
                    specialization_id: p.specialization_id,
                    university_type: p.university_type,
                    category_type: p.category_type,
                    specialization_type: p.specialization_type,
                    course_name: p.course_name,
                    level: p.level || '',
                    intake: p.intake || '',
                    study_mode: p.study_mode || '',
                    duration: p.duration || '',
                    application_deadline: p.application_deadline || '',
                    tution_fee: p.tuition_fee || '',
                    total_fee: p.total_fee || '',
                    total_tuition_fee: p.total_tuition_fee || '',
                    commission: p.commission || '',
                    university: univData,
                    course_category: catData,
                    course_specialization: specData,
                    _source: 'custom',
                };
            }));

            return ResponseHandler.success(res, 'Custom programs retrieved', normalized);
        } catch (err) {
            logger.error('GetCustomProgramsForSearch error', { error: err.message });
            return ResponseHandler.serverError(res, 'Failed to get custom programs for search', err);
        }
    }
}

module.exports = CustomProgramController;
