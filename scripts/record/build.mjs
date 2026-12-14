import { build } from 'esbuild';
import { writeFileSync } from 'node:fs';
const root = '.cloudflare/output/v1';
const dir = root + '/workers/default';
await build({
  entryPoints: ['scripts/record/worker.ts'],
  bundle: true,
  platform: 'neutral',
  format: 'esm',
  external: ['node:*'],
  target: 'es2022',
  outfile: dir + '/bundle/index.js',
});
writeFileSync(
  root + '/config.json',
  JSON.stringify({ buildContext: { isPreview: false } })
);
writeFileSync(
  dir + '/worker.config.json',
  JSON.stringify({
    name: 'fabric0de-fm',
    compatibilityDate: '2026-12-13',
    compatibilityFlags: ['nodejs_compat'],
    workersDev: false,
    previewUrls: false,
    env: { MUSIC: { type: 'kv', id: '7b5ba54d06704afca4170d0b1845c5a9' } },
    triggers: [{ type: 'scheduled', schedule: '*/2 * * * *' }],
    observability: {
      enabled: true,
      redactQueryString: true,
      logs: { enabled: true, invocationLogs: false, headSamplingRate: 0.05 },
      traces: { enabled: true, headSamplingRate: 0.001 },
    },
    manifest: {
      type: 'complete',
      mainModule: 'index.js',
      modules: { 'index.js': { type: 'esm' } },
    },
  })
);
