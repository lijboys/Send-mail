// 全局变量
let currentConfig = {};

// 页面加载完成后初始化
document.addEventListener('DOMContentLoaded', function() {
    loadConfig();
    refreshDomainStatus();
    refreshQueue();
    
    // 每30秒自动刷新状态
    setInterval(() => {
        if (document.getElementById('status-tab').classList.contains('active')) {
            refreshQueue();
        }
        if (document.getElementById('config-tab').classList.contains('active')) {
            refreshDomainStatus();
        }
    }, 30000);
});

// 标签页切换
function showTab(tabName) {
    // 隐藏所有标签页
    document.querySelectorAll('.tab-content').forEach(tab => {
        tab.classList.remove('active');
    });
    document.querySelectorAll('.tab-btn').forEach(btn => {
        btn.classList.remove('active');
    });
    
    // 显示选中的标签页
    document.getElementById(tabName + '-tab').classList.add('active');
    event.target.classList.add('active');
    
    // 刷新相应数据
    if (tabName === 'config') {
        refreshDomainStatus();
    } else if (tabName === 'status') {
        refreshQueue();
    }
}

// 显示消息
function showMessage(message, type = 'info') {
    const messageEl = document.getElementById('message');
    messageEl.textContent = message;
    messageEl.className = `message ${type}`;
    messageEl.classList.add('show');
    
    setTimeout(() => {
        messageEl.classList.remove('show');
    }, 3000);
}

// API请求封装
async function apiRequest(url, options = {}) {
    try {
        const response = await fetch(url, {
            headers: {
                'Content-Type': 'application/json',
                ...options.headers
            },
            ...options
        });
        
        const data = await response.json();
        
        if (!response.ok) {
            throw new Error(data.error || '请求失败');
        }
        
        return data;
    } catch (error) {
        console.error('API请求错误:', error);
        throw error;
    }
}

// 加载配置
async function loadConfig() {
    try {
        const config = await apiRequest('/api/config');
        currentConfig = config;
        
        // 更新表单
        document.getElementById('domains').value = config.domains.join('\n');
        document.getElementById('daily-limit').value = config.dailyLimit;
        
        // 显示API密钥状态
        const apiKeyInput = document.getElementById('api-key');
        if (config.hasApiKey) {
            apiKeyInput.placeholder = '已配置API密钥';
        } else {
            apiKeyInput.placeholder = '请输入API密钥';
        }
        
    } catch (error) {
        showMessage('加载配置失败: ' + error.message, 'error');
    }
}

// 保存配置
async function saveConfig() {
    try {
        const apiKey = document.getElementById('api-key').value;
        const domainsText = document.getElementById('domains').value;
        const dailyLimit = parseInt(document.getElementById('daily-limit').value);
        
        const domains = domainsText.split('\n')
            .map(d => d.trim())
            .filter(d => d.length > 0);
        
        if (domains.length === 0) {
            showMessage('请至少添加一个域名', 'error');
            return;
        }
        
        const configData = {
            domains,
            dailyLimit
        };
        
        if (apiKey) {
            configData.tempMailApiKey = apiKey;
        }
        
        await apiRequest('/api/config', {
            method: 'POST',
            body: JSON.stringify(configData)
        });
        
        showMessage('配置保存成功', 'success');
        loadConfig();
        refreshDomainStatus();
        
    } catch (error) {
        showMessage('保存配置失败: ' + error.message, 'error');
    }
}

// 刷新域名状态
async function refreshDomainStatus() {
    try {
        const status = await apiRequest('/api/domains/status');
        const container = document.getElementById('domain-status');
        
        if (status.length === 0) {
            container.innerHTML = '<p>请先配置域名列表</p>';
            return;
        }
        
        const html = status.map(domain => `
            <div class="domain-item ${domain.available ? '' : 'unavailable'}">
                <div class="domain-info">
                    <div class="domain-name">${domain.domain}</div>
                    <div class="domain-count">今日已发送: ${domain.count}/${domain.limit}</div>
                </div>
                <div class="domain-status ${domain.available ? 'available' : 'full'}">
                    ${domain.available ? '可用' : '已满'}
                </div>
            </div>
        `).join('');
        
        container.innerHTML = html;
        
    } catch (error) {
        document.getElementById('domain-status').innerHTML = 
            `<p style="color: red;">加载失败: ${error.message}</p>`;
    }
}

