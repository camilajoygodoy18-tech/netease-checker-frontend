const API_BASE = '/.netlify/functions/api';

// State
let currentUser = null;
let token = null;

// DOM Elements
const loginScreen = document.getElementById('loginScreen');
const registerScreen = document.getElementById('registerScreen');
const dashboardScreen = document.getElementById('dashboardScreen');
const loginForm = document.getElementById('loginForm');
const registerForm = document.getElementById('registerForm');
const logoutBtn = document.getElementById('logoutBtn');
const registerLink = document.getElementById('registerLink');
const loginLink = document.getElementById('loginLink');

// Show screen
function showScreen(screenId) {
    document.querySelectorAll('.screen').forEach(s => s.classList.remove('active'));
    document.getElementById(screenId).classList.add('active');
}

// Handle login
loginForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const username = document.getElementById('username').value;
    const password = document.getElementById('password').value;
    const apiKey = document.getElementById('apiKey').value;

    const button = loginForm.querySelector('.btn-primary');
    button.classList.add('loading');
    button.disabled = true;

    try {
        const response = await fetch(`${API_BASE}/api/login`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ username, password })
        });

        const data = await response.json();

        if (!response.ok) {
            throw new Error(data.error || 'Login failed');
        }

        token = data.token;
        currentUser = data.user;
        localStorage.setItem('token', token);
        localStorage.setItem('user', JSON.stringify(currentUser));

        await loadDashboard();
        showScreen('dashboardScreen');
    } catch (error) {
        alert(error.message);
    } finally {
        button.classList.remove('loading');
        button.disabled = false;
    }
});

// Handle register
registerForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const username = document.getElementById('regUsername').value;
    const password = document.getElementById('regPassword').value;
    const confirm = document.getElementById('regConfirmPassword').value;

    if (password !== confirm) {
        alert('Passwords do not match');
        return;
    }

    const button = registerForm.querySelector('.btn-primary');
    button.classList.add('loading');
    button.disabled = true;

    try {
        const response = await fetch(`${API_BASE}/api/register`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ username, password })
        });

        const data = await response.json();

        if (!response.ok) {
            throw new Error(data.error || 'Registration failed');
        }

        token = data.token;
        currentUser = data.user;
        localStorage.setItem('token', token);
        localStorage.setItem('user', JSON.stringify(currentUser));

        await loadDashboard();
        showScreen('dashboardScreen');
    } catch (error) {
        alert(error.message);
    } finally {
        button.classList.remove('loading');
        button.disabled = false;
    }
});

// Navigation
registerLink.addEventListener('click', (e) => {
    e.preventDefault();
    showScreen('registerScreen');
});

loginLink.addEventListener('click', (e) => {
    e.preventDefault();
    showScreen('loginScreen');
});

// Logout
logoutBtn.addEventListener('click', () => {
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    currentUser = null;
    token = null;
    showScreen('loginScreen');
});

// Load dashboard
async function loadDashboard() {
    if (!token) {
        token = localStorage.getItem('token');
        currentUser = JSON.parse(localStorage.getItem('user'));
    }

    if (!token || !currentUser) {
        showScreen('loginScreen');
        return;
    }

    // Set welcome message
    document.getElementById('welcomeUsername').textContent = currentUser.username;

    // Load API Key
    try {
        const response = await fetch(`${API_BASE}/api/apikey`, {
            headers: { 'Authorization': `Bearer ${token}` }
        });
        const data = await response.json();
        if (response.ok) {
            document.getElementById('apiKeyDisplay').textContent = data.key;
            document.getElementById('apiKeyCreated').textContent = new Date(data.createdAt).toLocaleDateString();
        }
    } catch (error) {
        console.error('Error loading API key:', error);
    }

    // Copy API Key
    document.getElementById('copyApiKey').addEventListener('click', () => {
        const key = document.getElementById('apiKeyDisplay').textContent;
        navigator.clipboard.writeText(key).then(() => {
            const btn = document.getElementById('copyApiKey');
            btn.textContent = '✅';
            setTimeout(() => btn.textContent = '📋', 2000);
        });
    });

    // Load AI Status
    try {
        const response = await fetch(`${API_BASE}/api/ai/status`);
        const data = await response.json();
        document.getElementById('aiStatus').textContent = data.status === 'online' ? 'Connected' : 'Offline';
        document.getElementById('aiMessage').textContent = data.message;
    } catch (error) {
        document.getElementById('aiStatus').textContent = 'Error';
    }

    // Load Admin Dashboard if admin
    if (currentUser.role === 'admin') {
        document.getElementById('adminDashboard').style.display = 'block';
        await loadAdminDashboard();
    } else {
        document.getElementById('adminDashboard').style.display = 'none';
    }
}

// Load Admin Dashboard
async function loadAdminDashboard() {
    try {
        const response = await fetch(`${API_BASE}/api/admin/dashboard`, {
            headers: { 'Authorization': `Bearer ${token}` }
        });
        const data = await response.json();

        if (response.ok) {
            document.getElementById('totalUsers').textContent = data.totalUsers;
            document.getElementById('activeKeys').textContent = data.activeApiKeys;
            document.getElementById('connectedUsers').textContent = data.connectedUsers;
            document.getElementById('systemStatus').textContent = '🟢';

            // Render user list
            const userList = document.getElementById('userList');
            userList.innerHTML = data.users.map(user => `
                <div class="user-item">
                    <span class="username">${user.username}</span>
                    <span class="role ${user.role}">${user.role}</span>
                    <span style="font-size:12px;color:rgba(255,255,255,0.4);">${new Date(user.createdAt).toLocaleDateString()}</span>
                </div>
            `).join('');
        }
    } catch (error) {
        console.error('Error loading admin dashboard:', error);
    }
}

// Admin Actions
document.getElementById('generateApiKeyBtn')?.addEventListener('click', async () => {
    const userId = prompt('Enter user ID to generate API key:');
    if (!userId) return;

    try {
        const response = await fetch(`${API_BASE}/api/admin/generate-key`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${token}`
            },
            body: JSON.stringify({ userId })
        });

        const data = await response.json();
        if (response.ok) {
            alert(`New API Key generated: ${data.key}`);
            await loadAdminDashboard();
        } else {
            alert(data.error || 'Failed to generate key');
        }
    } catch (error) {
        alert('Error generating key');
    }
});

document.getElementById('revokeApiKeyBtn')?.addEventListener('click', async () => {
    const userId = prompt('Enter user ID to revoke API key:');
    if (!userId) return;

    if (!confirm('Are you sure you want to revoke this API key?')) return;

    try {
        const response = await fetch(`${API_BASE}/api/admin/revoke-key`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${token}`
            },
            body: JSON.stringify({ userId })
        });

        const data = await response.json();
        if (response.ok) {
            alert('API key revoked successfully');
            await loadAdminDashboard();
        } else {
            alert(data.error || 'Failed to revoke key');
        }
    } catch (error) {
        alert('Error revoking key');
    }
});

// Check if already logged in
const savedToken = localStorage.getItem('token');
const savedUser = localStorage.getItem('user');
if (savedToken && savedUser) {
    token = savedToken;
    currentUser = JSON.parse(savedUser);
    loadDashboard().then(() => {
        showScreen('dashboardScreen');
    });
} else {
    showScreen('loginScreen');
}

// Auto-refresh admin dashboard every 30 seconds
setInterval(() => {
    if (currentUser?.role === 'admin' && document.getElementById('dashboardScreen').classList.contains('active')) {
        loadAdminDashboard();
    }
}, 30000);