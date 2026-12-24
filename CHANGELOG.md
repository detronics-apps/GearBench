# Changelog

## 2.17.0

**Worm gears.** Pick a gear, open *Add* and take *Worm*. It is a screw that turns a wheel: with one thread, a wheel
of 40 teeth goes 40 times slower in a single step. Choose one to four threads, and which side of the worm the wheel
is on. At Advanced you also choose how thick the worm is, how long, and which way its thread goes round.

**It says what that costs.** The thread slides along the teeth instead of rolling, and in the example more than half
of the work turns into heat. So the torque that comes out is what is really left. *How this works* shows how much is
lost, how warm the box gets, whether the wheel stays where it is when you let go, and how hard the worm pushes along
its own shaft. At Expert you can fill in the friction you have measured yourself.

**The front drawing shows a worm from the side**, lying across its wheel like a screw. If there are other gears on
its shaft it is seen from the end, and the drawing folds there as it does at a corner.

There is an example, *Worm gear*, a page for the worm and one for its wheel under *Single gear*, and the DXF of a worm
is its bar for the lathe. The 3D files, the parts list, the oil, putting it together and the report all know about worms.

**Not there yet:** a wheel that is hollowed out to go round the worm, and how many hours it lasts.

**Also:** the arrow keys on the move handle now take a bevel gear round to the next side. They did nothing before.

## 2.16.0

**Round a corner.** Add a bevel gear and the drive turns square to where it came from. Choose which
way the corner goes: right, up, left or down. Everything you add behind it goes along, another
corner too. If the gear you start from already has ordinary teeth, the bench puts a cone beside it
on the same shaft.

**The box goes round the corner as well.** It becomes one rectangle around everything, with a
bearing in the right wall for every shaft. The view from above and the one in 3D show it as it
really is. The front drawing is laid flat, with a dashed line where it folds.

**It says how far from the crossing each gear has to sit**, which is what makes bevel gears run or
jam. *How this works* has a picture of the pair with those two sizes in it. The push along the
shaft, the strength in the middle of the teeth and the shaft that is held at one end only are all
worked out. What comes from round the corner and is in the way turns red.

There is an example, *Round a corner*: one shaft in, and two out of the sides that turn opposite
ways, as in a boat that can go ahead and back.

A single bevel gear can be designed under *Single gear* too. It prints with its wide end down. A cone
cannot be cut from a plate, so its DXF is the shape from the side, for a lathe.

**Not there yet round a corner:** screws, feet and a split in the box, openings for racks, slanted
teeth, and any angle but 90°.

## 2.15.0

**Gears that are not round.** Pick a gear, open *Shape* at Advanced and make it off centre, oval,
three-sided or square. Every gear it meshes with gets a shape that fits, and the shafts move to
where they have to be. Slide *How far from round* and see what it does.

**The speed goes up and down.** A new number at the top says how slow and how fast, and a graph
under *How this works* shows it over one turn. On average it is what the numbers of teeth say, so
everything else you know about ratios still holds.

**It says what does not work.** Corners that are too sharp, a shape that pushes more sideways than
round, a speed at which it will shake, and a ring, a rack, a belt or a chain on a gear that is not
round. The strength is for the worst place on the gear. The DXF, the 3D files, the parts list and
the report all have the real shape.

There is an example, *Oval gears*: three in a row. The first and the last turn exactly alike, and
only the middle one goes faster and slower.

**Also right now:** the force drawing of a shaft was cut off on the left when a gear sits beyond the
end of the shaft, as on a servo. It fits again.

## 2.14.0

**Servos.** A micro servo (9 g) and a standard one are now in the list of motors. A servo turns to
an angle and back by itself, so a rack needs no missing teeth and no switch at its ends. Say how far
it turns, or say how far the rack has to go: the other one follows.

**Its arm lies in the gear.** The gear gets a hollow in the shape of the plastic arm that comes with
the servo: two arms, four, or round. The wall gets an opening for its case and holes for its ears, and
the box puts the gear just where the arm is. In 3D, the DXF and STL files, the parts list and the
report, with the steps to put it together. Arms are different for every make, so measure yours: every
size can be changed.

There is an example of it, *Servo rack*.

**Also right now:** in a shrink-wrapped box with gears at different depths, some shafts stopped
where there was no wall. Now every shaft reaches the wall, as the 3D file always had it.

## 2.13.0

**What runs into something turns red.** Face on, from above and in 3D, on the Gear train, Shafts and
Planetary set pages and in Interactive: a red line, a light red tint, and a red dot in the list of
gears. It marks gears, planets, shafts, racks, motors, belts, chains and the walls of the box. Go
from 7 planets to 8 and you see at once that it is the planets.

**It never stops you.** The train keeps turning and everything can still be changed. *Show*, on the
message, picks the part it is about. A saved picture or file has no red in it.

