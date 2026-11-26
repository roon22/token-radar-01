// Token Radar dashboard: renders window.RADAR (written by main.ts into ../data.js).
// No fetch, no network, no framework. The initial view comes from the URL, so a link can
// open the board, one protocol's detail view, or a filtered board directly:
//   index.html                        the board
//   index.html?view=detail&slug=axis  one protocol
//   index.html?view=board&category=Lending&chain=Ethereum   a filtered board
//   index.html?view=live              the live-token comparables
//   index.html?view=model             the model and its category multiples

(function () {
  'use strict';

  var R = window.RADAR;
  if (!R || !Array.isArray(R.rows)) {
    document.getElementById('meta').textContent = 'No radar data found: run main.ts first so it writes data.js.';
    return;
  }

  var params = new URLSearchParams(window.location.search);
  var bySlug = {};
  R.rows.forEach(function (r) { bySlug[r.slug] = r; });

  // ------------------------------------------------------------ formatting

  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  function money(n) {
    if (n == null || !isFinite(n)) return '—';
    if (n >= 1e9) return '$' + (n / 1e9).toFixed(2) + 'B';
    if (n >= 1e6) return '$' + (n / 1e6).toFixed(1) + 'M';
    if (n >= 1e3) return '$' + (n / 1e3).toFixed(1) + 'K';
    return '$' + Math.round(n);
  }

  function moneyFull(n) {
    if (n == null || !isFinite(n)) return '—';
    return '$' + Math.round(n).toLocaleString('en-US');
  }

  function pct(n) {
    if (n == null || !isFinite(n)) return '—';
    var v = (Math.round(n * 100) / 100).toFixed(2).replace(/\.00$/, '');
    var cls = n > 0 ? 'pos' : n < 0 ? 'neg' : '';
    return '<span class="' + cls + '">' + (n > 0 ? '+' : '') + v + '%</span>';
  }

  function ageText(days) {
    if (days == null) return 'unknown';
    if (days < 30) return days + ' days';
    if (days < 365) return Math.round(days / 30) + ' months';
    return (days / 365).toFixed(1) + ' years';
  }

  function chainsText(chains) {
    return chains.length ? chains.slice(0, 3).join(', ') + (chains.length > 3 ? ' +' + (chains.length - 3) : '') : '—';
  }

  // ------------------------------------------------------------ header + stats

  document.getElementById('meta').textContent =
    'Snapshot ' + R.as_of + ' · ' + R.source + ' · floor ' + moneyFull(R.floor_usd) + ' TVL · model ' + R.model_version;

  document.getElementById('foot-source').textContent = 'Source: ' + R.source + '. Snapshot date ' + R.as_of + '.';

  var top = R.rows[0];
  document.getElementById('stats').innerHTML = [
    ['<b>' + R.board_size + '</b><span>protocols ranked</span>'],
    ['<b>' + R.watchlist_size + '</b><span>on the watchlist</span>'],
    ['<b>' + R.early_size + '</b><span>early finds below the floor</span>'],
    ['<b>' + R.live_size + '</b><span>live-token comparables</span>'],
    ['<b>' + (top ? money(top.implied_value_usd) : '—') + '</b><span>top implied value' + (top ? ' · ' + esc(top.name) : '') + '</span>'],
  ].map(function (c) { return '<div class="stat">' + c[0] + '</div>'; }).join('');

  // ------------------------------------------------------------ controls

  var qEl = document.getElementById('q');
  var catEl = document.getElementById('category');
  var chainEl = document.getElementById('chain');
  var sortEl = document.getElementById('sort');
  var wlEl = document.getElementById('watchlist');

  var categories = Array.from(new Set(R.rows.map(function (r) { return r.category || 'Uncategorized'; }))).sort();
  categories.forEach(function (c) {
    var o = document.createElement('option');
    o.value = c; o.textContent = c;
    catEl.appendChild(o);
  });
  var chains = Array.from(new Set(R.rows.flatMap(function (r) { return r.chains; }))).sort();
  chains.forEach(function (c) {
    var o = document.createElement('option');
    o.value = c; o.textContent = c;
    chainEl.appendChild(o);
  });

  qEl.value = params.get('q') || '';
  if (params.get('category')) catEl.value = params.get('category');
  if (params.get('chain')) chainEl.value = params.get('chain');
  if (params.get('sort')) sortEl.value = params.get('sort');
  wlEl.checked = params.get('wl') === '1';

  // ------------------------------------------------------------ board

  function filteredRows() {
    var q = qEl.value.trim().toLowerCase();
    var cat = catEl.value;
    var chain = chainEl.value;
    var wl = wlEl.checked;
    var rows = R.rows.filter(function (r) {
      if (wl && !r.on_watchlist) return false;
      if (cat && (r.category || 'Uncategorized') !== cat) return false;
      if (chain && r.chains.indexOf(chain) === -1) return false;
      if (q && r.name.toLowerCase().indexOf(q) === -1 && r.slug.toLowerCase().indexOf(q) === -1) return false;
      return true;
    });
    var sort = sortEl.value;
    var sorted = rows.slice();
    if (sort === 'tvl') sorted.sort(function (a, b) { return b.tvl_usd - a.tvl_usd || a.rank - b.rank; });
    else if (sort === 'change') sorted.sort(function (a, b) { return (b.change_7d || 0) - (a.change_7d || 0) || a.rank - b.rank; });
    else if (sort === 'score') sorted.sort(function (a, b) { return b.launch_score - a.launch_score || a.rank - b.rank; });
    else if (sort === 'age') sorted.sort(function (a, b) { return (b.age_days || 0) - (a.age_days || 0) || a.rank - b.rank; });
    else sorted.sort(function (a, b) { return a.rank - b.rank; });
    return sorted;
  }

  function renderBoard() {
    var rows = filteredRows();
    document.getElementById('count').textContent =
      rows.length + ' of ' + R.rows.length + ' protocols' +
      (rows.length !== R.rows.length ? ' match the filter' : '') + '.';
    var html = rows.map(function (r) {
      return '<tr data-slug="' + esc(r.slug) + '">' +
        '<td class="num">' + r.rank + '</td>' +
        '<td><span class="name">' + esc(r.name) + '</span><br><span class="slug">' + esc(r.slug) + '</span>' +
        (r.on_watchlist ? ' <span class="badge watch">Watchlist</span>' : '') + '</td>' +
        '<td>' + esc(r.category || '—') + '</td>' +
        '<td class="chains">' + esc(chainsText(r.chains)) + '</td>' +
        '<td class="num">' + money(r.tvl_usd) + '</td>' +
        '<td class="num">' + pct(r.change_7d) + '</td>' +
        '<td class="num"><b>' + money(r.implied_value_usd) + '</b></td>' +
        '<td class="num">' + r.launch_score + '</td>' +
        '<td><span class="conf-' + r.confidence + '">' + r.confidence + '</span></td>' +
        '</tr>';
    }).join('');
    document.getElementById('rows').innerHTML =
      html || '<tr><td colspan="9"><div class="empty">No protocol matches this filter.</div></td></tr>';
  }

  // ------------------------------------------------------------ detail

  function barWidth(value, max) {
    return Math.max(4, Math.min(100, Math.round((value / max) * 100)));
  }

  function renderDetail(slug) {
    var r = bySlug[slug];
    var el = document.getElementById('detail');
    if (!r) {
      el.innerHTML = '<h2>Protocol not found</h2><p>No ranked protocol has the slug “' + esc(slug) + '”.</p>';
      return;
    }
    var comps = R.live
      .filter(function (l) { return (l.category || 'Uncategorized') === (r.category || 'Uncategorized'); })
      .slice(0, 5);
    var compRows = comps.length ? comps.map(function (l) {
      return '<tr><td><span class="name">' + esc(l.name) + '</span></td>' +
        '<td class="num">' + money(l.tvl_usd) + '</td>' +
        '<td class="num">' + money(l.mcap_usd) + '</td>' +
        '<td class="num">' + (l.multiple == null ? '—' : l.multiple.toFixed(3) + '×') + '</td></tr>';
    }).join('') : '<tr><td colspan="4">No live-token protocol in this category.</td></tr>';

    el.innerHTML =
      '<div class="detail-head"><h2>' + esc(r.name) + '</h2>' +
      '<span class="badge">Rank #' + r.rank + '</span>' +
      (r.on_watchlist ? '<span class="badge watch">On the watchlist</span>' : '<span class="badge">Early find</span>') +
      '<span class="badge">' + esc(r.category || 'Uncategorized') + '</span></div>' +
      '<p class="slug">' + esc(r.slug) + ' · tracked since ' + esc(r.listed_at || 'unknown') + ' · ' + esc(chainsText(r.chains)) + '</p>' +
      '<div class="grid">' +
      '<div class="cell"><b>' + moneyFull(r.tvl_usd) + '</b><span>Total value locked</span></div>' +
      '<div class="cell"><b>' + moneyFull(r.implied_value_usd) + '</b><span>Implied launch value</span></div>' +
      '<div class="cell"><b>' + r.launch_score + ' / 100</b><span>Launch score</span></div>' +
      '<div class="cell"><b>' + pct(r.change_7d).replace(/<[^>]+>/g, '') + '</b><span>TVL change, 7 days</span></div>' +
      '<div class="cell"><b>' + ageText(r.age_days) + '</b><span>Age</span></div>' +
      '<div class="cell"><b>' + r.chains.length + ' chain' + (r.chains.length === 1 ? '' : 's') + '</b><span>' + esc(r.chains.join(', ') || '—') + '</span></div>' +
      '<div class="cell"><b>' + r.category_multiple.toFixed(3) + '×</b><span>Category multiple</span></div>' +
      '<div class="cell"><b class="conf-' + r.confidence + '">' + r.confidence + '</b><span>Confidence in the estimate</span></div>' +
      '</div>' +
      '<div class="modelbox"><h3>How the implied value is built</h3>' +
      '<p>TVL ' + moneyFull(r.tvl_usd) + ' × category multiple ' + r.category_multiple.toFixed(3) + '×' +
      ' × growth ' + r.growth_factor.toFixed(3) + ' × maturity ' + r.maturity_factor.toFixed(3) +
      ' × breadth ' + r.breadth_factor.toFixed(3) + ' = <b>' + moneyFull(r.implied_value_usd) + '</b>.</p>' +
      '<div class="factor"><span>Growth factor</span><code>' + r.growth_factor.toFixed(3) + '×</code><span class="bar"><i style="width:' + barWidth(r.growth_factor, 1.6) + '%"></i></span></div>' +
      '<div class="factor"><span>Maturity factor</span><code>' + r.maturity_factor.toFixed(3) + '×</code><span class="bar"><i style="width:' + barWidth(r.maturity_factor, 1.1) + '%"></i></span></div>' +
      '<div class="factor"><span>Breadth factor</span><code>' + r.breadth_factor.toFixed(3) + '×</code><span class="bar"><i style="width:' + barWidth(r.breadth_factor, 1.25) + '%"></i></span></div>' +
      '<div class="factor"><span>Launch score</span><code>' + r.launch_score + ' / 100</code><span class="bar"><i style="width:' + r.launch_score + '%"></i></span></div>' +
      '</div>' +
      '<h3>Farm plan</h3><ol class="plan">' +
      r.farm_steps.map(function (s) { return '<li>' + esc(s) + '</li>'; }).join('') +
      '</ol>' +
      '<h3>Comparables in ' + esc(r.category || 'Uncategorized') + '</h3>' +
      '<div class="tablewrap"><table><thead><tr><th>Protocol</th><th class="num">TVL</th><th class="num">Market cap</th><th class="num">Mcap / TVL</th></tr></thead>' +
      '<tbody>' + compRows + '</tbody></table></div>';
  }

  // ------------------------------------------------------------ live + model

  document.getElementById('live-rows').innerHTML = R.live.map(function (l) {
    return '<tr><td><span class="name">' + esc(l.name) + '</span><br><span class="slug">' + esc(l.slug) + '</span></td>' +
      '<td>' + esc(l.category || '—') + '</td>' +
      '<td class="chains">' + esc(chainsText(l.chains)) + '</td>' +
      '<td class="num">' + money(l.tvl_usd) + '</td>' +
      '<td class="num">' + money(l.mcap_usd) + '</td>' +
      '<td class="num">' + (l.multiple == null ? '—' : l.multiple.toFixed(3) + '×') + '</td>' +
      '<td class="num">' + pct(l.change_7d) + '</td></tr>';
  }).join('');

  document.getElementById('multiples').innerHTML = R.multiples.map(function (m) {
    return '<tr><td>' + esc(m.category) + '</td><td class="num">' + m.multiple.toFixed(3) + '×</td><td class="num">' + m.sample + '</td></tr>';
  }).join('') +
    '<tr><td><b>Market-wide (fallback)</b></td><td class="num"><b>' + R.global_multiple.toFixed(3) + '×</b></td><td class="num">—</td></tr>';

  var m = R.model;
  document.getElementById('model-text').innerHTML =
    '<p>The radar prices a pre-token protocol the way the market prices the tokens that already ' +
    'trade. For each category it takes the median market-cap-to-TVL ratio of that category\u2019s ' +
    'live-token protocols (at least ' + m.multiple_min_sample + ' of them; otherwise the market-wide median of ' +
    R.global_multiple.toFixed(3) + '×), clamps it to ' + m.multiple_min + '–' + m.multiple_max + '×, and applies it to the ' +
    'candidate\u2019s TVL. Three factors then shape the result.</p>' +
    '<ul>' +
    '<li><b>Growth:</b> 1 + clamp(7-day TVL change, ' + m.growth_floor + '%, ' + m.growth_cap + '%) / 100 × ' + m.growth_weight + '.</li>' +
    '<li><b>Maturity:</b> ' + m.maturity_floor + ' + min(age, ' + m.maturity_days + ' days) / ' + m.maturity_days + ' × ' + m.maturity_range +
    ' (age unknown counts as ' + m.unknown_age_days + ' days).</li>' +
    '<li><b>Breadth:</b> 1 + ' + m.breadth_step + ' × min(chains − 1, ' + m.breadth_max_extra + ').</li>' +
    '</ul>' +
    '<p>The launch score (0–100) weighs log TVL at 50%, 7-day growth at 20%, age at 15% and chain ' +
    'breadth at 15%. Confidence is high when the listing date, the 7-day change and a comps sample ' +
    'of five or more are all known. The board ranks by implied value; the score is a second lens, ' +
    'never the rank.</p>' +
    '<p>The board covers the snapshot\u2019s whole watchlist (' + R.watchlist_size + ' protocols) plus ' +
    R.early_size + ' pre-token protocols below the $' + (R.floor_usd / 1e6) + 'M floor, by TVL. ' +
    'Live-token protocols, exchanges and versioned pools are never ranked.</p>';

  // ------------------------------------------------------------ views + events

  function show(view, slug) {
    ['board', 'detail', 'live', 'model'].forEach(function (v) {
      document.getElementById('view-' + v).hidden = v !== view;
    });
    document.querySelectorAll('#tabs button').forEach(function (b) {
      b.classList.toggle('active', b.dataset.view === (view === 'detail' ? 'board' : view));
    });
    if (view === 'board') renderBoard();
    if (view === 'detail') renderDetail(slug || '');
    var url = new URLSearchParams(window.location.search);
    url.set('view', view);
    if (view === 'detail' && slug) url.set('slug', slug); else url.delete('slug');
    history.replaceState(null, '', window.location.pathname + '?' + url.toString());
  }

  document.querySelectorAll('#tabs button').forEach(function (b) {
    b.addEventListener('click', function () { show(b.dataset.view); });
  });
  document.getElementById('back').addEventListener('click', function () { show('board'); });
  document.getElementById('rows').addEventListener('click', function (e) {
    var tr = e.target.closest('tr[data-slug]');
    if (tr) show('detail', tr.dataset.slug);
  });
  [qEl, catEl, chainEl, sortEl, wlEl].forEach(function (el) {
    el.addEventListener(el.tagName === 'INPUT' && el.type === 'search' ? 'input' : 'change', renderBoard);
  });

  var startView = params.get('view') || 'board';
  if (startView === 'detail') show('detail', params.get('slug') || '');
  else if (startView === 'live' || startView === 'model') show(startView);
  else show('board');
})();
