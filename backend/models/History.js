const mongoose = require('mongoose');

const HistorySchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  imageUrl: String,
  detectedFaces: Number,
  faceBoxes: Array, // [{x, y, width, height}]
  timestamp: { type: Date, default: Date.now },
});

module.exports = mongoose.model('History', HistorySchema);
