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

## Copies that follow one gear

*Asked for on 2026-12-23, about One in, three out: "to add these weight holes, I had to
select each of the output gears individually and make changes to them. But perhaps I just
want to design one of those sets, of the shaft and the gear, all of that, and then the
others are just copies of that. So kind of creating that link that these gears are just a
copy of this one." The same for planetary gears.*

**The idea:** design one, say how many, and the rest follow. Like a circular pattern in
CAD, except that every copy is a real gear with a speed and a shaft of its own.

**Where:** select a gear that hangs on another, then *Repeat around Input*: how many,
evenly spaced or a chosen angle apart. In Interactive it is one of the choices under +.

- **A copy is the whole set:** the gear, its shaft, the other gears on that shaft and
  whatever hangs on those.
- **Same in all of them:** teeth, width, material, shaft hole and how it is fixed, holes
  and pins, the shaft and what it runs in.
- **Each its own:** its name and its place. Evenly spaced until one is dragged.
- **Change any of them and all of them change,** so nobody has to remember which was the
  first. The sheet says so at the top: *One of 3 the same. What you change here changes
  all three.* Selecting one shows the others with a dashed line round them.
- **Two ways out and one way in:** *Make this one different* lets a copy go. Deleting one
  spaces the rest again, and deleting the first makes the next one the first. *Same as…*
  links gears that are there already.

**How:** one field on the copy, `same: 'g2'`, and one step after every change that writes
the shared settings to all of the set, the way `setGroup` in `js/train.js` already does for
the module. The copies stay ordinary gears in the model, so the speeds, the layout, the
box, the 3D and the files need no change. The parts list already counts equal parts
together and gives one file to print three times.

**How many fit:** the tips may not touch, which `neighbourClearance` in `js/planetary.js`
works out already. Round one gear any number that fits will also mesh. It gets stricter
when the copies touch a second gear in common, such as a ring: then the teeth have to come
out even, which is `assemblyCondition`. In Gear train a gear hangs on one other gear only,
so copies that together drive one gear further on have to wait.

**Planetary sets** draw one planet several times already. What is missing is a way to open
that planet: holes to save weight, its shaft hole and the bush in it. It should be the same
sheet, with the same line at the top.

In steps, each useful by itself: *Same as…* for gears that are there already, which alone
would have saved the work above · *Repeat around* · opening the planet.

---

## Planetary stages, and an output shaft on the carrier

*Asked for on 2026-12-23: "for planetary gears. To be able to make stages. Where
one sun gear connects to the previous planetary gear set's carrier… and to be able
to add an output shaft to the carrier."*

**Where:** Planetary set, as *Add → Another stage*, and on Gear train under *Add*
for a planetary set. Each stage multiplies the ratio: two of 3.5 : 1 give 12.25 : 1
in the same width across.

What there is already (tried on 2026-12-23): a set whose sun is on the carrier of
the one before it can be built on Gear train, and the speeds come out right.

What is missing:

- **One button.** The next set with the same teeth, its sun on this carrier, its
  ring held. Removable, like everything that can be added.
- **Shafts of their own.** `shaftsOf` in `js/gearbox.js` puts the sun, the carrier
  and the next sun on one shaft, although they turn at different speeds. Each needs
  a shaft: the sun's from the input side, and the carrier's out of the other side,
  carrying the next sun.
- **The output shaft on the carrier:** a real one, with a key, spline or hexagon, a
  bearing in the box, and a place on the Shafts page, in the 3D, the files and the
  parts list. The last carrier of a row gets one by itself.
- **The carrier as a part:** plates and pins for the planets, strong enough for the
  torque, which grows with every stage. The last stage usually needs wider gears.
- **One ring for all stages** if their teeth match: a long tube with teeth inside,
  as in most small gearmotors.

Start with the shafts, because a single set with an output has the same fault.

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

- **Every example its own trick.** Asked for on 2026-12-23: the examples are there to show
  "the variety of different features we have in the app… So each example should have
  specific features that's only used in that example." Done: Idler (free on a shaft that
  stands still, V groove), 1I3O (holes, shrink-wrap, flat base), Clock hands (two speeds on
  one shaft), Hunting pair (marked tooth), Bicycle (chain), 3D printer belt
  (two belts, a double pulley). Still plain:
  Compound train and Ring drive. Free to show: pins locking two gears, a hexagonal shaft, a
  handle, a spline, a tensioner.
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
