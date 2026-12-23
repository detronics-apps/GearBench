# Backlog

Wanted, not yet built. Each entry says what it is, why it is worth doing, and
what it will touch — enough to start from cold.

The security baseline (skill r12) comes before any of this; see `SKILL-SYNC.md`.

## Design brief

*Asked for on 2026-12-22: "from the start just say like the size they're working
with, the boundary conditions, then design the different gears within that."*

Speed in, speed or ratio out, torque, space available, hours a day. The ratio
solver, "Fit in", the strength check and the upkeep plan already answer one each.
The brief asks once and offers trains that pass all of them.

---

## STEP files

CAD wants true curved surfaces, not triangles. Straight gears are reasonable:
flat ends, a round bore, and flanks as smooth curves pushed straight up. Helical
flanks need twisted surfaces written by hand. The alternative is a CAD kernel
compiled for the browser, which is a download of many megabytes and ends the
no-dependency rule. Until then an STL covers printing, and a straight gear's DXF
extrudes in any CAD program.

---

## Rack gears

**Where:** Gear train (as a link type under *Add*) and Single gear (as a kind of
gear in its own right).

A rack is a gear of infinite radius: its pitch circle is a straight line and its
teeth are the basic rack profile itself — straight-sided flanks at the pressure
angle, which is *why* the involute system works the way it does. That makes it
both a real thing people need and the clearest possible teaching object, because
the rack is the shape the cutter has.

What it has to do:

- **In a train**, a rack meshes with a pinion and converts rotation to travel.
  The readout is no longer a speed but a **linear velocity**, `v = π·m·z·n / 60`
  mm/s, and the ratio becomes **mm of travel per turn** (`π·m·z`). That is a new
  kind of output, so `js/train.js` needs a body type whose motion is linear, and
  the solver's equations gain one row relating the rack's travel to the pinion's
  rotation.
- **Geometry** is simpler than an involute gear, which is the point: flanks are
  straight lines at the pressure angle, pitch is `π·m`, addendum `m`, dedendum
  `1.25·m`. A new pure module (`js/rack.js`) generating the profile, plus its
  tests, mirroring `js/involute.js`.
- **Layout** — a rack has a position and an angle but no centre; the pinion sits
  one pitch radius off the pitch line. `js/layout.js` needs to place it.
- **Length** is the user's, not derived: how many teeth long the rack is.
- **Export** falls out for free once the profile exists.

Worth doing early because it also gives the "How this works" panel the honest
explanation of where the involute comes from.

---

## Hiding individual teeth (intermittent / mutilated gears)

**Where:** Single gear, and carried through to the train.

Let the user remove a chosen run of teeth, so a 24-tooth gear can have four
consecutive teeth missing and a plain gap in their place. This is a **Geneva-ish
/ intermittent drive**: the output turns while the teeth are engaged and stands
still while the gap passes, which is how indexers, counters and film mechanisms
work.

What it has to do:

- **Model:** a set of suppressed tooth indices on the gear — `{ hidden: [3,4,5,6] }`
  — rather than a count, so a gap can be anywhere and there can be more than one.
- **Profile:** `gearOutline()` already builds one tooth and rotates it `z` times.
  A hidden tooth is replaced by an arc at the **root** radius spanning that
  tooth's pitch angle, so the blank is continuous and the outline stays a single
  closed path. The step-length invariant (pitfall 18) still has to hold across
  the join.
- **Simulation:** while a gap is in mesh, the pair is *not* engaged. The honest
  behaviour is that the driven gear's speed is undefined — it coasts or is held
  by a detent — so the solver should report the mesh as intermittent rather than
  pretending the ratio holds. Simplest first version: mark the engagement state
  per frame from the phase, and say in the readout when the pair is out of mesh.
- **Warnings:** a gap wide enough that the pair can disengage without a detent
  will not re-engage cleanly; say so.

Deliberately not a Geneva mechanism proper (that needs a locking plate and a
driving pin) — this is the simpler "teeth removed from an ordinary gear" case.

---

## Holes and pins in the side of a gear

*Asked for on 2026-12-23: "All of it is just like adding a circle to the side of
the gear and patterning it around the center. Or choice then cut out of the
gear."*

**Where:** Single gear, and under Selected for a gear, pulley or sprocket in the
train. A few round holes to save weight could be offered at Simple; the rest is
Advanced.

One tool, four uses: a circle on the side of the gear, so far from the middle,
repeated evenly round it, and either **cut out** or **standing up**.

- **Cutouts** to save weight.
- **Pins and matching holes** that lock stacked gears together, so they turn as
  one without a key each.
- **A handle** to turn the gear by hand: one pin near the rim.
- **A pin for a follower** that rides on it as the gear turns.

What it has to do:

- **Model:** a list on the gear, because one gear may want both a handle and
  cutouts: `{ kind: 'hole' | 'pin', d, r, count, start, side, height }`. Every
  entry can be removed again.
- **Limits:** a hole needs metal left to the tooth roots, to the shaft hole and
  its key slot, and to its neighbours. Offer the biggest that fits and say what
  stops it, in the way `boreProblems` does.
- **Drawing and files:** the outline in the gears view and the DXF, the pin's
  height in the view from above, and both in the 3D and the STL. `Skin.face` in
  `js/solid.js` already takes holes, but the end faces of a gear are stitched
  together in rings and would have to use it.
- **Room:** a pin sticks out, so it can hit the gear in the next plane, the wall
  or a belt. It has to count in the width of the gear and in the box.
- **Locked together:** pressing one button on two stacked gears puts pins on one
  and holes in the other, with some play for printing. Each pin then carries
  `F = T / (count · r)`, which is worth checking.
