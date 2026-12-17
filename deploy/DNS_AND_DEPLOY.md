# Panduan Konfigurasi Domain, DNS, & Deploy Docker

Dokumen ini menjelaskan cara menyiapkan domain DNS, SSL (HTTPS), dan menjalankan seluruh stack aplikasi menggunakan Docker Compose.

---

## 1. Konfigurasi DNS Domain

Masuk ke dashboard penyedia DNS Anda (Cloudflare, Niagahoster, Namecheap, Route53, dll.) dan tambahkan record berikut:

### Opsi A: Menggunakan Subdomain (contoh: `wow-app.domainanda.com`)
| Type | Name / Host | Value / Target | TTL | Proxy Status (jika Cloudflare) |
| :--- | :--- | :--- | :--- | :--- |
| `A` | `wow-app` | `<IP_PUBLIC_VPS_ANDA>` | `Auto` / `300` | DNS Only (abu-abu) saat awal issue SSL, lalu boleh Proxied |

### Opsi B: Menggunakan Root Domain (contoh: `domainanda.com` & `www`)
| Type | Name / Host | Value / Target | TTL |
| :--- | :--- | :--- | :--- |
| `A` | `@` | `<IP_PUBLIC_VPS_ANDA>` | `Auto` / `300` |
| `CNAME` | `www` | `domainanda.com` | `Auto` / `300` |

### Verifikasi Propagasi DNS
Jalankan di terminal lokal/VPS:
```bash
nslookup billioncoffee.example.com
# atau
dig +short billioncoffee.example.com A
```
Pastikan hasilnya sudah mengarah ke `<IP_PUBLIC_VPS_ANDA>`.

---

## 2. Setup Database MySQL di Aiven

1. Buat service **MySQL 8** di [Aiven Console](https://console.aiven.io/).
2. Buka halaman **Overview -> Connection information**, catat:
   - `Host` (misal `mysql-xxxx.aivencloud.com`)
   - `Port` (misal `25060`)
   - `User` (`avnadmin`)
   - `Password`
   - `Database name` (`defaultdb` atau buat database `wow_db`)
3. Download **CA Certificate (`ca.pem`)** dari Aiven Console, lalu simpan di `Backend/certs/ca.pem`.

---

## 3. Persiapan Environment (`.env`)

1. Salin `.env.example` menjadi `.env` di root project (jika belum ada):
   ```bash
   cp .env.example .env
   ```
2. Edit `.env` dan isi kredensial Aiven + konfigurasi aplikasi:
   - `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`, `DB_PASSWORD` -> sesuai data Aiven Console
   - `DB_SSL=true`
   - `DB_SSL_REJECT_UNAUTHORIZED=true`
   - `DB_SSL_CA=/app/certs/ca.pem`
   - `APP_DOMAIN` -> domain Anda (misal `billioncoffee.example.com`)
   - `APP_PORT=8080` (jika memakai Nginx/Caddy di host sebagai reverse proxy SSL) atau `80` (jika langsung tanpa reverse proxy host)
   - `CORS_ORIGIN=https://billioncoffee.example.com`
   - `JWT_SECRET` -> string acak minimal 32 karakter (`openssl rand -hex 32`)
   - `REACT_APP_API_URL=/api`
   - `REACT_APP_API_IMAGE_URL=/uploads`
   - `REACT_APP_PUBLIC_URL=https://billioncoffee.example.com`
   - `SUMOPOD_API_KEY`, `SUMOPOD_WEBHOOK_TOKEN`, `SUMOPOD_SIGNING_SECRET`
   - `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`

---

## 4. Build & Jalankan Docker Compose

Di root folder project:
```bash
docker compose up -d --build
```

Untuk inisialisasi tabel (`wow_db.sql`) dan akun Super Admin awal ke Aiven MySQL (cukup jalankan sekali saat deploy pertama):
```bash
docker compose exec backend node setup_db.js
```

Cek status container & healthcheck:
```bash
docker compose ps
docker compose logs -f backend
```

---

## 4. Aktifkan HTTPS (SSL) di VPS

### Cara 1: Nginx + Certbot
1. Install Nginx & Certbot di VPS:
   ```bash
   sudo apt update && sudo apt install -y nginx certbot python3-certbot-nginx
   ```
2. Salin konfigurasi dari `deploy/nginx/wow-app.conf`:
   ```bash
   sudo cp deploy/nginx/wow-app.conf /etc/nginx/sites-available/wow-app.conf
   # Edit server_name jika domain berbeda, pastikan proxy_pass sesuai APP_PORT (default 8080)
   sudo ln -s /etc/nginx/sites-available/wow-app.conf /etc/nginx/sites-enabled/
   sudo nginx -t && sudo systemctl reload nginx
   ```
3. Terbitkan sertifikat SSL Let's Encrypt:
   ```bash
   sudo certbot --nginx -d billioncoffee.example.com
   ```

### Cara 2: Caddy (Auto-HTTPS tanpa Certbot)
```bash
sudo caddy run --config deploy/Caddyfile
```

---

## 5. Webhook Payment Gateway (SumoPod)
Setelah domain HTTPS aktif, arahkan Webhook URL di dashboard SumoPod ke:
```
https://<APP_DOMAIN>/api/sumopod/webhook
```
