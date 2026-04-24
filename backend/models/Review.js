const { DataTypes } = require('sequelize');
const sequelize = require('../config/database');

const Review = sequelize.define('Review', {
  id: {
    type: DataTypes.INTEGER,
    primaryKey: true,
    autoIncrement: true
  },
  ownerId: {
    type: DataTypes.INTEGER,
    allowNull: true,
    comment: '宠主ID(匿名时为null)'
  },
  doctorId: {
    type: DataTypes.INTEGER,
    allowNull: true,
    comment: '评价的医生ID(可选)'
  },
  appointmentId: {
    type: DataTypes.INTEGER,
    allowNull: true,
    comment: '关联的预约ID(可选)'
  },
  isAnonymous: {
    type: DataTypes.BOOLEAN,
    allowNull: false,
    defaultValue: false,
    comment: '是否匿名'
  },
  displayName: {
    type: DataTypes.STRING(50),
    allowNull: false,
    comment: '显示名称(匿名时用化名)'
  },
  rating: {
    type: DataTypes.INTEGER,
    allowNull: false,
    defaultValue: 5,
    validate: {
      min: 1,
      max: 5
    },
    comment: '评分(1-5星)'
  },
  serviceType: {
    type: DataTypes.ENUM('挂号服务', '诊疗服务', '疫苗接种', '美容护理', '其他'),
    allowNull: true,
    comment: '服务类型'
  },
  content: {
    type: DataTypes.TEXT,
    allowNull: false,
    comment: '评价内容'
  },
  images: {
    type: DataTypes.TEXT,
    allowNull: true,
    comment: '图片URL(JSON数组格式)'
  },
  reply: {
    type: DataTypes.TEXT,
    allowNull: true,
    comment: '医院回复'
  },
  replyAt: {
    type: DataTypes.DATE,
    allowNull: true,
    comment: '回复时间'
  },
  status: {
    type: DataTypes.ENUM('待审核', '已发布', '已隐藏'),
    allowNull: false,
    defaultValue: '已发布',
    comment: '状态'
  },
  likeCount: {
    type: DataTypes.INTEGER,
    allowNull: false,
    defaultValue: 0,
    comment: '点赞数'
  }
}, {
  tableName: 'reviews',
  timestamps: true,
  comment: '留言评价表'
});

Review.beforeCreate(async (review) => {
  if (review.isAnonymous && !review.displayName) {
    const random = Math.floor(1000 + Math.random() * 9000);
    review.displayName = `匿名用户${random}`;
  }
});

module.exports = Review;
