BEGIN;
LOCK TABLE ticket, "user", network_engineer IN ACCESS EXCLUSIVE MODE;

CREATE TYPE user_type AS ENUM ('soldier', 's6');
ALTER TABLE "user"
    ADD COLUMN user_type user_type NOT NULL DEFAULT 'soldier',
    ADD UNIQUE (id, user_type);

-- Allocate new IDs independently of the old engineer sequence. A duplicate
-- non-null dodid aborts the transaction so conflicting identities can be reviewed.
CREATE TEMP TABLE engineer_ids (
    old_id integer PRIMARY KEY,
    new_id integer UNIQUE NOT NULL
) ON COMMIT DROP;

DO $$
DECLARE
    engineer network_engineer%ROWTYPE;
    new_user_id integer;
BEGIN
    FOR engineer IN SELECT * FROM network_engineer ORDER BY id LOOP
        INSERT INTO "user" (name, dodid, grade, user_type)
        VALUES (engineer.name, engineer.dodid, engineer.grade, 's6')
        RETURNING id INTO new_user_id;

        INSERT INTO engineer_ids VALUES (engineer.id, new_user_id);
    END LOOP;
END $$;

ALTER TABLE ticket DROP CONSTRAINT ticket_assigned_engineer_fkey;
UPDATE ticket AS t SET assigned_engineer = m.new_id
FROM engineer_ids AS m WHERE t.assigned_engineer = m.old_id;

ALTER TABLE ticket
    ADD COLUMN engineer_type user_type GENERATED ALWAYS AS ('s6'::user_type) STORED,
    ADD FOREIGN KEY (assigned_engineer, engineer_type) REFERENCES "user"(id, user_type);

DROP TABLE network_engineer;
COMMIT;
