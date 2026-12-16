# Panduan Build Android APK Debug — OPERAL

Aplikasi **OPERAL (Operasi Aljabar Kelas VII SMP)** dibungkus sebagai proyek **Android WebView native (Gradle)** di folder `android/` agar seluruh aset dan data berjalan **100% offline** dari dalam APK.

## Arsitektur Offline
- **Lokasi bundel web offline**: `android/app/src/main/assets/www/`
  - Memuat `index.html`, `styles.css`, `app.js`, `manifest.webmanifest`, seluruh `./assets/illustrations/*`, serta `./data/lessons.json`, `./data/quiz-1-to-9.json`, dan `./data/fallback-data.js`.
- **Pemuatan lokal aman**: `MainActivity.java` memakai `WebViewAssetLoader` (`https://appassets.androidplatform.net/assets/www/index.html`) sehingga `fetch('./data/lessons.json')` dan `fetch('./data/quiz-1-to-9.json')` bekerja langsung dari aset APK tanpa error CORS dan **tanpa izin `INTERNET`** di `AndroidManifest.xml`.
- **Orientasi & progres**: `MainActivity` dikonfigurasi dengan `android:configChanges="orientation|screenSize|screenLayout|smallestScreenSize|keyboardHidden"` dan `domStorageEnabled=true`, sehingga rotasi potret ↔ lanskap tidak mereset layar dan progres tersimpan di `localStorage`.

## Cara Memperbarui Bundel Aset Offline
Setiap kali mengubah file web (`index.html`, `styles.css`, `app.js`, `./assets/`, atau `./data/`), jalankan:
```powershell
.\sync-android-assets.ps1
```

## Cara Build APK Debug (`app-debug.apk`)

> Catatan lingkungan saat ini: Pada perangkat ini belum terpasang JDK 17, Android SDK, maupun Gradle/Android Studio, sehingga kompilasi `.apk` dijalankan setelah toolchain terpasang atau lewat GitHub Actions.

### Opsi 1 — Android Studio (Paling Mudah)
1. Pasang **Android Studio** (otomatis menyertakan JDK 17, Android SDK, dan Gradle).
2. Pilih **Open** dan arahkan ke folder `android/`.
3. Tunggu Gradle Sync selesai.
4. Pilih menu **Build → Build Bundle(s) / APK(s) → Build APK(s)**.
5. File hasil build berada di:
   `android/app/build/outputs/apk/debug/app-debug.apk`

### Opsi 2 — Command Line (PowerShell)
1. Pastikan **JDK 17+** dan **Android SDK (API 34)** sudah terpasang serta folder `android/local.properties` menunjuk ke `sdk.dir` (lihat `android/local.properties.example`).
2. Pastikan perintah `gradle` tersedia (atau buat wrapper dengan `gradle wrapper` di dalam `android/`).
3. Jalankan:
   ```powershell
   .\build-debug-apk.ps1
   ```
4. Output debug APK: `android/app/build/outputs/apk/debug/app-debug.apk` (`applicationId`: `com.smp.operal.debug`).

### Opsi 3 — Otomatis di Cloud (GitHub Actions)
Workflow [.github/workflows/android-debug-apk.yml](.github/workflows/android-debug-apk.yml) sudah disiapkan. Saat proyek di-push ke GitHub, workflow akan otomatis menyinkronkan aset, menjalankan `gradle assembleDebug`, dan menyediakan `operal-debug-apk` untuk diunduh.
