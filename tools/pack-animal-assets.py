#!/usr/bin/env python3
"""
Packs the 8 in-game rigged 3D animals (Beach Crab, Shiba shopkeeper + 6 Café Guests) from
art-src/animals/rigged_game/*_game.glb into a compact zero-WASM TypeScript data module
(src/assets/animalModelsData.ts) that fits comfortably inside the WeChat 4096 KB hard cap.

V2 High-Craft Smooth 4-Bone Skinning Format:
- Quantized 11-bit positions + 10-bit UVs + FULL 4-bone uint8 normalized weights (exact sum=255)
- Anatomical leakage cleanup (stops ear bones warping face/crown, stops arm bones pulling chest center!)
- 2-pass manifold welded-position Laplacian weight smoothing across UV seams (eliminates armpit creases!)
- Spatially reordered triangles + zigzag varint deltas + raw RFC 1951 deflate (level 9)
- Seam-free smooth normals reconstructed at runtime by quantized-position welding
- 384x384 WebP albedo texture (inline data URI, works identically on Web singlefile & WeChat)
- Exact rest-pose bone hierarchy (name, parentIdx, translation, rotation quaternion)
"""

import argparse
import base64
import io
import json
import math
import struct
import zlib
from collections import defaultdict
from pathlib import Path
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
SRC_DIR = ROOT / "art-src" / "animals" / "rigged_game"
OUT_TS = ROOT / "src" / "assets" / "animalModelsData.ts"

ANIMALS = [
    ("crab", "01_crab", "珊瑚小蟹"),
    ("shiba", "02_shiba_hat", "店长阿柴"),
    ("fox", "03_fox_crown", "皇冠小狐狸"),
    ("cat", "04_cat_tabby", "围裙橘猫"),
    ("puppy", "05_dog_puppy", "海风小奶狗"),
    ("bunny", "06_bunny_white", "垂耳小白兔"),
    ("bear", "07_bear_stripe", "水手条纹熊"),
    ("red_panda", "08_red_panda", "小熊猫阿栗"),
]


def parse_glb(path: Path):
    data = path.read_bytes()
    magic, _ver, length = struct.unpack_from("<4sII", data, 0)
    if magic != b"glTF":
        raise ValueError(f"Not a GLB file: {path}")
    off = 12
    gltf = None
    bin_chunk = b""
    while off < length:
        clen, ctype = struct.unpack_from("<I4s", data, off)
        off += 8
        chunk = data[off : off + clen]
        off += clen
        if ctype == b"JSON":
            gltf = json.loads(chunk.decode("utf-8"))
        elif ctype == b"BIN\x00":
            bin_chunk = chunk
    assert gltf is not None
    return gltf, bin_chunk


def read_accessor(gltf, bin_chunk, idx):
    acc = gltf["accessors"][idx]
    bv = gltf["bufferViews"][acc["bufferView"]]
    comp_map = {
        5120: ("b", 1),
        5121: ("B", 1),
        5122: ("h", 2),
        5123: ("H", 2),
        5125: ("I", 4),
        5126: ("f", 4),
    }
    type_cnt = {"SCALAR": 1, "VEC2": 2, "VEC3": 3, "VEC4": 4, "MAT4": 16}
    fmt_c, csize = comp_map[acc["componentType"]]
    ncomp = type_cnt[acc["type"]]
    stride = bv.get("byteStride", csize * ncomp)
    base = bv.get("byteOffset", 0) + acc.get("byteOffset", 0)
    out = []
    for i in range(acc["count"]):
        vals = struct.unpack_from(f"<{ncomp}{fmt_c}", bin_chunk, base + i * stride)
        out.append(vals[0] if ncomp == 1 else vals)
    return out


def q_to_mat(q):
    x, y, z, w = q
    return (
        (1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)),
        (2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)),
        (2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)),
    )


def mat_mul_vec(m, v):
    return (
        m[0][0] * v[0] + m[0][1] * v[1] + m[0][2] * v[2],
        m[1][0] * v[0] + m[1][1] * v[1] + m[1][2] * v[2],
        m[2][0] * v[0] + m[2][1] * v[1] + m[2][2] * v[2],
    )


def mat_mul_mat(a, b):
    return tuple(
        tuple(sum(a[i][k] * b[k][j] for k in range(3)) for j in range(3))
        for i in range(3)
    )


