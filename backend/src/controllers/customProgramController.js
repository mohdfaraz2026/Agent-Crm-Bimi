const {
    CustomUniversity,
    CustomCourseCategory,
    CustomCourseSpecialization,
    CustomProgram,
} = require('../models');
const ResponseHandler = require('../utils/responseHandler');
const AuditService = require('../services/auditService');
const logger = require('../utils/logger');

class CustomProgramController {

    // ─────────────────────────────────────────
    // CUSTOM UNIVERSITIES
    // ─────────────────────────────────────────

    static async getAllUniversities(req, res) {
        try {
            const { country } = req.query;
            const query = country ? { country: { $regex: new RegExp(`^${country.trim()}$`, 'i') } } : {};
            const universities = await CustomUniversity.find(query).sort({ university_name: 1 });
            logger.info('Universities retrieved', { country, count: universities.length });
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
            const countries = await CustomUniversity.distinct('country');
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
            });
            if (existing) return ResponseHandler.badRequest(res, 'University already exists in this country');
            const university = await CustomUniversity.create(req.body);

            // Log audit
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
            const oldUni = await CustomUniversity.findById(id);
            const university = await CustomUniversity.findByIdAndUpdate(id, req.body, { new: true });
            if (!university) return ResponseHandler.notFound(res, 'University not found');

            // Log audit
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
            const university = await CustomUniversity.findById(id);
            if (!university) return ResponseHandler.notFound(res, 'University not found');

            // Cascade delete programs under this university
            await CustomProgram.deleteMany({ university_id: id });
            await CustomUniversity.findByIdAndDelete(id);

            // Log audit
            await AuditService.logDelete(
                req.user,
                'CustomUniversity',
                id,
                university.toJSON(),
                req,
                `Custom university '${university.university_name}' deleted by ${req.user.name || req.user.email}`
            );

