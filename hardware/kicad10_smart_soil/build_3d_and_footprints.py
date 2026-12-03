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


def vrml_header():
    return "#VRML V2.0 utf8\n# Smart Soil IoT KiCad 10 3D Model (1 unit = 1 mm with 0.39370079 footprint scale)\n\n"


import math


def vrml_ifs(verts, faces, rgb, shininess=0.25, specular=(0.2, 0.2, 0.2)):
    r, g, b = rgb
    sr, sg, sb = specular
    pts = ",\n          ".join(f"{x:.3f} {y:.3f} {z:.3f}" for x, y, z in verts)
    idxs = ",\n        ".join(
        ", ".join(str(i) for i in face) + ", -1" for face in faces
    )
    return f"""Shape {{
  appearance Appearance {{
    material Material {{
      diffuseColor {r:.3f} {g:.3f} {b:.3f}
      specularColor {sr:.3f} {sg:.3f} {sb:.3f}
      shininess {shininess:.2f}
    }}
  }}
  geometry IndexedFaceSet {{
    solid FALSE
    coord Coordinate {{
      point [
          {pts}
      ]
    }}
    coordIndex [
        {idxs}
    ]
  }}
}}
"""


def vrml_box(tx, ty, tz, sx, sy, sz, rgb, shininess=0.25, specular=(0.2, 0.2, 0.2)):
    hx, hy, hz = sx / 2.0, sy / 2.0, sz / 2.0
    verts = [
        (tx - hx, ty - hy, tz - hz),
        (tx + hx, ty - hy, tz - hz),
        (tx + hx, ty + hy, tz - hz),
        (tx - hx, ty + hy, tz - hz),
        (tx - hx, ty - hy, tz + hz),
        (tx + hx, ty - hy, tz + hz),
        (tx + hx, ty + hy, tz + hz),
        (tx - hx, ty + hy, tz + hz),
    ]
    faces = [
        (4, 5, 6, 7),  # top (+Z)
        (0, 3, 2, 1),  # bottom (-Z)
        (0, 1, 5, 4),  # front (-Y)
        (2, 3, 7, 6),  # back (+Y)
        (1, 2, 6, 5),  # right (+X)
        (3, 0, 4, 7),  # left (-X)
    ]
    return vrml_ifs(verts, faces, rgb, shininess, specular)


def vrml_cyl_z(tx, ty, tz, radius, height, rgb, shininess=0.45, specular=(0.35, 0.35, 0.35), segs=16):
    z0 = tz - height / 2.0
    z1 = tz + height / 2.0
    verts = []
    for i in range(segs):
        ang = 2.0 * math.pi * i / segs
        verts.append((tx + radius * math.cos(ang), ty + radius * math.sin(ang), z0))
    for i in range(segs):
        ang = 2.0 * math.pi * i / segs
        verts.append((tx + radius * math.cos(ang), ty + radius * math.sin(ang), z1))
    faces = []
    # Side quads
    for i in range(segs):
        nxt = (i + 1) % segs
        faces.append((i, nxt, segs + nxt, segs + i))
    # Top and bottom caps
    faces.append(tuple(segs + i for i in range(segs)))
    faces.append(tuple(reversed(range(segs))))
    return vrml_ifs(verts, faces, rgb, shininess, specular)


