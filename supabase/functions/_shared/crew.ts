// The crew side of the bot. The lead takes the job: arrival by location, what broke and by when,
// photos before and after, handing the work in. Workers add photos, voice and notes to the timeline.
import { CAUSE, CAUSES, Cause, db, diagnosed, freshCode, hhmm, keepFile, Lang, log, must, notify, tg } from "./work.ts";

const BOT = "ob_hast_bot";
// marking arrival farther than this from the place on record is shown to the dispatcher
const NEAR_M = 500;
const FOUND_WITHIN_M = 3000;
const ZONES_M = [50, 150, 400];
const ETA_HOURS = [1, 3, 6];
// "tomorrow morning" means 10:00 Dushanbe time (UTC+5)
const MORNING_UTC = 5;

export type Member = {
  chat_id: number; crew_id: string; role: "lead" | "member"; name: string; awaiting: string | null;
  crews: { name: string; invite_code: string };
};
type Job = {
  id: number; kind: string; state: string; opened_at: string; zone_m: number | null; cause: Cause | null; eta: string | null; crew_id: string;
  systems: { id: number; name: string; district: string; lat: number; lng: number; households: number };
};
type L = "ru" | "tg";

const KIND: Record<string, Record<L, string>> = {
  no_water: { ru: "Нет воды", tg: "Об нест" }, low_pressure: { ru: "Слабый напор", tg: "Фишор паст" },
  dirty_water: { ru: "Мутная вода", tg: "Оби лой" }, leak: { ru: "Течёт на улице", tg: "Дар кӯча об мерезад" },
};

