// The crew side of the bot. The lead takes the job: arrival by location, what broke and by when,
// photos before and after, a hold or a valve to shut, handing the work in. Workers add photos, voice and notes to the timeline.
import { INSPECT, isInspectButton, jobFromInspection, listObjects, onInspectMessage } from "./inspect.ts";
import { CAUSE, CAUSES, Cause, db, diagnosed, hhmm, keepFile, Lang, log, must, notify, tg } from "./work.ts";
import { cover } from "./profile.ts";

const BOT = "ob_hast_bot";
// marking arrival farther than this from the place on record is shown to the dispatcher
const NEAR_M = 500;
const FOUND_WITHIN_M = 3000;
// how much was shut off, as a radius for the city map: none, part of the zone, the whole zone, more than the zone
const ZONES_M = [0, 150, 600, 2000];
const WIDE_M = 2000;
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
// what the lead can tell the dispatcher mid-job
type Ask = "shutoff" | "hold";
const ASKS: Ask[] = ["shutoff", "hold"];

const KIND: Record<string, Record<L, string>> = {
  no_water: { ru: "Нет воды", tg: "Об нест" }, low_pressure: { ru: "Слабый напор", tg: "Фишор паст" },
  dirty_water: { ru: "Мутная вода", tg: "Оби лой" }, leak: { ru: "Течёт на улице", tg: "Дар кӯча об мерезад" },
};

