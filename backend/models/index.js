const sequelize = require('../config/database');
const Owner = require('./Owner');
const Doctor = require('./Doctor');
const Admin = require('./Admin');
const Pet = require('./Pet');
const Appointment = require('./Appointment');
const Consultation = require('./Consultation');

Owner.hasMany(Pet, { foreignKey: 'ownerId', as: 'pets' });
Pet.belongsTo(Owner, { foreignKey: 'ownerId', as: 'owner' });

Owner.hasMany(Appointment, { foreignKey: 'ownerId', as: 'appointments' });
Appointment.belongsTo(Owner, { foreignKey: 'ownerId', as: 'owner' });

Doctor.hasMany(Appointment, { foreignKey: 'doctorId', as: 'appointments' });
Appointment.belongsTo(Doctor, { foreignKey: 'doctorId', as: 'doctor' });

Pet.hasMany(Appointment, { foreignKey: 'petId', as: 'appointments' });
Appointment.belongsTo(Pet, { foreignKey: 'petId', as: 'pet' });

Owner.hasMany(Consultation, { foreignKey: 'ownerId', as: 'consultations' });
Consultation.belongsTo(Owner, { foreignKey: 'ownerId', as: 'owner' });

Doctor.hasMany(Consultation, { foreignKey: 'doctorId', as: 'consultations' });
Consultation.belongsTo(Doctor, { foreignKey: 'doctorId', as: 'doctor' });

Pet.hasMany(Consultation, { foreignKey: 'petId', as: 'consultations' });
Consultation.belongsTo(Pet, { foreignKey: 'petId', as: 'pet' });

const syncDatabase = async () => {
  try {
    await sequelize.sync({ force: false });
    console.log('数据库模型同步成功!');
    
    const bcrypt = require('bcryptjs');
    const admin = await Admin.findOne({ where: { username: 'admin' } });
    if (!admin) {
      const hashedPassword = await bcrypt.hash('admin123', 10);
      await Admin.create({
        username: 'admin',
        password: hashedPassword,
        name: '系统管理员'
      });
      console.log('默认管理员账号创建成功: username=admin, password=admin123');
    }
  } catch (error) {
    console.error('数据库同步失败:', error);
  }
};

module.exports = {
  sequelize,
  syncDatabase,
  Owner,
  Doctor,
  Admin,
  Pet,
  Appointment,
  Consultation
};
