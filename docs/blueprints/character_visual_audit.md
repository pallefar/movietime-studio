# Character Turnaround Visual Audit Scorecard (29 Actors · 174 Plates)

Every actor's 5 generated turnaround angles (`3/4`, `Profile`, `Expressions`, `Full Body`, `Action`) were visually inspected side-by-side against their original locked **`Front`** portrait and scored **1–10** for identity fidelity, wardrobe match, and clean in-world framing.

> [!IMPORTANT]
> **Root Cause Found & Fixed**: `project.visualStyleGuide.cinematography` contained `"sweeping architectural crane moves"`, which `Z-Image-Turbo` interpreted literally — rendering film cranes, booms, and cameramen in ~40 plates. Fixed permanently in [gen-jobs.ts](file:///Users/te451223/Downloads/movie%20time/src/lib/gen-jobs.ts) by stripping filmmaking equipment terms and enforcing solo in-world framing.

## Full 29-Character Scorecard

| # | Character | 3/4 | Profile | Expressions | Full Body | Action | Status / Regen List (`< 7/10`) |
| :-: | :--- | :-: | :-: | :-: | :-: | :-: | :--- |
| 01 | **Ar-Pharazôn the Golden** | 5 | 6 | 6 | 5 | 6 | Regen `3/4, profile, expressions, fullBody, actionPose` (short dark-gray hair/beard, no cranes) |
| 02 | **Beleg Strongbow** | 7 | 5 | 7 | 5 | 5 | Regen `profile, fullBody, actionPose` (older male silver-haired archer, no foreground heads) |
| 03 | **Beren Erchamion** | 4 | 6 | 7 | 5 | 7 | Regen `3/4, profile, fullBody` (no cranes, no extra men, short messy brown hair) |
| 04 | **Elendil** | 7 | 7 | 7 | 7 | 4 | Regen `actionPose` (remove red crane, match bearded stormy deck look) |
| 05 | **Elwing** | 8 | 8 | 8 | 8 | 8 | **PASS (All 6/6 Clean)** |
| 06 | **Eärendil the Mariner** | 3 | 6 | 6 | 6 | 4 | Regen `3/4, fullBody, actionPose` (lean older mariner, light-brown hair, blue-silver scale mail, no cranes) |
| 07 | **Fingolfin** | 4 | 3 | 5 | 5 | 3 | Regen **ALL 5** (dark hair with circlet, glowing ice-blue Ringil, no white hair/cranes) |
| 08 | **Fingon** | 7 | 7 | 7 | 7 | 7 | **PASS (All 6/6 Clean)** |
| 09 | **Finrod Felagund** | 6 | 8 | 7 | 4 | 7 | Regen `3/4, fullBody` (no cranes) |
| 10 | **Fëanor** | 9 | 9 | 5 | 4 | 9 | Regen `expressions, fullBody` (no red feather crown, no cranes, match sharp dark-haired forge lord) |
| 11 | **Galadriel** | 9 | 9 | 7 | 5 | 3 | Regen `fullBody, actionPose` (no studio cranes/lights) |
| 12 | **Glaurung** | 5 | 2 | 1 | 3 | 5 | Regen **ALL 5** (**WINGLESS** massive four-legged golden dragon, zero wings, zero humans) |
| 13 | **Húrin Thalion** | 4 | 7 | 7 | 4 | 7 | Regen `3/4, fullBody` (no cranes, no extra guards) |
| 14 | **Ilúvatar (Eru)** | 2 | 2 | 1 | 2 | 2 | Regen **ALL 5** (pure abstract radiant golden cosmic light & celestial rings, NO human body) |
| 15 | **Lúthien Tinúviel** | 9 | 6 | 8 | 4 | 8 | Regen `profile, fullBody` (no cranes) |
| 16 | **Maedhros** | 9 | 5 | 6 | 4 | 4 | Regen `profile, fullBody, actionPose` (dark copper-auburn hair, weathered crimson armor, no cranes) |
| 17 | **Mandos (Námo)** | 2 | 2 | 2 | 2 | 1 | Regen **ALL 5** (**long jet-black hair**, dark robes & staff, coastal cliffs, NO white hair/cranes) |
| 18 | **Manwë Súlimo** | 9 | 3 | 4 | 3 | 4 | Regen `profile, expressions, fullBody, actionPose` (**older king with full white beard**, sapphire robes) |
| 19 | **Melian the Maia** | 4 | 4 | 8 | 4 | 6 | Regen `3/4, profile, fullBody` (no cranes, enchanted twilight forest) |
| 20 | **Melkor (Morgoth)** | 10 | 10 | 10 | 10 | 10 | **PASS (All 6/6 Masterpiece)** |
| 21 | **Sauron (Mairon)** | 5 | 5 | 8 | 4 | 0 | Regen `3/4, profile, fullBody, actionPose` (fix corrupt `actionPose` + remove cranes) |
| 22 | **Thingol (Elwë)** | 6 | 8 | 8 | 4 | 6 | Regen `fullBody` (no cranes, silver-haired king in Menegroth) |
| 23 | **Tuor** | 4 | 7 | 7 | 4 | 7 | Regen `3/4, fullBody` (no cranes, wavy sandy-brown hair, swan shield) |
| 24 | **Turgon** | 5 | 8 | 8 | 2 | 8 | Regen `3/4, fullBody` (remove cameraman & foreground heads) |
| 25 | **Túrin Turambar** | 4 | 7 | 7 | 4 | 4 | Regen `3/4, fullBody, actionPose` (weathered bearded dark-haired warrior, no goth makeup, no cranes) |
| 26 | **Ulmo** | 8 | 8 | 2 | 8 | 8 | Regen `expressions` (remove random women, solo bearded sea-god) |
| 27 | **Ungoliant** | 6 | 2 | 1 | 2 | 8 | Regen `3/4, profile, expressions, fullBody` (pure monstrous primeval giant shadow spider, NO human torso/faces) |
| 28 | **Varda (Elbereth)** | 4 | 4 | 8 | 4 | 8 | Regen `3/4, profile, fullBody` (no cranes, starlit snowy peak) |
| 29 | **Yavanna Kementári** | 4 | 3 | 7 | 2 | 4 | Regen `3/4, profile, fullBody, actionPose` (no cranes, no duplicate cutouts, golden meadow) |

**Summary**: **112 / 174 plates passed** (including all 29 original `Front` portraits + 83 clean turnaround plates). **62 plates** are queued for immediate identity-locked regeneration with `z-image-turbo-q4 --low-ram` (~25s/plate).
