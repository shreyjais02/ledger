/* =====================================================================
   THE LEDGER - core logic (no UI here)
   - utilities (dates, rupees, ids)
   - local store + offline queue + Supabase sync
   - calculations (balances, credit-card cycles, budgets, insights, reminders)
   - SVG charts + CSV helpers
   ===================================================================== */
(function () {
'use strict';
const L = (window.L = {});
const CFG = window.LEDGER_CONFIG || {};
L.demo = !CFG.SUPABASE_URL || !CFG.SUPABASE_ANON_KEY;
const TABLES = ['accounts', 'categories', 'loans', 'recurring', 'transactions', 'goals'];
L.TABLES = TABLES;
const NUMF = {
  accounts: ['opening_balance', 'credit_limit'], categories: ['budget'], loans: ['principal', 'emi'],
  recurring: ['amount'], transactions: ['amount', 'owed_amount'], goals: ['target', 'saved'],
  settings: ['monthly_limit', 'income_target', 'invest_target']
};
const num = v => (v === null || v === undefined || v === '' ? 0 : Number(v) || 0);
L.num = num;

/* ---------- tiny event emitter ---------- */
const ev = {};
L.on = (n, f) => { (ev[n] = ev[n] || []).push(f); };
L.emit = (n, a) => { (ev[n] || []).forEach(f => { try { f(a); } catch (e) { console.error(e); } }); };

/* ---------- utils ---------- */
L.$ = id => document.getElementById(id);
L.esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const pad = n => String(n).padStart(2, '0');
L.iso = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
L.parse = s => { const p = String(s).slice(0, 10).split('-').map(Number); return new Date(p[0], p[1] - 1, p[2]); };
L.today = () => L.iso(new Date());
L.mkAdd = (mk, n) => { const p = mk.split('-').map(Number); const d = new Date(p[0], p[1] - 1 + n, 1); return d.getFullYear() + '-' + pad(d.getMonth() + 1); };
L.mkLabel = mk => { const p = mk.split('-').map(Number); return new Date(p[0], p[1] - 1, 1).toLocaleDateString('en-IN', { month: 'long', year: 'numeric' }); };
L.mkShort = mk => { const p = mk.split('-').map(Number); return new Date(p[0], p[1] - 1, 1).toLocaleDateString('en-IN', { month: 'short' }); };
L.dim = (y, m0) => new Date(y, m0 + 1, 0).getDate();
L.clamp = (y, m0, day) => new Date(y, m0, Math.min(day, L.dim(y, m0)));
L.addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
L.diffDays = (a, b) => { const x = new Date(a.getFullYear(), a.getMonth(), a.getDate()), y = new Date(b.getFullYear(), b.getMonth(), b.getDate()); return Math.round((y - x) / 864e5); };
L.fmtDate = s => L.parse(s).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
L.fmtDateY = d => (d instanceof Date ? d : L.parse(d)).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
L.dayLabel = s => {
  const diff = L.diffDays(L.parse(s), new Date());
  const long = L.parse(s).toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'short' });
  return diff === 0 ? 'Today' : diff === 1 ? 'Yesterday' : long;
};
const nf0 = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 });
const nf2 = new Intl.NumberFormat('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
/* inr(1234.5) -> "₹1,234.50" ; whole numbers lose the decimals ; inr(x,false) forces none ; inr(x,true) forces 2 */
L.inr = (n, dec) => {
  n = num(n); const neg = n < 0; n = Math.abs(n);
  const whole = dec === undefined ? Math.abs(n - Math.round(n)) < 0.005 : !dec;
  return (neg ? '-' : '') + '\u20B9' + (whole ? nf0.format(Math.round(n)) : nf2.format(n));
};
L.inrShort = n => {
  n = num(n); const a = Math.abs(n), s = n < 0 ? '-' : '';
  if (a >= 1e7) return s + '\u20B9' + (a / 1e7).toFixed(a >= 1e8 ? 0 : 1).replace(/\.0$/, '') + 'Cr';
  if (a >= 1e5) return s + '\u20B9' + (a / 1e5).toFixed(a >= 1e6 ? 0 : 1).replace(/\.0$/, '') + 'L';
  if (a >= 1e3) return s + '\u20B9' + (a / 1e3).toFixed(a >= 1e4 ? 0 : 1).replace(/\.0$/, '') + 'k';
  return s + '\u20B9' + Math.round(a);
};
L.uuid = () => (window.crypto && crypto.randomUUID ? crypto.randomUUID()
  : 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, c => { const r = Math.random() * 16 | 0; return (c === 'x' ? r : (r & 3 | 8)).toString(16); }));
