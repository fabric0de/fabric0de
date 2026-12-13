import { execFileSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { createServer } from 'node:http';
import { createInterface } from 'node:readline/promises';

const repo = 'fabric0de/fabric0de';
const redirect_uri = 'http://127.0.0.1:3000/callback';
const scopes = ['user-read-currently-playing', 'user-read-recently-played'];
const state = randomBytes(32).toString('hex');

function hidden(label) {
  console.log(label + ' (입력 내용은 화면에 표시되지 않습니다)');
  const value = execFileSync(
    '/bin/bash',
    ['-c', 'IFS= read -rs value && printf "%s" "$value"'],
    { stdio: ['inherit', 'pipe', 'inherit'], encoding: 'utf8' }
  ).trim();
  if (!value) throw Error('Empty value');
  return value;
}

async function authorize(client_id) {
  const params = new URLSearchParams({
    client_id,
    response_type: 'code',
    redirect_uri,
    scope: scopes.join(' '),
    state,
  });
  const server = createServer();
  let timer;
  try {
    return await new Promise((resolve, reject) => {
      server.on('error', reject);
      server.on('request', (req, res) => {
        res.setHeader('Cache-Control', 'no-store');
        res.setHeader('Referrer-Policy', 'no-referrer');
        const url = new URL(req.url, redirect_uri);
        if (
          req.headers.host !== '127.0.0.1:3000' ||
          url.pathname !== '/callback' ||
          url.searchParams.get('state') !== state
        ) {
          res.writeHead(400).end('Invalid request');
          return;
        }
        const code = url.searchParams.get('code');
        res.end('Return to your terminal. You can close this tab.');
        if (!code) reject(Error('Authorization declined'));
        else resolve(code);
      });
      timer = setTimeout(() => reject(Error('Timeout')), 180000);
      server.listen(3000, '127.0.0.1', () => {
        try {
          execFileSync('open', [
            'https://accounts.spotify.com/authorize?' + params,
          ]);
        } catch (error) {
          reject(error);
        }
      });
    });
  } finally {
    clearTimeout(timer);
    server.close();
    server.closeAllConnections();
  }
}

async function connect() {
  const prompt = createInterface({
    input: process.stdin,
    output: process.stdout,
  });
  try {
    const answer = await prompt.question(
      repo +
        ' Actions 비밀값 3개를 저장하거나 덮어쓸까요? 프로필 갱신 시 곡명, 아티스트, 앨범 커버와 갱신 시각이 공개 기록에 남습니다. (y/N) '
    );
    if (!/^(y|yes)$/i.test(answer.trim())) {
      console.log('저장을 취소했습니다. 계정 연결을 시작하지 않았습니다.');
      return;
    }
  } finally {
    prompt.close();
  }
  const id = hidden('Spotify Client ID');
  const secret = hidden('Spotify Client Secret');
  const code = await authorize(id);
  const response = await fetch('https://accounts.spotify.com/api/token', {
    method: 'POST',
    signal: AbortSignal.timeout(15000),
    headers: {
      Authorization:
        'Basic ' + Buffer.from(id + ':' + secret).toString('base64'),
    },
    body: new URLSearchParams({
      grant_type: 'authorization_code',
      code,
      redirect_uri,
    }),
  });
  if (!response.ok) throw Error('Token exchange failed');
  const token = await response.json();
  if (
    !token.refresh_token ||
    !scopes.every((scope) => token.scope?.split(' ').includes(scope))
  )
    throw Error('Missing scope');
  for (const [name, input] of Object.entries({
    SPOTIFY_CLIENT_ID: id,
    SPOTIFY_CLIENT_SECRET: secret,
    SPOTIFY_REFRESH_TOKEN: token.refresh_token,
  })) {
    execFileSync('gh', ['secret', 'set', name, '--repo', repo], {
      input,
      stdio: ['pipe', 'ignore', 'inherit'],
    });
  }
  console.log('저장 완료. 다음 프로필 갱신부터 적용됩니다.');
}
connect().catch(() => {
  console.error(
    '연결을 완료하지 못했습니다. 앱 설정과 포트 3000, GitHub CLI 권한을 확인하고 다시 실행하세요.'
  );
  process.exitCode = 1;
});
