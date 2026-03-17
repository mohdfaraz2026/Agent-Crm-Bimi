const express = require('express');
const fs = require('fs');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
const rateLimit = require('express-rate-limit');
const cookieParser = require('cookie-parser');
require('dotenv').config();

const connectDB = require('./src/config/database');

const app = express();
const PORT = process.env.PORT || 5000;

// Security middleware
app.use(helmet({
  crossOriginResourcePolicy: { policy: "cross-origin" }
}));
const allowedOrigins = [
  process.env.FRONTEND_URL,
  'http://localhost:5173',
  'http://127.0.0.1:5173',
  'http://localhost:3000' // Add 3000 just in case
].filter(Boolean);

app.use(cors({
  origin: function (origin, callback) {
    // Allow requests with no origin (like mobile apps or curl requests)
    if (!origin) return callback(null, true);
    if (allowedOrigins.indexOf(origin) === -1) {
      const msg = 'The CORS policy for this site does not allow access from the specified Origin.';
      return callback(new Error(msg), false);
    }
    return callback(null, true);
  },
  credentials: true,
}));

// Cookie parser middleware
app.use(cookieParser());

// Rate limiting - Increased for development
const limiter = rateLimit({
  windowMs: parseInt(process.env.RATE_LIMIT_WINDOW_MS) || 900000, // 15 minutes
  max: parseInt(process.env.RATE_LIMIT_MAX_REQUESTS) || 5000, // Increased to 5000 for development
  message: 'Too many requests from this IP, please try again later.',
});
app.use('/api/', limiter);

// Body parser middleware
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// Logging middleware
if (process.env.NODE_ENV === 'development') {
  app.use(morgan('dev'));
}

// Health check endpoint
app.get('/health', (req, res) => {
  res.status(200).json({
    success: true,
    message: 'Server is running',
    timestamp: new Date().toISOString(),
    environment: process.env.NODE_ENV,
  });
});


// API Routes (to be added)
app.get('/api', (req, res) => {
  res.json({
    success: true,
    message: 'University CRM API - v1.0.0',
    documentation: '/api/docs',
  });
});

// Import routes
const authRoutes = require('./src/routes/authRoutes');
const agentRoutes = require('./src/routes/agentRoutes');
const counsellorRoutes = require('./src/routes/counsellorRoutes');
const applicationRoutes = require('./src/routes/applicationRoutes');
const universityRoutes = require('./src/routes/universityRoutes');
const courseRoutes = require('./src/routes/courseRoutes');
const studentRoutes = require('./src/routes/studentRoutes');
const commissionRoutes = require('./src/routes/commissionRoutes');
const payoutRoutes = require('./src/routes/payoutRoutes');
const dashboardRoutes = require('./src/routes/dashboardRoutes');
const auditLogRoutes = require('./src/routes/auditLogRoutes');
const userRoutes = require('./src/routes/userRoutes');
const settingsRoutes = require('./src/routes/settingsRoutes');
const inquiryRoutes = require('./src/routes/inquiryRoutes');
const studentDraftRoutes = require('./src/routes/studentDraftRoutes');
const otpRoutes = require('./src/routes/otpRoutes');
const agentUniversityRoutes = require('./src/routes/agentUniversityRoutes');
const agentStaffRoutes = require('./src/routes/agentStaffRoutes');
const stageRoutes = require('./src/routes/stageRoutes');
const applicationDepartmentRoutes = require('./src/routes/applicationDepartmentRoutes');
const { validateReferral } = require('./src/middlewares/referralValidation');

// Public referral validation endpoint (no auth required)
app.get('/api/validate-referral', validateReferral, (req, res) => {
  res.status(200).json({
    success: true,
    message: 'Referral validated successfully',
    referrer: {
      name: req.referralInfo.name,
      role: req.referralInfo.role
    }
  });
});

