// Live incidents for the map (public, aggregates only) and the dispatcher's actions (PIN):
// send a crew, accept or return its work, close, announce, file a call, take a meter reading.
import { ASK_WATER, db, log, must, notify, publicUrl, subscribersOf, tg } from "../_shared/work.ts";
import { tellCrew } from "../_shared/crew.ts";
import { addObject, askToFill, INSPECT, jobFromInspection, KINDS } from "../_shared/inspect.ts";
import { setProfile } from "../_shared/profile.ts";
import { nextUpdate, Open, tick } from "../_shared/promise.ts";
const CRON_SECRET = Deno.env.get("CRON_SECRET");

const TOKEN = Deno.env.get("TELEGRAM_BOT_TOKEN")!;
const PIN = Deno.env.get("OPERATOR_PIN")!;
const BOT = "ob_hast_bot";
const crewLink = (code: string) => `https://t.me/${BOT}?start=crew_${code}`;
// a branch meter below this share of its normal pressure opens incidents on the zones it feeds
const LOW_SHARE = 0.6;
const DRY_SHARE = 0.15;
// wrong PINs from one address within this window lock it out, so six digits cannot be brute-forced
const LOCK_AFTER = 10;
const LOCK_MIN = 15;

const since = () => new Date(Date.now() - LOCK_MIN * 6e4).toISOString();
async function lockedOut(ip: string) {
  const { count, error } = await db.from("pin_failures").select("*", { count: "exact", head: true }).eq("ip", ip).gt("at", since());
  if (error) throw new Error(error.message);
  return (count ?? 0) >= LOCK_AFTER;
}

