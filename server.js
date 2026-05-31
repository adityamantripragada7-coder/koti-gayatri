const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const path = require('path');
require('dotenv').config();

const User = require('./models/User');
const Submission = require('./models/Submission');
const RecycledId = require('./models/RecycledId');

const app = express();
const PORT = process.env.PORT || 5000;
const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/japa_tracker';
const JWT_SECRET = process.env.JWT_SECRET || 'Japa_Secret_Key_2026';

// Middleware
app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// Helper to generate next unique Devotee ID (e.g. SGS01)
async function generateDevoteeId() {
  try {
    const devotees = await User.find({ devoteeId: /^SGS\d+$/ });
    let maxNum = 0;
    
    for (const d of devotees) {
      const numStr = d.devoteeId.replace('SGS', '');
      const num = parseInt(numStr, 10);
      if (!isNaN(num) && num > maxNum) {
        maxNum = num;
      }
    }
    
    const nextNum = maxNum + 1;
    return `SGS${String(nextNum).padStart(2, '0')}`;
  } catch (err) {
    console.error('Error generating Devotee ID:', err);
    throw new Error('Failed to generate unique devotee ID');
  }
}

// Seed admin user on start
async function seedAdmin() {
  try {
    const adminExists = await User.findOne({ devoteeId: 'ADMIN-001' });
    if (!adminExists) {
      const hashedPassword = await bcrypt.hash('Admin1234', 10);
      await User.create({
        name: 'System Admin',
        gotra: 'N/A',
        age: 0,
        phone: '0000000000',
        devoteeId: 'ADMIN-001',
        role: 'admin',
        password: hashedPassword
      });
      console.log('Seeded: Admin user (ADMIN-001) created.');
    } else {
      console.log('Database Info: Admin user (ADMIN-001) already exists.');
    }
  } catch (err) {
    console.error('Error seeding admin user:', err);
  }
}

// Authentication Middleware
function authenticateToken(req, res, next) {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1];
  
  if (!token) {
    return res.status(401).json({ message: 'Access token required. Please login.' });
  }
  
  jwt.verify(token, JWT_SECRET, (err, user) => {
    if (err) {
      return res.status(403).json({ message: 'Invalid or expired token. Please login again.' });
    }
    req.user = user;
    next();
  });
}

// Role Authorization Middleware
function requireRole(role) {
  return (req, res, next) => {
    if (!req.user || req.user.role !== role) {
      return res.status(403).json({ message: 'Access denied: Unauthorized role.' });
    }
    next();
  };
}

// API Routes

// 1. Devotee Registration
app.post('/api/auth/register', async (req, res) => {
  try {
    const { name, gotra, age, phone } = req.body;
    
    if (!name || !gotra || !age || !phone) {
      return res.status(400).json({ message: 'All registration fields are required.' });
    }
    
    // Check for a recycled ID first
    const recycled = await RecycledId.findOne().sort({ devoteeId: 1 });
    let devoteeId;
    if (recycled) {
      devoteeId = recycled.devoteeId;
      await RecycledId.deleteOne({ _id: recycled._id });
    } else {
      devoteeId = await generateDevoteeId();
    }
    
    const newUser = await User.create({
      name,
      gotra,
      age: parseInt(age, 10),
      phone,
      devoteeId,
      role: 'devotee'
    });
    
    res.status(201).json({
      success: true,
      message: 'Devotee registered successfully',
      devoteeId: newUser.devoteeId,
      user: {
        name: newUser.name,
        gotra: newUser.gotra,
        devoteeId: newUser.devoteeId
      }
    });
  } catch (err) {
    console.error('Registration error:', err);
    res.status(500).json({ message: 'Internal server error during registration.' });
  }
});

// 2. Devotee & Admin Login
app.post('/api/auth/login', async (req, res) => {
  try {
    const { devoteeId, password } = req.body;
    
    if (!devoteeId) {
      return res.status(400).json({ message: 'Devotee ID is required.' });
    }
    
    const user = await User.findOne({ devoteeId: devoteeId.trim().toUpperCase() });
    
    if (!user) {
      return res.status(400).json({ message: 'Invalid Devotee ID' });
    }
    
    // Admin password verification
    if (user.role === 'admin') {
      if (!password) {
        return res.status(400).json({ message: 'Password is required for Admin login.' });
      }
      const isPasswordValid = await bcrypt.compare(password, user.password);
      if (!isPasswordValid) {
        return res.status(400).json({ message: 'Invalid Admin password.' });
      }
    }
    
    // Generate stateless token
    const token = jwt.sign(
      { userId: user._id, devoteeId: user.devoteeId, name: user.name, role: user.role },
      JWT_SECRET,
      { expiresIn: '7d' }
    );
    
    res.json({
      success: true,
      message: 'Login successful',
      token,
      user: {
        devoteeId: user.devoteeId,
        name: user.name,
        role: user.role
      }
    });
  } catch (err) {
    console.error('Login error:', err);
    res.status(500).json({ message: 'Internal server error during login.' });
  }
});

// 3. Get Logged-In Profile
app.get('/api/devotee/profile', authenticateToken, async (req, res) => {
  try {
    const user = await User.findOne({ devoteeId: req.user.devoteeId }).select('-password');
    if (!user) {
      return res.status(404).json({ message: 'User not found.' });
    }
    res.json({ success: true, user });
  } catch (err) {
    console.error('Fetch profile error:', err);
    res.status(500).json({ message: 'Error fetching profile.' });
  }
});

