/* =====================================================================
   THE LEDGER - views part 1: Log (timeline) and Analysis
   ===================================================================== */
(function () {
'use strict';
const L = window.L, esc = L.esc, num = L.num;
L.ui = { mk: L.today().slice(0, 7), q: '', cat: '', acc: '', type: '', year: +L.today().slice(0, 4), limit: 300 };
L.acts = {};
L.views = {};

const mnav = () => '<div class="mnav"><button class="ghost" data-act="mprev" aria-label="Previous month">&larr;</button><div class="mname">' + esc(L.mkLabel(L.ui.mk)) + '</div><button class="ghost" data-act="mnext" aria-label="Next month">&rarr;</button><button class="ghost sm" data-act="mnow">This month</button></div>';
const pctBar = (pct, mark, text, right) => {
  const cls = pct > 1 ? ' over' : pct >= 0.8 ? ' warn' : '';
  return '<div class="bar' + cls + '"><i style="width:' + Math.min(100, Math.max(0, pct * 100)).toFixed(1) + '%"></i>' + (mark != null ? '<span class="mark" style="left:' + (mark * 100).toFixed(1) + '%"></span>' : '') + '</div><div class="barlabel"><span>' + text + '</span><span>' + (right || '') + '</span></div>';
};
L.pctBar = pctBar;
const legend = items => '<div class="legend">' + items.map(i => '<span><i class="dot" style="--c:' + esc(i.color) + '"></i>' + esc(i.label) + '</span>').join('') + '</div>';
const catName = id => (L.cat(id) || { name: 'Uncategorised' }).name;
const catColor = id => (L.cat(id) || { color: '#7a6850' }).color;
L.acts.mprev = () => { L.ui.mk = L.mkAdd(L.ui.mk, -1); L.render(); };
L.acts.mnext = () => { L.ui.mk = L.mkAdd(L.ui.mk, 1); L.render(); };
L.acts.mnow = () => { L.ui.mk = L.today().slice(0, 7); L.render(); };

/* ---------- reminder slips (sidebar) ---------- */
L.slipsHTML = () => {
  const r = L.reminders();
  if (!r.length) return '<div class="empty">Nothing needs attention. Card bills, recurring items and budget warnings show up here.</div>';
  return '<div class="slips">' + r.map((x, i) =>
    '<div class="slip" style="--c:' + esc(x.color || '#7b2d26') + ';--r:' + ((i % 3) - 1) * 1.2 + 'deg"><b>' + esc(x.title) + (x.amount != null ? ' &middot; <span class="num' + (x.tone === 'red' ? ' neg' : '') + '">' + L.inr(x.amount) + '</span>' : '') + '</b><span class="' + (x.tone === 'red' ? 'neg' : '') + '">' + esc(x.sub) + '</span>' +
    (x.act ? '<div><button class="ghost sm" data-act="' + x.act + '" data-id="' + esc(x.id) + '">' + esc(x.btn) + '</button></div>' : '') + '</div>').join('') + '</div>';
};
/* ---------- heatmap (last 17 weeks) ---------- */
L.heatHTML = () => {
  const daily = L.dailyMap(), today = new Date(); today.setHours(0, 0, 0, 0);
  const start = L.addDays(today, -today.getDay() - 16 * 7), cells = []; let max = 0;
  for (let i = 0; i < 17 * 7; i++) { const d = L.addDays(start, i), v = daily[L.iso(d)] || 0; if (v > max) max = v; cells.push([d, v]); }
  return '<div class="grid">' + cells.map(c => '<div class="cell' + (c[0] > today ? ' future' : '') + (L.iso(c[0]) === L.iso(today) ? ' today' : '') + '" data-l="' + L.heatLevel(c[1], max) + '" title="' + esc(L.fmtDateY(c[0]) + ': ' + L.inr(c[1])) + '"></div>').join('') + '</div><div class="hint">Darker = you spent more that day.</div>';
};

/* ---------- LOG ---------- */
function entryHTML(t) {
  const c = L.cat(t.category_id), a = L.acc(t.account_id), b = L.acc(t.to_account_id);
  const color = c ? c.color : (a ? a.color : '#7a6850');
  const two = t.type === 'transfer' || t.type === 'card_payment';
  const title = two ? (t.note || L.TYPE_LABEL[t.type]) + ' (' + (a ? a.name : '?') + ' \u2192 ' + (b ? b.name : '?') + ')' : (t.note || (c ? c.name : L.TYPE_LABEL[t.type]));
  const sign = t.type === 'expense' ? '-' : t.type === 'income' || t.type === 'settle' ? '+' : '';
  const cls = t.type === 'expense' ? 'neg' : t.type === 'income' || t.type === 'settle' ? 'pos' : '';
  const badges = (t.split_with ? '<span class="badge' + (t.settled ? '' : ' red') + '">' + esc(t.split_with) + (t.settled ? ' settled' : ' owes ' + L.inr(t.owed_amount)) + '</span>' : '') +
    (t.receipt_path ? '<span class="badge">receipt</span>' : '') + (t.recurring_id ? '<span class="badge">auto</span>' : '') + (t.loan_id ? '<span class="badge">EMI</span>' : '');
  return '<div class="entry k-' + t.type + '" style="--c:' + esc(color) + '"><div class="meta"><span class="tag">' + esc(c ? c.name : L.TYPE_LABEL[t.type]) + '</span><span class="kind">' + L.TYPE_LABEL[t.type] + '</span>' + (a && !two ? '<span>' + esc(a.name) + '</span>' : '') + badges +
    '<span class="acts">' + (t.type === 'settle' ? '' : '<button class="ghost" data-act="edit" data-id="' + t.id + '">Edit</button>') + '<button class="x" data-act="del" data-id="' + t.id + '" title="Delete" aria-label="Delete entry">&times;</button></span></div>' +
    '<div class="line"><div class="text" data-act="edit" data-id="' + t.id + '">' + esc(title) + '</div><div class="amt ' + cls + '">' + sign + L.inr(t.amount) + '</div></div></div>';
}
function listHTML() {
  const u = L.ui, q = u.q.trim().toLowerCase(), searching = !!q;
  let rows = L.S.transactions.filter(t => (searching || t.date.slice(0, 7) === u.mk) &&
    (!u.type || t.type === u.type) && (!u.cat || t.category_id === u.cat) && (!u.acc || t.account_id === u.acc || t.to_account_id === u.acc) &&
    (!q || ((t.note || '') + ' ' + catName(t.category_id) + ' ' + (t.split_with || '')).toLowerCase().includes(q)));
  rows.sort((a, b) => b.date.localeCompare(a.date) || (b.created_at || '').localeCompare(a.created_at || ''));
  if (!rows.length) return '<div class="empty">' + (searching || u.type || u.cat || u.acc ? 'No entries match your filters.' : 'No entries in ' + esc(L.mkLabel(u.mk)) + ' yet. Tap + to add your first one.') + '</div>';
  const total = rows.length, shown = rows.slice(0, u.limit);
  let html = (searching ? '<div class="hint" style="margin-bottom:12px">Searching all months &middot; ' + total + ' result(s)</div>' : ''), last = '';
  const spent = {}; rows.forEach(t => { if (t.type === 'expense') spent[t.date] = (spent[t.date] || 0) + L.share(t); });
  shown.forEach(t => {
    if (t.date !== last) { html += '<div class="day">' + esc(L.dayLabel(t.date)) + (spent[t.date] ? '<span class="dt">spent ' + L.inr(spent[t.date]) + '</span>' : '') + '</div>'; last = t.date; }
    html += entryHTML(t);
  });
  if (total > shown.length) html += '<button class="ghost" data-act="more">Show more (' + (total - shown.length) + ' left)</button>';
  return html;
}
L.refreshLog = () => { const el = L.$('tl'); if (el) el.innerHTML = '<div class="timeline">' + listHTML() + '</div>'; };
L.acts.more = () => { L.ui.limit += 300; L.refreshLog(); };

L.views.log = root => {
  const mk = L.ui.mk, st = L.monthStats(mk), s = L.set(), td = L.today(), cur = mk === td.slice(0, 7);
  const I = L.insights(mk), tpl = s.templates || [];
  let lim = '';
  if (s.monthly_limit > 0) {
    const pct = st.expense / s.monthly_limit;
    lim = '<div class="card"><h2>Monthly limit</h2>' + pctBar(pct, cur ? I.elapsed / I.dim : null,
      L.inr(st.expense) + ' of ' + L.inr(s.monthly_limit) + ' (' + Math.round(pct * 100) + '%)',
      pct > 1 ? '<span class="neg">Over by ' + L.inr(st.expense - s.monthly_limit) + '</span>' : L.inr(s.monthly_limit - st.expense) + ' left' + (cur && I.dim > I.elapsed ? ' &middot; ' + L.inr((s.monthly_limit - st.expense) / (I.dim - I.elapsed)) + '/day' : '')) +
      (cur && I.projected > s.monthly_limit && st.expense <= s.monthly_limit ? '<div class="hint neg">At this pace you will spend ' + L.inr(I.projected) + ' by month end.</div>' : '') + '</div>';
  } else lim = '<div class="card"><div class="hint">No monthly limit set yet. <button class="link" data-act="tab" data-id="plan">Set one in Plan</button> to see a progress bar here.</div></div>';
  root.innerHTML = '<div class="layout"><div>' + mnav() +
    '<div class="stats"><div class="stat"><div class="l">Income</div><div class="v pos num">' + L.inr(st.income) + '</div></div>' +
    '<div class="stat"><div class="l">Spent</div><div class="v neg num">' + L.inr(st.expense) + '</div></div>' +
    '<div class="stat"><div class="l">Invested</div><div class="v num">' + L.inr(st.invest) + '</div></div>' +
    '<div class="stat"><div class="l">Left over</div><div class="v num ' + (st.left < 0 ? 'neg' : '') + '">' + L.inr(st.left) + '</div></div></div>' + lim +
    (tpl.length ? '<div class="chips">' + tpl.map((p, i) => '<button class="ghost sm" data-act="tpl" data-id="' + i + '" title="One tap: add today">+ ' + esc(p.name) + ' ' + L.inrShort(p.amount) + '</button>').join('') + '</div>' : '') +
    '<div class="filters"><input type="search" placeholder="Search all entries..." data-f="q" value="' + esc(L.ui.q) + '" aria-label="Search">' +
    '<select data-f="type" aria-label="Type"><option value="">All types</option>' + Object.keys(L.TYPE_LABEL).filter(k => k !== 'settle').map(k => '<option value="' + k + '"' + (L.ui.type === k ? ' selected' : '') + '>' + L.TYPE_LABEL[k] + '</option>').join('') + '</select>' +
    '<select data-f="cat" aria-label="Category"><option value="">All categories</option>' + L.S.categories.slice().sort((a, b) => a.name.localeCompare(b.name)).map(c => '<option value="' + c.id + '"' + (L.ui.cat === c.id ? ' selected' : '') + '>' + esc(c.name) + '</option>').join('') + '</select>' +
    '<select data-f="acc" aria-label="Account"><option value="">All accounts</option>' + L.accOptions(L.ui.acc) + '</select></div>' +
    '<div id="tl"></div></div>' +
    '<aside><section class="sec"><h2>Pinned Reminders</h2>' + L.slipsHTML() + '</section>' +
    '<section class="sec"><h2>Spending heatmap</h2>' + L.heatHTML() + '</section>' +
    '<section class="sec"><button class="ghost" style="width:100%" data-act="repeat">Repeat last entry (today)</button></section></aside></div>';
  L.refreshLog();
};

/* ---------- receipt (also used for printing) ---------- */
const hash = str => { let h = 2166136261; for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
L.receiptHTML = mk => {
  const I = L.insights(mk), st = I.st, s = L.set();
  const rl = (l, v, c) => '<div class="rl' + (c ? ' ' + c : '') + '"><span>' + esc(l) + '</span><span class="dots"></span><span>' + esc(v) + '</span></div>';
  const cats = [...st.byCat.entries()].sort((a, b) => b[1] - a[1]), top = cats.slice(0, 8), rest = cats.slice(8).reduce((x, c) => x + c[1], 0);
  let h = '<div class="receipt"><div class="c big">THE LEDGER</div><div class="c small">MONTHLY RECEIPT</div><div class="c small">' + esc(L.mkLabel(mk).toUpperCase()) + '</div><hr>';
  h += rl('INCOME', L.inr(st.income)) + '<hr>';
  if (!top.length) h += '<div class="c small">no spending recorded</div>';
  top.forEach(c => { h += rl(catName(c[0]).toUpperCase().slice(0, 20), L.inr(c[1])); });
  if (rest > 0) h += rl('OTHERS', L.inr(rest));
  h += '<hr>' + rl('TOTAL SPENT', L.inr(st.expense), 'tot') + rl('INVESTED', L.inr(st.invest)) + rl('NET LEFT', L.inr(st.left), 'tot') + '<hr>';
  h += rl('SAVINGS RATE', I.savingsRate == null ? 'n/a' : Math.round(I.savingsRate * 100) + '%');
  if (s.monthly_limit > 0) h += rl('LIMIT USED', Math.round(st.expense / s.monthly_limit * 100) + '% of ' + L.inrShort(s.monthly_limit));
  h += rl('AVG PER DAY', L.inr(I.avgPerDay)) + rl('VS LAST MONTH', I.deltaPct == null ? 'n/a' : (I.deltaPct > 0 ? '+' : '') + Math.round(I.deltaPct * 100) + '%') + rl('NO-SPEND DAYS', String(I.noSpendDays));
  h += '<div class="bars">'; let x = hash(mk + st.expense + st.income);
  for (let i = 0; i < 40; i++) { x = Math.imul(x ^ (x >>> 15), 2246822507) >>> 0; h += '<i style="width:' + (1 + x % 4) + 'px' + (i % 2 ? ';background:transparent' : '') + '"></i>'; }
  return h + '</div><div class="c small">' + String(hash('r' + mk + st.expense)).padStart(10, '0') + '</div><hr><div class="c">*** THANK YOU ***</div></div>';
};
L.acts.print = () => { L.$('printArea').innerHTML = L.receiptHTML(L.ui.mk); window.print(); };

/* ---------- ANALYSIS ---------- */
L.views.analysis = root => {
  const mk = L.ui.mk, I = L.insights(mk), st = I.st, s = L.set(), cur = I.cur;
  const cats = [...st.byCat.entries()].sort((a, b) => b[1] - a[1]), total = st.expense;
  const top6 = cats.slice(0, 7), other = cats.slice(7).reduce((x, c) => x + c[1], 0);
  const items = top6.map(c => ({ value: c[1], color: catColor(c[0]), label: catName(c[0]) })); if (other > 0) items.push({ value: other, color: '#9a8c74', label: 'Others' });
  const budgeted = L.S.categories.filter(c => c.kind === 'expense' && num(c.budget) > 0);
  const tr = L.trend(mk, 6), labels = tr.map(r => L.mkShort(r.mk));

  const mon = (I.deltaPct == null ? 'No data for last month to compare.' : 'Spending is <b class="' + (I.deltaPct > 0 ? 'neg' : 'pos') + '">' + (I.deltaPct > 0 ? 'up ' : 'down ') + Math.abs(Math.round(I.deltaPct * 100)) + '%</b> vs last month (' + L.inr(I.prev.expense) + ').');
  const ins = [
    mon,
    'Average spend: <b>' + L.inr(I.avgPerDay) + '</b> per day' + (cur ? ' &middot; projected month end <b>' + L.inr(I.projected) + '</b>' + (s.monthly_limit > 0 ? (I.projected > s.monthly_limit ? ' <span class="neg">(over your limit)</span>' : ' <span class="pos">(within your limit)</span>') : '') : '') + '.',
    I.savingsRate == null ? 'Add your income to see your savings rate.' : 'Savings rate: <b class="' + (I.savingsRate < 0 ? 'neg' : 'pos') + '">' + Math.round(I.savingsRate * 100) + '%</b> of income' + (st.invest ? ' (plus ' + L.inr(st.invest) + ' invested)' : '') + '.',
    'No-spend days: <b>' + I.noSpendDays + '</b>' + (cur && I.noSpendStreak > 1 ? ' &middot; current streak <b>' + I.noSpendStreak + '</b> days' : '') + '.',
    I.topWeekday ? 'You spend the most on <b>' + I.topWeekday + 's</b>.' : '',
    I.biggest.length ? 'Biggest expense: <b>' + esc(I.biggest[0].note || catName(I.biggest[0].category_id)) + '</b> ' + L.inr(L.share(I.biggest[0])) + ' on ' + L.fmtDate(I.biggest[0].date) + '.' : '',
    I.merchants.length ? 'Top merchants: ' + I.merchants.slice(0, 3).map(m => '<b>' + esc(m.name) + '</b> ' + L.inr(m.sum) + ' (' + m.n + 'x)').join(', ') + '.' : '',
    I.movers.filter(m => m.diff !== 0).length ? 'Biggest changes: ' + I.movers.filter(m => m.diff !== 0).map(m => esc(catName(m.id)) + ' <b class="' + (m.diff > 0 ? 'neg' : 'pos') + '">' + (m.diff > 0 ? '+' : '-') + L.inr(Math.abs(m.diff)) + '</b>').join(', ') + '.' : ''
  ].filter(Boolean);

  /* calendar */
  const p = mk.split('-').map(Number), first = new Date(p[0], p[1] - 1, 1).getDay(), mxd = Math.max(0, ...Object.values(st.byDay));
  let cal = '<div class="cal">' + ['S', 'M', 'T', 'W', 'T', 'F', 'S'].map(d => '<div class="hd">' + d + '</div>').join('') + '<div class="cd blank"></div>'.repeat(first);
  for (let d = 1; d <= I.dim; d++) cal += '<div class="cd" data-l="' + L.heatLevel(st.byDay[d] || 0, mxd) + '" title="' + esc(L.inr(st.byDay[d] || 0)) + '">' + d + (st.byDay[d] ? '<b>' + L.inrShort(st.byDay[d]) + '</b>' : '') + '</div>';
  cal += '</div>';

  /* year */
  const ys = L.S.transactions.map(t => +t.date.slice(0, 4)); ys.push(+L.today().slice(0, 4));
  const y0 = Math.min(...ys), yrs = []; for (let y = +L.today().slice(0, 4); y >= y0; y--) yrs.push(y);
  const Y = L.yearStats(L.ui.year), ycats = [...Y.byCat.entries()].sort((a, b) => b[1] - a[1]).slice(0, 6);

  root.innerHTML = '<div class="layout"><div>' + mnav() +
    '<div class="card"><h2>Where the money went</h2><div class="cols2"><div>' + L.donut(items, { center: L.inrShort(total), sub: 'spent' }) + '</div><div>' +
    (cats.length ? cats.slice(0, 10).map(c => '<div class="rl"><span><i class="dot" style="--c:' + esc(catColor(c[0])) + '"></i> ' + esc(catName(c[0])) + '</span><span class="dots"></span><span class="num">' + L.inr(c[1]) + ' <small>' + Math.round(c[1] / total * 100) + '%</small></span></div>').join('') : '<div class="empty">No spending this month.</div>') +
    '</div></div></div>' +
    (budgeted.length ? '<div class="card"><h2>Category budgets</h2>' + budgeted.map(c => { const v = st.byCat.get(c.id) || 0; return '<div style="margin-bottom:10px"><b>' + esc(c.name) + '</b>' + pctBar(v / c.budget, cur ? I.elapsed / I.dim : null, L.inr(v) + ' of ' + L.inr(c.budget), v > c.budget ? '<span class="neg">over by ' + L.inr(v - c.budget) + '</span>' : L.inr(c.budget - v) + ' left') + '</div>'; }).join('') + '</div>' : '') +
    '<div class="card"><h2>Spending pace</h2>' + L.pace(st.byDay, I.dim, cur ? I.elapsed : (mk < L.today().slice(0, 7) ? I.dim : 0), s.monthly_limit, cur ? I.projected : null) + '<div class="hint">Solid line = cumulative spend. Dashed amber = projection. Red dashed = your limit.</div></div>' +
    '<div class="card"><h2>Last 6 months</h2>' + L.bars(labels, [{ name: 'Income', color: 'var(--green)', data: tr.map(r => r.income) }, { name: 'Spent', color: 'var(--red)', data: tr.map(r => r.expense) }, { name: 'Invested', color: 'var(--blue)', data: tr.map(r => r.invest) }], { label: 'Six month trend' }) + legend([{ color: 'var(--green)', label: 'Income' }, { color: 'var(--red)', label: 'Spent' }, { color: 'var(--blue)', label: 'Invested' }]) + '</div>' +
    '<div class="card"><h2>Insights</h2>' + '<ul style="margin:0;padding-left:18px;line-height:1.8">' + ins.map(i => '<li>' + i + '</li>').join('') + '</ul></div>' +
    '<div class="card"><h2>Daily calendar</h2>' + cal + '</div>' +
    '<div class="card"><h2>Year ' + L.ui.year + '<span class="grow"></span><select data-f="year" style="width:auto" aria-label="Year">' + yrs.map(y => '<option' + (y === L.ui.year ? ' selected' : '') + '>' + y + '</option>').join('') + '</select></h2>' +
    L.bars(Y.months.map(m => L.mkShort(m.mk)), [{ name: 'Income', color: 'var(--green)', data: Y.months.map(m => m.income) }, { name: 'Spent', color: 'var(--red)', data: Y.months.map(m => m.expense) }, { name: 'Invested', color: 'var(--blue)', data: Y.months.map(m => m.invest) }]) +
    '<div class="cols3" style="margin-top:12px"><div class="stat"><div class="l">Income</div><div class="v pos">' + L.inrShort(Y.income) + '</div></div><div class="stat"><div class="l">Spent</div><div class="v neg">' + L.inrShort(Y.expense) + '</div></div><div class="stat"><div class="l">Invested</div><div class="v">' + L.inrShort(Y.invest) + '</div></div></div>' +
    (ycats.length ? '<h3>Top categories this year</h3>' + ycats.map(c => '<div class="rl"><span><i class="dot" style="--c:' + esc(catColor(c[0])) + '"></i> ' + esc(catName(c[0])) + '</span><span class="dots"></span><span class="num">' + L.inr(c[1]) + '</span></div>').join('') : '') + '</div>' +
    '</div><aside><section class="sec"><h2>' + esc(L.mkLabel(mk)) + ' receipt</h2>' + L.receiptHTML(mk) + '<button class="printbtn" data-act="print">Print receipt</button></section></aside></div>';
};
})();
