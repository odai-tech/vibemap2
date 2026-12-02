import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'vibemap-test-'));
process.env.DATA_DIR = tmpDir;
process.env.PORT = '0';

const { App } = await import('../src/lib/http.ts');
const { attachWebSockets } = await import('../src/lib/ws.ts');
const { authRoutes } = await import('../src/routes/auth.ts');
const { pinRoutes } = await import('../src/routes/pins.ts');
const { socialRoutes } = await import('../src/routes/social.ts');
const { userRoutes } = await import('../src/routes/users.ts');
const { discoveryRoutes } = await import('../src/routes/discovery.ts');
const { dmRoutes } = await import('../src/routes/dm.ts');
const { safetyRoutes } = await import('../src/routes/safety.ts');
const { seedIfEmpty } = await import('../src/seed.ts');

let server: http.Server;
let baseUrl = '';

before(async () => {
  await seedIfEmpty();
  const app = new App();
  authRoutes(app);
  pinRoutes(app);
  socialRoutes(app);
  userRoutes(app);
  discoveryRoutes(app);
  dmRoutes(app);
  safetyRoutes(app);
  app.get('/api/health', () => ({ ok: true }));
  server = http.createServer((req, res) => void app.handle(req, res));
  attachWebSockets(server);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
  const addr = server.address() as { port: number };
  baseUrl = `http://127.0.0.1:${addr.port}`;
});

after(async () => {
  await new Promise<void>((resolve) => server.close(() => resolve()));
  fs.rmSync(tmpDir, { recursive: true, force: true });
});

class Client {
  cookie = '';
  async req(p: string, method = 'GET', body?: unknown) {
    const res = await fetch(`${baseUrl}${p}`, {
      method,
      headers: {
        ...(this.cookie ? { Cookie: this.cookie } : {}),
        ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    const setCookie = res.headers.get('set-cookie');
    if (setCookie) this.cookie = setCookie.split(';')[0];
    const json = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    return { status: res.status, json, headers: res.headers };
  }
}

describe('VibeMap API integration', () => {
  it('allows demo login, profile update, and pin CRUD + host edit', async () => {
    const a = new Client();
    const demo = await a.req('/api/auth/demo', 'POST');
    assert.equal(demo.status, 200);

    const patchMe = await a.req('/api/me', 'PATCH', { name: 'Alex Updated', bio: 'Testing VibeMap' });
    assert.equal(patchMe.status, 200);
    assert.equal((patchMe.json.user as { name: string }).name, 'Alex Updated');

    const created = await a.req('/api/pins', 'POST', {
      type: 'TABLE',
      category: 'STUDY',
      lat: 37.78,
      lng: -122.41,
      title: 'Late Night TypeScript',
      description: 'Bring laptops',
      tags: ['Coding', 'Coffee'],
      startsAt: Date.now() + 3600_000,
      capacity: 4,
    });
    assert.equal(created.status, 200);
    const pin = created.json.pin as { id: string; title: string };
    assert.equal(pin.title, 'Late Night TypeScript');

    const edited = await a.req(`/api/pins/${pin.id}`, 'PATCH', {
      title: 'Late Night TS & Coffee',
      capacity: 6,
    });
    assert.equal(edited.status, 200);
    assert.equal((edited.json.pin as { title: string; capacity: number }).title, 'Late Night TS & Coffee');
    assert.equal((edited.json.pin as { capacity: number }).capacity, 6);

    const myPins = await a.req('/api/me/pins');
    assert.equal(myPins.status, 200);
    assert.ok((myPins.json.hosted as Array<{ id: string }>).some((x) => x.id === pin.id));

    const del = await a.req(`/api/pins/${pin.id}`, 'DELETE');
    assert.equal(del.status, 200);
  });

  it('enforces blocking and reporting across pins, explore, friends, and DMs', async () => {
    const u1 = new Client();
    const u2 = new Client();
    const r1 = await u1.req('/api/auth/register', 'POST', {
      email: 'alice@test.dev',
      password: 'password123',
      name: 'Alice Test',
      handle: 'alicetest',
      interests: ['Coffee', 'Jazz', 'Coding'],
    });
    const r2 = await u2.req('/api/auth/register', 'POST', {
      email: 'bob@test.dev',
      password: 'password123',
      name: 'Bob Test',
      handle: 'bobtest',
      interests: ['Coffee', 'Jazz', 'Hiking'],
    });
    assert.equal(r1.status, 200);
    assert.equal(r2.status, 200);
    const bobId = (r2.json.user as { id: string }).id;

    // Bob creates a pin
    const bobPinRes = await u2.req('/api/pins', 'POST', {
      type: 'EVENT',
      category: 'CHILL',
      lat: 37.781,
      lng: -122.418,
      title: 'Bob Jazz Hangout',
      description: '',
      tags: ['Jazz'],
      startsAt: Date.now() + 3600_000,
      capacity: null,
    });
    const bobPinId = (bobPinRes.json.pin as { id: string }).id;

    // Alice blocks Bob
    const blk = await u1.req(`/api/users/${bobId}/block`, 'POST');
    assert.equal(blk.status, 200);

    // Bob's pin disappears from Alice's pins & explore, and joining returns 403
    const alicePins = await u1.req('/api/pins');
    assert.ok(!(alicePins.json.pins as Array<{ id: string }>).some((p) => p.id === bobPinId));
    const joinBlocked = await u1.req(`/api/pins/${bobPinId}/join`, 'POST');
    assert.equal(joinBlocked.status, 403);

    // DM between Alice and Bob is blocked
    const dmBlocked = await u1.req(`/api/dm/${bobId}`, 'POST', { body: 'hi' });
    assert.equal(dmBlocked.status, 403);

    // Block list shows Bob, and unblocking restores access
    const blocks = await u1.req('/api/me/blocks');
    assert.equal((blocks.json.blocks as Array<{ id: string }>).length, 1);
    await u1.req(`/api/users/${bobId}/block`, 'DELETE');

    const alicePinsAfter = await u1.req('/api/pins');
    assert.ok((alicePinsAfter.json.pins as Array<{ id: string }>).some((p) => p.id === bobPinId));

    // Reporting a pin hides it immediately for the reporter
    const rep = await u1.req('/api/reports', 'POST', {
      targetType: 'pin',
      targetId: bobPinId,
      reason: 'spam',
      details: 'test report',
    });
    assert.equal(rep.status, 200);
    const alicePinsReported = await u1.req('/api/pins');
    assert.ok(!(alicePinsReported.json.pins as Array<{ id: string }>).some((p) => p.id === bobPinId));
  });

  it('returns distanceKm on explore and supports radar', async () => {
    const a = new Client();
    await a.req('/api/auth/demo', 'POST');
    const exp = await a.req('/api/explore?when=all&lat=37.781&lng=-122.418');
    assert.equal(exp.status, 200);
    const items = exp.json.items as Array<{ distanceKm?: number }>;
    assert.ok(items.length > 0);
    assert.equal(typeof items[0].distanceKm, 'number');

    const rad = await a.req('/api/radar?bbox=-122.45,37.75,-122.38,37.81');
    assert.equal(rad.status, 200);
    assert.equal(typeof (rad.json.report as { energy: number }).energy, 'number');
  });
});
