// Copies the libraries LiveTest serves itself from node_modules into vendor/.
// Run by hand after an upgrade (npm install <pkg>@<version>, then npm run vendor):
// a copy, not a build step. Each script's name carries its version, which the
// JS runner shows, and the files that name one are rewritten to the new names.
import { copyFile, mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = dirname(fileURLToPath(import.meta.url));
const mod = p => resolve(ROOT, 'node_modules', p);
const versionOf = async pkg => JSON.parse(await readFile(mod(`${pkg}/package.json`), 'utf8')).version;

// name: the file's name in vendor/, without version; from: its file in the package
const SCRIPTS = [
  { name: 'js-yaml', pkg: 'js-yaml', from: 'dist/js-yaml.min.js' },
  { name: 'jasmine', pkg: 'jasmine-core', from: 'lib/jasmine-core/jasmine.js' },
  { name: 'mocha', pkg: 'mocha', from: 'mocha.js' },
  { name: 'chai', pkg: 'chai', from: 'chai.js' },
  // The UMD build: evaluated in a worker it defines the global `sinon`
  { name: 'sinon', pkg: 'sinon', from: 'pkg/sinon-no-sourcemaps.cjs' }
];
// The files that name a vendored script, with its version in the name
const USERS = ['index.html', 'src/code/js/worker.js'];

const FONTS = [
  { family: 'IBM Plex Sans', pkg: '@fontsource/ibm-plex-sans', file: 'ibm-plex-sans', weights: [400, 500, 600] },
  { family: 'IBM Plex Mono', pkg: '@fontsource/ibm-plex-mono', file: 'ibm-plex-mono', weights: [400, 500] }
];
// The fonts' Latin subset, as Google Fonts serves it
const LATIN = 'U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD';

// Everything here is written below, this script aside
for (const f of await readdir(OUT)) if (f !== 'update.mjs') await rm(resolve(OUT, f), { recursive: true });
await mkdir(resolve(OUT, 'fonts'), { recursive: true });
await mkdir(resolve(OUT, 'licenses'), { recursive: true });

const names = {};
for (const s of SCRIPTS){
  const v = await versionOf(s.pkg);
  names[s.name] = `${s.name}-${v}.js`;
  await copyFile(mod(`${s.pkg}/${s.from}`), resolve(OUT, names[s.name]));
  await copyFile(mod(`${s.pkg}/LICENSE`), resolve(OUT, 'licenses', `${s.name}.txt`));
}

const faces = [];
for (const f of FONTS){
  for (const w of f.weights){
    const file = `${f.file}-latin-${w}-normal.woff2`;
    await copyFile(mod(`${f.pkg}/files/${file}`), resolve(OUT, 'fonts', file));
    faces.push(`@font-face{font-family:"${f.family}";font-style:normal;font-weight:${w};font-display:swap;src:url("fonts/${file}") format("woff2");unicode-range:${LATIN}}`);
  }
  await copyFile(mod(`${f.pkg}/LICENSE`), resolve(OUT, 'licenses', `${f.file}.txt`));
}
await writeFile(resolve(OUT, 'fonts.css'),
  `/* IBM Plex (OFL-1.1), Latin subset, from @fontsource. Written by vendor/update.mjs. */\n${faces.join('\n')}\n`);

for (const user of USERS){
  const path = resolve(ROOT, user);
  let text = await readFile(path, 'utf8');
  for (const [name, file] of Object.entries(names))
    text = text.replace(new RegExp(`\\b${name}-\\d+\\.\\d+\\.\\d+[^/'"\\s]*\\.js`, 'g'), file);
  await writeFile(path, text);
}
console.log(`vendor/: ${Object.values(names).join(', ')}, fonts.css`);
