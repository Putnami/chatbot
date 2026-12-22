import { afterAll, beforeAll, describe, expect, test } from 'bun:test';
import { createTestApp } from '@putnami/application/testing';
import { app } from '../src/main';

// The middleware and the answers that need no database; the end-to-end suite
// at the workspace root covers the rest.
describe('web', () => {
  let testApp: Awaited<ReturnType<typeof createTestApp>>;

  beforeAll(async () => {
    testApp = await createTestApp({ app });
  });

  afterAll(async () => {
    await testApp.stop();
  });

  test('GET /ping answers pong', async () => {
    const response = await testApp.fetch('/ping');
    expect(response.status).toBe(200);
    expect(await response.text()).toBe('pong');
  });

  test('an anonymous visit goes through the guest sign-in', async () => {
    const response = await testApp.fetch('/chat/abc', { redirect: 'manual' });
    expect(response.status).toBe(307);
    expect(new URL(response.headers.get('location') ?? '', 'http://x').pathname).toBe('/api/auth/guest');
  });

  test('the chat stream of an anonymous visitor is refused before its handler', async () => {
    const response = await testApp.fetch('/api/chat', { method: 'POST', redirect: 'manual', body: '{}' });
    expect(response.status).toBe(307);
  });
});
