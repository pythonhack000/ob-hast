// The water service's work layer over the city map: the shift in numbers, every open job with its crew and stage,
// crews, pressure meters, jobs closed today with photos, inspected objects. Staff (a browser where the dispatcher
// signed in) always see it; residents see it only when the water service turns it on in the dispatcher's crews tab.
window.WorkLayer = (() => {
  const OPS = 'https://zieioaimuosozshkvxfg.supabase.co/functions/v1/ops';
  const REFRESH_MS = 15000;
  // a panel that has not heard from the server for this long says so in red
  const STALE_MS = 60000;
  const LOW_PRESSURE = 0.6;
  const KIND = { no_water: 'Нет воды', dirty_water: 'Мутная вода', low_pressure: 'Слабый напор', leak: 'Течёт на улице', power_cut: 'Нет света на станции', mudflow_damage: 'Сель повредил трубу', other: 'Другая проблема' };
  const CAUSE = { pipe_burst: 'порыв трубы', joint_leak: 'течь на стыке или задвижке', blockage: 'засор', pump_stopped: 'встал насос', no_power: 'нет света на насосной', dig_damage: 'повредили при раскопке', other: 'другая поломка' };
  const ZONE = { 150: 'перекрыта часть зоны', 600: 'перекрыта вся зона', 2000: 'перекрыто больше зоны' };
  const TRACK = [['assigned', 'выдан'], ['taken', 'принял'], ['arrived', 'на месте'], ['before', 'фото до'], ['cause', 'причина и срок'], ['after', 'фото после'], ['accepted', 'принято']];
  const STAGE = { open: ['ждёт бригаду', '#D23A2A'], crew_sent: ['бригада едет', '#0A7F97'], on_site: ['бригада на месте', '#0A7F97'], review: ['ждёт приёмки', '#0F1C1F'], fixed: ['закрыто', '#9AA7AA'] };
  // what a mark in the crew's bot or a resident's message reads as in the feed and in the bubble over the map
  const EVENT = { found: 'нашла поломку сама', assigned: 'получила наряд', taken: 'приняла наряд', arrived: 'на месте', before: 'фото до работ', cause: 'назвала причину',
    eta: 'назвала срок', photo: 'прислала фото', shutoff: 'просит перекрыть узел', shut: 'узел перекрыт', moved: 'поломка в другом месте', after: 'фото после работ',
    accepted: 'работу приняли', returned: 'работу вернули', resumed: 'продолжила работу', hold: 'отложила работу', told: 'жителям написали', note: 'написала в наряд' };
  // a bubble stays over the map this long; events older than FRESH_MS when the page opens are only listed in the feed
  const BUBBLE_MS = 7000;
  const FRESH_MS = 120000;
  const FEED_MAX = 8;
  // where a report came from; residents' own words and photos are public, calls and voice stay with the dispatcher
  const FROM = { resident: 'Житель в боте', operator: 'Звонок диспетчеру', crew: 'Бригада нашла', meter: 'Счётчик давления', inspection: 'Осмотр' };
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
    .wl-nums { display: grid; grid-template-columns: repeat(3, 1fr); gap: 6px; }
    .wl-nums div { padding: 8px 10px; border-radius: 6px; background: #F3F6F6; }
    .wl-nums b { display: block; font-size: 22px; font-weight: 500; line-height: 1.1; }
    .wl-nums span { display: block; font-size: 12px; color: #47565A; line-height: 1.3; }
    .wl-nums .hot b { color: #D23A2A; }
    .wl-nums .lead { background: #0F1C1F; color: #fff; } .wl-nums .lead span { color: rgba(255, 255, 255, .7); }
    .wl-note { margin-top: 6px; font-size: 12px; color: #7B898C; }
    .wl h4 { margin: 16px 0 6px; font-size: 13px; font-weight: 600; color: #47565A; display: flex; justify-content: space-between; }
    .wl h4 small { font-weight: 400; color: #7B898C; }
    .wl ul { list-style: none; margin: 0; padding: 0; display: grid; gap: 6px; }
    .wl-job { display: grid; grid-template-columns: 10px 1fr auto; gap: 4px 10px; padding: 8px 10px; border-radius: 6px; box-shadow: 0 0 0 1px rgba(15, 28, 31, .12); cursor: pointer; transition: box-shadow .15s; }
    .wl-job:hover, .wl-job.on { box-shadow: 0 0 0 2px #0F1C1F; }
    .wl-job > i { width: 10px; height: 10px; border-radius: 50%; margin-top: 5px; }
    .wl-job b { font-weight: 600; }
    .wl-job .who { font-size: 13px; text-align: right; white-space: nowrap; }
    .wl-job .wait { color: #D23A2A; font-weight: 500; }
    .wl-job .more { grid-column: 2 / -1; font-size: 12px; color: #7B898C; }
    .wl-steps { grid-column: 2 / -1; display: grid; grid-template-columns: repeat(7, 1fr); gap: 2px; margin-top: 2px; }
    .wl-steps i { height: 4px; border-radius: 2px; background: rgba(15, 28, 31, .12); }
    .wl-steps i.did { background: #0A7F97; } .wl-steps i.now { background: rgba(10, 127, 151, .3); }
    .wl-rows div { display: grid; grid-template-columns: 40px 1fr auto; gap: 8px; padding: 5px 0; border-top: 1px solid rgba(15, 28, 31, .08); font-size: 13px; }
    .wl-rows div:first-child { border-top: 0; }
    .wl-rows b { font-weight: 600; } .wl-rows small { color: #7B898C; }
    .wl-rows .low { color: #D23A2A; font-weight: 600; }
    .wl-done li { display: grid; grid-template-columns: 92px 1fr; gap: 10px; font-size: 13px; }
    .wl-pair { display: grid; grid-template-columns: 1fr 1fr; gap: 3px; }
    .wl-pair img, .wl-pair span { display: block; width: 44px; height: 44px; border-radius: 4px; object-fit: cover; background: #F3F6F6; }
    .wl-pair span { display: grid; place-items: center; font-size: 10px; color: #7B898C; }
    .wl-done p { margin: 0; color: #47565A; }
    .wl-chips { display: flex; flex-wrap: wrap; gap: 4px; margin-bottom: 6px; }
    .wl-chips span { padding: 2px 8px; border-radius: 10px; font-size: 12px; font-weight: 500; }
    .wl-empty { font-size: 13px; color: #7B898C; }
    .wl-feed li { display: grid; grid-template-columns: 40px 1fr; gap: 8px; font-size: 13px; padding: 3px 0; cursor: pointer; }
    .wl-feed time { color: #7B898C; }
    .wl-feed li:has(img) { grid-template-columns: 40px 1fr 36px; }
    .wl-feed img { width: 36px; height: 36px; border-radius: 4px; object-fit: cover; }
    .wl-feed q, .wl-pop q { display: block; color: #47565A; quotes: '«' '»'; }
    .wl-feed li.wl-empty { display: block; cursor: default; }
    .wl-feed b { font-weight: 600; }
    .wl-feed li.new { animation: wl-flash 1.6s ease-out; border-radius: 4px; }
    @keyframes wl-flash { from { background: #FFF3C4; } }
    .wl-crew { display: flex; align-items: center; gap: 6px; padding: 3px 8px 3px 5px; border-radius: 12px; background: #fff; box-shadow: 0 0 0 1px rgba(15, 28, 31, .15), 0 2px 6px rgba(15, 28, 31, .12); pointer-events: none; }
    .wl-crew i { position: relative; width: 10px; height: 10px; border-radius: 50%; background: var(--c); }
    .wl-crew i::after { content: ''; position: absolute; inset: -3px; border-radius: 50%; border: 2px solid var(--c); opacity: 0; }
    .wl-crew span { font: 600 12px/1.3 "Golos Text", sans-serif; color: #0F1C1F; white-space: nowrap; }
    /* a crew on its way: a dashed ring closes in on the point; at work: a ring goes out from it; waiting: a faster red one */
    .wl-s-crew_sent i::after { border-style: dashed; animation: wl-in-ring 1.8s ease-in infinite; }
    .wl-s-on_site i::after { animation: wl-out-ring 2.2s ease-out infinite; }
    .wl-s-open i::after { animation: wl-out-ring 1.4s ease-out infinite; }
    @keyframes wl-in-ring { from { transform: scale(3.2); opacity: 0; } 70% { opacity: .9; } to { transform: scale(1); opacity: 0; } }
    @keyframes wl-out-ring { from { transform: scale(1); opacity: .8; } to { transform: scale(2.8); opacity: 0; } }
    .wl-pop > div { display: flex; gap: 8px; align-items: center; max-width: 240px; padding: 6px 10px 6px 6px; border-radius: 6px; background: #fff; box-shadow: 0 0 0 1px rgba(15, 28, 31, .12), 0 4px 14px rgba(15, 28, 31, .18);
      font: 12px/1.35 "Golos Text", sans-serif; color: #0F1C1F; pointer-events: none; animation: wl-pop-in .25s cubic-bezier(.2, .7, .2, 1), wl-pop-out .4s ease-in ${BUBBLE_MS - 400}ms forwards; }
    .wl-pop > div > img { width: 44px; height: 44px; border-radius: 4px; object-fit: cover; }
    .wl-pop b { display: block; font-weight: 600; }
    @keyframes wl-pop-in { from { opacity: 0; transform: translateY(6px) scale(.96); } }
    @keyframes wl-pop-out { to { opacity: 0; transform: translateY(-4px); } }
    @media (prefers-reduced-motion: reduce) { .wl-crew i::after, .wl-pop > div, .wl-feed li.new { animation: none; } }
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
    .wl-card .dim { color: #7B898C; } .wl-card .low { color: #D23A2A; font-weight: 500; } .wl-card .gap { color: #86560A; }
    .wl-rows [data-wl-meter], .wl-rows [data-wl-obj] { cursor: pointer; }
    .wl-rows [data-wl-meter]:hover, .wl-rows [data-wl-obj]:hover { background: #F3F6F6; }
`;

  const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const hhmm = iso => new Date(iso).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Dushanbe' });
  const plural = (n, one, few, many) => n % 10 === 1 && n % 100 !== 11 ? one : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 10 || n % 100 >= 20) ? few : many;
  const dayStart = () => { const d = new Date(Date.now() + 5 * 36e5); d.setUTCHours(0, 0, 0, 0); return d.getTime() - 5 * 36e5; };
  const average = list => list.length ? list.reduce((s, x) => s + x, 0) / list.length : null;
  function duration(ms) {
    const min = Math.max(1, Math.round(ms / 6e4)), h = Math.floor(min / 60), m = min % 60;
    return [h && `${h} ч`, m && `${m} мин`].filter(Boolean).join(' ');
  }
  const pointOf = r => [r.zone_lng ?? r.lng, r.zone_lat ?? r.lat];

  // what the layer draws on the map; the dispatcher can hide a kind to see the rest
  const SHOW = { jobs: 'работы', meters: 'счётчики', objects: 'объекты осмотров' };
  const layerOn = key => localStorage.getItem('work-show-' + key) !== 'off';
  const OBJ_COLOR = { repair: '#D23A2A', service: '#C9820A', ok: '#0A7F97', busy: '#0F1C1F', none: '#7B898C' };
  const OBJ_LABEL = { repair: 'нужен ремонт', service: 'нужно обслуживание', ok: 'исправен', busy: 'на ремонте', none: 'состояние не записано' };
  let popup = null;
  let map, box, staff = false, data = null, lastOk = 0, picked = null, marks = [], seen = null, feed = [];
  // staff get the panel open, residents a button, until either chooses
  const isOpen = () => (localStorage.getItem('work-layer') ?? (staff ? 'open' : 'closed')) === 'open';
  const visible = () => data && (data.shown || staff);

  // every crew mark and resident message as one event, newest first
  function eventsOf(rows) {
    return rows.flatMap(r => [
      ...r.work.filter(w => EVENT[w.step]).map(w => ({ key: `w${r.id}:${w.step}:${w.at}`, r, at: w.at, photo: w.photo,
        who: ['accepted', 'returned', 'told'].includes(w.step) ? (w.step === 'told' ? 'Бот' : 'Диспетчер') : (w.crew || r.crew_id || 'Бригада'), what: EVENT[w.step] })),
      ...r.evidence.map(e => ({ key: `e${r.id}:${e.at}`, r, at: e.at, photo: e.photo, who: FROM[e.source] || 'Сообщение',
        what: `${(KIND[r.kind] || 'пишет').toLowerCase()}${e.photo ? ', с фото' : e.source === 'resident' ? ', без фото' : ''}`, note: e.note,
        at_point: e.lat != null ? [e.lng, e.lat] : null })),
    ]).sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
  }

  const latestObjects = () => data.objects.map(o => {
    const r = data.inspections.find(x => x.object_code === o.code);
    return { o, r, group: r?.job && r.job.state !== 'fixed' ? 'busy' : r?.state || 'none' };
  });

  // the live marks: one per open job, animated by its stage, the pressure meters and the inspected objects
  function drawMarks() {
    for (const m of marks) m.remove();
    marks = [];
    // the city map marks each problem with a circle at the zone's centre; the layer's stage tag takes its place,
    // so the zone label, the circle and the tag do not pile up on one point
    const takeOver = visible() && layerOn('jobs');
    if (map.getLayer('live')) for (const [prop, on] of [['circle-opacity', .85], ['circle-stroke-opacity', 1]]) map.setPaintProperty('live', prop, takeOver ? 0 : on);
    if (!visible()) return;
    const LABEL = { open: () => 'ждёт бригаду', crew_sent: r => `${r.crew_id} едет`, on_site: r => `${r.crew_id} работает`, review: r => `${r.crew_id}: ждёт приёмки` };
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
    if (layerOn('jobs')) for (const r of data.rows.filter(x => x.state !== 'fixed' && x.lat != null)) {
      const el = Object.assign(document.createElement('div'), { className: `wl-crew wl-s-${r.state}` });
      el.style.setProperty('--c', STAGE[r.state][1]);
      el.innerHTML = `<i></i><span>${esc(LABEL[r.state](r))}</span>`;
      add(el, pointOf(r), { anchor: 'top', offset: [0, 26] });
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
      ${staff ? `<p><a href="operator.html#inspections">Открыть в диспетчерской</a></p>` : ''}`);
  }

  function bubble(ev) {
    const el = Object.assign(document.createElement('div'), { className: 'wl-pop' });
    el.innerHTML = `<div>${ev.photo ? `<img src="${esc(ev.photo)}" alt="">` : ''}<span><b>${esc(ev.who)}</b>${esc(ev.what)}, ${esc(ev.r.name)}${ev.note ? `<q>${esc(ev.note)}</q>` : ''}</span></div>`;
    // a resident's message rises from the spot they sent it from, a crew's mark from the zone; both clear the
    // two-line zone label the city map centres on a picked problem
    const m = new maplibregl.Marker({ element: el, anchor: 'bottom', offset: [0, -30] }).setLngLat(ev.at_point || pointOf(ev.r)).addTo(map);
    setTimeout(() => m.remove(), BUBBLE_MS);
  }

  function noticeEvents() {
    const events = eventsOf(data.rows);
    const fresh = seen ? events.filter(e => !seen.has(e.key)) : events.filter(e => Date.now() - Date.parse(e.at) < FRESH_MS);
    seen = new Set(events.map(e => e.key));
    feed = events.slice(0, FEED_MAX).map(e => ({ ...e, isNew: fresh.includes(e) }));
    // one bubble per job, the latest, so a burst of marks does not stack over one point
    if (visible()) [...new Map(fresh.map(e => [e.r.id, e])).values()].reverse().forEach((e, i) => setTimeout(() => bubble(e), i * 600));
  }

  function stageOf(r) {
    const done = TRACK.map(([step]) => step === 'cause' ? Boolean(r.cause) : r.work.some(w => w.step === step));
    const next = done.indexOf(false), last = next < 0 ? TRACK.length - 1 : next - 1;
    return { done, next, text: last >= 0 ? `${TRACK[last][1]}${next >= 0 ? `, дальше ${TRACK[next][1]}` : ''}` : '' };
  }

  async function load() {
    const pin = localStorage.getItem('ops-pin');
    const get = q => fetch(OPS + q, { headers: q === '' && pin ? { 'x-operator-pin': pin } : {} }).then(r => r.ok ? r.json() : Promise.reject(r.status));
    try {
      const [rows, board, meters, insp] = await Promise.all([get(''), get('?board'), get('?meters'), get('?inspections')]);
      data = { rows, crews: board.crews, shown: board.public, meters, ...insp };
      lastOk = Date.now();
      noticeEvents();
      drawMarks();
    } catch { /* the header turns red after STALE_MS, which is what the room needs to know */ }
    draw();
  }

  function draw() {
    if (!data) return;
    // residents see nothing until the water service turns the layer on
    if (!visible()) { box.innerHTML = ''; return; }
    const from = dayStart(), now = Date.now(), rows = data.rows;
    const live = rows.filter(r => r.state !== 'fixed'), waiting = live.filter(r => r.state === 'open');
    if (!isOpen()) {
      box.innerHTML = `<button type="button" class="wl-open" data-wl="open">Работы водоканала <b class="${waiting.length ? '' : 'calm'}">${live.length}</b></button>`;
      return;
    }
    const closed = rows.filter(r => r.state === 'fixed' && Date.parse(r.fixed_at) >= from);
    const homes = live.filter(r => r.kind !== 'leak').reduce((s, r) => s + r.households, 0);
    const oldest = waiting.length ? Math.min(...waiting.map(r => Date.parse(r.opened_at))) : null;
    const busy = new Set(live.filter(r => r.crew_id && r.state !== 'open').map(r => r.crew_id));
    const toWater = average(closed.map(r => Date.parse(r.fixed_at) - Date.parse(r.opened_at)));
    const stale = lastOk && now - lastOk > STALE_MS;
    const order = { open: 0, review: 1, on_site: 2, crew_sent: 3 };
    const jobs = [...live].sort((a, b) => order[a.state] - order[b.state] || Date.parse(a.opened_at) - Date.parse(b.opened_at));

    const nums = [['lead', homes.toLocaleString('ru-RU'), 'квартир в зонах с проблемой'], [waiting.length ? 'hot' : '', waiting.length, 'ждут бригаду'],
      ['', `${busy.size} из ${data.crews.filter(c => c.ready).length}`, 'бригад на выезде'], ['', live.filter(r => r.state === 'review').length, 'ждут приёмки'],
      ['', closed.length, 'закрыто сегодня'], ['', live.reduce((s, r) => s + r.reporters, 0), 'жителей написали']];
    const note = [oldest && `дольше всех ждут ${duration(now - oldest)}`, toWater != null && `от жалобы до воды в среднем ${duration(toWater)}`].filter(Boolean).join(' · ');

    const jobList = jobs.map(r => {
      const [stage, color] = STAGE[r.state], s = stageOf(r);
      const facts = [r.households && `${r.households.toLocaleString('ru-RU')} кв.`, `с ${hhmm(r.opened_at)}`, r.cause && (CAUSE[r.cause] || r.cause),
        r.zone_m ? ZONE[r.zone_m] : null, r.eta && `вода к ${hhmm(r.eta)}`, r.state !== 'open' && s.text].filter(Boolean).join(' · ');
      return `<li class="wl-job${picked === r.id ? ' on' : ''}" data-wl-job="${r.id}"><i style="background:${color}"></i>
        <span><b>${esc(KIND[r.kind] || r.kind)}</b> · ${esc(r.name)}</span>
        <span class="who">${r.state === 'open' ? `<span class="wait">ждёт ${duration(now - Date.parse(r.opened_at))}</span>` : `<b>${esc(r.crew_id || '')}</b> ${stage}`}</span>
        ${r.state === 'open' ? '' : `<span class="wl-steps">${s.done.map((d, j) => `<i class="${d ? 'did' : j === s.next ? 'now' : ''}" title="${TRACK[j][1]}"></i>`).join('')}</span>`}
        <span class="more">${esc(facts)}</span></li>`;
    }).join('') || '<li class="wl-empty">Открытых работ нет</li>';

    const crews = data.crews.map(c => {
      const job = live.find(r => r.crew_id === c.id && r.state !== 'open');
      return `<div><b>${esc(c.id)}</b><span>${!c.ready ? 'бригадир ещё не в боте' : job ? `${STAGE[job.state][0]}, ${esc(job.name)}` : 'свободна'}</span><small>${c.people} чел.</small></div>`;
    }).join('') || '<p class="wl-empty">Бригад пока нет</p>';

    const meters = data.meters.map(m => {
      const low = m.bar != null && m.bar < m.normal_bar * LOW_PRESSURE;
      return `<div data-wl-meter="${esc(m.id)}"><b>${esc(m.id)}</b><span>${esc(m.name)}</span><small class="${low ? 'low' : ''}">${m.bar == null ? 'нет показаний' : `${String(m.bar).replace('.', ',')} из ${String(m.normal_bar).replace('.', ',')} бар`}</small></div>`;
    }).join('');

    const done = closed.sort((a, b) => Date.parse(b.fixed_at) - Date.parse(a.fixed_at)).map(r => {
      const pic = step => r.work.filter(w => (w.step === step || (step === 'before' && w.step === 'found')) && w.photo).at(-1);
      return `<li class="wl-done"><div class="wl-pair">${[pic('before'), pic('after')].map((w, i) => w ? `<a href="${esc(w.photo)}" target="_blank"><img src="${esc(w.photo)}" alt="${i ? 'После' : 'До'} работ" loading="lazy"></a>` : `<span>${i ? 'после' : 'до'}</span>`).join('')}</div>
        <div><b>${esc(KIND[r.kind] || r.kind)}</b> · ${esc(r.name)}<p>${esc(r.crew_id || 'без бригады')}, в ${hhmm(r.fixed_at)}, за ${duration(Date.parse(r.fixed_at) - Date.parse(r.opened_at))}</p>
          <p>${r.confirmed_yes + r.confirmed_no ? `Жители: ${r.confirmed_yes} «вода есть», ${r.confirmed_no} «воды нет»` : 'Жители ещё не ответили, есть ли вода'}</p></div></li>`;
    }).join('') || '<li class="wl-empty">Сегодня ещё ничего не закрыли</li>';

    // each object by its latest record, as in the dispatcher's tab
    const latest = latestObjects();
    const faults = latest.filter(x => x.r && (x.r.state === 'repair' || x.r.state === 'service'));
    const objects = `<div class="wl-chips">${Object.entries(ISTATE).map(([k, [label, bg, fg]]) => `<span style="background:${bg};color:${fg}">${label}: ${latest.filter(x => x.r?.state === k).length}</span>`).join('')}</div>
      <div class="wl-rows">${faults.map(({ o, group }) => `<div data-wl-obj="${esc(o.code)}"><b>${esc(o.code)}</b><span>${esc(o.kind)}, ${esc(o.address)}</span><small>${OBJ_LABEL[group]}</small></div>`).join('') || '<p class="wl-empty">Неисправных нет</p>'}</div>`;

    const scroll = box.querySelector('.wl-panel')?.scrollTop ?? 0;
    box.innerHTML = `<section class="wl-panel" aria-label="Работы водоканала">
      <div class="wl-head"><b>Работы водоканала</b><small class="${stale ? 'stale' : ''}">${stale ? `нет связи с ${hhmm(new Date(lastOk).toISOString())}` : lastOk ? `обновлено ${new Date(lastOk).toLocaleTimeString('ru-RU', { timeZone: 'Asia/Dushanbe' })}` : ''}</small><button type="button" data-wl="close">Свернуть</button></div>
      <div class="wl-body">
        ${staff && !data.shown ? '<p class="wl-staff">Этот слой видит только водоканал. Показать его жителям можно в диспетчерской, вкладка «Бригады».</p>' : ''}
        <div class="wl-show">На карте:${Object.entries(SHOW).map(([k, label]) => `<button type="button" data-wl-show="${k}" aria-pressed="${layerOn(k)}">${label}</button>`).join('')}</div>
        <div class="wl-nums">${nums.map(([cls, n, label]) => `<div class="${cls}"><b>${n}</b><span>${label}</span></div>`).join('')}</div>
        ${note ? `<p class="wl-note">${note}</p>` : ''}
        <h4>Счётчики давления <small>${data.meters.some(m => m.bar != null) ? 'метки М на карте' : 'показаний пока нет'}</small></h4><div class="wl-rows">${meters}</div>
        <h4>Что происходит</h4><ul class="wl-feed">${feed.map(e => `<li class="${e.isNew ? 'new' : ''}" data-wl-job="${e.r.id}"><time>${hhmm(e.at)}</time><span><b>${esc(e.who)}</b> ${esc(e.what)}, ${esc(e.r.name)}${e.note ? `<q>${esc(e.note)}</q>` : ''}</span>${e.photo ? `<img src="${esc(e.photo)}" alt="">` : ''}</li>`).join('') || '<li class="wl-empty">Пока тихо</li>'}</ul>
        <h4>Работы сейчас <small>${jobs.length ? 'нажмите, чтобы показать на карте' : ''}</small></h4><ul>${jobList}</ul>
        <h4>Бригады</h4><div class="wl-rows">${crews}</div>
        <h4>Закрыто сегодня</h4><ul>${done}</ul>
        <h4>Осмотры объектов</h4>${objects}
      </div></section>`;
    box.querySelector('.wl-panel').scrollTop = scroll;
  }

  // a job or an object in the panel takes the city map to its point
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
    if (action) { localStorage.setItem('work-layer', action === 'open' ? 'open' : 'closed'); if (action === 'close') picked = null; return draw(); }
    const job = t.closest('[data-wl-job]');
    if (job) {
      const r = data.rows.find(x => x.id === +job.dataset.wlJob);
      picked = r.id; draw(); return show(pointOf(r));
    }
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

  function mount(cityMap) {
    map = cityMap;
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
