// Everything the bot says, in the three languages a resident can pick.
export type Lang = "tg" | "ru" | "en";
export const LANGS: Lang[] = ["tg", "ru", "en"];
export const LANG_NAMES: Record<Lang, string> = { tg: "Тоҷикӣ", ru: "Русский", en: "English" };
export const PICK_LANG = "Салом. Ин боти «Об ҳаст?»: вақте ки об нест, фишор паст аст ё об лой аст, ба ин ҷо нависед. Диспетчер инро дарҳол дар харита мебинад. Забонро интихоб кунед.\n\nСалом. Это бот «Об ҳаст?»: когда нет воды, слабый напор или вода мутная, пишите сюда. Диспетчер сразу видит это на карте. Выберите язык.\n\nSalom. This is the «Об ҳаст?» bot: when the water is gone, the pressure is low or the water is cloudy, write here. The dispatcher sees it on the map at once. Choose a language.";

export const KINDS = ["no_water", "low_pressure", "dirty_water", "leak", "water_back"] as const;

type Texts = {
  hello: string; findMe: string; pickManually: string; language: string;
  yourDistrict: string; village: string; yourVillage: string; zones: (d: string) => string;
  villagePrefix: string; address: (where: string, change: string) => string; outside: string;
  issues: Record<(typeof KINDS)[number], string>; changePlace: string; sendPoint: string;
  photo: string; photoAsk: string; pointAsk: string; atHome: string; whatAsk: string; what: Record<"leak" | "dirty_water" | "other", string>;
  commentAsk: string; noComment: string; cancel: string; sentWithPhoto: string; noPhotoYet: string; noPointYet: string;
  thanksWater: string; noWaterNoted: string; fallback: string; failed: string; crewLeft: (t: string) => string; willWrite: string;
  replies: Record<(typeof KINDS)[number] | "other", (n: number, place: string) => string>;
};

