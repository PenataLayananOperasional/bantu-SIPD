// DigitalNetCare@copyright

// ===== BLOK: DNC_CONFIG =====
const IS_PREVIEW = false; // Ubah menjadi false SAAT DEPLOY PRODUKSI agar terhubung murni ke Firebase tanpa data dummy

// PASTE FIREBASE CONFIG ANDA DI SINI
const firebaseConfig = {
  apiKey: "AIzaSyDiipE1uhWOeY-oPDHItcE0-TXbnuiITPY",
  authDomain: "bantu-sipd.firebaseapp.com",
  projectId: "bantu-sipd",
  storageBucket: "bantu-sipd.firebasestorage.app",
  messagingSenderId: "659886185267",
  appId: "1:659886185267:web:9fd2a831eaf99737507c46"
};

const COLLECTIONS = {
  DOKUMEN: "rka_dokumen",
  RINCIAN: "rka_rincian",
  RIWAYAT: "riwayat_generate",
  PENGATURAN: "pengaturan",
  PENGGUNA: "pengguna"
};

const APP_STATE = {
  penggunaAktif: null,
  halamanAktif: "dashboard",
  tabRincianAktif: "semua",
  tabRiwayatAktif: "log",
  dokumenAktifId: "",
  dokumenList: [],
  rincianList: [],
  riwayatList: [],
  penggunaList: [],
  pengaturan: {
    id: "default",
    namaOpd: "",
    defaultDelay: 1200,
    defaultPpn: "excel",
    prefixKet: ""
  },
  importDraft: {
    workbook: null,
    namaFile: "",
    sheetAktif: "",
    items: [],
    meta: null
  },
  hasilGenerate: null,
  grafikInstance: null,
  deferredPwaPrompt: null
};

const sudahDimuat = {
  dokumen: false,
  rincianDokId: "",
  riwayat: false,
  pengaturan: false,
  pengguna: false
};
// ===== AKHIR BLOK: DNC_CONFIG =====

// ===== BLOK: DNC_PWA =====
function inisialisasiPwaDnc() {
  try {
    const manifestObj = {
      name: "RKA-SIPD Automation Studio",
      short_name: "RKA-SIPD",
      description: "Parser Excel RKA & Generator Script Input Otomatis SIPD RI",
      start_url: location.href,
      scope: "./",
      display: "standalone",
      background_color: "#F1F5F9",
      theme_color: "#1B365D",
      icons: [
        {
          src: "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 192 192'%3E%3Crect width='192' height='192' rx='40' fill='%231B365D'/%3E%3Crect x='36' y='42' width='120' height='108' rx='18' fill='%232563EB'/%3E%3Cpath d='M60 78h72M60 102h48M60 126h36' stroke='%23FFFFFF' stroke-width='12' stroke-linecap='round'/%3E%3Ccircle cx='132' cy='120' r='15' fill='%2316A34A'/%3E%3C/svg%3E",
          sizes: "192x192",
          type: "image/svg+xml",
          purpose: "any maskable"
        }
      ]
    };
    const manifestLink = document.getElementById("dncManifestLink");
    if (manifestLink) {
      const encoded = encodeURIComponent(JSON.stringify(manifestObj));
      manifestLink.setAttribute("href", `data:application/manifest+json;charset=utf-8,${encoded}`);
    }
  } catch (err) {
    console.warn("Manifest PWA dilewati:", err);
  }

  try {
    if ("serviceWorker" in navigator && (location.protocol === "https:" || location.hostname === "localhost")) {
      const swCode = `
        self.addEventListener('install', () => self.skipWaiting());
        self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));
        self.addEventListener('fetch', () => {});
      `;
      const blob = new Blob([swCode], { type: "text/javascript" });
      const swUrl = URL.createObjectURL(blob);
      navigator.serviceWorker.register(swUrl).catch(() => {});
    }
  } catch (err) {
    console.warn("Registrasi SW aman dilewati:", err);
  }

  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    APP_STATE.deferredPwaPrompt = e;
    const btn = document.getElementById("dncBtnInstallPwa");
    if (btn) btn.classList.remove("dnc-disembunyikan");
  });
}
// ===== AKHIR BLOK: DNC_PWA =====

// ===== BLOK: DNC_CORE =====
const esc = (v) =>
  String(v === null || v === undefined ? "" : v)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");

const teks = (v) => String(v === null || v === undefined ? "" : v).toLowerCase().trim();

const angkaAman = (v) => {
  if (typeof v === "number") return Number.isFinite(v) ? v : 0;
  const bersih = String(v ?? "")
    .replace(/[^\d,.-]/g, "")
    .replace(/\.(?=\d{3}(\D|$))/g, "")
    .replace(",", ".");
  const n = Number(bersih);
  return Number.isFinite(n) ? n : 0;
};

const formatRupiah = (n) => {
  const nilai = Math.round(angkaAman(n));
  return "Rp " + nilai.toLocaleString("id-ID");
};

const formatTanggal = (iso) => {
  if (!iso) return "-";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return String(iso);
  return d.toLocaleString("id-ID", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit"
  });
};

const buatId = (prefix = "dnc") =>
  `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;

async function hashTeks(nilai) {
  const buf = new TextEncoder().encode(String(nilai || ""));
  const hash = await crypto.subtle.digest("SHA-256", buf);
  return Array.from(new Uint8Array(hash))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

function debounce(fn, jeda = 250) {
  let timer = null;
  return (...args) => {
    clearTimeout(timer);
    timer = setTimeout(() => fn(...args), jeda);
  };
}

function tampilkanToast(pesan, tipe = "info") {
  const wadah = document.getElementById("dncToastContainer");
  if (!wadah) return;
  const el = document.createElement("div");
  el.className = `dnc-toast dnc-toast-${tipe}`;
  el.textContent = pesan;
  wadah.appendChild(el);
  setTimeout(() => {
    el.style.opacity = "0";
    el.style.transform = "translateY(-4px)";
    el.style.transition = "all 0.2s ease";
    setTimeout(() => el.remove(), 220);
  }, 3200);
}

async function denganLoading(btn, teksProses, kerja) {
  if (!btn) return await kerja();
  const asli = btn.textContent;
  btn.disabled = true;
  btn.textContent = teksProses;
  try {
    return await kerja();
  } catch (e) {
    tampilkanToast(e?.message || "Terjadi kesalahan proses.", "error");
    return null;
  } finally {
    btn.disabled = false;
    btn.textContent = asli;
  }
}

function togglePassword(idInput, btn) {
  const inp = document.getElementById(idInput);
  if (!inp || !btn) return;
  const isPass = inp.type === "password";
  inp.type = isPass ? "text" : "password";
  btn.innerHTML = isPass
    ? `<svg class="dnc-ikon dnc-ikon-sm" viewBox="0 0 24 24"><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"></path><line x1="1" y1="1" x2="23" y2="23"></line></svg>`
    : `<svg class="dnc-ikon dnc-ikon-sm" viewBox="0 0 24 24"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"></path><circle cx="12" cy="12" r="3"></circle></svg>`;
}

let _chartJsPromise = null;
function muatChartJs() {
  if (window.Chart) return Promise.resolve(window.Chart);
  if (_chartJsPromise) return _chartJsPromise;
  _chartJsPromise = new Promise((resolve, reject) => {
    const s = document.createElement("script");
    s.src = "https://cdn.jsdelivr.net/npm/chart.js@4.4.3/dist/chart.umd.min.js";
    s.onload = () => resolve(window.Chart);
    s.onerror = () => reject(new Error("Gagal memuat pustaka grafik."));
    document.head.appendChild(s);
  });
  return _chartJsPromise;
}

function validasiItemRka(item) {
  const alasan = [];
  const kode = String(item.kodeRekening || "").trim();
  const uraian = String(item.uraian || "").trim();
  const vol = angkaAman(item.volume);
  const harga = angkaAman(item.harga);
  const ppn = angkaAman(item.ppn);
  const jumlah = angkaAman(item.jumlah);
  const satuan = String(item.satuan || "").trim();

  if (!kode || kode.split(".").length < 4) alasan.push("Kode rekening tidak lengkap");
  if (!uraian) alasan.push("Uraian belanja kosong");
  if (vol <= 0) alasan.push("Volume <= 0");
  if (harga <= 0) alasan.push("Harga satuan <= 0");
  if (!satuan) alasan.push("Satuan kosong");

  const hitung = Math.round(vol * harga * (1 + ppn / 100));
  if (jumlah > 0 && Math.abs(hitung - Math.round(jumlah)) > 2) {
    alasan.push(`Selisih hitung (${formatRupiah(hitung)} vs ${formatRupiah(jumlah)})`);
  }

  return {
    statusValidasi: alasan.length === 0 ? "siap" : "anomali",
    catatanValidasi: alasan.length === 0 ? "Valid siap input SIPD" : alasan.join("; "),
    jumlahHitung: hitung
  };
}

function unduhFileTeks(namaFile, isi, mime = "text/plain;charset=utf-8") {
  const blob = new Blob([isi], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = namaFile;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
// ===== AKHIR BLOK: DNC_CORE =====

// ===== BLOK: DNC_UI_HELPER =====
let _aksiKonfirmasiAktif = null;

function bukaKonfirmasi({ judul = "Konfirmasi Tindakan", pesan = "Lanjutkan tindakan ini?", labelYa = "Ya, Lanjutkan", onConfirm }) {
  const overlay = document.getElementById("dncKonfirmasiOverlay");
  document.getElementById("dncKonfirmasiJudul").textContent = judul;
  document.getElementById("dncKonfirmasiPesan").textContent = pesan;
  document.getElementById("dncKonfirmasiYa").textContent = labelYa;
  _aksiKonfirmasiAktif = onConfirm;
  overlay.classList.remove("dnc-disembunyikan");
}

function tutupKonfirmasi() {
  document.getElementById("dncKonfirmasiOverlay").classList.add("dnc-disembunyikan");
  _aksiKonfirmasiAktif = null;
}

function tutupModalDnc() {
  const overlay = document.getElementById("dncModalOverlay");
  overlay.classList.add("dnc-disembunyikan");
  document.getElementById("dncModalBody").innerHTML = "";
  document.getElementById("dncModalFooter").innerHTML = "";
}

function bukaModalFormDnc({ judul, fields = [], nilaiAwal = {}, htmlTambahan = "", labelSimpan = "Simpan", sembunyikanSimpan = false, onSubmit }) {
  const overlay = document.getElementById("dncModalOverlay");
  const body = document.getElementById("dncModalBody");
  const footer = document.getElementById("dncModalFooter");
  document.getElementById("dncModalJudul").textContent = judul;

  const formId = "dncFormModalDinamis";
  const fieldsHtml = fields
    .map((f) => {
      const val = nilaiAwal[f.name] ?? f.defaultValue ?? "";
      const req = f.required ? "required" : "";
      const disabled = f.disabled ? "disabled" : "";
      let kontrol = "";

      if (f.type === "select") {
        const opts = (f.options || [])
          .map((o) => {
            const ov = typeof o === "object" ? o.value : o;
            const ol = typeof o === "object" ? o.label : o;
            const sel = String(val) === String(ov) ? "selected" : "";
            return `<option value="${esc(ov)}" ${sel}>${esc(ol)}</option>`;
          })
          .join("");
        kontrol = `<select id="dncFld_${esc(f.name)}" name="${esc(f.name)}" class="dnc-select" ${req} ${disabled}>${opts}</select>`;
      } else if (f.type === "textarea") {
        kontrol = `<textarea id="dncFld_${esc(f.name)}" name="${esc(f.name)}" class="dnc-textarea" placeholder="${esc(f.placeholder || "")}" ${req} ${disabled}>${esc(val)}</textarea>`;
      } else if (f.type === "password") {
        kontrol = `
          <div class="dnc-wadah-input-password">
            <input type="password" id="dncFld_${esc(f.name)}" name="${esc(f.name)}" class="dnc-input" value="${esc(val)}" placeholder="${esc(f.placeholder || "")}" ${req} ${disabled}>
            <button type="button" class="dnc-tombol-intip dnc-intip-modal" data-target="dncFld_${esc(f.name)}" aria-label="Intip password">
              <svg class="dnc-ikon dnc-ikon-sm" viewBox="0 0 24 24"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"></path><circle cx="12" cy="12" r="3"></circle></svg>
            </button>
          </div>`;
      } else {
        const step = f.step ? `step="${esc(f.step)}"` : "";
        const min = f.min !== undefined ? `min="${esc(f.min)}"` : "";
        kontrol = `<input type="${esc(f.type || "text")}" id="dncFld_${esc(f.name)}" name="${esc(f.name)}" class="dnc-input" value="${esc(val)}" placeholder="${esc(f.placeholder || "")}" ${step} ${min} ${req} ${disabled}>`;
      }

      return `<div class="dnc-grup-form"><label for="dncFld_${esc(f.name)}">${esc(f.label)}</label>${kontrol}</div>`;
    })
    .join("");

  body.innerHTML = `<form id="${formId}" novalidate>${fieldsHtml}${htmlTambahan}</form>`;

  footer.innerHTML = `
    <button type="button" id="dncModalBtnBatal" class="dnc-tombol dnc-tombol-sekunder">Tutup</button>
    ${sembunyikanSimpan ? "" : `<button type="submit" form="${formId}" id="dncModalBtnSimpan" class="dnc-tombol dnc-tombol-utama">${esc(labelSimpan)}</button>`}
  `;

  body.querySelectorAll(".dnc-intip-modal").forEach((btn) => {
    btn.addEventListener("click", () => togglePassword(btn.dataset.target, btn));
  });

  document.getElementById("dncModalBtnBatal").addEventListener("click", tutupModalDnc);

  const formEl = document.getElementById(formId);
  formEl.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (!onSubmit) return tutupModalDnc();
    const data = {};
    fields.forEach((f) => {
      const el = formEl.elements[f.name];
      if (!el) return;
      data[f.name] = f.type === "number" ? angkaAman(el.value) : String(el.value || "").trim();
    });
    const btnSimpan = document.getElementById("dncModalBtnSimpan");
    await denganLoading(btnSimpan, "Menyimpan...", async () => {
      const ok = await onSubmit(data);
      if (ok !== false) tutupModalDnc();
    });
  });

  overlay.classList.remove("dnc-disembunyikan");
}

function renderTabelDnc(tbodyId, barisList, kolomList, pesanKosong = "Belum ada data.") {
  const tbody = document.getElementById(tbodyId);
  if (!tbody) return;
  if (!barisList || barisList.length === 0) {
    tbody.innerHTML = `<tr><td colspan="${kolomList.length}" class="dnc-tabel-kosong">${esc(pesanKosong)}</td></tr>`;
    return;
  }

  tbody.innerHTML = barisList
    .map((row, idx) => {
      const tds = kolomList
        .map((col) => {
          const isi = typeof col.render === "function" ? col.render(row, idx) : esc(row[col.key] ?? "-");
          const cls = col.className ? ` class="${col.className}"` : "";
          return `<td data-label="${esc(col.label)}"${cls}>${isi}</td>`;
        })
        .join("");
      return `<tr>${tds}</tr>`;
    })
    .join("");
}
// ===== AKHIR BLOK: DNC_UI_HELPER =====

// ===== BLOK: DNC_DATA_LAYER =====
let fb = null; // Menyimpan instance Firebase Modular SDK hanya saat !IS_PREVIEW
let memoriPreview = null;

if (IS_PREVIEW) {
  // Data simulasi ringkas (hanya 1-2 item per koleksi) khusus Mode Preview Lokal
  const sampleDocId = "dok_preview_menoreh2027";
  memoriPreview = {
    [COLLECTIONS.DOKUMEN]: [
      {
        id: sampleDocId,
        namaDokumen: "RKA DAIS Tata Ruang 2027 (Contoh Preview)",
        namaFile: "4 Desember 2026_RKA DAIS Tata Ruang 2027.xlsx",
        namaSheet: "Entry SIPD",
        tahunAnggaran: 2027,
        opd: "2.04.01.00. - DINAS PARIWISATA",
        program: "1.03.13 PROGRAM PENYELENGGARAAN KEISTIMEWAAN YOGYAKARTA URUSAN TATA RUANG",
        subKegiatan: "1.03.13.5.02.04 Pemanfaatan Ruang Satuan Ruang Strategis Perbukitan Menoreh",
        sumberDana: "DANA KEISTIMEWAAN DIY",
        lokasi: "Geopark Jogja",
        waktuPelaksanaan: "Agustus",
        keluaran: "Jelajah Ruang Menoreh",
        paguTarget: 600000000,
        dibuat: new Date().toISOString(),
        dibuatOleh: "Admin Preview"
      }
    ],
    [COLLECTIONS.RINCIAN]: [
      {
        id: "rnc_prev_1",
        dokumenId: sampleDocId,
        urutan: 1,
        kodeRekening: "5.1.02.01.01.0005",
        namaRekening: "Belanja Bahan-Bahan Baku",
        kelompok: "Jelajah Ruang Menoreh",
        uraian: "Penjor",
        spesifikasi: "Penjor bahan dari janur dan bambu",
        koefisien: "8 buah",
        volume: 8,
        satuan: "buah",
        harga: 512000,
        ppn: 0,
        jumlah: 4096000,
        statusValidasi: "siap",
        catatanValidasi: "Valid siap input SIPD",
        dibuat: new Date().toISOString()
      },
      {
        id: "rnc_prev_2",
        dokumenId: sampleDocId,
        urutan: 2,
        kodeRekening: "5.1.02.01.01.0024",
        namaRekening: "Belanja Alat/Bahan untuk Kegiatan Kantor-Alat Tulis Kantor",
        kelompok: "Jelajah Ruang Menoreh Geo Heritage Run & Walk",
        uraian: "Cetak Umbul-umbul",
        spesifikasi: "Ukuran 90x300, Bahan Kain TC (Tetoron Cotton)",
        koefisien: "20 buah",
        volume: 20,
        satuan: "buah",
        harga: 139000,
        ppn: 0,
        jumlah: 2700000,
        statusValidasi: "anomali",
        catatanValidasi: "Selisih hitung (Rp 2.780.000 vs Rp 2.700.000)",
        dibuat: new Date().toISOString()
      }
    ],
    [COLLECTIONS.RIWAYAT]: [
      {
        id: "riw_prev_1",
        dokumenId: sampleDocId,
        namaDokumen: "RKA DAIS Tata Ruang 2027 (Contoh Preview)",
        metodeSipd: "baru",
        formatOutput: "js_console",
        jumlahItem: 1,
        totalPagu: 4096000,
        kelompokDipilih: ["Jelajah Ruang Menoreh"],
        operatorNama: "Admin Preview",
        operatorEmail: "admin@preview.local",
        scriptRingkas: "// Contoh riwayat generate mode preview",
        dibuat: new Date().toISOString()
      }
    ],
    [COLLECTIONS.PENGATURAN]: [
      {
        id: "default",
        namaOpd: "2.04.01.00. - DINAS PARIWISATA",
        defaultDelay: 1200,
        defaultPpn: "excel",
        prefixKet: "Jelajah Ruang Menoreh",
        diperbarui: new Date().toISOString()
      }
    ],
    [COLLECTIONS.PENGGUNA]: [
      {
        id: "usr_prev_admin",
        nama: "Admin RKA Preview",
        email: "admin@preview.local",
        role: "admin",
        status: "aktif",
        passwordHash: "",
        dibuat: new Date().toISOString()
      },
      {
        id: "usr_prev_op",
        nama: "Operator SIPD Preview",
        email: "operator@preview.local",
        role: "operator",
        status: "aktif",
        passwordHash: "",
        dibuat: new Date().toISOString()
      }
    ]
  };
}

async function pastikanFirebaseSiap() {
  if (IS_PREVIEW) return null;
  if (fb) return fb;

  const [appMod, authMod, fsMod] = await Promise.all([
    import("https://www.gstatic.com/firebasejs/11.0.2/firebase-app.js"),
    import("https://www.gstatic.com/firebasejs/11.0.2/firebase-auth.js"),
    import("https://www.gstatic.com/firebasejs/11.0.2/firebase-firestore.js")
  ]);

  const app = appMod.initializeApp(firebaseConfig);
  const auth = authMod.getAuth(app);
  const db = fsMod.getFirestore(app);
  fb = { app, auth, db, authMod, fsMod };
  return fb;
}

