"""Re-cut both uniforms using an optional local copy of the supplied rider workshop."""

import shutil
import subprocess
import sys
from pathlib import Path

import numpy as np
from scipy.sparse import csr_matrix
from scipy.sparse.csgraph import connected_components

ROOT = Path(__file__).resolve().parents[1]
SHOP = ROOT / ".work" / "rider"


def prepare(reference):
    source = reference / "tools" / "rider"
    cache = SHOP / ".work"
    cache.mkdir(parents=True, exist_ok=True)
    for script in ("uniform.py", "marks.py", "mesh.py", "rig.py", "reference.py", "references.json",
                   "human.py", "compress.mjs"):
        shutil.copyfile(source / script, SHOP / script)
    for pattern in ("base.obj", "default.mhskel", "default_weights.mhw", "*.target"):
        for path in (source / ".work").glob(pattern):
            shutil.copyfile(path, cache / path.name)


def main():
    prepare(Path(sys.argv[1]).resolve())
    sys.path.insert(0, str(SHOP))
    import uniform as cut
    from reference import OUT

    glove = cut.Sleeve.hand_mesh

    def hand(sleeve):
        glove(sleeve)
        # A short little finger missed the shared second hinge on the
        # climbing glove. Give the pad a bend before the nail and bring
        # its length closer to the ring finger when making a fist.
        mesh, triangles = sleeve.m.meshes[sleeve.m.layer][-1]
        wrist = sleeve.m.rig[sleeve.hand][1]
        local = (mesh["POSITION"] - wrist) @ sleeve.frame / sleeve.size
        depth = -local[:, 1]
        # Above the webbing the little finger is a separate island.
        # Isolate it by connectivity so the adjacent nail stays intact.
        tips = triangles[(depth[triangles] > .093).all(axis=1)]
        edges = (tips.ravel(), tips[:, [1, 2, 0]].ravel())
        graph = csr_matrix((np.ones(tips.size), edges), shape=(len(local), len(local)))
        _, group = connected_components(graph, directed=False)
        little = group == group[tips.ravel()[local[tips, 2].argmax()]]
        stretch = little * cut.ease(.093, .124, depth)
        local[:, 1] -= .014 * stretch
        local[:, 0] += sleeve.s * .003 * stretch
        local[:, 2] -= .0025 * stretch
        mesh["POSITION"][:] = local @ sleeve.frame.T * sleeve.size + wrist
        mesh["NORMAL"][:] = cut.norms(mesh["POSITION"], triangles)

    def tape(sleeve, index):
        # Each strip has a raised hem and its own grain. Vary the overlap
        # as the radius narrows toward the hand.
        colors = ("c4b699", "977559", "83796d", "b58868", "8d5c47", "a59472",
                  "b0857d", "ad9671", "787675", "856755", "b79c74")
        u, v = cut.field(27, 6)
        a = u * cut.TAU
        # Turn the top strip back to the wrist, closing the visible
        # cavity between the binding and the flexing hand.
        end = .567 + .004 * np.sin(2 * a)
        lip = sleeve.at(a, end + .009 * np.sin(v * 1.9), .011 - .024 * v)
        lining = cut.pigment(colors[index]) * (1 - .78 * v[..., None])
        sleeve.m.grid(lip, sleeve.weights, lining, "wool", closed=True)
        for i in range(6):
            y = .567 - i * .0185 - .026 * v + .004 * np.sin(2 * a + .56 * i)
            radius = .0104 - .002 * v + .0017 * np.sin(v * np.pi) + .0009 * np.sin(3 * a + i)
            p = sleeve.at(a, y, radius)
            dye = cut.pigment(colors[index]) * (.68 + .03 * i)
            dye = dye * (.96 - .16 * np.cos(v * cut.TAU) + .07 * np.sin(a * 8 + i))[..., None]
            sleeve.m.grid(p, sleeve.weights, dye, "wool", closed=True)
            edge = p[0] + sleeve.n(a[0]) * .0005
            sleeve.m.tube(edge, .00097, sleeve.weights, "675242", "thread", n=4, closed=True)
            if i in (0, 5):
                cut.stitching(sleeve.m, p[1], sleeve.n(a[1]), sleeve.weights, "b19a7a", .0078)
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
        cut.detailing(coat, index)
        if index == 0:
            cut.scale_lacing(coat)
        if index in (5, 9):
            cut.rank_stars(coat, 3 if index == 9 else 2)
        coat.m.layer = "Uniform"

    def cinch(coat):
        a = np.linspace(0, cut.TAU, 65)
        y = 1.017 + .007 * np.sin(a + .5)
        # Roll both edges under the jacket so they close at the waist.
        heights = np.array([-.037, -.042, -.039, 0, .039, .042, .037])
        radii = np.array([-.015, .007, .012, .014, .014, .009, -.016])
        sash = coat.at(a, y + heights[:, None], radii[:, None])
        coat.m.grid(sash, "Pelvis", "393438", "hide", closed=True)
        coat.sew(a, y, .023, "56433a", "belt", .020, .003, "Pelvis", closed=True)
        for sign in (-1, 1):
            cut.stitching(coat.m, coat.at(a, y + sign * .016, .024), coat.n(a), "Pelvis", "927958", .009)
        # The left buckle keeps the sash flat under the right-hand draw.
        latch = 3.74
        point = coat.at(latch, 1.011, .0265)
        cut.buckle_at(coat.m, point, coat.n(latch), [.89, 0, -.55], .061, .051, "Pelvis", "be9d67", .0043)
        for angle in (.47, 1.58, 2.49, 3.24, 4.09, 5.06, 5.87):
            height = np.linspace(.977, 1.057, 11) + .007 * np.sin(angle + .5)
            reach = .025 - .014 * ((height - 1.017) / .043) ** 4
            p = coat.at(angle, height, reach)
            cut.region_profile(coat.m, p, .011, .002, "Pelvis", "443838", "welt", coat.n(angle))
            for j in (2, 8):
                coat.m.rivet(p[j] + coat.n(angle) * .002, coat.n(angle), .0039, "Pelvis", "b39165", n=6)

    def empty(*args, **kwargs):
        pass

    # Retain the stitched surface over the shoulder seam, without rigid plates.
    # The simulation owns every live blade, including the ones on the belt.
    cut.Sleeve.hand_mesh = hand
    cut.Jacket.belt = cinch
    cut.kit = kit
    cut.equipment = cut.dagger = empty
    for male in (False, True):
        cut.build(male)
    for name in ("hide", "hide-n", "hide-r"):
        subprocess.run(["cwebp", "-quiet", "-q", "82", "-resize", "640", "0", OUT / f"{name}.webp",
                        "-o", OUT / f"{name}-low.webp"], check=True)
    subprocess.run(["node", ROOT / "scripts" / "uniform-lod.mjs", OUT], check=True)


if __name__ == "__main__":
    main()