const T = {
  ru: {
    lead: (crew: string, link: string) => `Вы бригадир: ${crew}. Наряды от диспетчера приходят сюда, отметки ставите вы:\n1. Пришёл наряд: «Принял».\n2. Приехали: «Я на месте» и фото места до работ.\n3. Выберите, что сломалось и когда будет вода.\n4. Закончили: «Работа закончена» и фото после.\nКаждую отметку видит диспетчер, а жители зоны получают сообщения.\n\nРаботаете с рабочими? Перешлите им эту же ссылку, они добавятся сами:\n${link}`,
    member: (crew: string) => `Вы в бригаде: ${crew}. Наряды приходят сюда. По ходу работ шлите фото, голосовые и текст, всё уходит диспетчеру.`,
    joinedLead: (who: string) => `${who} вступил в бригаду.`,
    badCode: "Ссылка не подошла. Попросите ссылку бригады у диспетчера.",
    free: "Нарядов нет. Новый придёт сюда, а если по дороге видите поломку, нажмите «Нашли поломку».",
    here: "Я на месте", hereNoGeo: "На месте, без геолокации", found: "Нашли поломку", done: "Работа закончена", changeEta: "Сменить срок", changeCause: "Сменить причину", team: "Состав бригады",
    moved: "Поломка в другом месте",
    askMoved: "Где на самом деле поломка? Отправьте точку кнопкой внизу или напишите адрес.",
    movedOk: (where: string) => `Записали: работаете ${where}. Диспетчер это видит, жители зоны получают сообщения как раньше.`,
    movedAt: (m: number) => `в ${m >= 1000 ? (m / 1000).toFixed(1) + " км" : m + " м"} от адреса заявки`,
    movedAddr: (a: string) => `по адресу: ${a}`,
    need: "Сообщить диспетчеру", resume: "Продолжаем работу", askNeed: "Что сообщить диспетчеру?",
    needs: { shutoff: "Нужно перекрыть узел", hold: "Откладываем работу" } as Record<Ask, string>,
    askNeedNote: { shutoff: "Какой узел и где? Нужно фото, к нему текст или голосовое. Всё отправили: «Готово».", hold: "Почему откладываете и до когда? Нужно фото, к нему текст или голосовое. Всё отправили: «Готово»." } as Record<Ask, string>,
    askNoPhoto: "Без фото не отправить. Пришлите фото, потом «Готово».",
    take: "Принял", taken: "Приняли, диспетчер это видит.", back: "Назад", backToWork: "Вернулись к работе.",
    stages: {
      take: "Нажмите «Принял», чтобы диспетчер видел, что наряд у вас.",
      go: "Как приедете, нажмите «Я на месте». С компьютера Telegram геолокацию не шлёт, там жмите «На месте, без геолокации».",
      before: "Сфотографируйте место, как оно выглядит сейчас, до работ, и пришлите фото сюда.",
      cause: "Выберите, что сломалось.",
      after: "Закончили? Нажмите «Работа закончена» и пришлите фото того же места после работ.\n\nПо ходу можно слать фото, голосовые и текст, всё уходит диспетчеру.",
    } as Record<Stage, string>,
    askWhy: "Напишите коротко, что случилось. Диспетчер увидит это в заявке.",
    wantBefore: "Сначала фото места до работ, без него работу не закончить.",
    wantAfter: "Жду фото после работ. Передумали: «Назад».",
    askSent: "Готово", added: "Добавили. Ещё что-то шлите, всё отправили: «Готово».", askEmpty: "Пока ничего не пришло. Напишите, пришлите фото или голосовое.",
    needSent: "Диспетчер получил. Как перекроют, придёт сюда.", held: "Работа отложена, диспетчер видит причину. Вернулись: «Продолжаем работу».",
    resumed: "Продолжаем. Диспетчер это видит.",
    card: (no: number, what: string, where: string, homes: number, since: string, lead: boolean) =>
      `Наряд ${no}: ${what}\n${where}, ${homes} квартир\nЖалобы идут с ${since}.\n\n${lead ? "" : "Отметки ставит бригадир. "}Точка ниже, её можно открыть в навигаторе.`,
    arrived: (at: string, m: number | null) => `Отметили: на месте в ${at}, ${m == null ? "без геолокации" : `${m} м от точки`}. Сфотографируйте место до начала работ и отправьте фото сюда.`,
    far: (m: number) => `Вы в ${m >= 1000 ? (m / 1000).toFixed(1) + " км" : m + " м"} от точки. Отметку записали, диспетчер увидит расстояние.`,
    already: "Отметка о прибытии уже есть.",
    askCause: "Что сломалось?", askZone: "Что перекрыли?",
    zone: { 0: "Воду не перекрывали", 150: "Часть зоны: дом или квартал", 600: "Всю зону", 2000: "Больше зоны: соседние или весь район" } as Record<number, string>,
    toldWide: "Перекрыто больше зоны: диспетчер получил это и сообщит соседним зонам сам.",
    noShut: "Записали, воду не перекрывали. По ходу шлите фото, голосовые и текст. Закончили: «Работа закончена».",
    askEta: "Когда будет вода?",
    hours: (h: number) => `Через ${h} ${h === 1 ? "час" : h < 5 ? "часа" : "часов"}`,
    tomorrow: "Завтра к 10:00",
    told: (n: number) => `Жители получили причину и срок: ${n} в боте. Дальше шлите фото, голосовые и текст по ходу работ. Закончили: «Работа закончена».`,
    working: "Наряд в работе: шлите фото, голосовые и текст по ходу дела.",
    logged: "Записали в ход работ.",
    notStarted: "Бригадир ещё не отметился на месте. Фото и заметки пойдут в ход работ после отметки.",
    leadOnly: "Это делает бригадир.",
    askAfter: "Пришлите фото после работ: то же место, уже без поломки.",
    handedIn: "Отправили диспетчеру на приёмку. Примет или вернёт, напишем сюда.",
    waitReview: "Работа у диспетчера на приёмке. Если вернёт, напишем, что поправить.",
    askFoundPlace: "Отправьте точку, где поломка: кнопка внизу.",
    askFoundPhoto: "Теперь фото поломки.",
    finishFirst: "Сначала закончите текущий наряд, потом берите этот ремонт.",
    repairNow: "Наряд на ремонт открыт на вашу бригаду, диспетчер его видит. Фото с осмотра пошло как фото до работ.",
    foundOwn: "Заявку открыли на вашу бригаду, диспетчер её видит.",
    foundTaken: "Эту поломку уже чинит другая бригада, ваше фото добавили к её заявке.",
    foundQueued: "Заявку открыли, диспетчер её видит и пошлёт свободную бригаду. Ваш текущий наряд остаётся за вами.",
    outside: "Рядом с этой точкой нет наших зон. Отправьте точку ещё раз ближе к месту.",
    left: "Вы вышли из бригады. Теперь бот снова работает как для жителя.",
    roster: (crew: string, people: string, link: string) => `${crew}\n\n${people}\n\nСсылка бригады, перешлите её рабочим:\n${link}`,
    lead_: "бригадир", remove: (n: string) => `Убрать: ${n}`, removed: (n: string) => `${n} больше не в бригаде.`, kicked: "Бригадир убрал вас из бригады.",
  },
  tg: {
    lead: (crew: string, link: string) => `Шумо сардори бригада: ${crew}. Супоришҳои диспетчер ба ин ҷо меоянд, қайдҳоро шумо мегузоред:\n1. Супориш омад: «Қабул кардам».\n2. Расидед: «Ман дар ҷой» ва акси ҷой то кор.\n3. Интихоб кунед, ки чӣ вайрон шуд ва об кай меояд.\n4. Тамом кардед: «Кор тамом шуд» ва акс баъд аз кор.\nҲар қайдро диспетчер мебинад, сокинони минтақа паём мегиранд.\n\nБо коргарон кор мекунед? Ҳамин пайвандро ба онҳо фиристед, худашон ҳамроҳ мешаванд:\n${link}`,
    member: (crew: string) => `Шумо дар бригада: ${crew}. Супоришҳо ба ин ҷо меоянд. Дар ҷараёни кор акс, овоз ва матн фиристед, ҳама ба диспетчер меравад.`,
    joinedLead: (who: string) => `${who} ба бригада ҳамроҳ шуд.`,
    badCode: "Пайванд дуруст нест. Пайванди бригадаро аз диспетчер пурсед.",
    free: "Супориш нест. Супориши нав ба ин ҷо меояд. Агар дар роҳ вайрониро бинед, «Вайронӣ ёфтем»-ро пахш кунед.",
    here: "Ман дар ҷой", hereNoGeo: "Дар ҷой, бе ҷойгиршавӣ", found: "Вайронӣ ёфтем", done: "Кор тамом шуд", changeEta: "Иваз кардани мӯҳлат", changeCause: "Иваз кардани сабаб", team: "Ҳайати бригада",
    moved: "Вайронӣ дар ҷои дигар",
    askMoved: "Вайронӣ дар асл дар куҷост? Нуқтаро бо тугмаи поён фиристед ё суроғаро нависед.",
    movedOk: (where: string) => `Навиштем: шумо ${where} кор мекунед. Диспетчер мебинад, сокинони минтақа паёмҳоро мисли пештара мегиранд.`,
    movedAt: (m: number) => `${m >= 1000 ? (m / 1000).toFixed(1) + " км" : m + " м"} дуртар аз суроғаи дархост`,
    movedAddr: (a: string) => `дар суроғаи: ${a}`,
    need: "Ба диспетчер хабар", resume: "Корро идома медиҳем", askNeed: "Ба диспетчер чӣ хабар диҳем?",
    needs: { shutoff: "Гиреҳро бастан лозим", hold: "Корро мавқуф мегузорем" } as Record<Ask, string>,
    askNeedNote: { shutoff: "Кадом гиреҳ ва дар куҷо? Акс лозим, бо он матн ё овоз. Ҳамаашро фиристодед: «Тайёр».", hold: "Чаро мавқуф мегузоред ва то кай? Акс лозим, бо он матн ё овоз. Ҳамаашро фиристодед: «Тайёр»." } as Record<Ask, string>,
    askNoPhoto: "Бе акс фиристода намешавад. Акс фиристед, баъд «Тайёр».",
    take: "Қабул кардам", taken: "Қабул шуд, диспетчер мебинад.", back: "Бозгашт", backToWork: "Ба кор баргаштем.",
    askWhy: "Кӯтоҳ нависед, ки чӣ шуд. Диспетчер инро дар дархост мебинад.",
    stages: {
      take: "«Қабул кардам»-ро пахш кунед, то диспетчер бинад, ки супориш дар шумост.",
      go: "Вақте расидед, «Ман дар ҷой»-ро пахш кунед. Аз компютер Telegram ҷойгиршавиро намефиристад, он ҷо «Дар ҷой, бе ҷойгиршавӣ»-ро пахш кунед.",
      before: "Ҷойро ҳамон тавре ки ҳозир аст, пеш аз кор акс гиред ва ин ҷо фиристед.",
      cause: "Интихоб кунед, ки чӣ вайрон шуд.",
      after: "Тамом шуд? «Кор тамом шуд»-ро пахш кунед ва акси ҳамон ҷойро баъд аз кор фиристед.\n\nДар ҷараён акс, овоз ва матн фиристодан мумкин, ҳама ба диспетчер меравад.",
    } as Record<Stage, string>,
    wantBefore: "Аввал акси ҷой пеш аз кор, бе он корро тамом кардан намешавад.",
    wantAfter: "Акси баъд аз корро интизорам. Фикратонро дигар кардед: «Бозгашт».",
    askSent: "Тайёр", added: "Илова шуд. Боз чизе бошад фиристед, ҳамаашро фиристодед: «Тайёр».", askEmpty: "Ҳоло чизе нарасид. Нависед, акс ё овоз фиристед.",
    needSent: "Диспетчер гирифт. Вақте ки бастанд, ба ин ҷо меояд.", held: "Кор мавқуф гузошта шуд, диспетчер сабабро мебинад. Баргаштед: «Корро идома медиҳем».",
    resumed: "Идома медиҳем. Диспетчер мебинад.",
    card: (no: number, what: string, where: string, homes: number, since: string, lead: boolean) =>
      `Супориши ${no}: ${what}\n${where}, ${homes} хонадон\nШикоятҳо аз соати ${since}.\n\n${lead ? "" : "Қайдҳоро сардори бригада мегузорад. "}Нуқта дар поён аст, онро дар навигатор кушодан мумкин.`,
    arrived: (at: string, m: number | null) => `Қайд шуд: соати ${at} дар ҷой, ${m == null ? "бе ҷойгиршавӣ" : `${m} м аз нуқта`}. Ҷойро пеш аз кор сурат гиред ва аксро ба ин ҷо фиристед.`,
    far: (m: number) => `Шумо ${m >= 1000 ? (m / 1000).toFixed(1) + " км" : m + " м"} аз нуқта дуред. Қайд шуд, диспетчер масофаро мебинад.`,
    already: "Қайди расидан аллакай ҳаст.",
    askCause: "Чӣ вайрон шуд?", askZone: "Чиро бастед?",
    zone: { 0: "Обро набастем", 150: "Қисми минтақа: хона ё маҳалла", 600: "Тамоми минтақа", 2000: "Бештар аз минтақа: ҳамсояҳо ё тамоми ноҳия" } as Record<number, string>,
    toldWide: "Бештар аз минтақа баста шуд: диспетчер инро гирифт ва ба минтақаҳои ҳамсоя худаш хабар медиҳад.",
    noShut: "Навиштем, обро набастед. Дар ҷараён акс, овоз ва матн фиристед. Тамом шуд: «Кор тамом шуд».",
    askEta: "Об кай мешавад?",
    hours: (h: number) => `Баъд аз ${h} соат`,
    tomorrow: "Пагоҳ то соати 10:00",
    told: (n: number) => `Сокинон сабаб ва мӯҳлатро гирифтанд: ${n} нафар дар бот. Акнун акс, овоз ва матнро дар ҷараёни кор фиристед. Тамом шуд: «Кор тамом шуд».`,
    working: "Супориш дар кор аст: акс, овоз ва матнро дар ҷараён фиристед.",
    logged: "Ба ҷараёни кор сабт шуд.",
    notStarted: "Сардори бригада ҳанӯз қайди «дар ҷой» нагузоштааст. Акс ва қайдҳо баъд аз он ба ҷараёни кор мераванд.",
    leadOnly: "Инро сардори бригада мекунад.",
    askAfter: "Акси баъд аз корро фиристед: ҳамон ҷой, бе вайронӣ.",
    handedIn: "Барои қабул ба диспетчер фиристодем. Қабул кунад ё баргардонад, ин ҷо менависем.",
    waitReview: "Кор дар назди диспетчер барои қабул аст. Агар баргардонад, менависем, ки чиро ислоҳ кунед.",
    askFoundPlace: "Нуқтаи вайрониро фиристед: тугма дар поён.",
    askFoundPhoto: "Акнун акси вайронӣ.",
    finishFirst: "Аввал наряди ҳозираро тамом кунед, баъд ин таъмирро гиред.",
    repairNow: "Наряди таъмир ба номи бригадаи шумо кушода шуд, диспетчер мебинад. Акси муоина ҳамчун акси пеш аз кор рафт.",
    foundOwn: "Дархост ба бригадаи шумо кушода шуд, диспетчер онро мебинад.",
    foundTaken: "Ин вайрониро бригадаи дигар таъмир мекунад, акси шуморо ба дархости он илова кардем.",
    foundQueued: "Дархост кушода шуд, диспетчер онро мебинад ва бригадаи озодро мефиристад. Супориши ҳозираи шумо бо шумо мемонад.",
    outside: "Дар наздикии ин нуқта минтақаҳои мо нестанд. Нуқтаро наздиктар боз фиристед.",
    left: "Шумо аз бригада баромадед. Бот боз барои сокин кор мекунад.",
    roster: (crew: string, people: string, link: string) => `${crew}\n\n${people}\n\nПайванди бригада, онро ба коргарон фиристед:\n${link}`,
    lead_: "сардор", remove: (n: string) => `Баровардан: ${n}`, removed: (n: string) => `${n} дигар дар бригада нест.`, kicked: "Сардори бригада шуморо аз бригада баровард.",
  },
};

