# 批量邮件发送系统

一个轻量级的批量邮件发送系统，支持域名轮换，确保每个域名每日不超过100封邮件限制。

## 功能特点

- 🚀 **轻量级设计**: 专为低配置服务器优化（1核128M内存）
- 📧 **批量发送**: 支持一次性发送给多个收件人
- 🔄 **域名轮换**: 自动轮换域名，避免超出发送限制
- 📊 **实时监控**: 实时查看发送状态和域名使用情况
- 🎯 **简约界面**: 直观的Web界面，易于配置和使用
- ⚡ **队列处理**: 智能队列系统，确保稳定发送

## 系统要求

- Node.js 16+
- 1核CPU，128MB内存（最低配置）
- 2GB硬盘空间
- 支持端口转发的NAT服务器

## 快速开始

### 1. 安装依赖

```bash
npm install
```

### 2. 配置环境

复制配置文件并编辑：
```bash
cp .env.example .env
```

编辑 `.env` 文件，填入你的配置：
```env
PORT=3000
TEMP_MAIL_API_KEY=your_api_key_here
DEFAULT_DOMAINS=domain1.com,domain2.com,domain3.com
DAILY_LIMIT=100
```

### 3. 启动服务

```bash
# 生产环境
npm start

# 开发环境
npm run dev
```

### 4. 访问系统

打开浏览器访问：`http://localhost:3000`

## 使用说明

### 配置系统

1. 点击"系统配置"标签页
2. 输入Temp-Mail API密钥
3. 添加域名列表（每行一个域名）
4. 设置每域名每日发送限制
5. 点击"保存配置"

### 发送邮件

1. 点击"发送邮件"标签页
2. 输入邮件主题
3. 添加收件人列表（每行一个邮箱）
4. 编写邮件内容（支持HTML格式）
5. 选择"发送测试邮件"或"批量发送"

### 监控状态

1. 点击"发送状态"标签页
2. 查看发送队列和统计信息
3. 监控域名使用情况
4. 管理发送队列

## API接口

### 配置管理
- `GET /api/config` - 获取配置
- `POST /api/config` - 更新配置

### 域名状态
- `GET /api/domains/status` - 获取域名状态

### 邮件发送
- `POST /api/send` - 发送单封邮件
- `POST /api/send/bulk` - 批量发送邮件

### 队列管理
- `GET /api/queue` - 获取队列状态
- `DELETE /api/queue` - 清空队列

## NAT服务器部署

### 1. 上传文件

将项目文件上传到服务器：
```bash
scp -r . user@your-server:/path/to/app
```

### 2. 安装依赖

```bash
ssh user@your-server
cd /path/to/app
npm install --production
```

### 3. 配置环境

```bash
cp .env.example .env
nano .env
```

### 4. 使用PM2管理进程

```bash
# 安装PM2
npm install -g pm2

# 启动应用
pm2 start server.js --name "bulk-email-sender"

# 设置开机自启
pm2 startup
pm2 save
```

### 5. 配置端口转发

在NAT服务器控制面板中：
1. 添加端口转发规则
2. 外部端口：选择一个可用端口（如8080）
3. 内部端口：3000
4. 协议：TCP

### 6. 配置反向代理（可选）

如果需要使用域名访问，可以配置Nginx：

```nginx
server {
    listen 80;
    server_name your-domain.com;
    
    location / {
        proxy_pass http://localhost:3000;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
    }
}
```

## 注意事项

1. **API密钥安全**: 请妥善保管Temp-Mail API密钥
2. **发送限制**: 建议每域名每日发送量设置为90封以下，留有余量
3. **内存使用**: 系统已优化内存使用，适合低配置服务器
4. **数据备份**: 定期备份`data`目录中的配置和队列数据
5. **监控日志**: 使用`pm2 logs`查看应用日志

## 故障排除

### 常见问题

1. **API密钥错误**: 检查Temp-Mail API密钥是否正确
2. **域名无法使用**: 确认域名已在Temp-Mail中配置
3. **发送失败**: 检查网络连接和API配额
4. **内存不足**: 清理队列或重启服务

### 日志查看

```bash
# PM2日志
pm2 logs bulk-email-sender

# 系统日志
tail -f /var/log/syslog
```

## 许可证

MIT License

## 支持

如有问题，请检查：
1. 配置文件是否正确
2. API密钥是否有效
3. 域名是否可用
4. 网络连接是否正常
