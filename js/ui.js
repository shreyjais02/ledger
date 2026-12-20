/* =====================================================================
   THE LEDGER - shared UI helpers: modal, toast, confirm, and the Add/Edit entry form
   ===================================================================== */
(function () {
'use strict';
const L = window.L, $ = L.$, esc = L.esc, num = L.num;

/* ---------- modal ---------- */
let bg = null, onClose = null;
function onEsc(e) { if (e.key === 'Escape') L.close(); }
L.close = () => {
  if (!bg) return;
  bg.remove(); bg = null; document.removeEventListener('keydown', onEsc);
  if (onClose) { const f = onClose; onClose = null; f(); }
};
L.modal = (title, html, closeCb) => {
  L.close(); onClose = closeCb || null;
  bg = document.createElement('div'); bg.className = 'modal-bg';
  bg.innerHTML = '<div class="modal" role="dialog" aria-modal="true"><h2>' + esc(title) + '<span class="grow"></span><button class="x" type="button" data-close aria-label="Close">&times;</button></h2>' + html + '</div>';
  bg.addEventListener('mousedown', e => { if (e.target === bg) L.close(); });
  bg.querySelector('[data-close]').onclick = L.close;
  document.body.appendChild(bg); document.addEventListener('keydown', onEsc);
  return bg.querySelector('.modal');
};
L.ask = (msg, ok) => new Promise(res => {
  const m = L.modal('Please confirm', '<p style="margin:0 0 6px">' + esc(msg) + '</p><div class="foot"><span class="grow"></span><button class="ghost" data-no type="button">Cancel</button><button data-yes type="button">' + esc(ok || 'OK') + '</button></div>', () => res(false));
  m.querySelector('[data-no]').onclick = () => L.close();
  m.querySelector('[data-yes]').onclick = () => { onClose = null; L.close(); res(true); };
});

/* ---------- toast ---------- */
let tt = null;
L.toast = (msg, label, fn) => {
  if (tt) { tt.el.remove(); clearTimeout(tt.t); }
  const el = document.createElement('div'); el.className = 'toast'; el.setAttribute('role', 'status');
  el.innerHTML = '<span>' + esc(msg) + '</span>' + (fn ? '<button type="button">' + esc(label || 'Undo') + '</button>' : '');
  if (fn) el.querySelector('button').onclick = () => { fn(); el.remove(); };
  document.body.appendChild(el);
  tt = { el, t: setTimeout(() => el.remove(), fn ? 7000 : 3200) };
};

/* ---------- option helpers ---------- */
L.accOptions = (sel, filter) => L.S.accounts.filter(a => (!a.archived || a.id === sel) && (!filter || filter(a)))
  .map(a => '<option value="' + a.id + '"' + (a.id === sel ? ' selected' : '') + '>' + esc(a.name) + '</option>').join('');
L.catOptions = (kind, sel, blank) => (blank ? '<option value="">' + esc(blank) + '</option>' : '') +
  L.S.categories.filter(c => c.kind === kind || c.id === sel).sort((a, b) => a.name.localeCompare(b.name))
    .map(c => '<option value="' + c.id + '"' + (c.id === sel ? ' selected' : '') + '>' + esc(c.name) + '</option>').join('');
L.TYPE_LABEL = { expense: 'Expense', income: 'Income', investment: 'Investment', transfer: 'Transfer', card_payment: 'Card payment', settle: 'Settled' };

/* ---------- receipts ---------- */
function shrink(file) {
  return new Promise((res, rej) => {
    const img = new Image(), u = URL.createObjectURL(file);
    img.onload = () => {
      const s = Math.min(1, 1280 / Math.max(img.width, img.height)), c = document.createElement('canvas');
      c.width = Math.round(img.width * s); c.height = Math.round(img.height * s);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(u);
      c.toBlob(b => b ? res(b) : rej(new Error('Could not process image')), 'image/jpeg', .8);
    };
    img.onerror = () => rej(new Error('Could not read that image'));
    img.src = u;
  });
}
L.uploadReceipt = async file => {
  if (L.demo || !L.sb) throw new Error('Receipt photos need Supabase (not available in demo mode).');
  if (!navigator.onLine) throw new Error('You are offline - receipt photos need internet.');
  const blob = await shrink(file), path = L.uid + '/' + L.uuid() + '.jpg';
  const r = await L.sb.storage.from('receipts').upload(path, blob, { contentType: 'image/jpeg' });
  if (r.error) throw r.error;
  return path;
};
L.viewReceipt = async path => {
  if (!L.sb) return;
  const w = window.open('', '_blank');
  const r = await L.sb.storage.from('receipts').createSignedUrl(path, 300);
  if (r.error) { if (w) w.close(); L.toast('Could not open receipt: ' + r.error.message); return; }
  if (w) w.location = r.data.signedUrl; else location.href = r.data.signedUrl;
};

/* ---------- delete with undo ---------- */
L.deleteTx = t => {
  const copy = JSON.parse(JSON.stringify(t));
  L.del('transactions', t.id);
  L.toast('Entry deleted', 'Undo', () => L.put('transactions', copy));
};

/* ---------- repeat last entry / one-tap favourites ---------- */
const byNewest = (a, b) => (b.created_at || '').localeCompare(a.created_at || '');
L.repeatLast = () => {
  const last = L.S.transactions.filter(t => ['expense', 'income', 'investment'].includes(t.type) && !t.recurring_id).sort(byNewest)[0];
  if (!last) { L.toast('Nothing to repeat yet.'); return; }
  const c = Object.assign({}, last, { id: undefined, created_at: undefined, date: L.today(), settled: false, receipt_path: null });
  const row = L.put('transactions', c);
  L.toast('Repeated: ' + (last.note || L.TYPE_LABEL[last.type]) + ' ' + L.inr(last.amount), 'Undo', () => L.del('transactions', row.id));
};
L.useTemplate = tp => {
  if (!L.acc(tp.account_id)) { L.toast('That favourite uses an account that no longer exists.'); return; }
  const row = L.put('transactions', { type: tp.type || 'expense', amount: tp.amount, date: L.today(), category_id: tp.category_id || null, account_id: tp.account_id, to_account_id: null, note: tp.name, split_with: null, owed_amount: 0, settled: false, receipt_path: null, recurring_id: null, loan_id: null });
  L.toast('Added: ' + tp.name + ' ' + L.inr(tp.amount), 'Undo', () => L.del('transactions', row.id));
};

/* ---------- the Add / Edit entry form ---------- */
L.openEntry = (tx, preset) => {
  const isEdit = !!(tx && tx.id);
  if (isEdit && tx.type === 'settle') { L.toast('Settlements are managed from Plan > Friends owe you.'); return; }
  if (!L.S.accounts.length) { L.toast('Add an account first (Accounts tab).'); return; }
  const lastAcc = localStorage.getItem('ledger:lastAcc');
  const d = Object.assign({ type: 'expense', amount: '', date: L.today(), category_id: '', account_id: L.acc(lastAcc) ? lastAcc : L.S.accounts[0].id, to_account_id: '', note: '', split_with: '', owed_amount: '', receipt_path: null }, preset || {}, isEdit ? tx : {});
  let type = d.type, catTouched = isEdit, newReceipt = null, dropReceipt = false;
  const notes = [...new Set(L.S.transactions.slice().sort(byNewest).map(t => (t.note || '').trim()).filter(Boolean))].slice(0, 150);
  const tpl = L.set().templates || [];

  const html =
    (!isEdit && tpl.length ? '<div class="chips">' + tpl.map((p, i) => '<button type="button" class="ghost sm" data-tpl="' + i + '">' + esc(p.name) + ' ' + L.inrShort(p.amount) + '</button>').join('') + '</div>' : '') +
    '<div class="seg" id="ef-type">' + ['expense', 'income', 'investment', 'transfer', 'card_payment'].map(t => '<button type="button" data-t="' + t + '">' + ({ expense: 'Expense', income: 'Income', investment: 'Invest', transfer: 'Transfer', card_payment: 'Pay card' })[t] + '</button>').join('') + '</div>' +
    '<div class="fgrid" style="margin-top:14px">' +
    '<div><label for="ef-amt">Amount (&#8377;)</label><input id="ef-amt" type="number" inputmode="decimal" step="0.01" min="0" placeholder="0" value="' + esc(d.amount) + '"></div>' +
    '<div><label for="ef-date">Date</label><input id="ef-date" type="date" value="' + esc(String(d.date).slice(0, 10)) + '"></div>' +
    '<div class="full" id="ef-catw"><label for="ef-cat">Category</label><select id="ef-cat"></select></div>' +
    '<div id="ef-accw"><label for="ef-acc" id="ef-acclbl">Paid from</label><select id="ef-acc"></select></div>' +
    '<div id="ef-toaccw"><label for="ef-toacc" id="ef-toacclbl">To</label><select id="ef-toacc"></select></div>' +
    '<div class="full"><label for="ef-note">Note / merchant</label><input id="ef-note" list="ef-notes" maxlength="80" autocomplete="off" placeholder="e.g. Swiggy, Rent, Salary" value="' + esc(d.note || '') + '"><datalist id="ef-notes">' + notes.map(n => '<option value="' + esc(n) + '">').join('') + '</datalist></div>' +
    '<div class="full" id="ef-splitw"><label>Shared with a friend? (optional)</label><div class="row"><input id="ef-friend" placeholder="Friend\'s name" maxlength="40" value="' + esc(d.split_with || '') + '"><input id="ef-owed" type="number" inputmode="decimal" step="0.01" min="0" placeholder="They owe you &#8377;" value="' + (num(d.owed_amount) || '') + '"><button type="button" class="ghost sm" id="ef-half">Half</button></div>' +
    '<div class="hint">Only your own share counts as your spending. Mark it settled later in Plan.</div></div>' +
    '<div class="full" id="ef-recw"><label style="display:flex;gap:8px;align-items:center;font-variant:normal;letter-spacing:0"><input type="checkbox" id="ef-rec"> Repeat every month on this day (rent, SIP, subscription, salary...)</label></div>' +
    '<div class="full" id="ef-rcpw"><label>Receipt photo (optional)</label><input id="ef-rcp" type="file" accept="image/*"><div id="ef-rcpnow"></div></div>' +
    '</div><div class="err" id="ef-err"></div>' +
    '<div class="foot">' + (isEdit ? '<button type="button" class="ghost" id="ef-del">Delete</button>' : '<button type="button" class="ghost" id="ef-save-another">Save &amp; add another</button>') +
    '<span class="grow"></span><button type="button" class="ghost" id="ef-tplsave" title="Save as a one-tap favourite">&#9733; Favourite</button><button type="button" id="ef-save">' + (isEdit ? 'Update' : 'Save') + '</button></div>';

  const m = L.modal(isEdit ? 'Edit entry' : 'New entry', html);
  const q = id => m.querySelector('#' + id), err = msg => { q('ef-err').textContent = msg || ''; };

  function setType(t) {
    type = t;
    m.querySelectorAll('#ef-type button').forEach(b => b.classList.toggle('on', b.dataset.t === t));
    const isCat = ['expense', 'income', 'investment'].includes(t);
    q('ef-catw').hidden = !isCat;
    if (isCat) q('ef-cat').innerHTML = L.catOptions(t, t === d.type ? d.category_id : '', '(none)');
    const nonCredit = a => a.type !== 'credit';
    const sel = q('ef-acc').value || d.account_id;
    q('ef-acc').innerHTML = L.accOptions(sel, t === 'income' || t === 'transfer' || t === 'card_payment' ? nonCredit : null);
    q('ef-acclbl').textContent = ({ expense: 'Paid from', income: 'Received in', investment: 'Paid from', transfer: 'From', card_payment: 'Paid from' })[t];
    const two = t === 'transfer' || t === 'card_payment';
    q('ef-toaccw').hidden = !two;
    if (two) { q('ef-toacc').innerHTML = L.accOptions(d.to_account_id, t === 'card_payment' ? (a => a.type === 'credit') : (a => a.type !== 'credit')); q('ef-toacclbl').textContent = t === 'card_payment' ? 'Credit card' : 'To'; }
    q('ef-splitw').hidden = t !== 'expense';
    q('ef-recw').hidden = isEdit || !isCat;
    q('ef-rcpw').hidden = t !== 'expense';
    if (t === 'card_payment' && !q('ef-amt').value) {
      const a = L.acc(q('ef-toacc').value);
      if (a) { const c = L.cardInfo(a); if (c.dueAmount > 0) q('ef-amt').value = c.dueAmount; else if (c.owed > 0) q('ef-amt').value = c.owed; }
    }
  }
  function showReceipt() {
    const p = dropReceipt ? null : d.receipt_path;
    q('ef-rcpnow').innerHTML = p ? '<div class="hint"><button type="button" class="link" id="ef-rview">View current receipt</button> &middot; <button type="button" class="link" id="ef-rdrop">Remove</button></div>' : '';
    if (p) { q('ef-rview').onclick = () => L.viewReceipt(p); q('ef-rdrop').onclick = () => { dropReceipt = true; showReceipt(); }; }
  }
  m.querySelectorAll('#ef-type button').forEach(b => b.onclick = () => setType(b.dataset.t));
  q('ef-toacc').onchange = () => { if (type === 'card_payment') { q('ef-amt').value = ''; setType('card_payment'); } };
  q('ef-cat').onchange = () => { catTouched = true; };
  q('ef-half').onclick = () => { const a = num(q('ef-amt').value); if (a) q('ef-owed').value = (a / 2).toFixed(2); };
  q('ef-rcp').onchange = e => { newReceipt = e.target.files[0] || null; };
  /* smart suggestion: same note used before -> reuse its category / account / amount */
  q('ef-note').addEventListener('change', () => {
    if (isEdit || catTouched) return;
    const n = q('ef-note').value.trim().toLowerCase(); if (!n) return;
    const prev = L.S.transactions.filter(t => t.type === type && (t.note || '').trim().toLowerCase() === n).sort(byNewest)[0];
    if (!prev) return;
    if (prev.category_id && q('ef-cat').querySelector('option[value="' + prev.category_id + '"]')) q('ef-cat').value = prev.category_id;
    if (q('ef-acc').querySelector('option[value="' + prev.account_id + '"]')) q('ef-acc').value = prev.account_id;
    if (!q('ef-amt').value) q('ef-amt').value = prev.amount;
  });
  m.querySelectorAll('[data-tpl]').forEach(b => b.onclick = () => { L.close(); L.useTemplate(tpl[+b.dataset.tpl]); });
  setType(type); showReceipt();
  if (!isEdit) setTimeout(() => q('ef-amt').focus(), 60);

  function read() {
    const amount = Math.round(num(q('ef-amt').value) * 100) / 100, date = q('ef-date').value;
    if (!(amount > 0)) { err('Enter an amount greater than 0.'); return null; }
    if (!date) { err('Pick a date.'); return null; }
    const two = type === 'transfer' || type === 'card_payment';
    const account_id = q('ef-acc').value, to_account_id = two ? q('ef-toacc').value : null;
    if (!account_id) { err('Choose an account.'); return null; }
    if (two && !to_account_id) { err(type === 'card_payment' ? 'Add a credit card in Accounts first.' : 'Choose the destination account.'); return null; }
    if (two && account_id === to_account_id) { err('From and To must be different.'); return null; }
    const friend = type === 'expense' ? q('ef-friend').value.trim() : '', owed = type === 'expense' ? Math.round(num(q('ef-owed').value) * 100) / 100 : 0;
    if (friend && !(owed > 0)) { err('Enter how much your friend owes you (or clear the name).'); return null; }
    if (owed > amount) { err('Their share cannot be more than the total.'); return null; }
    err('');
    const base = isEdit ? JSON.parse(JSON.stringify(tx)) : { recurring_id: null, loan_id: null };
    return Object.assign(base, {
      type, amount, date, account_id, to_account_id,
      category_id: ['expense', 'income', 'investment'].includes(type) ? (q('ef-cat').value || null) : null,
      note: q('ef-note').value.trim() || null,
      split_with: friend || null, owed_amount: friend ? owed : 0,
      settled: friend ? !!(isEdit && tx.settled && tx.split_with === friend) : false,
      receipt_path: type === 'expense' ? (dropReceipt ? null : d.receipt_path || null) : null
    });
  }
  async function save(another) {
    const row = read(); if (!row) return;
    const btn = q('ef-save'); btn.disabled = true;
    try {
      if (newReceipt && type === 'expense') {
        try { row.receipt_path = await L.uploadReceipt(newReceipt); } catch (e) { L.toast('Receipt not saved: ' + e.message); }
      }
      L.put('transactions', row);
      localStorage.setItem('ledger:lastAcc', row.account_id);
      if (!isEdit && q('ef-rec').checked && !q('ef-recw').hidden) {
        L.put('recurring', { type: row.type, amount: row.amount, category_id: row.category_id, account_id: row.account_id, note: row.note, day_of_month: +row.date.slice(8, 10), start_date: row.date, last_run: row.date, active: true, remind: true, loan_id: null });
      }
      L.close(); L.toast(isEdit ? 'Entry updated' : 'Saved ' + L.inr(row.amount));
      if (another) L.openEntry(null, { type: row.type, account_id: row.account_id, date: row.date });
    } finally { btn.disabled = false; }
  }
  q('ef-save').onclick = () => save(false);
  if (!isEdit) q('ef-save-another').onclick = () => save(true);
  if (isEdit) q('ef-del').onclick = () => { L.close(); L.deleteTx(tx); };
  q('ef-tplsave').onclick = () => {
    const row = read(); if (!row) return;
    if (!['expense', 'income', 'investment'].includes(row.type)) { err('Favourites work for expense, income and investment.'); return; }
    const name = row.note || (L.cat(row.category_id) || {}).name || L.TYPE_LABEL[row.type];
    const list = (L.set().templates || []).filter(x => x.name !== name).concat([{ name, type: row.type, amount: row.amount, category_id: row.category_id, account_id: row.account_id }]);
    L.setSettings({ templates: list }); L.toast('Saved as one-tap favourite: ' + name);
  };
  m.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.tagName === 'INPUT' && e.target.type !== 'file') { e.preventDefault(); save(false); } });
};
})();