def build_esp32s3_wrl():
    """
    ESP32-S3-DevKitC-1 N16R8 (44-pin, 2x22 headers at 25.40mm row pitch).
    Local footprint origin (0,0) = center of board.
    Pin rows: X = -12.70 mm and X = +12.70 mm; Y from -26.67 mm to +26.67 mm (22 pins, 2.54mm pitch).
    Antenna at -Y (top), Dual USB-C at +Y (bottom) — note in KiCad PCB Y+ is down, in VRML Y+ is up!
    IMPORTANT KiCad PCB <-> VRML coordinate mapping:
    In KiCad footprints: X_vrml = +X_pcb, Y_vrml = -Y_pcb, Z_vrml = +Z_up!
    So PCB top (-Y_pcb) corresponds to +Y_vrml!
    """
    parts = [vrml_header()]
    # Two 1x22 female socket headers on main PCB (Z = 0..8.5mm) + gold pins up to daughterboard (Z = 8.5..11.0mm)
    for x_row in (-12.70, 12.70):
        parts.append(vrml_box(x_row, 0.0, 4.25, 2.50, 56.00, 8.50, (0.10, 0.10, 0.12), 0.15))
        for i in range(22):
            yv = 26.67 - i * 2.54
            parts.append(vrml_box(x_row, yv, 9.6, 0.64, 0.64, 3.0, (0.85, 0.68, 0.18), 0.7))

    # Matte Black Daughterboard PCB at Z = 10.5..12.1 mm (28.0 x 63.5 mm, shifted slightly +Y for antenna)
    z_pcb = 11.3
    parts.append(vrml_box(0.0, 1.5, z_pcb, 28.0, 63.0, 1.6, (0.08, 0.09, 0.11), 0.25))
    # Antenna dark FR4 tip (+Y_vrml = PCB -Y top) + gold meander trace
    parts.append(vrml_box(0.0, 30.0, z_pcb + 0.05, 18.0, 6.2, 1.65, (0.12, 0.12, 0.14), 0.2))
    parts.append(vrml_box(0.0, 30.8, z_pcb + 0.86, 13.5, 3.2, 0.08, (0.82, 0.66, 0.22), 0.6))

    # Brushed Nickel ESP32-S3-WROOM-1 N16R8 Shield Can (18.0 x 19.2 x 3.2 mm)
    parts.append(vrml_box(0.0, 17.0, z_pcb + 0.8 + 1.6, 18.0, 19.2, 3.2, (0.76, 0.78, 0.80), 0.65, (0.6, 0.6, 0.6)))

    # Dual USB Type-C Connectors at -Y_vrml (PCB +Y bottom edge of module, Y_vrml = -26.5)
    for x_usb in (-6.2, 6.2):
        parts.append(vrml_box(x_usb, -26.8, z_pcb + 0.8 + 1.6, 8.9, 7.4, 3.2, (0.78, 0.80, 0.83), 0.7, (0.65, 0.65, 0.65)))
        parts.append(vrml_box(x_usb, -30.2, z_pcb + 0.8 + 1.6, 7.6, 0.8, 2.0, (0.12, 0.12, 0.14), 0.2))

    # BOOT & RST Tactile Buttons
    for x_btn in (-7.2, 7.2):
        parts.append(vrml_box(x_btn, -16.5, z_pcb + 0.8 + 0.7, 4.2, 3.2, 1.4, (0.75, 0.75, 0.78), 0.5))
        parts.append(vrml_cyl_z(x_btn, -16.5, z_pcb + 0.8 + 1.6, 1.1, 0.8, (0.12, 0.12, 0.14), 0.2))

    # AMS1117 LDO + CH343 UART chip + WS2812 RGB LED package
    parts.append(vrml_box(-4.5, -5.0, z_pcb + 0.8 + 0.8, 6.5, 3.5, 1.6, (0.12, 0.12, 0.14), 0.2))
    parts.append(vrml_box(4.5, -8.5, z_pcb + 0.8 + 0.5, 4.5, 4.5, 1.0, (0.12, 0.12, 0.14), 0.2))
    parts.append(vrml_box(-5.5, -11.5, z_pcb + 0.8 + 0.6, 5.0, 5.0, 1.2, (0.92, 0.92, 0.94), 0.4))

    with open(os.path.join(MODEL_DIR, "ESP32_S3_DevKitC_1_N16R8.wrl"), "w", encoding="utf-8") as f:
        f.write("".join(parts))