- **Weight:** show grams before and after, or a cutout is only decoration. The
  volume of a solid is known already; the materials need a density.
- **Strength:** "Can take" is tooth bending only and will not notice a rim that
  has become too thin. Warn when it is.
- **Follower, as a second step:** in a straight slot the pin gives `x = r·cos θ`,
  a stroke of twice its distance from the middle. That is motion in a line, the
  same new kind of output a rack needs, so do it after racks.

Holes and pins first: they are only geometry. Then locking together. The
follower last.

---

## Hexagonal holes and hex shafts

*Asked for on 2026-12-23: "hexagonal cutouts for the center. And then for the
shafts, using hex bars, or hex cuts on the shaft."*

**Where:** the shaft hole of a gear (Single gear, and "Gears are held by" on
Shafts and bearings), beside Keyway and Spline. The shaft follows from it.

Six flats turn the gear, so there is no key to make and none to lose. It is quick
to print, and hex bar can be bought.

Two kinds of shaft, one choice:

- **Hex bar:** six-sided from end to end, with round ends turned on it for the
  bearings, or bearings with a hexagonal hole.
- **Hex cut on a round bar:** six flats only where a gear sits. The most that
  fits in a round bar is `0.866 · d` across the flats.

What it has to do:

- **Hole:** a fifth entry in `BORE_TYPES`, measured across the flats, with a
  little play of its own for printing. It then turns with the gear and reaches
  the DXF and the STL the way a keyway does. The wall check has to use the
  corners, `1.155 ×` the flats.
- **Shaft:** `js/shaft.js` already has a step that is not round, for splines. A
  hex step is the same idea with another outline. The corners of a hex bar stand
  out like splines do, so collars and spacers have to clear them.
- **Sizes:** offer common bar sizes, and check them against a supplier first.
- **Strength:** take the round bar that fits inside the flats. That is on the safe
  side. The flats press on the hole near the corners, which is what gives first
  in a printed gear, so check that as the key is checked now.
- **Ends:** a round end for a ball bearing cannot be thicker than the flats, or it
  keeps traces of them.
- **Parts list:** "hex bar, 8 mm across the flats" and the length.

Smaller than the holes and pins above, and it does not depend on them: the 3D gear
already takes a centre hole of any shape, which is how keyways work.

---

## Bevel gears, and shafts at an angle

*Asked for on 2026-12-23: "add like different angles. Which then also adjusts the
angle at which the gearbox would be, because it needs to be perpendicular to the
shaft for that gear. So for example, we can start making like 90-degree gears.
That mesh with each other."*

**Where:** Gear train, as a way to attach the next gear under *Add* ("Round a
corner"), with the angle between the shafts at Advanced. 90° to start with.

Ordinary gears roll on each other like two cylinders. Bevel gears roll like two
cones that touch along a line, with their tips in one point. That point is where
the two shafts would cross, and everything is measured from it.

**This is the biggest item on the list.** Everything now assumes that all shafts
are parallel: positions are `x` and `y`, and the third direction is only which
plane a gear is in. A shaft that goes round a corner touches the layout, all
three views, the box, the forces and the exports. So in steps, each one useful
by itself:

1. **A pair by itself**, on its own tab or in Single gear: two tooth counts, the
   angle, the module. In 3D and as STL. No train, no box.
2. **In the train, at 90° only.** Each shaft gets a direction as well as a place.
   What hangs on the second shaft is drawn flat as now, in a view square to that
   shaft, with a way to step from one side of the corner to the other.
3. **The box round the corner:** every wall with a bearing in it stands square to
   its own shaft. For a rectangle that is one more wall; shrink-wrap follows a
   flat outline now and needs a new idea.
4. **Other angles.** The sums do not change, only the walls. Stop where a cone
   angle reaches 90°: past that the big gear turns inside out, like a ring.

What it has to do:

- **Cone angles** follow from the teeth and the angle `Σ` between the shafts:
  `tan δ₁ = sin Σ / (z₂/z₁ + cos Σ)` and `δ₂ = Σ − δ₁`. At 90° with equal teeth
  both are 45°, which are called mitre gears. The ratio is still `z₂/z₁`.
- **Teeth** shrink towards the tip of the cone. The module is the one at the wide
  end. Drawn as an ordinary gear with `z / cos δ` teeth on the back of the cone,
  which is the usual approximation (Tredgold) and good enough to print; say so.
- **Width:** no more than a third of the length of the cone, or the teeth at the
  narrow end get too thin to carry or to print.
- **Forces:** a bevel gear also pushes along its shaft, even with straight teeth.
  `js/loads.js` can carry that already, for helical gears.
- **Mounting:** both gears have to sit at the right distance from the crossing
  point, so show that distance. It is the number somebody building it needs.
- **DXF** cannot show a cone. Give the blank from the side instead of the teeth.

Straight teeth first. Curved ones (spiral bevel) run quieter, and are a good deal
harder to draw. Worm gears need step 2 as well, so they become possible after it.

---

## Smaller, already noted

- **Dismiss-all** for the notifications group, once a screen regularly raises
  enough that closing them one at a time annoys.
- **Ring gears get no root fillet.** The flank reaches the root by itself and
  meets it at a glancing angle, so it is cosmetic, but a true trochoid would be
  more honest.
- **Reordering the gears on a shaft of its own.** In a train the order follows
  from what meshes with what; on a lone shaft it is the order you added them in.
- **How far a shaft sags.** The bending is worked out, so this is one more sum.
- **3MF** beside STL. It carries its own units.
