const { Term } = require('../models');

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
            // Update existing
            terms.title = title;
            terms.content = content;
            terms.lastUpdatedBy = req.user._id;
            await terms.save();
        } else {
            // Create new (first time)
            terms = await Term.create({
                title,
                content,
                lastUpdatedBy: req.user._id
            });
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
