-- Anything a resident can photograph that is not a leak or dirty water.
alter type report_kind add value if not exists 'other';
