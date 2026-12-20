import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  EstimateRequestSchema,
  SERVICE_TYPES,
  SiteController,
  createSiteStore,
  normalizeEstimateForm,
  validateEstimateSubmission,
} from '../src/app.js';
import { VERSION, validateBoundary } from '../src/protect.esm.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '..');

test('ProtectJS v3.1.0 bundle loads cleanly', () => {
  assert.equal(VERSION, '3.1.0');
  assert.deepEqual(SERVICE_TYPES, ['residential', 'commercial', 'deep-cleaning']);
});

test('EstimateRequestSchema validates valid and rejects invalid submissions', () => {
  const valid = normalizeEstimateForm({
    name: 'Jane Doe',
    email: 'jane@example.com',
    phone: '866-671-7124',
    'service-type': 'residential',
    message: 'Looking for bi-weekly eco-friendly home cleaning in Phoenix.',
  });

  const okResult = validateBoundary(EstimateRequestSchema, valid, 'EstimateRequest');
  assert.equal(okResult.ok, true);

  const boundaryOut = validateEstimateSubmission(valid);
  assert.equal(boundaryOut.ok, true);
  assert.equal(boundaryOut.data.serviceType, 'residential');

  const invalid = normalizeEstimateForm({
    name: 'J',
    email: 'not-an-email',
    phone: '123',
    'service-type': 'invalid-tier',
    message: 'short',
  });
  const badResult = validateBoundary(EstimateRequestSchema, invalid, 'EstimateRequest');
  assert.equal(badResult.ok, false);
  assert.ok(badResult.issues.length >= 4);
});

test('SiteController enforces ProtectJS fast-mode contracts and private vault encapsulation', () => {
  const controller = new SiteController(createSiteStore());

  assert.equal(controller.store.get('navOpen'), false);
  assert.equal(controller.toggleNav(), true);
  assert.equal(controller.isHeaderElevated.get(), true);
  assert.equal(controller.toggleNav(false), false);

  assert.equal(controller.setVideoState('playing'), 'playing');
  assert.throws(() => controller.setVideoState('invalid-state'), TypeError);

  assert.throws(() => controller.__submissions, ReferenceError);

  const res = controller.submitEstimate({
    name: 'Alex Morgan',
    email: 'alex@example.com',
    phone: '(602) 555-0199',
    'service-type': 'deep-cleaning',
    message: 'Need a thorough move-in deep cleaning for a 3-bedroom home.',
  });
  assert.equal(res.ok, true);
  assert.equal(res.count, 1);
  assert.equal(controller.store.get('submissionCount'), 1);
  assert.equal(controller.store.get('lastStatus'), 'success');
  assert.equal(controller.getSummary().submissionCount, 1);
});

test('All local HTML media, stylesheet, and script assets exist on disk', () => {
  const html = fs.readFileSync(path.join(repoRoot, 'index.html'), 'utf8');
  const assetRefs = [...html.matchAll(/(?:src|href)="(\.\/[^"]+)"/g)].map((m) => m[1]);
  assert.ok(assetRefs.length >= 4);

  for (const ref of assetRefs) {
    const resolved = path.join(repoRoot, ref);
    assert.equal(fs.existsSync(resolved), true, `Missing asset referenced in index.html: ${ref}`);
  }
});
