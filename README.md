# Detronics Gear Bench

**Live: https://detronics-apps.github.io/GearBench/**

Design gears and the gearbox around them: trains, planetary sets and chain drives, with their
shafts, bearings and box. See what changes when you change one gear, then take the files to cut
or 3D print. One static page.
No backend, no build step, no dependencies, no network requests once the page has loaded.

The point is not to generate one gear. It is to make it obvious how gears *interact*: what
happens to every other shaft when you alter a tooth count, a module, a position, a
connection or the input speed.

| Tool | What it does |
|---|---|
| **Gear train** | Build a train gear by gear. Mesh, ring, rack, shaft, belt and chain links, with tensioners, straight or helical teeth. Move a gear by its handle and lock it in place. Three views that swap like a video call: face on, the gearbox from above, and 3D. Scale it to the space you have, shift a chain between wheels, and get an upkeep plan and a parts list. Every speed, direction, ratio and torque, live. |
| **Planetary set** | A sun, planets, a ring and a carrier. Choose what is held and what drives, see all six configurations at once, and check whether the set can actually be assembled. Put up to six in a row as stages, with an output shaft on the last carrier. |
| **Single gear** | One gear, fully dimensioned, with real involute flanks and a proper root fillet. Set it by module or by pitch diameter. Add a keyway, two keyways, straight-sided splines or a hexagon, and holes or pins in its side. Exports as DXF, STL, SVG or PNG. |
| **Shafts and bearings** | One shaft from end to end: its steps, end stop, collar or snap ring, key slots, and how long its bearings last. The same shaft as a beam, with the forces on it and its shear, bending and torque diagrams. On its own, or one out of the train. |
| **Things to find** | Eighteen things this bench does that no label tells you, each with a hint until you find it. Under them, seventeen short lessons on what gearbox designers know, worked out on your own train. |
| **How to use** | Every how-to, question and non-obvious feature, behind one search box that understands plain words rather than gear vocabulary. |
| **Ratio solver** | State the ratio you need; get a shortlist of real tooth counts ranked by error and by how much metal you have to cut. One click drops the answer into the train designer. |

**Simple, Advanced and Expert** change how much is on screen and never a number. Simple is the way
from a starting point to a file you can make, and nothing else. Advanced adds what makes the design
better. Expert opens up what the bench assumes and says how each part pulls on the others.

**Interactive**, beside them, puts any drawing full screen with the controls on top of it. A phone
opens that way.

Every tool carries a **"How this works"** panel explaining the concept in plain language,
giving the formula, and working that formula through with whatever values are currently on
screen.

## What it models

- **External mesh** — teeth engaged side by side. Reverses direction: `n₂ = −n₁·z₁/z₂`.
- **Internal mesh** — a pinion inside a ring gear. Keeps direction.
- **Rack** — a straight bar with teeth, `π·d` of travel for every turn. It has an end, so the train goes
  back and forth over the shortest travel in it, slowing down at both ends.
- **Missing teeth** — any tooth of a straight gear can be left out. What it drives then goes in steps, or there
  and back when two such gears take turns, with a motor that only turns one way. When each tooth comes in and
  lets go follows from the outlines of the teeth.
- **Shaft (compound)** — two gears on one shaft. Same speed, and a step to the next axial
  plane, which is why compound gears that overlap on a flat drawing do not touch in reality.
- **Free on the shaft** — a gear on a bush, with a speed of its own, such as the hour hand of a
  clock on the shaft of the minute hand. A shaft that no gear is fixed to stands still.
- **Belt** — a timing belt, where the centre distance is yours to choose: GT2, HTD, T2.5, T5 or MXL, with
  pulleys cut to suit and flanges at 45°, 90° or none. A pulley with two belts gets two rows of teeth.
- **Chain** — sprockets for the common chain sizes, a chain that moves between them, its length in
  whole links and the pull in it.
