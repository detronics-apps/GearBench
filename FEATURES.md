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
**Where it shows:** the + and the red bin on every tab with something to add.

## Features that made it

### Gearbox around the gears            (v2.0.0, 2026-12-22)
**What it does:** shafts, bearings and a box, drawn from above.
**Why it is there:** "I want people to be able to not just design the gears meshing with each other, but also end up with like a gearbox."
**How it was decided:** everything is worked out from the train, so nothing can disagree with it. Bearings are sizes only, as asked. Rectangle or shrink-wrap: "diameters bigger than the gears that kind of shrink wrap… and then we like even it out so that you can kind of like 3D print those gearboxes." The base is solid and the hollow inside does not change.
**Show it:** Gear train → Compound train → Gearbox → Shrink-wrap → Flat base (Advanced), then tap the small picture and click a shaft.

### Hunting tooth            (v2.0.0, 2026-12-22)
**What it does:** shows which teeth one bad tooth hits, for 10:40, 11:41 and your own pair, and offers the nearest better count.
**Show it:** Gear train → Hunting pair → How this works.

### Scale to fit            (v2.0.0, 2026-12-22)
**What it does:** resizes every gear to the space given, with the ratios untouched.
**How it was decided:** three fields, not one, because a space has three sides. It lands exactly on the size; rounding to a standard module is a separate button.
**Show it:** Gearbox → Fit in length 100, height 50.

### Helical and double helical teeth, width, material and strength            (v2.0.0, 2026-12-22)
**What it does:** the teeth slant in the top view, and the app says how much torque the train can take.
**How it was decided:** bending only (Lewis), and labelled as a guide. The module typed is the cutter's, so it stays a standard size when the teeth slant.

### From the train to one gear and back            (v2.0.0, 2026-12-22)
**What it does:** opens any gear of the train in Single gear for its bore, key or spline, and writes the changes back.
**Show it:** at Advanced, select a gear → Design this gear on its own → Keyway → Back to the gear train.

### Interactive            (v2.0.0, 2026-12-22)
**What it does:** the drawing full screen with the controls on it, for every tab with a drawing.
**How it was decided:** a sheet is the sidebar's own section, moved over the drawing. Nothing exists only in Interactive, and a new control turns up there by itself.
**For the skill:** that last point: move the section's own DOM into the sheet rather than building a second set of controls.

### Views that swap            (v2.0.0, 2026-12-23)
**What it does:** one big picture and one small one, out of three: face on, from above, and 3D. Tap the small one and they change places.
**Why it is there:** "almost like on a video call on a phone. Where you can see yourself in the big screen and the person you're calling at the bottom… when you click on them it kind of swaps."
**How it was decided:** whichever is big is the one that zooms, so there is one set of zoom buttons. Put away, the small one is a tab along the bottom edge.
**Show it:** Gear train → tap the small picture → the 3D on its edge.

### Shafts and bearings            (v2.0.0, 2026-12-23)
**What it does:** designs one shaft from end to end, by itself or out of the train.
**Why it is there:** "we can select the shaft and it almost takes that shaft over to the shaft and bearings section where we can design it and then we can come back to the gear train."
**How it was decided:** the shaft is worked out from what sits on it, so it is right before anybody touches it. Every change goes straight into the train; there is nothing to save.
**Show it:** Compound train → Shafts and bearings → pick the middle shaft → Gears are held by → Spline.

### Chains and the bicycle            (v2.0.0, 2026-12-23)
**What it does:** sprockets, a chain that moves between them, and all the ratios at once.
**Why it is there:** "two gears on the one side and like 3 gears on the other side. And then we can change the belt in the different ratios."
**Show it:** Bicycle gears → Chain → Faster, and look for the rows marked ≈.

### 3D and STL            (v2.0.0, 2026-12-23)
**What it does:** every part as a watertight solid, to turn round on screen and to print.
**Why it is there:** "that's the only way we can illustrate like helical gears and double helical gears."
**How it was decided:** drawn with the browser's own WebGL, so there is still nothing to install. STEP was left out: it needs true curved surfaces, or a very large library.
**Show it:** Single gear → Double helical (Advanced) → 3D.

