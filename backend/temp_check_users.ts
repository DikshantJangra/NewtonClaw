import 'dotenv/config';
import { connectDB } from './src/config/db.js';
import User from './src/models/User.js';

async function check() {
    await connectDB();
    const users = await User.find({});
    console.log(JSON.stringify(users, null, 2));
    process.exit(0);
}
check().catch(console.error);
