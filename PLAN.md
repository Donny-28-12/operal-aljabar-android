# Rencana Pengembangan Langkah demi Langkah — OPERAL (Operasi Aljabar Kelas VII SMP)

Dokumen ini merangkum arsitektur saat ini serta langkah demi langkah lanjutan untuk penyempurnaan konten, validasi guru, dan pengemasan menjadi aplikasi Android (APK/AAB).

---

## Fase 1 — Fondasi Data & Aset (Sudah Dibuat)
1. **Ekstraksi & Kurasi Aset Visual (`./assets/illustrations/`)**:
   - Menyalin 34 aset ilustrasi langsung dari file PPTX asli (`sun.gif`, `bee.gif`, `butterfly.gif`, `deer.gif`, `frog.gif`, `bluebird.gif`, `squirrel.png`, `monkey.png`, `rabbit.png`, `bear.png`, `farmer-pigeons.png`, `fruit-basket.png`, `apple-box.png`, `apple-basket.png`, `apple-bucket.png`, `banana-apple.png`, `banana-bunch.png`, `banana-hand.png`, `carrots-3.png`, `carrots-box.png`, `corn-sack.png`, `apple-tree.png`, `banana-tree.png`, `swan.png`, dll.) dan 5 ikon operasi hitung vektor (`op-plus.svg`, `op-minus.svg`, `op-times.svg`, `op-divide.svg`, `op-equals.svg`).
2. **Struktur Konten Materi (`./data/lessons.json`)**:
   - Memuat 7 topik utama sesuai Daftar Isi PPT: Pengertian Aljabar, Unsur Aljabar, Bentuk Aljabar, Operasi Penjumlahan, Operasi Pengurangan, Operasi Perkalian, dan Operasi Pembagian.
   - Memuat 3 model interaktif `Tap-to-Inspect` (`2x + 3y + 6`, `1x + 2y + 2 = 50`, dan `2x - 6y + 3z + 7`) dan skenario contoh soal cerita dengan langkah bertahap (`steps`).
3. **Bank Soal Evaluasi (`./data/quiz-1-to-9.json`)**:
   - Memuat seluruh Latihan 1–9 (termasuk persamaan gambar dari slide 19 & slide 25 yang sudah diverifikasi), opsi A–D, kunci jawaban, dan `explanationSteps`.

---

## Fase 2 — Prototipe Antarmuka Interaktif Responsif (Sudah Dibuat & Diuji)
1. **Beranda (`index.html`, `styles.css`, `app.js`)**:
   - Judul `OPERAL (Operasi Aljabar Kelas VII SMP)`, ilustrasi dekoratif dari `./assets/illustrations/`, tombol **Mulai Belajar**, **Latihan Soal (1–9)**, **Daftar Isi & Progres**, dan toggle suara klik (Web Audio API).
2. **Daftar Isi & Pelacakan Progres (`localStorage`)**:
   - Menampilkan seluruh bagian materi dengan status `Belum Dibuka` / `✓ Sudah Dibuka`, persentase progres belajar, serta akses langsung ke nomor Latihan 1–9 beserta status benar/salahnya.
3. **Halaman Materi & Contoh Soal**:
   - **Tap-to-Inspect Unsur Aljabar**: Siswa dapat mengetuk token ekspresi (`2`, `x`, `+`, `3`, `y`, `6`, dst.) atau filter peran (**Suku**, **Koefisien**, **Variabel**, **Konstanta**) untuk melihat definisi & nilai spesifiknya.
   - **Step-by-Step Reveal**: Langkah penyelesaian contoh soal tersembunyi di awal dan dibuka bertahap lewat tombol **Langkah Berikutnya**.
4. **Halaman Latihan Soal (1–9) & Rekap Skor**:
   - Satu soal per layar, cek jawaban instan + suara feedback, tombol **Lihat Pembahasan**, layar **Rekap Skor**, serta tombol **Ulangi Soal yang Salah**.
5. **Tata Letak Responsif Potret & Lanskap**:
   - Mode potret ponsel menggunakan kartu satu kolom yang ergonomis; mode lanskap ponsel & tablet otomatis beralih ke tata letak kartu 2 kolom berdampingan tanpa horizontal overflow.

---

## Fase 3 — Review Kurikulum & Penyelesaian `[perlu cek slide asli]`
1. **Verifikasi Slide 8–9 (Contoh Soal Apel Tupai)**:
   - Konfirmasi dengan guru/pembuat materi apakah dua jenis apel berbeda seharusnya memakai dua variabel berbeda (`2x + y = 72`) atau tetap `2x + x = 72`, serta pastikan perbaikan hasil `72 ÷ 3 = 24` (pada slide 9 tertulis `14`).
2. **Verifikasi Slide 10 (Kotak Definisi Operasi Pengurangan)**:
   - Pastikan kalimat definisi di Slide 10 disesuaikan menjadi *"Suatu bentuk aljabar bisa dikurangkan jika sukunya sejenis..."*.
3. **Verifikasi Slide 17, 20, 23, 24 (Tipografi Soal Latihan)**:
   - Konfirmasi perbaikan ejaan minor pada slide asli (`satu ranjang` → `satu keranjang`, `di Ambi` → `diambil`, label opsi keempat Latihan 7 `A.` → `D.`, dan `2X` → `2x`).

---

## Fase 4 — Penyempurnaan Multimedia & Pengalaman Android
1. **Aset Audio & Efek Suara Lanjutan**:
   - Opsional: integrasikan musik latar lembut dari audio slide asli (`aAGVNJCL6SA.m4a`) dengan kontrol volume terpisah dari efek klik UI.
2. **Offline Service Worker (PWA)**:
   - Tambahkan `sw.js` untuk caching seluruh `./assets/illustrations/*`, `./data/*.json`, `index.html`, `styles.css`, dan `app.js` agar aplikasi berjalan 100% offline.
3. **Aksesibilitas & Uji Perangkat Fisik**:
   - Uji pada layar ponsel Android nyata (360×640, 390×844, dan orientasi lanskap 844×390) serta verifikasi ukuran area sentuh minimal 48dp.

---

## Fase 5 — Pengemasan Menjadi Aplikasi Android (APK / AAB)
1. **Siapkan Toolchain Lokal**:
   - Pasang **Node.js (LTS)**, **Java JDK 17+**, dan **Android Studio / Android SDK**.
2. **Bungkus dengan Capacitor (Rekomendasi Tercepat dari Web App Saat Ini)**:
   - Salin proyek (`index.html`, `styles.css`, `app.js`, `manifest.webmanifest`, `assets/`, `data/`) ke folder `www/` proyek Capacitor:
     - `npm init -y`
     - `npm install @capacitor/core @capacitor/cli @capacitor/android`
     - `npx cap init OPERAL com.smp.operal --web-dir .`
     - `npx cap add android`
     - `npx cap copy android`
   - Pastikan `android:screenOrientation="unspecified"` di `AndroidManifest.xml` agar orientasi potret dan lanskap tetap didukung penuh.
3. **Build & Uji APK**:
   - Buka proyek Android di Android Studio (`npx cap open android`), uji pada Emulator / perangkat Android via USB Debugging, lalu ekspor Debug APK untuk uji coba kelas atau Signed AAB untuk rilis.
