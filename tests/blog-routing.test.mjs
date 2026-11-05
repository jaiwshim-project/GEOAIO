import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { test } from 'node:test';
import vm from 'node:vm';
import ts from 'typescript';

const require = createRequire(import.meta.url);
const { NextRequest, NextResponse } = require('next/server');
const { unstable_doesMiddlewareMatch } = require('next/experimental/testing/server');
const { getRouteRegex } = require('next/dist/shared/lib/router/utils/route-regex');
const { getRouteMatcher } = require('next/dist/shared/lib/router/utils/route-matcher');

// Load the real middleware, replacing only session refresh so these tests never
// need credentials, a database, or a network connection.
const source = readFileSync(new URL('../middleware.ts', import.meta.url), 'utf8');
const { outputText } = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2017 },
});
let sessionCalls = 0;
const loaded = { exports: {} };
vm.runInNewContext(outputText, {
  exports: loaded.exports,
  process: { env: { SITE_ACCESS_PASSWORD: 'local-test-password' } },
  require: (name) => name === '@/lib/supabase-middleware'
    ? { updateSession: async () => { sessionCalls += 1; return NextResponse.next(); } }
    : require(name),
});
const { middleware, config } = loaded.exports;

const malformedPaths = [
  '/blog/%',
  '/blog/%2',
  '/blog/%GG',
  '/blog/%E0%A4%A',
  '/blog/%C0%AF',
  '/blog/%FF',
  '/blog/%ED%A0%80',
  '/blog/%F0%9F%92',
  '/blog/%E0%A4%A.png',
  '/blog/%FF.svg',
  '/blog/%25',
  '/blog/%25GG',
  '/blog/%25E0%25A4%25A',
  '/blog/%25FF.svg',
  '/blog/category/%25',
];

for (const pathname of malformedPaths) {
  test(`rejects malformed route ${pathname} before refreshing a session`, async () => {
    const before = sessionCalls;
    assert.equal(unstable_doesMiddlewareMatch({ config, url: pathname }), true);
    const response = await middleware(new NextRequest(`http://localhost${pathname}`));
    assert.equal(response.status, 400);
    assert.equal(await response.text(), 'Bad Request');
    assert.equal(response.headers.get('cache-control'), 'no-store');
    assert.equal(response.headers.get('content-type'), 'text/plain; charset=utf-8');
    assert.equal(sessionCalls, before);
  });
}

const validPaths = [
  '/blog',
  '/blog/',
  '/blog/5ac5fd01-3970-4c6f-b27d-1fc07f12aa9d',
  '/blog/%35ac5fd01-3970-4c6f-b27d-1fc07f12aa9d',
  `/blog/${encodeURIComponent('한글')}`,
  '/blog/%2525',
  '/blog/%252F',
  '/blog/category/it%2Dai%2Dcoding',
  '/blog/category/%25ED%2595%259C',
  '/blog?query=%',
  '/login',
  '/api/blog/posts',
];

for (const pathname of validPaths) {
  test(`preserves public/session handling for valid route ${pathname}`, async () => {
    const before = sessionCalls;
    if (pathname.startsWith('/blog')) {
      assert.equal(unstable_doesMiddlewareMatch({ config, url: pathname }), true);
    }
    const response = await middleware(new NextRequest(`http://localhost${pathname}`));
    assert.equal(response.headers.get('x-middleware-next'), '1');
    assert.equal(sessionCalls, before + (pathname.startsWith('/blog') ? 0 : 1));
  });
}

test('continues excluding real static assets while including asset-like blog IDs', () => {
  for (const url of ['/_next/static/chunk.js', '/_next/image?url=x', '/favicon.ico', '/logo.png']) {
    assert.equal(unstable_doesMiddlewareMatch({ config, url }), false, url);
  }
  assert.equal(unstable_doesMiddlewareMatch({ config, url: '/blog/post.png' }), true);
});

test('guards the exact Next.js dynamic-route decoding failure', async () => {
  const pathname = '/blog/%E0%A4%A';
  const matchBlog = getRouteMatcher(getRouteRegex('/blog/[id]'));
  assert.throws(() => matchBlog(pathname), /failed to decode param/);
  const response = await middleware(new NextRequest(`http://localhost${pathname}`));
  assert.equal(response.status, 400);
  assert.equal(response.headers.has('x-middleware-next'), false);
});


test('valid blog responses preserve caching and skip session refresh', async () => {
  const before = sessionCalls;
  const response = await middleware(new NextRequest('http://localhost/blog/post.png'));
  assert.equal(response.headers.get('x-middleware-next'), '1');
  assert.equal(response.headers.has('cache-control'), false);
  assert.equal(sessionCalls, before);
});

test('continues blocking the public report page', async () => {
  const before = sessionCalls;
  const response = await middleware(new NextRequest('http://localhost/report.html'));
  assert.equal(response.status, 404);
  assert.equal(sessionCalls, before);
});

test('preserves the password gate and return destination', async () => {
  const before = sessionCalls;
  const response = await middleware(new NextRequest('http://localhost/generate?mode=test'));
  assert.equal(response.status, 307);
  const destination = new URL(response.headers.get('location'));
  assert.equal(destination.pathname, '/site-password');
  assert.equal(destination.searchParams.get('next'), '/generate?mode=test');
  assert.equal(sessionCalls, before);
});

test('authorized protected requests continue to session handling', async () => {
  const before = sessionCalls;
  const response = await middleware(new NextRequest('http://localhost/generate', {
    headers: { cookie: 'site-auth=local-test-password' },
  }));
  assert.equal(response.headers.get('x-middleware-next'), '1');
  assert.equal(sessionCalls, before + 1);
});

test('other public routes remain excluded from middleware', () => {
  for (const url of ['/sitemap.xml', '/robots.txt', '/pricing', '/images/logo.png']) {
    assert.equal(unstable_doesMiddlewareMatch({ config, url }), false, url);
  }
});


test('guards the second decoding layer used by production ISR routes', async () => {
  const pathname = '/blog/%25';
  const matchBlog = getRouteMatcher(getRouteRegex('/blog/[id]'));
  assert.equal(matchBlog(pathname).id, '%');
  assert.throws(() => matchBlog(decodeURIComponent(pathname)), /failed to decode param/);
  const response = await middleware(new NextRequest(`http://localhost${pathname}`));
  assert.equal(response.status, 400);
  assert.equal(response.headers.has('x-middleware-next'), false);
});
