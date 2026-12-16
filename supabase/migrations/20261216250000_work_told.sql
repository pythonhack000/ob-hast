-- what the bot sent to residents, and to how many, goes into the job's history
alter type work_step add value if not exists 'told';
