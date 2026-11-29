# weapon_swap: gunswap and autodefib

Feature flag `weapon_swap` (on by default). Code: `src/features/weapon_swap/`.
Capabilities: `weapon_swap.cycle` (`gunswap`, alias `swapfire`) and `weapon_swap.defib`
(`autodefib`, alias `autoheal`). Both work on your own character only, and in every match:
switching guns quickly is a common player trick, and each switch is a press of the slot key.

## How the game reloads (what both rely on)

`scripts/frame2.js:40521-40560`, every tick, for every gun:

- A gun that has fired is not `ready`, and its reload progress (`gunReload`) runs from 2 up to
  its `totalFrames`, by the tick time times its fire-rate multiplier (`gunRate`). At
  `totalFrames` it is ready again.
- **It runs for every carried gun, held or not.** So while one gun fires, the others reload.
- A weapon switch (`frame2.js:27558-27586`, the 1-9 keys) sets the character's draw delay
  (`charDrawDelay`) to 1. It goes down 0.4 a tick and the gun fires only at 0
  (`frame2.js:35510`, `:35909`), so a switch costs about 2.5 ticks.

`find-names` finds `gunReload`, `gunKind` (what a shot is: 7 is the defibrillator's area heal),
`gunBullet` (the bullet it fires: 41 is the healing pellet) and `charDrawDelay`.

**By what a gun is, not by its slot.** A gun's slot is a property of the gun (`gunSlot`), and a
map or a client can change it: a rifle can be in slot 6, a defibrillator in slot 2. Both
commands read each carried gun's slot every tick and press the key of the slot it is in now.
The heal guns are told by what they fire: the area defibrillator by its kind (7), the Medic
Pistol by its bullet (41).

## `gunswap`

| Command | Does |
|---|---|
| `gunswap` | whether it is on, the slots and the order |
| `gunswap plan` | your guns in swap order: slot, name, reload time, ready or how long until, power per shot, and the guns left out |
| `gunswap --on` | switch while you fire (your own mouse button) |
| `gunswap --on --fire` | also hold the fire button until it stops |
| `gunswap --on --start <slot>` | fire that slot first |
| `gunswap --off`, `--toggle` | stop, or switch it |

Every tick, while you fire: among the chosen guns, it switches to the first one in the order
that will be ready by the time a switch ends (the held gun only if it is ready now). When none
is, it takes the one that fires soonest, counting the switch. With a rifle and a slow gun, the
rifle fires until the slow gun is ready, the slow gun fires once, and it is back to the rifle.

- **Guns with checkpoints.** Some guns send their reload back when it passes a checkpoint frame
  while they are not held: that frame checks `curwea` and rewinds (`scripts/guns.js`; the sniper
  rifle has checkpoints at frames 15, 34 and 54, each back to 10). Between checkpoints they
  reload holstered like any gun. Verified in the game: held at frame 15, the sniper rifle went
  on holstered from 15 to 33, then went back to 10 at 34, where it was not held. Found with
  that check: `gun_sniper`, `gun_railgun` (light), `gun_rl`, `gun_rl0`, `gun_pixel_rl`,
  `lostmydollar_rpg`, `gun_real_shotgun`, `gun_glock`, `gun_m4a1`,
  `thetoppestkek_shotgun_nxs25` and `darkstar_1_cs_ragequit`; the heavy railgun has none.
  `gunswap` reads the checkpoints from the gun's own frames and holds such a gun only from
  about 2 ticks before each one until it is passed, then goes back to firing the others. A
  checkpoint that would come due before a switched-to gun could fire is held first.
  `gunswap plan` shows `hold in` for the next checkpoint and how many holds a reload takes.
- **One shot per swap.** After a switch, the game blocks firing for the draw delay. A gun
  `gunswap` switched to for a shot stays held until it has fired once (or about 280 ms have
  passed without a shot), so a gun that is ready during that delay does not take its turn.
- **Are the holds worth it?** During a hold nothing fires: about 2 ticks before the checkpoint
  plus the draw delay back, about 4.5 ticks (150 ms) a checkpoint. `gunswap` uses such a gun
  only when it passes every limit below; `gunswap plan` marks the ones it skips and why. A
  ready gun needs no hold and is never skipped.

  | Setting | Skips the gun when | Default |
  |---|---|---|
  | `gunswap_hand_worth` | its shot is worth less than this many times what your best other gun (power per reload) fires during its holds | 1, break-even; 0 never skips |
  | `gunswap_hand_max` | its holds add up to more than this a reload, in milliseconds | 0, no limit |
  | `gunswap_hand_share` | its holds are more than this share of its whole reload | 1, no limit |

  With the Alien Rifle (1.6 every 333 ms), the sniper rifle (5.0, 3 holds, about 450 ms) costs
  about 2.2 of rifle fire a shot and is used; the rocket launcher (2.5, 1 hold) too.
- **One gun per slot.** Picking up a gun in a slot you already fill replaces it (the sniper
  rifle and both railguns share slot 4), so `gunswap` only ever sees one gun per slot.
- **Order** (`gunswap_order`): `reload`, the default, puts the longest reload first; `damage`
  puts the most power per shot first (power times pellets).
- **Slots** (`gunswap_slots`): digits such as `2,9,3`. Empty, the default, is every gun you
  carry except the heal guns, in whichever slot they are, and items (slot below 1). A slot
  you list is used whatever gun is in it. Vehicle guns
  (`gunFixed`) are never used.
- **Binds:** `bind --hold mouse1 "gunswap --fire"` swaps and fires while the left button is
  held, and lets go with it. `bind --toggle shift+g "gunswap --on" "gunswap --off"` switches it.
- **A switch** is the slot's digit key sent through the game's own keyboard events, the same
  as pressing it.

## `autodefib`

| Command | Does |
|---|---|
| `autodefib` | whether it is on, when it heals, whether crawling counts, whether pellets are allowed, and the heal gun carried |
| `autodefib --on [--when critical\|low\|both] [--at <percent>]` | start; `--when` sets `autodefib_when`, `--at` sets `autodefib_at` |
| `autodefib --off`, `--toggle` | stop (it prints how many shots it fired, and how many for teammates), or switch it |

It stays on until `autodefib --off`. Leaving a level (a match ending, a map change) ends a heal
in progress and lets go of the fire button, not autodefib.

### When the defibrillator heals you

Verified in the game by calling its heal (`frame2.js:5222`) on your character, 300 maximum:

| Your state at 40 HP | After one heal |
|---|---|
| standing | 40: no heal |
| knocked down | 55 |
| hit by a Medic Pistol pellet | 55 |

- The area heal runs only on someone with no health left or knocked down (`frame2.js:5245`),
  adds 15 times the gun's power, and stops at half the maximum.
- In a multiplayer match, a hit that leaves you under 30 health knocks you down with your
  health still above 0 (`frame2.js:16943`; in a level played alone this happens only to
  others). That is the state it heals: down, health left, draining.
- You cannot switch weapons with no health left (`frame2.js:27552`), so for yourself it works
  only while you are knocked down with health left. Knocked down, your health drains 0.1 a
  tick (`frame2.js:36933-36944`).
- A heal stands you up, except with broken legs or arms (`frame2.js:5269-5293`): then you stay
  down and crawl. Broken arms cannot fire.
- The Medic Pistol's pellets (bullet model 41, `frame2.js:32793`) heal at any health, up to
  the full maximum, but whom they hit.

### Settings

- `autodefib_when`: `critical` heals while you are knocked down with health left; `low` below
  `autodefib_at` percent (40 by default), which with the area defibrillator counts only while
  you are down; `both`, the default, is either.
- `autodefib_broken`: on by default. Crawling with broken legs heals too; a heal does not mend
  them, so it fires every reload up to half your health. Off leaves crawling alone.
- `autodefib_once`: on by default. One shot each time you cross into `autodefib_when`
  (knocked down, or below `autodefib_at`), even where it cannot heal you (standing). It fires
  again only after you are back above the threshold. Crawling with `autodefib_broken` off and
  broken arms are left out here too.
- `autodefib_team`: on by default. One shot when a teammate in the defibrillator's reach is
  knocked down or dead (it revives them; not one without a head), once each time they go down.
  The reach is the game's own box around the gun (`frame2.js:35682-35687`: 60 to each side, 40
  above and 80 below its point), checked from the characters' positions a little inside it.
