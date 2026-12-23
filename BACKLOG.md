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

## More for racks

Racks shipped in 2.8.0 (js/rack.js), holes and solid ends in 2.9.0. What is left:

- **A handle to swing it round its gear.** Now that is a slider, *Where it sits*.
- **Its own width and material.** Now both are its gear's.
- **A groove in a double helical rack**, as its gear has.
- **A place for a switch** at each end, on the box. Solid ends only save it when the motor does not stop.
- **A crank**, as another way to go back and forth with a motor that only turns one way.
- **Racks in copies.** *Same as* skips them.

---

## More for missing teeth

Shipped in 2.11.0 (js/halves.js, js/ui/teeth-panel.js). What is left:

- **Something that holds it at the gap.** Now it is drawn standing still and the app says that nothing
  holds it. A round edge on the one and hollows in the other do that in a real one, as in a Geneva drive.
- **A softer turn round.** A longer first tooth, or a pin and a slot, so that it does not start with a knock.
- **How hard the knock is**, from the weight of what moves and the speed. Now it only says "slow and light".
- **One behind the other.** What is turned in steps cannot itself have missing teeth yet, nor go through a planetary set
  with a rack on it.
- **A trade with the racks**: a gear with teeth on part of it between two racks on one bar.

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

## A box that opens between the shafts

*Asked for on 2026-12-23: "adding mounting holes to the gearbox. So of like planetary
gears, it can be on like the ring, where we add a flange of like mounting holes that
matches the motor… with the other gearboxes also, if there's a flat at the bottom, then
we can add a flange to the sides. And add mounting holes. And also perhaps a split between
all the shafts through the gearbox, like an interface between the lid of the gearbox and
the base. And a mounting pattern and say a gasket or something that goes in between."*

Screws for the lid and feet shipped in 2.9.0 (js/mount.js, *Screws and feet*), a motor on the
wall and holes in the ring of a set in 2.10.0 (js/motor.js, `ringMount` in js/stages.js). Nothing is
added until you ask for it, and everything can be taken off again.

In steps, each one useful by itself:

1. **A box that opens between the shafts.** Now the lid comes off along the shafts. A split
   through the middles of the shafts lets you lay a finished shaft in, bearings and all.
   It works when all the shafts lie in one flat plane; otherwise the split has to step from
   one to the next, or only some of them lie in it. Say which, and never pretend.
2. **What goes between the halves.** Bolts round the edge, evenly spaced and not further
   apart than keeps it shut, two dowel pins so that the halves always meet the same way, and
   a gasket: a DXF outline with the same holes, its thickness counted in the bearing seats.
   Or a groove for a round seal.

Also: a motor that turns the first shaft through a coupling, for more force than a gear on the
motor's own shaft can stand. The app says how hard it is pushed, and cannot offer that way out yet.

Also: brass inserts or nuts instead of a thread in the box itself, for a printed box that is
opened often. A hole of another size, and room for the nut.

js/gearbox.js holds the box and js/wrap.js its outline, js/solid.js cuts holes already, and
`spotsOf` in js/holes.js spaces a circle of holes. Bolts and pins go through js/parts.js.

---

## Show in red what runs into what

**In the owner's words (2026-12-23):** "if any gears while rotating interferes with another part,
it should turn red. [...] I would have liked to see all the gears that interfered with each other
turn like a subtle red color, or at least get a red line around them [...] So I can still test stuff.
So the app should not prevent me from testing and designing, but it should indicate to me when
there's mistakes. And where, so that I know where to start fixing."

What brought it up: a planetary set goes from 7 planets to 8, the planets run into each other, and
all you get is a line of text under the drawing.

- **Nothing gets blocked.** The train keeps turning and can be changed as before. The red is only
  a pointer to where to start.
- **How it looks.** A red line round the part and a light red tint over it, in every picture: face
  on, from above and in 3D. Not by colour alone: the line is also thicker, and the message
  names the same parts. Clicking the message picks the part.
- **What is known already.** `collisionsIn` in js/layout.js has the pairs of gears that overlap,
  `neighbourClearance` in js/planetary.js the planets, and the messages about shafts, racks, pins and
  the box carry a `nodeId`. What is missing is one list of *parts* that clash, for the drawings.
  Each message would name both of its parts, not just one.
- **While it turns.** Pins and gears with missing teeth only clash at some moments. The first
  step marks the part all the time. After that it could light up only at the moment itself.
- In a planetary set the planets are drawn by one part of the code for all of them, so it is
  the whole lot of planets that turns red, or only the pairs that touch when they are not even.

## Servos as motors, with the servo's own head in the gear

*Asked for on 2026-12-23: "add to backlog is also to add different servos. As motors, of the
servo head mounting to a gear. As this can also do the back and forth movement that we want
for rack gear."*

**Where:** Gear train → Motor, beside the NEMA and geared motors (js/motor.js).

A hobby servo turns to an angle and back by itself, usually through half a turn. So a rack
driven by one needs no missing teeth, and no switch at its ends. What it has to do:

