// Moves these assignments call wrong. Format: see WRONG in ../check.js
module.exports = [
  ['foaming', 'more amine without more steam', { add: [[230, 'sp FIC-407 55'], [1300, 'sp FIC-407 40']] }],
  ['oil-slug', 'skimmer only at the high oil alarm', { add: [[1150, 'start P-602']] }],
  ['charge-pump', 'pump A stopped before B runs', { add: [[60, 'stop P-201A'], [90, 'start P-201B']] }],
  ['charge-pump', 'only a lower coil temperature', { add: [[60, 'sp TIC-201 320']] }],
  ['pl-reflux', 'heat back before the reflux', { swap: ['P-203', 'TIC-204', 'TIC-201'], add: [[68, 'sp TIC-201 335; man TIC-204'], [130, 'sp TIC-201 320'], [985, 'sp TIC-201 355'], [1250, 'reset P-203; op TIC-204 30; start P-203'], [1300, 'sp TIC-204 135']] }, 74],
  ['leaf-filter', 'far less clay at full feed', { add: [[330, 'sp FIC-707 30'], [3340, 'sp FIC-707 80']] }],
];