/* deterministic id: same text -> same uuid, so two devices never create duplicates */
L.detId = str => {
  const h = [0x811c9dc5, 0x01234567, 0x0abcdef1, 0x07654321];
  for (let i = 0; i < str.length; i++) {
    const c = str.charCodeAt(i);
    for (let j = 0; j < 4; j++) { h[j] = Math.imul(h[j] ^ (c + j * 31), 16777619 + j * 2) >>> 0; h[j] ^= h[j] >>> 13; h[j] >>>= 0; }
  }
  const x = h.map(v => v.toString(16).padStart(8, '0')).join('');
  return x.slice(0, 8) + '-' + x.slice(8, 12) + '-5' + x.slice(13, 16) + '-a' + x.slice(17, 20) + '-' + x.slice(20, 32);
};
L.debounce = (f, ms) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => f(...a), ms); }; };

/* ---------- defaults ---------- */
const DEFAULT_CATS = [
  ['Food & Dining', 'expense', '#b8582f'], ['Groceries', 'expense', '#3e7d4f'], ['Transport', 'expense', '#2f5d8a'],
  ['Bills & Utilities', 'expense', '#a8741a'], ['Rent', 'expense', '#7b2d26'], ['Shopping', 'expense', '#8a4f7d'],
  ['Entertainment', 'expense', '#c0792b'], ['Health', 'expense', '#2f8a7d'], ['Travel', 'expense', '#4f6db0'],
  ['Education', 'expense', '#8a5a2f'], ['EMI & Loans', 'expense', '#5c4a7a'], ['Subscriptions', 'expense', '#9a4a5a'],
  ['Other', 'expense', '#7a6850'],
  ['Salary', 'income', '#3e7d4f'], ['Freelance', 'income', '#2f8a7d'], ['Interest & Dividends', 'income', '#4f8a3e'],
  ['Gift / Refund', 'income', '#a8741a'], ['Other Income', 'income', '#7a6850'],
  ['Mutual Fund / SIP', 'investment', '#2f5d8a'], ['Stocks', 'investment', '#5c4a7a'], ['FD / RD', 'investment', '#8a5a2f'],
  ['PPF / NPS / EPF', 'investment', '#3e7d4f'], ['Gold', 'investment', '#a8741a'], ['Other Investment', 'investment', '#7a6850']
];
L.defaultCats = DEFAULT_CATS;
const SETTINGS_DEFAULT = { monthly_limit: 0, income_target: 0, invest_target: 0, templates: [] };

/* ---------- store ---------- */
const empty = () => ({ accounts: [], categories: [], loans: [], recurring: [], transactions: [], goals: [], settings: {} });
L.S = empty();
let Q = [], key = 'ledger:data:demo', qkey = 'ledger:q:demo', ver = 0;
const memo = new Map();
const mm = (k, fn) => { if (!memo.has(k)) memo.set(k, fn()); return memo.get(k); };
const maps = { cat: new Map(), acc: new Map() };
function reindex() {
  memo.clear(); ver++;
  maps.cat = new Map(L.S.categories.map(c => [c.id, c]));
  maps.acc = new Map(L.S.accounts.map(a => [a.id, a]));
}
L.cat = id => maps.cat.get(id);
L.acc = id => maps.acc.get(id);
L.set = () => Object.assign({}, SETTINGS_DEFAULT, L.S.settings);
L.pending = () => Q.length;

L.load = uid => {
  L.uid = uid || null;
  key = 'ledger:data:' + (uid || 'demo'); qkey = 'ledger:q:' + (uid || 'demo');
  try { L.S = Object.assign(empty(), JSON.parse(localStorage.getItem(key) || '{}')); Q = JSON.parse(localStorage.getItem(qkey) || '[]'); }
  catch (e) { L.S = empty(); Q = []; }
  reindex();
};
function persist() {
  try { localStorage.setItem(key, JSON.stringify(L.S)); localStorage.setItem(qkey, JSON.stringify(Q)); }
  catch (e) { L.emit('error', 'Browser storage is full - export a backup.'); }
}
function enqueue(op) {
  const id = op.o === 'u' ? op.r.id : op.id;
  const i = Q.findIndex(x => x.t === op.t && (x.o === 'u' ? x.r.id : x.id) === id);
  if (i >= 0) Q[i] = op; else Q.push(op);   /* replace in place so order (accounts before transactions) stays valid */
}
function changed() { persist(); reindex(); L.emit('change'); L.flush(); }
L.changed = changed;

