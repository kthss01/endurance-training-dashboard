import { copyFile, mkdir, readdir, writeFile } from 'node:fs/promises';

const source = new URL('../pages-public/', import.meta.url);
const output = new URL('../.pages-output/', import.meta.url);
// 검토한 화면 파일만 배포한다. 새 파일은 이름을 하나씩 추가한다(합성 데이터 sample-data.js는 넣지 않는다).
const allowed = [
  'detail.js', 'index.html', 'tokens.css', 'dashboard.css',
  'app.css', 'daily.css', 'views.js', 'shell.js', 'report.js',
  'components.js', 'components.css',
  'effects.js', 'effects.css',
  'meal-buddy.js',
  'scenes.js', 'scenes.css',
  'race.js', 'race-scenes.js', 'brevet.js', 'race-snaps.js', 'race.css',
];
const entries = await readdir(source, { withFileTypes: true });
if (entries.length !== allowed.length ||
    entries.some(entry => !entry.isFile() || !allowed.includes(entry.name))) {
  throw new Error('공개 폴더에는 검토한 화면 파일만 둘 수 있습니다.');
}

const config = process.env.FIREBASE_WEB_CONFIG ? JSON.parse(process.env.FIREBASE_WEB_CONFIG) : null;
const keys = ['apiKey', 'authDomain', 'projectId', 'appId'];
if (config !== null && (typeof config !== 'object' || Array.isArray(config) ||
    !keys.every(key => typeof config[key] === 'string' && config[key].trim()) ||
    Object.keys(config).some(key => !keys.includes(key)))) {
  throw new Error('Firebase 웹 설정에는 apiKey, authDomain, projectId, appId만 입력하세요.');
}

await mkdir(output);
for (const name of allowed) await copyFile(new URL(name, source), new URL(name, output));
await writeFile(new URL('firebase-config.json', output), JSON.stringify(config));
