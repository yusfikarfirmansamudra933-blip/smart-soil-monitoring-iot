"""
Builds custom 3D VRML2 (.wrl) models, custom KiCad 10 footprints (.kicad_mod),
fp-lib-table, and smart_soil_esp32s3.kicad_pro for Smart Soil Monitoring IoT.

Note on KiCad VRML2 scale:
1 VRML unit = 2.54 mm (0.1 inch). By writing geometry in millimeters and setting
(scale (xyz 0.39370079 0.39370079 0.39370079)) in the footprint (model ...),
every dimension in VRML is 1:1 in millimeters.
"""

import json
import os

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
FP_DIR = os.path.join(BASE_DIR, "footprints", "SmartSoil.pretty")
MODEL_DIR = os.path.join(BASE_DIR, "3dmodels")
os.makedirs(FP_DIR, exist_ok=True)
os.makedirs(MODEL_DIR, exist_ok=True)

MM_TO_VRML = 0.39370079


def write_footprint(name, descr, pads_sexpr, lines_sexpr, model_rel_path):
    content = f"""(footprint "{name}"
\t(version 20241229)
\t(generator "pcbnew")
\t(generator_version "10.0")
\t(layer "F.Cu")
\t(descr "{descr}")
\t(property "Reference" "REF**"
\t\t(at 0 -2 0)
\t\t(layer "F.SilkS")
\t\t(effects (font (size 1.0 1.0) (thickness 0.15)))
\t)
\t(property "Value" "{name}"
\t\t(at 0 2 0)
\t\t(layer "F.Fab")
\t\t(effects (font (size 1.0 1.0) (thickness 0.15)))
\t)
\t(attr through_hole)
{lines_sexpr}
{pads_sexpr}
\t(model "${{KIPRJMOD}}/3dmodels/{model_rel_path}"
\t\t(offset (xyz 0 0 0))
\t\t(scale (xyz {MM_TO_VRML:.8f} {MM_TO_VRML:.8f} {MM_TO_VRML:.8f}))
\t\t(rotate (xyz 0 0 0))
\t)
)
"""
    with open(os.path.join(FP_DIR, f"{name}.kicad_mod"), "w", encoding="utf-8") as f:
        f.write(content)


def fp_rect_silk(x1, y1, x2, y2, layer="F.SilkS", w=0.15):
    return f"""\t(fp_rect (start {x1:.2f} {y1:.2f}) (end {x2:.2f} {y2:.2f})
\t\t(stroke (width {w}) (type solid)) (fill no) (layer "{layer}"))"""


def fp_text_silk(txt, x, y, rot=0, sz=0.85):
    return f"""\t(fp_text user "{txt}" (at {x:.2f} {y:.2f} {rot}) (layer "F.SilkS")
\t\t(effects (font (size {sz} {sz}) (thickness 0.14))))"""


def pad_tht(num, x, y, sx=1.75, sy=1.75, drill=1.0, shape="circle"):
    return f"""\t(pad "{num}" thru_hole {shape} (at {x:.3f} {y:.3f}) (size {sx:.2f} {sy:.2f}) (drill {drill:.2f}) (layers "*.Cu" "*.Mask"))"""


