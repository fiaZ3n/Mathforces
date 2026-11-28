import dotenv from 'dotenv';
import { fileURLToPath } from 'node:url';

// Load the repository-root .env before importing modules that read process.env.
dotenv.config({ path: fileURLToPath(new URL('../../../.env', import.meta.url)) });
