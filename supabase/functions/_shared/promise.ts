// The answer clock. Whoever reported a problem never waits in silence: every message they get names the time of
// the next one, and when that time comes the bot writes even if nothing moved, saying so honestly. A crew that
// misses the time it promised for the water is reported to the residents and flagged to the dispatcher.
import { db, hhmm, Lang, log, must, tg } from "./work.ts";

type Step = { step: string; at: string };
export type Open = { id: number; state: string; opened_at: string; eta: string | null; crew_id: string | null; name: string; work: Step[] };

const MIN = 6e4;
// how long people may wait for the next word, by stage; the first wait after a report is shorter
const FIRST_WAIT = 30 * MIN;
const WAIT: Record<string, number> = { open: 60 * MIN, crew_sent: 60 * MIN, on_site: 60 * MIN, review: 60 * MIN };
// a crew gets this long past its own time for the water before the miss is announced
const ETA_GRACE = 10 * MIN;
// no messages at night: what falls between 22:00 and 07:00 in Dushanbe waits for the morning
const NIGHT_FROM = 22, NIGHT_TO = 7, DUSHANBE = 5 * 60 * MIN;
// steps after which the residents have just heard something
const HEARD = new Set(["assigned", "told", "replied", "promised", "eta_missed"]);

function morning(at: number) {
  const local = new Date(at + DUSHANBE), h = local.getUTCHours();
  if (h >= NIGHT_TO && h < NIGHT_FROM) return at;
  if (h >= NIGHT_FROM) local.setUTCDate(local.getUTCDate() + 1);
  local.setUTCHours(NIGHT_TO, 0, 0, 0);
  return local.getTime() - DUSHANBE;
}

const etaMissed = (inc: Open, now: number) => inc.state === "on_site" && inc.eta != null && now > Date.parse(inc.eta) + ETA_GRACE;

export function nextUpdate(inc: Open) {
  const heard = inc.work.filter((w) => HEARD.has(w.step)).map((w) => Date.parse(w.at));
  const last = Math.max(Date.parse(inc.opened_at), ...heard);
  const promised = inc.work.some((w) => w.step === "promised" || w.step === "eta_missed");
  const due = inc.state === "open" && !promised ? last + FIRST_WAIT : last + WAIT[inc.state];
  // a crew's own time for the water comes first, so the miss is told when it happens
  const eta = inc.state === "on_site" && inc.eta && !inc.work.some((w) => w.step === "eta_missed") ? Date.parse(inc.eta) + ETA_GRACE : Infinity;
  return new Date(morning(Math.min(due, eta)));
}

const TEXT: Record<Lang, Record<"open" | "crew_sent" | "on_site" | "late" | "review", (p: string, next: string, crew: string, eta: string) => string>> = {
  ru: {
    open: (p, n) => `${p}: заявка у диспетчера, бригаду ещё не назначили. Напишем не позже ${n}.`,
    crew_sent: (p, n, c) => `${p}: бригада ${c} едет к месту. Напишем не позже ${n}.`,
    on_site: (p, n, c) => `${p}: бригада ${c} на месте и работает. Напишем не позже ${n}.`,
    late: (p, n, c, e) => `${p}: бригада ${c} обещала воду к ${e} и не успела. Работа идёт, диспетчер об этом знает. Напишем не позже ${n}.`,
    review: (p, n) => `${p}: бригада закончила, диспетчер проверяет работу. Напишем не позже ${n}.`,
  },
  tg: {
    open: (p, n) => `${p}: дархост дар диспетчер аст, бригада ҳоло таъин нашудааст. То ${n} менависем.`,
    crew_sent: (p, n, c) => `${p}: бригадаи ${c} ба ҷой меравад. То ${n} менависем.`,
    on_site: (p, n, c) => `${p}: бригадаи ${c} дар ҷой кор мекунад. То ${n} менависем.`,
    late: (p, n, c, e) => `${p}: бригадаи ${c} ваъда дода буд, ки об то ${e} меояд, вале нарасид. Кор идома дорад, диспетчер медонад. То ${n} менависем.`,
    review: (p, n) => `${p}: бригада корро тамом кард, диспетчер месанҷад. То ${n} менависем.`,
  },
  en: {
    open: (p, n) => `${p}: the dispatcher has the report, no crew is assigned yet. We will write by ${n}.`,
    crew_sent: (p, n, c) => `${p}: crew ${c} is on its way. We will write by ${n}.`,
    on_site: (p, n, c) => `${p}: crew ${c} is on site and working. We will write by ${n}.`,
    late: (p, n, c, e) => `${p}: crew ${c} promised water by ${e} and missed it. The work goes on and the dispatcher knows. We will write by ${n}.`,
    review: (p, n) => `${p}: the crew has finished, the dispatcher is checking the work. We will write by ${n}.`,
  },
};

// one pass of the clock: every open problem whose time has come gets its message
export async function tick(now = Date.now()) {
  const open = await must<Open[]>(db.from("live_incidents").select("id, state, opened_at, eta, crew_id, name, work").neq("state", "fixed"));
  const done: { id: number; sent: number; late: boolean }[] = [];
  for (const inc of open.filter((i) => WAIT[i.state] && nextUpdate(i).getTime() <= now)) {
    const late = etaMissed(inc, now) && !inc.work.some((w) => w.step === "eta_missed");
    const step = late ? "eta_missed" : "promised";
    const next = hhmm(nextUpdate({ ...inc, work: [...inc.work, { step, at: new Date(now).toISOString() }] }));
    const key = late ? "late" : inc.state as keyof typeof TEXT.ru;
    const people = await must<{ chat_id: number; lang: Lang }[]>(db.rpc("incident_reporters", { p_incident: inc.id }));
    let sent = 0;
    for (const p of people) {
      const text = (TEXT[p.lang] ?? TEXT.ru)[key](inc.name, next, inc.crew_id ?? "", inc.eta ? hhmm(inc.eta) : "");
      if ((await tg("sendMessage", { chat_id: p.chat_id, text })).ok) sent++;
    }
    await log({ incident_id: inc.id, crew_id: inc.crew_id, step, note: `${sent} из ${people.length}, следующее до ${next}` });
    done.push({ id: inc.id, sent, late });
  }
  return done;
}
