const mongoose = require('mongoose');
const jwt = require('jsonwebtoken');
require('dotenv').config();

async function getToken() {
  await mongoose.connect(process.env.MONGODB_URI);
  const User = require('./src/models/User'); // Assuming this is the admin model
  const user = await User.findOne();
  if (user) {
    const token = jwt.sign({ id: user._id, role: user.role }, process.env.JWT_SECRET || 'secret', { expiresIn: '1d' });
    console.log(token);
  } else {
    console.log("No user found");
  }
  process.exit(0);
}
getToken();
