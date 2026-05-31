const mongoose = require('mongoose');

const recycledIdSchema = new mongoose.Schema({
  devoteeId: {
    type: String,
    required: true,
    unique: true,
    trim: true,
    index: true
  }
}, {
  timestamps: true
});

module.exports = mongoose.model('RecycledId', recycledIdSchema);
