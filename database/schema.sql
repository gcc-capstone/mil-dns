CREATE TYPE grade AS ENUM (
    'E1', 'E2', 'E3', 'E4', 'E5',
    'E6', 'E7', 'E8', 'E9',
    'O1', 'O2', 'O3', 'O4', 'O5',
    'O6', 'O7', 'O8', 'O9', 'O10',
    'WO1', 'WO2', 'WO3', 'WO4', 'WO5'
);

CREATE TYPE status AS ENUM (
    'online',
    'offline',
    'online - active ticket'
);

CREATE TYPE device_type AS ENUM (
    'laptop',
    'phone',
    'drone',
    'switch'
);

CREATE TYPE ticket_type AS ENUM (
    'problem',
    'new_device',
    'miscellaneous'
);

CREATE TYPE priority AS ENUM (
    'urgent',
    'preferred',
    'routine'
);


CREATE TABLE "user" (
    id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    name VARCHAR,
    dodid BIGINT UNIQUE,
    grade grade
);

CREATE TABLE network_admin (
    id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    name VARCHAR,
    dodid BIGINT UNIQUE,
    grade grade
);

CREATE TABLE device (
    id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    device_name VARCHAR,
    ipaddr_v4 INET NOT NULL,
    ipaddr_v6 INET,
    status status,
    device_type device_type,
    location VARCHAR,

    CHECK (family(ipaddr_v4) = 4),
    CHECK (family(ipaddr_v6) = 6)
);

CREATE TABLE ticket (
    id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,

    user_id INTEGER NOT NULL REFERENCES "user"(id),
    device_id INTEGER REFERENCES device(id),
    assigned_admin INTEGER REFERENCES network_admin(id),

    title VARCHAR,
    ticket_type ticket_type,
    priority priority,
    description VARCHAR,

    deadline TIMESTAMPTZ,
    time_created TIMESTAMPTZ DEFAULT NOW(),

    resolution_note VARCHAR,
    time_resolved TIMESTAMPTZ
);

CREATE TABLE device_user_assignment (
    device_assigned INTEGER REFERENCES device(id),
    user_assigned INTEGER REFERENCES "user"(id),

    PRIMARY KEY (device_assigned, user_assigned)
);

CREATE TABLE domain_name (
    device_id INTEGER UNIQUE REFERENCES device(id),
    hostname VARCHAR PRIMARY KEY,
    upstream_domain VARCHAR REFERENCES domain_name(hostname)
);

