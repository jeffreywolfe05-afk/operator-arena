/* Cape Harrow Nuclear: scored assignments. The board side (decisions, model runs) is in calls.js. */
window.CONTENT = (() => {
  const g = id => PL.get(id);
  const SCN = [
    { id: 'nu-tour', unit: 'rx', level: 1, guided: true, limit: 30 * 60, title: 'Your first shift: from 90 to 100 %',
      brief: 'The reactor runs at 90 % and the grid wants full power.', opts: { settle: 400 },
      steps: [{ t: 'Open the Reactor screen. NI-101 is the reactor power.', d: () => PL.S.t > 5 }],
      obj: [{ k: 'reach', t: 'Reactor at 100 %', f: () => g('NI-101') > 99, why: 'Full power is what the grid pays for.' }] },
  ];
  return { SCN, LIB: (window.CONTENT && window.CONTENT.LIB || []).map(l => Object.assign({}, l, { at: [] })) };
})();
