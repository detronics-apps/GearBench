# Backlog

Wanted, not yet built. Each entry says what it is, why it is worth doing, and
what it will touch — enough to start from cold.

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

**Agreed on 2026-12-23.** The owner: "it can disengage; thus we either need to lock the
travel… It can only rotate from when the rack gear is connected at the top or on one side
until it is still connected on the opposite side, and then it needs to change direction."
So:

- You choose the travel, and the rack is as long as that needs, with a few teeth to spare
  at each end. Or you choose the teeth and see the travel.
- It goes back and forth. The gear slows down at each end and turns back, and everything
  joined to it does too, the motor included.
- The numbers are travel, mm per turn, turns before it has to go back, and seconds per stroke.
- It says what a real one needs: a motor that can go both ways and something at each end to
  stop it. With two racks in a train the shorter travel counts, and it says which.
- It gets an example of its own.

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

## A PDF report: one gear, a gear and its shaft, or the whole gearbox

*Asked for on 2026-12-23: "want to be able to export a PDF. Either per gear or per
gear and shaft. Or then the entire gearbox… a full sequence of each gear's spec, each
shaft spec, assembly instructions, part list, all of that in a nice clean format with
an index at the beginning. And even the calculations and explanation at the end in
appendix."*

**Where:** Export on every page, as *Report (PDF)*, with a choice of what goes in:
this gear, this gear and its shaft, or everything.

**In this order:** a front page with a picture and the main numbers · an index with
page numbers · the gearbox: views, sizes, speeds, ratio · one page per gear: drawing,
teeth, hole, material, strength · one page per shaft: drawing with sizes, steps, keys,
bearings, forces · how it goes together, step by step · the parts list, split into what
to make and what to buy · oil and upkeep · **appendix:** every calculation with its
formula, the numbers filled in and where it comes from, and what each term means.

- Almost everything exists: the drawings, the `order` of a shaft, `js/parts.js`,
  `js/upkeep.js`, and the numbers behind each result. It is mostly layout.
- **Try first:** a print page of its own and the browser's *Save as PDF*. No library,
  sharp drawings, and it can be read aloud or searched. The snag is the index: browsers
  do not all fill in page numbers. Fixed page sizes (one gear, one page) give them
  without having to ask.
- Text in it from somebody else's file stays text, as everywhere.

---

## Copies that together drive one gear further on

Copies shipped in 2.5.0 (js/copies.js). Three gears round one input, each driving the
same output on the far side, still cannot be made: in a train a gear hangs on one other
gear only. The teeth then also have to come out even, which `assemblyCondition` in
js/planetary.js works out.

---

## More for planetary sets

Stages and the output shaft shipped in 2.6.0 (js/stages.js). What is left:

- **Holes, a bush and "Same as" for the planets**, which a set does not have yet.
- **Hollow shafts.** With the sun held, its shaft has to come out through the carrier's.
  The app says so and leaves it at that.
- **Another way to join stages.** Now the output of one always turns the input of the
  next. Some gearboxes join the rings, or two parts at once.

---

## Flanges, mounting holes, and a box that opens between the shafts

*Asked for on 2026-12-23: "adding mounting holes to the gearbox. So of like planetary
gears, it can be on like the ring, where we add a flange of like mounting holes that
matches the motor… with the other gearboxes also, if there's a flat at the bottom, then
we can add a flange to the sides. And add mounting holes. And also perhaps a split between
all the shafts through the gearbox, like an interface between the lid of the gearbox and
the base. And a mounting pattern and say a gasket or something that goes in between."*

**Where:** Gear train → Gearbox, as *Mounting*, and Planetary set for the ring. Nothing is
added until you ask for it, and everything can be taken off again.

In steps, each one useful by itself:

1. **Feet.** With *Flat base* chosen, a flange along both sides with holes for bolts:
   how many, which size, how far apart. In the drawings, the 3D, the STL, the DXF and the
   parts list. Simplest, and the one that makes a printed box usable.
2. **A flange for a motor.** A ring of holes round the input shaft, with the round hole the
   motor's collar sits in. A list of common ones to choose from (NEMA 17 and 23, and the
   usual small gearmotors), or your own circle, count and size. Look the sizes up before
   filling in the list. A motor shaft that goes straight into the first gear is part of it.
3. **On the ring of a planetary set.** The held ring is the housing in most gearmotors, so
   the same circle of holes goes in its end: through the ring if its wall is thick enough,
   or in a flange round it. The wall outside the teeth has to stay thick enough, so check it.
4. **A box that opens between the shafts.** Now the lid comes off along the shafts. A split
   through the middles of the shafts lets you lay a finished shaft in, bearings and all.
   It works when all the shafts lie in one flat plane; otherwise the split has to step from
   one to the next, or only some of them lie in it. Say which, and never pretend.
5. **What goes between the halves.** Bolts round the edge, evenly spaced and not further
   apart than keeps it shut, two dowel pins so that the halves always meet the same way, and
   a gasket: a DXF outline with the same holes, its thickness counted in the bearing seats.
   Or a groove for a round seal.

js/gearbox.js holds the box and js/wrap.js its outline, js/solid.js cuts holes already, and
`spotsOf` in js/holes.js spaces a circle of holes. Bolts and pins go through js/parts.js.

---

## A lever or a slide that follows a pin

*Asked for on 2026-12-23: "Or have a cam follower follow that pin as the gear
rotates."*

The pin itself shipped in 2.2.0. What is missing is the thing that follows it. In a
straight slot the pin gives `x = r·cos θ`, a stroke of twice its distance from the
middle. That is motion in a line, the same new kind of output a rack needs, so do
it after racks.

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

- **Every example its own trick.** Asked for on 2026-12-23: "each example should have
  specific features that's only used in that example." All of them do since 2.5.0. A new
  example needs a trick of its own too. Free to show: pins locking two gears, a spline,
  a tensioner.
- **A sprocket for two chains.** A pulley gets a row of teeth for every belt on it
  (`rowsOf` in js/train.js). A sprocket does not, and says so. It needs the hub between
  the rows in js/solid.js, and a rule for what shifting means when there are two chains.
- **Dismiss-all** for the notifications group, once a screen regularly raises
  enough that closing them one at a time annoys.
- **Ring gears get no root fillet.** The flank reaches the root by itself and
  meets it at a glancing angle, so it is cosmetic, but a true trochoid would be
  more honest.
- **Reordering the gears on a shaft of its own.** In a train the order follows
  from what meshes with what; on a lone shaft it is the order you added them in.
- **How far a shaft sags.** The bending is worked out, so this is one more sum.
- **3MF** beside STL. It carries its own units.