const T = {
  ru: {
    lead: (crew: string) => `Вы бригадир: ${crew}. Наряды от диспетчера приходят сюда. Отметку «на месте», причину, срок и «работа закончена» ставите вы. Рабочих добавьте через «Состав бригады».`,
    member: (crew: string) => `Вы в бригаде: ${crew}. Наряды приходят сюда. По ходу работ шлите фото, голосовые и текст, всё уходит диспетчеру.`,
    joinedLead: (who: string) => `${who} вступил в бригаду.`,
    badCode: "Ссылка не подошла. Попросите новую у диспетчера или бригадира.",
    free: "Нарядов нет. Новый придёт сюда, а если по дороге видите поломку, нажмите «Нашли поломку».",
    here: "Я на месте", found: "Нашли поломку", done: "Работа закончена", changeEta: "Сменить срок", changeCause: "Сменить причину", team: "Состав бригады",
    card: (no: number, what: string, where: string, homes: number, since: string, lead: boolean) =>
      `Наряд ${no}: ${what}\n${where}, ${homes} квартир\nЖалобы идут с ${since}.\n\n${lead ? "Когда приедете, нажмите «Я на месте», бот возьмёт геолокацию." : "Отметку «на месте» ставит бригадир."} Точка ниже, её можно открыть в навигаторе.`,
    arrived: (at: string, m: number) => `Отметили: на месте в ${at}, ${m} м от точки. Сфотографируйте место до начала работ и отправьте фото сюда.`,
    far: (m: number) => `Вы в ${m >= 1000 ? (m / 1000).toFixed(1) + " км" : m + " м"} от точки. Отметку записали, диспетчер увидит расстояние.`,
    already: "Отметка о прибытии уже есть.",
    askCause: "Что сломалось?", askZone: "Что перекрыли?",
    zone: { 50: "Один дом", 150: "Квартал", 400: "Улицу или больше" } as Record<number, string>,
    askEta: "Когда будет вода?",
    hours: (h: number) => `Через ${h} ${h === 1 ? "час" : h < 5 ? "часа" : "часов"}`,
    tomorrow: "Завтра к 10:00",
    told: (n: number) => `Жители получили причину и срок: ${n} в боте. Дальше шлите фото, голосовые и текст по ходу работ. Закончили: «Работа закончена».`,
    working: "Наряд в работе: шлите фото, голосовые и текст по ходу дела.",
    logged: "Записали в ход работ.",
    notStarted: "Бригадир ещё не отметился на месте. Фото и заметки пойдут в ход работ после отметки.",
    leadOnly: "Это делает бригадир.",
    askAfter: "Пришлите фото после работ: то же место, уже без поломки.",
    handedIn: "Отправили диспетчеру на приёмку. Когда примет, жители получат «вода пошла» с вашим фото.",
    waitReview: "Работа у диспетчера на приёмке. Если вернёт, напишем, что поправить.",
    askFoundPlace: "Отправьте точку, где поломка: кнопка внизу.",
    askFoundPhoto: "Теперь фото поломки.",
    foundOwn: "Заявку открыли на вашу бригаду, диспетчер её видит.",
    foundTaken: "Эту поломку уже чинит другая бригада, ваше фото добавили к её заявке.",
    foundQueued: "Заявку открыли, диспетчер её видит и пошлёт свободную бригаду. Ваш текущий наряд остаётся за вами.",
    outside: "Рядом с этой точкой нет наших зон. Отправьте точку ещё раз ближе к месту.",
    left: "Вы вышли из бригады. Теперь бот снова работает как для жителя.",
    roster: (crew: string, people: string, link: string) => `${crew}\n\n${people}\n\nСсылка для рабочих, перешлите её в чат бригады:\n${link}`,
    newInvite: "Новая ссылка для рабочих", inviteChanged: "Старая ссылка для рабочих больше не работает. Кто уже в бригаде, тот остаётся.",
    lead_: "бригадир", remove: (n: string) => `Убрать: ${n}`, removed: (n: string) => `${n} больше не в бригаде.`, kicked: "Бригадир убрал вас из бригады.",
  },
  tg: {
    lead: (crew: string) => `Шумо сардори бригада: ${crew}. Супоришҳои диспетчер ба ин ҷо меоянд. Қайди «дар ҷой», сабаб, мӯҳлат ва «кор тамом шуд»-ро шумо мегузоред. Коргаронро тавассути «Ҳайати бригада» илова кунед.`,
    member: (crew: string) => `Шумо дар бригада: ${crew}. Супоришҳо ба ин ҷо меоянд. Дар ҷараёни кор акс, овоз ва матн фиристед, ҳама ба диспетчер меравад.`,
    joinedLead: (who: string) => `${who} ба бригада ҳамроҳ шуд.`,
    badCode: "Пайванд дуруст нест. Аз диспетчер ё сардори бригада пайванди нав пурсед.",
    free: "Супориш нест. Супориши нав ба ин ҷо меояд. Агар дар роҳ вайрониро бинед, «Вайронӣ ёфтем»-ро пахш кунед.",
    here: "Ман дар ҷой", found: "Вайронӣ ёфтем", done: "Кор тамом шуд", changeEta: "Иваз кардани мӯҳлат", changeCause: "Иваз кардани сабаб", team: "Ҳайати бригада",
    card: (no: number, what: string, where: string, homes: number, since: string, lead: boolean) =>
      `Супориши ${no}: ${what}\n${where}, ${homes} хонадон\nШикоятҳо аз соати ${since}.\n\n${lead ? "Вақте ки расидед, «Ман дар ҷой»-ро пахш кунед, бот ҷойгиршавиро мегирад." : "Қайди «дар ҷой»-ро сардори бригада мегузорад."} Нуқта дар поён аст, онро дар навигатор кушодан мумкин.`,
    arrived: (at: string, m: number) => `Қайд шуд: соати ${at} дар ҷой, ${m} м аз нуқта. Ҷойро пеш аз кор сурат гиред ва аксро ба ин ҷо фиристед.`,
    far: (m: number) => `Шумо ${m >= 1000 ? (m / 1000).toFixed(1) + " км" : m + " м"} аз нуқта дуред. Қайд шуд, диспетчер масофаро мебинад.`,
    already: "Қайди расидан аллакай ҳаст.",
    askCause: "Чӣ вайрон шуд?", askZone: "Чиро бастед?",
    zone: { 50: "Як хона", 150: "Маҳалла", 400: "Кӯча ё бештар" } as Record<number, string>,
    askEta: "Об кай мешавад?",
    hours: (h: number) => `Баъд аз ${h} соат`,
    tomorrow: "Пагоҳ то соати 10:00",
    told: (n: number) => `Сокинон сабаб ва мӯҳлатро гирифтанд: ${n} нафар дар бот. Акнун акс, овоз ва матнро дар ҷараёни кор фиристед. Тамом шуд: «Кор тамом шуд».`,
    working: "Супориш дар кор аст: акс, овоз ва матнро дар ҷараён фиристед.",
    logged: "Ба ҷараёни кор сабт шуд.",
    notStarted: "Сардори бригада ҳанӯз қайди «дар ҷой» нагузоштааст. Акс ва қайдҳо баъд аз он ба ҷараёни кор мераванд.",
    leadOnly: "Инро сардори бригада мекунад.",
    askAfter: "Акси баъд аз корро фиристед: ҳамон ҷой, бе вайронӣ.",
    handedIn: "Барои қабул ба диспетчер фиристодем. Вақте ки қабул кунад, сокинон «об омад»-ро бо акси шумо мегиранд.",
    waitReview: "Кор дар назди диспетчер барои қабул аст. Агар баргардонад, менависем, ки чиро ислоҳ кунед.",
    askFoundPlace: "Нуқтаи вайрониро фиристед: тугма дар поён.",
    askFoundPhoto: "Акнун акси вайронӣ.",
    foundOwn: "Дархост ба бригадаи шумо кушода шуд, диспетчер онро мебинад.",
    foundTaken: "Ин вайрониро бригадаи дигар таъмир мекунад, акси шуморо ба дархости он илова кардем.",
    foundQueued: "Дархост кушода шуд, диспетчер онро мебинад ва бригадаи озодро мефиристад. Супориши ҳозираи шумо бо шумо мемонад.",
    outside: "Дар наздикии ин нуқта минтақаҳои мо нестанд. Нуқтаро наздиктар боз фиристед.",
    left: "Шумо аз бригада баромадед. Бот боз барои сокин кор мекунад.",
    roster: (crew: string, people: string, link: string) => `${crew}\n\n${people}\n\nПайванд барои коргарон, онро ба чати бригада фиристед:\n${link}`,
    newInvite: "Пайванди нав барои коргарон", inviteChanged: "Пайванди кӯҳна барои коргарон дигар кор намекунад. Касоне, ки аллакай дар бригадаанд, мемонанд.",
    lead_: "сардор", remove: (n: string) => `Баровардан: ${n}`, removed: (n: string) => `${n} дигар дар бригада нест.`, kicked: "Сардори бригада шуморо аз бригада баровард.",
  },
};

