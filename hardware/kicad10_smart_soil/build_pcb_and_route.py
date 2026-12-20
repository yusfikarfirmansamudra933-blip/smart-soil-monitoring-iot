"""
Generates a complete, routed 2-layer 100x95 mm KiCad 10 PCB (smart_soil_esp32s3.kicad_pcb)
with all components mounted 100% on the Top layer (including Solar Blocking Diode D1),
official KiCad 10 3D STEP + custom VRML models, explicit 2-layer 45 degree routing,
Top/Bottom GND copper zones, WiFi antenna copper keepout, and BOM.csv.
"""

import csv
import shutil
import sys
from pathlib import Path
import math
import os
import re
import uuid

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
CLI = shutil.which("kicad-cli") or str(Path(sys.executable).with_name("kicad-cli.exe"))
KICAD_FP_DIR = os.environ.get("KICAD10_FOOTPRINT_DIR") or str(
    Path(CLI).resolve().parents[1] / "share" / "kicad" / "footprints"
)
CUSTOM_FP_DIR = os.path.join(BASE_DIR, "footprints", "SmartSoil.pretty")

BX, BY = 50.0, 50.0
BW, BH = 100.0, 95.0  # 100 x 95 mm compact board (<= 100x100mm promo tier!)

NET_LIST = [
    "",
    "GND",
    "+5V",
    "+3V3",
    "SOLAR_RAW",
    "SOLAR_DIODE",
    "SOLAR_FUSED",
    "SOLAR_MPPT",
    "BATT_RAW",
    "BATT_FUSED",
    "BATT_SYS",
    "BATT_SW",
    "I2C0_SDA",
    "I2C0_SCL",
    "I2C1_SDA",
    "I2C1_SCL",
    "PH_ADC",
    "DMS_CTRL",
    "MOIST_ADC",
    "ONEWIRE_DQ",
    "BUZZER_GPIO",
    "BUZZER_POS",
]
NET_ID = {name: idx for idx, name in enumerate(NET_LIST)}

POWER_NETS = {
    "+5V",
    "+3V3",
    "SOLAR_RAW",
    "SOLAR_DIODE",
    "SOLAR_FUSED",
    "SOLAR_MPPT",
    "BATT_RAW",
    "BATT_FUSED",
    "BATT_SYS",
    "BATT_SW",
}

