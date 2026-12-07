import { decodeSnapshot, encodeInput, MSG_SNAPSHOT } from '../shared/protocol.js';

export function resolveWsUrl(configuredUrl, loc) {
  const trimmed = typeof configuredUrl === 'string' ? configuredUrl.trim() : '';
  if (trimmed) {
    let url = trimmed.replace(/\/+$/, '');
    if (url.startsWith('https://')) {
      url = `wss://${url.slice(8)}`;
    } else if (url.startsWith('http://')) {
      url = `ws://${url.slice(7)}`;
    } else if (!url.startsWith('wss://') && !url.startsWith('ws://')) {
      const defaultScheme = url.startsWith('localhost') || url.startsWith('127.0.0.1') ? 'ws://' : 'wss://';
      url = `${defaultScheme}${url}`;
    }
    if (!url.endsWith('/ws')) {
      url = `${url}/ws`;
    }
    return url;
  }

  const proto = loc && loc.protocol === 'https:' ? 'wss:' : 'ws:';
  const host = loc && loc.host ? loc.host : 'localhost:3000';
  if (host.endsWith('.vercel.app')) {
    return 'wss://air-gear-race-ws.fly.dev/ws';
  }
  return `${proto}//${host}/ws`;
}

export function createNetworkClient(callbacks) {
  let ws = null;
  let connected = false;
  let clientId = null;
  let pingMs = 0;
  let pingTimer = null;
  let inputSeq = 0;

  function getWsUrl() {
    const params = typeof location !== 'undefined' ? new URLSearchParams(location.search) : null;
    const queryWs = params ? params.get('ws') : null;
    const envWs = typeof import.meta !== 'undefined' && import.meta.env ? import.meta.env.VITE_WS_URL : '';
    return resolveWsUrl(queryWs || envWs, typeof location !== 'undefined' ? location : null);
  }

  function connect() {
    if (ws && (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING)) return;
    ws = new WebSocket(getWsUrl());
    ws.binaryType = 'arraybuffer';

    ws.onopen = () => {
      connected = true;
      callbacks.onStatus?.(true, pingMs);
      if (pingTimer) clearInterval(pingTimer);
      pingTimer = setInterval(() => {
        sendJson({ type: 'ping', t: performance.now() });
      }, 2500);

      // Auto-join room from URL ?room=XXXX invite link
      const params = new URLSearchParams(location.search);
      const inviteCode = params.get('room');
      if (inviteCode && inviteCode.trim().length >= 3) {
        callbacks.onInviteCodeDetected?.(inviteCode.trim().toUpperCase());
      }
    };

    ws.onmessage = (evt) => {
      if (evt.data instanceof ArrayBuffer) {
        const view = new DataView(evt.data);
        if (view.byteLength > 0 && view.getUint8(0) === MSG_SNAPSHOT) {
          const snap = decodeSnapshot(evt.data);
          if (snap) callbacks.onSnapshot?.(snap);
        }
        return;
      }

      let msg;
      try {
        msg = JSON.parse(evt.data);
      } catch {
        return;
      }

      if (msg.type === 'pong') {
        pingMs = Math.max(1, Math.round(performance.now() - msg.t));
        callbacks.onStatus?.(true, pingMs);
        return;
      }

      if (msg.type === 'welcome') {
        clientId = msg.clientId;
      }

      callbacks.onMessage?.(msg);
    };

    ws.onclose = () => {
      connected = false;
      if (pingTimer) clearInterval(pingTimer);
      callbacks.onStatus?.(false, pingMs);
      setTimeout(connect, 1500);
    };
  }

  function sendJson(obj) {
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(obj));
    }
  }

  function sendInput(inputMask, clientTick, steerAxis = 0, throttle = 1.0) {
    if (!ws || ws.readyState !== WebSocket.OPEN) return 0;
    inputSeq = (inputSeq + 1) & 0xffff;
    if (inputSeq === 0) inputSeq = 1;
    ws.send(encodeInput(inputSeq, inputMask, clientTick, steerAxis, throttle));
    return inputSeq;
  }

  return {
    connect,
    sendJson,
    sendInput,
    isConnected: () => connected,
    getClientId: () => clientId
  };
}