async function dbList(koleksi, opsi = {}) {
  if (IS_PREVIEW) {
    let data = [...(memoriPreview[koleksi] || [])];
    if (opsi.whereField) {
      data = data.filter((d) => d[opsi.whereField] === opsi.whereValue);
    }
    if (opsi.orderField) {
      const desc = opsi.orderDir !== "asc";
      data.sort((a, b) => {
        const va = a[opsi.orderField] ?? "";
        const vb = b[opsi.orderField] ?? "";
        if (va === vb) return 0;
        return desc ? (va < vb ? 1 : -1) : va > vb ? 1 : -1;
      });
    }
    if (opsi.maxLimit) data = data.slice(0, opsi.maxLimit);
    return data;
  }

  const { db, fsMod } = await pastikanFirebaseSiap();
  const ref = fsMod.collection(db, koleksi);
  const constraints = [];
  if (opsi.whereField) {
    constraints.push(fsMod.where(opsi.whereField, "==", opsi.whereValue));
  }
  if (opsi.orderField && !opsi.whereField) {
    constraints.push(fsMod.orderBy(opsi.orderField, opsi.orderDir || "desc"));
  }
  if (opsi.maxLimit) {
    constraints.push(fsMod.limit(opsi.maxLimit));
  }
  const q = constraints.length ? fsMod.query(ref, ...constraints) : ref;
  const snap = await fsMod.getDocs(q);
  const hasil = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
  if (opsi.orderField && opsi.whereField) {
    const desc = opsi.orderDir !== "asc";
    hasil.sort((a, b) => {
      const va = a[opsi.orderField] ?? "";
      const vb = b[opsi.orderField] ?? "";
      return desc ? (va < vb ? 1 : -1) : va > vb ? 1 : -1;
    });
  }
  return hasil;
}

async function dbCreate(koleksi, payload, customId = "") {
  const dataSimpan = {
    ...payload,
    dibuat: payload.dibuat || new Date().toISOString()
  };

  if (IS_PREVIEW) {
    const id = customId || buatId(koleksi.slice(0, 3));
    const item = { id, ...dataSimpan };
    memoriPreview[koleksi] = memoriPreview[koleksi] || [];
    const idx = memoriPreview[koleksi].findIndex((x) => x.id === id);
    if (idx >= 0) memoriPreview[koleksi][idx] = item;
    else memoriPreview[koleksi].unshift(item);
    return item;
  }

  const { db, fsMod } = await pastikanFirebaseSiap();
  if (customId) {
    const ref = fsMod.doc(db, koleksi, customId);
    await fsMod.setDoc(ref, dataSimpan, { merge: true });
    return { id: customId, ...dataSimpan };
  }
  const docRef = await fsMod.addDoc(fsMod.collection(db, koleksi), dataSimpan);
  return { id: docRef.id, ...dataSimpan };
}

async function dbBatchCreate(koleksi, items) {
  if (!items || items.length === 0) return [];
  if (IS_PREVIEW) {
    const hasil = items.map((it) => {
      const obj = { id: buatId("rnc"), ...it, dibuat: it.dibuat || new Date().toISOString() };
      memoriPreview[koleksi].push(obj);
      return obj;
    });
    return hasil;
  }

  const { db, fsMod } = await pastikanFirebaseSiap();
  const hasil = [];
  const ukuranChunk = 400;
  for (let i = 0; i < items.length; i += ukuranChunk) {
    const batch = fsMod.writeBatch(db);
    const potongan = items.slice(i, i + ukuranChunk);
    potongan.forEach((it) => {
      const ref = fsMod.doc(fsMod.collection(db, koleksi));
      const data = { ...it, dibuat: it.dibuat || new Date().toISOString() };
      batch.set(ref, data);
      hasil.push({ id: ref.id, ...data });
    });
    await batch.commit();
  }
  return hasil;
}

async function dbUpdate(koleksi, id, payload) {
  const dataBaru = { ...payload, diperbarui: new Date().toISOString() };
  if (IS_PREVIEW) {
    const list = memoriPreview[koleksi] || [];
    const idx = list.findIndex((x) => x.id === id);
    if (idx >= 0) {
      list[idx] = { ...list[idx], ...dataBaru };
      return list[idx];
    }
    return null;
  }

  const { db, fsMod } = await pastikanFirebaseSiap();
  const ref = fsMod.doc(db, koleksi, id);
  await fsMod.setDoc(ref, dataBaru, { merge: true });
  return { id, ...dataBaru };
}

async function dbDelete(koleksi, id) {
  if (IS_PREVIEW) {
    memoriPreview[koleksi] = (memoriPreview[koleksi] || []).filter((x) => x.id !== id);
    return true;
  }
  const { db, fsMod } = await pastikanFirebaseSiap();
  await fsMod.deleteDoc(fsMod.doc(db, koleksi, id));
  return true;
}

async function dbBatchDelete(koleksi, ids) {
  if (!ids || ids.length === 0) return true;
  if (IS_PREVIEW) {
    const setId = new Set(ids);
    memoriPreview[koleksi] = (memoriPreview[koleksi] || []).filter((x) => !setId.has(x.id));
    return true;
  }
  const { db, fsMod } = await pastikanFirebaseSiap();
  for (let i = 0; i < ids.length; i += 400) {
    const batch = fsMod.writeBatch(db);
    ids.slice(i, i + 400).forEach((id) => {
      batch.delete(fsMod.doc(db, koleksi, id));
    });
    await batch.commit();
  }
  return true;
}
// ===== AKHIR BLOK: DNC_DATA_LAYER =====

// ===== BLOK: DNC_AUTH =====
function terapkanTampilanPengguna(user) {
  APP_STATE.penggunaAktif = user;
  const halLogin = document.getElementById("dncHalamanLogin");
  const halApp = document.getElementById("dncAplikasi");

  if (!user) {
    halApp.classList.add("dnc-disembunyikan");
    halLogin.classList.remove("dnc-disembunyikan");
    return;
  }

  halLogin.classList.add("dnc-disembunyikan");
  halApp.classList.remove("dnc-disembunyikan");

  const inisial = (user.nama || user.email || "OP")
    .split(/\s+/)
    .slice(0, 2)
    .map((s) => s[0] || "")
    .join("")
    .toUpperCase();

  document.getElementById("dncAvatarUser").textContent = inisial || "OP";
  document.getElementById("dncSidebarNama").textContent = user.nama || user.email;
  document.getElementById("dncSidebarRole").textContent = user.role === "admin" ? "Administrator" : "Operator RKA";
  document.getElementById("dncHpUser").textContent = (user.nama || "Operator").split(" ")[0];

  const tabPengguna = document.getElementById("dncTabBtnPengguna");
  if (tabPengguna) {
    tabPengguna.classList.toggle("dnc-disembunyikan", user.role !== "admin");
  }
}

async function prosesLoginDnc(emailRaw, passwordRaw) {
  const email = teks(emailRaw);
  const password = String(passwordRaw || "");
  if (!email || !password) {
    throw new Error("Email dan kata sandi wajib diisi.");
  }

  if (IS_PREVIEW) {
    const cocok = memoriPreview[COLLECTIONS.PENGGUNA].find((u) => teks(u.email) === email);
    const role = cocok ? cocok.role : email.includes("admin") ? "admin" : "operator";
    const nama = cocok ? cocok.nama : role === "admin" ? "Admin RKA Preview" : "Operator SIPD Preview";
    terapkanTampilanPengguna({ id: cocok?.id || "prev_user", nama, email, role, sumberAuth: "preview" });
    await muatDataAwalAplikasi();
    tampilkanToast(`Selamat datang, ${nama} (Mode Preview).`, "sukses");
    return;
  }

  // Mode Produksi: Hybrid Auth (1. Firebase Auth untuk Admin, 2. Koleksi pengguna Firestore + SHA-256 untuk Operator)
  const { auth, authMod } = await pastikanFirebaseSiap();
  try {
    const cred = await authMod.signInWithEmailAndPassword(auth, email, password);
    const profilList = await dbList(COLLECTIONS.PENGGUNA, { whereField: "email", whereValue: email });
    const profil = profilList[0];
    if (profil && profil.status === "nonaktif") {
      await authMod.signOut(auth);
      throw new Error("Akun Anda sedang dinonaktifkan oleh Administrator.");
    }
    terapkanTampilanPengguna({
      id: cred.user.uid,
      nama: profil?.nama || cred.user.displayName || email.split("@")[0],
      email: cred.user.email,
      role: profil?.role || "admin",
      sumberAuth: "firebase_auth"
    });
    await muatDataAwalAplikasi();
    tampilkanToast("Login berhasil. Workspace produksi siap digunakan.", "sukses");
    return;
  } catch (errAuth) {
    // Jika bukan akun Firebase Auth, cek koleksi pengguna Firestore (role Operator/Non-Admin)
    const sandiHash = await hashTeks(password);
    const kandidat = await dbList(COLLECTIONS.PENGGUNA, { whereField: "email", whereValue: email });
    const cocok = kandidat.find((u) => u.passwordHash === sandiHash);
    if (!cocok) {
      throw new Error("Email atau kata sandi salah. Periksa kembali kredensial Anda.");
    }
    if (cocok.status === "nonaktif") {
      throw new Error("Akun operator ini berstatus nonaktif.");
    }
    terapkanTampilanPengguna({
      id: cocok.id,
      nama: cocok.nama,
      email: cocok.email,
      role: cocok.role || "operator",
      sumberAuth: "firestore_pengguna"
    });
    await muatDataAwalAplikasi();
    tampilkanToast(`Selamat datang, ${cocok.nama}.`, "sukses");
  }
}

async function keluarAplikasi() {
  if (!IS_PREVIEW && fb?.auth?.currentUser) {
    try {
      await fb.authMod.signOut(fb.auth);
    } catch (e) {
      console.warn(e);
    }
  }
  APP_STATE.dokumenList = [];
  APP_STATE.rincianList = [];
  APP_STATE.riwayatList = [];
  APP_STATE.penggunaList = [];
  APP_STATE.dokumenAktifId = "";
  APP_STATE.hasilGenerate = null;
  sudahDimuat.dokumen = false;
  sudahDimuat.rincianDokId = "";
  sudahDimuat.riwayat = false;
  sudahDimuat.pengaturan = false;
  sudahDimuat.pengguna = false;

  document.getElementById("dncFormLogin").reset();
  terapkanTampilanPengguna(null);
  tampilkanToast("Anda telah keluar dari aplikasi.", "info");
}
// ===== AKHIR BLOK: DNC_AUTH =====

// ===== BLOK: DNC_M1_DASHBOARD =====
function ambilDokumenAktif() {
  return APP_STATE.dokumenList.find((d) => d.id === APP_STATE.dokumenAktifId) || null;
}

async function muatRincianDokumenAktif(paksa = false) {
  const dokId = APP_STATE.dokumenAktifId;
  if (!dokId) {
    APP_STATE.rincianList = [];
    sudahDimuat.rincianDokId = "";
    return;
  }
  if (!paksa && sudahDimuat.rincianDokId === dokId) return;
  const rows = await dbList(COLLECTIONS.RINCIAN, {
    whereField: "dokumenId",
    whereValue: dokId,
    orderField: "urutan",
    orderDir: "asc"
  });
  APP_STATE.rincianList = rows;
  sudahDimuat.rincianDokId = dokId;
}

function isiDropdownDokumenAktif() {
  const sel = document.getElementById("dncSelectDokumenAktif");
  if (!sel) return;
  if (APP_STATE.dokumenList.length === 0) {
    sel.innerHTML = `<option value="">Belum ada dokumen RKA</option>`;
    return;
  }
  sel.innerHTML = APP_STATE.dokumenList
    .map((d) => {
      const selected = d.id === APP_STATE.dokumenAktifId ? "selected" : "";
      return `<option value="${esc(d.id)}" ${selected}>${esc(d.namaDokumen)} (${esc(d.tahunAnggaran || "-")})</option>`;
    })
    .join("");
}

async function renderDashboard() {
  isiDropdownDokumenAktif();
  const dok = ambilDokumenAktif();
  const items = APP_STATE.rincianList || [];

  const totalItem = items.length;
  const totalPagu = items.reduce((acc, it) => acc + angkaAman(it.jumlah), 0);
  const siapList = items.filter((it) => it.statusValidasi === "siap");
  const anomaliList = items.filter((it) => it.statusValidasi !== "siap");
  const persen = totalItem > 0 ? Math.round((siapList.length / totalItem) * 100) : 0;

  document.getElementById("kpiTotalDokumen").textContent = APP_STATE.dokumenList.length;
  document.getElementById("kpiTotalItem").textContent = totalItem;
  document.getElementById("kpiTotalPagu").textContent = formatRupiah(totalPagu);
  document.getElementById("kpiItemSiap").textContent = siapList.length;
  document.getElementById("kpiItemAnomali").textContent = anomaliList.length;

  document.getElementById("dncProgresPersen").textContent = `${persen}% (${siapList.length}/${totalItem} item siap)`;
  document.getElementById("dncProgresFill").style.width = `${persen}%`;

  // Metadata dokumen aktif
  const boxMeta = document.getElementById("dncInfoDokumenAktif");
  if (!dok) {
    boxMeta.innerHTML = `<div class="dnc-kotak-status">Belum ada dokumen RKA. Silakan buka menu <strong>Import Excel RKA</strong> untuk mengunggah file kertas kerja Anda.</div>`;
  } else {
    const selisihPagu = dok.paguTarget ? totalPagu - angkaAman(dok.paguTarget) : 0;
    const statusPaguHtml =
      dok.paguTarget > 0
        ? selisihPagu === 0
          ? `<span class="dnc-badge dnc-badge-ok">Cocok Pagu Target (${formatRupiah(dok.paguTarget)})</span>`
          : `<span class="dnc-badge dnc-badge-anomali">Selisih ${formatRupiah(selisihPagu)} dari Target ${formatRupiah(dok.paguTarget)}</span>`
        : `<span class="dnc-badge dnc-badge-info">Total Terhitung: ${formatRupiah(totalPagu)}</span>`;

    boxMeta.innerHTML = `
      <div class="dnc-subkartu">
        <div class="dnc-teks-kecil">SKPD / Organisasi</div>
        <div style="font-weight:700; color:var(--secondary);">${esc(dok.opd || "-")}</div>
      </div>
      <div class="dnc-subkartu">
        <div class="dnc-teks-kecil">Sub Kegiatan</div>
        <div style="font-weight:600;">${esc(dok.subKegiatan || "-")}</div>
      </div>
      <div class="dnc-grid-form-2">
        <div class="dnc-subkartu">
          <div class="dnc-teks-kecil">Sumber Dana &amp; TA</div>
          <div style="font-weight:600;">${esc(dok.sumberDana || "-")} (${esc(dok.tahunAnggaran || "-")})</div>
        </div>
        <div class="dnc-subkartu">
          <div class="dnc-teks-kecil">Sheet Sumber</div>
          <div style="font-weight:600;">${esc(dok.namaSheet || "-")}</div>
        </div>
      </div>
      <div>${statusPaguHtml}</div>
    `;
  }

  // Rekap kelompok kegiatan
  const mapKelompok = new Map();
  items.forEach((it) => {
    const k = it.kelompok || "Umum / Tanpa Kelompok";
    const cur = mapKelompok.get(k) || { kelompok: k, total: 0, siap: 0, anomali: 0, pagu: 0 };
    cur.total += 1;
    if (it.statusValidasi === "siap") cur.siap += 1;
    else cur.anomali += 1;
    cur.pagu += angkaAman(it.jumlah);
    mapKelompok.set(k, cur);
  });
  const listKelompok = Array.from(mapKelompok.values()).sort((a, b) => b.pagu - a.pagu);

  renderTabelDnc(
    "dncTbodyRingkasanKelompok",
    listKelompok,
    [
      { label: "Kelompok Kegiatan", render: (r) => `<strong>${esc(r.kelompok)}</strong>` },
      { label: "Jumlah Item", render: (r) => `${r.total} item` },
      { label: "Siap SIPD", render: (r) => `<span class="dnc-badge dnc-badge-ok">${r.siap}</span>` },
      {
        label: "Anomali",
        render: (r) =>
          r.anomali > 0
            ? `<span class="dnc-badge dnc-badge-anomali">${r.anomali}</span>`
            : `<span class="dnc-badge dnc-badge-netral">0</span>`
      },
      { label: "Subtotal Pagu (Rp)", render: (r) => `<span class="dnc-nominal">${formatRupiah(r.pagu)}</span>` }
    ],
    "Belum ada rincian pada dokumen aktif."
  );

  await renderGrafikPagu(items);
}

async function renderGrafikPagu(items) {
  const canvas = document.getElementById("dncGrafikPagu");
  if (!canvas) return;
  try {
    const ChartLib = await muatChartJs();
    const mode = document.getElementById("dncFilterGrafik")?.value || "kelompok";
    const map = new Map();

    items.forEach((it) => {
      const key =
        mode === "rekening"
          ? `${it.kodeRekening || "Lainnya"}`
          : it.kelompok || "Umum";
      map.set(key, (map.get(key) || 0) + angkaAman(it.jumlah));
    });

    const entries = Array.from(map.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 8);

    const labels = entries.length ? entries.map((e) => (e[0].length > 28 ? e[0].slice(0, 28) + "…" : e[0])) : ["Belum ada data"];
    const values = entries.length ? entries.map((e) => e[1]) : [0];

    if (APP_STATE.grafikInstance) {
      APP_STATE.grafikInstance.destroy();
    }

    APP_STATE.grafikInstance = new ChartLib(canvas, {
      type: "bar",
      data: {
        labels,
        datasets: [
          {
            label: "Pagu Anggaran (Rp)",
            data: values,
            backgroundColor: ["#2563EB", "#1B365D", "#0F766E", "#16A34A", "#F59E0B", "#6366F1", "#0284C7", "#64748B"],
            borderRadius: 6
          }
        ]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { display: false },
          tooltip: {
            callbacks: {
              label: (ctx) => formatRupiah(ctx.parsed.y)
            }
          }
        },
        scales: {
          y: {
            beginAtZero: true,
            ticks: {
              callback: (v) => (v >= 1000000 ? `${(v / 1000000).toFixed(0)} jt` : v.toLocaleString("id-ID"))
            }
          }
        }
      }
    });
  } catch (err) {
    console.warn("Grafik dilewati:", err);
  }
}
// ===== AKHIR BLOK: DNC_M1_DASHBOARD =====

// ===== BLOK: DNC_M2_IMPORT_EXCEL =====
const DNC_ITEM_LIKE_RE = /^(cetak|penggandaan|jilid|kertas|stopmap|headphone|headset|speaker|sewa|honorarium|uang\s+(pembinaan|hadiah|saku|transport)|atraksi|mc\s|perancang\s+pentas|backdrop|spanduk|baliho|flyer|kaos|penjor|snack|makan|minum|tenaga\s+harian|dekorasi|properti|setting|bintang\s+tamu|seminar\s+kit|bahan\s+cetak)\b/i;

function normNamaKelompokDnc(nama, fallback = "Umum") {
  const bersih = String(nama || "").replace(/^\[|\]$/g, "").replace(/\s+/g, " ").trim();
  return bersih || fallback;
}