- `autodefib_pellet`: off by default. Lets it use the Medic Pistol (`lazyrain_heal_pistol`, or
  any gun that fires the healing pellet, in any slot) when you carry no area defibrillator, one
  shot each time. Grenade launchers and other guns in slot 6 are never used.

### Why it is not healing

`autodefib` (the status) ends with a `Now:` line: "it would heal", or what stops it, in the
order it is checked: no health left, arms broken, crawling with `autodefib_broken` off, no heal
gun, standing (area defibrillator), at half your maximum or more, not down or not low (by
`autodefib_when`), the defibrillator reloading. When you are knocked down and it does not heal
for any reason but the reload, it prints that reason once.

### Each tick

While it should heal and the heal gun is ready, it switches to it and holds fire. After a shot
it lets fire go and, with the area defibrillator, stays for the next shot while you still need
it. Then it switches back to the gun you last held (the game puts your gun away when you are
knocked down, so it remembers the one before). It gives up after about a second if the shot
never comes. It shares one controller with `gunswap`: a heal takes it over, and `gunswap` goes
on after.

## With the flag off

`PB2_FEATURES=-weapon_swap npm start`: `gunswap` and `autodefib` are unknown commands.
`-weapon_swap.cycle` or `-weapon_swap.defib` removes one of them.