### Upkeep plan and parts list            (v2.0.0, 2026-12-23)
**What it does:** when to change the oil, when to look inside, how long the bearings last, and everything there is to make or buy.
**Why it is there:** "calculate maintenance cycles on both the gears as well as the oil to be changed as well as the bearings… and then kind of export a maintenance plan, a parts list."
**How it was decided:** the app says which numbers are worked out and which are rules of thumb, because they do not deserve the same trust.
**Show it:** Advanced → Oil and upkeep, then Parts list → Print parts and upkeep.

### Things to find, and what engineers know            (v2.0.0, 2026-12-23)
**What it does:** sixteen hidden things that say what you found when you find them, and seventeen lessons under them.
**Why it is there:** "an entire section for like things to find and explore within the app", and "to teach new people coming into the industry and making like students enthusiastic about engineering and gearbox design."
**How it was decided:** no points and nothing locked. A lesson does its sum on the reader's own train where it can, and an example never costs them that train.
**Show it:** Things to find → The small gear dies first → Harden my small gear.
**For the skill:** lessons fit under Things to find. One page for "find it yourself" and "just tell me".

### Three levels with one job each            (v2.0.0, 2026-12-23)
**What it does:** Simple is start to finish and nothing else, Advanced makes it better, Expert opens the assumptions and says how things connect.
**How it was decided:** one list in the code says what Simple shows. A section that is not on it is Advanced, and tests hold it to that. Counted on every tab: each level shows at least as much as the one before.
**For the skill:** a warning at Simple may ask for a setting that level hides. One line under the warnings, with a button to Advanced, covers all of them.

### A handle to move, a padlock to stay            (v2.1.0, 2026-12-23)
**What it does:** a gear moves only by the handle that appears when it is selected, and can be locked where it is.
**Why it is there:** "I don't want to accidentally move a gear by just clicking on it and dragging it… And then when I'm happy with its position, I can lock it down as well. And then go on to the next gear."
**How it was decided:** gears are held together by their teeth, so moving one swings everything on its far side. The lock decides which side is the far side.
**Show it:** Compound train → select a gear → drag the handle → padlock → select the next.
**For the skill:** in Interactive, give a selected thing a handle and let the body only select. On a touch screen every drag is otherwise a possible accident.

### Tensioners            (v2.1.0, 2026-12-23)
**What it does:** loose wheels that take the slack out of a chain or belt.
**Why it is there:** "we'll have two gears that's connected with the chain. But then I can add between them a third or fourth gear that I can use to tension chain or the belt."
**How it was decided:** the last one added settles where the chain has a whole, even number of links, because that is the only place where a real chain fits. The others stay where they are put.
**Show it:** Bicycle gears → Add → Tensioner → drag its handle.

### Pulleys for real belts            (v2.1.0, 2026-12-23)
**What it does:** pulleys with the grooves of a GT2, HTD, T or MXL belt, and flanges at both sides.
**Why it is there:** "How do I get like standard 3D printer belt pulleys?… those gears also would need flanges on both sides… a 45 degree angle, so that it's still 3D printable without support."
**How it was decided:** a belt has no module, so it is chosen by name, like a chain. The slope runs on to the bottom of the grooves, because a ledge there would need support after all. A test measures every face of the solid and fails if one hangs over more than 45°.
**Show it:** Start from → 3D printer belt → 3D, then Advanced → Selected → Flanges.

### Two belts on one pulley            (v2.4.0, 2026-12-23)
**What it does:** gives a pulley a row of teeth for every belt on it, with a flange between the rows, as one part.
**Why it is there:** "Two belts cannot be used on the same gear… it has a flange, then the gear, then the flange, then a gear, then a flange, and then the gearbox needs to be wider so that one belt gear aligns with one and another set aligns with the other."
**How it was decided:** the number of rows is counted from the belts and never stored, so it cannot be wrong and old projects get it too. The rows share one flange, unless wheels further along would touch: then that flange is thicker. Two loose pulleys on one shaft still work.
**Show it:** Start from → 3D printer belt → 3D, then Gearbox.

### What runs into something turns red            (v2.13.0, 2026-12-23)
**What it does:** marks every part that is in the way of another one, in all the pictures, and *Show* on the message picks it.
**Why it is there:** "I would have liked to see all the gears that interfered with each other turn like a subtle red color, or at least get a red line around them. So the app should not prevent me from testing and designing, but it should indicate to me when there's mistakes. And where, so that I know where to start fixing."
**How it was decided:** both parts turn red, because the app cannot know which of the two you want to move. A light tint and a thicker line, so it is not told by colour alone, and a gear that is picked keeps its blue line on top of the tint. Nothing red goes into a saved picture or a file. All the planets of a set turn red together: they are evenly spaced, so if two touch they all do.
**Show it:** Planetary set → Planets fitted → 8.
**For the skill:** a message about something on the screen should say where that is, and take you there.

