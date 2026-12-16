-- A metering zone of the city network (a microdistrict or a block named after its street).
-- Kept in its own migration: a new enum value cannot be used in the transaction that adds it.
alter type system_kind add value if not exists 'city_zone';
