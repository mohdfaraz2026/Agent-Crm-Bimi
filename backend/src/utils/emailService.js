const nodemailer = require('nodemailer');
const { Setting } = require('../models');
const { getFrontendUrl, getAssetBaseUrl } = require('../config/envConfig');

/**
 * Email Service for sending OTP and other emails
 * Uses SMTP configuration from environment variables
 */

// Create transporter using existing SMTP config
const transporter = nodemailer.createTransport({
  host: process.env.SMTP_HOST,
  port: parseInt(process.env.SMTP_PORT),
  secure: parseInt(process.env.SMTP_PORT) === 465, // true for 465, false for other ports
  auth: {
    user: process.env.SMTP_USER,
    pass: process.env.SMTP_PASSWORD
  }
});

// Verify transporter configuration
transporter.verify((error, success) => {
  if (error) {
    console.error('Email service configuration error:', error);
  } else {
    console.log('✓ Email service ready');
  }
});

/**
 * Fetch platform settings
 */
const getPlatformSettings = async () => {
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
    console.error('Error fetching platform settings:', error);
    return { platformName: 'University CRM', logo: null };
  }
};

/**
 * Wrap content in a common HTML layout
 */
const getEmailLayout = (content, platformName, title, logo = null, headerColor = '#4F46E5') => {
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
};

/**
 * Send OTP email to user
 * @param {string} email - Recipient email
 * @param {string} otp - 6-digit OTP code
 * @param {number} expiryMinutes - OTP expiry time in minutes
 */
const sendOTPEmail = async (email, otp, expiryMinutes = 5) => {
  try {
    const { platformName, logo } = await getPlatformSettings();
    const subject = 'Verify Your Email - Student Registration';

    const content = `
      <p>Hello,</p>
      <p>Thank you for starting your registration with <strong>${platformName}</strong>. To verify your email address, please use the OTP code below:</p>
      <div style="background-color: #f3f4f6; padding: 30px; text-align: center; margin: 30px 0; border-radius: 12px; border: 2px dashed #4f46e5;">
        <h1 style="margin: 0; font-size: 42px; letter-spacing: 12px; color: #4f46e5;">${otp}</h1>
      </div>
      <div style="background-color: #fffbeb; border: 1px solid #fde68a; padding: 15px; border-radius: 8px; margin: 20px 0;">
        <p style="margin: 0; font-size: 13px; color: #92400e;"><strong>⏰ Important:</strong> This code will expire in <strong>${expiryMinutes} minutes</strong>.</p>
      </div>
      <p><strong>Security Tips:</strong></p>
      <ul style="color: #6b7280; font-size: 14px;">
        <li>Never share this code with anyone</li>
        <li>We will never ask for your OTP via phone or email</li>
      </ul>
    `;

    const html = getEmailLayout(content, platformName, 'Email Verification', logo);

    const mailOptions = {
      from: `"${process.env.EMAIL_FROM_NAME || platformName}" <${process.env.EMAIL_FROM}>`,
      to: email,
      subject,
      html
    };

    const info = await transporter.sendMail(mailOptions);
    console.log('OTP email sent:', info.messageId);
    return { success: true, messageId: info.messageId };
  } catch (error) {
    console.error('Error sending OTP email:', error);
    throw error;
  }
};

/**
 * Send welcome email after successful registration
 * @param {Object} student - Student object
 */
const sendWelcomeEmail = async (student) => {
  try {
    const { platformName, logo } = await getPlatformSettings();
    const subject = `Welcome to ${platformName} - Registration Complete`;

    const content = `
      <p>Dear ${student.firstName} ${student.lastName},</p>
      <p>Congratulations! Your registration has been successfully completed. Your journey with <strong>${platformName}</strong> begins here.</p>
      
      <div style="background-color: #f0fdf4; padding: 20px; border-radius: 12px; margin: 20px 0; border: 1px solid #dcfce7;">
        <h3 style="color: #166534; margin-top: 0;">Next Steps:</h3>
        <ol style="color: #166534; margin-bottom: 0;">
          <li>Our team will review your application details.</li>
          <li>You'll receive status updates via email at <strong>${student.email}</strong>.</li>
          <li>Our counselor will contact you within 24-48 hours.</li>
        </ol>
      </div>
      
      <p>Thank you for choosing us for your educational journey.</p>
    `;

    const html = getEmailLayout(content, platformName, 'Registration Successful!', logo);

    const mailOptions = {
      from: `"${process.env.EMAIL_FROM_NAME || platformName}" <${process.env.EMAIL_FROM}>`,
      to: student.email,
      subject,
      html
    };

    const info = await transporter.sendMail(mailOptions);
    console.log('Welcome email sent:', info.messageId);
    return { success: true, messageId: info.messageId };
  } catch (error) {
    console.error('Error sending welcome email:', error);
    throw error;
  }
};

/**
 * Send staff invitation email
 * @param {string} email - Recipient staff email
 * @param {string} agentName - Name of the agent who invited
 * @param {string} inviteLink - Secure link for accepting
 */