const pick = (lang: Lang): L => (lang === "tg" ? "tg" : "ru");
type Button = "moved" | "here" | "hereNoGeo" | "found" | "done" | "changeEta" | "changeCause" | "team" | "need" | "resume" | "askSent" | "back";
type Stage = "take" | "go" | "before" | "cause" | "after";
const is = (text: string, key: Button) => T.ru[key] === text || T.tg[key] === text;
const say = (chat: number, text: string, markup?: unknown) => tg("sendMessage", { chat_id: chat, text, reply_markup: markup });
const inline = (rows: [string, string][][]) => ({ inline_keyboard: rows.map((r) => r.map(([text, callback_data]) => ({ text, callback_data }))) });
const metres = (aLat: number, aLng: number, bLat: number, bLng: number) =>
  Math.round(Math.hypot((aLng - bLng) * 87000, (aLat - bLat) * 111000));
const crewTitle = (id: string, name: string) => (name ? `${id}, ${name}` : id);
const crewLink = (code: string) => `https://t.me/${BOT}?start=crew_${code}`;
const nameOf = (from: Record<string, string> | undefined) => [from?.first_name, from?.last_name].filter(Boolean).join(" ") || "Рабочий";

const MEMBER = "chat_id, crew_id, role, name, awaiting, crews(name, invite_code)";
export const memberOf = (chat: number) => must<Member | null>(db.from("crew_members").select(MEMBER).eq("chat_id", chat).maybeSingle());
const setAwaiting = (m: Member, awaiting: string | null) => must(db.from("crew_members").update({ awaiting }).eq("chat_id", m.chat_id));
const langOf = async (chat: number) =>
  (await must<{ lang: Lang } | null>(db.from("subscribers").select("lang").eq("chat_id", chat).maybeSingle()))?.lang ?? "ru";

