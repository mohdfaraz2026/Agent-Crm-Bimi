const Student = require('../models/Student');
const { generateTempStudentId } = require('../utils/generateTempId');
const { generateStudentCode } = require('../utils/studentCodeGenerator');
const Agent = require('../models/Agent');
const AgentStaff = require('../models/AgentStaff');
const Counsellor = require('../models/Counsellor');
const AuditService = require('../services/auditService');
const crypto = require('crypto');
const emailService = require('../services/emailService');

/**
 * Map form fields to database schema fields
 */
const mapFormToSchema = (formData) => {
    // Helper to convert empty strings to undefined (to avoid enum/date validation errors)
    const sanitize = (val) => (val === '' || val === null ? undefined : val);

    return {
        firstName: formData.firstName,
        lastName: formData.lastName,
        email: formData.email?.toLowerCase(),
        phone: formData.mobile,
        countryCode: formData.c_code,
        fatherName: formData.father,
        motherName: formData.mother,
        dateOfBirth: sanitize(formData.dob),
        firstLanguage: formData.first_language,
        nationality: sanitize(formData.nationality), // Enum-like (if restricted)
        passportNumber: formData.passport_number,
        passportExpiry: sanitize(formData.passport_expiry),
        maritalStatus: sanitize(formData.marital_status), // Enum
        gender: sanitize(formData.gender), // Enum
        address: formData.home_address,
        city: formData.city,
        state: formData.state,
        country: formData.country,
        postalCode: formData.zipcode,
        educationCountry: sanitize(formData.education_country),
        highestLevel: sanitize(formData.highest_level),
        gradingScheme: sanitize(formData.grading_scheme),
        gradeAverage: formData.grade_average,
        examType: formData.exam_type,
        examDate: sanitize(formData.exam_date),
        listeningScore: formData.listening_score,
        readingScore: formData.reading_score,
        writingScore: formData.writing_score,
        speakingScore: formData.speaking_score,
        overallScore: formData.overall_score,
        visaRefusal: formData.visa_refusal,
        studyPermit: formData.study_permit,
        backgroundDetails: formData.background_details,
        referredBy: formData.referredBy,
        // Detailed academic fields
        qualifications: formData.qualifications,
        academicLevel: formData.academic_level,
        homeContactNumber: formData.home_contact_number,
        // NEET Details
        neet_year: formData.neet_year,
        neet_marks: formData.neet_marks,
        neet_rank: formData.neet_rank,
        neetYear: formData.neet_year,
        neetMarks: formData.neet_marks,
        neetRank: formData.neet_rank,
        // Transfer Student Details
        transfer_program: formData.transfer_program,
        transfer_year: formData.transfer_year,
        transfer_grade: formData.transfer_grade,
        transfer_country: formData.transfer_country,
        transferProgram: formData.transfer_program,
        transferYearSemester: formData.transfer_year,
        transferGrade: formData.transfer_grade,
        transferCountry: formData.transfer_country
    };
};

/**
 * Create initial draft (Step 1)
 * POST /api/students/draft/step1
 */
