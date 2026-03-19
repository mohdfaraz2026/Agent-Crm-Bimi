const { AuthorizationLetter, Agent, DocumentTemplate } = require('../models');
const pdfService = require('../services/pdfService');
const emailService = require('../services/emailService');
const path = require('path');
const fs = require('fs');
const moment = require('moment');

/**
 * Controller for handling Authorization Letter Issuance
 */
class AuthorizationLetterController {
    /**
     * Issue a new authorization letter to an agent
     */
    async issueDocument(req, res) {
        try {
            const { agentId, templateId, date, issueDocument, sendInMail } = req.body;

            if (!agentId || !templateId || !date) {
                return res.status(400).json({ success: false, message: 'Missing required fields' });
            }

            // 1. Fetch Agent and Template
            const agent = await Agent.findById(agentId);
            if (!agent) {
                return res.status(404).json({ success: false, message: 'Agent not found' });
            }

            const template = await DocumentTemplate.findById(templateId);
            if (!template) {
                return res.status(404).json({ success: false, message: 'Template not found' });
            }

            // 2. Prepare Variables & Styles
            const formattedDate = moment(date).format('DD/MM/YYYY');
            
            // Render-time fallbacks matching AuthorizationLetterPreview.jsx / AuthorizationLetterTemplate.jsx
            const L = {
                padding: {
                    top:    template.layout?.padding?.top    ?? 50,
                    right:  template.layout?.padding?.right  ?? 55,
                    bottom: template.layout?.padding?.bottom ?? 50,
                    left:   template.layout?.padding?.left   ?? 55,
                },
                logo: {
                    width:        template.layout?.logo?.width        ?? 65,
                    height:       template.layout?.logo?.height       ?? 65,
                    marginTop:    template.layout?.logo?.marginTop    ?? 0,
                    marginBottom: template.layout?.logo?.marginBottom ?? 0,
                    left:         template.layout?.logo?.left         ?? 0,
                    right:        template.layout?.logo?.right        ?? 0,
                },
                stamp: {
                    width:        template.layout?.stamp?.width        ?? 80,
                    height:       template.layout?.stamp?.height       ?? 80,
                    marginTop:    template.layout?.stamp?.marginTop    ?? 0,
                    marginBottom: template.layout?.stamp?.marginBottom ?? 0,
                    left:         template.layout?.stamp?.left         ?? 0,
                    right:        template.layout?.stamp?.right        ?? 0,
                },
                signature: {
                    width:        template.layout?.signature?.width        ?? 110,
                    height:       template.layout?.signature?.height       ?? 40,
                    marginTop:    template.layout?.signature?.marginTop    ?? 0,
                    marginBottom: template.layout?.signature?.marginBottom ?? 0,
                    left:         template.layout?.signature?.left         ?? 0,
                    right:        template.layout?.signature?.right        ?? 0,
                },
                headerLeft: {
                    width:        template.layout?.headerLeft?.width        ?? 160,
                    height:       template.layout?.headerLeft?.height       ?? 0,
                    marginTop:    template.layout?.headerLeft?.marginTop    ?? 0,
                    marginBottom: template.layout?.headerLeft?.marginBottom ?? 0,
                    left:         template.layout?.headerLeft?.left         ?? 0,
                    right:        template.layout?.headerLeft?.right        ?? 0,
                },
                headerRight: {
                    width:        template.layout?.headerRight?.width        ?? 160,
                    height:       template.layout?.headerRight?.height       ?? 0,
                    marginTop:    template.layout?.headerRight?.marginTop    ?? 0,
                    marginBottom: template.layout?.headerRight?.marginBottom ?? 0,
                    left:         template.layout?.headerRight?.left         ?? 0,
                    right:        template.layout?.headerRight?.right        ?? 0,
                },
                body: {
                    width:        template.layout?.body?.width        ?? 0,
                    height:       template.layout?.body?.height       ?? 0,
                    marginTop:    template.layout?.body?.marginTop    ?? 14,
                    marginBottom: template.layout?.body?.marginBottom ?? 0,
                    left:         template.layout?.body?.left         ?? 0,
                    right:        template.layout?.body?.right        ?? 0,
                },
                footerLeft: {
                    marginTop:    template.layout?.footerLeft?.marginTop    ?? 0,
                    marginBottom: template.layout?.footerLeft?.marginBottom ?? 0,
                    left:         template.layout?.footerLeft?.left         ?? 0,
                    right:        template.layout?.footerLeft?.right        ?? 0,
                },
                footerRight: {
                    marginTop:    template.layout?.footerRight?.marginTop    ?? 0,
                    marginBottom: template.layout?.footerRight?.marginBottom ?? 0,
                    left:         template.layout?.footerRight?.left         ?? 0,
                    right:        template.layout?.footerRight?.right        ?? 0,
                },
            };

            const templateTextColor = template.fontColor || '#1a3a6e';

            // Variable replacement matching frontend preview logic
            const variables = {
                '{{agent_name}}': `<strong>${agent.fullName || `${agent.firstName} ${agent.lastName}`}</strong>`,
                '{{company_name}}': agent.companyName || 'N/A',
                '{{location}}': agent.city || agent.location || 'N/A',
                '{{date}}': formattedDate,
                '{{agent_id}}': agent.uniqueId || agent._id.toString()
            };

            let finalHTML = template.body;
            Object.keys(variables).forEach(key => {
                finalHTML = finalHTML.replaceAll(key, variables[key]);
            });

            // 3. Reconstruct full HTML matching AuthorizationLetterPreview.jsx (Width restricted to 620px to match builder)
            const fullHTML = `
                <!DOCTYPE html>
                <html>
                <head>
                    <meta charset="UTF-8">
                    <style>
                        @page { size: A4 portrait; margin: 0; }
                        body { 
                            margin: 0; 
                            padding: 0; 
                            font-family: "Times New Roman", serif; 
                            background: white; 
                            -webkit-print-color-adjust: exact;
                            display: flex;
                            justify-content: center;
                        }
                        .document-container {
                            width: 620px;
                            min-height: 877px;
                            position: relative;
                            overflow: hidden;
                            background: white;
                            box-sizing: border-box;
                        }
                        .frame-image {
                            position: absolute;
                            inset: 0;
                            width: 100%;
                            height: 100%;
                            z-index: 0;
                            object-fit: fill;
                        }
                        .content-layer {
                            position: relative;
                            z-index: 10;
                            height: 100%;
                            display: flex;
                            flex-direction: column;
                            box-sizing: border-box;
                            padding-top: ${L.padding.top}px;
                            padding-right: ${L.padding.right}px;
                            padding-bottom: ${L.padding.bottom}px;
                            padding-left: ${L.padding.left}px;
                        }
                        .header-row {
                            display: flex;
                            justify-content: space-between;
                            align-items: flex-start;
                            margin-bottom: 16px;
                        }
                        .header-text {
                            width: ${L.headerLeft.width}px;
                            font-size: 11px;
                            font-weight: 700;
                            color: ${templateTextColor};
                            line-height: 1.5;
                            text-align: center;
                            white-space: pre-line;
                            margin-top: ${L.headerLeft.marginTop}px;
                            margin-bottom: ${L.headerLeft.marginBottom}px;
                            margin-left: ${L.headerLeft.left}px;
                            margin-right: ${L.headerLeft.right}px;
                        }
                        .logo-container {
                            display: flex;
                            flex-direction: column;
                            align-items: center;
                            margin-top: ${L.logo.marginTop}px;
                            margin-bottom: ${L.logo.marginBottom}px;
                            margin-left: ${L.logo.left}px;
                            margin-right: ${L.logo.right}px;
                        }
                        .divider {
                            height: 2px;
                            background: ${templateTextColor};
                            opacity: 0.35;
                            margin-bottom: 16px;
                        }
                        .letter-info {
                            font-size: 12px;
                            font-weight: 700;
                            color: ${templateTextColor};
                            margin-bottom: 12px;
                        }
                        .letter-title {
                            text-align: center;
                            font-size: 14px;
                            font-weight: 900;
                            color: ${templateTextColor};
                            letter-spacing: 1px;
                            margin-bottom: 18px;
                            text-transform: uppercase;
                        }
                        .letter-body {
                            font-size: 12px;
                            color: ${templateTextColor};
                            line-height: 1.75;
                            text-align: justify;
                            width: ${L.body.width ? L.body.width + 'px' : 'auto'};
                            min-height: ${L.body.height ? L.body.height + 'px' : 'auto'};
                            margin-top: ${L.body.marginTop}px;
                            margin-bottom: ${L.body.marginBottom}px;
                            margin-left: ${L.body.left}px;
                            margin-right: ${L.body.right}px;
                            
                            /* CSS Variables used in BimiEditor/Prose */
                            --tw-prose-body: ${templateTextColor};
                            --tw-prose-headings: ${templateTextColor};
                            --tw-prose-bold: ${templateTextColor};
                            --tw-prose-links: ${templateTextColor};
                            --tw-prose-counters: ${templateTextColor};
                            --tw-prose-bullets: ${templateTextColor};
                        }
                        /* Emulate Tailwind Typography 'prose' */
                        .letter-body p { margin-bottom: 12px; }
                        .letter-body strong { font-weight: 900; }
                        
                        .footer-row {
                            margin-top: auto;
                            display: flex;
                            justify-content: space-between;
                            align-items: flex-end;
                            padding-bottom: 20px;
                        }
                        .footer-text {
                            min-width: 140px;
                            font-size: 11px;
                            font-weight: 700;
                            color: ${templateTextColor};
                            white-space: pre-line;
                        }
                        .stamp-signature-container {
                            position: relative;
                            min-width: ${L.stamp.width}px;
                            height: ${L.stamp.height}px;
                            margin-top: ${L.stamp.marginTop}px;
                            margin-bottom: ${L.stamp.marginBottom}px;
                            margin-left: ${L.stamp.left}px;
                            margin-right: ${L.stamp.right}px;
                        }
                        .signature-wrapper {
                            position: absolute;
                            top: ${L.signature.marginTop}px;
                            left: ${L.signature.left}px;
                            right: ${L.signature.right}px;
                            width: ${L.signature.width}px;
                            height: ${L.signature.height}px;
                        }
                    </style>
                </head>
                <body>
                    <div class="document-container">
                        <img src="http://localhost:5050/public/docs/auth-letter/frame.png" class="frame-image" />
                        
                        <div class="content-layer">
                            <div class="header-row">
                                <div class="header-text">${template.headerLeft || ''}</div>
                                <div class="logo-container">
                                    ${template.logo ? `<img src="${template.logo}" style="width: ${L.logo.width}px; height: ${L.logo.height}px; object-fit: contain;" />` : ''}
                                </div>
                                <div class="header-text" style="width: ${L.headerRight.width}px; margin-top: ${L.headerRight.marginTop}px; margin-bottom: ${L.headerRight.marginBottom}px; margin-left: ${L.headerRight.left}px; margin-right: ${L.headerRight.right}px;">
                                    ${template.headerRight || ''}
                                </div>
                            </div>

                            <div class="divider"></div>

                            <div class="letter-info">Date: ${formattedDate}</div>

                            <div class="letter-title">Letter of Authorization</div>

                            <div class="letter-body">${finalHTML}</div>

                            <div class="footer-row">
                                <div class="footer-text" style="text-align: left; margin-top: ${L.footerLeft.marginTop}px; margin-bottom: ${L.footerLeft.marginBottom}px; margin-left: ${L.footerLeft.left}px; margin-right: ${L.footerLeft.right}px;">
                                    ${template.footerLeft || ''}
                                </div>

                                <div class="stamp-signature-container">
                                    ${template.stamp ? `<img src="${template.stamp}" style="width: ${L.stamp.width}px; height: ${L.stamp.height}px; object-fit: contain; opacity: 0.85; display: block;" />` : ''}
                                    ${template.signature ? `<div class="signature-wrapper"><img src="${template.signature}" style="width: 100%; height: 100%; object-fit: contain;" /></div>` : ''}
                                </div>

                                <div class="footer-text" style="text-align: right; margin-top: ${L.footerRight.marginTop}px; margin-bottom: ${L.footerRight.marginBottom}px; margin-left: ${L.footerRight.left}px; margin-right: ${L.footerRight.right}px;">
                                    ${template.footerRight || ''}
                                </div>
                            </div>
                        </div>
                    </div>
                </body>
                </html>
            `;

            // 4. Generate PDF with zero margins to allow frame to reach edges
            const pdfBuffer = await pdfService.generatePdf(fullHTML, {
                margin: { top: 0, right: 0, bottom: 0, left: 0 },
                printBackground: true
            });

            // 5. Save PDF to storage
            const agentName = (agent.fullName || `${agent.firstName}_${agent.lastName}`).replace(/\s+/g, '_');
            const folderName = `${agent._id}_${agentName}`;
            const filename = `authorization_letter_${Date.now()}.pdf`;
            const relativePath = `uploads/documents/issued-documents/authoriztion/${folderName}/${filename}`;
            const savedPath = await pdfService.savePdfToFile(pdfBuffer, relativePath);

            // 6. Save Record to DB
            const authorizationLetter = new AuthorizationLetter({
                agentId: agent._id,
                agentName: agent.fullName || `${agent.firstName} ${agent.lastName}`,
                companyName: agent.companyName,
                location: agent.city || agent.location,
                contact: agent.phone,
                email: agent.email,
                templateId: template._id,
                templateName: template.templateName,
                documentUrl: savedPath,
                date: new Date(date),
                issuedBy: req.user?._id,
                mailStatus: sendInMail ? 'pending' : 'n/a'
            });

            await authorizationLetter.save();

            // 7. Send Response Immediately
            res.status(201).json({
                success: true,
                message: 'Authorization letter issued successfully. Email will be sent in the background.',
                data: authorizationLetter
            });

            // 8. Send Email in Background if requested
            if (sendInMail) {
                // Background execution
                (async () => {
                    try {
                        await emailService.sendAuthorizationLetterEmail(agent, pdfBuffer, fullHTML);
                        
                        authorizationLetter.mailStatus = 'sent';
                        await authorizationLetter.save();
                    } catch (emailError) {
                        console.error('Failed to send background email:', emailError);
                        authorizationLetter.mailStatus = 'failed';
                        await authorizationLetter.save();
                    }
                })();
            }

        } catch (error) {
            console.error('Error issuing authorization letter:', error);
            if (!res.headersSent) {
                res.status(500).json({ success: false, message: 'Internal Server Error' });
            }
        }
    }

