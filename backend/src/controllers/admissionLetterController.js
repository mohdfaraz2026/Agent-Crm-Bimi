const mongoose = require('mongoose');
const { AdmissionLetter, Student, DocumentTemplate } = require('../models');
const AuditService = require('../services/auditService');
const pdfService = require('../services/pdfService');
const emailService = require('../services/emailService');
const path = require('path');
const fs = require('fs');
const moment = require('moment');
const { pathToFileURL } = require('url');

let admissionLetterRendererPromise;

const getAdmissionLetterRenderer = () => {
    if (!admissionLetterRendererPromise) {
        const rendererPath = pathToFileURL(
            path.resolve(__dirname, '../../../frontend/src/utils/addmissionLetterRenderer.js')
        ).href;

        admissionLetterRendererPromise = import(rendererPath);
    }

    return admissionLetterRendererPromise;
};

/**
 * Controller for handling Admission Letter Issuance
 */
class AdmissionLetterController {
    /**
     * Issue a new admission letter to a student
     */
    async issueDocument(req, res) {
        try {
            const { id, studentId, applicationId, templateId, date, hexNo, refNoLabel, issueDocument, sendInMail } = req.body;

            if (!studentId || !templateId || !date || !hexNo) {
                return res.status(400).json({ success: false, message: 'Missing required fields' });
            }

            // 1. Fetch Student and Template
            const student = await Student.findById(studentId);
            if (!student) {
                return res.status(404).json({ success: false, message: 'Student not found' });
            }

            const template = await DocumentTemplate.findById(templateId);
            if (!template) {
                return res.status(404).json({ success: false, message: 'Template not found' });
            }

            // 2. Prepare Variables
            const {
                buildAddmissionLetterHtml,
                normalizeAddmissionLetterTemplate,
            } = await getAdmissionLetterRenderer();

            const formattedIssueDate = moment(date).format('DD/MM/YYYY');
            const studentDob = student.dateOfBirth ? moment(student.dateOfBirth).format('DD/MM/YYYY') : 'N/A';
            const studentName = `${student.firstName} ${student.lastName}`.toUpperCase();

            const effectiveRefLabel = refNoLabel || template.refNoLabel || '';
            const variables = {
                '{{REF_NO_LABEL}}': effectiveRefLabel,
                '{{ref_no_label}}': effectiveRefLabel,
                '{{REF_NO}}': hexNo,
                '{{ref_no}}': hexNo,
                '{{HEX_NO}}': hexNo,
                '{{hex_no}}': hexNo,
                '{{TO_DATE}}': formattedIssueDate,
                '{{to_date}}': formattedIssueDate,
                '{{STUDENT_NAME}}': `<strong>${studentName}</strong>`,
                '{{student_name}}': `<strong>${studentName}</strong>`,
                '{{STUDENT_DOB}}': studentDob,
                '{{student_dob}}': studentDob,
                '{{STUDENT_PASPORT_NO}}': student.passportNumber || 'N/A',
                '{{student_pasport_no}}': student.passportNumber || 'N/A',
            };

            // 3. Generate HTML
            const normalizedTemplate = normalizeAddmissionLetterTemplate(
                typeof template.toObject === 'function' ? template.toObject() : template
            );

            const fullHTML = buildAddmissionLetterHtml(normalizedTemplate, variables, {
                topContent: {
                    refLabel: effectiveRefLabel
                }
            });

            // 4. Generate PDF
            const pdfBuffer = await pdfService.generatePdf(fullHTML, {
                margin: { top: 0, right: 0, bottom: 0, left: 0 },
                printBackground: true,
                preferCSSPageSize: true,
            });

            // 5. Save PDF
            const safeStudentName = studentName.replace(/\s+/g, '_');
            const folderName = `${student._id}_${safeStudentName}`;
            const filename = `admission_letter_${Date.now()}.pdf`;
            const relativePath = `uploads/documents/issued-documents/admission/${folderName}/${filename}`;
            const savedPath = await pdfService.savePdfToFile(pdfBuffer, relativePath);

            // Handle Re-issuance (Delete old file if exists)
            let admissionLetter;
            if (id) {
                admissionLetter = await AdmissionLetter.findById(id);
                if (admissionLetter && admissionLetter.documentUrl) {
                    const oldPath = path.join(process.cwd(), admissionLetter.documentUrl);
                    if (fs.existsSync(oldPath)) {
                        fs.unlinkSync(oldPath);
                    }
                }
            }

            // Update student profile with the new document
            if (issueDocument !== false) {
                if (!student.documents || typeof student.documents.set !== 'function') {
                    student.documents = new Map(Object.entries(student.documents || {}));
                }
                student.documents.set('admission_letter', savedPath);
                student.markModified('documents');
                await student.save();
            }

            // Update application if linked
            if (applicationId) {
                const Application = require('../models/Application');
                const application = await Application.findById(applicationId);
                if (application) {
                    if (!application.admissionLetter) application.admissionLetter = [];
                    application.admissionLetter.push({
                        fileName: filename,
                        path: savedPath,
                        mimeType: 'application/pdf',
                        size: pdfBuffer.length,
                        uploadedAt: new Date()
                    });
                    await application.save();
                }
            }

            // 6. Save/Update Record to DB
            if (id && admissionLetter) {
                admissionLetter.hexNo = hexNo;
                admissionLetter.applicationId = applicationId || admissionLetter.applicationId;
                admissionLetter.refNoLabel = effectiveRefLabel;
                admissionLetter.documentUrl = savedPath;
                admissionLetter.date = new Date(date);
                admissionLetter.issuedBy = req.user?._id;
                admissionLetter.mailStatus = sendInMail ? 'pending' : 'n/a';
            } else {
                admissionLetter = new AdmissionLetter({
                    studentId: student._id,
                    applicationId: applicationId || null,
                    studentName: `${student.firstName} ${student.lastName}`,
                    passportNo: student.passportNumber,
                    dob: student.dateOfBirth,
                    hexNo,
                    refNoLabel: effectiveRefLabel,
                    templateId: template._id,
                    templateName: template.templateName,
                    documentUrl: savedPath,
                    date: new Date(date),
                    issuedBy: req.user?._id,
                    mailStatus: sendInMail ? 'pending' : 'n/a'
                });
            }
            
            await admissionLetter.save();

            // 7. Send Email if requested
            if (sendInMail) {
                try {
                    // Send to student
                    await emailService.sendAdmissionLetterEmail(student, pdfBuffer, hexNo);

                    // Also send to Agent if student is referred/managed by one
                    const Application = require('../models/Application');
                    const Agent = require('../models/Agent');

                    const application = await Application.findOne({ studentId: student._id }).sort({ createdAt: -1 });
                    const agentId = application?.recruitmentAgentId || student.agentId;

                    if (agentId) {
                        const agent = await Agent.findById(agentId);
                        if (agent && agent.email) {
                            await emailService.sendAdmissionLetterToAgent(agent, student, application, pdfBuffer, hexNo);
                        }
                    }

                    admissionLetter.mailStatus = 'sent';
                } catch (emailError) {
                    console.error('Error sending admission letter emails:', emailError);
                    admissionLetter.mailStatus = 'failed';
                }
            }

            await admissionLetter.save();

            // Log audit event
            await AuditService.logCreate(
                req.user,
                'AdmissionLetter',
                admissionLetter._id,
                admissionLetter.toJSON(),
                req,
                `Admission letter (${hexNo}) issued to student '${admissionLetter.studentName}' by ${req.user?.name || req.user?.email}`
            );

            res.status(201).json({
                success: true,
                message: 'Admission letter issued successfully.',
                data: admissionLetter
            });

        } catch (error) {
            console.error('Error issuing admission letter:', error);
            // Log full error for diagnosis
            console.error('FULL ERROR DETAIL:', JSON.stringify(error, Object.getOwnPropertyNames(error)));
            if (!res.headersSent) {
                res.status(500).json({ success: false, message: 'Internal Server Error', error: error.message });
            }
        }
    }