def build_all_custom_footprints():
    # Top entry for the leads from the enclosure's power switch.
    write_footprint("Terminal_Ext_SW_P3.50", "Vertical wire terminal / 3.50 mm",
        "\n".join([pad_tht("1",0,0,2.6,2.6,1.3,"rect"),pad_tht("2",3.5,0,2.6,2.6,1.3)]),
        "\n".join([fp_rect_silk(-2.37,-3.82,5.87,4.72),
                   fp_rect_silk(-2.75,-4.2,6.25,5.1,"F.CrtYd",.05),
                   fp_rect_silk(-2.25,-3.7,5.75,4.6,"F.Fab",.1)]),
        "Terminal_Ext_SW_P3.50.wrl")

    # 1. ESP32-S3-DevKitC-1 N16R8 (44-pin, 25.40mm row spacing matching user's exact board!)
    # Left row (X = -12.70, Top to Bottom i=0..21 -> pins 1..22):
    #   1:3V3, 2:3V3, 3:RST, 4:GPIO4, 5:GPIO5, 6:GPIO6, 7:GPIO7, 8:GPIO15, 9:GPIO16, 10:GPIO17, 11:GPIO18,
    #   12:GPIO8, 13:GPIO3, 14:GPIO46, 15:GPIO9, 16:GPIO10, 17:GPIO11, 18:GPIO12, 19:GPIO13, 20:GPIO14, 21:5V, 22:GND
    # Right row (X = +12.70, Top to Bottom i=0..21 -> pins 44..23 so pin 23 is bottom-right GND and pin 44 is top-right GND):
    #   Let's number right row top-to-bottom as 23..44 for ultra-clear 1:1 readability:
    #   23:GND, 24:GND, 25:TX, 26:RX, 27:GPIO1, 28:GPIO2, 29:GPIO42, 30:GPIO41, 31:GPIO40, 32:GPIO39, 33:GPIO38,
    #   34:GPIO37, 35:GPIO36, 36:GPIO35, 37:GPIO0, 38:GPIO45, 39:GPIO48, 40:GPIO47, 41:GPIO21, 42:GPIO20, 43:GPIO19, 44:GND
    esp_pads = []
    for i in range(22):
        y = -26.67 + i * 2.54
        esp_pads.append(pad_tht(str(i + 1), -12.70, y, 1.70, 1.70, 0.95, "rect" if i == 0 else "circle"))
        esp_pads.append(pad_tht(str(23 + i), 12.70, y, 1.70, 1.70, 0.95, "circle"))
    esp_silk = "\n".join([
        fp_rect_silk(-14.2, -33.0, 14.2, 30.0),
        fp_rect_silk(-14.4, -33.4, 14.4, 31.0, "F.CrtYd", 0.05),
        fp_text_silk("ANTENNA KEEPOUT", 0, -30.5, 0, 0.8),
        fp_text_silk("USB-C x2", 0, 28.8, 0, 0.8),
    ])
    write_footprint(
        "ESP32_S3_DevKitC_1_N16R8",
        "ESP32-S3 N16R8 44-pin Dual USB-C (25.4mm pitch)",
        "\n".join(esp_pads),
        esp_silk,
        "ESP32_S3_DevKitC_1_N16R8.wrl",
    )

    # Insulated mount with short wires to exposed pads. No inferred hole pitch.
    boost = [("1",12,-4,"IN+"), ("2",12,4,"IN-"),
             ("3",-12,4,"5V+"), ("4",-12,-4,"GND")]
    write_footprint("Boost_5V_Wire", "1S step-up module, flying leads, 5 V",
        "\n".join(pad_tht(n,x,y,2.8,2.8,1.3,"rect" if n=="1" else "circle")
                  for n,x,y,_ in boost),
        "\n".join([fp_rect_silk(-9.7,-5.2,9.7,5.2),
                   fp_rect_silk(-14,-6,14,6,"F.CrtYd",.05),
                   fp_text_silk("1S TO 5V",0,1.6)] +
                  [fp_text_silk(t,x,1.15 if y>0 else -1.15,0,.8) for _,x,y,t in boost]),
        "Boost_5V_Wire.wrl")

    # Four plated holes on the charger. JST sockets are on the module only.
    write_footprint("Module_CN3791_MPPT", "CN3791 Li-ion 1S / 4 pin header",
        "\n".join(pad_tht(str(i+1),-5.08+i*2.54,8,1.88,1.88,1.05,
                         "rect" if i==0 else "circle") for i in range(4)),
        "\n".join([fp_rect_silk(-22.6,-10.1,22.6,10.1),
                   fp_rect_silk(-23,-10.5,23,10.5,"F.CrtYd",.05),
                   fp_text_silk("CN3791    1S ONLY",0,-2,0,.95),
                   fp_text_silk("VIN G G BAT",-1.27,5.6,0,.8)]),
        "Module_CN3791_MPPT.wrl")

    # 4. INA226 Module (20.5 x 19.5 mm)
    # Top 1x8 header at Y = -7.62, X = -8.89 .. +8.89 (2.54mm pitch):
    #   1:VCC, 2:GND, 3:SDA, 4:SCL, 5:ALE, 6:VBS, 7:IN-, 8:IN+
    ina_pads = []
    for i in range(8):
        xp = -8.89 + i * 2.54
        ina_pads.append(pad_tht(str(i + 1), xp, -7.62, 1.65, 1.85, 0.95, "rect" if i == 0 else "oval"))
    ina_silk = "\n".join([
        fp_rect_silk(-10.3, -9.8, 10.3, 9.8),
        fp_rect_silk(-10.7, -10.2, 10.7, 10.2, "F.CrtYd", 0.05),
        fp_text_silk("V G D C A B - +", 0, -4.8, 0, 0.82),
        fp_text_silk("INA226 (VBS=IN+)", 0, 2.5, 0, 0.82),
    ])
    write_footprint(
        "Module_INA226_CJMCU",
        "INA226 Bi-Directional Current/Power Monitor Module",
        "\n".join(ina_pads),
        ina_silk,
        "Module_INA226.wrl",
    )

    write_footprint("Module_INA226_R010", "INA226 battery 10 mOhm",
        "\n".join(ina_pads), ina_silk.replace("INA226 (VBS=IN+)", "INA226 R010"),
        "Module_INA226_R010.wrl")

    # 5. BLX-A 5x20mm Covered Fuse Holder (26.5 x 10.5 mm, pin pitch 22.50mm)
    fuse_pads = "\n".join([
        pad_tht("1", -11.25, 0.0, 2.40, 2.40, 1.30, "rect"),
        pad_tht("2", 11.25, 0.0, 2.40, 2.40, 1.30, "circle"),
    ])
    fuse_silk = "\n".join([
        fp_rect_silk(-13.4, -5.3, 13.4, 5.3),
        fp_rect_silk(-13.8, -5.7, 13.8, 5.7, "F.CrtYd", 0.05),
        fp_text_silk("FUSE 5x20 BLX-A", 0, 0, 0, 0.85),
    ])
    write_footprint(
        "Fuseholder_BLX_A_5x20mm",
        "BLX-A 5x20mm PCB Fuse Holder with Cover",
        fuse_pads,
        fuse_silk,
        "Fuseholder_BLX_A.wrl",
    )


