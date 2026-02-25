class ChatManager {
    constructor() {
        this.roomId = JSON.parse(document.getElementById('room-id').textContent);
        this.currentUsername = JSON.parse(document.getElementById('current-username').textContent);
        this.currentUserId = JSON.parse(document.getElementById('current-user-id').textContent);
        this.messagesContainer = document.getElementById('messages-container');
        this.messageInput = document.getElementById('message-input');
        this.sendButton = document.getElementById('send-button');
        this.chatSocket = null;
        this.reconnectAttempts = 0;
        this.maxReconnectAttempts = 5;
        
        this.init();
    }
    
    init() {
        this.connect();
        this.setupEventListeners();
        this.scrollToBottom();
    }
    
    connect() {
        const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
        const wsUrl = `${protocol}//${window.location.host}/ws/chat/${this.roomId}/`;
        
        this.chatSocket = new WebSocket(wsUrl);
        
        this.chatSocket.onopen = () => {
            console.log('WebSocket соединение установлено');
            this.reconnectAttempts = 0;
            this.showConnectionStatus('connected');
        };
        
        this.chatSocket.onmessage = (e) => {
            this.handleMessage(e);
        };
        
        this.chatSocket.onclose = (e) => {
            console.log('WebSocket соединение закрыто');
            this.handleDisconnect();
        };
        
        this.chatSocket.onerror = (error) => {
            console.error('WebSocket ошибка:', error);
            this.showConnectionStatus('error');
        };
    }
    
    handleMessage(e) {
        const data = JSON.parse(e.data);
        
        if (data.type === 'history') {
            this.loadMessageHistory(data.messages);
        } else {
            this.displayMessage(data);
        }
    }
    
    displayMessage(data) {
        const isOwnMessage = data.user_id === this.currentUserId;
        const messageElement = document.createElement('div');
        
        messageElement.className = `message ${isOwnMessage ? 'own-message' : ''}`;
        
        let senderHtml = '';
        if (!isOwnMessage) {
            senderHtml = `<div class="message-sender">${this.escapeHtml(data.username)}</div>`;
        }
        
        messageElement.innerHTML = `
            ${senderHtml}
            <div class="message-content">${this.escapeHtml(data.message)}</div>
            <div class="message-time">${data.timestamp}</div>
        `;
        
        this.messagesContainer.appendChild(messageElement);
        this.scrollToBottom();
    }
    
    loadMessageHistory(messages) {
        this.messagesContainer.innerHTML = '';
        messages.forEach(msg => this.displayMessage(msg));
        this.scrollToBottom();
    }
    
    sendMessage() {
        const message = this.messageInput.value.trim();
        if (message && this.chatSocket.readyState === WebSocket.OPEN) {
            this.chatSocket.send(JSON.stringify({
                'message': message
            }));
            this.messageInput.value = '';
            this.messageInput.style.height = 'auto';
        } else if (this.chatSocket.readyState !== WebSocket.OPEN) {
            this.showConnectionStatus('reconnecting');
            this.connect();
        }
    }
    
    handleDisconnect() {
        if (this.reconnectAttempts < this.maxReconnectAttempts) {
            this.reconnectAttempts++;
            const delay = Math.min(1000 * Math.pow(2, this.reconnectAttempts), 30000);
            
            this.showConnectionStatus('reconnecting');
            
            setTimeout(() => {
                this.connect();
            }, delay);
        } else {
            this.showConnectionStatus('failed');
        }
    }
    
    showConnectionStatus(status) {
        const statusElement = document.getElementById('connection-status') || this.createStatusElement();
        
        const statuses = {
            'connected': { text: 'В сети', color: '#48bb78' },
            'reconnecting': { text: 'Переподключение...', color: '#ecc94b' },
            'error': { text: 'Ошибка соединения', color: '#f56565' },
            'failed': { text: 'Не удалось подключиться', color: '#f56565' }
        };
        
        const currentStatus = statuses[status] || statuses.error;
        statusElement.textContent = currentStatus.text;
        statusElement.style.color = currentStatus.color;
    }
    
    createStatusElement() {
        const statusElement = document.createElement('div');
        statusElement.id = 'connection-status';
        document.body.appendChild(statusElement);
        return statusElement;
    }
    
    setupEventListeners() {
        this.sendButton.addEventListener('click', () => this.sendMessage());
        
        this.messageInput.addEventListener('keypress', (e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                this.sendMessage();
            }
        });
        
        this.messageInput.addEventListener('input', () => {
            this.messageInput.style.height = 'auto';
            this.messageInput.style.height = Math.min(this.messageInput.scrollHeight, 120) + 'px';
        });
    }
    
    scrollToBottom() {
        this.messagesContainer.scrollTop = this.messagesContainer.scrollHeight;
    }
    
    escapeHtml(unsafe) {
        return unsafe
            .replace(/&/g, "&amp;")
            .replace(/</g, "&lt;")
            .replace(/>/g, "&gt;")
            .replace(/"/g, "&quot;")
            .replace(/'/g, "&#039;");
    }
}

document.addEventListener('DOMContentLoaded', () => {
    new ChatManager();
});