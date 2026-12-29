// Moves these assignments call wrong. Format: see WRONG in ../check.js
module.exports = [['dryer-stuck', 'feed back up without switching the beds', { swap: ['D-209'] }]],
  chem: [
  ['ch-asu', 'oxygen controller left wound up', { swap: ['FIC-102'] }, 74],
  ['ch-flood', 'less steam at the same product draw', { swap: ['FIC-412'] }],
  ['ch-co2', 'higher drum pressure instead of less oxygen', { add: [[420, 'sp PIC-205 33']] }],
  ['ch-eo-tank', 'lower nitrogen pressure on a warm tank', { swap: ['PIC-726', 'TIC-722'], add: [[150, 'sp PIC-726 1.8']] }],
];
