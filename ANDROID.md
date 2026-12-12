# Android test builds

- Install the ARM64 APK on Android 9 or later. Look for **webOS Dev Manager Test**.
- Allow local network access when Android asks. Connect the phone and TV to the same network.
- The package is `io.github.danzig666.devmanager.test`. It keeps its own saved TVs. Add them once, then install newer test APKs over this one to keep them.
- Use only trusted downloads. This build uses the public Android Open Source Project test key, so anyone can sign a compatible update. Never use this key for production.
- The certificate SHA-256 fingerprint is `a40da80a59d170caa950cf15c18c454d47a39b26989d8b640ecd745ba71bf5dc`.

## GitHub Actions

- **Android APK** builds on pushes to `main` and `android-stabilization`. Download the APK and SHA-256 checksum from the `android-arm64` artifact.
- Push an `android-v*` tag or select **Publish a GitHub prerelease** in a manual run to publish the APK and checksum. Manual dispatch is available after the workflow reaches the default branch.
- Add a new section at the top of [the Android changelog](CHANGELOG.android.md) before tagging. Begin each change with a dash. The workflow copies the first section's bullets to the release notes.
- Build 1 is the initial local test. CI uses the workflow run number plus one. Preserve the workflow file, package ID and signing certificate to keep updates compatible.

## Local build

Use Node 24, JDK 21, Rust stable with the aarch64-linux-android target, and the SDK and NDK versions in [the workflow](.github/workflows/android.yml). Set ANDROID_HOME and NDK_HOME and put the NDK LLVM bin directory on PATH. Set ANDROID_BUILD_NUMBER to the next version code for a local update.

```bash
npm ci
npm test
npm run tauri android init -- --ci
node scripts/android-test-config.mjs
npm run tauri android build -- --ci --apk --target aarch64 --features vendored-openssl
bash scripts/sign-android-test.sh src-tauri/gen/android/app/build/outputs/apk/universal/release/*-release-unsigned.apk webOS-Dev-Manager-arm64.apk
```

## Phone checks

- Add a TV, disable its key server, change its description and rename it. Check the saved address after restarting.
- Try a duplicate name, a wrong address and a disconnected TV. Check the error and retry after reconnecting.
- Switch TVs in Apps and Info. Test a local IPK, a screenshot on a rooted TV, and a file upload from the Android picker.
- Open folders, press Back, select multiple files, and verify a failed download can be retried once.
- Rotate with the terminal keyboard open and send Ctrl+C. Return from the background and check the active TV.
- On a rooted TV, start and stop ls-monitor, save a JSON Lines file and reopen it.
