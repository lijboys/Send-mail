const express = require('express');
const cors = require('cors');
const axios = require('axios');
const fs = require('fs').promises;
const path = require('path');
const cron = require('node-cron');

const app = express();
const PORT = process.env.PORT || 3000;

// 中间件
app.use(cors());
app.use(express.json());
app.use(express.static('public'));

// 数据文件路径
const DATA_DIR = './data';
const CONFIG_FILE = path.join(DATA_DIR, 'config.json');
const DOMAINS_FILE = path.join(DATA_DIR, 'domains.json');
const QUEUE_FILE = path.join(DATA_DIR, 'queue.json');

// 确保数据目录存在
async function ensureDataDir() {
    try {
        await fs.access(DATA_DIR);
    } catch {
        await fs.mkdir(DATA_DIR, { recursive: true });
    }
}

// 读取配置文件
async function readConfig() {
    try {
        const data = await fs.readFile(CONFIG_FILE, 'utf8');
        return JSON.parse(data);
    } catch {
        const defaultConfig = {
            tempMailApiKey: '',
            domains: [],
            dailyLimit: 100
        };
        await fs.writeFile(CONFIG_FILE, JSON.stringify(defaultConfig, null, 2));
        return defaultConfig;
    }
}

// 读取域名状态
async function readDomains() {
    try {
        const data = await fs.readFile(DOMAINS_FILE, 'utf8');
        return JSON.parse(data);
    } catch {
        return {};
    }
}

// 保存域名状态
async function saveDomains(domains) {
    await fs.writeFile(DOMAINS_FILE, JSON.stringify(domains, null, 2));
}

// 读取邮件队列
async function readQueue() {
    try {
        const data = await fs.readFile(QUEUE_FILE, 'utf8');
        return JSON.parse(data);
    } catch {
        return { emails: [], processing: false };
    }
}

// 保存邮件队列
async function saveQueue(queue) {
    await fs.writeFile(QUEUE_FILE, JSON.stringify(queue, null, 2));
}

// 获取可用域名
async function getAvailableDomain() {
    const config = await readConfig();
    const domains = await readDomains();
    const today = new Date().toISOString().split('T')[0];

    for (const domain of config.domains) {
        if (!domains[domain]) {
            domains[domain] = { date: today, count: 0 };
        }
        
        // 如果是新的一天，重置计数
        if (domains[domain].date !== today) {
            domains[domain] = { date: today, count: 0 };
        }
        
        // 如果未达到限制，返回该域名
        if (domains[domain].count < config.dailyLimit) {
            return { domain, domains };
        }
    }
    
    return null;
}

// 发送邮件
async function sendEmail(emailData) {
    const config = await readConfig();
    const domainInfo = await getAvailableDomain();
    
    if (!domainInfo) {
        throw new Error('所有域名今日发送量已达上限');
    }
    
    const { domain, domains } = domainInfo;
    
    try {
        // 调用temp-mail API发送邮件
        const response = await axios.post('https://temp-mail-docs.awsl.uk/api/send', {
            from: `sender@${domain}`,
            to: emailData.to,
            subject: emailData.subject,
            html: emailData.html,
            text: emailData.text
        }, {
            headers: {
                'Authorization': `Bearer ${config.tempMailApiKey}`,
                'Content-Type': 'application/json'
            }
        });
        
        // 更新域名计数
        domains[domain].count++;
        await saveDomains(domains);
        
        return { success: true, domain, response: response.data };
    } catch (error) {
        throw new Error(`发送失败: ${error.message}`);
    }
}

// API路由

// 获取配置
app.get('/api/config', async (req, res) => {
    try {
        const config = await readConfig();
        // 不返回API密钥
        res.json({
            domains: config.domains,
            dailyLimit: config.dailyLimit,
            hasApiKey: !!config.tempMailApiKey
        });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// 更新配置
app.post('/api/config', async (req, res) => {
    try {
        const config = await readConfig();
        const { tempMailApiKey, domains, dailyLimit } = req.body;
        
        if (tempMailApiKey) config.tempMailApiKey = tempMailApiKey;
        if (domains) config.domains = domains;
        if (dailyLimit) config.dailyLimit = dailyLimit;
        
        await fs.writeFile(CONFIG_FILE, JSON.stringify(config, null, 2));
        res.json({ success: true });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// 获取域名状态
app.get('/api/domains/status', async (req, res) => {
    try {
        const config = await readConfig();
        const domains = await readDomains();
        const today = new Date().toISOString().split('T')[0];
        
        const status = config.domains.map(domain => {
            const domainData = domains[domain];
            if (!domainData || domainData.date !== today) {
                return { domain, count: 0, limit: config.dailyLimit, available: true };
            }
            return {
                domain,
                count: domainData.count,
                limit: config.dailyLimit,
                available: domainData.count < config.dailyLimit
            };
        });
        
        res.json(status);
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// 发送单封邮件
app.post('/api/send', async (req, res) => {
    try {
        const result = await sendEmail(req.body);
        res.json(result);
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// 批量发送邮件
app.post('/api/send/bulk', async (req, res) => {
    try {
        const { recipients, subject, html, text } = req.body;
        const queue = await readQueue();
        
        // 添加到队列
        const emails = recipients.map(to => ({
            id: Date.now() + Math.random(),
            to,
            subject,
            html,
            text,
            status: 'pending',
            createdAt: new Date().toISOString()
        }));
        
        queue.emails.push(...emails);
        await saveQueue(queue);
        
        res.json({ success: true, queued: emails.length });
        
        // 开始处理队列
        processQueue();
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// 获取队列状态
app.get('/api/queue', async (req, res) => {
    try {
        const queue = await readQueue();
        res.json(queue);
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// 处理邮件队列
async function processQueue() {
    const queue = await readQueue();
    
    if (queue.processing) return;
    
    queue.processing = true;
    await saveQueue(queue);
    
    for (let i = 0; i < queue.emails.length; i++) {
        const email = queue.emails[i];
        
        if (email.status !== 'pending') continue;
        
        try {
            email.status = 'sending';
            await saveQueue(queue);
            
            await sendEmail(email);
            
            email.status = 'sent';
            email.sentAt = new Date().toISOString();
        } catch (error) {
            email.status = 'failed';
            email.error = error.message;
        }
        
        await saveQueue(queue);
        
        // 延迟1秒避免过快发送
        await new Promise(resolve => setTimeout(resolve, 1000));
    }
    
    queue.processing = false;
    await saveQueue(queue);
}

// 清空队列
app.delete('/api/queue', async (req, res) => {
    try {
        await saveQueue({ emails: [], processing: false });
        res.json({ success: true });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// 每日重置域名计数（午夜执行）
cron.schedule('0 0 * * *', async () => {
    console.log('重置域名计数...');
    await saveDomains({});
});

// 启动服务器
async function startServer() {
    await ensureDataDir();
    app.listen(PORT, () => {
        console.log(`批量邮件发送服务器运行在端口 ${PORT}`);
    });
}

startServer();
