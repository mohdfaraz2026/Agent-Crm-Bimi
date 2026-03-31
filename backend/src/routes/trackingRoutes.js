const express = require('express');
const router = express.Router();
const trackingController = require('../controllers/trackingController');

// Tracking Pixel Endpoint
router.get('/open/:trackingId', trackingController.trackOpen);

module.exports = router;
