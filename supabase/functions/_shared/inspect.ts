// Field inspection in the bot (case 3): a crew member picks an object, then sends its point, state,
// remark and photo in any order and saves. An incomplete record is kept as a draft that lists what is missing.
import { db, keepFile, Lang, must, tg } from "./work.ts";
import type { Member } from "./crew.ts";

type L = "ru" | "tg";
export type State = "ok" | "service" | "repair";
const STATES: State[] = ["ok", "service", "repair"];
type Row = { id: number; object_code: string; kind: string; address: string; state: State | null; missing: string[] };

const T = {
  ru: {
    inspect: "Осмотр объекта", save: "Сохранить", point: "Отправить точку",
    pick: "Какой объект осматриваете?",
    state: { ok: "Исправен", service: "Требует обслуживания", repair: "Требует ремонта" } as Record<State, string>,
    start: (o: string) => `Осмотр: ${o}.\n\nОтправьте точку кнопкой внизу, выберите состояние, напишите замечание и пришлите фото, в любом порядке. Всё отправили: «Сохранить».`,
    got: (what: string, missing: string[]) => `Записали: ${what}.${missing.length ? ` Ещё не хватает: ${missing.join(", ")}.` : " Всё заполнено, нажмите «Сохранить»."}`,
    left: (missing: string[]) => (missing.length ? `Не хватает: ${missing.join(", ")}.` : "Всё заполнено, нажмите «Сохранить»."),
    what: { point: "точка", photo: "фото", note: "замечание" } as Record<string, string>,
    saved: (code: string) => `Осмотр объекта ${code} сохранён, диспетчер его видит.`,
    draft: (code: string, missing: string[]) => `Осмотр объекта ${code} сохранён черновиком: не хватает ${missing.join(", ")}. Дополнить можно в любой момент, диспетчер видит, чего нет.`,
    asked: (o: string, missing: string[]) => `Диспетчер просит дополнить осмотр: ${o}. Не хватает: ${missing.join(", ")}.`,
    fill: "Дополнить", gone: "Этого осмотра уже нет.",
  },
  tg: {
    inspect: "Муоинаи иншоот", save: "Захира", point: "Фиристодани нуқта",
    pick: "Кадом иншоотро муоина мекунед?",
    state: { ok: "Солим", service: "Хизматрасонӣ лозим", repair: "Таъмир лозим" } as Record<State, string>,
    start: (o: string) => `Муоина: ${o}.\n\nНуқтаро бо тугмаи поён фиристед, ҳолатро интихоб кунед, эзоҳ нависед ва акс фиристед, бо ҳар тартибе. Ҳамаашро фиристодед: «Захира».`,
    got: (what: string, missing: string[]) => `Сабт шуд: ${what}.${missing.length ? ` Ҳанӯз намерасад: ${missing.join(", ")}.` : " Ҳама пур шуд, «Захира»-ро пахш кунед."}`,
    left: (missing: string[]) => (missing.length ? `Намерасад: ${missing.join(", ")}.` : "Ҳама пур шуд, «Захира»-ро пахш кунед."),
    what: { point: "нуқта", photo: "акс", note: "эзоҳ" } as Record<string, string>,
    saved: (code: string) => `Муоинаи иншооти ${code} захира шуд, диспетчер онро мебинад.`,
    draft: (code: string, missing: string[]) => `Муоинаи иншооти ${code} ҳамчун сиёҳнавис захира шуд: ${missing.join(", ")} намерасад. Ҳар вақт илова кардан мумкин, диспетчер мебинад, ки чӣ нест.`,
    asked: (o: string, missing: string[]) => `Диспетчер хоҳиш мекунад, ки муоинаро пур кунед: ${o}. Намерасад: ${missing.join(", ")}.`,
    fill: "Пур кардан", gone: "Ин муоина дигар нест.",
  },
};

const pick = (lang: Lang): L => (lang === "tg" ? "tg" : "ru");
export const isInspectButton = (text: string) => text === T.ru.inspect || text === T.tg.inspect;
const isSave = (text: string) => text === T.ru.save || text === T.tg.save;
const say = (chat: number, text: string, markup?: unknown) => tg("sendMessage", { chat_id: chat, text, reply_markup: markup });
const collecting = (lang: Lang) => {
  const t = T[pick(lang)];
  return { keyboard: [[{ text: t.point, request_location: true }], [t.save]], resize_keyboard: true };
};
const stateButtons = (lang: Lang, id: number) =>
  ({ inline_keyboard: [STATES.map((s) => ({ text: T[pick(lang)].state[s], callback_data: `q:${id}:${s}` }))] });
