const { DataTypes } = require('sequelize');
const sequelize = require('../config/database');

const PrescriptionItem = sequelize.define('PrescriptionItem', {
  id: {
    type: DataTypes.INTEGER,
    primaryKey: true,
    autoIncrement: true
  },
  prescriptionId: {
    type: DataTypes.INTEGER,
    allowNull: false,
    comment: '处方ID'
  },
  drugName: {
    type: DataTypes.STRING(100),
    allowNull: false,
    comment: '药品名称'
  },
  drugCode: {
    type: DataTypes.STRING(50),
    allowNull: true,
    comment: '药品编码'
  },
  drugType: {
    type: DataTypes.ENUM('处方药', '非处方药', '疫苗', '其他'),
    allowNull: false,
    defaultValue: '处方药',
    comment: '药品类型'
  },
  specification: {
    type: DataTypes.STRING(100),
    allowNull: true,
    comment: '规格'
  },
  unit: {
    type: DataTypes.STRING(20),
    allowNull: true,
    comment: '单位'
  },
  quantity: {
    type: DataTypes.DECIMAL(10, 2),
    allowNull: false,
    defaultValue: 1,
    comment: '数量'
  },
  dosage: {
    type: DataTypes.STRING(200),
    allowNull: true,
    comment: '用法用量'
  },
  unitPrice: {
    type: DataTypes.DECIMAL(10, 2),
    allowNull: false,
    defaultValue: 0.00,
    comment: '单价'
  },
  subtotal: {
    type: DataTypes.DECIMAL(10, 2),
    allowNull: false,
    defaultValue: 0.00,
    comment: '小计'
  },
  notes: {
    type: DataTypes.STRING(500),
    allowNull: true,
    comment: '备注'
  },
  sortOrder: {
    type: DataTypes.INTEGER,
    allowNull: false,
    defaultValue: 0,
    comment: '排序'
  }
}, {
  tableName: 'prescription_items',
  timestamps: true,
  comment: '处方药品明细表'
});

PrescriptionItem.beforeCreate((item) => {
  if (item.quantity && item.unitPrice) {
    item.subtotal = item.quantity * item.unitPrice;
  }
});

PrescriptionItem.beforeUpdate((item) => {
  if (item.changed('quantity') || item.changed('unitPrice')) {
    item.subtotal = item.quantity * item.unitPrice;
  }
});

module.exports = PrescriptionItem;