**A belt or a chain that runs into something is now found.** That was never checked. The usual one
is a belt round a gear that also has another gear against it: it needs a wheel of its own, beside
that gear.

## 2.12.0

**A box that opens between the shafts.** Under *Screws and feet*, at Advanced, *It opens* now has
two answers: with a lid, or between the shafts. Then the box is two halves with an edge all round,
and a finished shaft can be laid in with its gears and bearings on. One bolt sits beside every
shaft, where the bearing pushes the halves apart, and two pins put the halves back in the same place.

**And what goes between them.** Nothing or a paste, or a gasket of 0.3, 0.5 or 1 mm. Its thickness
is taken off the halves, so the holes for the bearings are round once it is in. *Gasket (DXF)*,
under Export, is its shape with every hole in it.

**It says when it cannot be done.** All the shafts have to be in one line, seen from the front. If
they are not, the box keeps its lid, the app says which one is out of line, and *Put the shafts in
line* turns the gears for you if there is room. It also says which screws of a motor nobody can
reach once the box is shut.

The bolts, nuts, pins and gasket are in 3D, on the parts list and in the report, with the steps to
put it all together. The *Idler* example has a box like this.

## 2.11.0

**Take teeth out of a gear.** Any of them: click one away on the gear, drag over more, or write
their numbers. *Missing teeth*, at Advanced, and the same on the Single gear page. The gear it
drives then goes in steps, and stands still at the gap. The drawings, 3D, the DXF and STL files,
the parts list and the report all leave the same teeth out.

**A motor that turns one way, and something that goes back and forth.** Two gears with missing
teeth can take turns: one pushes, and the other pushes back. A gear with teeth missing can turn a
second gear as well, under *Also turns*, and the app swings the gears round until they touch. It
works out from the shape of the teeth when each of them comes in and lets go. If they would jam
it says which teeth can stay, and if the racks would creep it says which gear has one too many.

**Or let the app do it.** *Back and forth*, under Add, puts the gears in and picks their teeth, in
one of three ways: two half gears, a half ring round two gears, or a ring and a gear in one part.
Set how far it should go, and take it all out again with one button.

**Two new examples**, *Half ring* and *Ring and gear*, without a box or a motor. And *Rack gripper*
has two half gears and a NEMA 17 now, so its motor never has to turn round.

**Racks that are moved like this** are exactly as long as they are moved, and nothing in the
train turns back at the ends any more.

**Fixed:** *Scale to fit* could end up a little too big with a motor, screws or feet, and now keeps
their real sizes in mind.

## 2.10.0

**A motor on the wall.** Choose one under *Motor*, at Advanced: NEMA 14, 17 or 23, a small geared
motor of 25 or 37 mm, or your own with its sizes. It stands against the outside of the box and its
own shaft goes straight into the first gear, so that gear needs no shaft and no bearings. The wall
gets the big hole that puts the motor in the middle and the holes for its screws, and the app
says how long the screws may be before they touch the bottom of the holes in the motor.

**It says when it does not fit.** If its shaft is too short, too long, or not strong enough. If the
heads of its screws would rub on the gears, or the motor is in the way of another shaft. And it
says how hard the gear pushes sideways on the motor, for you to compare with its datasheet.

**A hole with a flat side**, for a shaft with a flat on it. For any gear, not only on a motor.

**Holes in the ring of a planetary set** that is held, to screw it to the box. The rim gets
thicker if they need it. With a motor on the sun they can be the same as those of the motor, and
one set of screws holds the lot.

**Everywhere it should be.** In all the drawings, in 3D, in the DXF and STL files, on the parts
list, and in the report with where every hole goes and when the motor goes on. In Interactive,
tap the first gear and press +. *3D printer belt* has a NEMA 17 on it now.

**Fixed:** a very narrow box with bearings wider than itself gave an STL of the shaft with a gap in it.

## 2.9.0

**Screws in the lid.** *Screws and feet*, at Advanced, puts screws all round the lid: one at
every corner, and never further apart than keeps it flat. Choose the size, and how many if
you want to. Where the wall is too thin for them it gets a thicker place round each screw. The
app says how long they have to be and which holes to make. A printed box needs nothing more,
because the screws cut their own thread in it.

**Feet to bolt it down.** Both sides of the flat bottom get a strip with holes in it, filled
in along the corner so it does not snap off. A shrink-wrapped box gets a flat base with them.
The feet belong to the box and not to the lid, so it opens while it is bolted down.

**Racks you can fix something to.** Holes behind the teeth, all along the rack or at one end,
for the finger of a gripper or a table. And *Solid* ends: a block that the gear cannot get
past, for when the motor does not stop in time.

**Everywhere it should be.** All of it is in the drawings, in 3D, in the DXF and STL files, on
the parts list and in the report, with a table of where every screw goes. In Interactive, tap
the wall of the box and press Screws, or +. *Compound train* and *Rack gripper* show it.

