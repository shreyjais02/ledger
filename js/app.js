/* =====================================================================
   THE LEDGER - app shell: login, PIN lock, tabs, click handling, Settings, import/export, boot
   ===================================================================== */
(function () {
'use strict';
const L = window.L, $ = L.$, esc = L.esc, num = L.num, A = L.acts;
L.tab = 'log';
const TABS = ['log', 'analysis', 'accounts', 'plan', 'settings'];

/* ---------- theme ---------- */
function applyTheme(t) {
  document.documentElement.setAttribute('data-theme', t);
  try { localStorage.setItem('ledger:theme', t); } catch (e) { /* private mode */ }
  $('themeBtn').textContent = t === 'dark' ? 'Paper' : 'Night';
  const m = $('themeColor'); if (m) m.content = t === 'dark' ? '#15120e' : '#f1e9d8';
}
const theme = () => document.documentElement.getAttribute('data-theme');
A.theme = () => { applyTheme(theme() === 'dark' ? 'light' : 'dark'); if (L.tab === 'settings') L.render(); };

/* ---------- sync status ---------- */
const STATUS = { local: ['Saved on this device only', ''], synced: ['Synced', ''], syncing: ['Syncing...', ''], offline: ['Offline', ' off'], error: ['Sync problem', ' err'] };
function paintStatus() {
  const st = STATUS[L.status] || STATUS.local, s = $('sync'); let t = st[0];
  if (L.pending() && L.status !== 'syncing' && !L.demo) t += ' - ' + L.pending() + ' waiting to sync';
  s.textContent = t; s.className = 'sync' + st[1];
}

/* ---------- router / render ---------- */
L.render = () => {
  if ($('app').hidden) return;
  document.querySelectorAll('.view').forEach(v => { v.hidden = v.id !== 'v-' + L.tab; });
  document.querySelectorAll('#tabs button').forEach(b => b.classList.toggle('active', b.dataset.tab === L.tab));
  L.views[L.tab]($('v-' + L.tab));
  $('today').textContent = new Date().toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  paintStatus();
};
L.go = tab => { if (!TABS.includes(tab)) return; L.tab = tab; L.render(); window.scrollTo(0, 0); };
A.tab = el => L.go(el.dataset.id);
A.add = () => L.openEntry();
A.repeat = () => L.repeatLast();
A.tpl = el => { const t = L.set().templates[+el.dataset.id]; if (t) L.useTemplate(t); };
A.edit = el => { const t = L.S.transactions.find(x => x.id === el.dataset.id); if (t) L.openEntry(t); };
A.del = el => { const t = L.S.transactions.find(x => x.id === el.dataset.id); if (t) L.deleteTx(t); };

document.addEventListener('click', e => {
  const tb = e.target.closest('[data-tab]'); if (tb) { L.go(tb.dataset.tab); return; }
  const el = e.target.closest('[data-act]'); if (!el) return;
  const fn = A[el.dataset.act]; if (fn) { e.preventDefault(); fn(el, e); }
});
document.addEventListener('input', e => {
  if (e.target.dataset && e.target.dataset.f === 'q') { L.ui.q = e.target.value; L.ui.limit = 300; L.refreshLog(); }
});
document.addEventListener('change', e => {
  const f = e.target.dataset && e.target.dataset.f; if (!f || f === 'q') return;
  if (f === 'year') L.ui.year = +e.target.value; else { L.ui[f] = e.target.value; L.ui.limit = 300; }
  L.render();
});

/* ---------- PIN lock (a convenience screen lock; your real protection is the login) ---------- */
let locked = false, hiddenAt = 0;
const pinStored = () => localStorage.getItem('ledger:pin');
async function pinHash(p) {
  const s = 'ledger:' + p;
  try { if (window.crypto && crypto.subtle) { const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)); return Array.from(new Uint8Array(b)).map(x => x.toString(16).padStart(2, '0')).join(''); } } catch (e) { /* fall through */ }
  return 'h' + L.detId(s);
}
function showLock() {
  return new Promise(res => {
    if (locked) return res();
    locked = true;
    const s = $('lockScreen'); s.hidden = false;
    s.innerHTML = '<div class="box"><h1>Locked</h1><div class="sub">Enter your PIN</div><form id="lk-form"><input id="lk-pin" class="pin" type="password" inputmode="numeric" maxlength="6" autocomplete="off" aria-label="PIN"><div class="err" id="lk-err"></div><button type="submit" style="width:100%">Unlock</button></form><p><button class="link" id="lk-reset" type="button">' + (L.demo ? 'Forgot PIN? Remove it' : 'Forgot PIN? Sign out') + '</button></p></div>';
    const inp = $('lk-pin'); setTimeout(() => inp.focus(), 50);
    const check = async auto => {
      if (inp.value.length < 4) return;
      if (await pinHash(inp.value) === pinStored()) { s.hidden = true; s.innerHTML = ''; locked = false; res(); }
      else if (!auto || inp.value.length >= 6) { $('lk-err').textContent = 'Wrong PIN'; inp.value = ''; }
    };
    inp.oninput = () => check(true);
    $('lk-form').onsubmit = e => { e.preventDefault(); check(false); };
    $('lk-reset').onclick = async () => {
      localStorage.removeItem('ledger:pin');
      if (!L.demo && L.sb) { try { await L.sb.auth.signOut(); } catch (e) { /* ignore */ } }
      location.reload();
    };
  });
}
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { hiddenAt = Date.now(); return; }
  if (pinStored() && !locked && !$('app').hidden && hiddenAt && Date.now() - hiddenAt > 60000) showLock();
  if (!L.demo && !locked) L.pull();
});
window.addEventListener('online', () => { L.flush(); setTimeout(() => L.pull(), 800); });
window.addEventListener('offline', () => { if (!L.demo) { L.setStatus('offline'); paintStatus(); } });

