# Iron Meridian: Stage 1

Browser fighter-jet combat game. Three.js r170 loads from jsDelivr; all models, textures and sounds are generated in code.
Run: `npx serve .` in this folder, then open the printed address. Or upload the folder to GitHub Pages.

| File | Job |
|---|---|
| `src/config.js` | world layout, aircraft, weapon, difficulty and quality constants |
| `src/main.js` | boot, 60 Hz simulation step, mission flow, targeting, cameras, menus, saves |
| `src/missions.js` | campaign data; add a mission by adding an entry |
| `src/flight.js` | flight model, ground roll, terrain avoidance, takeoff and landing autopilot |
| `src/combat.js` | planes, pilot AI, ground units, missiles, flares, cannon |
| `src/world.js` | heightfield, quadtree terrain, airbases, city, bridge, forests, clouds |
| `src/jet.js` | procedural aircraft, vehicles and missile models |
| `src/fx.js`, `src/stage.js`, `src/hud.js`, `src/audio.js`, `src/input.js` | effects, rendering, HUD, sound, controls |

Done in Stage 1: one flyable jet, two enemy types, air combat, ground targets, 4 missions, free flight, saves.
Next: Stage 2 drivable vehicles, infantry, bunker interiors.