**Fixed:** *Fit in* could end up a little off when part of the box does not grow with the
gears. It now goes on until it fits.

## 2.8.0

**Racks: a gear that goes along instead of round.** Choose *Rack* under *Add*, or under + in
Interactive, and a straight bar with teeth slides past the gear. Say how far it should
travel and the length follows, with two spare teeth at each end so it cannot run off. Or
choose the teeth and see how far it goes. Swing it round the gear to where you want it.

**It comes back.** A rack has an end, so the whole train slows down there, stops and turns
round, the motor as well. You see the travel, the speed, and how long one way takes. With
two racks the shorter one decides, and the app says which. It also says what a real one
needs: a motor that can go both ways, and something at each end to stop it.

**An example of its own.** *Rack gripper* under *Start from*: one motor, one gear and two
racks that slide opposite ways, like the fingers of a hand.

**All the way through.** The box gets an opening where a rack comes out, and a warning if
that is under a flat base or if something is in the way. Racks are in the view from above,
in 3D, in the DXF and STL files, on the parts list and in the report, with a page of
their own. Their push counts for the teeth, the shaft and the bearings. Teeth pushed one
way and then the other can take less, as on an idler, and the sum says so.

**One more thing to find.**

**Fixed:** a damaged file with a ring that does not fit its planetary set, or a belt hung on
one, could stop the 3D view or put empty numbers in the report.

## 2.7.0

**A report as a PDF.** *Report (PDF)*, under Export, puts the whole gearbox on paper: a
front page with a picture and the main numbers, an index with page numbers, the gearbox
from the front and from above, a page for every gear and every shaft, how to put it all
together, the parts list split into what to make and what to buy, and the oil and upkeep.
Gears or shafts that are the same share a page, which says how many to make.

**With the sums at the back.** Every explanation in the app is there with its formula and
the numbers of your gears and shafts filled in, followed by what each letter means, where
the formulas come from and what was assumed. Leave them out if you only want the pages for
the workshop.

**Or just one gear, or a gear and its shaft.** Choose it at the top of the report. The
buttons on Single gear and on Shafts and bearings start there. You see the pages first,
and give them a name. Your browser makes the PDF: choose *Save as PDF* as the printer.

**Fixed:** pins that no longer joined two gears stayed on the parts list if you had set
their length yourself, as "Counter B to undefined".

## 2.6.0

**Planetary sets in stages.** Put a second set on the first: the carrier of one turns the
sun of the next, and the ratios multiply. Two sets of 3.5 : 1 give
12.25 : 1, in the same width across. If the rings match they become one long ring, as in
a small gearmotor. It is *Stages* on Planetary set, at Advanced, and *Another stage*
under *Add* on Gear train and under + in Interactive. The last stage carries by far the most, and the app says how much
the row can take and which gear would give up first.

**An output shaft on the carrier.** The sun, the carrier and the ring turn at different
speeds, but they were drawn on one shaft. Now each has its own, with bearings, keys and
steps, on the Shafts page, in 3D, in the files and in the parts list. The shaft between
two stages needs no bearings: the planets hold it in the middle.

**The carrier is a real part.** A plate with a pin for every planet, thick enough for the
torque in it. The pins are ordinary steel rod.

**A wider face and another material for one set.** At Advanced each stage can have its own,
because the last one usually needs more than the first.

## 2.5.0

**Design one gear and let the others follow.** At Advanced, *Same as* makes a gear the
same as another and keeps it so: teeth, width, material, holes and pins, how it is fixed,
and its shaft. Whichever of them you change, the others change with it. Pick one and the
others get a dashed line round them. Only the name and the place stay their own. *Make
this one different* lets one go.

**Set a gear round another.** *How many round …* gives you two, three or as many as there
is room for, evenly spaced, each with a shaft of its own. Put a second gear on the shaft
of one and all of them get it, with whatever hangs on that. Take one away and the rest
close up. In Interactive it is *One more of the same*, under +.

**Gears that are the same get the same hole.** Their shafts are all as thick as the one
that works hardest needs, or the parts would not be the same.

**Every example shows something of its own now.** The three outputs of 1I3O are one gear,
so new holes in one are new holes in all three. The Compound train sits on hex bar. The
Ring drive has a handle on its pinion and no box, so you can get at it.

## 2.4.0

**A pulley with two belts has two rows of teeth.** Two belts cannot run on the same
teeth, and they were drawn as if they could. Now the wheel between them gets a row for
each: flange, teeth, flange, teeth, flange, all one part. The belts run straight, each
in its own layer, and the box is as much wider. It follows by itself when you hang a
second belt on a pulley, and goes again when you take the belt off. For two separate
pulleys, add one on the same shaft and hang the other belt off that. Two chains on one
sprocket are not drawn like this yet, so there the bench says it cannot be made.

**The 3D printer belt example shows it:** three pulleys round a corner, 50 mm apart.

