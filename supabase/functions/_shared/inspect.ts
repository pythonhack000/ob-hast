// Field inspection in the bot (case 3), one question at a time: object, state, photo, what is wrong
// (only for a fault), the point. The photo is always asked: a state does not change without one.
// A record left halfway stays a draft that lists what is missing, and the dispatcher can ask for the rest.
import { db, keepFile, Lang, must, tg } from "./work.ts";
import type { Member } from "./crew.ts";

type L = "ru" | "tg";
export type State = "ok" | "service" | "repair";
const STATES: State[] = ["ok", "service", "repair"];
type Step = "state" | "photo" | "note" | "point";
type Row = {
  id: number; object_code: string; kind: string; address: string; state: State | null;
  note: string | null; photo: string | null; lat: number | null; missing: string[];
};

const T = {
  ru: {
    inspect: "Осмотр объекта", cancel: "Отменить", noPoint: "Без точки", point: "Отправить точку",
    pick: "Какой объект осматриваете?",
    state: { ok: "Исправен", service: "Нужно обслуживание", repair: "Нужен ремонт" } as Record<State, string>,
    ask: {
      state: (o: string) => `${o}\n\nКакое состояние?`,
      photo: "Сфотографируйте объект и отправьте фото.",
      note: "Что не так? Одной фразой.",
      point: "Отправьте точку, где стоите. С компьютера нельзя: тогда «Без точки».",
    } as Record<Step, string | ((o: string) => string)>,
    saved: (o: string, s: string) => `Сохранено: ${o}, ${s}. Диспетчер видит.`,
    draft: (o: string, missing: string[]) => `Сохранено черновиком: ${o}. Нет: ${missing.join(", ")}.`,
    asked: (o: string, missing: string[]) => `Диспетчер просит дополнить осмотр ${o}. Нет: ${missing.join(", ")}.`,
    fill: "Дополнить", cancelled: "Осмотр отменён.", gone: "Этого осмотра уже нет.",
  },
  tg: {
    inspect: "Муоинаи иншоот", cancel: "Бекор кардан", noPoint: "Бе нуқта", point: "Фиристодани нуқта",
    pick: "Кадом иншоотро муоина мекунед?",
    state: { ok: "Солим", service: "Хизматрасонӣ лозим", repair: "Таъмир лозим" } as Record<State, string>,
    ask: {
      state: (o: string) => `${o}\n\nҲолаташ чӣ гуна аст?`,
      photo: "Иншоотро сурат гиред ва аксро фиристед.",
      note: "Чӣ хато аст? Бо як ҷумла.",
      point: "Нуқтаи ҷойи худро фиристед. Аз компютер намешавад: он гоҳ «Бе нуқта».",
    } as Record<Step, string | ((o: string) => string)>,
    saved: (o: string, s: string) => `Захира шуд: ${o}, ${s}. Диспетчер мебинад.`,
    draft: (o: string, missing: string[]) => `Ҳамчун сиёҳнавис захира шуд: ${o}. Нест: ${missing.join(", ")}.`,
    asked: (o: string, missing: string[]) => `Диспетчер хоҳиш мекунад, ки муоинаи ${o}-ро пур кунед. Нест: ${missing.join(", ")}.`,
    fill: "Пур кардан", cancelled: "Муоина бекор шуд.", gone: "Ин муоина дигар нест.",
  },
};

const pick = (lang: Lang): L => (lang === "tg" ? "tg" : "ru");
const is = (text: string, key: "cancel" | "noPoint") => text === T.ru[key] || text === T.tg[key];
export const isInspectButton = (text: string) => text === T.ru.inspect || text === T.tg.inspect;
const say = (chat: number, text: string, markup?: unknown) => tg("sendMessage", { chat_id: chat, text, reply_markup: markup });
const ROW = "id, object_code, kind, address, state, note, photo, lat, missing";
const record = (id: number) => must<Row | null>(db.from("inspection_list").select(ROW).eq("id", id).maybeSingle());
const title = (r: Pick<Row, "object_code" | "kind">) => `${r.object_code} ${r.kind}`;
const setAwaiting = (m: Member, awaiting: string | null) => must(db.from("crew_members").update({ awaiting }).eq("chat_id", m.chat_id));
const update = (id: number, change: Record<string, unknown>) =>
  must(db.from("inspections").update({ ...change, updated_at: new Date().toISOString() }).eq("id", id));

