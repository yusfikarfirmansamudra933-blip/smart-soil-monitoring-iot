"""
Generates a complete, clean A3 KiCad 10 Schematic (smart_soil_esp32s3.kicad_sch)
with exact footprints, grouped functional blocks, wires, net labels, and no-connects.
"""

import os
import uuid

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
ROOT_UUID = "9d4111a0-5f10-4c92-a811-701000000001"

COMPONENTS = [
    # --- BLOCK 1: SOLAR INPUT, TOP-SIDE SCHOTTKY DIODE, FUSE, INA226 #1, & CN3791 MPPT ---
    {
        "ref": "J1",
        "val": "SOLAR_IN_KF301",
        "fp": "TerminalBlock_Phoenix:TerminalBlock_Phoenix_MKDS-1,5-2-5.08_1x02_P5.08mm_Horizontal",
        "at": (38.10, 50.80),
        "box": (10.16, 10.16),
        "pins": [
            ("1", "SOL+", "right", 2.54, "SOLAR_RAW"),
            ("2", "SOL-", "right", -2.54, "GND"),
        ],
    },
    {
        "ref": "D1",
        "val": "1N5822",
        "fp": "Diode_THT:D_DO-201AD_P12.70mm_Horizontal",
        "at": (96.52, 48.26),
        "box": (12.70, 7.62),
        "pins": [
            ("2", "A", "left", 0.0, "SOLAR_RAW"),
            ("1", "K", "right", 0.0, "SOLAR_DIODE"),
        ],
    },
    {
        "ref": "F1",
        "val": "FUSE_SOLAR_1A",
        "fp": "SmartSoil:Fuseholder_BLX_A_5x20mm",
        "at": (157.48, 48.26),
        "box": (12.70, 7.62),
        "pins": [
            ("1", "IN", "left", 0.0, "SOLAR_DIODE"),
            ("2", "OUT", "right", 0.0, "SOLAR_FUSED"),
        ],
    },
    {
        "ref": "U4",
        "val": "INA226_SOLAR_R100",
        "fp": "SmartSoil:Module_INA226_CJMCU",
        "at": (83.82, 88.90),
        "box": (20.32, 25.40),
        "pins": [
            ("1", "VCC", "left", 8.89, "+3V3"),
            ("2", "GND", "left", 6.35, "GND"),
            ("3", "SDA", "left", 3.81, "I2C0_SDA"),
            ("4", "SCL", "left", 1.27, "I2C0_SCL"),
            ("5", "ALE", "left", -3.81, None),
            ("8", "IN+", "right", 6.35, "SOLAR_FUSED"),
            ("6", "VBS", "right", 1.27, "SOLAR_FUSED"),
            ("7", "IN-", "right", -3.81, "SOLAR_MPPT"),
        ],
    },
    {
        "ref": "U3",
        "val": "CN3791_1S_4V2",
        "fp": "SmartSoil:Module_CN3791_MPPT",
        "at": (170.18, 88.90),
        "box": (20.32, 22.86),
        "pins": [
            ("1", "VIN", "left", 6.35, "SOLAR_MPPT"),
            ("2", "GND1", "left", 1.27, "GND"),
            ("3", "GND2", "left", -3.81, "GND"),
            ("4", "BAT", "right", 6.35, "BATT_SYS"),
        ],
    },
    # --- BLOCK 2: 1S6P PROTECTED PACK, FUSE, INA226 #2, & MAIN POWER SWITCH ---
    {
        "ref": "J2",
        "val": "BATT_1S6P_KF301",
        "fp": "TerminalBlock_Phoenix:TerminalBlock_Phoenix_MKDS-1,5-2-5.08_1x02_P5.08mm_Horizontal",
        "at": (38.10, 149.86),
        "box": (10.16, 10.16),
        "pins": [
            ("1", "BAT+", "right", 2.54, "BATT_RAW"),
            ("2", "BAT-", "right", -2.54, "GND"),
        ],
    },
    {
        "ref": "F2",
        "val": "FUSE_BATT_3A",
        "fp": "SmartSoil:Fuseholder_BLX_A_5x20mm",
        "at": (88.90, 147.32),
        "box": (12.70, 7.62),
        "pins": [
            ("1", "IN", "left", 0.0, "BATT_RAW"),
            ("2", "OUT", "right", 0.0, "BATT_FUSED"),
        ],
    },
    {
        "ref": "U5",
        "val": "INA226_BATT_R010",
        "fp": "SmartSoil:Module_INA226_R010",
        "at": (83.82, 187.96),
        "box": (20.32, 25.40),
        "pins": [
            ("1", "VCC", "left", 8.89, "+3V3"),
            ("2", "GND", "left", 6.35, "GND"),
            ("3", "SDA", "left", 3.81, "I2C1_SDA"),
            ("4", "SCL", "left", 1.27, "I2C1_SCL"),
            ("5", "ALE", "left", -3.81, None),
            ("8", "IN+", "right", 6.35, "BATT_FUSED"),
            ("6", "VBS", "right", 1.27, "BATT_FUSED"),
            ("7", "IN-", "right", -3.81, "BATT_SYS"),
        ],
    },
    {
        "ref": "SW1",
        "val": "SPST_EXT_5A_DC",
        "fp": "SmartSoil:Terminal_Ext_SW_P3.50",
        "at": (154.94, 152.40),
        "box": (12.70, 12.70),
        "pins": [
            ("1", "COM", "left", 2.54, "BATT_SYS"),
            ("2", "ON", "right", 2.54, "BATT_SW"),
        ],
    },
    # --- BLOCK 3: 1S->5V BOOST REGULATOR & FILTER CAPACITORS ---
    {
        "ref": "U2",
        "val": "BOOST_1S_5V",
        "fp": "SmartSoil:Boost_5V_Wire",
        "at": (83.82, 246.38),
        "box": (20.32, 17.78),
        "pins": [
            ("1", "IN+", "left", 5.08, "BATT_SW"),
            ("2", "IN-", "left", -5.08, "GND"),
            ("3", "OUT+", "right", 5.08, "+5V"),
            ("4", "OUT-", "right", -5.08, "GND"),
        ],
    },
    {
        "ref": "C1",
        "val": "470uF_25V",
        "fp": "Capacitor_THT:CP_Radial_D8.0mm_P3.50mm",
        "at": (149.86, 236.22),
        "box": (10.16, 10.16),
        "pins": [
            ("1", "+", "left", 2.54, "BATT_SW"),
            ("2", "-", "right", 2.54, "GND"),
        ],
    },
    {
        "ref": "C2",
        "val": "470uF_16V",
        "fp": "Capacitor_THT:CP_Radial_D8.0mm_P3.50mm",
        "at": (149.86, 254.00),
        "box": (10.16, 10.16),
        "pins": [
            ("1", "+", "left", 2.54, "+5V"),
            ("2", "-", "right", 2.54, "GND"),
        ],
    },
    {
        "ref": "C3",
        "val": "100nF_Mylar",
        "fp": "Capacitor_THT:C_Rect_L7.0mm_W2.5mm_P5.00mm",
        "at": (149.86, 195.58),
        "box": (10.16, 10.16),
        "pins": [
            ("1", "1", "left", 2.54, "+5V"),
            ("2", "2", "right", 2.54, "GND"),
        ],
    },
    {
        "ref": "C4",
        "val": "100nF_Mylar",
        "fp": "Capacitor_THT:C_Rect_L7.0mm_W2.5mm_P5.00mm",
        "at": (149.86, 213.36),
        "box": (10.16, 10.16),
        "pins": [
            ("1", "1", "left", 2.54, "+3V3"),
            ("2", "2", "right", 2.54, "GND"),
        ],
    },
    # --- BLOCK 4: ESP32-S3-DevKitC-1 N16R8 (44-PIN) ---
    {
        "ref": "U1",
        "val": "ESP32-S3-N16R8",
        "fp": "SmartSoil:ESP32_S3_DevKitC_1_N16R8",
        "at": (246.38, 121.92),
        "box": (30.48, 63.50),
        "pins": [
            # Left column (22 pins: 1..22)
            ("1", "3V3_1", "left", 26.67, "+3V3"),
            ("2", "3V3_2", "left", 24.13, "+3V3"),
            ("3", "RST", "left", 21.59, None),
            ("4", "GPIO4", "left", 19.05, "ONEWIRE_DQ"),
            ("5", "GPIO5", "left", 16.51, "MOIST_ADC"),
            ("6", "GPIO6", "left", 13.97, "PH_ADC"),
            ("7", "GPIO7", "left", 11.43, "DMS_CTRL"),
            ("8", "GPIO15", "left", 8.89, None),
            ("9", "GPIO16", "left", 6.35, None),
            ("10", "GPIO17", "left", 3.81, None),
            ("11", "GPIO18", "left", 1.27, None),
            ("12", "GPIO8", "left", -1.27, "I2C0_SDA"),
            ("13", "GPIO3", "left", -3.81, None),
            ("14", "GPIO46", "left", -6.35, None),
            ("15", "GPIO9", "left", -8.89, "I2C0_SCL"),
            ("16", "GPIO10", "left", -11.43, "I2C1_SDA"),
            ("17", "GPIO11", "left", -13.97, "I2C1_SCL"),
            ("18", "GPIO12", "left", -16.51, None),
            ("19", "GPIO13", "left", -19.05, None),
            ("20", "GPIO14", "left", -21.59, None),
            ("21", "5V_IN", "left", -24.13, "+5V"),
            ("22", "GND_L", "left", -26.67, "GND"),
            # Right column (22 pins: 23..44)
            ("23", "GND_R1", "right", 26.67, "GND"),
            ("24", "GND_R2", "right", 24.13, "GND"),
            ("25", "TX0", "right", 21.59, None),
            ("26", "RX0", "right", 19.05, None),
            ("27", "GPIO1", "right", 16.51, None),
            ("28", "GPIO2", "right", 13.97, None),
            ("29", "GPIO42", "right", 11.43, None),
            ("30", "GPIO41", "right", 8.89, None),
            ("31", "GPIO40", "right", 6.35, None),
            ("32", "GPIO39", "right", 3.81, None),
            ("33", "GPIO38", "right", 1.27, None),
            ("34", "GPIO37", "right", -1.27, None),
            ("35", "GPIO36", "right", -3.81, None),
            ("36", "GPIO35", "right", -6.35, None),
            ("37", "GPIO0", "right", -8.89, None),
            ("38", "GPIO45", "right", -11.43, None),
            ("39", "GPIO48", "right", -13.97, None),
            ("40", "GPIO47", "right", -16.51, None),
            ("41", "GPIO21", "right", -19.05, "BUZZER_GPIO"),
            ("42", "GPIO20", "right", -21.59, None),
            ("43", "GPIO19", "right", -24.13, None),
            ("44", "GND_R3", "right", -26.67, "GND"),
        ],
    },
    # --- BLOCK 5: 3 SOIL SENSOR CONNECTORS + ACTIVE BUZZER & ADS1115 EXPANSION ---
    {
        "ref": "J4",
        "val": "SOIL_PH_DMS_5P",
        "fp": "Connector_JST:JST_XH_B5B-XH-A_1x05_P2.50mm_Vertical",
        "at": (355.60, 55.88),
        "box": (17.78, 17.78),
        "pins": [
            ("1", "5V", "left", 5.08, "+5V"),
            ("2", "GND", "left", 2.54, "GND"),
            ("3", "CTRL", "left", 0.0, "DMS_CTRL"),
            ("4", "ADC", "left", -2.54, "PH_ADC"),
            ("5", "PGND", "left", -5.08, "GND"),
        ],
    },
    {
        "ref": "J5",
        "val": "CAP_MOISTURE_3P",
        "fp": "Connector_JST:JST_XH_B3B-XH-A_1x03_P2.50mm_Vertical",
        "at": (355.60, 93.98),
        "box": (17.78, 12.70),
        "pins": [
            ("1", "3V3", "left", 2.54, "+3V3"),
            ("2", "GND", "left", 0.0, "GND"),
            ("3", "AOUT", "left", -2.54, "MOIST_ADC"),
        ],
    },
    {
        "ref": "J6",
        "val": "DS18B20_3P",
        "fp": "Connector_JST:JST_XH_B3B-XH-A_1x03_P2.50mm_Vertical",
        "at": (355.60, 129.54),
        "box": (17.78, 12.70),
        "pins": [
            ("1", "3V3", "left", 2.54, "+3V3"),
            ("2", "GND", "left", 0.0, "GND"),
            ("3", "DQ", "left", -2.54, "ONEWIRE_DQ"),
        ],
    },
    {
        "ref": "R1",
        "val": "4.7k_Pullup",
        "fp": "Resistor_THT:R_Axial_DIN0207_L6.3mm_D2.5mm_P10.16mm_Horizontal",
        "at": (355.60, 157.48),
        "box": (12.70, 7.62),
        "pins": [
            ("1", "1", "left", 0.0, "+3V3"),
            ("2", "2", "right", 0.0, "ONEWIRE_DQ"),
        ],
    },
    {
        "ref": "R2",
        "val": "47R_Buzzer",
        "fp": "Resistor_THT:R_Axial_DIN0207_L6.3mm_D2.5mm_P10.16mm_Horizontal",
        "at": (318.77, 185.42),
        "box": (12.70, 7.62),
        "pins": [
            ("1", "1", "left", 0.0, "BUZZER_GPIO"),
            ("2", "2", "right", 0.0, "BUZZER_POS"),
        ],
    },
    {
        "ref": "BZ1",
        "val": "ACTIVE_BUZZER",
        "fp": "Buzzer_Beeper:Buzzer_12x9.5RM7.6",
        "at": (381.00, 185.42),
        "box": (12.70, 10.16),
        "pins": [
            ("1", "+", "left", 2.54, "BUZZER_POS"),
            ("2", "-", "left", -2.54, "GND"),
        ],
    },
    {
        "ref": "J7",
        "val": "ADS1115_I2C_4P",
        "fp": "Connector_PinHeader_2.54mm:PinHeader_1x04_P2.54mm_Vertical",
        "at": (246.38, 220.98),
        "box": (17.78, 15.24),
        "pins": [
            ("1", "3V3", "left", 3.81, "+3V3"),
            ("2", "GND", "left", 1.27, "GND"),
            ("3", "SCL", "left", -1.27, "I2C0_SCL"),
            ("4", "SDA", "left", -3.81, "I2C0_SDA"),
        ],
    },
]


