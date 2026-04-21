const { Sequelize } = require('sequelize');
const path = require('path');

const sequelize = new Sequelize({
  dialect: 'sqlite',
  storage: path.join(__dirname, '..', 'pet_hospital.sqlite'),
  logging: false
});

const testConnection = async () => {
  try {
    await sequelize.authenticate();
    console.log('SQLite数据库连接成功!');
  } catch (error) {
    console.error('数据库连接失败:', error);
  }
};

testConnection();

module.exports = sequelize;