- **Planetary sets** — sun, planets, ring and carrier as four rotating bodies, solved with
  the Willis equation, including the assembly condition and planet clearance. In stages, the carrier
  of one set turns the sun of the next, and rings that match become one long ring.
- **Bevel gears** — turn the drive round a corner of 90°, as often as you like, with a box that has a bearing in
  the right wall for every shaft
- **Worm gears** — a screw that turns a wheel, 40 : 1 in one step, with what it loses to rubbing, how warm that makes
  the box, and whether it stays put when you let go
- **Gears that are not round** — off centre, oval, three-sided or square. What they mesh with gets a shape that
  fits, and a graph shows how the speed goes up and down over a turn.
- **The gearbox** — shaft and bearing sizes, a rectangular or shrink-wrapped box, and the torque
  the teeth can take in bending (Lewis). See Accuracy for what that leaves out.
- **A box that opens between the shafts** — two halves with bolts beside every bearing, two pins, and a gasket
  whose thickness is taken off the halves. As 3D files, and the gasket as a DXF
- **What runs into what** — anything that is in the way of something else is red in every picture, and nothing
  is ever blocked because of it.
- **A motor on the wall** — NEMA 14, 17 and 23, two small geared motors or your own, with its shaft straight
  in the first gear; the holes in the wall, and in the ring of a planetary set that is held.
- **A servo** — micro or standard, with its arm in a hollow in the gear. It turns there and back over the angle you
  say, or over as much as the rack needs.
- **Shafts** — ball bearings, brass bushes, a slotted hole with wing nuts, or pressed or bolted in if it stands still; steps, stops, keys, splines and hexagons; the load on each bearing from where the teeth push;
  bending and twisting together; and bearing life, `L₁₀ = (C/P)³` million turns.
- **Upkeep** — oil thickness, how much to fill, when to change it, and whether the teeth will pit.
- **Bores** — plain, one or two keyways to DIN 6885, straight-sided splines to DIN 5463, or a
  hexagon for hex bar, or one flat side for the shaft of a small motor, with the wall left between the slot and the tooth roots checked and reported.
- **Holes and pins** — round holes in the side of a gear to save weight, pins for a handle or a
  lever, and holes for loose pins (dowel pins, rod or filament) that lock two gears on one shaft
  together, with what they can pass on.

Gears can be **the same gear, made more than once**: change one and the others follow, or set one round
another as many times as fits, each with a copy of everything that hangs on it.

The **Positions and sizes** panel gives every shaft centre in one frame with the driving gear
at the origin, plus the centre distance between each gear and the one it hangs off — the
numbers a build actually needs.

Speeds are not propagated down the train one gear at a time. Every relationship becomes a
linear equation and the whole system is solved at once, so the app can answer honestly:

- **one answer** — the train is fully determined;
- **"you have not said enough yet"** — with the number of degrees of freedom left. An
  epicyclic set with nothing held is a differential, not a gearbox;
- **"these cannot all be true"** — when something is driven and held at the same time.

## Export

- **STL** (binary, millimetres) of one part, of every different part in a zip, or of the whole thing
  put together. Every solid is watertight, and the tests check that no edge is left open.
- **A report** on A4 pages of one gear, a gear and its shaft, or the whole gearbox: an index, a page
  for every different gear and shaft, the order to build it in, what to make and what to buy, and an
  appendix with every formula and its numbers. The browser's *Save as PDF* makes the file.
- **A parts list** as CSV, and a printed sheet with the parts and the upkeep plan.
- **SVG / PNG** of the drawing, with every design token resolved so the file stands alone.
- **DXF** (R12, millimetres) of a single gear or of the whole train at its real centre
  distances — real involute flanks, a tangent root fillet, and profile, bore, pitch circle
  and centre marks each on its own layer.
- **A share link** that reopens the exact bench.
- **A printable sheet** carrying the drawing, the numbers and the working.

Share and Print are in the footer, beside Reset. The top bar keeps only Save project,
Load project and the theme control, so it still fits beside the logo on a phone.

## Running it

It is plain files. Any static server will do:

