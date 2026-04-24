const validatePassword = (password) => {
  const errors = [];
  
  if (!password || typeof password !== 'string') {
    errors.push('密码不能为空');
    return { valid: false, errors };
  }

  if (password.length < 6) {
    errors.push('密码长度至少为6位');
  }

  if (password.length > 32) {
    errors.push('密码长度不能超过32位');
  }

  if (!/[a-zA-Z]/.test(password)) {
    errors.push('密码必须包含至少一个字母');
  }

  if (!/[0-9]/.test(password)) {
    errors.push('密码必须包含至少一个数字');
  }

  if (/^\d+$/.test(password)) {
    errors.push('密码不能是纯数字');
  }

  if (/(.)\1{2,}/.test(password)) {
    errors.push('密码不能包含3个以上连续相同的字符');
  }

  return {
    valid: errors.length === 0,
    errors
  };
};

const validateUsername = (username) => {
  const errors = [];
  
  if (!username || typeof username !== 'string') {
    errors.push('用户名不能为空');
    return { valid: false, errors };
  }

  if (username.length < 3) {
    errors.push('用户名长度至少为3位');
  }

  if (username.length > 20) {
    errors.push('用户名长度不能超过20位');
  }

  if (!/^[a-zA-Z0-9_]+$/.test(username)) {
    errors.push('用户名只能包含字母、数字和下划线');
  }

  return {
    valid: errors.length === 0,
    errors
  };
};

const validateEmail = (email) => {
  if (!email) return { valid: true, errors: [] };
  
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  if (!emailRegex.test(email)) {
    return {
      valid: false,
      errors: ['邮箱格式不正确']
    };
  }
  
  return { valid: true, errors: [] };
};

const validatePhone = (phone) => {
  if (!phone) return { valid: true, errors: [] };
  
  const phoneRegex = /^1[3-9]\d{9}$/;
  if (!phoneRegex.test(phone)) {
    return {
      valid: false,
      errors: ['手机号格式不正确']
    };
  }
  
  return { valid: true, errors: [] };
};

class AppError extends Error {
  constructor(message, statusCode, code) {
    super(message);
    this.statusCode = statusCode;
    this.code = code || 'INTERNAL_ERROR';
    this.isOperational = true;
  }
}

const ErrorCodes = {
  VALIDATION_ERROR: 'VALIDATION_ERROR',
  AUTHENTICATION_ERROR: 'AUTHENTICATION_ERROR',
  AUTHORIZATION_ERROR: 'AUTHORIZATION_ERROR',
  NOT_FOUND: 'NOT_FOUND',
  DUPLICATE_ERROR: 'DUPLICATE_ERROR',
  DATABASE_ERROR: 'DATABASE_ERROR',
  INTERNAL_ERROR: 'INTERNAL_ERROR',
  TOKEN_EXPIRED: 'TOKEN_EXPIRED',
  TOKEN_INVALID: 'TOKEN_INVALID',
  PASSWORD_WEAK: 'PASSWORD_WEAK'
};

const handleError = (error) => {
  console.error('Error:', error);

  if (error instanceof AppError) {
    return {
      statusCode: error.statusCode,
      code: error.code,
      message: error.message
    };
  }

  if (error.name === 'SequelizeValidationError') {
    return {
      statusCode: 400,
      code: ErrorCodes.VALIDATION_ERROR,
      message: error.errors.map(e => e.message).join('; ')
    };
  }

  if (error.name === 'SequelizeUniqueConstraintError') {
    return {
      statusCode: 400,
      code: ErrorCodes.DUPLICATE_ERROR,
      message: '数据已存在'
    };
  }

  if (error.name === 'SequelizeForeignKeyConstraintError') {
    return {
      statusCode: 400,
      code: ErrorCodes.VALIDATION_ERROR,
      message: '关联数据不存在'
    };
  }

  if (error.name === 'JsonWebTokenError') {
    return {
      statusCode: 401,
      code: ErrorCodes.TOKEN_INVALID,
      message: '无效的认证令牌'
    };
  }

  if (error.name === 'TokenExpiredError') {
    return {
      statusCode: 401,
      code: ErrorCodes.TOKEN_EXPIRED,
      message: '认证令牌已过期'
    };
  }

  return {
    statusCode: 500,
    code: ErrorCodes.INTERNAL_ERROR,
    message: '服务器内部错误'
  };
};

const sendErrorResponse = (res, error) => {
  const errorInfo = handleError(error);
  res.status(errorInfo.statusCode).json({
    success: false,
    code: errorInfo.code,
    message: errorInfo.message
  });
};

const sendSuccessResponse = (res, data, message = '操作成功', statusCode = 200) => {
  res.status(statusCode).json({
    success: true,
    message,
    data
  });
};

module.exports = {
  validatePassword,
  validateUsername,
  validateEmail,
  validatePhone,
  AppError,
  ErrorCodes,
  handleError,
  sendErrorResponse,
  sendSuccessResponse
};