const pick = (lang: Lang): L => (lang === "tg" ? "tg" : "ru");
type Button = "here" | "found" | "done" | "changeEta" | "changeCause" | "team";
const is = (text: string, key: Button) => T.ru[key] === text || T.tg[key] === text;
const say = (chat: number, text: string, markup?: unknown) => tg("sendMessage", { chat_id: chat, text, reply_markup: markup });
const inline = (rows: [string, string][][]) => ({ inline_keyboard: rows.map((r) => r.map(([text, callback_data]) => ({ text, callback_data }))) });
const metres = (aLat: number, aLng: number, bLat: number, bLng: number) =>
  Math.round(Math.hypot((aLng - bLng) * 87000, (aLat - bLat) * 111000));
const nameOf = (from: Record<string, string> | undefined) => [from?.first_name, from?.last_name].filter(Boolean).join(" ") || "Рабочий";

const MEMBER = "chat_id, crew_id, role, name, awaiting, crews(name, invite_code)";
export const memberOf = (chat: number) => must<Member | null>(db.from("crew_members").select(MEMBER).eq("chat_id", chat).maybeSingle());
const setAwaiting = (m: Member, awaiting: string | null) => must(db.from("crew_members").update({ awaiting }).eq("chat_id", m.chat_id));
const langOf = async (chat: number) =>
  (await must<{ lang: Lang } | null>(db.from("subscribers").select("lang").eq("chat_id", chat).maybeSingle()))?.lang ?? "ru";

