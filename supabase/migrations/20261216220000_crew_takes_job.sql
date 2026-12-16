-- the lead confirms a job was seen before driving out, so the dispatcher knows it reached a person
alter type work_step add value if not exists 'taken';
