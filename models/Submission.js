const mongoose = require('mongoose');

const submissionSchema = new mongoose.Schema({
  devoteeId: {
    type: String,
    required: true,
    trim: true,
    index: true
  },
  count: {
    type: Number,
    required: true,
    min: [1, 'Count must be at least 1']
  },
  date: {
    type: Date,
    default: Date.now
  },
  dateString: {
    type: String, // Format: YYYY-MM-DD
    required: true
  }
}, {
  timestamps: true
});

// Ensure a devotee can only make one submission per day
submissionSchema.index({ devoteeId: 1, dateString: 1 }, { unique: true });

module.exports = mongoose.model('Submission', submissionSchema);