const JOB = "id, kind, state, opened_at, zone_m, cause, eta, crew_id, systems(id, name, district, lat, lng, households)";
const activeJob = (crewId: string) =>
  must<Job | null>(db.from("incidents").select(JOB).eq("crew_id", crewId).in("state", ["crew_sent", "on_site", "review"])
    .order("crew_sent_at").limit(1).maybeSingle());

function keyboard(m: Member, lang: Lang, job: Job | null) {
  const t = T[pick(lang)];
  if (m.role !== "lead") return { keyboard: [[t.found]], resize_keyboard: true };
  if (job?.state === "crew_sent") return { keyboard: [[{ text: t.here, request_location: true }], [t.found, t.team]], resize_keyboard: true };
  if (job?.state === "on_site") return { keyboard: [[t.done], [t.changeEta, t.changeCause], [t.found, t.team]], resize_keyboard: true };
  return { keyboard: [[t.found, t.team]], resize_keyboard: true };
}

async function showJob(m: Member, lang: Lang) {
  const job = await activeJob(m.crew_id), t = T[pick(lang)];
  if (!job) return say(m.chat_id, t.free, keyboard(m, lang, null));
  if (job.state === "crew_sent") {
    const s = job.systems;
    await say(m.chat_id, t.card(job.id, KIND[job.kind]?.[pick(lang)] ?? job.kind, `${s.name}, ${s.district}`, s.households, hhmm(job.opened_at), m.role === "lead"),
      keyboard(m, lang, job));
    return tg("sendLocation", { chat_id: m.chat_id, latitude: s.lat, longitude: s.lng });
  }
  return say(m.chat_id, job.state === "review" ? t.waitReview : t.working, keyboard(m, lang, job));
}

const crewMembers = (crewId: string) => must<Member[]>(db.from("crew_members").select(MEMBER).eq("crew_id", crewId).order("joined_at"));

// the dispatcher's word to a crew (new job, accepted, returned, reopened), then what is on its plate now
export async function tellCrew(crewId: string, text: Record<L, string>) {
  const people = await crewMembers(crewId);
  for (const m of people) {
    const lang = await langOf(m.chat_id);
    await say(m.chat_id, text[pick(lang)]);
    await showJob(m, lang);
  }
  return people.length > 0;
}

// t.me/<bot>?start=lead_<join_code> from the dispatcher, or ?start=crew_<invite_code> from the lead
export async function join(chat: number, kind: "lead" | "crew", code: string, from: Record<string, string>, lang: Lang) {
  const t = T[pick(lang)];
  const crew = await must<{ id: string; name: string } | null>(
    db.from("crews").select("id, name").eq(kind === "lead" ? "join_code" : "invite_code", code).maybeSingle());
  if (!crew) return say(chat, t.badCode);
  const name = nameOf(from);
  // a lead link works once: a forwarded or photographed link cannot make someone else the lead later
  if (kind === "lead") {
    await must(db.from("crews").update({ join_code: freshCode() }).eq("id", crew.id));
    await must(db.from("crew_members").update({ role: "member" }).eq("crew_id", crew.id).eq("role", "lead").neq("chat_id", chat));
  }
  await must(db.from("crew_members").upsert({ chat_id: chat, crew_id: crew.id, role: kind === "lead" ? "lead" : "member", name, awaiting: null }));
  await say(chat, kind === "lead" ? t.lead(`${crew.id}, ${crew.name}`) : t.member(`${crew.id}, ${crew.name}`));
  if (kind === "crew") {
    const lead = (await crewMembers(crew.id)).find((m) => m.role === "lead" && m.chat_id !== chat);
    if (lead) await say(lead.chat_id, T[pick(await langOf(lead.chat_id))].joinedLead(name));
  }
  return showJob((await memberOf(chat))!, lang);
}

