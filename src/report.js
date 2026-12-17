async function openReport(source, media, metadata) {
  const dialog = document.createElement('dialog');
  dialog.className = 'bug';
  const markup = await (await fetch(browser.runtime.getURL('report.template'))).text();
  const parsed = new DOMParser().parseFromString(markup, 'text/html');
  dialog.append(parsed.querySelector('style'), parsed.querySelector('form'));
  document.body.append(dialog);
  const find = selector => dialog.querySelector(selector);
  const form = find('form');
  const fields = form.elements;
  const status = find('output');
  const submit = find('[type=submit]');
  const key = 'jira.' + source?.host;
  const config = (await browser.storage.local.get(key))[key];
  if (config) {
    for (const name of ['site','project','kind']) fields[name].value = config[name];
  }
  find('.domain').textContent = source?.origin || 'No source domain';
  find('.media').textContent = metadata !== undefined ?
    'Uploads the original screen and audio recording without the camera overlay.' : 'Uploads the annotated PNG.';
  find('.remember').disabled = !source?.host;
  function settings() {
    const site = fields.site.value.trim().toLowerCase().replace(/^https:\/\//,'').replace(/\/$/,'');
    if (!/^[a-z0-9-]+\.atlassian\.net$/.test(site)) throw Error('Enter a Jira Cloud site name.');
    const project = fields.project.value.trim().toUpperCase();
    const kind = fields.kind.value.trim();
    if (!fields.project.checkValidity() || !kind) throw Error('Enter a project key and issue type.');
    return { site, project, kind };
  }
  find('.remember').onclick = async () => {
    try {
      await browser.storage.local.set({ [key]: settings() });
      status.textContent = 'Settings saved.';
    } catch (error) { status.textContent = error.message; }
  };
  if (metadata) {
    find('section').hidden = false;
    find('pre').textContent = metadata;
    find('.download').onclick = () => downloadBlob(new Blob([metadata]), 'requests.json');
  }
  find('.close').onclick = () => dialog.close();
  dialog.onclose = () => dialog.remove();
  dialog.oncancel = event => { if (submit.disabled) event.preventDefault(); };
  let issue;
  form.onsubmit = async event => {
    event.preventDefault();
    if (submit.disabled) return;
    submit.disabled = true;
    find('.close').disabled = true;
    status.textContent = 'Sending…';
    try {
      const { site, project, kind } = settings();
      const base = 'https://' + site;
      if (!await browser.permissions.request({ origins:[base + '/*'] })) throw Error('Jira access denied.');
      const auth = 'Basic ' + btoa(fields.email.value + ':' + fields.token.value);
      fields.token.value = '';
      async function post(path, body, headers) {
        const response = await fetch(base + '/rest/api/3/issue' + path, {
          method:'POST', redirect:'error', credentials:'omit', body,
          headers: { Authorization:auth, ...headers }
        });
        if (!response.ok) throw Error('Jira HTTP ' + response.status);
        return response;
      }
      const file = await media();
      const data = new FormData();
      data.append('file', file, file.type === 'image/png' ? 'screenshot.png' :
        file.type.includes('mp4') ? 'recording.mp4' : 'recording.webm');
      if (fields.include.checked) data.append('file', new Blob([metadata], {type:'application/json'}), 'requests.json');
      if (!issue) {
        const description = [source?.origin,fields.details.value].filter(Boolean).join('\n');
        const payload = { project:{key:project}, issuetype:{name:kind}, summary:fields.summary.value };
        if (description) payload.description = { type:'doc', version:1, content:[
          { type:'paragraph', content:[{ type:'text', text:description }] }
        ] };
        const response = await post('', JSON.stringify({fields:payload}), {'Content-Type':'application/json'});
        issue = (await response.json()).key;
        for (const name of ['site','project','kind','summary','details']) fields[name].readOnly = true;
        submit.textContent = 'Retry attachment';
      }
      await post('/' + encodeURIComponent(issue) + '/attachments', data, {'X-Atlassian-Token':'no-check'});
      const link = document.createElement('a');
      link.href = base + '/browse/' + encodeURIComponent(issue);
      link.target = '_blank';
      link.rel = 'noopener';
      link.textContent = 'Open ' + issue;
      status.replaceChildren(link);
      submit.hidden = true;
    } catch (error) {
      status.textContent = (issue ? issue + ' created. Upload failed. ' : '') + error.message;
    } finally {
      submit.disabled = false;
      find('.close').disabled = false;
    }
  };
  dialog.showModal();
}