**Corrected: the distance between two pulleys said 0** until you typed one, while the
pulleys stood at a distance the bench had picked. It now says how far apart they are.

**Corrected: a damaged file could leave a tensioner without a belt,** and then the
bench would not draw it.

**Corrected: changing the speed made the gears jump.** They now go on from where they
are. With a marked tooth the jump spoiled the count: after a change of speed the red
tooth met some teeth twice before it had met them all, on any pair. Left running at one
speed it was right.

**The Idler example shows more.** The middle gear turns freely on a shaft that stands
still, so that shaft has no bearings, and the groove in the teeth is a V of 5 mm.

## 2.3.0

**Mark a tooth.** Paint one tooth red and watch: every tooth it touches on the other
gear gets a faint mark, and a stronger one each time it is hit again. With 11 and 41
teeth the whole wheel gets its share. With 10 and 40 the same four teeth take every
hit. The Hunting pair example starts with it on, *10 turns on* jumps ahead, and at
Advanced it works on any two gears that mesh.

**Shorter names on the example buttons:** 1I3O for one in, three out, and Hunting pair.

**One in, three out looks like something you would build.** The three output gears
have holes to save weight, and the box is shrink-wrapped with a flat base to stand on.

**The Idler example has double helical teeth** with a slot round the middle.

Rounding gives the same number in every browser. Nothing on screen was wrong.

## 2.2.0

**Safer with files and links from other people.** A security check found two ways
to lose work, and both are fixed. A damaged project file could leave the bench
blank on every visit; now it is refused in plain words and your bench stays as it
was. And opening somebody's link, or a file, used to replace your own bench. Now
yours is kept, and "Start from" puts it back. Files from other programs, or from a
newer Gear Bench, are refused rather than half read.

**Holes and pins in the side of a gear**, at Advanced on Gear train and Single
gear. A ring of round holes takes weight off, and the bench says how much. Pins
stand on the gear: a handle to turn it by, or something for a lever to follow. The
buttons start you off with sizes that fit, and every field says how big it can get
and what is in the way. Holes that leave the rim too thin, and pins that hit
something as they go round, are reported. All of it is in the drawings, the 3D, the
STL, the DXF and the parts list. In the DXF, pins are on a layer of their own.

**Lock two gears together with pins.** For gears next to each other on one shaft.
Both get holes in the same place, and loose pins go through them: dowel pins, plain
rod of 2 to 12 mm cut to length, or a piece of 3D printer filament. The bench offers
the sizes that fit and puts the pins on the parts list. They are never part of a gear.
It says how much they can pass on, and warns when they have to do it alone and cannot.

**Gears on one shaft can turn at their own speeds.** Set a gear to Free to turn, at
Advanced, and it runs on a brass bush: the shaft holds it up and does not turn it. A
gear can also come back to a shaft the train has been on before. The new example
Clock hands shows both: two gears on one shaft, one 12 times slower. The bench says
when a loose gear is turned by nothing, and when two fixed gears would jam the shaft.

**A shaft that stands still.** If no gear is fixed to a shaft, it has no need to
turn. It is then pressed into the walls, or bolted with a nut at each end, and needs
no bearings.

**Examples.** One in, two out is now One in, three out, with all three at the same
speed. Chain drive and Belt drive are gone from the list: Bicycle gears and 3D
printer belt show the same things.

**Hexagonal holes and hex shafts.** Six flats turn the gear, with no key to make.
The shaft is either hex bar in a size you can buy, with round ends for the bearings,
or a hexagon cut on a round bar. The bench checks whether the corners would wear the
hole round, which is what happens first in a printed gear.

**Corrected: the drawing of a gear did not change with the play between the teeth.**
The files were right, the picture was not.

Pictures and SVGs of a shaft work again: the Shafts page could not save them.

Also from that check: the page only runs its own code (a Content Security Policy),
every change is tested on GitHub, `SECURITY.md` says how to report a problem, and
the privacy text now says that the other Detronics apps share the same storage.

## 2.1.0

**A handle to move, a padlock to stay.** Dragging a gear no longer moves it.
Select it and drag the round handle beside it. Lock it when it is where you want
it, and the next gear swings round the locked one.

**Tensioners for chains and belts.** Add one, two or more loose wheels to a chain
or belt. They slide along the run by their handle, push from outside or inside,
and settle where the chain is exactly tight at a whole number of links. The bench
warns you when one is on the side that pulls.

**Pulleys for belts you can buy.** GT2, the belt in nearly every 3D printer, and
HTD, T2.5, T5 and MXL. The grooves fit the teeth of the belt, and both sides get a
flange: sloped at 45° so it prints without support, straight, or none. The Belt
section shows the length in teeth, how far one turn moves it, and a warning when it
is pulled too hard. A new belt starts as the real one nearest in size to your
gears. Old projects keep the teeth they had. There is a 3D printer belt under
Start from.