export async function leave(m: Member, lang: Lang) {
  await must(db.from("crew_members").delete().eq("chat_id", m.chat_id));
  return say(m.chat_id, T[pick(lang)].left, { remove_keyboard: true });
}

async function roster(m: Member, lang: Lang) {
  const t = T[pick(lang)], people = await crewMembers(m.crew_id);
  const list = people.map((p) => `${p.name}${p.role === "lead" ? `, ${t.lead_}` : ""}`).join("\n");
  const others = people.filter((p) => p.role !== "lead");
  return say(m.chat_id, t.roster(`${m.crew_id}, ${m.crews.name}`, list, `https://t.me/${BOT}?start=crew_${m.crews.invite_code}`),
    inline([...others.map((p) => [[t.remove(p.name), `r:${p.chat_id}`]] as [string, string][]), [[t.newInvite, "i:new"]]]));
}

const askCause = (m: Member, lang: Lang, id: number) =>
  say(m.chat_id, T[pick(lang)].askCause, inline(CAUSES.map((c) => [[CAUSE[pick(lang)][c], `c:${id}:${c}`]])));
const askZone = (m: Member, lang: Lang, id: number) => {
  const t = T[pick(lang)];
  return say(m.chat_id, t.askZone, inline([ZONES_M.map((z) => [t.zone[z], `z:${id}:${z}`] as [string, string])]));
};
const askEta = (m: Member, lang: Lang, id: number) => {
  const t = T[pick(lang)];
  return say(m.chat_id, t.askEta, inline([ETA_HOURS.map((h) => [t.hours(h), `e:${id}:${h}`] as [string, string]), [[t.tomorrow, `e:${id}:m`]]]));
};

function etaOf(value: string) {
  if (value !== "m") return new Date(Date.now() + Number(value) * 36e5);
  const d = new Date(Date.now() + 864e5);
  d.setUTCHours(MORNING_UTC, 0, 0, 0);
  return d;
}

const entry = (m: Member, job: number, step: string, extra: Record<string, unknown> = {}) =>
  log({ incident_id: job, crew_id: m.crew_id, by_name: m.name, step, ...extra });

async function arrive(m: Member, lang: Lang, job: Job, lat: number, lng: number) {
  const t = T[pick(lang)], at = new Date();
  const far = metres(lat, lng, job.systems.lat, job.systems.lng);
  await must(db.from("incidents").update({ state: "on_site", arrived_at: at.toISOString(), zone_lat: lat, zone_lng: lng, arrived_m: far })
    .eq("id", job.id).eq("state", "crew_sent"));
  await entry(m, job.id, "arrived", { lat, lng, note: `${far} м от точки` });
  await setAwaiting(m, "before");
  if (far > NEAR_M) await say(m.chat_id, t.far(far));
  return say(m.chat_id, t.arrived(hhmm(at), far), keyboard(m, lang, { ...job, state: "on_site" }));
}

async function nearestPlace(lat: number, lng: number) {
  const places = await must<{ id: number; lat: number; lng: number }[]>(db.from("systems").select("id, lat, lng"));
  const best = places.reduce((a, b) => (metres(lat, lng, a.lat, a.lng) < metres(lat, lng, b.lat, b.lng) ? a : b));
  return metres(lat, lng, best.lat, best.lng) <= FOUND_WITHIN_M ? best : null;
}