# Accessible test pads, no assembly required.
for i, net in enumerate(("GND", "+5V", "BATT_SYS"), 1):
    COMPONENTS.append({
        "ref": f"TP{i}", "val": "TEST_" + net,
        "fp": "TestPoint:TestPoint_THTPad_D2.0mm_Drill1.0mm",
        "at": (33.02, 165.10 + i * 15.24), "box": (10.16, 5.08),
        "pins": [("1", "TP", "right", 0.0, net)],
    })


def symbol_uuid(ref):
    return str(uuid.uuid5(uuid.UUID(ROOT_UUID), ref))


def u():
    return str(uuid.uuid4())


def generate_schematic():
    lib_syms = []
    sym_instances = []
    wires = []
    labels = []
    noconnects = []

    pin_len = 2.54
    wire_len = 7.62

    for comp in COMPONENTS:
        ref = comp["ref"]
        val = comp["val"]
        fp = comp["fp"]
        cx, cy = comp["at"]
        bw, bh = comp["box"]
        sym_name = f"SmartSoil_{ref}"

        # Build lib_symbol
        pin_defs = []
        inst_pins = []
        for pnum, pname, side, py, net in comp["pins"]:
            if side == "left":
                px = -(bw / 2.0 + pin_len)
                ang = 0
                sx = cx + px
                sy = cy - py
                wx = sx - wire_len
                wy = sy
                lbl_ang = 180
            else:
                px = bw / 2.0 + pin_len
                ang = 180
                sx = cx + px
                sy = cy - py
                wx = sx + wire_len
                wy = sy
                lbl_ang = 0

            pin_defs.append(f"""\t\t\t\t(pin passive line
\t\t\t\t\t(at {px:.2f} {py:.2f} {ang})
\t\t\t\t\t(length {pin_len:.2f})
\t\t\t\t\t(name "{pname}" (effects (font (size 1.0 1.0))))
\t\t\t\t\t(number "{pnum}" (effects (font (size 0.9 0.9))))
\t\t\t\t)""")
            inst_pins.append(f'\t\t(pin "{pnum}" (uuid "{u()}"))')

            if net is None:
                noconnects.append(f'\t(no_connect (at {sx:.2f} {sy:.2f}) (uuid "{u()}"))')
            else:
                wires.append(
                    f'\t(wire (pts (xy {sx:.2f} {sy:.2f}) (xy {wx:.2f} {wy:.2f})) (stroke (width 0) (type default)) (uuid "{u()}"))'
                )
                labels.append(
                    f'\t(label "{net}" (at {wx:.2f} {wy:.2f} {lbl_ang}) (effects (font (size 1.1 1.1) (bold yes)) (justify {"right" if lbl_ang == 180 else "left"})) (uuid "{u()}"))'
                )

        lib_syms.append(f"""\t\t(symbol "{sym_name}"
\t\t\t(pin_names (offset 0.8))
\t\t\t(exclude_from_sim no)
\t\t\t(in_bom {"no" if ref.startswith("TP") else "yes"})
\t\t\t(on_board yes)
\t\t\t(property "Reference" "{ref[0]}" (at 0 {bh/2.0 + 2.0:.2f} 0) (effects (font (size 1.27 1.27))))
\t\t\t(property "Value" "{val}" (at 0 {-(bh/2.0 + 2.0):.2f} 0) (effects (font (size 1.1 1.1))))
\t\t\t(property "Footprint" "{fp}" (at 0 0 0) (hide yes) (effects (font (size 1.27 1.27))))
\t\t\t(property "Datasheet" "" (at 0 0 0) (hide yes) (effects (font (size 1.27 1.27))))
\t\t\t(symbol "{sym_name}_0_1"
\t\t\t\t(rectangle (start {-bw/2.0:.2f} {bh/2.0:.2f}) (end {bw/2.0:.2f} {-bh/2.0:.2f})
\t\t\t\t\t(stroke (width 0.254) (type default))
\t\t\t\t\t(fill (type background))
\t\t\t\t)
\t\t\t)
\t\t\t(symbol "{sym_name}_1_1"
{chr(10).join(pin_defs)}
\t\t\t)
\t\t)""")

        sym_instances.append(f"""\t(symbol
\t\t(lib_id "SmartSoil:{sym_name}")
\t\t(at {cx:.2f} {cy:.2f} 0)
\t\t(unit 1)
\t\t(exclude_from_sim no)
\t\t(in_bom {"no" if ref.startswith("TP") else "yes"})
\t\t(on_board yes)
\t\t(dnp no)
\t\t(uuid "{symbol_uuid(ref)}")
\t\t(property "Reference" "{ref}" (at {cx:.2f} {cy - bh/2.0 - 2.5:.2f} 0) (effects (font (size 1.27 1.27) (bold yes))))
\t\t(property "Value" "{val}" (at {cx:.2f} {cy + bh/2.0 + 2.5:.2f} 0) (effects (font (size 1.1 1.1))))
\t\t(property "Footprint" "{fp}" (at {cx:.2f} {cy:.2f} 0) (hide yes) (effects (font (size 1.27 1.27))))
\t\t(property "Datasheet" "" (at {cx:.2f} {cy:.2f} 0) (hide yes) (effects (font (size 1.27 1.27))))
{chr(10).join(inst_pins)}
\t\t(instances
\t\t\t(project "smart_soil_esp32s3"
\t\t\t\t(path "/{ROOT_UUID}"
\t\t\t\t\t(reference "{ref}")
\t\t\t\t\t(unit 1)
\t\t\t\t)
\t\t\t)
\t\t)
\t)""")

    from pathlib import Path
    root = Path(BASE_DIR)
    (root / "SmartSoil.kicad_sym").write_text(
        '(kicad_symbol_lib (version 20250901) (generator "kicad_symbol_editor")\n'
        + "\n".join(lib_syms) + "\n)\n", encoding="utf8")
    (root / "sym-lib-table").write_text(
        '(sym_lib_table (version 7)\n  (lib (name "SmartSoil")(type "KiCad")(uri "${KIPRJMOD}/SmartSoil.kicad_sym")(options "")(descr "Smart Soil"))\n)\n', encoding="utf8")
    lib_syms = [sym.replace('(symbol "', '(symbol "SmartSoil:', 1) for sym in lib_syms]
    # Section title texts
    notes = [
        (22.0, 121.0, "J2: P+ / P- BMS 1S EKSTERNAL   |   6 x 2000 mAh / 44.4 Wh   |   SW1: SPST EKSTERNAL"),
        (22.0, 115.0, "U3: 1S MAKS. 4.2 V   |   U2: A + B TERBUKA. UKUR 5 V SEBELUM MEMASANG U1."),
        (22.0, 30.0, "1. PANEL SURYA, PROTEKSI DAN PENGUKURAN / CN3791"),
        (22.0, 132.0, "2. BATERAI 1S6P, SEKERING, INA226 DAN SAKELAR"),
        (22.0, 224.0, "3. BOOST 5 V DAN FILTER"),
        (210.0, 194.0, "6. EKSPANSI ADS1115 / I2C0"),
        (205.0, 74.0, "4. ESP32-S3-DevKitC-1 / N16R8"),
        (312.0, 35.0, "5. SENSOR TANAH DAN BUZZER"),
    ]
    note_sexpr = [
        f'\t(text "{txt}" (exclude_from_sim no) (at {tx:.2f} {ty:.2f} 0) (effects (font (size 1.8 1.8) (bold yes)) (justify left)) (uuid "{u()}"))'
        for tx, ty, txt in notes
    ]

    sch_text = f"""(kicad_sch
\t(version 20250901)
\t(generator "eeschema")
\t(generator_version "10.0")
\t(uuid "{ROOT_UUID}")
\t(paper "A3")
\t(title_block
\t\t(title "Smart Soil / 100 x 95 mm / PROTOTYPE")
\t\t(date "2026-12-20")
\t\t(rev "v4.1")
\t\t(company "Smart Soil Plant Monitoring Project")
\t\t(comment 1 "MCU: ESP32-S3 N16R8 | Energy: 2x INA226 + CN3791 + BOOST 5V")
\t\t(comment 2 "Prototype only / Verify charge termination, voltage, temperature and inrush")
\t)
\t(lib_symbols
{chr(10).join(lib_syms)}
\t)
{chr(10).join(note_sexpr)}
{chr(10).join(wires)}
{chr(10).join(labels)}
{chr(10).join(noconnects)}
{chr(10).join(sym_instances)}
\t(sheet_instances
\t\t(path "/"
\t\t\t(page "1")
\t\t)
\t)
\t(embedded_fonts no)
)
"""
    sch_path = os.path.join(BASE_DIR, "smart_soil_esp32s3.kicad_sch")
    with open(sch_path, "w", encoding="utf-8") as f:
        f.write(sch_text)
    print("Generated schematic:", sch_path)


if __name__ == "__main__":
    generate_schematic()