L.put = (t, row, o) => {
  o = o || {};
  if (!row.id) row.id = L.uuid();
  if (!row.created_at) row.created_at = new Date().toISOString();

  if (L.uid) row.user_id = L.uid;
  const arr = L.S[t], i = arr.findIndex(r => r.id === row.id);
  if (i >= 0) arr[i] = row; else arr.push(row);
  enqueue({ t, o: 'u', r: row });
  if (!o.silent) changed();
  return row;
};
L.del = (t, id, o) => {
  o = o || {};
  L.S[t] = L.S[t].filter(r => r.id !== id);
  const nul = (list, f) => list.forEach(x => { if (x[f] === id) x[f] = null; });
  if (t === 'categories') { nul(L.S.transactions, 'category_id'); nul(L.S.recurring, 'category_id'); }
  if (t === 'recurring') nul(L.S.transactions, 'recurring_id');
  if (t === 'loans') { nul(L.S.transactions, 'loan_id'); nul(L.S.recurring, 'loan_id'); }
  enqueue({ t, o: 'd', id });
  if (!o.silent) changed();
};
L.setSettings = patch => {
  L.S.settings = Object.assign({}, SETTINGS_DEFAULT, L.S.settings, patch);
  L.S.settings.id = L.uid || 'demo';
  enqueue({ t: 'settings', o: 'u', r: L.S.settings });
  changed();
};
L.replaceAll = data => {            /* used by "restore backup" */
  TABLES.forEach(t => { (data[t] || []).forEach(r => L.put(t, r, { silent: true })); });
  if (data.settings) L.setSettings(data.settings); else changed();
};

/* ---------- sync with Supabase ---------- */
L.status = L.demo ? 'local' : 'offline';
L.setStatus = s => { if (L.status !== s) { L.status = s; L.emit('status', s); } };
let flushing = false;
const isNet = e => !e.code;
L.flush = async () => {
  if (L.demo || !L.sb || !L.uid || flushing) return;
  if (!navigator.onLine) { L.setStatus('offline'); return; }
  flushing = true;
  try {
    if (Q.length) L.setStatus('syncing');
    while (Q.length) {
      const op = Q[0];
      const res = op.o === 'u' ? await L.sb.from(op.t).upsert(op.r) : await L.sb.from(op.t).delete().eq('id', op.id);
      if (res.error) {
        if (isNet(res.error)) { L.setStatus('offline'); return; }
        if (res.error.code === 'PGRST301' || res.status === 401) { L.setStatus('error'); L.emit('error', 'Session expired - please sign in again.'); return; }
        if (res.error.code === '42501') { L.setStatus('error'); L.emit('error', 'Database permission problem - run the latest supabase/schema.sql in the SQL Editor, then reload. Your changes are kept.'); return; }
        console.warn('sync error', op, res.error);
        L.emit('error', 'Could not save one change: ' + res.error.message);
        Q.shift(); persist(); L.needsPull = true; continue;
      }
      Q.shift(); persist();
    }
    L.setStatus('synced');
  } catch (e) { L.setStatus('offline'); }
  finally { flushing = false; }
  if (L.needsPull) { L.needsPull = false; L.pull(); }
};
async function fetchAll(t) {
  let out = [], from = 0;
  for (;;) {
    const r = await L.sb.from(t).select('*').order('created_at', { ascending: true }).order('id', { ascending: true }).range(from, from + 999);
    if (r.error) throw r.error;
    out = out.concat(r.data);
    if (r.data.length < 1000) break;
    from += 1000;
  }
  return out;
}
const normRow = (t, r) => { (NUMF[t] || []).forEach(f => { if (r[f] !== null && r[f] !== undefined) r[f] = Number(r[f]); }); return r; };
L.pull = async () => {
  if (L.demo || !L.sb || !L.uid || !navigator.onLine) return false;
  if (Q.length) { await L.flush(); if (Q.length) return false; }
  try {
    L.setStatus('syncing');
    const res = await Promise.all(TABLES.map(fetchAll));
    const st = await L.sb.from('settings').select('*').maybeSingle();
    if (st.error) throw st.error;
    if (Q.length) return false;            /* you changed something while loading - keep your version */
    TABLES.forEach((t, i) => { L.S[t] = res[i].map(r => normRow(t, r)); });
    L.S.settings = st.data ? normRow('settings', st.data) : L.S.settings;
    persist(); reindex(); L.emit('change'); L.setStatus('synced');
    return true;
  } catch (e) { L.setStatus(isNet(e) ? 'offline' : 'error'); if (!isNet(e)) L.emit('error', 'Sync problem: ' + e.message); return false; }
};
L.subscribe = () => {
  if (L.demo || !L.sb || L._sub) return;
  const again = L.debounce(() => { if (!Q.length) L.pull(); }, 700);
  L._sub = L.sb.channel('ledger-sync').on('postgres_changes', { event: '*', schema: 'public' }, again).subscribe();
};
L.initAuth = async () => {
  if (L.demo) return null;
  if (!window.supabase) throw new Error('Could not load the Supabase library. Check your internet connection and reload.');
  L.sb = window.supabase.createClient(CFG.SUPABASE_URL, CFG.SUPABASE_ANON_KEY, { auth: { persistSession: true, autoRefreshToken: true } });
  const r = await L.sb.auth.getSession();
  return r.data.session;
};
/* first-ever login: create default categories + Cash account (deterministic ids => no duplicates) */
L.ensureDefaults = () => {
  const u = L.uid || 'demo', first = !L.S.settings.id;
  /* categories are restored whenever there are none (also heals a first sync that failed) */
  if (!L.S.categories.length) DEFAULT_CATS.forEach(c => L.put('categories', { id: L.detId(u + ':cat:' + c[1] + ':' + c[0]), name: c[0], kind: c[1], color: c[2], budget: 0 }, { silent: true }));
  if (first && !L.S.accounts.length) L.put('accounts', { id: L.detId(u + ':acc:Cash'), name: 'Cash', type: 'cash', opening_balance: 0, credit_limit: null, statement_day: null, due_day: null, color: '#3e7d4f', archived: false }, { silent: true });
  if (first) L.setSettings({}); else changed();
};

