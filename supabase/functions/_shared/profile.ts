// The bot's face in Telegram: the covers its first messages carry, and the profile photo and the text people see
// before they press Start. The images are served by the site, which is where the brand lives.
import { tg, tgForm } from "./work.ts";

const SITE = "https://pythonhack000.github.io/ob-hast/design/bot";
export const cover = (name: "hello" | "crew") => `${SITE}/${name}.png`;

const ABOUT = {
  tg: "Об нест, фишор паст, об лой аст ё дар кӯча об мерезад? Ба ин бот нависед: шикоят дарҳол дар харитаи диспетчери Водоканал пайдо мешавад, бот менависад, вақте ки об меояд. Душанбе ва деҳаҳои назди Кӯлоб.",
  ru: "Нет воды, слабый напор, мутная вода или течёт на улице? Напишите этому боту: жалоба сразу появится на карте диспетчера водоканала, а бот напишет, когда вода пойдёт. Душанбе и кишлаки у Куляба.",
  en: "No water, low pressure, cloudy water or a leak in the street? Tell this bot: the report shows up on the water utility dispatcher's map at once, and the bot writes when the water is back. Dushanbe and villages near Kulob.",
};
const SHORT = {
  tg: "Шикоят аз об: дарҳол дар харитаи диспетчер.",
  ru: "Жалоба на воду: сразу на карте диспетчера, бот напишет, когда вода пойдёт.",
  en: "Report a water problem: it lands on the dispatcher's map at once.",
};

// Telegram has no Tajik interface, so people without a Russian or English one get both Tajik and Russian
export async function setProfile() {
  const form = new FormData();
  form.append("photo", JSON.stringify({ type: "static", photo: "attach://avatar" }));
  form.append("avatar", await fetch(`${SITE}/avatar.png`).then((r) => r.blob()), "avatar.png");
  const calls = [
    ["photo", tgForm("setMyProfilePhoto", form)],
    ["about", tg("setMyDescription", { description: `${ABOUT.tg}\n\n${ABOUT.ru}` })],
    ["about ru", tg("setMyDescription", { description: ABOUT.ru, language_code: "ru" })],
    ["about en", tg("setMyDescription", { description: ABOUT.en, language_code: "en" })],
    ["short", tg("setMyShortDescription", { short_description: `${SHORT.tg} ${SHORT.ru}`.slice(0, 120) })],
    ["short ru", tg("setMyShortDescription", { short_description: SHORT.ru, language_code: "ru" })],
    ["short en", tg("setMyShortDescription", { short_description: SHORT.en, language_code: "en" })],
  ] as const;
  const done = await Promise.all(calls.map(async ([what, call]) => ({ what, ok: (await call).ok as boolean, why: (await call).description as string | undefined })));
  return { ok: done.every((d) => d.ok), done };
}
