"""Builds a demo water network for the whole of Dushanbe on real OpenStreetMap data.

Zones: every named microdistrict from OSM, plus a ~1 km grid inside the four district
boundaries where OSM names nothing (the centre, Shohmansur, the airport side). Those grid
zones are named after the nearest real street, the way metering zones (DMA) are often named.
Pipes are laid along primary/secondary/tertiary streets as the union of shortest paths from
the main treatment plant basin to each zone, sized by how many zones a pipe feeds.
The utility's real network is not public, so routes are a model.
"""
import heapq, json, math, pathlib

ROOT = pathlib.Path(__file__).resolve().parent.parent
DATA = ROOT / "data"
SOURCE = (68.7618, 38.5905)  # open basin of the gravity-fed treatment plant (OSM way 158681033)
GRID_LON, GRID_LAT = 0.0125, 0.0095  # about 1.1 x 1.05 km
NAMED_GAP_KM = 0.8                   # no grid zone this close to a named microdistrict
ROAD_REACH_KM = 0.45
STREET_REACH_KM = 1.0               # streets farther than this from any zone are outside the city

def km(a, b): return math.hypot((a[0] - b[0]) * 87.0, (a[1] - b[1]) * 111.0)
def key(lon, lat): return (round(lon, 5), round(lat, 5))

def rings(relation):
    """Joins the outer ways of a boundary relation into closed rings."""
    ways = [[(p["lon"], p["lat"]) for p in m["geometry"]] for m in relation["members"] if m["type"] == "way" and m.get("role") == "outer"]
    out = []
    while ways:
        ring = ways.pop(0)
        while ring[0] != ring[-1]:
            for i, w in enumerate(ways):
                if w[0] == ring[-1]: ring += w[1:]
                elif w[-1] == ring[-1]: ring += w[::-1][1:]
                elif w[-1] == ring[0]: ring = w + ring[1:]
                elif w[0] == ring[0]: ring = w[::-1] + ring[1:]
                else: continue
                ways.pop(i)
                break
            else:
                raise SystemExit("district boundary does not close")
        out.append(ring)
    return out

def inside(pt, ring):
    x, y, hit = pt[0], pt[1], False
    for (x1, y1), (x2, y2) in zip(ring, ring[1:]):
        if (y1 > y) != (y2 > y) and x < x1 + (y - y1) * (x2 - x1) / (y2 - y1):
            hit = not hit
    return hit

districts = []
for rel in json.load(open(DATA / "osm-districts.json"))["elements"]:
    name = (rel["tags"].get("name:ru") or rel["tags"]["name"]).replace("район ", "").replace("Район ", "")
    districts.append({"name": name, "rings": rings(rel)})

def district_of(pt):
    return next((d["name"] for d in districts if any(inside(pt, r) for r in d["rings"])), None)

def bearing(way):
    a, b = way["geometry"][0], way["geometry"][-1]
    return math.degrees(math.atan2(b["lon"] - a["lon"], b["lat"] - a["lat"])) % 360

def one_carriageway(ways):
    """A divided avenue is two one-way ways in OSM; one main runs along it, so keep one direction."""
    halves = {}
    for w in ways:
        name = w["tags"].get("name")
        if w["tags"].get("oneway") == "yes" and name:
            halves.setdefault(name, set()).add(bearing(w) < 180)
    twins = {n for n, h in halves.items() if len(h) == 2}
    return [w for w in ways if not (w["tags"].get("oneway") == "yes" and w["tags"].get("name") in twins and bearing(w) >= 180)]

roads = one_carriageway(json.load(open(DATA / "osm-roads-city.json"))["elements"])
streets = one_carriageway(json.load(open(DATA / "osm-streets-city.json"))["elements"])
graph, street_points = {}, []
for way in roads:
    pts = [key(p["lon"], p["lat"]) for p in way["geometry"]]
    for a, b in zip(pts, pts[1:]):
        graph.setdefault(a, {})[b] = km(a, b)
        graph.setdefault(b, {})[a] = km(a, b)
    name = way["tags"].get("name:ru") or way["tags"].get("name") or ""
    word = name.replace("(", " ").split()[-1] if name else ""
    if word[:1].isupper() and word.isalpha() and not word.isascii() and len(word) > 3:
        street_points += [(p, word) for p in pts[::3]]