/* ---------- calculations ---------- */
/* my share of an expense (a friend may owe part of it) */
L.share = t => (t.type === 'expense' ? Math.max(0, num(t.amount) - num(t.owed_amount)) : num(t.amount));
L.monthStats = mk => mm('ms:' + mk, () => {
  const o = { mk, income: 0, expense: 0, invest: 0, byCat: new Map(), byDay: {}, byAcc: new Map(), list: [] };
  for (const t of L.S.transactions) {
    if (t.date.slice(0, 7) !== mk) continue;
    o.list.push(t);
    if (t.type === 'expense') {
      const v = L.share(t), c = t.category_id || '', d = +t.date.slice(8, 10);
      o.expense += v; o.byCat.set(c, (o.byCat.get(c) || 0) + v); o.byDay[d] = (o.byDay[d] || 0) + v;
      o.byAcc.set(t.account_id, (o.byAcc.get(t.account_id) || 0) + v);
    } else if (t.type === 'income') o.income += num(t.amount);
    else if (t.type === 'investment') o.invest += num(t.amount);
  }
  o.left = o.income - o.expense - o.invest;
  return o;
});
/* balance per account. Credit cards: balance is NEGATIVE of what you owe. */
L.balances = () => mm('bal', () => {
  const b = new Map();
  L.S.accounts.forEach(a => b.set(a.id, a.type === 'credit' ? -num(a.opening_balance) : num(a.opening_balance)));
  const add = (id, v) => { if (b.has(id)) b.set(id, b.get(id) + v); };
  for (const t of L.S.transactions) {
    const a = num(t.amount);
    if (t.type === 'expense' || t.type === 'investment') add(t.account_id, -a);
    else if (t.type === 'income' || t.type === 'settle') add(t.account_id, a);
    else if (t.type === 'transfer' || t.type === 'card_payment') { add(t.account_id, -a); add(t.to_account_id, a); }
  }
  return b;
});
L.cycle = (stmtDay, ref) => {
  const y = ref.getFullYear(), m = ref.getMonth(), s1 = L.clamp(y, m, stmtDay);
  let last, next;
  if (L.iso(ref) <= L.iso(s1)) { next = s1; last = L.clamp(y, m - 1, stmtDay); }
  else { last = s1; next = L.clamp(y, m + 1, stmtDay); }
  const prev = L.clamp(last.getFullYear(), last.getMonth() - 1, stmtDay);
  return { prev, last, next };
};
function cardSpend(id, after, upto) {
  let s = 0;
  for (const t of L.S.transactions) if (t.account_id === id && (t.type === 'expense' || t.type === 'investment') && t.date > after && t.date <= upto) s += num(t.amount);
  return s;
}
L.cardInfo = (a, ref) => {
  ref = ref || new Date();
  const owed = -(L.balances().get(a.id) || 0), limit = num(a.credit_limit);
  const o = { owed, limit, avail: limit ? limit - owed : null, util: limit ? owed / limit : null };
  if (!a.statement_day) return o;
  const c = L.cycle(a.statement_day, ref), I = L.iso;
  o.cycleStart = L.addDays(c.last, 1); o.cycleEnd = c.next;
  o.cycleSpend = cardSpend(a.id, I(c.last), I(c.next));
  o.daysToStmt = L.diffDays(ref, c.next);
  o.lastStmt = c.last; o.lastBill = cardSpend(a.id, I(c.prev), I(c.last));
  o.paidSince = L.S.transactions.filter(t => t.type === 'card_payment' && t.to_account_id === a.id && t.date > I(c.last)).reduce((s, t) => s + num(t.amount), 0);
  if (a.due_day) {
    let d = L.clamp(c.last.getFullYear(), c.last.getMonth(), a.due_day);
    if (I(d) <= I(c.last)) d = L.clamp(c.last.getFullYear(), c.last.getMonth() + 1, a.due_day);
    o.dueDate = d; o.daysToDue = L.diffDays(ref, d);
    o.dueAmount = Math.max(0, Math.min(owed, o.lastBill - o.paidSince));
  }
  return o;
};
L.pendingOwed = () => L.S.transactions.filter(t => t.type === 'expense' && t.split_with && !t.settled && num(t.owed_amount) > 0);
/* EMI k falls in month (start month + k) on emi_day. Progress is date-based, so loans that began before you used the app still work. */
L.loanDates = l => {
  const sd = L.parse(l.start_date), day = l.emi_day || sd.getDate(), out = [];
  for (let k = 0; k < (l.tenure_months || 1); k++) out.push(L.iso(L.clamp(sd.getFullYear(), sd.getMonth() + k, day)));
  return out;
};
L.loanInfo = l => {
  const ds = L.loanDates(l), td = L.today(), ten = ds.length;
  const done = ds.filter(d => d <= td).length, left = ten - done;
  return { paid: done, left, remaining: left * num(l.emi), pct: done / ten, end: L.parse(ds[ten - 1]) };
};

