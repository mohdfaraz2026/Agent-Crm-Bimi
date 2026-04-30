const { Agent, Counsellor, AgentSource, User, Notification } = require('../models');
const AuditService = require('../services/auditService');
const ResponseHandler = require('../utils/responseHandler');
const { v4: uuidv4 } = require('uuid');
const crypto = require('crypto');
const otpGenerator = require('../utils/otpGenerator');
const emailService = require('../services/emailService');
const { getFrontendUrl } = require('../config/envConfig');
const logger = require('../utils/logger');

// In-memory OTP storage for simplicity in public registration
// For production, this should ideally be in Redis or a DB collection
const otpStore = new Map();

const getRegistrationSourceId = async () => {
    let registrationSource = await AgentSource.findOne({ name: { $regex: /^Registration$/i } });
    if (registrationSource) return registrationSource._id;

    const maxOrderSource = await AgentSource.findOne().sort({ order: -1 });
    registrationSource = await AgentSource.create({
        name: 'Registration',
        order: maxOrderSource ? maxOrderSource.order + 1 : 0
    });

    return registrationSource._id;
};

class InquiryController {
    /**
     * Submit Partner Application (Agent Registration)
     * POST /api/inquiry/partner-application
     */
    static async submitPartnerApplication(req, res) {
        try {
            const {
                firstName,
                lastName,
                email,
                phone,
                countryCode,
                alternatePhone,
                alternateCountryCode,
                companyName,
                companyType,
                registrationNumber,
                establishedYear,
                website,
                address,
                city,
                state,
                pincode,
                country = 'India',
                designation,
                experience,
                qualification,
                specialization,
                currentStudents,
                annualRevenue,
                teamSize,
                servicesOffered,
                partnershipType,
                expectedStudents,
                marketingBudget,
                references,
                whyPartner,
                additionalInfo,
                termsAccepted,
                dataConsent,
                latitude,
                longitude,
                documents, // Expecting array of objects
                role = 'AGENT' // Default to AGENT for backward compatibility
            } = req.body;

            const normalizedCountryCode = String(countryCode ?? req.body.country_code ?? '').trim();
            const normalizedAlternateCountryCode = String(
                alternateCountryCode ?? req.body.alternate_country_code ?? ''
            ).trim();

            const Model = role === 'COUNSELLOR' ? Counsellor : Agent;

            // 0. Validation for Qualification and Designation (Alphabets and spaces only)
            const alphaRegex = /^[A-Za-z\s]+$/;
            if (qualification && !alphaRegex.test(qualification)) {
                logger.warn(`Validation failed: Qualification invalid (${qualification})`);
                return ResponseHandler.badRequest(res, 'Qualification can only contain alphabet characters and spaces.');
            }
            if (designation && !alphaRegex.test(designation)) {
                logger.warn(`Validation failed: Designation invalid (${designation})`);
                return ResponseHandler.badRequest(res, 'Designation can only contain alphabet characters and spaces.');
            }

            // Optional coordinate validation
            if (latitude && (isNaN(latitude) || latitude < -90 || latitude > 90)) {
                return ResponseHandler.badRequest(res, 'Invalid latitude value.');
            }
            if (longitude && (isNaN(longitude) || longitude < -180 || longitude > 180)) {
                return ResponseHandler.badRequest(res, 'Invalid longitude value.');
            }

            // Phone Validation (Strict 10 digits, numeric only)
            const phoneRegex = /^[0-9]{10}$/;
            if (!phoneRegex.test(phone)) {
                logger.warn(`Validation failed: Phone number invalid (${phone})`);
                return ResponseHandler.badRequest(res, 'Phone number must be exactly 10 digits and contain only numbers.');
            }

            // 1. Capture tracking info
            const ipAddress = req.ip || req.headers['x-forwarded-for'] || req.connection.remoteAddress;
            const browser = req.headers['user-agent'] || 'Unknown';
            // Simple OS detection from user-agent could be added here or passed from frontend
            const os = req.body.os || 'Unknown';

            // 2. Prevent duplicate requests from same Email or Phone within a short timeframe
            const RECENT_SUBMISSION_WINDOW = 5 * 60 * 1000; // 5 minutes
            const recentSubmission = await Model.findOne({
                $or: [{ email }, { phone }],
                createdAt: { $gt: new Date(Date.now() - RECENT_SUBMISSION_WINDOW) }
            });

            if (recentSubmission) {
                logger.warn(`Validation failed: Recent submission found for ${email} or ${phone}`);
                return res.status(429).json({
                    success: false,
                    errorCode: 'DUPLICATE_SUBMISSION',
                    message: 'You have already submitted this application. Please wait a few minutes before trying again.'
                });
            }

            // 3. Unique Email and Phone Validation
            const existingUserByEmail = await Model.findOne({ email });
            if (existingUserByEmail) {
                logger.warn(`Validation failed: Email already exists (${email})`);
                if (existingUserByEmail.approvalStatus === 'pending') {
                    return ResponseHandler.error(res, `You already have a pending application with this email.`, null, 400);
                }
                
                // Block rejected/declined applications from re-registering
                if (existingUserByEmail.approvalStatus === 'declined' || existingUserByEmail.approvalStatus === 'rejected') {
                    return ResponseHandler.error(res, 'Your application associated with this email address has been reviewed and rejected. Please use an alternative email address if you wish to re-apply.', null, 400);
                }
                
                return ResponseHandler.error(res, 'An account with this email already exists.', null, 400);
            }

            const existingUserByPhone = await Model.findOne({ phone });
            if (existingUserByPhone) {
                logger.warn(`Validation failed: Phone already exists (${phone})`);
                if (existingUserByPhone.approvalStatus === 'pending') {
                    return ResponseHandler.error(res, `You already have a pending application with this phone number.`, null, 400);
                }
                return ResponseHandler.error(res, 'An account with this phone number already exists.', null, 400);
            }

            // 4. Document Constraints: Check for duplicate documentType
            if (documents && Array.isArray(documents)) {
                const docTypes = documents.map(doc => doc.documentType);
                if (new Set(docTypes).size !== docTypes.length) {
                    logger.warn('Validation failed: Duplicate document types');
                    return ResponseHandler.error(res, 'Duplicate document types are not allowed.', null, 400);
                }
            }

            // Generate a random temporary password
            const tempPassword = crypto.randomBytes(8).toString('hex');

            // Create User Record
            const user = await Model.create({
                // Auth (Generated)
                email,
                password: tempPassword,

                // Personal Info
                firstName,
                lastName,
                phone,
                countryCode: normalizedCountryCode,
                alternatePhone,
                alternateCountryCode: normalizedAlternateCountryCode,
                designation,
                experience,
                qualification,

                // Company Info
                companyName,
                companyType,
                registrationNumber,
                establishedYear: parseInt(establishedYear) || new Date().getFullYear(),
                website,
                address,
                city,
                state,
                pincode,
                country,

                // Specialization & Services
                specialization: specialization || [],
                servicesOffered: servicesOffered || [],

                // Business Metrics
                currentStudents,
                annualRevenue,
                teamSize,

                // Partnership Details
                partnershipType,
                expectedStudents,
                marketingBudget,
                whyPartner,
                references,
                additionalInfo,
                ...(role !== 'COUNSELLOR' ? { source: await getRegistrationSourceId() } : {}),

                // Consent
                termsAccepted,
                dataConsent,
                termsAcceptedAt: termsAccepted ? new Date() : null,
                dataConsentAt: dataConsent ? new Date() : null,

                // Status
                status: 'inactive',
                approvalStatus: 'pending',

                // Application Tracking
                trackingToken: crypto.randomBytes(32).toString('hex'),
                trackingTokenExpires: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000), // 30 days default

                // Tracking
                ipAddress,
                browser,
                os,

                // Coordinates
                latitude: latitude ? parseFloat(latitude) : undefined,
                longitude: longitude ? parseFloat(longitude) : undefined,

                // Documents
                documents: documents || []
            });

            try {
                const adminUsers = await User.find({
                    role: { $in: ['SUPER_ADMIN', 'ADMIN'] },
                    status: 'active'
                }).select('_id role').lean();

                if (adminUsers.length > 0) {
                    const applicantName = [firstName, lastName].filter(Boolean).join(' ').trim() || email || 'New Agent';
                    const companyLabel = companyName || 'N/A';

                    await Notification.insertMany(
                        adminUsers.map((admin) => ({
                            recipientId: admin._id,
                            recipientRole: admin.role,
                            type: 'partner_application_submitted',
                            title: 'New Agent Application Received',
                            message: `${applicantName} submitted an agent application (${companyLabel}).`,
                            metadata: {
                                agentApplicationId: user._id,
                                applicantName,
                                companyName: companyLabel,
                                applicantEmail: email,
                                applicantPhone: phone,
                                trackingToken: user.trackingToken,
                                redirectPath: '/agent-application'
                            }
                        }))
                    );
                }
            } catch (notificationError) {
                console.error('Partner application notification dispatch failed:', notificationError);
            }

            // Notify Admin via Email
            emailService.sendAgentRegistrationNotificationToAdmin(user).catch(err => {
                console.error('Failed to notify admins about new agent registration inquiry:', err);
            });

            // 6. Send "Under Review" Email
            try {
                const trackingLink = `${getFrontendUrl()}/application-status?token=${user.trackingToken}`;
                if (role === 'COUNSELLOR') {
                    await emailService.sendCounsellorRegistrationEmail(user);
                } else {
                    await emailService.sendApplicationUnderReviewEmail(user, trackingLink);
                }
            } catch (emailError) {
                console.error('Failed to send under-review email:', emailError);
            }

            // Log audit event (Public Inquiry)
            await AuditService.logCreate(
                null, 
                role === 'COUNSELLOR' ? 'Counsellor' : 'Agent',
                user._id,
                { email: user.email, companyName: user.companyName, role },
                req,
                `New public ${role.toLowerCase()} application submitted by ${firstName} ${lastName} (${email})`
            );

            return ResponseHandler.success(res, 'Application submitted successfully. Our team will review your application and contact you shortly.', {
                trackingToken: user.trackingToken
            });

        } catch (error) {
            console.error('Partner Application Error:', error);
            return ResponseHandler.serverError(res, 'Failed to submit application. Please try again later.', error);
        }
    }

    /**
     * Send Verification OTP
     * POST /api/inquiry/send-otp
     */
    static async sendVerificationOTP(req, res) {
        try {
            const { email, role = 'AGENT' } = req.body;
            if (!email) {
                return ResponseHandler.badRequest(res, 'Email is required');
            }

            const Model = role === 'COUNSELLOR' ? Counsellor : Agent;

            // Check if email is already registered/pending
            const existingUser = await Model.findOne({ email });
            if (existingUser) {
                // Block rejected applications from re-registering
                if (existingUser.approvalStatus === 'declined' || existingUser.approvalStatus === 'rejected') {
                    return ResponseHandler.badRequest(res, 'Your application associated with this email address has been reviewed and rejected. Please use an alternative email address if you wish to re-apply.');
                }
                return ResponseHandler.badRequest(res, 'This email is already registered or has a pending application.');
            }

            const otp = otpGenerator.generateOTP();
            const expires = Date.now() + 10 * 60 * 1000; // 10 minutes

            otpStore.set(email, { otp, expires });

            await emailService.sendVerificationOTP(email, otp);

            return ResponseHandler.success(res, 'Verification code sent to your email.');
        } catch (error) {
            console.error('Send OTP Error:', error);
            return ResponseHandler.serverError(res, 'Failed to send verification code.', error);
        }
    }

    /**
     * Verify OTP
     * POST /api/inquiry/verify-otp
     */
    static async verifyOTP(req, res) {
        try {
            const { email, otp, role = 'AGENT' } = req.body;
            if (!email || !otp) {
                return ResponseHandler.badRequest(res, 'Email and OTP are required');
            }

            const stored = otpStore.get(email);
            if (!stored) {
                return ResponseHandler.badRequest(res, 'No verification code found for this email.');
            }

            if (Date.now() > stored.expires) {
                otpStore.delete(email);
                return ResponseHandler.badRequest(res, 'Verification code has expired.');
            }

            if (stored.otp !== otp) {
                return ResponseHandler.badRequest(res, 'Invalid verification code.');
            }

            const Model = role === 'COUNSELLOR' ? Counsellor : Agent;

            // CHECKPOINT: After OTP verification, check if email already exists
            const existingUser = await Model.findOne({ email });
            if (existingUser) {
                return ResponseHandler.badRequest(res, 'This email is already registered.');
            }

            // Success - mark as verified in store so it can be checked during final submission if needed
            stored.verified = true;

            return ResponseHandler.success(res, 'Email verified successfully.');
        } catch (error) {
            console.error('Verify OTP Error:', error);
            return ResponseHandler.serverError(res, 'Failed to verify code.', error);
        }
    }

    /**
     * Upload Agent/Counsellor Documents
     * POST /api/inquiry/upload-documents
     */
    static async uploadDocuments(req, res) {
        const fs = require('fs');
        const path = require('path');

        try {
            // Get details from request body
            const { firstName, lastName, tempId, role = 'AGENT' } = req.body;

            const Model = role === 'COUNSELLOR' ? Counsellor : Agent;
            const subDir = role === 'COUNSELLOR' ? 'counsellors' : 'agents';

            // Allow upload even if we only have ID (for updates), but ideally we need names for folder creation
            // if folder doesn't exist.
            if (!tempId && (!firstName || !lastName)) {
                return ResponseHandler.badRequest(res, 'ID or Name details are required');
            }

            const baseDir = path.join(__dirname, `../../uploads/${subDir}`);
            let userFolder;
            let folderName;

            // 1. Try to find existing record to get their folder
            let existingRecord = null;
            if (tempId && tempId.match(/^[0-9a-fA-F]{24}$/)) {
                try {
                    existingRecord = await Model.findOne({ _id: tempId });
                } catch (e) { /* ignore invalid id */ }
            }

            // 2. Determine Folder Path from existing record
            if (existingRecord && existingRecord.documents && existingRecord.documents.size > 0) {
                // Try to extract folder from existing documents
                // Values are like "uploads/agents/FOLDER_NAME/docs/file.ext"
                const firstDocPath = Array.from(existingRecord.documents.values())[0];
                if (firstDocPath) {
                    const parts = firstDocPath.split('/');
                    const modelIndex = parts.indexOf(subDir);
                    if (modelIndex !== -1 && parts[modelIndex + 1]) {
                        folderName = parts[modelIndex + 1];
                        userFolder = path.join(baseDir, folderName);
                    }
                }
            }

            // If no existing folder found (or new), create new stable one
            if (!userFolder || !fs.existsSync(userFolder)) {
                // Sanitize names for folder
                // Use provided names or fallback to existing record names if available
                const fName = firstName || (existingRecord ? existingRecord.firstName : 'Unknown');
                const lName = lastName || (existingRecord ? existingRecord.lastName : (role === 'COUNSELLOR' ? 'Counsellor' : 'Agent'));

                const safeFirst = fName.replace(/[^a-z0-9]/gi, '');
                const safeLast = lName.replace(/[^a-z0-9]/gi, '');

                // Format: {time}_{id}_{name}
                const timestamp = Date.now();
                folderName = `${timestamp}_${tempId || 'new'}_${safeFirst}${safeLast}`;
                userFolder = path.join(baseDir, folderName);
            }

            // Create directories: Root, docs, and old/docs
            const docsFolder = path.join(userFolder, 'docs');
            const oldDocsFolder = path.join(userFolder, 'old', 'docs');

            if (!fs.existsSync(userFolder)) fs.mkdirSync(userFolder, { recursive: true });
            if (!fs.existsSync(docsFolder)) fs.mkdirSync(docsFolder, { recursive: true });
            if (!fs.existsSync(oldDocsFolder)) fs.mkdirSync(oldDocsFolder, { recursive: true });

            const files = req.files;
            if (!files || Object.keys(files).length === 0) {
                // Return success with empty data if no files uploaded (optional upload)
                return ResponseHandler.success(res, 'No new documents to upload', { documentPaths: {}, folderName });
            }

            const documentPaths = {};

            for (const [fieldName, fileArray] of Object.entries(files)) {
                const file = fileArray[0];
                const ext = path.extname(file.originalname);

                // Determine new filename
                let newFileName;
                switch (fieldName) {
                    case 'idProof': newFileName = `id_proof${ext}`; break;
                    case 'companyLicence': newFileName = `company_licence${ext}`; break;
                    case 'agentPhoto': newFileName = `agent_photo${ext}`; break;
                    case 'companyPhoto': newFileName = `company_photo${ext}`; break;
                    case 'identityDocument': newFileName = `identity_document${ext}`; break;
                    case 'companyRegistration': newFileName = `company_registration${ext}`; break;
                    case 'resume': newFileName = `resume${ext}`; break;
                    default: newFileName = `${fieldName}${ext}`;
                }

                const targetPath = path.join(docsFolder, newFileName);

                // 3. Handle Archiving: If file exists in 'docs', move to 'old/docs'
                if (fs.existsSync(targetPath)) {
                    // Append timestamp to archived file name
                    const archiveFileName = `${path.basename(newFileName, ext)}_${Date.now()}${ext}`;
                    const archivePath = path.join(oldDocsFolder, archiveFileName);

                    try {
                        fs.renameSync(targetPath, archivePath);
                    } catch (err) {
                        console.error(`Failed to archive file ${newFileName}:`, err);
                    }
                }

                // Move new file to 'docs' folder
                try {
                    fs.renameSync(file.path, targetPath);
                } catch (err) {
                    console.error("Error moving file:", err);
                    // Fallback copy/delete
                    fs.copyFileSync(file.path, targetPath);
                    fs.unlinkSync(file.path);
                }

                // Store relative path (pointing to /docs/)
                documentPaths[fieldName] = `uploads/${subDir}/${folderName}/docs/${newFileName}`;
            }

            // Log audit
            if (tempId) {
                await AuditService.logUpdate(
                    null,
                    role === 'COUNSELLOR' ? 'Counsellor' : 'Agent',
                    tempId,
                    { action: 'upload_documents_public' },
                    { documentPaths },
                    req,
                    `Documents uploaded for ${role.toLowerCase()} application (ID: ${tempId}) via public inquiry form`
                );
            }

            return ResponseHandler.success(res, 'Documents uploaded successfully', {
                documentPaths,
                folderName
            });

        } catch (error) {
            console.error('Upload Documents Error:', error);
            // Cleanup temp files if any
            if (req.files) {
                Object.values(req.files).flat().forEach(f => {
                    try { if (fs.existsSync(f.path)) fs.unlinkSync(f.path); } catch (e) { }
                });
            }
            return ResponseHandler.serverError(res, 'Failed to upload documents.', error);
        }
    }

    /**
     * Get Application Status by Token
     * GET /api/inquiry/application-status/:token
     */
    static async getApplicationStatus(req, res) {
        try {
            const { token, role = 'AGENT' } = req.params;
            if (!token) {
                return ResponseHandler.badRequest(res, 'Tracking token is required');
            }

            const Model = role === 'COUNSELLOR' ? Counsellor : Agent;
            const user = await Model.findOne({ trackingToken: token });

            if (!user) {
                return ResponseHandler.notFound(res, 'Invalid tracking token or application not found.');
            }

            // Expiry check (optional but recommended)
            if (user.trackingTokenExpires && user.trackingTokenExpires < new Date()) {
                return ResponseHandler.error(res, 'Tracking token has expired.', null, 401);
            }

            let setupPasswordToken = null;
            const isApproved = String(user.approvalStatus || '').toLowerCase() === 'approved';
            const isPasswordAlreadySet = Boolean(user.isPasswordSet);

            if (isApproved && !isPasswordAlreadySet) {
                setupPasswordToken = crypto.randomBytes(32).toString('hex');
                const hashedToken = crypto.createHash('sha256').update(setupPasswordToken).digest('hex');
                const tokenExpires = new Date(Date.now() + 24 * 60 * 60 * 1000);

                user.passwordSetupToken = hashedToken;
                user.passwordSetupExpires = tokenExpires;
                await user.save();
            }

            // Return safe data for public view
            const statusData = {
                firstName: user.firstName,
                lastName: user.lastName,
                companyName: user.companyName,
                email: user.email,
                approvalStatus: user.approvalStatus,
                status: user.status,
                isPasswordSet: Boolean(user.isPasswordSet),
                setupPasswordToken,
                submittedAt: user.createdAt,
                phase: user.approvalStatus === 'pending' ? 'Verification' : 'Completed',
                details: {
                    city: user.city,
                    country: user.country,
                    partnershipType: user.partnershipType
                }
            };

            return ResponseHandler.success(res, 'Application status retrieved successfully', statusData);
        } catch (error) {
            console.error('Get Application Status Error:', error);
            return ResponseHandler.serverError(res, 'Failed to fetch status.', error);
        }
    }
}

module.exports = InquiryController;
