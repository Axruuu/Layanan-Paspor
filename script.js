/* Layanan Paspor - prototype front-end.
   Data disimpan di localStorage (simulasi). Pada versi final, bagian
   "store" diganti pemanggilan ke backend (PHP + MySQL). */
(() => {
  'use strict';

  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];

  const store = {
    get(k, d) { try { const v = JSON.parse(localStorage.getItem(k)); return v ?? d; } catch { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* abaikan */ } }
  };

  const STATUS = [
    'Menunggu pembayaran',
    'Verifikasi dokumen',
    'Wawancara dan biometrik',
    'Adjudikasi',
    'Pencetakan',
    'Siap diambil',
    'Paspor diserahkan'
  ];
  const TARIF = { 'Paspor biasa': { 5: 350000, 10: 650000 }, 'Paspor elektronik': { 5: 650000, 10: 950000 } };
  const fee = a => (TARIF[a.jenis.replace(' 48 halaman', '')] || TARIF['Paspor biasa'])[a.masa || 5];
  const jn = a => a.jenis.replace(' 48 halaman', '') + (a.masa ? ' \u00b7 ' + a.masa + ' tahun' : '');
  const GROUP = a => a.status === 0 ? ['p-wait', 'Menunggu pembayaran'] : a.status >= 6 ? ['p-done', 'Selesai'] : ['p-proc', 'Dalam proses'];
  const pill = (a, full) => { const g = GROUP(a); return `<span class="pill ${g[0]}"><i></i>${esc(full ? STATUS[a.status] : g[1])}</span>`; };
  const ICON = '<svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="1.7"><rect x="5" y="3" width="14" height="18" rx="2"/><circle cx="12" cy="10" r="2.5"/><path d="M8.5 16h7"/></svg>';
  const KANTOR_PETUGAS = 'Kantor Imigrasi Wonosobo';
  const MAX_FILE = 2 * 1024 * 1024;
  const OK_EXT = ['pdf', 'jpg', 'jpeg', 'png'];

  let users = store.get('pp_users', [
    { id: 1, nama: 'Petugas Imigrasi', email: 'petugas@imigrasi.id', password: 'petugas123', role: 'petugas' }
  ]);
  // Akun admin ditambahkan juga ke data lama yang sudah tersimpan di browser
  if (!users.some(u => u.role === 'admin')) {
    const old = users.find(u => u.email === 'admin@imigrasi.id');
    if (old) Object.assign(old, { role: 'admin', password: 'admin123' });
    else users.push({ id: 2, nama: 'Administrator', email: 'admin@imigrasi.id', password: 'admin123', role: 'admin' });
    store.set('pp_users', users);
  }
  let apps = store.get('pp_apps', []);
  let me = store.get('pp_session', null);

  let theme = store.get('pp_theme', 'light');
  const applyTheme = () => { document.documentElement.dataset.theme = theme; };
  const save = () => { store.set('pp_users', users); store.set('pp_apps', apps); store.set('pp_session', me); };
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const rp = n => 'Rp' + Number(n).toLocaleString('id-ID');
  const fmt = iso => new Date(iso).toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' });
  const fmtDate = iso => new Date(iso + 'T00:00:00').toLocaleDateString('id-ID', { dateStyle: 'long' });

  // Tanggal lokal (YYYY-MM-DD); toISOString() memakai UTC sehingga bisa meleset sehari
  const ymd = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

  let toastTimer;
  function toast(msg) {
    const t = $('#toast');
    t.textContent = msg; t.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.remove('show'), 2600);
  }

  /* ---------- Navigasi ---------- */
  function show(name) {
    $$('.view').forEach(v => { v.hidden = true; });
    $('#v-' + name).hidden = false;
    renderNav();
    window.scrollTo(0, 0);
  }
  function home() {
    if (!me) return show('auth');
    if (me.role === 'petugas') { renderOfficer(); return show('officer'); }
    if (me.role === 'admin') { renderAdmin(); return show('admin'); }
    renderDash(); show('dash');
  }
  const ICO = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">';
  const MOON = ICO + '<path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/></svg>';
  const SUN = ICO + '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>';

  function renderNav() {
    const nav = $('#nav');
    nav.innerHTML = (me ? `<span>${esc(me.nama)}</span>` : '') +
      `<button type="button" id="btn-theme" class="icon-btn" aria-label="${theme === 'dark' ? 'Beralih ke mode terang' : 'Beralih ke mode gelap'}" title="${theme === 'dark' ? 'Mode terang' : 'Mode gelap'}">${theme === 'dark' ? SUN : MOON}</button>` +
      (me ? '<button type="button" id="btn-out">Keluar</button>' : '');
    $('#btn-theme').onclick = () => { theme = theme === 'dark' ? 'light' : 'dark'; store.set('pp_theme', theme); applyTheme(); renderNav(); };
    const out = $('#btn-out');
    if (out) out.onclick = () => { me = null; save(); home(); };
  }
  $('#brand').onclick = e => { e.preventDefault(); home(); };

  /* ---------- Masuk dan daftar ---------- */
  $$('[data-tab]').forEach(b => b.onclick = () => {
    $$('[data-tab]').forEach(x => x.classList.toggle('on', x === b));
    $('#f-login').hidden = b.dataset.tab !== 'login';
    $('#f-reg').hidden = b.dataset.tab !== 'reg';
  });

  $('#f-login').onsubmit = e => {
    e.preventDefault();
    const f = e.target, err = $('.err', f);
    const email = f.email.value.trim().toLowerCase();
    const u = users.find(x => x.email === email && x.password === f.password.value);
    if (!u) { err.textContent = 'Email atau kata sandi salah. Periksa lagi, atau daftar akun baru.'; return; }
    err.textContent = ''; f.reset();
    me = { id: u.id, nama: u.nama, role: u.role }; save(); home();
  };

  $('#f-reg').onsubmit = e => {
    e.preventDefault();
    const f = e.target, err = $('.err', f);
    const nama = f.nama.value.trim(), email = f.email.value.trim().toLowerCase(), pw = f.password.value;
    if (!nama) { err.textContent = 'Nama lengkap wajib diisi.'; return; }
    if (!/^\S+@\S+\.\S+$/.test(email)) { err.textContent = 'Format email belum benar, contoh: nama@email.com.'; return; }
    if (pw.length < 6) { err.textContent = 'Kata sandi minimal 6 karakter.'; return; }
    if (users.some(u => u.email === email)) { err.textContent = 'Email ini sudah terdaftar. Silakan masuk.'; return; }
    const u = { id: Date.now(), nama, email, password: pw, role: 'pemohon' };
    users.push(u);
    me = { id: u.id, nama: u.nama, role: u.role }; save();
    err.textContent = ''; f.reset(); toast('Akun berhasil dibuat.'); home();
  };

  /* ---------- Dashboard pemohon ---------- */
  function itemHTML(a, withName) {
    return `<button class="item" type="button" data-id="${a.id}">
      <span class="ico">${ICON}</span>
      <span class="main-t"><strong>${esc(a.no)}</strong><small>${withName ? esc(a.nama) + ' | ' : ''}${esc(jn(a))}</small></span>
      <span class="office"><small>Kantor imigrasi</small>${esc(a.kantor)}</span>
      ${pill(a, withName)}</button>`;
  }
  function bindItems(box) { $$('.item', box).forEach(b => b.onclick = () => openDetail(+b.dataset.id)); }

  function renderDash() {
    const mine = apps.filter(a => a.userId === me.id);
    const box = $('#list-me');
    $('#count').textContent = mine.length + ' permohonan';
    box.innerHTML = mine.length
      ? mine.map(a => itemHTML(a, false)).join('')
      : '<div class="empty">Belum ada permohonan. Mulai dengan menekan "Ajukan paspor baru".</div>';
    bindItems(box);
  }
  $('#btn-new').onclick = () => {
    const d = new Date(); d.setDate(d.getDate() + 1);
    $('#f-apply [name=tanggal]').min = ymd(d);
    $('#f-apply [name=tgl]').max = ymd();
    show('form');
  };
  $('#btn-cancel').onclick = home;

  /* ---------- Formulir pengajuan ---------- */
  function fileError(input, label) {
    const f = input.files[0];
    if (!f) return `Unggah ${label}.`;
    const ext = f.name.split('.').pop().toLowerCase();
    if (!OK_EXT.includes(ext)) return `${label}: format harus PDF, JPG, atau PNG.`;
    if (f.size > MAX_FILE) return `${label}: ukuran file melebihi 2 MB.`;
    return '';
  }

  $('#f-apply').onsubmit = e => {
    e.preventDefault();
    const f = e.target, err = $('.err', f);
    const v = n => f[n].value.trim();
    let msg = '';
    if (!v('nama')) msg = 'Nama lengkap wajib diisi.';
    else if (!/^\d{16}$/.test(v('nik'))) msg = 'NIK harus 16 digit angka.';
    else if (!v('tempat')) msg = 'Tempat lahir wajib diisi.';
    else if (!v('tgl')) msg = 'Tanggal lahir wajib diisi.';
    else if (!/^[0-9+\-\s]{9,15}$/.test(v('hp'))) msg = 'Nomor HP tidak valid (9-15 digit).';
    else if (!v('alamat')) msg = 'Alamat wajib diisi.';
    else msg = fileError(f.ktp, 'KTP') || fileError(f.kk, 'Kartu Keluarga') || fileError(f.akta, 'Akta lahir atau ijazah');
    if (!msg && !v('tanggal')) msg = 'Pilih tanggal kedatangan.';
    if (!msg && v('tanggal') <= ymd()) msg = 'Tanggal kedatangan harus setelah hari ini.';
    if (!msg && !f.jenis.value) msg = 'Pilih jenis paspor.';
    if (!msg && !f.masa.value) msg = 'Pilih masa berlaku.';
    if (!msg && !f.kantor.value) msg = 'Pilih kantor imigrasi.';
    if (!msg && !f.jam.value) msg = 'Pilih jam kedatangan.';
    if (msg) { err.textContent = msg; return; }

    const now = new Date().toISOString();
    const a = {
      id: Date.now(),
      no: 'PSP-' + new Date().getFullYear() + '-' + String(Math.max(0, ...apps.map(x => +x.no.split('-')[2])) + 1).padStart(3, '0'),
      userId: me.id, nama: v('nama'), nik: v('nik'), tempat: v('tempat'), tgl: v('tgl'),
      hp: v('hp'), alamat: v('alamat'), jenis: f.jenis.value, masa: f.masa.value,
      docs: { KTP: f.ktp.files[0].name, KK: f.kk.files[0].name, 'Akta/Ijazah': f.akta.files[0].name },
      kantor: f.kantor.value, tanggal: v('tanggal'), jam: f.jam.value,
      status: 0, paid: false, metode: '', catatan: '',
      log: [{ t: now, s: 'Permohonan dikirim' }]
    };
    apps.push(a); save();
    err.textContent = ''; f.reset();
    toast('Permohonan terkirim. Lanjutkan ke pembayaran.');
    openDetail(a.id);
  };

  /* ---------- Detail permohonan ---------- */
  const NEXT = [
    ['Selesaikan pembayaran', 'Pilih metode pembayaran pada bagian Pembayaran. Verifikasi dokumen dimulai setelah pembayaran dikonfirmasi.'],
    ['Menunggu verifikasi dokumen', 'Petugas memeriksa kelengkapan dan keaslian dokumen. Perbaiki dokumen bila petugas memintanya.'],
    ['Datang ke kantor imigrasi', 'Hadir sesuai jadwal untuk wawancara dan pengambilan data biometrik.'],
    ['Menunggu keputusan', 'Pejabat berwenang meninjau hasil verifikasi dan memutuskan permohonan.'],
    ['Paspor sedang dicetak', 'Paspor dicetak dan diuji kualitasnya sebelum diserahkan.'],
    ['Ambil paspor', 'Paspor sudah siap. Ambil di kantor imigrasi dengan membawa KTP asli.'],
    ['Permohonan selesai', 'Paspor sudah diserahkan kepada pemohon.']
  ];
  const mask = n => n.slice(0, 4) + ' \u2022\u2022\u2022\u2022 \u2022\u2022\u2022\u2022 ' + n.slice(-4);
  const FILE = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.7"><path d="M6 3h8l4 4v14H6z"/><path d="M14 3v4h4M9 12h6M9 16h6"/></svg>';

  function openDetail(id) {
    const a = apps.find(x => x.id === id);
    if (!a || !me) return home();
    if (me.role !== 'admin' && (me.role === 'petugas' ? a.kantor !== KANTOR_PETUGAS : a.userId !== me.id)) return home();
    const officer = me.role === 'petugas', admin = me.role === 'admin';
    const tracker = STATUS.map((s, i) =>
      `<li class="${i < a.status ? 'done' : i === a.status ? 'now' : ''}"><span class="dot"></span><span class="t">${esc(s)}</span></li>`).join('');
    const nx = NEXT[a.status];
    const feeRow = `<div class="fee"><span>Biaya paspor</span><strong>${rp(fee(a))}</strong></div>`;

    let action;
    if (admin) {
      action = `<div class="card"><h2>Pembayaran</h2>${feeRow}<p class="sub" style="margin:0">${a.paid ? 'Lunas via ' + esc(a.metode) + '.' : 'Belum dibayar.'}</p></div>`;
    } else if (!officer && a.status === 0) {
      action = `<div class="card"><h2>Pembayaran</h2>${feeRow}
        <label>Metode pembayaran
          <select id="metode"><option value="" disabled selected hidden>Pilih metode pembayaran</option><option>QRIS</option><option>Transfer bank</option><option>Virtual account</option></select>
          <small class="fhint">QRIS / Transfer bank / Virtual account</small></label>
        <button class="btn" type="button" id="btn-pay">Bayar sekarang</button></div>`;
    } else if (!officer) {
      action = `<div class="card"><h2>Pembayaran</h2>${feeRow}<p class="sub" style="margin:0">Lunas via ${esc(a.metode)}.</p></div>`;
    } else {
      const last = a.status >= STATUS.length - 1;
      action = `<div class="card"><h2>Tindakan petugas</h2>${feeRow}
        <label>Catatan untuk pemohon<textarea id="catatan" rows="3" placeholder="Tulis catatan jika perlu perbaikan">${esc(a.catatan)}</textarea></label>
        <div class="row">
          <button class="btn" type="button" id="btn-next" ${(a.status === 0 || last || a.catatan) ? 'disabled' : ''}>Lanjut ke tahap berikutnya</button>
          <button class="btn warn" type="button" id="btn-fix" ${last ? 'disabled' : ''}>Minta perbaikan</button>
        </div>
        ${a.catatan ? '<p class="hint">Menunggu pemohon mengunggah perbaikan.</p>' : ''}
        ${a.status === 0 ? '<p class="hint">Tahap pertama selesai setelah pemohon membayar.</p>' : ''}</div>`;
    }

    const reupload = (!officer && !admin && a.catatan) ? `<div class="card" style="margin-bottom:20px"><h2>Unggah perbaikan</h2>
        <p class="sub">Pilih dokumen yang perlu diganti saja. PDF, JPG, atau PNG, maksimal 2 MB.</p>
        <label>KTP<input type="file" data-doc="KTP" accept=".pdf,.jpg,.jpeg,.png"></label>
        <label>Kartu Keluarga<input type="file" data-doc="KK" accept=".pdf,.jpg,.jpeg,.png"></label>
        <label>Akta lahir atau ijazah<input type="file" data-doc="Akta/Ijazah" accept=".pdf,.jpg,.jpeg,.png"></label>
        <button class="btn" type="button" id="btn-reupload">Kirim perbaikan</button></div>` : '';

    $('#v-detail').innerHTML = `
      <button class="back" type="button" id="btn-back">\u2190 Kembali</button>
      <div class="head"><h1 class="big">${esc(a.no)}</h1>${pill(a, true)}</div>
      ${a.catatan ? `<div class="note"><strong>Perlu tindak lanjut:</strong> ${esc(a.catatan)}</div>` : ''}
      <div class="card"><h2>Tahap permohonan</h2>
        <div class="trk">
          <ol class="tracker">${tracker}</ol>
          <div class="next"><p class="eyebrow brass">Langkah berikutnya</p><h3>${esc(nx[0])}</h3><p>${esc(nx[1])}</p>
            <div class="legend"><span><i class="d done"></i>Selesai</span><span><i class="d now"></i>Saat ini</span><span><i class="d"></i>Berikutnya</span></div></div>
        </div>
      </div>
      <div class="cols">
        <div class="card"><h2>Data permohonan</h2><dl class="info">
          <dt>Nama</dt><dd>${esc(a.nama)}</dd><dt>NIK</dt><dd>${esc(officer || admin ? a.nik : mask(a.nik))}</dd>
          <dt>Lahir</dt><dd>${esc(a.tempat)}, ${esc(fmtDate(a.tgl))}</dd>
          <dt>Jenis</dt><dd>${esc(jn(a))}</dd><dt>Kantor</dt><dd>${esc(a.kantor)}</dd>
          <dt>Jadwal</dt><dd>${esc(fmtDate(a.tanggal))} \u00b7 ${esc(a.jam)} WIB</dd></dl>
          <div class="docs"><h4>Dokumen yang diunggah</h4><ul>${Object.entries(a.docs).map(([k, n]) => `<li><span>${FILE}${esc(k)}</span><em>${esc(n)}</em></li>`).join('')}</ul></div>
        </div>
        <div>${reupload}${action}
          <div class="card" style="margin-top:20px"><h2>Riwayat</h2>
          <ul class="tl">${[...a.log].reverse().map(l => `<li><i class="d"></i><strong>${esc(l.s)}</strong><small>${esc(fmt(l.t))}</small></li>`).join('')}</ul></div>
        </div>
      </div>`;
    show('detail');

    $('#btn-back').onclick = home;
    const pay = $('#btn-pay');
    if (pay) pay.onclick = () => {
      const m = $('#metode').value;
      if (!m) return toast('Pilih metode pembayaran terlebih dahulu.');
      a.paid = true; a.metode = m; a.status = 1;
      a.log.push({ t: new Date().toISOString(), s: 'Pembayaran diterima (' + m + ')' });
      save(); toast('Pembayaran berhasil.'); openDetail(id);
    };
    const re = $('#btn-reupload');
    if (re) re.onclick = () => {
      const picked = $$('#v-detail [data-doc]').filter(i => i.files.length);
      if (!picked.length) return toast('Pilih minimal satu dokumen.');
      const bad = picked.map(i => fileError(i, i.dataset.doc)).find(Boolean);
      if (bad) return toast(bad);
      picked.forEach(i => { a.docs[i.dataset.doc] = i.files[0].name; });
      a.catatan = '';
      a.log.push({ t: new Date().toISOString(), s: 'Pemohon mengunggah perbaikan: ' + picked.map(i => i.dataset.doc).join(', ') });
      save(); toast('Perbaikan terkirim.'); openDetail(id);
    };
    const next = $('#btn-next');
    if (next) next.onclick = () => {
      if (a.catatan) return;
      a.status += 1;
      a.log.push({ t: new Date().toISOString(), s: 'Tahap: ' + STATUS[a.status] });
      save(); toast('Status diperbarui.'); openDetail(id);
    };
    const fix = $('#btn-fix');
    if (fix) fix.onclick = () => {
      const c = $('#catatan').value.trim();
      if (!c) return toast('Tulis catatan perbaikan terlebih dahulu.');
      a.catatan = c;
      a.log.push({ t: new Date().toISOString(), s: 'Petugas meminta perbaikan' });
      save(); toast('Catatan dikirim ke pemohon.'); openDetail(id);
    };
  }

  /* ---------- Panel petugas ---------- */
  function renderOfficer() {
    const q = $('#q').value.trim().toLowerCase(), st = $('#fstatus').value;
    const short = iso => new Date(iso).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' });
    const queue = apps.filter(a => a.kantor === KANTOR_PETUGAS);
    const list = queue.filter(a => (!q || a.no.toLowerCase().includes(q) || a.nama.toLowerCase().includes(q)) && (!st || GROUP(a)[0] === st)).reverse();
    $('#count-all').textContent = queue.length + ' permohonan';
    $('#rows').innerHTML = list.map(a => `<tr>
      <td data-l="Nomor"><strong>${esc(a.no)}</strong></td><td data-l="Nama">${esc(a.nama)}</td>
      <td data-l="Jenis">${esc(jn(a))}</td><td data-l="Diajukan">${esc(short(a.log[0].t))}</td>
      <td data-l="Status">${pill(a, false)}</td>
      <td><button class="link" type="button" data-id="${a.id}">Detail \u203a</button></td></tr>`).join('');
    const empty = $('#empty-all');
    empty.hidden = list.length > 0;
    empty.textContent = queue.length ? 'Tidak ada permohonan yang cocok.' : 'Belum ada permohonan masuk.';
    $$('#rows .link').forEach(b => b.onclick = () => openDetail(+b.dataset.id));
  }

  /* ---------- Panel administrator ---------- */
  const OFFICES = $$('#f-apply [name=kantor] option').filter(o => o.value).map(o => o.value);
  const ROLE = { pemohon: 'Pemohon', petugas: 'Petugas', admin: 'Administrator' };
  OFFICES.forEach(k => $('#a-kantor').add(new Option(k, k)));

  function renderAdmin() {
    const total = g => apps.filter(a => GROUP(a)[0] === g).length;
    $('#stats').innerHTML = [['Total permohonan', apps.length], ['Menunggu pembayaran', total('p-wait')], ['Dalam proses', total('p-proc')], ['Selesai', total('p-done')]]
      .map(([l, n]) => `<div class="card"><span>${l}</span><strong>${n}</strong></div>`).join('');
    renderAdminApps();

    $('#u-count').textContent = users.length + ' akun';
    $('#u-rows').innerHTML = users.map(u => {
      const self = u.id === me.id || u.role === 'admin';
      return `<tr><td data-l="Nama"><strong>${esc(u.nama)}</strong></td><td data-l="Email">${esc(u.email)}</td>
        <td data-l="Peran">${self ? ROLE[u.role] : `<select class="role" data-id="${u.id}" aria-label="Peran ${esc(u.nama)}">${['pemohon', 'petugas'].map(r => `<option value="${r}" ${u.role === r ? 'selected' : ''}>${ROLE[r]}</option>`).join('')}</select>`}</td>
        <td data-l="Permohonan">${apps.filter(a => a.userId === u.id).length}</td>
        <td>${self ? '' : `<button class="link danger" type="button" data-del="${u.id}">Hapus</button>`}</td></tr>`;
    }).join('');
    $$('#u-rows .role').forEach(s => s.onchange = () => {
      users.find(u => u.id === +s.dataset.id).role = s.value;
      save(); toast('Peran diperbarui.'); renderAdmin();
    });
    $$('#u-rows [data-del]').forEach(b => b.onclick = () => {
      const u = users.find(x => x.id === +b.dataset.del);
      const n = apps.filter(a => a.userId === u.id).length;
      if (!confirm(`Hapus akun ${u.nama}?` + (n ? ` ${n} permohonan miliknya ikut terhapus.` : ''))) return;
      users = users.filter(x => x !== u);
      apps = apps.filter(a => a.userId !== u.id);
      save(); toast('Akun dihapus.'); renderAdmin();
    });

    $('#k-rows').innerHTML = OFFICES.map(k => `<tr><td data-l="Kantor">${esc(k)}</td><td data-l="Permohonan">${apps.filter(a => a.kantor === k).length}</td></tr>`).join('');
    $('#t-rows').innerHTML = Object.entries(TARIF).flatMap(([jenis, t]) => Object.entries(t).map(([masa, biaya]) =>
      `<tr><td data-l="Jenis">${esc(jenis)}</td><td data-l="Masa berlaku">${masa} tahun</td><td data-l="Biaya">${rp(biaya)}</td></tr>`)).join('');
  }

  function renderAdminApps() {
    const q = $('#a-q').value.trim().toLowerCase(), k = $('#a-kantor').value, st = $('#a-status').value;
    const list = apps.filter(a => (!q || a.no.toLowerCase().includes(q) || a.nama.toLowerCase().includes(q))
      && (!k || a.kantor === k) && (!st || GROUP(a)[0] === st)).reverse();
    $('#a-count').textContent = apps.length + ' permohonan';
    $('#a-rows').innerHTML = list.map(a => `<tr>
      <td data-l="Nomor"><strong>${esc(a.no)}</strong></td><td data-l="Nama">${esc(a.nama)}</td>
      <td data-l="Jenis">${esc(jn(a))}</td><td data-l="Kantor">${esc(a.kantor.replace('Kantor Imigrasi ', ''))}</td>
      <td data-l="Status">${pill(a, false)}</td>
      <td><button class="link" type="button" data-id="${a.id}">Detail \u203a</button> <button class="link danger" type="button" data-del="${a.id}">Hapus</button></td></tr>`).join('');
    const empty = $('#a-empty');
    empty.hidden = list.length > 0;
    empty.textContent = apps.length ? 'Tidak ada permohonan yang cocok.' : 'Belum ada permohonan masuk.';
    $$('#a-rows [data-id]').forEach(b => b.onclick = () => openDetail(+b.dataset.id));
    $$('#a-rows [data-del]').forEach(b => b.onclick = () => {
      const a = apps.find(x => x.id === +b.dataset.del);
      if (!confirm(`Hapus permohonan ${a.no} atas nama ${a.nama}?`)) return;
      apps = apps.filter(x => x !== a);
      save(); toast('Permohonan dihapus.'); renderAdmin();
    });
  }

  $$('[data-atab]').forEach(b => b.onclick = () => {
    $$('[data-atab]').forEach(x => x.classList.toggle('on', x === b));
    ['apps', 'users', 'ref'].forEach(t => { $('#a-' + t).hidden = b.dataset.atab !== t; });
  });
  $('#a-q').oninput = renderAdminApps;
  $('#a-kantor').onchange = renderAdminApps;
  $('#a-status').onchange = renderAdminApps;

  $('#f-staff').onsubmit = e => {
    e.preventDefault();
    const f = e.target, err = $('.err', f);
    const nama = f.elements.nama.value.trim(), email = f.email.value.trim().toLowerCase(), pw = f.password.value;
    if (!nama) { err.textContent = 'Nama lengkap wajib diisi.'; return; }
    if (!/^\S+@\S+\.\S+$/.test(email)) { err.textContent = 'Format email belum benar, contoh: nama@email.com.'; return; }
    if (pw.length < 6) { err.textContent = 'Kata sandi minimal 6 karakter.'; return; }
    if (users.some(u => u.email === email)) { err.textContent = 'Email ini sudah terdaftar.'; return; }
    users.push({ id: Date.now(), nama, email, password: pw, role: 'petugas' });
    save(); err.textContent = ''; f.reset(); toast('Petugas ditambahkan.'); renderAdmin();
  };

  /* ---------- Tampilan tambahan ---------- */
  $$('.eye').forEach(b => b.onclick = () => {
    const i = b.previousElementSibling, hide = i.type === 'text';
    i.type = hide ? 'password' : 'text';
    b.setAttribute('aria-label', hide ? 'Tampilkan kata sandi' : 'Sembunyikan kata sandi');
  });
  $('#q').oninput = renderOfficer;
  $('#fstatus').onchange = renderOfficer;
  $('#btn-search').onclick = renderOfficer;
  $('#forgot').onclick = e => { e.preventDefault(); toast('Fitur ini belum tersedia di prototype.'); };
  (() => {
    let p = '';
    for (let i = 0; i < 22; i++) { const y = i * 3.2; p += `<path d="M0 ${150 + y} C 360 ${60 + y}, 760 ${230 + y}, 1440 ${110 + y}"/>`; }
    $('#deco').innerHTML = `<svg viewBox="0 0 1440 260" preserveAspectRatio="none" aria-hidden="true">${p}</svg>`;
  })();

  /* ---------- Mulai ---------- */
  applyTheme();
  home();
})();
