const { Pet, Owner, Doctor, Appointment, MedicalRecord, Prescription, VaccineRecord, Review, PrescriptionItem, TimeSlot, NotificationLog } = require('../models');
const { ErrorCodes } = require('./validators');

const PermissionError = (message = '权限不足') => ({
  success: false,
  code: ErrorCodes.AUTHORIZATION_ERROR,
  message
});

const NotFoundError = (message = '资源不存在') => ({
  success: false,
  code: ErrorCodes.NOT_FOUND,
  message
});

const ForbiddenError = (message = '无权访问') => ({
  success: false,
  code: ErrorCodes.AUTHORIZATION_ERROR,
  message
});

const requireRole = (...roles) => {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({
        success: false,
        code: ErrorCodes.AUTHENTICATION_ERROR,
        message: '用户未登录'
      });
    }

    if (!roles.includes(req.user.role)) {
      return res.status(403).json(PermissionError(`需要 ${roles.join(' 或 ')} 角色权限`));
    }

    next();
  };
};

const requireOwnerRole = requireRole('owner');
const requireDoctorRole = requireRole('doctor');
const requireAdminRole = requireRole('admin');
const requireDoctorOrAdminRole = requireRole('doctor', 'admin');

const verifyPetOwnership = async (petId, ownerId) => {
  if (!petId || !ownerId) {
    return { valid: false, error: '缺少必要参数' };
  }

  const pet = await Pet.findOne({
    where: { id: petId, ownerId: ownerId }
  });

  if (!pet) {
    return { valid: false, error: '宠物不存在或不属于当前用户' };
  }

  return { valid: true, pet };
};

const verifyOwnerOwnership = async (ownerId, currentUserId) => {
  if (!ownerId || !currentUserId) {
    return { valid: false, error: '缺少必要参数' };
  }

  if (parseInt(ownerId) !== parseInt(currentUserId)) {
    return { valid: false, error: '无权访问其他用户的数据' };
  }

  return { valid: true };
};

const verifyAppointmentOwnership = async (appointmentId, userId, userRole) => {
  if (!appointmentId || !userId) {
    return { valid: false, error: '缺少必要参数' };
  }

  const where = { id: appointmentId };
  
  if (userRole === 'owner') {
    where.ownerId = userId;
  } else if (userRole === 'doctor') {
    where.doctorId = userId;
  }

  const appointment = await Appointment.findOne({ where });

  if (!appointment) {
    return { valid: false, error: '预约不存在或无权访问' };
  }

  return { valid: true, appointment };
};

const verifyMedicalRecordAccess = async (recordId, userId, userRole) => {
  if (!recordId || !userId) {
    return { valid: false, error: '缺少必要参数' };
  }

  const where = { id: recordId };
  
  if (userRole === 'owner') {
    where.ownerId = userId;
  } else if (userRole === 'doctor') {
    where.doctorId = userId;
  }

  const record = await MedicalRecord.findOne({ where });

  if (!record) {
    return { valid: false, error: '病历不存在或无权访问' };
  }

  return { valid: true, record };
};

const verifyPrescriptionAccess = async (prescriptionId, userId, userRole) => {
  if (!prescriptionId || !userId) {
    return { valid: false, error: '缺少必要参数' };
  }

  const where = { id: prescriptionId };
  
  if (userRole === 'owner') {
    where.ownerId = userId;
  } else if (userRole === 'doctor') {
    where.doctorId = userId;
  }

  const prescription = await Prescription.findOne({ where });

  if (!prescription) {
    return { valid: false, error: '处方不存在或无权访问' };
  }

  return { valid: true, prescription };
};

const verifyVaccineRecordAccess = async (recordId, userId, userRole) => {
  if (!recordId || !userId) {
    return { valid: false, error: '缺少必要参数' };
  }

  const where = { id: recordId };
  
  if (userRole === 'owner') {
    where.ownerId = userId;
  }

  const record = await VaccineRecord.findOne({ where });

  if (!record) {
    return { valid: false, error: '疫苗记录不存在或无权访问' };
  }

  if (userRole === 'owner') {
    const ownershipResult = await verifyPetOwnership(record.petId, userId);
    if (!ownershipResult.valid) {
      return ownershipResult;
    }
  }

  return { valid: true, record };
};