/* ---------- login ---------- */
function showAuth(msg) {
  $('app').hidden = true; $('fab').hidden = true; $('lockScreen').hidden = true;
  const s = $('authScreen'); s.hidden = false;
  s.innerHTML = '<div class="box"><h1>The Ledger</h1><div class="sub">Your private money diary</div>' +
    '<form id="au-form" novalidate><div style="margin-bottom:12px"><label for="au-email">Email</label><input id="au-email" type="email" autocomplete="email" required></div>' +
    '<div style="margin-bottom:12px"><label for="au-pass">Password (6+ characters)</label><input id="au-pass" type="password" autocomplete="current-password" required></div>' +
    '<div class="err" id="au-err">' + esc(msg || '') + '</div><div class="row"><button type="submit" id="au-in">Sign in</button><button type="button" class="ghost" id="au-up">Create account</button></div></form>' +
    '<p><button class="link" id="au-forgot" type="button">Forgot password?</button></p><div class="hint">First time here? Type an email and password, then press Create account.</div></div>';
  const err = t => { $('au-err').textContent = t; };
  const creds = () => {
    const email = $('au-email').value.trim(), password = $('au-pass').value;
    if (!/^\S+@\S+\.\S+$/.test(email)) { err('Enter a valid email address.'); return null; }
    if (password.length < 6) { err('Password must be at least 6 characters.'); return null; }
    err(''); return { email, password };
  };
  const busy = b => { $('au-in').disabled = b; $('au-up').disabled = b; };
  $('au-form').onsubmit = async e => {
    e.preventDefault(); const c = creds(); if (!c) return; busy(true);
    const r = await L.sb.auth.signInWithPassword(c); busy(false);
    if (r.error) return err(/confirm/i.test(r.error.message) ? 'Please confirm your email first (check your inbox), then sign in.' : r.error.message);
    onSession(r.data.session);
  };
  $('au-up').onclick = async () => {
    const c = creds(); if (!c) return; busy(true);
    const r = await L.sb.auth.signUp(c); busy(false);
    if (r.error) return err(r.error.message);
    if (r.data.session) onSession(r.data.session); else err('Account created. Check your email and click the confirmation link, then sign in here.');
  };
  $('au-forgot').onclick = async () => {
    const email = $('au-email').value.trim(); if (!/^\S+@\S+\.\S+$/.test(email)) return err('Type your email above first.');
    const r = await L.sb.auth.resetPasswordForEmail(email, { redirectTo: location.origin + location.pathname });
    err(r.error ? r.error.message : 'Password reset email sent. Click the link in it.');
  };
}
function promptNewPassword() {
  const m = L.modal('Choose a new password', '<label for="np-pass">New password (6+ characters)</label><input id="np-pass" type="password" autocomplete="new-password"><div class="err" id="np-err"></div><div class="foot"><span class="grow"></span><button id="np-ok" type="button">Save password</button></div>');
  m.querySelector('#np-ok').onclick = async () => {
    const p = m.querySelector('#np-pass').value; if (p.length < 6) { m.querySelector('#np-err').textContent = 'At least 6 characters.'; return; }
    const r = await L.sb.auth.updateUser({ password: p });
    if (r.error) m.querySelector('#np-err').textContent = r.error.message; else { L.close(); L.toast('Password updated'); }
  };
}
function onSession(session) {
  L.user = session.user; L.load(session.user.id);
  $('authScreen').hidden = true; $('authScreen').innerHTML = '';
  startApp();
}

