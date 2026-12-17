// Field inspection in the bot (case 3). The lead sends a point and picks one of the objects next to it, or adds
// an object the register does not have yet; then one question at a time: state, photo, what is wrong (only for
// a fault) and the point if nothing gave one. A record left halfway stays a draft that lists what is missing.
import { db, keepFile, Lang, must, tg } from "./work.ts";
import type { Member } from "./crew.ts";

type L = "ru" | "tg";
export type State = "ok" | "service" | "repair";
const STATES: State[] = ["ok", "service", "repair"];
type Step = "state" | "photo" | "note" | "point";
type Row = {
  id: number; object_code: string; kind: string; address: string; state: State | null;
  note: string | null; photo: string | null; lat: number | null; object_lat: number | null; missing: string[];
};
type At = { lat: number; lng: number } | null;
// what a new object can be; the register keeps the Russian name, the dispatcher reads it
export const KINDS = ["Задвижка", "Водопроводный колодец", "Канализационный колодец", "Пожарный гидрант", "Дождеприёмник", "Водоразборная колонка", "Участок трубы"];
// objects this close to the lead's point are offered first
const NEAR_M = 500;
const NEAR_MAX = 6;

const T = {
  ru: {
    inspect: "Осмотр объекта", cancel: "Отменить", noPoint: "Без точки", point: "Отправить точку", fromList: "Выбрать из списка",
    where: "Отправьте точку, где стоите, и я покажу объекты рядом. Если объекта нет в списке, добавите новый.\n\nС компьютера точку не отправить: нажмите «Выбрать из списка».",
    near: (n: number) => n ? "Объекты рядом с вами. Какой осматриваете?" : "В справочнике рядом с вами объектов нет. Добавьте новый или откройте весь список.",
    all: "Все объекты справочника. Какой осматриваете?",
    add: "Нет в списке: новый объект", fullList: "Весь список",
    kind: "Что это за объект?",
    addr: "Напишите адрес или ориентир, например: ул. Айни, у дома 50.",
    added: (o: string) => `Добавили в справочник: ${o}. Диспетчер увидит его на карте.`,
    state: { ok: "Исправен", service: "Нужно обслуживание", repair: "Нужен ремонт" } as Record<State, string>,
    ask: {
      state: "Какое состояние?",
      photo: "Сфотографируйте объект и отправьте фото.",
      note: "Что не так? Одной фразой.",
      point: "Отправьте точку, где стоит объект. С компьютера нельзя: тогда «Без точки».",
    } as Record<Step, string>,
    saved: (o: string, s: string) => `Сохранено: ${o}, ${s}. Диспетчер видит осмотр на карте.`,
    draft: (o: string, missing: string[]) => `Сохранено черновиком: ${o}. Нет: ${missing.join(", ")}.`,
    asked: (o: string, missing: string[]) => `Диспетчер просит дополнить осмотр ${o}. Нет: ${missing.join(", ")}.`,
    fill: "Дополнить", cancelled: "Осмотр отменён.", gone: "Этого осмотра уже нет.",
    fixNow: "Чиню сейчас",
    fixAsk: "\n\nМожете починить сами прямо сейчас? Нажмите «Чиню сейчас». Если нужна техника или другая бригада, ничего не нажимайте: диспетчер отправит.",
  },
  tg: {
    inspect: "Муоинаи иншоот", cancel: "Бекор кардан", noPoint: "Бе нуқта", point: "Фиристодани нуқта", fromList: "Аз рӯйхат интихоб кардан",
    where: "Нуқтаи ҷойи худро фиристед, иншоотҳои наздикро нишон медиҳам. Агар иншоот дар рӯйхат набошад, навашро илова мекунед.\n\nАз компютер нуқта фиристода намешавад: «Аз рӯйхат интихоб кардан»-ро пахш кунед.",
    near: (n: number) => n ? "Иншоотҳои наздики шумо. Кадомашро муоина мекунед?" : "Дар наздикии шумо дар маълумотнома иншоот нест. Иншооти нав илова кунед ё ҳамаи рӯйхатро кушоед.",
    all: "Ҳамаи иншоотҳои маълумотнома. Кадомашро муоина мекунед?",
    add: "Дар рӯйхат нест: иншооти нав", fullList: "Ҳамаи рӯйхат",
    kind: "Ин чӣ гуна иншоот аст?",
    addr: "Суроға ё нишонаро нависед, масалан: кӯчаи Айнӣ, назди хонаи 50.",
    added: (o: string) => `Ба маълумотнома илова шуд: ${o}. Диспетчер онро дар харита мебинад.`,
    state: { ok: "Солим", service: "Хизматрасонӣ лозим", repair: "Таъмир лозим" } as Record<State, string>,
    ask: {
      state: "Ҳолаташ чӣ гуна аст?",
      photo: "Иншоотро сурат гиред ва аксро фиристед.",
      note: "Чӣ хато аст? Бо як ҷумла.",
      point: "Нуқтаи ҷойи иншоотро фиристед. Аз компютер намешавад: он гоҳ «Бе нуқта».",
    } as Record<Step, string>,
    saved: (o: string, s: string) => `Захира шуд: ${o}, ${s}. Диспетчер муоинаро дар харита мебинад.`,
    draft: (o: string, missing: string[]) => `Ҳамчун сиёҳнавис захира шуд: ${o}. Нест: ${missing.join(", ")}.`,
    asked: (o: string, missing: string[]) => `Диспетчер хоҳиш мекунад, ки муоинаи ${o}-ро пур кунед. Нест: ${missing.join(", ")}.`,
    fill: "Пур кардан", cancelled: "Муоина бекор шуд.", gone: "Ин муоина дигар нест.",
    fixNow: "Ҳозир таъмир мекунам",
    fixAsk: "\n\nҲозир худатон таъмир карда метавонед? «Ҳозир таъмир мекунам»-ро пахш кунед. Агар техника ё бригадаи дигар лозим бошад, ҳеҷ чиз пахш накунед: диспетчер мефиристад.",
  },
};

