-- Run against a disposable database with the project schema and sample data.
BEGIN;
DO $$
DECLARE
    soldier_id integer;
    engineer_id integer;
BEGIN
    SELECT id INTO STRICT soldier_id FROM "user"
    WHERE dodid = 1000000001 AND user_type = 'soldier';
    SELECT id INTO STRICT engineer_id FROM "user"
    WHERE dodid = 2000000001 AND user_type = 's6';

    INSERT INTO ticket (user_id, assigned_engineer)
    VALUES (soldier_id, NULL), (soldier_id, engineer_id);

    BEGIN
        INSERT INTO ticket (user_id, assigned_engineer) VALUES (soldier_id, soldier_id);
        RAISE EXCEPTION 'A soldier was accepted as an engineer';
    EXCEPTION WHEN foreign_key_violation THEN
        NULL;
    END;

    BEGIN
        UPDATE "user" SET user_type = 'soldier' WHERE id = engineer_id;
        RAISE EXCEPTION 'An assigned engineer was demoted';
    EXCEPTION WHEN foreign_key_violation THEN
        NULL;
    END;
END $$;
ROLLBACK;
