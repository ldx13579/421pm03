const { DataTypes } = require('sequelize');
const sequelize = require('../config/database');

const MedicalRecord = sequelize.define('MedicalRecord', {
  id: {
    type: DataTypes.INTEGER,
    primaryKey: true,
    autoIncrement: true
  },
  appointmentId: {
    type: DataTypes.INTEGER,
    allowNull: true,
    comment: '关联的预约ID'
  },
  ownerId: {
    type: DataTypes.INTEGER,
    allowNull: false,
    comment: '宠主ID'
  },
  doctorId: {
    type: DataTypes.INTEGER,
    allowNull: false,
    comment: '医生ID'
  },
  petId: {
    type: DataTypes.INTEGER,
    allowNull: false,
    comment: '宠物ID'
  },
  recordDate: {
    type: DataTypes.DATEONLY,
    allowNull: false,
    comment: '就诊日期'
  },
  recordTime: {
    type: DataTypes.TIME,
    allowNull: true,
    comment: '就诊时间'
  },
  chiefComplaint: {
    type: DataTypes.STRING(500),
    allowNull: true,
    comment: '主诉'
  },
  presentIllness: {
    type: DataTypes.TEXT,
    allowNull: true,
    comment: '现病史'
  },
  physicalExam: {
    type: DataTypes.TEXT,
    allowNull: true,
    comment: '体格检查'
  },
  diagnosis: {
    type: DataTypes.STRING(200),
    allowNull: false,
    comment: '诊断结果'
  },
  diagnosisDetails: {
    type: DataTypes.TEXT,
    allowNull: true,
    comment: '详细诊断说明'
  },
  treatmentPlan: {
    type: DataTypes.TEXT,
    allowNull: true,
    comment: '治疗方案'
  },
  totalCost: {
    type: DataTypes.DECIMAL(10, 2),
    allowNull: false,
    defaultValue: 0.00,
    comment: '治疗总费用'
  },
  costDetails: {
    type: DataTypes.TEXT,
    allowNull: true,
    comment: '费用明细(JSON格式)'
  },
  notes: {
    type: DataTypes.TEXT,
    allowNull: true,
    comment: '备注'
  },
  status: {
    type: DataTypes.ENUM('草稿', '已确认', '已完成'),
    allowNull: false,
    defaultValue: '已确认',
    comment: '病历状态'
  }
}, {
  tableName: 'medical_records',
  timestamps: true,
  comment: '电子病历表'
});

module.exports = MedicalRecord;