L.heatLevel = (v, max) => { if (!(v > 0) || !(max > 0)) return 0; const r = v / max; return r <= .25 ? 1 : r <= .5 ? 2 : r <= .75 ? 3 : 4; };
const WD = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
L.insights = mk => {
  const st = L.monthStats(mk), td = L.today(), curMk = td.slice(0, 7), cur = mk === curMk;
  const p = mk.split('-').map(Number), dim = L.dim(p[0], p[1] - 1);
  const elapsed = cur ? +td.slice(8, 10) : (mk < curMk ? dim : 0);
  const exp = st.list.filter(t => t.type === 'expense');
  const o = { st, dim, elapsed, cur };
  o.avgPerDay = elapsed ? st.expense / elapsed : 0;
  o.projected = cur && elapsed ? o.avgPerDay * dim : st.expense;
  o.savingsRate = st.income > 0 ? (st.income - st.expense) / st.income : null;
  let ns = 0; for (let d = 1; d <= elapsed; d++) if (!(st.byDay[d] > 0)) ns++;
  o.noSpendDays = ns;
  let streak = 0; for (let d = elapsed; d >= 1; d--) { if (st.byDay[d] > 0) break; streak++; }
  o.noSpendStreak = streak;
  o.biggest = exp.slice().sort((a, b) => L.share(b) - L.share(a)).slice(0, 5);
  const mer = new Map();
  exp.forEach(t => { const n = (t.note || '').trim(); if (!n) return; const k = n.toLowerCase(), m = mer.get(k) || { name: n, n: 0, sum: 0 }; m.n++; m.sum += L.share(t); mer.set(k, m); });
  o.merchants = [...mer.values()].sort((a, b) => b.sum - a.sum).slice(0, 5);
  const wd = [0, 0, 0, 0, 0, 0, 0]; exp.forEach(t => { wd[L.parse(t.date).getDay()] += L.share(t); });
  const mx = Math.max(...wd); o.topWeekday = mx > 0 ? WD[wd.indexOf(mx)] : null;
  const prev = L.monthStats(L.mkAdd(mk, -1)); o.prev = prev;
  o.deltaPct = prev.expense > 0 ? (st.expense - prev.expense) / prev.expense : null;
  const ids = new Set([...st.byCat.keys(), ...prev.byCat.keys()]);
  o.movers = [...ids].map(id => ({ id, now: st.byCat.get(id) || 0, was: prev.byCat.get(id) || 0 })).map(m => ({ ...m, diff: m.now - m.was })).sort((a, b) => Math.abs(b.diff) - Math.abs(a.diff)).slice(0, 3);
  return o;
};
L.trend = (mk, n) => { const r = []; for (let i = n - 1; i >= 0; i--) { const k = L.mkAdd(mk, -i), s = L.monthStats(k); r.push({ mk: k, income: s.income, expense: s.expense, invest: s.invest }); } return r; };
L.yearStats = y => {
  const months = [], byCat = new Map(); let income = 0, expense = 0, invest = 0;
  for (let m = 1; m <= 12; m++) {
    const s = L.monthStats(y + '-' + pad(m)); months.push({ mk: y + '-' + pad(m), income: s.income, expense: s.expense, invest: s.invest });
    income += s.income; expense += s.expense; invest += s.invest;
    s.byCat.forEach((v, k) => byCat.set(k, (byCat.get(k) || 0) + v));
  }
  return { months, income, expense, invest, byCat };
};
L.dailyMap = () => mm('daily', () => { const m = {}; L.S.transactions.forEach(t => { if (t.type === 'expense') m[t.date] = (m[t.date] || 0) + L.share(t); }); return m; });

