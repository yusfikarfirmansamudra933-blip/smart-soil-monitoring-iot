import { verify } from "node:crypto";
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DEFAULT_CONFIG } from "../src/lib/default-config";
import { batterySettings, effectiveBatteryConfig } from "../src/lib/battery";
import { determineChargingStatus, estimateBatteryPercentage } from "../src/lib/sensor-drivers";
import { evaluateTelemetryAlerts, evaluateModemAndBuzzerState } from "../src/lib/telemetry-alerts";
import { normalizeTelemetryPayload } from "../src/lib/mqtt-bridge";

test("1S6P dan 3S memakai skala dan arah arus yang sesuai", () => {
  assert.equal(DEFAULT_CONFIG.battery_profile, "1S6P");
  assert.equal(DEFAULT_CONFIG.battery_low_alarm, 3.6);
  for (const [profile, empty, half, full, low] of [
    ["1S6P", 3.2, 3.7, 4.2, 3.6],
    ["3S", 9.6, 11.1, 12.6, 10.8],
  ] as const) {
    assert.deepEqual(
      [null, empty, half, full].map((v) => estimateBatteryPercentage(v, profile)),
      [null, 0, 50, 100]
    );
    const status = (
      batteryVoltage: number | null,
      batteryCurrent: number | null,
      esp32Online = true
    ) =>
      determineChargingStatus({
        batteryProfile: profile,
        batteryVoltage,
        batteryCurrent,
        esp32Online,
        batteryLowThreshold: low,
        solarVoltage: 17,
      });
    assert.equal(status(half, -0.7), "Charging");
    assert.equal(status(half, 0.7), "Discharging");
    assert.equal(status(half, 0), "Idle");
    assert.equal(status(empty, 1), "Battery Low");
    assert.equal(status(low, 0), "Idle");
    assert.equal(status(full, 0), "Battery Full");
    assert.equal(status(null, null), "Not Available");
    assert.equal(status(half, 0, false), "System Offline");
  }
});

test("peralihan perangkat tidak menimpa konfigurasi atau memicu alarm 3S pada sampel 1S6P", () => {
  const legacy = { ...DEFAULT_CONFIG, ...batterySettings("3S", 10.7) };
  assert.equal(effectiveBatteryConfig(legacy), legacy);
  for (const [voltage, expected] of [
    [3.9, false],
    [3.6, false],
    [3.59, true],
    [null, false],
  ] as const) {
    const normalized = normalizeTelemetryPayload({
      battery_profile: "1S6P",
      battery_voltage: voltage,
    });
    const config = effectiveBatteryConfig(legacy, normalized.sensor_status.battery_profile);
    const alarms = evaluateTelemetryAlerts({
      deviceId: "TEST",
      config,
      normalized,
      finalPh: null,
      finalMoisture: null,
      modemEval: evaluateModemAndBuzzerState(normalized, config),
    });
    assert.equal(
      alarms.some((a) => a.alert_type === "battery_low"),
      expected
    );
    assert.equal(config.battery_low_alarm, 3.6);
    assert.equal(legacy.battery_low_alarm, 10.7);
  }
  assert.equal(effectiveBatteryConfig(legacy, "3S").battery_low_alarm, 10.7);
  assert.throws(() => normalizeTelemetryPayload({ battery_profile: "2S" }));
  assert.throws(() => batterySettings("3S", 3.6));
  assert.throws(() => batterySettings("1S6P", 10.8));
});

test("pemetaan GPIO, dua bus 0x40 dan kalibrasi boot/hot-plug v4", () => {
  const read = (file: string) => readFileSync("firmware/esp32_smart_soil/" + file, "utf8");
  const cfg = read("firmware_config.h");
  const pins = Object.fromEntries(
    [...cfg.matchAll(/^#define\s+PIN_(\w+)\s+(\d+)/gm)].map((m) => [m[1], Number(m[2])])
  );
  assert.deepEqual(pins, {
    BOOT_BUTTON: 0,
    ACTIVE_BUZZER: 21,
    ONBOARD_RGB_ALT: 38,
    ONBOARD_RGB_MAIN: 48,
    SOLAR_SDA: 8,
    SOLAR_SCL: 9,
    BATT_SDA: 10,
    BATT_SCL: 11,
    DS18B20: 4,
    CAP_MOISTURE: 5,
    SOIL_PH_ADC: 6,
    DMS_CTRL: 7,
    MODEM_TX: 17,
    MODEM_RX: 18,
  });
  assert.match(cfg, /#define INA226_DEFAULT_ADDR\s+0x40/);
  assert.match(cfg, /BATT_SHUNT_OHMS = 0\.010f/);
  assert.match(cfg, /SOLAR_SHUNT_OHMS = 0\.100f/);
  const ino = read("esp32_smart_soil.ino");
  assert.equal(
    ino.split("inaBattery.setResistorRange(BATT_SHUNT_OHMS, BATT_CURRENT_RANGE_A)").length,
    3
  );
  assert.equal(
    ino.split("inaSolar.setResistorRange(SOLAR_SHUNT_OHMS, SOLAR_CURRENT_RANGE_A)").length,
    3
  );
});

test("OTA 1S6P terpisah dari kanal lama dan ditandatangani dengan kunci proyek", () => {
  const blob = readFileSync("public/firmware/esp32s3-1s6p.bin");
  const key = readFileSync("firmware/esp32_smart_soil/update_key.h", "utf8")
    .split('R"KEY(')[1].split(')KEY"')[0];
  assert.equal(blob[256], 0xe9);
  assert.ok(blob.includes("/firmware/esp32s3-1s6p.bin"));
  assert.ok(!blob.includes("/firmware/esp32s3-latest.bin"));
  assert.ok(verify("sha256", blob.subarray(256), key, blob.subarray(0, 256)));
});
