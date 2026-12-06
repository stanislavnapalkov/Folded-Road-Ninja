# Folded Road Ninja — Player Skin & `.GLB` Specification

Technical specification for the base **Folded Road Ninja** 3D model (`/folded-road-ninja.glb`), designed for creating new player skins, reskinning in Blender/Blockbench, or building custom rigged characters from scratch.

---

## 1. Core `.glb` Requirements

- **Format:** `glTF 2.0` Binary (`.glb`), right-handed coordinate system (`Y-up`), units in **meters**.
- **Max File Size:** `50 MB`.
- **Forward Facing Direction:** In the neutral rest pose, the character must face strictly **`+Z`** (back toward **`-Z`**, left side toward **`-X`**, right side toward **`+X`**).
- **Ground Alignment:** The soles of the feet should rest near `Y = 0` in local space. On load, the engine automatically grounds the bounding box bottom (`sceneRoot.position.y -= box.min.y`).
- **Total Height:** **`~1.36–1.42 m`** (stylized chibi proportions: oversized head ~1:2.5 relative to the body).
- **Bind Limb Orientation:** Arms (`ArmL`, `ArmR`) and legs (`ThighL/ShinL`, `ThighR/ShinR`) point **downward along `-Y`**.

---

## 2. Node Hierarchy (Skeleton / Node Tree)

All node names below are **case-sensitive** (`exact match`). `AnimationClip` tracks bind directly to these node names.

```text
NinjaRoot                        pos [0, 0, 0]
└── Pelvis                       pos [0, 0.48, 0]            # Hip center, obi belt, hanging ties
    ├── Katana                   pos [-0.14, 0.03, -0.15]    # Hip scabbard, rot [0.85, 0.15, -0.35] rad
    ├── Chest                    pos [0, 0.09, 0]            # Torso, collar, crossed chest straps
    │   ├── ScarfA               pos [-0.05, 0.29, -0.18]    # Left scarf tail, rot [0.22, 0.42, 0] rad
    │   ├── ScarfB               pos [0.05, 0.25, -0.18]     # Right scarf tail, rot [0.42, -0.35, 0] rad
    │   ├── Head                 pos [0, 0.34, 0]            # Head (sphere R=0.275 at y=+0.24, eyes at +Z)
    │   ├── ArmL                 pos [-0.24, 0.26, 0]        # Left shoulder pivot (cylinder h=0.30 down at y=-0.14)
    │   │   └── HandL            pos [0, -0.31, 0]           # Left hand (R=0.058)
    │   └── ArmR                 pos [0.24, 0.26, 0]         # Right shoulder pivot (cylinder h=0.30 down at y=-0.14)
    │       └── HandR            pos [0, -0.31, 0]           # Right hand (shuriken spawn point!)
    │           └── Sword        pos [0, -0.02, 0.04]        # Drawn katana in hand, rot [1.319, 0, 0] rad
    ├── ThighL                   pos [-0.11, -0.05, 0]       # Left thigh (h=0.20 down at y=-0.10)
    │   └── ShinL                pos [0, -0.21, 0]           # Left knee pivot, shin wrap, foot (+Z)
    └── ThighR                   pos [0.11, -0.05, 0]        # Right thigh (h=0.20 down at y=-0.10)
        └── ShinR                pos [0, -0.21, 0]           # Right knee pivot, shin wrap, foot (+Z)
```

### Engine-Tracked Nodes (`TARGET_BONES`)
The engine queries the following 6 nodes at load time for gameplay logic and rig diagnostics:
1. `HandR` — **Required**: `HandR` world position is used as the exact spawn origin for thrown shurikens (`getWorldPosition`).
2. `HandL` — Left hand node.
3. `Head` — Head node.
4. `Chest` — Torso node.
5. `Sword` — Drawn blade attached to `HandR`. **Visibility rule:** idle, walk, run, crouch, and shuriken throw clips animate `Sword.scale = [0.001, 0.001, 0.001]` (hidden), while combat stance, slashes, and victory (`Stance`, `Slash*`, `RunSlash*`, `AirSlash`, `Victory`) set `Sword.scale = [1, 1, 1]`.
6. `Katana` — Sheathed scabbard slung at the hip.

> For full locomotion and combat animations, also keep `Pelvis`, `ArmL`, `ArmR`, `ThighL`, `ShinL`, `ThighR`, `ShinR` (plus `ScarfA`, `ScarfB` for scarf tails).

---

