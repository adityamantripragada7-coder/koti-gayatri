// Global URL configurations (relative pathways are ideal for simple static serving)
const API_BASE = '';

// Helper: Token management
function getToken() {
  return localStorage.getItem('japa_token');
}

function setToken(token) {
  localStorage.setItem('japa_token', token);
}

function removeToken() {
  localStorage.removeItem('japa_token');
  localStorage.removeItem('japa_user');
}

function getUser() {
  const user = localStorage.getItem('japa_user');
  return user ? JSON.parse(user) : null;
}

function setUser(user) {
  localStorage.setItem('japa_user', JSON.stringify(user));
}

// Helper: Get authorization headers
function getHeaders() {
  const token = getToken();
  return {
    'Content-Type': 'application/json',
    'Authorization': token ? `Bearer ${token}` : ''
  };
}

// Helper: Custom stylish alert box
function showAlert(containerId, message, type = 'success') {
  const container = document.getElementById(containerId);
  if (!container) return;
  
  container.innerHTML = `
    <div class="alert alert-${type}">
      <span class="alert-icon">${type === 'success' ? '✨' : '⚠️'}</span>
      <span class="alert-text">${message}</span>
    </div>
  `;
}

function clearAlert(containerId) {
  const container = document.getElementById(containerId);
  if (container) container.innerHTML = '';
}

// Client-Side Router Security Guards
function checkAuth(expectedRole) {
  const token = getToken();
  const user = getUser();
  
  if (!token || !user) {
    removeToken();
    window.location.href = '/index.html';
    return false;
  }
  
  if (user.role !== expectedRole) {
    if (user.role === 'admin') {
      window.location.href = '/admin.html';
    } else {
      window.location.href = '/dashboard.html';
    }
    return false;
  }
  return true;
}

// Form Validation Utils
function validatePhone(phone) {
  const re = /^[+]?[0-9]{8,15}$/;
  return re.test(phone);
}

// Copy to Clipboard Utility
function copyToClipboard(text) {
  navigator.clipboard.writeText(text).then(() => {
    const copyText = document.getElementById('copyBtnText');
    if (copyText) {
      copyText.textContent = 'Copied!';
      setTimeout(() => {
        copyText.textContent = 'Copy to Clipboard';
      }, 2000);
    }
  }).catch(err => {
    console.error('Failed to copy text: ', err);
  });
}

// Setup common pages features (like logout)
document.addEventListener('DOMContentLoaded', () => {
  const logoutBtn = document.getElementById('logoutBtn');
  if (logoutBtn) {
    logoutBtn.addEventListener('click', (e) => {
      e.preventDefault();
      removeToken();
      window.location.href = '/index.html';
    });
  }
});