// Register routes
app.use('/api/auth', authRoutes);
app.use('/api/agents', agentRoutes);
app.use('/api/counsellors', counsellorRoutes);
app.use('/api/agent-staff', agentStaffRoutes);
app.use('/api/agent-university', agentUniversityRoutes); // Added agentUniversityRoutes registration
app.use('/api/applications', applicationRoutes);
app.use('/api/universities', universityRoutes);
app.use('/api/courses', courseRoutes);
app.use('/api/students', studentRoutes);
app.use('/api/students/draft', studentDraftRoutes); // Draft/resume routes
app.use('/api/otp', otpRoutes); // OTP verification routes
app.use('/api/commissions', commissionRoutes);
app.use('/api/payouts', payoutRoutes);
app.use('/api/commission-payouts', require('./src/routes/commissionPayoutRoutes'));
app.use('/api/dashboard', dashboardRoutes);
app.use('/api/audit-logs', auditLogRoutes);
app.use('/api/users', userRoutes);
app.use('/api/audit-logs', auditLogRoutes);
app.use('/api/users', userRoutes);
app.use('/api/settings', settingsRoutes);
app.use('/api/inquiry', inquiryRoutes);
app.use('/api/external-search', require('./src/routes/externalApiRoutes'));
app.use('/api/upload', require('./src/routes/uploadRoutes'));
app.use('/api/countries', require('./src/routes/countryDetailRoutes'));
app.use('/api/brochures', require('./src/routes/brochureRoutes'));
app.use('/api/leaflets', require('./src/routes/leafletRoutes'));
app.use('/api/mail-signatures', require('./src/routes/mailSignatureRoutes'));
app.use('/api/stages', stageRoutes);
app.use('/api/application-departments', applicationDepartmentRoutes);
app.use('/api/custom-programs', require('./src/routes/customProgramRoutes'));
app.use('/api/commission-documents', require('./src/routes/commissionDocumentRoutes'));
app.use('/api/admin/email-scheduler', require('./src/routes/admin/emailSchedulerRoutes'));
app.use('/api/terms', require('./src/routes/termRoutes'));


// Serve static files
const path = require('path');
// Base uploads folder maps directly to /uploads
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));

// Legacy mappings just in case old DB entries exist
app.use('/upload', express.static(path.join(__dirname, 'upload')));
app.use('/documents', express.static(path.join(__dirname, 'uploads/documents')));

// Serve frontend static files
app.use(express.static(path.join(__dirname, '../frontend/dist')));