## 3. Proportions & Geometry (For Scratch Builds)

| Body Part | Local Dimensions (m) | Notes |
|---|---|---|
| Head (`Head`) | Sphere `R = 0.275`, scale `(1.03, 0.98, 1.01)`, center `[0, 0.24, 0]` | Pointed hood peak at rear (`-Z`), exposed eye band at `z = +0.21..+0.272` |
| Torso (`Chest`) | Cylinder top `R=0.215`, bottom `R=0.175`, height `0.31`, center `[0, 0.15, 0]` | Torus collar `R=0.175`, crossed chest straps at `z = +0.18` |
| Pelvis (`Pelvis`) | Cylinder top `R=0.18`, bottom `R=0.215`, height `0.16` | Obi belt at `y = +0.055`, two hanging ties at `z = +0.19` |
| Arms (`ArmL` / `ArmR`) | Cylinder `0.07 → 0.056`, height `0.30`; hands `R = 0.058` | Shoulder pivot at `(±0.24, 0.26, 0)` relative to `Chest` |
| Legs (`Thigh*` / `Shin*`) | Thigh `0.105 → 0.095` (`h=0.20`), shin wrap `0.068 → 0.058` (`h=0.18`) | Knee pivot `Shin*` at `y = -0.21` from thigh; foot `0.11 × 0.065 × 0.19` |
| Drawn Katana (`Sword`) | Grip `0.19`, tsuba `R=0.05`, blade `0.012 × 0.68 × 0.036` | Extends along `+Y` inside `Sword`, tilted `~75°` forward (`1.319 rad`) |
| Scabbard (`Katana`) | Cylinder `0.021 → 0.017`, length `0.62` + hilt `0.16` | Mounted on rear-left of `Pelvis` |

---

## 4. Default Materials & Color Palette

All materials use opaque PBR (`MeshStandardMaterial`, except unlit eyes) in an *origami paper-and-cloth* style:

| Part / Role | Color (Hex) | Roughness | Metalness | Notes |
|---|---|---|---|---|
| Primary Cloth (`clothMat`) | `#353230` | `0.88` | `0.04` | `128×128` woven noise map (`sRGB`, `RepeatWrapping`) |
| Dark Trim (`darkTrimMat`) | `#22201f` | `0.90` | `0.04` | Obi, straps, hands, brows, shin wraps, boots, scabbard |
| Skin (`skinMat`) | `#f4dec6` | `0.72` | `0.00` | Exposed face band beneath the hood |
| Eyes (`eyeMat`) | `#181311` | — | — | `MeshBasicMaterial` (flat matte ink black) |
| Blade Steel (`steelMat`) | `#dce2e6` | `0.22` | `0.85` | Katana blade |
| Handguard (`goldMat`) | `#d1a34b` | `0.28` | `0.80` | Katana tsuba |
| Hilt Wrap (`gripMat`) | `#efe8da` | `0.70` | `0.00` | Tsuka wrap on drawn sword and scabbard hilt |

> **Material Tip:** To look cohesive under the game's warm stage lighting and `ACESFilmicToneMapping`, keep cloth/paper `roughness` between `0.75–0.92`, and metallic accents (masks, armor plates, tsuba) around `metalness 0.75–0.90` and `roughness 0.20–0.35`.

---

## 5. Animation Clips (`AnimationClip` — 25 Clips)

If your `.glb` preserves the same node names, you can keep all 25 clips from `folded-road-ninja.glb` as-is or author custom keyframes with matching clip names:

### Locomotion (`LoopRepeat`)
| Clip Name | Duration | Description |
|---|---|---|
| `Idle` | `2.00s` | Nioh-style vigilant shinobi guard (`Pelvis y=0.455`, soft knee bend) |
| `Walk` | `0.62s` | Agile prowling shinobi stride with knee articulation & trailing sword hand |
| `Run` | `0.38s` | Nioh 3 sprint: deep forward torso lean, high-knee tuck, swept-back katana arm |
| `CrouchIdle` | `1.60s` | Deep martial crouch (`Pelvis y=0.315`, wide splayed bent knees) |
| `CrouchWalk` | `0.68s` | Low prowling stealth walk staying tucked near the ground |
| `Stance` | `1.40s` | Chudan-no-kamae mid-stance combat guard (`Sword scale = 1`) after slashes |