### Worm gears            (v2.17.0, 2026-12-24)
**What it does:** a screw that turns a wheel, anywhere in a train, with one to four threads. The box, bearings, forces, 3D files, parts list and report go with it.
**Why it is there:** "add something like a worm gear."
**How it was decided:** a worm is a gear with one tooth that is slanted almost all the way over, so the same outline and the same solid draw it. What is new is the rubbing. Every other gear on this bench passes on all of the work, and here that would be wrong by half, so this is the first loss that is taken off the torque. The friction goes by the two materials and the speed, and can be filled in by whoever has measured it. A gear with ordinary teeth gets a worm beside it on its shaft, and it says so.
**What it says out loud:** that the wheel usually stays where it is but shaking can make it creep, that a wheel cannot turn a flat thread, how hot the box gets, and that the wheel wears thin like a brake block.
**Show it:** Start from → Worm gear. Then pick the worm and go from 1 to 4 threads: faster, less lost, and it no longer holds.

### Round a corner            (v2.16.0, 2026-12-24)
**What it does:** bevel gears at 90°, anywhere in a train and as often as you like, with a box, bearings, forces, 3D files, a parts list and a report that all go round the corner.
**Why it is there:** "Which then also adjusts the angle at which the gearbox would be, because it needs to be perpendicular to the shaft for that gear. So for example, we can start making like 90-degree gears. That mesh with each other."
**How it was decided:** the front drawing stays flat, as if you had folded the corner open, so everything that worked in it still works. Only where something really is gets folded up: for the box, the view from above, 3D and what is in the way. The walls of a box are square to each other, so there are four ways to go and no slider. A cone cannot also carry ordinary teeth, so it goes beside the gear on its shaft, and it says so.
**What it says out loud:** how far each gear has to sit from the crossing, that a shaft at a corner is held at one end only, that nothing holds a shaft whose way to the wall is blocked, and that screws, feet and a split are not there yet.
**Show it:** Start from → Round a corner. Swap the front drawing for the one from above, or 3D. Then change which way Ahead goes.

### Gears that are not round            (v2.15.0, 2026-12-23)
**What it does:** off centre, oval, three-sided or square gears, and what they mesh with gets a shape that fits. The next gear goes faster and slower on every turn while the shafts stay where they are.
**Why it is there:** "different shape gears for example the type of gears in these images, like elliptical gears or square gears."
**How it was decided:** one family of curves does all of it: r = p / (1 + e·cos(n·angle)). It fits itself for any number of sides, and any other number of sides with as many teeth on each. So there is one choice, the shape, and one slider, and everything that meshes follows. Teeth stay whole: on the first gear a tooth more is a tooth more on every side, on the others it is a side more. An ellipse round its middle is not offered, because it fits nothing.
**What it says out loud:** corners that are too sharp, teeth that push mostly sideways, a speed at which it shakes, and what cannot go with it (ring, rack, belt, chain).
**Show it:** Start from → Oval gears. Then Advanced → pick the middle one → Shape → Square.

### Servos            (v2.14.0, 2026-12-23)
**What it does:** a servo on the wall instead of a motor, with its arm in a hollow in the first gear. Everything behind it goes there and back.
**Why it is there:** "add different servos. As motors, of the servo head mounting to a gear. As this can also do the back and forth movement that we want for a rack gear."
**How it was decided:** the shaft of a servo has tiny teeth that no printer makes well, and it comes with an arm that already fits them. So the gear holds the arm and not the shaft. The arm sits at one height only, so the box follows the servo and leaves just the right room on that side. The angle and the travel are one thing seen from two ends, so either can be typed in. The cases are nearly the same for every make and the arms are not, so the arm is at Advanced and says to measure, and the case is at Expert.
**What it says out loud:** a servo needs something that tells it where to go. It stalls at a torque that sellers print large, and that is not what it can keep up.
**Show it:** Start from → Servo rack → 3D. Then Motor → 90°, and watch the rack get shorter.