const verifyReviewAccess = async (reviewId, userId, userRole) => {
  if (!reviewId) {
    return { valid: false, error: '缺少必要参数' };
  }

  const where = { id: reviewId };
  
  if (userRole === 'owner') {
    where.ownerId = userId;
  }

  const review = await Review.findOne({ where });

  if (!review) {
    return { valid: false, error: '评价不存在或无权访问' };
  }

  return { valid: true, review };
};

const verifyDoctorAccess = async (doctorId, currentDoctorId) => {
  if (!doctorId || !currentDoctorId) {
    return { valid: false, error: '缺少必要参数' };
  }

  if (parseInt(doctorId) !== parseInt(currentDoctorId)) {
    return { valid: false, error: '无权访问其他医生的数据' };
  }

  const doctor = await Doctor.findByPk(doctorId);
  if (!doctor) {
    return { valid: false, error: '医生不存在' };
  }

  return { valid: true, doctor };
};

const requirePetOwnership = async (req, res, next) => {
  const petId = req.params.petId || req.body.petId || req.query.petId;
  const ownerId = req.user.id;

  const result = await verifyPetOwnership(petId, ownerId);
  
  if (!result.valid) {
    return res.status(403).json(PermissionError(result.error));
  }

  req.pet = result.pet;
  next();
};

const requireAppointmentAccess = async (req, res, next) => {
  const appointmentId = req.params.id || req.params.appointmentId || req.body.appointmentId;
  const userId = req.user.id;
  const userRole = req.user.role;

  const result = await verifyAppointmentOwnership(appointmentId, userId, userRole);
  
  if (!result.valid) {
    return res.status(403).json(PermissionError(result.error));
  }

  req.appointment = result.appointment;
  next();
};

const requireMedicalRecordAccess = async (req, res, next) => {
  const recordId = req.params.id || req.params.recordId;
  const userId = req.user.id;
  const userRole = req.user.role;

  const result = await verifyMedicalRecordAccess(recordId, userId, userRole);
  
  if (!result.valid) {
    return res.status(404).json(NotFoundError(result.error));
  }

  req.medicalRecord = result.record;
  next();
};

const requirePrescriptionAccess = async (req, res, next) => {
  const prescriptionId = req.params.id || req.params.prescriptionId;
  const userId = req.user.id;
  const userRole = req.user.role;

  const result = await verifyPrescriptionAccess(prescriptionId, userId, userRole);
  
  if (!result.valid) {
    return res.status(404).json(NotFoundError(result.error));
  }

  req.prescription = result.prescription;
  next();
};

const requireVaccineRecordAccess = async (req, res, next) => {
  const recordId = req.params.id || req.params.recordId;
  const userId = req.user.id;
  const userRole = req.user.role;

  const result = await verifyVaccineRecordAccess(recordId, userId, userRole);
  
  if (!result.valid) {
    return res.status(404).json(NotFoundError(result.error));
  }

  req.vaccineRecord = result.record;
  next();
};

const requireReviewAccess = async (req, res, next) => {
  const reviewId = req.params.id || req.params.reviewId;
  const userId = req.user.id;
  const userRole = req.user.role;

  const result = await verifyReviewAccess(reviewId, userId, userRole);
  
  if (!result.valid) {
    return res.status(404).json(NotFoundError(result.error));
  }

  req.review = result.review;
  next();
};

const validatePetAndOwner = async (petId, ownerId) => {
  if (!petId || !ownerId) {
    return { valid: false, error: '宠物ID和宠主ID为必填项' };
  }

  const owner = await Owner.findByPk(ownerId);
  if (!owner) {
    return { valid: false, error: '宠主不存在' };
  }

  const result = await verifyPetOwnership(petId, ownerId);
  if (!result.valid) {
    return result;
  }

  return { valid: true, owner, pet: result.pet };
};

module.exports = {
  PermissionError,
  NotFoundError,
  ForbiddenError,
  requireRole,
  requireOwnerRole,
  requireDoctorRole,
  requireAdminRole,
  requireDoctorOrAdminRole,
  verifyPetOwnership,
  verifyOwnerOwnership,
  verifyAppointmentOwnership,
  verifyMedicalRecordAccess,
  verifyPrescriptionAccess,
  verifyVaccineRecordAccess,
  verifyReviewAccess,
  verifyDoctorAccess,
  validatePetAndOwner,
  requirePetOwnership,
  requireAppointmentAccess,
  requireMedicalRecordAccess,
  requirePrescriptionAccess,
  requireVaccineRecordAccess,
  requireReviewAccess
};
