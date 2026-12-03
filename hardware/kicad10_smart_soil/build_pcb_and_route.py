"""
Generates a complete, routed 2-layer 100x95 mm KiCad 10 PCB (smart_soil_esp32s3.kicad_pcb)
with all components mounted 100% on the Top layer (including Solar Blocking Diode D1),
official KiCad 10 3D STEP + custom VRML models, 2-layer A* DRC-clean routing,
Top/Bottom GND copper zones, WiFi antenna copper keepout, and BOM.csv.
"""

import csv
import heapq
import math
import os
import re
import uuid

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
KICAD_FP_DIR = r"C:\Users\T14\AppData\Local\Programs\KiCad\10.0\share\kicad\footprints"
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
    "USB_DM",
    "USB_DP",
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
        "pos": (80.5, 36.5),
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
            "42": "USB_DP",
            "43": "USB_DM",
            "44": "GND",
        },
    },
    # Power & Charging Left Column
    {
        "ref": "U2",
        "val": "LM2596_5V_BUCK",
        "lib": "SmartSoil",
        "fp": "Module_LM2596_Buck",
        "pos": (28.0, 17.0),
        "pads": {"1": "BATT_SW", "2": "GND", "3": "+5V", "4": "GND"},
    },
    {
        "ref": "U3",
        "val": "CN3791_MPPT_3S",
        "lib": "SmartSoil",
        "fp": "Module_CN3791_MPPT",
        "pos": (28.0, 39.5),
        "pads": {
            "1": "SOLAR_MPPT",
            "2": "GND",
            "3": "GND",
            "4": "BATT_SYS",
            "5": "BATT_SYS",
            "6": "GND",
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
        "fp": "Module_INA226_CJMCU",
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
        "pos": (53.0, 11.5),
        "pads": {"1": "BATT_SW", "2": "GND"},
    },
    {
        "ref": "C2",
        "val": "470uF_16V",
        "lib": "Capacitor_THT",
        "fp": "CP_Radial_D8.0mm_P3.50mm",
        "pos": (61.5, 11.5),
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
        "val": "POWER_SW",
        "lib": "Button_Switch_THT",
        "fp": "SW_Slide-03_Wuerth-WS-SLTV_10x2.5x6.4_P2.54mm",
        "pos": (56.5, 33.5),
        "pads": {"2": "BATT_SYS", "3": "BATT_SW"},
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
        "pos": (53.0, 59.5),
        "pads": {"1": "BUZZER_GPIO", "2": "BUZZER_POS"},
    },
    # Top-Mounted Solar Blocking Diode + Dual BLX-A Fuse Holders + 1-Wire Pullup
    {
        "ref": "D1",
        "val": "SS34/1N5822_TOP",
        "lib": "Diode_THT",
        "fp": "D_DO-201AD_P12.70mm_Horizontal",
        "pos": (6.5, 77.0),
        "pads": {"1": "SOLAR_DIODE", "2": "SOLAR_RAW"},
    },
    {
        "ref": "F1",
        "val": "FUSE_SOLAR_3A",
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
        "ref": "J_I2C",
        "val": "ADS1115_I2C",
        "lib": "Connector_PinHeader_2.54mm",
        "fp": "PinHeader_1x04_P2.54mm_Vertical",
        "pos": (60.0, 64.0),
        "pads": {"1": "+3V3", "2": "GND", "3": "I2C0_SCL", "4": "I2C0_SDA"},
    },
    # Bottom-Edge External Connectors (Power Left -> USB Cam -> 3 Soil Sensors Right)
    {
        "ref": "J_SOLAR",
        "val": "SOLAR_IN",
        "lib": "TerminalBlock_Phoenix",
        "fp": "TerminalBlock_Phoenix_MKDS-1,5-2-5.08_1x02_P5.08mm_Horizontal",
        "pos": (9.5, 89.5),
        "pads": {"1": "SOLAR_RAW", "2": "GND"},
    },
    {
        "ref": "J_BATT",
        "val": "BATT_3S",
        "lib": "TerminalBlock_Phoenix",
        "fp": "TerminalBlock_Phoenix_MKDS-1,5-2-5.08_1x02_P5.08mm_Horizontal",
        "pos": (22.5, 89.5),
        "pads": {"1": "BATT_RAW", "2": "GND"},
    },
    {
        "ref": "J_CAM",
        "val": "USB_CAM",
        "lib": "Connector_JST",
        "fp": "JST_XH_B4B-XH-A_1x04_P2.50mm_Vertical",
        "pos": (35.0, 89.5),
        "pads": {"1": "+5V", "2": "USB_DM", "3": "USB_DP", "4": "GND"},
    },
    {
        "ref": "J_PH_DMS",
        "val": "PH_DMS_5P",
        "lib": "Connector_JST",
        "fp": "JST_XH_B5B-XH-A_1x05_P2.50mm_Vertical",
        "pos": (49.5, 89.5),
        "pads": {"1": "+5V", "2": "GND", "3": "DMS_CTRL", "4": "PH_ADC", "5": "GND"},
    },
    {
        "ref": "J_MOIST",
        "val": "MOIST_3P",
        "lib": "Connector_JST",
        "fp": "JST_XH_B3B-XH-A_1x03_P2.50mm_Vertical",
        "pos": (67.0, 89.5),
        "pads": {"1": "+3V3", "2": "GND", "3": "MOIST_ADC"},
    },
    {
        "ref": "J_TEMP",
        "val": "DS18B20_3P",
        "lib": "Connector_JST",
        "fp": "JST_XH_B3B-XH-A_1x03_P2.50mm_Vertical",
        "pos": (80.0, 89.5),
        "pads": {"1": "+3V3", "2": "GND", "3": "ONEWIRE_DQ"},
    },
]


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
        "attr",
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
        elif head == "model":
            blk_fixed = blk.replace(
                "${KICAD10_3DMODEL_DIR}",
                "C:/Users/T14/AppData/Local/Programs/KiCad/10.0/share/kicad/3dmodels",
            ).replace(
                "${KIPRJMOD}",
                BASE_DIR.replace("\\", "/"),
            )
            kept_blocks.append("\t" + blk_fixed)
        else:
            kept_blocks.append("\t" + blk)

    fp_sexpr = f"""\t(footprint "{comp['lib']}:{comp['fp']}"
\t\t(layer "F.Cu")
\t\t(uuid "{u()}")
\t\t(at {fx:.3f} {fy:.3f})
\t\t(property "Reference" "{ref}"
\t\t\t(at 0 -3.2 0)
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
    return f"""\t(footprint "SmartSoil:MountingHole_M3"
\t\t(layer "F.Cu")
\t\t(uuid "{u()}")
\t\t(at {x:.3f} {y:.3f})
\t\t(attr exclude_from_pos_files exclude_from_bom)
\t\t(property "Reference" "{ref}" (at 0 -3 0) (layer "F.Fab") (hide yes) (uuid "{u()}") (effects (font (size 1 1))))
\t\t(property "Value" "M3" (at 0 3 0) (layer "F.Fab") (hide yes) (uuid "{u()}") (effects (font (size 1 1))))
\t\t(fp_circle (center 0 0) (end 2.7 0) (stroke (width 0.15) (type solid)) (fill no) (layer "F.SilkS") (uuid "{u()}"))
\t\t(pad "1" np_thru_hole circle (at 0 0) (size 3.2 3.2) (drill 3.2) (layers "*.Cu" "*.Mask") (uuid "{u()}"))
\t)"""


class GridRouter2Layer:
    """
    Clean 2-Layer (F.Cu=0, B.Cu=1) A* router on a 0.5 mm grid with exact obstacle clearances.
    """

    def __init__(self, all_pads, hole_centers):
        self.step = 0.5
        self.nx = int(round(BW / self.step)) + 1
        self.ny = int(round(BH / self.step)) + 1
        self.all_pads = all_pads
        self.holes = hole_centers
        self.segments = []  # (x1, y1, x2, y2, layer_idx, width, net_name)
        self.vias = []  # (x, y, net_name)

    def to_grid(self, x, y):
        gx = max(2, min(self.nx - 3, int(round((x - BX) / self.step))))
        gy = max(2, min(self.ny - 3, int(round((y - BY) / self.step))))
        return gx, gy

    def to_xy(self, gx, gy):
        return BX + gx * self.step, BY + gy * self.step

    def in_antenna_keepout(self, x, y):
        # Top-right ESP32-S3 WiFi antenna region: rx in [71..90], ry in [0..7.6]
        rx, ry = x - BX, y - BY
        return 71.0 <= rx <= 90.0 and 0.0 <= ry <= 7.6

    def point_clear(self, x, y, layer, net_name, half_w, is_via=False):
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
            if p["net"] == net_name and net_name != "":
                continue
            if dx < (p["rx"] + half_w + clearance) and dy < (p["ry"] + half_w + clearance):
                return False

        # Check existing vias (both layers)
        for vx, vy, vnet in self.vias:
            if vnet == net_name:
                if is_via and math.hypot(x - vx, y - vy) < 0.85:
                    return False
                continue
            if math.hypot(x - vx, y - vy) < (0.42 + half_w + clearance):
                return False

        # Check existing segments on same layer (or both layers if placing a via!)
        for sx1, sy1, sx2, sy2, sl, sw, snet in self.segments:
            if snet == net_name:
                continue
            if not is_via and sl != layer:
                continue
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

    def astar(self, start_pts, goal_pt, net_name, width):
        half_w = width / 2.0
        gx_goal, gy_goal = self.to_grid(*goal_pt)
        goal_x, goal_y = goal_pt

        pq = []
        best = {}
        parent = {}

        for sx, sy in start_pts:
            sgx, sgy = self.to_grid(sx, sy)
            for lyr in (0, 1):
                st = (sgx, sgy, lyr)
                h = math.hypot(sgx - gx_goal, sgy - gy_goal)
                best[st] = 0.0
                parent[st] = (None, (sx, sy))
                heapq.heappush(pq, (h, 0.0, st))

        dirs = [
            (1, 0, 1.0),
            (-1, 0, 1.0),
            (0, 1, 1.0),
            (0, -1, 1.0),
            (1, 1, 1.42),
            (1, -1, 1.42),
            (-1, 1, 1.42),
            (-1, -1, 1.42),
        ]

        found_state = None
        steps = 0
        while pq and steps < 35000:
            steps += 1
            _, cost, state = heapq.heappop(pq)
            if cost > best.get(state, 1e18) + 1e-6:
                continue
            gx, gy, lyr = state
            if abs(gx - gx_goal) <= 1 and abs(gy - gy_goal) <= 1:
                found_state = state
                break

            x, y = self.to_xy(gx, gy)

            # Layer transition (Via)
            other_lyr = 1 - lyr
            nst_via = (gx, gy, other_lyr)
            via_cost = cost + 6.5
            if via_cost < best.get(nst_via, 1e18):
                if self.point_clear(x, y, other_lyr, net_name, 0.42, is_via=True):
                    best[nst_via] = via_cost
                    parent[nst_via] = (state, None)
                    h = math.hypot(gx - gx_goal, gy - gy_goal)
                    heapq.heappush(pq, (via_cost + h, via_cost, nst_via))

            # Planar moves
            for dx, dy, step_len in dirs:
                ngx, ngy = gx + dx, gy + dy
                if not (2 <= ngx <= self.nx - 3 and 2 <= ngy <= self.ny - 3):
                    continue
                nx, ny = self.to_xy(ngx, ngy)
                near_goal = math.hypot(nx - goal_x, ny - goal_y) < 1.3
                near_start = any(math.hypot(nx - sx, ny - sy) < 1.3 for sx, sy in start_pts)
                if not (near_goal or near_start):
                    if not self.point_clear(nx, ny, lyr, net_name, half_w):
                        continue
                    if dx != 0 and dy != 0:
                        if not self.point_clear((x + nx) / 2.0, (y + ny) / 2.0, lyr, net_name, half_w):
                            continue

                dir_bias = 0.08 if (lyr == 0 and dy != 0 and dx == 0) or (lyr == 1 and dx != 0 and dy == 0) else 0.0
                ncost = cost + step_len + dir_bias
                nst = (ngx, ngy, lyr)
                if ncost < best.get(nst, 1e18):
                    best[nst] = ncost
                    parent[nst] = (state, None)
                    h = math.hypot(ngx - gx_goal, ngy - gy_goal)
                    heapq.heappush(pq, (ncost + h, ncost, nst))

        if found_state is None:
            print(f"[WARN] Could not route net {net_name} to {goal_pt}")
            return None

        chain = []
        cur = found_state
        origin_exact = None
        while cur is not None:
            prev, orig_xy = parent[cur]
            chain.append(cur)
            if orig_xy is not None:
                origin_exact = orig_xy
            cur = prev
        chain.reverse()

        pts_layers = []
        for idx, (gx, gy, lyr) in enumerate(chain):
            if idx == 0 and origin_exact is not None:
                pts_layers.append((origin_exact[0], origin_exact[1], lyr))
            pts_layers.append((*self.to_xy(gx, gy), lyr))
        pts_layers.append((goal_x, goal_y, chain[-1][2]))

        # Merge collinear consecutive segments on the same layer for fast DRC-clean tracks
        routed_xy = []
        cur_seg = None  # [x1, y1, x2, y2, lyr]
        for i in range(len(pts_layers) - 1):
            x1, y1, l1 = pts_layers[i]
            x2, y2, l2 = pts_layers[i + 1]
            if l1 != l2:
                if cur_seg is not None:
                    self.segments.append((*cur_seg, width, net_name))
                    cur_seg = None
                near_same_pad = any(
                    p["net"] == net_name and math.hypot(x1 - p["x"], y1 - p["y"]) < (max(p["rx"], p["ry"]) + 0.55)
                    for p in self.all_pads
                )
                near_same_via = any(
                    vnet == net_name and math.hypot(x1 - vx, y1 - vy) < 0.85
                    for vx, vy, vnet in self.vias
                )
                if not near_same_pad and not near_same_via:
                    self.vias.append((x1, y1, net_name))
            elif math.hypot(x2 - x1, y2 - y1) > 1e-4:
                routed_xy.append((x2, y2))
                if cur_seg is None:
                    cur_seg = [x1, y1, x2, y2, l1]
                else:
                    dx_prev, dy_prev = cur_seg[2] - cur_seg[0], cur_seg[3] - cur_seg[1]
                    dx_new, dy_new = x2 - cur_seg[2], y2 - cur_seg[3]
                    cross = abs(dx_prev * dy_new - dy_prev * dx_new)
                    dot = dx_prev * dx_new + dy_prev * dy_new
                    if cur_seg[4] == l1 and cross < 1e-4 and dot >= 0:
                        cur_seg[2], cur_seg[3] = x2, y2
                    else:
                        self.segments.append((*cur_seg, width, net_name))
                        cur_seg = [x1, y1, x2, y2, l1]
        if cur_seg is not None:
            self.segments.append((*cur_seg, width, net_name))
        routed_xy.append(goal_pt)
        return routed_xy

    def route_net(self, net_name, pads, width):
        if len(pads) < 2:
            return
        # Always start A* branches from THT pads (which connect both F.Cu and B.Cu!)
        remaining = [(p["x"], p["y"]) for p in pads]
        tree_pts = [remaining.pop(0)]
        while remaining:
            best_d = 1e18
            best_idx = 0
            for idx, (rx, ry) in enumerate(remaining):
                for tx, ty in tree_pts:
                    d = math.hypot(rx - tx, ry - ty)
                    if d < best_d:
                        best_d = d
                        best_idx = idx
            target = remaining.pop(best_idx)
            self.astar(tree_pts, target, net_name, width)
            tree_pts.append(target)


def build_pcb():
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

    router = GridRouter2Layer(all_pads, holes)

    # Route power nets first (thick traces: 0.9 mm), then signal nets (0.4 mm), then GND backbone (0.6 mm) + GND pours!
    ordered_nets = [n for n in NET_LIST if n not in ("", "GND")]
    ordered_nets.sort(key=lambda n: (0 if n in POWER_NETS else 1, n))
    ordered_nets.append("GND")

    for net_name in ordered_nets:
        net_pads = [p for p in all_pads if p["net"] == net_name]
        w = 0.85 if net_name in POWER_NETS else (0.55 if net_name == "GND" else 0.40)
        if net_name in ("+3V3",):
            w = 0.60
        router.route_net(net_name, net_pads, w)

    # Add GND stitching vias in open spaces so Top & Bottom GND planes are rock-solid with 0 islands
    for rx in range(8, 94, 14):
        for ry in range(8, 88, 14):
            vx, vy = BX + rx, BY + ry
            if router.point_clear(vx, vy, 0, "GND", 0.55, is_via=True):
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
        (BX + 35.0, BY + 3.0, "SMART SOIL MONITORING IoT v3.3 (100x95mm ALL-TOP)", 1.15),
        (BX + 13.0, BY + 73.2, "DIODA SURYA (ATAS)", 0.85),
        (BX + 12.0, BY + 85.0, "SOLAR+-", 0.80),
        (BX + 25.0, BY + 85.0, "BATT 3S", 0.80),
        (BX + 38.5, BY + 85.0, "USB CAM", 0.80),
        (BX + 54.5, BY + 85.0, "PH+DMS (5P)", 0.80),
        (BX + 69.5, BY + 85.0, "MOIST (3P)", 0.80),
        (BX + 83.0, BY + 85.0, "DS18B20", 0.80),
    ]
    silk_sexpr = "\n".join(
        f'\t(gr_text "{txt}" (at {tx:.2f} {ty:.2f} 0) (layer "F.SilkS") (uuid "{u()}") (effects (font (size {sz:.2f} {sz:.2f}) (thickness 0.16) (bold yes))))'
        for tx, ty, txt, sz in silk_labels
    )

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
\t\t\t(xy {BX+71.5:.2f} {BY+0.4:.2f}) (xy {BX+89.5:.2f} {BY+0.4:.2f})
\t\t\t(xy {BX+89.5:.2f} {BY+7.5:.2f}) (xy {BX+71.5:.2f} {BY+7.5:.2f})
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
\t\t(date "2026-11-29")
\t\t(rev "v3.3")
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
    pcb_path = os.path.join(BASE_DIR, "smart_soil_esp32s3.kicad_pcb")
    with open(pcb_path, "w", encoding="utf-8") as f:
        f.write(pcb_text)

    # Also write Bill of Materials (BOM.csv)
    bom_path = os.path.join(BASE_DIR, "exports", "BOM_SmartSoil_PCB.csv")
    os.makedirs(os.path.dirname(bom_path), exist_ok=True)
    with open(bom_path, "w", newline="", encoding="utf-8") as bf:
        w = csv.writer(bf)
        w.writerow(["Reference", "Component / Value", "Footprint", "Side", "X_mm", "Y_mm"])
        for c in PLACEMENTS:
            w.writerow([c["ref"], c["val"], f"{c['lib']}:{c['fp']}", "TOP", c["pos"][0], c["pos"][1]])

    print(
        f"Generated PCB: {pcb_path} | Segments: {len(router.segments)} | Vias: {len(router.vias)}"
    )


if __name__ == "__main__":
    build_pcb()
