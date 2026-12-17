// The water service's layer over the city map: pressure meters and inspected objects in a panel and on the map,
// and a ring round each open problem showing whether it waits, a crew is on its way or at work. The problems
// themselves, residents' reports and the crews' log stay in the city map's own list on the left. Staff (a browser
// where the dispatcher signed in) always see the layer; residents only when the water service turns it on.
window.WorkLayer = (() => {
  const OPS = 'https://zieioaimuosozshkvxfg.supabase.co/functions/v1/ops';
  const REFRESH_MS = 15000;
  // a panel that has not heard from the server for this long says so in red
  const STALE_MS = 60000;
  const LOW_PRESSURE = 0.6;
  // the city map colours a problem by what is wrong: no water red, the rest amber
  const DRY = ['no_water', 'dirty_water', 'mudflow_damage'];
  const ISTATE = { repair: ['Ремонт', '#FBE4E1', '#A62B1E'], service: ['Обслуживание', '#F8ECD5', '#86560A'], ok: ['Исправны', '#DDEFF2', '#06657A'] };
  const CSS = `
    .wl { position: absolute; top: 12px; right: 12px; z-index: 4; width: min(380px, calc(100% - 24px)); max-height: calc(100% - 24px); display: flex; flex-direction: column;
      font: 14px/1.4 "Golos Text", sans-serif; color: #0F1C1F; font-variant-numeric: tabular-nums; }
    .wl-open { align-self: flex-end; display: inline-flex; align-items: center; gap: 8px; height: 38px; padding: 0 14px; border: 0; border-radius: 4px; background: #0F1C1F; color: #fff; font-weight: 500; cursor: pointer; box-shadow: 0 2px 8px rgba(15, 28, 31, .2); }
    .wl-open b { min-width: 22px; padding: 1px 6px; border-radius: 10px; background: #D23A2A; font-size: 12px; text-align: center; }
    .wl-open b.calm { background: rgba(255, 255, 255, .2); }
    .wl-panel { overflow-y: auto; border-radius: 8px; background: rgba(255, 255, 255, .97); box-shadow: 0 0 0 1px rgba(15, 28, 31, .12), 0 6px 24px rgba(15, 28, 31, .14); animation: wl-in .2s cubic-bezier(.2, .7, .2, 1); }
    @keyframes wl-in { from { opacity: 0; transform: translateY(-6px); } }
    @media (prefers-reduced-motion: reduce) { .wl-panel { animation: none; } }
    .wl-head { position: sticky; top: 0; z-index: 1; display: flex; align-items: center; gap: 8px; padding: 12px 14px 10px; background: #fff; border-bottom: 1px solid rgba(15, 28, 31, .12); }
    .wl-head b { font-size: 15px; font-weight: 600; }
    .wl-head small { color: #7B898C; font-size: 12px; }
    .wl-head small.stale { color: #D23A2A; }
    .wl-head button { margin-left: auto; height: 28px; padding: 0 10px; border: 1px solid rgba(15, 28, 31, .12); border-radius: 4px; background: #fff; font-size: 13px; cursor: pointer; }
    .wl-body { padding: 10px 14px 14px; }
    .wl-staff { margin-bottom: 10px; padding: 8px 10px; border-radius: 4px; background: #F3F6F6; font-size: 13px; color: #47565A; }
    .wl h4 { margin: 16px 0 6px; font-size: 13px; font-weight: 600; color: #47565A; display: flex; justify-content: space-between; }
    .wl h4 small { font-weight: 400; color: #7B898C; }
    .wl ul { list-style: none; margin: 0; padding: 0; display: grid; gap: 6px; }
    .wl-rows div { display: grid; grid-template-columns: 40px 1fr auto; gap: 8px; padding: 5px 0; border-top: 1px solid rgba(15, 28, 31, .08); font-size: 13px; }
    .wl-rows div:first-child { border-top: 0; }
    .wl-rows b { font-weight: 600; } .wl-rows small { color: #7B898C; }
    .wl-rows .low { color: #D23A2A; font-weight: 600; }
    .wl-chips { display: flex; flex-wrap: wrap; gap: 4px; margin-bottom: 6px; }
    .wl-chips span { padding: 2px 8px; border-radius: 10px; font-size: 12px; font-weight: 500; }
    .wl-empty { font-size: 13px; color: #7B898C; }
    /* a ring round the city map's circle of a problem: waiting pulses out fast, a crew on its way closes in dashed,
       a crew at work pulses out slow in water blue; the ring takes no clicks, so the circle under it opens the problem */
    .wl-ring { width: 22px; height: 22px; border-radius: 50%; pointer-events: none; }
    .wl-ring::after { content: ''; position: absolute; inset: 0; border-radius: 50%; border: 2px solid var(--c); opacity: 0; }
    .wl-ring.open::after { animation: wl-out-ring 1.4s ease-out infinite; }
    .wl-ring.crew_sent::after { border-style: dashed; animation: wl-in-ring 1.8s ease-in infinite; }
    .wl-ring.on_site::after { border-color: #0A7F97; animation: wl-out-ring 2.4s ease-out infinite; }
    @keyframes wl-in-ring { from { transform: scale(2.6); opacity: 0; } 70% { opacity: .9; } to { transform: scale(1); opacity: 0; } }
    @keyframes wl-out-ring { from { transform: scale(1); opacity: .8; } to { transform: scale(2.4); opacity: 0; } }
    @media (prefers-reduced-motion: reduce) { .wl-ring::after { animation: none; opacity: .8; } }
    .wl-meter { padding: 2px 6px; border-radius: 4px; background: #fff; box-shadow: 0 0 0 1px rgba(15, 28, 31, .25); font: 12px/1.3 "Golos Text", sans-serif; color: #0F1C1F; white-space: nowrap; }
    .wl-meter b { font-weight: 600; }
    .wl-meter.none { color: #7B898C; }
    .wl-meter.low { background: #D23A2A; color: #fff; box-shadow: none; }
    .wl-meter { cursor: pointer; border: 0; }
    .wl-obj { width: 30px; height: 20px; padding: 0; border: 2px solid #fff; border-radius: 4px; background: var(--c); color: #fff; font: 600 10px/1 "Golos Text", sans-serif; cursor: pointer; box-shadow: 0 0 0 1px rgba(15, 28, 31, .3); }
    .wl-show { display: flex; flex-wrap: wrap; gap: 4px; margin-bottom: 10px; font-size: 12px; color: #47565A; align-items: center; }
    .wl-show button { height: 26px; padding: 0 10px; border: 1px solid rgba(15, 28, 31, .15); border-radius: 13px; background: #fff; font-size: 12px; cursor: pointer; }
    .wl-show button[aria-pressed="true"] { background: #0F1C1F; border-color: #0F1C1F; color: #fff; }
    .wl-card .maplibregl-popup-content { padding: 10px 12px; border-radius: 6px; font: 13px/1.4 "Golos Text", sans-serif; color: #0F1C1F; }
    .wl-card img { display: block; width: 100%; height: 120px; object-fit: cover; border-radius: 4px; margin-bottom: 6px; }
    .wl-card b { font-weight: 600; }
    .wl-card p { margin: 4px 0 0; }
    .wl-card p i { display: inline-block; width: 8px; height: 8px; border-radius: 50%; margin-right: 6px; }
    .wl-card a.to { display: inline-block; margin-top: 8px; color: #0F1C1F; font-weight: 500; text-decoration: none; border-bottom: 1px solid rgba(15, 28, 31, .25); }
    .wl-card a.to:hover { border-bottom-color: #0F1C1F; }
    .wl-card .dim { color: #7B898C; } .wl-card .low { color: #D23A2A; font-weight: 500; } .wl-card .gap { color: #86560A; }
    .wl-rows [data-wl-meter], .wl-rows [data-wl-obj] { cursor: pointer; }
    .wl-rows [data-wl-meter]:hover, .wl-rows [data-wl-obj]:hover { background: #F3F6F6; }
`;

  const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const hhmm = iso => new Date(iso).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Dushanbe' });

  // what the layer draws on the map; the dispatcher can hide a kind to see the rest
  const SHOW = { jobs: 'бригады в работе', meters: 'счётчики', objects: 'объекты осмотров' };
  const layerOn = key => localStorage.getItem('work-show-' + key) !== 'off';
  const OBJ_COLOR = { repair: '#D23A2A', service: '#C9820A', ok: '#0A7F97', busy: '#0F1C1F', none: '#7B898C' };
  const OBJ_LABEL = { repair: 'нужен ремонт', service: 'нужно обслуживание', ok: 'исправен', busy: 'на ремонте', none: 'состояние не записано' };
  let popup = null;
  let map, centerOf, box, staff = false, data = null, lastOk = 0, marks = [];
  // staff get the panel open, residents a button, until either chooses
  const isOpen = () => (localStorage.getItem('work-layer') ?? (staff ? 'open' : 'closed')) === 'open';
  const visible = () => data && (data.shown || staff);

  const latestObjects = () => data.objects.map(o => {
    const r = data.inspections.find(x => x.object_code === o.code);
    return { o, r, group: r?.job && r.job.state !== 'fixed' ? 'busy' : r?.state || 'none' };
  });

  // the live marks: one per open job, animated by its stage, the pressure meters and the inspected objects
  function drawMarks() {
    for (const m of marks) m.remove();
    marks = [];
    if (!visible()) return;
    const add = (el, at, options = {}) => marks.push(new maplibregl.Marker({ element: el, ...options }).setLngLat(at).addTo(map));
    if (layerOn('objects')) for (const x of latestObjects()) {
      const at = x.r?.lat != null ? [x.r.lng, x.r.lat] : [x.o.lng, x.o.lat];
      if (at[0] == null) continue;
      const el = Object.assign(document.createElement('button'), { type: 'button', className: 'wl-obj', title: `${x.o.code} ${x.o.kind}: ${OBJ_LABEL[x.group]}` });
      el.style.setProperty('--c', OBJ_COLOR[x.group]);
      el.textContent = x.o.code;
      el.onclick = e => { e.stopPropagation(); objectCard(x, at); };
      add(el, at);
    }
    if (layerOn('jobs')) for (const r of data.rows.filter(x => ['open', 'crew_sent', 'on_site'].includes(x.state))) {
      const at = centerOf(r.code);
      if (!at) continue;
      const el = Object.assign(document.createElement('div'), { className: `wl-ring ${r.state}` });
      el.style.setProperty('--c', DRY.includes(r.kind) ? '#D23A2A' : '#C9820A');
      add(el, at);
    }
    // each pressure meter at the head of its branch, red when the pressure fell below LOW_PRESSURE of normal
    if (layerOn('meters')) for (const m of data.meters.filter(x => x.lat != null)) {
      const low = m.bar != null && m.bar < m.normal_bar * LOW_PRESSURE;
      const el = Object.assign(document.createElement('button'), { type: 'button', className: 'wl-meter' + (low ? ' low' : m.bar == null ? ' none' : '') });
      el.innerHTML = `<b>${esc(m.id)}</b>${m.bar == null ? '' : ` ${String(m.bar).replace('.', ',')} бар`}`;
      el.onclick = e => { e.stopPropagation(); meterCard(m); };
      add(el, [m.lng, m.lat]);
    }
  }

  function card(at, html) {
    popup?.remove();
    popup = new maplibregl.Popup({ offset: 14, maxWidth: '280px', className: 'wl-card' }).setLngLat(at).setHTML(html).addTo(map);
  }

  function meterCard(m) {
    const low = m.bar != null && m.bar < m.normal_bar * LOW_PRESSURE, bar = v => String(v).replace('.', ',');
    card([m.lng, m.lat], `<b>${esc(m.id)} · ${esc(m.name)}</b>
      <p class="${low ? 'low' : ''}">${m.bar == null ? 'Показаний ещё нет' : `${bar(m.bar)} бар из ${bar(m.normal_bar)}, ${Math.round(m.bar / m.normal_bar * 100)}% нормы${m.read_at ? `, в ${hhmm(m.read_at)}` : ''}`}</p>
      ${low ? '<p class="low">Ниже 60% нормы: заявки на все зоны ветки открыты сами</p>' : ''}
      <p class="dim">Ветка кормит: ${esc(m.zones.join(', '))}</p>`);
  }

  function objectCard(x, at) {
    const { o, r, group } = x;
    card(at, `${r?.photo ? `<a href="${esc(r.photo)}" target="_blank"><img src="${esc(r.photo)}" alt="Объект ${esc(o.code)}"></a>` : ''}
      <b>${esc(o.code)} · ${esc(o.kind)}</b><p><i style="background:${OBJ_COLOR[group]}"></i>${OBJ_LABEL[group]}</p>
      <p class="dim">${esc(o.address)}${o.near ? ` · рядом ${esc(o.near)}` : ''}</p>
      ${r?.note ? `<p>${esc(r.note)}</p>` : ''}
      ${r ? `<p class="dim">Осмотр ${r.inspected_on ? r.inspected_on.split('-').reverse().join('.') : 'без даты'}${r.inspector ? ', ' + esc(r.inspector) : ''}</p>` : '<p class="dim">Ещё не осматривали</p>'}
      ${r?.missing.length ? `<p class="gap">Не хватает: ${esc(r.missing.join(', '))}</p>` : ''}
      ${staff ? `<a class="to" href="operator.html#inspections">В диспетчерскую →</a>` : ''}`);
  }

  async function load() {
    const get = q => fetch(OPS + q).then(r => r.ok ? r.json() : Promise.reject(r.status));
    try {
      const [rows, board, meters, insp] = await Promise.all([get(''), get('?board'), get('?meters'), get('?inspections')]);
      data = { rows, shown: board.public, meters, ...insp };
      lastOk = Date.now();
      drawMarks();
    } catch { /* the header turns red after STALE_MS, which is what the room needs to know */ }
    draw();
  }

  function draw() {
    if (!data) return;
    // residents see nothing until the water service turns the layer on
    if (!visible()) { box.innerHTML = ''; return; }
    const latest = latestObjects(), low = m => m.bar != null && m.bar < m.normal_bar * LOW_PRESSURE;
    const bad = data.meters.filter(low).length + latest.filter(x => x.group === 'repair').length;
    if (!isOpen()) {
      box.innerHTML = `<button type="button" class="wl-open" data-wl="open">Сеть водоканала <b class="${bad ? '' : 'calm'}">${bad}</b></button>`;
      return;
    }
    const stale = lastOk && Date.now() - lastOk > STALE_MS, bar = v => String(v).replace('.', ',');
    const meters = data.meters.map(m => `<div data-wl-meter="${esc(m.id)}"><b>${esc(m.id)}</b><span>${esc(m.name)}</span><small class="${low(m) ? 'low' : ''}">${m.bar == null ? 'нет показаний' : `${bar(m.bar)} из ${bar(m.normal_bar)} бар`}</small></div>`).join('');
    // every object by its latest record, faults first, as in the dispatcher's tab
    const rank = { repair: 0, busy: 1, service: 2, none: 3, ok: 4 };
    const objects = `<div class="wl-chips">${Object.entries(ISTATE).map(([k, [label, bg, fg]]) => `<span style="background:${bg};color:${fg}">${label}: ${latest.filter(x => x.r?.state === k).length}</span>`).join('')}</div>
      <div class="wl-rows">${[...latest].sort((a, b) => rank[a.group] - rank[b.group]).map(({ o, group }) => `<div data-wl-obj="${esc(o.code)}"><b>${esc(o.code)}</b><span>${esc(o.kind)}, ${esc(o.address)}</span><small style="color:${OBJ_COLOR[group]}">${OBJ_LABEL[group]}</small></div>`).join('') || '<p class="wl-empty">Объектов пока нет</p>'}</div>`;

    const scroll = box.querySelector('.wl-panel')?.scrollTop ?? 0;
    box.innerHTML = `<section class="wl-panel" aria-label="Сеть водоканала">
      <div class="wl-head"><b>Сеть водоканала</b><small class="${stale ? 'stale' : ''}">${stale ? `нет связи с ${hhmm(new Date(lastOk).toISOString())}` : lastOk ? `обновлено ${new Date(lastOk).toLocaleTimeString('ru-RU', { timeZone: 'Asia/Dushanbe' })}` : ''}</small><button type="button" data-wl="close">Свернуть</button></div>
      <div class="wl-body">
        ${staff && !data.shown ? '<p class="wl-staff">Этот слой видит только водоканал. Показать его жителям можно в диспетчерской, вкладка «Бригады». Жалобы и работы бригад слева, в списке проблем.</p>' : ''}
        <div class="wl-show">На карте:${Object.entries(SHOW).map(([k, label]) => `<button type="button" data-wl-show="${k}" aria-pressed="${layerOn(k)}">${label}</button>`).join('')}</div>
        <h4>Счётчики давления <small>${data.meters.some(m => m.bar != null) ? '' : 'показаний пока нет'}</small></h4><div class="wl-rows">${meters}</div>
        <h4>Объекты осмотров</h4>${objects}
      </div></section>`;
    box.querySelector('.wl-panel').scrollTop = scroll;
  }

  // a meter or an object in the panel takes the city map to its point
  function show(at) {
    if (!at || at[0] == null) return;
    // the open panel covers the right of the map, so the point lands in the part that stays visible
    const covered = isOpen() ? box.offsetWidth + 24 : 0;
    map.flyTo({ center: at, zoom: Math.max(map.getZoom(), 14), padding: { right: covered, left: 0, top: 0, bottom: 0 }, duration: matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 700 });
  }

  function onClick(e) {
    const t = e.target;
    if (t.closest('a')) return;
    const action = t.closest('[data-wl]')?.dataset.wl;
    if (action) { localStorage.setItem('work-layer', action === 'open' ? 'open' : 'closed'); return draw(); }
    const toggle = t.closest('[data-wl-show]')?.dataset.wlShow;
    if (toggle) { localStorage.setItem('work-show-' + toggle, layerOn(toggle) ? 'off' : 'on'); drawMarks(); return draw(); }
    const meter = data.meters.find(m => m.id === t.closest('[data-wl-meter]')?.dataset.wlMeter);
    if (meter) { show([meter.lng, meter.lat]); return meterCard(meter); }
    const x = latestObjects().find(y => y.o.code === t.closest('[data-wl-obj]')?.dataset.wlObj);
    if (x) {
      const at = x.r?.lat != null ? [x.r.lng, x.r.lat] : [x.o.lng, x.o.lat];
      show(at); objectCard(x, at);
    }
  }

  // centre(code) gives the point where the city map draws a zone's problem
  function mount(cityMap, centre) {
    map = cityMap;
    centerOf = centre;
    staff = Boolean(localStorage.getItem('ops-pin'));
    if (location.hash === '#work') localStorage.setItem('work-layer', 'open');
    document.head.append(Object.assign(document.createElement('style'), { textContent: CSS }));
    box = Object.assign(document.createElement('div'), { className: 'wl', translate: false });
    box.addEventListener('click', onClick);
    map.getContainer().append(box);
    load();
    setInterval(() => { if (!document.hidden) load(); }, REFRESH_MS);
    setInterval(draw, STALE_MS / 2);
  }

  return { mount };
})();