const pick = (lang: Lang): L => (lang === "tg" ? "tg" : "ru");
const is = (text: string, key: "cancel" | "noPoint") => text === T.ru[key] || text === T.tg[key];
export const isInspectButton = (text: string) => text === T.ru.inspect || text === T.tg.inspect;
const say = (chat: number, text: string, markup?: unknown) => tg("sendMessage", { chat_id: chat, text, reply_markup: markup });
const ROW = "id, object_code, kind, address, state, note, photo, lat, object_lat, missing";
const record = (id: number) => must<Row | null>(db.from("inspection_list").select(ROW).eq("id", id).maybeSingle());
const title = (r: Pick<Row, "object_code" | "kind">) => `${r.object_code} ${r.kind}`;
const setAwaiting = (m: Member, awaiting: string | null) => must(db.from("crew_members").update({ awaiting }).eq("chat_id", m.chat_id));
const update = (id: number, change: Record<string, unknown>) =>
  must(db.from("inspections").update({ ...change, updated_at: new Date().toISOString() }).eq("id", id));
const metres = (a: { lat: number; lng: number }, b: { lat: number; lng: number }) => Math.round(Math.hypot((a.lng - b.lng) * 87000, (a.lat - b.lat) * 111000));
// the point the lead sent travels in the waiting state: "insp-pick:<lat>:<lng>", "insp-kind:<lat>:<lng>", "insp-addr:<lat>:<lng>:<kind>"
const atOf = (awaiting: string | null): At => {
  const [, lat, lng] = (awaiting ?? "").split(":").map(Number);
  return Number.isFinite(lat) && Number.isFinite(lng) && lat !== 0 ? { lat, lng } : null;
};
const atText = (at: At) => (at ? `${at.lat}:${at.lng}` : "");

