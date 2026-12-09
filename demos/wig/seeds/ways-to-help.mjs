// Seed for ways-to-help: Ellen with Tom's memorial page already built, on the full
// package and published, with no tasks yet, so she can ask for help and a friend can offer it.
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { appendFileSync } from 'node:fs';
import { premiumOwner } from './lib/premium-owner.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const o = await premiumOwner({ alias: 'helpers', firstName: 'Ellen', lastName: 'Hayes', stateDir: join(here, '.state'), role: 'helpers-owner', accountFocus: 'memorial_only' });
const app = process.env.DEMO_BASE_URL ?? 'https://qa-app.bluebutterfly.com';
const { memorial } = await o.api('POST', '/memorial', { fullName: 'Tom Hayes', subjectType: 'other', relationship: 'Child', locale: 'en' });
await o.api('POST', '/test-users/grant-memorial-page', { memorialPageId: memorial.id, package: 'memorial_full' });
const fresh = await o.api('GET', `/memorial/${memorial.id}`);
await o.api('PATCH', `/memorial/${memorial.id}`, {
  expectedUpdatedAt: fresh.memorial.updatedAt,
  bornOn: '1950-04-12', diedOn: '2026-11-28', themeName: 'roses-blue',
  portraitPhotoUrl: `${app}/memorial/samples/bb-tpl-golden-legacy-portrait.jpg`,
  biography: 'Tom Hayes taught high school history for thirty-four years and never missed a Saturday on the lake.',
});
const { memorial: pub } = await o.api('POST', `/memorial/${memorial.id}/publish`, { publish: true });
if (process.env.DEMO_VARS) appendFileSync(process.env.DEMO_VARS, `MEMORIAL_ID=${memorial.id}\nMEMORIAL_SLUG=${pub.slug}\n`);
console.log(`seeded: ${o.email} memorial=${memorial.id} slug=${pub.slug}`);