exports.createDraft = async (req, res) => {
    try {
        const formData = req.body;
        const EmailVerification = require('../models/EmailVerification');

        // NEW: Check email verification first
        const verification = await EmailVerification.findOne({
            email: formData.email?.toLowerCase(),
            verified: true,
            expiresAt: { $gt: new Date() }
        });

        if (!verification) {
            return res.status(403).json({
                success: false,
                code: 'EMAIL_NOT_VERIFIED',
                message: 'Please verify your email before proceeding'
            });
        }

        // Check for existing completed registration with this email
        const existingCompleted = await Student.findOne({
            email: formData.email?.toLowerCase(),
            isCompleted: true
        });

        if (existingCompleted) {
            return res.status(400).json({
                success: false,
                code: 'EMAIL_ALREADY_REGISTERED',
                message: 'This email is already registered. Please use a different email or contact support.'
            });
        }

        // Check if incomplete registration exists with this email
        let student = await Student.findOne({
            email: formData.email?.toLowerCase(),
            isCompleted: false
        });

        const mappedData = mapFormToSchema(formData);

        if (student) {
            // Update existing incomplete draft with all mapped data
            Object.keys(mappedData).forEach(key => {
                if (mappedData[key] !== undefined) {
                    student[key] = mappedData[key];
                }
            });

            // Ensure uniqueId is generated if missing (e.g. legacy drafts)
            if (!student.uniqueId) {
                const studentUniqueId = await generateStudentCode();
                student.studentId = studentUniqueId;
                student.uniqueId = studentUniqueId;
            }

            // Resolve agentId/addedBy if missing
            if (student.referredBy && !student.agentId) {
                const agentDoc = await Agent.findOne({ uniqueId: student.referredBy }).select('_id').lean();
                if (agentDoc) {
                    student.agentId = agentDoc._id;
                    student.addedBy = agentDoc._id;
                    student.addedByRole = 'AGENT';
                    student.addedByModel = 'Agent';
                } else {
                    const staffDoc = await AgentStaff.findOne({ uniqueId: student.referredBy }).select('agent_id _id').lean();
                    if (staffDoc) {
                        student.agentId = staffDoc.agent_id;
                        student.addedBy = staffDoc._id;
                        student.addedByRole = 'AGENT_STAFF';
                        student.addedByModel = 'AgentStaff';
                    } else {
                        const counsellorDoc = await Counsellor.findOne({ uniqueId: student.referredBy }).select('_id').lean();
                        if (counsellorDoc) {
                            student.counsellorId = counsellorDoc._id;
                            student.addedBy = counsellorDoc._id;
                            student.addedByRole = 'COUNSELLOR';
                            student.addedByModel = 'Counsellor';
                        }
                    }
                }
            }

            student.lastSavedStep = 1;
            student.isEmailVerified = true;
            student.emailVerifiedAt = new Date();
 
            const oldStudent = await Student.findById(student._id).lean();
            await student.save();

            // Log audit event
            await AuditService.logUpdate(
                req.user || { role: 'STUDENT', email: student.email },
                'Student',
                student._id,
                oldStudent || {}, 
                student.toJSON(),
                req,
                `Student draft for ${student.firstName} ${student.lastName} updated (Step 1) by ${req.user ? (req.user.name || req.user.email) : student.email}`
            );
        } else {
            // Create new draft
            const tempStudentId = generateTempStudentId();
            const studentUniqueId = await generateStudentCode();

            student = new Student({
                tempStudentId,
                studentId: studentUniqueId,
                uniqueId: studentUniqueId,
                ...mappedData,
                currentStep: 1,
                lastSavedStep: 1,
                isDraft: true,
                isCompleted: false,
                isEmailVerified: true,
                emailVerifiedAt: new Date()
            });

            // Resolve agentId/addedBy immediately for visibility
            if (student.referredBy) {
                // Try Agent first
                const agentDoc = await Agent.findOne({ uniqueId: student.referredBy }).select('_id').lean();
                if (agentDoc) {
                    student.agentId = agentDoc._id;
                    student.addedBy = agentDoc._id;
                    student.addedByRole = 'AGENT';
                    student.addedByModel = 'Agent';
                } else {
                    // Try AgentStaff
                    const staffDoc = await AgentStaff.findOne({ uniqueId: student.referredBy }).select('agent_id _id').lean();
                    if (staffDoc) {
                        student.agentId = staffDoc.agent_id;
                        student.addedBy = staffDoc._id;
                        student.addedByRole = 'AGENT_STAFF';
                        student.addedByModel = 'AgentStaff';
                    } else {
                        // Try Counsellor
                        const counsellorDoc = await Counsellor.findOne({ uniqueId: student.referredBy }).select('_id').lean();
                        if (counsellorDoc) {
                            student.counsellorId = counsellorDoc._id;
                            student.addedBy = counsellorDoc._id;
                            student.addedByRole = 'COUNSELLOR';
                            student.addedByModel = 'Counsellor';
                        }
                    }
                }
            }

            await student.save();

            // Log audit event
            await AuditService.logCreate(
                req.user || { role: 'STUDENT', email: student.email },
                'Student',
                student._id,
                student.toJSON(),
                req,
                `New student registration draft created for ${student.firstName} ${student.lastName} (${student.email})`
            );
        }

        let setupToken = null;
        if (formData.shouldComplete) {
            setupToken = crypto.randomBytes(32).toString('hex');
            const hashedToken = crypto.createHash('sha256').update(setupToken).digest('hex');
            const tokenExpires = new Date(Date.now() + 24 * 60 * 60 * 1000);

            student.isCompleted = true;
            student.isDraft = false;
            student.isPasswordSet = false;
            student.passwordSetupToken = hashedToken;
            student.passwordSetupExpires = tokenExpires;

            await student.save();

            // Send welcome email and admin notifications (background)
            try {
                emailService.sendStudentWelcomeEmail(student, setupToken).catch(err => console.error('Background Welcome Email Error:', err));
                
                // Trigger internal admin/agent notifications
                if (student.referredBy) {
                    (async () => {
                        try {
                            const { resolveReferrerAndNotify } = require('../utils/registrationHelpers');
                            await resolveReferrerAndNotify(student);
                        } catch (err) {
                            console.error('Background Notification Error:', err);
                        }
                    })();
                }
            } catch (error) {
                console.error('Email trigger error:', error);
            }
        }

        res.status(200).json({
            success: true,
            tempStudentId: student.tempStudentId,
            uniqueId: student.uniqueId,
            currentStep: student.currentStep,
            setupToken: setupToken, // Return setupToken if completed
            message: formData.shouldComplete ? 'Registration completed successfully' : 'Step 1 saved successfully'
        });
    } catch (error) {
        console.error('Error creating draft:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to save Step 1',
            error: error.message
        });
    }
};

