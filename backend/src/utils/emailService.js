const nodemailer = require('nodemailer');
const { Setting } = require('../models');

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
 * Send OTP email to user
 * @param {string} email - Recipient email
 * @param {string} otp - 6-digit OTP code
 * @param {number} expiryMinutes - OTP expiry time in minutes
 */
const sendOTPEmail = async (email, otp, expiryMinutes = 5) => {
  try {
    const platformSetting = await Setting.findOne({ key: 'platform_name' });
    const platformName = platformSetting?.value || 'Britannica';

    const mailOptions = {
      from: `"${process.env.EMAIL_FROM_NAME || platformName}" <${process.env.EMAIL_FROM}>`,
      to: email,
      subject: 'Verify Your Email - Student Registration',
      html: `
        <!DOCTYPE html>
        <html>
        <head>
          <style>
            body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; }
            .container { max-width: 600px; margin: 0 auto; padding: 20px; }
            .header { background: linear-gradient(135deg, #667eea 0%, #764ba2 100%); color: white; padding: 30px; text-align: center; border-radius: 10px 10px 0 0; }
            .content { background: #f9f9f9; padding: 30px; border-radius: 0 0 10px 10px; }
            .otp-box { background: white; border: 2px dashed #667eea; border-radius: 8px; padding: 20px; text-align: center; margin: 20px 0; }
            .otp-code { font-size: 32px; font-weight: bold; letter-spacing: 8px; color: #667eea; }
            .footer { text-align: center; margin-top: 20px; font-size: 12px; color: #666; }
            .warning { background: #fff3cd; border-left: 4px solid #ffc107; padding: 10px; margin: 15px 0; }
          </style>
        </head>
        <body>
          <div class="container">
            <div class="header">
              <h1>Email Verification</h1>
              <p>Complete your student registration</p>
            </div>
            <div class="content">
              <p>Hello,</p>
              <p>Thank you for starting your registration with ${platformName}. To verify your email address, please use the OTP code below:</p>
              
              <div class="otp-box">
                <div class="otp-code">${otp}</div>
              </div>
              
              <div class="warning">
                <strong>⏰ Important:</strong> This code will expire in <strong>${expiryMinutes} minutes</strong>.
              </div>
              
              <p><strong>Security Tips:</strong></p>
              <ul>
                <li>Never share this code with anyone</li>
                <li>We will never ask for your OTP via phone or email</li>
                <li>If you didn't request this code, please ignore this email</li>
              </ul>
              
              <p>If you have any questions, please contact our support team.</p>
              
              <p>Best regards,<br><strong>${platformName} Team</strong></p>
            </div>
            <div class="footer">
              <p>This is an automated email. Please do not reply to this message.</p>
              <p>&copy; ${new Date().getFullYear()} ${platformName}. All rights reserved.</p>
            </div>
          </div>
        </body>
        </html>
      `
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
    const platformSetting = await Setting.findOne({ key: 'platform_name' });
    const platformName = platformSetting?.value || 'Britannica';

    const mailOptions = {
      from: `"${process.env.EMAIL_FROM_NAME || platformName}" <${process.env.EMAIL_FROM}>`,
      to: student.email,
      subject: `Welcome to ${platformName} - Registration Complete`,
      html: `
        <!DOCTYPE html>
        <html>
        <head>
          <style>
            body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; }
            .container { max-width: 600px; margin: 0 auto; padding: 20px; }
            .header { background: linear-gradient(135deg, #667eea 0%, #764ba2 100%); color: white; padding: 30px; text-align: center; border-radius: 10px 10px 0 0; }
            .content { background: #f9f9f9; padding: 30px; border-radius: 0 0 10px 10px; }
            .success-icon { font-size: 48px; }
            .next-steps { background: white; padding: 20px; border-radius: 8px; margin: 20px 0; }
            .footer { text-align: center; margin-top: 20px; font-size: 12px; color: #666; }
          </style>
        </head>
        <body>
          <div class="container">
            <div class="header">
              <div class="success-icon">🎉</div>
              <h1>Welcome to ${platformName}!</h1>
            </div>
            <div class="content">
              <p>Dear ${student.firstName} ${student.lastName},</p>
              <p>Congratulations! Your registration has been successfully completed.</p>
              
              <div class="next-steps">
                <h3>Next Steps:</h3>
                <ol>
                  <li>Our team will review your application</li>
                  <li>You'll receive updates via email at <strong>${student.email}</strong></li>
                  <li>Our counselor will contact you within 24-48 hours</li>
                </ol>
              </div>
              
              <p>Thank you for choosing ${platformName} for your educational journey.</p>
              
              <p>Best regards,<br><strong>${platformName} Team</strong></p>
            </div>
            <div class="footer">
              <p>&copy; ${new Date().getFullYear()} ${platformName}. All rights reserved.</p>
            </div>
          </div>
        </body>
        </html>
      `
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
    const platformSetting = await Setting.findOne({ key: 'platform_name' });
    const platformName = platformSetting?.value || 'Britannica';

    const mailOptions = {
      from: `"${process.env.EMAIL_FROM_NAME || platformName}" <${process.env.EMAIL_FROM}>`,
      to: email,
      subject: `You have been invited by ${agentName}`,
      html: `
        <!DOCTYPE html>
        <html>
        <head>
          <style>
            body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; }
            .container { max-width: 600px; margin: 0 auto; padding: 20px; }
            .header { background: linear-gradient(135deg, #10b981 0%, #047857 100%); color: white; padding: 30px; text-align: center; border-radius: 10px 10px 0 0; }
            .content { background: #f9f9f9; padding: 30px; border-radius: 0 0 10px 10px; }
            .btn { display: inline-block; padding: 12px 24px; background-color: #10b981; color: white !important; text-decoration: none; border-radius: 6px; font-weight: bold; margin: 20px 0; }
            .footer { text-align: center; margin-top: 20px; font-size: 12px; color: #666; }
          </style>
        </head>
        <body>
          <div class="container">
            <div class="header">
              <h1>Agent Staff Invitation</h1>
            </div>
            <div class="content">
              <p>Hello,</p>
              <p>You have been invited by <strong>${agentName}</strong> to join their team on ${platformName} as Agent Agent Staff.</p>
              
              <div style="text-align: center;">
                <a href="${inviteLink}" class="btn">Accept Invitation</a>
              </div>
              
              <p>If the button doesn't work, copy and paste this link into your browser:</p>
              <p style="word-break: break-all; font-size: 14px; color: #666;">${inviteLink}</p>
              
              <p><strong>Security Note:</strong> This invitation link will expire in 48 hours. If you weren't expecting this invitation, you can safely ignore this email.</p>
              
              <p>Best regards,<br><strong>${platformName} Team</strong></p>
            </div>
            <div class="footer">
              <p>&copy; ${new Date().getFullYear()} ${platformName}. All rights reserved.</p>
            </div>
          </div>
        </body>
        </html>
      `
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
    const platformSetting = await Setting.findOne({ key: 'platform_name' });
    const platformName = platformSetting?.value || 'Britannica';

    const mailOptions = {
      from: `"${process.env.EMAIL_FROM_NAME || platformName}" <${process.env.EMAIL_FROM}>`,
      to: email,
      subject: `Welcome to ${platformName} - Agent Staff Account Activated`,
      html: `
        <!DOCTYPE html>
        <html>
        <head>
          <style>
            body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; }
            .container { max-width: 600px; margin: 0 auto; padding: 20px; }
            .header { background: linear-gradient(135deg, #10b981 0%, #047857 100%); color: white; padding: 30px; text-align: center; border-radius: 10px 10px 0 0; }
            .content { background: #f9f9f9; padding: 30px; border-radius: 0 0 10px 10px; }
            .btn { display: inline-block; padding: 12px 24px; background-color: #10b981; color: white !important; text-decoration: none; border-radius: 6px; font-weight: bold; margin: 20px 0; }
            .footer { text-align: center; margin-top: 20px; font-size: 12px; color: #666; }
          </style>
        </head>
        <body>
          <div class="container">
            <div class="header">
              <h1>Welcome Aboard!</h1>
            </div>
            <div class="content">
              <p>Hello,</p>
              <p>Your staff account has been successfully set up and activated.</p>
              
              <p>You can now log in to the portal using your email address and the password you just created.</p>
              
              <div style="text-align: center;">
                <a href="${loginUrl}" class="btn">Login to Portal</a>
              </div>
              
              <p>Best regards,<br><strong>${platformName} Team</strong></p>
            </div>
            <div class="footer">
              <p>&copy; ${new Date().getFullYear()} ${platformName}. All rights reserved.</p>
            </div>
          </div>
        </body>
        </html>
      `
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
