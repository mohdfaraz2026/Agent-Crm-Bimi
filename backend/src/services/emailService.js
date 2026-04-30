const nodemailer = require('nodemailer');
const logger = require('../utils/logger');
const Setting = require('../models/Setting');
const { getFrontendUrl, getBackendUrl, getAssetBaseUrl } = require('../config/envConfig');

class EmailService {
  constructor() {
    // Lazy initialization - only create transporter when email is being sent
    // This prevents blocking the server startup if SMTP is misconfigured
    this.transporter = null;
    this.createTransporter();
  }

  createTransporter() {
    if (!this.transporter) {
      this.transporter = nodemailer.createTransport({
        host: process.env.SMTP_HOST,
        port: process.env.SMTP_PORT,
        secure: process.env.SMTP_PORT == 465,
        auth: {
          user: process.env.SMTP_USER,
          pass: process.env.SMTP_PASSWORD,
        },
        // Connection timeout and pool settings to prevent hanging
        connectionTimeout: 5000, // 5 seconds
        greetingTimeout: 5000,
        socketTimeout: 5000,
        pool: true,
        maxConnections: 5,
        maxMessages: 100,
      });

      // Verify connection on creation (non-blocking)
      this.transporter.verify((error) => {
        if (error) {
          logger.warn('SMTP connection verification failed (non-blocking)', { error: error.message });
        } else {
          logger.info('SMTP server is ready to send emails');
        }
      });
    }
    return this.transporter;
  }

  /**
   * Send email with automatic retry on transient failures.
   * Retries up to MAX_RETRIES times with exponential backoff.
   */
  async sendEmail(to, subject, html, attachments = [], options = {}) {
    const MAX_RETRIES = 3;
    const BASE_DELAY_MS = 2000; // 2s, 4s, 8s
    const timestamp = new Date().toISOString();
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    const normalizeRecipients = (value) => {
      if (!value) return [];
      if (Array.isArray(value)) {
        return value.map((entry) => String(entry || '').trim()).filter(Boolean);
      }
      return String(value)
        .split(',')
        .map((entry) => entry.trim())
        .filter(Boolean);
    };

    const primaryRecipients = normalizeRecipients(to);
    const ccRecipients = normalizeRecipients(options?.cc);

    // 1. Validate email format before attempting SMTP
    if (!primaryRecipients.length || primaryRecipients.some((email) => !emailRegex.test(email))) {
      const formatError = new Error(`Invalid email format: ${to}`);
      formatError.code = 'INVALID_EMAIL_FORMAT';
      formatError.email = to;
      logger.error('Email send skipped — invalid format', { to, subject, timestamp });
      throw formatError;
    }

    if (ccRecipients.some((email) => !emailRegex.test(email))) {
      const formatError = new Error(`Invalid CC email format: ${options?.cc}`);
      formatError.code = 'INVALID_CC_EMAIL_FORMAT';
      formatError.email = options?.cc;
      logger.error('Email send skipped — invalid CC format', { to, cc: options?.cc, subject, timestamp });
      throw formatError;
    }

    // Transient error codes/messages that are worth retrying
    const isTransient = (err) => {
      const msg = (err.message || '').toLowerCase();
      const code = err.code || '';
      return (
        code !== 'INVALID_EMAIL_FORMAT' &&
        code !== 'EMAIL_REJECTED' &&
        code !== 'EMAIL_NOT_ACCEPTED' &&
        (
          msg.includes('timeout') ||
          msg.includes('etimedout') ||
          msg.includes('econnreset') ||
          msg.includes('econnrefused') ||
          msg.includes('enotfound') ||
          msg.includes('socket hang up') ||
          ['ETIMEDOUT', 'ECONNRESET', 'ECONNREFUSED', 'ENOTFOUND', 'ESOCKET'].includes(code)
        )
      );
    };

    const transporter = this.createTransporter();
    const mailOptions = {
      from: process.env.EMAIL_FROM,
      to: primaryRecipients.join(', '),
      subject,
      html,
      attachments,
      ...(ccRecipients.length ? { cc: ccRecipients.join(', ') } : {})
    };

    let lastError;
    for (let attempt = 1; attempt <= MAX_RETRIES; attempt++) {
      try {
        const info = await transporter.sendMail(mailOptions);

        // 2. Check if SMTP server explicitly rejected the recipient — do NOT retry rejections
        if (info.rejected && info.rejected.length > 0) {
          const rejectedList = info.rejected.join(', ');
          const rejectionError = new Error(`Email rejected by SMTP server for: ${rejectedList}`);
          rejectionError.code = 'EMAIL_REJECTED';
          rejectionError.rejected = info.rejected;
          rejectionError.accepted = info.accepted || [];
          rejectionError.messageId = info.messageId;
          logger.error('Email rejected by SMTP server — marking as FAILED', {
            to, cc: ccRecipients, subject, attempt, rejected: info.rejected, messageId: info.messageId, timestamp
          });
          throw rejectionError;
        }

        // 3. Ensure at least one recipient was accepted
        if (!info.accepted || info.accepted.length === 0) {
          const notAcceptedError = new Error('Email not accepted by SMTP server (no accepted recipients)');
          notAcceptedError.code = 'EMAIL_NOT_ACCEPTED';
          notAcceptedError.messageId = info.messageId;
          logger.error('Email not accepted by SMTP server — marking as FAILED', {
            to, cc: ccRecipients, subject, attempt, messageId: info.messageId, timestamp
          });
          throw notAcceptedError;
        }

        if (attempt > 1) {
          logger.info('Email sent successfully after retry', { to, cc: ccRecipients, subject, attempt, messageId: info.messageId, accepted: info.accepted, timestamp });
        } else {
          logger.info('Email sent successfully', { to, cc: ccRecipients, subject, messageId: info.messageId, accepted: info.accepted, timestamp });
        }
        return info;
      } catch (error) {
        lastError = error;
        const transient = isTransient(error);

        if (!transient || attempt === MAX_RETRIES) {
          // Permanent error (invalid format, SMTP rejection) or exhausted retries — give up
          logger.error('Error sending email (no more retries)', {
            to, cc: ccRecipients, subject, attempt, error: error.message, code: error.code, timestamp
          });
          throw error;
        }

        const delayMs = BASE_DELAY_MS * Math.pow(2, attempt - 1); // 2s, 4s, 8s
        logger.warn(`Email transient error, retrying in ${delayMs / 1000}s...`, {
          to, subject, attempt, error: error.message, timestamp
        });
        await new Promise(resolve => setTimeout(resolve, delayMs));
      }
    }
    throw lastError;
  }


  /**
   * Fetch platform settings
   */
  async getPlatformSettings() {
    try {
      const platformNameSetting = await Setting.findOne({ key: 'platform_name' });
      const logoSetting = await Setting.findOne({ key: 'logo_light' });
      
      let logoUrl = logoSetting?.value || null;
      if (logoUrl && !logoUrl.startsWith('http')) {
        const imageBase = getAssetBaseUrl();
        logoUrl = `${imageBase}${logoUrl.startsWith('/') ? '' : '/'}${logoUrl}`;
      }

      return {
        platformName: platformNameSetting?.value || 'University CRM',
        logo: logoUrl
      };
    } catch (error) {
      logger.error('Error fetching platform settings', { error: error.message });
      return { platformName: 'University CRM', logo: null };
    }
  }

