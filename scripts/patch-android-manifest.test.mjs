import test from 'node:test';
import assert from 'node:assert/strict';
import { patchManifestContent } from './patch-android-manifest.mjs';

const SAMPLE_MANIFEST = `<?xml version="1.0" encoding="utf-8"?>
<manifest xmlns:android="http://schemas.android.com/apk/res/android">
    <uses-permission android:name="android.permission.INTERNET" />

    <application android:label="Sona">
    </application>
</manifest>
`;

test('patchManifestContent adds missing permissions without duplicating existing ones', () => {
  const patched = patchManifestContent(SAMPLE_MANIFEST);
  const internetMatches = patched.match(/android\.permission\.INTERNET/g) ?? [];
  assert.equal(internetMatches.length, 1);
  assert.match(patched, /android\.permission\.READ_MEDIA_AUDIO/);
  assert.match(patched, /android\.permission\.READ_EXTERNAL_STORAGE/);
  assert.match(patched, /android\.permission\.FOREGROUND_SERVICE_MEDIA_PLAYBACK/);
  assert.match(patched, /android\.permission\.WAKE_LOCK/);

  // Idempotent on second run
  assert.equal(patchManifestContent(patched), patched);
});