/* ---------- start ---------- */
let started = false;
async function startApp() {
  if (started) return; started = true;
  $('demoTag').hidden = !L.demo; $('demoTag').textContent = 'Demo mode - data stays in this browser';
  if (pinStored()) { $('app').hidden = true; await showLock(); }
  $('app').hidden = false; $('fab').hidden = false;
  L.render();
  if (L.demo) L.ensureDefaults();
  else {
    L.subscribe();
    const ok = await L.pull();
    if (ok || (!L.S.settings.id && !L.S.accounts.length)) L.ensureDefaults();
  }
  L.runRecurring();
  L.render();
}
L.on('change', () => { if (!$('app').hidden && !(document.activeElement && document.activeElement.dataset && document.activeElement.dataset.f === 'q')) L.render(); else paintStatus(); });
L.on('status', paintStatus);
L.on('error', m => L.toast(m));

/* ---------- download / pick helpers ---------- */
function download(name, text, mime) {
  const u = URL.createObjectURL(new Blob([text], { type: mime })), a = document.createElement('a');
  a.href = u; a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 2000);
}
function pickFile(accept, cb) { const i = document.createElement('input'); i.type = 'file'; i.accept = accept; i.onchange = () => { if (i.files[0]) cb(i.files[0]); }; i.click(); }
const nameOf = id => (L.cat(id) || {}).name || '', accName = id => (L.acc(id) || {}).name || '';

/* ---------- export ---------- */
A.exportcsv = () => {
  const rows = [['Date', 'Type', 'Amount', 'Category', 'Account', 'To account', 'Note', 'Friend', 'Friend owes', 'Settled']];
  L.S.transactions.slice().sort((a, b) => a.date.localeCompare(b.date)).forEach(t => rows.push([t.date, L.TYPE_LABEL[t.type], t.amount, nameOf(t.category_id), accName(t.account_id), accName(t.to_account_id), t.note || '', t.split_with || '', t.owed_amount || '', t.split_with ? (t.settled ? 'yes' : 'no') : '']));
  download('ledger-' + L.today() + '.csv', '\uFEFF' + L.toCSV(rows), 'text/csv;charset=utf-8');
  L.toast('Exported ' + (rows.length - 1) + ' entries');
};
A.backup = () => {
  download('ledger-backup-' + L.today() + '.json', JSON.stringify({ app: 'ledger', version: 1, exported: new Date().toISOString(), data: L.S }, null, 1), 'application/json');
  L.toast('Backup downloaded');
};
A.restore = () => pickFile('.json,application/json', async f => {
  let d; try { d = JSON.parse(await f.text()); d = d.data || d; } catch (e) { return L.toast('That is not a valid backup file.'); }
  if (!Array.isArray(d.transactions)) return L.toast('That file does not look like a Ledger backup.');
  if (!(await L.ask('Merge ' + d.transactions.length + ' entries and all accounts/categories from this backup into your data? Existing items with the same id are overwritten; nothing is deleted.', 'Restore'))) return;
  L.replaceAll(d); L.toast('Backup restored');
});

