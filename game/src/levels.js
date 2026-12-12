// levels.js — the campaign ladder. Each level is bigger and adds exactly
// one new pressure, so the difficulty always has a reason the player can
// name: a locked door, thorns, a hunting wisp, portals, then all of it.

const CAMPAIGN = [
  {
    name: "First Hedges",
    cols: 15, rows: 11, braid: 0.35,
    needsKey: false, fireflies: 5, thorns: 0, wisps: 0, portals: false,
    compassCharges: 3, breakerCharges: 0, parSeconds: 45,
    intro: "Find the glowing EXIT door. Gather fireflies on the way — each one is worth 100.",
  },
  {
    name: "The Locked Gate",
    cols: 19, rows: 13, braid: 0.3,
    needsKey: true, fireflies: 6, thorns: 4, wisps: 0, portals: false,
    compassCharges: 3, breakerCharges: 1, parSeconds: 75,
    intro: "The EXIT is locked. Fetch the golden key first — and mind the thorn patches: each sting adds 3 seconds.",
  },
  {
    name: "Wisp Hollow",
    cols: 23, rows: 15, braid: 0.28,
    needsKey: true, fireflies: 7, thorns: 6, wisps: 1, portals: false,
    compassCharges: 4, breakerCharges: 1, parSeconds: 105,
    intro: "A shadow wisp hunts your lantern light. If it touches you, it steals 5 seconds.",
  },
  {
    name: "Twin Moongates",
    cols: 27, rows: 17, braid: 0.26,
    needsKey: true, fireflies: 8, thorns: 8, wisps: 2, portals: true,
    compassCharges: 4, breakerCharges: 2, parSeconds: 140,
    intro: "Two moongates fold the maze in half — step through one, arrive at the other. Two wisps now.",
  },
  {
    name: "The Deep Labyrinth",
    cols: 31, rows: 19, braid: 0.24,
    needsKey: true, fireflies: 10, thorns: 10, wisps: 3, portals: true,
    compassCharges: 5, breakerCharges: 2, parSeconds: 180,
    intro: "Everything at once: the biggest maze, three wisps, thorns in the dark. Good luck, lantern-bearer.",
  },
];

export function levelSpec(levelNumber) {
  if (levelNumber <= CAMPAIGN.length) {
    return { number: levelNumber, ...CAMPAIGN[levelNumber - 1] };
  }
  // Past the campaign the labyrinth keeps growing, a little each time.
  const extra = levelNumber - CAMPAIGN.length;
  const base = CAMPAIGN[CAMPAIGN.length - 1];
  return {
    ...base,
    number: levelNumber,
    name: "The Deep Labyrinth " + (extra + 1),
    cols: Math.min(41, base.cols + extra * 2),
    rows: Math.min(25, base.rows + extra),
    fireflies: base.fireflies + extra,
    thorns: base.thorns + extra * 2,
    wisps: Math.min(5, base.wisps + Math.floor(extra / 2)),
    parSeconds: base.parSeconds + extra * 30,
    intro: "Deeper still. The hedges remember your name now.",
  };
}

export function campaignLength() {
  return CAMPAIGN.length;
}