**Ball bearings, brass bushes or slotted holes.** Choose what each shaft runs in.
A bush is checked for how hard it is squeezed and how hot it rubs. A tensioner now
starts in a slotted hole with a wing nut on each end: its shaft stands still and
the wheel turns on a bush.

**The forces on a shaft.** Shafts and bearings has a new view that draws the shaft
as a beam: gears pushing one way, F1 and F2 at the bearings pushing back, and
shear, bending and torque under it. In Interactive it is the graph button at the
bottom right.

**A groove round the middle of a double helical gear**, square or V. It takes away
the sharp corner where the slants meet. The V prints without support. It is in
the drawing, the 3D, the STL and the strength sums.

**Select anything.** The numbered balloons on a shaft say what each part is and
let you change it. The gearbox itself can be selected in every view, with its own
Design button. A click only selects: the sheet opens when you press one of the buttons
beside it. Clicking the empty background lets go of everything, for a clean
screenshot. In Interactive the buttons keep clear of the balloons.

**Two more lessons:** leave a gap in the middle, and push on the loose side.

**Corrected: bending in shafts with slanted teeth.** The sideways push of a
slanted tooth was counted the wrong way round, so the bench said the shaft was
bent harder than it is. Straight teeth were never affected.

## 2.0.0

**A gearbox, not only gears.** Every train now has shafts, bearings and a box
around it, seen from above. Click a shaft to make it the
input, an idler or an output, and to choose which side it comes out of. One
input can have several outputs. The box is a rectangle or a shrink-wrap. From the
side, shrink-wrap follows the round of every gear with an even gap and wall and no
sharp corners. It can have a flat base, carried down as far as you like.

**Scale to fit.** Type the length, height or width you have and every gear is
resized to suit. No ratio changes; the new tooth size is shown.

**Why 11:41 and not 10:40.** A new lesson shows which teeth one bad tooth hits,
for both pairs and for your own, and can change your gear to the nearest count
that shares the wear.

**Width, material and strength.** The app says how much torque the train can
take and which gear gives up first. Bending only, and a guide rather than a
rating.

**Helical and double helical teeth**, in the train and on a single gear.

**Design one gear of the train on its own.** It opens in Single gear, and its
bore, keyway or spline, width and material go straight back.

**Three views that swap like a video call.** The gears face on, the gearbox from
above, and 3D. Tap the small one to make it big, put it away along the bottom
edge, or turn it off. Whichever is big is the one that zooms.

**3D, and files to print.** Every gear, shaft, bearing, key and both halves of
the box are real solids. Turn them with a finger, or save them as STL: one part,
every different part in a zip, or all of it together.

**Shafts and bearings, a page of its own.** One shaft from end to end: steps, end
stop, gears, spacers, collar or snap ring, key slots, bearings. Design one by
itself, or take one out of the train and give it back. It shows how hard the
shaft is working and how long the bearings last.

**Chain drives, starting from a bicycle.** Two wheels at the front, three at the
back, one chain, and buttons to shift it. All the ratios side by side, with the
ones that are nearly the same marked.

**Oil, upkeep and a parts list.** Say how the gearbox is used and it says when to
change the oil, when to look inside and how long the bearings last. The parts
list goes to a spreadsheet, and both print on one sheet.

**Things to find.** Sixteen things no label tells you, each with a hint until you
do it. Under them fifteen lessons in the shape of 11:41: what you would do at
first, what goes wrong, what engineers do. The sums are done on your own train.

**Play between teeth.** Thins every tooth so they do not jam, in the drawing, the
DXF and the STL.

**Interactive.** The drawing full screen, with the controls on top, for every tab
with a drawing. A phone opens in it. Add with
the +, take away with the red bin.

**Simple, Advanced and Expert have one job each.** Simple is the way from a
starting point to a file you can make, and nothing else: on the Gear train tab it
went down to nine controls. Export was hidden there and is now the end of it.
Advanced is what makes the design better. Expert says how each section connects
to the rest and opens up what the bench assumes. The buttons moved above the
tabs, below the logo.

**A stop button** beside the zoom, on every drawing that moves. The grid can be
turned on and off.

**Changed**

- The Planetary set and Differential presets left the gear train, because they
  have a tab of their own. Old projects that use them still open.
- A new train is turned with 1 N·m rather than 5, so a small one does not open
  overloaded.
- Leaving a number field without changing it no longer counts as setting it.
- Projects saved before 2.0.0 open with the same speeds and positions.

## 1.8.0

**The teaching is levelled like the controls now.** Leaving every "How this
works" panel on at every level meant a newcomer on Simple was handed the
solver's matrix. Simple gets the one idea the tool is about and its formula —
for the train, why a pair changes speed, and the trade between speed, torque
and power. Advanced adds the working. **Expert is where the app explains
itself**, so "How the whole train is solved", which sets out the simultaneous
equations, only appears there: it describes the software, not gears.

