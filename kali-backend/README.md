# Kali Backend (Local Windows JDK 17 + Linux OpenJDK 21 Container + WebSocket PTY + PostgreSQL)

## 1. Local Windows PC Setup (Using `F:\java 17\bin`)

1. Copy/verify `kali-backend/.env` (already gitignored and preconfigured for `HOST=127.0.0.1`, `PORT=8080`, `JAVA_HOME=F:\java 17`):
   ```powershell
   cd "d:\KRISHNA\VS code\PortFollio\kali-backend"
   npm install
   npm start
   ```
2. Verify health & JDK paths:
   ```powershell
   Invoke-RestMethod -Uri "http://127.0.0.1:8080/api/java/health"
   ```
3. In the portfolio (`/kali`):
   - Open **Java Development -> Runner**, **Visual Studio Code -> Settings**, **Kali Settings -> Java & Backend**, or **Terminal -> Live Shell PTY**.
   - Click **Test Connection**, enter your backend username/password (`KALI_AUTH_USER` / `KALI_AUTH_PASSWORD` from `kali-backend/.env`), and click **Sign In & Issue Session Token**.
   - Never expose permanent tokens in `REACT_APP_*` or `VITE_*` frontend variables.

## 2. Production Linux / Docker Deployment (HTTPS + WSS)

For public deployment on Vercel (`https://krishna-patil-rajput.vercel.app`), deploy `kali-backend/` on an isolated Linux VM/host behind an HTTPS/WSS reverse proxy (`https://your-kali-host.example.com`) and configure Vercel env vars:

```env
REACT_APP_KALI_BACKEND_URL=https://your-kali-host.example.com
```

Build and start the isolated container with OpenJDK 21, Kali XFCE, PostgreSQL 16, Python 3, Node.js, Zsh, and Bash:

```bash
cd kali-backend
export KALI_AUTH_PASSWORD="your-strong-password"
export KALI_SESSION_SIGNING_SECRET="$(openssl rand -hex 32)"
export PG_BRIDGE_PASSWORD="your-strong-pg-password"
docker compose up --build -d
```
