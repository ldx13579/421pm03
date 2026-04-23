const { DataTypes } = require('sequelize');
const sequelize = require('../config/database');

const TimeSlot = sequelize.define('TimeSlot', {
  id: {
    type: DataTypes.INTEGER,
    primaryKey: true,
    autoIncrement: true
  },
  doctorId: {
    type: DataTypes.INTEGER,
    allowNull: false,
    comment: '医生ID'
  },
  date: {
    type: DataTypes.DATEONLY,
    allowNull: false,
    comment: '日期'
  },
  startTime: {
    type: DataTypes.TIME,
    allowNull: false,
    comment: '开始时间'
  },
  endTime: {
    type: DataTypes.TIME,
    allowNull: false,
    comment: '结束时间'
  },
  maxAppointments: {
    type: DataTypes.INTEGER,
    allowNull: false,
    defaultValue: 5,
    comment: '最大预约数'
  },
  currentAppointments: {
    type: DataTypes.INTEGER,
    allowNull: false,
    defaultValue: 0,
    comment: '当前预约数'
  },
  status: {
    type: DataTypes.ENUM('可预约', '已满', '已关闭', '节假日'),
    allowNull: false,
    defaultValue: '可预约',
    comment: '时段状态'
  },
  notes: {
    type: DataTypes.STRING(200),
    allowNull: true,
    comment: '备注'
  }
}, {
  tableName: 'time_slots',
  timestamps: true,
  comment: '预约时段表',
  indexes: [
    {
      unique: true,
      fields: ['doctorId', 'date', 'startTime']
    }
  ]
});

module.exports = TimeSlot;