### A box that opens between the shafts            (v2.12.0, 2026-12-23)
**What it does:** the box is two halves that meet in the middle of all the shafts, with bolts and nuts, two pins, and a gasket if you want one.
**Why it is there:** "perhaps a split between all the shafts through the gearbox. Of like an interface between the lid of the gearbox and the base. And like a mounting pattern and say a gasket or something that goes in between."
**How it was decided:** bearings push the halves apart right where they are, so there is a bolt beside every shaft first, one at every corner, and more only where they would be too far apart. The two pins are not at the same place on both sides, so the halves only go together one way. The gasket keeps the halves apart, so its thickness comes off them, and the holes for the bearings are round when it is in. The split is one flat plane. If the shafts are not in line the box keeps its lid, says which shaft is out of line, and offers to put them in line if there is room.
**What it says out loud:** the screws of a motor go in from the inside, and nobody can reach those in the second half once the box is shut. The same goes for the ring of a planetary set. And there is no hole to pour oil in yet.
**Show it:** Start from → Idler → 3D. Double helical gears cannot slide into each other from the end, so this is how a real box for them opens.

### Missing teeth            (v2.11.0, 2026-12-23)
**What it does:** any tooth of a gear can be taken out, and the app works out what the gear next to it then does: go in steps, go there and back, or jam.
**Why it is there:** "I just wanted you to add the capability of removing teeth so that I can alter those 3 examples." And: "we can have an input from a constant motor spinning in one direction to a gear set that alternates direction going left and right, which we can then connect to a rack gear."
**How it was decided:** you click the teeth on the gear itself, because that is where you see them. What moves is worked out from the real shape of the teeth: from the moment one can touch the other gear until the moment it cannot. That is longer than the teeth that are left, which nobody guesses right by hand, so the app says which teeth can stay instead of only that it jams. A second gear to push needs its shafts in a triangle, and the app swings them there. For who does not want to think about any of that there is Back and forth, which puts in the gears and picks the teeth.
**What it says out loud:** it turns round with a knock, and nothing holds the gear for a moment each time. So slow and light only.
**Show it:** Start from → Half ring → select the ring → Missing teeth. Then Rack gripper, with a motor that never turns back.

### A motor on the wall            (v2.10.0, 2026-12-23)
**What it does:** a motor screwed to the outside of the box, with its own shaft in the first gear, and screw holes in the ring of a planetary set.
**Why it is there:** "adding mounting holes to the gearbox… it can be on like the ring, where we add a flange of like mounting holes that matches the motor." And: "we just start from a motor."
**How it was decided:** a motor has two good bearings already, and a third one in the box would only fight them. So the first gear goes straight on its shaft. The price is that the gear hangs on the end of a stick, and the app says how far out it is and how hard it is pushed. A motor stands on the side where its shaft reaches. The box grows round its screws, because they go in from inside. The sizes come from the drawings of real motors, and can be changed, because only the front is the same for every make. How much sideways push a motor takes is not in those drawings, so the app does not pretend to know.
**The ring:** in a geared motor the ring is what everything is screwed to. If its holes are the same as those of the motor, one set of screws holds the ring, the wall and the motor.
**Show it:** Start from → 3D printer belt → 3D.

### Screws and feet            (v2.9.0, 2026-12-23)
**What it does:** screws all round the lid, feet to bolt the box down, and holes and solid ends for racks.
**Why it is there:** "adding mounting holes to the gearbox… if there's like a flat at the bottom, then we can add a flange to the sides. And add mounting also."
**How it was decided:** nothing is there until you ask, and each can be taken off again. A screw belongs in the middle of the wall. Most printed walls are too thin for that, so there the wall gets an ear, all the way down, because then it prints standing up without support. One screw sits at every corner and the rest are spread evenly, no more than twenty times their thickness apart, which is a rule of thumb for keeping a lid flat. They move aside for a rack. Screws come in fixed sizes, so they do not grow with the train. The feet are on the box and not on the lid, or you could not open it where it stands.
**Show it:** Start from → Compound train → 3D. Then Gearbox → Shrink-wrap, and see the ears follow the wall.

### Racks            (v2.8.0, 2026-12-23)
**What it does:** a straight bar with teeth that a gear slides back and forth.
**Why it is there:** "we either need to lock the travel… It can only rotate from when the rack gear is connected at the top or on one side until it is still connected on the opposite side, and then it needs to change direction. So it kind of then pulses between two set positions instead of doing full rotations." And: "add a rack example then as well."
**How it was decided:** you say how far it should go, because that is what you know, and the length follows with spare teeth. The going back is worked out once, in the clock that every drawing uses, so everything joined to the rack turns back with it and nothing can get out of step. With two racks the shorter travel counts, or the other would run off. The motor turning back is said out loud, because a real one has to be able to.
**Show it:** Start from → Rack gripper → play → 3D.

