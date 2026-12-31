-- Re-run safely under the same role the future API will use.
\set ON_ERROR_STOP on
BEGIN;
SET LOCAL ROLE workout_app;
DO $$
DECLARE
  expected integer := CASE WHEN (SELECT max(version) FROM workout.schema_migrations)>=3 THEN 356 ELSE 348 END;
  a text := 'verify-' || gen_random_uuid()::text;
  b text := a || '-other';
  sample jsonb := '{"id":"test-session","version":1,"name":"Test","status":"completed",
    "exercises":[{"id":"e1","exercise_id":"test-ex","name":"Test exercise","sets":[
      {"id":"s1","type":"normal","reps":5,"completed":true,"effort":{"scale":"rir","value":1.5},
       "setup":{"equipment_id":"machine-1","confirmed":true,"adjustments":[{"id":"seat","value":3}]}},
      {"id":"s2","type":"normal","reps":2,"completed":false}]}]}';
BEGIN
  IF NOT EXISTS (SELECT 1 FROM workout.schema_migrations WHERE version=1) THEN
    RAISE EXCEPTION 'Missing schema version';
  END IF;
  IF (SELECT count(*) FROM workout.exercise_catalogue) <> expected THEN
    RAISE EXCEPTION 'Unexpected exercise catalogue size';
  END IF;
  INSERT INTO workout.accounts(id,name,kind) VALUES(a,'Disposable verification','demo'),(b,'Other','real');
  INSERT INTO workout.workspaces(account_id,generation) VALUES(a,1),(a,2),(b,1);
  IF (SELECT max(version) FROM workout.schema_migrations)>=4 THEN
    INSERT INTO workout.device_sessions(account_id,generation,credential_hash,label,client)
        VALUES(b,1,b,'Verification','web');
    UPDATE workout.accounts SET active=false WHERE id=b;
    IF EXISTS(SELECT FROM workout.device_sessions WHERE account_id=b) THEN
      RAISE EXCEPTION 'Account suspension did not invalidate device access';
    END IF;
    UPDATE workout.accounts SET active=true WHERE id=b;
  END IF;
  PERFORM workout.seed_workspace(a,1);
  PERFORM workout.seed_workspace(a,1);
  IF (SELECT count(*) FROM workout.entities WHERE account_id=a AND kind='exercise') <> expected THEN
    RAISE EXCEPTION 'Workspace catalogue seed failed';
  END IF;
  -- Identical client IDs can exist in different accounts and generations.
  INSERT INTO workout.entities(account_id,generation,kind,id,version,updated_at,snapshot)
  VALUES(a,1,'session','test-session',1,now(),sample),
        (a,2,'session','test-session',1,now(),sample || '{"status":"active"}'::jsonb),
        (b,1,'session','test-session',1,now(),sample || '{"status":"active"}'::jsonb);
  IF (SELECT count(*) FROM workout.completed_workout_sets WHERE account_id IN (a,b)) <> 1
     OR NOT EXISTS (SELECT 1 FROM workout.completed_workout_sets
                    WHERE account_id=a AND generation=1 AND reps=5 AND effort_value=1.5)
     OR (SELECT count(*) FROM workout.completed_workout_setup_values
         WHERE account_id=a AND generation=1 AND adjustment_id='seat') <> 1 THEN
    RAISE EXCEPTION 'Incorrect completed sets or equipment context';
  END IF;
  INSERT INTO workout.mutation_log(account_id,generation,op_id,payload_hash,kind,entity_id,response)
  VALUES(a,1,'op1','test','session','test-session',sample);
  BEGIN
    INSERT INTO workout.mutation_log(account_id,generation,op_id,payload_hash,kind,entity_id,response)
    VALUES(a,1,'op1','test','session','test-session',sample);
    RAISE EXCEPTION 'Duplicate operation was accepted';
  EXCEPTION WHEN unique_violation THEN NULL;
  END;
END $$;
ROLLBACK;
SELECT 'OK' AS verification, count(*) AS catalogue_exercises FROM workout.exercise_catalogue;