// 发送测试邮件
async function sendSingleEmail() {
    try {
        const recipients = getRecipients();
        if (recipients.length === 0) {
            showMessage('请输入收件人邮箱', 'error');
            return;
        }
        
        const emailData = getEmailData();
        emailData.to = recipients[0]; // 只发送给第一个收件人
        
        showMessage('正在发送测试邮件...', 'info');
        
        const result = await apiRequest('/api/send', {
            method: 'POST',
            body: JSON.stringify(emailData)
        });
        
        showMessage(`测试邮件发送成功！使用域名: ${result.domain}`, 'success');
        refreshDomainStatus();
        
    } catch (error) {
        showMessage('发送失败: ' + error.message, 'error');
    }
}

// 批量发送邮件
async function sendBulkEmail() {
    try {
        const recipients = getRecipients();
        if (recipients.length === 0) {
            showMessage('请输入收件人邮箱', 'error');
            return;
        }
        
        const emailData = getEmailData();
        
        if (!confirm(`确定要发送邮件给 ${recipients.length} 个收件人吗？`)) {
            return;
        }
        
        showMessage('正在添加到发送队列...', 'info');
        
        const result = await apiRequest('/api/send/bulk', {
            method: 'POST',
            body: JSON.stringify({
                recipients,
                subject: emailData.subject,
                html: emailData.html,
                text: emailData.text
            })
        });
        
        showMessage(`已添加 ${result.queued} 封邮件到发送队列`, 'success');
        
        // 切换到状态页面
        showTab('status');
        refreshQueue();
        
    } catch (error) {
        showMessage('添加到队列失败: ' + error.message, 'error');
    }
}

// 获取收件人列表
function getRecipients() {
    const recipientsText = document.getElementById('recipients').value;
    return recipientsText.split('\n')
        .map(email => email.trim())
        .filter(email => email.length > 0 && email.includes('@'));
}

// 获取邮件数据
function getEmailData() {
    const subject = document.getElementById('subject').value;
    const content = document.getElementById('email-content').value;
    
    return {
        subject,
        html: content,
        text: content.replace(/<[^>]*>/g, '') // 简单的HTML转文本
    };
}

// 刷新队列状态
async function refreshQueue() {
    try {
        const queue = await apiRequest('/api/queue');
        const container = document.getElementById('queue-status');
        
        if (queue.emails.length === 0) {
            container.innerHTML = '<p>队列为空</p>';
            return;
        }
        
        const stats = {
            pending: queue.emails.filter(e => e.status === 'pending').length,
            sending: queue.emails.filter(e => e.status === 'sending').length,
            sent: queue.emails.filter(e => e.status === 'sent').length,
            failed: queue.emails.filter(e => e.status === 'failed').length
        };
        
        let html = `
            <div style="margin-bottom: 20px; padding: 15px; background: #f8f9fa; border-radius: 6px;">
                <strong>队列统计:</strong> 
                待发送: ${stats.pending} | 
                发送中: ${stats.sending} | 
                已发送: ${stats.sent} | 
                失败: ${stats.failed}
                ${queue.processing ? ' | <span style="color: #17a2b8;">正在处理...</span>' : ''}
            </div>
        `;
        
        // 显示最近的20封邮件
        const recentEmails = queue.emails.slice(-20).reverse();
        html += recentEmails.map(email => `
            <div class="queue-item ${email.status}">
                <div>
                    <div class="queue-email">${email.to}</div>
                    <div style="font-size: 12px; color: #6c757d; margin-top: 2px;">
                        ${email.subject} - ${new Date(email.createdAt).toLocaleString()}
                        ${email.error ? `<br><span style="color: #dc3545;">${email.error}</span>` : ''}
                    </div>
                </div>
                <div class="queue-status-badge ${email.status}">
                    ${getStatusText(email.status)}
                </div>
            </div>
        `).join('');
        
        container.innerHTML = html;
        
    } catch (error) {
        document.getElementById('queue-status').innerHTML = 
            `<p style="color: red;">加载失败: ${error.message}</p>`;
    }
}

// 获取状态文本
function getStatusText(status) {
    const statusMap = {
        pending: '待发送',
        sending: '发送中',
        sent: '已发送',
        failed: '失败'
    };
    return statusMap[status] || status;
}

// 清空队列
async function clearQueue() {
    if (!confirm('确定要清空发送队列吗？这将删除所有未发送的邮件。')) {
        return;
    }
    
    try {
        await apiRequest('/api/queue', {
            method: 'DELETE'
        });
        
        showMessage('队列已清空', 'success');
        refreshQueue();
        
    } catch (error) {
        showMessage('清空队列失败: ' + error.message, 'error');
    }
}