**Standards and jargon are out of Simple.** The single-gear tool no longer
mentions ISO 54, diametral pitch or preferred series to a newcomer — it just
uses ISO 54 series I, which was already the default, without naming it. The
"module is not a preferred size" notification is suppressed too, because at
Simple it is something the reader cannot act on.

**The licence changed again, to MIT with the Commons Clause** — and this one is
right. PolyForm Noncommercial forbade *commercial use*, which is far wider than
intended: it would have barred a workshop from designing parts it sells. MIT
grants everything, the Commons Clause removes exactly one right — selling the
software itself, or charging for a service whose value is substantially this
software. Using it for paid work is explicitly fine, and the licence modal now
says so in its own section.

## 1.7.0

**The footer documents**, matching Bench-Calculator: **Licence & terms**,
**Imprint & privacy** and **Quick start**, each a modal with three ways out —
the ×, Escape, or the backdrop. The text lives in a pure `js/legal.js` so it can
be tested, and one of those tests asserts that the licence the footer claims is
the licence in the LICENSE file. That is the pair most likely to drift.

**Quick start is also the first-run onboarding** — shown once automatically the
first time the app is opened, with a "don't show this again" box, and in the
footer forever after. Same content at two moments.

**The licence changed from MIT to PolyForm Noncommercial 1.0.0**, with a LICENSE
file added. Anyone may use, copy, modify and share the tool for any purpose that
is not commercial; selling it, or building it into something sold, needs a
separate licence. **The gears you design with it are unaffected** — the parts,
the drawings and the DXFs are yours, including commercially. The restriction is
on selling the tool.

**Sidebar sections lock.** The accordion already closed the others when you
opened one; now each section carries a padlock that exempts it, so you can pin
the gear list and cycle through the rest around it. The lock is drawn in
`currentColor` rather than an emoji, its click no longer folds the section it is
in, and it saves immediately rather than through the debounced save — it is
often the last thing you touch before closing the tab.

This replaces the native `<details name>` accordion, which always closes every
sibling and gives no way to exempt one.

Added `BACKLOG.md`, opening with rack gears and hiding individual teeth.

## 1.6.0

**Every notification closes now**, including the green "this train will run as
drawn". A message you cannot get rid of stops being information and becomes
furniture — you stop reading it, and then you stop reading the one underneath it
that mattered. The × sits at the right-hand end, as it does in 3DPrintCost.

**More than one folds into a group.** From two upwards they collapse into a
single "Notifications" line you can open or shut, so you get all of them or none
rather than a stack pushing the drawing off the screen. Worst level first, the
group's border takes the worst level inside it, and the summary counts what is
in there — "3 — 1 problem, 2 to check" — re-tallying as rows are closed. When the
last row goes, the group goes with it. It opens by default, because nothing
should hide an error on first sight, and stays shut once you shut it.

Dismissal is keyed on **what the message says**, not on the element or its
position, because these messages are recomputed from the model on every render —
a flag on the node dies with it. That gives the behaviour you would expect for
free: acknowledge a warning and it stays gone; change the design so it now says
something different and it speaks up again. Kept in memory rather than saved: a
dismissal is "I have read this", not a setting, and a problem that survives a
reload has earned the right to say so once more.

## 1.5.0

Matched to the 3DPrintCost Bench, which is the reference for this chrome.

- **The Simple / Advanced / Expert switch moved to a workspace bar** — one row
  above the drawing, tabs on the left and the three chips on the right, exactly
  where 3DPrintCost puts them. It governs every panel on the screen, so it
  belongs above them all; inside a sidebar section it read as a setting for that
  section. At phone widths the row wraps and the chips go full width.
- **Tabs are ordered as the story runs**: gear train → single gear → planetary
  set → ratio solver. Build something, then design a part for it, then the one
  arrangement that needs its own tool, then work backwards from a number. A rule
  (`segmented__sep`) fences "How to use" off from the working tabs, because it is
  about the app rather than part of the job.
- **The app opens on its own simplest example.** Gear train tab, Simple level,
  one pinion driving one wheel at a round 3:1 — and the "Simple train" chip reads
  as already selected, because the default *is* that preset rather than something
  resembling it. A preset chip stays pressed only while the bench still equals
  it; edit anything and none is pressed, which is the honest state.

  The first pass used a 12-tooth pinion, which undercuts at 20° and opened the
  app on a warning. 18 teeth gives the same 3:1 and nothing to explain away.
  There is now a test that the default bench raises no problems at all.

## 1.4.0

The house features from the `detronics-app` skill that this app did not have yet.

- **Chrome links.** The logo is now the home link to detronics.co.za, a round
  Buy Me a Coffee button sits left of the theme toggle, and a "Buy me a coffee"
  link joins the footer. The coffee icon is a line-drawn SVG in `currentColor`,
  not the emoji — an emoji carries its own colours and clashes with the palette
  in one theme or both. The theme control is now a round icon button too, with
  the state-bearing glyph the icon system asks for.
