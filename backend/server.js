const express = require('express');
const fs = require('fs');
const os = require('os');
const path = require('path');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
const rateLimit = require('express-rate-limit');
const cookieParser = require('cookie-parser');
require('dotenv').config({
  path: path.join(__dirname, '.env'),
  // In local/dev, prefer backend/.env over inherited shell/PM2 env to avoid stale SMTP values.
  override: process.env.NODE_ENV !== 'production'
});

const connectDB = require('./src/config/database');
const { Setting, AgentSource } = require('./src/models');

const app = express();
const PORT = parseInt(process.env.PORT, 10) || 5050;
const HOST = process.env.HOST || '0.0.0.0';

app.set('trust proxy', true);

const ensureDefaultAgentSource = async () => {
  const existingSource = await AgentSource.findOne({
    name: { $regex: /^Registration$/i },
  });

  if (existingSource) return;

  const maxOrderSource = await AgentSource.findOne().sort({ order: -1 });
  const order = maxOrderSource ? maxOrderSource.order + 1 : 0;

  await AgentSource.create({
    name: 'Registration',
    order,
  });

  console.log('✅ Seeded default Agent Source: Registration');
};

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
const isNgrokHost = (origin) => {
  try {
    const { hostname } = new URL(origin);
    return hostname.endsWith('.ngrok-free.dev') || hostname.endsWith('.ngrok.io');
  } catch (e) {
    return false;
  }
};