// Dynamic SEO injection for specific routes
app.get(['/agent-register', '/student-registration'], (req, res) => {
    const indexPath = path.join(__dirname, '../frontend/dist/index.html');
    
    fs.readFile(indexPath, 'utf8', (err, htmlData) => {
        if (err) {
            console.error('Error reading index.html:', err);
            return res.status(500).send('Error loading page. Please ensure frontend is built.');
        }

        let title, description, image, currentUrl;
        currentUrl = `https://www.bimi.unibridgecrm.com${req.originalUrl}`;

        if (req.path === '/agent-register') {
            title = "Become an Authorized Recruitment Partner | BIMI University";
            description = "Join BIMI University as an authorized recruitment partner. Start your application to partner with a leading medical institution in Kyrgyzstan.";
            image = "https://www.bimi.unibridgecrm.com/og-image/Agent.jpeg";
        } else {
            title = "Start Your Application | BIMI University (Kyrgyzstan) Student Registration";
            description = "Begin your journey to a medical degree at BIMI University (Kyrgyzstan). Our easy registration process helps you apply for medical programs in Kyrgyzstan today.";
            image = "https://www.bimi.unibridgecrm.com/og-image/Student.jpeg";
        }

        // Robust Replace using Regex to handle variations in index.html (quotes, spacing, etc.)
        let modifiedHtml = htmlData
            // Replace Title
            .replace(/<title>.*?<\/title>/, `<title>${title}</title>`)
            // Replace Description
            .replace(/<meta name=["']description["'] content=["'].*?["'] \/>/i, `<meta name="description" content="${description}" />`)
            // Replace OG Titles
            .replace(/<meta property=["']og:title["'] content=["'].*?["'] \/>/i, `<meta property="og:title" content="${title}" />`)
            .replace(/<meta name=["']twitter:title["'] content=["'].*?["'] \/>/i, `<meta name="twitter:title" content="${title}" />`)
            // Replace OG Descriptions
            .replace(/<meta property=["']og:description["'] content=["'].*?["'] \/>/i, `<meta property="og:description" content="${description}" />`)
            .replace(/<meta name=["']twitter:description["'] content=["'].*?["'] \/>/i, `<meta name="twitter:description" content="${description}" />`)
            // Replace OG Images
            .replace(/<meta property=["']og:image["'] content=["'].*?["'] \/>/i, `<meta property="og:image" content="${image}" />`)
            .replace(/<meta name=["']twitter:image["'] content=["'].*?["'] \/>/i, `<meta name="twitter:image" content="${image}" />`)
            // Replace OG URL
            .replace(/<meta property=["']og:url["'] content=["'].*?["'] \/>/i, `<meta property="og:url" content="${currentUrl}" />`)
            .replace(/<meta name=["']twitter:url["'] content=["'].*?["'] \/>/i, `<meta name="twitter:url" content="${currentUrl}" />`);

        res.send(modifiedHtml);
    });
});

// All other frontend routes - serve index.html normally without injection
app.get('*', (req, res, next) => {
    // If it starts with /api, let it fall through
    if (req.path.startsWith('/api')) {
        return next();
    }
    
    res.sendFile(path.join(__dirname, '../frontend/dist/index.html'));
});

// 404 handler for API or missing files
app.use((req, res) => {
  res.status(404).json({
    success: false,
    message: 'Route not found',
    path: req.originalUrl,
  });
});

// Global error handler
app.use((err, req, res, next) => {
  console.error('Error:', err);

  const statusCode = err.statusCode || 500;
  const message = err.message || 'Internal Server Error';

  res.status(statusCode).json({
    success: false,
    message,
    ...(process.env.NODE_ENV === 'development' && { stack: err.stack }),
  });
});

// Initialize database and start server
const startServer = async () => {
  try {
    // Connect to MongoDB
    await connectDB();

    // Start Email Scheduler
    const { startScheduler } = require('./src/services/schedulerWorker');
    startScheduler();

    // Start server
    const server = app.listen(PORT, () => {
      console.log(`
╔═══════════════════════════════════════════════════╗
║                                                   ║
║   🚀 University CRM Backend Server Running       ║
║                                                   ║
║   Environment: ${process.env.NODE_ENV?.toUpperCase() || 'DEVELOPMENT'}                        ║
║   Port: ${PORT}                                      ║
║   API: http://localhost:${PORT}/api                ║
║   Health: http://localhost:${PORT}/health          ║
║   Database: MongoDB                               ║
║                                                   ║
╚═══════════════════════════════════════════════════╝
      `);
    });

    // Handle server errors
    server.on('error', (err) => {
      if (err.code === 'EADDRINUSE') {
        console.error(`\n❌ ERROR: Port ${PORT} is already in use!`);
        console.error('\nSolution: Use the server management script');
        console.error('  Run: ./server.sh restart');
        console.error('\nOr manually kill the process:');
        console.error(`  lsof -i :${PORT} | grep LISTEN | awk '{print $2}' | xargs kill -9\n`);
        process.exit(1);
      } else {
        throw err;
      }
    });
  } catch (error) {
    console.error('❌ Failed to start server:', error);
    process.exit(1);
  }
};

// Handle unhandled rejections
process.on('unhandledRejection', (err) => {
  console.error('Unhandled Promise Rejection:', err);
  process.exit(1);
});

// Start the server
startServer();

module.exports = app;