src = min(graph, key=lambda n: km(n, SOURCE))
best, prev, queue = {src: 0.0}, {}, [(0.0, src)]
while queue:
    d, n = heapq.heappop(queue)
    if d > best[n]: continue
    for m, w in graph[n].items():
        if d + w < best.get(m, 1e9):
            best[m], prev[m] = d + w, n
            heapq.heappush(queue, (d + w, m))
reachable = list(best)

zones = []
for p in json.load(open(DATA / "osm-places-city.json"))["elements"]:
    pt = (p["lon"], p["lat"])
    dist = district_of(pt)
    if not dist: continue
    name = p["tags"].get("name:ru") or p["tags"]["name"]
    zones.append({"id": name.replace("-й микрорайон", " мкр").replace(" микрорайон", " мкр"), "lon": pt[0], "lat": pt[1], "district": dist, "named": True})

lons = [x for d in districts for r in d["rings"] for x, _ in r]
lats = [y for d in districts for r in d["rings"] for _, y in r]
used = {}
lat = min(lats) + GRID_LAT / 2
while lat < max(lats):
    lon = min(lons) + GRID_LON / 2
    while lon < max(lons):
        pt = (lon, lat)
        dist = district_of(pt)
        near_named = any(km(pt, (z["lon"], z["lat"])) < NAMED_GAP_KM for z in zones if z["named"])
        street = min(street_points, key=lambda s: km(s[0], pt))
        if dist and not near_named and km(street[0], pt) < ROAD_REACH_KM:
            base = street[1]
            used[base] = used.get(base, 0) + 1
            zones.append({"id": f"{base} {used[base]}", "lon": lon, "lat": lat, "district": dist, "named": False})
        lon += GRID_LON
    lat += GRID_LAT

for z in zones:
    z["node"] = min(reachable, key=lambda n: km(n, (z["lon"], z["lat"])))

feeds = {}
for z in zones:
    n = z["node"]
    while n != src:
        feeds.setdefault((n, prev[n]), set()).add(z["id"])
        n = prev[n]

def tier(count): return 1 if count >= 20 else 2 if count >= 5 else 3

# A street pipe fills from its upstream end, so it is cut into short pieces, each with the distance at which
# the water reaches it. One "from" per whole pipe made the thin ends pop in all at once.
PIECE_KM = 0.06

def add_pipe(level, fed, pts, reach_at):
    pid, piece, run = "p%d" % len(pipes), [pts[0]], 0.0
    start = reach_at(0, pts[0], 0.0)
    for i, (a, b) in enumerate(zip(pts, pts[1:]), 1):
        run += km(a, b)
        piece.append(b)
        if km(piece[0], b) >= PIECE_KM or i == len(pts) - 1:
            pipes.append({"type": "Feature", "properties": {"id": pid, "tier": level, "feeds": fed, "from": round(start, 3)},
                          "geometry": {"type": "LineString", "coordinates": [list(p) for p in piece]}})
            piece, start = [b], reach_at(i, b, run)

groups = {}
for (child, parent), fed in feeds.items():
    groups.setdefault(frozenset(fed), []).append((parent, child))
pipes = []
for fed, segs in groups.items():
    segs.sort(key=lambda s: best[s[0]])
    line = [list(segs[0][0])] + [list(c) for _, c in segs]
    pipes.append({"type": "Feature", "properties": {"id": "p%d" % len(pipes), "tier": tier(len(fed)), "feeds": sorted(fed), "from": round(best[segs[0][0]], 3)},
                  "geometry": {"type": "LineString", "coordinates": line}})
segments = [{"type": "Feature", "properties": {"tier": tier(len(fed)), "from": round(best[parent], 3), "feeds": sorted(fed)},
             "geometry": {"type": "LineString", "coordinates": [list(parent), list(child)]}} for (child, parent), fed in feeds.items()]

