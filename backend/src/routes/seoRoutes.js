const express = require('express');
const router = express.Router();
const SEOController = require('../controllers/seoController');

router.get('/public/:page', SEOController.getPublicSEO);

module.exports = router;