/**
 * Update draft step
 * PUT /api/students/draft/:tempId/step/:stepNumber
 */
exports.updateDraftStep = async (req, res) => {
    try {
        const { tempId, stepNumber } = req.params;
        const { stepData } = req.body;

        const student = await Student.findOne({
            tempStudentId: tempId,
            isDraft: true
        });

        if (!student) {
            return res.status(404).json({
                success: false,
                message: 'Draft not found'
            });
        }

        // Map and update step-specific data
        const mappedData = mapFormToSchema(stepData);
        const oldStudent = student.toJSON();
        Object.keys(mappedData).forEach(key => {
            if (mappedData[key] !== undefined) {
                student[key] = mappedData[key];
            }
        });

        // Update tracking fields
        const step = parseInt(stepNumber);
        student.currentStep = step;
        student.lastSavedStep = Math.max(student.lastSavedStep, step);

        await student.save();

        // Log audit event
        await AuditService.logUpdate(
            req.user || { role: 'STUDENT', email: student.email },
            'Student',
            student._id,
            oldStudent,
            student.toJSON(),
            req,
            `Student draft for ${student.firstName} ${student.lastName} updated to Step ${step}`
        );

        res.status(200).json({
            success: true,
            currentStep: student.currentStep,
            message: `Step ${step} saved successfully`
        });
    } catch (error) {
        console.error('Error updating draft step:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to save step',
            error: error.message
        });
    }
};

/**
 * Get draft data (Resume)
 * GET /api/students/draft/:tempId
 */
exports.getDraft = async (req, res) => {
    try {
        const { tempId } = req.params;

        const student = await Student.findOne({
            tempStudentId: tempId,
            isDraft: true
        });

        if (!student) {
            return res.status(404).json({
                success: false,
                message: 'Draft not found or expired'
            });
        }

        // Helper to format date to YYYY-MM-DD for input[type="date"]
        const formatDateForInput = (date) => {
            if (!date) return '';
            const d = new Date(date);
            if (isNaN(d.getTime())) return '';
            const year = d.getFullYear();
            const month = String(d.getMonth() + 1).padStart(2, '0');
            const day = String(d.getDate()).padStart(2, '0');
            return `${year}-${month}-${day}`;
        };

        // Map schema fields back to form fields
        const formData = {
            firstName: student.firstName,
            lastName: student.lastName,
            email: student.email,
            mobile: student.phone,
            c_code: student.countryCode,
            father: student.fatherName,
            mother: student.motherName,
            dob: formatDateForInput(student.dateOfBirth),
            first_language: student.firstLanguage,
            nationality: student.nationality,
            passport_number: student.passportNumber,
            passport_expiry: formatDateForInput(student.passportExpiry),
            marital_status: student.maritalStatus,
            gender: student.gender,
            home_address: student.address,
            city: student.city,
            state: student.state,
            country: student.country,
            zipcode: student.postalCode,
            education_country: student.educationCountry,
            highest_level: student.highestLevel,
            grading_scheme: student.gradingScheme,
            grade_average: student.gradeAverage,
            exam_type: student.examType,
            exam_date: formatDateForInput(student.examDate),
            listening_score: student.listeningScore,
            reading_score: student.readingScore,
            writing_score: student.writingScore,
            speaking_score: student.speakingScore,
            overall_score: student.overallScore,
            visa_refusal: student.visaRefusal,
            study_permit: student.studyPermit,
            background_details: student.backgroundDetails,
            referredBy: student.referredBy
        };

        res.status(200).json({
            success: true,
            student: {
                tempStudentId: student.tempStudentId,
                currentStep: student.currentStep,
                lastSavedStep: student.lastSavedStep,
                formData,
                referredBy: student.referredBy,
                isEmailVerified: student.isEmailVerified
            }
        });
    } catch (error) {
        console.error('Error fetching draft:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to retrieve draft',
            error: error.message
        });
    }
};

/**
 * Complete registration (Final submission)
 * POST /api/students/draft/:tempId/complete
 */