- **Simple / Advanced / Expert.** A switch at the top of the panel, defaulting
  to Simple and remembered between visits. It only ever *hides*: the arithmetic
  is identical at every level, and moving between them never changes a number.
  Simple is teeth, connections and a speed; Advanced adds positions, centre
  distances, view and export; Expert adds profile shift, module overrides and
  the pressure angle.
- **Sections are an accordion.** Opening one closes its siblings, so a single
  thing is in view at a time — the native `<details name>` behaviour, so the
  browser does the closing and no bookkeeping of ours can drift.
- **A "How to use" tab**, last after the working tabs: one search box over
  nine how-tos, eight questions and nine feature notes at once. It searches in
  the user's words rather than the app's — "laser", "backwards", "make it
  slower" all find the right page — via an alias map in `js/guide.js` that is
  the translator between the two vocabularies.

Also fixed: a tool passing `null` to `sidebar.append()` for a section that does
not apply put the literal word "null" in the panel, because native `append()`
stringifies it. Filtered once in the shell rather than at every call site.

## 1.3.0

**Coaxial labels no longer land on top of each other.** The sun, ring and
carrier of a planetary set share an axis, so all three labels were drawn at the
same point. They are now placed outside the rim — ring above, carrier below,
sun in the middle — and the scene reserves the room so nothing falls outside
the viewBox.

The same fault was in the ratio solver and in any compound train, because two
gears on one shaft are concentric too, so the fix is general: anything sharing
a centre gets its labels stacked, smallest gear nearest the middle. Checked
across every preset, at several instants, by comparing the labels' actual
screen rectangles.

**More of each gear's specification is visible.**

- The gear list shows the pitch diameter beside the tooth count, so resizing a
  gear shows its effect immediately.
- The Selected panel lists what the typed numbers produced — pitch, tip, root
  and base diameters, and the whole tooth depth.
- A new **Positions and sizes** panel gives every centre in one coordinate
  frame, with the driving gear at the origin: X, Y and the centre distance `a`
  to whatever each gear hangs off, in millimetres, x right and y up. Click a row
  to select that gear.

  Positions are derived from the tooth counts rather than stored, so the
  measured centre distance and the one m·(z₁ + z₂)/2 demands are the same
  number. A test now asserts that across every preset — if they ever differ,
  the drawing has come adrift from the arithmetic.

**The single gear tool gained a bore, and its diameter is settable.**

- **Pitch diameter is now an input.** Type a diameter and the module follows
  from the tooth count, which is how you hit a centre distance you have been
  given. Module still works the other way round; same object, two ways in.
- **Keyways and splines**, in a new `js/bore.js`. One keyway, two at 180°, or
  straight-sided splines — all the same construction with a different count, so
  they cannot drift apart. Key sizes default from DIN 6885 for the bore, splines
  from the DIN 5463 medium series, and every dimension is overridable.
- They are real geometry, not decoration: drawn inside the gear group so a
  keyway turns with the teeth, and exported to DXF as a polyline on the BORE
  layer.
- The failure that catches people out is reported — a keyway cut through into
  the tooth roots, and the thin wall before it: *"Only 0.42 mm of metal between
  the keyway and the tooth roots. Under about one module that is where the gear
  will crack."*

## 1.2.1

**The direction arrows pointed the wrong way.** The animation was right and two
separate labels were wrong: the curved arrow was drawn clockwise for a positive
speed, and the readout called it "clockwise", while the gear on screen turned
anticlockwise.

The cause was three parts of the app each working the direction out for
themselves. The drawing is a faithful rendering of maths coordinates — x right,
y up, angles anticlockwise — and the renderer flips y to reach the screen, so a
positive speed genuinely turns anticlockwise. The arrow and the word had each
assumed the opposite.

There is now one place that decides it, `turnsClockwise` in `js/format.js`, and
the arrow, the readout word and the renderer all read from it. `directionArrow`
also builds its head from the arc's actual travel direction instead of assuming
one, which is the fix `references/pitfalls.md` #6 describes.

The test that covers it walks the whole chain rather than any one link: solved
speed → phase at two instants → the SVG rotation those become → whether that
rotation is visually clockwise → the published convention → the word. Confirmed
to fail against the old convention, so it has teeth.

## 1.2.0

- **The top bar carries only Save project, Load project and the theme control**,
  shortening to Save and Load below 700px so nothing crowds the logo. Checked at
  375px and 320px: the actions clear the wordmark by 32px at the narrowest, and
  the header stays one row.
- **Share link and Print moved to the footer**, beside Reset. They are things you
  do when you have finished rather than while working, and the footer is present
  in all four tools — the ratio solver has no export panel to put them in.