/* ---------- reminders ("pinned slips") ---------- */
const nextOcc = (r, from) => {
  let d = L.clamp(from.getFullYear(), from.getMonth(), r.day_of_month);
  if (L.iso(d) <= L.iso(from)) d = L.clamp(from.getFullYear(), from.getMonth() + 1, r.day_of_month);
  return d;
};
L.nextOcc = nextOcc;
L.reminders = () => {
  const out = [], now = new Date(), mk = L.today().slice(0, 7), st = L.monthStats(mk), s = L.set();
  L.S.accounts.filter(a => a.type === 'credit' && !a.archived).forEach(a => {
    const c = L.cardInfo(a, now);
    if (c.dueDate && c.dueAmount > 0 && c.daysToDue <= 10) {
      out.push({ days: c.daysToDue, title: a.name + ' bill', sub: c.daysToDue < 0 ? 'Overdue by ' + (-c.daysToDue) + ' day(s)' : c.daysToDue === 0 ? 'Due today' : 'Due in ' + c.daysToDue + ' day(s) - ' + L.fmtDate(L.iso(c.dueDate)),
        amount: c.dueAmount, color: a.color, tone: c.daysToDue <= 2 ? 'red' : '', act: 'paycard', id: a.id, btn: 'Pay now' });
    }
    if (c.daysToStmt !== undefined && c.daysToStmt <= 3 && c.daysToStmt >= 0)
      out.push({ days: c.daysToStmt, title: a.name + ' statement', sub: 'Closes ' + (c.daysToStmt === 0 ? 'today' : 'in ' + c.daysToStmt + ' day(s)') + ' - this cycle so far', amount: c.cycleSpend, color: a.color, tone: '' });
  });
  L.S.recurring.filter(r => r.active && r.remind).forEach(r => {
    const d = nextOcc(r, now), days = L.diffDays(now, d);
    if (days >= 1 && days <= 7) {
      const c = L.cat(r.category_id);
      out.push({ days, title: r.note || (c ? c.name : 'Recurring'), sub: (r.type === 'income' ? 'Expected ' : 'Auto-adds ') + L.fmtDate(L.iso(d)), amount: r.amount, color: c ? c.color : '#7a6850', tone: '' });
    }
  });
  L.S.goals.forEach(g => {
    if (!g.deadline || num(g.saved) >= num(g.target)) return;
    const days = L.diffDays(now, L.parse(g.deadline));
    if (days >= 0 && days <= 30) out.push({ days, title: 'Goal: ' + g.name, sub: days + ' day(s) left - ' + L.inr(num(g.target) - num(g.saved)) + ' to go', amount: null, color: g.color, tone: '' });
  });
  const owe = L.pendingOwed().reduce((x, t) => x + num(t.owed_amount), 0);
  if (owe > 0) out.push({ days: 50, title: 'Friends owe you', sub: L.pendingOwed().length + ' shared expense(s) unsettled', amount: owe, color: '#a8741a', tone: '', act: 'tab', id: 'plan', btn: 'View' });
  if (s.monthly_limit > 0) {
    const pct = st.expense / s.monthly_limit;
    if (pct >= 0.8) out.push({ days: 0, title: pct >= 1 ? 'Monthly limit crossed' : 'Monthly limit ' + Math.round(pct * 100) + '% used', sub: pct >= 1 ? 'Over by ' + L.inr(st.expense - s.monthly_limit) : L.inr(s.monthly_limit - st.expense) + ' left this month', amount: null, color: pct >= 1 ? '#7b2d26' : '#a8741a', tone: pct >= 1 ? 'red' : '' });
  }
  L.S.categories.filter(c => c.kind === 'expense' && num(c.budget) > 0).forEach(c => {
    const v = st.byCat.get(c.id) || 0;
    if (v > num(c.budget)) out.push({ days: 0, title: c.name + ' over budget', sub: L.inr(v) + ' of ' + L.inr(c.budget), amount: null, color: c.color, tone: 'red' });
  });
  return out.sort((a, b) => a.days - b.days);
};