export const T: Record<Lang, Texts> = {
  tg: {
    hello: "Салом. Ин ҷо менависед, вақте ки об қатъ шуд, фишор паст шуд ё об лой аст. Диспетчер инро дар харита мебинад, мо ба шумо менависем, вақте ки об меояд.\n\nАввал суроға: тугмаи поёнро пахш кунед, бот микроноҳияи шуморо худаш меёбад.",
    findMe: "Маро аз рӯи ҷойгиршавӣ ёбед",
    pickManually: "Ноҳияро худам интихоб мекунам",
    language: "Забон · Язык · Language",
    yourDistrict: "Ноҳияи шумо:",
    village: "Деҳа дар назди Кӯлоб",
    yourVillage: "Деҳаи шумо:",
    zones: (d) => `${d}: микроноҳия ё кӯчаи наздиктарин`,
    villagePrefix: "деҳаи",
    address: (where, change) => `Суроғаи шумо: ${where}. Агар нодуруст бошад, «${change}»-ро пахш кунед.\n\nОб чӣ хел аст?`,
    outside: "Дар наздикии ин нуқта мо ҳоло кор намекунем: танҳо Душанбе ва деҳаҳои назди Кӯлоб.",
    issues: { no_water: "Об нест", low_pressure: "Фишор паст", dirty_water: "Оби лой", leak: "Дар кӯча об мерезад", water_back: "Об омад" },
    changePlace: "Иваз кардани суроға",
    sendPoint: "Фиристодани нуқта",
    photo: "Акси мушкил",
    photoAsk: "Ҷойро сурат гиред ва аксро ба ин ҷо фиристед. Аксро диспетчер ва ҳама дар харита мебинанд: рӯи одамон ва рақами мошинҳоро сурат нагиред.",
    pointAsk: "Акнун нуқтаро фиристед: тугма дар поён. Агар мушкил дар назди хонаатон бошад, «Аз рӯи суроғаи ман»-ро пахш кунед.",
    atHome: "Аз рӯи суроғаи ман",
    whatAsk: "Дар акс чӣ аст?",
    what: { leak: "Дар кӯча об мерезад", dirty_water: "Оби лой", other: "Дигар" },
    commentAsk: "Бо ду сухан нависед, ки чӣ шуд. Бо овоз ҳам мумкин.",
    noComment: "Бе шарҳ",
    cancel: "Бекор кардан",
    sentWithPhoto: "Акс, нуқта ва шарҳ дар назди диспетчер ва дар харита ҳастанд.",
    noPhotoYet: "Аввал аксро фиристед ё «Бекор кардан»-ро пахш кунед.",
    noPointYet: "Нуқтаро бо тугма дар поён фиристед ё «Аз рӯи суроғаи ман»-ро пахш кунед.",
    thanksWater: "Ташаккур, ба диспетчер расид.",
    noWaterNoted: "Қайд кардем. Агар бисёриҳо ҳамин тавр гӯянд, бригада бармегардад.",
    fallback: "Тугмаи поёнро пахш кунед: ҳамин тавр шикоят фавран ба харитаи диспетчер мерасад.",
    failed: "Дар тарафи мо чизе вайрон шуд, шикоят сабт нашуд. Баъд аз як дақиқа боз кӯшиш кунед.",
    crewLeft: (t) => `Бригада соати ${t} баромад.`,
    willWrite: "Вақте ки диспетчер дархостро пӯшад, ба ин ҷо менависем.",
    replies: {
      no_water: (n, p) => n > 1 ? `Қайд кардем. Дар минтақаи ${p} инро аллакай ${n} ҳамсоя навиштаанд, диспетчер онро дар харита мебинад.`
        : `Қайд кардем. Шумо дар минтақаи ${p} аввалин ҳастед, диспетчер онро аллакай дар харита мебинад.`,
      low_pressure: (n) => `Фишори пастро қайд кардем${n > 1 ? `, бо шумо ${n} шикоят` : ""}. Агар об то ошёнаи шумо намерасад, рақами ошёнаро бо паёми навбатӣ нависед.`,
      dirty_water: () => "Қайд кардем. Оби ҷӯмракро ҷӯшонида нӯшед. Агар аз минтақа намуна гиранд, натиҷаро менависем.",
      leak: () => "Ҷойро қайд кардем. Бригада ба худи ҳамин ҷой меравад, на ба суроғае, ки бо телефон гуфтанд. Ташаккур.",
      water_back: () => "Ташаккур, қайд кардем, ки об ҳаст. Ин ба диспетчер кӯмак мекунад, ки дархостро зудтар пӯшад.",
      other: (_, p) => `Қайд кардем. Диспетчер мушкилро дар минтақаи ${p} мебинад.`,
    },
  },
  ru: {
    hello: "Салом. Сюда пишут, когда пропала вода, упал напор или вода мутная. Диспетчер видит это на карте, а мы пишем вам, когда вода пойдёт.\n\nСначала адрес: нажмите кнопку внизу, бот сам найдёт ваш микрорайон.",
    findMe: "Найти меня по геолокации",
    pickManually: "Выбрать район вручную",
    language: "Забон · Язык · Language",
    yourDistrict: "Ваш район:",
    village: "Кишлак у Куляба",
    yourVillage: "Ваш кишлак:",
    zones: (d) => `${d}: ваш микрорайон или ближайшая улица`,
    villagePrefix: "кишлак",
    address: (where, change) => `Ваш адрес: ${where}. Если не так, нажмите «${change}».\n\nЧто с водой?`,
    outside: "Рядом с этой точкой мы пока не работаем: только Душанбе и кишлаки у Куляба.",
    issues: { no_water: "Воды нет", low_pressure: "Слабый напор", dirty_water: "Мутная вода", leak: "Течёт на улице", water_back: "Вода пошла" },
    changePlace: "Сменить адрес",
    sendPoint: "Отправить точку",
    photo: "Фото проблемы",
    photoAsk: "Сфотографируйте место и отправьте фото сюда. Фото увидят диспетчер и все на карте: не снимайте лица людей и номера машин.",
    pointAsk: "Теперь отправьте точку: кнопка внизу. Если проблема у вашего дома, нажмите «По моему адресу».",
    atHome: "По моему адресу",
    whatAsk: "Что на фото?",
    what: { leak: "Течёт на улице", dirty_water: "Мутная вода", other: "Другое" },
    commentAsk: "Напишите в двух словах, что случилось. Можно голосом.",
    noComment: "Без комментария",
    cancel: "Отмена",
    sentWithPhoto: "Фото, точка и комментарий у диспетчера и на карте.",
    noPhotoYet: "Сначала отправьте фото или нажмите «Отмена».",
    noPointYet: "Отправьте точку кнопкой внизу или нажмите «По моему адресу».",
    thanksWater: "Спасибо, передали диспетчеру.",
    noWaterNoted: "Записали. Если так скажет большинство, бригада вернётся.",
    fallback: "Нажмите кнопку внизу: так жалоба сразу попадёт на карту диспетчера.",
    failed: "Что-то сломалось на нашей стороне, жалоба не записалась. Попробуйте ещё раз через минуту.",
    crewLeft: (t) => `Бригада выехала в ${t}.`,
    willWrite: "Когда диспетчер закроет заявку, мы напишем сюда.",
    replies: {
      no_water: (n, p) => n > 1 ? `Записали. В зоне ${p} об этом уже написали ${n} соседей, диспетчер видит её на карте.`
        : `Записали. Вы первый в зоне ${p}, диспетчер уже видит её на карте.`,
      low_pressure: (n) => `Записали слабый напор${n > 1 ? `, вместе с вами ${n} жалоб` : ""}. Если вода не доходит до вашего этажа, напишите номер этажа следующим сообщением.`,
      dirty_water: () => "Записали. Пока не пейте воду из-под крана без кипячения. Если в зоне возьмут пробу, мы напишем результат.",
      leak: () => "Записали точку. Бригада поедет к месту, а не к адресу из звонка. Спасибо.",
      water_back: () => "Спасибо, отметили, что вода есть. Это помогает диспетчеру закрыть заявку быстрее.",
      other: (_, p) => `Записали. Диспетчер видит проблему в зоне ${p}.`,
    },
  },
  en: {
    hello: "Salom. Write here when the water is gone, the pressure drops or the water is cloudy. The dispatcher sees it on the map, and we message you when the water is back.\n\nFirst your address: tap the button below and the bot finds your neighbourhood.",
    findMe: "Find me by location",
    pickManually: "Pick the district myself",
    language: "Забон · Язык · Language",
    yourDistrict: "Your district:",
    village: "A village near Kulob",
    yourVillage: "Your village:",
    zones: (d) => `${d}: your block or the nearest street`,
    villagePrefix: "village",
    address: (where, change) => `Your address: ${where}. If that is wrong, tap «${change}».\n\nHow is the water?`,
    outside: "We do not cover this spot yet: only Dushanbe and the villages near Kulob.",
    issues: { no_water: "No water", low_pressure: "Low pressure", dirty_water: "Cloudy water", leak: "Leak in the street", water_back: "Water is back" },
    changePlace: "Change address",
    sendPoint: "Send the spot",
    photo: "Photo of a problem",
    photoAsk: "Take a photo of the spot and send it here. The dispatcher and everyone on the map will see it: keep faces and car plates out of the shot.",
    pointAsk: "Now send the spot: the button below. If the problem is at your building, tap «At my address».",
    atHome: "At my address",
    whatAsk: "What is in the photo?",
    what: { leak: "Leak in the street", dirty_water: "Cloudy water", other: "Something else" },
    commentAsk: "Say in a few words what happened. A voice message works too.",
    noComment: "No comment",
    cancel: "Cancel",
    sentWithPhoto: "The photo, the spot and your comment are with the dispatcher and on the map.",
    noPhotoYet: "Send the photo first, or tap «Cancel».",
    noPointYet: "Send the spot with the button below, or tap «At my address».",
    thanksWater: "Thanks, the dispatcher has it.",
    noWaterNoted: "Noted. If most people say the same, the crew comes back.",
    fallback: "Tap a button below: that way the complaint lands on the dispatcher's map right away.",
    failed: "Something broke on our side and the complaint was not saved. Please try again in a minute.",
    crewLeft: (t) => `A crew left at ${t}.`,
    willWrite: "We will write here when the dispatcher closes it.",
    replies: {
      no_water: (n, p) => n > 1 ? `Got it. ${n} neighbours in ${p} have reported this, the dispatcher sees it on the map.`
        : `Got it. You are the first in ${p}, the dispatcher already sees it on the map.`,
      low_pressure: (n) => `Low pressure noted${n > 1 ? `, ${n} complaints with yours` : ""}. If the water does not reach your floor, send the floor number next.`,
      dirty_water: () => "Got it. Boil tap water before drinking. If the zone is sampled, we will send the result.",
      leak: () => "Spot saved. The crew goes to this exact place, not to an address from a phone call. Thank you.",
      water_back: () => "Thanks, noted that the water is on. It helps the dispatcher close the case sooner.",
      other: (_, p) => `Got it. The dispatcher sees the problem in ${p}.`,
    },
  },
};

// a button press is matched in any language, since the keyboard may be older than the last language switch
export function kindOf(text: string) {
  for (const lang of LANGS) for (const kind of KINDS) if (T[lang].issues[kind] === text) return kind;
  return null;
}
export const isAny = (text: string, key: "changePlace" | "pickManually" | "language" | "photo" | "atHome" | "noComment" | "cancel") => LANGS.some((l) => T[l][key] === text);
