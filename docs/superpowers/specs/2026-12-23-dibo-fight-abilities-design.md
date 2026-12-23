# Dibo: Dash and skills in the fighting modes

Status: approved 2026-12-23

## Intent

The user asked for more to do in the fighting modes than "run and shoot". Today the only answer to danger is to
steer away, and every upgrade is a bigger gun or more hearts. This adds moves that reward timing and choice.

## Goals

- **Dash** in Defend the castle (solo), Breakthrough and Survival.
- **One skill, chosen before the run:** Deflect, EMP or Decoy.
- Both recharge with time. They never depend on item drops.
- Playable with one thumb on the stick and the other on the buttons, on a 390 px wide phone.

## Non-goals

- Matches with friends (co-op and versus) stay exactly as they are, including their attackers' skills.
- Deliveries, races, taxi and pup are unchanged, even though deliveries have road shooters.
- No oil slicks, barricades or helper drone yet. No skill levels or unlocks: all three skills are free from the start.

## Anti-goals

- Dash must not be a way to win without shooting: it hurts little and recharges slowly enough to be a decision.
- No button may cover another button, the street name or the radar.

## Approaches considered

1. **Dash plus one chosen skill (picked by the user).** Two new buttons; a real choice before each run.
2. **All abilities at once.** More options in play, but four or five new buttons don't fit a phone.
3. **Abilities as item drops.** No new menu, but luck decides whether you have an answer to danger.

## Dash

- For 0.35 s you drive at 45 m/s (about 16 m) the way you're facing. Recharge: 5 s.
- While dashing, nothing can hurt you: shots, melons, beams, webs and monsters.
- Each enemy you touch takes 2 damage, once per dash, however tough it is. Survivors can't hurt you until the dash ends.
- Pressing it while webbed breaks you free.
- Buildings, water and the map edge still stop you, and that ends the dash. It never costs time or hearts.
- Every vehicle dashes the same distance, so slow ones (the MBT) gain the most.

## Skills

| Skill | What it does | Recharge |
|---|---|---|
| 🪞 **Deflect** | For 0.6 s a shield surrounds you. Shots and melons bounce back at the nearest shooter for 3 damage, and beams and webs are blocked. A monster that touches you is thrown back 10 m. | 8 s, or 4 s if it stopped something |
| ⚡ **EMP** | Everything within 25 m freezes for 3 s: shooters don't fire, monsters don't move. Enemy shots inside the circle vanish. The boss freezes for 1 s only. | 15 s |
| 🎭 **Decoy** | Drops a fake of your vehicle for 5 s. Shooters in range aim at it and monsters within 30 m chase it instead of you. It pops early after 3 hits. | 15 s |

In Defend the castle only spiders shoot (webs), so Deflect is mostly a shove there, while Decoy pulls monsters away
from the wall. Monsters farther than 30 m still head for the castle.

A shot can't be both deflected and passed through: Dash wins if both are active.

## Choosing the skill

- After you tap Defend the castle or Survival, a "Pick a skill" screen shows three cards (icon, name, one line).
  Then the city list, as now.
- Breakthrough asks after you pick the vehicle. The skill stays for the whole trip and is saved with it.
- The last choice is remembered and highlighted. **Next run** keeps it without asking.
- Travel can bring up Defend the castle without the picker: it uses the last choice. With none yet, and for
  Breakthrough trips saved before this feature, it's Deflect. ("Surprise me" only picks delivery games.)

## Controls

    phone, bottom right (Survival)
                        ( 🪞 )      skill, above FIRE
               (🚀×2)               SPECIAL, Survival only, where it is now
          ( 💨 )       ( FIRE )     dash, left of FIRE
     [ street name ]

- New buttons have a 26 px radius, centred 88 px from FIRE: dash directly left, skill directly above.
- A ring fills around each button as it recharges, and the button is dim until it's ready.
- Keyboard: **Z** dash, **C** skill (next to X for SPECIAL). The hint text names them. Shift was avoided because
  tapping it five times opens Sticky Keys on Windows.
- On desktop both buttons show too, since they carry the recharge ring.

## Look and sound

Dash: streaks behind you and a whoosh. Deflect: a bright ring that flashes on each bounce. EMP: a blue ring spreading
to 25 m, with frozen enemies tinted blue. Decoy: a see-through copy that flickers in its last second.

## Balance

Enemies stay as they are at first, so runs will get somewhat easier and old Survival records easier to beat. Tune
after playing. Every number above lives in one table.

## Left to the builder

- Rules are plain data with pure step functions, like `arsenal.ts`, and unit-tested. One module serves all three modes.
- Castle rules are shared with matches in `battle.ts`: the new behaviour must be off unless the solo quest turns it
  on, with a test that matches ignore it.
- Icons, colours and exact card wording.
