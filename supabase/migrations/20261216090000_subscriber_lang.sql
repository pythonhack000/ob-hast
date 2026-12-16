-- The language the resident picked in the bot: Tajik, Russian or English.
alter table subscribers add column lang text not null default 'ru' check (lang in ('tg', 'ru', 'en'));
