# Automated Android release

The **Release Android** workflow (`.github/workflows/release-android.yml`) builds a signed
Android App Bundle and uploads it to Google Play. It is manual-only (`workflow_dispatch`) and
safe by default: **internal track + draft status**, so nothing reaches production users unless
you deliberately choose otherwise.

For the fully manual process (Android Studio on a Mac), see [RELEASE.md](./RELEASE.md).

## How the Android build works

- The app is a **Capacitor** wrapper (`capacitor.config.ts`, appId `com.fivehundredscorer.app`)
  around the Vite web build in `dist/`. It is not a TWA/Bubblewrap project.
- `npm run build` -> `npx cap sync android` -> `./gradlew bundleRelease` in `android/`
  produces `android/app/build/outputs/bundle/release/app-release.aab`.
- **`versionCode` and `versionName` live in exactly one place:** `defaultConfig` in
  `android/app/build.gradle`. (`package.json`'s `"version": "0.0.0"` is unrelated.)
- **Signing:** `android/app/build.gradle` reads `android/keystore.properties` (git-ignored; keys
  `storeFile`, `storePassword`, `keyAlias`, `keyPassword`) for the `release` signing config.
  The workflow generates that file from GitHub secrets at build time and deletes it afterwards.
- Toolchain: JDK 21 (required by the Capacitor 8 / Gradle config), Node 22 (the Capacitor 8 CLI requires >=22), and the Android SDK
  preinstalled on GitHub-hosted `ubuntu-latest` runners.

## One-time setup

> Google Play requires the **first upload of an app to be done manually** in Play Console.
> That has already been done for this app, so the automation can be used straight away.

### 1. Create the Play Console service account

1. In [Google Cloud Console](https://console.cloud.google.com/), pick (or create) a project and
   enable the **Google Play Android Developer API** (APIs & Services > Library).
2. IAM & Admin > Service Accounts > **Create service account** (e.g. `play-release`). No
   Cloud IAM roles are needed.
3. Open the new account > **Keys** > Add key > Create new key > **JSON**. A `.json` file
   downloads. Treat it as a secret.
4. In [Play Console](https://play.google.com/console/) > **Users and permissions** > Invite new
   users, enter the service account's email (`...@<project>.iam.gserviceaccount.com`), and grant
   access to **this app only** with at least these app permissions:
   - **Release to testing tracks** (enough for internal/closed/open tracks; use this while
     you only need the default internal track)
   - **Release to production, exclude devices, and use Play App Signing** (only if you want
     the workflow to publish to the production track)
   - **Manage store presence** is not required.

   Permission changes can take a few minutes (occasionally longer) to take effect.

### 2. Get the upload keystore as base64

Use the same upload keystore that Luke already signs releases with (the one referenced by
`android/keystore.properties` locally):

```bash
# macOS
base64 -i /path/to/upload.keystore | pbcopy
# Linux
base64 -w0 /path/to/upload.keystore
```

Paste the single-line output as the secret value. The alias, store password and key password
are the values in the local `android/keystore.properties` (`keyAlias`, `storePassword`,
`keyPassword`). Never commit the keystore or that file (both are git-ignored).

### 3. Add the GitHub secrets

Repository > Settings > Secrets and variables > Actions > **New repository secret**, or with the
CLI:

```bash
gh secret set ANDROID_KEYSTORE_BASE64 < <(base64 -w0 /path/to/upload.keystore)   # macOS: base64 -i FILE
gh secret set ANDROID_KEYSTORE_PASSWORD
gh secret set ANDROID_KEY_ALIAS
gh secret set ANDROID_KEY_PASSWORD
gh secret set PLAY_SERVICE_ACCOUNT_JSON < /path/to/service-account.json
```

| Secret                      | Value                                                      |
| --------------------------- | ---------------------------------------------------------- |
| `ANDROID_KEYSTORE_BASE64`   | Base64 of the upload keystore file                         |
| `ANDROID_KEYSTORE_PASSWORD` | Keystore (store) password                                  |
| `ANDROID_KEY_ALIAS`         | Key alias inside the keystore                              |
| `ANDROID_KEY_PASSWORD`      | Password for that key (same as store password for PKCS12)  |
| `PLAY_SERVICE_ACCOUNT_JSON` | Full contents of the service account's JSON key file       |

The workflow checks all of these up front and fails with a clear error naming any that are
missing (`PLAY_SERVICE_ACCOUNT_JSON` is not required for a dry run).

### 4. Repository settings

- The workflow commits the version bump to `main` and pushes a tag using the built-in
  `GITHUB_TOKEN`. If `main` has branch protection or a ruleset requiring PRs/status checks, the
  push will be rejected and the run fails **before** anything is uploaded to Play. Either allow
  GitHub Actions to bypass the rule for `main`, or do the bump through a PR instead.
- Settings > Actions > General > Workflow permissions must allow the workflow to request
  `contents: write` (the workflow declares it itself; an org policy forcing read-only tokens
  would block it).

## Triggering a release

Run it from the `main` branch. The workflow refuses to run from any other ref.

### Actions UI

Actions > **Release Android** > **Run workflow** > branch `main`, then fill in:

| Input                  | Default    | Meaning                                                                                       |
| ---------------------- | ---------- | --------------------------------------------------------------------------------------------- |
| `version_name`         | (empty)    | Explicit `versionName`, e.g. `1.6` or `1.6.1`. If empty, `bump_type` is used.                  |
| `bump_type`            | `minor`    | `patch` 1.5 -> 1.5.1, `minor` 1.5 -> 1.6, `major` 1.5 -> 2.0. Ignored if `version_name` set.   |
| `version_code`         | (empty)    | Explicit `versionCode`. Empty = current + 1. Must exceed every code ever uploaded to Play.     |
| `track`                | `internal` | `internal`, `alpha` (closed), `beta` (open), `production`.                                     |
| `status`               | `draft`    | `draft`, `completed`, `inProgress` (needs `user_fraction`), `halted`.                          |
| `user_fraction`        | (empty)    | Staged rollout fraction for `inProgress`, e.g. `0.1`.                                          |
| `release_notes`        | (empty)    | "What's new" text, max 500 chars. Empty = no Play notes; GitHub Release gets generated notes.  |
| `release_notes_locale` | `en-US`    | Play locale for the notes; must be a language enabled on the store listing.                    |
| `dry_run`              | `false`    | Check, bump in the runner only, build and sign the AAB, attach it as a run artifact. No commit, tag, Play upload or GitHub Release. |

### gh CLI

Safe default (next minor version, internal track, draft):

```bash
gh workflow run release-android.yml --ref main
```

Explicit version with notes:

```bash
gh workflow run release-android.yml --ref main \
  -f version_name=1.6 \
  -f track=internal \
  -f status=draft \
  -f release_notes="Bug fixes and improvements."
```

Bump type and explicit versionCode:

```bash
gh workflow run release-android.yml --ref main -f bump_type=patch -f version_code=12
```

Rehearse without releasing anything (builds and signs, uploads the AAB only as a run artifact):

```bash
gh workflow run release-android.yml --ref main -f dry_run=true
```

Watch it:

```bash
gh run watch "$(gh run list --workflow=release-android.yml --limit 1 --json databaseId --jq '.[0].databaseId')"
```

### What the workflow does

1. Verifies it is on `main`, that all secrets are present, and that the inputs are valid.
2. Runs `npm run lint`, `typecheck`, `test` and `build`.
3. Bumps `versionCode`/`versionName` in `android/app/build.gradle` (`scripts/bump-android-version.mjs`)
   and refuses to continue if the tag `vX.Y` already exists.
4. Decodes the keystore, writes `android/keystore.properties`, runs `npx cap sync android` and
   `./gradlew bundleRelease`, then checks the AAB is signed with the configured keystore. The AAB
   is saved as the `android-release-aab` run artifact (30 days).
5. Commits the bump to `main` (`chore(android): bump version to X.Y (versionCode N)`), creates the
   annotated tag `vX.Y`, and pushes both atomically.
6. Uploads the AAB to Google Play on the chosen track and status, with the release notes.
7. Creates a GitHub Release for the tag with the AAB attached.
8. Deletes the keystore and `keystore.properties` from the runner.

The bump is committed before the Play upload on purpose: if the push is rejected (e.g. branch
protection) nothing has reached Play, and `main` always reflects what was uploaded.

### Running the bump locally

The same script the workflow uses:

```bash
npm run android:bump -- --bump minor                     # 1.5 -> 1.6, versionCode +1
npm run android:bump -- --version-name 2.0 --version-code 20
npm run android:bump -- --bump patch --dry-run           # print only, change nothing
```

It edits only `android/app/build.gradle`; review and commit the diff yourself.

## Promoting internal to production

Preferred (no rebuild, the exact tested bits go live):

1. Play Console > your app > **Testing > Internal testing** > release history > pick the release.
2. **Promote release** > **Production**.
3. Review the release notes, optionally choose a **staged rollout** percentage, then **Start
   rollout to Production**.

If the release was uploaded as `draft`, open it in the track it was uploaded to, click **Edit
release** (or **Review release**) > **Save** > **Send changes for review / Roll out** first.

Alternatively, run the workflow with `track=production` (and `status=inProgress` plus
`user_fraction=0.1` for a staged rollout, or `status=completed` to roll out to everyone). That
builds a **new** versionCode and uploads a new bundle rather than promoting the tested one.

## Troubleshooting

- **`Missing required repository secrets`**: add the named secrets (see above).
- **`Could not open the keystore ...`**: wrong keystore base64, store password, or alias.
- **`versionCode ... has already been used`** from Play: the Play Console remembers every code
  ever uploaded, even for unpublished builds. Re-run with a higher `version_code` (the earlier
  run already pushed its bump commit and tag, so also give a new `version_name`).
- **Play upload failed after the tag was pushed**: the signed AAB is in the run's
  `android-release-aab` artifact (and the commit/tag are already on `main`). Fix the cause, then
  either upload that AAB by hand in Play Console, or delete the tag/GitHub Release, revert the
  bump commit, and re-run.
- **Push rejected**: see "Repository settings" above.
- **`The caller does not have permission` / 403 from Play**: the service account is missing app
  permissions in Play Console (see step 1.4), or the change hasn't propagated yet.
- **Unknown locale / release notes rejected**: use a `release_notes_locale` that your store
  listing supports.
