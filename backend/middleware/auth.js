const jwt = require('jsonwebtoken');
require('dotenv').config();

const ErrorCodes = {
  TOKEN_MISSING: 'TOKEN_MISSING',
  TOKEN_EXPIRED: 'TOKEN_EXPIRED',
  TOKEN_INVALID: 'TOKEN_INVALID',
  INTERNAL_ERROR: 'INTERNAL_ERROR'
};

const authMiddleware = (req, res, next) => {
  const token = req.headers.authorization?.split(' ')[1];

  if (!token) {
    return res.status(401).json({
      success: false,
      code: ErrorCodes.TOKEN_MISSING,
      message: '未提供认证令牌'
    });
  }

  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    req.user = decoded;
    next();
  } catch (error) {
    if (error.name === 'TokenExpiredError') {
      return res.status(401).json({
        success: false,
        code: ErrorCodes.TOKEN_EXPIRED,
        message: '认证令牌已过期'
      });
    }
    
    return res.status(401).json({
      success: false,
      code: ErrorCodes.TOKEN_INVALID,
      message: '无效的认证令牌'
    });
  }
};

module.exports = authMiddleware;
