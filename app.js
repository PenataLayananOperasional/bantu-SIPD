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

  // 1. Baca metadata header & deteksi baris kepala tabel
  for (let r = 0; r < Math.min(rows.length, 45); r++) {
    const row = rows[r] || [];
    const c0 = String(row[0] || "").trim();
    const c1 = String(row[1] || "").trim();
    const c0Low = c0.toLowerCase();

    if (/tahun anggaran/i.test(c1)) {
      const m = c1.match(/20\d{2}/);
      if (m) meta.tahunAnggaran = Number(m[0]);
    }
    if (c0Low.includes("bidang urusan") || c0Low === "organisasi") meta.opd = c1 || meta.opd;
    if (c0Low === "program") meta.program = c1.replace(/\s+/g, " ").trim();
    if (c0Low === "sub kegiatan") meta.subKegiatan = c1.replace(/\s+/g, " ").trim();
    if (c0Low.includes("sumber pendanaan")) meta.sumberDana = c1;
    if (c0Low === "lokasi") meta.lokasi = c1;
    if (c0Low.includes("waktu pelaksanaan")) meta.waktuPelaksanaan = c1;
    if (c0Low.includes("keluaran sub kegiatan")) meta.keluaran = c1;
    if (c0Low.includes(`alokasi tahun ${meta.tahunAnggaran}`) || (c0Low.includes("alokasi tahun") && angkaAman(row[1]) > 0)) {
      meta.paguTarget = angkaAman(row[1]);
    }

    // Deteksi baris header KODE REKENING
    if (c0Low.includes("kode rekening") && c1.toLowerCase().includes("uraian")) {
      headerRowIdx = r;
      // Cari kolom Jumlah pada sisi kiri (kolom 0..9 saja untuk menghindari tabel perbandingan kanan)
      for (let c = 2; c <= Math.min(9, row.length - 1); c++) {
        const h = String(row[c] || "").toLowerCase();
        if (h.includes("jumlah")) colMap.jumlah = c;
      }
      const nextRow = rows[r + 1] || [];
      for (let c = 2; c <= Math.min(9, nextRow.length - 1); c++) {
        const sub = String(nextRow[c] || "").toLowerCase().trim();
        if (sub.includes("koef")) colMap.koef = c;
        else if (sub.includes("vol")) colMap.vol = c;
        else if (sub.includes("satuan")) colMap.sat = c;
        else if (sub.includes("harga")) colMap.harga = c;
        else if (sub.includes("ppn")) colMap.ppn = c;
      }
      break;
    }
  }

  const startRow = headerRowIdx >= 0 ? headerRowIdx + 2 : 0;
  let kodeRekeningAktif = "";
  let namaRekeningAktif = "";
  let kelompokInduk = meta.keluaran || "Umum";
  let kelompokAktif = meta.keluaran || "Umum";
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
      }
      continue;
    }

    const vol = angkaAman(volRaw);
    const harga = angkaAman(hargaRaw);
    const ppn = angkaAman(ppnRaw);
    const jumlah = angkaAman(jumlahRaw);

    // Deteksi baris Kelompok / Sub-Keluaran: uraian di col C, tapi tanpa volume & harga
    if (!kodeRaw && u2Raw && (volRaw === null || volRaw === "") && (hargaRaw === null || hargaRaw === "")) {
      const bersih = u2Raw.replace(/\s+/g, " ").trim();
      if (/^\[.+\]$/.test(bersih)) {
        kelompokAktif = bersih.slice(1, -1).trim();
      } else if (bersih.length > 2) {
        kelompokInduk = bersih;
        kelompokAktif = bersih;
      }
      continue;
    }

    // Deteksi baris item rincian belanja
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