def write_project_files():
    fp_lib_table = """(fp_lib_table
  (version 7)
  (lib (name "SmartSoil")(type "KiCad")(uri "${KIPRJMOD}/footprints/SmartSoil.pretty")(options "")(descr "Smart Soil IoT Custom Module Footprints"))
)
"""
    with open(os.path.join(BASE_DIR, "fp-lib-table"), "w", encoding="utf-8") as f:
        f.write(fp_lib_table)

    if os.path.exists(os.path.join(BASE_DIR, "smart_soil_esp32s3.kicad_pro")):
        return  # Preserve project rules and user settings.
    pro = {
        "board": {
            "design_settings": {
                "defaults": {
                    "board_outline_line_width": 0.15,
                    "copper_line_width": 0.2,
                    "copper_text_size_h": 1.5,
                    "copper_text_size_v": 1.5,
                    "copper_text_thickness": 0.3,
                    "silk_line_width": 0.15,
                    "silk_text_size_h": 1.0,
                    "silk_text_size_v": 1.0,
                    "silk_text_thickness": 0.15,
                },
                "rules": {
                    "min_clearance": 0.2,
                    "min_through_hole_diameter": 0.3,
                    "min_track_width": 0.2,
                    "min_via_annular_width": 0.15,
                    "min_via_diameter": 0.6,
                },
            }
        },
        "meta": {"filename": "smart_soil_esp32s3.kicad_pro", "version": 1},
        "net_settings": {
            "classes": [
                {
                    "bus_width": 12,
                    "clearance": 0.25,
                    "diff_pair_gap": 0.25,
                    "diff_pair_via_gap": 0.25,
                    "diff_pair_width": 0.2,
                    "line_style": 0,
                    "microvia_diameter": 0.3,
                    "microvia_drill": 0.1,
                    "name": "Default",
                    "pcb_color": "rgba(0, 0, 0, 0.000)",
                    "schematic_color": "rgba(0, 0, 0, 0.000)",
                    "track_width": 0.4,
                    "via_diameter": 0.8,
                    "via_drill": 0.4,
                    "wire_width": 6,
                }
            ],
            "meta": {"version": 3},
        },
    }
    with open(os.path.join(BASE_DIR, "smart_soil_esp32s3.kicad_pro"), "w", encoding="utf-8") as f:
        json.dump(pro, f, indent=2)


if __name__ == "__main__":
    import models
    models.build()
    build_all_custom_footprints()
    write_project_files()
    print("3D models, footprints, and KiCad 10 project created successfully.")
