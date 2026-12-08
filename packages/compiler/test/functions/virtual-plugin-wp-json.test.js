import { afterEach, describe, expect, it } from 'vitest';
import http from 'node:http';
import { EventEmitter } from 'node:events';
import { forgewpVirtualPlugin } from '../../lib/virtual-plugin.js';

function createMockServer() {
  const middlewares = [];
  const emitter = new EventEmitter();
  return {
    middlewaresList: middlewares,
    middlewares: {
      use(fn) {
        middlewares.push(fn);
      },
    },
    watcher: {
      add() {},
      on() {},
      off() {},
    },
    httpServer: emitter,
  };
}

function invokeMiddleware(middlewares, { method = 'GET', url = '/', headers = {}, body = '' }) {
  return new Promise((resolve, reject) => {
    const req = new EventEmitter();
    req.method = method;
    req.url = url;
    req.headers = headers;

    const resHeaders = {};
    const chunks = [];
    let ended = false;
    let nextCalled = false;

    const res = {
      statusCode: 200,
      setHeader(name, value) {
        resHeaders[name.toLowerCase()] = value;
      },
      getHeader(name) {
        return resHeaders[name.toLowerCase()];
      },
      write(chunk) {
        chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk)));
      },
      end(chunk) {
        if (chunk !== undefined) this.write(chunk);
        ended = true;
        resolve({
          statusCode: this.statusCode,
          headers: resHeaders,
          body: Buffer.concat(chunks).toString('utf8'),
          nextCalled,
        });
      },
    };

    const next = (err) => {
      if (err) return reject(err);
      nextCalled = true;
      resolve({ statusCode: null, headers: {}, body: '', nextCalled: true });
    };

    if (middlewares.length === 0) {
      nextCalled = true;
      return resolve({ statusCode: null, headers: {}, body: '', nextCalled: true });
    }

    Promise.resolve(middlewares[0](req, res, next)).catch(reject);
    process.nextTick(() => {
      if (!ended && !nextCalled) {
        if (body) req.emit('data', Buffer.from(body));
        req.emit('end');
      }
    });
  });
}

describe('forgewpVirtualPlugin /wp-json middleware (GAP-009)', () => {
  const originalWpUrl = process.env.FORGEWP_WP_URL;

  afterEach(() => {
    if (originalWpUrl === undefined) delete process.env.FORGEWP_WP_URL;
    else process.env.FORGEWP_WP_URL = originalWpUrl;
  });

  it('returns 401 JSON for /wp-json/wp/v2/users/me in local preview (never HTML 200)', async () => {
    delete process.env.FORGEWP_WP_URL;
    const server = createMockServer();
    const plugin = forgewpVirtualPlugin();
    plugin.configureServer(server);

    const res = await invokeMiddleware(server.middlewaresList, {
      url: '/wp-json/wp/v2/users/me?context=edit',
    });

    expect(res.nextCalled).toBe(false);
    expect(res.statusCode).toBe(401);
    expect(String(res.headers['content-type'])).toContain('application/json');
    const json = JSON.parse(res.body);
    expect(json.code).toBe('rest_not_logged_in');
    expect(json.data?.status).toBe(401);
  });

  it('returns 404 JSON for unknown /wp-json/* routes in local preview', async () => {
    delete process.env.FORGEWP_WP_URL;
    const server = createMockServer();
    const plugin = forgewpVirtualPlugin();
    plugin.configureServer(server);

    const res = await invokeMiddleware(server.middlewaresList, {
      url: '/wp-json/custom/v1/lessons',
    });

    expect(res.nextCalled).toBe(false);
    expect(res.statusCode).toBe(404);
    expect(String(res.headers['content-type'])).toContain('application/json');
    const json = JSON.parse(res.body);
    expect(json.code).toBe('rest_no_route');
    expect(json.data?.status).toBe(404);
  });

  it('passes non-/wp-json page routes through to next()', async () => {
    delete process.env.FORGEWP_WP_URL;
    const server = createMockServer();
    const plugin = forgewpVirtualPlugin();
    plugin.configureServer(server);

    const res = await invokeMiddleware(server.middlewaresList, {
      url: '/lessons',
    });

    expect(res.nextCalled).toBe(true);
  });

  it('proxies /wp-json/* to FORGEWP_WP_URL when configured, forwarding X-WP-Nonce and cookies', async () => {
    let seenHeaders = {};
    let seenUrl = '';
    const upstream = http.createServer((req, res) => {
      seenHeaders = req.headers;
      seenUrl = req.url;
      res.statusCode = 200;
      res.setHeader('Content-Type', 'application/json');
      res.end(JSON.stringify({ id: 7, name: 'Alice' }));
    });
    await new Promise((resolve) => upstream.listen(0, '127.0.0.1', resolve));
    const { port } = upstream.address();

    try {
      process.env.FORGEWP_WP_URL = `http://127.0.0.1:${port}`;
      const server = createMockServer();
      const plugin = forgewpVirtualPlugin();
      plugin.configureServer(server);

      const res = await invokeMiddleware(server.middlewaresList, {
        url: '/wp-json/wp/v2/users/me',
        headers: {
          cookie: 'wordpress_logged_in_1=abc',
          'x-wp-nonce': 'nonce-123',
        },
      });

      expect(res.nextCalled).toBe(false);
      expect(res.statusCode).toBe(200);
      expect(seenUrl).toBe('/wp-json/wp/v2/users/me');
      expect(seenHeaders['x-wp-nonce']).toBe('nonce-123');
      expect(seenHeaders['cookie']).toBe('wordpress_logged_in_1=abc');
      expect(JSON.parse(res.body)).toEqual({ id: 7, name: 'Alice' });
    } finally {
      await new Promise((resolve) => upstream.close(resolve));
    }
  });
});
