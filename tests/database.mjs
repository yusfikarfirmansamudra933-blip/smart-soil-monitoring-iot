import { PGlite } from "@electric-sql/pglite";
import fs from "node:fs";
import assert from "node:assert/strict";
const db = new PGlite();
try {
  await db.exec(`create role anon; create role authenticated; create role service_role; create schema auth;
create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('test.uid',true),'')::uuid$$;
create table auth.users(id uuid primary key, email text, raw_user_meta_data jsonb, created_at timestamptz default now(), last_sign_in_at timestamptz, email_confirmed_at timestamptz);
grant usage on schema auth to authenticated;`);
  for (const file of fs
    .readdirSync("supabase/migrations")
    .filter((f) => f.endsWith(".sql"))
    .sort()) {
    console.log(file);
    if (file.endsWith("free_community_access.sql")) {
      await db.exec(
        "insert into auth.users(id,email) values(gen_random_uuid(),'legacy@example.invalid');insert into soil_devices(device_id,api_key,claim_pin,owner_user_id,subscription_plan,pro_expires_at) values('LEGACY',repeat('x',36),'123456',(select id from auth.users),'pro',now()-interval '1 day');insert into soil_device_configs(device_id,ph_cal_offset) values('LEGACY',0.7);insert into soil_telemetry(device_id,ts) values('LEGACY',now()-interval '15 days')"
      );
      const related = () =>
        db.query(
          "select to_jsonb(c) config,to_jsonb(t) sample,to_jsonb(p) profile from soil_device_configs c join soil_telemetry t using(device_id) cross join soil_user_profiles p where c.device_id='LEGACY'"
        );
      const snapshot = (await related()).rows;
      assert.equal(snapshot.length, 1);
      const before = await db.query(
        "select to_jsonb(d)-'subscription_plan'-'pro_expires_at' as v from soil_devices d order by device_id"
      );
      const migration = fs.readFileSync("supabase/migrations/" + file, "utf8");
      await db.exec(migration);
      await db.exec(migration);
      assert.deepEqual(
        (await db.query("select to_jsonb(d) as v from soil_devices d order by device_id")).rows,
        before.rows
      );
      assert.equal(
        (await db.query("select count(*)::int n from soil_archive.legacy_device_access")).rows[0].n,
        before.rows.length
      );
      assert.equal(
        (
          await db.query(
            "select to_regprocedure('public.admin_extend_soil_subscription(text,integer)') as f"
          )
        ).rows[0].f,
        null
      );
      assert.deepEqual((await related()).rows, snapshot);
      assert.equal(
        (
          await db.query(
            "select previous_plan from soil_archive.legacy_device_access where device_id='LEGACY' and previous_expiry<now()"
          )
        ).rows[0].previous_plan,
        "pro"
      );
      await db.exec(
        "delete from soil_devices where device_id='LEGACY';delete from auth.users where email='legacy@example.invalid'"
      );
      continue;
    }
    if (file.endsWith("battery_profiles.sql")) {
      await db.exec(`
        insert into soil_devices(device_id,api_key,claim_pin) values ('HIST-3S',repeat('z',36),'718112');
        insert into soil_device_configs(device_id,battery_low_alarm) values('HIST-3S',10.7);
        insert into soil_telemetry(device_id,ts,battery_voltage) values('HIST-3S',now(),12.1);
      `);
      const migration = fs.readFileSync("supabase/migrations/" + file, "utf8");
      await db.exec(migration);
      await db.exec(migration);
      const legacy = await db.query(`
        select battery_profile, battery_low_alarm::text low, battery_voltage::text v
        from soil_device_configs join soil_telemetry using(device_id) where device_id='HIST-3S'
      `);
      assert.deepEqual(legacy.rows, [{ battery_profile: "3S", low: "10.7", v: "12.1" }]);
      await db.exec("delete from soil_devices where device_id='HIST-3S'");
      continue;
    }
    await db.exec(fs.readFileSync("supabase/migrations/" + file, "utf8"));
  }
  const one = async (sql, params = []) => (await db.query(sql, params)).rows[0];
  console.log("Migrasi OK");
  await db.exec(
    "insert into soil_admin_settings values(1,true,'fonnte','62000','test',now());insert into auth.users(id,email) values(gen_random_uuid(),'test@example.invalid')"
  );
  assert.equal((await one("select count(*)::int as n from soil_take_wa()")).n, 1);
  assert.equal((await one("select count(*)::int as n from soil_take_wa()")).n, 0);
  const { api_key: key } = await one("select api_key from soil_devices where device_id='SOIL-001'");
  assert.ok(key.length >= 32);
  assert.deepEqual(
    await one(
      "select battery_profile,battery_low_alarm::text low from soil_device_configs where device_id='SOIL-001'"
    ),
    { battery_profile: "3S", low: "10.8" }
  );
  await db.exec(`
    insert into soil_devices(device_id,api_key,claim_pin) values ('NEW-1S',repeat('w',36),'718113');
    insert into soil_device_configs(device_id) values('NEW-1S');
  `);
  assert.deepEqual(
    await one("select battery_profile,battery_low_alarm::text low from soil_device_configs where device_id='NEW-1S'"),
    { battery_profile: "1S6P", low: "3.6" }
  );
  const sample = await one(`select device_api_commit_telemetry(
    p_device_id=>'NEW-1S',p_api_key=>repeat('w',36),
    p_telemetry=>'{"sample_id":"V4","battery_voltage":3.7,"battery_current":-1.25,"sensor_status":{"battery_profile":"1S6P"}}',
    p_device_update=>'{}',p_alerts=>'[]',p_skip_device_update=>false,p_command_ack=>null) result`);
  assert.equal(sample.result.data.sensor_status.battery_profile, "1S6P");
  assert.equal(sample.result.data.battery_current, -1.25);
  await db.exec("delete from soil_devices where device_id='NEW-1S'");
  const rpc = async (id, offline = false, ack = null, alerts = [], demo = false) =>
    (
      await one(
        "select device_api_commit_telemetry(p_device_id=>'SOIL-001',p_api_key=>$1,p_telemetry=>$2,p_device_update=>'{}',p_alerts=>$3,p_skip_device_update=>$4,p_command_ack=>$5) result",
        [
          key,
          JSON.stringify({ sample_id: id, soil_ph: 6, is_demo: demo }),
          JSON.stringify(alerts),
          offline,
          ack,
        ]
      )
    ).result;
  await db.exec(
    "update soil_device_configs set pending_command='ring_buzzer' where device_id='SOIL-001'"
  );
  const { command_id: id } = await one(
    "select command_id from soil_device_configs where device_id='SOIL-001'"
  );
  const alarm = [{ alert_type: "ph_low", title: "Test" }];
  assert.equal((await rpc("demo", false, id, alarm, true)).command, undefined);
  assert.equal((await rpc("old", true, id, alarm)).command, undefined);
  assert.equal((await one("select last_seen from soil_devices")).last_seen, null);
  assert.equal((await rpc("1", false, null, alarm)).command.id, id);
  assert.equal((await rpc("1")).duplicate, true);
  assert.equal((await rpc("2", false, null, alarm)).command.value, "ring_buzzer");
  assert.equal((await one("select count(*)::int as n from soil_alerts")).n, 1);
  assert.equal((await rpc("3", false, id)).command, null);
  assert.equal(
    (await one("select count(*)::int as n from soil_alerts where resolved_at is null")).n,
    0
  );
  await db.exec(
    "update soil_devices set last_seen=now()-interval '1 hour';select soil_check_offline();select soil_check_offline()"
  );
  assert.equal(
    (await one("select count(*)::int as n from soil_alerts where alert_type='esp32_offline'")).n,
    1
  );
  assert.equal((await one("select count(*)::int as n from soil_take_wa()")).n, 2);
  assert.equal(
    Number(
      (
        await one(
          "select sum(samples) as n from soil_history_summary('SOIL-001',now()-interval '1 day',now(),false)"
        )
      ).n
    ),
    4
  );
  console.log("OK: WA, ringkasan riwayat");
  console.log("OK: RPC, isolasi demo/offline, duplikasi, ACK, alarm, offline");

  await db.exec(`grant select on soil_telemetry,soil_user_profiles to authenticated;
grant update on soil_devices to authenticated;
update soil_devices set owner_user_id=(select user_id from soil_user_profiles);
insert into soil_telemetry(device_id,ts) values('SOIL-001',now()-interval '2 days');
select set_config('test.uid',(select user_id::text from soil_user_profiles),false);
set role authenticated;`);
  assert.equal(
    (await one("select count(*)::int as n from soil_telemetry where ts<now()-interval '1 day'")).n,
    1
  );
  assert.equal((await one("select count(*)::int as n from admin_list_registered_users()")).n, 0);
  assert.equal((await one("select count(*)::int as n from soil_admin_settings")).n, 0);
  await db.exec(
    "reset role;select set_config('test.uid',gen_random_uuid()::text,false);set role authenticated;"
  );
  assert.equal((await one("select count(*)::int as n from soil_telemetry")).n, 0);
  await db.exec("reset role");
  console.log("OK: Riwayat penuh dan isolasi akun");
  await db.exec(
    "update soil_ingest_windows set hits=120,bucket=date_trunc('minute',now()) where not backfill"
  );
  assert.equal((await rpc("limited")).limited, true);
  assert.equal((await rpc("unlimited", true)).limited, undefined);
  console.log("OK: kuota terpisah");
  await db.exec("set role anon");
  assert.equal((await one("select intro from soil_program")).intro, "");
  await assert.rejects(db.exec("select * from soil_archive.legacy_device_access"), {
    code: "42501",
  });
  await db.exec(
    "reset role;select set_config('test.uid',(select user_id::text from soil_user_profiles),false);set role authenticated"
  );
  assert.equal((await db.query("update soil_program set intro='x' returning id")).rows.length, 0);
  await db.exec(
    "reset role;select set_config('test.uid','',false);update soil_user_profiles set role='owner_admin';select set_config('test.uid',(select user_id::text from soil_user_profiles),false);set role authenticated"
  );
  assert.equal(
    (await one("update soil_program set intro='Program' returning intro")).intro,
    "Program"
  );
  await db.exec(
    "select admin_create_soil_device('SOIL-002','Test','A',repeat('k',36),'123456');select admin_reset_soil_ownership('SOIL-002','654321')"
  );
  assert.equal((await db.query("select * from admin_list_soil_devices()")).rows.length, 2);
  await db.exec(
    "reset role;insert into auth.users(id,email) values(gen_random_uuid(),'new@example.invalid');select set_config('test.uid',(select id::text from auth.users where email='new@example.invalid'),false);set role authenticated;select claim_soil_device('SOIL-002','654321')"
  );
  assert.equal(
    (await one("select device_id from soil_devices where owner_user_id=auth.uid()")).device_id,
    "SOIL-002"
  );
  console.log("OK: profil publik, admin, pendaftaran dan klaim perangkat");
} catch (e) {
  console.error(e.message, e.position, e.where, e.detail);
  process.exitCode = 1;
} finally {
  await db.close();
}
