const ResponseHandler = require('../utils/responseHandler');
const { Setting } = require('../models');

class SEOController {
    static async getPublicSEO(req, res) {
        try {
            const { page } = req.params;
            const platformSetting = await Setting.findOne({ key: 'platform_name' });
            const platformName = platformSetting?.value || 'Britannica';

            let title, description, ogImage;

            if (page === 'student-page') {
                title = `Apply Now for MBBS Admission | ${platformName} Student Registration`;
                description = `Start your MBBS journey at ${platformName}, Kyrgyzstan. Easy online registration for international students seeking premium medical education.`;
                ogImage = '/og-image/Student.jpg';
            } else if (page === 'agent-page') {
                title = `Become an Authorized Recruitment Partner | ${platformName} (Kyrgyzstan)`;
                description = `Join ${platformName} as an authorized Recruitment partner. Apply now to represent a leading medical institution and grow your consultancy.`;
                ogImage = '/og-image/Agent.jpg';
            } else {
                title = `${platformName} | Official Portal — Bishkek International Medical Institute`;
                description = `${platformName} (BIMI) — A premier medical university in Kyrgyzstan offering world-class MBBS education for international students.`;
                ogImage = '/og-image/Main.jpg';
            }

            return ResponseHandler.success(res, 'SEO data retrieved', {
                title,
                description,
                ogImage
            });
        } catch (error) {
            return ResponseHandler.serverError(res, 'Failed to fetch SEO data', error);
        }
    }
}

module.exports = SEOController;
