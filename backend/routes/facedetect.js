const express = require('express');
const router = express.Router();

// Dummy test route
router.get('/', (req, res) => {
  res.status(200).json({ message: 'Face detection route working!' });
});

module.exports = router;
