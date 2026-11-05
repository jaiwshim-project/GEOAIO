import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { copyFile, mkdir, mkdtemp, rm, symlink, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { createServer } from 'node:net';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const root = fileURLToPath(new URL('../', import.meta.url));
const nextBin = require.resolve('next/dist/bin/next');
const temporaryRoot = path.join(root, '.next-test-runs');
const validId = '5ac5fd01-3970-4c6f-b27d-1fc07f12aa9d';

// Use the real middleware and installed Next.js, but synthetic pages/session
// handling. Never load the application's .env files or overwrite its .next build.
const env = { NODE_ENV: 'production', NEXT_TELEMETRY_DISABLED: '1', SITE_ACCESS_PASSWORD: 'routing-test-only' };
for (const key of ['PATH', 'HOME', 'USERPROFILE', 'SystemRoot', 'TEMP', 'TMP', 'TMPDIR', 'CI']) {
  if (process.env[key]) env[key] = process.env[key];
}

function startNext(args, cwd) {
  const child = spawn(process.execPath, [nextBin, ...args], { cwd, env, stdio: ['ignore', 'pipe', 'pipe'] });
  let output = '';
  const append = data => { output = (output + data).slice(-200_000); };
  child.stdout.on('data', append);
  child.stderr.on('data', append);
  const done = new Promise((resolve, reject) => {
    child.once('error', reject);
    child.once('exit', (code, signal) => resolve({ code, signal }));
  });
  return { child, done, output: () => output };
}

async function freePort() {
  const probe = createServer();
  await new Promise((resolve, reject) => {
    probe.once('error', reject);
    probe.listen(0, '127.0.0.1', resolve);
  });
  const port = probe.address().port;
  await new Promise((resolve, reject) => probe.close(error => error ? reject(error) : resolve()));
  return port;
}

await mkdir(temporaryRoot, { recursive: true });
const fixture = await mkdtemp(path.join(temporaryRoot, 'blog-routing-'));
let running;
try {
  const files = {
    'package.json': JSON.stringify({ name: 'blog-routing-regression-fixture', private: true }),
    'next.config.mjs': `export default { turbopack: { root: ${JSON.stringify(root)} } };\n`,
    'tsconfig.json': JSON.stringify({ compilerOptions: { target: 'ES2017', lib: ['dom', 'esnext'], strict: true, noEmit: true, esModuleInterop: true, module: 'esnext', moduleResolution: 'bundler', jsx: 'react-jsx', skipLibCheck: true, paths: { '@/*': ['./*'] } }, include: ['**/*.ts', '**/*.tsx', '.next/types/**/*.ts'], exclude: ['node_modules'] }),
    'lib/supabase-middleware.ts': "import { NextResponse, type NextRequest } from 'next/server'; export async function updateSession(request: NextRequest) { void request; return NextResponse.next(); }\n",
    'app/layout.tsx': "import type { ReactNode } from 'react'; export default function Layout({ children }: { children: ReactNode }) { return <html><body>{children}</body></html>; }\n",
    'app/page.tsx': 'export default function Page() { return <main>Home fixture</main>; }\n',
    'app/blog/page.tsx': 'export default function Page() { return <main>Blog list fixture</main>; }\n',
    'app/blog/[id]/page.tsx': `import { notFound } from 'next/navigation';
export const revalidate = 3600;
export async function generateStaticParams() { return []; }
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  if ((await params).id !== '${validId}') notFound();
  return <article>Blog article fixture</article>;
}\n`,
    'app/blog/category/[slug]/page.tsx': `export const dynamic = 'force-dynamic';
export default async function Page({ params }: { params: Promise<{ slug: string }> }) {
  return <main>Category: {decodeURIComponent((await params).slug)}</main>;
}\n`,
    'app/generate/page.tsx': 'export default function Page() { return <main>Protected fixture</main>; }\n',
    'app/site-password/page.tsx': 'export default function Page() { return <main>Password fixture</main>; }\n',
    'public/fixture.svg': '<svg xmlns="http://www.w3.org/2000/svg" width="1" height="1"></svg>',
    'public/report.html': '<p>This fixture must remain blocked.</p>',
  };
  for (const [name, content] of Object.entries(files)) {
    const target = path.join(fixture, name);
    await mkdir(path.dirname(target), { recursive: true });
    await writeFile(target, content);
  }
  await copyFile(path.join(root, 'middleware.ts'), path.join(fixture, 'middleware.ts'));
  await symlink(path.join(root, 'node_modules'), path.join(fixture, 'node_modules'), 'junction');

  console.log('Building isolated production routing fixture...');
  running = startNext(['build', fixture], fixture);
  const built = await running.done;
  assert.equal(built.code, 0, running.output());
  console.log('Production fixture build passed.');

  const port = await freePort();
  running = startNext(['start', fixture, '--hostname', '127.0.0.1', '--port', String(port)], fixture);
  for (let i = 0; i < 300 && !running.output().includes('Ready in'); i += 1) {
    if (running.child.exitCode !== null) break;
    await new Promise(resolve => setTimeout(resolve, 100));
  }
  assert.ok(running.output().includes('Ready in'), running.output());
  const origin = `http://127.0.0.1:${port}`;
  const get = (pathname, options = {}) => fetch(`${origin}${pathname}`, {
    redirect: 'manual', signal: AbortSignal.timeout(15_000), ...options,
  });

  const invalid = ['/blog/%', '/blog/%2', '/blog/%GG', '/blog/%E0%A4%A', '/blog/%FF.svg', '/blog/%E0%A4%A.png', '/blog/%25', '/blog/%25GG', '/blog/%25E0%25A4%25A', '/blog/%25FF.svg', '/blog/category/%25'];
  for (const pathname of invalid) {
    const response = await get(pathname);
    assert.equal(response.status, 400, pathname);
    assert.equal(response.headers.get('cache-control'), 'no-store', pathname);
    assert.equal(await response.text(), 'Bad Request', pathname);
    console.log(`PASS 400/no-store: ${pathname}`);
  }
  const head = await get('/blog/%25', { method: 'HEAD' });
  assert.equal(head.status, 400);
  assert.equal(await head.text(), '');
  const rsc = await get('/blog/%25', { headers: { RSC: '1' } });
  assert.equal(rsc.status, 400);

  for (const [pathname, status] of [['/blog', 200], ['/blog/not-a-uuid', 404], ['/blog/%2525', 404], ['/blog/%252F', 404], ['/blog/category/it%2Dai%2Dcoding', 200], ['/blog/category/%ED%95%9C%EA%B8%80', 200], ['/blog/category/%2525', 200], ['/fixture.svg', 200], ['/report.html', 404]]) {
    const response = await get(pathname);
    assert.equal(response.status, status, pathname);
    console.log(`PASS ${status}: ${pathname}`);
  }
  for (let attempt = 0; attempt < 2; attempt += 1) {
    const response = await get(`/blog/${validId}`);
    assert.equal(response.status, 200);
    assert.ok((await response.text()).includes('Blog article fixture'));
    assert.ok(!response.headers.get('cache-control')?.includes('no-store'), 'valid posts must preserve caching');
  }
  const gated = await get('/generate?mode=test');
  assert.equal(gated.status, 307);
  const redirect = new URL(gated.headers.get('location'), origin);
  assert.equal(redirect.pathname, '/site-password');
  assert.equal(redirect.searchParams.get('next'), '/generate?mode=test');
  const allowed = await get('/generate', { headers: { cookie: 'site-auth=routing-test-only' } });
  assert.equal(allowed.status, 200);
  assert.ok(!running.output().includes('failed to decode param'), running.output());
  console.log('PASS valid-post caching, HEAD/RSC handling, password gate, and no decoder errors.');
} finally {
  if (running && running.child.exitCode === null) {
    running.child.kill('SIGTERM');
    const timer = setTimeout(() => running.child.kill('SIGKILL'), 5_000);
    await running.done.finally(() => clearTimeout(timer));
  }
  await rm(fixture, { recursive: true, force: true });
}