    /**
     * Get all issued admission letters (with filtering and pagination)
     */
    async getIssuedDocuments(req, res) {
        try {
            const { studentId, country, state, city, agent_id, search, page, limit } = req.query;
            const p = parseInt(page) || 1;
            const l = parseInt(limit) || 50;
            const skip = (p - 1) * l;

            const query = {};
            if (studentId) query.studentId = studentId;

            // Handle advanced filters by querying students first
            if (country || state || city || agent_id || search) {
                const studentSearchQuery = {};
                if (country) studentSearchQuery.country = country;
                if (state) studentSearchQuery.state = state;
                if (city) studentSearchQuery.city = city;
                if (agent_id) {
                    studentSearchQuery.$or = [
                        { agentId: mongoose.isValidObjectId(agent_id) ? agent_id : null },
                        { referredBy: agent_id }
                    ];
                }

                // If searching, we check student fields too
                if (search) {
                    const searchRegex = { $regex: search, $options: 'i' };
                    const searchConditions = [
                        { firstName: searchRegex },
                        { lastName: searchRegex },
                        { email: searchRegex },
                        { passportNumber: searchRegex }
                    ];
                    
                    if (studentSearchQuery.$or) {
                        studentSearchQuery.$and = [
                            { $or: studentSearchQuery.$or },
                            { $or: searchConditions }
                        ];
                        delete studentSearchQuery.$or;
                    } else {
                        studentSearchQuery.$or = searchConditions;
                    }
                }

                const students = await Student.find(studentSearchQuery).select('_id').lean();
                const studentIds = students.map(s => s._id);
                
                if (query.studentId) {
                    // Intersection if both are present
                    if (!studentIds.some(id => id.toString() === query.studentId.toString())) {
                        return res.status(200).json({ 
                            success: true, 
                            data: [],
                            pagination: { total: 0, totalPages: 0, currentPage: p, limit: l }
                        });
                    }
                } else {
                    query.studentId = { $in: studentIds };
                }
            }

            // Search directly in AdmissionLetter model if search exists
            if (search) {
                const searchRegex = { $regex: search, $options: 'i' };
                const letterSearchConditions = [
                    { studentName: searchRegex },
                    { hexNo: searchRegex },
                    { passportNo: searchRegex },
                    { templateName: searchRegex }
                ];

                if (query.studentId) {
                    // We already filtered by studentId, now we need to match letter fields OR the studentId list
                    // Since query.studentId is already $\{ $in: studentIds $\}, we just keep it as a mandatory filter
                    query.$or = letterSearchConditions;
                } else {
                    query.$or = letterSearchConditions;
                }
            }

            const total = await AdmissionLetter.countDocuments(query);
            const letters = await AdmissionLetter.find(query)
                .sort({ createdAt: -1 })
                .populate('studentId', 'uniqueId email phone firstName lastName')
                .populate('issuedBy', 'name email')
                .skip(skip)
                .limit(l);

            res.status(200).json({ 
                success: true, 
                data: letters,
                pagination: {
                    total,
                    totalPages: Math.ceil(total / l),
                    currentPage: p,
                    limit: l
                }
            });
        } catch (error) {
            console.error('Error fetching admission letters:', error);
            // Log full error for diagnosis
            console.error('FULL ERROR DETAIL:', JSON.stringify(error, Object.getOwnPropertyNames(error)));
            res.status(500).json({ success: false, message: 'Internal Server Error', error: error.message });
        }
    }