PLACEMENTS = [
    # Main MCU (Top-Right, vertical, antenna at top edge)
    {
        "ref": "U1",
        "val": "ESP32-S3-N16R8",
        "lib": "SmartSoil",
        "fp": "ESP32_S3_DevKitC_1_N16R8",
        "pos": (80.5, 39.5),
        "pads": {
            "1": "+3V3",
            "2": "+3V3",
            "4": "ONEWIRE_DQ",
            "5": "MOIST_ADC",
            "6": "PH_ADC",
            "7": "DMS_CTRL",
            "12": "I2C0_SDA",
            "15": "I2C0_SCL",
            "16": "I2C1_SDA",
            "17": "I2C1_SCL",
            "21": "+5V",
            "22": "GND",
            "23": "GND",
            "24": "GND",
            "41": "BUZZER_GPIO",
            "44": "GND",
        },
    },
    # Power & Charging Left Column
    {
        "ref": "U2",
        "val": "BOOST_1S_5V",
        "lib": "SmartSoil",
        "fp": "Boost_5V_Wire",
        "pos": (34.0, 16.0),
        "pads": {"1": "BATT_SW", "2": "GND", "3": "+5V", "4": "GND"},
    },
    {
        "ref": "U3",
        "val": "CN3791_1S_4V2",
        "lib": "SmartSoil",
        "fp": "Module_CN3791_MPPT",
        "pos": (28.0, 39.5),
        "pads": {
            "1": "SOLAR_MPPT",
            "2": "GND",
            "3": "GND",
            "4": "BATT_SYS",
        },
    },
    {
        "ref": "U4",
        "val": "INA226_SOLAR",
        "lib": "SmartSoil",
        "fp": "Module_INA226_CJMCU",
        "pos": (15.5, 61.0),
        "pads": {
            "1": "+3V3",
            "2": "GND",
            "3": "I2C0_SDA",
            "4": "I2C0_SCL",
            "6": "SOLAR_FUSED",
            "7": "SOLAR_MPPT",
            "8": "SOLAR_FUSED",
        },
    },
    {
        "ref": "U5",
        "val": "INA226_BATT",
        "lib": "SmartSoil",
        "fp": "Module_INA226_R010",
        "pos": (39.0, 61.0),
        "pads": {
            "1": "+3V3",
            "2": "GND",
            "3": "I2C1_SDA",
            "4": "I2C1_SCL",
            "6": "BATT_FUSED",
            "7": "BATT_SYS",
            "8": "BATT_FUSED",
        },
    },
    # Center Filter Caps, Switch, & Buzzer (No Transistor!)
    {
        "ref": "C1",
        "val": "470uF_25V",
        "lib": "Capacitor_THT",
        "fp": "CP_Radial_D8.0mm_P3.50mm",
        "pos": (54.5, 6.75),
        "pads": {"1": "BATT_SW", "2": "GND"},
    },
    {
        "ref": "C2",
        "val": "470uF_16V",
        "lib": "Capacitor_THT",
        "fp": "CP_Radial_D8.0mm_P3.50mm",
        "pos": (10.0, 16.25),
        "pads": {"1": "+5V", "2": "GND"},
    },
    {
        "ref": "C3",
        "val": "100nF",
        "lib": "Capacitor_THT",
        "fp": "C_Rect_L7.0mm_W2.5mm_P5.00mm",
        "pos": (52.0, 22.5),
        "pads": {"1": "+5V", "2": "GND"},
    },
    {
        "ref": "C4",
        "val": "100nF",
        "lib": "Capacitor_THT",
        "fp": "C_Rect_L7.0mm_W2.5mm_P5.00mm",
        "pos": (59.5, 22.5),
        "pads": {"1": "+3V3", "2": "GND"},
    },
    {
        "ref": "SW1",
        "val": "SPST_EXT_5A_DC",
        "lib": "SmartSoil",
        "fp": "Terminal_Ext_SW_P3.50",
        "pos": (54.5, 32.5),
        "pads": {"1": "BATT_SYS", "2": "BATT_SW"},
    },
    {
        "ref": "BZ1",
        "val": "ACTIVE_BUZZER",
        "lib": "Buzzer_Beeper",
        "fp": "Buzzer_12x9.5RM7.6",
        "pos": (55.0, 47.0),
        "pads": {"1": "BUZZER_POS", "2": "GND"},
    },
    {
        "ref": "R2",
        "val": "47R",
        "lib": "Resistor_THT",
        "fp": "R_Axial_DIN0207_L6.3mm_D2.5mm_P10.16mm_Horizontal",
        "pos": (53.0, 57.5),
        "pads": {"1": "BUZZER_GPIO", "2": "BUZZER_POS"},
    },
    # Top-Mounted Solar Blocking Diode + Dual BLX-A Fuse Holders + 1-Wire Pullup
    {
        "ref": "D1",
        "val": "1N5822",
        "lib": "Diode_THT",
        "fp": "D_DO-201AD_P12.70mm_Horizontal",
        "pos": (6.5, 77.0),
        "pads": {"1": "SOLAR_DIODE", "2": "SOLAR_RAW"},
    },
    {
        "ref": "F1",
        "val": "FUSE_SOLAR_1A",
        "lib": "SmartSoil",
        "fp": "Fuseholder_BLX_A_5x20mm",
        "pos": (37.5, 77.5),
        "pads": {"1": "SOLAR_DIODE", "2": "SOLAR_FUSED"},
    },
    {
        "ref": "F2",
        "val": "FUSE_BATT_3A",
        "lib": "SmartSoil",
        "fp": "Fuseholder_BLX_A_5x20mm",
        "pos": (66.5, 77.5),
        "pads": {"1": "BATT_RAW", "2": "BATT_FUSED"},
    },
    {
        "ref": "R1",
        "val": "4.7k",
        "lib": "Resistor_THT",
        "fp": "R_Axial_DIN0207_L6.3mm_D2.5mm_P10.16mm_Horizontal",
        "pos": (82.5, 79.0),
        "pads": {"1": "+3V3", "2": "ONEWIRE_DQ"},
    },
    {
        "ref": "J7",
        "val": "ADS1115_I2C",
        "lib": "Connector_PinHeader_2.54mm",
        "fp": "PinHeader_1x04_P2.54mm_Vertical",
        "pos": (61.5, 61.5),
        "pads": {"1": "+3V3", "2": "GND", "3": "I2C0_SCL", "4": "I2C0_SDA"},
    },
    # Bottom-Edge External Connectors (Power Left -> 3 Soil Sensors Right)
    {
        "ref": "J1",
        "val": "SOLAR_IN",
        "lib": "TerminalBlock_Phoenix",
        "fp": "TerminalBlock_Phoenix_MKDS-1,5-2-5.08_1x02_P5.08mm_Horizontal",
        "pos": (9.5, 89.5),
        "pads": {"1": "SOLAR_RAW", "2": "GND"},
    },
    {
        "ref": "J2",
        "val": "BATT_1S6P",
        "lib": "TerminalBlock_Phoenix",
        "fp": "TerminalBlock_Phoenix_MKDS-1,5-2-5.08_1x02_P5.08mm_Horizontal",
        "pos": (22.5, 89.5),
        "pads": {"1": "BATT_RAW", "2": "GND"},
    },
    {
        "ref": "J4",
        "val": "PH_DMS_5P",
        "lib": "Connector_JST",
        "fp": "JST_XH_B5B-XH-A_1x05_P2.50mm_Vertical",
        "pos": (49.5, 89.5),
        "pads": {"1": "+5V", "2": "GND", "3": "DMS_CTRL", "4": "PH_ADC", "5": "GND"},
    },
    {
        "ref": "J5",
        "val": "MOIST_3P",
        "lib": "Connector_JST",
        "fp": "JST_XH_B3B-XH-A_1x03_P2.50mm_Vertical",
        "pos": (67.0, 89.5),
        "pads": {"1": "+3V3", "2": "GND", "3": "MOIST_ADC"},
    },
    {
        "ref": "J6",
        "val": "DS18B20_3P",
        "lib": "Connector_JST",
        "fp": "JST_XH_B3B-XH-A_1x03_P2.50mm_Vertical",
        "pos": (80.0, 89.5),
        "pads": {"1": "+3V3", "2": "GND", "3": "ONEWIRE_DQ"},
    },
]