// the next question for a record: the photo is always asked, what is wrong only for a fault, the point last
const nextStep = (r: Row): Step | null =>
  !r.state ? "state" : !r.photo ? "photo" : r.state !== "ok" && !r.note ? "note" : r.lat == null ? "point" : null;

// "insp:<id>:<step>:<n|o>": n marks a record started now, so "Cancel" deletes it; o is a draft reopened to fill in
async function ask(m: Member, lang: Lang, r: Row, fresh: boolean, done: () => Promise<unknown>) {
  const t = T[pick(lang)], step = nextStep(r);
  if (!step) return finish(m, lang, r, done);
  await setAwaiting(m, `insp:${r.id}:${step}:${fresh ? "n" : "o"}`);
  if (step === "state") {
    return say(m.chat_id, (t.ask.state as (o: string) => string)(`${title(r)}\n${r.address}`),
      { inline_keyboard: [...STATES.map((s) => [{ text: t.state[s], callback_data: `q:${r.id}:${s}` }]), [{ text: t.cancel, callback_data: `x:${r.id}` }]] });
  }
  const keyboard = step === "point" ? [[{ text: t.point, request_location: true }], [t.noPoint], [t.cancel]] : [[t.cancel]];
  return say(m.chat_id, t.ask[step] as string, { keyboard, resize_keyboard: true });
}

async function finish(m: Member, lang: Lang, r: Row, done: () => Promise<unknown>) {
  const t = T[pick(lang)];
  await setAwaiting(m, null);
  await say(m.chat_id, r.missing.length ? t.draft(title(r), r.missing) : t.saved(title(r), t.state[r.state!].toLowerCase()));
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

export async function listObjects(m: Member, lang: Lang) {
  const objects = await must<{ code: string; kind: string }[]>(db.from("objects").select("code, kind").order("code"));
  return say(m.chat_id, T[pick(lang)].pick, { inline_keyboard: objects.map((o) => [{ text: `${o.code} ${o.kind}`, callback_data: `o:${o.code}` }]) });
}

// o: start inspecting an object, f: reopen a draft the dispatcher asked about, q: the state of an inspection, x: cancel
export async function onInspectCallback(m: Member, lang: Lang, type: string, value: string, done: () => Promise<unknown>) {
  if (type === "o") {
    const today = new Date(Date.now() + 5 * 36e5).toISOString().slice(0, 10);
    const made = await must<{ id: number }>(db.from("inspections").insert({
      object_code: value, inspected_on: today, inspector: m.name, inspector_chat: m.chat_id, source: "bot",
    }).select("id").single());
    return ask(m, lang, (await record(made.id))!, true, done);
  }
  const [idText, state] = value.split(":");
  const r = await record(Number(idText));
  if (!r) return say(m.chat_id, T[pick(lang)].gone);
  if (type === "f") return ask(m, lang, r, false, done);
  if (type === "x") return cancel(m, lang, r, m.awaiting?.endsWith(":n") ?? false, done);
  if (type === "q" && (STATES as string[]).includes(state)) {
    await update(r.id, { state });
    return ask(m, lang, (await record(r.id))!, m.awaiting?.endsWith(":n") ?? false, done);
  }
}

export async function onInspectMessage(m: Member, lang: Lang, awaiting: string, msg: Record<string, any>, done: () => Promise<unknown>) {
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

// the dispatcher's request to fill a draft, with a button that reopens it in the bot
export async function askToFill(chat: number, lang: Lang, r: Pick<Row, "id" | "object_code" | "kind" | "missing">) {
  const t = T[pick(lang)];
  return say(chat, t.asked(title(r), r.missing), { inline_keyboard: [[{ text: t.fill, callback_data: `f:${r.id}` }]] });
}

export const INSPECT = T;