```bash
python -m http.server 8845
```

## Tests

The calculation core is pure — no DOM, no globals — so it runs under Node's built-in test
runner with nothing to install:

```bash
npm test
```

More than 650 cases, including the ones that matter most: the **drawn** tooth polygon is measured on
its pitch circle and checked against the tooth thickness the formula predicts; the animation
is checked to turn every gear at exactly the speed the solver worked out; and every mesh is
checked to be phased tooth-against-space at several instants.

Two of them exist because separate parts of the app were each deriving the same fact. One
walks the direction of rotation all the way from the solved speed to the word in the readout,
so the arrow, the label and the animation cannot drift apart again. The other is deliberately
blunt: **no step along a tooth profile may be longer than half a circular pitch.** A gear whose fillet lands on the wrong side of the blank still has the right
minimum radius, the right maximum radius, the right symmetry and the right tooth thickness —
it just draws as a flower. Invariants that hold on a broken drawing are not worth much.

## Deploying to GitHub Pages

Every push runs the tests (`.github/workflows/test.yml`). Work on a branch, and merge to
`main` only when they are green: whatever is on `main` is live about a minute later.

Once, when setting it up: push to `main`, then **Settings → Pages → Deploy from a branch → `main` / `(root)`**.
`.nojekyll` is already present. There is nothing to build.

**After a push, GitHub Pages serves the previous build for up to ten minutes.** Read the
version in the footer before investigating any bug — if it is the old one, nothing you are
looking at is current.

## Layout of the code

```
index.html            the shell; everything else is built by JS
css/tokens.css        the Detronics palette as light/dark custom properties
css/layout.css        header, viewport, sidebar, footer
css/components.css    buttons, fields, tables, banners, panels
css/patterns.css      layout rules that exist because something broke without them
css/interactive.css   the full-screen layout
css/print.css         the printable sheet
css/report.css        the pages of the report, on screen and in print

js/units.js           engineering notation: 1500, 1.5k, 1k5
js/format.js          display formatting — nothing reaches prose unrounded
js/modules.js         ISO 54 preferred modules and diametral pitch
js/gearmath.js        involute spur gear geometry
js/involute.js        tooth profile generation, root fillets, measurement
js/linalg.js          Gaussian elimination with rank and nullspace
js/train.js           the train model, its equations and the solver (DEFAULT_RPM lives here)
js/planetary.js       Willis, assembly conditions, torque split
js/stages.js          the parts of a planetary set, its carrier plate and pins, and sets in a row
js/bore.js            bores, keyways, splines and hexagons; DIN 6885 and DIN 5463
js/copies.js          gears that are the same gear, made more than once, and set round another
js/hunting.js         which teeth meet which, and following one marked tooth
js/holes.js           holes and pins in the side of a gear: what fits, what they weigh and can pass on
js/layout.js          where every gear sits, axial planes, collisions
js/phase.js           tooth phasing, so the animation actually meshes
js/ratios.js          the ratio search
js/gearbox.js         shafts, bearings, the box around a train, scaling to fit
js/wrap.js            the smooth outline of a shrink-wrapped box, and its flat base
js/strength.js        tooth bending strength, materials, shaft sizing, and the factors you can change
js/loop.js            the path of a belt or chain round all its wheels, and its tensioners
js/rack.js            racks: their teeth, their travel, and going back and forth
js/halves.js          gears with missing teeth: what they move, when, and which teeth can stay
js/mount.js           screws in the lid and feet: where they go, and what the box needs for them
js/split.js           a box that opens between the shafts: where, and its bolts, pins and gasket
js/box-halves.js      the two halves of such a box and its gasket, as solids
js/motor.js           a motor on the wall: its sizes, its holes, and the first gear on its shaft
js/bevel.js           bevel gears: their cone, their teeth and how they push
js/worm.js            worm gears: how steep the thread is, what it loses to rubbing, and how it pushes
js/corner.js          where everything is once the flat drawing is folded round its corners
js/oval.js            gears that are not round: their shape, their teeth, and how one turns the other
js/servo.js           a servo on the wall: its sizes, its arm, and the gear that sits on that
js/sprocket.js        chain sizes and sprocket teeth
js/pulley.js          belt sizes, pulley grooves and flanges
js/chain.js           which wheels a chain or belt is on, its length and its pull
js/shaft.js           one shaft laid out: steps, stops, keys, grooves
js/loads.js           tooth forces along a shaft, bearing loads and life
js/service.js         how the gearbox is used: hours, knocks, heat, oil
js/upkeep.js          the maintenance plan
js/bench.js           a whole train worked out: the one answer that the screen and the report share
js/clash.js           which parts a message is about, so that they turn red; belts that run into something
js/report.js          what goes on which page of the report
js/parts.js           the parts list and its CSV
js/solid.js           watertight solids, and the STL writer
js/assembly.js        every part of a gearbox as a solid, in its place
js/zip.js             a zip file without compression
js/views.js           which view is big and which is small
js/lessons.js         what gearbox designers know, with the sums
js/finds.js           things to find, and what counts as finding them
js/levels.js          what each level shows, how sections connect, and the Interactive layout
js/dxf.js             DXF R12 output
js/guide.js           the help content, and the search that understands plain words
js/state.js           one state object, localStorage, URL-hash sharing
js/main.js            chrome, tool routing, rendering, the animation clock
js/ui/                DOM helpers, SVG renderers, widgets, export
js/ui/tools/          one controller per tool
tests/                node --test over the pure modules
```

