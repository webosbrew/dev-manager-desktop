#!/usr/bin/env node
// Keep the newest <release> in the Flatpak AppStream metainfo in step with
// package.json. Flatpak and Flathub show that entry as the app version.
//
//   node scripts/metainfo-release.mjs          add an entry for the current version
//   node scripts/metainfo-release.mjs --check  fail if the newest entry is not it
//
// `npm version` runs the first form through the "version" lifecycle script, so
// the entry lands in the release commit.
import {readFileSync, writeFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';

const root = new URL('..', import.meta.url);
const metainfoPath = fileURLToPath(new URL('flatpak/org.webosbrew.devman.metainfo.xml', root));
const {version} = JSON.parse(readFileSync(new URL('package.json', root), 'utf8'));

const metainfo = readFileSync(metainfoPath, 'utf8');
const releases = [...metainfo.matchAll(/<release\s+version="([^"]+)"/g)].map(match => match[1]);

if (process.argv.includes('--check')) {
    if (releases[0] !== version) {
        console.error(`${metainfoPath}: newest <release> is ${releases[0] ?? 'missing'}, package.json is ${version}.`
            + ' Run `node scripts/metainfo-release.mjs` to add it.');
        process.exit(1);
    }
    console.log(`metainfo newest release matches package.json (${version})`);
    process.exit(0);
}

if (releases.includes(version)) {
    console.log(`metainfo already has a release entry for ${version}`);
    process.exit(0);
}

const opening = metainfo.match(/^([ \t]*)<releases>\r?\n/m);
if (!opening) {
    throw new Error(`${metainfoPath}: no <releases> element`);
}
const indent = opening[1];
const date = new Date().toISOString().slice(0, 10);
const entry = `${indent}  <release version="${version}" date="${date}">\n`
    + `${indent}    <url>https://github.com/webosbrew/dev-manager-desktop/releases/tag/v${version}</url>\n`
    + `${indent}  </release>\n`;
const at = opening.index + opening[0].length;
writeFileSync(metainfoPath, metainfo.slice(0, at) + entry + metainfo.slice(at));
console.log(`added metainfo release entry ${version} (${date})`);
