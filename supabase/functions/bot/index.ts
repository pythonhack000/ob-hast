// Telegram webhook for residents: pick a language and a place once, then report water problems with one tap.
import { isAny, kindOf, Lang, LANG_NAMES, LANGS, PICK_LANG, PICK_LANGS, T } from "./texts.ts";
import { db, hhmm, keepFile, log, must, tg } from "../_shared/work.ts";
import { join, leave, memberOf, onCrewCallback, onCrewMessage, repairNow, showJob, tellCrew } from "../_shared/crew.ts";
import { onInspectCallback } from "../_shared/inspect.ts";
import { cover } from "../_shared/profile.ts";

const WEBHOOK_SECRET = Deno.env.get("TELEGRAM_WEBHOOK_SECRET")!;

const DISTRICTS = ["Сино", "Фирдавси", "Шохмансур", "Исмоили Сомони"];
const VILLAGES = "Кулоб";
const NEAREST_KM = 3;

type Place = { id: number; name: string; district: string; kind: string; lat: number; lng: number };
type Draft = { kind?: PhotoKind; photo?: string; lat?: number; lng?: number };
type Sub = { system_id: number | null; awaiting: string | null; lang: Lang; draft: Draft | null };
type PhotoKind = "leak" | "dirty_water" | "other";
const PHOTO_KINDS: PhotoKind[] = ["leak", "dirty_water", "other"];

const say = (chat: number, text: string, markup?: unknown) =>
  tg("sendMessage", { chat_id: chat, text, reply_markup: markup });

const issueKeyboard = (lang: Lang) => {
  const t = T[lang], i = t.issues;
  return { keyboard: [[i.no_water, i.low_pressure], [i.dirty_water, i.leak], [t.photo], [i.water_back, t.changePlace]], resize_keyboard: true };
};

