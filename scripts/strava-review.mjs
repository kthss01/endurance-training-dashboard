import { randomBytes, sign } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { createInterface } from 'node:readline/promises';
import { pathToFileURL } from 'node:url';

const day = 86_400_000;
const koreaOffset = 9 * 3_600_000;
const callback = 'http://localhost/strava-callback';
const { env } = process;

export function weekRange(input, now = new Date()) {
  const today = new Date(now.getTime() + koreaOffset);
  const daysSinceMonday = (today.getUTCDay() + 6) % 7;
  const previousMonday = new Date(Date.UTC(
    today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate() - daysSinceMonday - 7,
  )).toISOString().slice(0, 10);
  const monday = input || previousMonday;
  const midnightUtc = new Date(monday + 'T00:00:00Z');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(monday) || !Number.isFinite(+midnightUtc)
      || midnightUtc.toISOString().slice(0, 10) !== monday || midnightUtc.getUTCDay() !== 1) {
    throw new Error('검토 시작일은 YYYY-MM-DD 형식의 월요일이어야 합니다.');
  }
  const start = +midnightUtc - koreaOffset;
  if (start > +now) throw new Error('아직 시작하지 않은 주는 조회할 수 없습니다.');
  return { monday, start, end: start + 7 * day };
}

function requireValue(name) {
  if (!env[name]) throw new Error(name + ' 설정이 필요합니다.');
  return env[name];
}

async function apiJson(service, url, options) {
  let response;
  try {
    response = await fetch(url, {
      ...options,
      signal: AbortSignal.timeout(20_000),
    });
  } catch {
    throw new Error(service + '에 연결하지 못했습니다.');
  }
  if (!response.ok) throw new Error(service + ' API 요청 실패 (HTTP ' + response.status + ').');
  return response.json();
}

const stravaJson = (path, options) => apiJson('Strava', 'https://www.strava.com' + path, options);

async function requestToken(parameters) {
  const token = await stravaJson('/oauth/token', {
    method: 'POST',
    body: new URLSearchParams({
      client_id: requireValue('STRAVA_CLIENT_ID'),
      client_secret: requireValue('STRAVA_CLIENT_SECRET'),
      ...parameters,
    }),
  });
  if (!token.access_token || !token.refresh_token) throw new Error('Strava 토큰 응답이 올바르지 않습니다.');
  return token;
}

async function tokenStore() {
  const resource = requireValue('STRAVA_TOKEN_SECRET');
  if (!/^projects\/[\w-]+\/secrets\/[\w-]+$/.test(resource)) {
    throw new Error('STRAVA_TOKEN_SECRET은 projects/PROJECT_ID/secrets/SECRET_ID 형식이어야 합니다.');
  }
  const credentials = JSON.parse(env.GOOGLE_APPLICATION_CREDENTIALS
    ? await readFile(env.GOOGLE_APPLICATION_CREDENTIALS, 'utf8')
    : requireValue('STRAVA_GOOGLE_CREDENTIALS'));
  const tokenUrl = 'https://oauth2.googleapis.com/token';
  const issued = Math.floor(Date.now() / 1000);
  const encode = (value) => Buffer.from(JSON.stringify(value)).toString('base64url');
  const claims = encode({
    iss: credentials.client_email, aud: tokenUrl, iat: issued, exp: issued + 600,
    scope: 'https://www.googleapis.com/auth/cloud-platform',
  });
  const unsigned = encode({ alg: 'RS256', typ: 'JWT' }) + '.' + claims;
  const assertion = unsigned + '.' + sign('RSA-SHA256', Buffer.from(unsigned), credentials.private_key)
    .toString('base64url');
  const googleToken = await apiJson('Google 인증', tokenUrl, {
    method: 'POST',
    body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion }),
  });
  const endpoint = 'https://secretmanager.googleapis.com/v1/' + resource;
  const headers = { Authorization: 'Bearer ' + googleToken.access_token };
  return {
    async load() {
      const secret = await apiJson('Secret Manager', endpoint + '/versions/latest:access', { headers });
      if (!secret.payload?.data) throw new Error('Strava 최초 승인이 필요합니다.');
      return Buffer.from(secret.payload.data, 'base64').toString('utf8');
    },
    async save(token) {
      await apiJson('Secret Manager', endpoint + ':addVersion', {
        method: 'POST',
        headers: { ...headers, 'Content-Type': 'application/json' },
        body: JSON.stringify({ payload: { data: Buffer.from(token).toString('base64') } }),
      });
    },
  };
}

async function authorize(includePrivate) {
  const store = await tokenStore();
  requireValue('STRAVA_CLIENT_SECRET');
  const scope = includePrivate ? 'activity:read_all' : 'activity:read';
  const state = randomBytes(24).toString('hex');
  const query = new URLSearchParams({
    client_id: requireValue('STRAVA_CLIENT_ID'),
    redirect_uri: callback,
    response_type: 'code',
    approval_prompt: 'force',
    scope,
    state,
  });
  console.log('브라우저에서 아래 주소를 열고 Strava 권한을 승인하세요.');
  console.log('https://www.strava.com/oauth/authorize?' + query);
  const terminal = createInterface({ input: process.stdin, output: process.stdout });
  let returned;
  try {
    const address = await terminal.question('이동한 localhost 주소를 이 터미널에 붙여 넣으세요. ');
    try {
      returned = new URL(address.trim());
    } catch {
      throw new Error('브라우저 주소를 확인하세요.');
    }
  } finally {
    terminal.close();
  }
  const { searchParams } = returned;
  const code = searchParams.get('code');
  if (returned.origin + returned.pathname !== callback || searchParams.get('state') !== state || !code
      || !searchParams.get('scope')?.split(/[\s,]+/).includes(scope)) {
    throw new Error('승인 주소, 상태값 또는 활동 읽기 권한을 확인하세요.');
  }
  const token = await requestToken({ grant_type: 'authorization_code', code });
  await store.save(token.refresh_token);
  console.log('Secret Manager에 Strava 갱신 토큰을 등록했습니다.');
}

