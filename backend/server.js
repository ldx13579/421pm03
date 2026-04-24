const express = require('express');
const cors = require('cors');
const bodyParser = require('body-parser');
require('dotenv').config();

const { syncDatabase } = require('./models');
const ownerRoutes = require('./routes/owner');
const doctorRoutes = require('./routes/doctor');
const adminRoutes = require('./routes/admin');
const ownerExtendedRoutes = require('./routes/owner-extended');
const doctorExtendedRoutes = require('./routes/doctor-extended');
const adminExtendedRoutes = require('./routes/admin-extended');
const { sendErrorResponse, ErrorCodes } = require('./utils/validators');

const app = express();
const PORT = process.env.PORT || 3001;

const corsOptions = {
  origin: true,
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With'],
  exposedHeaders: ['Authorization'],
  maxAge: 86400
};

app.use(cors(corsOptions));
app.options('*', cors(corsOptions));

app.use(bodyParser.json({ limit: '10mb' }));
app.use(bodyParser.urlencoded({ extended: true, limit: '10mb' }));

app.get('/api/health', (req, res) => {
  res.json({
    success: true,
    message: '宠物医院系统后端服务正常运行',
    timestamp: new Date().toISOString()
  });
});

app.use('/api/owner', ownerRoutes);
app.use('/api/doctor', doctorRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/owner', ownerExtendedRoutes);
app.use('/api/doctor', doctorExtendedRoutes);
app.use('/api/admin', adminExtendedRoutes);

app.use((err, req, res, next) => {
  console.error('错误处理中间件捕获:', err);
  
  if (err instanceof SyntaxError && err.status === 400 && 'body' in err) {
    return res.status(400).json({
      success: false,
      code: ErrorCodes.VALIDATION_ERROR,
      message: '请求体格式错误'
    });
  }
  
  sendErrorResponse(res, err);
});

app.use('*', (req, res) => {
  res.status(404).json({
    success: false,
    code: ErrorCodes.NOT_FOUND,
    message: '请求的资源不存在'
  });
});

const startServer = async () => {
  try {
    await syncDatabase();
    app.listen(PORT, () => {
      console.log(`宠物医院系统后端服务已启动，运行在 http://localhost:${PORT}`);
      console.log(`CORS 已启用，允许跨域请求`);
      console.log(`新功能已启用：电子病历、电子处方、预约时段、疫苗记录、留言评价`);
    });
  } catch (error) {
    console.error('启动服务器失败:', error);
    process.exit(1);
  }
};

startServer();