app.use(cors({
  origin: function (origin, callback) {
    if (process.env.NODE_ENV !== 'production') {
      return callback(null, true);
    }

    // Allow requests with no origin (like mobile apps or curl requests)
    if (!origin) return callback(null, true);
    if (allowedOrigins.indexOf(origin) === -1 && !isNgrokHost(origin)) {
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
const agentSourceRoutes = require('./src/routes/agentSourceRoutes');
const mailTemplateRoutes = require('./src/routes/mailTemplateRoutes');
const documentTemplateRoutes = require('./src/routes/documentTemplateRoutes');
const eventRoutes = require('./src/routes/eventRoutes');
const admissionLetterRoutes = require('./src/routes/admissionLetterRoutes');
const trackingRoutes = require('./src/routes/trackingRoutes');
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
app.use('/api/settings', settingsRoutes);
app.use('/api/inquiry', inquiryRoutes);
app.use('/api/external-search', require('./src/routes/externalApiRoutes'));
app.use('/api/upload', require('./src/routes/uploadRoutes'));
app.use('/api/countries', require('./src/routes/countryDetailRoutes'));
app.use('/api/brochures', require('./src/routes/brochureRoutes'));
app.use('/api/leaflets', require('./src/routes/leafletRoutes'));
app.use('/api/mail-signatures', require('./src/routes/mailSignatureRoutes'));
app.use('/api/mail/templates', mailTemplateRoutes);
app.use('/api/document-templates', documentTemplateRoutes);
app.use('/api/authorization-letters', require('./src/routes/authorizationLetterRoutes'));
app.use('/api/admission-letters', admissionLetterRoutes);
app.use('/api/stages', stageRoutes);
app.use('/api/application-departments', applicationDepartmentRoutes);
app.use('/api/agent-sources', agentSourceRoutes);
app.use('/api/custom-programs', require('./src/routes/customProgramRoutes'));
app.use('/api/commission-documents', require('./src/routes/commissionDocumentRoutes'));
app.use('/api/admin/email-scheduler', require('./src/routes/admin/emailSchedulerRoutes'));
app.use('/api/track', trackingRoutes);
app.use('/api/terms', require('./src/routes/termRoutes'));
app.use('/api/events', eventRoutes);
app.use('/api/crequests', require('./src/routes/crequestRoutes'));
app.use('/api/notifications', require('./src/routes/notificationRoutes'));


// Serve static files
// Base uploads folder maps directly to /uploads
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));
app.use('/public', express.static(path.join(__dirname, 'public')));

// Legacy mappings just in case old DB entries exist
app.use('/upload', express.static(path.join(__dirname, 'upload')));
app.use('/documents', express.static(path.join(__dirname, 'uploads/documents')));

// Serve frontend static files
app.use(express.static(path.join(__dirname, '../frontend/dist')));

const sanitizeHost = (value = '') => String(value)
  .trim()
  .replace(/^https?:\/\//i, '')
  .split('/')[0]
  .split('?')[0]
  .split('#')[0]
  .trim();

// Dynamic SEO injection for specific routes
app.get(['/agent-register', '/student-registration'], (req, res) => {
    const indexPath = path.join(__dirname, '../frontend/dist/index.html');

  const getPublicBaseUrl = () => {
    // Priority 1: forwarded headers (ngrok, reverse proxy, CDN)
    const forwardedProtoHeader = String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim();
    const forwardedHostHeader = String(req.headers['x-forwarded-host'] || '').split(',')[0].trim();

    // Priority 2: direct Host header from the actual incoming request
    const hostHeader = String(req.get('host') || '').trim();

    const protocol = forwardedProtoHeader || req.protocol || 'https';
    const rawHost = forwardedHostHeader || hostHeader;
    const host = sanitizeHost(rawHost);

    // Host header is mandatory in HTTP/1.1 — always present in production
    if (host) {
      return `${protocol}://${host}`.replace(/\/$/, '');
    }

    // Priority 3: env override (set PUBLIC_SITE_URL in .env for safety)
    const envPublicUrl = String(process.env.PUBLIC_SITE_URL || process.env.FRONTEND_URL || '').trim();
    if (envPublicUrl) {
      return envPublicUrl.replace(/\/$/, '');
    }

    // Should never reach here in production (Host header always present)
    console.warn('[SEO] Warning: Could not determine public base URL from request or env');
    return '';
  };
    
    fs.readFile(indexPath, 'utf8', async (err, htmlData) => {
        if (err) {
            console.error('Error reading index.html:', err);
            return res.status(500).send('Error loading page. Please ensure frontend is built.');
        }

        try {
            // Fetch platform name from settings
            const platformSetting = await Setting.findOne({ key: 'platform_name' });
            const platformName = platformSetting?.value || 'Britannica';
            
            // Determine base URL dynamically
            const baseUrl = getPublicBaseUrl() || 'https://test.unibridgecrm.com';

            let title, description, image, currentUrl;
            currentUrl = `${baseUrl}${req.originalUrl}`;

            if (req.path === '/agent-register') {
                title = `Become an Authorized Recruitment Partner | ${platformName} (Kyrgyzstan)`;
                description = `Join ${platformName} as an authorized recruitment partner. Apply now to represent a leading medical institution in Kyrgyzstan and grow your education consultancy.`;
                image = `${baseUrl}/og-image/Agent.jpg`;
            } else {
                title = `Apply Now for MBBS Admission | ${platformName} Student Registration`;
                description = `Start your MBBS journey at ${platformName}, Kyrgyzstan. Easy online registration for international students seeking premium medical education.`;
                image = `${baseUrl}/og-image/Student.jpg`;
            }

            // SEO Injection Block (Pure HTML for Scrapers/Bots)
            const seoBlock = `
    <!-- Dynamic SEO Injection -->  
    <title>${title}</title>
    <meta name="description" content="${description}" />
    <meta property="og:title" content="${title}" />
    <meta property="og:description" content="${description}" />
    <meta property="og:image" content="${image}" />
    <meta property="og:image:secure_url" content="${image}" />
    <meta property="og:image:type" content="image/jpeg" />
    <meta itemprop="image" content="${image}" />
    <meta itemprop="thumbnailUrl" content="${image}" />
    <meta property="og:url" content="${currentUrl}" />
    <meta property="og:type" content="website" />
    <meta property="og:image:width" content="1200" />
    <meta property="og:image:height" content="630" />
    <link rel="canonical" href="${currentUrl}" />
    <meta name="twitter:card" content="summary_large_image" />
    <meta name="twitter:url" content="${currentUrl}" />
    <meta name="twitter:title" content="${title}" />
    <meta name="twitter:description" content="${description}" />
    <meta name="twitter:image" content="${image}" />
    <!-- End SEO Injection -->
    `;

            // Strategy: Remove any existing title/meta and Inject our block before </head>
            let modifiedHtml = htmlData
              .replace(/<title>[\s\S]*?<\/title>/gi, '')
              .replace(/<meta\s+name=["']description["'][^>]*>/gi, '')
              .replace(/<meta\s+(name|property)=["']og:[^"']+["'][^>]*>/gi, '')
              .replace(/<meta\s+(name|property)=["']twitter:[^"']+["'][^>]*>/gi, '')
              .replace(/<link\s+rel=["']canonical["'][^>]*>/gi, '')
              .replace(/<\/head>/i, `${seoBlock}</head>`);

            res.send(modifiedHtml);
        } catch (error) {
            console.error('Error during SEO injection:', error);
            res.send(htmlData); // Fallback to original HTML
        }
    });
});

// All other frontend routes - serve index.html with Main.jpg OG injection
app.get('*', (req, res, next) => {
    // If it starts with /api, let it fall through
    if (req.path.startsWith('/api')) {
        return next();
    }

    const indexPath = path.join(__dirname, '../frontend/dist/index.html');
    fs.readFile(indexPath, 'utf8', async (err, htmlData) => {
        if (err) {
            return res.sendFile(indexPath);
        }
        try {
            const platformSetting = await Setting.findOne({ key: 'platform_name' });
            const platformName = platformSetting?.value || 'Britannica';

            // Determine base URL dynamically
            const baseUrl = getPublicBaseUrl() || 'https://test.unibridgecrm.com';

            const currentUrl = `${baseUrl}${req.originalUrl}`;
            const title = `${platformName} | Official Portal — Bishkek International Medical Institute`;
            const description = `${platformName} (BIMI) — A premier medical university in Kyrgyzstan offering world-class MBBS education for international students.`;
            const image = `${baseUrl}/og-image/Main.jpg`;

            const seoBlock = `
    <!-- Dynamic SEO Injection -->
    <title>${title}</title>
    <meta name="description" content="${description}" />
    <meta property="og:title" content="${title}" />
    <meta property="og:description" content="${description}" />
    <meta property="og:image" content="${image}" />
    <meta property="og:image:secure_url" content="${image}" />
    <meta property="og:image:type" content="image/jpeg" />
    <meta itemprop="image" content="${image}" />
    <meta itemprop="thumbnailUrl" content="${image}" />
    <meta property="og:url" content="${currentUrl}" />
    <meta property="og:type" content="website" />
    <meta property="og:image:width" content="1200" />
    <meta property="og:image:height" content="630" />
    <link rel="canonical" href="${currentUrl}" />
    <meta name="twitter:card" content="summary_large_image" />
    <meta name="twitter:url" content="${currentUrl}" />
    <meta name="twitter:title" content="${title}" />
    <meta name="twitter:description" content="${description}" />
    <meta name="twitter:image" content="${image}" />
    <!-- End SEO Injection -->
    `;

            const modifiedHtml = htmlData
                .replace(/<title>[\s\S]*?<\/title>/gi, '')
                .replace(/<meta\s+name=["']description["'][^>]*>/gi, '')
                .replace(/<meta\s+(name|property)=["']og:[^"']+["'][^>]*>/gi, '')
                .replace(/<meta\s+(name|property)=["']twitter:[^"']+["'][^>]*>/gi, '')
                .replace(/<link\s+rel=["']canonical["'][^>]*>/gi, '')
                .replace(/<\/head>/i, `${seoBlock}</head>`);

            res.send(modifiedHtml);
        } catch (e) {
            res.sendFile(indexPath);
        }
    });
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
    await ensureDefaultAgentSource();

    // Start Email Scheduler
    const { startScheduler, stopScheduler } = require('./src/services/schedulerWorker');
    startScheduler();

    // Start Bulk Upload Worker (BullMQ)
    const { startBulkUploadWorker, stopBulkUploadWorker } = require('./src/services/bulkUploadWorker');
    startBulkUploadWorker();

    // Start server setup
    const http = require('http');
    const { Server } = require('socket.io');

    const httpServer = http.createServer(app);
    const io = new Server(httpServer, {
      cors: {
        origin: allowedOrigins,
        methods: ["GET", "POST"],
        credentials: true
      }
    });

    app.set('io', io);

    io.on('connection', (socket) => {
      // Users join their own personal ID room
      socket.on('join_room', (userId) => {
        socket.join(userId);
      });

      // Typing indicators within a request ID context
      socket.on('typing_start', ({ roomId, senderName }) => {
        socket.to(roomId).emit('typing_start', { senderName });
      });
      socket.on('typing_stop', ({ roomId }) => {
        socket.to(roomId).emit('typing_stop');
      });
    });

    const server = httpServer.listen(PORT, HOST, () => {
      const networkAddresses = Object.values(os.networkInterfaces())
        .flat()
        .filter((item) => item && item.family === 'IPv4' && !item.internal)
        .map((item) => item.address);
      const primaryNetworkUrl = networkAddresses.length > 0 ? `http://${networkAddresses[0]}:${PORT}` : null;

      console.log(`
╔═══════════════════════════════════════════════════╗
║                                                   ║
║   🚀 University CRM Backend Server Running        ║
║                                                   ║
║   Environment: ${process.env.NODE_ENV?.toUpperCase() || 'DEVELOPMENT'}                        ║
║   Port: ${PORT}                                      ║
║   API: http://localhost:${PORT}/api                  ║
║   Health: http://localhost:${PORT}/health            ║
║   Database: MongoDB                               ║
║                                                   ║
╚═══════════════════════════════════════════════════╝
      `);

      if (primaryNetworkUrl) {
        console.log(`\nLAN access: ${primaryNetworkUrl}`);
        console.log(`API on phone: ${primaryNetworkUrl}/api`);
      }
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

    return server;
  } catch (error) {
    console.error('❌ Failed to start server:', error);
    process.exit(1);
  }
};

    // Start the server
    const serverInstance = startServer();

    // Graceful shutdown handler
    const gracefulShutdown = async (signal) => {
        console.log(`\nReceived ${signal}. Starting graceful shutdown...`);
        
        // 1. Close the HTTP server first (stop accepting new requests)
        if (serverInstance && serverInstance.close) {
            serverInstance.close(() => {
                console.log('HTTP server closed.');
            });
        }

        try {
            // 2. Stop workers
            const { stopScheduler } = require('./src/services/schedulerWorker');
            const { stopBulkUploadWorker } = require('./src/services/bulkUploadWorker');
            
            stopScheduler();
            await stopBulkUploadWorker();

            // 3. Close DB connection
            const mongoose = require('mongoose');
            if (mongoose.connection.readyState !== 0) {
                await mongoose.connection.close();
                console.log('MongoDB connection closed.');
            }

            console.log('Graceful shutdown complete. Exiting.');
            process.exit(0);
        } catch (err) {
            console.error('Error during graceful shutdown:', err);
            process.exit(1);
        }
    };

    // Register shutdown signals
    process.on('SIGINT', () => gracefulShutdown('SIGINT'));
    process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));

    module.exports = app;