            return ResponseHandler.success(res, 'University deleted');
        } catch (err) {
            logger.error('DeleteUniversity error', { error: err.message });
            return ResponseHandler.serverError(res, 'Failed to delete university', err);
        }
    }

    // ─────────────────────────────────────────
    // CUSTOM COURSE CATEGORIES
    // ─────────────────────────────────────────

    static async getAllCategories(req, res) {
        try {
            const categories = await CustomCourseCategory.find().sort({ category_name: 1 });
            return ResponseHandler.success(res, 'Categories retrieved', categories);
        } catch (err) {
            logger.error('GetAllCategories error', { error: err.message });
            return ResponseHandler.serverError(res, 'Failed to get categories', err);
        }
    }

    static async createCategory(req, res) {
        try {
            const category = await CustomCourseCategory.create(req.body);

            // Log audit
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
            const oldCat = await CustomCourseCategory.findById(id);
            const category = await CustomCourseCategory.findByIdAndUpdate(id, req.body, { new: true });
            if (!category) return ResponseHandler.notFound(res, 'Category not found');

            // Log audit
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
            const category = await CustomCourseCategory.findById(id);
            if (!category) return ResponseHandler.notFound(res, 'Category not found');

            await CustomCourseSpecialization.deleteMany({ category_id: id });
            await CustomProgram.updateMany({ course_category_id: id }, { $unset: { course_category_id: 1, specialization_id: 1 } });
            await CustomCourseCategory.findByIdAndDelete(id);

            // Log audit
            await AuditService.logDelete(
                req.user,
                'CustomCourseCategory',
                id,
                category.toJSON(),
                req,
                `Custom course category '${category.category_name}' deleted by ${req.user.name || req.user.email}`
            );

            return ResponseHandler.success(res, 'Category deleted');
        } catch (err) {
            logger.error('DeleteCategory error', { error: err.message });
            return ResponseHandler.serverError(res, 'Failed to delete category', err);
        }
    }

    // ─────────────────────────────────────────
    // CUSTOM COURSE SPECIALIZATIONS
    // ─────────────────────────────────────────

    static async getAllSpecializations(req, res) {
        try {
            const { category_id } = req.query;
            const query = category_id ? { category_id } : {};
            const specializations = await CustomCourseSpecialization.find(query)
                .populate('category_id', 'category_name')
                .sort({ specialization_name: 1 });
            return ResponseHandler.success(res, 'Specializations retrieved', specializations);
        } catch (err) {
            logger.error('GetAllSpecializations error', { error: err.message });
            return ResponseHandler.serverError(res, 'Failed to get specializations', err);
        }
    }

    static async createSpecialization(req, res) {
        try {
            const specialization = await CustomCourseSpecialization.create(req.body);

            // Log audit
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
            const oldSpec = await CustomCourseSpecialization.findById(id);
            const specialization = await CustomCourseSpecialization.findByIdAndUpdate(id, req.body, { new: true });
            if (!specialization) return ResponseHandler.notFound(res, 'Specialization not found');

            // Log audit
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
            const specialization = await CustomCourseSpecialization.findById(id);
            if (!specialization) return ResponseHandler.notFound(res, 'Specialization not found');

            await CustomProgram.updateMany({ specialization_id: id }, { $unset: { specialization_id: 1 } });
            await CustomCourseSpecialization.findByIdAndDelete(id);

            // Log audit
            await AuditService.logDelete(
                req.user,
                'CustomCourseSpecialization',
                id,
                specialization.toJSON(),
                req,
                `Custom course specialization '${specialization.specialization_name}' deleted by ${req.user.name || req.user.email}`
            );

            return ResponseHandler.success(res, 'Specialization deleted');
        } catch (err) {
            logger.error('DeleteSpecialization error', { error: err.message });
            return ResponseHandler.serverError(res, 'Failed to delete specialization', err);
        }
    }

    // ─────────────────────────────────────────
    // CUSTOM PROGRAMS
    // ─────────────────────────────────────────

    static async getAllPrograms(req, res) {
        try {
            const { university_id, category_id, specialization_id } = req.query;
            const query = {};
            if (university_id) query.university_id = university_id;
            if (category_id) query.course_category_id = category_id;
            if (specialization_id) query.specialization_id = specialization_id;

            const programs = await CustomProgram.find(query).sort({ course_name: 1 }).lean();

            // Manual population for hybrid refs
            const populated = await Promise.all(programs.map(async (p) => {
                const item = { ...p };

                // Resolve University
                if (p.university_type === 'custom') {
                    item.university_id = await CustomUniversity.findById(p.university_id);
                } else {
                    item.university_id = { id: p.university_id, university_name: 'External University', country: 'External' };
                }

                // Resolve Category
                if (p.course_category_id) {
                    if (p.category_type === 'custom') {
                        item.course_category_id = await CustomCourseCategory.findById(p.course_category_id);
                    } else {
                        item.course_category_id = { id: p.course_category_id, category_name: 'External Category' };
                    }
                }

                // Resolve Specialization
                if (p.specialization_id) {
                    if (p.specialization_type === 'custom') {
                        item.specialization_id = await CustomCourseSpecialization.findById(p.specialization_id);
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
            const program = await CustomProgram.create(req.body);

            // Log audit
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
            const oldProg = await CustomProgram.findById(id);
            const program = await CustomProgram.findByIdAndUpdate(id, req.body, { new: true });
            if (!program) return ResponseHandler.notFound(res, 'Program not found');

            // Log audit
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
            const program = await CustomProgram.findById(id);
            if (!program) return ResponseHandler.notFound(res, 'Program not found');

            await CustomProgram.findByIdAndDelete(id);

            // Log audit
            await AuditService.logDelete(
                req.user,
                'CustomProgram',
                id,
                program.toJSON(),
                req,
                `Custom program '${program.course_name}' deleted by ${req.user.name || req.user.email}`
            );

            return ResponseHandler.success(res, 'Program deleted');
        } catch (err) {
            logger.error('DeleteProgram error', { error: err.message });
            return ResponseHandler.serverError(res, 'Failed to delete program', err);
        }
    }

    /**
     * GET /api/custom-programs/search
     * Returns active custom programs normalized to match the external API shape.
     * The frontend merges these with external API results for seamless display.
     */
    static async getCustomProgramsForSearch(req, res) {
        try {
            const programs = await CustomProgram.find({ status: 'active' }).lean();

            // Normalize to match the external API program shape exactly
            const normalized = await Promise.all(programs.map(async (p) => {
                let univData = null;
                let catData = null;
                let specData = null;

                if (p.university_type === 'custom') {
                    const u = await CustomUniversity.findById(p.university_id);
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
                    // If external, frontend will have the full data, we just provide the ID
                    univData = { id: p.university_id, is_external: true };
                }

                if (p.course_category_id) {
                    if (p.category_type === 'custom') {
                        const c = await CustomCourseCategory.findById(p.course_category_id);
                        if (c) catData = { id: c._id?.toString(), name: c.category_name };
                    } else {
                        catData = { id: p.course_category_id, is_external: true };
                    }
                }

                if (p.specialization_id) {
                    if (p.specialization_type === 'custom') {
                        const s = await CustomCourseSpecialization.findById(p.specialization_id);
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
