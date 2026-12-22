# Features

Only what shipped. What is still to come is in `BACKLOG.md`; the version by
version detail is in `CHANGELOG.md`. Started at 2.0.0, so earlier features are
not written up yet.

## Why this app exists

To teach an engineer, a student or anyone curious how gears work together, by
letting them build a train and watch what changes. It is a design tool good
enough to cut parts from. It is not a rating calculation: a gearbox that has to
carry a load for a living still needs ISO 6336.

## The core philosophy

### Teach the reason, not only the rule            (2026-12-22)
**How it surfaced:** "why engineers would use a 11 to 41 ratio rather than a 10 to 40 ratio."
**Where it shows:** the hunting-tooth panel, which shows the damage before it names the idea.

### Start from what the person knows            (2026-12-22)
**How it surfaced:** "they might not know what modulus would get them what size gearbox, but they know their entire gearbox needs to fit into 10 centimeters by 5 centimeters."
**Where it shows:** Fit in length, height, width. The module is the answer, not the question.

### Anything you add, you can delete            (2026-12-22)
**How it surfaced:** the owner's words, about Interactive.
**Where it shows:** the + and the red bin in all four tools.

## Features that made it

### Gearbox around the gears            (v2.0.0, 2026-12-22)
**What it does:** shafts, bearings and a box, drawn from above beside the gears.
**Why it is there:** "I want people to be able to not just design the gears meshing with each other, but also end up with like a gearbox."
**How it was decided:** everything is worked out from the train, so nothing can disagree with it. Bearings are sizes only, as asked. Rectangle or shrink-wrap: "diameters bigger than the gears that kind of shrink wrap… and then we like even it out so that you can kind of like 3D print those gearboxes." The base is solid and the hollow inside does not change.
**Show it:** Gear train → Compound train → Gearbox → Shrink-wrap → Flat base, then click a shaft.

### Hunting tooth            (v2.0.0, 2026-12-22)
**What it does:** shows which teeth one bad tooth hits, for 10:40, 11:41 and your own pair, and offers the nearest better count.
**Show it:** Gear train → Hunting pair 11:41 → How this works.

### Scale to fit            (v2.0.0, 2026-12-22)
**What it does:** resizes every gear to the space given, with the ratios untouched.
**How it was decided:** three fields, not one, because a space has three sides. It lands exactly on the size; rounding to a standard module is a separate button.
**Show it:** Gearbox → Fit in length 100, height 50.

### Helical and double helical teeth, width, material and strength            (v2.0.0, 2026-12-22)
**What it does:** the teeth slant in the top view, and the app says how much torque the train can take.
**How it was decided:** bending only (Lewis), and labelled as a guide. The module typed is the cutter's, so it stays a standard size when the teeth slant.

### From the train to one gear and back            (v2.0.0, 2026-12-22)
**What it does:** opens any gear of the train in Single gear for its bore, key or spline, and writes the changes back.
**Show it:** select a gear → Design this gear on its own → Keyway → Back to the gear train.

### Interactive            (v2.0.0, 2026-12-22)
**What it does:** the drawing full screen with the controls on it, for all four tools.
**How it was decided:** a sheet is the sidebar's own section, moved over the drawing. Nothing exists only in Interactive, and a new control turns up there by itself.
**For the skill:** that last point: move the section's own DOM into the sheet rather than building a second set of controls.