def compute_bone_world_positions(bones):
    cache = {}
    def resolve(bi):
        if bi in cache:
            return cache[bi]
        b = bones[bi]
        t = tuple(b["t"])
        r = q_to_mat(b["r"])
        p = b["p"]
        if p >= 0:
            pt, pr = resolve(p)
            rt = mat_mul_vec(pr, t)
            wt = (pt[0] + rt[0], pt[1] + rt[1], pt[2] + rt[2])
            wr = mat_mul_mat(pr, r)
        else:
            wt, wr = t, r
        cache[bi] = (wt, wr)
        return wt, wr
    return {bones[i]["n"]: (i, resolve(i)[0]) for i in range(len(bones))}


def refine_and_smooth_weights(key, npos, njnt, nwgt, new_tris, bones):
    """
    1. Cleans spurious Blender heat-diffusion cross-leakage (e.g., ears pulling cheeks/crown,
       arms pulling central belly/chest stripe or opposite side).
    2. Performs 2 passes of manifold Laplacian weight smoothing across UV-seam-welded topology
       so shoulders, necks, and ears deform like plush Nintendo clay with zero jagged folds!
    """
    nb = len(bones)
    vc = len(npos)
    binfo = compute_bone_world_positions(bones)

    # Expand per-vertex dense weight vectors
    W = [[0.0] * nb for _ in range(vc)]
    for i in range(vc):
        for jj, ww in zip(njnt[i], nwgt[i]):
            if 0 <= jj < nb and ww > 1e-6:
                W[i][jj] += float(ww)
        s = sum(W[i])
        if s > 1e-6:
            W[i] = [v / s for v in W[i]]
        else:
            W[i][0] = 1.0

    # Anatomical leakage guard for the 5 bipedal café guests (Fox/Cat/Puppy/Bunny/Bear)
    if key not in ("crab", "red_panda") and "Head" in binfo and "Spine" in binfo:
        head_i, head_p = binfo["Head"]
        spine_i, spine_p = binfo["Spine"]
        pelvis_i = binfo["Pelvis"][0] if "Pelvis" in binfo else spine_i

        ear_l = binfo.get("Ear_L")
        ear_r = binfo.get("Ear_R")
        arm_l = binfo.get("UpperArm_L")
        fore_l = binfo.get("ForeArm_L")
        arm_r = binfo.get("UpperArm_R")
        fore_r = binfo.get("ForeArm_R")
        leg_l = binfo.get("Leg_L")
        leg_r = binfo.get("Leg_R")

        for i in range(vc):
            x, y, z = npos[i]
            wi = W[i]

            # 1) Ears MUST NOT warp the lower face, snout, or opposite half of the head!
            if ear_l:
                ei, ep = ear_l
                if wi[ei] > 0 and (x < 0.015 or y < ep[1] - 0.095):
                    # Smoothly ramp off ear influence below ear base
                    keep = 0.0 if (x < 0.015 or y < ep[1] - 0.145) else max(0.0, (y - (ep[1] - 0.145)) / 0.05)
                    leak = wi[ei] * (1.0 - keep)
                    wi[ei] -= leak
                    wi[head_i] += leak
            if ear_r:
                ei, ep = ear_r
                if wi[ei] > 0 and (x > -0.015 or y < ep[1] - 0.095):
                    keep = 0.0 if (x > -0.015 or y < ep[1] - 0.145) else max(0.0, (y - (ep[1] - 0.145)) / 0.05)
                    leak = wi[ei] * (1.0 - keep)
                    wi[ei] -= leak
                    wi[head_i] += leak

            # 2) Arms MUST NOT pull the center chest/belly stripes, head/chin, or opposite side!
            if arm_l:
                ai, ap = arm_l
                fi = fore_l[0] if fore_l else -1
                arm_bones = [ai] + ([fi] if fi >= 0 else [])
                # Arm root sits at ap[0] (>0). Center chest |x| < ap[0]*0.68 stays firmly on Spine!
                chest_cut = ap[0] * 0.64
                if x < chest_cut or y > head_p[1] + 0.045:
                    t_x = max(0.0, min(1.0, (x - (chest_cut - 0.045)) / 0.045)) if x < chest_cut else 1.0
                    t_y = max(0.0, min(1.0, ((head_p[1] + 0.075) - y) / 0.03)) if y > head_p[1] + 0.045 else 1.0
                    keep = t_x * t_y
                    dst_b = head_i if y > head_p[1] + 0.02 else spine_i
                    for ab in arm_bones:
                        if wi[ab] > 0:
                            leak = wi[ab] * (1.0 - keep)
                            wi[ab] -= leak
                            wi[dst_b] += leak
            if arm_r:
                ai, ap = arm_r
                fi = fore_r[0] if fore_r else -1
                arm_bones = [ai] + ([fi] if fi >= 0 else [])
                chest_cut = ap[0] * 0.64  # negative
                if x > chest_cut or y > head_p[1] + 0.045:
                    t_x = max(0.0, min(1.0, ((chest_cut + 0.045) - x) / 0.045)) if x > chest_cut else 1.0
                    t_y = max(0.0, min(1.0, ((head_p[1] + 0.075) - y) / 0.03)) if y > head_p[1] + 0.045 else 1.0
                    keep = t_x * t_y
                    dst_b = head_i if y > head_p[1] + 0.02 else spine_i
                    for ab in arm_bones:
                        if wi[ab] > 0:
                            leak = wi[ab] * (1.0 - keep)
                            wi[ab] -= leak
                            wi[dst_b] += leak

            # 3) Legs MUST NOT leak onto upper torso/arms
            if leg_l and y > spine_p[1] - 0.02 and wi[leg_l[0]] > 0:
                wi[pelvis_i] += wi[leg_l[0]]
                wi[leg_l[0]] = 0.0
            if leg_r and y > spine_p[1] - 0.02 and wi[leg_r[0]] > 0:
                wi[pelvis_i] += wi[leg_r[0]]
                wi[leg_r[0]] = 0.0

    # Build welded-position manifold vertex adjacency graph so smoothing is 100% UV-seam-free!
    weld_map = {}
    v_to_w = [0] * vc
    w_to_vs = []
    for i, p in enumerate(npos):
        k = (round(p[0] * 2000), round(p[1] * 2000), round(p[2] * 2000))
        wi = weld_map.get(k)
        if wi is None:
            wi = len(w_to_vs)
            weld_map[k] = wi
            w_to_vs.append([])
        v_to_w[i] = wi
        w_to_vs[wi].append(i)

    nw = len(w_to_vs)
    # Average weights across welded seam duplicates first
    Ww = [[0.0] * nb for _ in range(nw)]
    for wi, vs in enumerate(w_to_vs):
        inv = 1.0 / len(vs)
        for v in vs:
            for b in range(nb):
                Ww[wi][b] += W[v][b] * inv

    adj = [set() for _ in range(nw)]
    for a, b, c in new_tris:
        wa, wb, wc = v_to_w[a], v_to_w[b], v_to_w[c]
        if wa != wb:
            adj[wa].add(wb); adj[wb].add(wa)
        if wb != wc:
            adj[wb].add(wc); adj[wc].add(wb)
        if wc != wa:
            adj[wc].add(wa); adj[wa].add(wc)

    # 2-pass gentle Laplacian smoothing (alpha=0.36 -> silky shoulder/neck/ear crease blending without losing limb stiffness!)
    for _pass in range(2):
        nxt = [None] * nw
        for wi in range(nw):
            nbrs = adj[wi]
            if not nbrs:
                nxt[wi] = Ww[wi]
                continue
            cur = Ww[wi]
            inv_n = 1.0 / len(nbrs)
            alpha = 0.36
            out = [0.0] * nb
            s = 0.0
            for b in range(nb):
                avg = 0.0
                for nb_i in nbrs:
                    avg += Ww[nb_i][b]
                val = cur[b] * (1.0 - alpha) + (avg * inv_n) * alpha
                out[b] = val
                s += val
            if s > 1e-6:
                out = [v / s for v in out]
            nxt[wi] = out
        Ww = nxt

    # Quantize top-4 weights per vertex to uint8 summing strictly to 255!
    j0s, j1s, j2s, j3s = [], [], [], []
    w0s, w1s, w2s = [], [], []
    for i in range(vc):
        vec = Ww[v_to_w[i]]
        pairs = sorted(((w, bi) for bi, w in enumerate(vec) if w > 1e-5), reverse=True)[:4]
        while len(pairs) < 4:
            pairs.append((0.0, 0))
        tot = sum(p[0] for p in pairs)
        if tot <= 1e-6:
            q = [255, 0, 0, 0]
        else:
            raw_f = [(p[0] / tot) * 255.0 for p in pairs]
            q = [int(math.floor(x)) for x in raw_f]
            rem = 255 - sum(q)
            fracs = sorted(range(4), key=lambda k: raw_f[k] - q[k], reverse=True)
            for k in range(rem):
                q[fracs[k]] += 1
        j0s.append(pairs[0][1])
        j1s.append(pairs[1][1])
        j2s.append(pairs[2][1])
        j3s.append(pairs[3][1])
        w0s.append(q[0])
        w1s.append(q[1])
        w2s.append(q[2])
    return j0s, j1s, j2s, j3s, w0s, w1s, w2s


