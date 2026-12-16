# Об ҳаст? design direction

Current prototype: `design/city.html`. The earlier studies in `design/styles.html` (pipe green, cards,
stat rows) were rejected on 2026-12-15 as an AI admin panel and are kept only for history.

## Product

Three faces on one data spine. A resident in Dushanbe or a Khatlon village taps "Воды нет" in a
Telegram bot on a cheap Android phone over 3G. A village operator logs repairs, payments and water
tests from a phone. A dispatcher at the utility or the ministry watches the city map on a laptop or a
projector. The judges are ministry and World Bank project people with a few minutes per team.

## What the map page is

The real city, full screen. OpenFreeMap positron tiles with most labels removed, buildings drawn,
the four districts of Dushanbe from OSM. Pipes follow real streets from the real basin of the gravity
treatment plant; thick mains are shortest paths to each zone, thin mains run under every other street.
The page says plainly that routes are a model: the utility's network is not public.

Left panel, 440 px, three tabs:

- Сейчас: the incident feed. One row per incident (no water, boil water, night leak, weak pressure,
  planned works, a burst reported with photos). A row flies the map to its zones and puts its
  actions in the panel. The no-water incident carries the demo: replay the morning, send the crew,
  open the valve, water refills the branch.
- Вода и деньги: litres per person per zone against Singapore, the hourly curve, where every 100 m³
  goes (paid, delivered unpaid, lost) and the utility's own 14 KPIs folded under one line.
- Кишлаки: rural systems around Kulob, days with water confirmed by residents, operator payouts.

Districts are picked on the map (hover shows the name and the one figure that matters on this tab,
a click opens the district and dims the rest) or with the buttons above the feed. Esc, the map button
or "Весь город" returns to the whole city.

## Colour

Colour means status and nothing else.

- Water flowing: `#0A7F97`. Darker teal steps for litres per person.
- No water, unsafe water, leak: `#D23A2A`.
- Water on but a problem (pressure, a visible burst): `#C9820A`, text `#8F5E06`.
- Planned works: `#6B7A7D`.
- Neutrals: paper `#F3F6F6`, ink `#0F1C1F`, ink2 `#47565A`, ink3 `#7B898C`, hairline `rgba(15,28,31,.12)`.
- The night-leak view switches the whole map to night (`#0C1719`), because leaks are found at 3 a.m.

A legend on the map states this. No state emblem, no ministry or utility branding.

## Type and shape

Golos Text only (Cyrillic with Tajik ӣ ӯ ҳ ҷ қ ғ), tabular figures, weights 400, 500 and 600.
Controls 4 px radius, no shadows except the hover tip. Labels on the map are white-haloed text,
not boxes.

## Motion

One signature moment: water spreading from the plant along the streets on load and again when the
valve opens. Bubbles drift along live pipes every 160 ms and stop in a background tab. Everything
else is 120–150 ms colour and opacity. `prefers-reduced-motion` turns the animation off.

## Slop risks for this project

- A dark control-room theme with neon on everything (night is used once, for a reason).
- Stat cards, sparklines, status dots on things with no status.
- Tajik ornaments or the state emblem as decoration.
- Bot copy that sounds like a call centre ("Ваше обращение принято").
- Fake precision: every demo number is labelled as demo; real figures cite okd.tj, PUB or the
  dissertation.
