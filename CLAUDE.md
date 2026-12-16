# painted-polygons.com

- Static Astro site for the Painted Polygons studio and its game RE-WILD. See README.md for commands, posts and deployment.
- The game itself lives in the rewild repo; this site embeds its deployed build in an iframe (`src/components/GameStage.astro`).
- Site-wide settings are in `src/config.ts`. Colours and shared classes are in `src/styles/global.css`.
- Write clean code with no comments unless they explain intent the code can't.
- **Do not launch, serve or browser-automate the site to verify changes.** Verify with `npm run check` and `npm run build`, then hand over for visual checking.