  /**
   * Wrap content in a common HTML layout
   */
  getEmailLayout(content, platformName, title, logo = null, headerColor = '#4F46E5') {
    const resolvedPlatformName = String(platformName || '').trim();
    const isBimiBrand = /bimi/i.test(resolvedPlatformName);
    const headerBrandName = isBimiBrand
      ? 'Bishkek International Medical Institute (BIMI)'
      : (resolvedPlatformName || 'University CRM');
    const headerLocation = isBimiBrand ? 'Bishkek, Kyrgyzstan' : 'Kyrgyzstan';

    return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <meta http-equiv="X-UA-Compatible" content="IE=edge">
  <title>${title}</title>
  <style>
    body { margin: 0; padding: 0; background-color: #f3f4f6; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; }
    table { border-collapse: collapse; }
    img { border: 0; display: block; }
    @media only screen and (max-width: 620px) {
      .email-card { border-radius: 0 !important; }
      .email-body { padding: 20px !important; }
      .email-header { padding: 32px 20px !important; }
      .summary-table td { display: block !important; border-right: none !important; border-bottom: 1px solid #e5e7eb !important; }
    }
  </style>
</head>
<body>
  <table width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:#f3f4f6;min-height:100vh;">
    <tr>
      <td align="center" style="padding: 24px 12px;">
        <!-- Card -->
        <table class="email-card" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:820px;background:#ffffff;border-radius:16px;overflow:hidden;box-shadow:0 8px 30px rgba(0,0,0,0.12);">
          <!-- Header -->
          <tr>
            <td class="email-header" align="center" style="background: linear-gradient(135deg, ${headerColor} 0%, #312E81 100%); padding:48px 24px;">
              <h1 style="color:#ffffff;margin:0;font-size:28px;font-weight:900;letter-spacing:-0.01em;text-shadow: 0 2px 4px rgba(0,0,0,0.15);">${headerBrandName}</h1>
              <p style="color:#dbeafe;margin:8px 0 0 0;font-size:15px;font-weight:600;letter-spacing:0.02em;">${headerLocation}</p>
            </td>
          </tr>
          <!-- Body -->
          <tr>
            <td class="email-body" style="padding:40px 48px;">
              <h2 style="color:#111827;margin:0 0 24px 0;font-size:22px;font-weight:800;text-align:left;">${title}</h2>
              <div style="color:#4b5563;font-size:15px;line-height:1.7;">
                ${content}
              </div>
              <hr style="border:none;border-top:1px solid #e5e7eb;margin:40px 0;">
              <div style="text-align:left;">
                <p style="font-size:13px;color:#6b7280;margin:0;">Best regards,</p>
                <p style="font-size:16px;font-weight:800;color:${headerColor};margin:4px 0 0 0;">${platformName} Team</p>
              </div>
            </td>
          </tr>
          <!-- Footer -->
          <tr>
            <td align="center" style="padding:24px;background:#111827;">
              <p style="margin:4px 0;font-size:12px;color:#ffffff;">© ${new Date().getFullYear()} ${platformName}. All rights reserved.</p>
              <p style="margin:4px 0;font-size:11px;color:#ffffff;">This is an automated notification from your account.</p>
              <p style="margin:8px 0 0 0;font-size:12px;"><a href="${process.env.FRONTEND_URL}" style="color:#818CF8;text-decoration:none;font-weight:700;">Visit our website</a></p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
  }


  /**
   * Send agent registration email
   */
  async sendAgentRegistrationEmail(agent) {
    const { platformName, logo } = await this.getPlatformSettings();
    const subject = `Welcome to ${platformName} - Registration Pending`;
    const fullName = `${agent.firstName || ''} ${agent.lastName || ''}`.trim() || 'Partner';

    const content = `
      <p>Dear ${fullName},</p>
      <p>Thank you for registering as an agent with <strong>${platformName}</strong>. We have received your registration details:</p>
      <div style="background-color: #f9fafb; padding: 20px; border-radius: 12px; margin: 20px 0; border: 1px solid #e5e7eb;">
        <p style="margin: 5px 0;"><strong>Company:</strong> ${agent.companyName || agent.company_name || 'N/A'}</p>
        <p style="margin: 5px 0;"><strong>Email:</strong> ${agent.email}</p>
      </div>
      <p>Your registration is currently <strong>pending approval</strong> from our admin team. You will be notified via email once your account has been reviewed.</p>
      <p>Thank you for your patience and interest in partnering with us!</p>
    `;

    const html = this.getEmailLayout(content, platformName, 'Registration Received', logo);
    return this.sendEmail(agent.email, subject, html);
  }

  /**
   * Send agent registration notification to Admin
   */
  async sendAgentRegistrationNotificationToAdmin(agent) {
    try {
      const { platformName, logo } = await this.getPlatformSettings();
      const User = require('../models/User');
      
      const authorizedUsers = await User.find({ 
        role: { $in: ['ADMIN', 'SUPER_ADMIN'] },
        status: 'active'
      }).select('email name role').lean();

      logger.info(`Found ${authorizedUsers.length} active admins to notify about agent registration`);

      if (authorizedUsers.length === 0) {
        logger.warn('No active Admin/SuperAdmin found for agent registration notification');
        return;
      }

      const agentName = `${agent.firstName || ''} ${agent.lastName || ''}`.trim() || '';
      const agentEmail = agent.email || '';
      const agentPhone = agent.phone || '';
      const companyName = agent.companyName || agent.company_name || '';
      
      const subject = `New Agent Registration Pending Approval - ${companyName || agentName} | ${platformName}`;

      for (const adminUser of authorizedUsers) {
        if (!adminUser.email) continue;
        
        const roleName = adminUser.role === 'SUPER_ADMIN' ? 'Super Admin' : 'Admin';
        
        const content = `
          <p>Hello <strong>${roleName}</strong>,</p>
          <p>A new agent has registered on <strong>${platformName}</strong> and is currently pending approval.</p>
          
          <div style="background-color: #f9fafb; padding: 24px; border-radius: 12px; margin: 24px 0; border: 1px solid #e5e7eb;">
            <h3 style="margin: 0 0 16px 0; color: #111827; font-size: 16px;">Agent Registration Details:</h3>
            <table width="100%" cellpadding="0" cellspacing="0" border="0">
              <tr>
                <td style="padding: 4px 0; color: #6b7280; width: 140px;"><strong>Agent Name:</strong></td>
                <td style="padding: 4px 0; color: #111827;">${agentName}</td>
              </tr>
              <tr>
                <td style="padding: 4px 0; color: #6b7280;"><strong>Email:</strong></td>
                <td style="padding: 4px 0; color: #111827;">${agentEmail}</td>
              </tr>
              <tr>
                <td style="padding: 4px 0; color: #6b7280;"><strong>Phone:</strong></td>
                <td style="padding: 4px 0; color: #111827;">${agentPhone}</td>
              </tr>
              <tr>
                <td style="padding: 4px 0; color: #6b7280;"><strong>Company:</strong></td>
                <td style="padding: 4px 0; color: #111827;">${companyName}</td>
              </tr>
              <tr>
                <td style="padding: 4px 0; color: #6b7280;"><strong>Registered At:</strong></td>
                <td style="padding: 4px 0; color: #111827;">${new Date().toLocaleString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })}</td>
              </tr>
            </table>
          </div>
          
          <p>Please log in to the admin panel to review the application and documents for approval.</p>
          <div style="text-align: center; margin: 30px 0;">
            <a href="${process.env.FRONTEND_URL}/agents/pending" 
               style="background-color: #4f46e5; color: white; padding: 12px 24px; text-decoration: none; border-radius: 6px; font-weight: bold; display: inline-block;">
              Review Pending Agent
            </a>
          </div>
        `;

        const html = this.getEmailLayout(content, platformName, 'New Agent Pending Approval', logo);
        
        this.sendEmail(adminUser.email, subject, html).catch(err => 
          logger.error(`Failed to send agent registration notification to admin ${adminUser.email}`, { error: err.message })
        );
      }
    } catch (error) {
      logger.error('Error in sendAgentRegistrationNotificationToAdmin', { error: error.message });
    }
  }

  /**
   * Send counsellor registration email
   */
  async sendCounsellorRegistrationEmail(counsellor) {
    const { platformName, logo } = await this.getPlatformSettings();
    const subject = `Welcome to ${platformName} - Counsellor Registration Pending`;
    const fullName = `${counsellor.firstName || ''} ${counsellor.lastName || ''}`.trim() || 'Counsellor';

    const content = `
      <p>Dear ${fullName},</p>
      <p>Thank you for registering as a counsellor with <strong>${platformName}</strong>. We have received your registration details:</p>
      <div style="background-color: #f9fafb; padding: 20px; border-radius: 12px; margin: 20px 0; border: 1px solid #e5e7eb;">
        <p style="margin: 5px 0;"><strong>Name:</strong> ${fullName}</p>
        <p style="margin: 5px 0;"><strong>Email:</strong> ${counsellor.email}</p>
      </div>
      <p>Your registration is currently <strong>pending approval</strong> from our admin team. You will be notified via email once your account has been reviewed.</p>
      <p>Thank you for your patience and interest in joining us!</p>
    `;

    const html = this.getEmailLayout(content, platformName, 'Registration Received', logo, '#7c3aed');
    return this.sendEmail(counsellor.email, subject, html, [], '#7c3aed');
  }

  /**
   * Send agent approval email
   */
  async sendAgentApprovalEmail(agent) {
    const { platformName, logo } = await this.getPlatformSettings();
    const subject = `Agent Account Approved - ${platformName}`;
    const fullName = `${agent.firstName || ''} ${agent.lastName || ''}`.trim() || 'Partner';

    const content = `
      <p>Dear ${fullName},</p>
      <p>Your agent account has been <strong>approved</strong>. You are now officially a partner with <strong>${platformName}</strong>.</p>
      <div style="background-color: #f0fdf4; padding: 20px; border-radius: 12px; margin: 20px 0; border: 1px solid #dcfce7;">
        <p style="margin: 5px 0;"><strong>Company:</strong> ${agent.companyName || agent.company_name || 'N/A'}</p>
        <p style="margin: 5px 0;"><strong>Email:</strong> ${agent.email}</p>
      </div>
      <p>You can now log in and start managing students and applications through your partner portal.</p>
      <div style="text-align: center; margin: 35px 0;">
        <a href="${process.env.FRONTEND_URL}/login" 
           style="background-color: #10b981; color: white; padding: 14px 28px; text-decoration: none; border-radius: 8px; font-weight: bold; display: inline-block; box-shadow: 0 4px 6px -1px rgba(16, 185, 129, 0.2);">
          Login to Your Portal
        </a>
      </div>
      <p>We look forward to a successful partnership!</p>
    `;

    const html = this.getEmailLayout(content, platformName, 'Congratulations!', logo, '#10B981');
    return this.sendEmail(agent.email, subject, html);
  }

  /**
   * Send counsellor approval email
   */
  async sendCounsellorApprovalEmail(counsellor) {
    const { platformName, logo } = await this.getPlatformSettings();
    const subject = `Counsellor Account Approved - ${platformName}`;
    const fullName = `${counsellor.firstName || ''} ${counsellor.lastName || ''}`.trim() || 'Counsellor';

    const content = `
      <p>Dear ${fullName},</p>
      <p>Your counsellor account has been <strong>approved</strong>. You are now officially a part of <strong>${platformName}</strong>.</p>
      <div style="background-color: #f0fdf4; padding: 20px; border-radius: 12px; margin: 20px 0; border: 1px solid #dcfce7;">
        <p style="margin: 5px 0;"><strong>Name:</strong> ${fullName}</p>
        <p style="margin: 5px 0;"><strong>Email:</strong> ${counsellor.email}</p>
      </div>
      <p>You can now log in and start providing academic guidance through your counsellor portal.</p>
      <div style="text-align: center; margin: 35px 0;">
        <a href="${process.env.FRONTEND_URL}/login" 
           style="background-color: #7c3aed; color: white; padding: 14px 28px; text-decoration: none; border-radius: 8px; font-weight: bold; display: inline-block; box-shadow: 0 4px 6px -1px rgba(124, 58, 237, 0.2);">
          Login to Your Portal
        </a>
      </div>
      <p>We look forward to working with you!</p>
    `;

    const html = this.getEmailLayout(content, platformName, 'Congratulations!', logo, '#7c3aed');
    return this.sendEmail(counsellor.email, subject, html);
  }

  /**
   * Send agent rejection email
   */
  async sendAgentRejectionEmail(agent, reason) {
    const { platformName, logo } = await this.getPlatformSettings();
    const subject = `Registration Update - ${platformName}`;
    const fullName = `${agent.firstName || ''} ${agent.lastName || ''}`.trim() || 'Applicant';

    const content = `
      <p>Dear ${fullName},</p>
      <p>Thank you for your interest in becoming an agent with <strong>${platformName}</strong>.</p>
      <p>Unfortunately, after reviewing your application, we are unable to approve your registration at this time.</p>
      ${reason ? `
      <div style="background-color: #fef2f2; padding: 20px; border-radius: 12px; margin: 20px 0; border: 1px solid #fee2e2;">
        <p style="margin: 0; color: #b91c1c;"><strong>Reason for decision:</strong><br>${reason}</p>
      </div>` : ''}
      <p>If you have any questions or would like to provide additional information for a future re-evaluation, please feel free to contact our support team.</p>
    `;

    const html = this.getEmailLayout(content, platformName, 'Application Status Update', logo);
    return this.sendEmail(agent.email, subject, html);
  }

  /**
   * Send counsellor rejection email
   */
  async sendCounsellorRejectionEmail(counsellor, reason) {
    const { platformName, logo } = await this.getPlatformSettings();
    const subject = `Registration Update - ${platformName}`;
    const fullName = `${counsellor.firstName || ''} ${counsellor.lastName || ''}`.trim() || 'Applicant';

    const content = `
      <p>Dear ${fullName},</p>
      <p>Thank you for your interest in becoming a counsellor with <strong>${platformName}</strong>.</p>
      <p>Unfortunately, after reviewing your application, we are unable to approve your registration at this time.</p>
      ${reason ? `
      <div style="background-color: #fef2f2; padding: 20px; border-radius: 12px; margin: 20px 0; border: 1px solid #fee2e2;">
        <p style="margin: 0; color: #b91c1c;"><strong>Reason for decision:</strong><br>${reason}</p>
      </div>` : ''}
      <p>If you have any questions, please feel free to contact our support team.</p>
    `;

    const html = this.getEmailLayout(content, platformName, 'Application Status Update', logo);
    return this.sendEmail(counsellor.email, subject, html);
  }

  /**
   * Send application status update email
   */
  async sendApplicationStatusEmail(application, student, user, newStatus) {
    const { platformName, logo } = await this.getPlatformSettings();
    const subject = `Application Status Update - ${platformName}`;
    const statusText = newStatus.toUpperCase().replace(/_/g, ' ');

    const content = `
      <p>Dear ${user.name || 'User'},</p>
      <p>There has been an update to an application on <strong>${platformName}</strong>.</p>
      <div style="background-color: #f9fafb; padding: 20px; border-radius: 12px; margin: 20px 0; border: 1px solid #e5e7eb;">
        <p style="margin: 5px 0;"><strong>Student:</strong> ${student.firstName} ${student.lastName}</p>
        <p style="margin: 5px 0;"><strong>University:</strong> ${application.university?.name || 'N/A'}</p>
        <p style="margin: 5px 0;"><strong>Course:</strong> ${application.course?.name || 'N/A'}</p>
        <p style="margin: 5px 0;"><strong>New Status:</strong> <span style="color: #4f46e5; font-weight: bold;">${statusText}</span></p>
      </div>
      <div style="text-align: center; margin: 30px 0;">
        <a href="${process.env.FRONTEND_URL}/applications/${application.id}" 
           style="background-color: #4f46e5; color: white; padding: 12px 24px; text-decoration: none; border-radius: 6px; font-weight: bold; display: inline-block;">
          View Application
        </a>
      </div>
    `;

    const html = this.getEmailLayout(content, platformName, 'Application Status Update', logo);
    return this.sendEmail(user.email, subject, html);
  }

  /**
   * Send payout approved email
   */
  async sendPayoutApprovedEmail(payout, agent, user) {
    const { platformName, logo } = await this.getPlatformSettings();
    const subject = `Payout Request Approved - ${platformName}`;

    const content = `
      <p>Dear ${user.name || 'User'},</p>
      <p>We are pleased to inform you that your payout request has been <strong>approved</strong>.</p>
      <div style="background-color: #f0fdf4; padding: 20px; border-radius: 12px; margin: 20px 0; border: 1px solid #dcfce7;">
        <p style="margin: 5px 0;"><strong>Amount:</strong> <span style="font-size: 18px; font-weight: bold; color: #10b981;">$${payout.amount}</span></p>
        <p style="margin: 5px 0;"><strong>Payout ID:</strong> ${payout.payout_number}</p>
      </div>
      <p>The payment will be processed shortly and credited to your registered bank account. Thank you for your continued partnership!</p>
    `;

    const html = this.getEmailLayout(content, platformName, 'Payout Approved', logo, '#10B981');
    return this.sendEmail(user.email, subject, html);
  }

  /**
   * Send password reset email
   */
  async sendPasswordResetEmail(user, resetToken) {
    const { platformName, logo } = await this.getPlatformSettings();
    const subject = `Password Reset Request - ${platformName}`;
    const resetUrl = `${process.env.FRONTEND_URL}/reset-password?token=${resetToken}`;

    const content = `
      <p>Dear ${user.name || 'User'},</p>
      <p>We received a request to reset the password for your <strong>${platformName}</strong> account.</p>
      <p>If you made this request, please click the button below to set a new password:</p>
      <div style="text-align: center; margin: 35px 0;">
        <a href="${resetUrl}" 
           style="background-color: #4f46e5; color: white; padding: 14px 28px; text-decoration: none; border-radius: 8px; font-weight: bold; display: inline-block;">
          Reset My Password
        </a>
      </div>
      <p><strong>Note:</strong> This link will expire in 1 hour. If you did not request this change, you can safely ignore this email.</p>
    `;

    const html = this.getEmailLayout(content, platformName, 'Password Reset', logo);
    return this.sendEmail(user.email, subject, html);
  }
  /**
   * Send welcome email with credentials
   */
  async sendWelcomeWithCredentials(agent, plainPassword) {
    const { platformName, logo } = await this.getPlatformSettings();
    const subject = `Welcome to ${platformName} - Your Login Credentials`;
    const loginUrl = `${process.env.FRONTEND_URL}/login`;
    const fullName = `${agent.firstName || ''} ${agent.lastName || ''}`.trim() || 'Partner';

    const content = `
      <p>Dear ${fullName},</p>
      <p>Your agent account has been successfully created and approved on <strong>${platformName}</strong>.</p>
      <p>You can now access your portal using the following credentials:</p>
      <div style="background-color: #f9fafb; padding: 20px; border-radius: 12px; margin: 20px 0; border: 1px solid #e5e7eb;">
        <p style="margin: 5px 0;"><strong>Login URL:</strong> <a href="${loginUrl}" style="color: #4f46e5;">${loginUrl}</a></p>
        <p style="margin: 5px 0;"><strong>Email:</strong> ${agent.email}</p>
        <p style="margin: 5px 0;"><strong>Password:</strong> <code style="background: #eee; padding: 2px 5px; border-radius: 4px;">${plainPassword}</code></p>
      </div>
      <p style="color: #ef4444; font-weight: bold;">Important: Please change your password immediately after your first login for security reasons.</p>
    `;

    const html = this.getEmailLayout(content, platformName, 'Welcome Credentials', logo);
    return this.sendEmail(agent.email, subject, html);
  }

  /**
   * Send password setup email (first-time)
   */
  async sendPasswordSetupEmail(agent, setupToken) {
    const { platformName, logo } = await this.getPlatformSettings();
    const subject = `Agent Account Approved - Set Your Password - ${platformName}`;
    const setupUrl = `${process.env.FRONTEND_URL}/setup-password?token=${setupToken}`;
    const fullName = `${agent.firstName || ''} ${agent.lastName || ''}`.trim() || 'Partner';

    const content = `
      <p>Dear ${fullName},</p>
      <p>Your agent account has been <strong>approved</strong> by our admin team on <strong>${platformName}</strong>. You are now officially a partner!</p>
      <p>To access your account, please set your password by clicking the button below:</p>
      <div style="text-align: center; margin: 35px 0;">
        <a href="${setupUrl}" 
           style="background-color: #4f46e5; color: white; padding: 14px 28px; text-decoration: none; border-radius: 8px; font-weight: bold; display: inline-block;">
          Set Your Password
        </a>
      </div>
      <p><strong>Note:</strong> This link will expire in 24 hours. After setting your password, you can log in to your dashboard.</p>
      <div style="background-color: #fffbeb; border: 1px solid #fde68a; padding: 15px; border-radius: 8px; margin-top: 20px;">
        <p style="margin: 0; font-size: 13px; color: #92400e;"><strong>Password Requirements:</strong> Minimum 8 characters, including uppercase, lowercase, numbers, and special characters.</p>
      </div>
    `;

    const html = this.getEmailLayout(content, platformName, 'Account Approved', logo);
    return this.sendEmail(agent.email, subject, html);
  }

  /**
   * Send bulk partner invitation email for uploaded agents.
   * @param {Object} agent
   * @param {string|null} trackingId - UUID for email open pixel tracking
   */
  async sendBulkPartnerInvitationEmail(agent, trackingId = null) {
    const { platformName, logo } = await this.getPlatformSettings();
    const subject = 'Partnership Opportunity with Bishkek International Medical Institute (BIMI)';
    const fullName = `${agent.firstName || ''} ${agent.lastName || ''}`.trim() || 'Partner';
    const registrationUrl = 'https://www.bimi.unibridgecrm.com/agent-register';

    const content = `
      <div style="text-align: center; margin-bottom: 24px;">
        <h2 style="color: #2563eb; margin: 0; font-size: 20px; font-weight: 800; line-height: 1.4;">Invitation to Become a B2B Partner Directly with BIMI</h2>
      </div>
      <p>Dear ${fullName},</p>
      <p>We are pleased to introduce <strong>Bishkek International Medical Institute (BIMI), Kyrgyzstan</strong>, a well-established medical school located in Bishkek, established in 2019. The institute offers a high-quality MBBS program with modern infrastructure, experienced faculty, and a student-friendly international environment.</p>
      
      <div style="background-color:#f8fafc;border:1px solid #e2e8f0;border-radius:12px;padding:18px 20px;margin:24px 0;">
        <p style="margin:0 0 10px 0;font-size:15px;font-weight:700;color:#2563eb;">Why BIMI?</p>
        <ul style="margin:0;padding-left:20px;color:#334155;line-height:1.8;">
          <li>Established in 2019</li>
          <li>WHO Listed</li>
          <li>Affordable tuition fee – <strong>USD 3000 per year</strong></li>
          <li>English-Medium MBBS program</li>
          <li>Advanced facilities and clinical exposure</li>
          <li>Strong support system for international students</li>
          <li>Government Licensed – Approved by Ministry of Education, Kyrgyz Republic</li>
          <li>International Accreditation – Accredited by WFME-recognized accreditation body</li>
          <li>ISO 45001:2018 Certified – International safety and quality standards</li>
          <li>Global Academic Exposure – Participation in international medical conferences</li>
          <li>Research & Clinical Learning Environment – Focus on modern medical education</li>
        </ul>
      </div>

      <p>We are currently expanding our network of trusted partners and would like to invite you to register on the official BIMI partner portal to explore collaboration opportunities.</p>
      <p>Kindly complete your registration using the link below to get started:</p>
      <div style="text-align:center;margin:30px 0;">
        <a href="${registrationUrl}" style="display:inline-block;background:#2563eb;color:#ffffff;text-decoration:none;padding:13px 24px;border-radius:8px;font-weight:700;font-size:14px;">Register Now</a>
      </div>
      <p style="word-break:break-all;margin-top:-8px;font-size:13px;color:#475569;text-align:center;">
        <a href="${registrationUrl}" style="color:#2563eb;text-decoration:none;">${registrationUrl}</a>
      </p>
      <p>Once registered, our team will connect with you to guide you through the process and provide complete support.</p>
      <p>We look forward to building a strong and successful partnership with you.</p>
    `;

    const html = this.getEmailLayout(content, platformName, '', logo, '#2563eb');

    // Embed tracking pixel if trackingId provided (for open detection)
    let finalHtml = html;
    if (trackingId) {
      const backendUrl = getBackendUrl();
      const pixelUrl = `${backendUrl}/api/track/open/${trackingId}`;

      finalHtml = html.replace(
        '</body>',
        `<img src="${pixelUrl}" width="1" height="1" border="0" alt="" style="display:block;width:1px;height:1px;border:0;" /></body>`
      );
    }

    return this.sendEmail(agent.email, subject, finalHtml);
  }

  /**
   * Send password reset OTP
   */
  async sendPasswordResetOTP(agent, otp) {
    const { platformName, logo } = await this.getPlatformSettings();
    const subject = `Password Reset OTP - ${platformName}`;
    const fullName = `${agent.firstName || ''} ${agent.lastName || ''}`.trim() || 'User';

    const content = `
      <p>Dear ${fullName},</p>
      <p>We received a request to reset your password for your <strong>${platformName}</strong> account. Use the OTP below to verify your identity:</p>
      <div style="background-color: #f3f4f6; padding: 30px; text-align: center; margin: 30px 0; border-radius: 12px; border: 2px dashed #4f46e5;">
        <h1 style="margin: 0; font-size: 42px; letter-spacing: 12px; color: #4f46e5;">${otp}</h1>
      </div>
      <p><strong>Important:</strong> This OTP will expire in 10 minutes. If you did not request a password reset, please secure your account or contact support.</p>
    `;

    const html = this.getEmailLayout(content, platformName, 'Verification Required', logo);
    return this.sendEmail(agent.email, subject, html);
  }

  /**
   * Send password reset success confirmation
   */
  async sendPasswordResetSuccess(agent) {
    const { platformName, logo } = await this.getPlatformSettings();
    const subject = `Password Reset Successful - ${platformName}`;
    const loginUrl = `${process.env.FRONTEND_URL}/login`;
    const fullName = `${agent.firstName || ''} ${agent.lastName || ''}`.trim() || 'User';

    const content = `
      <p>Dear ${fullName},</p>
      <p>Your password for <strong>${platformName}</strong> has been successfully reset. You can now log in with your new password.</p>
      <div style="text-align: center; margin: 35px 0;">
        <a href="${loginUrl}" 
           style="background-color: #10b981; color: white; padding: 14px 28px; text-decoration: none; border-radius: 8px; font-weight: bold; display: inline-block;">
          Login to Your Account
        </a>
      </div>
      <p>If you did not make this change, please contact our support team immediately as your account security might be compromised.</p>
    `;

    const html = this.getEmailLayout(content, platformName, 'Password Updated', logo, '#10B981');
    return this.sendEmail(agent.email, subject, html);
  }

  /**
   * Send student welcome email with password setup link
   */
  async sendStudentWelcomeEmail(student, setupToken) {
    const { platformName, logo } = await this.getPlatformSettings();
    const subject = `Welcome to ${platformName} - Set Your Password`;
    const setupUrl = `${process.env.FRONTEND_URL}/student/setup-password?token=${setupToken}`;
    const fullName = `${student.firstName || ''} ${student.lastName || ''}`.trim() || 'Student';

    const content = `
      <p>Dear ${fullName},</p>
      <p>Congratulations! Your registration with <strong>${platformName}</strong> has been successful. Your journey with us begins here.</p>
      <p>To get started and access your student portal, please set up your account password by clicking the button below:</p>
      <div style="text-align: center; margin: 35px 0;">
        <a href="${setupUrl}" 
           style="background-color: #4f46e5; color: white; padding: 14px 28px; text-decoration: none; border-radius: 8px; font-weight: bold; display: inline-block; box-shadow: 0 4px 6px -1px rgba(79, 70, 229, 0.2);">
          Create Your Password
        </a>
      </div>
      <p><strong>Note:</strong> This link is valid for 24 hours. After it expires, you can use the "Forgot Password" option to request a new link.</p>
    `;

    const html = this.getEmailLayout(content, platformName, 'Welcome!', logo);
    return this.sendEmail(student.email, subject, html);
  }

  /**
   * Send student password reset OTP
   */
  async sendStudentPasswordResetOTP(student, otp) {
    const { platformName, logo } = await this.getPlatformSettings();
    const subject = `Password Reset OTP - ${platformName}`;
    const fullName = student.firstName || 'Student';

    const content = `
      <p>Dear ${fullName},</p>
      <p>We received a request to reset the password for your <strong>${platformName}</strong> account. Use the 6-digit OTP below to verify your identity:</p>
      <div style="background-color: #f3f4f6; padding: 30px; text-align: center; margin: 30px 0; border-radius: 12px; border: 2px dashed #4f46e5;">
        <h1 style="margin: 0; font-size: 42px; letter-spacing: 12px; color: #4f46e5;">${otp}</h1>
      </div>
      <p><strong>This OTP will expire in 10 minutes.</strong></p>
      <p>If you didn't request a password reset, please ignore this email or contact support.</p>
    `;

    const html = this.getEmailLayout(content, platformName, 'Password Reset', logo);
    return this.sendEmail(student.email, subject, html);
  }

  /**
   * Send student password reset success confirmation
   */
  async sendStudentPasswordResetSuccess(student) {
    const { platformName, logo } = await this.getPlatformSettings();
    const subject = `Password Reset Successful - ${platformName}`;
    const loginUrl = `${process.env.FRONTEND_URL}/login`;
    const fullName = student.firstName || 'Student';

    const content = `
      <p>Dear ${fullName},</p>
      <p>Your password for <strong>${platformName}</strong> has been successfully reset. You can now log in with your new password.</p>
      <div style="text-align: center; margin: 35px 0;">
        <a href="${loginUrl}" 
           style="background-color: #4f46e5; color: white; padding: 12px 24px; text-decoration: none; border-radius: 6px; font-weight: bold; display: inline-block;">
          Login to Your Portal
        </a>
      </div>
      <p>If you didn't make this change, please contact our support team immediately.</p>
    `;

    const html = this.getEmailLayout(content, platformName, 'Password Updated!', logo, '#10B981');
    return this.sendEmail(student.email, subject, html);
  }

  /**
   * Send verification OTP for partner applications
   */
  async sendVerificationOTP(email, otp) {
    const { platformName, logo } = await this.getPlatformSettings();
    const subject = `Email Verification Code - ${platformName}`;

    const content = `
      <p>Hello,</p>
      <p>Thank you for your interest in the <strong>${platformName}</strong> Partner Program. Please use the following code to verify your email address:</p>
      <div style="background-color: #f3f4f6; padding: 30px; text-align: center; margin: 30px 0; border-radius: 12px; border: 2px dashed #4f46e5;">
        <h1 style="margin: 0; font-size: 42px; letter-spacing: 12px; color: #4f46e5;">${otp}</h1>
      </div>
      <p><strong>This code will expire in 10 minutes.</strong></p>
      <p>If you didn't request this, please ignore this email.</p>
    `;

    const html = this.getEmailLayout(content, platformName, 'Verify Your Email', logo);
    return this.sendEmail(email, subject, html);
  }

  /**
   * Send brochure assignment notification email to agent
   * @param {Object} agent            - Agent document (firstName, lastName, email)
   * @param {Array}  universitiesData - Array of { university, brochures[] }
   *                                    Each item = one UniversityProgram + its Brochure docs
   */
  async sendBrochureAssignmentEmail(agent, universitiesData = []) {
    const { platformName, logo } = await this.getPlatformSettings();
    const fullName = `${agent.firstName || ''} ${agent.lastName || ''}`.trim() || 'Partner';
    const loginUrl = `${process.env.FRONTEND_URL}/login?role=AGENT`;
    const backendBase = process.env.BACKEND_URL || process.env.FRONTEND_URL?.replace('5173', '5050') || '';
    const accentColor = '#4F46E5';

    const totalUniversities = universitiesData.length;
    const totalDocs = universitiesData.reduce((sum, { brochures }) => sum + (brochures?.length || 0), 0);

    // Subject line — dynamic based on count
    const subjectUniversityPart = totalUniversities === 1
      ? universitiesData[0].university?.name || 'University'
      : `${totalUniversities} Universities`;
    const subject = `Brochure Assignment Notification – ${subjectUniversityPart} | ${platformName}`;

    const assignedOn = new Date().toLocaleDateString('en-GB', {
      day: '2-digit', month: 'long', year: 'numeric',
      hour: '2-digit', minute: '2-digit'
    });

    // ── Helpers ──────────────────────────────────────────────────────────────

    const fileLink = (doc) => {
      if (doc.url && doc.url.startsWith('http')) return doc.url;
      if (doc.fileUrl) return `${backendBase}/uploads${doc.fileUrl}`;
      return null;
    };

    // Build one doc row in table format: Sr.No | Date | Title | View | Download
    const buildDocRow = (doc, idx) => {
      const link = fileLink(doc);
      const isExternal = doc.url && doc.url.startsWith('http');
      const title = doc.title || doc.name || 'Document';
      const date = doc.createdAt
        ? new Date(doc.createdAt).toLocaleDateString('en-GB', { day: '2-digit', month: '2-digit', year: 'numeric' })
        : '—';

      const viewBtn = link
        ? `<a href="${link}" target="_blank" style="display:inline-block;padding:7px 16px;background:#4F46E5;color:#ffffff;text-decoration:none;border-radius:8px;font-size:12px;font-weight:800;white-space:nowrap;margin-right:8px;box-shadow: 0 4px 6px -1px rgba(79, 70, 229, 0.2);">View</a>`
        : '';
      const dlBtn = (link && !isExternal)
        ? `<a href="${link}" target="_blank" style="display:inline-block;padding:7px 16px;background:#10B981;color:#ffffff;text-decoration:none;border-radius:8px;font-size:12px;font-weight:800;white-space:nowrap;box-shadow: 0 4px 6px -1px rgba(16, 185, 129, 0.2);">Download</a>`
        : '';
      const noFile = !link ? `<span style="font-size:12px;color:#94a3b8;font-style:italic;">No file available</span>` : '';

      return `
        <tr style="border-bottom: 1px solid #f1f5f9;">
          <td style="padding: 16px 12px; font-size: 13px; font-weight: 800; color: #94a3b8; white-space: nowrap; width: 40px;">${String(idx + 1).padStart(2, '0')}</td>
          <td style="padding: 16px 10px; font-size: 13px; font-weight: 600; color: #64748b; white-space: nowrap; width: 95px;">${date}</td>
          <td style="padding: 16px 10px; font-size: 14px; font-weight: 700; color: #1e293b;">${title}</td>
          <td style="padding: 16px 12px; text-align: right; white-space: nowrap;">${viewBtn}${dlBtn}${noFile}</td>
        </tr>`;
    };

    // Build doc-type section: Vibrant header + table of docs
    const buildDocTypeBlock = (typeName, docs) => `
      <tr>
        <td style="padding: 20px 0 10px 20px;">
          <table width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#ffffff;border:1px solid #eef2ff;border-radius:12px;overflow:hidden;box-shadow: 0 4px 6px -1px rgba(0,0,0,0.05);">
            <!-- Type header -->
            <tr>
              <td colspan="4" style="padding: 12px 18px; background:#7C3AED; color:#ffffff; font-size:13px; font-weight:900; letter-spacing:0.05em; text-transform:uppercase;">
                ${typeName} <span style="float:right;background:rgba(255,255,255,0.25);padding:2px 10px;border-radius:20px;font-size:11px;">${docs.length} FILE${docs.length !== 1 ? 'S' : ''}</span>
              </td>
            </tr>
            <!-- Table header -->
            <tr style="background:#f9fafb;">
              <td style="padding:10px 14px;font-size:11px;font-weight:900;color:#64748b;text-transform:uppercase;letter-spacing:0.08em;border-bottom:1px solid #f1f5f9;">SR.</td>
              <td style="padding:10px 10px;font-size:11px;font-weight:900;color:#64748b;text-transform:uppercase;letter-spacing:0.08em;border-bottom:1px solid #f1f5f9;">DATE</td>
              <td style="padding:10px 10px;font-size:11px;font-weight:900;color:#64748b;text-transform:uppercase;letter-spacing:0.08em;border-bottom:1px solid #f1f5f9;">TITLE</td>
              <td style="padding:10px 14px;font-size:11px;font-weight:900;color:#64748b;text-transform:uppercase;letter-spacing:0.08em;border-bottom:1px solid #f1f5f9;text-align:right;">ACTION</td>
            </tr>
            <!-- Doc rows -->
            ${docs.map((doc, idx) => buildDocRow(doc, idx)).join('')}
          </table>
        </td>
      </tr>`;



    // Build one university block
    const buildUniversityBlock = ({ university, brochures = [] }) => {
      const uniName = university?.name || 'University';

      // Group brochures by document_type
      const grouped = {};
      brochures.forEach(doc => {
        const t = doc.document_type || 'General';
        if (!grouped[t]) grouped[t] = [];
        grouped[t].push(doc);
      });

      const docTypeRows = brochures.length === 0
        ? `<tr><td style="padding:16px 0 16px 20px;font-size:13px;color:#94a3b8;font-style:italic;">No documents found for this university.</td></tr>`
        : Object.entries(grouped).map(([t, docs]) => buildDocTypeBlock(t, docs)).join('');

      return `
        <tr>
          <td style="padding: 16px 0 0 0;">
            <!-- University header -->
            <table width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#F5F7FF; border-left:5px solid #4F46E5; border-radius:4px 12px 12px 4px;">
              <tr>
                <td style="padding: 14px 18px; font-size:15px; font-weight:900; color:#1e1b4b;">
                  🏛️ ${uniName}
                  <span style="float:right;font-size:12px;font-weight:600;color:#4f46e5;background:#ffffff;padding:2px 10px;border-radius:20px;border:1px solid #eef2ff;">${brochures.length} DOCUMENTS</span>
                </td>
              </tr>
              ${docTypeRows}
            </table>
          </td>
        </tr>`;
    };

    // ── Group universities by country ─────────────────────────────────────────
    const byCountry = {};
    universitiesData.forEach(item => {
      const key = item.university?.country || 'Other';
      if (!byCountry[key]) byCountry[key] = [];
      byCountry[key].push(item);
    });

    // Build full tree
    const treeHtml = Object.entries(byCountry).map(([countryName, items]) => `
      <table width="100%" cellpadding="0" cellspacing="0" border="0" style="margin-bottom:36px;">
        <!-- Country header -->
        <tr>
          <td style="padding: 16px 20px; background:#1E3A8A; color:#ffffff; border-radius:12px 12px 0 0; font-size:17px; font-weight:900; letter-spacing:-0.02em; box-shadow: 0 4px 6px -1px rgba(30, 58, 138, 0.3);">
            🌏 ${countryName}
            <span style="float:right;font-size:12px;font-weight:700;background:rgba(255,255,255,0.2);padding:3px 12px;border-radius:20px;">${items.length} UNIVERSITIES</span>
          </td>
        </tr>
        <tr>
          <td style="border:1px solid #e5e7eb;border-top:none;border-radius:0 0 12px 12px;padding:4px 20px 24px 20px;background:#ffffff;">
            <table width="100%" cellpadding="0" cellspacing="0" border="0">
              ${items.map(buildUniversityBlock).join('')}
            </table>
          </td>
        </tr>
      </table>
    `).join('');

    // ── Summary bar ───────────────────────────────────────────────────────────
    const summaryBar = `
      <table width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#f8fafc;border:2px solid #eef2ff;border-radius:12px;margin:28px 0;">
        <tr>
          <td style="padding:16px;font-size:13px;color:#1e3a8a;font-weight:800;border-right:1px solid #eef2ff;">📅 ${assignedOn}</td>
          <td style="padding:16px;font-size:13px;color:#1e3a8a;font-weight:800;border-right:1px solid #eef2ff;">🌍 ${Object.keys(byCountry).length} COUNTRIES</td>
          <td style="padding:16px;font-size:13px;color:#1e3a8a;font-weight:800;border-right:1px solid #eef2ff;">🏛️ ${totalUniversities} UNIVERSITIES</td>
          <td style="padding:16px;font-size:13px;color:#1e3a8a;font-weight:800;">📄 ${totalDocs} DOCUMENTS</td>
        </tr>
      </table>`;

    // ── Full email content ────────────────────────────────────────────────────
    const content = `
      <p style="font-size:16px;">Dear <strong>${fullName}</strong>,</p>
      <p>We are delighted to inform you that new brochure materials have been assigned to your account for <strong>${totalUniversities} ${totalUniversities === 1 ? 'university' : 'universities'}</strong>. Please find the details organised below.</p>

      ${summaryBar}

      <p style="font-size:13px;font-weight:900;color:#4F46E5;text-transform:uppercase;letter-spacing:0.1em;margin:32px 0 16px 0;">📂 ASSIGNED BROCHURES</p>

      ${treeHtml}

      <div style="text-align:center;margin:40px 0 16px 0;">
        <a href="${loginUrl}" style="background: linear-gradient(to right, #4F46E5, #7C3AED); color:#ffffff; padding:16px 40px; text-decoration:none; border-radius:12px; font-weight:800; display:inline-block; font-size:16px; box-shadow: 0 10px 15px -3px rgba(79, 70, 229, 0.4);">
          LOGIN TO YOUR PORTAL →
        </a>
      </div>
      <p style="text-align:center;font-size:13px;color:#9ca3af;font-weight:600;">Access all your resources and brochures anytime from the partner dashboard.</p>
    `;

    const emailTitle = totalUniversities === 1
      ? `Brochure Assignment – ${universitiesData[0].university?.name || 'University'}`
      : `Brochure Assignment – ${totalUniversities} Universities`;

    const html = this.getEmailLayout(content, platformName, emailTitle, logo);
    return this.sendEmail(agent.email, subject, html);
  }

  /**
   * Send "Application Under Review" email to agent
   */
  async sendApplicationUnderReviewEmail(agent, trackingLink) {
    const { platformName, logo } = await this.getPlatformSettings();
    const subject = `Application Received - ${platformName}`;
    const fullName = agent.firstName || 'Partner';

    const content = `
      <p>Dear ${fullName},</p>
      <p>Your application has been successfully submitted to the <strong>${platformName}</strong> Partner Program. Your application is currently <strong>Under Review</strong> by our team.</p>
      <p>We will notify you once there is an update on your status. You can track your application anytime using the link below:</p>
      <div style="text-align: center; margin: 35px 0;">
        <a href="${trackingLink}" 
           style="background-color: #4f46e5; color: white; padding: 12px 24px; text-decoration: none; border-radius: 6px; font-weight: bold; display: inline-block;">
          Track Application Status
        </a>
      </div>
      <p>Or copy and paste this link in your browser:</p>
      <p style="word-break: break-all; color: #4f46e5; font-size: 14px;">${trackingLink}</p>
    `;

    const html = this.getEmailLayout(content, platformName, 'Application Received', logo);
    return this.sendEmail(agent.email, subject, html);
  }

  /**
   * Send Admission Letter email to student
   */
  async sendAdmissionLetterEmail(student, pdfBuffer, hexNo) {
    const { platformName, logo } = await this.getPlatformSettings();
    const fullName = `${student.firstName || ''} ${student.lastName || ''}`.trim() || 'Student';
    
    const subject = `Admission Letter Issued - ${hexNo} - ${platformName}`;

    const content = `
      <p style="font-size:16px; margin:0 0 16px 0;">Dear <strong>${fullName}</strong>,</p>

      <p style="margin:0 0 16px 0; font-size:15px; color:#374151;">
        Congratulations! We are pleased to inform you that your <strong>Official Admission Letter</strong> for <strong>${platformName}</strong> has been successfully issued.
      </p>

      <div style="background-color:#f8fafc; border:1px solid #e5e7eb; padding:24px; border-radius:10px; margin:30px 0;">
        <h4 style="margin:0 0 12px 0; color:#4f46e5; font-size:13px; text-transform:uppercase; letter-spacing:0.05em;">
          Document Details
        </h4>

        <p style="margin:6px 0; font-size:14px; color:#4b5563;">
          <strong>Student ID:</strong> ${student.uniqueId || 'N/A'}
        </p>

        <p style="margin:6px 0; font-size:14px; color:#4b5563;">
          <strong>Ref No:</strong> ${hexNo}
        </p>

        <p style="margin:6px 0; font-size:14px; color:#4b5563;">
          <strong>Issue Date:</strong> ${new Date().toLocaleDateString('en-GB')}
        </p>
      </div>

      <p style="margin:0 0 16px 0; font-size:15px; color:#374151;">
        The official admission letter is attached to this email in PDF format. 
        Kindly download and retain a copy for your records. This letter is an important document for your visa processing and enrollment.
      </p>

      <p style="margin:0 0 16px 0; font-size:15px; color:#374151;">
        We welcome you to our academic community and look forward to seeing you on campus!
      </p>
    `;

    const html = this.getEmailLayout(content, platformName, 'Admission Letter Issued', logo, '#4f46e5');

    const attachments = [{
      filename: `Admission_Letter_${fullName.replace(/\s+/g, '_')}_${hexNo}.pdf`,
      content: pdfBuffer,
      contentType: 'application/pdf'
    }];

    return this.sendEmail(student.email, subject, html, attachments);
  }

  /**
   * Notify agent when Admission Letter is issued for their student
   */
  async sendAdmissionLetterToAgent(agent, student, application, pdfBuffer, hexNo) {
    const { platformName, logo } = await this.getPlatformSettings();
    const agentName = `${agent.firstName || ''} ${agent.lastName || ''}`.trim() || 'Partner';
    const studentName = `${student.firstName} ${student.lastName}`;
    
    const subject = `Admission Letter Issued: ${studentName} (${application.applicationNo}) | ${platformName}`;

    const content = `
      <p style="font-size:16px; margin:0 0 16px 0;">Dear <strong>${agentName}</strong>,</p>

      <p style="margin:0 0 16px 0; font-size:15px; color:#374151;">
        We are pleased to inform you that the <strong>Official Admission Letter</strong> has been issued for your student, <strong>${studentName}</strong>.
      </p>

      <div style="background-color:#f8fafc; border:1px solid #e5e7eb; padding:24px; border-radius:12px; margin:30px 0;">
        <h4 style="margin:0 0 12px 0; color:#4f46e5; font-size:13px; text-transform:uppercase; letter-spacing:0.05em;">
          Student & Application Details
        </h4>

        <table width="100%" cellpadding="0" cellspacing="0" border="0" style="font-size:14px; color:#4b5563;">
          <tr>
            <td style="padding:4px 0; width:140px;"><strong>Student Name:</strong></td>
            <td style="padding:4px 0;">${studentName}</td>
          </tr>
          <tr>
            <td style="padding:4px 0;"><strong>Student Email:</strong></td>
            <td style="padding:4px 0;">${student.email}</td>
          </tr>
          <tr>
            <td style="padding:4px 0;"><strong>Student Phone:</strong></td>
            <td style="padding:4px 0;">${student.phone || 'N/A'}</td>
          </tr>
          <tr style="height:10px;"><td colspan="2"></td></tr>
          <tr>
            <td style="padding:4px 0;"><strong>Application No:</strong></td>
            <td style="padding:4px 0; font-weight:700; color:#111827;">${application.applicationNo}</td>
          </tr>
          <tr>
            <td style="padding:4px 0;"><strong>University:</strong></td>
            <td style="padding:4px 0;">${application.programSnapshot?.universityName || 'N/A'}</td>
          </tr>
          <tr>
            <td style="padding:4px 0;"><strong>Course:</strong></td>
            <td style="padding:4px 0;">${application.programSnapshot?.programName || 'N/A'}</td>
          </tr>
          <tr>
            <td style="padding:4px 0;"><strong>Intake:</strong></td>
            <td style="padding:4px 0;">${application.programSnapshot?.intake || 'N/A'}</td>
          </tr>
          <tr>
            <td style="padding:4px 0;"><strong>Letter Ref No:</strong></td>
            <td style="padding:4px 0;">${hexNo}</td>
          </tr>
        </table>
      </div>

      <p style="margin:0 0 16px 0; font-size:15px; color:#374151;">
        The admission letter is attached to this email. Please review the document and proceed with the next steps of the application process.
      </p>

      <div style="text-align: center; margin: 30px 0;">
        <a href="${process.env.FRONTEND_URL}/applications/${application._id}" 
           style="background-color: #4f46e5; color: white; padding: 12px 24px; text-decoration: none; border-radius: 8px; font-weight: bold; display: inline-block;">
          View Application in Portal
        </a>
      </div>
    `;

    const html = this.getEmailLayout(content, platformName, 'Student Admission Letter Issued', logo, '#4f46e5');

    const attachments = [{
      filename: `Admission_Letter_${studentName.replace(/\s+/g, '_')}_${hexNo}.pdf`,
      content: pdfBuffer,
      contentType: 'application/pdf'
    }];

    return this.sendEmail(agent.email, subject, html, attachments);
  }

  /**
   * Send Official Authorization Letter email to agent
   */
  async sendAuthorizationLetterEmail(agent, fileBuffer, options = {}) {
    const { platformName, logo } = await this.getPlatformSettings();
    const isSubAgent = options.isSubAgent || false;
    const fullName = `${agent.firstName || ''} ${agent.lastName || ''}`.trim() || (isSubAgent ? 'Sub-Agent' : 'Partner');
    
    // For sub-agents, we use their name as the primary entity identifier in subject if company is not relevant
    const companyName = options.companyName || agent.companyName || (isSubAgent ? fullName : 'Authorized Partner');
    const currentYear = new Date().getFullYear();
    const loginUrl = `${process.env.FRONTEND_URL}/login?role=${isSubAgent ? 'STAFF' : 'AGENT'}`;
    const attachmentFilename = options.filename || `Authorization_Letter_${companyName.replace(/\s+/g, '_')}.pdf`;
    const attachmentContentType = options.contentType || 'application/pdf';
    const idLabel = options.agentIdLabel || 'Agent ID';

    const subject = `Official Authorization Letter - ${companyName} (${currentYear})`;

    const content = `
      <p style="font-size:16px; margin:0 0 16px 0;">Dear <strong>${fullName}</strong>,</p>

      <p style="margin:0 0 16px 0; font-size:15px; color:#374151;">
        We are pleased to inform you that your <strong>Official Authorization Letter</strong> for the year 
        <strong>${currentYear}</strong> has been successfully issued by <strong>${platformName}</strong>.
      </p>

      <p style="margin:0 0 16px 0; font-size:15px; color:#374151;">
        This letter serves as a formal confirmation of your status as an <strong>authorized ${isSubAgent ? 'representative' : 'partner'}</strong>. 
        It reflects our trust in your ${isSubAgent ? 'professionalism' : 'organization'} and acknowledges your commitment to maintaining high standards 
        in international student recruitment and consulting services.
      </p>

      <div style="background-color:#f8fafc; border:1px solid #e5e7eb; padding:24px; border-radius:10px; margin:30px 0;">
        <h4 style="margin:0 0 12px 0; color:#1e3a8a; font-size:13px; text-transform:uppercase; letter-spacing:0.05em;">
          Document Details
        </h4>

        <p style="margin:6px 0; font-size:14px; color:#4b5563;">
          <strong>${idLabel}:</strong> ${agent.uniqueId || 'N/A'}
        </p>

        ${isSubAgent ? `
        <p style="margin:6px 0; font-size:14px; color:#4b5563;">
          <strong>Sub-Agent Name:</strong> ${fullName}
        </p>
        ` : ''}

        ${(!isSubAgent && companyName) ? `
        <p style="margin:6px 0; font-size:14px; color:#4b5563;">
          <strong>Company Name:</strong> ${companyName}
        </p>
        ` : ''}

        <p style="margin:6px 0; font-size:14px; color:#4b5563;">
          <strong>Effective From:</strong> ${new Date().toLocaleDateString('en-GB')}
        </p>
      </div>

      <p style="margin:0 0 16px 0; font-size:15px; color:#374151;">
        The official authorization letter is attached to this email in PDF format. 
        Kindly download and retain a copy for your records. We also recommend displaying it 
        prominently at your office as proof of your authorized association.
      </p>

      <p style="margin:0 0 16px 0; font-size:15px; color:#374151;">
        We appreciate your continued ${isSubAgent ? 'cooperation' : 'partnership'} and look forward to achieving greater success together.
      </p>
    `;

    const html = this.getEmailLayout(content, platformName, 'Authorization Letter Issued', logo, '#1e3a8a');

    const attachments = [{
      filename: attachmentFilename,
      content: fileBuffer,
      contentType: attachmentContentType
    }];

    return this.sendEmail(agent.email, subject, html, attachments);
  }

  /**
   * Send Offer Letter email to student and agent
   */
  async sendOfferLetterEmail(recipientEmail, recipientName, studentName, application, attachments = [], options = {}) {
    const { platformName, logo } = await this.getPlatformSettings();
    const themeColor = '#1e3a8a';
    const subject = `Offer Letter - ${studentName} (${application.applicationNo}) | ${platformName}`;
    const portalUrl = `${process.env.FRONTEND_URL}/applications/${application._id}`;
    const role = String(options?.recipientRole || '').trim().toUpperCase();
    const allowedRoles = new Set(['SUPER_ADMIN', 'ADMIN', 'AGENT', 'COUNSELLOR', 'STUDENT']);
    const loginUrl = `${process.env.FRONTEND_URL}/login${allowedRoles.has(role) ? `?role=${role}` : ''}`;
    const shouldShowPortalButton = role !== 'STUDENT';

    const content = `
      <p style="font-size:16px; margin:0 0 16px 0;">Dear <strong>${recipientName}</strong>,</p>

      <p style="margin:0 0 16px 0; font-size:15px; color:#374151;">
        This is to inform you that the <strong>Offer Letter</strong> has been issued and uploaded for the application of <strong>${studentName}</strong>.
      </p>

      <div style="background-color:#f8fafc; border:1px solid #e5e7eb; padding:24px; border-radius:12px; margin:30px 0;">
        <h4 style="margin:0 0 12px 0; color:${themeColor}; font-size:13px; text-transform:uppercase; letter-spacing:0.05em;">
          Application Summary
        </h4>

        <table width="100%" cellpadding="0" cellspacing="0" border="0" style="font-size:14px; color:#4b5563;">
          <tr>
            <td style="padding:4px 0; width:140px;"><strong>Student Name:</strong></td>
            <td style="padding:4px 0;">${studentName}</td>
          </tr>
          <tr>
            <td style="padding:4px 0;"><strong>Application No:</strong></td>
            <td style="padding:4px 0; font-weight:700; color:#111827;">${application.applicationNo}</td>
          </tr>
          <tr>
            <td style="padding:4px 0;"><strong>University:</strong></td>
            <td style="padding:4px 0;">${application.programSnapshot?.universityName || 'N/A'}</td>
          </tr>
          <tr>
            <td style="padding:4px 0;"><strong>Course:</strong></td>
            <td style="padding:4px 0;">${application.programSnapshot?.programName || 'N/A'}</td>
          </tr>
          <tr>
            <td style="padding:4px 0;"><strong>Issue Date:</strong></td>
            <td style="padding:4px 0;">${new Date().toLocaleDateString('en-GB')}</td>
          </tr>
        </table>
      </div>

      <p style="margin:0 0 16px 0; font-size:15px; color:#374151;">
        The offer letter is attached to this email. Please review all terms and conditions carefully and proceed with the next required steps.
      </p>

      ${shouldShowPortalButton ? `
      <div style="text-align: center; margin: 30px 0;">
        <a href="${portalUrl}" 
           style="background-color: ${themeColor}; color: white; padding: 12px 24px; text-decoration: none; border-radius: 8px; font-weight: bold; display: inline-block;">
          View in Portal
        </a>
      </div>` : ''}

      <div style="text-align: center; margin: 0 0 26px 0;">
        <a href="${loginUrl}" 
           style="background-color: #ffffff; color: ${themeColor}; padding: 11px 22px; text-decoration: none; border-radius: 8px; font-weight: 700; display: inline-block; border: 1px solid ${themeColor};">
          Login to Portal
        </a>
      </div>

      <p style="margin:0; font-size:13px; color:#6b7280;">
        If you require any assistance, please contact the ${platformName} support team.
      </p>
    `;

    const html = this.getEmailLayout(content, platformName, 'Offer Letter', logo, themeColor);
    return this.sendEmail(recipientEmail, subject, html, attachments);
  }

  /**
   * Send Visa Letter email to student and agent
   */
  async sendVisaLetterEmail(recipientEmail, recipientName, studentName, application, attachments = [], options = {}) {
    const { platformName, logo } = await this.getPlatformSettings();
    const themeColor = '#1e3a8a';
    const subject = `Visa Letter - ${studentName} (${application.applicationNo}) | ${platformName}`;
    const portalUrl = `${process.env.FRONTEND_URL}/applications/${application._id}`;
    const role = String(options?.recipientRole || '').trim().toUpperCase();
    const allowedRoles = new Set(['SUPER_ADMIN', 'ADMIN', 'AGENT', 'COUNSELLOR', 'STUDENT']);
    const loginUrl = `${process.env.FRONTEND_URL}/login${allowedRoles.has(role) ? `?role=${role}` : ''}`;
    const shouldShowPortalButton = role !== 'STUDENT';

    const content = `
      <p style="font-size:16px; margin:0 0 16px 0;">Dear <strong>${recipientName}</strong>,</p>

      <p style="margin:0 0 16px 0; font-size:15px; color:#374151;">
        This is to inform you that the <strong>Visa Letter</strong> has been issued and uploaded for <strong>${studentName}</strong>.
      </p>

      <div style="background-color:#f8fafc; border:1px solid #e5e7eb; padding:24px; border-radius:12px; margin:30px 0;">
        <h4 style="margin:0 0 12px 0; color:${themeColor}; font-size:13px; text-transform:uppercase; letter-spacing:0.05em;">
          Application Details
        </h4>

        <table width="100%" cellpadding="0" cellspacing="0" border="0" style="font-size:14px; color:#4b5563;">
          <tr>
            <td style="padding:4px 0; width:140px;"><strong>Student Name:</strong></td>
            <td style="padding:4px 0;">${studentName}</td>
          </tr>
          <tr>
            <td style="padding:4px 0;"><strong>Application No:</strong></td>
            <td style="padding:4px 0; font-weight:700; color:#111827;">${application.applicationNo}</td>
          </tr>
          <tr>
            <td style="padding:4px 0;"><strong>University:</strong></td>
            <td style="padding:4px 0;">${application.programSnapshot?.universityName || 'N/A'}</td>
          </tr>
          <tr>
            <td style="padding:4px 0;"><strong>Issue Date:</strong></td>
            <td style="padding:4px 0;">${new Date().toLocaleDateString('en-GB')}</td>
          </tr>
        </table>
      </div>

      <p style="margin:0 0 16px 0; font-size:15px; color:#374151;">
        The visa support letter is attached to this email. Please use this document for the visa process and keep a copy for future reference.
      </p>

      ${shouldShowPortalButton ? `
      <div style="text-align: center; margin: 30px 0;">
        <a href="${portalUrl}" 
           style="background-color: ${themeColor}; color: white; padding: 12px 24px; text-decoration: none; border-radius: 8px; font-weight: bold; display: inline-block;">
          View in Portal
        </a>
      </div>` : ''}

      <div style="text-align: center; margin: 0 0 26px 0;">
        <a href="${loginUrl}" 
           style="background-color: #ffffff; color: ${themeColor}; padding: 11px 22px; text-decoration: none; border-radius: 8px; font-weight: 700; display: inline-block; border: 1px solid ${themeColor};">
          Login to Portal
        </a>
      </div>

      <p style="margin:0; font-size:13px; color:#6b7280;">
        If you need further guidance, please reach out to the ${platformName} team.
      </p>
    `;

    const html = this.getEmailLayout(content, platformName, 'Visa Letter', logo, themeColor);
    return this.sendEmail(recipientEmail, subject, html, attachments);
  }

  /**
   * Notify counsellor when agent creates a new request
   */
  async sendRequestCreatedToCounsellor(crequest, agent) {
    const { platformName, logo } = await this.getPlatformSettings();
    const subject = `[${crequest.referenceNumber}] New Request from ${crequest.agentName} – ${platformName}`;
    const portalUrl = `${process.env.FRONTEND_URL}/counsellor/requests/${crequest._id}`;

    const firstMessage = crequest.messages[0];

    const content = `
      <p>Dear ${crequest.counsellorName},</p>
      <p>You have received a new support request from agent <strong>${crequest.agentName}</strong> on <strong>${platformName}</strong>.</p>
      <div style="background:#f9fafb;border:1px solid #e5e7eb;border-radius:12px;padding:20px;margin:20px 0;">
        <p style="margin:5px 0;"><strong>Reference:</strong> ${crequest.referenceNumber}</p>
        <p style="margin:5px 0;"><strong>Subject:</strong> ${crequest.subject}</p>
        <p style="margin:5px 0;"><strong>Priority:</strong> <span style="text-transform:capitalize;">${crequest.priority}</span></p>
        <p style="margin:5px 0;"><strong>Agent Email:</strong> ${crequest.agentEmail}</p>
      </div>
      <div style="background:#eff6ff;border-left:4px solid #3b82f6;padding:16px 20px;margin:20px 0;border-radius:0 8px 8px 0;">
        <p style="margin:0 0 6px 0;font-size:13px;font-weight:700;color:#1d4ed8;text-transform:uppercase;letter-spacing:0.05em;">Message</p>
        <p style="margin:0;font-size:14px;color:#1e3a5f;line-height:1.7;">${firstMessage?.message || ''}</p>
      </div>
      <div style="text-align:center;margin:30px 0;">
        <a href="${portalUrl}" style="background:#4f46e5;color:white;padding:12px 28px;text-decoration:none;border-radius:8px;font-weight:bold;display:inline-block;">
          View & Reply in Portal
        </a>
      </div>
      <p style="font-size:13px;color:#6b7280;">You can reply directly from the portal or via email. Please use reference <strong>${crequest.referenceNumber}</strong> in your reply subject line so the system can track it correctly.</p>
    `;

    const html = this.getEmailLayout(content, platformName, 'New Agent Request', logo, '#4f46e5');
    return this.sendEmail(crequest.counsellorEmail, subject, html);
  }

  /**
   * Notify agent when counsellor replies to their request
   */
  async sendRequestRepliedToAgent(crequest, replier, newMessage) {
    const { platformName, logo } = await this.getPlatformSettings();
    const subject = `[${crequest.referenceNumber}] Reply from ${replier.fullName || replier.firstName || 'Counsellor'} – ${platformName}`;
    const portalUrl = `${process.env.FRONTEND_URL}/agent/requests/${crequest._id}`;

    const content = `
      <p>Dear ${crequest.agentName},</p>
      <p>Your counsellor has replied to your request on <strong>${platformName}</strong>.</p>
      <div style="background:#f9fafb;border:1px solid #e5e7eb;border-radius:12px;padding:20px;margin:20px 0;">
        <p style="margin:5px 0;"><strong>Reference:</strong> ${crequest.referenceNumber}</p>
        <p style="margin:5px 0;"><strong>Subject:</strong> ${crequest.subject}</p>
        <p style="margin:5px 0;"><strong>Status:</strong> <span style="text-transform:capitalize;">${crequest.status.replace('_', ' ')}</span></p>
      </div>
      <div style="background:#f0fdf4;border-left:4px solid #10b981;padding:16px 20px;margin:20px 0;border-radius:0 8px 8px 0;">
        <p style="margin:0 0 6px 0;font-size:13px;font-weight:700;color:#065f46;text-transform:uppercase;letter-spacing:0.05em;">Counsellor's Reply</p>
        <p style="margin:0;font-size:14px;color:#064e3b;line-height:1.7;">${newMessage.message}</p>
      </div>
      <div style="text-align:center;margin:30px 0;">
        <a href="${portalUrl}" style="background:#4f46e5;color:white;padding:12px 28px;text-decoration:none;border-radius:8px;font-weight:bold;display:inline-block;">
          View Full Conversation
        </a>
      </div>
    `;

    const html = this.getEmailLayout(content, platformName, 'Request Update', logo, '#4f46e5');
    return this.sendEmail(crequest.agentEmail, subject, html);
  }

  /**
   * Notify counsellor when agent replies to a request
   */
  async sendRequestRepliedToCounsellor(crequest, replier, newMessage) {
    const { platformName, logo } = await this.getPlatformSettings();
    const agentName = `${replier.firstName || ''} ${replier.lastName || ''}`.trim() || replier.email;
    const subject = `[${crequest.referenceNumber}] New Reply from ${agentName} – ${platformName}`;
    const portalUrl = `${process.env.FRONTEND_URL}/counsellor/requests/${crequest._id}`;

    const content = `
      <p>Dear ${crequest.counsellorName},</p>
      <p>Agent <strong>${agentName}</strong> has replied to their request on <strong>${platformName}</strong>.</p>
      <div style="background:#f9fafb;border:1px solid #e5e7eb;border-radius:12px;padding:20px;margin:20px 0;">
        <p style="margin:5px 0;"><strong>Reference:</strong> ${crequest.referenceNumber}</p>
        <p style="margin:5px 0;"><strong>Subject:</strong> ${crequest.subject}</p>
      </div>
      <div style="background:#eff6ff;border-left:4px solid #3b82f6;padding:16px 20px;margin:20px 0;border-radius:0 8px 8px 0;">
        <p style="margin:0 0 6px 0;font-size:13px;font-weight:700;color:#1d4ed8;text-transform:uppercase;letter-spacing:0.05em;">Agent's Reply</p>
        <p style="margin:0;font-size:14px;color:#1e3a5f;line-height:1.7;">${newMessage.message}</p>
      </div>
      <div style="text-align:center;margin:30px 0;">
        <a href="${portalUrl}" style="background:#4f46e5;color:white;padding:12px 28px;text-decoration:none;border-radius:8px;font-weight:bold;display:inline-block;">
          View Full Conversation
        </a>
      </div>
    `;

    const html = this.getEmailLayout(content, platformName, 'Agent Reply', logo, '#4f46e5');
    return this.sendEmail(crequest.counsellorEmail, subject, html);
  }

  /**
   * Notify agent when request status changes
   */
  async sendRequestStatusChanged(crequest, updaterUser) {
    const { platformName, logo } = await this.getPlatformSettings();
    const statusLabel = crequest.status.replace(/_/g, ' ').replace(/\\b\\w/g, c => c.toUpperCase());
    const subject = `[${crequest.referenceNumber}] Request Status Updated to ${statusLabel} – ${platformName}`;
    const portalUrl = `${process.env.FRONTEND_URL}/agent/requests/${crequest._id}`;

    const content = `
      <div style="font-family: 'Inter', system-ui, -apple-system, sans-serif;">
        <p style="font-size:16px; color:#1f2937;">Dear <strong>${crequest.agentName}</strong>,</p>
        <p style="font-size:15px; color:#4b5563; line-height:1.6;">
          Your request <strong style="color:#111827;">${crequest.subject}</strong> on <strong>${platformName}</strong> has been updated.
        </p>
        
        <!-- Timeline Block -->
        <table align="center" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin: 32px 0;">
          <tr>
            <td align="center">
              <div style="background-color: #f8fafc; border: 1px solid #e2e8f0; border-radius: 9999px; padding: 12px 32px; display: inline-block; box-shadow: 0 1px 2px 0 rgba(0, 0, 0, 0.05);">
                <table cellpadding="0" cellspacing="0" border="0">
                  <tr>
                    <td style="padding-right: 12px;">
                      <div style="width: 10px; height: 10px; border-radius: 50%; background-color: #6366f1; border: 3px solid #e0e7ff;"></div>
                    </td>
                    <td style="font-size: 14px; font-weight: 700; color: #475569; letter-spacing: 0.02em;">
                      Stage updated to <span style="color: #1e293b; text-transform: capitalize;">${statusLabel}</span>
                    </td>
                  </tr>
                </table>
              </div>
            </td>
          </tr>
        </table>
        
        <div style="background:#ffffff; border:1px solid #e5e7eb; border-radius:16px; padding:24px; margin:24px 0; box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.02);">
          <table width="100%" cellpadding="0" cellspacing="0" border="0">
            <tr>
              <td style="padding-bottom: 12px; border-bottom: 1px solid #f1f5f9;">
                <p style="margin:0; font-size:12px; font-weight:700; color:#94a3b8; text-transform:uppercase; letter-spacing:0.05em;">Reference No.</p>
                <p style="margin:4px 0 0 0; font-size:15px; font-weight:600; color:#4f46e5; font-family: monospace;">${crequest.referenceNumber}</p>
              </td>
            </tr>
            <tr>
              <td style="padding-top: 12px;">
                <p style="margin:0; font-size:12px; font-weight:700; color:#94a3b8; text-transform:uppercase; letter-spacing:0.05em;">Updated By</p>
                <p style="margin:4px 0 0 0; font-size:15px; font-weight:600; color:#334155;">${crequest.counsellorName}</p>
              </td>
            </tr>
          </table>
        </div>
        
        <div style="text-align:center; margin: 40px 0 10px 0;">
          <a href="${portalUrl}" style="background: linear-gradient(135deg, #6366f1 0%, #4f46e5 100%); color: white; padding: 14px 32px; text-decoration: none; border-radius: 9999px; font-weight: 800; font-size: 15px; display: inline-block; box-shadow: 0 4px 6px -1px rgba(79, 70, 229, 0.3); letter-spacing: 0.02em;">
            VIEW FULL CONVERSATION →
          </a>
        </div>
      </div>
    `;

    const html = this.getEmailLayout(content, platformName, `Request ${statusLabel}`, logo, '#4f46e5');
    return this.sendEmail(crequest.agentEmail, subject, html);
  }

  /**
   * Notify admins/counsellors when an agent uploads payment receipt for an application
   */
  async sendPaymentReceiptUploadedEmail({
    to,
    recipientName,
    applicationNo,
    studentName,
    programName,
    universityName,
    uploaderName,
    uploaderRole,
    paymentDate,
    proofCount,
    attachments = []
  }) {
    const { platformName, logo } = await this.getPlatformSettings();
    const subject = `Payment Receipt Uploaded - ${applicationNo} | ${platformName}`;

    const formattedDate = paymentDate
      ? new Date(paymentDate).toLocaleDateString('en-GB', {
        day: '2-digit',
        month: 'short',
        year: 'numeric'
      })
      : new Date().toLocaleDateString('en-GB', {
        day: '2-digit',
        month: 'short',
        year: 'numeric'
      });

    const content = `
      <p>Dear ${recipientName || 'Team'},</p>
      <p>An agent has uploaded payment receipt for a student application.</p>

      <div style="background:#f8fafc;border:1px solid #e5e7eb;border-radius:12px;padding:20px;margin:20px 0;">
        <p style="margin:6px 0;"><strong>Application No:</strong> ${applicationNo}</p>
        <p style="margin:6px 0;"><strong>Student:</strong> ${studentName}</p>
        <p style="margin:6px 0;"><strong>Program:</strong> ${programName}</p>
        <p style="margin:6px 0;"><strong>University:</strong> ${universityName}</p>
        <p style="margin:6px 0;"><strong>Uploaded By:</strong> ${uploaderName} (${uploaderRole})</p>
        <p style="margin:6px 0;"><strong>Invoice Date:</strong> ${formattedDate}</p>
        <p style="margin:6px 0;"><strong>Files Uploaded:</strong> ${proofCount || 0}</p>
      </div>

      <p>Please review this application in the dashboard notifications and applications module.</p>
    `;

    const html = this.getEmailLayout(content, platformName, 'Payment Receipt Uploaded', logo);
    return this.sendEmail(to, subject, html, attachments);
  }

  /**
   * Send notification to agent when a new team member registers via referral link
   */
  async sendTeamMemberRegistrationNotification(agent, member) {
    const { platformName, logo } = await this.getPlatformSettings();
    const agentName = `${agent.firstName || ''} ${agent.lastName || ''}`.trim() || 'Partner';
    const memberName = `${member.firstName || ''} ${member.lastName || ''}`.trim() || 'New Member';
    const subject = `New Team Member Registered - ${memberName} | ${platformName}`;

    const content = `
      <p>Dear <strong>${agentName}</strong>,</p>
      <p>A new team member has successfully registered using your referral link on <strong>${platformName}</strong>.</p>
      
      <div style="background-color: #f9fafb; padding: 24px; border-radius: 12px; margin: 24px 0; border: 1px solid #e5e7eb;">
        <h3 style="margin: 0 0 16px 0; color: #111827; font-size: 16px;">Registered Team Member Details:</h3>
        <table width="100%" cellpadding="0" cellspacing="0" border="0">
          <tr>
            <td style="padding: 4px 0; color: #6b7280; width: 100px;"><strong>Name:</strong></td>
            <td style="padding: 4px 0; color: #111827;">${memberName}</td>
          </tr>
          <tr>
            <td style="padding: 4px 0; color: #6b7280;"><strong>Email:</strong></td>
            <td style="padding: 4px 0; color: #111827;">${member.email}</td>
          </tr>
          <tr>
            <td style="padding: 4px 0; color: #6b7280;"><strong>Time:</strong></td>
            <td style="padding: 4px 0; color: #111827;">${new Date().toLocaleString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })}</td>
          </tr>
        </table>
      </div>
      
      <p>The new member has been added to your team as an Agent Staff and is now active in the system.</p>
    `;

    const html = this.getEmailLayout(content, platformName, 'New Team Registration', logo);
    return this.sendEmail(agent.email, subject, html);
  }

  /**
   * Send notification to Admins when a new Agent Staff registers or accepts invitation
   */
  async sendAgentStaffRegistrationNotificationToAdmin(staff, agent) {
    try {
      const { platformName, logo } = await this.getPlatformSettings();
      const User = require('../models/User');
      
      const authorizedUsers = await User.find({ 
        role: { $in: ['ADMIN', 'SUPER_ADMIN'] },
        status: 'active',
        isDeleted: { $ne: true }
      }).select('email name role').lean();

      if (authorizedUsers.length === 0) {
        logger.warn('No active Admin/SuperAdmin found for agent staff registration notification');
        return;
      }

      const staffName = `${staff.firstName || ''} ${staff.lastName || ''}`.trim() || 'New Staff';
      const agentName = agent ? (`${agent.firstName || ''} ${agent.lastName || ''}`.trim() || 'N/A') : 'N/A';
      const companyName = agent ? (agent.companyName || 'N/A') : 'N/A';
      
      const subject = `New Agent Staff Registered - ${staffName} | ${platformName}`;

      for (const adminUser of authorizedUsers) {
        if (!adminUser.email) continue;
        
        const roleName = adminUser.role === 'SUPER_ADMIN' ? 'Super Admin' : 'Admin';
        
        const content = `
          <p>Hello <strong>${roleName}</strong>,</p>
          <p>A new staff member has successfully registered for an agency on <strong>${platformName}</strong>.</p>
          
          <div style="background-color: #f9fafb; padding: 24px; border-radius: 12px; margin: 24px 0; border: 1px solid #e5e7eb;">
            <h3 style="margin: 0 0 16px 0; color: #4f46e5; font-size: 16px; border-bottom: 2px solid #eef2ff; padding-bottom: 8px;">New Staff Details:</h3>
            <table width="100%" cellpadding="0" cellspacing="0" border="0">
              <tr>
                <td style="padding: 6px 0; color: #6b7280; width: 140px;"><strong>Name:</strong></td>
                <td style="padding: 6px 0; color: #111827;">${staffName}</td>
              </tr>
              <tr>
                <td style="padding: 6px 0; color: #6b7280;"><strong>Email:</strong></td>
                <td style="padding: 6px 0; color: #111827;">${staff.email}</td>
              </tr>
              <tr>
                <td style="padding: 6px 0; color: #6b7280;"><strong>Staff ID:</strong></td>
                <td style="padding: 6px 0; color: #111827;">${staff.uniqueId || 'N/A'}</td>
              </tr>
            </table>

            <h3 style="margin: 24px 0 16px 0; color: #4f46e5; font-size: 16px; border-bottom: 2px solid #eef2ff; padding-bottom: 8px;">Parent Agent/Agency Details:</h3>
            <table width="100%" cellpadding="0" cellspacing="0" border="0">
              <tr>
                <td style="padding: 6px 0; color: #6b7280; width: 140px;"><strong>Agent Name:</strong></td>
                <td style="padding: 6px 0; color: #111827;">${agentName}</td>
              </tr>
              <tr>
                <td style="padding: 6px 0; color: #6b7280;"><strong>Company Name:</strong></td>
                <td style="padding: 6px 0; color: #111827;">${companyName}</td>
              </tr>
              <tr>
                <td style="padding: 6px 0; color: #6b7280;"><strong>Agent ID:</strong></td>
                <td style="padding: 6px 0; color: #111827;">${agent?.uniqueId || 'N/A'}</td>
              </tr>
              <tr>
                <td style="padding: 6px 0; color: #6b7280;"><strong>Agent Phone:</strong></td>
                <td style="padding: 6px 0; color: #111827;">${agent?.phone || 'N/A'}</td>
              </tr>
              <tr>
                <td style="padding: 6px 0; color: #6b7280;"><strong>Agent Email:</strong></td>
                <td style="padding: 6px 0; color: #111827;">${agent?.email || 'N/A'}</td>
              </tr>
            </table>
          </div>
          
          <p>The new staff member is now active and can manage students on behalf of their agency. Please log in to the admin panel for more details.</p>
        `;

        const html = this.getEmailLayout(content, platformName, 'New Agent Staff Registered', logo);
        
        this.sendEmail(adminUser.email, subject, html).catch(err => 
          logger.error(`Failed to send agent staff registration notification to admin ${adminUser.email}`, { error: err.message })
        );
      }
    } catch (error) {
      logger.error('Error in sendAgentStaffRegistrationNotificationToAdmin', { error: error.message });
    }
  }

  /**
   * Send notification to Admin (and Agent if referred by staff) when a new student registers
   */
  async sendStudentRegistrationNotification(student, referrer = null, parentAgent = null) {
    try {
      const { platformName, logo } = await this.getPlatformSettings();
      const studentName = `${student.firstName || ''} ${student.lastName || ''}`.trim() || 'New Student';
      
      // Determine base recipients (Active Admins & Super Admins)
      const adminEmails = new Set();
      const User = require('../models/User');
      
      const authorizedUsers = await User.find({ 
        role: { $in: ['ADMIN', 'SUPER_ADMIN'] },
        status: 'active',
        isDeleted: { $ne: true }
      }).select('email').lean();
      
      authorizedUsers.forEach(u => {
        if (u.email) adminEmails.add(u.email);
      });

      // Simple safeguard: If no admins found, log warning
      if (adminEmails.size === 0) {
        logger.warn('No active Admin/SuperAdmin found for student registration notification');
      }

      const referrerName = referrer ? (referrer.fullName || `${referrer.firstName || ''} ${referrer.lastName || ''}`.trim() || referrer.name || 'Referrer') : 'Direct/Unknown';
      const referrerDetails = referrer ? `${referrerName} (${referrer.uniqueId || 'N/A'})` : 'N/A';
      const subject = `New Student Registration - ${studentName} | ${platformName}`;

      // 1. Send to Admins individualized by role
      for (const adminUser of authorizedUsers) {
        if (!adminUser.email) continue;
        
        const roleName = adminUser.role === 'SUPER_ADMIN' ? 'Super Admin' : 'Admin';
        
        const adminContent = `
          <p>Hello <strong>${roleName}</strong>,</p>
          <p>A new student has successfully registered on <strong>${platformName}</strong>.</p>
          
          <div style="background-color: #f9fafb; padding: 24px; border-radius: 12px; margin: 24px 0; border: 1px solid #e5e7eb;">
            <h3 style="margin: 0 0 16px 0; color: #111827; font-size: 16px;">Student Registration Details:</h3>
            <table width="100%" cellpadding="0" cellspacing="0" border="0">
              <tr>
                <td style="padding: 4px 0; color: #6b7280; width: 120px;"><strong>Name:</strong></td>
                <td style="padding: 4px 0; color: #111827;">${studentName}</td>
              </tr>
              <tr>
                <td style="padding: 4px 0; color: #6b7280;"><strong>Email:</strong></td>
                <td style="padding: 4px 0; color: #111827;">${student.email}</td>
              </tr>
              <tr>
                <td style="padding: 4px 0; color: #6b7280;"><strong>Referrer:</strong></td>
                <td style="padding: 4px 0; color: #111827;">${referrerDetails}</td>
              </tr>
              <tr>
                <td style="padding: 4px 0; color: #6b7280;"><strong>Registered At:</strong></td>
                <td style="padding: 4px 0; color: #111827;">${new Date().toLocaleString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })}</td>
              </tr>
            </table>
          </div>
          
          <p>Please log in to the admin panel to view the complete profile and applications for this student.</p>
        `;

        const adminHtml = this.getEmailLayout(adminContent, platformName, 'New Student Registered', logo);
        
        this.sendEmail(adminUser.email, subject, adminHtml).catch(err => 
          logger.error(`Failed to send student registration notification to ${adminUser.email}`, { error: err.message })
        );
      }

      // 2. If referred by Agent Staff, also send to Parent Agent
      if (parentAgent && parentAgent.email) {
        // Customize content slightly for Agent
        const agentContent = `
          <p>Dear <strong>${parentAgent.firstName || 'Partner'}</strong>,</p>
          <p>A new student has registered using a referral link from your team on <strong>${platformName}</strong>.</p>
          
          <div style="background-color: #f9fafb; padding: 24px; border-radius: 12px; margin: 24px 0; border: 1px solid #e5e7eb;">
            <h3 style="margin: 0 0 16px 0; color: #111827; font-size: 16px;">Student Details:</h3>
            <table width="100%" cellpadding="0" cellspacing="0" border="0">
              <tr>
                <td style="padding: 4px 0; color: #6b7280; width: 120px;"><strong>Name:</strong></td>
                <td style="padding: 4px 0; color: #111827;">${studentName}</td>
              </tr>
              <tr>
                <td style="padding: 4px 0; color: #6b7280;"><strong>Email:</strong></td>
                <td style="padding: 4px 0; color: #111827;">${student.email}</td>
              </tr>
              <tr>
                <td style="padding: 4px 0; color: #6b7280;"><strong>Referred By:</strong></td>
                <td style="padding: 4px 0; color: #111827;">${referrerName} (Your Team)</td>
              </tr>
            </table>
          </div>
          
          <p>The student is now visible in your dashboard under the "Students" section.</p>
        `;
        const agentHtml = this.getEmailLayout(agentContent, platformName, 'New Student Registration Notification', logo);
        this.sendEmail(parentAgent.email, subject, agentHtml).catch(err => 
          logger.error('Failed to send student registration notification to agent', { error: err.message })
        );
      }

      return { success: true };
    } catch (error) {
      logger.error('Error in sendStudentRegistrationNotification', { error: error.message });
      throw error;
    }
  }
}

module.exports = new EmailService();
