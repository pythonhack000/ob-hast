
// Places that lost water on the same branch most likely share one cause upstream: a valve, a burst,
// a pump. The branch that holds the most of them wins (the smaller one on a tie), as long as at
// least half of what it feeds is affected; then the rest is grouped the same way.
const BRANCH_SHARE = 0.5;
function groupByBranch(items, zonesOf) {
  let left = items;
  const groups = [];
  for (;;) {
    let best = null;
    for (const feeds of BRANCHES) {
      const hit = left.filter(i => zonesOf(i).every(z => feeds.includes(z)));
      const zones = [...new Set(hit.flatMap(zonesOf))];
      if (hit.length >= 2 && zones.length >= feeds.length * BRANCH_SHARE && hit.length > (best?.items.length ?? 0)) best = { feeds, zones, items: hit };
    }
    if (!best) return { groups, single: left };
    groups.push(best);
    left = left.filter(i => !best.items.includes(i));
  }
}
