// Things that happen to a town. Each is answered with a different action, and each passes by itself.
export const TOWN_EVENTS = {
  drought: { good: false, need: 12, time: 80, act: 'tap', title: 'Dry spell', text: n => `The ${n.farm} is parched. Tap ${n.name} to carry water.`, effect: 'Growing is 65% slower there' },
  breakdown: { good: false, need: 3, time: 90, act: 'make', title: 'Broken oven', text: n => `The ${n.kitchen} is limping. Buy 3 Make upgrades there to refit it.`, effect: 'Making is 65% slower there' },
  stall: { good: false, need: 2, time: 100, act: 'skill', title: 'Rival stall', text: () => 'A pushy stall has opened across the road. Use 2 crew skills to win the crowd back.', effect: 'Town income −25%' },
  parade: { good: true, need: 25, time: 45, act: 'tap', title: 'Street parade', text: () => 'Hungry marchers! Serve 25 plates by hand, from any line.', effect: 'Reward: ×3 income for 40 s' },
  market: { good: true, need: 12, time: 60, act: 'buy', title: 'Builders’ fair', text: () => 'Builders are in town. Buy 12 step upgrades before they leave.', effect: 'Reward: 4 spoons' },
};
