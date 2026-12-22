# Backlog

Wanted, not yet built. Each entry says what it is, why it is worth doing, and
what it will touch — enough to start from cold.

## The order it is planned in

Each step leaves something the next one needs.

1. **Belt and chain drives**, with the bicycle as a preset. The belt link exists already.
2. **Gearbox lessons**, one at a time. Each is small and stands alone.
3. **3D: one solid per gear**, then STL, a 3D view, and STEP last.
4. **Bearing life, oil and maintenance.** Needs the shaft forces worked out along the shaft.
5. **Design brief, parts list and maintenance plan.** Collects what 1 to 4 produce.

Racks and hidden teeth fit in anywhere. The security baseline (skill r12) should
come before any of it; see `SKILL-SYNC.md`.

---

## Belt and chain drives, starting from a bicycle

*Asked for on 2026-12-22: "a belt-driven or chain-driven gear set, like a
bicycle… two gears on the one side and like 3 gears on the other side. And then
we can change the belt in the different ratios."*

**Possible:** yes, and most of it is here. A belt link already joins two shafts
at a distance the user picks, and several gears can already share a shaft.

What is new:

- **Shifting.** Two chainrings on one shaft, three sprockets on the other, and
  one chain. The model needs "which pair is the chain on", and the drawing needs
  a tap to move it. The other sprockets turn with their shaft and carry nothing.
- **A sprocket is not a gear.** Pitch diameter is `p / sin(π/z)`, and the tooth
  is a seat for a roller. New pure module `js/sprocket.js` with ISO 606 pitches
  (a bicycle is 12.7 mm).
- **Chain length** in whole links, preferably even, and the centre distance that
  gives it.
- **Readout:** all six ratios in a table, with duplicates marked. On a real bike
  several combinations are nearly the same, and that is worth seeing.
- **Presets:** bicycle 2 × 3, toothed belt, single-speed chain.

---

## Gearbox lessons

*Asked for on 2026-12-22: "other things that people designing gears and
gearboxes should be aware of, that the industry is already aware of… to teach
new people coming into the industry and making like students enthusiastic."*

The 11:41 lesson is the pattern: **what a beginner would do, what goes wrong,
what engineers do instead, one picture, and a button that applies it to your
own train.** Check each figure against a source before it goes on screen.

Ready with what the app already calculates:

- **Split a big reduction.** Past about 6:1 in one pair the wheel gets huge. Two
  stages do the same job in a much smaller box. Show both boxes side by side.
- **The small gear dies first.** It turns more often, so each of its teeth is
  hit more. That is why the pinion is made of harder steel than the wheel.
- **Make the pinion a little wider than the wheel**, so a small assembly error
  does not cost any contact.
- **An idler tooth is bent both ways** on every turn, once by each neighbour, so
  it tires sooner than a tooth pushed from one side. *The strength figure does
  not allow for this yet; it should when this lesson is built.*
- **Helical gears push sideways.** On a shaft carrying two of them, giving both
  the same hand makes the two pushes oppose each other.
- **More than one tooth must always be touching** (contact ratio, usually 1.2 or
  more). Fewer means knocking.
- **Slow the motor, feel less load.** The load's inertia is felt divided by the
  ratio squared, which is why small motors can move big arms.
- **Every stage costs a little.** One or two per cent each. A three-stage box
  returns about 95% of what goes in.
- **Put the gear near a bearing.** A shaft bends most in the middle, and a bent
  shaft loads one end of the teeth.

Need something new first:

- **Backlash is there on purpose** — room for oil, heat and errors. Needs tooth
  thinning (see below).
- **One bearing fixed, one free**, so the shaft can grow when it warms up. Needs
  a fixed/floating choice per shaft.
- **Choose what breaks.** A cheap shear pin or key is meant to fail before the
  gears. Needs key strength.
- **Why bicycles and motorbikes wear chains evenly.** The same hunting idea, on
  a chain with an even number of links. Needs chain drives.
- **The numbers 17 and 12**, and how profile shift gets round them. Mostly
  written already in Single gear.

