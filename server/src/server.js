import './config/env.js';
import app from './app.js';
import { connectDB } from './config/db.js';
import { bootstrapAdmins } from './utils/bootstrapAdmins.js';
import { startLifecycleJobs } from './utils/contestLifecycle.js';

const port = Number(process.env.PORT || 8080);

async function start() {
  if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32) {
    throw new Error('JWT_SECRET must be set to a random value of at least 32 characters.');
  }
  await connectDB();
  await bootstrapAdmins();
  startLifecycleJobs();
  app.listen(port, '0.0.0.0', () => console.log(`Mathforces app listening on 0.0.0.0:${port}`));
}

start().catch((error) => {
  console.error('Mathforces failed to start:', error.message);
  process.exit(1);
});
