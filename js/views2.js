/* =====================================================================
   THE LEDGER - views part 2: Accounts (cards + balances) and Plan (limits, budgets,
   recurring, loans, goals, friends who owe you)
   ===================================================================== */
(function () {
'use strict';
const L = window.L, esc = L.esc, num = L.num, A = L.acts;
const fd = d => L.fmtDate(L.iso(d));
const val = (m, id) => m.querySelector('#' + id).value;
const rlh = (l, v, cls) => '<div class="rl"><span>' + l + '</span><span class="dots"></span><span class="num ' + (cls || '') + '">' + v + '</span></div>';
const typeName = { cash: 'Cash', bank: 'Bank account', upi: 'UPI / wallet app', wallet: 'Wallet', credit: 'Credit card' };

/* ---------- ACCOUNTS ---------- */
function cardHTML(a) {
  const c = L.cardInfo(a), warn = c.daysToDue !== undefined && c.dueAmount > 0 && c.daysToDue <= 3;
  let h = '<div class="acc" style="--c:' + esc(a.color) + '"><div class="head"><span class="nm">' + esc(a.name) + '</span><span class="badge">Credit card</span></div>' +
    '<div class="big num ' + (c.owed > 0 ? 'neg' : '') + '">' + L.inr(c.owed) + ' <small style="font-weight:400;font-size:13px">outstanding</small></div>';
  if (c.limit) h += L.pctBar(c.util, null, 'Used ' + Math.round(c.util * 100) + '% of ' + L.inr(c.limit), L.inr(c.avail) + ' available');
  if (a.statement_day) {
    h += rlh('Current cycle (' + fd(c.cycleStart) + ' - ' + fd(c.cycleEnd) + ')', L.inr(c.cycleSpend)) +
      rlh('Statement closes', fd(c.cycleEnd) + ' (' + (c.daysToStmt === 0 ? 'today' : 'in ' + c.daysToStmt + 'd') + ')') +
      rlh('Last statement bill (' + fd(c.lastStmt) + ')', L.inr(c.lastBill));
    if (c.dueDate) h += rlh('Payment due', fd(c.dueDate) + ' (' + (c.daysToDue < 0 ? 'overdue' : c.daysToDue === 0 ? 'today' : 'in ' + c.daysToDue + 'd') + ')', warn ? 'neg' : '') +
      rlh('Amount to pay', c.dueAmount > 0 ? L.inr(c.dueAmount) : 'Paid', warn ? 'neg' : (c.dueAmount > 0 ? '' : 'pos'));
  } else h += '<div class="hint">Add the statement and due dates (Edit) to see billing cycles and reminders.</div>';
  return h + '<div class="row wrapit" style="margin-top:12px"><button class="sm" data-act="paycard" data-id="' + a.id + '">Pay bill</button><button class="ghost sm" data-act="viewacc" data-id="' + a.id + '">Entries</button><button class="ghost sm" data-act="editacc" data-id="' + a.id + '">Edit</button></div></div>';
}
function plainHTML(a) {
  const b = L.balances().get(a.id) || 0;
  return '<div class="acc" style="--c:' + esc(a.color) + '"><div class="head"><span class="nm">' + esc(a.name) + '</span><span class="badge">' + typeName[a.type] + '</span></div><div class="big num ' + (b < 0 ? 'neg' : '') + '">' + L.inr(b) + '</div>' +
    '<div class="row wrapit" style="margin-top:10px"><button class="ghost sm" data-act="viewacc" data-id="' + a.id + '">Entries</button><button class="ghost sm" data-act="editacc" data-id="' + a.id + '">Edit</button></div></div>';
}
L.views.accounts = root => {
  const accs = L.S.accounts.filter(a => !a.archived), arch = L.S.accounts.filter(a => a.archived), bal = L.balances();
  const cards = accs.filter(a => a.type === 'credit'), others = accs.filter(a => a.type !== 'credit');
  const have = others.reduce((s, a) => s + (bal.get(a.id) || 0), 0), owed = cards.reduce((s, a) => s + L.cardInfo(a).owed, 0), friends = L.pendingOwed().reduce((s, t) => s + num(t.owed_amount), 0);
  root.innerHTML = '<div class="layout"><div><h2>Credit cards<span class="grow"></span><button class="sm" data-act="addacc" data-id="credit">+ Card</button></h2>' +
    (cards.length ? cards.map(cardHTML).join('') : '<div class="empty" style="margin-bottom:24px">No credit cards yet. Add one with its statement and due dates.</div>') +
    '<h2 style="margin-top:28px">Cash, bank &amp; UPI<span class="grow"></span><button class="sm" data-act="addacc" data-id="bank">+ Account</button></h2>' + others.map(plainHTML).join('') +
    (arch.length ? '<h3>Archived</h3>' + arch.map(a => '<div class="list-item"><span class="dot" style="--c:' + esc(a.color) + '"></span><span class="grow">' + esc(a.name) + '</span><button class="ghost sm" data-act="unarch" data-id="' + a.id + '">Restore</button></div>').join('') : '') +
    '</div><aside><section class="sec"><h2>Money snapshot</h2><div class="card">' + rlh('In cash &amp; bank', L.inr(have), have < 0 ? 'neg' : '') + rlh('Card dues', L.inr(-owed), owed > 0 ? 'neg' : '') + rlh('Friends owe you', L.inr(friends)) +
    '<div class="rl tot"><span>Net position</span><span class="dots"></span><span class="num ' + (have - owed + friends < 0 ? 'neg' : '') + '">' + L.inr(have - owed + friends) + '</span></div><div class="hint">Cash and bank balances minus card dues, plus what friends owe you. Investments are not counted.</div></div></section>' +
    '<section class="sec"><h2>Reminders</h2>' + L.slipsHTML() + '</section></aside></div>';
};
A.paycard = el => { const na = L.S.accounts.find(a => a.type !== 'credit' && !a.archived); L.openEntry(null, { type: 'card_payment', to_account_id: el.dataset.id, account_id: na ? na.id : '' }); };
A.viewacc = el => { L.ui.acc = el.dataset.id; L.ui.q = ''; L.ui.type = ''; L.ui.cat = ''; L.go('log'); };
A.addacc = el => L.openAccount(null, el.dataset.id);
A.editacc = el => L.openAccount(L.acc(el.dataset.id));
A.unarch = el => { const a = L.acc(el.dataset.id); a.archived = false; L.put('accounts', a); };
L.openAccount = (a, preType) => {
  const isEdit = !!a, d = Object.assign({ name: '', type: preType || 'bank', opening_balance: '', credit_limit: '', statement_day: '', due_day: '', color: preType === 'credit' ? '#7b2d26' : '#2f5d8a' }, a || {});
  const m = L.modal(isEdit ? 'Edit account' : 'New account',
    '<div class="fgrid"><div class="full"><label for="a-name">Name</label><input id="a-name" maxlength="40" placeholder="e.g. HDFC Credit Card" value="' + esc(d.name) + '"></div>' +
    '<div><label for="a-type">Type</label><select id="a-type">' + Object.keys(typeName).map(k => '<option value="' + k + '"' + (k === d.type ? ' selected' : '') + '>' + typeName[k] + '</option>').join('') + '</select></div>' +
    '<div><label for="a-color">Colour</label><input id="a-color" type="color" value="' + esc(d.color) + '" style="padding:2px;height:38px"></div>' +
    '<div class="full"><label for="a-open" id="a-openl">Current balance (&#8377;)</label><input id="a-open" type="number" inputmode="decimal" step="0.01" value="' + esc(d.opening_balance) + '" placeholder="0"><div class="hint" id="a-openh"></div></div>' +
    '<div class="cc full"><div class="fgrid" style="margin:0"><div><label for="a-lim">Credit limit (&#8377;)</label><input id="a-lim" type="number" inputmode="decimal" min="0" value="' + esc(d.credit_limit) + '"></div><div></div>' +
    '<div><label for="a-st">Statement day (1-31)</label><input id="a-st" type="number" inputmode="numeric" min="1" max="31" value="' + esc(d.statement_day) + '" placeholder="e.g. 15"></div>' +
    '<div><label for="a-due">Payment due day (1-31)</label><input id="a-due" type="number" inputmode="numeric" min="1" max="31" value="' + esc(d.due_day) + '" placeholder="e.g. 5"></div></div>' +
    '<div class="hint">Both days are printed on your card statement. Spend after the statement day goes into the next bill.</div></div></div>' +
    '<div class="err" id="a-err"></div><div class="foot">' + (isEdit ? '<button class="ghost" id="a-del" type="button">' + 'Delete / archive' + '</button>' : '') + '<span class="grow"></span><button id="a-save" type="button">Save</button></div>');
  const sync = () => { const cc = val(m, 'a-type') === 'credit'; m.querySelector('.cc').hidden = !cc; m.querySelector('#a-openl').textContent = cc ? 'Amount already owed on this card (\u20B9)' : 'Current balance (\u20B9)'; m.querySelector('#a-openh').textContent = cc ? 'Enter 0 if you are starting fresh. Past dues you want tracked go here.' : 'What this account holds right now. Entries you add change it from here.'; };
  m.querySelector('#a-type').onchange = sync; sync();
  m.querySelector('#a-save').onclick = () => {
    const name = val(m, 'a-name').trim(), type = val(m, 'a-type'), cc = type === 'credit', err = t => { m.querySelector('#a-err').textContent = t; };
    const st = Math.round(num(val(m, 'a-st'))), due = Math.round(num(val(m, 'a-due')));
    if (!name) return err('Give the account a name.');
    if (cc && ((st && (st < 1 || st > 31)) || (due && (due < 1 || due > 31)))) return err('Days must be between 1 and 31.');
    if (cc && !!st !== !!due) return err('Enter both the statement day and the due day (or leave both empty).');
    L.put('accounts', Object.assign({}, a || {}, { name, type, color: val(m, 'a-color'), opening_balance: num(val(m, 'a-open')), credit_limit: cc && num(val(m, 'a-lim')) > 0 ? num(val(m, 'a-lim')) : null, statement_day: cc && st ? st : null, due_day: cc && due ? due : null, archived: a ? a.archived : false }));
    L.close(); L.toast('Account saved');
  };
  if (isEdit) m.querySelector('#a-del').onclick = async () => {
    const used = L.S.transactions.some(t => t.account_id === a.id || t.to_account_id === a.id);
    if (used || L.S.recurring.some(r => r.account_id === a.id)) {
      L.close(); if (await L.ask('"' + a.name + '" has entries, so it cannot be deleted. Archive it instead? It will be hidden but its history stays.', 'Archive')) { a.archived = true; L.put('accounts', a); }
    } else { L.close(); if (await L.ask('Delete "' + a.name + '"?', 'Delete')) L.del('accounts', a.id); }
  };
};

/* ---------- PLAN ---------- */
function recHTML(r) {
  const c = L.cat(r.category_id), a = L.acc(r.account_id);
  return '<div class="list-item" style="opacity:' + (r.active ? 1 : .55) + '"><i class="dot" style="--c:' + esc(c ? c.color : '#7a6850') + '"></i><div class="grow"><b>' + esc(r.note || (c ? c.name : 'Recurring')) + '</b><div class="hint" style="margin:0">' + L.TYPE_LABEL[r.type] + ' &middot; day ' + r.day_of_month + ' &middot; ' + esc(a ? a.name : '?') + (r.loan_id ? ' &middot; EMI' : '') + '</div></div><b class="num">' + L.inr(r.amount) + '</b>' +
    '<button class="ghost sm" data-act="rectog" data-id="' + r.id + '">' + (r.active ? 'Pause' : 'Resume') + '</button><button class="ghost sm" data-act="recedit" data-id="' + r.id + '">Edit</button><button class="x" data-act="recdel" data-id="' + r.id + '" aria-label="Delete">&times;</button></div>';
}
L.views.plan = root => {
  const s = L.set(), mk = L.today().slice(0, 7), st = L.monthStats(mk);
  const exp = L.S.categories.filter(c => c.kind === 'expense').sort((a, b) => a.name.localeCompare(b.name));
  const owed = L.pendingOwed(), byF = {}; owed.forEach(t => { (byF[t.split_with] = byF[t.split_with] || []).push(t); });
  root.innerHTML = '<div class="layout"><div>' +
    '<div class="card"><h2>Monthly targets</h2><div class="fgrid"><div class="full"><label for="p-lim">Monthly spending limit (&#8377;)</label><input id="p-lim" type="number" inputmode="decimal" min="0" value="' + (s.monthly_limit || '') + '" placeholder="e.g. 40000"></div>' +
    '<div><label for="p-inc">Expected salary / month (&#8377;)</label><input id="p-inc" type="number" inputmode="decimal" min="0" value="' + (s.income_target || '') + '"></div>' +
    '<div><label for="p-inv">Invest per month (&#8377;)</label><input id="p-inv" type="number" inputmode="decimal" min="0" value="' + (s.invest_target || '') + '"></div></div><button data-act="savetargets">Save targets</button>' +
    (s.income_target > 0 || s.invest_target > 0 ? '<div style="margin-top:14px">' + (s.income_target > 0 ? '<div class="barlabel"><span>Income this month</span><span>' + L.inr(st.income) + ' / ' + L.inr(s.income_target) + '</span></div>' + L.pctBar(st.income / s.income_target, null, '', '').replace(/ warn| over/, '') : '') +
      (s.invest_target > 0 ? '<div class="barlabel" style="margin-top:8px"><span>Invested this month</span><span>' + L.inr(st.invest) + ' / ' + L.inr(s.invest_target) + '</span></div>' + L.pctBar(st.invest / s.invest_target, null, '', '').replace(/ warn| over/, '') : '') + '</div>' : '') + '</div>' +
    '<div class="card"><h2>Category budgets</h2><div class="hint" style="margin:0 0 10px">Leave 0 for no budget. You get a warning on the Log screen when you go over.</div>' +
    exp.map(c => '<div class="list-item"><i class="dot" style="--c:' + esc(c.color) + '"></i><span class="grow">' + esc(c.name) + '</span><span class="hint" style="margin:0">' + L.inr(st.byCat.get(c.id) || 0) + ' spent</span><input type="number" inputmode="decimal" min="0" style="width:110px" data-budget="' + c.id + '" value="' + (num(c.budget) || '') + '" placeholder="0" aria-label="Budget for ' + esc(c.name) + '"></div>').join('') +
    '<div style="margin-top:12px"><button data-act="savebudgets">Save budgets</button></div></div>' +
    '<div class="card"><h2>Recurring entries<span class="grow"></span><button class="sm" data-act="recadd">+ Add</button></h2><div class="hint" style="margin:0 0 6px">Rent, salary, SIPs, subscriptions. They are added automatically on their day, even if you open the app late.</div>' +
    (L.S.recurring.length ? L.S.recurring.slice().sort((a, b) => a.day_of_month - b.day_of_month).map(recHTML).join('') : '<div class="empty">None yet.</div>') + '</div>' +
    '<div class="card"><h2>Loans &amp; EMIs<span class="grow"></span><button class="sm" data-act="loanadd">+ Add</button></h2>' +
    (L.S.loans.length ? L.S.loans.map(l => { const i = L.loanInfo(l); return '<div class="list-item" style="display:block"><div class="row"><b class="grow">' + esc(l.name) + '</b><b class="num">' + L.inr(l.emi) + '/mo</b><button class="x" data-act="loandel" data-id="' + l.id + '" aria-label="Delete">&times;</button></div>' + L.pctBar(i.pct, null, i.paid + ' of ' + (l.tenure_months) + ' EMIs paid', L.inr(i.remaining) + ' left &middot; ends ' + L.fmtDateY(i.end)) + '</div>'; }).join('') : '<div class="empty">No loans. Adding one creates the monthly EMI entry for you.</div>') + '</div>' +
    '</div><aside>' +
    '<section class="sec"><h2>Savings goals<span class="grow"></span><button class="sm" data-act="goaladd">+ Goal</button></h2>' +
    (L.S.goals.length ? L.S.goals.map(g => { const p = num(g.target) ? num(g.saved) / g.target : 0; return '<div class="acc" style="--c:' + esc(g.color) + '"><div class="head"><span class="nm">' + esc(g.name) + '</span><span class="num">' + Math.round(p * 100) + '%</span></div>' + L.pctBar(Math.min(p, 1), null, L.inr(g.saved) + ' of ' + L.inr(g.target), g.deadline ? 'by ' + L.fmtDateY(g.deadline) : '').replace(/ warn| over/, '') + '<div class="row wrapit" style="margin-top:8px"><button class="sm" data-act="goaladd$" data-id="' + g.id + '">+ Add money</button><button class="ghost sm" data-act="goaledit" data-id="' + g.id + '">Edit</button></div></div>'; }).join('') : '<div class="empty">Save for something: a trip, a phone, an emergency fund.</div>') + '</section>' +
    '<section class="sec"><h2>Friends owe you</h2>' + (Object.keys(byF).length ? Object.keys(byF).map(f => { const sum = byF[f].reduce((x, t) => x + num(t.owed_amount), 0); return '<div class="list-item"><div class="grow"><b>' + esc(f) + '</b><div class="hint" style="margin:0">' + byF[f].length + ' shared expense(s)</div></div><b class="num">' + L.inr(sum) + '</b><button class="sm" data-act="settle" data-id="' + esc(f) + '">Settled</button></div>'; }).join('') : '<div class="empty">No pending shared expenses. Add a friend\'s name and their share when logging an expense.</div>') + '</section></aside></div>';
};
A.savetargets = () => { const g = id => Math.max(0, num(L.$(id).value)); L.setSettings({ monthly_limit: g('p-lim'), income_target: g('p-inc'), invest_target: g('p-inv') }); L.toast('Targets saved'); };
A.savebudgets = () => { document.querySelectorAll('[data-budget]').forEach(i => { const c = L.cat(i.dataset.budget), v = Math.max(0, num(i.value)); if (c && num(c.budget) !== v) L.put('categories', Object.assign({}, c, { budget: v }), { silent: true }); }); L.changed(); L.toast('Budgets saved'); };

A.rectog = el => { const r = L.S.recurring.find(x => x.id === el.dataset.id); r.active = !r.active; L.put('recurring', r); };
A.recdel = async el => { if (await L.ask('Delete this recurring entry? Entries already added stay.', 'Delete')) L.del('recurring', el.dataset.id); };
A.recadd = () => L.openRecurring(null);
A.recedit = el => L.openRecurring(L.S.recurring.find(x => x.id === el.dataset.id));
L.openRecurring = r => {
  const d = Object.assign({ type: 'expense', amount: '', category_id: '', account_id: (L.S.accounts[0] || {}).id, note: '', day_of_month: new Date().getDate(), start_date: L.today(), remind: true }, r || {});
  const m = L.modal(r ? 'Edit recurring entry' : 'New recurring entry',
    '<div class="fgrid"><div><label for="r-type">Type</label><select id="r-type">' + ['expense', 'income', 'investment'].map(t => '<option value="' + t + '"' + (t === d.type ? ' selected' : '') + '>' + L.TYPE_LABEL[t] + '</option>').join('') + '</select></div>' +
    '<div><label for="r-amt">Amount (&#8377;)</label><input id="r-amt" type="number" inputmode="decimal" min="0" step="0.01" value="' + esc(d.amount) + '"></div>' +
    '<div class="full"><label for="r-cat">Category</label><select id="r-cat"></select></div>' +
    '<div><label for="r-acc">Account</label><select id="r-acc">' + L.accOptions(d.account_id) + '</select></div>' +
    '<div><label for="r-day">Day of month (1-31)</label><input id="r-day" type="number" inputmode="numeric" min="1" max="31" value="' + d.day_of_month + '"></div>' +
    '<div class="full"><label for="r-note">Name</label><input id="r-note" maxlength="60" placeholder="e.g. Rent, Netflix, Salary, SIP" value="' + esc(d.note || '') + '"></div>' +
    (r ? '' : '<div class="full"><label for="r-start">Start from</label><input id="r-start" type="date" value="' + d.start_date + '"><div class="hint">Past months from this date are added now. Use today if you only want future ones.</div></div>') +
    '<div class="full"><label style="display:flex;gap:8px;align-items:center;font-variant:normal;letter-spacing:0"><input type="checkbox" id="r-rem"' + (d.remind ? ' checked' : '') + '> Remind me a few days before</label></div></div>' +
    '<div class="err" id="r-err"></div><div class="foot"><span class="grow"></span><button id="r-save" type="button">Save</button></div>');
  const fillCat = () => { m.querySelector('#r-cat').innerHTML = L.catOptions(val(m, 'r-type'), d.category_id, '(none)'); };
  m.querySelector('#r-type').onchange = fillCat; fillCat();
  m.querySelector('#r-save').onclick = () => {
    const amount = Math.round(num(val(m, 'r-amt')) * 100) / 100, day = Math.round(num(val(m, 'r-day')));
    if (!(amount > 0)) return void (m.querySelector('#r-err').textContent = 'Enter an amount.');
    if (day < 1 || day > 31) return void (m.querySelector('#r-err').textContent = 'Day must be 1-31.');
    if (!val(m, 'r-acc')) return void (m.querySelector('#r-err').textContent = 'Choose an account.');
    const start = r ? r.start_date : (val(m, 'r-start') || L.today());
    L.put('recurring', Object.assign({}, r || { last_run: null, active: true, loan_id: null }, { type: val(m, 'r-type'), amount, category_id: val(m, 'r-cat') || null, account_id: val(m, 'r-acc'), note: val(m, 'r-note').trim() || null, day_of_month: day, start_date: start, remind: m.querySelector('#r-rem').checked }));
    L.close(); const n = L.runRecurring(); L.toast('Saved' + (n ? ' - ' + n + ' entr' + (n > 1 ? 'ies' : 'y') + ' added' : ''));
  };
};

/* loans */
A.loanadd = () => {
  const ec = L.S.categories.find(c => c.name === 'EMI & Loans' && c.kind === 'expense');
  const m = L.modal('New loan / EMI',
    '<div class="fgrid"><div class="full"><label for="l-name">Loan name</label><input id="l-name" maxlength="50" placeholder="e.g. Car loan"></div>' +
    '<div><label for="l-emi">Monthly EMI (&#8377;)</label><input id="l-emi" type="number" inputmode="decimal" min="0" step="0.01"></div><div><label for="l-ten">Total EMIs (months)</label><input id="l-ten" type="number" inputmode="numeric" min="1" value="12"></div>' +
    '<div><label for="l-prin">Loan amount (&#8377;, optional)</label><input id="l-prin" type="number" inputmode="decimal" min="0"></div><div><label for="l-day">EMI day of month</label><input id="l-day" type="number" inputmode="numeric" min="1" max="31" value="5"></div>' +
    '<div><label for="l-start">First EMI date</label><input id="l-start" type="date" value="' + L.today() + '"></div><div><label for="l-acc">Paid from</label><select id="l-acc">' + L.accOptions('') + '</select></div>' +
    '<div class="full"><label style="display:flex;gap:8px;align-items:center;font-variant:normal;letter-spacing:0"><input type="checkbox" id="l-past"> Also add EMIs from the first EMI date up to today (past ones)</label><div class="hint">Leave unticked if the loan started before you began using this app. Progress is still calculated from dates.</div></div></div>' +
    '<div class="err" id="l-err"></div><div class="foot"><span class="grow"></span><button id="l-save" type="button">Save loan</button></div>');
  m.querySelector('#l-save').onclick = () => {
    const name = val(m, 'l-name').trim(), emi = num(val(m, 'l-emi')), ten = Math.round(num(val(m, 'l-ten'))), day = Math.round(num(val(m, 'l-day'))), start = val(m, 'l-start'), err = t => { m.querySelector('#l-err').textContent = t; };
    if (!name) return err('Give the loan a name.'); if (!(emi > 0)) return err('Enter the monthly EMI.'); if (!(ten >= 1)) return err('Enter the number of EMIs.'); if (day < 1 || day > 31) return err('Day must be 1-31.'); if (!start) return err('Pick the first EMI date.'); if (!val(m, 'l-acc')) return err('Choose an account.');
    const loan = L.put('loans', { name, principal: num(val(m, 'l-prin')), emi, tenure_months: ten, start_date: start, emi_day: day, account_id: val(m, 'l-acc') }, { silent: true });
    const past = m.querySelector('#l-past').checked;
    L.put('recurring', { type: 'expense', amount: emi, category_id: ec ? ec.id : null, account_id: val(m, 'l-acc'), note: name + ' EMI', day_of_month: day, start_date: past ? start : L.today(), last_run: null, active: true, remind: true, loan_id: loan.id }, { silent: true });
    L.close(); const n = L.runRecurring(); L.toast('Loan added' + (n ? ' - ' + n + ' EMI entr' + (n > 1 ? 'ies' : 'y') + ' recorded' : ''));
  };
};
A.loandel = async el => {
  if (!(await L.ask('Delete this loan and its recurring EMI? Entries already added stay.', 'Delete'))) return;
  L.S.recurring.filter(r => r.loan_id === el.dataset.id).forEach(r => L.del('recurring', r.id, { silent: true })); L.del('loans', el.dataset.id);
};

/* goals */
A.goaladd = () => L.openGoal(null);
A.goaledit = el => L.openGoal(L.S.goals.find(g => g.id === el.dataset.id));
L.openGoal = g => {
  const d = Object.assign({ name: '', target: '', saved: '', deadline: '', color: '#3e7d4f' }, g || {});
  const m = L.modal(g ? 'Edit goal' : 'New goal', '<div class="fgrid"><div class="full"><label for="g-name">Goal</label><input id="g-name" maxlength="50" placeholder="e.g. Goa trip" value="' + esc(d.name) + '"></div><div><label for="g-tar">Target (&#8377;)</label><input id="g-tar" type="number" inputmode="decimal" min="0" value="' + esc(d.target) + '"></div><div><label for="g-sav">Saved so far (&#8377;)</label><input id="g-sav" type="number" inputmode="decimal" min="0" value="' + esc(d.saved) + '"></div><div><label for="g-dl">Deadline (optional)</label><input id="g-dl" type="date" value="' + esc(d.deadline || '') + '"></div><div><label for="g-col">Colour</label><input id="g-col" type="color" value="' + esc(d.color) + '" style="padding:2px;height:38px"></div></div><div class="err" id="g-err"></div><div class="foot">' + (g ? '<button class="ghost" id="g-del" type="button">Delete</button>' : '') + '<span class="grow"></span><button id="g-save" type="button">Save</button></div>');
  m.querySelector('#g-save').onclick = () => {
    const name = val(m, 'g-name').trim(), target = num(val(m, 'g-tar'));
    if (!name) return void (m.querySelector('#g-err').textContent = 'Give the goal a name.'); if (!(target > 0)) return void (m.querySelector('#g-err').textContent = 'Enter a target amount.');
    L.put('goals', Object.assign({}, g || {}, { name, target, saved: num(val(m, 'g-sav')), deadline: val(m, 'g-dl') || null, color: val(m, 'g-col') })); L.close();
  };
  if (g) m.querySelector('#g-del').onclick = async () => { L.close(); if (await L.ask('Delete goal "' + g.name + '"?', 'Delete')) L.del('goals', g.id); };
};
A['goaladd$'] = el => {
  const g = L.S.goals.find(x => x.id === el.dataset.id);
  const m = L.modal('Add to "' + g.name + '"', '<label for="ga-amt">Amount to add (&#8377;)</label><input id="ga-amt" type="number" inputmode="decimal" min="0" step="0.01"><div class="foot"><span class="grow"></span><button id="ga-ok" type="button">Add</button></div>');
  setTimeout(() => m.querySelector('#ga-amt').focus(), 50);
  m.querySelector('#ga-ok').onclick = () => { const v = num(val(m, 'ga-amt')); if (!(v > 0)) return; g.saved = num(g.saved) + v; L.put('goals', g); L.close(); L.toast(g.saved >= g.target ? 'Goal reached!' : 'Added ' + L.inr(v)); };
};

/* friends */
A.settle = el => {
  const f = el.dataset.id, list = L.pendingOwed().filter(t => t.split_with === f), sum = list.reduce((x, t) => x + num(t.owed_amount), 0);
  const nc = L.S.accounts.find(a => a.type !== 'credit' && !a.archived);
  const m = L.modal('Settle with ' + f, '<p style="margin:0 0 10px">' + esc(f) + ' pays you <b>' + L.inr(sum) + '</b> for ' + list.length + ' shared expense(s).</p><label for="s-acc">Money received in</label><select id="s-acc">' + L.accOptions(nc ? nc.id : '', a => a.type !== 'credit') + '</select><div class="foot"><span class="grow"></span><button id="s-ok" type="button">Mark settled</button></div>');
  m.querySelector('#s-ok').onclick = () => {
    const acc = val(m, 's-acc'); if (!acc) return;
    list.forEach(t => { t.settled = true; L.put('transactions', t, { silent: true }); });
    L.put('transactions', { type: 'settle', amount: sum, date: L.today(), category_id: null, account_id: acc, to_account_id: null, note: 'Settled: ' + f, split_with: f, owed_amount: 0, settled: true, receipt_path: null, recurring_id: null, loan_id: null });
    L.close(); L.toast(f + ' settled ' + L.inr(sum));
  };
};
})();
