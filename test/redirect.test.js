import test from 'node:test';
import assert from 'node:assert/strict';
import { safeRedirectPath } from '../src/lib/http.js';

test('safeRedirectPath allows same-site paths', () => {
  assert.equal(safeRedirectPath('/dashboard'), '/dashboard');
  assert.equal(safeRedirectPath('/settings?tab=1'), '/settings?tab=1');
});

test('safeRedirectPath blocks open redirects and header injection', () => {
  const bad = [
    'https://evil.example',
    '//evil.example',
    '/\\evil.example',
    'javascript:alert(1)',
    'dashboard',
    '',
    null,
    undefined,
    '/ok\r\nSet-Cookie: x=1',
  ];
  for (const value of bad) assert.equal(safeRedirectPath(value), '/');
});
