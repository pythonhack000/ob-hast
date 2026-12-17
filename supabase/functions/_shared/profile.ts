// The bot's face in Telegram: the covers its first messages carry, and the profile photo and the text people see
// before they press Start. The images are served by the site, which is where the brand lives.
import { tg, tgForm } from "./work.ts";

const SITE = "https://pythonhack000.github.io/ob-hast/design/bot";
export const cover = (name: "hello" | "crew") => `${SITE}/${name}.png`;

const ABOUT = {
  tg: "Об нест, фишор паст, об лой аст ё дар кӯча об мерезад? Ба ин бот нависед: шикоят дарҳол дар харитаи диспетчери Водоканал пайдо мешавад, бот менависад, вақте ки об меояд. Душанбе ва деҳаҳои назди Кӯлоб.",
  ru: "Нет воды, слабый напор, мутная вода или течёт на улице? Напишите этому боту: жалоба сразу появится на карте диспетчера водоканала, а бот напишет, когда вода пойдёт. Душанбе и кишлаки у Куляба.",
};
const SHORT = {
  tg: "Шикоят аз об: дарҳол дар харитаи диспетчер.",
  ru: "Жалоба на воду: сразу на карте диспетчера, бот напишет, когда вода пойдёт.",
};

// everyone sees Tajik and Russian together, whatever language their Telegram is in; an empty text for a language
// removes the separate one set for it before
export async function setProfile() {
  const form = new FormData();
  form.append("photo", JSON.stringify({ type: "static", photo: "attach://avatar" }));
  form.append("avatar", await fetch(`${SITE}/avatar.png`).then((r) => r.blob()), "avatar.png");
  const calls = [
    ["photo", tgForm("setMyProfilePhoto", form)],
    ["about", tg("setMyDescription", { description: `${ABOUT.tg}\n\n${ABOUT.ru}` })],
    ["short", tg("setMyShortDescription", { short_description: `${SHORT.tg} ${SHORT.ru}` })],
    ...["ru", "en"].flatMap((code) => [
      [`about ${code}`, tg("setMyDescription", { description: "", language_code: code })],
      [`short ${code}`, tg("setMyShortDescription", { short_description: "", language_code: code })],
    ] as const),
  ] as const;
  const done = await Promise.all(calls.map(async ([what, call]) => ({ what, ok: (await call).ok as boolean, why: (await call).description as string | undefined })));
  return { ok: done.every((d) => d.ok), done };
}
