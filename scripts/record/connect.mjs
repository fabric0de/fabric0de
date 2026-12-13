import { execFileSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { createServer } from 'node:http';
import { createInterface } from 'node:readline/promises';

import {
  mkdtempSync,
  writeFileSync,
  unlinkSync,
  rmdirSync,
  existsSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
const worker = 'fabric0de-fm';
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
      worker +
        ' Worker에 Spotify 인증 정보 3개를 저장하고 배포할까요? 현재 또는 마지막 곡과 커버가 공개됩니다. (y/N) '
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
  const dir = mkdtempSync(join(tmpdir(), 'cassette-'));
  const file = join(dir, 'secrets.json');
  try {
    writeFileSync(
      file,
      JSON.stringify({
        SPOTIFY_CLIENT_ID: id,
        SPOTIFY_CLIENT_SECRET: secret,
        SPOTIFY_REFRESH_TOKEN: token.refresh_token,
      }),
      { mode: 0o600, flag: 'wx' }
    );
    execFileSync(
      'cf',
      [
        'deploy',
        '--prebuilt',
        '--worker',
        worker,
        '--no-provision',
        '--secrets-file',
        file,
      ],
      { stdio: ['ignore', 'ignore', 'pipe'] }
    );
  } finally {
    if (existsSync(file)) unlinkSync(file);
    rmdirSync(dir);
  }
  console.log('Cloudflare Workers Secrets 저장 및 배포 완료.');
}
connect().catch(() => {
  console.error(
    '연결을 완료하지 못했습니다. 앱 설정, 포트 3000, cf 로그인 및 배포 권한을 확인하세요.'
  );
  process.exitCode = 1;
});
