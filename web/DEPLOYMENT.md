# Frontend Deployment Workflow

## 📋 GitHub Secrets cần thiết

Bạn cần thêm các secrets sau vào GitHub repository settings của **frontend**:

### Cách thêm secrets:
1. Vào repository frontend trên GitHub
2. Click `Settings` → `Secrets and variables` → `Actions`
3. Click `New repository secret`
4. Thêm từng secret dưới đây:

| Secret Name | Mô tả | Ví dụ giá trị |
|-------------|-------|---------------|
| `DEV_SSH_PRIVATE_KEY` | SSH private key để kết nối server | `-----BEGIN OPENSSH PRIVATE KEY-----...` |
| `DEV_HOST` | IP hoặc domain của server | `192.168.1.100` hoặc `dev.example.com` |
| `DEV_USER` | Username SSH | `ubuntu` hoặc `root` |
| `DEV_FRONTEND_PATH` | Đường dẫn thư mục frontend trên server | `/home/ubuntu/calmi-frontend` |

---

## 🔑 Cách xem SSH Keys đã tạo

### Trên Windows (PowerShell):

```powershell
# Xem danh sách keys
Get-ChildItem ~\.ssh

# Xem private key (để copy vào GitHub Secrets)
Get-Content ~\.ssh\id_rsa
# hoặc
Get-Content ~\.ssh\id_ed25519

# Xem public key (để thêm vào server)
Get-Content ~\.ssh\id_rsa.pub
# hoặc
Get-Content ~\.ssh\id_ed25519.pub
```

### Trên Windows (Command Prompt):

```cmd
# Xem danh sách keys
dir %USERPROFILE%\.ssh

# Xem private key
type %USERPROFILE%\.ssh\id_rsa

# Xem public key
type %USERPROFILE%\.ssh\id_rsa.pub
```

---

## 🚀 Quy trình Deployment

### Workflow tự động thực hiện:

1. **Tạo deployment package**
   - Zip toàn bộ dự án (loại trừ `node_modules`, `dist`, `.git`)

2. **Upload lên server**
   - SCP file zip lên `/tmp/frontend-deploy.zip`

3. **Backup .env**
   - Tìm `.env` từ parent directory hoặc project directory
   - Backup vào `/tmp/backup-frontend.env`

4. **Xóa files cũ (giữ node_modules)**
   - Backup `node_modules` nếu có
   - Xóa toàn bộ thư mục dự án cũ
   - Restore `node_modules` (để tránh install lại từ đầu)

5. **Giải nén dự án mới**
   - Unzip vào thư mục dự án
   - Copy `.env` vào thư mục

6. **Install & Build**
   - `npm install` (chỉ install packages mới/thay đổi)
   - `npm run build` (tạo production bundle trong `dist/`)

7. **Health Check**
   - Kiểm tra frontend có accessible không

---

## ⚙️ Setup Server

### 1. Thêm SSH Public Key vào Server

```bash
# Trên server
mkdir -p ~/.ssh
chmod 700 ~/.ssh

# Thêm public key (copy từ máy local)
echo "YOUR_PUBLIC_KEY_HERE" >> ~/.ssh/authorized_keys
chmod 600 ~/.ssh/authorized_keys
```

### 2. Tạo thư mục frontend

```bash
# Tạo thư mục
mkdir -p ~/calmi-frontend
cd ~/calmi-frontend

# Tạo .env file (nếu chưa có ở parent directory)
nano .env
```

### 3. Cài đặt Node.js (nếu chưa có)

```bash
# Install Node.js 20.x
curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
sudo apt-get install -y nodejs

# Verify
node --version
npm --version
```

### 4. Setup Web Server (Nginx)

```bash
# Install nginx
sudo apt update
sudo apt install -y nginx

# Tạo nginx config cho frontend
sudo nano /etc/nginx/sites-available/calmi-frontend
```

**Nội dung file nginx config:**

```nginx
server {
    listen 80;
    server_name your-domain.com;  # Thay bằng domain của bạn
    
    root /home/ubuntu/calmi-frontend/dist;
    index index.html;
    
    location / {
        try_files $uri $uri/ /index.html;
    }
    
    # Cache static assets
    location ~* \.(js|css|png|jpg|jpeg|gif|ico|svg|woff|woff2|ttf|eot)$ {
        expires 1y;
        add_header Cache-Control "public, immutable";
    }
    
    # Gzip compression
    gzip on;
    gzip_vary on;
    gzip_min_length 1024;
    gzip_types text/plain text/css text/xml text/javascript application/x-javascript application/xml+rss application/javascript application/json;
}
```

**Enable site và restart nginx:**

```bash
# Enable site
sudo ln -s /etc/nginx/sites-available/calmi-frontend /etc/nginx/sites-enabled/

# Test config
sudo nginx -t

# Restart nginx
sudo systemctl restart nginx
```

---

## 🔄 Trigger Deployment

### Tự động:
```bash
# Push code lên main hoặc dev branch
git add .
git commit -m "feat: update frontend"
git push origin main
```

### Thủ công:
1. Vào GitHub repository
2. Click tab `Actions`
3. Chọn workflow `Deploy Frontend to Development`
4. Click `Run workflow`
5. Chọn branch và click `Run workflow`

---

## 📊 Monitoring

Xem workflow runs tại:
- **https://github.com/YOUR_USERNAME/calmi-frontend/actions**

Xem logs trên server:
```bash
# SSH vào server
ssh ubuntu@your-server

# Xem build output
cd ~/calmi-frontend
ls -la dist/

# Xem nginx logs
sudo tail -f /var/log/nginx/access.log
sudo tail -f /var/log/nginx/error.log
```

---

## 🐛 Troubleshooting

### Build failed
```bash
# SSH vào server
cd ~/calmi-frontend

# Xóa node_modules và install lại
rm -rf node_modules package-lock.json
npm install

# Build thủ công
npm run build
```

### Nginx không serve frontend
```bash
# Kiểm tra nginx status
sudo systemctl status nginx

# Restart nginx
sudo systemctl restart nginx

# Kiểm tra config
sudo nginx -t
```

### Permission denied
```bash
# Fix permissions
cd ~/calmi-frontend
chmod -R 755 dist/
```

---

## 📝 So sánh với Backend Workflow

| Feature | Backend | Frontend |
|---------|---------|----------|
| Build method | Docker | npm build |
| Dependencies | Docker image | node_modules |
| Server | Docker container | Nginx static files |
| Port | 8000 | 80/3000 |
| .env handling | ✅ Tự động | ✅ Tự động |
| Health check | API + DB | HTTP endpoint |

---

## ✅ Checklist Setup

- [ ] Thêm SSH public key vào server
- [ ] Tạo 4 GitHub Secrets (DEV_SSH_PRIVATE_KEY, DEV_HOST, DEV_USER, DEV_FRONTEND_PATH)
- [ ] Tạo thư mục frontend trên server
- [ ] Cài đặt Node.js trên server
- [ ] Setup Nginx
- [ ] Test deployment thủ công
- [ ] Push code để trigger workflow
- [ ] Verify frontend accessible

---

## 🎯 Next Steps

1. ✅ Setup GitHub Secrets
2. ✅ Setup server (SSH, Node.js, Nginx)
3. ✅ Test deployment
4. ⬜ Setup custom domain (optional)
5. ⬜ Setup SSL certificate (optional)
6. ⬜ Setup CDN (optional)