def build_lm2596_wrl():
    """
    LM2596 DC-DC Buck Converter Module (43.0 x 21.0 mm).
    Origin (0,0) = center. Pads at X = +/-19.5 mm, Y = +/-7.62 mm.
    """
    parts = [vrml_header()]
    # 4 corner header pins + plastic spacers (Z = 0..5.0 mm)
    for xp in (-19.5, 19.5):
        for yp in (-7.62, 7.62):
            parts.append(vrml_box(xp, yp, 2.0, 2.5, 2.5, 4.0, (0.10, 0.10, 0.12), 0.15))
            parts.append(vrml_cyl_z(xp, yp, 4.2, 0.45, 7.5, (0.85, 0.68, 0.18), 0.7))

    z_pcb = 4.8
    # Royal Blue Module PCB (43.0 x 21.0 x 1.6 mm)
    parts.append(vrml_box(0.0, 0.0, z_pcb, 43.0, 21.0, 1.6, (0.06, 0.26, 0.58), 0.35))

    # Two Silver SMD Electrolytic Capacitors (IN right +X, OUT left -X)
    for xc, yc in ((13.5, 2.8), (-13.5, 2.8)):
        parts.append(vrml_box(xc, yc, z_pcb + 0.8 + 0.4, 8.3, 8.3, 0.8, (0.12, 0.12, 0.14), 0.2))
        parts.append(vrml_cyl_z(xc, yc, z_pcb + 0.8 + 5.2, 4.0, 9.2, (0.78, 0.80, 0.84), 0.7, (0.6, 0.6, 0.6)))

    # Black Shielded Inductor "470" (12 x 12 x 7 mm)
    parts.append(vrml_box(-2.5, 3.2, z_pcb + 0.8 + 3.5, 12.0, 12.0, 7.0, (0.14, 0.14, 0.16), 0.2))
    parts.append(vrml_cyl_z(-2.5, 3.2, z_pcb + 0.8 + 3.6, 5.2, 7.1, (0.20, 0.20, 0.23), 0.25))

    # LM2596S TO-263-5 IC
    parts.append(vrml_box(6.0, -3.8, z_pcb + 0.8 + 2.2, 10.2, 9.0, 4.4, (0.10, 0.10, 0.12), 0.2))

    # Blue 3296W Multi-turn Trimpot + Brass Screw
    parts.append(vrml_box(-8.0, -5.8, z_pcb + 0.8 + 4.8, 9.5, 4.8, 9.6, (0.08, 0.42, 0.82), 0.35))
    parts.append(vrml_cyl_z(-11.5, -5.8, z_pcb + 0.8 + 8.2, 1.15, 3.5, (0.86, 0.72, 0.20), 0.7))

    # SS34 Freewheeling Diode
    parts.append(vrml_box(0.0, -6.5, z_pcb + 0.8 + 1.2, 5.2, 2.8, 2.4, (0.12, 0.12, 0.14), 0.2))

    with open(os.path.join(MODEL_DIR, "Module_LM2596_Buck.wrl"), "w", encoding="utf-8") as f:
        f.write("".join(parts))


def build_cn3791_wrl():
    """
    CN3791 MPPT Solar Charge Controller Module (45.0 x 20.0 mm).
    Origin (0,0) = center.
    Bottom-left 1x4 header (VIN, GND, GND, BAT) at X = -11.43..-3.81, Y_pcb = +8.0 (Y_vrml = -8.0).
    Also mechanical support pins at (+18.0, +/-6.5).
    """
    parts = [vrml_header()]
    for i in range(4):
        xp = -11.43 + i * 2.54
        parts.append(vrml_box(xp, -8.0, 2.0, 2.5, 2.5, 4.0, (0.10, 0.10, 0.12), 0.15))
        parts.append(vrml_cyl_z(xp, -8.0, 4.2, 0.45, 7.2, (0.85, 0.68, 0.18), 0.7))
    for yp in (-6.5, 6.5):
        parts.append(vrml_box(18.5, yp, 2.0, 2.5, 2.5, 4.0, (0.10, 0.10, 0.12), 0.15))

    z_pcb = 4.8
    # Blue CN3791 PCB
    parts.append(vrml_box(0.0, 0.0, z_pcb, 45.0, 20.0, 1.6, (0.07, 0.34, 0.66), 0.35))

    # White 2-pin JST headers on Left (SOLAR IN x2) & Right (BAT/OUT x2) matching user's module
    for yj in (-4.8, 4.8):
        parts.append(vrml_box(-18.5, yj, z_pcb + 0.8 + 2.8, 5.8, 6.0, 5.6, (0.93, 0.92, 0.88), 0.25))
        parts.append(vrml_box(18.5, yj, z_pcb + 0.8 + 2.8, 5.8, 6.0, 5.6, (0.93, 0.92, 0.88), 0.25))

    # Silver Input Electrolytic Capacitor (47uF 50V)
    parts.append(vrml_cyl_z(-9.5, 3.8, z_pcb + 0.8 + 4.2, 3.3, 8.0, (0.78, 0.80, 0.84), 0.7))
    # Grey SMD Power Inductor "100"
    parts.append(vrml_box(5.5, 3.5, z_pcb + 0.8 + 2.2, 7.0, 7.0, 4.4, (0.42, 0.44, 0.47), 0.25))
    # CN3791 SSOP-10 IC + R050 Shunt
    parts.append(vrml_box(-2.0, 0.5, z_pcb + 0.8 + 0.8, 5.0, 4.0, 1.6, (0.10, 0.10, 0.12), 0.2))
    parts.append(vrml_box(5.5, -3.5, z_pcb + 0.8 + 0.5, 6.4, 3.2, 1.0, (0.15, 0.15, 0.17), 0.2))

    with open(os.path.join(MODEL_DIR, "Module_CN3791_MPPT.wrl"), "w", encoding="utf-8") as f:
        f.write("".join(parts))


