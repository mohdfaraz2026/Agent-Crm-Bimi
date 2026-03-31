const { Term } = require('../models');
const AuditService = require('../services/auditService');

/**
 * Get the single Terms document
 */
exports.getTerms = async (req, res) => {
    try {
        const terms = await Term.findOne().sort({ createdAt: -1 });
        res.status(200).json({
            success: true,
            data: terms
        });
    } catch (error) {
        res.status(500).json({
            success: false,
            message: error.message
        });
    }
};

/**
 * Create or Update Terms document
 */
exports.updateTerms = async (req, res) => {
    try {
        const { title, content } = req.body;

        if (!title || !content) {
            return res.status(400).json({
                success: false,
                message: "Title and content are required."
            });
        }

        let terms = await Term.findOne();
        if (terms) {
            const oldTerms = terms.toJSON();
            // Update existing
            terms.title = title;
            terms.content = content;
            terms.lastUpdatedBy = req.user._id;
            await terms.save();

            // Log audit event
            await AuditService.logUpdate(
                req.user,
                'Term',
                terms._id,
                oldTerms,
                terms.toJSON(),
                req,
                `Terms & Conditions '${title}' updated by ${req.user.name || req.user.email}`
            );
        } else {
            // Create new (first time)
            terms = await Term.create({
                title,
                content,
                lastUpdatedBy: req.user._id
            });

            // Log audit event
            await AuditService.logCreate(
                req.user,
                'Term',
                terms._id,
                terms.toJSON(),
                req,
                `Terms & Conditions '${title}' created for the first time by ${req.user.name || req.user.email}`
            );
        }

        res.status(200).json({
            success: true,
            message: "Terms updated successfully",
            data: terms
        });
    } catch (error) {
        res.status(500).json({
            success: false,
            message: error.message
        });
    }
};
