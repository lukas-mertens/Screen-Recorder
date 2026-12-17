// Background page: the toolbar button opens the recorder, and the badge
// shows the recording state. The source tab is separate from the sharing picker.
'use strict';

const RECORDER_PAGE = 'recorder.html';
// The tab that last reported a recording state, to clear the badge when it closes.
let recorderTabId = null;
// The recorder tab this page opened last. While its page loads, a click
// shows this tab instead of opening a second recorder.
let openedRecorderId = null;
// While that tab still loads, a click waits up to this long for the
// recorder page in it (see waitForRecorderPage).
const LOADING_WAIT_MS = 5000;
// Toolbar clicks are handled one after the other (see openRecorder).
let openQueue = Promise.resolve();


browser.runtime.onMessage.addListener((message, sender) => {
  if (message && message.action === 'recordingState') {
    if (sender.tab) recorderTabId = sender.tab.id;
    setRecordingBadge(message.state);
  }
  return undefined;
});

browser.tabs.onRemoved.addListener((tabId) => {
  if (tabId === openedRecorderId) openedRecorderId = null;
  if (tabId === recorderTabId) {
    recorderTabId = null;
    setRecordingBadge('idle');
  }
});

// Show the open recorder tab, or open a new one. Clicks wait for the one
// before, so fast clicks cannot open two recorders.
function openRecorder() {
  const run = openQueue.then(showOrOpenRecorder);
  openQueue = run.catch(() => {});
  return run;
}

const isRecorderView = (view) => view.location.pathname.endsWith(`/${RECORDER_PAGE}`);
const hasRecorderPage = (tabId) => browser.extension.getViews({ type: 'tab', tabId }).some(isRecorderView);

// extension.getViews() lists only live pages of this extension, so a tab
// that navigated away is never picked.
async function showOrOpenRecorder() {
  const recorder = browser.extension.getViews({ type: 'tab' }).find(isRecorderView);
  if (recorder && typeof recorder.focusRecorder === 'function') {
    await recorder.focusRecorder();
    return;
  }
  // No recorder page can show itself yet. Show the tab this page opened, but
  // only when it has the recorder page. A tab that loaded another page is
  // not used.
  if (openedRecorderId !== null && await waitForRecorderPage(openedRecorderId)) {
    const tab = await browser.tabs.update(openedRecorderId, { active: true }).catch(() => null);
    if (tab) {
      await browser.windows.update(tab.windowId, { focused: true });
      return;
    }
  }
  const tab = await browser.tabs.create({ url: browser.runtime.getURL(RECORDER_PAGE) });
  openedRecorderId = tab.id;
}

// True when the tab has the recorder page. While the tab still loads, its
// page may not exist yet (the tab URL is not visible without the "tabs"
// permission), so wait for it, up to LOADING_WAIT_MS.
async function waitForRecorderPage(tabId) {
  const until = Date.now() + LOADING_WAIT_MS;
  while (!hasRecorderPage(tabId)) {
    const tab = await browser.tabs.get(tabId).catch(() => null);
    // Closed, loaded, or too slow. Check once more: the page can be new.
    if (!tab || tab.status !== 'loading' || Date.now() >= until) return hasRecorderPage(tabId);
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  return true;
}

function setRecordingBadge(state) {
  const badges = {
    recording: { text: 'REC', color: '#F04444' },
    paused: { text: '||', color: '#6b6b6b' },
    idle: { text: '', color: '#6b6b6b' }
  };
  const badge = badges[state] || badges.idle;
  browser.browserAction.setBadgeText({ text: badge.text });
  browser.browserAction.setBadgeBackgroundColor({ color: badge.color });
}

function sourceInfo(tab) {
  const url = new URL(tab.url || 'about:blank');
  return { id: tab.id, host: url.hostname, origin: url.origin };
}

async function launch(tab, quick = false) {
  const source = sourceInfo(tab);
  await openRecorder();
  const view = browser.extension.getViews({ type: 'tab' }).find(isRecorderView);
  if (view?.acceptSource) view.acceptSource(source, quick);
  else if (openedRecorderId) {
    await waitForRecorderPage(openedRecorderId);
    browser.extension.getViews({ type: 'tab', tabId: openedRecorderId })[0]?.acceptSource?.(source, quick);
  }
}

browser.browserAction.onClicked.addListener(tab => tab ? launch(tab) : openRecorder());
browser.commands?.onCommand.addListener(async (command, tab) => {
  if (!tab) [tab] = await browser.tabs.query({ active: true, currentWindow: true });
  if (command === 'record') return launch(tab, true);
  if (command !== 'screenshot') return;
  try {
    const data = await browser.tabs.captureVisibleTab(tab.windowId, { format: 'png' });
    const [active] = await browser.tabs.query({ windowId: tab.windowId, active: true });
    if (active?.id !== tab.id) throw new Error('Active tab changed');
    const editor = await browser.tabs.create({ url: browser.runtime.getURL('editor.html') });
    await waitForEditor(editor.id, data, sourceInfo(tab));
  } catch (error) {
    console.error(error);
    await browser.tabs.create({ url: browser.runtime.getURL('editor.html#error') });
  }
});

async function waitForEditor(tabId, data, source) {
  const deadline = Date.now() + 5000;
  while (Date.now() < deadline) {
    const editor = browser.extension.getViews({ type: 'tab', tabId })[0];
    if (editor?.loadShot) return editor.loadShot(data, source);
    await new Promise(resolve => setTimeout(resolve, 50));
  }
  throw new Error('Editor unavailable');
}
