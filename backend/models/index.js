const sequelize = require('../config/database');
const Owner = require('./Owner');
const Doctor = require('./Doctor');
const Admin = require('./Admin');
const Pet = require('./Pet');
const Appointment = require('./Appointment');
const Consultation = require('./Consultation');
const MedicalRecord = require('./MedicalRecord');
const Prescription = require('./Prescription');
const PrescriptionItem = require('./PrescriptionItem');
const TimeSlot = require('./TimeSlot');
const VaccineRecord = require('./VaccineRecord');
const Review = require('./Review');
const NotificationLog = require('./NotificationLog');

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

Owner.hasMany(MedicalRecord, { foreignKey: 'ownerId', as: 'medicalRecords' });
MedicalRecord.belongsTo(Owner, { foreignKey: 'ownerId', as: 'owner' });

Doctor.hasMany(MedicalRecord, { foreignKey: 'doctorId', as: 'medicalRecords' });
MedicalRecord.belongsTo(Doctor, { foreignKey: 'doctorId', as: 'doctor' });

Pet.hasMany(MedicalRecord, { foreignKey: 'petId', as: 'medicalRecords' });
MedicalRecord.belongsTo(Pet, { foreignKey: 'petId', as: 'pet' });

Appointment.hasOne(MedicalRecord, { foreignKey: 'appointmentId', as: 'medicalRecord' });
MedicalRecord.belongsTo(Appointment, { foreignKey: 'appointmentId', as: 'appointment' });

Owner.hasMany(Prescription, { foreignKey: 'ownerId', as: 'prescriptions' });
Prescription.belongsTo(Owner, { foreignKey: 'ownerId', as: 'owner' });

Doctor.hasMany(Prescription, { foreignKey: 'doctorId', as: 'prescriptions' });
Prescription.belongsTo(Doctor, { foreignKey: 'doctorId', as: 'doctor' });

Pet.hasMany(Prescription, { foreignKey: 'petId', as: 'prescriptions' });
Prescription.belongsTo(Pet, { foreignKey: 'petId', as: 'pet' });

MedicalRecord.hasMany(Prescription, { foreignKey: 'medicalRecordId', as: 'prescriptions' });
Prescription.belongsTo(MedicalRecord, { foreignKey: 'medicalRecordId', as: 'medicalRecord' });

Prescription.hasMany(PrescriptionItem, { foreignKey: 'prescriptionId', as: 'items' });
PrescriptionItem.belongsTo(Prescription, { foreignKey: 'prescriptionId', as: 'prescription' });

Doctor.hasMany(TimeSlot, { foreignKey: 'doctorId', as: 'timeSlots' });
TimeSlot.belongsTo(Doctor, { foreignKey: 'doctorId', as: 'doctor' });

Pet.hasMany(VaccineRecord, { foreignKey: 'petId', as: 'vaccineRecords' });
VaccineRecord.belongsTo(Pet, { foreignKey: 'petId', as: 'pet' });

Owner.hasMany(VaccineRecord, { foreignKey: 'ownerId', as: 'vaccineRecords' });
VaccineRecord.belongsTo(Owner, { foreignKey: 'ownerId', as: 'owner' });

Owner.hasMany(Review, { foreignKey: 'ownerId', as: 'reviews' });
Review.belongsTo(Owner, { foreignKey: 'ownerId', as: 'owner' });

Doctor.hasMany(Review, { foreignKey: 'doctorId', as: 'reviews' });
Review.belongsTo(Doctor, { foreignKey: 'doctorId', as: 'doctor' });

Owner.hasMany(NotificationLog, { foreignKey: 'ownerId', as: 'notifications' });
NotificationLog.belongsTo(Owner, { foreignKey: 'ownerId', as: 'owner' });

Doctor.hasMany(NotificationLog, { foreignKey: 'doctorId', as: 'notifications' });
NotificationLog.belongsTo(Doctor, { foreignKey: 'doctorId', as: 'doctor' });

VaccineRecord.hasMany(NotificationLog, { foreignKey: 'vaccineRecordId', as: 'notifications' });
NotificationLog.belongsTo(VaccineRecord, { foreignKey: 'vaccineRecordId', as: 'vaccineRecord' });

Appointment.hasMany(NotificationLog, { foreignKey: 'appointmentId', as: 'notifications' });
NotificationLog.belongsTo(Appointment, { foreignKey: 'appointmentId', as: 'appointment' });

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
  Consultation,
  MedicalRecord,
  Prescription,
  PrescriptionItem,
  TimeSlot,
  VaccineRecord,
  Review,
  NotificationLog
};