/* ---------- import CSV ---------- */
function findCol(head, exact, partial, not) {
  let i = head.findIndex(h => exact.includes(h)); if (i >= 0) return i;
  return head.findIndex(h => partial.some(p => h.includes(p)) && !(not || []).some(n => h.includes(n)));
}
A.importcsv = () => pickFile('.csv,text/csv,text/plain', async f => {
  const rows = L.parseCSV(await f.text());
  if (rows.length < 2) return L.toast('That file has no data rows.');
  const head = rows[0].map(h => h.trim().toLowerCase());
  const ci = {
    date: findCol(head, ['date'], ['date']), amount: findCol(head, ['amount'], ['amount']),
    debit: findCol(head, ['dr', 'debit'], ['debit', 'withdrawal']), credit: findCol(head, ['cr', 'credit'], ['credit', 'deposit'], ['card']),
    type: findCol(head, ['type'], ['type']), cat: findCol(head, ['category'], ['category']),
    acc: findCol(head, ['account'], ['account'], ['to ']), note: findCol(head, ['note', 'description', 'narration', 'particulars', 'remarks', 'merchant'], ['descr', 'narrat', 'particular', 'remark', 'merchant', 'note'])
  };
  const hasDC = ci.debit >= 0 || ci.credit >= 0;
  if (ci.date < 0 || (ci.amount < 0 && !hasDC)) return L.toast('Could not find the columns. The first row must be a header with at least "Date" and "Amount" (or "Debit"/"Credit").');
  const sample = rows.slice(1, 4).map(r => '<div class="hint" style="margin:2px 0">' + esc((r[ci.date] || '') + ' | ' + (ci.note >= 0 ? r[ci.note] : '') + ' | ' + (ci.amount >= 0 ? r[ci.amount] : (r[ci.debit] || r[ci.credit] || ''))) + '</div>').join('');
  const m = L.modal('Import entries', '<p style="margin:0 0 8px"><b>' + (rows.length - 1) + '</b> rows found in <b>' + esc(f.name) + '</b>.</p>' + sample +
    '<div class="fgrid" style="margin-top:12px"><div class="full"><label for="im-acc">Put them in account</label><select id="im-acc">' + L.accOptions('') + '</select><div class="hint">If your file has an "Account" column matching an account name, that is used instead.</div></div>' +
    (hasDC || ci.type >= 0 ? '' : '<div class="full"><label for="im-mode">Amounts in this file are</label><select id="im-mode"><option value="neg">Bank style: negative = spent, positive = received</option><option value="pos">Card style: positive = spent, negative = refund/payment</option></select></div>') +
    '</div><div class="err" id="im-err"></div><div class="foot"><span class="grow"></span><button id="im-go" type="button">Import</button></div>');
  m.querySelector('#im-go').onclick = () => {
    const defAcc = m.querySelector('#im-acc').value; if (!defAcc) return void (m.querySelector('#im-err').textContent = 'Choose an account.');
    const mode = m.querySelector('#im-mode') ? m.querySelector('#im-mode').value : 'neg';
    const catByName = new Map(L.S.categories.map(c => [c.kind + ':' + c.name.toLowerCase(), c.id]));
    const accByName = new Map(L.S.accounts.map(a => [a.name.toLowerCase(), a.id]));
    const learned = new Map(); L.S.transactions.slice().sort((a, b) => (a.created_at || '').localeCompare(b.created_at || '')).forEach(t => { if (t.category_id && t.note) learned.set(t.type + ':' + t.note.trim().toLowerCase(), t.category_id); });
    const seen = new Set(L.S.transactions.map(t => [t.date, num(t.amount), (t.note || '').trim().toLowerCase(), t.account_id].join('|')));
    let added = 0, skipped = 0, dup = 0;
    for (let r = 1; r < rows.length; r++) {
      const row = rows[r], g = i => (i >= 0 ? (row[i] || '').trim() : '');
      const date = L.parseDateAny(g(ci.date)); let type = null, amt = null;
      if (hasDC && ci.amount < 0) {
        const dv = L.parseAmount(g(ci.debit)), cv = L.parseAmount(g(ci.credit));
        if (dv) { type = 'expense'; amt = Math.abs(dv); } else if (cv) { type = 'income'; amt = Math.abs(cv); }
      } else {
        const a = L.parseAmount(g(ci.amount));
        if (a !== null) {
          amt = Math.abs(a);
          if (ci.type >= 0) { const t = g(ci.type).toLowerCase(); type = /^(income|credit|cr|received)/.test(t) ? 'income' : /^invest/.test(t) ? 'investment' : /^(expense|debit|dr|spen)/.test(t) ? 'expense' : null; }
          else type = mode === 'neg' ? (a < 0 ? 'expense' : 'income') : (a < 0 ? 'income' : 'expense');
        }
      }
      if (!date || !type || !(amt > 0)) { skipped++; continue; }
      const note = g(ci.note).slice(0, 80) || null, accId = accByName.get(g(ci.acc).toLowerCase()) || defAcc;
      const key = [date, amt, (note || '').toLowerCase(), accId].join('|'); if (seen.has(key)) { dup++; continue; } seen.add(key);
      const cat = catByName.get(type + ':' + g(ci.cat).toLowerCase()) || (note ? learned.get(type + ':' + note.toLowerCase()) : null) || null;
      L.put('transactions', { type, amount: amt, date, category_id: cat, account_id: accId, to_account_id: null, note, split_with: null, owed_amount: 0, settled: false, receipt_path: null, recurring_id: null, loan_id: null }, { silent: true });
      added++;
    }
    L.changed(); L.close();
    L.toast('Imported ' + added + ' entries' + (dup ? ', ' + dup + ' duplicates skipped' : '') + (skipped ? ', ' + skipped + ' unreadable rows skipped' : ''));
  };
});