// 4. Submit Daily Japa
app.post('/api/devotee/submit', authenticateToken, requireRole('devotee'), async (req, res) => {
  try {
    const { count, dateString } = req.body;
    const devoteeId = req.user.devoteeId;
    
    if (!count || isNaN(count) || parseInt(count, 10) <= 0) {
      return res.status(400).json({ message: 'Japa count must be a valid positive number.' });
    }
    
    // Ensure dateString is format YYYY-MM-DD
    const dateRegex = /^\d{4}-\d{2}-\d{2}$/;
    if (!dateString || !dateRegex.test(dateString)) {
      return res.status(400).json({ message: 'Invalid or missing date string (expected YYYY-MM-DD).' });
    }
    
    // Check if devotee has already submitted for this date
    const existingSubmission = await Submission.findOne({ devoteeId, dateString });
    if (existingSubmission) {
      return res.status(400).json({ message: 'Already submitted today' });
    }
    
    const newSubmission = await Submission.create({
      devoteeId,
      count: parseInt(count, 10),
      dateString,
      date: new Date()
    });
    
    res.status(201).json({
      success: true,
      message: 'Submitted successfully',
      submission: newSubmission
    });
  } catch (err) {
    // Handle MongoDB unique key duplication edge cases gracefully
    if (err.code === 11000) {
      return res.status(400).json({ message: 'Already submitted today' });
    }
    console.error('Japa submission error:', err);
    res.status(500).json({ message: 'Error submitting daily Japa.' });
  }
});

// 5. Get Logged-In Devotee Submissions
app.get('/api/devotee/submissions', authenticateToken, requireRole('devotee'), async (req, res) => {
  try {
    const submissions = await Submission.find({ devoteeId: req.user.devoteeId }).sort({ dateString: -1 }).limit(30);
    res.json({ success: true, submissions });
  } catch (err) {
    console.error('Fetch submissions error:', err);
    res.status(500).json({ message: 'Error fetching submission history.' });
  }
});

// 6. Admin Panel Statistics
app.get('/api/admin/stats', authenticateToken, requireRole('admin'), async (req, res) => {
  try {
    const devotees = await User.find({ role: 'devotee' }).sort({ createdAt: -1 });
    const totalDevotees = devotees.length;
    
    // Aggregation to sum all Japa submissions
    const totalJapaResult = await Submission.aggregate([
      { $group: { _id: null, total: { $sum: '$count' } } }
    ]);
    const totalJapaCount = totalJapaResult.length > 0 ? totalJapaResult[0].total : 0;
    
    res.json({
      success: true,
      stats: {
        totalDevotees,
        totalJapaCount,
        devotees
      }
    });
  } catch (err) {
    console.error('Fetch admin stats error:', err);
    res.status(500).json({ message: 'Error fetching admin dashboard stats.' });
  }
});

// 7. Admin Add Devotee
app.post('/api/admin/devotees', authenticateToken, requireRole('admin'), async (req, res) => {
  try {
    const { name, gotra, age, phone } = req.body;
    
    if (!name || !gotra || !age || !phone) {
      return res.status(400).json({ message: 'All devotee details are required.' });
    }
    
    // Check for a recycled ID first
    const recycled = await RecycledId.findOne().sort({ devoteeId: 1 });
    let devoteeId;
    if (recycled) {
      devoteeId = recycled.devoteeId;
      await RecycledId.deleteOne({ _id: recycled._id });
    } else {
      devoteeId = await generateDevoteeId();
    }
    
    const newUser = await User.create({
      name,
      gotra,
      age: parseInt(age, 10),
      phone,
      devoteeId,
      role: 'devotee'
    });
    
    res.status(201).json({
      success: true,
      message: 'Devotee created successfully',
      devoteeId: newUser.devoteeId
    });
  } catch (err) {
    console.error('Admin add devotee error:', err);
    res.status(500).json({ message: 'Error adding devotee.' });
  }
});

// 8. Admin Delete Devotee
app.delete('/api/admin/devotees/:devoteeId', authenticateToken, requireRole('admin'), async (req, res) => {
  try {
    const { devoteeId } = req.params;
    
    const user = await User.findOneAndDelete({ devoteeId, role: 'devotee' });
    if (!user) {
      return res.status(404).json({ message: 'Devotee not found or cannot be deleted.' });
    }
    
    // Clean up associated submissions
    await Submission.deleteMany({ devoteeId });

    // Store deleted Devotee ID for reuse
    await RecycledId.findOneAndUpdate(
      { devoteeId: user.devoteeId },
      { devoteeId: user.devoteeId },
      { upsert: true }
    );
    
    res.json({
      success: true,
      message: `Devotee ${devoteeId} and their submissions have been deleted successfully.`
    });
  } catch (err) {
    console.error('Admin delete devotee error:', err);
    res.status(500).json({ message: 'Error deleting devotee.' });
  }
});

// Serve frontend views fallback
app.use((req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

// MongoDB connection & server start
mongoose.connect(MONGODB_URI)
  .then(() => {
    console.log('Database: Connected to MongoDB.');
    seedAdmin();
    app.listen(PORT, () => {
      console.log(`Server: Running on http://localhost:${PORT}`);
    });
  })
  .catch(err => {
    console.error('Database connection error:', err);
    process.exit(1);
  });
