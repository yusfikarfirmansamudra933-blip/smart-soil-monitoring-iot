import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const read = (file: string) => readFileSync("hardware/kicad10_smart_soil/" + file, "utf8");

test("PCB dan skematik hanya memuat konektor daya, sensor, dan ekspansi yang dipakai", () => {
  const expected = ["J1", "J2", "J4", "J5", "J6", "J7"];
  const bom = read("exports/BOM_SmartSoil_PCB.csv");
  assert.deepEqual((bom.match(/^J\d+(?=,)/gm) ?? []).sort(), expected);
  for (const ext of ["pcb", "sch"]) {
    const design = read("smart_soil_esp32s3.kicad_" + ext);
    const refs = [...design.matchAll(/\(property\s+"Reference"\s+"(J\d+)"/g)];
    assert.deepEqual(refs.map((m) => m[1]).sort(), expected);
    assert.doesNotMatch(design, /USB_D[MP]|USB[ _]CAM/i);
  }
});

test("GPIO19 dan GPIO20 tanpa jalur eksternal, pin sensor dan kedua bus I²C tetap", () => {
  const pcb = read("smart_soil_esp32s3.kicad_pcb");
  const u1 = pcb.split(/\(footprint\s+"/).find((fp) => fp.includes('(property "Reference" "U1"'));
  assert.ok(u1);
  const nets = new Map(
    u1
      .split(/\(pad\s+"/)
      .slice(1)
      .map((pad) => [pad.split('"', 1)[0], pad.match(/\(net\s+"([^"]+)"/)?.[1]])
  );
  for (const [pad, net] of Object.entries({
    4: "ONEWIRE_DQ",
    5: "MOIST_ADC",
    6: "PH_ADC",
    7: "DMS_CTRL",
    12: "I2C0_SDA",
    15: "I2C0_SCL",
    16: "I2C1_SDA",
    17: "I2C1_SCL",
    21: "+5V",
    41: "BUZZER_GPIO",
  }))
    assert.equal(nets.get(pad), "/" + net);
  for (const [pad, gpio] of [
    ["42", "20"],
    ["43", "19"],
  ]) {
    assert.equal(nets.get(pad), "unconnected-(U1-GPIO" + gpio + "-Pad" + pad + ")");
  }
});
