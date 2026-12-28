// Shared persistent WebSocket client with auto-reconnect, message dispatch, and latest-wins coalescing.
type MsgHandler = (msg: Record<string, unknown>) => void;

let sock: WebSocket | null = null;
let seq = 0;
let connected = false;
const handlers = new Set<MsgHandler>();
const statusHandlers = new Set<(ok: boolean) => void>();

function wsUrl(): string {
  const proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${proto}//${location.host}/ws`;
}

export function ensureWs(): void {
  if (sock && (sock.readyState === WebSocket.OPEN || sock.readyState === WebSocket.CONNECTING)) return;
  try {
    const s = new WebSocket(wsUrl());
    sock = s;
    s.onopen = () => {
      connected = true;
      statusHandlers.forEach((fn) => fn(true));
    };
    s.onclose = () => {
      connected = false;
      sock = null;
      statusHandlers.forEach((fn) => fn(false));
      setTimeout(ensureWs, 1600);
    };
    s.onmessage = (ev) => {
      try {
        const msg = JSON.parse(ev.data) as Record<string, unknown>;
        handlers.forEach((fn) => fn(msg));
      } catch { /* ignore malformed */ }
    };
  } catch {
    connected = false;
  }
}

export function isWsOpen(): boolean {
  return connected && sock !== null && sock.readyState === WebSocket.OPEN;
}

export function nextWsId(): number {
  return ++seq;
}

export function sendWs(payload: Record<string, unknown>): boolean {
  if (!isWsOpen()) return false;
  sock!.send(JSON.stringify(payload));
  return true;
}

export function onWsMessage(fn: MsgHandler): () => void {
  handlers.add(fn);
  return () => handlers.delete(fn);
}

export function onWsStatus(fn: (ok: boolean) => void): () => void {
  statusHandlers.add(fn);
  return () => statusHandlers.delete(fn);
}
