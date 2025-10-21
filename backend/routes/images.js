const express = require('express');
const router = express.Router();
const Image = require('../models/Images');

router.post('/upload', async (req, res) => {
  try {
    const { image } = req.body;

    if (!image) {
      return res.status(400).json({ message: 'No image provided' });
    }

    // image is base64 string with prefix like "data:image/png;base64,iVBORw0KGgo..."
    // Extract content type and base64 data
    const matches = image.match(/^data:(image\/\w+);base64,(.+)$/);
    if (!matches) {
      return res.status(400).json({ message: 'Invalid image format' });
    }

    const contentType = matches[1];
    const base64Data = matches[2];

    // Save in MongoDB
    const newImage = new Image({
      data: base64Data,
      contentType,
    });

    await newImage.save();

    res.json({ message: 'Image saved to DB successfully!' });

  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Error saving image' });
  }
});

module.exports = router;
