const fs = require('fs');
const path = require('path');

const UPLOADS_BASE = 'uploads/documents/agents';

/**
 * Sanitize string for filename/foldername
 */
const sanitize = (str) => {
    return str.toLowerCase().replace(/[^a-z0-9]/g, '_').replace(/_+/g, '_');
};

/**
 * Move uploaded file to structured entity folder (Agent/Student)
 * @param {Object} file - Multer file object
 * @param {Object} entity - Agent or Student mongoose document
 * @param {String} documentKey - Document key (e.g. 'idProof', 'resume')
 * @param {String} subFolder - Subfolder name ('agents' or 'students')
 * @returns {String} relativePath - Path to store in DB
 */
const moveFileToEntityFolder = (file, entity, documentKey, subFolder = 'agents') => {
    const UPLOADS_BASE = `uploads/documents/${subFolder}`;

    // 1. Prepare folder name (Use ID for stability)
    const folderName = entity._id.toString();
    const targetDir = path.join(process.cwd(), UPLOADS_BASE, folderName);

    // 2. Create directory
    if (!fs.existsSync(targetDir)) {
        fs.mkdirSync(targetDir, { recursive: true });
    }

    // 3. Construct filename
    const ext = path.extname(file.originalname);
    let finalFilename = file.originalname;

    if (documentKey) {
        finalFilename = `${sanitize(documentKey)}${ext}`;
    } else {
        finalFilename = sanitize(path.parse(file.originalname).name) + ext;
    }

    const targetPath = path.join(targetDir, finalFilename);

    // 4. Move file
    try {
        fs.renameSync(file.path, targetPath);
    } catch (err) {
        // Fallback for cross-device link
        fs.copyFileSync(file.path, targetPath);
        fs.unlinkSync(file.path);
    }

    // 5. Return normalized relative path for DB
    // Always start with 'uploads/' for consistency
    const relativePath = path.join(UPLOADS_BASE, folderName, finalFilename).replace(/\\/g, '/');
    return relativePath;
};

/**
 * Save bulk upload template permanently
 * @param {Object} file - Multer file object
 * @returns {String} relativePath - Path to store in DB
 */
const saveBulkBackup = (file) => {
    const BACKUP_BASE = 'uploads/backups/bulk_agents';
    const targetDir = path.join(process.cwd(), BACKUP_BASE);

    // Create directory if not exists
    if (!fs.existsSync(targetDir)) {
        fs.mkdirSync(targetDir, { recursive: true });
    }

    // Construct unique filename with timestamp
    const ext = path.extname(file.originalname);
    const baseName = sanitize(path.parse(file.originalname).name);
    const finalFilename = `${Date.now()}_${baseName}${ext}`;
    const targetPath = path.join(targetDir, finalFilename);

    // Move file
    try {
        fs.renameSync(file.path, targetPath);
    } catch (err) {
        // Fallback for cross-device link
        fs.copyFileSync(file.path, targetPath);
        fs.unlinkSync(file.path);
    }

    // Return normalized relative path for DB
    const relativePath = path.join(BACKUP_BASE, finalFilename).replace(/\\/g, '/');
    return relativePath;
};

module.exports = {
    moveFileToEntityFolder,
    saveBulkBackup,
    sanitize
};
