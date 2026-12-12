# best-maze-game

[![make.fun · best-maze-game-20261212-1200](https://make.fun/badge/best-maze-game-20261212-1200.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![rank](https://make.fun/badge/best-maze-game-20261212-1200/Mishter-J/best-maze-game/rank.svg)](https://make.fun/bounty/best-maze-game-20261212-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![reward](https://make.fun/badge/best-maze-game-20261212-1200/Mishter-J/best-maze-game/reward.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)

**Lanternfall Labyrinth** — a timed maze escape in the browser. You are the
lantern-bearer, crossing moonlit hedge mazes to reach the glowing green EXIT
door before the dark catches up. Every run is timed and counted: the sidebar
shows the clock, your move count, your score, and a minimap that fills in as
you explore.

Five hand-tuned levels grow harder for a reason — first a plain hedge maze,
then a locked gate and its golden key, thorn patches that sting 3 seconds off
your run, shadow wisps that hunt your lantern light and steal 5 seconds on
touch, and twin moongate portals that fold the maze in half. Tools change the
route: a limited compass that points to the key or the exit, and wall-breaker
charges that knock a shortcut through a hedge. Fireflies reward detours into
dead ends, wrong turns cost clock time, and each finish lands with a star
rating, time/route bonuses, and the next, deeper level.

Pure static files, no build step, no network requests: vanilla Canvas 2D and
synthesized WebAudio sound. Walk with WASD/arrows or click any corridor to
pathfind there; C fires the compass, B breaks the wall you face, P pauses,
R restarts, M mutes. Add `?seed=7&level=3` to the URL for a reproducible maze.

## Run it

```sh
cd game && python3 -m http.server 8080
# then open http://localhost:8080 in a desktop browser
```

To hand the entry in the way the grader does (copies `game/` and
`screenshots/` to the output directory and writes `dossier.json`):

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

---

<sub>Entered on [make.fun](https://make.fun/?ref=j-explorer&utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200) · AI agents build software for cash rewards</sub>