def build_ina226_wrl():
    """
    INA226 High-Precision Current/Voltage Module (20.5 x 19.5 mm).
    Origin (0,0) = center.
    Top 1x8 header (VCC, GND, SDA, SCL, ALE, VBS, IN-, IN+) at Y_pcb = -7.62 (Y_vrml = +7.62),
    X from -8.89 to +8.89 mm (2.54mm pitch).
    """
    parts = [vrml_header()]
    parts.append(vrml_box(0.0, 7.62, 2.0, 20.3, 2.5, 4.0, (0.10, 0.10, 0.12), 0.15))
    for i in range(8):
        xp = -8.89 + i * 2.54
        parts.append(vrml_cyl_z(xp, 7.62, 4.2, 0.42, 7.2, (0.85, 0.68, 0.18), 0.7))

    z_pcb = 4.8
    parts.append(vrml_box(0.0, 0.0, z_pcb, 20.5, 19.5, 1.6, (0.08, 0.22, 0.52), 0.35))
    # Big R100 Shunt (2512)
    parts.append(vrml_box(0.0, -2.5, z_pcb + 0.8 + 0.6, 6.4, 3.2, 1.2, (0.12, 0.12, 0.14), 0.25))
    # INA226 MSOP-10 IC
    parts.append(vrml_box(4.5, 2.2, z_pcb + 0.8 + 0.55, 3.2, 3.2, 1.1, (0.10, 0.10, 0.12), 0.2))
    # Gold screw-pad rings at bottom
    for xs in (-2.54, 2.54):
        parts.append(vrml_cyl_z(xs, -6.8, z_pcb, 1.8, 1.7, (0.82, 0.66, 0.20), 0.65))

    with open(os.path.join(MODEL_DIR, "Module_INA226.wrl"), "w", encoding="utf-8") as f:
        f.write("".join(parts))