### A report as a PDF            (v2.7.0, 2026-12-23)
**What it does:** puts a gear, a gear and its shaft, or the whole gearbox on A4 pages, with an index, the order to build it in, the parts list and every sum at the back.
**Why it is there:** "want to be able to export a PDF. Either per gear or per gear and shaft. Or then the entire gearbox… a full sequence of then each gear's spec, each shaft spec, assembly instructions, part list, all of that in a nice clean format with an index at the beginning. And even the calculations and explanation at the end in appendix."
**How it was decided:** the browser makes the PDF, so there is no library and the drawings stay sharp. A browser cannot tell an index which page something landed on, so the app fills the pages itself and shows them first. The drawings, numbers and explanations are the same ones as on screen, so paper and screen cannot disagree. Parts that are the same get one page, with how many to make on it.
**Show it:** Start from → 1I3O → Export → Report (PDF).

### Planetary stages, and a shaft on the carrier            (v2.6.0, 2026-12-23)
**What it does:** puts planetary sets in a row, the carrier of one turning the sun of the next, and gives the sun, the carrier and the ring each a shaft of their own.
**Why it is there:** "for planetary gears. To be able to make stages. Where one sun gear connects to the previous planetary gear set's carrier… and to be able to add an output shaft to the carrier."
**How it was decided:** a stage is an ordinary set that hangs on the one before it, so the speeds, the forces and the files needed nothing new. What was wrong was the shafts: three speeds shared one. Rings that match become one long ring by themselves. The shaft between two stages gets no bearings, because the planets push on it evenly from all round.
**Show it:** Planetary set → Advanced → Stages → Sets in a row: 3 → 3D.

### Gears that follow one another            (v2.5.0, 2026-12-23)
**What it does:** makes gears the same and keeps them so, and sets a gear round another as often as it fits, with everything that hangs on it.
**Why it is there:** "To add these weighted holes, I had to select each of the output gears individually and make changes to them. But perhaps I just want to design one of those sets of the shaft and the gear, all of that, and then the others are just copies of that."
**How it was decided:** there is no original. Whichever one is changed, the others follow, so nobody has to remember which came first. Copies are ordinary gears, so the speeds, the box, the parts list and the files needed no change. After every edit the train is compared with what it was, in one place, so no tool has to know about copies.
**Show it:** Start from → 1I3O → click an output → Holes and pins → change the holes.

### Bush, bearing or slotted hole            (v2.1.0, 2026-12-23)
**What it does:** chooses what a shaft runs in, and clamps a tensioner in a slot with wing nuts.
**Why it is there:** "I want to be able to select either bearing or a bush, like a brass bush. Or in the case of a tensioning pulley, like just a slotted hole, and then the shaft just moves within that slot. And then we can even use like a wing nut at the ends to fasten it in position."
**How it was decided:** a clamped shaft cannot turn, so the wheel turns on a bush inside it. That follows by itself, and nobody has to ask for it.
**Show it:** 3D printer belt → Add → Tensioner → tap the view from above.

### The shaft as a beam            (v2.1.0, 2026-12-23)
**What it does:** draws the forces on a shaft, and the shear, bending and torque they cause.
**Why it is there:** "like seeing the shaft as a beam… like what we see standard in engineering handbooks when designing shafts."
**How it was decided:** the force arrows and the three graphs share one ruler along the shaft, so a peak sits straight under the gear that causes it. Drawing it exposed a wrong sign in the bending from slanted teeth, because the moment did not come back to zero at the end.
**Show it:** Compound train → Shafts and bearings → middle shaft → Forces.

### Groove in a double helical gear            (v2.1.0, 2026-12-23)
**What it does:** a square or V groove where the two halves meet.
**Why it is there:** "there is a slot where the two matches, so it doesn't make a sharp corner… the tips of the two angles coming together will create a pressure point."
**Show it:** Things to find → Leave a gap in the middle → Show me one → 3D.