// the next question for a record: the photo is always asked, what is wrong only for a fault, and the point
// only when neither the lead nor the register gave the object one
const nextStep = (r: Row): Step | null =>
  !r.state ? "state" : !r.photo ? "photo" : r.state !== "ok" && !r.note ? "note" : r.lat == null && r.object_lat == null ? "point" : null;

// "insp:<id>:<step>:<n|o>": n marks a record started now, so "Cancel" deletes it; o is a draft reopened to fill in
async function ask(m: Member, lang: Lang, r: Row, fresh: boolean, done: () => Promise<unknown>) {
  const t = T[pick(lang)], step = nextStep(r);
  if (!step) return finish(m, lang, r, done);
  const prev = m.awaiting ?? "";
  await setAwaiting(m, `insp:${r.id}:${step}:${fresh ? "n" : "o"}`);
  if (step === "state") {
    // the object first, with a keyboard that only cancels, then the state as buttons under the question
    if (!prev.startsWith(`insp:${r.id}:`)) await say(m.chat_id, `${title(r)}\n${r.address}`, { keyboard: [[t.cancel]], resize_keyboard: true });
    return say(m.chat_id, t.ask.state,
      { inline_keyboard: [...STATES.map((s) => [{ text: t.state[s], callback_data: `q:${r.id}:${s}` }]), [{ text: t.cancel, callback_data: `x:${r.id}` }]] });
  }
  const keyboard = step === "point" ? [[{ text: t.point, request_location: true }], [t.noPoint], [t.cancel]] : [[t.cancel]];
  return say(m.chat_id, t.ask[step], { keyboard, resize_keyboard: true });
}

async function finish(m: Member, lang: Lang, r: Row, done: () => Promise<unknown>) {
  const t = T[pick(lang)];
  await setAwaiting(m, null);
  const text = r.missing.length ? t.draft(title(r), r.missing) : t.saved(title(r), t.state[r.state!].toLowerCase());
  // a lead who found a fault can repair it on the spot instead of waiting for the dispatcher to send a crew
  const fault = r.state === "service" || r.state === "repair";
  if (fault && m.role === "lead") await say(m.chat_id, text + t.fixAsk, { inline_keyboard: [[{ text: t.fixNow, callback_data: `u:${r.id}` }]] });
  else await say(m.chat_id, text);
  return done();
}

// a record started now is deleted; a reopened draft stays as it was
async function cancel(m: Member, lang: Lang, r: Row, fresh: boolean, done: () => Promise<unknown>) {
  const t = T[pick(lang)];
  if (fresh) await must(db.from("inspections").delete().eq("id", r.id));
  await setAwaiting(m, null);
  await say(m.chat_id, fresh ? t.cancelled : t.draft(title(r), r.missing));
  return done();
}

async function quit(m: Member, lang: Lang, done: () => Promise<unknown>) {
  await setAwaiting(m, null);
  await say(m.chat_id, T[pick(lang)].cancelled);
  return done();
}

// the "Inspect an object" button: a point first, so the lead does not scroll through the whole register
export async function listObjects(m: Member, lang: Lang) {
  const t = T[pick(lang)];
  await setAwaiting(m, "insp-at");
  return say(m.chat_id, t.where, { keyboard: [[{ text: t.point, request_location: true }], [t.fromList], [t.cancel]], resize_keyboard: true });
}

async function showObjects(m: Member, lang: Lang, at: At) {
  const t = T[pick(lang)];
  await setAwaiting(m, `insp-pick:${atText(at)}`);
  const objects = await must<{ code: string; kind: string; address: string; lat: number | null; lng: number | null }[]>(
    db.from("objects").select("code, kind, address, lat, lng").order("code"));
  const shown = at
    ? objects.filter((o) => o.lat != null && o.lng != null).map((o) => ({ o, m: metres(at, o as { lat: number; lng: number }) }))
      .filter((x) => x.m <= NEAR_M).sort((a, b) => a.m - b.m).slice(0, NEAR_MAX)
    : objects.map((o) => ({ o, m: null as number | null }));
  const rows = shown.map(({ o, m: d }) => [{ text: `${o.code} ${o.kind} · ${d != null ? `${d} м` : o.address}`.slice(0, 60), callback_data: `o:${o.code}` }]);
  rows.push([{ text: t.add, callback_data: "b:" }]);
  if (at) rows.push([{ text: t.fullList, callback_data: "p:" }]);
  return say(m.chat_id, at ? t.near(shown.length) : t.all, { inline_keyboard: rows });
}

