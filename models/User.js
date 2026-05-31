const mongoose = require('mongoose');

const userSchema = new mongoose.Schema({
  name: {
    type: String,
    required: true,
    trim: true
  },
  gotra: {
    type: String,
    required: true,
    trim: true
  },
  age: {
    type: Number,
    required: true
  },
  phone: {
    type: String,
    required: true,
    trim: true
  },
  devoteeId: {
    type: String,
    required: true,
    unique: true,
    trim: true
  },
  role: {
    type: String,
    enum: ['devotee', 'admin'],
    default: 'devotee'
  },
  password: {
    type: String // Hashed password for admin
  }
}, {
  timestamps: true
});

module.exports = mongoose.model('User', userSchema);
