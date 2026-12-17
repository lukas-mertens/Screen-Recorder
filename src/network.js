// Only project safe fields. Never request headers, payloads or response data.
function safeEndpoint(raw) {
  const url = new URL(raw);
  const parts = url.pathname.split('/');
  const path = [];
  for (const part of parts) {
    if (/auth|login|sign[-_]?in|token|password|secret|reset|session|oauth|verify|magic[-_]?link|key/i.test(part)) {
      path.push('[private]');
      break;
    }
    path.push(/^[a-zA-Z0-9._-]{0,24}$/.test(part) ? part : '[redacted]');
  }
  return url.origin + path.join('/');
}

function requestLog(tabId) {
  const rows = [];
  const pending = new Map();
  const filter = { tabId, urls: ['http://*/*', 'https://*/*'] };
  let start;
  let truncated = false;
  function begin(event) {
    if (rows.length >= 5000) {
      truncated = true;
      return;
    }
    const row = {
      offsetMs: Math.max(0, Math.round(event.timeStamp - start)),
      method: event.method, url: safeEndpoint(event.url), type: event.type
    };
    rows.push(row);
    pending.set(event.requestId, { row, at: event.timeStamp });
  }
  function finish(event) {
    const entry = pending.get(event.requestId);
    if (!entry) return;
    entry.row.durationMs = Math.round(event.timeStamp - entry.at);
    entry.row.status = event.statusCode || 'failed';
    pending.delete(event.requestId);
  }
  const api = browser.webRequest;
  const listeners = [[api.onBeforeRequest, begin], [api.onBeforeRedirect, finish],
    [api.onCompleted, finish], [api.onErrorOccurred, finish]];
  return {
    resume(elapsed) {
      start = Date.now() - elapsed;
      for (const [event, handler] of listeners) event.addListener(handler, filter);
    },
    pause() {
      for (const [event, handler] of listeners) event.removeListener(handler);
      pending.clear();
    },
    export() { return JSON.stringify({ truncated, requests: rows }, null, 2); }
  };
}