async function begin(m: Member, lang: Lang, code: string, at: At, done: () => Promise<unknown>) {
  const today = new Date(Date.now() + 5 * 36e5).toISOString().slice(0, 10);
  const made = await must<{ id: number }>(db.from("inspections").insert({
    object_code: code, inspected_on: today, inspector: m.name, inspector_chat: m.chat_id, source: "bot", lat: at?.lat ?? null, lng: at?.lng ?? null,
  }).select("id").single());
  return ask(m, lang, (await record(made.id))!, true, done);
}

// an object the register does not have: the next free number, its kind and the address the lead wrote
export async function addObject(kind: string, address: string, lat: number | null, lng: number | null) {
  const codes = await must<{ code: string }[]>(db.from("objects").select("code"));
  const code = String(Math.max(0, ...codes.map((c) => Number(c.code)).filter(Number.isFinite)) + 1).padStart(3, "0");
  await must(db.from("objects").insert({ code, kind, address, lat, lng }));
  return code;
}

// o: inspect an object, p: the whole register, b: an object not in it, v: its kind,
// f: reopen a draft the dispatcher asked about, q: the state of an inspection, x: cancel
export async function onInspectCallback(m: Member, lang: Lang, type: string, value: string, done: () => Promise<unknown>) {
  const t = T[pick(lang)], at = m.awaiting?.startsWith("insp-") ? atOf(m.awaiting) : null;
  if (type === "o") return begin(m, lang, value, at, done);
  if (type === "p") return showObjects(m, lang, null);
  if (type === "b") {
    await setAwaiting(m, `insp-kind:${atText(at)}`);
    return say(m.chat_id, t.kind, { inline_keyboard: KINDS.map((k, i) => [{ text: k, callback_data: `v:${i}` }]) });
  }
  if (type === "v" && KINDS[Number(value)] && m.awaiting?.startsWith("insp-kind")) {
    await setAwaiting(m, `insp-addr:${at ? atText(at) : ":"}:${value}`);
    return say(m.chat_id, t.addr, { keyboard: [[t.cancel]], resize_keyboard: true });
  }
  const [idText, state] = value.split(":");
  const r = await record(Number(idText));
  if (!r) return say(m.chat_id, t.gone);
  if (type === "f") return ask(m, lang, r, false, done);
  if (type === "x") return cancel(m, lang, r, m.awaiting?.endsWith(":n") ?? false, done);
  if (type === "q" && (STATES as string[]).includes(state)) {
    await update(r.id, { state });
    return ask(m, lang, (await record(r.id))!, m.awaiting?.endsWith(":n") ?? false, done);
  }
}

// before the record exists: the point, the list, the kind and the address of a new object
async function onChoosing(m: Member, lang: Lang, awaiting: string, msg: Record<string, any>, done: () => Promise<unknown>) {
  const t = T[pick(lang)], text: string = (msg.text ?? "").trim(), head = awaiting.split(":")[0];
  if (is(text, "cancel")) return quit(m, lang, done);
  if (msg.location) return showObjects(m, lang, { lat: msg.location.latitude, lng: msg.location.longitude });
  if (text === T.ru.fromList || text === T.tg.fromList) return showObjects(m, lang, null);
  if (head === "insp-addr" && text) {
    const at = atOf(awaiting), kind = KINDS[Number(awaiting.split(":")[3])];
    const code = await addObject(kind, text.slice(0, 200), at?.lat ?? null, at?.lng ?? null);
    await say(m.chat_id, t.added(`${code} ${kind}`));
    return begin(m, lang, code, at, done);
  }
  if (head === "insp-addr") return say(m.chat_id, t.addr, { keyboard: [[t.cancel]], resize_keyboard: true });
  return listObjects(m, lang);
}