function susunScriptConsoleSipd(payload) {
  const jsonData = JSON.stringify(payload, null, 2);
  return `// =========================================================================
// RKA-SIPD Automation Studio — Auto-Entry Console Script
// DigitalNetCare@copyright
// Dokumen  : ${payload.meta.namaDokumen}
// Metode   : ${payload.config.metodeSipd === "perubahan" ? "INPUT PERUBAHAN (RKA-P)" : "INPUT BARU (RKA MURNI)"}
// Item     : ${payload.items.length} baris | Total Pagu: ${formatRupiah(payload.meta.totalPagu)}
// Berhenti : Ketik window.__DNC_SIPD_STOP__ = true di Console
// =========================================================================
(async function jalankanOtomasiSipdDnc() {
  const PAYLOAD = ${jsonData};
  const cfg = PAYLOAD.config;
  window.__DNC_SIPD_STOP__ = false;

  const jeda = (ms) => new Promise((r) => setTimeout(r, ms));
  const log = (...a) => cfg.logConsole && console.log("%c[DNC-SIPD]", "color:#2563EB;font-weight:bold;", ...a);

  if (cfg.targetDomain && !location.hostname.includes(cfg.targetDomain)) {
    console.warn("[DNC-SIPD] Peringatan: Domain aktif (" + location.hostname + ") berbeda dari target (" + cfg.targetDomain + ").");
  }

  function isiInputReact(el, nilai) {
    if (!el) return false;
    const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, "value")?.set
      || Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype, "value")?.set;
    if (setter) setter.call(el, nilai);
    else el.value = nilai;
    el.dispatchEvent(new Event("input", { bubbles: true }));
    el.dispatchEvent(new Event("change", { bubbles: true }));
    return true;
  }

  function sorotElemen(el) {
    if (!el || !cfg.autoScroll) return;
    el.scrollIntoView({ behavior: "smooth", block: "center" });
    const prev = el.style.outline;
    el.style.outline = "2px solid #2563EB";
    setTimeout(() => { el.style.outline = prev; }, 600);
  }

  function cariInputDenganLabel(kataKunciList) {
    const inputs = Array.from(document.querySelectorAll("input:not([type=hidden]), textarea, select"));
    for (const kata of kataKunciList) {
      const k = kata.toLowerCase();
      const ketemu = inputs.find((el) => {
        const attr = [el.name, el.id, el.placeholder, el.getAttribute("aria-label")].join(" ").toLowerCase();
        return attr.includes(k);
      });
      if (ketemu) return ketemu;
    }
    return null;
  }

  function cariTombolDenganTeks(kataKunciList) {
    const btns = Array.from(document.querySelectorAll("button, a.btn, input[type=submit]"));
    for (const kata of kataKunciList) {
      const k = kata.toLowerCase();
      const ketemu = btns.find((b) => (b.textContent || b.value || "").toLowerCase().includes(k));
      if (ketemu) return ketemu;
    }
    return null;
  }

  log("Memulai otomasi " + PAYLOAD.items.length + " item (" + cfg.metodeSipd.toUpperCase() + ")...");
  const laporan = { sukses: 0, gagal: 0, dilewati: 0 };

  for (let i = 0; i < PAYLOAD.items.length; i++) {
    if (window.__DNC_SIPD_STOP__) {
      log("Dihentikan manual oleh pengguna pada baris ke-" + (i + 1));
      break;
    }

    const item = PAYLOAD.items[i];
    log(\`[\${i + 1}/\${PAYLOAD.items.length}] \${item.kodeRekening} | \${item.uraian} | Vol: \${item.volume} \${item.satuan} | Rp \${item.jumlah.toLocaleString("id-ID")}\`);

    try {
      // 1. Buka form Tambah atau Edit sesuai metode SIPD
      const tombolAksi = cfg.metodeSipd === "perubahan"
        ? cariTombolDenganTeks(["ubah rincian", "edit", "tambah standar", "tambah rincian", "tambah"])
        : cariTombolDenganTeks(["tambah standar", "tambah rincian", "tambah komponen", "tambah"]);

      if (tombolAksi) {
        sorotElemen(tombolAksi);
        tombolAksi.click();
        await jeda(cfg.delayMs);
      }

      // 2. Isi field standar SIPD RI (rekening, kelompok/keterangan, uraian, volume, harga, PPN)
      const inpRek = cariInputDenganLabel(["rekening", "akun", "kode_akun"]);
      const inpKet = cariInputDenganLabel(["keterangan", "kelompok", "subtitle"]);
      const inpUraian = cariInputDenganLabel(["komponen", "uraian", "nama_standar", "spesifikasi"]);
      const inpVol = cariInputDenganLabel(["volume", "vol_1", "koefisien"]);
      const inpHarga = cariInputDenganLabel(["harga", "harga_satuan"]);

      if (!inpUraian && !inpVol && cfg.stopOnError) {
        throw new Error("Form input rincian SIPD tidak terdeteksi di layar aktif. Pastikan halaman Rincian Belanja sudah terbuka.");
      }

      if (inpRek) { sorotElemen(inpRek); isiInputReact(inpRek, item.kodeRekening); await jeda(300); }
      if (inpKet) { sorotElemen(inpKet); isiInputReact(inpKet, item.keteranganSipd); await jeda(300); }
      if (inpUraian) { sorotElemen(inpUraian); isiInputReact(inpUraian, item.uraian + (item.spesifikasi ? " - " + item.spesifikasi : "")); await jeda(300); }
      if (inpVol) { sorotElemen(inpVol); isiInputReact(inpVol, String(item.volume)); await jeda(300); }
      if (inpHarga) { sorotElemen(inpHarga); isiInputReact(inpHarga, String(item.harga)); await jeda(300); }

      const tombolSimpan = cariTombolDenganTeks(["simpan", "save", "submit"]);
      if (tombolSimpan) {
        sorotElemen(tombolSimpan);
        tombolSimpan.click();
      }
      laporan.sukses += 1;
      await jeda(cfg.delayMs);
    } catch (err) {
      laporan.gagal += 1;
      console.error("[DNC-SIPD] Gagal pada baris " + (i + 1) + ":", err.message);
      if (cfg.stopOnError) {
        console.warn("[DNC-SIPD] Eksekusi dijeda otomatis karena opsi Stop on Error aktif.");
        break;
      }
    }
  }

  log("Selesai! Ringkasan:", laporan);
  return laporan;
})();`;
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
    <strong>Script Siap Dieksekusi!</strong><br>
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