### Combat Actions (`LoopOnce`, `clampWhenFinished = true`)
| Clip Name | Duration | Description |
|---|---|---|
| `Slash` | `0.34s` | Hit 1: Nioh mid-stance horizontal draw cut right-to-left (`Sword scale = 1`) |
| `Slash2` | `0.36s` | Hit 2: Flowing diagonal rising reverse upcut (`Sword scale = 1`) |
| `Slash3` | `0.46s` | Hit 3: Overhead Jodan Morning Moon vertical cleave (`Sword scale = 1`) |
| `AirSlash` | `0.36s` | Midair vertical flying swallow slash (`Sword scale = 1`) |
| `RunSlash` | `0.32s` | Sprint Hit 1: wide gale dash cut without stopping stride (`Sword scale = 1`) |
| `RunSlash2` | `0.36s` | Sprint Hit 2: full `360°` whirlwind spin-cut on the run (`Sword scale = 1`) |
| `Throw` | `0.36s` | Standing or aerial shuriken whip (`ArmR` wind-up & snap) |
| `CrouchThrow` | `0.36s` | Crouched shuriken throw (pelvis and knees stay low) |
| `RunThrow` | `0.32s` | Sprint shuriken throw preserving full running leg stride |

### Evasion & Stage End (`LoopOnce`, except `Victory` — `LoopRepeat`)
| Clip Name | Duration | Description |
|---|---|---|
| `Jump` | `0.68s` | Athletic shinobi leap (high tucked lead knee) |
| `Somersault` | `0.46s` | Double-jump tight tuck for `360°` aerial flip |
| `Tackle` | `0.36s` | Low shoulder/leg ground-slide tackle |
| `Ukemi` | `0.42s` | Forward evasion roll (`Pelvis rot X: 0 → +2π`) |
| `UkemiBack` | `0.42s` | Backward evasion roll (`Pelvis rot X: 0 → -2π`) |
| `UkemiLeft` | `0.42s` | Leftward evasion roll (`Pelvis rot Z: 0 → -2π`) |
| `UkemiRight` | `0.42s` | Rightward evasion roll (`Pelvis rot Z: 0 → +2π`) |
| `Death` | `0.58s` | Defeat collapse face-down onto the road |
| `DeathBack` | `0.62s` | Torii broken collapse onto the back |
| `Victory` | `1.60s` | Katana salute facing the camera (`LoopRepeat`, `Sword scale = 1`) |

> Note: Every procedural clip includes explicit `ShinL.quaternion` and `ShinR.quaternion` tracks so knee bends cleanly reset when blending out of crouch or sprint. When authoring new clips in Blender, always keyframe `ShinL` and `ShinR` as well.

---

## 6. How to Create & Test a New Skin (Step-by-Step)

### Option A — Reskin Based on `folded-road-ninja.glb` (Recommended)
1. Click **Character Rig → Export .GLB** in the main menu (or grab `/public/folded-road-ninja.glb`).
2. Open the `.glb` in **Blender** (`File → Import → glTF 2.0`).
3. Keep all parent empty/rig nodes (`NinjaRoot`, `Pelvis`, `Chest`, `Head`, `ArmL`, `HandL`, `ArmR`, `HandR`, `Sword`, `Katana`, `ScarfA`, `ScarfB`, `ThighL`, `ShinL`, `ThighR`, `ShinR`) with exact names, and keep the imported NLA/Action animation clips intact.
4. Replace or restyle the child meshes and materials (e.g., white/crimson Anbu mask, gilded samurai armor, shadow oni ronin, cyber shinobi), keeping proportions centered around `~1.36 m` tall.
5. Export via `File → Export → glTF 2.0 (.glb)` with **`+Y Up`**, **`Apply Modifiers`**, **`Animations`**, and **`Materials: Export`** enabled.
6. In the main menu, open **Character Rig → Upload .GLB** and select your file. Then click **Skin Guide** to inspect every animation on your new skin in the 3D preview right below *How to Defend the Road*.

### Option B — Build a Custom Skin from Scratch
Use sections 1–5 as your checklist:
1. Create the node hierarchy with exact case-sensitive names and local pivots from Section 2.
2. Orient the character facing **`+Z`** at **`~1.36–1.42 m`** height with feet at `Y = 0`.
3. Include **`HandR`** at the right wrist (for shuriken spawning) and **`Sword`** parented under it.
4. Author at least `Idle`, `Walk`, `Run`, `Slash`, `Throw`, `Jump` — or all 25 clips for complete move parity.
5. Export as `.glb` and test immediately via **Upload .GLB**.