for i, (net, pos) in enumerate([
        ("GND", (8, 25)), ("+5V", (16, 25)), ("BATT_SYS", (54.5, 40))], 1):
    PLACEMENTS.append({"ref": f"TP{i}", "lib": "TestPoint", "fp": "TestPoint_THTPad_D2.0mm_Drill1.0mm",
                       "pos": pos, "pads": {"1": net}})


def u():
    return str(uuid.uuid4())


def load_footprint_file(lib, fp_name):
    if lib == "SmartSoil":
        path = os.path.join(CUSTOM_FP_DIR, f"{fp_name}.kicad_mod")
    else:
        path = os.path.join(KICAD_FP_DIR, f"{lib}.pretty", f"{fp_name}.kicad_mod")
    with open(path, "r", encoding="utf-8") as f:
        return f.read()


def extract_top_level_blocks(text):
    """Splits top-level child S-expressions inside (footprint ...)."""
    start = text.find("(")
    inner_start = text.find("\n", start) + 1
    end = text.rfind(")")
    body = text[inner_start:end]

    blocks = []
    depth = 0
    cur_start = None
    in_str = False
    esc = False
    for i, ch in enumerate(body):
        if esc:
            esc = False
            continue
        if ch == "\\":
            esc = True
            continue
        if ch == '"':
            in_str = not in_str
            continue
        if in_str:
            continue
        if ch == "(":
            if depth == 0:
                cur_start = i
            depth += 1
        elif ch == ")":
            depth -= 1
            if depth == 0 and cur_start is not None:
                blocks.append(body[cur_start : i + 1])
                cur_start = None
    return blocks


