# Amazing Race hub

A phone-first hub for browsing all 37 seasons of The Amazing Race: a sortable season table, team bios for seasons not yet watched, and results plus a globe replay for seasons already seen.

## How it is built

- React, [Radix Themes](https://www.radix-ui.com/themes) (default theme, indigo accent) and [Motion](https://motion.dev), bundled with Vite.
- `src/data/seasons.json` holds the season table. `src/data/teams.json` holds team details (Seasons 5 and 17 in this pilot).
- `src/data/replay.json` holds the leg-by-leg route and standings behind the race replay (Seasons 5 and 17 in this pilot). The replay screen lives in `src/replay` and loads on demand, because it brings three.js with it.
- `public/img` holds the cropped portraits (`p`), team thumbnails (`t`) and winner headshots (`h`).
- `data/seen.json` is the shared list of seasons already seen, plus the number of episodes seen of any season under way (`"progress": { "23": 5 }`). The site reads it live from GitHub, and a device holding an access token can save to it from the season table and from a season's page.

## Run it

```
npm install
npm run dev
```

`npm run build` writes the site to `dist`. Pushing to `main` deploys it to GitHub Pages.

## Content pipeline

The scripts in `tools` pull season and team details from the Amazing Race Wiki, find the faces in each team portrait, and cut consistent crops:

```
pip install opencv-python-headless pillow numpy dlib-bin
python tools/pull_all.py     # season metadata and team lists
python tools/process.py      # portraits, thumbnails, headshots
python tools/legs.py         # leg-by-leg placements from each season's leaderboard
python tools/build_replay.py # routes and leg-by-leg standings for the replay
python tools/build_data.py   # the JSON the app reads
python tools/build_land.py   # the land mask the replay globe draws its dots from
```

## Credits

Season rankings and ratings come from a post on r/TheAmazingRace. Team details and photos come from the Amazing Race Wiki; the cast photos are CBS promotional images. The globe's land shapes come from Natural Earth by way of world-atlas.