exports.completeDraft = async (req, res) => {
    try {
        const { tempId } = req.params;
        const { finalStepData, password } = req.body;

        const student = await Student.findOne({
            tempStudentId: tempId,
            isDraft: true
        });

        if (!student) {
            return res.status(404).json({
                success: false,
                message: 'Draft not found'
            });
        }

        // Check if email already exists for completed students
        const existingStudent = await Student.findOne({
            email: student.email,
            isCompleted: true,
            _id: { $ne: student._id }
        });

        if (existingStudent) {
            return res.status(400).json({
                success: false,
                code: 'EMAIL_EXISTS',
                message: 'Email already registered. Please use a different email.'
            });
        }

        // Update final step data with proper mapping
        if (finalStepData) {
            const mappedData = mapFormToSchema(finalStepData);
            Object.keys(mappedData).forEach(key => {
                if (mappedData[key] !== undefined) {
                    student[key] = mappedData[key];
                }
            });
        }

        // Set password if provided
        if (password) {
            student.password = password;
        }

        // Unique ID and Agent Mapping are now handled in Step 1 (createDraft)

        // Generate setup token (expires in 24 hours)
        const crypto = require('crypto');
        const setupToken = crypto.randomBytes(32).toString('hex');
        const hashedToken = crypto.createHash('sha256').update(setupToken).digest('hex');
        const tokenExpires = new Date(Date.now() + 24 * 60 * 60 * 1000);

        const oldStudent = student.toJSON();
        // Mark as completed
        student.isCompleted = true;
        student.isDraft = false;
        student.currentStep = 5;
        student.lastSavedStep = 5;
        student.isPasswordSet = false;
        student.passwordSetupToken = hashedToken;
        student.passwordSetupExpires = tokenExpires;

        await student.save();

        // Log audit event
        await AuditService.logUpdate(
            req.user || { role: 'STUDENT', email: student.email },
            'Student',
            student._id,
            oldStudent,
            student.toJSON(),
            req,
            `Student registration completed for ${student.firstName} ${student.lastName} (${student.email})`
        );

        // Send welcome email and admin notifications (background)
        try {
            emailService.sendStudentWelcomeEmail(student, setupToken).catch(err => console.error('Background Welcome Email Error:', err));
            
            // Trigger internal admin/agent notifications
            if (student.referredBy) {
                (async () => {
                    try {
                        const { resolveReferrerAndNotify } = require('../utils/registrationHelpers');
                        await resolveReferrerAndNotify(student);
                    } catch (err) {
                        console.error('Background Notification Error:', err);
                    }
                })();
            }
        } catch (error) {
            console.error('Email trigger error:', error);
        }

        res.status(200).json({
            success: true,
            studentId: student._id,
            uniqueId: student.uniqueId,
            setupToken: setupToken,
            message: 'Registration completed successfully'
        });
    } catch (error) {
        console.error('Error completing registration:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to complete registration',
            error: error.message
        });
    }
};

/**
 * Delete old drafts (Cleanup - can be called by cron job)
 * DELETE /api/students/draft/cleanup
 */
exports.cleanupOldDrafts = async (req, res) => {
    try {
        const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);

        const fs = require('fs');
        const path = require('path');

        const draftsToDelete = await Student.find({
            isDraft: true,
            isCompleted: false,
            createdAt: { $lt: thirtyDaysAgo }
        });

        for (const draft of draftsToDelete) {
            try {
                const baseUploadPath = 'uploads/documents/students';

                // 1. Try Email-based folder
                if (draft.email) {
                    const safeName = `${draft.firstName}_${draft.lastName}`.replace(/[^a-zA-Z0-9]/g, '_');
                    const safeEmail = draft.email.replace(/[^a-zA-Z0-9]/g, '_');
                    const emailFolder = `${safeName}_${safeEmail}`;
                    const emailPath = path.join(process.cwd(), baseUploadPath, emailFolder);
                    if (fs.existsSync(emailPath)) {
                        fs.rmSync(emailPath, { recursive: true, force: true });
                        console.log(`Deleted draft folder (Email): ${emailPath}`);
                    }
                }

                // 2. Legacy: TempId
                const safeName = `${draft.firstName}_${draft.lastName}`.replace(/[^a-zA-Z0-9]/g, '_');
                const folderName = `${safeName}_${draft.tempStudentId}`;
                const fullPath = path.join(process.cwd(), baseUploadPath, folderName);

                if (fs.existsSync(fullPath)) {
                    fs.rmSync(fullPath, { recursive: true, force: true });
                    console.log(`Deleted draft folder (TempId): ${fullPath}`);
                }
            } catch (err) {
                console.error(`Error deleting folder for draft ${draft._id}:`, err);
            }
        }

        const result = await Student.deleteMany({
            isDraft: true,
            isCompleted: false,
            createdAt: { $lt: thirtyDaysAgo }
        });

        res.status(200).json({
            success: true,
            message: `Cleaned up ${result.deletedCount} old drafts`
        });
    } catch (error) {
        console.error('Error cleaning up drafts:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to cleanup drafts',
            error: error.message
        });
    }
};
