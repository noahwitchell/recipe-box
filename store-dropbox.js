// Phone storage: talks to Dropbox directly. The Dropbox app is an "App folder" app, so a phone can only ever see the recipe folder.
// Everything is kept on the phone too, so recipes open with no signal; changes made offline wait in a queue and go up later.
'use strict';
const LS = {
  get(k, d) { try { const v = localStorage.getItem('rb.' + k); return v == null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { localStorage.setItem('rb.' + k, JSON.stringify(v)); },
  del(k) { localStorage.removeItem('rb.' + k); },
};
const b64url = b => btoa(String.fromCharCode(...b)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const asciiArg = o => JSON.stringify(o).replace(/[\u007f-\uffff]/g, c => '\\u' + c.charCodeAt(0).toString(16).padStart(4, '0'));
const HOST = Object.assign({ auth: 'https://www.dropbox.com/oauth2/authorize', api: 'https://api.dropboxapi.com', content: 'https://content.dropboxapi.com' },
  location.hostname === 'localhost' ? { auth: '/oauth2/authorize', api: '', content: '' } : {});      // localhost = tools/mockdropbox.js
class Conflict extends Error { }
class Missing extends Error { }

const store = {
  kind: 'phone', canFetch: false, tok: LS.get('tok', null),
  files: LS.get('files', {}),                                  // Dropbox path -> { rev, rec }
  cursor: LS.get('cursor', ''), queue: LS.get('queue', []),    // queue: { do: 'change'|'photo'|'destroy', ... } in order
  busy: null, error: '',

  // ---- sign-in (PKCE, so there is no password or secret in this page) ----
  async signIn(useCode) {
    const ver = b64url(crypto.getRandomValues(new Uint8Array(48))), chal = b64url(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(ver))));
    const state = b64url(crypto.getRandomValues(new Uint8Array(12)));
    LS.set('signin', { ver, useCode, state });
    const q = new URLSearchParams({ client_id: DROPBOX_APP_KEY, response_type: 'code', code_challenge: chal, code_challenge_method: 'S256', token_access_type: 'offline', state });
    if (!useCode) q.set('redirect_uri', location.origin + location.pathname);
    if (useCode) window.open(HOST.auth + '?' + q, '_blank'); else location.href = HOST.auth + '?' + q;
  },
  async finish(code, state) {
    const s = LS.get('signin', {}); if (!s.ver || (!s.useCode && state !== s.state)) throw new Error('That sign-in expired. Please try again.');
    const body = new URLSearchParams({ code, grant_type: 'authorization_code', client_id: DROPBOX_APP_KEY, code_verifier: s.ver });
    if (!s.useCode) body.set('redirect_uri', location.origin + location.pathname);
    const r = await fetch(HOST.api + '/oauth2/token', { method: 'POST', body }), j = await r.json().catch(() => ({}));
    if (!r.ok || !j.refresh_token) throw new Error(j.error_description || 'Dropbox didn’t accept the sign-in.');
    this.keep(j); LS.del('signin');
  },
  keep(j) { this.tok = { access: j.access_token, refresh: j.refresh_token || this.tok.refresh, exp: Date.now() + (j.expires_in || 14400) * 1000 - 60000 }; LS.set('tok', this.tok); },
  async token() {
    if (!this.tok) throw new Error('signed out');
    if (Date.now() < this.tok.exp) return this.tok.access;
    const r = await fetch(HOST.api + '/oauth2/token', { method: 'POST', body: new URLSearchParams({ grant_type: 'refresh_token', refresh_token: this.tok.refresh, client_id: DROPBOX_APP_KEY }) });
    if (r.status === 400 || r.status === 401) { this.tok = null; LS.del('tok'); throw new Error('signed out'); }
    if (!r.ok) throw new Error('Dropbox error ' + r.status);
    this.keep(await r.json()); return this.tok.access;
  },
  async call(base, ep, headers, body, tries = 0) {
    const r = await fetch(base + '/2/' + ep, { method: 'POST', headers: Object.assign({ Authorization: 'Bearer ' + await this.token() }, headers), body });
    if (r.status === 401 && tries < 1) { this.tok.exp = 0; return this.call(base, ep, headers, body, tries + 1); }
    if ((r.status === 429 || r.status >= 500) && tries < 4) { await new Promise(ok => setTimeout(ok, 1000 * 2 ** tries)); return this.call(base, ep, headers, body, tries + 1); }
    if (r.status === 409) { const s = (await r.json().catch(() => ({}))).error_summary || ''; throw /not_found/.test(s) ? new Missing(s) : /conflict/.test(s) ? new Conflict(s) : new Error(s || 'Dropbox refused that'); }
    if (!r.ok) throw new Error('Dropbox error ' + r.status);
    return r;
  },
  rpc(ep, args) { return this.call(HOST.api, ep, { 'Content-Type': 'application/json' }, JSON.stringify(args)).then(r => r.json()); },
  async down(path) { const r = await this.call(HOST.content, 'files/download', { 'Dropbox-API-Arg': asciiArg({ path }) }); return { rev: JSON.parse(r.headers.get('Dropbox-API-Result') || '{}').rev, r }; },
  up(path, body, mode) { return this.call(HOST.content, 'files/upload', { 'Content-Type': 'application/octet-stream', 'Dropbox-API-Arg': asciiArg({ path, mode, mute: true }) }, body).then(r => r.json()); },

  // ---- what the screens see: the last synced copy with this phone's waiting changes on top ----
  view() {
    const m = new Map();
    for (const { rec } of Object.values(this.files)) { const r = Model.clean(rec), had = m.get(r.id); if (Model.goodId(r.id) && (!had || r.updated > had.updated)) m.set(r.id, r); }
    for (const q of this.queue) { if (q.do === 'destroy') m.delete(q.id); if (q.do === 'change' && (m.has(q.ch.id) || (q.ch.set && q.ch.set.title))) m.set(q.ch.id, Model.apply(m.get(q.ch.id), q.ch)); }
    return { recipes: [...m.values()], problems: [] };
  },
  save() { LS.set('files', this.files); LS.set('cursor', this.cursor); },
  push(item) { this.queue.push(item); try { LS.set('queue', this.queue); } catch { this.queue.pop(); throw new Error('This phone is out of space.'); } this.note(); this.sync(); },
  async reload() { return this.view(); },
  async change(ch) { this.push({ do: 'change', ch }); return this.view().recipes.find(r => r.id === ch.id); },
  async destroy(id) { const r = this.view().recipes.find(x => x.id === id); this.push({ do: 'destroy', id, photos: r ? r.photos : [] }); },
  async addPhoto(name, blob) { const c = await caches.open('rb-photos'); await c.put('/_photo/' + name, new Response(blob)); this.push({ do: 'photo', name }); },
  async photo(name) {
    if (!Model.goodPhoto(name)) return null;
    const c = await caches.open('rb-photos'), hit = await c.match('/_photo/' + name); if (hit) return hit.blob();
    const { r } = await this.down('/Photos/' + name), b = new Blob([await r.arrayBuffer()], { type: 'image/jpeg' });
    await c.put('/_photo/' + name, new Response(b)); return b;
  },

  // ---- sync ----
  sync() {
    if (!this.tok) return Promise.resolve();
    if (this.busy) { this.more = true; return this.busy; }
    this.busy = (async () => {
      try { do { this.more = false; this.note(); await this.send(); await this.receive(); } while (this.more); this.error = ''; LS.set('last', Date.now()); }
      catch (e) { this.error = e.message === 'signed out' ? 'signed out' : navigator.onLine === false || e instanceof TypeError ? 'offline' : e.message; }
    })().finally(() => { this.busy = null; this.note(); this.changed(this.view()); });
    return this.busy;
  },
  async send() {
    while (this.queue.length) {
      const q = this.queue[0];
      if (q.do === 'change') await this.sendChange(q.ch);
      if (q.do === 'photo') { const hit = await (await caches.open('rb-photos')).match('/_photo/' + q.name); if (hit) try { await this.up('/Photos/' + q.name, await hit.arrayBuffer(), 'add'); } catch (e) { if (!(e instanceof Conflict)) throw e; } }
      if (q.do === 'destroy') for (const p of [...this.pathsOf(q.id), ...q.photos.filter(Model.goodPhoto).map(n => '/Photos/' + n)]) { try { await this.rpc('files/delete_v2', { path: p }); } catch (e) { if (!(e instanceof Missing)) throw e; } delete this.files[p]; }
      this.save(); this.queue.shift(); LS.set('queue', this.queue); this.note();
    }
  },
  pathsOf(id) { const ps = Object.keys(this.files).filter(p => this.files[p].rec.id === id); return ps.length ? ps : ['/recipes/' + id + '.json']; },
  async sendChange(ch) {
    const path = '/recipes/' + ch.id + '.json';
    for (let n = 0; n < 5; n++) {
      let cur = null, rev = null;
      try { const d = await this.down(path); cur = await d.r.json(); rev = d.rev; } catch (e) { if (!(e instanceof Missing)) throw e; }
      if (!cur && !(ch.set && ch.set.title)) return;           // deleted for good on another device
      const rec = Model.apply(cur, ch);
      try { const m = await this.up(rev ? path : '/Recipes/' + ch.id + '.json', JSON.stringify(rec, null, 1), rev ? { '.tag': 'update', update: rev } : 'add'); this.files[path] = { rev: m.rev, rec }; return; }
      catch (e) { if (!(e instanceof Conflict)) throw e; }     // it changed underneath us: read it again and re-apply
    }
    throw new Error('Dropbox is busy. Will try again.');
  },
  async receive() {
    let j, fresh = !this.cursor;
    const list = async () => { try { return await this.rpc('files/list_folder', { path: '/Recipes', limit: 2000 }); } catch (e) { if (e instanceof Missing) return null; throw e; } };
    if (fresh) j = await list();
    else try { j = await this.rpc('files/list_folder/continue', { cursor: this.cursor }); } catch (e) { if (navigator.onLine === false || e instanceof TypeError || !/reset|not_found|path/.test(e.message)) throw e; fresh = true; j = await list(); }
    if (!j) { this.files = {}; this.cursor = ''; return this.save(); }
    const entries = [...j.entries]; while (j.has_more) { j = await this.rpc('files/list_folder/continue', { cursor: j.cursor }); entries.push(...j.entries); }
    const keep = new Set(), get = [];
    for (const e of entries) {
      const p = e.path_lower;
      if (e['.tag'] === 'deleted') { delete this.files[p]; continue; }
      if (e['.tag'] !== 'file' || !/^[^.].*\.json$/i.test(e.name)) continue;
      keep.add(p); if (!this.files[p] || this.files[p].rev !== e.rev) get.push(p);
    }
    if (fresh) for (const p of Object.keys(this.files)) if (!keep.has(p)) delete this.files[p];
    let done = 0; const bad = [];
    const worker = async () => { while (get.length) { const p = get.shift(); let d; try { d = await this.down(p); } catch (e) { if (e instanceof Missing) continue; throw e; } const t = await d.r.text(); try { this.files[p] = { rev: d.rev, rec: Model.clean(JSON.parse(t)) }; } catch { bad.push(p); } if (++done % 20 === 0) this.changed(this.view()); } };
    await Promise.all([1, 2, 3, 4, 5, 6].map(worker));
    this.cursor = bad.length ? '' : j.cursor; this.save();     // an unreadable file gets another look next time
  },

  note() {
    const el = document.querySelector('#sync'); if (!el) return; const n = this.queue.length;
    const t = this.error === 'signed out' || !this.tok ? 'Signed out of Dropbox. <button data-sync="in">Sign in</button>' : this.error === 'offline' ? (n ? n + ' to send when you’re back online' : 'Offline. Showing your saved copy.')
      : this.error ? 'Couldn’t sync. <button data-sync="now">Try again</button>' : this.busy ? (Object.keys(this.files).length ? '' : 'Getting your recipes…') : n ? n + ' to send' : '';
    el.innerHTML = t; el.hidden = !t;
  },
  hello(msg) {
    document.querySelector('#app').style.display = 'none';
    const d = document.createElement('div'); d.className = 'hello';
    d.innerHTML = `<img src="icon-192.png" alt=""><h1>Recipe Box</h1><p>${DROPBOX_APP_KEY ? 'Sign in with the Dropbox account that holds the family recipes. This app can only see its own recipe folder.' : 'This page isn’t connected to Dropbox yet.'}</p><p class="err" ${msg ? '' : 'hidden'}></p>
      ${DROPBOX_APP_KEY ? '<button class="main" id="go">Sign in with Dropbox</button><button class="quiet" id="code">Use a code instead</button><form id="codeform" hidden class="bar"><input placeholder="Paste the code" autocomplete="off" aria-label="Code from Dropbox"><button>Continue</button></form>' : ''}`;
    document.body.append(d); const err = d.querySelector('.err'); err.textContent = msg || ''; if (!DROPBOX_APP_KEY) return;
    d.querySelector('#go').onclick = () => this.signIn(false);
    d.querySelector('#code').onclick = () => { d.querySelector('#codeform').hidden = false; this.signIn(true); };
    d.querySelector('#codeform').onsubmit = async e => { e.preventDefault(); try { await this.finish(d.querySelector('input').value.trim()); location.reload(); } catch (x) { err.hidden = false; err.textContent = x.message; } };
  },
  async start(changed) {
    this.changed = changed;
    if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => { });
    if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => { });
    const q = new URLSearchParams(location.search); let msg = '';
    if (q.get('code') || q.get('error')) {
      history.replaceState(null, '', location.pathname);
      if (q.get('code')) try { await this.finish(q.get('code'), q.get('state')); } catch (e) { msg = e.message; } else msg = 'Dropbox sign-in was canceled.';
    }
    if (!this.tok && !Object.keys(this.files).length) { this.hello(msg); return null; }
    document.addEventListener('click', e => { const b = e.target.closest('[data-sync]'); if (b) b.dataset.sync === 'in' ? this.signIn(false) : this.sync(); });
    window.addEventListener('online', () => this.sync());
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') this.sync(); });
    setInterval(() => { if (document.visibilityState === 'visible') this.sync(); }, 60000);
    setTimeout(() => this.sync(), 0); this.note();
    return this.view();
  },
};
