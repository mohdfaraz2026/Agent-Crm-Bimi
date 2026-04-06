const { EmailSchedule, EmailHistory, BulkAgentEmailJob } = require('../models');
const logger = require('../utils/logger');

/**
 * Handle tracking pixel request
 * GET /api/track/open/:trackingId
 */
exports.trackOpen = async (req, res) => {
    try {
        const { trackingId } = req.params;

        if (!trackingId) {
            return sendPixel(res);
        }

        // 1. Update EmailSchedule results
        // Use $set with array filters to update the specific recipient in the results array
        await EmailSchedule.updateOne(
            { "results.trackingId": trackingId },
            { 
                $set: { 
                    "results.$.isOpened": true,
                    "results.$.openedAt": new Date()
                }
            }
        ).catch(err => logger.error('Error updating EmailSchedule tracking:', err));

        // 2. Update EmailHistory
        await EmailHistory.updateOne(
            { trackingId: trackingId },
            { 
                $set: { 
                    isOpened: true,
                    openedAt: new Date()
                }
            }
        ).catch(err => logger.error('Error updating EmailHistory tracking:', err));

        // 3. Update BulkAgentEmailJob recipients open tracking
        await BulkAgentEmailJob.updateOne(
            { 'recipients.trackingId': trackingId },
            {
                $set: {
                    'recipients.$.isOpened': true,
                    'recipients.$.openedAt': new Date()
                }
            }
        ).catch(err => logger.error('Error updating BulkAgentEmailJob tracking:', err));

        // Always return the pixel even if DB update fails or trackingId is not found
        return sendPixel(res);
    } catch (error) {
        logger.error('Tracking pixel error:', error);
        return sendPixel(res);
    }
};

/**
 * Send a 1x1 transparent GIF pixel
 */
function sendPixel(res) {
    const pixel = Buffer.from(
        'R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7',
        'base64'
    );
    res.set({
        'Content-Type': 'image/gif',
        'Content-Length': pixel.length,
        'Cache-Control': 'no-cache, no-store, must-revalidate',
        'Pragma': 'no-cache',
        'Expires': '0'
    });
    return res.status(200).send(pixel);
}
