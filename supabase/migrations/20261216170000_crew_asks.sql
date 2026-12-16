-- the lead can put the job on hold or ask the dispatcher to shut a valve; the dispatcher answers that it is shut
alter type work_step add value if not exists 'hold';
alter type work_step add value if not exists 'resumed';
alter type work_step add value if not exists 'shutoff';
alter type work_step add value if not exists 'shut';
