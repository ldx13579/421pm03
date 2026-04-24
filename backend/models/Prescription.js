const { DataTypes } = require('sequelize');
const sequelize = require('../config/database');

const Prescription = sequelize.define('Prescription', {
  id: {
    type: DataTypes.INTEGER,
    primaryKey: true,
    autoIncrement: true
  },
  prescriptionNo: {
    type: DataTypes.STRING(32),
    allowNull: false,
    unique: true,
    comment: '处方编号'
  },
  medicalRecordId: {
    type: DataTypes.INTEGER,
    allowNull: true,
    comment: '关联的病历ID'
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
  prescriptionDate: {
    type: DataTypes.DATEONLY,
    allowNull: false,
    comment: '处方日期'
  },
  diagnosis: {
    type: DataTypes.STRING(200),
    allowNull: true,
    comment: '诊断'
  },
  medications: {
    type: DataTypes.TEXT,
    allowNull: false,
    comment: '药品明细(JSON数组格式)'
  },
  totalAmount: {
    type: DataTypes.DECIMAL(10, 2),
    allowNull: false,
    defaultValue: 0.00,
    comment: '处方总金额'
  },
  instructions: {
    type: DataTypes.TEXT,
    allowNull: true,
    comment: '用药说明/医嘱'
  },
  validDays: {
    type: DataTypes.INTEGER,
    allowNull: false,
    defaultValue: 7,
    comment: '处方有效期(天)'
  },
  status: {
    type: DataTypes.ENUM('草稿', '已开立', '已取药', '已过期'),
    allowNull: false,
    defaultValue: '已开立',
    comment: '处方状态'
  },
  notes: {
    type: DataTypes.TEXT,
    allowNull: true,
    comment: '备注'
  }
}, {
  tableName: 'prescriptions',
  timestamps: true,
  comment: '电子处方表'
});

Prescription.beforeCreate(async (prescription) => {
  const dateStr = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  const random = Math.floor(100000 + Math.random() * 900000);
  prescription.prescriptionNo = `RX${dateStr}${random}`;
});

module.exports = Prescription;
