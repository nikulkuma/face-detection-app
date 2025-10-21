const express = require('express');
const router = express.Router();
const { detectFace, getHistory } = require('../controllers/faceController');
const upload = require('../middleware/upload');
const auth = require('../middleware/auth');

router.post('/', auth, upload.single('image'), detectFace);
router.get('/history/:userId', auth, getHistory);

module.exports = router;
