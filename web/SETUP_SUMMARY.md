# Setup Summary - Backend & Frontend Deployment

## ✅ Đã hoàn thành

### Backend
- [x] Dockerfile với storage permissions
- [x] docker-compose.yml (port 8000)
- [x] GitHub Actions workflow (tìm `.env_be`)
- [x] Health check (Backend + Azure Database)
- [x] Loại bỏ nginx, code quality checks, tests

### Frontend  
- [x] Dockerfile (build production với `npm run build`)
- [x] docker-compose.yml (port 3000)
- [x] GitHub Actions workflow (tìm `.env_fe`)
- [x] Health check (Frontend container)
- [x] .dockerignore

---

## 🔧 Cấu hình Ports

| Service | Port | URL |
|---------|------|-----|
| **Backend** | 8000 | `http://SERVER_IP:8000` |
| **Frontend** | 3000 | `http://SERVER_IP:3000` |
| **Frontend → Backend** | - | `http://SERVER_IP:8000/api/...` |

**Giải thích:**
- Frontend chạy trên port 3000
- Backend chạy trên port 8000  
- Frontend gọi API backend qua `VITE_API_BASE_URL=http://SERVER_IP:8000`

---

## 📁 File .env trên Server

### Cấu trúc:
```
/home/ubuntu/
├── .env_be              ← Backend environment
├── .env_fe              ← Frontend environment
├── calmi-backend/
└── calmi-frontend/
```

### .env_be (Backend)
```bash
DATABASE_URL=postgresql+asyncpg://postgre:PASSWORD@calmi.postgres.database.azure.com:5432/calmi?sslmode=require
SECRET_KEY=your-secret-key
CORS_ORIGINS=["http://YOUR_SERVER_IP:3000"]
OPENAI_API_KEY=your-key
# ... các biến khác
```

### .env_fe (Frontend)
```bash
# Backend API URL (port 8000)
VITE_API_BASE_URL=http://YOUR_SERVER_IP:8000
```

---

## 🔑 GitHub Secrets cần thiết

### Backend Repository
```
DEV_SSH_PRIVATE_KEY  → SSH private key
DEV_HOST             → Server IP/domain
DEV_USER             → SSH username (ubuntu)
DEV_PATH             → /home/ubuntu/calmi-backend
```

### Frontend Repository
```
DEV_SSH_PRIVATE_KEY    → SSH private key (giống backend)
DEV_HOST               → Server IP/domain (giống backend)
DEV_USER               → SSH username (giống backend)
DEV_FRONTEND_PATH      → /home/ubuntu/calmi-frontend
```

---

## 🚀 Deployment Workflow

### Backend
1. Push code → GitHub Actions trigger
2. Zip project (loại trừ .git, storage)
3. Upload to server `/tmp/backend-deploy.zip`
4. Copy `/home/ubuntu/.env_be` → `calmi-backend/.env`
5. Xóa thư mục cũ
6. Giải nén project mới
7. Tạo storage directories với permissions
8. `docker compose up -d --build`
9. Health check: Backend API + Database

### Frontend
1. Push code → GitHub Actions trigger
2. Zip project (loại trừ .git, node_modules, dist)
3. Upload to server `/tmp/frontend-deploy.zip`
4. Copy `/home/ubuntu/.env_fe` → `calmi-frontend/.env`
5. Xóa thư mục cũ
6. Giải nén project mới
7. `docker compose up -d --build` (chạy `npm run build` trong Dockerfile)
8. Health check: Frontend container

---

## 📋 Setup Steps

### 1. Xem SSH Keys (Windows)
```powershell
# PowerShell
Get-Content ~\.ssh\id_rsa        # Private key
Get-Content ~\.ssh\id_rsa.pub    # Public key

# Command Prompt
type %USERPROFILE%\.ssh\id_rsa
type %USERPROFILE%\.ssh\id_rsa.pub
```

### 2. Thêm Public Key vào Server
```bash
# SSH vào server
ssh ubuntu@YOUR_SERVER_IP

# Thêm public key
mkdir -p ~/.ssh
chmod 700 ~/.ssh
echo "YOUR_PUBLIC_KEY" >> ~/.ssh/authorized_keys
chmod 600 ~/.ssh/authorized_keys
```

### 3. Tạo .env files trên Server
```bash
# Tạo .env_be
nano ~/.env_be
# Paste nội dung backend env

# Tạo .env_fe
nano ~/.env_fe
# Paste: VITE_API_BASE_URL=http://YOUR_SERVER_IP:8000
```

### 4. Tạo thư mục projects
```bash
mkdir -p ~/calmi-backend
mkdir -p ~/calmi-frontend
```

### 5. Cài đặt Docker (nếu chưa có)
```bash
curl -fsSL https://get.docker.com -o get-docker.sh
sudo sh get-docker.sh
sudo usermod -aG docker $USER
```

### 6. Thêm GitHub Secrets
- Vào Settings → Secrets and variables → Actions
- Thêm 4 secrets cho mỗi repository

### 7. Push code để trigger deployment
```bash
git add .
git commit -m "feat: setup docker deployment"
git push origin main
```

---

## 🔍 Monitoring & Troubleshooting

### Xem logs trên server
```bash
# Backend
cd ~/calmi-backend
docker compose logs -f

# Frontend
cd ~/calmi-frontend
docker compose logs -f
```

### Kiểm tra containers
```bash
docker compose ps
docker compose ps --format json
```

### Test endpoints
```bash
# Backend
curl http://localhost:8000/health

# Frontend
curl http://localhost:3000
```

### Rebuild nếu cần
```bash
# Backend
cd ~/calmi-backend
docker compose down
docker compose up -d --build

# Frontend
cd ~/calmi-frontend
docker compose down
docker compose up -d --build
```

---

## ⚠️ Common Issues

### Backend container unhealthy
- Check storage permissions: `chmod -R 777 ~/calmi-backend/storage`
- Check database connection in `.env_be`
- View logs: `docker compose logs backend`

### Frontend not accessible
- Check if container is running: `docker compose ps`
- Check build logs: `docker compose logs frontend`
- Verify `.env_fe` has correct `VITE_API_BASE_URL`

### Deployment failed
- Check GitHub Actions logs
- Verify all 4 secrets are added correctly
- Ensure SSH key is in `~/.ssh/authorized_keys` on server

---

## 🎯 Next Steps

1. ✅ Setup SSH keys
2. ✅ Add GitHub Secrets (8 total: 4 for backend, 4 for frontend)
3. ✅ Create `.env_be` and `.env_fe` on server
4. ✅ Push code to trigger deployment
5. ⬜ Setup domain (optional)
6. ⬜ Setup SSL/HTTPS (optional)
7. ⬜ Setup monitoring (optional)

---

## 📚 Documentation Files

- `GITHUB_SECRETS.md` - Chi tiết về secrets
- `DEPLOYMENT.md` - Hướng dẫn deployment (frontend)
- `DEPLOYMENT_WORKFLOW.md` - Chi tiết workflow (backend)

---

## ✨ Key Improvements

1. **Simplified deployment**: Zip → Upload → Extract → Build → Run
2. **No code quality checks**: Faster deployment
3. **No tests**: Deploy immediately
4. **Separate .env files**: `.env_be` và `.env_fe` ở parent directory
5. **Docker for both**: Backend và Frontend đều chạy trong Docker
6. **Clear ports**: Backend:8000, Frontend:3000
7. **Auto health checks**: Verify deployment success