/* ---------- recurring entries (rent, SIP, salary, EMIs...) ---------- */
L.runRecurring = () => {
  const now = new Date(), td = L.iso(now); let n = 0;
  const floor = L.iso(new Date(now.getFullYear(), now.getMonth() - 36, 1));
  L.S.recurring.filter(r => r.active).forEach(r => {
    const start = r.start_date > floor ? r.start_date : floor, sd = L.parse(start);
    const have = new Set(L.S.transactions.map(t => t.id));
    let y = sd.getFullYear(), m = sd.getMonth(), maxDs = null, any = false;
    const loan = r.loan_id ? L.S.loans.find(l => l.id === r.loan_id) : null;
    const sched = loan ? new Set(L.loanDates(loan)) : null;
    while (y * 12 + m <= now.getFullYear() * 12 + now.getMonth()) {
      const ds = L.iso(L.clamp(y, m, r.day_of_month));
      if (ds >= r.start_date && ds <= td && (!r.last_run || ds > r.last_run) && (!sched || sched.has(ds))) {
        const id = L.detId('rec:' + r.id + ':' + ds);
        if (!have.has(id)) {
          L.put('transactions', { id, type: r.type, amount: r.amount, date: ds, category_id: r.category_id, account_id: r.account_id, to_account_id: null, note: r.note || null, split_with: null, owed_amount: 0, settled: false, receipt_path: null, recurring_id: r.id, loan_id: r.loan_id || null }, { silent: true });
          n++;
        }
        maxDs = ds; any = true;
      }
      m++; if (m > 11) { m = 0; y++; }
    }
    if (any && maxDs !== r.last_run) { r.last_run = maxDs; L.put('recurring', r, { silent: true }); }
    if (loan && L.loanInfo(loan).left === 0 && r.active) { r.active = false; L.put('recurring', r, { silent: true }); }
  });
  if (n || L.S.recurring.length) changed();
  return n;
};

