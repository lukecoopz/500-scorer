#!/usr/bin/env node
// Bumps the Android versionName / versionCode. Used by the release-android
// GitHub Actions workflow and runnable locally:
//
//   npm run android:bump -- --bump minor            # 1.4 -> 1.5, versionCode +1
//   npm run android:bump -- --version-name 2.0      # explicit name, versionCode +1
//   npm run android:bump -- --bump patch --version-code 12
//   npm run android:bump -- --bump minor --dry-run  # print result, change nothing
//
// versionCode and versionName live only in android/app/build.gradle
// (defaultConfig). package.json's "version" is unrelated to the Android build.

import { appendFileSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const GRADLE_FILE = resolve(
    dirname(fileURLToPath(import.meta.url)),
    '../android/app/build.gradle',
);

const VERSION_NAME_RE = /^\d+\.\d+(\.\d+)?$/;
const BUMP_TYPES = ['major', 'minor', 'patch'];
const MAX_VERSION_CODE = 2100000000; // Google Play limit

const CODE_RE = /^(\s*versionCode\s+)(\d+)(\s*)$/m;
const NAME_RE = /^(\s*versionName\s+)"([^"]*)"(\s*)$/m;

function fail(message) {
    console.error(`error: ${message}`);
    process.exit(1);
}

function parseArgs(argv) {
    const opts = { dryRun: false };
    for (let i = 0; i < argv.length; i++) {
        const arg = argv[i];
        const value = () => {
            const next = argv[++i];
            if (next === undefined) fail(`${arg} requires a value`);
            return next;
        };
        switch (arg) {
            case '--version-name':
                opts.versionName = value();
                break;
            case '--bump':
                opts.bump = value();
                break;
            case '--version-code':
                opts.versionCode = value();
                break;
            case '--dry-run':
                opts.dryRun = true;
                break;
            case '-h':
            case '--help':
                console.log(
                    'Usage: bump-android-version.mjs (--bump major|minor|patch | --version-name X.Y[.Z])\n' +
                        '                               [--version-code N] [--dry-run]',
                );
                process.exit(0);
                break;
            default:
                fail(`unknown argument: ${arg}`);
        }
    }
    return opts;
}

function nextVersionName(current, bump) {
    const parts = current.split('.').map(Number);
    const [major, minor, patch = 0] = parts;
    if (bump === 'major') return `${major + 1}.0`;
    if (bump === 'minor') return `${major}.${minor + 1}`;
    return `${major}.${minor}.${patch + 1}`;
}

function compareVersionNames(a, b) {
    const pa = a.split('.').map(Number);
    const pb = b.split('.').map(Number);
    for (let i = 0; i < 3; i++) {
        const diff = (pa[i] ?? 0) - (pb[i] ?? 0);
        if (diff !== 0) return diff;
    }
    return 0;
}

const opts = parseArgs(process.argv.slice(2));

if (opts.versionName && opts.bump) {
    fail('pass either --version-name or --bump, not both');
}
if (!opts.versionName && !opts.bump) {
    fail('pass --version-name X.Y[.Z] or --bump major|minor|patch');
}
if (opts.bump && !BUMP_TYPES.includes(opts.bump)) {
    fail(`--bump must be one of: ${BUMP_TYPES.join(', ')}`);
}
if (opts.versionName && !VERSION_NAME_RE.test(opts.versionName)) {
    fail(`--version-name "${opts.versionName}" must look like 1.5 or 1.5.1`);
}
if (opts.versionCode !== undefined && !/^[1-9]\d*$/.test(opts.versionCode)) {
    fail(`--version-code "${opts.versionCode}" must be a positive integer`);
}

const source = readFileSync(GRADLE_FILE, 'utf8');
const codeMatch = source.match(CODE_RE);
const nameMatch = source.match(NAME_RE);
if (!codeMatch) fail(`could not find versionCode in ${GRADLE_FILE}`);
if (!nameMatch) fail(`could not find versionName in ${GRADLE_FILE}`);

const currentCode = Number(codeMatch[2]);
const currentName = nameMatch[2];
if (!VERSION_NAME_RE.test(currentName)) {
    fail(`current versionName "${currentName}" is not X.Y[.Z]; use --version-name`);
}

const newName = opts.versionName ?? nextVersionName(currentName, opts.bump);
const newCode =
    opts.versionCode !== undefined ? Number(opts.versionCode) : currentCode + 1;

if (compareVersionNames(newName, currentName) <= 0) {
    fail(`new versionName ${newName} must be greater than current ${currentName}`);
}
if (newCode <= currentCode) {
    fail(`new versionCode ${newCode} must be greater than current ${currentCode}`);
}
if (newCode > MAX_VERSION_CODE) {
    fail(`versionCode ${newCode} exceeds Google Play's limit of ${MAX_VERSION_CODE}`);
}

if (!opts.dryRun) {
    const updated = source
        .replace(CODE_RE, `$1${newCode}$3`)
        .replace(NAME_RE, `$1"${newName}"$3`);
    writeFileSync(GRADLE_FILE, updated);

    const check = readFileSync(GRADLE_FILE, 'utf8');
    if (
        Number(check.match(CODE_RE)?.[2]) !== newCode ||
        check.match(NAME_RE)?.[2] !== newName
    ) {
        fail('version bump did not apply cleanly; build.gradle is in an unexpected state');
    }
}

console.log(
    `${opts.dryRun ? '[dry run] ' : ''}versionName ${currentName} -> ${newName}, ` +
        `versionCode ${currentCode} -> ${newCode}`,
);

if (process.env.GITHUB_OUTPUT) {
    appendFileSync(
        process.env.GITHUB_OUTPUT,
        `version_name=${newName}\nversion_code=${newCode}\nprevious_version_name=${currentName}\nprevious_version_code=${currentCode}\n`,
    );
}
