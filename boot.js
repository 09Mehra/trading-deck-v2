/* ==========================================================================
   Trading Command Deck - boot / wiring
   ========================================================================== */

function bindShell() {
  $('tabs').addEventListener('click', e => {
    const b = e.target.closest('[data-tab]');
    if (!b) return;
    state.tab = b.dataset.tab;
    renderTabs();
  });
  $('list').addEventListener('click', e => {
    const row = e.target.closest('.row[data-sym]');
    if (row) pick(row.dataset.sym);
  });
  $('studies').addEventListener('click', e => {
    const b = e.target.closest('[data-study]');
    if (!b) return;
    const id = b.dataset.study;
    studies = studies.includes(id) ? studies.filter(x => x !== id) : [...studies, id];
    if (!studies.length) studies = ['ema'];
    store.set('td2_studies', studies);
    renderStudyChips();
    renderChart();
  });
  if ($('gcRetry')) $('gcRetry').addEventListener('click', () => { if (typeof mgcRetry === 'function') mgcRetry(); });
  $('tf').addEventListener('change', e => setTf(e.target.value));
  $('mtf').addEventListener('click', e => {
    const b = e.target.closest('[data-mtf]');
    if (b) setTf(b.dataset.mtf);
  });
  $('sess').addEventListener('click', e => {
    const b = e.target.closest('[data-tv]');
    if (!b) return;
    chart(b.dataset.tv);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  });
}

function init() {
  buildTicker();
  bindShell();
  if (typeof bindOrderFlow === 'function') bindOrderFlow();
  if ($('tf')) $('tf').value = state.tf;   /* saved timeframe dropdown me dikhe */
  renderTabs();
  renderStudyChips();
  renderChart();
  bindBacktest();
  bindLab();
  if (typeof bindTradePlan === 'function') bindTradePlan();
  resetLab();
  bindDesk();
  if (typeof bindPlaybook === 'function') bindPlaybook();
  bindMarket();
  bindScanner();
  bindPortfolio();
  bindChat();
  if (typeof bindGuide === 'function') bindGuide();
  else if ($('guideBtn')) $('guideBtn').addEventListener('click', () => toast('Feature Assistant load nahi hua \u2014 server restart karein (run.bat dobara chalayein).', 'warn', 6000));
  if (typeof bindBrain === 'function') bindBrain();
  if (typeof loadBrain === 'function') loadBrain();
  loadAIStatus();
  tickClock();
  renderSessions();
  signal();
  mtfLoad(true);
  poll();
  loadNews();

  setInterval(poll, 3000);
  setInterval(() => {
    if (document.hidden) return;
    signal();
    mtfLoad();
    if (typeof ofAutoRefresh === 'function') ofAutoRefresh();
  }, 45000);
  setInterval(tickClock, 1000);
  setInterval(renderSessions, 15000);
  setInterval(() => {
    if (!document.hidden && typeof loadBrain === 'function') loadBrain();
  }, 60000);

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) return;
    poll();
    if (typeof pollFunding === 'function') pollFunding();
    if (typeof pollDepth === 'function') pollDepth();
    if (typeof syncAlertPricePlaceholder === 'function') syncAlertPricePlaceholder();
    if (typeof ofAutoRefresh === 'function') ofAutoRefresh();
  });
  window.addEventListener('online', () => toast('Internet wapas aa gaya', 'ok'));
  window.addEventListener('offline', () => toast('Internet connection gaya \u2014 prices ruk jayengi', 'err', 6000));
}

init();
