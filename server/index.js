import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocketServer } from 'ws';
import { createTrack } from '../shared/track.js';
import { decodeInput } from '../shared/protocol.js';
import { PHASE } from '../shared/constants.js';
import { RaceRoom } from './room.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DEFAULT_DIST = path.resolve(__dirname, '../dist');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.woff2': 'font/woff2',
  '.wasm': 'application/wasm'
};

function generateRoomCode(rooms) {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  for (let attempt = 0; attempt < 100; attempt++) {
    let code = '';
    for (let i = 0; i < 4; i++) {
      code += chars[Math.floor(Math.random() * chars.length)];
    }
    if (!rooms.has(code)) return code;
  }
  return String(Date.now()).slice(-4);
}

function parseAllowedOrigins(raw) {
  if (!raw || raw.trim() === '*') return null; // null => allow all
  const list = raw
    .split(',')
    .map((s) => s.trim().replace(/\/+$/, ''))
    .filter(Boolean);
  return list.length > 0 ? list : null;
}

export function createAppServer(options = {}) {
  const distDir = options.distDir || DEFAULT_DIST;
  const allowedOrigins = parseAllowedOrigins(options.allowedOrigins ?? process.env.ALLOWED_ORIGINS);
  const track = createTrack();
  const rooms = new Map();
  const clients = new Map();
  let nextClientId = 1;

  function getCorsHeaders(req) {
    const reqOrigin = typeof req.headers.origin === 'string' ? req.headers.origin.replace(/\/+$/, '') : '';
    const headers = {
      'Access-Control-Allow-Methods': 'GET, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type'
    };
    if (!allowedOrigins) {
      headers['Access-Control-Allow-Origin'] = '*';
    } else if (reqOrigin && allowedOrigins.includes(reqOrigin)) {
      headers['Access-Control-Allow-Origin'] = reqOrigin;
      headers.Vary = 'Origin';
    }
    return headers;
  }

  function sendJson(ws, obj) {
    if (ws.readyState === 1) {
      ws.send(JSON.stringify(obj));
    }
  }

  function getOpenRoomSummaries() {
    const list = [];
    for (const room of rooms.values()) {
      if (room.phase === PHASE.LOBBY && room.humanCount < room.targetRacers) {
        list.push(room.getSummary());
      }
    }
    return list;
  }

  function removeFromRoom(client) {
    if (!client.roomCode) return;
    const room = rooms.get(client.roomCode);
    client.roomCode = null;
    if (room) {
      room.removeHuman(client.id);
    }
  }

  const server = http.createServer((req, res) => {
    const reqUrl = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
    const pathname = decodeURIComponent(reqUrl.pathname);

    if (req.method === 'OPTIONS' && pathname.startsWith('/api/')) {
      res.writeHead(204, getCorsHeaders(req));
      res.end();
      return;
    }

    if (pathname === '/api/health') {
      res.writeHead(200, {
        'Content-Type': 'application/json; charset=utf-8',
        ...getCorsHeaders(req)
      });
      res.end(
        JSON.stringify({
          ok: true,
          region: process.env.FLY_REGION || 'local',
          rooms: rooms.size,
          clients: clients.size
        })
      );
      return;
    }

    if (pathname === '/api/rooms') {
      res.writeHead(200, {
        'Content-Type': 'application/json; charset=utf-8',
        ...getCorsHeaders(req)
      });
      res.end(JSON.stringify({ rooms: getOpenRoomSummaries() }));
      return;
    }

    // Serve static files from Vite dist/
    const safeRel = pathname === '/' ? 'index.html' : pathname.replace(/^\/+/, '');
    let filePath = path.resolve(distDir, safeRel);
    if (!filePath.startsWith(distDir)) {
      res.writeHead(403);
      res.end('Forbidden');
      return;
    }

    if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
      // Backend-only deployment (e.g. Fly.io container without dist/)
      if (pathname === '/' && !fs.existsSync(path.join(distDir, 'index.html'))) {
        res.writeHead(200, {
          'Content-Type': 'application/json; charset=utf-8',
          ...getCorsHeaders(req)
        });
        res.end(
          JSON.stringify({
            ok: true,
            service: 'air-gear-ws',
            ws: '/ws',
            health: '/api/health'
          })
        );
        return;
      }
      // SPA fallback to index.html for routes without extension
      if (!path.extname(safeRel)) {
        filePath = path.join(distDir, 'index.html');
      } else {
        res.writeHead(404);
        res.end('Not found');
        return;
      }
    }

    if (!fs.existsSync(filePath)) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Build not found. Run npm run build first.');
      return;
    }

    const ext = path.extname(filePath).toLowerCase();
    const contentType = MIME_TYPES[ext] || 'application/octet-stream';
    res.writeHead(200, { 'Content-Type': contentType });
    fs.createReadStream(filePath).pipe(res);
  });

  const wss = new WebSocketServer({
    server,
    path: '/ws',
    verifyClient: (info, cb) => {
      if (!allowedOrigins) {
        cb(true);
        return;
      }
      const origin = typeof info.origin === 'string' ? info.origin.replace(/\/+$/, '') : '';
      if (!origin || allowedOrigins.includes(origin)) {
        cb(true);
      } else {
        cb(false, 403, 'Origin not allowed');
      }
    }
  });

  const heartbeatInterval = setInterval(() => {
    for (const ws of wss.clients) {
      if (ws.isAlive === false) {
        ws.terminate();
        continue;
      }
      ws.isAlive = false;
      ws.ping();
    }
  }, 25000);
  if (typeof heartbeatInterval.unref === 'function') heartbeatInterval.unref();

  wss.on('connection', (ws) => {
    ws.isAlive = true;
    ws.on('pong', () => {
      ws.isAlive = true;
    });

    if (ws._socket && typeof ws._socket.setNoDelay === 'function') {
      ws._socket.setNoDelay(true);
    }

    const client = {
      id: `c_${nextClientId++}`,
      ws,
      roomCode: null
    };
    clients.set(client.id, client);

    sendJson(ws, { type: 'welcome', clientId: client.id, rooms: getOpenRoomSummaries() });

    ws.on('message', (data, isBinary) => {
      if (isBinary) {
        const decoded = decodeInput(data);
        if (decoded && client.roomCode) {
          const room = rooms.get(client.roomCode);
          if (room) room.handleInput(client.id, decoded);
        }
        return;
      }

      let msg;
      try {
        msg = JSON.parse(data.toString());
      } catch {
        return;
      }

      switch (msg.type) {
        case 'ping':
          sendJson(ws, { type: 'pong', t: msg.t });
          break;

        case 'list_rooms':
          sendJson(ws, { type: 'room_list', rooms: getOpenRoomSummaries() });
          break;

        case 'create_room': {
          removeFromRoom(client);
          const code = generateRoomCode(rooms);
          const room = new RaceRoom(code, track, (emptyCode) => {
            rooms.delete(emptyCode);
          });
          if (typeof msg.targetRacers === 'number') {
            room.targetRacers = Math.max(2, Math.min(8, Math.round(msg.targetRacers)));
          }
          if (typeof msg.fillBots === 'boolean') {
            room.fillBots = msg.fillBots;
          }
          rooms.set(code, room);
          const res = room.addHuman(client, msg);
          if (res.ok) {
            client.roomCode = code;
            sendJson(ws, { type: 'joined_room', code, slot: res.slot, room: room.getPublicState() });
          }
          break;
        }

        case 'quick_play': {
          removeFromRoom(client);
          let targetRoom = null;
          for (const room of rooms.values()) {
            if (room.phase === PHASE.LOBBY && room.humanCount < room.targetRacers) {
              targetRoom = room;
              break;
            }
          }
          if (!targetRoom) {
            const code = generateRoomCode(rooms);
            targetRoom = new RaceRoom(code, track, (emptyCode) => rooms.delete(emptyCode));
            targetRoom.targetRacers = 8;
            targetRoom.fillBots = true;
            rooms.set(code, targetRoom);
          }
          const res = targetRoom.addHuman(client, msg);
          if (res.ok) {
            client.roomCode = targetRoom.code;
            sendJson(ws, {
              type: 'joined_room',
              code: targetRoom.code,
              slot: res.slot,
              room: targetRoom.getPublicState()
            });
          } else {
            sendJson(ws, { type: 'error', error: res.error });
          }
          break;
        }

        case 'join_room': {
          const code = String(msg.code || '').trim().toUpperCase();
          const room = rooms.get(code);
          if (!room) {
            sendJson(ws, { type: 'error', error: 'ROOM_NOT_FOUND' });
            break;
          }
          removeFromRoom(client);
          const res = room.addHuman(client, msg);
          if (res.ok) {
            client.roomCode = code;
            sendJson(ws, { type: 'joined_room', code, slot: res.slot, room: room.getPublicState() });
          } else {
            sendJson(ws, { type: 'error', error: res.error });
          }
          break;
        }

        case 'leave_room':
          removeFromRoom(client);
          sendJson(ws, { type: 'left_room', rooms: getOpenRoomSummaries() });
          break;

        case 'update_profile': {
          const room = client.roomCode ? rooms.get(client.roomCode) : null;
          if (room) room.updateProfile(client.id, msg);
          break;
        }

        case 'set_room_config': {
          const room = client.roomCode ? rooms.get(client.roomCode) : null;
          if (room) room.setConfig(client.id, msg);
          break;
        }

        case 'set_ready': {
          const room = client.roomCode ? rooms.get(client.roomCode) : null;
          if (room) room.setReady(client.id, msg.ready);
          break;
        }

        case 'start_race': {
          const room = client.roomCode ? rooms.get(client.roomCode) : null;
          if (room) {
            const res = room.startRace(client.id);
            if (!res.ok) {
              sendJson(ws, { type: 'error', error: res.error });
            }
          }
          break;
        }

        case 'reroll_map': {
          const room = client.roomCode ? rooms.get(client.roomCode) : null;
          if (room) room.rerollMap(client.id);
          break;
        }

        case 'rematch': {
          const room = client.roomCode ? rooms.get(client.roomCode) : null;
          if (room) room.rematch(client.id);
          break;
        }
      }
    });

    ws.on('close', () => {
      removeFromRoom(client);
      clients.delete(client.id);
    });
  });

  function closeAll() {
    clearInterval(heartbeatInterval);
    for (const room of rooms.values()) {
      room.stopLoop();
    }
    rooms.clear();
    wss.close();
    server.close();
  }

  return { server, wss, rooms, closeAll };
}

// Start server directly when executed as main entrypoint
const isMain = process.argv[1] && path.resolve(process.argv[1]) === __filename;
if (isMain) {
  const port = Number(process.env.PORT || 3000);
  const { server, closeAll } = createAppServer();
  server.listen(port, '0.0.0.0', () => {
    console.log(`AIR GEAR 8P server listening on http://localhost:${port}`);
  });

  const shutdown = () => {
    closeAll();
    process.exit(0);
  };
  process.on('SIGTERM', shutdown);
  process.on('SIGINT', shutdown);
}
