// The bot's face in Telegram: the covers its first messages carry, and the profile photo and the text people see
// before they press Start. The images are served by the site, which is where the brand lives.
import { tg, tgForm } from "./work.ts";

const SITE = "https://pythonhack000.github.io/ob-hast/design/bot";
export const cover = (name: "hello" | "crew") => `${SITE}/${name}.png`;

// Telegram caps the description at 512 characters, so each language gets one sentence
const ABOUT = [
  "Об нест, фишор паст ё об лой аст? Ба ин бот нависед: шикоят дарҳол дар харитаи диспетчери Водоканал пайдо мешавад.",
  "Нет воды, слабый напор или вода мутная? Напишите боту: жалоба сразу появится на карте диспетчера водоканала.",
  "No water, low pressure or cloudy water? Tell the bot: the report shows up on the water utility dispatcher's map at once.",
].join("\n\n");
const SHORT = "Шикоят аз об · Жалоба на воду · Report a water problem";

// everyone sees Tajik, Russian and English together, whatever language their Telegram is in; an empty text for a language
// removes the separate one set for it before
export async function setProfile() {
  const form = new FormData();
  form.append("photo", JSON.stringify({ type: "static", photo: "attach://avatar" }));
  form.append("avatar", await fetch(`${SITE}/avatar.png`).then((r) => r.blob()), "avatar.png");
  const calls = [
    ["photo", tgForm("setMyProfilePhoto", form)],
    ["about", tg("setMyDescription", { description: ABOUT })],
    ["short", tg("setMyShortDescription", { short_description: SHORT })],
    ...["ru", "en"].flatMap((code) => [
      [`about ${code}`, tg("setMyDescription", { description: "", language_code: code })],
      [`short ${code}`, tg("setMyShortDescription", { short_description: "", language_code: code })],
    ] as const),
  ] as const;
  const done = await Promise.all(calls.map(async ([what, call]) => ({ what, ok: (await call).ok as boolean, why: (await call).description as string | undefined })));
  return { ok: done.every((d) => d.ok), done };
}
