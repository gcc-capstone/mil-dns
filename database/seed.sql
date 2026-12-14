-- Optional sample data for local development. Run after schema.sql:
--   psql -h localhost -U fdns -d fdns -v ON_ERROR_STOP=1 --single-transaction -f database/seed.sql
--
-- The first user gets id 1, which the backend uses as the ticket owner when a
-- request has no user_id (auth is not implemented yet).

INSERT INTO "user" (name, dodid, grade) VALUES
    ('Tim',  1000000001, 'E5'),
    ('Matt', 1000000002, 'E4');

INSERT INTO device (device_name, ipaddr_v4, status, device_type, location) VALUES
    ('drone1',        '192.168.1.10', 'online', 'drone',  'Field A'),
    ('James''s Phone', '192.168.1.20', 'online', 'phone',  'Field A'),
    ('Cole''s Laptop', '192.168.1.30', 'online', 'laptop', 'Field A');

INSERT INTO domain_name (device_id, hostname)
SELECT id, hostname
FROM device
JOIN (VALUES
    ('192.168.1.10'::inet, 'drone1.frontline.local'),
    ('192.168.1.20'::inet, 'jphone.frontline.local'),
    ('192.168.1.30'::inet, 'claptop.frontline.local')
) AS names (ip, hostname) ON device.ipaddr_v4 = names.ip;

INSERT INTO device_user_assignment (device_assigned, user_assigned)
SELECT device.id, "user".id
FROM device
JOIN (VALUES
    ('192.168.1.10'::inet, 'Tim'),
    ('192.168.1.20'::inet, 'Matt'),
    ('192.168.1.30'::inet, 'Tim')
) AS assignments (ip, engineer) ON device.ipaddr_v4 = assignments.ip
JOIN "user" ON "user".name = assignments.engineer;

INSERT INTO network_engineer (name, dodid, grade) VALUES
    ('Cole',     2000000001, 'S6'),
    ('Isaiah',   2000000002, 'S6')
ON CONFLICT (dodid) DO NOTHING;