### Click nothing to let go            (v2.1.0, 2026-12-23)
**What it does:** clicking the background of any view deselects everything, and the gearbox can be selected like a gear.
**Why it is there:** "in any of the views, if I click on the background, it should deselect everything. So then I can make like nice screenshots."
**For the skill:** a click on the background always means "select nothing", in every view. Buttons that float over a drawing keep clear of its labels: mark those with `data-clear`.

### One marked tooth            (v2.3.0, 2026-12-23)
**What it does:** paints one tooth red, and every tooth it touches on the other gear gets a faint mark that grows stronger with every hit.
**Why it is there:** "make a way to add a defect to one tooth, just like a marker, and then see how that gets copied over to the other gear, so people can see the one tooth on the small gear interacts for each rotation of a different gear on the other larger gear. So it starts to faintly give markers to each tooth it touch."
**How it was decided:** the Hunting pair example starts with it on, because that is what the example is about. The tooth that gets the mark is the one that is really pushed at that moment, worked out from the turning and not from the picture, so it is right at any speed and after a jump ahead. One hit is faint and ten are nearly solid: with 11 and 41 the whole wheel turns pale pink, with 10 and 40 four teeth turn red.
**Show it:** Start from → Hunting pair → 10 turns on, four times. Then change the teeth to 10 and 40 and do it again.

### Holes and pins in the side of a gear            (v2.2.0, 2026-12-23)
**What it does:** round holes that take weight off, a handle, a pin for a lever, and holes for loose pins that lock two gears on one shaft together.
**Why it is there:** "Making cutouts. To save weight… connecting gears together. that are stacked… add like a handle to the gear. So that you can rotate it by hand. Or have a cam follower follow that pin… All of it is just like adding a circle to the side of the gear and patterning it around the center."
**How it was decided:** those last words are the design: one list of circles on a gear, cut out or standing up. The buttons only fill in a first size that fits. What joins two gears is part of neither: "both gears get holes in the same location. And then metal off-the-shelf [pins] are used for the connection." So the pins are written down once, and both gears get their holes from that. They can be dowel pins in the lengths a supplier stocks, but also "a standard 2/3/4/5mm rod. Or even filament from a 3D printer", each with its own strength. A pin sweeps a whole ring as it turns, so it is checked against everything in that ring. The follower itself waits for motion in a line, with the racks.
**Show it:** Compound train → Advanced → click Counter A → Holes and pins → Lock to Counter B, then Holes to save weight → 3D.

### Gears that turn freely on their shaft            (v2.2.0, 2026-12-23)
**What it does:** a gear can run on a bush instead of turning with its shaft, and sit on a shaft that turns at another speed. A shaft with nothing fixed to it stands still, without bearings.
**Why it is there:** "Just because two gears are on the same shaft does not mean that they are both driven by that shaft. It doesn't necessarily mean they're spinning at the same RPMs." And: "the shaft can then be a stationary shaft that gets bolted or just pressed in, and the gears around it just spins on the shaft."
**How it was decided:** a train is a tree, and a gear that comes back to an earlier shaft would make a loop. So it hangs off the gear it meshes with, and only says whose shaft it sits on. That works while both pairs are equally far apart; the bench offers only shafts it can reach, with the teeth for it. A loose gear that nothing turns stands still, instead of leaving the whole train without an answer.
**Show it:** Start from → Clock hands → 3D. Then Idler → Advanced → click Idler → Free to turn, and look at the parts list.

### Hexagonal holes and hex shafts            (v2.2.0, 2026-12-23)
**What it does:** six flats turn the gear instead of a key, on hex bar or on a hexagon cut on a round bar.
**Why it is there:** "hexagonal cutouts for the center. And then for the shafts, using hex bars, or hex cuts on the shaft."
**How it was decided:** measured across the flats, because that is how the bar is sold and what a spanner says. The sizes come from what suppliers list. The ends are always turned round, because an ordinary ball bearing has a round hole. The strength is that of the round bar inside the flats, which is on the safe side.
**Show it:** Compound train → Shafts and bearings → pick the middle shaft → Gears are held by → Hexagon.

### Other people's files and links            (v2.2.0, 2026-12-23)
**What it does:** opens them without losing your own bench, and refuses a damaged one in plain words.
**How it was decided:** found by a security check, by feeding the bench thousands of designs with a few values spoiled. That now runs with the other tests, on every change.
**For the skill:** set the reader's own work aside before opening somebody else's, and give a button that puts it back.