function parseSheetRkaExcel(ws, namaFile, namaSheet, abaikanHidden = true) {
  const rows = window.XLSX.utils.sheet_to_json(ws, { header: 1, defval: null, raw: true });
  const rowMeta = ws["!rows"] || [];

  const meta = {
    namaDokumen: namaFile.replace(/\.(xlsx|xls)$/i, ""),
    namaFile,
    namaSheet,
    tahunAnggaran: new Date().getFullYear(),
    opd: APP_STATE.pengaturan.namaOpd || "",
    program: "",
    subKegiatan: "",
    sumberDana: "",
    lokasi: "",
    waktuPelaksanaan: "",
    keluaran: "",
    paguTarget: 0
  };

  let headerRowIdx = -1;
  let colMap = { kode: 0, uraian1: 1, uraian2: 2, koef: 3, vol: 4, sat: 5, harga: 6, ppn: 7, jumlah: 8 };

  // 1. Baca metadata header & deteksi baris kepala tabel secara dinamis (tahan offset kolom kosong)
  for (let r = 0; r < Math.min(rows.length, 45); r++) {
    const row = rows[r] || [];

    for (let c = 0; c <= Math.min(3, row.length - 1); c++) {
      const cellTxt = String(row[c] || "").trim();
      const nextTxt = String(row[c + 1] || "").trim();
      const low = cellTxt.toLowerCase();

      if (/tahun anggaran/i.test(cellTxt)) {
        const m = cellTxt.match(/20\d{2}/);
        if (m) meta.tahunAnggaran = Number(m[0]);
      }
      if ((low.includes("bidang urusan") || low === "organisasi") && nextTxt) meta.opd = nextTxt;
      if (low === "program" && nextTxt) meta.program = nextTxt.replace(/\s+/g, " ").trim();
      if (low === "sub kegiatan" && nextTxt) meta.subKegiatan = nextTxt.replace(/\s+/g, " ").trim();
      if (low.includes("sumber pendanaan") && nextTxt) meta.sumberDana = nextTxt;
      if (low === "lokasi" && nextTxt) meta.lokasi = nextTxt;
      if (low.includes("waktu pelaksanaan") && nextTxt) meta.waktuPelaksanaan = nextTxt;
      if (low.includes("keluaran sub kegiatan") && nextTxt) meta.keluaran = nextTxt;
      if (low.includes(`alokasi tahun ${meta.tahunAnggaran}`) || (low.includes("alokasi tahun") && angkaAman(row[c + 1]) > 0)) {
        meta.paguTarget = angkaAman(row[c + 1]);
      }

      // Deteksi baris header KODE REKENING di kolom c (mendukung kolom A ataupun B)
      if (headerRowIdx < 0 && low.includes("kode rekening") && nextTxt.toLowerCase().includes("uraian")) {
        headerRowIdx = r;
        colMap = {
          kode: c,
          uraian1: c + 1,
          uraian2: c + 2,
          koef: c + 3,
          vol: c + 4,
          sat: c + 5,
          harga: c + 6,
          ppn: c + 7,
          jumlah: c + 8
        };
        const batasKanan = Math.min(c + 9, row.length - 1);
        for (let k = c + 2; k <= batasKanan; k++) {
          const h = String(row[k] || "").toLowerCase();
          if (h.includes("jumlah")) colMap.jumlah = k;
        }
        const nextRow = rows[r + 1] || [];
        const batasSub = Math.min(c + 9, nextRow.length - 1);
        for (let k = c + 2; k <= batasSub; k++) {
          const sub = String(nextRow[k] || "").toLowerCase().trim();
          if (sub.includes("koef")) colMap.koef = k;
          else if (sub.includes("vol")) colMap.vol = k;
          else if (sub.includes("satuan")) colMap.sat = k;
          else if (sub.includes("harga")) colMap.harga = k;
          else if (sub.includes("ppn")) colMap.ppn = k;
        }
      }
    }

    if (headerRowIdx >= 0) break;
  }

  const startRow = headerRowIdx >= 0 ? headerRowIdx + 2 : 0;
  let kodeRekeningAktif = "";
  let namaRekeningAktif = "";
  let kelompokInduk = normNamaKelompokDnc(meta.keluaran, "Umum");
  let kelompokAktif = kelompokInduk;
  let baruSetelahRek = false;
  let sudahAdaBracket = false;
  let urutan = 0;
  const items = [];

  for (let r = startRow; r < rows.length; r++) {
    if (abaikanHidden && rowMeta[r]?.hidden) continue;
    const row = rows[r] || [];
    const kodeRaw = String(row[colMap.kode] ?? "").trim();
    const u1Raw = String(row[colMap.uraian1] ?? "").trim();
    const u2Raw = String(row[colMap.uraian2] ?? "").trim();
    const koefRaw = String(row[colMap.koef] ?? "").trim();
    const volRaw = row[colMap.vol];
    const satRaw = String(row[colMap.sat] ?? "").trim();
    const hargaRaw = row[colMap.harga];
    const ppnRaw = row[colMap.ppn];
    const jumlahRaw = row[colMap.jumlah];

    // Lewati baris nomor kolom (1, 2, 3, ...) atau baris kosong total
    if (kodeRaw === "1" && u1Raw === "2") continue;
    if (!kodeRaw && !u1Raw && !u2Raw && volRaw == null && hargaRaw == null) continue;

    // Deteksi baris Kode Rekening
    if (/^\d+(\.\d+)*$/.test(kodeRaw)) {
      if (kodeRaw === "5" && angkaAman(jumlahRaw) > 0 && meta.paguTarget === 0) {
        meta.paguTarget = angkaAman(jumlahRaw);
      }
      const segmen = kodeRaw.split(".").length;
      if (segmen >= 5) {
        kodeRekeningAktif = kodeRaw;
        namaRekeningAktif = u1Raw.replace(/\s+/g, " ").trim();
        // Reset ke kelompok induk tiap kali masuk akun rekening baru agar tidak bocor dari rekening sebelumnya
        kelompokAktif = kelompokInduk;
        baruSetelahRek = true;
        sudahAdaBracket = false;
      }
      continue;
    }

    const vol = angkaAman(volRaw);
    const harga = angkaAman(hargaRaw);
    const ppn = angkaAman(ppnRaw);
    const jumlah = angkaAman(jumlahRaw);

    // Deteksi baris Kelompok / Sub-Keluaran ketat:
    // 1) Baris berpola [Nama Kelompok] dengan jumlah > 0 -> selalu valid sebagai kelompok aktif
    // 2) Baris judul induk non-bracket hanya diterima tepat setelah kode rekening, sebelum ada [bracket],
    //    memiliki subtotal > 0, satu baris, tanpa spesifikasi kurung, dan bukan nama item rincian
    // 3) Baris rincian bervolume kosong / jumlah 0 diabaikan agar tidak memecah kelompok kegiatan
    if (!kodeRaw && u2Raw && (volRaw === null || volRaw === "") && (hargaRaw === null || hargaRaw === "") && !koefRaw) {
      const bersih = u2Raw.replace(/\s+/g, " ").trim();
      if (/^\[.+\]$/.test(bersih)) {
        if (jumlah > 0) {
          kelompokAktif = normNamaKelompokDnc(bersih.slice(1, -1), kelompokInduk);
        }
        sudahAdaBracket = true;
        baruSetelahRek = false;
      } else if (
        baruSetelahRek &&
        !sudahAdaBracket &&
        jumlah > 0 &&
        !u2Raw.includes("\n") &&
        bersih.length >= 3 &&
        bersih.length <= 95 &&
        !bersih.includes("(") &&
        !DNC_ITEM_LIKE_RE.test(bersih)
      ) {
        kelompokInduk = bersih;
        kelompokAktif = bersih;
        baruSetelahRek = false;
      }
      continue;
    }

    // Deteksi baris item rincian belanja
    baruSetelahRek = false;
    const teksUraianPenuh = u2Raw || u1Raw;
    if (!teksUraianPenuh) continue;
    if (abaikanHidden && vol <= 0 && jumlah <= 0) continue;
    if (vol <= 0 && harga <= 0 && jumlah <= 0) continue;

    // Pisahkan uraian utama dan spesifikasi jika multi-baris atau berpola kurung
    let uraian = teksUraianPenuh;
    let spesifikasi = "";
    if (teksUraianPenuh.includes("\n")) {
      const baris = teksUraianPenuh.split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
      uraian = baris[0] || teksUraianPenuh;
      spesifikasi = baris
        .slice(1)
        .join(" | ")
        .replace(/^(spesifikasi|sepsifikasi)\s*:\s*/i, "")
        .trim();
    } else {
      const cocokKurung = teksUraianPenuh.match(/^([^(]+?)\s*\((.+)\)$/);
      if (cocokKurung) {
        uraian = cocokKurung[1].trim();
        spesifikasi = cocokKurung[2].trim();
      }
    }

    urutan += 1;
    const itemBaru = {
      urutan,
      kodeRekening: kodeRekeningAktif || "BELUM-TERDETEKSI",
      namaRekening: namaRekeningAktif || "-",
      kelompok: kelompokAktif || kelompokInduk || "Umum",
      uraian: uraian.replace(/\s+/g, " ").trim(),
      spesifikasi,
      koefisien: koefRaw || (vol > 0 && satRaw ? `${vol} ${satRaw}` : ""),
      volume: vol,
      satuan: satRaw,
      harga,
      ppn,
      jumlah: jumlah > 0 ? Math.round(jumlah) : Math.round(vol * harga * (1 + ppn / 100))
    };

    const hasilVal = validasiItemRka(itemBaru);
    itemBaru.statusValidasi = hasilVal.statusValidasi;
    itemBaru.catatanValidasi = hasilVal.catatanValidasi;
    items.push(itemBaru);
  }

  return { meta, items };
}

function tampilkanPreviewImport() {
  const { items, meta } = APP_STATE.importDraft;
  const box = document.getElementById("dncPreviewImportBox");
  const stat = document.getElementById("dncImportStatGrid");
  if (!meta) return;

  document.getElementById("dncInputNamaDokumen").value = meta.namaDokumen || "";
  document.getElementById("dncInputTahunAnggaran").value = meta.tahunAnggaran || 2027;
  document.getElementById("dncInputOpd").value = meta.opd || "";
  document.getElementById("dncInputSubKegiatan").value = meta.subKegiatan || "";
  document.getElementById("dncInputSumberDana").value = meta.sumberDana || "";

  const totalPagu = items.reduce((s, it) => s + angkaAman(it.jumlah), 0);
  const jumlahSiap = items.filter((it) => it.statusValidasi === "siap").length;
  const jumlahAnomali = items.length - jumlahSiap;

  stat.className = `dnc-kotak-status ${jumlahAnomali > 0 ? "dnc-kotak-status-warn" : "dnc-kotak-status-ok"}`;
  stat.innerHTML = `
    <strong>Hasil Parsing Sheet "${esc(meta.namaSheet)}":</strong>
    Ditemukan <strong>${items.length}</strong> rincian aktif |
    Siap SIPD: <strong>${jumlahSiap}</strong> |
    Anomali: <strong>${jumlahAnomali}</strong> |
    Total Pagu Terhitung: <strong>${formatRupiah(totalPagu)}</strong>
    ${meta.paguTarget > 0 ? ` (Target RKA: ${formatRupiah(meta.paguTarget)})` : ""}
  `;

  renderTabelDnc(
    "dncTbodyPreviewImport",
    items.slice(0, 60),
    [
      { label: "No", render: (r) => r.urutan },
      { label: "Kode Rekening", render: (r) => `<span class="dnc-mono">${esc(r.kodeRekening)}</span>` },
      {
        label: "Kelompok & Uraian",
        render: (r) =>
          `<strong>${esc(r.uraian)}</strong><span class="dnc-teks-kecil">[${esc(r.kelompok)}] ${esc(r.spesifikasi)}</span>`
      },
      { label: "Vol & Satuan", render: (r) => `${r.volume} ${esc(r.satuan)}` },
      { label: "Harga Satuan", render: (r) => formatRupiah(r.harga) },
      { label: "Jumlah (Rp)", render: (r) => `<span class="dnc-nominal">${formatRupiah(r.jumlah)}</span>` },
      {
        label: "Status",
        render: (r) =>
          r.statusValidasi === "siap"
            ? `<span class="dnc-badge dnc-badge-ok">Siap</span>`
            : `<span class="dnc-badge dnc-badge-anomali" title="${esc(r.catatanValidasi)}">Anomali</span>`
      }
    ],
    "Tidak ada rincian belanja aktif yang ditemukan pada sheet ini."
  );

  box.classList.remove("dnc-disembunyikan");
}

function prosesSheetTerpilih() {
  const wb = APP_STATE.importDraft.workbook;
  if (!wb) return;
  const namaSheet = document.getElementById("dncSelectSheet").value;
  const abaikanHidden = document.getElementById("dncCekAbaikanHidden").checked;
  const ws = wb.Sheets[namaSheet];
  if (!ws) return;

  const { meta, items } = parseSheetRkaExcel(ws, APP_STATE.importDraft.namaFile, namaSheet, abaikanHidden);
  APP_STATE.importDraft.sheetAktif = namaSheet;
  APP_STATE.importDraft.meta = meta;
  APP_STATE.importDraft.items = items;
  tampilkanPreviewImport();
}

async function tanganiFileExcel(file) {
  if (!file) return;
  if (!/\.(xlsx|xls)$/i.test(file.name)) {
    tampilkanToast("Format file harus .xlsx atau .xls.", "error");
    return;
  }
  if (!window.XLSX) {
    tampilkanToast("Pustaka Excel (SheetJS) masih dimuat, coba sesaat lagi.", "error");
    return;
  }

  try {
    const buffer = await file.arrayBuffer();
    const wb = window.XLSX.read(buffer, { type: "array" });
    APP_STATE.importDraft.workbook = wb;
    APP_STATE.importDraft.namaFile = file.name;

    const infoEl = document.getElementById("dncInfoFileDipilih");
    infoEl.innerHTML = `File dipilih: <strong>${esc(file.name)}</strong> (${(file.size / 1024).toFixed(1)} KB) — ${wb.SheetNames.length} sheet terdeteksi.`;
    infoEl.classList.remove("dnc-disembunyikan");

    const selSheet = document.getElementById("dncSelectSheet");
    const defaultSheet =
      wb.SheetNames.find((s) => /entry\s*sipd/i.test(s)) ||
      wb.SheetNames.find((s) => /pasca\s*desk/i.test(s)) ||
      wb.SheetNames[0];

    selSheet.innerHTML = wb.SheetNames
      .map((s) => `<option value="${esc(s)}" ${s === defaultSheet ? "selected" : ""}>${esc(s)}</option>`)
      .join("");

    document.getElementById("dncFormMetaImport").classList.remove("dnc-disembunyikan");
    prosesSheetTerpilih();
    tampilkanToast(`File Excel berhasil dibaca (${wb.SheetNames.length} sheet).`, "sukses");
  } catch (err) {
    tampilkanToast("Gagal membaca file Excel: " + (err?.message || "Format tidak valid"), "error");
  }
}

async function simpanDraftImport() {
  const { items, meta } = APP_STATE.importDraft;
  if (!meta || !items || items.length === 0) {
    tampilkanToast("Tidak ada item rincian untuk disimpan.", "error");
    return;
  }

  const namaDokumen = document.getElementById("dncInputNamaDokumen").value.trim() || meta.namaDokumen;
  const duplikat = APP_STATE.dokumenList.some(
    (d) => teks(d.namaDokumen) === teks(namaDokumen) && Number(d.tahunAnggaran) === Number(document.getElementById("dncInputTahunAnggaran").value)
  );
  if (duplikat) {
    throw new Error("Nama dokumen untuk tahun anggaran ini sudah ada. Gunakan nama berbeda agar tidak duplikat.");
  }

  const dokPayload = {
    namaDokumen,
    namaFile: meta.namaFile,
    namaSheet: meta.namaSheet,
    tahunAnggaran: Number(document.getElementById("dncInputTahunAnggaran").value) || 2027,
    opd: document.getElementById("dncInputOpd").value.trim(),
    program: meta.program || "",
    subKegiatan: document.getElementById("dncInputSubKegiatan").value.trim(),
    sumberDana: document.getElementById("dncInputSumberDana").value.trim(),
    lokasi: meta.lokasi || "",
    waktuPelaksanaan: meta.waktuPelaksanaan || "",
    keluaran: meta.keluaran || "",
    paguTarget: meta.paguTarget || 0,
    jumlahItem: items.length,
    totalPagu: items.reduce((s, x) => s + angkaAman(x.jumlah), 0),
    dibuatOleh: APP_STATE.penggunaAktif?.nama || "Operator"
  };

  const dokBaru = await dbCreate(COLLECTIONS.DOKUMEN, dokPayload);
  const rincianPayload = items.map((it) => ({ ...it, dokumenId: dokBaru.id }));
  const rincianTersimpan = await dbBatchCreate(COLLECTIONS.RINCIAN, rincianPayload);

  APP_STATE.dokumenList.unshift(dokBaru);
  APP_STATE.dokumenAktifId = dokBaru.id;
  APP_STATE.rincianList = rincianTersimpan;
  sudahDimuat.rincianDokId = dokBaru.id;

  resetAreaImport();
  renderTabelDokumen();
  await renderDashboard();
  tampilkanToast(`Dokumen "${namaDokumen}" (${rincianTersimpan.length} item) berhasil disimpan & diaktifkan.`, "sukses");
  bukaHalaman("rincian");
}

function resetAreaImport() {
  APP_STATE.importDraft = { workbook: null, namaFile: "", sheetAktif: "", items: [], meta: null };
  document.getElementById("dncInputFileExcel").value = "";
  document.getElementById("dncInfoFileDipilih").classList.add("dnc-disembunyikan");
  document.getElementById("dncFormMetaImport").classList.add("dnc-disembunyikan");
  document.getElementById("dncPreviewImportBox").classList.add("dnc-disembunyikan");
}

function renderTabelDokumen() {
  renderTabelDnc(
    "dncTbodyDokumen",
    APP_STATE.dokumenList,
    [
      {
        label: "Nama Dokumen & Sheet",
        render: (d) =>
          `<strong>${esc(d.namaDokumen)}</strong><span class="dnc-teks-kecil">Sheet: ${esc(d.namaSheet || "-")} • ${esc(d.opd || "-")}</span>`
      },
      { label: "TA / Sumber Dana", render: (d) => `${esc(d.tahunAnggaran || "-")}<span class="dnc-teks-kecil">${esc(d.sumberDana || "-")}</span>` },
      {
        label: "Jumlah Item",
        render: (d) => {
          const jml = d.id === APP_STATE.dokumenAktifId ? APP_STATE.rincianList.length : d.jumlahItem ?? "-";
          return `${jml} item`;
        }
      },
      {
        label: "Total Pagu",
        render: (d) => {
          const pagu =
            d.id === APP_STATE.dokumenAktifId
              ? APP_STATE.rincianList.reduce((s, x) => s + angkaAman(x.jumlah), 0)
              : d.totalPagu ?? d.paguTarget ?? 0;
          return `<span class="dnc-nominal">${formatRupiah(pagu)}</span>`;
        }
      },
      {
        label: "Status",
        render: (d) =>
          d.id === APP_STATE.dokumenAktifId
            ? `<span class="dnc-badge dnc-badge-ok">Workspace Aktif</span>`
            : `<span class="dnc-badge dnc-badge-netral">Tersimpan</span>`
      },
      {
        label: "Aksi",
        className: "dnc-sel-aksi",
        render: (d) => `
          <div class="dnc-tombol-aksi-grup">
            <button type="button" class="dnc-tombol dnc-tombol-sekunder dnc-tombol-kecil dnc-btn-pilih-dok" data-id="${esc(d.id)}">Pilih</button>
            <button type="button" class="dnc-tombol dnc-tombol-bahaya dnc-tombol-kecil dnc-btn-hapus-dok" data-id="${esc(d.id)}">Hapus</button>
          </div>`
      }
    ],
    "Belum ada dokumen RKA tersimpan. Unggah file Excel di atas."
  );

  document.querySelectorAll(".dnc-btn-pilih-dok").forEach((btn) => {
    btn.addEventListener("click", async () => {
      APP_STATE.dokumenAktifId = btn.dataset.id;
      await muatRincianDokumenAktif(true);
      renderTabelDokumen();
      await renderDashboard();
      tampilkanToast("Dokumen workspace aktif berhasil diganti.", "sukses");
    });
  });

  document.querySelectorAll(".dnc-btn-hapus-dok").forEach((btn) => {
    btn.addEventListener("click", () => {
      const dok = APP_STATE.dokumenList.find((x) => x.id === btn.dataset.id);
      if (!dok) return;
      bukaKonfirmasi({
        judul: "Hapus Dokumen RKA",
        pesan: `Yakin menghapus dokumen "${dok.namaDokumen}" beserta seluruh rincian belanjanya? Tindakan ini tidak dapat dibatalkan.`,
        labelYa: "Ya, Hapus Dokumen",
        onConfirm: async () => {
          // Validasi relasi riwayat: jika ada riwayat memakai dokumen ini, cegah jika tidak ingin jejak audit hilang atau hapus rinciannya dulu
          const rincianTerkait = await dbList(COLLECTIONS.RINCIAN, { whereField: "dokumenId", whereValue: dok.id });
          await dbBatchDelete(COLLECTIONS.RINCIAN, rincianTerkait.map((r) => r.id));
          await dbDelete(COLLECTIONS.DOKUMEN, dok.id);

          APP_STATE.dokumenList = APP_STATE.dokumenList.filter((x) => x.id !== dok.id);
          if (APP_STATE.dokumenAktifId === dok.id) {
            APP_STATE.dokumenAktifId = APP_STATE.dokumenList[0]?.id || "";
            await muatRincianDokumenAktif(true);
          }
          renderTabelDokumen();
          await renderDashboard();
          tampilkanToast("Dokumen dan seluruh rinciannya berhasil dihapus.", "sukses");
        }
      });
    });
  });
}

function muatSampelPreviewRka() {
  if (!IS_PREVIEW) return;
  const itemsSample = [
    {
      urutan: 1,
      kodeRekening: "5.1.02.01.01.0005",
      namaRekening: "Belanja Bahan-Bahan Baku",
      kelompok: "Jelajah Ruang Menoreh",
      uraian: "Penjor",
      spesifikasi: "Penjor bahan dari janur dan bambu",
      koefisien: "8 buah",
      volume: 8,
      satuan: "buah",
      harga: 512000,
      ppn: 0,
      jumlah: 4096000
    },
    {
      urutan: 2,
      kodeRekening: "5.1.02.01.01.0025",
      namaRekening: "Belanja Alat/Bahan untuk Kegiatan Kantor-Kertas dan Cover",
      kelompok: "Jelajah Ruang Menoreh",
      uraian: "Kertas HVS Folio",
      spesifikasi: "70 gsm (fotocopy) Folio",
      koefisien: "3 rim",
      volume: 3,
      satuan: "rim",
      harga: 67000,
      ppn: 0,
      jumlah: 201000
    }
  ].map((it) => ({ ...it, ...validasiItemRka(it) }));

  APP_STATE.importDraft = {
    workbook: null,
    namaFile: "Sampel_RKA_Menoreh_2027.xlsx",
    sheetAktif: "Entry SIPD",
    items: itemsSample,
    meta: {
      namaDokumen: `Sampel RKA Menoreh ${Date.now().toString().slice(-3)}`,
      namaFile: "Sampel_RKA_Menoreh_2027.xlsx",
      namaSheet: "Entry SIPD",
      tahunAnggaran: 2027,
      opd: "2.04.01.00. - DINAS PARIWISATA",
      program: "1.03.13 PROGRAM PENYELENGGARAAN KEISTIMEWAAN YOGYAKARTA URUSAN TATA RUANG",
      subKegiatan: "1.03.13.5.02.04 Pemanfaatan Ruang Satuan Ruang Strategis Perbukitan Menoreh",
      sumberDana: "DANA KEISTIMEWAAN DIY",
      paguTarget: 4297000
    }
  };
  document.getElementById("dncSelectSheet").innerHTML = `<option value="Entry SIPD">Entry SIPD</option>`;
  document.getElementById("dncFormMetaImport").classList.remove("dnc-disembunyikan");
  tampilkanPreviewImport();
  tampilkanToast("Data sampel preview dimuat ke area pratinjau.", "info");
}
// ===== AKHIR BLOK: DNC_M2_IMPORT_EXCEL =====

// ===== BLOK: DNC_M3_RINCIAN =====
function isiFilterRincian() {
  const items = APP_STATE.rincianList || [];
  const selKel = document.getElementById("dncFilterKelompok");
  const selRek = document.getElementById("dncFilterRekening");
  const curKel = selKel.value;
  const curRek = selRek.value;

  const kelompokSet = [...new Set(items.map((x) => x.kelompok || "Umum"))].sort();
  const rekSet = [...new Set(items.map((x) => x.kodeRekening || "-"))].sort();

  selKel.innerHTML =
    `<option value="">Semua Kelompok Kegiatan</option>` +
    kelompokSet.map((k) => `<option value="${esc(k)}" ${k === curKel ? "selected" : ""}>${esc(k)}</option>`).join("");

  selRek.innerHTML =
    `<option value="">Semua Kode Rekening</option>` +
    rekSet.map((r) => `<option value="${esc(r)}" ${r === curRek ? "selected" : ""}>${esc(r)}</option>`).join("");
}

function renderHalamanRincian() {
  isiFilterRincian();
  const tab = APP_STATE.tabRincianAktif;
  const wadahItem = document.getElementById("dncWadahTabelRincian");
  const wadahRek = document.getElementById("dncWadahTabelRekening");

  if (tab === "rekening") {
    wadahItem.classList.add("dnc-disembunyikan");
    wadahRek.classList.remove("dnc-disembunyikan");

    const mapRek = new Map();
    APP_STATE.rincianList.forEach((it) => {
      const k = it.kodeRekening || "-";
      const cur = mapRek.get(k) || { kodeRekening: k, namaRekening: it.namaRekening || "-", totalItem: 0, pagu: 0 };
      cur.totalItem += 1;
      cur.pagu += angkaAman(it.jumlah);
      mapRek.set(k, cur);
    });
    const listRek = Array.from(mapRek.values()).sort((a, b) => a.kodeRekening.localeCompare(b.kodeRekening));
    document.getElementById("dncInfoJumlahRincian").textContent = `Menampilkan ${listRek.length} rekening belanja`;

    renderTabelDnc(
      "dncTbodyRekening",
      listRek,
      [
        { label: "Kode Rekening", render: (r) => `<span class="dnc-mono">${esc(r.kodeRekening)}</span>` },
        { label: "Nama Rekening Belanja", render: (r) => esc(r.namaRekening) },
        { label: "Jumlah Item", render: (r) => `${r.totalItem} item` },
        { label: "Total Pagu Rekening (Rp)", render: (r) => `<span class="dnc-nominal">${formatRupiah(r.pagu)}</span>` }
      ],
      "Belum ada rekening belanja pada dokumen aktif."
    );
    return;
  }

  wadahRek.classList.add("dnc-disembunyikan");
  wadahItem.classList.remove("dnc-disembunyikan");

  const cari = teks(document.getElementById("dncCariRincian").value);
  const fKel = document.getElementById("dncFilterKelompok").value;
  const fRek = document.getElementById("dncFilterRekening").value;

  const tersaring = APP_STATE.rincianList.filter((it) => {
    if (tab === "siap" && it.statusValidasi !== "siap") return false;
    if (tab === "anomali" && it.statusValidasi === "siap") return false;
    if (fKel && (it.kelompok || "Umum") !== fKel) return false;
    if (fRek && (it.kodeRekening || "-") !== fRek) return false;
    if (cari) {
      const gabung = teks(`${it.kodeRekening} ${it.namaRekening} ${it.kelompok} ${it.uraian} ${it.spesifikasi}`);
      if (!gabung.includes(cari)) return false;
    }
    return true;
  });

  const subTotal = tersaring.reduce((s, x) => s + angkaAman(x.jumlah), 0);
  document.getElementById("dncInfoJumlahRincian").textContent = `Menampilkan ${tersaring.length} dari ${APP_STATE.rincianList.length} item (${formatRupiah(subTotal)})`;

  renderTabelDnc(
    "dncTbodyRincian",
    tersaring,
    [
      {
        label: "Kode Rekening",
        render: (r) => `<span class="dnc-mono">${esc(r.kodeRekening)}</span><span class="dnc-teks-kecil">${esc(r.namaRekening)}</span>`
      },
      {
        label: "Uraian, Kelompok & Spesifikasi",
        render: (r) =>
          `<strong>${esc(r.uraian)}</strong><span class="dnc-teks-kecil">[${esc(r.kelompok || "Umum")}] ${esc(r.spesifikasi || "-")}</span>`
      },
      { label: "Koefisien / Vol", render: (r) => `${esc(r.koefisien || `${r.volume} ${r.satuan}`)}` },
      {
        label: "Harga & PPN",
        render: (r) => `${formatRupiah(r.harga)}<span class="dnc-teks-kecil">PPN: ${angkaAman(r.ppn)}%</span>`
      },
      { label: "Jumlah (Rp)", render: (r) => `<span class="dnc-nominal">${formatRupiah(r.jumlah)}</span>` },
      {
        label: "Status",
        render: (r) =>
          r.statusValidasi === "siap"
            ? `<span class="dnc-badge dnc-badge-ok">Siap SIPD</span>`
            : `<span class="dnc-badge dnc-badge-anomali" title="${esc(r.catatanValidasi)}">Anomali</span><span class="dnc-teks-kecil">${esc(r.catatanValidasi)}</span>`
      },
      {
        label: "Aksi",
        className: "dnc-sel-aksi",
        render: (r) => `
          <div class="dnc-tombol-aksi-grup">
            <button type="button" class="dnc-tombol dnc-tombol-sekunder dnc-tombol-kecil dnc-btn-edit-item" data-id="${esc(r.id)}">Ubah</button>
            <button type="button" class="dnc-tombol dnc-tombol-bahaya dnc-tombol-kecil dnc-btn-hapus-item" data-id="${esc(r.id)}">Hapus</button>
          </div>`
      }
    ],
    "Tidak ada rincian belanja yang sesuai filter."
  );

  document.querySelectorAll(".dnc-btn-edit-item").forEach((btn) => {
    btn.addEventListener("click", () => bukaFormItemRincian(btn.dataset.id));
  });

  document.querySelectorAll(".dnc-btn-hapus-item").forEach((btn) => {
    btn.addEventListener("click", () => {
      const it = APP_STATE.rincianList.find((x) => x.id === btn.dataset.id);
      if (!it) return;
      bukaKonfirmasi({
        judul: "Hapus Item Rincian",
        pesan: `Hapus rincian "${it.uraian}" (${formatRupiah(it.jumlah)}) dari dokumen aktif?`,
        labelYa: "Ya, Hapus",
        onConfirm: async () => {
          await dbDelete(COLLECTIONS.RINCIAN, it.id);
          APP_STATE.rincianList = APP_STATE.rincianList.filter((x) => x.id !== it.id);
          await sinkronTotalDokumenAktif();
          renderHalamanRincian();
          await renderDashboard();
          tampilkanToast("Item rincian berhasil dihapus.", "sukses");
        }
      });
    });
  });
}

async function sinkronTotalDokumenAktif() {
  const dok = ambilDokumenAktif();
  if (!dok) return;
  const totalPagu = APP_STATE.rincianList.reduce((s, x) => s + angkaAman(x.jumlah), 0);
  dok.jumlahItem = APP_STATE.rincianList.length;
  dok.totalPagu = totalPagu;
  await dbUpdate(COLLECTIONS.DOKUMEN, dok.id, { jumlahItem: dok.jumlahItem, totalPagu });
}

function bukaFormItemRincian(itemId = "") {
  if (!APP_STATE.dokumenAktifId) {
    tampilkanToast("Pilih atau import dokumen RKA terlebih dahulu.", "error");
    return;
  }
  const existing = itemId ? APP_STATE.rincianList.find((x) => x.id === itemId) : null;

  bukaModalFormDnc({
    judul: existing ? "Ubah Rincian Belanja" : "Tambah Rincian Belanja Baru",
    labelSimpan: existing ? "Simpan Perubahan" : "Tambahkan Item",
    nilaiAwal: existing || { ppn: 0, volume: 1, kelompok: ambilDokumenAktif()?.keluaran || "Umum" },
    fields: [
      { name: "kodeRekening", label: "Kode Rekening (contoh: 5.1.02.01.01.0005)", required: true },
      { name: "namaRekening", label: "Nama Rekening Belanja", required: true },
      { name: "kelompok", label: "Kelompok / Sub-Keluaran", required: true },
      { name: "uraian", label: "Uraian Komponen / Barang / Jasa", required: true },
      { name: "spesifikasi", label: "Spesifikasi Detail", type: "textarea" },
      { name: "koefisien", label: "Koefisien (contoh: 8 buah atau 2 orang x 1 hari)" },
      { name: "volume", label: "Volume", type: "number", step: "any", min: 0, required: true },
      { name: "satuan", label: "Satuan (buah, rim, paket, OJ, dll.)", required: true },
      { name: "harga", label: "Harga Satuan (Rp)", type: "number", step: "any", min: 0, required: true },
      { name: "ppn", label: "PPN (%)", type: "number", step: "any", min: 0, defaultValue: 0 }
    ],
    onSubmit: async (data) => {
      if (!data.kodeRekening || !data.uraian) {
        tampilkanToast("Kode rekening dan uraian wajib diisi.", "error");
        return false;
      }
      const jumlahHitung = Math.round(angkaAman(data.volume) * angkaAman(data.harga) * (1 + angkaAman(data.ppn) / 100));
      const payload = {
        ...data,
        dokumenId: APP_STATE.dokumenAktifId,
        koefisien: data.koefisien || `${data.volume} ${data.satuan}`,
        jumlah: jumlahHitung,
        urutan: existing ? existing.urutan : APP_STATE.rincianList.length + 1
      };
      const hasilVal = validasiItemRka(payload);
      payload.statusValidasi = hasilVal.statusValidasi;
      payload.catatanValidasi = hasilVal.catatanValidasi;

      if (existing) {
        const updated = await dbUpdate(COLLECTIONS.RINCIAN, existing.id, payload);
        const idx = APP_STATE.rincianList.findIndex((x) => x.id === existing.id);
        if (idx >= 0) APP_STATE.rincianList[idx] = { ...existing, ...updated };
        tampilkanToast("Rincian belanja berhasil diperbarui.", "sukses");
      } else {
        const created = await dbCreate(COLLECTIONS.RINCIAN, payload);
        APP_STATE.rincianList.push(created);
        tampilkanToast("Rincian belanja baru berhasil ditambahkan.", "sukses");
      }

      await sinkronTotalDokumenAktif();
      renderHalamanRincian();
      await renderDashboard();
      return true;
    }
  });
}

async function hitungUlangOtomatisAnomali() {
  if (!APP_STATE.rincianList.length) {
    tampilkanToast("Belum ada rincian pada dokumen aktif.", "info");
    return;
  }
  let jumlahDiperbaiki = 0;
  for (const item of APP_STATE.rincianList) {
    const hitungBaru = Math.round(angkaAman(item.volume) * angkaAman(item.harga) * (1 + angkaAman(item.ppn) / 100));
    const kandidat = { ...item, jumlah: hitungBaru };
    const val = validasiItemRka(kandidat);
    if (item.jumlah !== hitungBaru || item.statusValidasi !== val.statusValidasi) {
      item.jumlah = hitungBaru;
      item.statusValidasi = val.statusValidasi;
      item.catatanValidasi = val.catatanValidasi;
      await dbUpdate(COLLECTIONS.RINCIAN, item.id, {
        jumlah: hitungBaru,
        statusValidasi: val.statusValidasi,
        catatanValidasi: val.catatanValidasi
      });
      jumlahDiperbaiki += 1;
    }
  }
  await sinkronTotalDokumenAktif();
  renderHalamanRincian();
  await renderDashboard();
  tampilkanToast(
    jumlahDiperbaiki > 0
      ? `${jumlahDiperbaiki} item berhasil dihitung ulang dan diperbarui.`
      : "Seluruh perhitungan rincian sudah sesuai.",
    "sukses"
  );
}

function eksporExcelBersih() {
  if (!window.XLSX || !APP_STATE.rincianList.length) {
    tampilkanToast("Tidak ada data rincian untuk diekspor.", "error");
    return;
  }
  const dok = ambilDokumenAktif();
  const rows = APP_STATE.rincianList.map((r, i) => ({
    No: i + 1,
    "Kode Rekening": r.kodeRekening,
    "Nama Rekening": r.namaRekening,
    "Kelompok Kegiatan": r.kelompok,
    Uraian: r.uraian,
    Spesifikasi: r.spesifikasi,
    Koefisien: r.koefisien,
    Volume: r.volume,
    Satuan: r.satuan,
    "Harga Satuan": r.harga,
    "PPN (%)": r.ppn,
    "Jumlah (Rp)": r.jumlah,
    Status: r.statusValidasi,
    Catatan: r.catatanValidasi
  }));

  const ws = window.XLSX.utils.json_to_sheet(rows);
  const wb = window.XLSX.utils.book_new();
  window.XLSX.utils.book_append_sheet(wb, ws, "RKA_Siap_SIPD");
  const namaAman = (dok?.namaDokumen || "RKA_SIPD").replace(/[^a-zA-Z0-9_-]+/g, "_");
  window.XLSX.writeFile(wb, `${namaAman}_Bersih.xlsx`);
  tampilkanToast("File Excel bersih berhasil diunduh.", "sukses");
}
// ===== AKHIR BLOK: DNC_M3_RINCIAN =====

// ===== BLOK: DNC_M4_GENERATOR =====
function renderChecklistGenerator() {
  const wadah = document.getElementById("dncChecklistKegiatan");
  const items = APP_STATE.rincianList || [];
  if (!items.length) {
    wadah.innerHTML = `<div class="dnc-kartu-sub" style="padding:8px;">Belum ada rincian pada dokumen aktif. Import RKA terlebih dahulu.</div>`;
    return;
  }

  const map = new Map();
  items.forEach((it) => {
    const k = it.kelompok || "Umum";
    const cur = map.get(k) || { kelompok: k, count: 0, pagu: 0 };
    cur.count += 1;
    cur.pagu += angkaAman(it.jumlah);
    map.set(k, cur);
  });

  wadah.innerHTML = Array.from(map.values())
    .map(
      (g, i) => `
      <label class="dnc-checklist-item">
        <span class="dnc-checklist-kiri">
          <input type="checkbox" class="dnc-cek-kelompok" value="${esc(g.kelompok)}" checked>
          <span><strong>${esc(g.kelompok)}</strong> (${g.count} item)</span>
        </span>
        <span class="dnc-nominal">${formatRupiah(g.pagu)}</span>
      </label>`
    )
    .join("");
}

async function rapikanKelompokKegiatanAktif() {
  const dok = ambilDokumenAktif();
  if (!dok || !APP_STATE.rincianList.length) {
    tampilkanToast("Belum ada dokumen RKA atau rincian aktif untuk dirapikan.", "info");
    return;
  }

  const adalahKelompokTidakValid = (namaKelompok, uraianItem) => {
    const k = normNamaKelompokDnc(namaKelompok, "");
    if (!k) return true;
    if (k.toLowerCase() === String(uraianItem || "").trim().toLowerCase()) return true;
    if (k.includes("(") || k.includes("\n") || k.length > 95) return true;
    if (DNC_ITEM_LIKE_RE.test(k)) return true;
    return false;
  };

  // Cari kelompok induk default yang paling sah pada dokumen
  const hitungValid = {};
  APP_STATE.rincianList.forEach((it) => {
    const k = normNamaKelompokDnc(it.kelompok, "");
    if (!adalahKelompokTidakValid(k, it.uraian)) {
      hitungValid[k] = (hitungValid[k] || 0) + 1;
    }
  });
  const daftarValid = Object.keys(hitungValid).sort((a, b) => hitungValid[b] - hitungValid[a]);
  const adaPhotoComp = daftarValid.find((k) => /photo|foto/i.test(k));
  const kelompokDefault = normNamaKelompokDnc(dok.keluaran, "") || daftarValid[0] || "Umum";

  const urutList = [...APP_STATE.rincianList].sort((a, b) => angkaAman(a.urutan) - angkaAman(b.urutan));
  let jumlahDiperbaiki = 0;
  let rekSebelumnya = "";
  let kelompokTerakhirValid = kelompokDefault;

  for (const item of urutList) {
    if (item.kodeRekening !== rekSebelumnya) {
      rekSebelumnya = item.kodeRekening;
      kelompokTerakhirValid = kelompokDefault;
    }

    const kBersih = normNamaKelompokDnc(item.kelompok, "");
    let targetKelompok = kBersih;

    if (adalahKelompokTidakValid(kBersih, item.uraian)) {
      if (adaPhotoComp && (/lomba\s*foto/i.test(kBersih) || /lomba\s*foto|hadiah\s*lomba/i.test(item.uraian || ""))) {
        targetKelompok = adaPhotoComp;
      } else {
        targetKelompok = kelompokTerakhirValid || kelompokDefault;
      }
    } else {
      kelompokTerakhirValid = kBersih;
    }

    if ((item.kelompok || "") !== targetKelompok) {
      item.kelompok = targetKelompok;
      await dbUpdate(COLLECTIONS.RINCIAN, item.id, { kelompok: targetKelompok });
      jumlahDiperbaiki += 1;
    }
  }

  isiFilterRincian();
  renderHalamanRincian();
  renderChecklistGenerator();
  await renderDashboard();

  tampilkanToast(
    jumlahDiperbaiki > 0
      ? `${jumlahDiperbaiki} baris rincian berhasil dirapikan ke kelompok kegiatan yang sesuai.`
      : "Seluruh kelompok kegiatan pada dokumen aktif sudah rapi.",
    "sukses"
  );
}

function susunScriptConsoleSipd(payload) {
  const jsonData = JSON.stringify(payload, null, 2);
  const labelMetode = payload.config.metodeSipd === "perubahan"
    ? "INPUT PERUBAHAN (RKA-P)"
    : "INPUT BARU (RKA MURNI)";

  const bodyScript = [
    "// =========================================================================",
    "// RKA-SIPD Automation Studio — Panel Kontrol Bantu SIPD RI (Mode Standby)",
    "// DigitalNetCare@copyright",
    "// Dokumen  : " + payload.meta.namaDokumen,
    "// Metode   : " + labelMetode,
    "// Item     : " + payload.items.length + " baris | Total Pagu: " + formatRupiah(payload.meta.totalPagu),
    "// Cara     : Tempel di Console -> Tekan Enter -> Panel melayang muncul (STANDBY)",
    "//            Tidak langsung jalan sampai Anda klik Mulai / Tes 1 Item.",
    "// =========================================================================",
    "(function pasangPanelKontrolSipdDnc() {",
    "  'use strict';",
    "  const PAYLOAD = " + jsonData + ";",
    "  const cfgAwal = PAYLOAD.config || {};",
    "  window.__DNC_SIPD_STOP__ = false;",
    "",
    "  const PANEL_ID = 'dnc-sipd-panel-v2';",
    "  const panelLama = document.getElementById(PANEL_ID);",
    "  if (panelLama) panelLama.remove();",
    "",
    "  // --- Helper Dasar & Normalisasi SIPD RI ---",
    "  const jeda = (ms) => new Promise((r) => setTimeout(r, ms));",
    "  const escHtml = (s) => String(s == null ? '' : s)",
    "    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')",
    "    .replace(/\"/g, '&quot;').replace(/'/g, '&#39;');",
    "  const fmtRp = (n) => 'Rp ' + Math.round(Number(n) || 0).toLocaleString('id-ID');",
    "  const normTeks = (t) => String(t || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').replace(/\\s+/g, ' ').trim();",
    "",
    "  // Menyamakan format rekening 4-digit RKA (5.1.02.01.01.0026) & 5-digit SIPD (5.1.02.01.001.00026)",
    "  function normalisasiRek(kode) {",
    "    const m = String(kode || '').match(/\\d+(?:\\.\\d+){3,}/);",
    "    if (!m) return '';",
    "    return m[0].split('.').map((seg) => String(parseInt(seg, 10) || 0)).join('.');",
    "  }",
    "",
    "  function skorKemiripan(teksA, teksB) {",
    "    const a = normTeks(teksA).split(' ').filter((w) => w.length >= 2);",
    "    const b = new Set(normTeks(teksB).split(' ').filter((w) => w.length >= 2));",
    "    if (!a.length || !b.size) return 0;",
    "    let cocok = 0;",
    "    for (let i = 0; i < a.length; i++) { if (b.has(a[i])) cocok++; }",
    "    return cocok / Math.max(a.length, 1);",
    "  }",
    "",
    "  // Memecah koefisien multi-dimensi seperti '24 m x 3 buah' atau '2 org x 1 hr'",
    "  function pecahKoefisien(koefStr, volFallback, satFallback) {",
    "    const bagian = String(koefStr || '').split(/\\s*[xX×]\\s*/).map((s) => s.trim()).filter(Boolean);",
    "    const hasil = [];",
    "    for (let i = 0; i < bagian.length; i++) {",
    "      const m = bagian[i].match(/^([\\d.,]+)\\s*(.*)$/);",
    "      if (m) {",
    "        const v = Number(m[1].replace(/\\./g, '').replace(',', '.')) || 1;",
    "        const s = (m[2] || '').trim() || (i === 0 ? (satFallback || '') : '');",
    "        hasil.push({ vol: v, sat: s });",
    "      }",
    "    }",
    "    if (!hasil.length) hasil.push({ vol: Number(volFallback) || 1, sat: String(satFallback || '') });",
    "    return hasil;",
    "  }",
    "",
    "  function elemenTerlihat(el) {",
    "    if (!el || !el.isConnected) return false;",
    "    const st = window.getComputedStyle(el);",
    "    if (st.display === 'none' || st.visibility === 'hidden' || st.opacity === '0') return false;",
    "    const r = el.getBoundingClientRect();",
    "    return r.width > 0 && r.height > 0;",
    "  }",
    "",
    "  function diDalamPanel(el) {",
    "    return !!(el && el.closest && el.closest('#' + PANEL_ID));",
    "  }",
    "",
    "  function isiInputReact(el, nilai) {",
    "    if (!el) return false;",
    "    try {",
    "      const proto = el.tagName === 'TEXTAREA' ? window.HTMLTextAreaElement.prototype : window.HTMLInputElement.prototype;",
    "      const setter = Object.getOwnPropertyDescriptor(proto, 'value')?.set;",
    "      if (setter) setter.call(el, nilai);",
    "      else el.value = nilai;",
    "      el.dispatchEvent(new Event('input', { bubbles: true }));",
    "      el.dispatchEvent(new Event('change', { bubbles: true }));",
    "      el.dispatchEvent(new Event('blur', { bubbles: true }));",
    "      return true;",
    "    } catch (e) {",
    "      return false;",
    "    }",
    "  }",
    "",
    "  function sorotElemen(el, warna) {",
    "    if (!el || !cfgAwal.autoScroll) return;",
    "    try {",
    "      el.scrollIntoView({ behavior: 'smooth', block: 'center' });",
    "      const prev = el.style.outline;",
    "      el.style.outline = '2px solid ' + (warna || '#2563EB');",
    "      setTimeout(() => { if (el && el.isConnected) el.style.outline = prev; }, 900);",
    "    } catch (e) {}",
    "  }",
    "",
    "  function cariModalAktif() {",
    "    const kandidat = Array.from(document.querySelectorAll(",
    "      '[role=\"dialog\"], .modal.show, .modal-dialog, .ant-modal-content, .mantine-Modal-content, .MuiDialog-paper, .chakra-modal__content, form'",
    "    )).filter((el) => !diDalamPanel(el) && elemenTerlihat(el));",
    "    // Prioritaskan dialog/modal dibanding form biasa di background",
    "    const modal = kandidat.find((el) => el.matches('[role=\"dialog\"], .modal.show, .modal-dialog, .ant-modal-content, .mantine-Modal-content, .MuiDialog-paper, .chakra-modal__content'));",
    "    return modal || kandidat[0] || null;",
    "  }",
    "",
    "  async function tungguModal(harusBuka, timeoutMs) {",
    "    const mulai = Date.now();",
    "    const batas = timeoutMs || 7000;",
    "    while (Date.now() - mulai < batas) {",
    "      const m = cariModalAktif();",
    "      const terbuka = !!(m && m.matches && m.matches('[role=\"dialog\"], .modal.show, .modal-dialog, .ant-modal-content, .mantine-Modal-content, .MuiDialog-paper, .chakra-modal__content'));",
    "      if (harusBuka && terbuka) return m;",
    "      if (!harusBuka && !terbuka) return true;",
    "      await jeda(220);",
    "    }",
    "    return harusBuka ? cariModalAktif() : false;",
    "  }",
    "",
    "  function ambilLabelField(el) {",
    "    const bagian = [el.name, el.id, el.placeholder, el.getAttribute('aria-label')];",
    "    if (el.id) {",
    "      const lbl = document.querySelector('label[for=\"' + CSS.escape(el.id) + '\"]');",
    "      if (lbl) bagian.push(lbl.textContent);",
    "    }",
    "    const wrap = el.closest('.form-group, .ant-form-item, .mantine-InputWrapper-root, .MuiFormControl-root, div');",
    "    if (wrap) {",
    "      const lbl = wrap.querySelector('label, .form-label, .ant-form-item-label');",
    "      if (lbl && (lbl.textContent || '').length < 80) bagian.push(lbl.textContent);",
    "    }",
    "    return bagian.filter(Boolean).join(' ').toLowerCase();",
    "  }",
    "",
    "  function cariFieldDiRoot(root, kataKunciList, selector) {",
    "    const scope = root || document;",
    "    const fields = Array.from(scope.querySelectorAll(selector || 'input:not([type=hidden]):not([type=checkbox]):not([type=radio]), textarea, select'))",
    "      .filter((el) => !diDalamPanel(el) && elemenTerlihat(el) && !el.disabled && !el.readOnly);",
    "    for (let i = 0; i < kataKunciList.length; i++) {",
    "      const k = kataKunciList[i].toLowerCase();",
    "      const ketemu = fields.find((el) => ambilLabelField(el).includes(k));",
    "      if (ketemu) return ketemu;",
    "    }",
    "    return null;",
    "  }",
    "",
    "  function cariTombolDiRoot(root, kataKunciList) {",
    "    const scope = root || document;",
    "    const btns = Array.from(scope.querySelectorAll('button, a.btn, [role=\"button\"], input[type=submit]'))",
    "      .filter((el) => !diDalamPanel(el) && elemenTerlihat(el) && !el.disabled);",
    "    for (let i = 0; i < kataKunciList.length; i++) {",
    "      const k = kataKunciList[i].toLowerCase();",
    "      const ketemu = btns.find((b) => {",
    "        const txt = ((b.textContent || '') + ' ' + (b.value || '') + ' ' + (b.getAttribute('aria-label') || '') + ' ' + (b.getAttribute('title') || '')).toLowerCase();",
    "        return txt.includes(k);",
    "      });",
    "      if (ketemu) return ketemu;",
    "    }",
    "    return null;",
    "  }",
    "",
    "  async function pilihDropdownCerdas(el, nilaiCari, isRekening) {",
    "    if (!el || !nilaiCari) return false;",
    "    const targetNorm = isRekening ? normalisasiRek(nilaiCari) : normTeks(nilaiCari);",
    "    if (el.tagName === 'SELECT') {",
    "      const opts = Array.from(el.options || []);",
    "      let terbaik = null;",
    "      let skorMax = 0;",
    "      for (let i = 0; i < opts.length; i++) {",
    "        const oTxt = opts[i].textContent || '';",
    "        if (isRekening && targetNorm && normalisasiRek(oTxt) === targetNorm) { terbaik = opts[i]; skorMax = 1; break; }",
    "        const s = skorKemiripan(nilaiCari, oTxt);",
    "        if (s > skorMax) { skorMax = s; terbaik = opts[i]; }",
    "      }",
    "      if (terbaik && skorMax >= 0.35) {",
    "        el.value = terbaik.value;",
    "        el.dispatchEvent(new Event('change', { bubbles: true }));",
    "        return true;",
    "      }",
    "      return false;",
    "    }",
    "    // Input combobox React / Select2 / AntD / Mantine",
    "    el.focus();",
    "    el.click();",
    "    isiInputReact(el, nilaiCari);",
    "    await jeda(450);",
    "    const opsiList = Array.from(document.querySelectorAll('[role=\"option\"], .ant-select-item-option, .select2-results__option, .mantine-Select-option, li[data-value]'))",
    "      .filter((o) => !diDalamPanel(o) && elemenTerlihat(o));",
    "    if (opsiList.length) {",
    "      let terbaik = null;",
    "      let skorMax = 0;",
    "      for (let i = 0; i < opsiList.length; i++) {",
    "        const oTxt = opsiList[i].textContent || '';",
    "        if (isRekening && targetNorm && normalisasiRek(oTxt) === targetNorm) { terbaik = opsiList[i]; skorMax = 1; break; }",
    "        const s = skorKemiripan(nilaiCari, oTxt);",
    "        if (s > skorMax) { skorMax = s; terbaik = opsiList[i]; }",
    "      }",
    "      if (terbaik && skorMax >= 0.3) {",
    "        terbaik.click();",
    "        await jeda(250);",
    "        return true;",
    "      }",
    "    }",
    "    return true;",
    "  }",
    "",
    "  function aturCheckboxPajak(modal, pakaiPpn) {",
    "    const cbs = Array.from((modal || document).querySelectorAll('input[type=checkbox]')).filter((el) => !diDalamPanel(el));",
    "    const cbPajak = cbs.find((cb) => {",
    "      const lbl = ambilLabelField(cb);",
    "      const parentTxt = (cb.parentElement ? cb.parentElement.textContent : '').toLowerCase();",
    "      return lbl.includes('pajak') || lbl.includes('ppn') || parentTxt.includes('pajak') || parentTxt.includes('11%');",
    "    });",
    "    if (!cbPajak) return false;",
    "    if (Boolean(cbPajak.checked) !== Boolean(pakaiPpn)) {",
    "      cbPajak.click();",
    "    }",
    "    return true;",
    "  }",
    "",
    "  async function isiKoefisienModal(modal, item) {",
    "    const faktor = pecahKoefisien(item.koefisien, item.volume, item.satuan);",
    "    const ambilVolInputs = () => Array.from((modal || document).querySelectorAll('input:not([type=hidden]):not([type=checkbox]):not([type=radio])'))",
    "      .filter((el) => !diDalamPanel(el) && elemenTerlihat(el) && !el.disabled && !el.readOnly)",
    "      .filter((el) => {",
    "        const l = ambilLabelField(el);",
    "        return l.includes('volume') || l.includes('koef') || l.includes('vol_');",
    "      });",
    "    const btnTambahVol = cariTombolDiRoot(modal, ['tambah volume', '+ volume', 'add volume']);",
    "    if (faktor.length > 1 && btnTambahVol) {",
    "      let volInputs = ambilVolInputs();",
    "      let guard = 0;",
    "      while (volInputs.length < faktor.length && guard < 4) {",
    "        btnTambahVol.click();",
    "        await jeda(250);",
    "        volInputs = ambilVolInputs();",
    "        guard++;",
    "      }",
    "    }",
    "    const volInputsAkhir = ambilVolInputs();",
    "    if (volInputsAkhir.length >= faktor.length && faktor.length > 1) {",
    "      for (let i = 0; i < faktor.length; i++) {",
    "        sorotElemen(volInputsAkhir[i]);",
    "        isiInputReact(volInputsAkhir[i], String(faktor[i].vol));",
    "        await jeda(180);",
    "      }",
    "      return true;",
    "    }",
    "    if (volInputsAkhir.length) {",
    "      sorotElemen(volInputsAkhir[0]);",
    "      isiInputReact(volInputsAkhir[0], String(item.volume));",
    "      await jeda(180);",
    "      return true;",
    "    }",
    "    return false;",
    "  }",
    "",
    "  function cariBarisTabelSipdUntukItem(item) {",
    "    const rows = Array.from(document.querySelectorAll('tbody tr, [role=\"row\"]'))",
    "      .filter((tr) => !diDalamPanel(tr) && elemenTerlihat(tr));",
    "    const targetRek = normalisasiRek(item.kodeRekening);",
    "    let rekSaatIni = '';",
    "    let kandidatTerbaik = null;",
    "    let skorTerbaik = 0;",
    "",
    "    for (let i = 0; i < rows.length; i++) {",
    "      const tr = rows[i];",
    "      const teks = (tr.innerText || tr.textContent || '').trim();",
    "      if (!teks) continue;",
    "      const rekBaris = normalisasiRek(teks);",
    "      if (rekBaris && rekBaris.split('.').length >= 5) rekSaatIni = rekBaris;",
    "",
    "      const skorUraian = skorKemiripan(item.uraian, teks);",
    "      const skorSpek = item.spesifikasi ? skorKemiripan(item.spesifikasi, teks) : 0;",
    "      let skorTotal = (skorUraian * 0.72) + (skorSpek * 0.28);",
    "      if (targetRek && rekSaatIni === targetRek) skorTotal += 0.25;",
    "      const angkaRp = String(Math.round(item.jumlah || 0)).replace(/\\B(?=(\\d{3})+(?!\\d))/g, '.');",
    "      if (angkaRp.length >= 4 && teks.includes(angkaRp)) skorTotal += 0.12;",
    "",
    "      // Pastikan baris punya tombol aksi (minimal 1 button/icon) agar bukan baris header rekening",
    "      const tombolBaris = tr.querySelectorAll('button, a, [role=\"button\"]');",
    "      if (tombolBaris.length > 0 && skorTotal > skorTerbaik) {",
    "        skorTerbaik = skorTotal;",
    "        kandidatTerbaik = tr;",
    "      }",
    "    }",
    "    return skorTerbaik >= 0.38 ? { row: kandidatTerbaik, skor: skorTerbaik } : null;",
    "  }",
    "",
    "  function cariTombolEditDiBaris(tr) {",
    "    if (!tr) return null;",
    "    const btns = Array.from(tr.querySelectorAll('button, a, [role=\"button\"]')).filter(elemenTerlihat);",
    "    const byAttr = btns.find((b) => {",
    "      const meta = ((b.textContent || '') + ' ' + (b.getAttribute('title') || '') + ' ' + (b.getAttribute('aria-label') || '') + ' ' + (b.className || '')).toLowerCase();",
    "      if (meta.includes('ubah') || meta.includes('edit') || meta.includes('pencil') || meta.includes('pensil')) return true;",
    "      const ic = b.querySelector('i, svg');",
    "      if (ic) {",
    "        const c = String(ic.getAttribute('class') || '') + ' ' + String(ic.getAttribute('data-icon') || '');",
    "        if (/pencil|edit|pen|ubah/i.test(c)) return true;",
    "      }",
    "      return false;",
    "    });",
    "    if (byAttr) return byAttr;",
    "    // Pola standar 3 ikon aksi SIPD RI: [Mata/Detail, Pensil/Edit, Sampah/Hapus] -> indeks ke-1 adalah Edit",
    "    if (btns.length >= 3) return btns[1];",
    "    return btns[0] || null;",
    "  }",
    "",
    "  // --- State Panel Kontrol ---",
    "  const kelompokUnik = Array.from(new Set(PAYLOAD.items.map((x) => x.kelompok || 'Umum')));",
    "  const state = {",
    "    status: 'STANDBY', // STANDBY | BERJALAN | DIJEDA | SELESAI | DIHENTIKAN",
    "    metode: cfgAwal.metodeSipd === 'perubahan' ? 'perubahan' : 'baru',",
    "    kelompok: 'SEMUA',",
    "    mulaiBaris: 1,",
    "    delayMs: Math.max(300, Number(cfgAwal.delayMs) || 1200),",
    "    autoSimpan: cfgAwal.metodeSipd === 'perubahan',",
    "    autoGantiRekRef: false,",
    "    lanjutJikaGagal: !cfgAwal.stopOnError,",
    "    minimized: false,",
    "    sedangJalan: false,",
    "    dijeda: false,",
    "    harusStop: false,",
    "    laporan: { sukses: 0, gagal: 0, dilewati: 0, total: 0 },",
    "    statusItem: {},",
    "    logList: [],",
    "    hasilAuditTeks: ''",
    "  };",
    "",
    "  function ambilAntreanAktif() {",
    "    return PAYLOAD.items.filter((it) => state.kelompok === 'SEMUA' || (it.kelompok || 'Umum') === state.kelompok);",
    "  }",
    "",
    "  // --- Render Panel Melayang (Draggable) ---",
    "  const panel = document.createElement('div');",
    "  panel.id = PANEL_ID;",
    "  panel.setAttribute('style', [",
    "    'position:fixed', 'top:18px', 'right:18px', 'width:388px', 'max-width:calc(100vw - 24px)',",
    "    'z-index:2147483647', 'background:#FFFFFF', 'color:#0F172A', 'border:1px solid #CBD5E1',",
    "    'border-radius:14px', 'box-shadow:0 20px 45px rgba(15,23,42,0.24)',",
    "    'font-family:Inter,system-ui,-apple-system,Segoe UI,Roboto,sans-serif', 'font-size:12.5px',",
    "    'overflow:hidden', 'display:flex', 'flex-direction:column'",
    "  ].join(';'));",
    "",
    "  const opsiKelompokHtml = '<option value=\"SEMUA\">Semua Kelompok (' + PAYLOAD.items.length + ' item)</option>' +",
    "    kelompokUnik.map((k) => {",
    "      const sub = PAYLOAD.items.filter((x) => (x.kelompok || 'Umum') === k);",
    "      return '<option value=\"' + escHtml(k) + '\">' + escHtml(k) + ' (' + sub.length + ' item)</option>';",
    "    }).join('');",
    "",
    "  panel.innerHTML = [",
    "    '<div id=\"dncSipdHeader\" style=\"background:#0F172A;color:#F8FAFC;padding:10px 12px;display:flex;align-items:center;justify-content:space-between;gap:8px;cursor:move;user-select:none;\">',",
    "    '  <div style=\"min-width:0;\">',",
    "    '    <div style=\"font-weight:700;font-size:13px;display:flex;align-items:center;gap:6px;\">',",
    "    '      <span style=\"display:inline-block;width:8px;height:8px;border-radius:50%;background:#38BDF8;\"></span>',",
    "    '      <span>Panel Bantu SIPD RI</span>',",
    "    '    </div>',",
    "    '    <div style=\"font-size:10.5px;color:#94A3B8;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;\" title=\"' + escHtml(PAYLOAD.meta.namaDokumen) + '\">' + escHtml(PAYLOAD.meta.namaDokumen) + ' • ' + escHtml(fmtRp(PAYLOAD.meta.totalPagu)) + '</div>',",
    "    '  </div>',",
    "    '  <div style=\"display:flex;align-items:center;gap:5px;flex-shrink:0;\">',",
    "    '    <span id=\"dncSipdBadgeStatus\" style=\"font-size:10px;font-weight:700;padding:2px 7px;border-radius:999px;background:#1E3A8A;color:#DBEAFE;\">STANDBY</span>',",
    "    '    <button id=\"dncSipdBtnMin\" type=\"button\" title=\"Minimize\" style=\"border:none;background:#1E293B;color:#E2E8F0;width:24px;height:24px;border-radius:6px;cursor:pointer;font-weight:700;\">−</button>',",
    "    '    <button id=\"dncSipdBtnTutup\" type=\"button\" title=\"Tutup Panel\" style=\"border:none;background:#7F1D1D;color:#FEE2E2;width:24px;height:24px;border-radius:6px;cursor:pointer;font-weight:700;\">×</button>',",
    "    '  </div>',",
    "    '</div>',",
    "    '<div id=\"dncSipdBody\" style=\"padding:11px 12px;display:flex;flex-direction:column;gap:9px;max-height:78vh;overflow-y:auto;\">',",
    "    '  <div style=\"display:grid;grid-template-columns:1fr 1fr;gap:7px;\">',",
    "    '    <label style=\"display:flex;flex-direction:column;gap:3px;font-size:11px;font-weight:600;color:#475569;\">Metode SIPD',",
    "    '      <select id=\"dncSipdMetode\" style=\"padding:6px 7px;border:1px solid #CBD5E1;border-radius:7px;font-size:12px;background:#FFF;\">',",
    "    '        <option value=\"baru\">Input Baru (Murni)</option>',",
    "    '        <option value=\"perubahan\">Input Perubahan (RKA-P)</option>',",
    "    '      </select>',",
    "    '    </label>',",
    "    '    <label style=\"display:flex;flex-direction:column;gap:3px;font-size:11px;font-weight:600;color:#475569;\">Kelompok Kegiatan',",
    "    '      <select id=\"dncSipdKelompok\" style=\"padding:6px 7px;border:1px solid #CBD5E1;border-radius:7px;font-size:12px;background:#FFF;\">' + opsiKelompokHtml + '</select>',",
    "    '    </label>',",
    "    '  </div>',",
    "    '  <div style=\"display:grid;grid-template-columns:1fr 1fr;gap:7px;\">',",
    "    '    <label style=\"display:flex;flex-direction:column;gap:3px;font-size:11px;font-weight:600;color:#475569;\">Mulai Baris Ke-',",
    "    '      <input id=\"dncSipdStart\" type=\"number\" min=\"1\" value=\"1\" style=\"padding:6px 7px;border:1px solid #CBD5E1;border-radius:7px;font-size:12px;\">',",
    "    '    </label>',",
    "    '    <label style=\"display:flex;flex-direction:column;gap:3px;font-size:11px;font-weight:600;color:#475569;\">Jeda Antar Aksi (ms)',",
    "    '      <input id=\"dncSipdDelay\" type=\"number\" min=\"300\" step=\"100\" value=\"' + state.delayMs + '\" style=\"padding:6px 7px;border:1px solid #CBD5E1;border-radius:7px;font-size:12px;\">',",
    "    '    </label>',",
    "    '  </div>',",
    "    '  <div style=\"background:#F8FAFC;border:1px solid #E2E8F0;border-radius:8px;padding:7px 9px;display:flex;flex-direction:column;gap:5px;font-size:11.5px;\">',",
    "    '    <label style=\"display:flex;align-items:center;gap:6px;cursor:pointer;\"><input id=\"dncSipdOptSimpan\" type=\"checkbox\"> <span>Auto-Simpan modal (matikan untuk Human-in-the-Loop)</span></label>',",
    "    '    <label style=\"display:flex;align-items:center;gap:6px;cursor:pointer;\"><input id=\"dncSipdOptGantiRek\" type=\"checkbox\"> <span>Auto-klik \"Ganti ke rekening referensi\" (kotak kuning)</span></label>',",
    "    '    <label style=\"display:flex;align-items:center;gap:6px;cursor:pointer;\"><input id=\"dncSipdOptLanjutErr\" type=\"checkbox\"> <span>Lanjut otomatis bila 1 baris gagal</span></label>',",
    "    '  </div>',",
    "    '  <div style=\"display:grid;grid-template-columns:1fr 1fr;gap:6px;\">',",
    "    '    <button id=\"dncSipdBtnMulai\" type=\"button\" style=\"padding:8px 10px;border:none;border-radius:8px;background:#2563EB;color:#FFF;font-weight:700;font-size:12px;cursor:pointer;\">Mulai Auto-Input</button>',",
    "    '    <button id=\"dncSipdBtnTes1\" type=\"button\" style=\"padding:8px 10px;border:1px solid #2563EB;border-radius:8px;background:#EFF6FF;color:#1D4ED8;font-weight:700;font-size:12px;cursor:pointer;\">Tes 1 Item</button>',",
    "    '    <button id=\"dncSipdBtnJeda\" type=\"button\" disabled style=\"padding:7px 10px;border:1px solid #D97706;border-radius:8px;background:#FFFBEB;color:#B45309;font-weight:600;font-size:12px;cursor:pointer;\">Jeda</button>',",
    "    '    <button id=\"dncSipdBtnStop\" type=\"button\" disabled style=\"padding:7px 10px;border:1px solid #DC2626;border-radius:8px;background:#FEF2F2;color:#B91C1C;font-weight:600;font-size:12px;cursor:pointer;\">Stop</button>',",
    "    '  </div>',",
    "    '  <button id=\"dncSipdBtnAudit\" type=\"button\" style=\"padding:7px 10px;border:1px solid #0F172A;border-radius:8px;background:#0F172A;color:#F8FAFC;font-weight:600;font-size:12px;cursor:pointer;\">Cek Akhir Layar SIPD (Rekonsiliasi Pagu)</button>',",
    "    '  <div>',",
    "    '    <div style=\"display:flex;justify-content:space-between;font-size:11px;color:#475569;margin-bottom:4px;\">',",
    "    '      <span id=\"dncSipdTeksProgres\">Standby • Siap memproses ' + PAYLOAD.items.length + ' item</span>',",
    "    '      <span id=\"dncSipdPersen\" style=\"font-weight:700;\">0%</span>',",
    "    '    </div>',",
    "    '    <div style=\"height:7px;background:#E2E8F0;border-radius:999px;overflow:hidden;\">',",
    "    '      <div id=\"dncSipdBar\" style=\"height:100%;width:0%;background:#2563EB;transition:width .25s ease;\"></div>',",
    "    '    </div>',",
    "    '  </div>',",
    "    '  <div id=\"dncSipdBoxAudit\" style=\"display:none;background:#F0FDF4;border:1px solid #86EFAC;border-radius:8px;padding:8px 9px;font-size:11.5px;\"></div>',",
    "    '  <div style=\"border:1px solid #E2E8F0;border-radius:8px;overflow:hidden;\">',",
    "    '    <div style=\"background:#F1F5F9;padding:5px 8px;font-size:11px;font-weight:700;color:#334155;display:flex;justify-content:space-between;\">',",
    "    '      <span>Antrean Item Aktif</span><span id=\"dncSipdCountAntrean\"></span>',",
    "    '    </div>',",
    "    '    <div id=\"dncSipdDaftarItem\" style=\"max-height:115px;overflow-y:auto;padding:4px 6px;display:flex;flex-direction:column;gap:3px;font-size:11px;\"></div>',",
    "    '  </div>',",
    "    '  <div style=\"background:#0F172A;color:#CBD5E1;border-radius:8px;padding:7px 8px;font-family:ui-monospace,Consolas,monospace;font-size:10.5px;max-height:95px;overflow-y:auto;\" id=\"dncSipdLog\"></div>',",
    "    '  <div style=\"font-size:10px;color:#94A3B8;text-align:center;\">DigitalNetCare@copyright • Panel Mode Standby Aman</div>',",
    "    '</div>'",
    "  ].join('\\n');",
    "",
    "  document.body.appendChild(panel);",
    "",
    "  // --- Referensi Elemen Panel ---",
    "  const elHeader = panel.querySelector('#dncSipdHeader');",
    "  const elBody = panel.querySelector('#dncSipdBody');",
    "  const elBadge = panel.querySelector('#dncSipdBadgeStatus');",
    "  const elMetode = panel.querySelector('#dncSipdMetode');",
    "  const elKelompok = panel.querySelector('#dncSipdKelompok');",
    "  const elStart = panel.querySelector('#dncSipdStart');",
    "  const elDelay = panel.querySelector('#dncSipdDelay');",
    "  const elOptSimpan = panel.querySelector('#dncSipdOptSimpan');",
    "  const elOptGantiRek = panel.querySelector('#dncSipdOptGantiRek');",
    "  const elOptLanjutErr = panel.querySelector('#dncSipdOptLanjutErr');",
    "  const elBtnMulai = panel.querySelector('#dncSipdBtnMulai');",
    "  const elBtnTes1 = panel.querySelector('#dncSipdBtnTes1');",
    "  const elBtnJeda = panel.querySelector('#dncSipdBtnJeda');",
    "  const elBtnStop = panel.querySelector('#dncSipdBtnStop');",
    "  const elBtnAudit = panel.querySelector('#dncSipdBtnAudit');",
    "  const elTeksProgres = panel.querySelector('#dncSipdTeksProgres');",
    "  const elPersen = panel.querySelector('#dncSipdPersen');",
    "  const elBar = panel.querySelector('#dncSipdBar');",
    "  const elBoxAudit = panel.querySelector('#dncSipdBoxAudit');",
    "  const elDaftarItem = panel.querySelector('#dncSipdDaftarItem');",
    "  const elCountAntrean = panel.querySelector('#dncSipdCountAntrean');",
    "  const elLog = panel.querySelector('#dncSipdLog');",
    "",
    "  elMetode.value = state.metode;",
    "  elOptSimpan.checked = state.autoSimpan;",
    "  elOptGantiRek.checked = state.autoGantiRekRef;",
    "  elOptLanjutErr.checked = state.lanjutJikaGagal;",
    "",
    "  function tambahLog(pesan, level) {",
    "    const jam = new Date().toLocaleTimeString('id-ID', { hour12: false });",
    "    const warna = level === 'err' ? '#FCA5A5' : level === 'ok' ? '#86EFAC' : level === 'warn' ? '#FDE68A' : '#CBD5E1';",
    "    state.logList.push({ jam, pesan, warna });",
    "    if (state.logList.length > 60) state.logList.shift();",
    "    elLog.innerHTML = state.logList.map((l) =>",
    "      '<div style=\"color:' + l.warna + ';margin-bottom:2px;\">[' + l.jam + '] ' + escHtml(l.pesan) + '</div>'",
    "    ).join('');",
    "    elLog.scrollTop = elLog.scrollHeight;",
    "    if (cfgAwal.logConsole) console.log('[DNC-SIPD]', pesan);",
    "  }",
    "",
    "  function setStatus(statusBaru) {",
    "    state.status = statusBaru;",
    "    elBadge.textContent = statusBaru;",
    "    const gaya = {",
    "      STANDBY: ['#1E3A8A', '#DBEAFE'],",
    "      BERJALAN: ['#15803D', '#DCFCE7'],",
    "      DIJEDA: ['#B45309', '#FEF3C7'],",
    "      SELESAI: ['#0F766E', '#CCFBF1'],",
    "      DIHENTIKAN: ['#991B1B', '#FEE2E2']",
    "    }[statusBaru] || ['#1E3A8A', '#DBEAFE'];",
    "    elBadge.style.background = gaya[0];",
    "    elBadge.style.color = gaya[1];",
    "    elBtnMulai.disabled = state.sedangJalan;",
    "    elBtnTes1.disabled = state.sedangJalan;",
    "    elBtnJeda.disabled = !state.sedangJalan;",
    "    elBtnStop.disabled = !state.sedangJalan;",
    "    elBtnJeda.textContent = state.dijeda ? 'Lanjut' : 'Jeda';",
    "  }",
    "",
    "  function renderAntrean() {",
    "    const list = ambilAntreanAktif();",
    "    elStart.max = Math.max(1, list.length);",
    "    if (Number(elStart.value) > list.length) elStart.value = 1;",
    "    const totalRp = list.reduce((s, x) => s + (Number(x.jumlah) || 0), 0);",
    "    elCountAntrean.textContent = list.length + ' item • ' + fmtRp(totalRp);",
    "    elDaftarItem.innerHTML = list.map((it, idx) => {",
    "      const st = state.statusItem[idx] || 'menunggu';",
    "      const badge = st === 'ok' ? '<span style=\"color:#15803D;font-weight:700;\">✓</span>'",
    "        : st === 'err' ? '<span style=\"color:#DC2626;font-weight:700;\">✕</span>'",
    "        : st === 'aktif' ? '<span style=\"color:#2563EB;font-weight:700;\">▶</span>'",
    "        : '<span style=\"color:#94A3B8;\">•</span>';",
    "      return '<div style=\"display:flex;justify-content:space-between;gap:6px;padding:3px 4px;border-radius:5px;background:' + (st === 'aktif' ? '#EFF6FF' : 'transparent') + ';\">' +",
    "        '<span style=\"white-space:nowrap;overflow:hidden;text-overflow:ellipsis;\" title=\"' + escHtml(it.uraian) + '\">' + badge + ' #' + (idx + 1) + ' ' + escHtml(it.uraian) + '</span>' +",
    "        '<span style=\"flex-shrink:0;color:#475569;font-variant-numeric:tabular-nums;\">' + escHtml(fmtRp(it.jumlah)) + '</span>' +",
    "      '</div>';",
    "    }).join('');",
    "  }",
    "",
    "  function updateProgres(selesai, total, catatan) {",
    "    const pct = total > 0 ? Math.min(100, Math.round((selesai / total) * 100)) : 0;",
    "    elPersen.textContent = pct + '%';",
    "    elBar.style.width = pct + '%';",
    "    elTeksProgres.textContent = catatan || ('Diproses ' + selesai + ' / ' + total + ' item');",
    "  }",
    "",
    "  // --- Fitur Drag Panel ---",
    "  let dragAktif = false, dragOffX = 0, dragOffY = 0;",
    "  elHeader.addEventListener('mousedown', (e) => {",
    "    if (e.target.tagName === 'BUTTON') return;",
    "    dragAktif = true;",
    "    const r = panel.getBoundingClientRect();",
    "    dragOffX = e.clientX - r.left;",
    "    dragOffY = e.clientY - r.top;",
    "    panel.style.right = 'auto';",
    "    panel.style.left = r.left + 'px';",
    "    panel.style.top = r.top + 'px';",
    "  });",
    "  document.addEventListener('mousemove', (e) => {",
    "    if (!dragAktif) return;",
    "    panel.style.left = Math.max(6, Math.min(window.innerWidth - 90, e.clientX - dragOffX)) + 'px';",
    "    panel.style.top = Math.max(6, Math.min(window.innerHeight - 50, e.clientY - dragOffY)) + 'px';",
    "  });",
    "  document.addEventListener('mouseup', () => { dragAktif = false; });",
    "",
    "  // --- Mesin Otomasi Per Item (Input Baru & Input Perubahan) ---",
    "  async function tungguJikaDijeda() {",
    "    while (state.dijeda && !state.harusStop && !window.__DNC_SIPD_STOP__) {",
    "      await jeda(250);",
    "    }",
    "  }",
    "",
    "  async function prosesSatuItem(item, nomorUrut) {",
    "    const delay = state.delayMs;",
    "    let modal = null;",
    "",
    "    if (state.metode === 'perubahan') {",
    "      // 1. Cari baris rincian eksisting di tabel SIPD RI & klik tombol Pensil (Edit)",
    "      const cocok = cariBarisTabelSipdUntukItem(item);",
    "      if (!cocok) {",
    "        throw new Error('Baris \"' + item.uraian + '\" (' + item.kodeRekening + ') tidak ditemukan di tabel SIPD aktif.');",
    "      }",
    "      sorotElemen(cocok.row, '#D97706');",
    "      const btnEdit = cariTombolEditDiBaris(cocok.row);",
    "      if (!btnEdit) throw new Error('Tombol Edit (ikon pensil) tidak ditemukan pada baris \"' + item.uraian + '\".');",
    "      btnEdit.click();",
    "      modal = await tungguModal(true, 6000);",
    "      await jeda(Math.min(delay, 900));",
    "",
    "      // 2. Cek peringatan kotak kuning Ganti ke rekening referensi (opsional)",
    "      if (state.autoGantiRekRef && modal) {",
    "        const btnGanti = cariTombolDiRoot(modal, ['ganti ke rekening referensi', 'rekening referensi']);",
    "        if (btnGanti) {",
    "          sorotElemen(btnGanti, '#D97706');",
    "          btnGanti.click();",
    "          tambahLog('Klik tombol Ganti ke rekening referensi pada #' + nomorUrut, 'warn');",
    "          await jeda(600);",
    "        }",
    "      }",
    "    } else {",
    "      // Mode INPUT BARU: buka modal + Tambah rincian / Tambah standar",
    "      modal = cariModalAktif();",
    "      const sudahModal = !!(modal && modal.matches && modal.matches('[role=\"dialog\"], .modal.show, .modal-dialog, .ant-modal-content, .mantine-Modal-content, .MuiDialog-paper, .chakra-modal__content'));",
    "      if (!sudahModal) {",
    "        const btnTambah = cariTombolDiRoot(document, ['tambah rincian', 'tambah standar', 'tambah komponen', '+ tambah']);",
    "        if (!btnTambah) throw new Error('Tombol \"+ Tambah rincian\" tidak ditemukan di layar SIPD aktif.');",
    "        sorotElemen(btnTambah, '#2563EB');",
    "        btnTambah.click();",
    "        modal = await tungguModal(true, 6000);",
    "        await jeda(Math.min(delay, 900));",
    "      }",
    "    }",
    "",
    "    const scope = modal || document;",
    "    let jumlahFieldTerisi = 0;",
    "",
    "    // 3. Isi field-field SIPD RI (hanya field yang aktif/tidak disabled)",
    "    if (state.metode === 'baru') {",
    "      const inpObjek = cariFieldDiRoot(scope, ['objek belanja', 'jenis belanja']);",
    "      if (inpObjek && !inpObjek.value) { await pilihDropdownCerdas(inpObjek, 'Belanja Barang Jasa', false); }",
    "      const inpRek = cariFieldDiRoot(scope, ['rekening', 'akun', 'kode_akun']);",
    "      if (inpRek) { sorotElemen(inpRek); if (await pilihDropdownCerdas(inpRek, item.kodeRekening, true)) jumlahFieldTerisi++; await jeda(280); }",
    "    }",
    "",
    "    if (PAYLOAD.meta.sumberDana) {",
    "      const inpSumber = cariFieldDiRoot(scope, ['sumber dana', 'sumber pendanaan']);",
    "      if (inpSumber) { sorotElemen(inpSumber); if (await pilihDropdownCerdas(inpSumber, PAYLOAD.meta.sumberDana, false)) jumlahFieldTerisi++; await jeda(240); }",
    "    }",
    "",
    "    const inpKelompok = cariFieldDiRoot(scope, ['pengelompokan', 'paket', 'kelompok', 'subtitle']);",
    "    if (inpKelompok) { sorotElemen(inpKelompok); if (await pilihDropdownCerdas(inpKelompok, item.kelompok, false)) jumlahFieldTerisi++; await jeda(240); }",
    "",
    "    if (state.metode === 'baru') {",
    "      const inpKomponen = cariFieldDiRoot(scope, ['komponen', 'uraian', 'nama_standar', 'standar harga']);",
    "      if (inpKomponen) { sorotElemen(inpKomponen); if (await pilihDropdownCerdas(inpKomponen, item.uraian, false)) jumlahFieldTerisi++; await jeda(300); }",
    "    }",
    "",
    "    const inpKet = cariFieldDiRoot(scope, ['keterangan']);",
    "    if (inpKet) { sorotElemen(inpKet); if (isiInputReact(inpKet, item.keteranganSipd || item.kelompok)) jumlahFieldTerisi++; await jeda(200); }",
    "",
    "    if (aturCheckboxPajak(scope, Number(item.ppn) > 0)) jumlahFieldTerisi++;",
    "    if (await isiKoefisienModal(scope, item)) jumlahFieldTerisi++;",
    "",
    "    if (state.metode === 'baru') {",
    "      const inpHarga = cariFieldDiRoot(scope, ['harga satuan', 'harga']);",
    "      if (inpHarga) { sorotElemen(inpHarga); if (isiInputReact(inpHarga, String(item.harga))) jumlahFieldTerisi++; await jeda(180); }",
    "    }",
    "",
    "    if (jumlahFieldTerisi === 0) {",
    "      throw new Error('Tidak ada field form SIPD yang berhasil diisi pada modal aktif.');",
    "    }",
    "",
    "    // 4. Simpan otomatis atau Human-in-the-Loop",
    "    const btnSimpan = cariTombolDiRoot(scope, ['simpan', 'save', 'submit']);",
    "    if (state.autoSimpan) {",
    "      if (!btnSimpan) throw new Error('Tombol Simpan pada modal SIPD tidak ditemukan.');",
    "      sorotElemen(btnSimpan, '#16A34A');",
    "      btnSimpan.click();",
    "      await tungguModal(false, 7000);",
    "      await jeda(delay);",
    "    } else {",
    "      if (btnSimpan) sorotElemen(btnSimpan, '#16A34A');",
    "      tambahLog('Human-in-the-Loop #' + nomorUrut + ': silakan cek SSH/Koefisien lalu klik Simpan di SIPD.', 'warn');",
    "      if (state.sedangJalan) {",
    "        state.dijeda = true;",
    "        setStatus('DIJEDA');",
    "        await tungguJikaDijeda();",
    "      }",
    "    }",
    "  }",
    "",
    "  async function jalankanAntrean(hanyaSatuItem) {",
    "    if (state.sedangJalan) return;",
    "    state.metode = elMetode.value;",
    "    state.kelompok = elKelompok.value;",
    "    state.mulaiBaris = Math.max(1, Number(elStart.value) || 1);",
    "    state.delayMs = Math.max(300, Number(elDelay.value) || 1200);",
    "    state.autoSimpan = elOptSimpan.checked;",
    "    state.autoGantiRekRef = elOptGantiRek.checked;",
    "    state.lanjutJikaGagal = elOptLanjutErr.checked;",
    "",
    "    const list = ambilAntreanAktif();",
    "    if (!list.length) {",
    "      tambahLog('Antrean kosong untuk kelompok terpilih.', 'warn');",
    "      return;",
    "    }",
    "",
    "    const startIdx = Math.min(list.length - 1, state.mulaiBaris - 1);",
    "    const endIdx = hanyaSatuItem ? startIdx : list.length - 1;",
    "    state.sedangJalan = true;",
    "    state.dijeda = false;",
    "    state.harusStop = false;",
    "    window.__DNC_SIPD_STOP__ = false;",
    "    state.laporan = { sukses: 0, gagal: 0, dilewati: 0, total: (endIdx - startIdx + 1) };",
    "    setStatus('BERJALAN');",
    "    tambahLog((hanyaSatuItem ? 'Tes 1 Item #' + (startIdx + 1) : 'Mulai Auto-Input baris #' + (startIdx + 1) + ' s/d #' + (endIdx + 1)) + ' (' + state.metode.toUpperCase() + ')', 'info');",
    "",
    "    let terproses = 0;",
    "    for (let i = startIdx; i <= endIdx; i++) {",
    "      await tungguJikaDijeda();",
    "      if (state.harusStop || window.__DNC_SIPD_STOP__) {",
    "        tambahLog('Dihentikan pada baris #' + (i + 1) + '.', 'warn');",
    "        break;",
    "      }",
    "      const item = list[i];",
    "      state.statusItem[i] = 'aktif';",
    "      renderAntrean();",
    "      updateProgres(terproses, state.laporan.total, 'Memproses #' + (i + 1) + ': ' + item.uraian.slice(0, 32));",
    "",
    "      try {",
    "        await prosesSatuItem(item, i + 1);",
    "        state.statusItem[i] = 'ok';",
    "        state.laporan.sukses++;",
    "        tambahLog('Berhasil #' + (i + 1) + ' — ' + item.uraian + ' (' + fmtRp(item.jumlah) + ')', 'ok');",
    "      } catch (err) {",
    "        state.statusItem[i] = 'err';",
    "        state.laporan.gagal++;",
    "        tambahLog('Gagal #' + (i + 1) + ': ' + (err && err.message ? err.message : String(err)), 'err');",
    "        if (!state.lanjutJikaGagal) {",
    "          state.harusStop = true;",
    "          break;",
    "        }",
    "      }",
    "      terproses++;",
    "      renderAntrean();",
    "      updateProgres(terproses, state.laporan.total);",
    "    }",
    "",
    "    state.sedangJalan = false;",
    "    state.dijeda = false;",
    "    const berhentiManual = state.harusStop || window.__DNC_SIPD_STOP__;",
    "    setStatus(hanyaSatuItem ? 'STANDBY' : (berhentiManual ? 'DIHENTIKAN' : 'SELESAI'));",
    "    updateProgres(terproses, state.laporan.total, 'Sukses: ' + state.laporan.sukses + ' • Gagal: ' + state.laporan.gagal);",
    "    tambahLog('Ringkasan -> Sukses: ' + state.laporan.sukses + ', Gagal: ' + state.laporan.gagal, state.laporan.gagal ? 'warn' : 'ok');",
    "  }",
    "",
    "  // --- Fitur Cek Akhir Layar SIPD (Rekonsiliasi Pagu & Rincian) ---",
    "  function jalankanAuditLayarSipd() {",
    "    const list = ambilAntreanAktif();",
    "    const teksHalaman = document.body.innerText || '';",
    "    const cariRpSetelah = (pola) => {",
    "      const m = teksHalaman.match(new RegExp(pola + '[\\\\s\\\\S]{0,80}?Rp\\\\s*([\\\\d.,]+)', 'i'));",
    "      return m ? Number(m[1].replace(/\\./g, '').replace(',', '.')) || 0 : 0;",
    "    };",
    "    const paguSub = cariRpSetelah('Pagu Anggaran Sub Kegiatan');",
    "    const rincianSub = cariRpSetelah('Rincian Per Sub Kegiatan');",
    "    const mJmlRincian = teksHalaman.match(/(\\d+)\\s*rincian/i);",
    "    const jmlBadgeSipd = mJmlRincian ? Number(mJmlRincian[1]) : 0;",
    "",
    "    const targetTotal = list.reduce((s, x) => s + (Number(x.jumlah) || 0), 0);",
    "    let ketemu = 0;",
    "    const belumKetemu = [];",
    "    for (let i = 0; i < list.length; i++) {",
    "      const cocok = cariBarisTabelSipdUntukItem(list[i]);",
    "      if (cocok) ketemu++;",
    "      else belumKetemu.push('#' + (i + 1) + ' ' + list[i].uraian + ' (' + fmtRp(list[i].jumlah) + ')');",
    "    }",
    "    const selisihPagu = rincianSub > 0 ? (rincianSub - targetTotal) : 0;",
    "    const statusCocok = belumKetemu.length === 0 && (rincianSub === 0 || Math.abs(selisihPagu) <= 10);",
    "",
    "    state.hasilAuditTeks = [",
    "      'LAPORAN CEK AKHIR LAYAR SIPD RI',",
    "      'Dokumen: ' + PAYLOAD.meta.namaDokumen,",
    "      'Target Antrean Excel: ' + list.length + ' item | ' + fmtRp(targetTotal),",
    "      'Terbaca di Kartu SIPD: Pagu Sub=' + (paguSub ? fmtRp(paguSub) : '-') + ' | Rincian Sub=' + (rincianSub ? fmtRp(rincianSub) : '-') + ' | Badge=' + (jmlBadgeSipd || '-') + ' rincian',",
    "      'Cocok di Tabel Layar: ' + ketemu + ' / ' + list.length + ' item',",
    "      'Selisih Nominal: ' + (rincianSub ? fmtRp(selisihPagu) : 'Kartu rincian tidak terbaca di layar'),",
    "      belumKetemu.length ? ('Belum Terlihat di Tabel Aktif:\\n- ' + belumKetemu.join('\\n- ')) : 'Semua item target terlihat cocok di tabel layar.'",
    "    ].join('\\n');",
    "",
    "    elBoxAudit.style.display = 'block';",
    "    elBoxAudit.style.background = statusCocok ? '#F0FDF4' : '#FFFBEB';",
    "    elBoxAudit.style.borderColor = statusCocok ? '#86EFAC' : '#FCD34D';",
    "    elBoxAudit.innerHTML = [",
    "      '<div style=\"font-weight:700;margin-bottom:4px;color:' + (statusCocok ? '#166534' : '#92400E') + ';\">' + (statusCocok ? '✓ Rekonsiliasi Layar Cocok' : '⚠ Ditemukan Selisih / Item Belum Terlihat') + '</div>',",
    "      '<div>Target Excel: <strong>' + list.length + ' item</strong> (' + escHtml(fmtRp(targetTotal)) + ')</div>',",
    "      '<div>Kartu SIPD: <strong>' + (rincianSub ? escHtml(fmtRp(rincianSub)) : 'Tidak terbaca') + '</strong>' + (jmlBadgeSipd ? ' • ' + jmlBadgeSipd + ' rincian' : '') + '</div>',",
    "      '<div>Cocok di Tabel: <strong>' + ketemu + '/' + list.length + ' item</strong>' + (rincianSub ? ' • Selisih: <strong>' + escHtml(fmtRp(selisihPagu)) + '</strong>' : '') + '</div>',",
    "      belumKetemu.length ? '<div style=\"margin-top:4px;max-height:60px;overflow-y:auto;color:#991B1B;font-size:10.5px;\">Belum terlihat: ' + escHtml(belumKetemu.slice(0, 8).join('; ')) + (belumKetemu.length > 8 ? ' (+' + (belumKetemu.length - 8) + ' lagi)' : '') + '</div>' : '',",
    "      '<button id=\"dncSipdSalinAudit\" type=\"button\" style=\"margin-top:6px;padding:4px 8px;border:1px solid #94A3B8;border-radius:6px;background:#FFF;font-size:11px;cursor:pointer;font-weight:600;\">Salin Laporan Cek</button>'",
    "    ].join('');",
    "    const btnSalinAudit = elBoxAudit.querySelector('#dncSipdSalinAudit');",
    "    if (btnSalinAudit) {",
    "      btnSalinAudit.addEventListener('click', () => {",
    "        if (navigator.clipboard) navigator.clipboard.writeText(state.hasilAuditTeks);",
    "        tambahLog('Laporan Cek Akhir disalin ke clipboard.', 'ok');",
    "      });",
    "    }",
    "    tambahLog('Cek Akhir selesai: ' + ketemu + '/' + list.length + ' item cocok di tabel layar.', statusCocok ? 'ok' : 'warn');",
    "  }",
    "",
    "  // --- Event Listeners Panel ---",
    "  panel.querySelector('#dncSipdBtnMin').addEventListener('click', () => {",
    "    state.minimized = !state.minimized;",
    "    elBody.style.display = state.minimized ? 'none' : 'flex';",
    "    panel.querySelector('#dncSipdBtnMin').textContent = state.minimized ? '+' : '−';",
    "  });",
    "  panel.querySelector('#dncSipdBtnTutup').addEventListener('click', () => {",
    "    state.harusStop = true;",
    "    window.__DNC_SIPD_STOP__ = true;",
    "    panel.remove();",
    "  });",
    "  elMetode.addEventListener('change', () => {",
    "    state.metode = elMetode.value;",
    "    elOptSimpan.checked = state.metode === 'perubahan';",
    "    tambahLog('Metode diubah ke ' + (state.metode === 'perubahan' ? 'Input Perubahan (RKA-P)' : 'Input Baru (Murni)'), 'info');",
    "  });",
    "  elKelompok.addEventListener('change', () => {",
    "    state.kelompok = elKelompok.value;",
    "    state.statusItem = {};",
    "    elStart.value = 1;",
    "    renderAntrean();",
    "  });",
    "  elBtnMulai.addEventListener('click', () => jalankanAntrean(false));",
    "  elBtnTes1.addEventListener('click', () => jalankanAntrean(true));",
    "  elBtnJeda.addEventListener('click', () => {",
    "    if (!state.sedangJalan) return;",
    "    state.dijeda = !state.dijeda;",
    "    setStatus(state.dijeda ? 'DIJEDA' : 'BERJALAN');",
    "    tambahLog(state.dijeda ? 'Eksekusi dijeda oleh operator.' : 'Eksekusi dilanjutkan.', 'warn');",
    "  });",
    "  elBtnStop.addEventListener('click', () => {",
    "    state.harusStop = true;",
    "    state.dijeda = false;",
    "    window.__DNC_SIPD_STOP__ = true;",
    "    tambahLog('Perintah STOP dikirim.', 'warn');",
    "  });",
    "  elBtnAudit.addEventListener('click', jalankanAuditLayarSipd);",
    "",
    "  window.__DNC_SIPD_PANEL__ = { panel, state, jalankanAuditLayarSipd };",
    "  renderAntrean();",
    "  setStatus('STANDBY');",
    "  if (cfgAwal.targetDomain && !location.hostname.includes(cfgAwal.targetDomain)) {",
    "    tambahLog('Info: Domain aktif (' + location.hostname + ') berbeda dari target (' + cfgAwal.targetDomain + ').', 'warn');",
    "  }",
    "  tambahLog('Panel siap (STANDBY). Klik Tes 1 Item atau Mulai Auto-Input saat halaman SIPD siap.', 'ok');",
    "})();"
  ];

  return bodyScript.join("\n");
}

function generateScriptSipd() {
  const dok = ambilDokumenAktif();
  if (!dok || !APP_STATE.rincianList.length) {
    tampilkanToast("Belum ada dokumen RKA atau rincian aktif untuk di-generate.", "error");
    return;
  }

  const metodeSipd = document.querySelector('input[name="dncModeSipd"]:checked')?.value || "baru";
  const delayMs = Math.max(300, angkaAman(document.getElementById("dncGenDelay").value) || 1200);
  const modePpn = document.getElementById("dncGenModePpn").value;
  const formatOutput = document.getElementById("dncGenFormatOutput").value;
  const targetDomain = document.getElementById("dncGenTargetUrl").value.trim();
  const skipAnomali = document.getElementById("dncOptSkipAnomali").checked;
  const autoScroll = document.getElementById("dncOptAutoScroll").checked;
  const stopOnError = document.getElementById("dncOptStopOnError").checked;
  const logConsole = document.getElementById("dncOptLogConsole").checked;

  const kelompokDipilih = Array.from(document.querySelectorAll(".dnc-cek-kelompok:checked")).map((c) => c.value);
  if (kelompokDipilih.length === 0) {
    tampilkanToast("Pilih minimal satu kelompok kegiatan terlebih dahulu.", "error");
    return;
  }

  const prefixKet = APP_STATE.pengaturan.prefixKet ? `${APP_STATE.pengaturan.prefixKet} - ` : "";

  const itemsTerpilih = APP_STATE.rincianList
    .filter((it) => {
      if (!kelompokDipilih.includes(it.kelompok || "Umum")) return false;
      if (skipAnomali && (it.statusValidasi !== "siap" || angkaAman(it.jumlah) <= 0)) return false;
      return true;
    })
    .map((it) => {
      const ppnPakai = modePpn === "0" ? 0 : modePpn === "11" ? 11 : angkaAman(it.ppn);
      const jumlahPakai = Math.round(angkaAman(it.volume) * angkaAman(it.harga) * (1 + ppnPakai / 100));
      return {
        kodeRekening: it.kodeRekening,
        namaRekening: it.namaRekening,
        kelompok: it.kelompok || "Umum",
        keteranganSipd: `${prefixKet}${it.kelompok || "Umum"}`,
        uraian: it.uraian,
        spesifikasi: it.spesifikasi || "",
        koefisien: it.koefisien || `${it.volume} ${it.satuan}`,
        volume: angkaAman(it.volume),
        satuan: it.satuan,
        harga: angkaAman(it.harga),
        ppn: ppnPakai,
        jumlah: jumlahPakai
      };
    });

  if (itemsTerpilih.length === 0) {
    tampilkanToast("Tidak ada item yang memenuhi kriteria (cek status Anomali atau pilihan kelompok).", "error");
    return;
  }

  const totalPagu = itemsTerpilih.reduce((s, x) => s + x.jumlah, 0);
  const payload = {
    meta: {
      namaDokumen: dok.namaDokumen,
      tahunAnggaran: dok.tahunAnggaran,
      opd: dok.opd,
      subKegiatan: dok.subKegiatan,
      sumberDana: dok.sumberDana,
      totalItem: itemsTerpilih.length,
      totalPagu,
      dibuatPada: new Date().toISOString()
    },
    config: {
      metodeSipd,
      delayMs,
      modePpn,
      targetDomain,
      autoScroll,
      stopOnError,
      logConsole
    },
    items: itemsTerpilih
  };

  const teksJson = JSON.stringify(payload, null, 2);
  const teksJs = susunScriptConsoleSipd(payload);
  const outputTampil = formatOutput === "json_payload" ? teksJson : teksJs;

  APP_STATE.hasilGenerate = {
    dokumenId: dok.id,
    namaDokumen: dok.namaDokumen,
    metodeSipd,
    formatOutput,
    jumlahItem: itemsTerpilih.length,
    totalPagu,
    kelompokDipilih,
    teksJs,
    teksJson,
    outputTampil
  };

  const statusBox = document.getElementById("dncStatusGenerator");
  statusBox.className = "dnc-kotak-status dnc-kotak-status-ok";
  statusBox.innerHTML = `
    <strong>Panel Kontrol Bantu SIPD Siap (Mode Standby)!</strong><br>
    Metode: <strong>${metodeSipd === "perubahan" ? "Input Perubahan (RKA-P)" : "Input Baru (RKA Murni)"}</strong> •
    Item: <strong>${itemsTerpilih.length} baris</strong> •
    Total Pagu: <strong>${formatRupiah(totalPagu)}</strong>
  `;

  document.getElementById("dncPreviewScript").textContent = outputTampil;
  document.getElementById("dncBtnSalinScript").disabled = false;
  document.getElementById("dncBtnUnduhJs").disabled = false;
  document.getElementById("dncBtnUnduhJson").disabled = false;
  document.getElementById("dncBtnSimpanRiwayat").disabled = false;
  tampilkanToast(`Script SIPD (${itemsTerpilih.length} item) berhasil disusun.`, "sukses");
}

async function simpanHasilKeRiwayat() {
  const h = APP_STATE.hasilGenerate;
  if (!h) return;
  const payload = {
    dokumenId: h.dokumenId,
    namaDokumen: h.namaDokumen,
    metodeSipd: h.metodeSipd,
    formatOutput: h.formatOutput,
    jumlahItem: h.jumlahItem,
    totalPagu: h.totalPagu,
    kelompokDipilih: h.kelompokDipilih,
    operatorNama: APP_STATE.penggunaAktif?.nama || "Operator",
    operatorEmail: APP_STATE.penggunaAktif?.email || "-",
    scriptRingkas: h.outputTampil.slice(0, 12000)
  };
  const saved = await dbCreate(COLLECTIONS.RIWAYAT, payload);
  APP_STATE.riwayatList.unshift(saved);
  sudahDimuat.riwayat = true;
  tampilkanToast("Riwayat generate script berhasil dicatat.", "sukses");
}
// ===== AKHIR BLOK: DNC_M4_GENERATOR =====

// ===== BLOK: DNC_M5_RIWAYAT_PENGATURAN =====
async function muatRiwayat(paksa = false) {
  if (!paksa && sudahDimuat.riwayat) return;
  APP_STATE.riwayatList = await dbList(COLLECTIONS.RIWAYAT, {
    orderField: "dibuat",
    orderDir: "desc",
    maxLimit: 100
  });
  sudahDimuat.riwayat = true;
}

async function muatPengaturan(paksa = false) {
  if (!paksa && sudahDimuat.pengaturan) return;
  const rows = await dbList(COLLECTIONS.PENGATURAN, { maxLimit: 5 });
  const def = rows.find((r) => r.id === "default") || rows[0];
  if (def) {
    APP_STATE.pengaturan = { ...APP_STATE.pengaturan, ...def };
  }
  sudahDimuat.pengaturan = true;

  document.getElementById("dncSetNamaOpd").value = APP_STATE.pengaturan.namaOpd || "";
  document.getElementById("dncSetDefaultDelay").value = APP_STATE.pengaturan.defaultDelay || 1200;
  document.getElementById("dncSetDefaultPpn").value = APP_STATE.pengaturan.defaultPpn || "excel";
  document.getElementById("dncSetPrefixKet").value = APP_STATE.pengaturan.prefixKet || "";

  document.getElementById("dncGenDelay").value = APP_STATE.pengaturan.defaultDelay || 1200;
  document.getElementById("dncGenModePpn").value = APP_STATE.pengaturan.defaultPpn || "excel";

  const infoSistem = document.getElementById("dncInfoModeSistem");
  infoSistem.innerHTML = IS_PREVIEW
    ? `<strong>Status Konektivitas:</strong> Mode Preview Lokal (memori sementara browser).`
    : `<strong>Status Konektivitas:</strong> Mode Produksi Firebase Firestore aktif (Project: <code>${esc(firebaseConfig.projectId)}</code>).`;
}

async function muatPengguna(paksa = false) {
  if (APP_STATE.penggunaAktif?.role !== "admin") return;
  if (!paksa && sudahDimuat.pengguna) return;
  APP_STATE.penggunaList = await dbList(COLLECTIONS.PENGGUNA, { orderField: "dibuat", orderDir: "desc" });
  sudahDimuat.pengguna = true;
}

function renderTabelRiwayat() {
  const cari = teks(document.getElementById("dncCariRiwayat").value);
  const data = APP_STATE.riwayatList.filter((r) => {
    if (!cari) return true;
    return teks(`${r.namaDokumen} ${r.metodeSipd} ${r.operatorNama} ${r.operatorEmail}`).includes(cari);
  });

  renderTabelDnc(
    "dncTbodyRiwayat",
    data,
    [
      { label: "Waktu Generate", render: (r) => formatTanggal(r.dibuat) },
      {
        label: "Dokumen RKA",
        render: (r) =>
          `<strong>${esc(r.namaDokumen)}</strong><span class="dnc-teks-kecil">Kelompok: ${esc((r.kelompokDipilih || []).join(", "))}</span>`
      },
      {
        label: "Metode SIPD",
        render: (r) =>
          r.metodeSipd === "perubahan"
            ? `<span class="dnc-badge dnc-badge-ungu">Perubahan (RKA-P)</span>`
            : `<span class="dnc-badge dnc-badge-info">Input Baru (Murni)</span>`
      },
      {
        label: "Item & Pagu",
        render: (r) => `${r.jumlahItem || 0} item<span class="dnc-teks-kecil dnc-nominal">${formatRupiah(r.totalPagu)}</span>`
      },
      { label: "Operator", render: (r) => `${esc(r.operatorNama || "-")}<span class="dnc-teks-kecil">${esc(r.operatorEmail || "")}</span>` },
      {
        label: "Aksi",
        className: "dnc-sel-aksi",
        render: (r) => `
          <div class="dnc-tombol-aksi-grup">
            <button type="button" class="dnc-tombol dnc-tombol-sekunder dnc-tombol-kecil dnc-btn-lihat-riw" data-id="${esc(r.id)}">Lihat</button>
            <button type="button" class="dnc-tombol dnc-tombol-bahaya dnc-tombol-kecil dnc-btn-hapus-riw" data-id="${esc(r.id)}">Hapus</button>
          </div>`
      }
    ],
    "Belum ada riwayat generate script."
  );

  document.querySelectorAll(".dnc-btn-lihat-riw").forEach((btn) => {
    btn.addEventListener("click", () => {
      const r = APP_STATE.riwayatList.find((x) => x.id === btn.dataset.id);
      if (!r) return;
      bukaModalFormDnc({
        judul: `Detail Riwayat: ${r.namaDokumen}`,
        sembunyikanSimpan: true,
        htmlTambahan: `
          <div class="dnc-subkartu" style="margin-bottom:10px;">
            <strong>Waktu:</strong> ${esc(formatTanggal(r.dibuat))}<br>
            <strong>Metode:</strong> ${r.metodeSipd === "perubahan" ? "Input Perubahan (RKA-P)" : "Input Baru (RKA Murni)"}<br>
            <strong>Total:</strong> ${r.jumlahItem} item (${formatRupiah(r.totalPagu)})
          </div>
          <pre class="dnc-kode-preview">${esc(r.scriptRingkas || "// Tidak ada cuplikan script tersimpan")}</pre>
        `
      });
    });
  });

  document.querySelectorAll(".dnc-btn-hapus-riw").forEach((btn) => {
    btn.addEventListener("click", () => {
      const r = APP_STATE.riwayatList.find((x) => x.id === btn.dataset.id);
      if (!r) return;
      bukaKonfirmasi({
        judul: "Hapus Riwayat Generate",
        pesan: `Hapus catatan riwayat generate untuk "${r.namaDokumen}"?`,
        labelYa: "Ya, Hapus",
        onConfirm: async () => {
          await dbDelete(COLLECTIONS.RIWAYAT, r.id);
          APP_STATE.riwayatList = APP_STATE.riwayatList.filter((x) => x.id !== r.id);
          renderTabelRiwayat();
          tampilkanToast("Catatan riwayat berhasil dihapus.", "sukses");
        }
      });
    });
  });
}

function renderTabelPengguna() {
  if (APP_STATE.penggunaAktif?.role !== "admin") return;

  renderTabelDnc(
    "dncTbodyPengguna",
    APP_STATE.penggunaList,
    [
      { label: "Nama Lengkap", render: (u) => `<strong>${esc(u.nama)}</strong>` },
      { label: "Email", render: (u) => esc(u.email) },
      {
        label: "Peran (Role)",
        render: (u) =>
          u.role === "admin"
            ? `<span class="dnc-badge dnc-badge-ungu">Admin</span>`
            : `<span class="dnc-badge dnc-badge-info">Operator</span>`
      },
      {
        label: "Status",
        render: (u) =>
          u.status === "nonaktif"
            ? `<span class="dnc-badge dnc-badge-bahaya">Nonaktif</span>`
            : `<span class="dnc-badge dnc-badge-ok">Aktif</span>`
      },
      {
        label: "Aksi",
        className: "dnc-sel-aksi",
        render: (u) => `
          <div class="dnc-tombol-aksi-grup">
            <button type="button" class="dnc-tombol dnc-tombol-sekunder dnc-tombol-kecil dnc-btn-edit-usr" data-id="${esc(u.id)}">Ubah</button>
            <button type="button" class="dnc-tombol dnc-tombol-bahaya dnc-tombol-kecil dnc-btn-hapus-usr" data-id="${esc(u.id)}">Hapus</button>
          </div>`
      }
    ],
    "Belum ada data profil pengguna."
  );

  document.querySelectorAll(".dnc-btn-edit-usr").forEach((btn) => {
    btn.addEventListener("click", () => bukaFormPengguna(btn.dataset.id));
  });

  document.querySelectorAll(".dnc-btn-hapus-usr").forEach((btn) => {
    btn.addEventListener("click", () => {
      const u = APP_STATE.penggunaList.find((x) => x.id === btn.dataset.id);
      if (!u) return;
      if (teks(u.email) === teks(APP_STATE.penggunaAktif?.email)) {
        tampilkanToast("Tidak dapat menghapus akun yang sedang aktif dipakai.", "error");
        return;
      }
      bukaKonfirmasi({
        judul: "Hapus Profil Pengguna",
        pesan: `Hapus pengguna "${u.nama}" (${u.email}) dari daftar akses?`,
        labelYa: "Ya, Hapus",
        onConfirm: async () => {
          await dbDelete(COLLECTIONS.PENGGUNA, u.id);
          APP_STATE.penggunaList = APP_STATE.penggunaList.filter((x) => x.id !== u.id);
          renderTabelPengguna();
          tampilkanToast("Profil pengguna berhasil dihapus.", "sukses");
        }
      });
    });
  });
}

function bukaFormPengguna(userId = "") {
  const existing = userId ? APP_STATE.penggunaList.find((x) => x.id === userId) : null;
  bukaModalFormDnc({
    judul: existing ? "Ubah Profil Pengguna" : "Tambah Profil Pengguna Baru",
    labelSimpan: existing ? "Simpan Perubahan" : "Simpan Pengguna",
    nilaiAwal: existing ? { nama: existing.nama, email: existing.email, role: existing.role, status: existing.status } : { role: "operator", status: "aktif" },
    fields: [
      { name: "nama", label: "Nama Lengkap", required: true },
      { name: "email", label: "Email Pengguna", type: "email", required: true },
      {
        name: "role",
        label: "Peran (Role)",
        type: "select",
        options: [
          { value: "operator", label: "Operator RKA" },
          { value: "admin", label: "Administrator" }
        ]
      },
      {
        name: "status",
        label: "Status Akun",
        type: "select",
        options: [
          { value: "aktif", label: "Aktif" },
          { value: "nonaktif", label: "Nonaktif" }
        ]
      },
      {
        name: "passwordBaru",
        label: existing ? "Kata Sandi Baru (Kosongkan jika tidak diganti)" : "Kata Sandi Login Operator (Min. 6 karakter)",
        type: "password",
        required: !existing
      }
    ],
    onSubmit: async (data) => {
      const emailNorm = teks(data.email);
      if (!data.nama || !emailNorm) {
        tampilkanToast("Nama dan email wajib diisi.", "error");
        return false;
      }
      const emailAda = APP_STATE.penggunaList.some((u) => teks(u.email) === emailNorm && u.id !== existing?.id);
      if (emailAda) {
        tampilkanToast("Email pengguna sudah terdaftar.", "error");
        return false;
      }
      if (!existing && data.passwordBaru.length < 6) {
        tampilkanToast("Kata sandi minimal 6 karakter.", "error");
        return false;
      }

      const payload = {
        nama: data.nama,
        email: emailNorm,
        role: data.role,
        status: data.status
      };
      if (data.passwordBaru) {
        payload.passwordHash = await hashTeks(data.passwordBaru);
      }

      if (existing) {
        const updated = await dbUpdate(COLLECTIONS.PENGGUNA, existing.id, payload);
        const idx = APP_STATE.penggunaList.findIndex((x) => x.id === existing.id);
        if (idx >= 0) APP_STATE.penggunaList[idx] = { ...existing, ...updated };
        tampilkanToast("Profil pengguna diperbarui.", "sukses");
      } else {
        const created = await dbCreate(COLLECTIONS.PENGGUNA, payload);
        APP_STATE.penggunaList.unshift(created);
        tampilkanToast("Pengguna baru berhasil ditambahkan.", "sukses");
      }
      renderTabelPengguna();
      return true;
    }
  });
}
// ===== AKHIR BLOK: DNC_M5_RIWAYAT_PENGATURAN =====

// ===== BLOK: DNC_BOOT =====
async function muatDataAwalAplikasi() {
  await muatPengaturan(true);
  APP_STATE.dokumenList = await dbList(COLLECTIONS.DOKUMEN, { orderField: "dibuat", orderDir: "desc", maxLimit: 50 });
  sudahDimuat.dokumen = true;

  if (!APP_STATE.dokumenAktifId && APP_STATE.dokumenList.length > 0) {
    APP_STATE.dokumenAktifId = APP_STATE.dokumenList[0].id;
  }
  await muatRincianDokumenAktif(true);
  await bukaHalaman("dashboard");
}

async function bukaHalaman(nama) {
  APP_STATE.halamanAktif = nama;
  document.querySelectorAll(".dnc-halaman-view").forEach((s) => s.classList.add("dnc-disembunyikan"));
  const target = document.getElementById(`view-${nama}`);
  if (target) target.classList.remove("dnc-disembunyikan");

  document.querySelectorAll("#dncSidebarNav .dnc-nav-item, #dncTabbarHp .dnc-tabbar-item").forEach((btn) => {
    btn.classList.toggle("aktif", btn.dataset.halaman === nama);
  });

  if (nama === "dashboard") {
    await renderDashboard();
  } else if (nama === "import") {
    renderTabelDokumen();
  } else if (nama === "rincian") {
    renderHalamanRincian();
  } else if (nama === "generator") {
    renderChecklistGenerator();
  } else if (nama === "riwayat") {
    await muatRiwayat();
    await muatPengaturan();
    if (APP_STATE.penggunaAktif?.role === "admin") await muatPengguna();
    renderTabelRiwayat();
    renderTabelPengguna();
  }
}

function aturTampilanModePreview() {
  const banner = document.getElementById("dncBannerPreview");
  const loginBox = document.getElementById("dncPreviewLoginBox");
  const btnSample = document.getElementById("dncBtnMuatSampleRka");

  if (IS_PREVIEW) {
    banner?.classList.remove("dnc-disembunyikan");
    loginBox?.classList.remove("dnc-disembunyikan");
    btnSample?.classList.remove("dnc-disembunyikan");
  } else {
    // Mode Produksi: 0 banner preview, 0 akun demo, 0 tombol sampel dummy
    banner?.remove();
    loginBox?.remove();
    btnSample?.remove();
  }
}

function pasangEventListeners() {
  // 1. Login & Intip Password
  document.getElementById("dncBtnIntipPassword").addEventListener("click", (e) => {
    togglePassword("dncLoginPassword", e.currentTarget);
  });

  document.getElementById("dncFormLogin").addEventListener("submit", async (e) => {
    e.preventDefault();
    const btn = document.getElementById("dncBtnMasuk");
    await denganLoading(btn, "Memverifikasi...", async () => {
      await prosesLoginDnc(
        document.getElementById("dncLoginEmail").value,
        document.getElementById("dncLoginPassword").value
      );
    });
  });

  if (IS_PREVIEW) {
    document.getElementById("dncBtnIsiAdminDemo")?.addEventListener("click", () => {
      document.getElementById("dncLoginEmail").value = "admin@preview.local";
      document.getElementById("dncLoginPassword").value = "preview123";
    });
    document.getElementById("dncBtnIsiOperatorDemo")?.addEventListener("click", () => {
      document.getElementById("dncLoginEmail").value = "operator@preview.local";
      document.getElementById("dncLoginPassword").value = "preview123";
    });
  }

  // 2. Navigasi & Keluar
  document.querySelectorAll("#dncSidebarNav .dnc-nav-item, #dncTabbarHp .dnc-tabbar-item").forEach((btn) => {
    btn.addEventListener("click", () => bukaHalaman(btn.dataset.halaman));
  });
  document.getElementById("dncBtnKeluar").addEventListener("click", keluarAplikasi);
  document.getElementById("dncBtnKeluarHp").addEventListener("click", keluarAplikasi);

  // 3. Dashboard
  document.getElementById("dncSelectDokumenAktif").addEventListener("change", async (e) => {
    APP_STATE.dokumenAktifId = e.target.value;
    await muatRincianDokumenAktif(true);
    await renderDashboard();
  });
  document.getElementById("dncBtnKeImport").addEventListener("click", () => bukaHalaman("import"));
  document.getElementById("dncBtnKeGenerator").addEventListener("click", () => bukaHalaman("generator"));
  document.getElementById("dncFilterGrafik").addEventListener("change", () => renderGrafikPagu(APP_STATE.rincianList));

  // 4. Import Excel RKA
  const dropzone = document.getElementById("dncDropzone");
  const fileInput = document.getElementById("dncInputFileExcel");
  dropzone.addEventListener("click", () => fileInput.click());
  dropzone.addEventListener("keydown", (e) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      fileInput.click();
    }
  });
  dropzone.addEventListener("dragover", (e) => {
    e.preventDefault();
    dropzone.classList.add("dragover");
  });
  dropzone.addEventListener("dragleave", () => dropzone.classList.remove("dragover"));
  dropzone.addEventListener("drop", (e) => {
    e.preventDefault();
    dropzone.classList.remove("dragover");
    if (e.dataTransfer?.files?.[0]) tanganiFileExcel(e.dataTransfer.files[0]);
  });
  fileInput.addEventListener("change", (e) => {
    if (e.target.files?.[0]) tanganiFileExcel(e.target.files[0]);
  });

  document.getElementById("dncSelectSheet").addEventListener("change", prosesSheetTerpilih);
  document.getElementById("dncCekAbaikanHidden").addEventListener("change", prosesSheetTerpilih);
  document.getElementById("dncBtnBatalImport").addEventListener("click", resetAreaImport);
  document.getElementById("dncBtnSimpanImport").addEventListener("click", async (e) => {
    await denganLoading(e.currentTarget, "Menyimpan RKA...", simpanDraftImport);
  });
  if (IS_PREVIEW) {
    document.getElementById("dncBtnMuatSampleRka")?.addEventListener("click", muatSampelPreviewRka);
  }

  // 5. Rincian & Verifikasi
  document.querySelectorAll("#dncTabRincian .dnc-tab-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      APP_STATE.tabRincianAktif = btn.dataset.tab;
      document.querySelectorAll("#dncTabRincian .dnc-tab-btn").forEach((b) => b.classList.toggle("aktif", b === btn));
      renderHalamanRincian();
    });
  });
  document.getElementById("dncCariRincian").addEventListener("input", debounce(renderHalamanRincian, 250));
  document.getElementById("dncFilterKelompok").addEventListener("change", renderHalamanRincian);
  document.getElementById("dncFilterRekening").addEventListener("change", renderHalamanRincian);
  document.getElementById("dncBtnTambahItem").addEventListener("click", () => bukaFormItemRincian(""));
  document.getElementById("dncBtnAutoRapikan").addEventListener("click", async (e) => {
    await denganLoading(e.currentTarget, "Menghitung...", hitungUlangOtomatisAnomali);
  });
  document.getElementById("dncBtnExportExcel").addEventListener("click", eksporExcelBersih);

  // 6. Generator SIPD
  document.querySelectorAll('input[name="dncModeSipd"]').forEach((rad) => {
    rad.addEventListener("change", () => {
      document.getElementById("dncCardModeBaru").classList.toggle("aktif", rad.value === "baru" && rad.checked);
      document.getElementById("dncCardModePerubahan").classList.toggle("aktif", rad.value === "perubahan" && rad.checked);
    });
  });
  document.getElementById("dncBtnPilihSemuaKeg").addEventListener("click", () => {
    document.querySelectorAll(".dnc-cek-kelompok").forEach((c) => { c.checked = true; });
  });
  document.getElementById("dncBtnKosongkanKeg").addEventListener("click", () => {
    document.querySelectorAll(".dnc-cek-kelompok").forEach((c) => { c.checked = false; });
  });
  document.getElementById("dncBtnRapikanKelompok")?.addEventListener("click", async (e) => {
    await denganLoading(e.currentTarget, "Merapikan...", rapikanKelompokKegiatanAktif);
  });
  document.getElementById("dncBtnGenerateScript").addEventListener("click", generateScriptSipd);
  document.getElementById("dncBtnSalinScript").addEventListener("click", async () => {
    if (!APP_STATE.hasilGenerate) return;
    try {
      await navigator.clipboard.writeText(APP_STATE.hasilGenerate.outputTampil);
      tampilkanToast("Script berhasil disalin ke clipboard.", "sukses");
    } catch {
      tampilkanToast("Gagal menyalin otomatis. Blok teks pratinjau lalu tekan Ctrl+C.", "error");
    }
  });
  document.getElementById("dncBtnUnduhJs").addEventListener("click", () => {
    const h = APP_STATE.hasilGenerate;
    if (!h) return;
    const slug = h.namaDokumen.replace(/[^a-zA-Z0-9_-]+/g, "_");
    unduhFileTeks(`SIPD_${h.metodeSipd}_${slug}.js`, h.teksJs, "application/javascript;charset=utf-8");
  });
  document.getElementById("dncBtnUnduhJson").addEventListener("click", () => {
    const h = APP_STATE.hasilGenerate;
    if (!h) return;
    const slug = h.namaDokumen.replace(/[^a-zA-Z0-9_-]+/g, "_");
    unduhFileTeks(`SIPD_${h.metodeSipd}_${slug}.json`, h.teksJson, "application/json;charset=utf-8");
  });
  document.getElementById("dncBtnSimpanRiwayat").addEventListener("click", async (e) => {
    await denganLoading(e.currentTarget, "Menyimpan...", simpanHasilKeRiwayat);
  });

  // 7. Riwayat, Pengaturan & Pengguna
  document.querySelectorAll("#dncTabRiwayat .dnc-tab-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      APP_STATE.tabRiwayatAktif = btn.dataset.tab;
      document.querySelectorAll("#dncTabRiwayat .dnc-tab-btn").forEach((b) => b.classList.toggle("aktif", b === btn));
      document.getElementById("dncPanelLog").classList.toggle("dnc-disembunyikan", btn.dataset.tab !== "log");
      document.getElementById("dncPanelPengaturan").classList.toggle("dnc-disembunyikan", btn.dataset.tab !== "pengaturan");
      document.getElementById("dncPanelPengguna").classList.toggle("dnc-disembunyikan", btn.dataset.tab !== "pengguna");
    });
  });
  document.getElementById("dncCariRiwayat").addEventListener("input", debounce(renderTabelRiwayat, 250));

  document.getElementById("dncFormPengaturan").addEventListener("submit", async (e) => {
    e.preventDefault();
    const btn = document.getElementById("dncBtnSimpanPengaturan");
    await denganLoading(btn, "Menyimpan...", async () => {
      const data = {
        namaOpd: document.getElementById("dncSetNamaOpd").value.trim(),
        defaultDelay: Math.max(300, angkaAman(document.getElementById("dncSetDefaultDelay").value) || 1200),
        defaultPpn: document.getElementById("dncSetDefaultPpn").value,
        prefixKet: document.getElementById("dncSetPrefixKet").value.trim()
      };
      await dbCreate(COLLECTIONS.PENGATURAN, data, "default");
      APP_STATE.pengaturan = { ...APP_STATE.pengaturan, ...data };
      document.getElementById("dncGenDelay").value = data.defaultDelay;
      document.getElementById("dncGenModePpn").value = data.defaultPpn;
      tampilkanToast("Pengaturan default aplikasi berhasil disimpan.", "sukses");
    });
  });

  document.getElementById("dncBtnInstallPwa").addEventListener("click", async () => {
    if (!APP_STATE.deferredPwaPrompt) return;
    APP_STATE.deferredPwaPrompt.prompt();
    await APP_STATE.deferredPwaPrompt.userChoice;
    APP_STATE.deferredPwaPrompt = null;
    document.getElementById("dncBtnInstallPwa").classList.add("dnc-disembunyikan");
  });

  document.getElementById("dncBtnTambahPengguna").addEventListener("click", () => bukaFormPengguna(""));

  // 8. Modal & Konfirmasi
  document.getElementById("dncModalTutup").addEventListener("click", tutupModalDnc);
  document.getElementById("dncModalOverlay").addEventListener("click", (e) => {
    if (e.target.id === "dncModalOverlay") tutupModalDnc();
  });
  document.getElementById("dncKonfirmasiTutup").addEventListener("click", tutupKonfirmasi);
  document.getElementById("dncKonfirmasiBatal").addEventListener("click", tutupKonfirmasi);
  document.getElementById("dncKonfirmasiYa").addEventListener("click", async (e) => {
    const aksi = _aksiKonfirmasiAktif;
    if (!aksi) return tutupKonfirmasi();
    await denganLoading(e.currentTarget, "Memproses...", async () => {
      await aksi();
      tutupKonfirmasi();
    });
  });
}

async function bootAplikasiDnc() {
  inisialisasiPwaDnc();
  aturTampilanModePreview();
  pasangEventListeners();

  if (!IS_PREVIEW) {
    try {
      const { auth, authMod } = await pastikanFirebaseSiap();
      authMod.onAuthStateChanged(auth, async (user) => {
        if (user && !APP_STATE.penggunaAktif) {
          const profilList = await dbList(COLLECTIONS.PENGGUNA, { whereField: "email", whereValue: teks(user.email) });
          const profil = profilList[0];
          terapkanTampilanPengguna({
            id: user.uid,
            nama: profil?.nama || user.displayName || user.email.split("@")[0],
            email: user.email,
            role: profil?.role || "admin",
            sumberAuth: "firebase_auth"
          });
          await muatDataAwalAplikasi();
        }
      });
    } catch (err) {
      tampilkanToast("Gagal menginisialisasi Firebase: cek firebaseConfig di app.js.", "error");
    }
  }
}

document.addEventListener("DOMContentLoaded", bootAplikasiDnc);
// ===== AKHIR BLOK: DNC_BOOT =====