The rule that keeps this workable: **everything under `js/` except `js/ui/` is pure.**

Three design decisions worth knowing before changing anything:

- **Positions are derived, never stored.** A gear's centre follows from its parent, the two
  tooth counts and one angle, because `a = m·(z₁ + z₂)/2` is the only place two meshing
  gears can be. The handle changes the angle; the distance is physics. That is why the picture
  and the arithmetic cannot drift apart, and why the DXF can be cut and bolted together.
- **The scene is built once and animated by transform.** A 127-tooth gear is six thousand
  points. A frame rewrites one attribute per gear and nothing else.
- **One fact, one owner.** A positive speed turns anticlockwise on screen, and `turnsClockwise`
  in `js/format.js` is the only place that is decided — the readout word, the curved arrow and
  the renderer all read it from there. They used to work it out separately, and disagreed.
- **Every edit rebuilds the whole sidebar**, which is what keeps the state and the screen from
  drifting apart — but the browser was holding things on the user's behalf that a rebuild
  throws away. Scroll position, focused field and caret are captured and restored around it,
  and no control ever commits on `input`, only on `change`: committing mid-interaction replaces
  the element being interacted with.

## Privacy

Nothing you enter leaves your browser. No analytics, no cookies, no fonts or scripts from
other hosts, and no network request of any kind after the page has loaded. Settings are kept
in `localStorage` on your own device. Share links encode the state into the URL **fragment**,
which browsers never transmit to a server. Saving downloads a JSON file to your own machine.

## Security

Share links and project files are treated as untrusted: everything in them is rebuilt from the
defaults, field by field, and held to what the app can draw. A Content Security Policy in
`index.html` stops anything that is not ours from running. How to report a problem, and how a
bad version is withdrawn, is in [SECURITY.md](SECURITY.md).

## Accuracy

Standards followed:

- **ISO 53** basic rack — 20° pressure angle, addendum 1·m, dedendum 1.25·m, so tip clearance
  is 0.25·m. 14.5° and 25° are offered as alternatives.
- **ISO 54** preferred modules, series I and II, and the usual stocked diametral pitches.
- **DIN 6885-1 / ISO 773** parallel keys, by shaft diameter.
- **DIN 5463** straight-sided splines, medium series — indicative dimensions only. No fits,
  tolerances or root radii; enough to draw and to cut a first article from, not enough to
  specify a gearbox.
