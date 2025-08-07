// PM2 配置文件
module.exports = {
  apps: [{
    name: 'bulk-email-sender',
    script: 'server.js',
    instances: 1,
    autorestart: true,
    watch: false,
    max_memory_restart: '100M',
    env: {
      NODE_ENV: 'production',
      PORT: 3000
    },
    error_file: './logs/err.log',
    out_file: './logs/out.log',
    log_file: './logs/combined.log',
    time: true,
    // 低内存配置优化
    node_args: '--max-old-space-size=96',
    // 自动重启配置
    min_uptime: '10s',
    max_restarts: 10,
    // 监控配置
    monitoring: false
  }]
};
