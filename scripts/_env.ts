// Side-effect import: load .env.local for standalone scripts (Next.js loads it
// automatically, but tsx/node does not). Import this FIRST in every script.
import { config } from 'dotenv';
config({ path: '.env.local' });
