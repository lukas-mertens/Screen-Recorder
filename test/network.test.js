const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');

test('network metadata excludes credentials and pauses collection', () => {
  const events = {};
  for (const name of ['onBeforeRequest','onBeforeRedirect','onCompleted','onErrorOccurred']) {
    events[name] = {
      addListener(fn, filter) {
        assert.equal(filter.tabId, 42);
        this.fire = fn;
      },
      removeListener(fn) {
        assert.equal(fn, this.fire);
        delete this.fire;
      }
    };
  }
  const context = vm.createContext({ URL, browser:{webRequest:events} });
  vm.runInContext(fs.readFileSync('src/network.js','utf8'), context);
  const log = context.requestLog(42);
  log.resume(0);
  events.onBeforeRequest.fire({
    requestId:'1', timeStamp:100, method:'POST',
    url:'https://user:SECRET@example.org/sign-in/SECRET?password=SECRET#SECRET',
    requestHeaders:[{name:'Authorization',value:'SECRET'}],
    requestBody:{formData:{password:['SECRET']}}
  });
  events.onCompleted.fire({ requestId:'1', timeStamp:125, statusCode:401 });
  log.pause();
  assert.equal(events.onBeforeRequest.fire, undefined);
  assert.ok(!log.export().includes('SECRET'));
  const [row] = JSON.parse(log.export()).requests;
  assert.equal(row.status,401);
  assert.equal(row.durationMs,25);
  assert.equal(row.url,'https://example.org/[private]');
});
