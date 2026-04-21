const API_BASE_URL = 'http://localhost:3001/api';

const getToken = () => localStorage.getItem('token');
const getUser = () => JSON.parse(localStorage.getItem('user') || 'null');
const getRole = () => localStorage.getItem('role');

const setAuth = (token, user, role) => {
  localStorage.setItem('token', token);
  localStorage.setItem('user', JSON.stringify(user));
  localStorage.setItem('role', role);
};

const clearAuth = () => {
  localStorage.removeItem('token');
  localStorage.removeItem('user');
  localStorage.removeItem('role');
};

const showMessage = (message, type = 'success') => {
  const toast = document.createElement('div');
  toast.className = `toast align-items-center text-white bg-${type === 'success' ? 'success' : 'danger'} border-0 position-fixed`;
  toast.style.top = '20px';
  toast.style.right = '20px';
  toast.style.zIndex = '9999';
  toast.innerHTML = `
    <div class="d-flex">
      <div class="toast-body">${message}</div>
      <button type="button" class="btn-close btn-close-white me-2 m-auto" data-bs-dismiss="toast"></button>
    </div>
  `;
  document.body.appendChild(toast);
  const bsToast = new bootstrap.Toast(toast, { delay: 3000 });
  bsToast.show();
  toast.addEventListener('hidden.bs.toast', () => {
    toast.remove();
  });
};

const formatDate = (date) => {
  const d = new Date(date);
  return d.toLocaleDateString('zh-CN');
};

const formatDateTime = (date) => {
  const d = new Date(date);
  return d.toLocaleString('zh-CN');
};

const showForgotPassword = () => {
  const modal = document.createElement('div');
  modal.className = 'modal fade';
  modal.setAttribute('tabindex', '-1');
  modal.innerHTML = `
    <div class="modal-dialog modal-dialog-centered">
      <div class="modal-content">
        <div class="modal-header" style="background: linear-gradient(135deg, #667eea 0%, #764ba2 100%); color: white; border-radius: 15px 15px 0 0;">
          <h5 class="modal-title">🔐 找回密码</h5>
          <button type="button" class="btn-close" data-bs-dismiss="modal" style="filter: brightness(0) invert(1);"></button>
        </div>
        <div class="modal-body">
          <div class="text-center mb-4">
            <div style="font-size: 4rem; margin-bottom: 15px;">📧</div>
            <p class="text-muted">请联系系统管理员重置您的密码</p>
          </div>
          <div class="alert alert-info">
            <p class="mb-0"><strong>找回密码方式：</strong></p>
            <ul class="mb-0 mt-2">
              <li>宠主/医生：请携带有效证件到医院前台重置密码</li>
              <li>管理员：请联系超级管理员处理</li>
            </ul>
          </div>
          <div class="text-center mt-3">
            <small class="text-muted">
              或发送邮件至 admin@pethospital.com 申请密码重置
            </small>
          </div>
        </div>
        <div class="modal-footer">
          <button type="button" class="btn btn-secondary" data-bs-dismiss="modal">关闭</button>
        </div>
      </div>
    </div>
  `;
  document.body.appendChild(modal);
  const bsModal = new bootstrap.Modal(modal);
  bsModal.show();
  modal.addEventListener('hidden.bs.modal', () => {
    modal.remove();
  });
};