async function sha256(text: string) {
  const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(bytes)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

const getSub = (chat: number) =>
  must<Sub | null>(db.from("subscribers").select("system_id, awaiting, lang, draft").eq("chat_id", chat).maybeSingle());

// someone new meets the bot with its cover; asking the language again later needs no picture
function askLang(chat: number, first: boolean) {
  const markup = { inline_keyboard: [PICK_LANGS.map((l) => ({ text: LANG_NAMES[l], callback_data: `l:${l}` }))] };
  return first ? tg("sendPhoto", { chat_id: chat, photo: cover("hello"), caption: PICK_LANG, reply_markup: markup }) : say(chat, PICK_LANG, markup);
}

function askPlace(chat: number, lang: Lang) {
  const t = T[lang];
  return say(chat, t.hello, {
    keyboard: [[{ text: t.findMe, request_location: true }], [t.pickManually], [t.language]],
    resize_keyboard: true,
    one_time_keyboard: true,
  });
}

function pickDistrict(chat: number, lang: Lang) {
  return say(chat, T[lang].yourDistrict, {
    inline_keyboard: [
      ...DISTRICTS.map((d) => [{ text: d, callback_data: `d:${d}` }]),
      [{ text: T[lang].village, callback_data: `d:${VILLAGES}` }],
    ],
  });
}

async function listZones(chat: number, district: string, lang: Lang) {
  const places = await must<Place[]>(db.from("systems").select("id,name").eq("district", district).order("name"));
  const rows: { text: string; callback_data: string }[][] = [];
  places.forEach((p, i) => {
    if (i % 3 === 0) rows.push([]);
    rows[rows.length - 1].push({ text: p.name, callback_data: `s:${p.id}` });
  });
  await say(chat, district === VILLAGES ? T[lang].yourVillage : T[lang].zones(district), { inline_keyboard: rows });
}

async function setPlace(chat: number, place: Place, lang: Lang) {
  await must(db.from("subscribers").upsert({ chat_id: chat, system_id: place.id, awaiting: null, lang }));
  const t = T[lang];
  const where = place.kind === "village_system" ? `${t.villagePrefix} ${place.name}` : `${place.name}, ${place.district}`;
  await say(chat, t.address(where, t.changePlace), issueKeyboard(lang));
}

async function nearest(lat: number, lng: number) {
  const places = await must<Place[]>(db.from("systems").select("id,name,district,kind,lat,lng"));
  const km = (p: Place) => Math.hypot((p.lng - lng) * 87, (p.lat - lat) * 111);
  const best = places.reduce((a, b) => (km(a) < km(b) ? a : b));
  return km(best) <= NEAREST_KM ? best : null;
}

type Extra = { system?: number; lat?: number; lng?: number; photo?: string; voice?: string; note?: string };

async function report(chat: number, sub: Sub, kind: keyof typeof T.ru.replies, extra: Extra = {}) {
  const systemId = extra.system ?? sub.system_id;
  if (!systemId) return askPlace(chat, sub.lang);
  const t = T[sub.lang];
  const place = await must<Place>(db.from("systems").select("id,name,district,kind,lat,lng").eq("id", systemId).single());
  // files first: if Telegram does not hand them over, nothing is filed and the resident can send again
  const photo = extra.photo ? await keepFile(extra.photo, "reports", "jpg", "image/jpeg") : null;
  const voice = extra.voice ? await keepFile(extra.voice, "reports", "ogg", "audio/ogg") : null;
  const result = await must<{ incident: number; report: number; neighbours: number; state: string; crew_sent_at: string | null }>(db.rpc("file_report", {
    p_system: place.id, p_kind: kind, p_reporter: await sha256(String(chat)),
    p_lat: extra.lat ?? null, p_lng: extra.lng ?? null, p_photo: extra.photo ?? null, p_note: extra.note ?? null,
  }));
  if (photo || voice) await must(db.from("reports").update({ photo, voice }).eq("id", result.report));
  await must(db.from("subscribers").update({ awaiting: null, draft: null }).eq("chat_id", chat));
  let text = t.replies[kind](result.neighbours, place.name);
  if (extra.photo) text += "\n\n" + t.sentWithPhoto;
  if (kind !== "water_back") {
    if (["crew_sent", "on_site", "review"].includes(result.state) && result.crew_sent_at) text += "\n\n" + t.crewLeft(hhmm(result.crew_sent_at));
    text += "\n\n" + t.willWrite;
  }
  await say(chat, text, issueKeyboard(sub.lang));
}

// A photo report: photo, then the spot, then what it is (unless the button already said), then a comment.
const setDraft = (chat: number, awaiting: string | null, draft: Draft | null) =>
  must(db.from("subscribers").update({ awaiting, draft }).eq("chat_id", chat));
const cancelKeyboard = (lang: Lang) => ({ keyboard: [[T[lang].cancel]], resize_keyboard: true });

async function startPhoto(chat: number, lang: Lang, kind?: PhotoKind) {
  await setDraft(chat, "photo", kind ? { kind } : {});
  return say(chat, T[lang].photoAsk, cancelKeyboard(lang));
}

function askComment(chat: number, lang: Lang) {
  return say(chat, T[lang].commentAsk, { keyboard: [[T[lang].noComment], [T[lang].cancel]], resize_keyboard: true });
}

async function photoStep(chat: number, sub: Sub, msg: Record<string, any>) {
  const t = T[sub.lang], draft = sub.draft ?? {}, text: string = msg.text ?? "";
  if (isAny(text, "cancel")) {
    await setDraft(chat, null, null);
    return sub.system_id ? say(chat, t.fallback, issueKeyboard(sub.lang)) : askPlace(chat, sub.lang);
  }
  if (sub.awaiting === "photo") {
    const photo = msg.photo?.at(-1)?.file_id;
    if (!photo) return say(chat, t.noPhotoYet, cancelKeyboard(sub.lang));
    await setDraft(chat, "point", { ...draft, photo });
    return say(chat, t.pointAsk, { keyboard: [[{ text: t.sendPoint, request_location: true }], [t.atHome], [t.cancel]], resize_keyboard: true });
  }
  if (sub.awaiting === "point") {
    if (!msg.location && !isAny(text, "atHome")) return say(chat, t.noPointYet);
    const spot = msg.location ? { lat: msg.location.latitude, lng: msg.location.longitude } : {};
    await setDraft(chat, draft.kind ? "comment" : "what", { ...draft, ...spot });
    if (draft.kind) return askComment(chat, sub.lang);
    return say(chat, t.whatAsk, { inline_keyboard: [PHOTO_KINDS.map((k) => ({ text: t.what[k], callback_data: `k:${k}` }))] });
  }
  if (sub.awaiting === "what") return say(chat, t.whatAsk);
  // the comment: text, a voice message, or none
  const note = isAny(text, "noComment") ? undefined : text.trim().slice(0, 1000) || undefined;
  if (!note && !msg.voice && !isAny(text, "noComment")) return askComment(chat, sub.lang);
  const place = draft.lat !== undefined ? await nearest(draft.lat, draft.lng!) : null;
  if (!place && !sub.system_id) { await setDraft(chat, null, null); return say(chat, t.outside).then(() => askPlace(chat, sub.lang)); }
  return report(chat, sub, draft.kind ?? "other", { system: place?.id, lat: draft.lat, lng: draft.lng, photo: draft.photo, voice: msg.voice?.file_id, note });
}

async function onMessage(msg: Record<string, any>) {
  const chat: number = msg.chat.id;
  const text: string = msg.text ?? "";
  const sub = await getSub(chat);
  const link = text.match(/^\/start crew_(\w+)$/);
  if (link) return join(chat, link[1], msg.from, sub?.lang ?? "ru");
  const member = await memberOf(chat);
  if (member && text === "/leave") return leave(member, sub?.lang ?? "ru");
  if (member) return onCrewMessage(member, sub?.lang ?? "ru", msg);
  if (!sub || text === "/start" && !sub.system_id || text === "/lang" || isAny(text, "language")) return askLang(chat, !sub || text === "/start");
  const lang = sub.lang;

  if (["photo", "point", "what", "comment"].includes(sub.awaiting ?? "")) return photoStep(chat, sub, msg);
  if (msg.location) {
    const place = await nearest(msg.location.latitude, msg.location.longitude);
    return place ? setPlace(chat, place, lang) : say(chat, T[lang].outside).then(() => pickDistrict(chat, lang));
  }
  if (isAny(text, "pickManually")) return pickDistrict(chat, lang);
  if (text === "/start" || isAny(text, "changePlace") || !sub.system_id) return askPlace(chat, lang);
  const kind = kindOf(text);
  if (isAny(text, "photo")) return startPhoto(chat, lang);
  if (kind === "leak") return startPhoto(chat, lang, "leak");
  if (kind) return report(chat, sub, kind);
  return say(chat, T[lang].fallback, issueKeyboard(lang));
}

// After the dispatcher accepts the work, residents say whether the water is on; if most say no,
// the incident goes back to the same crew.
async function answerWater(chat: number, lang: Lang, value: string, messageId: number) {
  const [id, answer] = value.split(":").map(Number);
  await must(db.from("confirmations").upsert({ incident_id: id, chat_id: chat, water: answer === 1 }));
  await tg("editMessageReplyMarkup", { chat_id: chat, message_id: messageId, reply_markup: { inline_keyboard: [] } });
  const votes = await must<{ water: boolean }[]>(db.from("confirmations").select("water").eq("incident_id", id));
  const no = votes.filter((v) => !v.water).length;
  await say(chat, answer === 1 ? T[lang].thanksWater : T[lang].noWaterNoted, issueKeyboard(lang));
  if (no * 2 <= votes.length) return;
  const back = await must<{ crew_id: string | null; systems: { name: string } }[]>(db.from("incidents")
    .update({ state: "crew_sent", fixed_at: null, done_at: null }).eq("id", id).eq("state", "fixed").not("crew_id", "is", null)
    .select("crew_id, systems(name)"));
  if (!back.length) return;
  const { crew_id, systems } = back[0];
  await log({ incident_id: id, crew_id, step: "reopened", note: `${no} из ${votes.length} ответивших говорят, что воды нет` });
  await tellCrew(crew_id!, {
    ru: `Жители ${systems.name} говорят, что воды нет: ${no} из ${votes.length}. Наряд снова ваш.`,
    tg: `Сокинони ${systems.name} мегӯянд, ки об нест: ${no} аз ${votes.length}. Супориш боз аз они шумост.`,
  });
}

async function onCallback(cb: Record<string, any>) {
  const chat: number = cb.message.chat.id;
  await tg("answerCallbackQuery", { callback_query_id: cb.id });
  const [type, value] = String(cb.data).split(/:(.*)/s);
  if (type === "l" && LANGS.includes(value as Lang)) {
    const lang = value as Lang;
    await must(db.from("subscribers").upsert({ chat_id: chat, lang }));
    const sub = await getSub(chat);
    if (!sub?.system_id) return askPlace(chat, lang);
    const place = await must<Place>(db.from("systems").select("id,name,district,kind,lat,lng").eq("id", sub.system_id).single());
    return setPlace(chat, place, lang);
  }
  const lang = (await getSub(chat))?.lang ?? "ru";
  if (type === "w") return answerWater(chat, lang, value, cb.message.message_id);
  if (type === "k" && PHOTO_KINDS.includes(value as PhotoKind)) {
    const sub = await getSub(chat);
    if (sub?.awaiting !== "what") return;
    await tg("editMessageReplyMarkup", { chat_id: chat, message_id: cb.message.message_id, reply_markup: { inline_keyboard: [] } });
    await setDraft(chat, "comment", { ...sub.draft, kind: value as PhotoKind });
    return askComment(chat, lang);
  }
  if (["a", "c", "z", "e", "r", "n"].includes(type)) {
    const member = await memberOf(chat);
    if (member) return onCrewCallback(member, lang, type, value);
  }
  if (type === "u") {
    const member = await memberOf(chat);
    if (member) return repairNow(member, lang, Number(value));
  }
  if (["o", "p", "b", "v", "q", "f", "x"].includes(type)) {
    const member = await memberOf(chat);
    if (member) return onInspectCallback(member, lang, type, value, () => showJob(member, lang));
  }
  if (type === "d") return listZones(chat, value, lang);
  if (type === "s") {
    const place = await must<Place>(db.from("systems").select("id,name,district,kind,lat,lng").eq("id", Number(value)).single());
    return setPlace(chat, place, lang);
  }
}

Deno.serve(async (req) => {
  if (req.headers.get("x-telegram-bot-api-secret-token") !== WEBHOOK_SECRET) return new Response("forbidden", { status: 403 });
  const update = await req.json();
  const from = update.message?.chat.id ?? update.callback_query?.message.chat.id;
  if (from && await must<{ chat_id: number } | null>(db.from("blocked_chats").select("chat_id").eq("chat_id", from).maybeSingle())) return new Response("ok");
  try {
    if (update.message) await onMessage(update.message);
    else if (update.callback_query) await onCallback(update.callback_query);
  } catch (e) {
    // Telegram retries on non-200, so a broken update would loop; log it and answer 200
    console.error("update", update.update_id, e);
    const chat = update.message?.chat.id ?? update.callback_query?.message.chat.id;
    if (chat) await say(chat, T.ru.failed + "\n\n" + T.tg.failed);
  }
  return new Response("ok");
});
