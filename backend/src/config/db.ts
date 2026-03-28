import mongoose from 'mongoose';
import chalk from 'chalk';

export const connectDB = async () => {
  const uri = process.env.MONGODB_URI;

  if (!uri) {
    console.log(chalk.gray('-> ⚠️  MongoDB URI not detected. Running in Local Privacy Mode (Cloud sync offline).'));
    return false;
  }

  try {
    await mongoose.connect(uri);
    console.log(chalk.green('-> 🗄️ MongoDB Connected Successfully'));
    return true;
  } catch (error) {
    console.warn(chalk.yellow('-> ⚠️ MongoDB connection failed. Cloud features like /cron may be unavailable.'));
    return false;
  }
};
