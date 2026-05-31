const mongoose = require('mongoose');
require('dotenv').config();

const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/japa_tracker';

async function clearOldData() {
  try {
    console.log('Connecting to database...');
    await mongoose.connect(MONGODB_URI);
    console.log('Connected to MongoDB.');

    const User = require('./models/User');
    const Submission = require('./models/Submission');
    const RecycledId = require('./models/RecycledId');

    // Purge Japa submissions
    const deleteSubmissions = await Submission.deleteMany({});
    console.log(`Deleted submissions: ${deleteSubmissions.deletedCount}`);

    // Purge recycled IDs
    const deleteRecycled = await RecycledId.deleteMany({});
    console.log(`Deleted recycled IDs: ${deleteRecycled.deletedCount}`);

    // Purge all devotees (keep only the admin user)
    const deleteDevotees = await User.deleteMany({ role: 'devotee' });
    console.log(`Deleted devotees: ${deleteDevotees.deletedCount}`);

    console.log('Database successfully reset to a clean state. Devotee IDs will start fresh at SGS01.');
    process.exit(0);
  } catch (err) {
    console.error('Error during database purge:', err);
    process.exit(1);
  }
}

clearOldData();