const JOB = "id, kind, state, opened_at, zone_m, cause, eta, crew_id, systems(id, name, district, lat, lng, households)";
// on hold while the last hold or resume entry of the job is a hold
const isHeld = async (jobId: number) => (await must<{ step: string }[]>(db.from("work_log").select("step").eq("incident_id", jobId)
  .in("step", ["hold", "resumed"]).order("created_at", { ascending: false }).limit(1)))[0]?.step === "hold";
const activeJob = (crewId: string) =>
  must<Job | null>(db.from("incidents").select(JOB).eq("crew_id", crewId).in("state", ["crew_sent", "on_site", "review"])
    .order("crew_sent_at").limit(1).maybeSingle());

function keyboard(m: Member, lang: Lang, job: Job | null, held = false) {
  const t = T[pick(lang)], inspect = INSPECT[pick(lang)].inspect;
  if (m.role !== "lead") return { keyboard: [[t.found, inspect]], resize_keyboard: true };
  // Telegram on a computer cannot send a location, so the lead can mark arrival without one and the dispatcher sees that
  if (job?.state === "crew_sent") return { keyboard: [[{ text: t.here, request_location: true }], [t.hereNoGeo], [t.found, inspect]], resize_keyboard: true };
  if (job?.state === "on_site" && held) return { keyboard: [[t.resume], [t.need]], resize_keyboard: true };
  if (job?.state === "on_site") return { keyboard: [[t.done], [t.changeEta, t.changeCause], [t.moved, t.need]], resize_keyboard: true };
  return { keyboard: [[t.found, inspect], [t.team]], resize_keyboard: true };
}

