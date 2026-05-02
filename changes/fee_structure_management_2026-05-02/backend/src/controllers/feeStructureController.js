const path = require('path');
const fs = require('fs');
const FeeStructure = require('../models/FeeStructure');
const FeeUniversity = require('../models/FeeUniversity');
const FeeDocument = require('../models/FeeDocument');
const FeeMedia = require('../models/FeeMedia');

// Sanitize a label into a safe filename (spaces → hyphens, strip special chars)
const sanitizeFilename = (label, ext) => {
    const base = label
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9\s-]/g, '')
        .replace(/\s+/g, '-')
        .replace(/-+/g, '-')
        .slice(0, 80) || 'document';
    return `${base}-${Date.now()}${ext}`;
};

const renameUploadedFile = (file, label) => {
    if (!file) return null;

    const ext = path.extname(file.originalname);
    const newFilename = sanitizeFilename(label || path.parse(file.originalname).name, ext);
    const oldPath = file.path;
    const newPath = path.join(path.dirname(oldPath), newFilename);

    fs.renameSync(oldPath, newPath);

    return {
        filename: newFilename,
        fileUrlPath: `/uploads/attachments/${newFilename}`
    };
};

exports.uploadFeeStructure = async (req, res) => {
    try {
        const { universityId } = req.params;
        const { type, version, universityName, universityCountry } = req.body;
        const file = req.file;

        if (!file) {
            return res.status(400).json({ success: false, message: 'No file uploaded' });
        }

        // Archive current
        await FeeStructure.updateMany(
            { university_id: universityId, type, is_current: true },
            { is_current: false }
        );

        const normalizedVersion = (version || `Version ${new Date().toLocaleDateString('en-US', { month: 'short', year: 'numeric' })}`).trim();
        const feeLabel = [universityName, type?.toUpperCase(), normalizedVersion].filter(Boolean).join(' ');
        const renamedFile = renameUploadedFile(file, feeLabel);
        const fileUrl = `${req.protocol}://${req.get('host')}${renamedFile.fileUrlPath}`;

        const fee = new FeeStructure({
            university_id: universityId,
            university_name: universityName,
            university_country: universityCountry,
            type,
            version: normalizedVersion,
            file_url: fileUrl,
            file_name: renamedFile.filename,
            file_size: file.size,
            is_current: true
        });

        await fee.save();
        res.status(201).json({ success: true, data: fee });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
};

exports.getFeeStructures = async (req, res) => {
    try {
        const { universityId } = req.params;
        const fees = await FeeStructure.find({ university_id: universityId }).sort({ createdAt: -1 });
        res.status(200).json({ success: true, data: fees });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
};

exports.getAllFeeStructures = async (req, res) => {
    try {
        const fees = await FeeStructure.find().sort({ createdAt: -1 });
        res.status(200).json({ success: true, data: fees });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
};

exports.deleteFeeStructure = async (req, res) => {
    try {
        await FeeStructure.findByIdAndDelete(req.params.id);
        res.status(200).json({ success: true, message: 'Fee structure deleted' });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
};

exports.getUniqueCountries = async (req, res) => {
    try {
        const CustomUniversity = require('../models/CustomUniversity');
        // Fetch countries from both managed fee universities and custom universities
        const [feeCountries, customCountries] = await Promise.all([
            FeeUniversity.distinct('country'),
            CustomUniversity.distinct('country', { isDeleted: false })
        ]);
        
        const combined = Array.from(new Set([...feeCountries, ...customCountries])).filter(Boolean);
        res.status(200).json({ success: true, data: combined.sort() });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
};

// Managed University Operations
exports.addManagedUniversity = async (req, res) => {
    try {
        const { universityId, name, country } = req.body;
        
        let managed = await FeeUniversity.findOne({ university_id: universityId });
        if (managed) {
            return res.status(400).json({ success: false, message: 'University already added' });
        }

        managed = new FeeUniversity({
            university_id: universityId,
            name,
            country,
            added_by: req.userId
        });

        await managed.save();
        res.status(201).json({ success: true, data: managed });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
};

exports.getManagedUniversities = async (req, res) => {
    try {
        const universities = await FeeUniversity.find()
            .populate('assigned_counsellors', 'fullName email phone')
            .populate('assigned_agents', 'firstName lastName email phone companyName')
            .sort({ createdAt: -1 });
        res.status(200).json({ success: true, data: universities });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
};

exports.getManagedUniversityById = async (req, res) => {
    try {
        const { universityId } = req.params;
        const university = await FeeUniversity.findOne({ university_id: universityId })
            .populate('assigned_counsellors', 'fullName email phone')
            .populate('assigned_agents', 'firstName lastName email phone companyName');
        
        if (!university) {
            return res.status(404).json({ success: false, message: 'Managed university not found' });
        }
        res.status(200).json({ success: true, data: university });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
};

exports.assignCounsellors = async (req, res) => {
    try {
        const { universityId } = req.params;
        const { counsellorIds } = req.body;

        const managed = await FeeUniversity.findOneAndUpdate(
            { university_id: universityId },
            { assigned_counsellors: counsellorIds },
            { new: true }
        ).populate('assigned_counsellors', 'fullName email phone');

        if (!managed) {
            return res.status(404).json({ success: false, message: 'Managed university not found' });
        }

        res.status(200).json({ success: true, data: managed });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
};

exports.updateManagedUniversity = async (req, res) => {
    try {
        const { id } = req.params;
        const { name, country } = req.body;
        
        const managed = await FeeUniversity.findByIdAndUpdate(id, { name, country }, { new: true });
        if (!managed) {
            return res.status(404).json({ success: false, message: 'Managed university not found' });
        }

        res.status(200).json({ success: true, data: managed });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
};

exports.deleteManagedUniversity = async (req, res) => {
    try {
        const { id } = req.params;
        const managed = await FeeUniversity.findByIdAndDelete(id);
        if (!managed) {
            return res.status(404).json({ success: false, message: 'Managed university not found' });
        }
        
        // Optionally delete its fee structures too
        await FeeStructure.deleteMany({ university_id: managed.university_id });

        res.status(200).json({ success: true, message: 'University removed from management' });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
};

exports.assignAgents = async (req, res) => {
    try {
        const { universityId } = req.params;
        const { agentIds } = req.body;

        const managed = await FeeUniversity.findOneAndUpdate(
            { university_id: universityId },
            { assigned_agents: agentIds },
            { new: true }
        ).populate('assigned_agents', 'firstName lastName email phone companyName');

        if (!managed) {
            return res.status(404).json({ success: false, message: 'Managed university not found' });
        }

        res.status(200).json({ success: true, data: managed });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
};

// Document Operations
exports.uploadDocument = async (req, res) => {
    try {
        const { universityId } = req.params;
        const { docType, docLabel, visibility } = req.body;
        const file = req.file;

        if (!file) return res.status(400).json({ success: false, message: 'File is required' });

        const normalizedLabel = (docLabel || '').trim() || path.parse(file.originalname).name;
        const renamedFile = renameUploadedFile(file, normalizedLabel);

        const backendUrl = process.env.BACKEND_URL || 'http://localhost:5050';
        const doc = new FeeDocument({
            university_id: universityId,
            doc_type: docType || 'other',
            doc_label: normalizedLabel,
            visibility,
            file_url: `${backendUrl}${renamedFile.fileUrlPath}`,
            file_name: renamedFile.filename,
            file_size: file.size,
            uploaded_by: req.userId
        });

        await doc.save();
        res.status(201).json({ success: true, data: doc });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
};

exports.getDocuments = async (req, res) => {
    try {
        const { universityId } = req.params;
        const docs = await FeeDocument.find({ university_id: universityId }).sort({ createdAt: -1 });
        res.status(200).json({ success: true, data: docs });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
};

exports.deleteDocument = async (req, res) => {
    try {
        const { id } = req.params;
        await FeeDocument.findByIdAndDelete(id);
        res.status(200).json({ success: true, message: 'Document deleted' });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
};

// Media Operations
exports.uploadMedia = async (req, res) => {
    try {
        const { universityId } = req.params;
        const { mediaType, title, videoUrl } = req.body;
        const file = req.file;

        if (!file && !videoUrl) return res.status(400).json({ success: false, message: 'File or video URL is required' });
        if (!title) return res.status(400).json({ success: false, message: 'Title is required' });

        const backendUrl = process.env.BACKEND_URL || 'http://localhost:5050';
        const renamedFile = file ? renameUploadedFile(file, title.trim()) : null;
        const fileUrl = renamedFile ? `${backendUrl}${renamedFile.fileUrlPath}` : videoUrl;

        const media = new FeeMedia({
            university_id: universityId,
            media_type: mediaType,
            title,
            file_url: fileUrl,
            file_name: renamedFile ? renamedFile.filename : null,
            file_size: file ? file.size : null,
            uploaded_by: req.userId
        });

        await media.save();
        res.status(201).json({ success: true, data: media });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
};

exports.getMedia = async (req, res) => {
    try {
        const { universityId } = req.params;
        const media = await FeeMedia.find({ university_id: universityId }).sort({ createdAt: -1 });
        res.status(200).json({ success: true, data: media });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
};

exports.deleteMedia = async (req, res) => {
    try {
        const { id } = req.params;
        await FeeMedia.findByIdAndDelete(id);
        res.status(200).json({ success: true, message: 'Media deleted' });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
};

// Assigned Universities for Agent / Counsellor panel
exports.getMyUniversities = async (req, res) => {
    try {
        const { userRole, userId } = req;
        let universities;
        if (userRole === 'COUNSELLOR') {
            universities = await FeeUniversity.find({ assigned_counsellors: userId }).sort({ createdAt: -1 });
        } else if (userRole === 'AGENT') {
            universities = await FeeUniversity.find({ assigned_agents: userId }).sort({ createdAt: -1 });
        } else {
            universities = await FeeUniversity.find().sort({ createdAt: -1 });
        }
        res.status(200).json({ success: true, data: universities });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
};
