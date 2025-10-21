const mongoose = require('mongoose');

const imageSchema = new mongoose.Schema({
  data: { type: String, required: true },   // base64 string
  contentType: { type: String, required: true },
  uploadedAt: { type: Date, default: Date.now },
});

module.exports = mongoose.model('Image', imageSchema);