/* ---------- categories ---------- */
A.catadd = el => L.openCategory(null, el.dataset.id);
A.catedit = el => L.openCategory(L.cat(el.dataset.id));
L.openCategory = (c, kind) => {
  const d = Object.assign({ name: '', kind: kind || 'expense', color: '#7b2d26' }, c || {});
  const m = L.modal(c ? 'Edit category' : 'New category',
    '<div class="fgrid"><div class="full"><label for="c-name">Name</label><input id="c-name" maxlength="30" value="' + esc(d.name) + '"></div>' +
    '<div><label for="c-kind">Kind</label><select id="c-kind"' + (c ? ' disabled' : '') + '>' + ['expense', 'income', 'investment'].map(k => '<option value="' + k + '"' + (k === d.kind ? ' selected' : '') + '>' + L.TYPE_LABEL[k] + '</option>').join('') + '</select></div>' +
    '<div><label for="c-col">Colour</label><input id="c-col" type="color" value="' + esc(d.color) + '" style="padding:2px;height:38px"></div></div><div class="err" id="c-err"></div>' +
    '<div class="foot">' + (c ? '<button class="ghost" id="c-del" type="button">Delete</button>' : '') + '<span class="grow"></span><button id="c-save" type="button">Save</button></div>');
  m.querySelector('#c-save').onclick = () => {
    const name = m.querySelector('#c-name').value.trim(); if (!name) return void (m.querySelector('#c-err').textContent = 'Give it a name.');
    L.put('categories', Object.assign({ budget: 0 }, c || {}, { name, kind: m.querySelector('#c-kind').value, color: m.querySelector('#c-col').value })); L.close();
  };
  if (c) m.querySelector('#c-del').onclick = async () => {
    const n = L.S.transactions.filter(t => t.category_id === c.id).length; L.close();
    if (await L.ask('Delete "' + c.name + '"?' + (n ? ' ' + n + ' entries will become uncategorised.' : ''), 'Delete')) L.del('categories', c.id);
  };
};

/* ---------- PIN settings ---------- */
A.setpin = () => {
  const m = L.modal(pinStored() ? 'Change PIN' : 'Set a PIN', '<div class="fgrid"><div><label for="pn-1">New PIN (4-6 digits)</label><input id="pn-1" type="password" inputmode="numeric" maxlength="6" autocomplete="off"></div><div><label for="pn-2">Repeat PIN</label><input id="pn-2" type="password" inputmode="numeric" maxlength="6" autocomplete="off"></div></div><div class="err" id="pn-err"></div><div class="foot"><span class="grow"></span><button id="pn-ok" type="button">Save PIN</button></div>');
  m.querySelector('#pn-ok').onclick = async () => {
    const a = m.querySelector('#pn-1').value, b = m.querySelector('#pn-2').value;
    if (!/^\d{4,6}$/.test(a)) return void (m.querySelector('#pn-err').textContent = 'Use 4 to 6 digits.');
    if (a !== b) return void (m.querySelector('#pn-err').textContent = 'The two PINs differ.');
    localStorage.setItem('ledger:pin', await pinHash(a)); L.close(); L.toast('PIN set'); L.render();
  };
};
A.nopin = () => { localStorage.removeItem('ledger:pin'); L.toast('PIN removed'); L.render(); };
A.locknowx = () => {};
A.locknow = () => showLock();
A.syncnow = async () => { if (L.demo) return L.toast('Demo mode has nothing to sync.'); await L.flush(); const ok = await L.pull(); L.toast(ok ? 'Up to date' : 'Could not sync right now'); };
A.runrec = () => { const n = L.runRecurring(); L.toast(n ? n + ' recurring entr' + (n > 1 ? 'ies' : 'y') + ' added' : 'Nothing due'); };
A.signout = async () => {
  if (L.pending() && !(await L.ask(L.pending() + ' change(s) have not synced yet and will be lost if you sign out. Sign out anyway?', 'Sign out'))) return;
  if (L.sb) await L.sb.auth.signOut(); location.reload();
};

