"""Re-cut both uniforms using an optional local copy of the supplied rider workshop."""

import shutil
import subprocess
import sys
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parents[1]
SHOP = ROOT / ".work" / "rider"


def prepare(reference):
    source = reference / "tools" / "rider"
    cache = SHOP / ".work"
    cache.mkdir(parents=True, exist_ok=True)
    for script in ("uniform.py", "marks.py", "mesh.py", "rig.py", "reference.py", "references.json",
                   "human.py", "compress.mjs", "lod.mjs"):
        shutil.copyfile(source / script, SHOP / script)
    for pattern in ("base.obj", "default.mhskel", "default_weights.mhw", "*.target"):
        for path in (source / ".work").glob(pattern):
            shutil.copyfile(path, cache / path.name)


def main():
    prepare(Path(sys.argv[1]).resolve())
    sys.path.insert(0, str(SHOP))
    import uniform as cut

    def tape(sleeve, index):
        # Each strip has a raised hem and its own grain. Vary the overlap
        # as the radius narrows toward the hand.
        colors = ("c4b699", "977559", "83796d", "b58868", "8d5c47", "a59472",
                  "b0857d", "ad9671", "787675", "856755", "b79c74")
        u, v = cut.field(31, 8)
        a = u * cut.TAU
        for i in range(6):
            y = .567 - i * .0187 - .025 * v + .004 * np.sin(2 * a + .56 * i)
            radius = .007 + .0017 * np.sin(v * np.pi) + .0009 * np.sin(3 * a + i)
            p = sleeve.at(a, y, radius)
            dye = cut.pigment(colors[index]) * (.68 + .03 * i)
            dye = dye * (.96 - .16 * np.cos(v * cut.TAU) + .07 * np.sin(a * 8 + i))[..., None]
            sleeve.m.grid(p, sleeve.weights, dye, "wool", closed=True)
            sleeve.m.tube(p[0], .00088, sleeve.weights, "675242", "thread", n=4)
        if sleeve.s == -1:
            sleeve.strap(.175, .019, .006, "wool", colors[index], False)
            sleeve.strap(.171, .003, .009, "wool", "33303a", False)
            sleeve.strap(.183, .0015, .009, "thread", "dfbd7a", False)

    def kit(coat, sleeves, index):
        coat.m.layer = f"Kit{index}"
        coat.collar(index)
        for sleeve in sleeves:
            cut.forearm(sleeve, index)
            tape(sleeve, index)
        cut.tab_closure(coat, index)
        if index == 0:
            cut.scale_lacing(coat)
        if index in (5, 9):
            cut.rank_stars(coat, 3 if index == 9 else 2)
        coat.m.layer = "Uniform"

    def cinch(coat):
        a = np.linspace(0, cut.TAU, 55)
        for i, color in enumerate(["353137", "503f39", "322d32"]):
            y = .989 + .027 * i + .008 * np.sin(a + i * .53)
            coat.sew(a, y, .019, color, "wool", .016 + i * .002, .003, "Pelvis", closed=True)
        coat.sew(a, y + .01, .0017, "998364", "thread", .024, .0013, "Pelvis", closed=True)

    def empty(*args, **kwargs):
        pass

    # No rigid shoulder armour, climbing knives, scabbards or back weapons.
    # The simulation owns every live blade, including the ones on the belt.
    cut.Sleeve.shoulderplate = empty
    cut.Jacket.belt = cinch
    cut.kit = kit
    cut.equipment = cut.dagger = empty
    for male in (False, True):
        cut.build(male)
    subprocess.run(["node", SHOP / "lod.mjs", "uniform-f", "uniform-m"], check=True)


if __name__ == "__main__":
    main()