const stepsOf = async (jobId: number) =>
  new Set((await must<{ step: string }[]>(db.from("work_log").select("step").eq("incident_id", jobId))).map((w) => w.step));

// the one thing the lead does next, said as a plain request: take the job, arrive, photo before, cause and time, photo after
async function nextStage(job: Job): Promise<Stage> {
  const done = await stepsOf(job.id);
  return job.state === "crew_sent" ? (done.has("taken") ? "go" : "take")
    : !done.has("before") ? "before" : !job.cause || job.zone_m == null || (job.zone_m > 0 && !job.eta) ? "cause" : "after";
}
const stage = async (lang: Lang, job: Job) => T[pick(lang)].stages[await nextStage(job)];

export async function showJob(m: Member, lang: Lang) {
  const job = await activeJob(m.crew_id), t = T[pick(lang)];
  if (!job) return say(m.chat_id, t.free, keyboard(m, lang, null));
  if (job.state === "crew_sent") {
    const s = job.systems, lead = m.role === "lead", taken = (await stepsOf(job.id)).has("taken");
    const card = t.card(job.id, KIND[job.kind]?.[pick(lang)] ?? job.kind, `${s.name}, ${s.district}`, s.households, hhmm(job.opened_at), lead);
    await say(m.chat_id, lead ? `${card}\n\n${await stage(lang, job)}` : card, lead && !taken ? inline([[[t.take, `a:${job.id}`]]]) : undefined);
    return tg("sendLocation", { chat_id: m.chat_id, latitude: s.lat, longitude: s.lng, reply_markup: keyboard(m, lang, job) });
  }
  if (job.state === "review") return say(m.chat_id, t.waitReview, keyboard(m, lang, job));
  if (m.role !== "lead") return say(m.chat_id, t.working, keyboard(m, lang, job, await isHeld(job.id)));
  const next = await nextStage(job);
  await say(m.chat_id, t.stages[next], keyboard(m, lang, job, await isHeld(job.id)));
  if (next === "cause") return job.cause ? (job.zone_m == null ? askZone(m, lang, job.id) : askEta(m, lang, job.id)) : askCause(m, lang, job.id);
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

// t.me/<bot>?start=crew_<invite_code>: whoever opens the crew link first leads the crew, everyone after joins as a worker
export async function join(chat: number, code: string, from: Record<string, string>, lang: Lang) {
  const t = T[pick(lang)];
  const crew = await must<{ id: string; name: string; invite_code: string } | null>(
    db.from("crews").select("id, name, invite_code").eq("invite_code", code).maybeSingle());
  if (!crew) return say(chat, t.badCode);
  const name = nameOf(from), title = crewTitle(crew.id, crew.name);
  const lead = (await crewMembers(crew.id)).find((m) => m.role === "lead" && m.chat_id !== chat);
  await must(db.from("crew_members").upsert({ chat_id: chat, crew_id: crew.id, role: lead ? "member" : "lead", name, awaiting: null }));
  await tg("sendPhoto", { chat_id: chat, photo: cover("crew"), caption: lead ? t.member(title) : t.lead(title, crewLink(crew.invite_code)) });
  if (lead) await say(lead.chat_id, T[pick(await langOf(lead.chat_id))].joinedLead(name));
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
  return say(m.chat_id, t.roster(crewTitle(m.crew_id, m.crews.name), list, crewLink(m.crews.invite_code)),
    others.length ? inline(others.map((p) => [[t.remove(p.name), `r:${p.chat_id}`]] as [string, string][])) : undefined);
}

const askCause = (m: Member, lang: Lang, id: number) =>
  say(m.chat_id, T[pick(lang)].askCause, inline(CAUSES.map((c) => [[CAUSE[pick(lang)][c], `c:${id}:${c}`]])));
const askZone = (m: Member, lang: Lang, id: number) => {
  const t = T[pick(lang)];
  const button = (z: number) => [t.zone[z], `z:${id}:${z}`] as [string, string];
  return say(m.chat_id, t.askZone, inline(ZONES_M.map((n) => [button(n)])));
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

async function arrive(m: Member, lang: Lang, job: Job, spot: { lat: number; lng: number } | null) {
  const t = T[pick(lang)], at = new Date();
  const { lat, lng } = spot ?? job.systems, far = spot ? metres(lat, lng, job.systems.lat, job.systems.lng) : 0;
  await must(db.from("incidents").update({ state: "on_site", arrived_at: at.toISOString(), zone_lat: lat, zone_lng: lng, arrived_m: spot ? far : null })
    .eq("id", job.id).eq("state", "crew_sent"));
  if (!(await stepsOf(job.id)).has("taken")) await entry(m, job.id, "taken");
  await entry(m, job.id, "arrived", spot ? { lat, lng, note: `${far} м от точки` } : { note: "без геолокации" });
  await setAwaiting(m, "before");
  if (far > NEAR_M) await say(m.chat_id, t.far(far));
  return say(m.chat_id, t.arrived(hhmm(at), spot ? far : null), keyboard(m, lang, { ...job, state: "on_site" }));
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

// "Repair now" under a saved inspection: the fault becomes this crew's job, already on site, with the inspection photo as before
export async function repairNow(m: Member, lang: Lang, inspection: number) {
  const t = T[pick(lang)];
  if (m.role !== "lead") return say(m.chat_id, t.leadOnly);
  const busy = await activeJob(m.crew_id);
  if (busy) return say(m.chat_id, t.finishFirst, keyboard(m, lang, busy));
  const made = await jobFromInspection(inspection, "crew");
  if ("error" in made) return say(m.chat_id, made.error);
  const now = new Date().toISOString();
  await must(db.from("incidents").update({ crew_id: m.crew_id, state: "on_site", crew_sent_at: now, arrived_at: now, zone_lat: made.lat, zone_lng: made.lng, arrived_m: 0 })
    .eq("id", made.incident));
  await entry(m, made.incident, "taken");
  await entry(m, made.incident, "arrived", { lat: made.lat, lng: made.lng, note: "чинят сразу после осмотра" });
  if (made.photo) await entry(m, made.incident, "before", { photo: made.photo });
  await say(m.chat_id, t.repairNow);
  return made.photo ? askCause(m, lang, made.incident) : showJob(m, lang);
}

// after "hold" or "shut off a valve" every text, photo and voice message of the lead goes into that request until "Done"
const askKeyboard = (lang: Lang) => ({ keyboard: [[T[pick(lang)].askSent]], resize_keyboard: true });
async function addToAsk(m: Member, lang: Lang, job: Job, ask: Ask, msg: Record<string, any>) {
  const t = T[pick(lang)], photoId: string | undefined = msg.photo?.at(-1)?.file_id;
  const photo = photoId ? await keepFile(photoId, job.id, "jpg", "image/jpeg") : undefined;
  const voice = msg.voice ? await keepFile(msg.voice.file_id, job.id, "ogg", "audio/ogg") : undefined;
  const note = (msg.caption ?? msg.text ?? "").slice(0, 1000) || undefined;
  if (!photo && !voice && !note) return say(m.chat_id, t.askNeedNote[ask], askKeyboard(lang));
  await entry(m, job.id, ask, { photo, voice, note });
  return say(m.chat_id, t.added, askKeyboard(lang));
}

async function finishAsk(m: Member, lang: Lang, job: Job, ask: Ask) {
  const t = T[pick(lang)];
  const since = await must<{ created_at: string }[]>(db.from("work_log").select("created_at").eq("incident_id", job.id)
    .in("step", ask === "hold" ? ["resumed"] : ["shut"]).order("created_at", { ascending: false }).limit(1));
  let sent = db.from("work_log").select("photo").eq("incident_id", job.id).eq("step", ask);
  if (since[0]) sent = sent.gt("created_at", since[0].created_at);
  const entries = await must<{ photo: string | null }[]>(sent);
  if (!entries.length) return say(m.chat_id, t.askEmpty, askKeyboard(lang));
  // a hold or a valve request changes the job's course, so it carries a photo like every other change
  if (!entries.some((e) => e.photo)) return say(m.chat_id, t.askNoPhoto, askKeyboard(lang));
  await setAwaiting(m, null);
  return say(m.chat_id, ask === "hold" ? t.held : t.needSent, keyboard(m, lang, job, ask === "hold" || await isHeld(job.id)));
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

  if (awaiting.startsWith("insp")) return onInspectMessage(m, lang, awaiting, msg, () => showJob(m, lang));
  if (isInspectButton(text)) return listObjects(m, lang);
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
  if (awaiting === "moved" && job.state === "on_site") return moved(m, lang, job, msg);
  const leadAction = msg.location || ["hereNoGeo", "done", "changeEta", "changeCause", "need", "resume", "back"].some((k) => is(text, k as Button));
  if (leadAction && m.role !== "lead") return say(m.chat_id, t.leadOnly);
  if (msg.location || is(text, "hereNoGeo")) {
    if (job.state !== "crew_sent") return say(m.chat_id, t.already);
    return arrive(m, lang, job, msg.location ? { lat: msg.location.latitude, lng: msg.location.longitude } : null);
  }
  if (job.state !== "on_site") return m.role === "lead" ? showJob(m, lang) : say(m.chat_id, t.notStarted);
  if (is(text, "moved") && m.role === "lead") {
    await setAwaiting(m, "moved");
    return say(m.chat_id, t.askMoved, { keyboard: [[{ text: t.moved, request_location: true }], [t.back]], resize_keyboard: true, one_time_keyboard: true });
  }
  if (awaiting.startsWith("why:")) {
    if (!msg.text || msg.text.startsWith("/")) return say(m.chat_id, t.askWhy);
    await entry(m, job.id, "cause", { note: `${CAUSE.ru.other}: ${msg.text.slice(0, 300)}` });
    await setAwaiting(m, null);
    return afterCause(m, lang, job);
  }
  if (is(text, "need")) return say(m.chat_id, t.askNeed, inline(ASKS.map((a) => [[t.needs[a], `n:${job.id}:${a}`]] as [string, string][])));
  if (awaiting.startsWith("ask:") && is(text, "askSent")) return finishAsk(m, lang, job, awaiting.slice(4) as Ask);
  if (awaiting.startsWith("ask:") && !["resume", "done", "need"].some((k) => is(text, k as Button))) return addToAsk(m, lang, job, awaiting.slice(4) as Ask, msg);
  if (is(text, "resume")) {
    await entry(m, job.id, "resumed");
    return say(m.chat_id, t.resumed, keyboard(m, lang, job));
  }
  if (awaiting === "after" && is(text, "back")) {
    await setAwaiting(m, null);
    return say(m.chat_id, t.backToWork, keyboard(m, lang, job));
  }
  if (is(text, "done")) {
    if (!(await stepsOf(job.id)).has("before")) { await setAwaiting(m, "before"); return say(m.chat_id, t.wantBefore); }
    await setAwaiting(m, "after");
    return say(m.chat_id, t.askAfter, { keyboard: [[t.back]], resize_keyboard: true });
  }
  // the lead owes a photo before or after the work: anything else gets the same request back
  if (m.role === "lead" && (awaiting === "before" || awaiting === "after") && !photoId) {
    return say(m.chat_id, awaiting === "after" ? t.wantAfter : t.wantBefore);
  }
  if (is(text, "changeEta")) return askEta(m, lang, job.id);
  if (is(text, "changeCause")) return askCause(m, lang, job.id);
  return addToTimeline(m, lang, job, msg);
}

// a: the lead takes the job, c: cause, z: what was shut off, e: when the water comes back, n: a word to the dispatcher (each carries the incident id); r: remove a worker
export async function onCrewCallback(m: Member, lang: Lang, type: string, value: string) {
  const t = T[pick(lang)];
  if (m.role !== "lead") return say(m.chat_id, t.leadOnly);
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
  if (type === "a" && job?.crew_id === m.crew_id && job.state === "crew_sent") {
    if (!(await stepsOf(id)).has("taken")) await entry(m, id, "taken");
    return say(m.chat_id, `${t.taken}\n\n${await stage(lang, job)}`, keyboard(m, lang, job));
  }
  if (!job || job.crew_id !== m.crew_id || job.state !== "on_site") return showJob(m, lang);

  if (type === "n" && (ASKS as string[]).includes(choice)) {
    await setAwaiting(m, `ask:${choice}`);
    return say(m.chat_id, t.askNeedNote[choice as Ask], askKeyboard(lang));
  }
  if (type === "c" && (CAUSES as readonly string[]).includes(choice)) {
    await must(db.from("incidents").update({ cause: choice }).eq("id", id));
    if (choice === "other") {
      await setAwaiting(m, `why:${id}`);
      return say(m.chat_id, t.askWhy, { remove_keyboard: true });
    }
    await entry(m, id, "cause", { note: CAUSE.ru[choice as Cause] });
    return afterCause(m, lang, { ...job, cause: choice as Cause });
  }
  if (type === "z" && ZONES_M.includes(Number(choice))) {
    await must(db.from("incidents").update({ zone_m: Number(choice) }).eq("id", id));
    return Number(choice) ? askEta(m, lang, id) : say(m.chat_id, t.noShut, keyboard(m, lang, job));
  }
  if (type === "e" && job.cause) {
    const eta = etaOf(choice);
    await must(db.from("incidents").update({ eta: eta.toISOString() }).eq("id", id));
    await entry(m, id, "eta", { note: eta.toISOString() });
    const sent = await notify(job.systems.id, diagnosed(job.systems.name, job.cause, eta, Boolean(job.eta)));
    await log({ incident_id: id, step: "told", note: `причина и срок: ${sent}` });
    return say(m.chat_id, job.zone_m === WIDE_M ? `${t.told(sent)}\n\n${t.toldWide}` : t.told(sent), keyboard(m, lang, job));
  }
}

// after the cause: what was shut off and until when; with an eta known the residents hear the cause now
async function afterCause(m: Member, lang: Lang, job: Job) {
  const t = T[pick(lang)];
  if (job.zone_m == null) return askZone(m, lang, job.id);
  if (job.zone_m === 0) return say(m.chat_id, t.noShut, keyboard(m, lang, job));
  if (!job.eta) return askEta(m, lang, job.id);
  const sent = await notify(job.systems.id, diagnosed(job.systems.name, job.cause!, new Date(job.eta), true));
  await log({ incident_id: job.id, step: "told", note: `причина и срок: ${sent}` });
  return say(m.chat_id, job.zone_m === WIDE_M ? `${t.told(sent)}\n\n${t.toldWide}` : t.told(sent), keyboard(m, lang, job));
}

// the crew found the real break somewhere else: the job stays with the zone's residents, the work point moves
async function moved(m: Member, lang: Lang, job: Job, msg: Record<string, any>) {
  const t = T[pick(lang)], text: string = msg.text ?? "";
  if (is(text, "back")) { await setAwaiting(m, null); return say(m.chat_id, t.backToWork, keyboard(m, lang, job)); }
  if (msg.location) {
    const { latitude: lat, longitude: lng } = msg.location, far = metres(lat, lng, job.systems.lat, job.systems.lng);
    await must(db.from("incidents").update({ zone_lat: lat, zone_lng: lng }).eq("id", job.id));
    await entry(m, job.id, "moved", { lat, lng, note: `${far} м от адреса заявки` });
    await setAwaiting(m, null);
    return say(m.chat_id, t.movedOk(t.movedAt(far)), keyboard(m, lang, job));
  }
  if (!text || text.startsWith("/")) return say(m.chat_id, t.askMoved);
  const where = text.slice(0, 300);
  await entry(m, job.id, "moved", { note: where });
  await setAwaiting(m, null);
  return say(m.chat_id, t.movedOk(t.movedAddr(where)), keyboard(m, lang, job));
}