- **A new bench is driven at 10 rpm** rather than 1500. A gear train is something
  you watch, and at motor speeds the animation is a blur and the output barely
  appears to move. It also keeps the arithmetic in your head: the default train
  now reads 10 in, −6 at the idler, 3.333 out. The value lives in one constant,
  `DEFAULT_RPM` in `js/train.js`.
- **Speed fields step by an amount that suits the number in them** — 1 rpm at 10,
  50 rpm at 1500, with shift for ten steps at once. A fixed step of 50 jumped
  straight past every value worth trying at the low end.

## 1.1.0

**The gear bodies were drawn as flowers.** Two faults in the profile generator,
both now covered by tests that would have caught them:

- The root fillet could land diametrically opposite the flank it was rounding.
  Extending the same straight run-out far enough crosses the axis and meets the
  root circle again on the far side of the blank — tangent to both, on the space
  side, and completely wrong. The profile therefore jumped across the middle of
  the gear once per tooth. The fillet is now required to stay within half a tooth
  pitch of its own flank.
- The tip arc was traversed twice, because the falling flank was made by
  mirroring a rising side that already included it.

  The old tests checked the right things — minimum radius, maximum radius,
  rotational symmetry, measured tooth thickness on the pitch circle — and every
  one of them passes on a gear that jumps across its own middle. The new test is
  the blunt one: **no step along the profile may be longer than half a circular
  pitch.**

  A fillet is now fitted only where there is a corner to round. Above about 42
  teeth, and on every ring gear, the involute reaches the root by itself and
  meets it at roughly 16° rather than square, so there is nothing to round off.

**The sidebar no longer throws away your place.** Every edit rebuilds it, which
was discarding the scroll position and the caret — so typing a speed four
sections down and pressing Enter snapped the panel back to the top with the
field off screen. It read as "I cannot change this". Scroll position, focused
field and caret position are now captured before the rebuild and restored after,
via a stable `data-field` name on every control.

**Sliders commit on release, not on every pixel.** Committing on `input`
re-rendered the sidebar and so replaced the very element being dragged: the drag
died immediately and the panel jumped. The number beside the slider still tracks
the thumb live.

**Input speed is editable in the summary**, under the drawing, instead of only
four panels down the sidebar.

**The gear list does the work now.** Every shaft has its own speed readout and
its own Drive and Hold buttons — a planetary set gets one row per member, since
which member you hold is the whole character of the set. Drive *moves* the input
rather than adding a second one; the drive panel still adds a genuine second
input for a differential. Each row also names what it hangs off.

**Gears can be re-hung from a different parent** from the Selected panel. Only
legal moves are offered: a gear cannot hang off itself or off anything hanging
off it.

**Sidebar sections collapse**, and remember whether they are open, per tool and
between visits.

## 1.0.0

First release. Four tools, 199 tests, no dependencies.

**Gear train designer**
- Build a train gear by gear: external mesh, internal (ring) mesh, same-shaft and toothed
  belt links, plus planetary sets as a node type.
- Positions are derived, not stored. Dragging a gear swings it around its parent at exactly
  `a = m·(z₁ + z₂)/2`, so the drawing can never show a mesh that could not exist.
- Axial planes: a same-shaft link steps to the next plane, so compound gears that overlap on
  a flat drawing are correctly *not* reported as colliding. Gears in the same plane that do
  overlap are.
- Speeds solved as simultaneous equations rather than propagated, so the tool reports one
  answer, the number of degrees of freedom still free, or a genuine contradiction.
- Live animation with correct tooth phasing, and a direction arrow and speed on every shaft.
- Five presets: simple pair, idler, compound train, planetary set, differential.

**Planetary set designer**
- Willis equation, all six drive configurations shown at once, torque split across the three
  members, planet spin and orbit.
- Assembly condition and planet-to-planet clearance checked, with the planet counts that
  would work named when the chosen one will not.

**Single gear**
- Full dimension table, real involute flanks, an exactly tangent root fillet, and warnings
  for undercut, pointed teeth, thin tips and non-standard modules.
- ISO 54 preferred-module snapping, with the deviation stated.

**Ratio solver**
- Single-pair, two-stage compound and planetary searches, ranked by error then by total
  teeth. Hunting pairs flagged. One click loads a result into the train designer.

**Export**
- SVG and PNG with every design token resolved, asserted to contain no unresolved `var(--)`.
- DXF R12 in millimetres: a single gear, or the whole train at its real centre distances,
  one layer per feature.
- Share link (URL fragment, never transmitted), local JSON project files, and a print sheet.

**Notes**
- `js/eseries.js` from the scaffold was removed: IEC 60063 resistor values have no analogue
  here. `js/modules.js` carries the gear equivalent — ISO 54 preferred modules and stocked
  diametral pitches — with the same snap-and-report-the-deviation behaviour.
- Gear dragging applies each pointer move directly rather than through
  `requestAnimationFrame`. An rAF-based throttle jams permanently the moment a frame does not
  arrive, which is exactly what happens in a background tab.