export async function onInspectMessage(m: Member, lang: Lang, awaiting: string, msg: Record<string, any>, done: () => Promise<unknown>) {
  if (!awaiting.startsWith("insp:")) return onChoosing(m, lang, awaiting, msg, done);
  const t = T[pick(lang)], text: string = msg.text ?? "";
  const [, idText, step, mode] = awaiting.split(":");
  const id = Number(idText), fresh = mode === "n";
  const r = await record(id);
  if (!r) { await setAwaiting(m, null); await say(m.chat_id, t.gone); return done(); }
  if (is(text, "cancel")) return cancel(m, lang, r, fresh, done);
  const photoId: string | undefined = msg.photo?.at(-1)?.file_id;
  if (step === "photo" && photoId) {
    const caption = String(msg.caption ?? "").trim();
    await update(id, { photo: await keepFile(photoId, "inspections", "jpg", "image/jpeg"), ...(caption && !r.note && { note: caption.slice(0, 2000) }) });
  } else if (step === "note" && text.trim()) {
    await update(id, { note: text.trim().slice(0, 2000) });
  } else if (step === "point" && msg.location) {
    await update(id, { lat: msg.location.latitude, lng: msg.location.longitude });
  } else if (step === "point" && is(text, "noPoint")) {
    return finish(m, lang, r, done);
  }
  // a wrong kind of answer gets the same question again
  return ask(m, lang, (await record(id))!, fresh, done);
}

// a fault found on inspection becomes a job in the city zone nearest to the object
type Filed = { error: string } | { incident: number; lat: number; lng: number; photo: string | null };
export async function jobFromInspection(id: number, source: "operator" | "crew"): Promise<Filed> {
  const r = await must<Record<string, any> | null>(db.from("inspection_list").select("*").eq("id", id).maybeSingle());
  if (!r) return { error: "Такого осмотра нет" };
  if (r.incident_id) return { error: "Заявка по этому осмотру уже есть" };
  const lat: number = r.lat ?? r.object_lat, lng: number = r.lng ?? r.object_lng;
  const zones = await must<{ id: number; lat: number; lng: number }[]>(db.from("systems").select("id, lat, lng").eq("kind", "city_zone"));
  const zone = zones.reduce((a, b) => (Math.hypot(a.lat - lat, a.lng - lng) < Math.hypot(b.lat - lat, b.lng - lng) ? a : b));
  const STATE_RU: Record<string, string> = { service: "требует обслуживания", repair: "требует ремонта" };
  const filed = await must<{ incident: number }>(db.rpc("file_report", {
    p_system: zone.id, p_kind: "other", p_reporter: `inspection:${id}`, p_lat: lat, p_lng: lng, p_photo: null, p_source: source,
    p_note: `Осмотр объекта ${r.object_code} (${r.kind}, ${r.address}): ${STATE_RU[r.state] ?? "состояние не указано"}. ${r.note ?? ""}`.trim(),
  }));
  await must(db.from("inspections").update({ incident_id: filed.incident }).eq("id", id));
  return { incident: filed.incident, lat, lng, photo: r.photo as string | null };
}

// the dispatcher's request to fill a draft, with a button that reopens it in the bot
export async function askToFill(chat: number, lang: Lang, r: Pick<Row, "id" | "object_code" | "kind" | "missing">) {
  const t = T[pick(lang)];
  return say(chat, t.asked(title(r), r.missing), { inline_keyboard: [[{ text: t.fill, callback_data: `f:${r.id}` }]] });
}

export const INSPECT = T;