/* ---------- SETTINGS view ---------- */
L.views.settings = root => {
  const cats = [['expense', 'Spending categories'], ['income', 'Income categories'], ['investment', 'Investment categories']];
  const email = L.user && L.user.email;
  root.innerHTML = '<div class="layout single"><div>' +
    '<div class="card"><h2>Account</h2>' + (L.demo ? '<p style="margin:0">You are in <b>demo mode</b>: nothing is sent anywhere and data lives only in this browser. To sync between phone and computer, connect Supabase (see SETUP-GUIDE.md).</p>' :
      '<p style="margin:0 0 10px">Signed in as <b>' + esc(email || '') + '</b></p><div class="row wrapit"><button class="ghost" data-act="syncnow">Sync now</button><button class="ghost" data-act="signout">Sign out</button></div>') + '</div>' +
    '<div class="card"><h2>Appearance</h2><div class="seg"><button data-act="theme" class="' + (theme() === 'light' ? 'on' : '') + '"' + (theme() === 'light' ? ' disabled' : '') + '>Paper (light)</button><button data-act="theme" class="' + (theme() === 'dark' ? 'on' : '') + '"' + (theme() === 'dark' ? ' disabled' : '') + '>Night (dark)</button></div></div>' +
    '<div class="card"><h2>App lock</h2><p style="margin:0 0 10px">' + (pinStored() ? 'A PIN screen appears when you open the app or return after a minute away.' : 'Add a PIN screen on top of your login. Handy if someone borrows your phone.') + '</p><div class="row wrapit"><button class="ghost" data-act="setpin">' + (pinStored() ? 'Change PIN' : 'Set PIN') + '</button>' + (pinStored() ? '<button class="ghost" data-act="locknow">Lock now</button><button class="ghost" data-act="nopin">Remove PIN</button>' : '') + '</div></div>' +
    '<div class="card"><h2>Categories</h2>' + cats.map(k => '<h3>' + k[1] + '</h3>' + L.S.categories.filter(c => c.kind === k[0]).sort((a, b) => a.name.localeCompare(b.name)).map(c => '<div class="list-item"><i class="dot" style="--c:' + esc(c.color) + '"></i><span class="grow">' + esc(c.name) + '</span><button class="ghost sm" data-act="catedit" data-id="' + c.id + '">Edit</button></div>').join('') + '<button class="ghost sm" style="margin-top:8px" data-act="catadd" data-id="' + k[0] + '">+ Add</button>').join('') + '</div>' +
    '<div class="card"><h2>Your data</h2><div class="row wrapit"><button class="ghost" data-act="exportcsv">Export CSV</button><button class="ghost" data-act="importcsv">Import CSV</button><button class="ghost" data-act="backup">Backup (JSON)</button><button class="ghost" data-act="restore">Restore backup</button><button class="ghost" data-act="runrec">Run recurring now</button></div>' +
    '<div class="hint">CSV import accepts bank statements: a header row with Date, Description and Amount (or Debit / Credit). Duplicates are skipped.</div></div>' +
    '<div class="card"><h2>Install on your phone</h2><p style="margin:0">Android (Chrome): menu &rarr; <b>Install app</b> / <b>Add to Home screen</b>. iPhone (Safari): Share &rarr; <b>Add to Home Screen</b>. It then opens like a normal app and works offline; entries sync when you are back online.</p></div>' +
    '</div></div>';
};

/* ---------- boot ---------- */
async function boot() {
  applyTheme(theme());
  try {
    if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) navigator.serviceWorker.register('sw.js').catch(() => {});
    if (L.demo) { L.load(null); startApp(); return; }
    const session = await L.initAuth();
    L.sb.auth.onAuthStateChange((event) => {
      if (event === 'SIGNED_OUT') setTimeout(() => { if (started) location.reload(); else showAuth(); }, 0);
      else if (event === 'PASSWORD_RECOVERY') setTimeout(promptNewPassword, 400);
    });
    if (session) onSession(session); else showAuth();
  } catch (e) {
    console.error(e);
    const s = $('authScreen'); s.hidden = false;
    s.innerHTML = '<div class="box"><h1>The Ledger</h1><div class="err">' + esc(e.message || String(e)) + '</div><button onclick="location.reload()">Try again</button></div>';
  }
}
boot();
})();
