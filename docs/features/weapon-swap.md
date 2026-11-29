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

`find-names` finds `gunReload`, `gunKind` (what a shot is: 7 is the defibrillator's area heal)
and `charDrawDelay`.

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

- **Order** (`gunswap_order`): `reload`, the default, puts the longest reload first; `damage`
  puts the most power per shot first (power times pellets).
- **Slots** (`gunswap_slots`): digits such as `2,9,3`. Empty, the default, is every gun you
  carry except slot 6, the defibrillator slot, and items (slot below 1). Vehicle guns
  (`gunFixed`) are never used.
- **Binds:** `bind --hold mouse1 "gunswap --fire"` swaps and fires while the left button is
  held, and lets go with it. `bind --toggle shift+g "gunswap --on" "gunswap --off"` switches it.
- **A switch** is the slot's digit key sent through the game's own keyboard events, the same
  as pressing it.

## `autodefib`

| Command | Does |
|---|---|
| `autodefib` | whether it is on, the threshold, whether pellets are allowed, and the heal gun carried |
| `autodefib --on [--at <percent>]` | start; `--at` sets `autodefib_at` |
| `autodefib --off`, `--toggle` | stop (it prints how many heals it made), or switch it |

Every tick, while on: when your health is below `autodefib_at` percent of your maximum (40 by
default) and the heal gun is ready, it switches to it, holds fire until the gun has fired,
then lets fire go back to how it was and switches back to the gun you had. It waits for the
reload before the next heal, and gives up after about a second if the shot never comes.

- **Which gun:** the area defibrillator (`gun_defibrillator`, shot kind 7), which heals around
  you. The Medic Pistol (`lazyrain_heal_pistol`, slot 6) shoots pellets that heal whom they hit,
  so it is used only with `autodefib_pellet on` and no area defibrillator carried. Grenade
  launchers in slot 6 are never used.
- **With `gunswap`:** both share one controller of the held gun. A heal takes it over; `gunswap`
  waits and goes on after.

## With the flag off

`PB2_FEATURES=-weapon_swap npm start`: `gunswap` and `autodefib` are unknown commands.
`-weapon_swap.cycle` or `-weapon_swap.defib` removes one of them.