# every other street gets a thin main (tier 4 on big streets, tier 5 inside the blocks). It belongs
# to the zone it is closest to, so when that zone loses water its streets go dry with it.
tree = {frozenset(e) for e in feeds}
tap = {z["id"]: best[z["node"]] for z in zones}

def owner_of(a, b):
    mid = ((a[0] + b[0]) / 2, (a[1] + b[1]) / 2)
    near = min(zones, key=lambda z: km(mid, (z["lon"], z["lat"])))
    return near["id"] if km(mid, (near["lon"], near["lat"])) < STREET_REACH_KM else None

def street_pipes(ways, level, starts):
    for way in ways:
        pts = [key(p["lon"], p["lat"]) for p in way["geometry"]]
        run, owner = [], None
        for a, b in list(zip(pts, pts[1:])) + [(None, None)]:
            zone = owner_of(a, b) if a is not None and frozenset((a, b)) not in tree else None
            if zone and level == 4 and not (a in best and b in best):
                zone = None
            if run and zone != owner:
                line = [run[0][0]] + [e[1] for e in run]
                base, near_end = starts(line, owner)
                if near_end: line = line[::-1]
                add_pipe(level, [owner], line, lambda i, pt, walked: base + walked)
                run = []
            if zone:
                run.append((a, b))
            owner = zone

# each street pipe fills from the end nearer the water: on mains that is the end the network reaches
# first, inside a block it is the end nearer the block's tap
def from_main(line, zone):
    return min(best[line[0]], best[line[-1]]), best[line[-1]] < best[line[0]]

def from_tap(line, zone):
    node = next(z["node"] for z in zones if z["id"] == zone)
    a, b = km(node, line[0]), km(node, line[-1])
    return tap[zone] + 0.05 + min(a, b), b < a

street_pipes(roads, 4, from_main)
street_pipes(streets, 5, from_tap)
pipes.sort(key=lambda f: f["properties"]["from"])

def thin(ring, step=4): return [[round(x, 5), round(y, 5)] for x, y in ring[::step]] + [[round(ring[-1][0], 5), round(ring[-1][1], 5)]]

out = {"source": list(src),
       "areas": {"type": "FeatureCollection", "features": [{"type": "Feature", "properties": {"name": d["name"]},
                 "geometry": {"type": "MultiPolygon", "coordinates": [[thin(r)] for r in d["rings"]]}} for d in districts]},
       "districts": [{"id": z["id"], "lon": round(z["lon"], 5), "lat": round(z["lat"], 5), "district": z["district"], "named": z["named"], "tap": list(z["node"]), "reach": round(best[z["node"]], 3)} for z in zones],
       "pipes": {"type": "FeatureCollection", "features": pipes},
       "segments": {"type": "FeatureCollection", "features": segments}}
(DATA / "network.json").write_text(json.dumps(out, ensure_ascii=False))
(ROOT / "design/network.js").write_text("const NET = " + json.dumps(out, ensure_ascii=False) + ";\n")
# the dispatcher's inspection map needs only the district outlines, not the 3 MB network
(ROOT / "design/areas.js").write_text("const AREAS_GEO = " + json.dumps(out["areas"], ensure_ascii=False) + ";\n")
print(len(zones), "zones (", sum(z["named"] for z in zones), "named ),", len(pipes), "pipes,", len(segments), "segments")
for d in districts: print(" ", d["name"], sum(z["district"] == d["name"] for z in zones))

# The branches alone, smallest first, for the pages that group complaints by a shared cause
# without loading the whole network.
branches = sorted({tuple(sorted(f["properties"]["feeds"])) for f in pipes if f["properties"]["tier"] < 4 and len(f["properties"]["feeds"]) > 1}, key=len)
(ROOT / "design/branches.js").write_text("const BRANCHES = " + json.dumps([list(b) for b in branches], ensure_ascii=False) + ";\n" + (ROOT / "scripts/cause.js").read_text())
