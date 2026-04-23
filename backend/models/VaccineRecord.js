const { DataTypes } = require('sequelize');
const sequelize = require('../config/database');

const VaccineRecord = sequelize.define('VaccineRecord', {
  id: {
    type: DataTypes.INTEGER,
    primaryKey: true,
    autoIncrement: true
  },
  petId: {
    type: DataTypes.INTEGER,
    allowNull: false,
    comment: '宠物ID'
  },
  ownerId: {
    type: DataTypes.INTEGER,
    allowNull: false,
    comment: '宠主ID'
  },
  vaccineName: {
    type: DataTypes.STRING(100),
    allowNull: false,
    comment: '疫苗名称'
  },
  vaccineType: {
    type: DataTypes.STRING(50),
    allowNull: true,
    comment: '疫苗类型(如:狂犬、猫三联、犬六联等)'
  },
  manufacturer: {
    type: DataTypes.STRING(100),
    allowNull: true,
    comment: '生产厂家'
  },
  batchNo: {
    type: DataTypes.STRING(50),
    allowNull: true,
    comment: '疫苗批号'
  },
  vaccinationDate: {
    type: DataTypes.DATEONLY,
    allowNull: false,
    comment: '接种日期'
  },
  nextDueDate: {
    type: DataTypes.DATEONLY,
    allowNull: true,
    comment: '下次到期日期'
  },
  validMonths: {
    type: DataTypes.INTEGER,
    allowNull: false,
    defaultValue: 12,
    comment: '有效期(月)'
  },
  vetName: {
    type: DataTypes.STRING(50),
    allowNull: true,
    comment: '接种医生'
  },
  clinicName: {
    type: DataTypes.STRING(100),
    allowNull: true,
    defaultValue: '萌宠医院',
    comment: '接种医院'
  },
  status: {
    type: DataTypes.ENUM('已接种', '待接种', '已过期'),
    allowNull: false,
    defaultValue: '已接种',
    comment: '接种状态'
  },
  reminderSent: {
    type: DataTypes.BOOLEAN,
    allowNull: false,
    defaultValue: false,
    comment: '是否已发送提醒'
  },
  reminderDate: {
    type: DataTypes.DATEONLY,
    allowNull: true,
    comment: '提醒发送日期'
  },
  notes: {
    type: DataTypes.TEXT,
    allowNull: true,
    comment: '备注'
  }
}, {
  tableName: 'vaccine_records',
  timestamps: true,
  comment: '疫苗接种记录表'
});

module.exports = VaccineRecord;
