/* A small view layer: templates with {{ holes }}, loops, conditions and components.
   No dependencies, no eval, so the site works under a strict content security policy. */
(() => {
  const views = {};
  const HOLE = /\{\{([^}]*)\}\}/g;
  const EVENTS = { 'data-onclick': 'click', 'data-oninput': 'input', 'data-onchange': 'change', 'data-onsubmit': 'submit', 'data-onmouseenter': 'mouseenter', 'data-onfocus': 'focusin' };
  let queue = [];

  const read = (expr, scope) => {
    const key = expr.trim();
    if (key === 'true' || key === 'false') return key === 'true';
    return key.split('.').reduce((o, p) => (o === null || o === undefined ? o : o[p]), scope);
  };
  const resolve = (text, scope) => {
    const only = text.match(/^\s*\{\{([^}]*)\}\}\s*$/);
    return only ? read(only[1], scope) : text.replace(HOLE, (_, e) => read(e, scope) ?? '');
  };

  class View {
    constructor(props) { this.props = props; this.state = {}; }
    setState(next) { this.state = { ...this.state, ...next }; this.redraw?.(); }
    forceUpdate() { this.redraw?.(); }
    renderVals() { return {}; }
  }

  /* Each piece is { nodes(), update(scope), destroy() }. Values are written only when they change. */
  const many = (list, scope) => {
    const parts = [...list].map((n) => build(n, scope)).filter(Boolean);
    return { nodes: () => parts.flatMap((p) => p.nodes()), update: (s) => parts.forEach((p) => p.update(s)), destroy: () => parts.forEach((p) => p.destroy()) };
  };
  const still = (node) => ({ nodes: () => [node], update() {}, destroy() {} });

  function text(node, scope) {
    const copy = node.cloneNode(), source = node.nodeValue;
    if (!source.includes('{{')) return still(copy);
    let last;
    const update = (s) => { const v = String(source.replace(HOLE, (_, e) => read(e, s) ?? '')); if (v !== last) copy.nodeValue = last = v; };
    update(scope);
    return { nodes: () => [copy], update, destroy() {} };
  }

  function each(node, scope) {
    const end = document.createComment(''), rows = [], as = node.dataset.as;
    const update = (s) => {
      const items = read(node.dataset.each, s) || [];
      while (rows.length > items.length) { const r = rows.pop(); r.destroy(); r.nodes().forEach((n) => n.remove()); }
      items.forEach((item, i) => {
        const inner = { ...s, [as]: item };
        if (rows[i]) return rows[i].update(inner);
        rows[i] = many(node.content.childNodes, inner);
        if (end.parentNode) end.before(...rows[i].nodes());
      });
    };
    update(scope);
    return { nodes: () => [...rows.flatMap((r) => r.nodes()), end], update, destroy: () => rows.forEach((r) => r.destroy()) };
  }

  function when(node, scope) {
    const end = document.createComment(''); let body = null;
    const update = (s) => {
      const on = Boolean(read(node.dataset.if, s));
      if (on && body) body.update(s);
      else if (on) { body = many(node.content.childNodes, s); if (end.parentNode) end.before(...body.nodes()); }
      else if (body) { body.destroy(); body.nodes().forEach((n) => n.remove()); body = null; }
    };
    update(scope);
    return { nodes: () => [...(body ? body.nodes() : []), end], update, destroy: () => body?.destroy() };
  }

  function child(node, scope) {
    const host = document.createElement('div'), given = [...node.attributes].filter((a) => a.name !== 'data-view');
    const props = (s) => Object.fromEntries(given.map((a) => [a.name, resolve(a.value, s)]));
    const made = create(node.dataset.view, props(scope));
    host.append(...made.nodes());
    return { nodes: () => [host], update: (s) => made.setProps(props(s)), destroy: made.destroy };
  }

  function element(node, scope) {
    const el = node.cloneNode(false), live = [];
    const kids = many(node.childNodes, scope); el.append(...kids.nodes());
    for (const { name, value } of [...node.attributes]) {
      if (!value.includes('{{')) continue;
      el.removeAttribute(name);
      if (name === 'ref') { const f = read(value.replace(HOLE, '$1'), scope); queue.push(() => f(el)); continue; }
      let last;
      if (EVENTS[name]) { el.addEventListener(EVENTS[name], (e) => last?.(e)); live.push((s) => { last = resolve(value, s); }); }
      else if (name === 'value') live.push((s) => { const v = String(resolve(value, s) ?? ''); if (el.value !== v) el.value = v; });
      else if (name === 'checked' || name === 'disabled') live.push((s) => { const v = Boolean(resolve(value, s)); if (el[name] !== v) el[name] = v; });
      else live.push((s) => { const v = resolve(value, s); if (v === last) return; last = v; if (v === null || v === undefined) el.removeAttribute(name); else el.setAttribute(name, v); });
    }
    live.forEach((f) => f(scope));
    return { nodes: () => [el], update: (s) => { kids.update(s); live.forEach((f) => f(s)); }, destroy: kids.destroy };
  }

  function build(node, scope) {
    if (node.nodeType === 3) return text(node, scope);
    if (node.nodeType !== 1) return null;
    if (node.dataset.each) return each(node, scope);
    if (node.dataset.if) return when(node, scope);
    if (node.dataset.view) return child(node, scope);
    return element(node, scope);
  }

  function create(name, props) {
    const { Component, template } = views[name], it = new Component(props);
    const body = many(template.content.childNodes, it.renderVals());
    it.redraw = () => { body.update(it.renderVals()); it.componentDidUpdate?.(); flush(); };
    queue.push(() => it.componentDidMount?.());
    return { nodes: body.nodes, setProps: (p) => { it.props = p; it.redraw(); }, destroy: () => { it.redraw = null; body.destroy(); it.componentWillUnmount?.(); } };
  }
  function flush() { const q = queue; queue = []; q.forEach((f) => f()); }

  const tpl = (html) => { const t = document.createElement('template'); t.innerHTML = html; return t; };
  window.Muralla = {
    View,
    /* A reusable component: its markup and its class. */
    view(name, html, make) { views[name] = { template: tpl(html), Component: make(window.Muralla) }; },
    /* A page: reads <template id="page">, replaces the ready-made Spanish copy in #app. */
    page(titles, make) {
      const email = window.MURALLA_CONFIG?.email?.trim(), source = document.getElementById('page').innerHTML;
      views.page = { template: tpl(email ? source.replaceAll('[SU CORREO]', email.replace(/[<>"&]/g, '')) : source), Component: make(window.Muralla) };
      const name = () => { document.documentElement.lang = window.Muralla.LANG.get(); document.title = titles[window.Muralla.LANG.get()]; };
      const body = create('page', {}); document.getElementById('app').replaceChildren(...body.nodes()); flush(); name(); window.Muralla.LANG.on(name);
      // Landing on a #section: aim again once fonts and images settle, unless the visitor has started to scroll.
      if (location.hash.length > 1) {
        let free = true; for (const e of ['wheel', 'touchstart', 'keydown', 'pointerdown']) addEventListener(e, () => { free = false; }, { once: true, passive: true });
        const aim = () => { if (free) document.getElementById(decodeURIComponent(location.hash.slice(1)))?.scrollIntoView({ behavior: 'instant' }); };
        aim(); document.fonts?.ready.then(() => requestAnimationFrame(aim)); addEventListener('load', () => setTimeout(aim, 120));
      }
    },
  };
})();
