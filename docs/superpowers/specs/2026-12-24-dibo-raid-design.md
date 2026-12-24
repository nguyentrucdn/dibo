# Dibo: Destroy the HQ

Status: built 2026-12-24, solo and with friends (everyone on the same team)

## Intent

The user asked for a fighting mode where you go out, defeat the enemies and finally destroy their headquarters. Today's modes
are about defending, crossing the city or lasting; none is about attacking.

## Goals

- You're the attacker: you choose which outpost to hit, when, and from where.
- You feel stronger with every outpost, and so does the enemy.
- A clear end: the headquarters blows up and you've won. A run takes about 6 to 10 minutes.

## Non-goals and anti-goals

- Other modes don't change, today's matches with friends included.
- No endless waves: enemies you clear from an outpost stay gone.
- Never stuck: every outpost and the headquarters can be reached and hit from a street, with every vehicle and at gun level 1.
- Flying past everything wins nothing: the targets have to be destroyed.

## Approaches

1. A new mode on Survival's vehicle ladder and items, with new targets on a fixed city map (chosen).
2. A Breakthrough variant with outposts on the way: cheaper, but still "drive from A to B".
3. Survival with a base to destroy at the end: the endless map has no far side to put it on.

## How a run goes

**Start.** On the scooter, at one side of the city, with six missiles and Survival's items, skills and gun. The headquarters is at the far side under a blue
dome that nothing gets through. Arrows point to every outpost, and the top of the screen says "Outposts 1/3".

**Outposts: 3, at least 200 m apart and 150 m from your start.** Each is a radar bunker beside a street with 60 health and a health bar.
- Guards: two machines and three monsters at the first you go for, then 3 and 4, then 4 and 5. They wake when you're within 60 m. It has a mortar
  gun of its own. A repair waits on a street a little way off.
- While you attack it, it calls one monster every 8 s, at most two at once (then three, then four). It doesn't repair itself: leave, heal and come back.
- **Reward:** the next vehicle (car, IFV, MBT), a repair and two items. After the first one, 🚁 flight discs start to appear as in Survival.

**The enemy answers.** Each fallen outpost raises the alert: tougher kinds join in, and patrols of two hunt you on the way, one every
30 s at first and every 20 s at the end, never more than six enemies from patrols at once. A giant guards the last outpost.

**The headquarters.** When the last outpost falls the dome goes down, with a banner and a full repair for you.
1. **Gun towers.** A walled base about 30 m wide with four towers of 40 health: two Autocannons, a Railgun and a Pylon, each firing
   about half as often as usual. The core can't be hurt yet.
2. **The core opens** (360 health): rows of shells with a gap and the sweeping beam, as the Fortress has, while Rammers come out of the gate.
3. **Last third:** the core burns and takes double damage, and both attacks come faster. Then it all blows up.

A change of phase clears its shots, gives 1.5 s of calm and leaves a repair, as with today's bosses, and the same armour applies.

**Losing.** Out of hearts you drop back a vehicle; on the scooter it's over, and you start again. No time limit.

## Winning, levels and coins

- Stars: 3 under 7 minutes, 2 under 10, 1 for winning. Coins: 15 an outpost, 60 for the headquarters, 2 a kill.
- Each win raises your raid level by one, kept in the save. Level 2 and up: 15% more health for outposts and headquarters each time (at
  most double), and new enemy kinds from the start. From level 3 there are four outposts, and the fourth gives the Gunship.
- You pick any city, or Anywhere if its streets are big enough; if not, it says so. Best time and level are in Records.

## With friends (added at the user's request)

2 to 4 players attack together, solo or co-op being the same mode with the same map, outposts and headquarters.

- **Joining:** Play with friends gets a third choice, "Destroy the HQ", next to co-op and versus. Same code, invite link and lobby. Built-in
  cities and Anywhere both work.
- **Each player has their own** vehicle, hearts, gun, missiles, bombs, skill and flight. A pickup goes to whoever drives over it.
- **Everyone gets the outpost's reward:** each player moves up a vehicle and is repaired, wherever they are, so splitting up is a real choice.
- **Knocked out** (out of hearts on the scooter): you're back after 8 s beside the nearest teammate, one vehicle below the
  team's best. The raid is lost only when everyone is out at the same time.
- **Enemies** go for whoever is nearest. No friendly fire.
- **Harder with more players:** 50% more health for outposts, towers and the core per extra player, one extra guard of each sort per
  outpost, and patrols come for each player in turn.
- **On screen:** teammates with their names, on the radar too, and an arrow to each. Results list kills and outposts, with an MVP.
- **How it works:** the host's device runs the raid and sends everyone the state 15 to 20 times a second, as today's matches do. If the host
  leaves, the raid ends. A guest who drops can come back.
- No pausing, slow motion or raid levels with friends at first: the level is the host's.

To make this possible the rules keep a list of players from the start, with one player in it when you're alone.

## Fairness

- All targets stand on the main street network and never move. Every spot is checked for a clear shot from a street.
- Every attack shows for at least 0.8 s, and can be escaped in a narrow street, as in the last review.
- Enemies of an outpost don't follow you farther than 120 m.

## Order of work

1. **Solo:** outposts, dome, alert, headquarters, win and lose, in all eight cities, with rules that already take a list of players.
2. **With friends:** lobby choice, sending the raid, several vehicles on screen, knock-outs, scaling, results.
3. **Levels**, Anywhere, Records and the finishing touches.

Each part goes live only after asking.

## Checks

- Fingerprint tests: deliveries and matches unchanged; Survival and Breakthrough play as before.
- Every city, 15 seeds each: targets placed, reachable and hittable.
- The automatic driver plays whole raids, to set the numbers; frame time within 10%; a look in the browser.
- With friends: two to four players in tests over the fake network, every message under the size limit with a full raid, and two
  browsers playing together. Players on the old version get today's "different version" message.
- A separate code review before the last part goes live.

## Numbers after the trial

The automatic driver (it can't dodge) wins 1 to 4 raids of 32 without being let off, and 23 of 32 when it is, in about 6 minutes. First tries were far
harder: the first outpost ended nearly every run, so guards now grow outpost by outpost, and the core went from 200 to 360 health because it fell
in 20 s.

With friends, over the fake network: teams of 2 win about half of the raids they finish, 3 or 4 most of them. A snapshot is 2 to 5 KB, 9 KB at
most, of the 16 KB a message can have.

## How playing with friends was built

- The host runs one raid (`game/raid/party.ts`): each player has their own arsenal, skill and moment of safety; the enemies, monsters and items are
  shared, and each enemy, shot and monster is stepped once, against whoever is nearest. The core's shells, beam and walls reach everyone.
- Every device draws an ordinary raid from it (`net/raidSnap.ts`), so the solo screen shows it unchanged. Today's matches keep their own code and messages.
- Someone who drops mid-raid tries to get back for about 15 s, and can also join again with the code.
- Winning with friends doesn't raise anyone's level: the raid is played at the host's.

## Left to the builder

Art, sounds, words, and small changes to the numbers after a trial.