def instantiate_footprint(comp):
    raw = load_footprint_file(comp["lib"], comp["fp"])
    blocks = extract_top_level_blocks(raw)
    fx = BX + comp["pos"][0]
    fy = BY + comp["pos"][1]
    ref = comp["ref"]
    val = comp["val"]
    pad_map = comp["pads"]

    kept_blocks = []
    parsed_pads = []

    skip_heads = {
        "version",
        "generator",
        "generator_version",
        "layer",
        "descr",
        "tags",

        "property",
        "embedded_fonts",
    }

    for blk in blocks:
        m_head = re.match(r"^\(\s*([^\s\)]+)", blk)
        if not m_head:
            continue
        head = m_head.group(1)
        if head in skip_heads:
            continue
        if head == "pad":
            # Parse pad number, position, and size
            m_num = re.match(r'^\(\s*pad\s+"([^"]*)"', blk)
            pnum = m_num.group(1) if m_num else ""
            m_at = re.search(r"\(\s*at\s+([-\d\.]+)\s+([-\d\.]+)(?:\s+([-\d\.]+))?\s*\)", blk)
            px = float(m_at.group(1)) if m_at else 0.0
            py = float(m_at.group(2)) if m_at else 0.0
            m_sz = re.search(r"\(\s*size\s+([-\d\.]+)\s+([-\d\.]+)\s*\)", blk)
            sx = float(m_sz.group(1)) if m_sz else 1.7
            sy = float(m_sz.group(2)) if m_sz else 1.7

            net_name = pad_map.get(pnum, "")
            nid = NET_ID.get(net_name, 0)
            net_clause = f'\n\t\t(net {nid} "{net_name}")\n\t\t(uuid "{u()}")' if net_name else f'\n\t\t(uuid "{u()}")'
            blk_with_net = blk[:-1] + net_clause + "\n\t)"
            kept_blocks.append("\t" + blk_with_net)

            parsed_pads.append(
                {
                    "ref": ref,
                    "pad": pnum,
                    "x": fx + px,
                    "y": fy + py,
                    "rx": sx / 2.0,
                    "ry": sy / 2.0,
                    "net": net_name,
                    "nid": nid,
                }
            )
        else:
            kept_blocks.append("\t" + blk)

    dx,dy = {
        "C1":(8,0), "C2":(7.8,0), "D1":(6.35,4.2), "BZ1":(4,0),
        "J7":(-3.2,3.8), "U1":(0,0), "U2":(0,-2.7), "SW1":(1.75,2.33), "TP1":(0,-2.2), "TP2":(0,-2.2), "TP3":(3.6,0), "U3":(0,1),
        "R2":(5,-2.6), "C3":(2.5,3.3), "C4":(2.5,3.3)
    }.get(ref, (0,-3.2))
    if ref in ("J1","J2","J4","J5","J6"):
        dx,dy = {"J1":(2.5,0),"J2":(2.5,0),"J4":(5,0),"J5":(2.5,0),"J6":(2.5,0)}[ref]
        dy = -5.86 if ref not in ("J1","J2") else 0
        if ref in ("J1","J2"):
            dx = 2.54
    fp_sexpr = f"""\t(footprint "{comp['lib']}:{comp['fp']}"
\t\t(layer "F.Cu")
\t\t(uuid "{u()}")
\t\t(at {fx:.3f} {fy:.3f})
\t\t(path "/{symbol_uuid(ref)}")
\t\t(property "Reference" "{ref}"
\t\t\t(at {dx} {dy} 0)
\t\t\t(layer "F.SilkS")
\t\t\t(uuid "{u()}")
\t\t\t(effects (font (size 1.0 1.0) (thickness 0.16)))
\t\t)
\t\t(property "Value" "{val}"
\t\t\t(at 0 3.2 0)
\t\t\t(layer "F.Fab")
\t\t\t(uuid "{u()}")
\t\t\t(effects (font (size 0.9 0.9) (thickness 0.14)))
\t\t)
{chr(10).join(kept_blocks)}
\t)"""
    return fp_sexpr, parsed_pads


def mounting_hole_sexpr(x, y, ref):
    hole = f"""\t(footprint "SmartSoil:MountingHole_M3"
\t\t(layer "F.Cu")
\t\t(uuid "{u()}")
\t\t(at {x:.3f} {y:.3f})
\t\t(attr board_only exclude_from_pos_files exclude_from_bom)
\t\t(property "Reference" "{ref}" (at 0 -3 0) (layer "F.Fab") (hide yes) (uuid "{u()}") (effects (font (size 1 1))))
\t\t(property "Value" "M3" (at 0 3 0) (layer "F.Fab") (hide yes) (uuid "{u()}") (effects (font (size 1 1))))
\t\t(fp_circle (center 0 0) (end 2.9 0) (stroke (width 0.05) (type solid)) (fill no) (layer "F.CrtYd") (uuid "{u()}"))
\t\t(fp_circle (center 0 0) (end 2.9 0) (stroke (width 0.05) (type solid)) (fill no) (layer "B.CrtYd") (uuid "{u()}"))
\t\t(fp_circle (center 0 0) (end 2.7 0) (stroke (width 0.15) (type solid)) (fill no) (layer "F.SilkS") (uuid "{u()}"))
\t\t(pad "1" np_thru_hole circle (at 0 0) (size 3.2 3.2) (drill 3.2) (layers "*.Cu" "*.Mask") (uuid "{u()}"))
\t)"""


    if ref == "H1":
        lib = re.sub(r'\(uuid "[^"]+"\)', '', hole).replace('"SmartSoil:MountingHole_M3"', '"MountingHole_M3" (version 20250901) (generator "pcbnew")').replace(f'(at {x:.3f} {y:.3f})','').replace('"H1"', '"REF**"')
        with open(os.path.join(CUSTOM_FP_DIR,"MountingHole_M3.kicad_mod"),"w",encoding="utf8") as out:
            out.write("\n".join(line.rstrip() for line in lib.strip().splitlines() if line.strip())+"\n")
    return hole


