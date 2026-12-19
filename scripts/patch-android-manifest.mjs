import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const manifestPath = path.resolve(process.argv[2] || 'android/app/src/main/AndroidManifest.xml');

const REQUIRED_PERMISSIONS = [
  '<uses-permission android:name="android.permission.INTERNET" />',
  '<uses-permission android:name="android.permission.WAKE_LOCK" />',
  '<uses-permission android:name="android.permission.READ_MEDIA_AUDIO" />',
  '<uses-permission android:name="android.permission.READ_EXTERNAL_STORAGE" android:maxSdkVersion="32" />',
  '<uses-permission android:name="android.permission.FOREGROUND_SERVICE" />',
  '<uses-permission android:name="android.permission.FOREGROUND_SERVICE_MEDIA_PLAYBACK" />',
];

export function patchManifestContent(xml) {
  const missing = REQUIRED_PERMISSIONS.filter((entry) => {
    const match = entry.match(/android:name="([^"]+)"/);
    if (!match) return false;
    return !xml.includes(`android:name="${match[1]}"`);
  });

  if (missing.length === 0) return xml;

  const block = missing.map((line) => `    ${line}`).join('\n');
  if (xml.includes('<application')) {
    return xml.replace('<application', `${block}\n\n    <application`);
  }
  return xml.replace('</manifest>', `${block}\n</manifest>`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  if (!fs.existsSync(manifestPath)) {
    console.error(`AndroidManifest.xml not found at ${manifestPath}`);
    process.exit(1);
  }
  const original = fs.readFileSync(manifestPath, 'utf8');
  const updated = patchManifestContent(original);
  if (updated !== original) {
    fs.writeFileSync(manifestPath, updated, 'utf8');
    console.log('Updated AndroidManifest.xml with required audio permissions.');
  } else {
    console.log('AndroidManifest.xml already contains all required permissions.');
  }
}
