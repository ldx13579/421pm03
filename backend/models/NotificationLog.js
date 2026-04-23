const { DataTypes } = require('sequelize');
const sequelize = require('../config/database');

const NotificationLog = sequelize.define('NotificationLog', {
  id: {
    type: DataTypes.INTEGER,
    primaryKey: true,
    autoIncrement: true
  },
  ownerId: {
    type: DataTypes.INTEGER,
    allowNull: true,
    comment: '宠主ID'
  },
  doctorId: {
    type: DataTypes.INTEGER,
    allowNull: true,
    comment: '医生ID'
  },
  vaccineRecordId: {
    type: DataTypes.INTEGER,
    allowNull: true,
    comment: '疫苗记录ID'
  },
  appointmentId: {
    type: DataTypes.INTEGER,
    allowNull: true,
    comment: '预约ID'
  },
  notificationType: {
    type: DataTypes.ENUM('疫苗提醒', '预约提醒', '预约确认', '处方提醒', '系统通知'),
    allowNull: false,
    comment: '通知类型'
  },
  title: {
    type: DataTypes.STRING(200),
    allowNull: false,
    comment: '通知标题'
  },
  content: {
    type: DataTypes.TEXT,
    allowNull: false,
    comment: '通知内容'
  },
  sendChannel: {
    type: DataTypes.ENUM('短信', '站内信', '微信', '邮件'),
    allowNull: false,
    defaultValue: '站内信',
    comment: '发送渠道'
  },
  targetPhone: {
    type: DataTypes.STRING(20),
    allowNull: true,
    comment: '目标手机号'
  },
  targetEmail: {
    type: DataTypes.STRING(100),
    allowNull: true,
    comment: '目标邮箱'
  },
  scheduledTime: {
    type: DataTypes.DATE,
    allowNull: true,
    comment: '计划发送时间'
  },
  sendTime: {
    type: DataTypes.DATE,
    allowNull: true,
    comment: '实际发送时间'
  },
  status: {
    type: DataTypes.ENUM('待发送', '发送中', '已发送', '发送失败', '已取消'),
    allowNull: false,
    defaultValue: '待发送',
    comment: '发送状态'
  },
  retryCount: {
    type: DataTypes.INTEGER,
    allowNull: false,
    defaultValue: 0,
    comment: '重试次数'
  },
  maxRetry: {
    type: DataTypes.INTEGER,
    allowNull: false,
    defaultValue: 3,
    comment: '最大重试次数'
  },
  errorMessage: {
    type: DataTypes.TEXT,
    allowNull: true,
    comment: '错误信息'
  },
  responseData: {
    type: DataTypes.TEXT,
    allowNull: true,
    comment: '响应数据(JSON)'
  }
}, {
  tableName: 'notification_logs',
  timestamps: true,
  comment: '通知发送日志表'
});

module.exports = NotificationLog;
