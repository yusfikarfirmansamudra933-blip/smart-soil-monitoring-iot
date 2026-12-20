"""Explicit two-layer fanout for Smart Soil v4.1. Coordinates in mm from board origin."""
from math import hypot


def route_board(router, pads, bx, by):
    loc = {p["ref"]+"."+p["pad"]: (round(p["x"]-bx, 4), round(p["y"]-by, 4), p["net"])
           for p in pads}
    F, B = 0, 1

    def link(side, width, origin, *points):
        # A change of side adds a via at the preceding coordinate.
        x, y, net = loc[origin]
        for point in points:
            if isinstance(point, int):
                assert point != side
                if net == "BATT_FUSED":
                    for d in (-.38, .38):
                        router.vias.append((bx+x+d, by+y-d, net))
                else:
                    router.vias.append((bx+x, by+y, net))
                side = point
                continue
            if isinstance(point, str):
                u, v, other = loc[point]
                if other != net:
                    raise ValueError(f"Net mismatch: {origin} vs {point}")
            else:
                u, v = point
            dx, dy = abs(u-x), abs(v-y)
            if min(dx, dy, abs(dx-dy)) > 1e-5 or hypot(dx,dy) < .001:
                raise ValueError(f"Invalid segment {net}: {(x,y)} -> {(u,v)}")
            router.segments.append((bx+x, by+y, bx+u, by+v, side, width, net))
            x, y = u, v

    # Solar input and battery protection
    link(B,1.0,"J1.1",(9.5,86.7),"D1.2")
    link(F,1.0,"D1.1",(9.5,74),(22.75,74),"F1.1")
    link(F,1.0,"F1.2",(48.51,77.5),"U4.8")
    link(F,.85,"U4.8",(22.39,55.38),(21.31,55.38),"U4.6")
    link(F,1.0,"U4.7",(21.85,48.57),"U3.1")
    link(F,1.8,"J2.1",(29.5,82.5),(50.25,82.5),"F2.1")
    # Pair vias across each battery trace at the layer changes.
    link(F,1.8,"F2.2",(77.75,75.5),(75.91,73.66),B,(73.75,71.5),(61,71.5),(56,66.5),F,(50.39,60.89),(50.39,55.88),"U5.8")
    link(F,.6,"U5.8",(45.89,55.38),(44.81,55.38),"U5.6")
    link(F,1.8,"U5.7",(45.35,46))
    link(F,1.65,"U3.4",(32.04,46),(45.35,46))
    link(F,1.8,"TP3.1",(48.5,46),(45.35,46))
    link(F,1.8,"TP3.1","SW1.1")
    link(F,1.8,"SW1.2",(58,31),(55,28),(52,28),(49.25,25.25),(49.25,15.25),"U2.1")
    link(F,1.6,"U2.1",(51.25,6.75),"C1.1")

    # Regulator output and sensor supplies
    link(B,1.5,"U2.3",(13.75,20),"C2.1")
    link(F,1.0,"U2.3",(17,25),"TP2.1")
    link(B,1.5,"U2.3",(24.5,22.5),"C3.1")
    link(F,1.0,"C3.1",(55,25.5),(58,25.5),(63.2,30.7),(63.2,40.7),(64.8,42.3),(64.8,63.63),(64.8,71.7),(49.5,87),"J4.1")
    link(F,1.0,"U1.21",(64.8,63.63))
    link(F,.6,"U1.1","U1.2",(66.63,15.37),"C4.1")
    link(B,.6,"C4.1",(52,30),(12,30),(6.61,35.39),"U4.1")
    link(B,.6,"U4.1",(11.23,58),(25.49,58),"U5.1")
    link(B,.6,"U5.1",(38.23,61.5),"J7.1")
    link(F,.6,"J7.1",(58.5,64.5),(58.5,74.25),B,(72,74.25),F,(67,79.25),"J5.1")
    link(F,.6,"J5.1",(70,92.5),(77,92.5),"J6.1")
    link(F,.6,"J6.1",(80,81.5),"R1.1")

    # Keep the two I2C buses separate
    link(B,.30,"U4.3",(11.69,47),(14.69,44),(64.57,44),"U1.12")
    link(B,.30,"U4.4",(14.23,46.77),(15.8,45.2),(41.5,45.2),(45.3,49),(63.5,49),(64.11,48.39),"U1.15")
    link(B,.30,"U5.3",(35.19,52),(36.26,50.93),"U1.16")
    link(B,.30,"U5.4",(37.73,54.5),(39.13,55.9),(62.9,55.9),(65.33,53.47),"U1.17")
    link(B,.30,"U1.12",(72,44.97),(72,56.82),(69,59.82),(66.5,59.82),(65.9,60.42),(65.9,64.72),"J7.4")
    link(B,.30,"U1.15",(70.4,50.99),(70.4,55.4),(68.52,57.28),(66.6,57.28),(65,58.88),(65,63.08),"J7.3")

    # Separate sensor fanout, one lane for each signal
    link(F,.4,"U1.4",(83,35.65),(83,69.34),"R1.2",(85,86.66),"J6.3")
    link(F,.4,"U1.5",(80,35.19),(80,67.5),(72,75.5),"J5.3")
    link(F,.4,"U1.6",(77,34.73),(77,68),(57,88),"J4.4")
    link(F,.4,"U1.7",(74,34.27),(74,67),(54.5,86.5),"J4.3")
    link(B,.3,"U1.41",(73,58.55),F,(69.19,54.74),(66.12,54.74),B,(64.7,56.16),(64.7,57.9),(63.1,59.5),(55,59.5),"R2.1")
    link(F,.4,"R2.2",(55,49.34),"BZ1.1")