// a breakdown the crew saw itself: it becomes the crew's job when the crew is free and its lead reported it
async function found(m: Member, lang: Lang, place: string, fileId: string) {
  const t = T[pick(lang)];
  const [systemId, lat, lng] = place.split(",").map(Number);
  const result = await must<{ incident: number }>(db.rpc("file_report", {
    p_system: systemId, p_kind: "leak", p_reporter: `crew:${m.crew_id}`, p_lat: lat, p_lng: lng, p_photo: fileId, p_source: "crew",
  }));
  const photo = await keepFile(fileId, result.incident, "jpg", "image/jpeg");
  await entry(m, result.incident, "found", { photo, lat, lng });
  await setAwaiting(m, null);
  const busy = await activeJob(m.crew_id);
  if (busy || m.role !== "lead") return say(m.chat_id, t.foundQueued, keyboard(m, lang, busy));
  const now = new Date().toISOString();
  const taken = await must<{ id: number }[]>(db.from("incidents")
    .update({ crew_id: m.crew_id, state: "on_site", crew_sent_at: now, arrived_at: now, zone_lat: lat, zone_lng: lng, arrived_m: 0 })
    .eq("id", result.incident).eq("state", "open").select("id"));
  // the same breakdown may already be another crew's job
  if (!taken.length) return say(m.chat_id, t.foundTaken, keyboard(m, lang, null));
  await entry(m, result.incident, "before", { photo });
  await say(m.chat_id, t.foundOwn);
  return askCause(m, lang, result.incident);
}

// photos, voice and text from anyone in the crew go to the timeline of the job in progress
async function addToTimeline(m: Member, lang: Lang, job: Job, msg: Record<string, any>) {
  const t = T[pick(lang)];
  const photoId: string | undefined = msg.photo?.at(-1)?.file_id;
  if (photoId) {
    const photo = await keepFile(photoId, job.id, "jpg", "image/jpeg");
    const step = m.role === "lead" && (m.awaiting === "after" || m.awaiting === "before") ? m.awaiting : "photo";
    await entry(m, job.id, step, { photo, note: msg.caption });
    if (m.awaiting) await setAwaiting(m, null);
    if (step === "after") {
      await must(db.from("incidents").update({ state: "review", done_at: new Date().toISOString(), return_note: null }).eq("id", job.id));
      return say(m.chat_id, t.handedIn, keyboard(m, lang, null));
    }
    if (step === "before" && !job.cause) return askCause(m, lang, job.id);
    return say(m.chat_id, t.logged);
  }
  if (msg.voice) {
    const voice = await keepFile(msg.voice.file_id, job.id, "ogg", "audio/ogg");
    await entry(m, job.id, "voice", { voice, note: `${msg.voice.duration} с` });
    return say(m.chat_id, t.logged);
  }
  if (msg.text && !msg.text.startsWith("/")) {
    await entry(m, job.id, "note", { note: msg.text.slice(0, 1000) });
    return say(m.chat_id, t.logged);
  }
  return showJob(m, lang);
}