const sendAgentStaffInvitationEmail = async (email, agentName, inviteLink) => {
  try {
    const { platformName, logo } = await getPlatformSettings();
    const subject = `You have been invited by ${agentName}`;

    const content = `
      <p>Hello,</p>
      <p>You have been invited by <strong>${agentName}</strong> to join their team on <strong>${platformName}</strong> as Agent Staff.</p>
      <div style="text-align: center; margin: 35px 0;">
        <a href="${inviteLink}" 
           style="background-color: #10b981; color: white; padding: 14px 28px; text-decoration: none; border-radius: 8px; font-weight: bold; display: inline-block; box-shadow: 0 4px 6px -1px rgba(16, 185, 129, 0.2);">
          Accept Invitation
        </a>
      </div>
      <p><strong>Security Note:</strong> This invitation link will expire in 48 hours. If you weren't expecting this invitation, you can safely ignore this email.</p>
    `;

    const html = getEmailLayout(content, platformName, 'Agent Staff Invitation', logo);
    
    const mailOptions = {
      from: `"${process.env.EMAIL_FROM_NAME || platformName}" <${process.env.EMAIL_FROM}>`,
      to: email,
      subject,
      html
    };

    const info = await transporter.sendMail(mailOptions);
    console.log('Agent Staff invitation email sent:', info.messageId);
    return { success: true, messageId: info.messageId };
  } catch (error) {
    console.error('Error sending staff invitation email:', error);
    throw error;
  }
};

/**
 * Send welcome email to staff after accepting invitation
 * @param {string} email - AgentStaff email
 * @param {string} loginUrl - URL to login page
 */
const sendAgentStaffWelcomeEmail = async (email, loginUrl) => {
  try {
    const { platformName, logo } = await getPlatformSettings();
    const subject = `Welcome to ${platformName} - Agent Staff Account Activated`;

    const content = `
      <p>Hello,</p>
      <p>Your staff account has been successfully <strong>set up and activated</strong>.</p>
      <p>You can now log in to the portal using your email address and the password you just created.</p>
      <div style="text-align: center; margin: 35px 0;">
        <a href="${loginUrl}" 
           style="background-color: #10b981; color: white; padding: 14px 28px; text-decoration: none; border-radius: 8px; font-weight: bold; display: inline-block; box-shadow: 0 4px 6px -1px rgba(16, 185, 129, 0.2);">
          Login to Portal
        </a>
      </div>
    `;

    const html = getEmailLayout(content, platformName, 'Welcome Aboard!', logo);

    const mailOptions = {
      from: `"${process.env.EMAIL_FROM_NAME || platformName}" <${process.env.EMAIL_FROM}>`,
      to: email,
      subject,
      html
    };

    const info = await transporter.sendMail(mailOptions);
    console.log('Agent Staff welcome email sent:', info.messageId);
    return { success: true, messageId: info.messageId };
  } catch (error) {
    console.error('Error sending staff welcome email:', error);
    throw error;
  }
};

/**
 * Validate email address format
 * @param {string} email
 * @returns {boolean}
 */
const isValidEmailFormat = (email) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);

/**
 * Send a custom email with optional attachments
 * @param {string} to - Recipient email
 * @param {string} subject - Email subject
 * @param {string} body - Email HTML body
 * @param {Array} attachments - Nodemailer attachments array
 * @returns {{ success: boolean, messageId?: string, reason?: string, accepted?: string[], rejected?: string[] }}
 */
const sendCustomEmail = async (to, subject, body, attachments = []) => {
  const timestamp = new Date().toISOString();
  console.log(`[${timestamp}] EmailService Attempt: To=${to}, Subject="${subject}", Attachments=${attachments.length}`);

  // 1. Validate email format before attempting SMTP
  if (!isValidEmailFormat(to)) {
    console.warn(`[${timestamp}] EmailService INVALID FORMAT: "${to}" — skipping send.`);
    return {
      success: false,
      status: 'FAILED',
      reason: 'Invalid email format',
      email: to,
      timestamp,
    };
  }

  try {
    const platformSetting = await Setting.findOne({ key: 'platform_name' });
    const platformName = platformSetting?.value || 'Britannica';

    const mailOptions = {
      from: `"${process.env.EMAIL_FROM_NAME || platformName}" <${process.env.EMAIL_FROM}>`,
      to,
      subject,
      html: body,
      attachments
    };

    const info = await transporter.sendMail(mailOptions);

    // 2. Check if SMTP server explicitly rejected the recipient
    if (info.rejected && info.rejected.length > 0) {
      const rejectedList = info.rejected.join(', ');
      console.error(`[${timestamp}] EmailService REJECTED by SMTP server: ${rejectedList} | MessageId: ${info.messageId}`);
      return {
        success: false,
        status: 'FAILED',
        reason: `Email rejected by SMTP server for: ${rejectedList}`,
        rejected: info.rejected,
        accepted: info.accepted || [],
        messageId: info.messageId,
        timestamp,
      };
    }

    // 3. Ensure at least one recipient was accepted
    if (!info.accepted || info.accepted.length === 0) {
      console.error(`[${timestamp}] EmailService NOT ACCEPTED: No recipients accepted by SMTP for ${to} | MessageId: ${info.messageId}`);
      return {
        success: false,
        status: 'FAILED',
        reason: 'Email not accepted by SMTP server (no accepted recipients)',
        accepted: [],
        messageId: info.messageId,
        timestamp,
      };
    }

    console.log(`[${timestamp}] EmailService SUCCESS: To=${to} | MessageId: ${info.messageId} | Accepted: ${info.accepted.join(', ')}`);
    return {
      success: true,
      status: 'SUCCESS',
      messageId: info.messageId,
      accepted: info.accepted,
      timestamp,
    };
  } catch (error) {
    console.error(`[${timestamp}] EmailService ERROR for ${to}: ${error.message}`);
    throw error;
  }
};

module.exports = {
  sendOTPEmail,
  sendWelcomeEmail,
  sendAgentStaffInvitationEmail,
  sendAgentStaffWelcomeEmail,
  sendCustomEmail
};