class BoardRoutes:
    def __init__(self, all_pads, hole_centers):
        self.all_pads = all_pads
        self.holes = hole_centers
        self.segments = []  # (x1, y1, x2, y2, layer_idx, width, net_name)
        self.vias = []  # (x, y, net_name)

    def in_antenna_keepout(self, x, y):
        # Top-right ESP32-S3 WiFi antenna region: rx in [70..90], ry in [0..12.5]
        rx, ry = x - BX, y - BY
        return 69.0 <= rx <= 91.0 and 0.0 <= ry <= 13.0

    def stitching_clear(self, x, y, half_w):
        if x < BX + 1.2 or x > BX + BW - 1.2 or y < BY + 1.2 or y > BY + BH - 1.2:
            return False
        if self.in_antenna_keepout(x, y):
            return False

        # Mounting holes clearance (radius 3.0mm)
        for hx, hy in self.holes:
            if math.hypot(x - hx, y - hy) < 3.0 + half_w:
                return False

        clearance = 0.30
        # Check all THT pads (exist on both layers!)
        for p in self.all_pads:
            dx = abs(x - p["x"])
            dy = abs(y - p["y"])
            if dx < (p["rx"] + half_w + clearance) and dy < (p["ry"] + half_w + clearance):
                return False

        # Check existing vias (both layers)
        for vx, vy, vnet in self.vias:
            if vnet == "GND":
                if math.hypot(x - vx, y - vy) < 0.85:
                    return False
                continue
            if math.hypot(x - vx, y - vy) < (0.42 + half_w + clearance):
                return False

        # Check existing segments on same layer (or both layers if placing a via!)
        for sx1, sy1, sx2, sy2, sl, sw, snet in self.segments:
            if self._pt_seg_dist(x, y, sx1, sy1, sx2, sy2) < (sw / 2.0 + half_w + clearance):
                return False

        return True

    @staticmethod
    def _pt_seg_dist(px, py, x1, y1, x2, y2):
        vx, vy = x2 - x1, y2 - y1
        wx, wy = px - x1, py - y1
        c1 = vx * wx + vy * wy
        if c1 <= 0:
            return math.hypot(px - x1, py - y1)
        c2 = vx * vx + vy * vy
        if c2 <= c1:
            return math.hypot(px - x2, py - y2)
        b = c1 / c2
        bx, by = x1 + b * vx, y1 + b * vy
        return math.hypot(px - bx, py - by)