export async function onCrewMessage(m: Member, lang: Lang, msg: Record<string, any>) {
  const t = T[pick(lang)], text: string = msg.text ?? "", awaiting = m.awaiting ?? "";
  const photoId: string | undefined = msg.photo?.at(-1)?.file_id;

  if (is(text, "found")) {
    await setAwaiting(m, "found_place");
    return say(m.chat_id, t.askFoundPlace, { keyboard: [[{ text: t.found, request_location: true }]], resize_keyboard: true, one_time_keyboard: true });
  }
  if (awaiting === "found_place" && msg.location) {
    const place = await nearestPlace(msg.location.latitude, msg.location.longitude);
    if (!place) return say(m.chat_id, t.outside);
    await setAwaiting(m, `found_photo:${place.id},${msg.location.latitude},${msg.location.longitude}`);
    return say(m.chat_id, t.askFoundPhoto, { remove_keyboard: true });
  }
  if (awaiting.startsWith("found_photo:") && photoId) return found(m, lang, awaiting.slice("found_photo:".length), photoId);
  if (is(text, "team")) return m.role === "lead" ? roster(m, lang) : say(m.chat_id, t.leadOnly);

  const job = await activeJob(m.crew_id);
  if (!job) return showJob(m, lang);
  if (job.state === "review") return say(m.chat_id, t.waitReview, keyboard(m, lang, job));
  const leadAction = msg.location || is(text, "done") || is(text, "changeEta") || is(text, "changeCause");
  if (leadAction && m.role !== "lead") return say(m.chat_id, t.leadOnly);
  if (msg.location) return job.state === "crew_sent" ? arrive(m, lang, job, msg.location.latitude, msg.location.longitude) : say(m.chat_id, t.already);
  if (job.state !== "on_site") return m.role === "lead" ? showJob(m, lang) : say(m.chat_id, t.notStarted);
  if (is(text, "done")) { await setAwaiting(m, "after"); return say(m.chat_id, t.askAfter); }
  if (is(text, "changeEta")) return askEta(m, lang, job.id);
  if (is(text, "changeCause")) return askCause(m, lang, job.id);
  return addToTimeline(m, lang, job, msg);
}

// c: cause, z: what was shut off, e: when the water comes back (each carries the incident id); r: remove a worker
export async function onCrewCallback(m: Member, lang: Lang, type: string, value: string) {
  const t = T[pick(lang)];
  if (m.role !== "lead") return say(m.chat_id, t.leadOnly);
  if (type === "i") {
    await must(db.from("crews").update({ invite_code: freshCode() }).eq("id", m.crew_id));
    await say(m.chat_id, t.inviteChanged);
    return roster((await memberOf(m.chat_id))!, lang);
  }
  if (type === "r") {
    const gone = await must<{ chat_id: number; name: string }[]>(db.from("crew_members").delete()
      .eq("chat_id", Number(value)).eq("crew_id", m.crew_id).eq("role", "member").select("chat_id, name"));
    if (!gone.length) return roster(m, lang);
    await say(gone[0].chat_id, T[pick(await langOf(gone[0].chat_id))].kicked, { remove_keyboard: true });
    await say(m.chat_id, t.removed(gone[0].name));
    return roster(m, lang);
  }
  const [idText, choice] = value.split(":");
  const id = Number(idText);
  const job = await must<Job | null>(db.from("incidents").select(JOB).eq("id", id).maybeSingle());
  if (!job || job.crew_id !== m.crew_id || job.state !== "on_site") return showJob(m, lang);

  if (type === "c" && (CAUSES as readonly string[]).includes(choice)) {
    await must(db.from("incidents").update({ cause: choice }).eq("id", id));
    await entry(m, id, "cause", { note: CAUSE.ru[choice as Cause] });
    if (!job.zone_m) return askZone(m, lang, id);
    if (!job.eta) return askEta(m, lang, id);
    const sent = await notify(job.systems.id, diagnosed(job.systems.name, choice as Cause, new Date(job.eta), true));
    return say(m.chat_id, t.told(sent), keyboard(m, lang, job));
  }
  if (type === "z" && ZONES_M.includes(Number(choice))) {
    await must(db.from("incidents").update({ zone_m: Number(choice) }).eq("id", id));
    return askEta(m, lang, id);
  }
  if (type === "e" && job.cause) {
    const eta = etaOf(choice);
    await must(db.from("incidents").update({ eta: eta.toISOString() }).eq("id", id));
    await entry(m, id, "eta", { note: eta.toISOString() });
    const sent = await notify(job.systems.id, diagnosed(job.systems.name, job.cause, eta, Boolean(job.eta)));
    return say(m.chat_id, t.told(sent), keyboard(m, lang, job));
  }
}