def zigzag(n: int) -> int:
    return (n << 1) ^ (n >> 31)


def encode_varint(out: bytearray, u: int) -> None:
    while u >= 0x80:
        out.append((u & 0x7F) | 0x80)
        u >>= 7
    out.append(u)


def raw_deflate(data: bytes) -> bytes:
    comp = zlib.compressobj(9, zlib.DEFLATED, -15)
    return comp.compress(data) + comp.flush()


def pack_animal(
    key: str,
    slug: str,
    label: str,
    crop_guest_y: float,
    tex_size: int,
    tex_quality: int,
    source_dir: Path = SRC_DIR,
):
    glb_path = source_dir / f"{slug}_game.glb"
    gltf, bchunk = parse_glb(glb_path)
    prim = gltf["meshes"][0]["primitives"][0]
    pos = read_accessor(gltf, bchunk, prim["attributes"]["POSITION"])
    uv = read_accessor(gltf, bchunk, prim["attributes"]["TEXCOORD_0"])
    jnt = read_accessor(gltf, bchunk, prim["attributes"]["JOINTS_0"])
    wgt = read_accessor(gltf, bchunk, prim["attributes"]["WEIGHTS_0"])
    idx = read_accessor(gltf, bchunk, prim["indices"])

    # Build joint hierarchy strictly in skin.joints order so JOINTS_0 indices match 1:1
    skin = gltf["skins"][0]
    joints_nodes = skin["joints"]
    node_to_joint = {ni: ji for ji, ni in enumerate(joints_nodes)}
    parent_map = {}
    for ni, node in enumerate(gltf["nodes"]):
        for ch in node.get("children", []):
            parent_map[ch] = ni

    bones = []
    for ji, ni in enumerate(joints_nodes):
        node = gltf["nodes"][ni]
        p_node = parent_map.get(ni)
        p_joint = node_to_joint.get(p_node, -1)
        t = node.get("translation") or [0.0, 0.0, 0.0]
        r = node.get("rotation") or [0.0, 0.0, 0.0, 1.0]
        bones.append(
            {
                "n": node.get("name", f"Bone_{ji}"),
                "p": p_joint,
                "t": [round(float(v), 5) for v in t],
                "r": [round(float(v), 5) for v in r],
            }
        )

    tris = [(idx[i], idx[i + 1], idx[i + 2]) for i in range(0, len(idx), 3)]
    if crop_guest_y > 0.0 and key != "crab":
        tris = [
            t
            for t in tris
            if max(pos[t[0]][1], pos[t[1]][1], pos[t[2]][1]) >= crop_guest_y
        ]

    # Spatial sort triangles & assign compact vertex order to maximize delta-varint + deflate compression
    tris.sort(
        key=lambda t: (
            round(pos[t[0]][1] * 12),
            round(pos[t[0]][0] * 12),
            round(pos[t[0]][2] * 12),
        )
    )
    remap = {}
    new_order = []
    new_tris = []
    for a, b, c in tris:
        nt = []
        for v in (a, b, c):
            nv = remap.get(v)
            if nv is None:
                nv = len(new_order)
                remap[v] = nv
                new_order.append(v)
            nt.append(nv)
        new_tris.append((nt[0], nt[1], nt[2]))

    npos = [pos[v] for v in new_order]
    nuv = [uv[v] for v in new_order]
    njnt = [jnt[v] for v in new_order]
    nwgt = [wgt[v] for v in new_order]

    xs = [v[0] for v in npos]
    ys = [v[1] for v in npos]
    zs = [v[2] for v in npos]
    bmin = [round(min(xs), 5), round(min(ys), 5), round(min(zs), 5)]
    span = [
        round(max(1e-5, max(xs) - min(xs)), 5),
        round(max(1e-5, max(ys) - min(ys)), 5),
        round(max(1e-5, max(zs) - min(zs)), 5),
    ]

    pmax = 2047  # 11-bit position quantization (~0.0005 world units)
    umax = 1023  # 10-bit UV quantization

    buf = bytearray()
    for k in range(3):
        prev = 0
        for v in npos:
            q = max(0, min(pmax, round((v[k] - bmin[k]) / span[k] * pmax)))
            encode_varint(buf, zigzag(q - prev))
            prev = q

    for k in range(2):
        prev = 0
        for uv_pt in nuv:
            q = max(0, min(umax, round(max(0.0, min(1.0, uv_pt[k])) * umax)))
            encode_varint(buf, zigzag(q - prev))
            prev = q

    # Full 4-bone anatomically cleaned + 2-pass Laplacian smoothed weights (uint8, sum=255)
    j0s, j1s, j2s, j3s, w0s, w1s, w2s = refine_and_smooth_weights(
        key, npos, njnt, nwgt, new_tris, bones
    )
    buf += bytes(j0s)
    buf += bytes(j1s)
    buf += bytes(j2s)
    buf += bytes(j3s)
    buf += bytes(w0s)
    buf += bytes(w1s)
    buf += bytes(w2s)

    prev = 0
    for a, b, c in new_tris:
        for ii in (a, b, c):
            encode_varint(buf, zigzag(ii - prev))
            prev = ii

    deflated = raw_deflate(bytes(buf))
    geo_b64 = base64.b64encode(deflated).decode("ascii")

    # Re-encode albedo texture cleanly as WebP
    img_info = gltf["images"][0]
    ibv = gltf["bufferViews"][img_info["bufferView"]]
    ibytes = bchunk[ibv.get("byteOffset", 0) : ibv.get("byteOffset", 0) + ibv["byteLength"]]
    im = Image.open(io.BytesIO(ibytes)).convert("RGB")
    out_io = io.BytesIO()
    im.resize((tex_size, tex_size), Image.LANCZOS).save(
        out_io, format="WEBP", quality=tex_quality, method=6
    )
    tex_bytes = out_io.getvalue()
    tex_uri = "data:image/webp;base64," + base64.b64encode(tex_bytes).decode("ascii")

    print(
        f"[pack-animals v2 4-bone] {key:6s} ({slug}): {len(npos):4d} verts, {len(new_tris):4d} tris, "
        f"{len(bones):2d} bones | geo={len(deflated)/1024:4.1f}K (b64={len(geo_b64)/1024:4.1f}K) "
        f"| tex={len(tex_bytes)/1024:4.1f}K (b64={len(tex_uri)/1024:4.1f}K)"
    )

    return {
        "id": key,
        "label": label,
        "vc": len(npos),
        "tc": len(new_tris),
        "min": bmin,
        "span": span,
        "bones": bones,
        "geo": geo_b64,
        "tex": tex_uri,
    }


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--source-dir", type=Path, default=SRC_DIR, help="Rigged game GLBs (may be outside a clean checkout)")
    ap.add_argument("--crop-guest-y", type=float, default=0.0, help="Drop guest tris below Y (0 = full body)")
    ap.add_argument("--tex-size", type=int, default=384)
    ap.add_argument("--tex-quality", type=int, default=78)
    args = ap.parse_args()

    packed = {}
    for key, slug, label in ANIMALS:
        packed[key] = pack_animal(
            key, slug, label, args.crop_guest_y, args.tex_size, args.tex_quality, args.source_dir
        )

    lines = [
        "// Auto-generated by tools/pack-animal-assets.py (V2 Smooth 4-Bone Skinning) — DO NOT EDIT BY HAND.",
        "// 8 Rigged 3D Animals for 《满杯海风》 (Beach Crab, Shiba shopkeeper + 6 Café Guests).",
        "",
        "export type AnimalModelId = 'crab' | 'shiba' | GuestAnimalId;",
        "export type GuestAnimalId = 'fox' | 'cat' | 'puppy' | 'bunny' | 'bear' | 'red_panda';",
        "",
        "export const CAFE_GUEST_IDS: readonly GuestAnimalId[] = ['fox', 'cat', 'puppy', 'bunny', 'bear', 'red_panda'];",
        "",
        "export interface PackedBoneDef {",
        "  readonly n: string;",
        "  readonly p: number;",
        "  readonly t: readonly [number, number, number];",
        "  readonly r: readonly [number, number, number, number];",
        "}",
        "",
        "export interface PackedAnimalAsset {",
        "  readonly id: AnimalModelId;",
        "  readonly label: string;",
        "  readonly vc: number;",
        "  readonly tc: number;",
        "  readonly min: readonly [number, number, number];",
        "  readonly span: readonly [number, number, number];",
        "  readonly bones: readonly PackedBoneDef[];",
        "  readonly geo: string;",
        "  readonly tex: string;",
        "}",
        "",
        "export const ANIMAL_MODELS: Record<AnimalModelId, PackedAnimalAsset> = "
        + json.dumps(packed, ensure_ascii=False, separators=(",", ":"))
        + ";",
        "",
    ]

    OUT_TS.write_text("\n".join(lines), encoding="utf-8")
    size_kb = OUT_TS.stat().st_size / 1024
    print(f"[pack-animals] Wrote {OUT_TS} ({size_kb:.1f} KB)")


if __name__ == "__main__":
    main()