from build_schematic import symbol_uuid, COMPONENTS
def build_pcb():
    import subprocess
    import xml.etree.ElementTree as ET
    cli = CLI
    xml = os.path.join(BASE_DIR, "nets.xml")
    subprocess.run([cli,"sch","export","netlist","--format","kicadxml","-o",xml,os.path.join(BASE_DIR,"smart_soil_esp32s3.kicad_sch")],check=True)
    doc = ET.parse(xml)
    os.remove(xml)
    pin_nets = {(n.get("ref"),n.get("pin")):net.get("name") for net in doc.findall("nets/net") for n in net}
    for comp in PLACEMENTS:
        ref = comp["ref"]
        comp["val"] = next(c["val"] for c in COMPONENTS if c["ref"]==ref)
        for (part,num),name in pin_nets.items():
            if part != ref:
                continue
            if name.startswith("unconnected-"):
                if name not in NET_ID:
                    NET_ID[name] = len(NET_LIST)
                    NET_LIST.append(name)
                comp["pads"][num] = name
            elif "/"+comp["pads"].get(num,"") != name:
                raise ValueError(f"Wrong net on {ref}.{num}: {name}")

    fp_sexprs = []
    all_pads = []

    for comp in PLACEMENTS:
        sx, pads = instantiate_footprint(comp)
        fp_sexprs.append(sx)
        all_pads.extend(pads)

    holes = [
        (BX + 3.5, BY + 3.5),
        (BX + BW - 3.5, BY + 3.5),
        (BX + 3.5, BY + BH - 3.5),
        (BX + BW - 3.5, BY + BH - 3.5),
    ]
    for i, (hx, hy) in enumerate(holes, 1):
        fp_sexprs.append(mounting_hole_sexpr(hx, hy, f"H{i}"))

    router = BoardRoutes(all_pads, holes)

    from routes import route_board
    route_board(router, all_pads, BX, BY)
    # Stitch the two ground pours in open areas. KiCad checks connectivity after refill.
    for rx in range(8, 94, 14):
        for ry in range(8, 88, 14):
            vx, vy = BX + rx, BY + ry
            if router.stitching_clear(vx, vy, 0.55):
                router.vias.append((vx, vy, "GND"))

    # Emit segments & vias S-expressions
    seg_sexprs = []
    for x1, y1, x2, y2, lyr, w, net_name in router.segments:
        lname = "F.Cu" if lyr == 0 else "B.Cu"
        nid = NET_ID[net_name]
        seg_sexprs.append(
            f'\t(segment (start {x1:.3f} {y1:.3f}) (end {x2:.3f} {y2:.3f}) (width {w:.2f}) (layer "{lname}") (net {nid}) (uuid "{u()}"))'
        )

    via_sexprs = []
    for vx, vy, net_name in router.vias:
        nid = NET_ID[net_name]
        via_sexprs.append(
            f'\t(via (at {vx:.3f} {vy:.3f}) (size 0.85) (drill 0.42) (layers "F.Cu" "B.Cu") (net {nid}) (uuid "{u()}"))'
        )

    # Board outline (100 x 95 mm with 2.0 mm rounded corners)
    r = 2.0
    x0, y0, x1, y1 = BX, BY, BX + BW, BY + BH
    c = 1.0 - math.cos(math.pi / 4.0)
    s = math.sin(math.pi / 4.0)
    edge_cuts = f"""
\t(gr_line (start {x0+r:.3f} {y0:.3f}) (end {x1-r:.3f} {y0:.3f}) (stroke (width 0.15) (type solid)) (layer "Edge.Cuts") (uuid "{u()}"))
\t(gr_arc (start {x1-r:.3f} {y0:.3f}) (mid {x1-r+r*s:.3f} {y0+r*c:.3f}) (end {x1:.3f} {y0+r:.3f}) (stroke (width 0.15) (type solid)) (layer "Edge.Cuts") (uuid "{u()}"))
\t(gr_line (start {x1:.3f} {y0+r:.3f}) (end {x1:.3f} {y1-r:.3f}) (stroke (width 0.15) (type solid)) (layer "Edge.Cuts") (uuid "{u()}"))
\t(gr_arc (start {x1:.3f} {y1-r:.3f}) (mid {x1-r+r*s:.3f} {y1-r+r*s:.3f}) (end {x1-r:.3f} {y1:.3f}) (stroke (width 0.15) (type solid)) (layer "Edge.Cuts") (uuid "{u()}"))
\t(gr_line (start {x1-r:.3f} {y1:.3f}) (end {x0+r:.3f} {y1:.3f}) (stroke (width 0.15) (type solid)) (layer "Edge.Cuts") (uuid "{u()}"))
\t(gr_arc (start {x0+r:.3f} {y1:.3f}) (mid {x0+r-r*s:.3f} {y1-r+r*s:.3f}) (end {x0:.3f} {y1-r:.3f}) (stroke (width 0.15) (type solid)) (layer "Edge.Cuts") (uuid "{u()}"))
\t(gr_line (start {x0:.3f} {y1-r:.3f}) (end {x0:.3f} {y0+r:.3f}) (stroke (width 0.15) (type solid)) (layer "Edge.Cuts") (uuid "{u()}"))
\t(gr_arc (start {x0:.3f} {y0+r:.3f}) (mid {x0+r-r*s:.3f} {y0+r*c:.3f}) (end {x0+r:.3f} {y0:.3f}) (stroke (width 0.15) (type solid)) (layer "Edge.Cuts") (uuid "{u()}"))
"""

    # Helpful Top Silkscreen labels (Indonesian + pinout labels)
    silk_labels = [
        (BX + 27.0, BY + 3.0, "SMART SOIL   /   v4.1   /   100 x 95 mm", 1.15),
        (BX + 34, BY + 8, "BOOST 5V   A/B OPEN", 0.93),
        (BX + 58, BY + 38.8, "EXT SW", 0.80),
        (BX + 8, BY + 27.2, "GND", 0.8),
        (BX + 16, BY + 27.2, "+5V", 0.8),
        (BX + 57.5, BY + 42, "BAT", 0.8),
        (BX + 13.0, BY + 73.2, "DIODA SURYA (ATAS)", 0.85),
        (BX + 12.0, BY + 85.0, "+ PV -", 0.80),
        (BX + 25.0, BY + 85.0, "+ 1S -", 0.80),
        (BX + 54.5, BY + 85.0, "PH+DMS (5P)", 0.80),
        (BX + 69.5, BY + 85.0, "MOIST (3P)", 0.80),
        (BX + 83.0, BY + 85.0, "DS18B20", 0.80),
    ]
    silk_sexpr = "\n".join(
        f'\t(gr_text "{txt}" (at {tx:.2f} {ty:.2f} 0) (layer "F.SilkS") (uuid "{u()}") (effects (font (size {sz:.2f} {sz:.2f}) (thickness 0.16) (bold yes))))'
        for tx, ty, txt, sz in silk_labels
    )

    # B.Silk legend is read from below. Physical positive pad is at lower X.
    for x, y, legend in [(12.04, 86, "- PV +"), (25.04, 86, "- 1S +"),
                         (33, 9, "U2   5V ONLY"), (30, 36, "1S6P   /   4.2V MAX")]:
        silk_sexpr += f'\n(gr_text "{legend}" (at {BX+x:.2f} {BY+y:.2f}) (layer "B.SilkS") (uuid "{u()}") (effects (font (size 1 1) (thickness 0.16)) (justify mirror)))'

    # Antenna Keepout Zone + Top/Bottom GND Copper Zones (filled via kicad-cli pcb drc --refill-zones --save-board)
    zones_sexpr = f"""
\t(zone
\t\t(net 0)
\t\t(net_name "")
\t\t(layers "F.Cu" "B.Cu")
\t\t(uuid "{u()}")
\t\t(hatch edge 0.5)
\t\t(connect_pads (clearance 0))
\t\t(min_thickness 0.25)
\t\t(keepout (tracks not_allowed) (vias not_allowed) (pads allowed) (copperpour not_allowed) (footprints allowed))
\t\t(fill (thermal_gap 0.5) (thermal_bridge_width 0.5))
\t\t(polygon (pts
\t\t\t(xy {BX+70.0:.2f} {BY+0.4:.2f}) (xy {BX+90.0:.2f} {BY+0.4:.2f})
\t\t\t(xy {BX+90.0:.2f} {BY+12.5:.2f}) (xy {BX+70.0:.2f} {BY+12.5:.2f})
\t\t))
\t)
\t(zone
\t\t(net 1)
\t\t(net_name "GND")
\t\t(layer "B.Cu")
\t\t(uuid "{u()}")
\t\t(hatch edge 0.5)
\t\t(priority 1)
\t\t(connect_pads yes (clearance 0.3))
\t\t(min_thickness 0.25)
\t\t(fill yes (thermal_gap 0.45) (thermal_bridge_width 0.5))
\t\t(polygon (pts
\t\t\t(xy {x0+0.6:.2f} {y0+0.6:.2f}) (xy {x1-0.6:.2f} {y0+0.6:.2f})
\t\t\t(xy {x1-0.6:.2f} {y1-0.6:.2f}) (xy {x0+0.6:.2f} {y1-0.6:.2f})
\t\t))
\t)
\t(zone
\t\t(net 1)
\t\t(net_name "GND")
\t\t(layer "F.Cu")
\t\t(uuid "{u()}")
\t\t(hatch edge 0.5)
\t\t(priority 1)
\t\t(connect_pads yes (clearance 0.3))
\t\t(min_thickness 0.25)
\t\t(fill yes (thermal_gap 0.45) (thermal_bridge_width 0.5))
\t\t(polygon (pts
\t\t\t(xy {x0+0.6:.2f} {y0+0.6:.2f}) (xy {x1-0.6:.2f} {y0+0.6:.2f})
\t\t\t(xy {x1-0.6:.2f} {y1-0.6:.2f}) (xy {x0+0.6:.2f} {y1-0.6:.2f})
\t\t))
\t)
"""

    nets_sexpr = "\n".join(f'\t(net {i} "{name}")' for i, name in enumerate(NET_LIST))

    pcb_text = f"""(kicad_pcb
\t(version 20250907)
\t(generator "pcbnew")
\t(generator_version "10.0")
\t(general
\t\t(thickness 1.6)
\t\t(legacy_teardrops no)
\t)
\t(paper "A4")
\t(title_block
\t\t(title "Smart Soil Monitoring IoT - Compact 2-Layer PCB (100x95 mm)")
\t\t(date "2026-12-20")
\t\t(rev "v4.1")
\t\t(company "Smart Soil Plant Monitoring Project")
\t)
\t(layers
\t\t(0 "F.Cu" signal)
\t\t(2 "B.Cu" signal)
\t\t(9 "F.Adhes" user "F.Adhesive")
\t\t(11 "B.Adhes" user "B.Adhesive")
\t\t(13 "F.Paste" user)
\t\t(15 "B.Paste" user)
\t\t(5 "F.SilkS" user "F.Silkscreen")
\t\t(7 "B.SilkS" user "B.Silkscreen")
\t\t(1 "F.Mask" user)
\t\t(3 "B.Mask" user)
\t\t(17 "Dwgs.User" user "User.Drawings")
\t\t(19 "Cmts.User" user "User.Comments")
\t\t(21 "Eco1.User" user "User.Eco1")
\t\t(23 "Eco2.User" user "User.Eco2")
\t\t(25 "Edge.Cuts" user)
\t\t(27 "Margin" user)
\t\t(31 "F.CrtYd" user "F.Courtyard")
\t\t(29 "B.CrtYd" user "B.Courtyard")
\t\t(35 "F.Fab" user)
\t\t(33 "B.Fab" user)
\t)
\t(setup
\t\t(stackup
\t\t\t(layer "F.SilkS" (type "Top Silk Screen") (color "White"))
\t\t\t(layer "F.Paste" (type "Top Solder Paste"))
\t\t\t(layer "F.Mask" (type "Top Solder Mask") (color "Green") (thickness 0.01))
\t\t\t(layer "F.Cu" (type "copper") (thickness 0.035))
\t\t\t(layer "dielectric 1" (type "core") (thickness 1.51) (material "FR4") (epsilon_r 4.5) (loss_tangent 0.02))
\t\t\t(layer "B.Cu" (type "copper") (thickness 0.035))
\t\t\t(layer "B.Mask" (type "Bottom Solder Mask") (color "Green") (thickness 0.01))
\t\t\t(layer "B.Paste" (type "Bottom Solder Paste"))
\t\t\t(layer "B.SilkS" (type "Bottom Silk Screen") (color "White"))
\t\t\t(copper_finish "HAL snpb")
\t\t\t(dielectric_constraints no)
\t\t)
\t\t(pad_to_mask_clearance 0)
\t\t(allow_soldermask_bridges_in_footprints no)
\t)
{nets_sexpr}
{edge_cuts}
{silk_sexpr}
{chr(10).join(fp_sexprs)}
{chr(10).join(seg_sexprs)}
{chr(10).join(via_sexprs)}
{zones_sexpr}
\t(embedded_fonts no)
)
"""
    for name in NET_LIST:
        if name and not name.startswith("unconnected-"):
            pcb_text = pcb_text.replace(f'(net {NET_ID[name]} "{name}")', f'(net {NET_ID[name]} "/{name}")').replace(f'(net_name "{name}")', f'(net_name "/{name}")')
    pcb_path = os.path.join(BASE_DIR, "smart_soil_esp32s3.kicad_pcb")
    with open(pcb_path, "w", encoding="utf-8") as f:
        f.write(pcb_text)

    # Also write Bill of Materials (BOM.csv)
    bom_path = os.path.join(BASE_DIR, "exports", "BOM_SmartSoil_PCB.csv")
    os.makedirs(os.path.dirname(bom_path), exist_ok=True)
    with open(bom_path, "w", newline="", encoding="utf-8") as bf:
        w = csv.writer(bf)
        w.writerow(["Reference", "Component / Value", "Footprint", "Side", "X_mm", "Y_mm", "Assembly"])
        for c in PLACEMENTS:
            w.writerow([c["ref"], c["val"], f"{c['lib']}:{c['fp']}", "TOP", c["pos"][0], c["pos"][1], {
                "U1": "Elevated sockets 16 mm / verify USB clearance over F2",
                "U2": "Wire pads / insulated mount / A and B open / verify 5V",
                "U3": "1S only / verify charge termination before use",
                "U5": "10 mOhm shunt / calibrate and verify current rating",
                "SW1": "Terminal to external SPST >=5A DC / check inrush",
                "J2": "Protected 1S6P pack / BMS P+ P- / 12Ah",
                "F1": "Provisional DC fuse / verify panel Isc",
                "F2": "Provisional DC fuse / validate I2t and wire rating",
            }.get(c["ref"], "Bare pad" if c["ref"].startswith("TP") else "")])

    print(
        f"Generated PCB: {pcb_path} | Segments: {len(router.segments)} | Vias: {len(router.vias)}"
    )


if __name__ == "__main__":
    build_pcb()
    # Store filled pours; some ground returns rely on these copper planes.
    import subprocess
    subprocess.run([CLI, "pcb", "drc", "--all-track-errors", "--schematic-parity",
                    "--severity-all", "--refill-zones", "--save-board",
                    "--exit-code-violations", "-o", "exports/drc_report.txt",
                    "smart_soil_esp32s3.kicad_pcb"], cwd=BASE_DIR, check=True)
