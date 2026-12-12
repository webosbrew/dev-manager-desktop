// Run after Tauri generates the Android project. Keep the upstream app installed independently.
import {readFileSync, writeFileSync} from 'node:fs';

const gradle = 'src-tauri/gen/android/app/build.gradle.kts';
const code = Number(process.env.ANDROID_BUILD_NUMBER || 1);
if (!Number.isSafeInteger(code) || code < 1 || code > 2100000000) throw Error('Invalid Android build number');
const config = readFileSync(gradle, 'utf8')
  .replace(/applicationId = ".*"/, 'applicationId = "io.github.danzig666.devmanager.test"')
  .replace(/versionCode = .*/, 'versionCode = ' + code);
if (!config.includes('applicationId = "io.github.danzig666.devmanager.test"') || !config.includes('versionCode = ' + code)) {
  throw Error('Unexpected Tauri Android template');
}
writeFileSync(gradle, config);
const strings = 'src-tauri/gen/android/app/src/main/res/values/strings.xml';
writeFileSync(strings, readFileSync(strings, 'utf8').replaceAll('"webOS Dev Manager"', '"webOS Dev Manager Test"'));