    /**
     * Get a single admission letter by ID
     */
    async getIssuedDocumentById(req, res) {
        try {
            const { id } = req.params;
            const letter = await AdmissionLetter.findById(id).populate('studentId');
            if (!letter) {
                return res.status(404).json({ success: false, message: 'Admission letter not found' });
            }
            res.status(200).json({ success: true, data: letter });
        } catch (error) {
            console.error('Error fetching admission letter:', error);
            res.status(500).json({ success: false, message: 'Internal Server Error' });
        }
    }

    /**
     * Delete an admission letter
     */
    async deleteIssuedDocument(req, res) {
        try {
            const { id } = req.params;
            const letter = await AdmissionLetter.findById(id);

            if (!letter) {
                return res.status(404).json({ success: false, message: 'Admission letter not found' });
            }

            // Remove file from storage
            const absolutePath = path.join(process.cwd(), letter.documentUrl);
            if (fs.existsSync(absolutePath)) {
                fs.unlinkSync(absolutePath);
            }

            await AdmissionLetter.findByIdAndDelete(id);

            // Sync with Student profile: Remove from student.documents if it exists
            if (letter.studentId) {
                try {
                    const student = await Student.findById(letter.studentId);
                    if (student && student.documents) {
                        student.documents.delete('admission_letter');
                        student.markModified('documents');
                        await student.save();
                    }
                } catch (syncErr) {
                    console.error('Error syncing document deletion with student profile:', syncErr);
                }
            }

            // Log audit event
            await AuditService.logDelete(
                req.user,
                'AdmissionLetter',
                letter._id,
                letter.toJSON(),
                req,
                `Admission letter (${letter.hexNo}) for student '${letter.studentName}' deleted by ${req.user?.name || req.user?.email}`
            );

            res.status(200).json({ success: true, message: 'Admission letter deleted successfully' });
        } catch (error) {
            console.error('Error deleting admission letter:', error);
            res.status(500).json({ success: false, message: 'Internal Server Error' });
        }
    }
    /**
     * Get the next available reference number for a given template
     */
    async getNextRefNo(req, res) {
        try {
            const { templateId } = req.query;
            if (!templateId) {
                return res.status(400).json({ success: false, message: 'Template ID is required' });
            }

            const template = await DocumentTemplate.findById(templateId);
            if (!template) {
                return res.status(404).json({ success: false, message: 'Template not found' });
            }

            const baseRef = template.baseRefNo || 'BIMI19-TS-101';
            
            // Regex to split BIMI19-TS- and 101
            const match = baseRef.match(/^(.*?)(\d+)$/);
            if (!match) {
                return res.status(200).json({ success: true, nextRef: baseRef });
            }

            const prefix = match[1];
            const baseNum = parseInt(match[2]);

            // Find the highest issued number with this prefix in AdmissionLetter model
            // Escape prefix for regex
            const escapedPrefix = prefix.replace(/[-/\\^$*+?.()|[\]{}]/g, '\\$&');
            const latest = await AdmissionLetter.findOne({
                hexNo: { $regex: `^${escapedPrefix}\\d+$` }
            }).sort({ createdAt: -1 });

            if (!latest) {
                return res.status(200).json({ success: true, nextRef: baseRef });
            }

            // Extract numeric part from issued ref (e.g., 102 from BIMI19-TS-102)
            const latestMatch = latest.hexNo.match(/(\d+)$/);
            const latestNum = latestMatch ? parseInt(latestMatch[1]) : 0;
            
            // Suggest max of base number and latest issued + 1
            const nextNum = Math.max(baseNum, latestNum + 1);
            
            res.status(200).json({ 
                success: true, 
                nextRef: `${prefix}${nextNum}` 
            });
        } catch (error) {
            console.error('Error getting next reference number:', error);
            res.status(500).json({ success: false, message: 'Internal Server Error' });
        }
    }
}

module.exports = new AdmissionLetterController();
