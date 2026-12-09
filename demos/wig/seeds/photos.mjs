// Seed for photos: a fresh +test owner with the complete plan and no photos yet.
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { premiumOwner } from './lib/premium-owner.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const o = await premiumOwner({ alias: 'photos', firstName: 'Margaret', lastName: 'Hayes', stateDir: join(here, '.state'), role: 'photos-owner' });
console.log(`seeded: ${o.email}`);