const CORS = {
  "access-control-allow-origin": "*",
  "access-control-allow-headers": "content-type, x-operator-pin",
  "access-control-allow-methods": "GET, POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, "content-type": "application/json" } });

const hhmm = (d: Date) => d.toLocaleTimeString("ru-RU", { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Dushanbe" });

type Action = "crew" | "fixed" | "accept" | "return";
const NEXT: Record<Action, { from: string[]; to: string; stamp?: string }> = {
  crew: { from: ["open"], to: "crew_sent", stamp: "crew_sent_at" },
  // closing without a crew report, e.g. the water came back by itself
  fixed: { from: ["open", "crew_sent", "on_site"], to: "fixed", stamp: "fixed_at" },
  accept: { from: ["review"], to: "fixed", stamp: "fixed_at" },
  return: { from: ["review"], to: "on_site" },
};

type Lang = "tg" | "ru" | "en";
// what residents get when the dispatcher acts, in the language each one picked in the bot
const MESSAGES: Record<Lang, Record<string, (place: string, at: string) => string>> = {
  ru: {
    crew: (p, t) => `Диспетчер отправил бригаду в ${p} в ${t}. Напишем, когда закончат.`,
    dirty_water: (p, t) => `${p}: проба в норме с ${t}, воду снова можно пить.`,
    leak: (p, t) => `${p}: утечку закрыли в ${t}. Спасибо, что сообщили.`,
    fixed: (p, t) => `${p}: вода пошла в ${t}. Если у вас её всё ещё нет, нажмите «Воды нет».`,
    other: (p, t) => `${p}: проблему, о которой вы писали, закрыли в ${t}. Спасибо, что сообщили.`,
  },
  tg: {
    crew: (p, t) => `Диспетчер соати ${t} бригадаро ба ${p} фиристод. Вақте ки тамом кунанд, менависем.`,
    dirty_water: (p, t) => `${p}: аз соати ${t} намуна муқаррарӣ аст, обро боз нӯшидан мумкин.`,
    leak: (p, t) => `${p}: соати ${t} обравиро бастанд. Ташаккур, ки хабар додед.`,
    fixed: (p, t) => `${p}: соати ${t} об омад. Агар шумо то ҳол об надошта бошед, «Об нест»-ро пахш кунед.`,
    other: (p, t) => `${p}: мушкиле, ки шумо навишта будед, соати ${t} ҳал шуд. Ташаккур, ки хабар додед.`,
  },
  en: {
    crew: (p, t) => `The dispatcher sent a crew to ${p} at ${t}. We will write when they finish.`,
    dirty_water: (p, t) => `${p}: the sample is fine since ${t}, the water is safe to drink again.`,
    leak: (p, t) => `${p}: the leak was closed at ${t}. Thank you for reporting it.`,
    fixed: (p, t) => `${p}: the water is back since ${t}. If you still have none, tap «No water».`,
    other: (p, t) => `${p}: the problem you reported was closed at ${t}. Thank you for reporting it.`,
  },
};

function message(action: Action, kind: string, place: string, at: Date) {
  const key = action === "crew" ? "crew" : ["dirty_water", "leak", "other"].includes(kind) ? kind : "fixed";
  return (lang: Lang) => (MESSAGES[lang] ?? MESSAGES.ru)[key](place, hhmm(at));
}

// accepted work: residents get the crew's "after" photo and are asked whether the water is really on
async function announceFixed(id: number, systemId: number, text: (lang: Lang) => string) {
  const after = await must<{ photo: string }[]>(db.from("work_log").select("photo").eq("incident_id", id).eq("step", "after")
    .order("created_at", { ascending: false }).limit(1));
  let sent = 0, failed = 0;
  for (const { chat_id, lang } of await subscribersOf(systemId)) {
    const ask = ASK_WATER[lang] ?? ASK_WATER.ru;
    const markup = { inline_keyboard: [[{ text: ask.yes, callback_data: `w:${id}:1` }, { text: ask.no, callback_data: `w:${id}:0` }]] };
    const caption = `${text(lang)}\n\n${ask.text}`;
    // a photo Telegram refuses must not cost the resident the news itself
    const photo = after.length ? await tg("sendPhoto", { chat_id, photo: publicUrl(after[0].photo), caption, reply_markup: markup }) : { ok: false };
    if (photo.ok || (await tg("sendMessage", { chat_id, text: caption, reply_markup: markup })).ok) sent++;
    else failed++;
  }
  await log({ incident_id: id, step: "told", note: `вода пошла: ${sent} из ${sent + failed}` });
  return sent;
}

async function act(id: number, action: Action, body: Record<string, unknown>) {
  const step = NEXT[action], at = new Date();
  const change: Record<string, unknown> = { state: step.to };
  if (step.stamp) change[step.stamp] = at.toISOString();
  const crewId = typeof body.crew === "string" ? body.crew : "";
  const note = String(body.note ?? "").trim().slice(0, 500);
  if (action === "crew") {
    const crew = await must<{ crew_members: { role: string }[] } | null>(
      db.from("crews").select("crew_members(role)").eq("id", crewId).maybeSingle());
    if (!crew) return json({ error: "Выберите бригаду" }, 400);
    if (!crew.crew_members.some((m) => m.role === "lead")) return json({ error: `У ${crewId} ещё нет бригадира в боте` }, 400);
    change.crew_id = crewId;
  }
  if (action === "accept") change.return_note = null;
  if (action === "return") {
    if (!note) return json({ error: "Напишите бригаде, что поправить" }, 400);
    change.return_note = note;
  }
  const { data: inc, error } = await db.from("incidents").update(change)
    .eq("id", id).in("state", step.from)
    .select("id, kind, system_id, crew_id, zone_m, zone_lat, zone_lng, systems(name)").maybeSingle();
  if (error) throw new Error(error.message);
  if (!inc) return json({ error: "Заявка уже в другом статусе, обновите список" }, 409);
  const place = (inc.systems as unknown as { name: string }).name;
  // a repair ordered from an inspection: residents hear about it only if the crew shut their water off
  const planned = await must<{ id: number; object_code: string }[]>(db.from("inspections").select("id, object_code").eq("incident_id", id).neq("source", "repair"));

  if (action === "return") {
    await log({ incident_id: id, crew_id: inc.crew_id, step: "returned", note });
    await tellCrew(inc.crew_id, {
      ru: `Диспетчер вернул работу в ${place}.\nЧто поправить: ${note}\n\nПоправьте, затем снова «Работа закончена» и фото после.`,
      tg: `Диспетчер кори ${place}-ро баргардонд.\nЧиро ислоҳ кардан: ${note}\n\nИслоҳ кунед, баъд боз «Кор тамом шуд» ва акси баъд аз кор.`,
    });
    return json({ id, state: step.to, notified: 0 });
  }
  if (action === "accept") {
    await log({ incident_id: id, crew_id: inc.crew_id, step: "accepted" });
    if (planned.length) {
      await repaired(id, inc, planned);
      await tellCrew(inc.crew_id, { ru: `Работу в ${place} приняли, объект теперь в списке исправных. Спасибо, бригада.`, tg: `Кор дар ${place} қабул шуд, иншоот акнун дар қатори солимҳост. Ташаккур, бригада.` });
      return json({ id, state: step.to, notified: inc.zone_m ? await announceFixed(id, inc.system_id, message(action, "no_water", place, at)) : 0 });
    }
    await tellCrew(inc.crew_id, { ru: `Работу в ${place} приняли, наряд закрыт. Спасибо, бригада, хорошо сделали.`, tg: `Кор дар ${place} қабул шуд, супориш баста шуд. Ташаккур, бригада, хуб кор кардед.` });
    return json({ id, state: step.to, notified: await announceFixed(id, inc.system_id, message(action, inc.kind, place, at)) });
  }
  if (action === "crew") {
    await log({ incident_id: id, crew_id: crewId, step: "assigned" });
    await tellCrew(crewId, { ru: "Новый наряд от диспетчера.", tg: "Супориши нав аз диспетчер." });
    if (planned.length) return json({ id, state: step.to, notified: 0 });
  }
  return json({ id, state: step.to, notified: await notify(inc.system_id, message(action, inc.kind, place, at)) });
}

// the accepted repair becomes the object's latest inspection: working, by the lead, with the photo from after the work
async function repaired(id: number, inc: { crew_id: string | null; zone_lat?: number | null; zone_lng?: number | null }, planned: { object_code: string }[]) {
  const [after, lead] = await Promise.all([
    must<{ photo: string; by_name: string | null }[]>(db.from("work_log").select("photo, by_name").eq("incident_id", id).eq("step", "after")
      .order("created_at", { ascending: false }).limit(1)),
    must<{ name: string } | null>(db.from("crew_members").select("name").eq("crew_id", inc.crew_id ?? "").eq("role", "lead").maybeSingle()),
  ]);
  const today = new Date(Date.now() + 5 * 36e5).toISOString().slice(0, 10);
  await must(db.from("inspections").insert(planned.map((p) => ({
    object_code: p.object_code, inspected_on: today, inspector: after[0]?.by_name ?? lead?.name ?? inc.crew_id, state: "ok",
    note: `Отремонтировано по заявке № ${id}`, photo: after[0]?.photo ?? null, lat: inc.zone_lat ?? null, lng: inc.zone_lng ?? null,
    source: "repair", incident_id: id,
  }))));
}

// a pressure reading from a branch meter; a drop below normal opens incidents on every zone of the branch, once
async function reading(body: Record<string, unknown>) {
  const bar = Number(body.bar), id = String(body.meter ?? "");
  if (!Number.isFinite(bar) || bar < 0 || bar > 20) return json({ error: "Давление в барах, от 0 до 20" }, 400);
  const before = await must<{ name: string; zones: string[]; normal_bar: number; bar: number | null } | null>(
    db.from("meters").select("name, zones, normal_bar, bar").eq("id", id).maybeSingle());
  if (!before) return json({ error: "Нет такого счётчика" }, 404);
  await must(db.from("meters").update({ bar, read_at: new Date().toISOString() }).eq("id", id));
  const low = (b: number | null) => b !== null && b < before.normal_bar * LOW_SHARE;
  if (!low(bar) || low(before.bar)) return json({ meter: id, bar, opened: 0 });
  const kind = bar < before.normal_bar * DRY_SHARE ? "no_water" : "low_pressure";
  const places = await must<{ id: number }[]>(db.from("systems").select("id").in("code", before.zones));
  for (const p of places) {
    await must(db.rpc("file_report", {
      p_system: p.id, p_kind: kind, p_reporter: `meter:${id}`, p_source: "meter",
      p_note: `${before.name}: ${bar} бар при норме ${before.normal_bar}`,
    }));
  }
  return json({ meter: id, bar, kind, opened: places.length });
}

// a new crew gets the next number and one link: the first to open it leads, the rest join as workers
async function newCrew() {
  const ids = await must<{ id: string }[]>(db.from("crews").select("id"));
  const next = Math.max(0, ...ids.map((c) => Number(c.id.replace(/\D/g, "")) || 0)) + 1;
  const crew = await must<{ id: string; invite_code: string }>(db.from("crews").insert({ id: `Б-${next}`, name: "" }).select("id, invite_code").single());
  return json({ id: crew.id, link: crewLink(crew.invite_code) });
}

// the dispatcher hands the lead role to a worker; the old lead stays as a worker
async function makeLead(crewId: string, chatId: number) {
  const who = await must<{ name: string } | null>(db.from("crew_members").select("name").eq("crew_id", crewId).eq("chat_id", chatId).maybeSingle());
  if (!who) return json({ error: "Этого человека уже нет в бригаде" }, 404);
  await must(db.from("crew_members").update({ role: "member" }).eq("crew_id", crewId).eq("role", "lead"));
  await must(db.from("crew_members").update({ role: "lead" }).eq("chat_id", chatId));
  await tellCrew(crewId, { ru: `Диспетчер назначил бригадира: ${who.name}.`, tg: `Диспетчер сардори бригадаро таъин кард: ${who.name}.` });
  return json({ id: crewId, lead: who.name });
}

// the lead asked for a valve to be shut; the dispatcher says it is done and the crew can go on
async function shut(id: number) {
  const inc = await must<{ crew_id: string | null; systems: { name: string } } | null>(
    db.from("incidents").select("crew_id, systems(name)").eq("id", id).eq("state", "on_site").maybeSingle());
  if (!inc?.crew_id) return json({ error: "Бригада уже не на месте, обновите список" }, 409);
  await log({ incident_id: id, crew_id: inc.crew_id, step: "shut" });
  await tellCrew(inc.crew_id, { ru: `Диспетчер: узел перекрыли, в ${inc.systems.name} можно работать.`, tg: `Диспетчер: гиреҳ баста шуд, дар ${inc.systems.name} кор кардан мумкин.` });
  return json({ id });
}

// one resident sending twenty photos is still one resident: keep their latest report and how many they sent
function onePerPerson(items: Record<string, any>[]) {
  const last = new Map<string, Record<string, any>>();
  for (const e of items) {
    const key = e.source === "resident" ? e.who : `call:${e.id}`;
    last.set(key, { ...e, sent: (last.get(key)?.sent ?? 0) + 1 });
  }
  return [...last.values()];
}

// the dispatcher says a report is not about water; it drops out of the count, the card and the map
async function junk(reportId: number) {
  const gone = await must<{ id: number }[]>(db.from("reports").update({ junk: true }).eq("id", reportId).select("id"));
  return gone.length ? json({ report: reportId }) : json({ error: "Такой жалобы нет" }, 404);
}

// Case 3, field inspections. Pictures of the training set ship with the site; the rest live in the bucket.
const photoUrl = (path: string | null) => path && (path.startsWith("inspect/") ? path : publicUrl(path));
const STATES = ["ok", "service", "repair"];
const MAX_PHOTO_BYTES = 3_000_000;
const langOfChat = async (chat: number) =>
  (await must<{ lang: string } | null>(db.from("subscribers").select("lang").eq("chat_id", chat).maybeSingle()))?.lang === "tg" ? "tg" : "ru";

async function inspections() {
  const [objects, rows] = await Promise.all([
    must<Record<string, unknown>[]>(db.from("objects").select("*").order("code")),
    must<Record<string, any>[]>(db.from("inspection_list").select("*").order("inspected_on", { ascending: false, nullsFirst: false }).order("id", { ascending: false })),
  ]);
  const ids = rows.map((r) => r.incident_id).filter(Boolean);
  const jobs = ids.length ? await must<{ id: number; state: string; crew_id: string | null; fixed_at: string | null }[]>(
    db.from("incidents").select("id, state, crew_id, fixed_at").in("id", ids)) : [];
  return json({ objects, inspections: rows.map(({ inspector_chat, ...r }) => ({
    ...r, photo: photoUrl(r.photo), in_bot: Boolean(inspector_chat), job: jobs.find((j) => j.id === r.incident_id) ?? null,
  })) });
}

// who can sign an inspection in the web form: the people in the crews, then names already used on records
async function people() {
  const [members, rows] = await Promise.all([
    must<{ name: string; crew_id: string; role: string }[]>(db.from("crew_members").select("name, crew_id, role").order("crew_id")),
    must<{ inspector: string | null }[]>(db.from("inspections").select("inspector").not("inspector", "is", null)),
  ]);
  const seen = new Set(members.map((m) => m.name));
  const others = [...new Set(rows.map((r) => r.inspector!))].filter((n) => !seen.has(n)).map((name) => ({ name, crew: null, lead: false }));
  return json({ people: [...members.map((m) => ({ name: m.name, crew: m.crew_id, lead: m.role === "lead" })), ...others] });
}

// the web form: a new record, or more fields for a draft; whatever is missing stays listed on the record
async function saveInspection(body: Record<string, any>) {
  const num = (v: unknown) => (v === "" || v == null || !Number.isFinite(Number(v)) ? null : Number(v));
  const text = (v: unknown, max: number) => String(v ?? "").trim().slice(0, max) || null;
  // an object the register does not have yet is added with the point of this inspection
  const fresh = body.newObject && KINDS.includes(body.newObject.kind) ? text(body.newObject.address, 200) : null;
  if (body.newObject && !fresh) return json({ error: "Для нового объекта нужны тип и адрес" }, 400);
  const object = fresh ? await addObject(body.newObject.kind, fresh, num(body.lat), num(body.lng)) : String(body.object ?? "");
  if (!(await must<{ code: string } | null>(db.from("objects").select("code").eq("code", object).maybeSingle()))) return json({ error: "Выберите объект из справочника" }, 400);
  const change: Record<string, unknown> = {
    object_code: object, inspected_on: /^\d{4}-\d{2}-\d{2}$/.test(body.date ?? "") ? body.date : null,
    inspector: text(body.inspector, 80), lat: num(body.lat), lng: num(body.lng),
    state: STATES.includes(body.state) ? body.state : null, note: text(body.note, 2000), updated_at: new Date().toISOString(),
  };
  const photo = /^data:image\/jpeg;base64,(.+)$/.exec(String(body.photo ?? ""))?.[1];
  if (photo) {
    const bytes = Uint8Array.from(atob(photo), (c) => c.charCodeAt(0));
    if (bytes.length > MAX_PHOTO_BYTES) return json({ error: "Фото больше 3 МБ" }, 400);
    const path = `inspections/${Date.now()}.jpg`;
    const { error } = await db.storage.from("work").upload(path, bytes, { contentType: "image/jpeg" });
    if (error) throw new Error("upload " + error.message);
    change.photo = path;
  }
  const id = Number(body.id);
  const saved = Number.isInteger(id) && id > 0
    ? await must<{ id: number }[]>(db.from("inspections").update(change).eq("id", id).select("id"))
    : [await must<{ id: number }>(db.from("inspections").insert({ ...change, source: "web" }).select("id").single())];
  if (!saved.length) return json({ error: "Такого осмотра нет" }, 404);
  const row = await must<{ id: number; missing: string[]; object_code: string }>(db.from("inspection_list").select("id, missing, object_code").eq("id", saved[0].id).single());
  return json(row);
}

// the dispatcher asks the specialist for what a draft lacks; a record from the bot gets a button to fill it in
async function askInspector(id: number) {
  const r = await must<Record<string, any> | null>(db.from("inspection_list").select("*").eq("id", id).maybeSingle());
  if (!r) return json({ error: "Такого осмотра нет" }, 404);
  if (!r.missing.length) return json({ error: "В осмотре всё заполнено" }, 400);
  await must(db.from("inspections").update({ asked_at: new Date().toISOString() }).eq("id", id));
  if (r.inspector_chat) await askToFill(r.inspector_chat, await langOfChat(r.inspector_chat), r as never);
  return json({ id, sent: Boolean(r.inspector_chat) });
}

// a fault found on inspection becomes a job on the dispatcher's list, and goes to a crew if one was picked
async function jobForCrew(id: number, crewId: string) {
  const made = await jobFromInspection(id, "operator");
  if ("error" in made) return json({ error: made.error }, made.error.includes("уже") ? 409 : 404);
  if (!crewId) return json({ id, incident: made.incident });
  const sent = await act(made.incident, "crew", { crew: crewId });
  if (!sent.ok) return sent;
  return json({ id, incident: made.incident, crew: crewId });
}

// the dispatcher sends a crew to inspect an object: one next to complaints, one never inspected, or one whose
// last record has gaps that nobody in the bot can fill; the lead's new record replaces the old one on the map
async function orderInspection(code: string, crewId: string) {
  const o = await must<{ code: string; kind: string; address: string } | null>(db.from("objects").select("code, kind, address").eq("code", code).maybeSingle());
  if (!o) return json({ error: "Нет такого объекта" }, 404);
  const people = await must<{ chat_id: number }[]>(db.from("crew_members").select("chat_id").eq("crew_id", crewId).eq("role", "lead"));
  if (!people.length) return json({ error: `У ${crewId} нет бригадира в боте` }, 400);
  const last = await must<{ id: number; missing: string[] } | null>(db.from("inspection_list").select("id, missing")
    .eq("object_code", code).order("inspected_on", { ascending: false, nullsFirst: false }).order("id", { ascending: false }).limit(1).maybeSingle());
  for (const p of people) {
    const lang = await langOfChat(p.chat_id);
    const gaps = last?.missing.length ? (lang === "tg" ? `\nДар сабти охирин нест: ${last.missing.join(", ")}.` : `\nВ прошлой записи нет: ${last.missing.join(", ")}.`) : "";
    const text = (lang === "tg" ? `Диспетчер хоҳиш мекунад, ки иншоотро муоина кунед: ${o.code}, ${o.kind}, ${o.address}.` : `Диспетчер просит осмотреть объект ${o.code}: ${o.kind}, ${o.address}.`) + gaps;
    await tg("sendMessage", { chat_id: p.chat_id, text, reply_markup: { inline_keyboard: [[{ text: INSPECT[lang].inspect, callback_data: `o:${o.code}` }]] } });
  }
  if (last) await must(db.from("inspections").update({ asked_at: new Date().toISOString(), asked_crew: crewId }).eq("id", last.id));
  return json({ object: code, crew: crewId, sent: people.length });
}

// a resident phoned instead of using the bot; the dispatcher files it by hand
async function call(body: Record<string, unknown>) {
  const kind = String(body.kind ?? "");
  if (!["no_water", "low_pressure", "dirty_water", "leak", "other"].includes(kind)) return json({ error: "Выберите, что случилось" }, 400);
  const place = await must<{ id: number } | null>(db.from("systems").select("id").eq("code", String(body.code ?? "")).maybeSingle());
  if (!place) return json({ error: "Нет такой зоны" }, 400);
  const out = await must<{ incident: number }>(db.rpc("file_report", {
    p_system: place.id, p_kind: kind, p_reporter: `call:${Date.now()}`, p_source: "operator",
    p_note: String(body.note ?? "").trim().slice(0, 500) || null,
  }));
  return json({ incident: out.incident });
}

// the dispatcher answers everyone who complained about this incident, each in their own language
const FROM_DISPATCHER: Record<Lang, string> = { ru: "Диспетчер Об ҳаст", tg: "Диспетчери Об ҳаст", en: "Ob hast dispatcher" };

async function reply(body: Record<string, unknown>) {
  const id = Number(body.id), text = String(body.text ?? "").trim().slice(0, 1000);
  if (!Number.isInteger(id) || !text) return json({ error: "Напишите ответ" }, 400);
  const inc = await must<{ systems: { name: string } } | null>(db.from("incidents").select("systems(name)").eq("id", id).maybeSingle());
  if (!inc) return json({ error: "Нет такой заявки" }, 404);
  const place = inc.systems.name;
  const people = await must<{ chat_id: number; lang: Lang }[]>(db.rpc("incident_reporters", { p_incident: id }));
  let sent = 0;
  for (const p of people) {
    const r = await send(p.chat_id, `<b>${FROM_DISPATCHER[p.lang] ?? FROM_DISPATCHER.ru}, ${esc(place)}</b>\n${esc(text)}`);
    if (r.ok) sent++; else console.error("reply", r.description);
  }
  await log({ incident_id: id, step: "replied", note: text });
  return json({ sent, total: people.length });
}

const plural = (n: number, one: string, few: string, many: string) =>
  n % 10 === 1 && n % 100 !== 11 ? one : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 10 || n % 100 >= 20) ? few : many;

function duration(ms: number) {
  const min = Math.round(ms / 6e4), d = Math.floor(min / 1440), h = Math.floor(min % 1440 / 60), m = min % 60;
  return [d && `${d} ${plural(d, "день", "дня", "дней")}`, h && `${h} ${plural(h, "час", "часа", "часов")}`, m && `${m} мин`].filter(Boolean).join(" ");
}

const dayAgo = () => new Date(Date.now() - 864e5).toISOString();
const esc = (t: string) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

// one line per date, so a long window does not wrap in the middle of a time
function when(from?: string, to?: string) {
  if (!from || !to) return "";
  const day = (d: Date) => d.toLocaleDateString("ru-RU", { day: "numeric", month: "long", timeZone: "Asia/Dushanbe" });
  const a = new Date(from), b = new Date(to);
  const range = day(a) === day(b) ? `${day(a)}, ${hhmm(a)}–${hhmm(b)}` : `с ${day(a)}, ${hhmm(a)}\nдо ${day(b)}, ${hhmm(b)}`;
  return `${range}\n${duration(b.getTime() - a.getTime())}`;
}

// Every subscriber gets the notice with all its addresses; the ones whose zone is on the list
// get a second message as a reply to it, naming their own address.
const send = (chat_id: number, text: string, reply?: number) => fetch(`https://api.telegram.org/bot${TOKEN}/sendMessage`, {
  method: "POST",
  headers: { "content-type": "application/json" },
  body: JSON.stringify({ chat_id, text, parse_mode: "HTML", ...(reply && { reply_parameters: { message_id: reply, allow_sending_without_reply: true } }) }),
}).then((r) => r.json());

async function broadcast(general: string, affected: Set<number>, personal: (place: string) => string) {
  const { data, error } = await db.from("subscribers").select("chat_id, system_id, systems(name)");
  if (error) throw new Error(error.message);
  let reached = 0;
  const deliveries: { chat_id: number; message_id: number }[] = [];
  const failed: string[] = [];
  for (const { chat_id, system_id, systems } of data) {
    const first = await send(chat_id, general);
    if (!first.ok) { failed.push(first.description); continue; }
    if (!affected.has(system_id)) continue;
    const second = await send(chat_id, personal((systems as unknown as { name: string }).name), first.result.message_id);
    if (second.ok) { reached++; deliveries.push({ chat_id, message_id: second.result.message_id }); }
    else failed.push(second.description);
  }
  if (failed.length) console.error("broadcast", failed);
  return { reached, failed, total: data.length, deliveries };
}

// body: { title, body, touch?, starts_at?, ends_at?, districts?: string[], codes?: string[], label? }
// No districts and no codes means the whole city.
async function announce(body: Record<string, unknown>) {
  const title = String(body.title ?? "").trim(), text = String(body.body ?? "").trim();
  if (!title || !text) return json({ error: "Нужны заголовок и текст" }, 400);
  const districts = Array.isArray(body.districts) ? body.districts.map(String) : [];
  const codes = Array.isArray(body.codes) ? body.codes.map(String) : [];
  let query = db.from("systems").select("id, name, district").eq("kind", "city_zone");
  if (districts.length || codes.length) {
    const list = (xs: string[]) => xs.map((x) => `"${x.replace(/"/g, '')}"`).join(",");
    query = query.or([districts.length && `district.in.(${list(districts)})`, codes.length && `code.in.(${list(codes)})`].filter(Boolean).join(","));
  }
  const { data: places, error } = await query;
  if (error) throw new Error(error.message);
  if (!places.length) return json({ error: "Таких зон нет" }, 400);
  const label = typeof body.label === "string" && body.label.trim() ? body.label.trim().slice(0, 120) : "Весь Душанбе";
  const period = when(body.starts_at as string | undefined, body.ends_at as string | undefined);
  const ids = places.map((p) => p.id);
  const touch = typeof body.touch === "string" ? body.touch.slice(0, 60) : "";
  const byDistrict: Record<string, string[]> = {};
  for (const p of places) (byDistrict[p.district] ||= []).push(p.name);
  const addresses = districts.length || codes.length
    ? Object.entries(byDistrict).map(([d, names]) => `<b>${esc(d)}:</b> ${esc(names.sort((x, y) => x.localeCompare(y, "ru", { numeric: true })).join(", "))}`).join("\n")
    : "<b>Весь Душанбе</b>";
  const general = [`<b>${esc(title)}</b>`, period && `<b>Когда</b>\n${period}`, `<b>Адреса</b>\n${addresses}`, esc(text)].filter(Boolean).join("\n\n");
  const range = period.split("\n").slice(0, -1).join(" ");
  const { reached: sent, failed, total, deliveries } = await broadcast(general, new Set(ids), (place) =>
    `<b>Ваш адрес в этом списке: ${esc(place)}</b>\n${esc(touch ? touch[0].toUpperCase() + touch.slice(1) : "Это касается вас")}${range ? ", " + range : ""}.`);
  const { error: saveError } = await db.from("announcements").insert({
    title, body: text, starts_at: body.starts_at || null, ends_at: body.ends_at || null, system_ids: ids, target_label: label, sent, deliveries,
  });
  if (saveError) throw new Error(saveError.message);
  return json({ notified: sent, total, failed, label, zones: ids.length });
}

const FINISHED: Record<string, (at: string) => string> = {
  "Плановое отключение": (at) => `<b>Работы закончены, вода пошла в ${at}.</b>\nЕсли у вас её всё ещё нет, нажмите «Воды нет».`,
  "Кипятите воду": (at) => `<b>Проба в норме с ${at}, воду снова можно пить.</b>`,
  "Слабый напор ожидается": (at) => `<b>Напор вернулся в норму в ${at}.</b>\nЕсли на вашем этаже всё ещё слабо, нажмите «Слабый напор».`,
  "Вода по новому графику": (at) => `<b>С ${at} вода снова по обычному графику.</b>`,
};

// "work finished" goes only to the people who got the personal warning, as a reply to it
async function close(id: number) {
  const at = new Date();
  const { data: notice, error } = await db.from("announcements").update({ closed_at: at.toISOString() })
    .eq("id", id).is("closed_at", null).select("title, deliveries").maybeSingle();
  if (error) throw new Error(error.message);
  if (!notice) return json({ error: "Объявление уже закрыто, обновите список" }, 409);
  const text = (FINISHED[notice.title] ?? ((t: string) => `<b>${esc(notice.title)}: закончено в ${t}.</b>`))(hhmm(at));
  let sent = 0;
  for (const { chat_id, message_id } of notice.deliveries as { chat_id: number; message_id: number }[]) {
    if ((await send(chat_id, text, message_id)).ok) sent++;
  }
  return json({ id, notified: sent });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: CORS });
  try {
    const url = new URL(req.url);
    if (req.method === "GET" && url.searchParams.has("announcements")) {
      const { data, error } = await db.from("announcements")
        .select("id, title, body, starts_at, ends_at, target_label, sent, created_at, closed_at, system_ids")
        // running ones, and the closed or finished ones for a day after
        .or(`and(closed_at.is.null,ends_at.gt.${dayAgo()}),and(closed_at.is.null,ends_at.is.null,created_at.gt.${dayAgo()}),closed_at.gt.${dayAgo()}`)
        .order("created_at", { ascending: false });
      if (error) throw new Error(error.message);
      const { data: places, error: e2 } = await db.from("systems").select("id, code").in("id", [...new Set(data.flatMap((a) => a.system_ids))]);
      if (e2) throw new Error(e2.message);
      const code = Object.fromEntries(places.map((p) => [p.id, p.code]));
      return json(data.map(({ system_ids, ...a }) => ({ ...a, codes: system_ids.map((id: number) => code[id]) })));
    }
    // the database's scheduler runs the answer clock every few minutes with its own secret
    if (req.method === "POST" && url.searchParams.has("tick")) {
      if (!CRON_SECRET || req.headers.get("x-cron-secret") !== CRON_SECRET) return json({ error: "forbidden" }, 403);
      return json(await tick());
    }
    if (req.method === "GET" && url.searchParams.has("zones")) {
      const { data, error } = await db.from("systems").select("code, district").eq("kind", "city_zone").order("code");
      if (error) throw new Error(error.message);
      return json(data);
    }
    // the work layer of the city map: whether the water service shows it to residents, and each crew's number, size
    // and whether its lead is in the bot; no names, no invite links
    if (req.method === "GET" && url.searchParams.has("board")) {
      const [crews, shown] = await Promise.all([
        must<{ id: string; crew_members: { role: string }[] }[]>(db.from("crews").select("id, crew_members(role)").order("id")),
        must<{ value: boolean } | null>(db.from("settings").select("value").eq("key", "public_work").maybeSingle()),
      ]);
      return json({ public: shown?.value === true, crews: crews.map((c) => ({ id: c.id, people: c.crew_members.length, ready: c.crew_members.some((m) => m.role === "lead") })) });
    }
    const given = req.headers.get("x-operator-pin");
    const ip = (req.headers.get("x-forwarded-for") ?? "").split(",")[0].trim() || "unknown";
    if (given !== null && await lockedOut(ip)) return json({ error: `Слишком много неверных PIN, подождите ${LOCK_MIN} минут` }, 429);
    const operator = given === PIN;
    // only a request that needs the PIN counts a wrong one, so the dispatcher's polling cannot lock itself out
    const deny = async () => { await must(db.from("pin_failures").insert({ ip })); return json({ error: "Неверный PIN" }, 401); };
    if (req.method === "GET" && url.searchParams.has("meters")) {
      return json(await must(db.from("meters").select("id, name, zones, lat, lng, normal_bar, bar, read_at").order("id")));
    }
    if (req.method === "GET" && url.searchParams.has("inspections")) return await inspections();
    if (req.method === "GET" && url.searchParams.has("crews")) {
      if (!operator) return await deny();
      const crews = await must<{ id: string; name: string; invite_code: string; crew_members: { chat_id: number; name: string; role: string }[] }[]>(
        db.from("crews").select("id, name, invite_code, crew_members(chat_id, name, role)").order("id"));
      const busy = await must<{ crew_id: string; state: string; crew_sent_at: string; systems: { name: string } }[]>(db.from("incidents")
        .select("crew_id, state, crew_sent_at, systems(name)").in("state", ["crew_sent", "on_site", "review"]).not("crew_id", "is", null).order("crew_sent_at"));
      return json(crews.map((c) => ({
        id: c.id, name: c.name, lead: c.crew_members.find((m) => m.role === "lead")?.name ?? null,
        workers: c.crew_members.filter((m) => m.role !== "lead").map((m) => ({ id: m.chat_id, name: m.name })),
        link: crewLink(c.invite_code),
        jobs: busy.filter((j) => j.crew_id === c.id).map((j) => ({ state: j.state, since: j.crew_sent_at, place: j.systems.name })),
      })));
    }
    if (req.method === "GET") {
      const rows = await must<Record<string, any>[]>(db.from("live_incidents").select("*").order("opened_at", { ascending: false }));
      // the map is public: it gets photos and the work timeline, the dispatcher also gets notes and voice messages
      return json(rows.map(({ system_id: _, subscribers, work, evidence, ...r }) => ({
        ...r, subscribers,
        next_update: r.state === "fixed" ? null : nextUpdate({ ...r, work } as Open).toISOString(),
        // residents' photos, spots and comments are public; phone-call notes and voice stay with the dispatcher
        evidence: onePerPerson((evidence as Record<string, any>[]).filter((e) => operator || e.source === "resident")).map((e) => ({
          source: e.source, at: e.at, lat: e.lat, lng: e.lng, note: e.note, photo: e.photo && publicUrl(e.photo), sent: e.sent,
          ...(operator && { id: e.id, voice: e.voice && publicUrl(e.voice) }),
        })),
        work: (work as Record<string, string | null>[]).map((w) => ({
          step: w.step, crew: w.crew, at: w.at, photo: photoUrl(w.photo),
          ...(operator && { note: w.note, voice: w.voice && publicUrl(w.voice) }),
        })),
      })));
    }
    if (!operator) return await deny();
    const body = await req.json().catch(() => null);
    // the bot's photo and description, set again whenever the brand changes
    if (body?.action === "bot_profile") return json(await setProfile());
    if (body?.action === "public_work" && typeof body.on === "boolean") {
      await must(db.from("settings").upsert({ key: "public_work", value: body.on, updated_at: new Date().toISOString() }));
      return json({ public: body.on });
    }
    if (body?.action === "announce") return await announce(body);
    if (body?.action === "close" && Number.isInteger(body.id)) return await close(body.id);
    if (body?.action === "reading") return await reading(body);
    if (body?.action === "crew_new") return await newCrew();
    if (body?.action === "crew_lead" && Number.isInteger(body.member)) return await makeLead(String(body.crew ?? ""), body.member);
    if (body?.action === "shut" && Number.isInteger(body.id)) return await shut(body.id);
    if (body?.action === "junk" && Number.isInteger(body.report)) return await junk(body.report);
    if (body?.action === "inspect") return await saveInspection(body);
    if (body?.action === "people") return await people();
    if (body?.action === "inspect_ask" && Number.isInteger(body.id)) return await askInspector(body.id);
    if (body?.action === "inspect_job" && Number.isInteger(body.id)) return await jobForCrew(body.id, typeof body.crew === "string" ? body.crew : "");
    if (body?.action === "inspect_order") return await orderInspection(String(body.object ?? ""), String(body.crew ?? ""));
    if (body?.action === "call") return await call(body);
    if (body?.action === "reply") return await reply(body);
    const id = Number(body?.id), action = body?.action as Action;
    if (!Number.isInteger(id) || !(action in NEXT)) return json({ error: "Нужны id и action: crew, fixed, accept или return" }, 400);
    return await act(id, action, body);
  } catch (e) {
    console.error("ops", e);
    return json({ error: "Сервер не ответил, попробуйте ещё раз" }, 500);
  }
});
