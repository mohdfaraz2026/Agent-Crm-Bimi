const multer = require('multer');
const path = require('path');
const fs = require('fs');

// File type validation
const FILE_TYPES = {
    documents: [
        'application/pdf', 
        'application/vnd.ms-excel', 
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'text/csv'
    ],
    photos: ['image/jpeg', 'image/jpg', 'image/png']
};

// File size limits (in bytes)
const FILE_SIZE_LIMITS = {
    photo: 2 * 1024 * 1024, // 2MB
    document: 5 * 1024 * 1024 // 5MB
};

// Configure storage
const storage = multer.diskStorage({
    destination: function (req, file, cb) {
        // Store in temp folder first, will be moved by controller/service
        const tempDir = path.join(__dirname, '../../uploads/temp');

        // Ensure temp directory exists
        if (!fs.existsSync(tempDir)) {
            fs.mkdirSync(tempDir, { recursive: true });
        }

        cb(null, tempDir);
    },
    filename: function (req, file, cb) {
        // Temporary filename
        const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
        cb(null, `temp-${file.fieldname}-${uniqueSuffix}${path.extname(file.originalname)}`);
    }
});

// File filter to validate file types
const fileFilter = (req, file, cb) => {
    const isPhoto = ['agentPhoto', 'companyPhoto'].includes(file.fieldname);
    const allowedTypes = isPhoto ? FILE_TYPES.photos : FILE_TYPES.documents;

    if (allowedTypes.includes(file.mimetype)) {
        cb(null, true);
    } else {
        const allowedExtensions = isPhoto ? 'JPG, JPEG, PNG' : 'PDF, Excel, CSV';
        cb(new Error(`Invalid file type for ${file.fieldname}. Only ${allowedExtensions} files are allowed.`), false);
    }
};

// Configure multer
const upload = multer({
    storage: storage,
    fileFilter: fileFilter,
    limits: {
        fileSize: FILE_SIZE_LIMITS.document // Max limit, will validate individually in middleware
    }
});

module.exports = { upload, FILE_SIZE_LIMITS };
