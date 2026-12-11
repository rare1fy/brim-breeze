#!/usr/bin/env python3
"""
Packs the 6 in-game rigged 3D animals (Beach Crab + 5 non-Shiba Café Guests) from
art-src/animals/rigged_game/*_game.glb into a compact zero-WASM TypeScript data module
(src/assets/animalModelsData.ts) that fits comfortably inside the WeChat 4096 KB hard cap.

Format per animal:
- Quantized 11-bit positions + 10-bit UVs + top-2 skin weights + triangle indices
- Spatially reordered triangles + zigzag varint deltas + raw RFC 1951 deflate (level 9)
- Seam-free smooth normals are reconstructed at runtime by quantized-position welding
- 384x384 WebP albedo texture (inline data URI, works identically on Web singlefile & WeChat)
- Exact rest-pose bone hierarchy (name, parentIdx, translation, rotation quaternion)
"""

import argparse
import base64
import io
import json
import struct
import zlib
from pathlib import Path
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
SRC_DIR = ROOT / "art-src" / "animals" / "rigged_game"
OUT_TS = ROOT / "src" / "assets" / "animalModelsData.ts"

ANIMALS = [
    ("crab", "01_crab", "珊瑚小蟹"),
    ("fox", "03_fox_crown", "皇冠小狐狸"),
    ("cat", "04_cat_tabby", "围裙橘猫"),
    ("puppy", "05_dog_puppy", "海风小奶狗"),
    ("bunny", "06_bunny_white", "垂耳小白兔"),
    ("bear", "07_bear_stripe", "水手条纹熊"),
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
):
    glb_path = SRC_DIR / f"{slug}_game.glb"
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

    j0s, j1s, w0s = [], [], []
    for j, w in zip(njnt, nwgt):
        pairs = sorted(zip(w, j), reverse=True)
        s0, s1 = pairs[0][0], pairs[1][0]
        tot = max(1e-6, s0 + s1)
        j0s.append(int(pairs[0][1]))
        j1s.append(int(pairs[1][1]))
        w0s.append(max(0, min(63, round((s0 / tot) * 63))))
    buf += bytes(j0s)
    buf += bytes(j1s)
    buf += bytes(w0s)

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
        f"[pack-animals] {key:6s} ({slug}): {len(npos):4d} verts, {len(new_tris):4d} tris, "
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
    ap.add_argument("--crop-guest-y", type=float, default=0.0, help="Drop guest tris below Y (0 = full body)")
    ap.add_argument("--tex-size", type=int, default=384)
    ap.add_argument("--tex-quality", type=int, default=78)
    args = ap.parse_args()

    packed = {}
    for key, slug, label in ANIMALS:
        packed[key] = pack_animal(
            key, slug, label, args.crop_guest_y, args.tex_size, args.tex_quality
        )

    lines = [
        "// Auto-generated by tools/pack-animal-assets.py — DO NOT EDIT BY HAND.",
        "// 6 Rigged 3D ACNH Animals for 《满杯海风》 (Beach Crab + 5 non-Shiba Café Guests).",
        "",
        "export type AnimalModelId = 'crab' | 'fox' | 'cat' | 'puppy' | 'bunny' | 'bear';",
        "export type GuestAnimalId = 'fox' | 'cat' | 'puppy' | 'bunny' | 'bear';",
        "",
        "export const CAFE_GUEST_IDS: readonly GuestAnimalId[] = ['fox', 'cat', 'puppy', 'bunny', 'bear'];",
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
