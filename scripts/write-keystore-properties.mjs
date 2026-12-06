#!/usr/bin/env node
// Writes android/keystore.properties (git-ignored) from environment variables so
// android/app/build.gradle can sign the release build in CI.
// Required env: KEYSTORE_PATH, ANDROID_KEYSTORE_PASSWORD, ANDROID_KEY_ALIAS, ANDROID_KEY_PASSWORD

import { writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const OUT = resolve(
    dirname(fileURLToPath(import.meta.url)),
    '../android/keystore.properties',
);

const names = [
    'KEYSTORE_PATH',
    'ANDROID_KEYSTORE_PASSWORD',
    'ANDROID_KEY_ALIAS',
    'ANDROID_KEY_PASSWORD',
];
const missing = names.filter((name) => !process.env[name]);
if (missing.length > 0) {
    console.error(`error: missing environment variables: ${missing.join(', ')}`);
    process.exit(1);
}

// .properties files treat backslashes as escapes and newlines as separators.
const esc = (value) => {
    if (/[\r\n]/.test(value)) {
        console.error('error: values must not contain newlines');
        process.exit(1);
    }
    return value.replace(/\\/g, '\\\\');
};

const e = process.env;
writeFileSync(
    OUT,
    [
        `storeFile=${esc(e.KEYSTORE_PATH)}`,
        `storePassword=${esc(e.ANDROID_KEYSTORE_PASSWORD)}`,
        `keyAlias=${esc(e.ANDROID_KEY_ALIAS)}`,
        `keyPassword=${esc(e.ANDROID_KEY_PASSWORD)}`,
        '',
    ].join('\n'),
    { mode: 0o600 },
);
console.log('Wrote android/keystore.properties');
