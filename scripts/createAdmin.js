const mongoose = require('mongoose');
const connectDB = require('../config/db');
const User = require('../models/user.model');

const run = async () => {
  const [name, email, password] = process.argv.slice(2);

  if (!name || !email || !password) {
    console.error('Usage: npm run create-admin -- "Full Name" admin@example.com "StrongPassword"');
    process.exit(1);
  }

  await connectDB();

  const existing = await User.findOne({ email: email.toLowerCase() });

  if (existing) {
    await User.updateOne({ _id: existing._id }, { role: 'admin', isActive: true });
    console.log(`Existing user ${existing.email} is now an admin`);
  } else {
    const user = await User.create({ name, email, password, role: 'admin' });
    console.log(`Admin created: ${user.email}`);
  }

  await mongoose.connection.close();
  process.exit(0);
};

run().catch((err) => {
  console.error('Failed to create admin:', err.message);
  process.exit(1);
});