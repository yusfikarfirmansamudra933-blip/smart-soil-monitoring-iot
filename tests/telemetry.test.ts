import test from "node:test";
import assert from "node:assert/strict";
import { normalizeTelemetryPayload as normalize } from "../src/lib/mqtt-bridge";
import { determineChargingStatus as status } from "../src/lib/sensor-drivers";
import {
  computeCalibratedPh,
  evaluateTelemetryAlerts,
  evaluateModemAndBuzzerState,
} from "../src/lib/telemetry-alerts";
import { DEFAULT_CONFIG as config } from "../src/lib/default-config";
test("menolak coercion, rentang, waktu, status palsu", () => {
  for (const p of [
    { soil_ph: " " },
    { soil_moisture: false },
    { soil_temperature: [] },
    { is_demo: "false" },
    { charging_status: "xxx" },
    { timestamp: "2099-01-01T00:00:00Z" },
    { soil_ph: 15 },
    { sensor_status: { ph: "bad" } },
  ])
    assert.throws(() => normalize(p));
  assert.equal(normalize({ soil_ph: null }).soil_ph, null);
});
test("arah shunt dan arus nol", () => {
  const check = (batteryCurrent: number) =>
    status({
      batteryCurrent,
      batteryVoltage: 12,
      solarVoltage: 17,
      batteryLowThreshold: 10.8,
      esp32Online: true,
    });
  assert.deepEqual([check(-0.4), check(0), check(0.4)], ["Charging", "Idle", "Discharging"]);
});
test("offset tidak dijumlahkan dua kali dan kuota rendah tercatat", () => {
  const normalized = normalize({
    sensor_status: { ph: "online" },
    soil_ph: 6.5,
    modem_quota_mb: 1,
  });
  assert.equal(computeCalibratedPh(normalized, { ...config, ph_cal_offset: 0.5 }, 0.5), 6.5);
  const modemEval = evaluateModemAndBuzzerState(normalized, config);
  assert.ok(
    evaluateTelemetryAlerts({
      deviceId: "A",
      config,
      normalized,
      modemEval,
      finalPh: 6.5,
      finalMoisture: null,
    }).some((a) => a.alert_type === "modem_quota_low")
  );
});
