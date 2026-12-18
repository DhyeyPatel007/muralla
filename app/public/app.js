// Muralla console. No framework. Server text only ever enters the page as text nodes.
(() => {
  const $ = (s, r = document) => r.querySelector(s);
  const app = $('#app'), say = $('#say'), calm = matchMedia('(prefers-reduced-motion: reduce)');
  let S = null, stream = null, wall = null, stage = null, skew = 0, online = true, lastHead = '', detail = null, sysPick = null;
  const seen = new Set(), ui = { level: 'all', find: '' };
  const keep = { get: (k) => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch { /* private mode */ } } };
  let lang = keep.get('lang') === 'en' ? 1 : 0;

  const t = (k, v = {}) => (window.TEXT[k]?.[lang] ?? k).replace(/\{(\w+)\}/g, (_, x) => v[x] ?? '');
  const loc = () => (lang ? 'en-GB' : 'es-PE');
  const num = (n) => Number(n).toLocaleString(lang ? 'en-GB' : 'de-DE');
  const hour = (ts) => new Date(ts).toLocaleTimeString(loc(), { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false });
  const date = (ts) => new Date(ts).toLocaleString(loc(), { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hour12: false });
  const aname = (o) => (lang && (o.en || o.aen)) || o.name;
  const now = () => Date.now() + skew;

  function h(tag, props, ...kids) {
    const e = document.createElement(tag);
    for (const [k, v] of Object.entries(props || {})) {
      if (v === undefined || v === null || v === false) continue;
      if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
      else if (k === 'class') e.className = v;
      else if (['value', 'checked', 'disabled'].includes(k)) e[k] = v;
      else e.setAttribute(k, v === true ? '' : v);
    }
    e.append(...kids.flat(9).filter((x) => x !== null && x !== undefined && x !== false));
    return e;
  }
  let sayT;
  const tell = (m) => { say.textContent = m; say.classList.add('on'); clearTimeout(sayT); sayT = setTimeout(() => say.classList.remove('on'), 4200); };
  async function call(path, body) {
    let r;
    try { r = await fetch('/api' + path, body === undefined ? {} : { method: 'POST', headers: { 'content-type': 'application/json', 'x-muralla': '1' }, body: JSON.stringify(body) }); } catch { throw new Error('lost'); }
    const v = await r.json().catch(() => ({}));
    if (r.status === 401 && path !== '/login') { S = null; stream?.close(); stream = null; gate(); }
    if (!r.ok) throw new Error(v.error || 'server');
    return v;
  }
  const act = async (e, path, body, done) => {
    const b = e?.currentTarget; if (b?.tagName === 'BUTTON') b.disabled = true;
    try { const v = await call(path, body); await pull(); if (done) tell(t(done)); return v; } catch (x) { tell(t(x.message)); if (S) draw(); } finally { if (b?.isConnected && b.tagName === 'BUTTON') b.disabled = false; }
  };

  /* Headline letters widen into place, like stones being seated */
  const title = (text) => {
    let i = 0;
    return h('h1', { 'aria-label': text }, text.split(' ').flatMap((w, k) => [k ? ' ' : null, h('span', { class: 'w', 'aria-hidden': 'true' }, [...w].map((c) => { const s = h('span', { class: 'l' }, c); s.style.setProperty('--i', i++); return s; }))]));
  };
  function makeStage(onPick) {
    wall?.destroy(); const c = h('canvas', { 'aria-hidden': 'true' }); stage = h('div', { class: 'stage' }, c); wall = new Relief(c, onPick ? { onPick, theme: 'night', shield: true, rate: 800, tilt: 1, zoom: 0.97, head: 22 } : { theme: 'night', labels: false, idle: true, shield: true, rate: 260, lift: 1.7, tilt: 1, zoom: 1.3, head: Math.round(innerWidth > 860 ? innerHeight * 0.36 : 60) }); document.fonts?.ready.then(() => wall?.resize()); return stage;
  }
  const svg = (d, box = 24, fill) => { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('viewBox', `0 0 ${box} ${box}`); s.setAttribute('aria-hidden', 'true'); for (const [x, o] of [].concat(d).map((v) => (Array.isArray(v) ? v : [v, 1]))) { const p = document.createElementNS('http://www.w3.org/2000/svg', 'path'); p.setAttribute('d', x); if (fill) { p.setAttribute('fill', 'currentColor'); p.setAttribute('opacity', o); } s.append(p); } if (!fill) s.setAttribute('class', 'ic'); return s; };
  const ICON = { muro: 'M3 6.500 9 4l6 2.500L21 4v13.500L15 20l-6-2.500L3 20zM9 4v13.500M15 6.500V20', incidentes: 'M12 3.500 21 19.500H3zM12 10v4.500M12 17v.1', grietas: 'M14.500 6.500a4 4 0 0 1 5 5L11 20l-4-1-1-4z', evidencia: 'M12 3l7.500 3v5.500c0 4.500-3 7.700-7.500 9.500-4.500-1.800-7.500-5-7.500-9.500V6zM8.700 12l2.300 2.300 4.300-4.600', ajustes: 'M4 7h9M17 7h3M4 17h3M11 17h9M15 5a2 2 0 1 0 .01 0M9 15a2 2 0 1 0 .01 0' };
  const brand = () => h('span', { class: 'brand' }, svg([['M2 5.500 12 2v10.500L2 14z', 1], ['m14 2 10 3.500V10l-10 3z', 0.62], ['m2 16.500 7-1.200V24l-7-2.500z', 0.62], ['m11 15 13-3v9.500L11 24z', 1]], 26, true), 'Muralla');
  const other = () => h('button', { class: 'plain', id: 'lang', onclick: () => { lang = 1 - lang; keep.set('lang', lang ? 'en' : 'es'); lastHead = ''; document.documentElement.lang = lang ? 'en' : 'es'; S ? draw() : gate(); } }, t('other'));

  /* Sign in */
  function gate(err = '', code = false, vals = {}) {
    document.body.classList.remove('hot');
    const first = !$('.gate');
    const form = h('form', { class: 'slab', novalidate: true, onsubmit: async (e) => {
      e.preventDefault(); const f = Object.fromEntries(new FormData(form)), b = $('.go', form); b.disabled = true;
      try { await call('/login', f); await boot(true); } catch (x) {
        if (x.message === 'need_code') return gate(t('need_code'), true, f);
        b.disabled = false; $('.err', form).textContent = t(x.message); form.style.animation = 'none'; form.classList.remove('no'); void form.offsetWidth; form.style.animation = ''; form.classList.add('no');
      }
    } },
    h('div', { class: 'row' }, brand(), other()),
    h('h1', null, t('signin')),
    h('label', { class: 'f' }, t('email'), h('input', { name: 'email', id: 'email', type: 'email', autocomplete: 'username', required: true, value: vals.email || '' })),
    h('label', { class: 'f' }, t('password'), h('input', { name: 'password', id: 'password', type: 'password', autocomplete: 'current-password', required: true, value: vals.password || '' })),
    code && h('label', { class: 'f' }, t('code'), h('input', { name: 'code', id: 'code', inputmode: 'numeric', autocomplete: 'one-time-code', maxlength: '7' })),
    h('p', { class: 'err', role: 'alert' }, err), h('button', { class: 'go' }, t('signin')));
    if (first) {
      app.replaceChildren(h('div', { class: 'gate' }, makeStage(null), h('p', { class: 'claim' }, t('hero')), form));
      wall.set(Array.from({ length: 24 }, (_, i) => ({ id: i, label: '', level: [4, 3, 2, 1, 1, 3, 2, 1, 1, 2, 2, 3, 4, 2, 2, 3, 0, 2, 3, 1, 0, 0, 1, 0][i], state: 'calm' })), null, 1);
    } else { form.style.animation = 'none'; $('.slab').replaceWith(form); $('.claim').textContent = t('hero'); }
    if (code) $('#code').focus();
  }

  /* State */
  async function pull() { const me = S; const v = await call('/state'); if (me && !S) return; skew = v.now - Date.now(); S = v; draw(); }
  async function boot(fromGate) {
    const v = await call('/state'); skew = v.now - Date.now(); S = v; v.events.forEach((e) => seen.add(e.id)); lastHead = '';
    const go = () => { wall?.destroy(); wall = null; stage = null; shown = ''; lastHead = ''; app.replaceChildren(); draw(true); };
    if (fromGate && document.startViewTransition && !calm.matches) document.startViewTransition(go); else go();
    stream?.close(); stream = new EventSource('/api/stream');
    let busy = false, again = false;
    const next = async () => { if (busy) { again = true; return; } busy = true; try { await pull(); } catch { /* the next tick retries */ } busy = false; if (again) { again = false; next(); } };
    stream.addEventListener('change', next);
    stream.onopen = () => { if (!online) { online = true; next(); } };
    stream.onerror = () => { if (S && online) { online = false; draw(); } };
  }

  const status = () => {
    const open = S.incidents.filter((i) => !i.closed), hot = open.find((i) => !i.contained), held = open[0];
    if (hot) return { s: 'breach', i: hot };
    const f = S.events.filter((e) => e.type === 'login_failed' && now() - e.ts < 60000);
    if (!held && f.length >= 5) return { s: 'push', a: f[0] };
    return held ? { s: 'held', i: held } : { s: 'firm' };
  };
  const can = () => S.me.role !== 'auditor';

  const sentence = (e, n = 1) => {
    if (e.type === 'alert' || (e.type === 'file_changed' && e.text)) return e.text || t(e.type);
    const u = e.actor || (lang ? 'unknown account' : 'cuenta desconocida');
    return t(e.type === 'login_failed' && n > 1 ? 'login_failed_n' : e.type, { n: e.type === 'export' ? num(e.n) : n, u });
  };
  const fold = (list) => { const out = []; for (const e of list) { const p = out[out.length - 1]; if (p && p.e.type === e.type && p.e.actor === e.actor && p.e.asset === e.asset && e.type !== 'alert') p.n++; else out.push({ e, n: 1 }); } return out; };

  const views = {
    muro() {
      const st = status(), cracks = S.assets.filter((a) => a.state === 'weak').length;
      const a = st.i || st.a, v = { n: S.assets.length, c: cracks, a: a ? aname(a) : '' };
      const key = st.s + lang + v.a, fresh = key !== lastHead, running = S.drillUntil > now() || S.incidents.some((i) => i.drill && !i.closed);
      const text = !S.assets.length ? t('noassets') : t(st.s + '2', v);
      let root = $('.home');
      if (!root) {
        root = h('div', { class: 'home' }, h('section', { class: 'head' }), h('div', { class: 'grid' }, h('section', { class: 'panel map' }, h('div', { class: 'cap' }, h('h2'), h('span', { class: 'key' }, h('i'), h('span', { class: 'ramp' }), h('i'))), makeStage((id) => { sysPick = sysPick === id ? null : id; draw(); })), h('aside', { class: 'panel side' }), h('section', { class: 'panel hours' }, h('div', { class: 'cap' }, h('h2'), h('span', { class: 'soft' })), h('div', { class: 'bars', 'aria-hidden': 'true' }, S.hours.map(() => h('span', null, h('i', { class: 'no-ok' }), h('i')))), h('div', { class: 'axis soft num' })), h('section', { class: 'panel first' })));
        lastHead = '';
      }
      const head = $('.head', root);
      head.dataset.s = st.s; document.body.classList.toggle('hot', st.s === 'breach');
      const words = fresh || !head.firstChild ? h('div', null, title(t(st.s, v)), h('p', null, text)) : head.firstChild;
      if (!fresh && head.firstChild) $('p', words).textContent = text;
      lastHead = key;
      const btn = can() && h('button', { class: 'go', id: 'drill', disabled: running || !S.assets.length, onclick: (e) => act(e, '/drill', {}) }, t(running ? 'drilling' : 'drill'));
      if (words !== head.firstChild) head.replaceChildren(words); else while (head.children.length > 1) head.lastChild.remove();
      if (btn) head.append(btn);
      const rows = fold(S.events.filter((e) => sysPick === null || e.asset === sysPick)).slice(0, st.i ? 4 : 6), pick = S.assets.find((x) => x.id === sysPick);
      const side = $('.side', root), noteId = st.i ? `${st.i.id}-${st.s}-${st.i.rule}` : '';
      const note = st.i && (side.firstChild?.dataset?.n === noteId + lang ? side.firstChild : h('div', { class: 'note ' + st.s, 'data-n': noteId + lang }, h('b', null, t('r_' + st.i.rule, { a: aname(st.i) })), st.i.drill ? h('p', null, t('isdrill')) : null, h('a', { class: 'go', href: '#incidente-' + st.i.id }, t('open'))));
      side.replaceChildren(...[note, h('div', { class: 'log' }, h('h2', null, pick ? aname(pick) : t('live')), rows.length ? h('ul', null, rows.map(({ e, n }) => { const isNew = !seen.has(e.id); seen.add(e.id); return h('li', { class: isNew && 'new' }, h('i', { class: 'dot ' + (e.type === 'login_failed' || e.type === 'export' || e.level >= 12 ? 'hot' : e.type === 'alert' ? 'cool' : '') }), h('span', null, h('strong', null, aname(e)), h('br'), h('span', { class: 'soft' }, sentence(e, n))), h('span', { class: 'num soft' }, hour(e.ts).slice(0, 5))); })) : h('p', { class: 'soft' }, t('quiet')))].filter(Boolean));
      const M = $('.map', root), tilt = st.s === 'breach' || st.s === 'push'; M.classList.toggle('dark', tilt);
      $('h2', M).textContent = t('activity'); const K = M.querySelectorAll('.key i'); K[0].textContent = t('lo'); K[1].textContent = t('hi');
      const HH = $('.hours', root), top = Math.max(8, ...S.hours.map((x) => x[0] + x[1])); $('h2', HH).textContent = t('signins'); $('.cap .soft', HH).textContent = t('failed');
      HH.querySelectorAll('.bars span').forEach((b, i) => { const [ok, bad] = S.hours[i]; b.children[0].style.height = (bad ? Math.max(3, (bad / top) * 100) : 0) + '%'; b.children[1].style.height = (ok ? Math.max(2, (ok / top) * 100) : 0) + '%'; });
      $('.axis', HH).replaceChildren(...[23, 17, 11, 5, 0].map((k) => h('span', null, k ? new Date(now() - k * 36e5).toLocaleTimeString(loc(), { hour: '2-digit', minute: '2-digit', hour12: false }).slice(0, 3) + '00' : t('now'))));
      const todo = S.weak.filter((w) => !w.fixed).slice(0, 3);
      $('.first', root).replaceChildren(h('div', { class: 'cap' }, h('h2', null, t('first')), h('a', { href: '#grietas', class: 'plain' }, t('all'))), todo.length ? h('ul', null, todo.map((w) => h('li', null, h('span', null, h('strong', null, (lang && w.en) || w.title), h('br'), h('span', { class: 'soft' }, aname({ name: w.name, en: w.aen }))), h('span', { class: 'soft' }, t('days', { n: Math.floor((now() - w.found) / 864e5) }))))) : h('p', { class: 'soft' }, t('nofix')));
      requestAnimationFrame(() => {
        if (!S || !wall) return;
        wall.set(S.assets.map((x) => ({ id: x.id, label: aname(x), level: Math.min(4, 4 * Math.sqrt(x.n / Math.max(1, ...S.assets.map((y) => y.n)))), note: num(x.n), state: x.state })), sysPick, 1);
      });
      return root;
    },
    incidentes() {
      const L = S.incidents;
      return h('div', { class: 'page' }, title(L.length ? t('incidents') : t('noinc')), L.length ? h('ul', { class: 'list panel' }, L.map((i) => h('li', { class: i.closed && 'done' }, h('div', null, h('a', { href: '#incidente-' + i.id }, t('r_' + i.rule, { a: aname(i) })), h('p', { class: 'soft num' }, date(i.opened) + (i.drill ? ', ' + t('isdrill').toLowerCase() : ''))), h('span', { class: !i.contained && !i.closed ? 'bad' : '' }, t(i.closed ? 's_closed' : i.contained ? 's_held' : 's_open'))))) : h('p', null, t('noinc2')));
    },
    incidente(id) {
      const i = S.incidents.find((x) => x.id === id);
      if (!i) return views.incidentes();
      if (detail?.id !== id || detail.stamp !== stamp(i)) { const s = stamp(i); call('/incidents/' + id).then((d) => { detail = { id, stamp: s, ...d }; draw(); }).catch(() => {}); }
      const D = detail?.id === id ? detail : { events: [], log: [] }, left = i.tasks.filter((k) => !k.at), told = i.tasks.find((k) => k.k === 'anpd').at;
      const line = fold(D.events);
      return h('div', { class: 'page' },
        h('div', null, h('a', { class: 'plain', href: '#incidentes' }, t('back')), title(t('r_' + i.rule, { a: aname(i) })), i.how && h('p', { class: ['manual', 'failed'].includes(i.how) ? 'bad' : '' }, t('how_' + i.how))),
        h('section', { class: 'rule', id: 'rule', 'data-open': i.opened, 'data-told': told || i.closed || '' }, h('div', null, h('b', { class: 'num' }), h('p')), h('div', { class: 'run', 'aria-hidden': 'true' }, h('i', { id: 'used' }))),
        h('div', { class: 'cols' },
          h('section', { class: 'panel' }, h('h2', null, t('happened')), h('ol', { class: 'line' }, line.map(({ e, n }) => h('li', null, h('i', { class: 'dot hot' }), h('span', null, h('strong', null, sentence(e, n)), e.ip ? h('span', { class: 'soft' }, h('br'), e.ip) : null), h('span', { class: 'num soft' }, hour(e.ts)))))),
          h('section', { class: 'panel' }, h('h2', null, t('todo', { n: left.length })), h('div', null, i.tasks.map((k) => h('label', { class: 'task' }, h('input', { type: 'checkbox', id: 'k-' + k.k, checked: !!k.at, disabled: !can() || !!i.closed, onchange: (e) => act(null, `/incidents/${i.id}/task`, { k: k.k, done: e.target.checked }) }), h('span', null, t(k.k)), k.by && h('small', null, k.by)))),
            h('div', { class: 'acts' }, can() && !i.closed && [
              !i.contained && i.actor && h('button', { class: 'go', id: 'contain', onclick: (e) => act(e, `/incidents/${i.id}/contain`, {}) }, t('contain')),
              !i.contained && !i.drill && h('button', { class: 'plain', id: 'manual', onclick: (e) => act(e, `/incidents/${i.id}/contain`, { manual: true }) }, t('manual')),
              i.contained && h('button', { class: 'go', id: 'close', disabled: !i.drill && left.length > 0, onclick: (e) => act(e, `/incidents/${i.id}/close`, {}) }, t(i.drill ? 'closedrill' : 'close'))],
            h('button', { class: 'go alt', id: 'copy', onclick: () => navigator.clipboard.writeText(report(i, D)).then(() => tell(t('copied')), () => tell(t('server'))) }, t('copy')))),
          h('section', { class: 'panel' }, h('h2', null, t('trail')), h('ol', { class: 'line' }, D.log.map((r) => h('li', null, h('i', { class: 'dot cool' }), h('span', null, h('strong', null, t('a_' + r.action)), h('br'), h('span', { class: 'soft' }, r.who)), h('span', { class: 'num soft' }, hour(r.ts))))))));
    },
    grietas() {
      const open = S.weak.filter((w) => !w.fixed), q = ui.find.toLowerCase();
      const L = S.weak.filter((w) => (ui.level === 'all' || w.level === ui.level) && (!q || `${w.title} ${w.en || ''} ${aname(w)} ${w.aen || ''}`.toLowerCase().includes(q)));
      return h('div', { class: 'page' }, title(open.length ? t('weakh', { n: open.length }) : t('weak0')),
        h('div', { class: 'filters' }, h('label', { class: 'f' }, t('search'), h('input', { id: 'find', type: 'search', value: ui.find, oninput: (e) => { ui.find = e.target.value; draw(); } })), ['all', 'high', 'medium', 'low'].map((l) => h('button', { class: 'plain', id: 'l-' + l, 'aria-pressed': String(ui.level === l), onclick: () => { ui.level = l; draw(); } }, t(l)))),
        L.length ? h('ul', { class: 'list panel' }, L.map((w) => h('li', { class: w.fixed && 'done' }, h('div', null, h('strong', null, (lang && w.en) || w.title), h('p', { class: 'soft' }, h('span', { class: !w.fixed && w.level === 'high' ? 'bad' : '' }, t(w.level)), ` · ${aname({ name: w.name, en: w.aen })} · ${t('days', { n: Math.floor((now() - w.found) / 864e5) })}`)), can() && h('button', { class: 'plain', id: 'w-' + w.id, onclick: (e) => act(e, '/weak/' + w.id, { fixed: !w.fixed }) }, t(w.fixed ? 'reopen' : 'fix'))))) : h('p', null, t('nomatch')));
    },
    evidencia() {
      const C = S.checks, ok = C.filter((c) => c.ok).length;
      const fact = (c) => (c.k === 'chain' ? t(c.ok ? 'rows' : 'broken', { n: num(c.n) }) : c.k === 'two' ? t('of', { n: c.n, m: c.of }) : c.at ? date(c.at) : '');
      const box = h('div', { class: 'scroll' });
      const load = async (loud) => { try { const a = await call('/audit'); if (loud) tell(t(a.check.ok ? 'rows' : 'broken', { n: num(a.check.ok ? a.check.rows : a.check.at) })); box.replaceChildren(h('table', null, h('tbody', null, a.rows.map((r) => h('tr', null, h('td', { class: 'num' }, String(r.seq)), h('td', { class: 'num' }, date(r.ts)), h('td', null, t('a_' + r.action)), h('td', null, r.detail), h('td', null, r.who), h('td', null, h('code', null, r.hash.slice(0, 10)))))))); } catch (x) { if (loud) tell(t(x.message)); } };
      load();
      return h('div', { class: 'page' }, title(t('proofh', { n: ok, m: C.length })),
        h('ul', { class: 'list panel' }, C.map((c) => h('li', null, h('div', null, h('strong', null, t('c_' + c.k)), h('p', { class: 'soft num' }, [c.art ? t('art', { n: c.art }) : t('own'), fact(c)].filter(Boolean).join(' · '))), h('span', { class: c.ok ? 'good' : 'bad' }, t(c.ok ? 'yes' : 'no'))))),
        h('p', { class: 'soft' }, t('legal')),
        h('section', { class: 'panel' }, h('div', { class: 'cap' }, h('h2', null, t('logh')), h('button', { class: 'plain', id: 'verify', onclick: () => load(true) }, t('verify'))), box));
    },
    ajustes() {
      const admin = S.me.role === 'admin';
      const form = (id, path, keys, kids) => h('form', { class: 's', id, onsubmit: async (e) => { e.preventDefault(); const f = e.target, b = Object.fromEntries(new FormData(f)); try { await call(path, b); f.reset(); await pull(); tell(t('saved')); } catch (x) { tell(t(x.message)); } } }, kids);
      const field = (name, label, p = {}) => h('label', { class: 'f' }, label, h('input', { name, id: 'f-' + name + (p.n || ''), required: true, ...p }));
      const two = h('section', { class: 'panel' }, h('h2', null, t('two')), S.me.totp ? h('p', null, t('twoon')) : h('div', { class: 'acts' }, h('button', { class: 'go', id: 'two', onclick: async () => { try { const k = await call('/totp/start', {}); two.replaceChildren(h('h2', null, t('two')), h('p', null, t('twooff')), h('p', { class: 'key' }, k.key.match(/.{4}/g).join(' ')), form('tf', '/totp/confirm', 0, [field('code', t('code'), { inputmode: 'numeric', autocomplete: 'one-time-code' }), h('button', { class: 'go' }, t('confirm'))])); $('#f-code').focus(); } catch (x) { tell(t(x.message)); } } }, t('start'))));
      return h('div', { class: 'page' }, title(t('setup')), h('div', { class: 'cols' }, two,
        h('section', { class: 'panel' }, h('h2', null, t('auto')), h('p', null, t('autoon') + (S.hook ? '' : ' ' + t('nohook'))), h('div', { class: 'acts' }, h('strong', null, t(S.auto ? 'on' : 'off')), admin && h('button', { class: 'plain', id: 'auto', onclick: (e) => act(e, '/auto', { on: !S.auto }) }, t(S.auto ? 'stop' : 'start')))),
        admin && h('section', { class: 'panel' }, h('h2', null, t('addsys')), form('af', '/assets', 0, [field('name', t('name')), h('button', { class: 'go' }, t('add'))])),
        admin && h('section', { class: 'panel' }, h('h2', null, t('adduser')), form('uf', '/users', 0, [field('name', t('name'), { n: '2' }), field('email', t('email'), { type: 'email', n: '2' }), field('password', t('pw12'), { type: 'password', autocomplete: 'new-password', minlength: '12', n: '2' }), h('label', { class: 'f' }, t('role'), h('select', { name: 'role', id: 'f-role' }, ['analyst', 'auditor', 'admin'].map((r) => h('option', { value: r }, t(r))))), h('button', { class: 'go' }, t('add'))]))));
    },
  };
  const stamp = (i) => [i.rule, i.contained, i.how, i.closed, ...i.tasks.map((k) => k.at)].join();

  function tickClock() {
    const r = $('#rule'); if (!r) return;
    const end = Number(r.dataset.open) + 1728e5, told = r.dataset.told, left = end - now();
    r.className = 'rule' + (told ? ' calm' : left <= 0 ? ' late' : '');
    const s = Math.max(0, Math.floor(left / 1000)), p = (n) => String(n).padStart(2, '0');
    $('b', r).textContent = told ? t('told') : left <= 0 ? t('late') : `${p(Math.floor(s / 3600))}:${p(Math.floor(s / 60) % 60)}:${p(s % 60)}`;
    $('p', r).textContent = told || left <= 0 ? '' : t('clock');
    $('#used', r).style.width = (told ? 100 : Math.max(0, Math.min(100, (left / 1728e5) * 100))) + '%';
  }
  setInterval(tickClock, 1000);

  function report(i, D) {
    const L = lang ? ['DRAFT INCIDENT REPORT', 'Entity', 'Number', 'Opened', 'Event', 'Account', 'Records involved', 'Containment', 'Not contained', 'Timeline', 'Pending', 'Check every figure before sending.', 'DRILL. NOT A REAL INCIDENT.'] : ['BORRADOR DE REPORTE DE INCIDENTE', 'Entidad', 'Número', 'Apertura', 'Hecho', 'Cuenta', 'Registros involucrados', 'Contención', 'Sin contener', 'Cronología', 'Pendiente', 'Verifique cada dato antes de enviarlo.', 'SIMULACRO. NO ES UN INCIDENTE REAL.'];
    return [i.drill ? L[12] + '\n' : null, L[0], `${L[1]}: ${S.org}`, `${L[2]}: ${i.id}`, `${L[3]}: ${new Date(i.opened).toLocaleString(loc())}`, `${L[4]}: ${t('r_' + i.rule, { a: aname(i) })}`, i.actor && `${L[5]}: ${i.actor}`, i.n ? `${L[6]}: ${num(i.n)}` : null, `${L[7]}: ${i.contained ? new Date(i.contained).toLocaleString(loc()) + '. ' + t('how_' + i.how) : L[8]}`, '', L[9], ...fold(D.events).map(({ e, n }) => `${hour(e.ts)}  ${sentence(e, n)}${e.ip ? ' (' + e.ip + ')' : ''}`), '', `${L[10]}: ${i.tasks.filter((k) => !k.at).map((k) => t(k.k)).join('; ') || '0'}`, '', L[11]].filter((x) => x !== null && x !== undefined && x !== false).join('\n');
  }

  /* Draw */
  const NAV = [['muro', 'wall'], ['incidentes', 'incidents'], ['grietas', 'weak'], ['evidencia', 'proof'], ['ajustes', 'setup']];
  const route = () => { const x = location.hash.slice(1), m = x.match(/^incidente-(\d+)$/); return m ? ['incidente', Number(m[1])] : [views[x] ? x : 'muro']; };
  let shown = '';
  function draw(force) {
    if (!S) return;
    const [v, id] = route(), key = v + (id || '') + lang, moved = shown !== key;
    const act0 = document.activeElement, fid = act0?.id, sel = fid === 'find' ? act0.selectionStart : null;
    // Never wipe a form someone is filling in.
    if (!force && !moved && v === 'ajustes' && act0?.closest?.('form')) return;
    if (v !== 'muro') { document.body.classList.remove('hot'); if (wall) { wall.destroy(); wall = null; } }
    const main = $('main');
    const body = views[v](id);
    if (!moved && main && !force) $$still(body);
    const kids = [
      !online && h('p', { class: 'lost', role: 'alert' }, t('lost')),
      h('header', { class: 'top' }, brand(), h('nav', { 'aria-label': 'Muralla' }, NAV.map(([r, k]) => h('a', { href: '#' + r, 'aria-current': (r === v || (r === 'incidentes' && v === 'incidente')) && 'page' }, svg(ICON[r]), t(k)))), h('div', { class: 'end' }, S.site && h('a', { class: 'plain', id: 'site', href: S.site }, t('site')), h('span', { class: 'org soft' }, S.org), other(), h('button', { class: 'plain', id: 'out', onclick: async () => { try { await call('/logout', {}); } catch { /* already out */ } S = null; stream?.close(); stream = null; detail = null; shown = ''; wall?.destroy(); wall = null; history.replaceState(null, '', '/'); gate(); } }, t('out')))),
    ].filter(Boolean);
    if (main && main.parentNode) {
      [...app.children].forEach((c) => c !== main && c.remove()); main.before(...kids);
      if (main.firstChild !== body) main.replaceChildren(body);
    } else app.replaceChildren(...kids, h('main', { id: 'main', tabindex: '-1' }, body));
    shown = key; tickClock();
    const nv = $('.top nav'), cur = $('[aria-current]', nv); if (cur && nv.scrollWidth > nv.clientWidth) nv.scrollLeft = cur.offsetLeft - nv.offsetLeft - (nv.clientWidth - cur.offsetWidth) / 2;
    document.title = `${t(NAV.find(([r]) => r === v)?.[1] || 'incidents')} – Muralla`;
    if (fid && $('#' + fid)) { const e = $('#' + fid); if (e !== document.activeElement) { e.focus({ preventScroll: true }); if (sel !== null) e.setSelectionRange(sel, sel); } }
  }
  const $$still = (b) => { if (!b.classList.contains('home')) b.querySelectorAll('.l').forEach((e) => { e.style.animation = 'none'; }); };
  addEventListener('hashchange', () => {
    if (!S) return;
    const go = () => { lastHead = ''; draw(); scrollTo(0, 0); $('main').focus({ preventScroll: true }); };
    if (document.startViewTransition && !calm.matches) document.startViewTransition(go); else go();
  });
  document.documentElement.lang = lang ? 'en' : 'es';
  boot().catch(() => { if (!$('.gate')) gate(); });
})();