A later home for them: one Lessons page with a tick per lesson, following
"Things to find" in the skill (r18).

---

## 3D: STL, a 3D view, STEP

*Asked for on 2026-12-22: "how difficult would it be to convert the side profile
into a 3D model? Because that's the only way we can illustrate like helical
gears and double helical gears."*

**Possible, and STL is the easy part.** The outline, bore, keyway, width, helix
angle and hand all exist and are tested. A gear is that outline stacked in thin
layers, each turned a little further; a straight gear is the same with no turn,
and a herringbone turns back halfway.

- **`js/solid.js` (pure):** layers → side walls, then the two flat ends, which
  are a polygon with a hole and need splitting into triangles. That split is the
  one fiddly part. Test: every edge belongs to exactly two triangles, and the
  volume equals outline area × width.
- **STL:** binary, a few dozen lines. Good for printing. Not good for editing.
  3MF is the better printing format and could follow.
- **3D view:** drawn with WebGL directly, so the no-dependency rule holds.
  Turning it with a finger is the best way there is to show a helix.
- **STEP is the hard one.** CAD wants true curved surfaces, not triangles.
  Straight gears are reasonable: flat ends, a round bore, and flanks as smooth
  curves pushed straight up. Helical flanks need twisted surfaces written by
  hand. The alternative is a CAD kernel compiled for the browser, which is a
  download of many megabytes and ends the no-dependency rule. Decide only after
  STL has shipped.
- **Until then:** a straight gear's DXF extrudes in any CAD program, and a
  helical one is the same DXF with a twist.
- **The housing** can come out in 3D too: the enclosure outline is already
  there. It would be a starting block, not a finished casting.

---

## Oil, bearing life and a maintenance plan

*Asked for on 2026-12-22: "add lubricant to the gearbox itself and then
calculate maintenance cycles on both the gears as well as the oil to be changed
as well as the bearings."*

**Possible, with three different levels of confidence**, and the app has to say
which is which:

- **Bearings: solid.** Standard formula (ISO 281): `L10 = (C/P)³` million turns,
  the life nine in ten will reach. Needs a load rating `C` added to each size in
  `js/gearbox.js`, and the load `P` on each bearing from the tooth forces and
  where the gears sit along the shaft. Both ingredients exist.
- **Gears: a check, not a date.** Gears are inspected, not replaced on a
  calendar. Needs surface stress as well as bending, because hardened gears
  usually fail by pitting. Say "good for long life" or "will wear out in about
  … hours", and never print a precise date.
- **Oil: rules of thumb.** Thickness from tooth speed; first change early,
  because running-in leaves metal in it; then by hours, sooner when hot. The
  numbers vary by maker, so they must be editable and labelled as a start.
- **Also needed:** how many hours a day it runs, how hot it gets, and how rough
  the load is.

Output: a table of what to check, what to change and when, printable.

---

## Design brief, parts list, maintenance plan

*Asked for on 2026-12-22: "from the start just say like the size they're working
with, the boundary conditions, then design the different gears within that, and
then kind of export a maintenance plan, a parts list."*

**Possible.** Mostly joining up what exists.

- **Brief:** speed in, speed or ratio out, torque, space available, hours a day.
  The ratio solver, "Fit in" and the strength check already answer one each; the
  brief asks once and offers trains that pass all of them.
- **Parts list:** gears (teeth, module, width, material, bore, hand), shafts,
  bearings by size, keys, box size, oil. All in the model already, so this could
  ship before the rest. CSV and print.
- **Maintenance plan:** the table above, on its own sheet.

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

## Smaller, already noted

- **Dismiss-all** for the notifications group, once a screen regularly raises
  enough that closing them one at a time annoys.
- **Ring gears get no root fillet.** The flank reaches the root by itself and
  meets it at a glancing angle, so it is cosmetic, but a true trochoid would be
  more honest.
- **Backlash allowance** on the export. None is applied today; it is stated in
  the accuracy note, but a tooth-thinning option would save a step.
