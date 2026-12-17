// What the bot function and the ops function both need for crew work: the database, Telegram,
// breakdown causes and the messages residents and crews get.
import { createClient } from "npm:@supabase/supabase-js@2";

export type Lang = "tg" | "ru" | "en";
const TOKEN = Deno.env.get("TELEGRAM_BOT_TOKEN")!;
const URL_BASE = Deno.env.get("SUPABASE_URL")!;
export const db = createClient(URL_BASE, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
export const BUCKET = "work";
export const publicUrl = (path: string) => `${URL_BASE}/storage/v1/object/public/${BUCKET}/${path}`;

export async function tg(method: string, body: Record<string, unknown>) {
  const res = await fetch(`https://api.telegram.org/bot${TOKEN}/${method}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  const out = await res.json();
  if (!out.ok) console.error(method, res.status, out.description);
  return out;
}

// a call that uploads a file goes as a form, not as JSON
export async function tgForm(method: string, form: FormData) {
  const res = await fetch(`https://api.telegram.org/bot${TOKEN}/${method}`, { method: "POST", body: form });
  const out = await res.json();
  if (!out.ok) console.error(method, res.status, out.description);
  return out;
}

// supabase-js types data as possibly null next to an error; after the error check it is what the query returns
export async function must<T>(query: PromiseLike<{ data: unknown; error: { message: string } | null }>) {
  const { data, error } = await query;
  if (error) throw new Error(error.message);
  return data as T;
}

// join codes for crew links: 12 hex characters from the cryptographic source
export const freshCode = () => [...crypto.getRandomValues(new Uint8Array(6))].map((b) => b.toString(16).padStart(2, "0")).join("");

export const hhmm = (d: Date | string) =>
  new Date(d).toLocaleTimeString("ru-RU", { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Dushanbe" });

// Telegram keeps the file for an hour; the dispatcher and the map need it for days, so it goes to Storage.
export async function keepFile(fileId: string, folder: number | string, ext: string, type: string) {
  const file = await tg("getFile", { file_id: fileId });
  if (!file.ok) throw new Error("getFile " + file.description);
  const bytes = await fetch(`https://api.telegram.org/file/bot${TOKEN}/${file.result.file_path}`).then((r) => r.arrayBuffer());
  const path = `${folder}/${Date.now()}.${ext}`;
  const { error } = await db.storage.from(BUCKET).upload(path, bytes, { contentType: type });
  if (error) throw new Error("upload " + error.message);
  return path;
}

export const CAUSES = ["pipe_burst", "joint_leak", "blockage", "pump_stopped", "no_power", "dig_damage", "other"] as const;
export type Cause = (typeof CAUSES)[number];
export const CAUSE: Record<Lang, Record<Cause, string>> = {
  ru: {
    pipe_burst: "порыв трубы", joint_leak: "течь на стыке или задвижке", blockage: "засор",
    pump_stopped: "встал насос", no_power: "нет света на насосной", dig_damage: "трубу повредили при раскопке", other: "другая поломка",
  },
  tg: {
    pipe_burst: "қубур кафид", joint_leak: "обравӣ дар пайвандгоҳ ё задвижка", blockage: "қубур баста шуд",
    pump_stopped: "насос истод", no_power: "дар насосхона барқ нест", dig_damage: "ҳангоми кофтан қубурро вайрон карданд", other: "вайронии дигар",
  },
  en: {
    pipe_burst: "a burst pipe", joint_leak: "a leak at a joint or valve", blockage: "a blockage",
    pump_stopped: "a pump stopped", no_power: "no power at the pump station", dig_damage: "a pipe hit during digging", other: "another fault",
  },
};

const day = (d: Date) => d.toLocaleDateString("ru-RU", { day: "numeric", timeZone: "Asia/Dushanbe" });
const until = (eta: Date, lang: Lang) => {
  const tomorrow = day(eta) !== day(new Date());
  const t = hhmm(eta);
  return { ru: tomorrow ? `завтра к ${t}` : `к ${t}`, tg: tomorrow ? `пагоҳ то соати ${t}` : `то соати ${t}`, en: tomorrow ? `by ${t} tomorrow` : `by ${t}` }[lang];
};

// what residents of the place read once the crew has looked at the breakdown
export const diagnosed = (place: string, cause: Cause, eta: Date, again: boolean) => (lang: Lang) => ({
  ru: `${place}: ${again ? "бригада уточнила" : "бригада на месте и нашла причину"}, ${CAUSE.ru[cause]}. Воду обещают ${until(eta, "ru")}.`,
  tg: `${place}: ${again ? "бригада аниқ кард" : "бригада дар ҷой аст ва сабабро ёфт"}, ${CAUSE.tg[cause]}. Обро ${until(eta, "tg")} ваъда медиҳанд.`,
  en: `${place}: ${again ? "the crew has an update" : "the crew is on site and found the cause"}, ${CAUSE.en[cause]}. Water is promised ${until(eta, "en")}.`,
}[lang]);

export const ASK_WATER: Record<Lang, { text: string; yes: string; no: string }> = {
  ru: { text: "Вода у вас пошла? Ответ уходит диспетчеру: если большинство скажет «нет», бригада вернётся.", yes: "Вода есть", no: "Воды нет" },
  tg: { text: "Об ба шумо омад? Ҷавоб ба диспетчер меравад: агар бисёриҳо «не» гӯянд, бригада бармегардад.", yes: "Об ҳаст", no: "Об нест" },
  en: { text: "Is your water back? The answer goes to the dispatcher: if most say no, the crew comes back.", yes: "Water is on", no: "Still no water" },
};

// people in a crew use the bot as crew; resident messages about their own work would only confuse them
export async function subscribersOf(systemId: number) {
  const [subs, crew] = await Promise.all([
    must<{ chat_id: number; lang: Lang }[]>(db.from("subscribers").select("chat_id, lang").eq("system_id", systemId)),
    must<{ chat_id: number }[]>(db.from("crew_members").select("chat_id")),
  ]);
  const inCrew = new Set(crew.map((m) => m.chat_id));
  return subs.filter((s) => !inCrew.has(s.chat_id));
}

export async function notify(systemId: number, text: (lang: Lang) => string) {
  let sent = 0;
  for (const { chat_id, lang } of await subscribersOf(systemId)) {
    if ((await tg("sendMessage", { chat_id, text: text(lang ?? "ru") })).ok) sent++;
  }
  return sent;
}

export const log = (row: { incident_id: number; crew_id?: string | null; by_name?: string; step: string; photo?: string; voice?: string; note?: string; lat?: number; lng?: number }) =>
  must(db.from("work_log").insert(row));