const setAwaiting = (m: Member, awaiting: string | null) => must(db.from("crew_members").update({ awaiting }).eq("chat_id", m.chat_id));
const record = (id: number) =>
  must<Row | null>(db.from("inspection_list").select("id, object_code, kind, address, state, missing").eq("id", id).maybeSingle());
const title = (r: Pick<Row, "object_code" | "kind" | "address">) => `${r.object_code}, ${r.kind}, ${r.address}`;
// the bot asks only for what a specialist can add from the field; date and name are filled in for them
const FIELD = ["координаты", "состояние", "замечание", "фото"];
const fieldGaps = (r: Row) => r.missing.filter((x) => FIELD.includes(x));

export async function listObjects(m: Member, lang: Lang) {
  const objects = await must<{ code: string; kind: string; address: string }[]>(db.from("objects").select("code, kind, address").order("code"));
  return say(m.chat_id, T[pick(lang)].pick,
    { inline_keyboard: objects.map((o) => [{ text: `${o.code} · ${o.kind}, ${o.address}`.slice(0, 60), callback_data: `o:${o.code}` }]) });
}

async function resume(m: Member, lang: Lang, r: Row) {
  await setAwaiting(m, `insp:${r.id}`);
  await say(m.chat_id, T[pick(lang)].start(title(r)), collecting(lang));
  return say(m.chat_id, T[pick(lang)].left(fieldGaps(r)), stateButtons(lang, r.id));
}

// o: a new inspection of this object, f: go back to a draft the dispatcher asked about, q: the state of an inspection
export async function onInspectCallback(m: Member, lang: Lang, type: string, value: string) {
  if (type === "o") {
    const today = new Date(Date.now() + 5 * 36e5).toISOString().slice(0, 10);
    const made = await must<{ id: number }>(db.from("inspections").insert({
      object_code: value, inspected_on: today, inspector: m.name, inspector_chat: m.chat_id, source: "bot",
    }).select("id").single());
    return resume(m, lang, (await record(made.id))!);
  }
  const [idText, state] = value.split(":");
  const r = await record(Number(idText));
  if (!r) return say(m.chat_id, T[pick(lang)].gone);
  if (type === "f") return resume(m, lang, r);
  if (type === "q" && (STATES as string[]).includes(state)) {
    await must(db.from("inspections").update({ state, updated_at: new Date().toISOString() }).eq("id", r.id));
    const now = (await record(r.id))!;
    return say(m.chat_id, T[pick(lang)].got(T[pick(lang)].state[state as State].toLowerCase(), fieldGaps(now)), collecting(lang));
  }
}

export async function onInspectMessage(m: Member, lang: Lang, id: number, msg: Record<string, any>, done: () => Promise<unknown>) {
  const t = T[pick(lang)], text: string = msg.text ?? "";
  const r = await record(id);
  if (!r) { await setAwaiting(m, null); return say(m.chat_id, t.gone); }
  if (isSave(text)) {
    await setAwaiting(m, null);
    await say(m.chat_id, r.missing.length ? t.draft(r.object_code, r.missing) : t.saved(r.object_code));
    return done();
  }
  const change: Record<string, unknown> = {}, got: string[] = [];
  if (msg.location) { change.lat = msg.location.latitude; change.lng = msg.location.longitude; got.push(t.what.point); }
  const photoId: string | undefined = msg.photo?.at(-1)?.file_id;
  if (photoId) { change.photo = await keepFile(photoId, "inspections", "jpg", "image/jpeg"); got.push(t.what.photo); }
  const note = (msg.caption ?? (msg.location || photoId ? "" : text)).trim();
  if (note) {
    const old = await must<{ note: string | null }>(db.from("inspections").select("note").eq("id", id).single());
    change.note = [old.note, note].filter(Boolean).join("\n").slice(0, 2000);
    got.push(t.what.note);
  }
  if (!got.length) return say(m.chat_id, t.left(fieldGaps(r)), stateButtons(lang, id));
  await must(db.from("inspections").update({ ...change, updated_at: new Date().toISOString() }).eq("id", id));
  return say(m.chat_id, t.got(got.join(", "), fieldGaps((await record(id))!)), collecting(lang));
}

// the dispatcher's request to fill a draft, with a button that reopens it in the bot
export async function askToFill(chat: number, lang: Lang, r: Row) {
  const t = T[pick(lang)];
  return say(chat, t.asked(title(r), r.missing), { inline_keyboard: [[{ text: t.fill, callback_data: `f:${r.id}` }]] });
}

export const INSPECT = T;