async function fetchActivities(accessToken, { start, end }) {
  const activities = new Map();
  for (let page = 1; ; page++) {
    const query = new URLSearchParams({
      after: start / 1000 - 1, before: end / 1000, page, per_page: 100,
    });
    const batch = await stravaJson('/api/v3/athlete/activities?' + query, {
      headers: { Authorization: 'Bearer ' + accessToken },
    });
    if (!Array.isArray(batch)) throw new Error('Strava 활동 목록 응답이 올바르지 않습니다.');
    if (!batch.length) break;
    for (const activity of batch) {
      const time = Date.parse(activity.start_date);
      if (!Number.isSafeInteger(activity.id) || activity.id < 1 || !Number.isFinite(time)) {
        throw new Error('활동 ID 또는 시작 시각을 읽을 수 없습니다.');
      }
      if (time >= start && time < end) activities.set(activity.id, activity);
    }
  }
  return [...activities.values()].sort((a, b) => Date.parse(a.start_date) - Date.parse(b.start_date));
}

const escapeHtml = (value) => String(value ?? '').replace(/[&<>"']/g, (char) => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
})[char]);
const koreanDateTime = new Intl.DateTimeFormat('sv-SE', {
  timeZone: 'Asia/Seoul', dateStyle: 'short', timeStyle: 'short',
});
const sports = {
  Run: '러닝', TrailRun: '트레일러닝', VirtualRun: '가상 러닝', Swim: '수영',
  Ride: '자전거', VirtualRide: '실내 자전거', EBikeRide: '전기자전거',
};

export function renderReview(week, activities) {
  const sunday = new Date(week.end + koreaOffset - day).toISOString().slice(0, 10);
  const rows = activities.map((activity) => {
    const sport = activity.sport_type ?? activity.type ?? '';
    const fields = [
      koreanDateTime.format(new Date(activity.start_date)),
      Object.hasOwn(sports, sport) ? sports[sport] : sport,
      activity.name,
      Number.isFinite(activity.distance) ? (activity.distance / 1000).toFixed(2) : '',
      activity.moving_time, activity.elapsed_time, activity.average_heartrate,
    ];
    return '<tr>' + fields.map((value) => '<td>' + escapeHtml(value) + '</td>').join('')
      + '<td><a href="https://www.strava.com/activities/' + escapeHtml(activity.id)
      + '">View on Strava</a></td></tr>';
  });
  const table = rows.length
    ? '<table><thead><tr><th>시작 (한국 시간)</th><th>종목</th><th>운동</th><th>거리 (km)</th>'
      + '<th>이동 시간 (초)</th><th>경과 시간 (초)</th><th>평균 심박수</th><th>원본</th></tr></thead>'
      + '<tbody>' + rows.join('') + '</tbody></table>'
    : '<p>이 기간에 조회된 Strava 활동이 없습니다.</p>';
  return '<!doctype html><html lang="ko"><head><meta charset="utf-8">'
    + '<meta name="viewport" content="width=device-width, initial-scale=1"><title>Strava 주간 검토</title>'
    + '<style>body{font:16px system-ui;margin:2rem;color:#202124}main{overflow-x:auto}'
    + 'table{border-collapse:collapse}td,th{text-align:left;padding:.6rem;border-bottom:1px solid #ddd}'
    + 'a{color:#b43206}</style></head><body><main><h1>Strava 주간 검토</h1><p>'
    + week.monday + ' ~ ' + sunday + '</p>'
    + '<p>Google 운동 기록을 옆에 열고 일치하는 활동을 대조하세요.</p>'
    + table + '</main></body></html>';
}

export async function review() {
  const week = weekRange(env.STRAVA_WEEK_START?.trim());
  const store = await tokenStore();
  const refreshToken = await store.load();
  const token = await requestToken({ grant_type: 'refresh_token', refresh_token: refreshToken });
  if (token.refresh_token !== refreshToken) {
    try {
      await store.save(token.refresh_token);
    } catch {
      // 일시 오류에 한 번 더 저장한다. 중복 저장되더라도 같은 토큰이 최신 값이 된다.
      await store.save(token.refresh_token);
    }
  }
  const activities = await fetchActivities(token.access_token, week);
  await writeFile('strava-weekly-review.html', renderReview(week, activities));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [, , command, flag] = process.argv;
  try {
    if (command === 'authorize') await authorize(flag === '--include-private');
    else await review();
  } catch (error) {
    console.error(error instanceof SyntaxError ? 'JSON 설정 또는 API 응답을 읽을 수 없습니다.' : error.message);
    process.exitCode = 1;
  }
}