    /**
     * Get all issued authorization letters (with filtering)
     */
    async getIssuedDocuments(req, res) {
        try {
            const { agentId, status } = req.query;
            const query = {};
            if (agentId) query.agentId = agentId;
            if (status) query.status = status;

            const letters = await AuthorizationLetter.find(query)
                .sort({ createdAt: -1 })
                .populate('issuedBy', 'name email');

            res.status(200).json({ success: true, data: letters });
        } catch (error) {
            console.error('Error fetching authorization letters:', error);
            res.status(500).json({ success: false, message: 'Internal Server Error' });
        }
    }

    /**
     * Delete an authorization letter
     */
    async deleteIssuedDocument(req, res) {
        try {
            const { id } = req.params;
            const letter = await AuthorizationLetter.findById(id);

            if (!letter) {
                return res.status(404).json({ success: false, message: 'Authorization letter not found' });
            }

            // Remove file from storage
            const absolutePath = path.join(process.cwd(), letter.documentUrl);
            if (fs.existsSync(absolutePath)) {
                fs.unlinkSync(absolutePath);
            }

            await AuthorizationLetter.findByIdAndDelete(id);

            res.status(200).json({ success: true, message: 'Authorization letter deleted successfully' });
        } catch (error) {
            console.error('Error deleting authorization letter:', error);
            res.status(500).json({ success: false, message: 'Internal Server Error' });
        }
    }

    /**
     * Get authorization letters for the logged-in agent
     */
    async getMyDocuments(req, res) {
        try {
            const agentId = req.user._id;
            const letters = await AuthorizationLetter.find({ agentId, status: 'issued' })
                .sort({ date: -1 });

            res.status(200).json({ success: true, data: letters });
        } catch (error) {
            console.error('Error fetching my authorization letters:', error);
            res.status(500).json({ success: false, message: 'Internal Server Error' });
        }
    }
}

module.exports = new AuthorizationLetterController();