- **Sizes to choose from**: the micro servo (9 g), the standard one, and your own. Off the maker's
  drawing, as with the other motors. They are held by two ears with screws, and the shaft is
  not in the middle of the body, which `motorOf` can already say.
- **How the gear sits on it.** Either on the plastic or metal arm that comes with it (the "horn"):
  a pocket in the side of the gear in the shape of the arm, with small screws through it. Or
  straight on its splined shaft. A spline that small does not print well, so the arm comes first.
  The pocket is new: js/holes.js only knows round holes. The arms differ from make to make, so
  the sizes have to be yours to change, with a note to measure.
- **How far it turns**: 180° by default, yours to change. Then the train goes back and forth over that
  angle, and the travel of a rack follows from it: `shuttle` in js/rack.js, with the angle setting
  the ends and not the rack. A gear train in between makes the rack go further, or push harder.
- **What to say**: the force it can give is in its datasheet at a voltage, and it needs something
  to tell it where to go. A servo that turns all the way round is an ordinary geared motor.

---

## A lever or a slide that follows a pin

*Asked for on 2026-12-23: "Or have a cam follower follow that pin as the gear
rotates."*

The pin itself shipped in 2.2.0. What is missing is the thing that follows it. In a
straight slot the pin gives `x = r·cos θ`, a stroke of twice its distance from the
middle. That is motion in a line, which racks now have (js/rack.js), but this one never
needs to turn back.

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

## Worm gears

*Asked for on 2026-12-23: "add something like a worm gear."*

**Where:** Gear train, under *Add*, once a shaft can lie at a right angle (step 2 of the
bevel gears above). A pair by itself can come before that, on its own tab.

A worm is a screw that turns a gear. One turn of a worm with a single thread moves the
wheel by one tooth, so 40 teeth is 40:1 in one step.

- **Sizes.** Ratio = teeth of the wheel ÷ threads of the worm (1 to 4). The wheel is m·z
  across, as always. How thick the worm is, is a free choice (8 to 16 times the module is
  usual), so unlike a gear pair the distance between the shafts does not follow from the
  teeth alone. Slant of the thread: tan γ = threads × m ÷ thickness.
- **The shafts pass each other** without crossing, square to one another.
- **What to explain:** the wheel usually cannot turn the worm. That is why it holds a load
  by itself, and why it wastes so much: η = tan γ / tan(γ + ρ), often under half. Say that
  shaking can still make it creep, so it is no brake for anything that can hurt somebody.
- **Teeth.** First a wheel that is an ordinary slanted gear: easy to print, but it touches
  the worm in one point. A wheel that is hollowed out round the worm carries far more, and
  needs its shape worked out by cutting it with the worm.
- **Forces:** the worm pushes hard along its own shaft, so its bearings have to take that.
- **Strength** goes by wear and heat, not by bending. It needs a rule of its own.

---

## Gears that are not round

*Asked for on 2026-12-23, with two pictures: "different shape gears for example the type
of gears in these images, like elliptical gears or square gears." The pictures have three
in a row: oval ones, each a quarter turn on from the next, and square ones with a corner
against a side.*

**Where:** Gear train, a shape on a gear at Advanced: round, oval (2 bumps), three-sided,
square (4), or off centre (1). What meshes with it gets the shape that fits.

They turn at a speed that goes up and down every turn, while the shafts stay where they
are. Used in flow meters, in machines that go slowly one way and quickly back, and to
even out a crank.

- **The shape.** Two shapes roll on each other if their radii always add up to the distance
  between the shafts. r = p / (1 + e·cos(n·angle)) does, with itself, for every number of
  bumps n. With n = 1 it is an ellipse that turns round one of its two focus points. A plain
  ellipse turning round its middle does **not** fit another one, although it looks like it
  should, so that must not be offered as if it does. For any other shape the partner can be
  worked out step by step, and the distance is then what makes it close up after a turn.
- **Teeth** go round it at equal steps along the curve, so the length of the curve has to be
  a whole number of teeth. Each tooth is cut by rolling a rack along it, in numbers. Where
  the curve is sharp the teeth get undercut, which limits how flat an oval may be.
- **What has to change:** a speed is one number for each shaft now. It becomes one that
  depends on the angle, in `js/phase.js` first, with the average kept for everything else.
  Every drawing takes `gearOutline`, so the outline itself is a single place.
- **What to show:** a graph of the speed out over one turn, with the fastest and the slowest.
- **Three in a row, as in the pictures:** with 2 or 4 bumps and all three shafts on one line,
  the third turns exactly along with the first and only the middle one speeds up and slows
  down. The middle one has the same radius on both sides, so what the first pair does the
  second undoes. Swing the third one round and that is no longer so. Worth an example.
- **Warn** that at high speed it shakes, because it speeds everything up and slows it down
  again every turn.

Missing teeth come first: both need a train in which one gear does not simply follow
another at a fixed ratio.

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