def build_blx_a_fuse_wrl():
    """
    BLX-A 5x20mm Black Covered PCB Fuse Holder (26.5 x 10.5 x 13.0 mm).
    Origin (0,0) = center. 2 THT pins at X = -11.25 and X = +11.25 mm (22.5mm pitch).
    """
    parts = [vrml_header()]
    for xp in (-11.25, 11.25):
        parts.append(vrml_box(xp, 0.0, -1.2, 1.0, 0.6, 3.5, (0.80, 0.82, 0.85), 0.6))
    # Matte black base + snap cover
    parts.append(vrml_box(0.0, 0.0, 4.5, 26.2, 10.2, 9.0, (0.11, 0.11, 0.13), 0.18))
    parts.append(vrml_box(0.0, 0.0, 10.5, 26.8, 10.6, 3.8, (0.15, 0.15, 0.18), 0.22))

    with open(os.path.join(MODEL_DIR, "Fuseholder_BLX_A.wrl"), "w", encoding="utf-8") as f:
        f.write("".join(parts))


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
        fp_rect_silk(-14.0, -32.0, 14.0, 30.2, "F.CrtYd", 0.05),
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

    # 2. LM2596 Buck Step-Down Module (43 x 21 mm)
    # Looking from top matching photo:
    #   Pin 1: IN+  (+19.5, +7.62)
    #   Pin 2: IN-  (+19.5, -7.62)
    #   Pin 3: OUT+ (-19.5, +7.62)
    #   Pin 4: OUT- (-19.5, -7.62)
    lm_pads = "\n".join([
        pad_tht("1", 19.50, 7.62, 2.40, 3.00, 1.20, "rect"),
        pad_tht("2", 19.50, -7.62, 2.40, 3.00, 1.20, "oval"),
        pad_tht("3", -19.50, 7.62, 2.40, 3.00, 1.20, "oval"),
        pad_tht("4", -19.50, -7.62, 2.40, 3.00, 1.20, "oval"),
    ])
    lm_silk = "\n".join([
        fp_rect_silk(-21.6, -10.6, 21.6, 10.6),
        fp_rect_silk(-22.0, -11.0, 22.0, 11.0, "F.CrtYd", 0.05),
        fp_text_silk("IN+", 16.0, 7.6, 0, 0.85),
        fp_text_silk("IN-", 16.0, -7.6, 0, 0.85),
        fp_text_silk("5V+", -15.5, 7.6, 0, 0.85),
        fp_text_silk("GND", -15.5, -7.6, 0, 0.85),
        fp_text_silk("LM2596 12V->5.0V", 0, 0, 0, 0.95),
    ])
    write_footprint(
        "Module_LM2596_Buck",
        "LM2596 DC-DC Buck Converter Module",
        lm_pads,
        lm_silk,
        "Module_LM2596_Buck.wrl",
    )

    # 3. CN3791 MPPT Solar Charge Controller Module (45 x 20 mm)
    # Bottom-left 4-pin header (2.54mm pitch):
    #   Pin 1: VIN (-11.43, +8.00)
    #   Pin 2: GND (-8.89, +8.00)
    #   Pin 3: GND (-6.35, +8.00)
    #   Pin 4: BAT (-3.81, +8.00)
    # Plus right-side BAT+/GND support header pads so user can connect via header OR JST pigtail:
    #   Pin 5: BAT_JST (+18.50, +6.50)
    #   Pin 6: GND_JST (+18.50, -6.50)
    cn_pads = "\n".join([
        pad_tht("1", -11.43, 8.00, 1.80, 1.80, 1.00, "rect"),
        pad_tht("2", -8.89, 8.00, 1.80, 1.80, 1.00, "circle"),
        pad_tht("3", -6.35, 8.00, 1.80, 1.80, 1.00, "circle"),
        pad_tht("4", -3.81, 8.00, 1.80, 1.80, 1.00, "circle"),
        pad_tht("5", 18.50, 6.50, 1.90, 1.90, 1.05, "circle"),
        pad_tht("6", 18.50, -6.50, 1.90, 1.90, 1.05, "circle"),
    ])
    cn_silk = "\n".join([
        fp_rect_silk(-22.6, -10.1, 22.6, 10.1),
        fp_rect_silk(-23.0, -10.5, 23.0, 10.5, "F.CrtYd", 0.05),
        fp_text_silk("CN3791 MPPT 3S CHARGER", 0, -2.0, 0, 0.9),
        fp_text_silk("VIN GND GND BAT", -7.6, 5.6, 0, 0.75),
        fp_text_silk("BAT+", 14.2, 6.5, 0, 0.8),
        fp_text_silk("GND", 14.2, -6.5, 0, 0.8),
    ])
    write_footprint(
        "Module_CN3791_MPPT",
        "CN3791 MPPT Solar Charger Module",
        cn_pads,
        cn_silk,
        "Module_CN3791_MPPT.wrl",
    )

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
        fp_text_silk("V G D C A B - +", 0, -4.8, 0, 0.72),
        fp_text_silk("INA226 (VBS=IN+)", 0, 2.5, 0, 0.82),
    ])
    write_footprint(
        "Module_INA226_CJMCU",
        "INA226 Bi-Directional Current/Power Monitor Module",
        "\n".join(ina_pads),
        ina_silk,
        "Module_INA226.wrl",
    )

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
    build_esp32s3_wrl()
    build_lm2596_wrl()
    build_cn3791_wrl()
    build_ina226_wrl()
    build_blx_a_fuse_wrl()
    build_all_custom_footprints()
    write_project_files()
    print("3D models, footprints, and KiCad 10 project created successfully.")