- **Hex bar** — sizes across the flats that steel suppliers list. No tolerances.
- **DIN 6325** dowel pins — the diameters and lengths one supplier stocks. What they pass on follows
  the European yield model (Johansen), with a gap between the gears.
- **IEC-style involute geometry**: `inv α = tan α − α` throughout, with the working pressure
  angle for profile-shifted pairs solved by Newton's method rather than approximated.

Where the figures are indicative rather than authoritative:

- **Belt pulleys** use the pitch, offset and groove sizes of the well-known printable OpenSCAD pulleys,
  ([one copy](https://fabacademy.org/2022/labs/waag/students/saco-heijboer/Projects/design-files/drum_pulley_HTD-8_64T.scad)),
  which agree with the few catalogue diameters checked. The shape of the groove is simplified: round or
  straight-sided. Try your belt on a short test print. What a belt may pull is from Gates'
  [table 17611-T](https://fab.cba.mit.edu/classes/865.21/topics/mechanical_design/reference/BeltTensileProperties.pdf) for rubber belts with glass fibre; there is no figure here for T belts.
- **Bushes and wing nuts** come in common sizes, not from a standard. A bush is held to 14 MPa of squeeze,
  6 m/s of rubbing and 1.75 MPa·m/s of the two together, for oiled bronze.

- **Everything is lossless.** Torque and power figures assume 100% efficiency. A real spur
  stage gives back roughly 1–2%, so a three-stage box lands near 95% of what went in. Nothing
  here models friction, churning or bearing drag.
- **Torque on a branched train** is reported as the input torque times the ratio, which is
  only correct while that shaft is the sole output. It is labelled as such on screen.
- **A rack speeds up and slows down over a tenth of its travel at each end.** That is there to look right. The time
  for one way has it in it, but the push needed to stop and start the weight is not worked out.
- **Gears with missing teeth start and stop in no time.** The knock that gives is not worked out, only said. How far
  they push is: the first tooth comes in ahead of the line of action and the last one leaves after it, so a gear with
  six teeth left moves the other by more than seven. While no tooth is in, the gear is drawn standing still. In a
  real one friction has to do that, or something that holds it.
- **The root fillet is a true tangent arc of 0.38·m**, the tip radius of a standard hob, not
  the trochoid a hob actually cuts. The difference is a few hundredths of a millimetre at the
  root and does not affect any dimension reported. It is fitted only where the profile runs
  radially below the base circle and so has a corner to round — above about 42 teeth, and on
  every ring gear, the involute reaches the root by itself at a glancing angle and none is
  drawn.
- **The tooth profile is a polygon.** At the export setting the measured pitch-circle tooth
  thickness lands within about 0.05% of the theoretical value; the tests assert better than
  0.2% at every setting.
- **“Can take” is tooth bending only**, by the Lewis formula with cautious working stresses. A gear
  bent both ways is allowed 70% of that. Pitting is a separate check, under Oil and upkeep, against
  indicative limits for each material. The safety margin, the 70% and both shaft limits can be
  changed at Expert.
- **Bevel gears** have straight teeth, shafts at 90°, and the tooth shape of an ordinary gear with `z / cos δ`
  teeth (Tredgold), made smaller towards the point of the cone. That is the usual approximation. In the tests two
  of them never run into each other by more than 0.05 mm. The strength is that in the middle of the teeth.
- **Worm gears** are of the involute kind: the worm is a gear with one to four teeth, slanted almost all the way
  over. The wheel is straight across. The friction at a standstill for bronze (0.15) and for steel on steel (0.3) is
  [KHK's](https://khkgears.net/new/worm_gear.html), who also give 30 to 60% as what gets through, and call the way it holds
  itself "not a totally dependable function". How it drops with speed is the usual AGMA curve. Cast iron, aluminium
  and the plastics are estimates. If you can, measure yours and fill it in at Expert. The strength is that of the teeth of the wheel in
  bending: wear, which usually comes first, is only said. The heat counts 15 W through every square metre of wall for each °C.
- **Gears that are not round** follow `r = p / (1 + e·cos(n·angle))`, a shape that rolls on itself with the shafts
  standing still. The teeth are cut by rolling a rack along it, and the tests check that two of them never run
  into each other. The strength is for the worst place on the gear. What it takes to speed everything up and slow it
  down again is worked out for the gears alone, each as a solid disc.
- **Shaft diameters come from torque alone** and are then checked for bending and twisting together.
  How far a shaft sags is not worked out.
- **Bearing life** uses the usual formula and typical catalogue ratings for each size. Look up the
  bearing you buy.
- **The motors are one make of each size**, off the maker's drawing:
  [NEMA 14](https://novanta.com/robotics-automation/wp-content/uploads/sites/3/2026/01/Nema14_motors_2022.pdf) from Novanta,
  [NEMA 17](https://cdn.automationdirect.com/static/drawings/2d/STP-MTR-17048E.pdf) and
  [NEMA 23](https://cdn.automationdirect.com/static/drawings/2d/STP-MTR-23055.pdf) from AutomationDirect, and the
  [25 mm](https://www.pololu.com/file/0J1634/25d-metal-gearmotor-dimension-diagram.pdf) and
  [37 mm](https://www.pololu.com/file/0J1704/37d-metal-gearmotors-dimension-diagram.pdf) geared motors from Pololu. The holes
  in the front of a NEMA motor are a standard; the shaft and the length differ from make to make, so they can be
  changed. None of those drawings says how much sideways push the shaft may take. The app gives the push, and
  leaves that check to you and the datasheet.
- **The servos are one make of each size** too, the FEETECH
  [FS90](https://www.pololu.com/file/0J1435/FS90-specs.pdf) and
  [FS5103B](https://www.pololu.com/file/0J1431/FS5103B-specs.pdf). The arm of the standard one is off Hitec's
  [drawings of theirs](https://shop.multiplex-rc.de/userdata/files/HITEC%20SERVO%20ACTUATOR%20HORN%20%26%20SPLINE%20TECHNICAL%20DATA%20SHEET_v3_0_1_26C.pdf);
  the arm of the micro servo is on neither, and is a size in between two of theirs. Measure yours.
- **Oil times are rules of thumb.** Mineral oil is taken at 5000 hours, halved for every 10 °C above
  80 °C, and synthetic at three times that. Published advice agrees on the order of size and not on
  the number: see [Machinery Lubrication](https://www.machinerylubrication.com/Read/167/oil-analysis),
  [Machine Design](https://www.machinedesign.com/archive/article/21816904/save-energy-with-fewer-oil-changes)
  and [Fabrico](https://www.fabrico.io/blog/gearbox-oil-change/), which starts the halving lower, at
  about 70 °C. The 3% limit on chain wear is from
  [Wippermann](https://wippermann.com/en/service/maintenance/maintenance-of-roller-chains).
  The first change at 500 hours and the choice of oil thickness are ordinary practice, without a source here.
- **Undercut, interference and contact ratio** are the standard first-order checks. They will
  catch a design that cannot work; they are not a substitute for a rating calculation to
  ISO 6336 or AGMA 2001 if the gearbox has to carry a load for a living.
- **Play between teeth is zero until you set it.** It thins every tooth by half the gap and leaves
  the shafts where they are. It shows in the drawing, the DXF and the STL.

## Licence

**MIT with the [Commons Clause](https://commonsclause.com/)** — see [LICENSE](LICENSE).

Use it for anything, including commercial work. Copy it, change it, pass it on. The one right the
Commons Clause removes is **selling the software itself** — charging for it, hosting it as a paid
service, or building it into a product whose value is substantially this tool.

**Using it for paid work is fine.** Designing gears you sell, cutting parts for a customer, putting
the exported drawings into a job you invoice for — all fine, none of it needs permission. The
restriction is on selling *the tool*, not on what you make with it.

Note this is deliberately **not** an OSI-approved open-source licence: a no-resale condition is
incompatible with the open-source definition.