/* ---------- CSV ---------- */
L.toCSV = rows => rows.map(r => r.map(v => { v = v == null ? '' : String(v); return /[",\n\r]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; }).join(',')).join('\r\n');
L.parseCSV = text => {
  text = text.replace(/^\uFEFF/, '');
  const first = text.split(/\r?\n/)[0] || '';
  const delim = [',', ';', '\t'].map(d => [d, first.split(d).length]).sort((a, b) => b[1] - a[1])[0][0];
  const rows = []; let row = [], cur = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) { if (c === '"') { if (text[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += c; }
    else if (c === '"') q = true;
    else if (c === delim) { row.push(cur); cur = ''; }
    else if (c === '\n' || c === '\r') { if (c === '\r' && text[i + 1] === '\n') i++; row.push(cur); rows.push(row); row = []; cur = ''; }
    else cur += c;
  }
  if (cur !== '' || row.length) { row.push(cur); rows.push(row); }
  return rows.filter(r => r.some(v => String(v).trim() !== ''));
};
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
L.parseDateAny = s => {
  s = String(s || '').trim(); let m;
  if ((m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/))) return m[1] + '-' + pad(m[2]) + '-' + pad(m[3]);
  if ((m = s.match(/^(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{2,4})/))) { const y = m[3].length === 2 ? '20' + m[3] : m[3]; return y + '-' + pad(m[2]) + '-' + pad(m[1]); }
  if ((m = s.match(/^(\d{1,2})[ \-]([A-Za-z]{3,})[ \-,]+(\d{2,4})/))) { const mi = MONTHS.indexOf(m[2].slice(0, 3).toLowerCase()); if (mi >= 0) return (m[3].length === 2 ? '20' + m[3] : m[3]) + '-' + pad(mi + 1) + '-' + pad(m[1]); }
  const d = new Date(s); return isNaN(d) ? null : L.iso(d);
};
L.parseAmount = s => {
  s = String(s == null ? '' : s).trim(); if (!s) return null;
  const neg = /^\(.*\)$/.test(s) || /^-/.test(s) || /dr\.?$/i.test(s);
  const v = parseFloat(s.replace(/[^0-9.]/g, '')); if (isNaN(v)) return null;
  return neg ? -v : v;
};

/* ---------- SVG charts (hand-made, no libraries) ---------- */
const e = L.esc;
L.donut = (items, o) => {
  o = o || {}; const C = 2 * Math.PI * 65, total = items.reduce((s, i) => s + i.value, 0);
  let svg = '<svg class="chart" viewBox="0 0 200 200" style="max-width:230px;margin:0 auto" role="img" aria-label="Category breakdown">';
  if (!total) svg += '<circle cx="100" cy="100" r="65" fill="none" stroke="var(--line)" stroke-width="28"/>';
  else { let off = 0; items.forEach(i => { if (i.value <= 0) return; const len = i.value / total * C; svg += '<circle cx="100" cy="100" r="65" fill="none" stroke="' + e(i.color) + '" stroke-width="28" stroke-dasharray="' + len.toFixed(2) + ' ' + (C - len).toFixed(2) + '" stroke-dashoffset="' + (-off).toFixed(2) + '" transform="rotate(-90 100 100)"/>'; off += len; }); }
  svg += '<text x="100" y="98" text-anchor="middle" font-size="19" font-weight="700">' + e(o.center || '') + '</text><text x="100" y="116" text-anchor="middle" class="mut" font-size="11">' + e(o.sub || '') + '</text></svg>';
  return svg;
};
L.bars = (labels, series, o) => {
  o = o || {}; const W = 360, H = o.h || 190, ml = 40, mb = 22, mt = 8, pw = W - ml - 6, ph = H - mb - mt;
  const max = Math.max(1, ...series.flatMap(s => s.data)); const step = niceMax(max);
  let g = '<svg class="chart" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="' + e(o.label || 'Bar chart') + '">';
  for (let i = 0; i <= 4; i++) { const y = mt + ph - ph * i / 4; g += '<line x1="' + ml + '" x2="' + (W - 6) + '" y1="' + y + '" y2="' + y + '" stroke="var(--line)" stroke-width=".7"/><text x="' + (ml - 4) + '" y="' + (y + 3) + '" text-anchor="end" font-size="9" class="mut">' + L.inrShort(step * i / 4) + '</text>'; }
  const gw = pw / labels.length, bw = Math.min(18, gw / (series.length + 0.6));
  labels.forEach((lb, i) => {
    const x0 = ml + gw * i + (gw - bw * series.length) / 2;
    series.forEach((s, k) => { const h = ph * s.data[i] / step; g += '<rect x="' + (x0 + bw * k).toFixed(1) + '" y="' + (mt + ph - h).toFixed(1) + '" width="' + (bw - 1).toFixed(1) + '" height="' + h.toFixed(1) + '" fill="' + e(s.color) + '"><title>' + e(s.name + ' ' + lb + ': ' + L.inr(s.data[i])) + '</title></rect>'; });
    g += '<text x="' + (ml + gw * i + gw / 2).toFixed(1) + '" y="' + (H - 7) + '" text-anchor="middle" font-size="9.5">' + e(lb) + '</text>';
  });
  return g + '</svg>';
};
function niceMax(v) { const p = Math.pow(10, Math.floor(Math.log10(v))), f = v / p; return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * p; }
/* cumulative spend through the month vs the limit */
L.pace = (daily, dim, upto, limit, projected) => {
  const W = 360, H = 170, ml = 40, mb = 22, mt = 10, pw = W - ml - 10, ph = H - mb - mt;
  let cum = 0; const pts = []; for (let d = 1; d <= upto; d++) { cum += daily[d] || 0; pts.push([d, cum]); }
  const max = niceMax(Math.max(1, limit || 0, cum, projected || 0));
  const X = d => ml + pw * (d - 1) / Math.max(1, dim - 1), Y = v => mt + ph - ph * v / max;
  let g = '<svg class="chart" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Spending pace">';
  for (let i = 0; i <= 4; i++) { const y = mt + ph - ph * i / 4; g += '<line x1="' + ml + '" x2="' + (W - 10) + '" y1="' + y + '" y2="' + y + '" stroke="var(--line)" stroke-width=".7"/><text x="' + (ml - 4) + '" y="' + (y + 3) + '" text-anchor="end" font-size="9" class="mut">' + L.inrShort(max * i / 4) + '</text>'; }
  [1, 8, 15, 22, dim].forEach(d => { g += '<text x="' + X(d) + '" y="' + (H - 7) + '" text-anchor="middle" font-size="9.5">' + d + '</text>'; });
  if (limit > 0) g += '<line x1="' + ml + '" x2="' + (W - 10) + '" y1="' + Y(limit) + '" y2="' + Y(limit) + '" stroke="var(--red)" stroke-width="1.4" stroke-dasharray="5 3"/><text x="' + (W - 12) + '" y="' + (Y(limit) - 4) + '" text-anchor="end" font-size="9" fill="var(--red)">limit ' + L.inrShort(limit) + '</text>';
  if (pts.length) {
    g += '<polyline fill="none" stroke="var(--ink)" stroke-width="2" points="' + pts.map(p => X(p[0]).toFixed(1) + ',' + Y(p[1]).toFixed(1)).join(' ') + '"/>';
    const lp = pts[pts.length - 1];
    if (projected && upto < dim) g += '<line x1="' + X(lp[0]) + '" y1="' + Y(lp[1]) + '" x2="' + X(dim) + '" y2="' + Y(projected) + '" stroke="var(--amber)" stroke-width="1.6" stroke-dasharray="4 3"/>';
    g += '<circle cx="' + X(lp[0]) + '" cy="' + Y(lp[1]) + '" r="3.5" fill="var(--ink)"/>';
  }
  return g + '</svg>';
};
})();
