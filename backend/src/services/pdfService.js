const puppeteer = require('puppeteer');
const path = require('path');
const fs = require('fs');

class PdfService {
    /**
     * Generate PDF from HTML content
     * @param {string} html - The HTML content to convert
     * @param {Object} options - PDF options (margin, format, etc.)
     * @returns {Promise<Buffer>} - The generated PDF buffer
     */
    async generatePdf(html, options = {}) {
        let browser;
        try {
            browser = await puppeteer.launch({
                headless: 'new',
                args: ['--no-sandbox', '--disable-setuid-sandbox']
            });
            const page = await browser.newPage();
            
            // Set content
            await page.setContent(html, { waitUntil: 'networkidle0' });
            
            // Generate PDF
            const pdfBuffer = await page.pdf({
                format: options.format || 'A4',
                margin: options.margin || {
                    top: '20mm',
                    right: '20mm',
                    bottom: '20mm',
                    left: '20mm'
                },
                printBackground: true,
                ...options
            });
            
            return pdfBuffer;
        } catch (error) {
            console.error('Error in PDF generation:', error);
            throw new Error('Failed to generate PDF: ' + error.message);
        } finally {
            if (browser) {
                await browser.close();
            }
        }
    }

    /**
     * Save PDF buffer to a file
     * @param {Buffer} buffer - The PDF buffer
     * @param {string} relativePath - Relative path to save (from root)
     * @returns {string} - The saved path
     */
    async savePdfToFile(buffer, relativePath) {
        const absolutePath = path.join(process.cwd(), relativePath);
        const dir = path.dirname(absolutePath);
        
        if (!fs.existsSync(dir)) {
            fs.mkdirSync(dir, { recursive: true });
        }
        
        fs.writeFileSync(absolutePath, buffer);
        return relativePath.replace(/\\/g, '/');
    }
}

module.exports = new PdfService();
