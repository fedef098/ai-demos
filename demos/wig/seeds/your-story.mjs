// Seed for your-story: a fresh +test owner with the complete plan and an empty story.
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { premiumOwner } from './lib/premium-owner.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const o = await premiumOwner({ alias: 'story', firstName: 'Margaret', lastName: 'Hayes', stateDir: join(here, '.state'), role: 'story-owner' });
console.log(`seeded: ${o.email}`);
