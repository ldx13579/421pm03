const express = require('express');
const router = express.Router();
const { Op } = require('sequelize');
const { sequelize, MedicalRecord, Prescription, PrescriptionItem, Appointment, Owner, Doctor, Pet, TimeSlot, VaccineRecord, Review, NotificationLog } = require('../models');
const authMiddleware = require('../middleware/auth');
const { validatePetAndOwner, PermissionError, NotFoundError, verifyPetOwnership } = require('../middleware/permission');
const { filterSensitiveWords, containsSensitiveWords, getSensitiveWords } = require('../utils/sensitiveWords');
const { ErrorCodes, sendErrorResponse } = require('../utils/validators');

// 电子病历 - 宠主端

// 获取宠主的病历列表
router.get('/medical-records', authMiddleware, async (req, res) => {
  try {
    if (req.user.role !== 'owner') {
      return res.status(403).json(PermissionError('权限不足'));
    }

    const { page = 1, pageSize = 10, petId } = req.query;
    const offset = (page - 1) * pageSize;

    const where = { ownerId: req.user.id };
    
    if (petId) {
      const petResult = await verifyPetOwnership(petId, req.user.id);
      if (!petResult.valid) {
        return res.status(403).json(PermissionError(petResult.error));
      }
      where.petId = petId;
    }

    const { count, rows } = await MedicalRecord.findAndCountAll({
      where,
      include: [
        { model: Pet, as: 'pet', attributes: ['id', 'name', 'breed', 'gender'] },
        { model: Doctor, as: 'doctor', attributes: ['id', 'name', 'specialty'] }
      ],
      order: [['recordDate', 'DESC'], ['createdAt', 'DESC']],
      limit: parseInt(pageSize),
      offset: parseInt(offset)
    });

    res.json({
      success: true,
      data: {
        list: rows,
        total: count,
        page: parseInt(page),
        pageSize: parseInt(pageSize)
      }
    });
  } catch (error) {
    console.error('获取病历列表错误:', error);
    sendErrorResponse(res, error);
  }
});

// 获取单条病历详情
router.get('/medical-records/:id', authMiddleware, async (req, res) => {
  try {
    if (req.user.role !== 'owner') {
      return res.status(403).json(PermissionError('权限不足'));
    }

    const { id } = req.params;
    const record = await MedicalRecord.findOne({
      where: { id, ownerId: req.user.id },
      include: [
        { model: Pet, as: 'pet' },
        { model: Doctor, as: 'doctor', attributes: ['id', 'name', 'specialty', 'phone'] },
        { model: Appointment, as: 'appointment' },
        { 
          model: Prescription, 
          as: 'prescriptions',
          include: [{ model: PrescriptionItem, as: 'items' }]
        }
      ]
    });

    if (!record) {
      return res.status(404).json(NotFoundError('病历不存在或无权访问'));
    }

    res.json({
      success: true,
      data: record
    });
  } catch (error) {
    console.error('获取病历详情错误:', error);
    sendErrorResponse(res, error);
  }
});

// 处方管理 - 宠主端

// 获取宠主的处方列表
router.get('/prescriptions', authMiddleware, async (req, res) => {
  try {
    if (req.user.role !== 'owner') {
      return res.status(403).json(PermissionError('权限不足'));
    }

    const { page = 1, pageSize = 10, status, petId } = req.query;
    const offset = (page - 1) * pageSize;

    const where = { ownerId: req.user.id };
    if (status) where.status = status;
    if (petId) {
      const petResult = await verifyPetOwnership(petId, req.user.id);
      if (!petResult.valid) {
        return res.status(403).json(PermissionError(petResult.error));
      }
      where.petId = petId;
    }

    const { count, rows } = await Prescription.findAndCountAll({
      where,
      include: [
        { model: Pet, as: 'pet', attributes: ['id', 'name', 'breed'] },
        { model: Doctor, as: 'doctor', attributes: ['id', 'name', 'specialty'] },
        { model: PrescriptionItem, as: 'items' }
      ],
      order: [['createdAt', 'DESC']],
      limit: parseInt(pageSize),
      offset: parseInt(offset)
    });

    res.json({
      success: true,
      data: {
        list: rows,
        total: count,
        page: parseInt(page),
        pageSize: parseInt(pageSize)
      }
    });
  } catch (error) {
    console.error('获取处方列表错误:', error);
    sendErrorResponse(res, error);
  }
});

// 获取处方详情
router.get('/prescriptions/:id', authMiddleware, async (req, res) => {
  try {
    if (req.user.role !== 'owner') {
      return res.status(403).json(PermissionError('权限不足'));
    }

    const { id } = req.params;
    const prescription = await Prescription.findOne({
      where: { id, ownerId: req.user.id },
      include: [
        { model: Pet, as: 'pet' },
        { model: Doctor, as: 'doctor', attributes: ['id', 'name', 'specialty'] },
        { model: MedicalRecord, as: 'medicalRecord' },
        { model: PrescriptionItem, as: 'items' }
      ]
    });

    if (!prescription) {
      return res.status(404).json(NotFoundError('处方不存在或无权访问'));
    }

    res.json({
      success: true,
      data: prescription
    });
  } catch (error) {
    console.error('获取处方详情错误:', error);
    sendErrorResponse(res, error);
  }
});

// 预约时段选择

// 获取医生的可预约时段
router.get('/doctors/:doctorId/time-slots', authMiddleware, async (req, res) => {
  try {
    if (req.user.role !== 'owner') {
      return res.status(403).json(PermissionError('权限不足'));
    }

    const { doctorId } = req.params;
    const { date, startDate, endDate } = req.query;
    
    const doctor = await Doctor.findByPk(doctorId);
    if (!doctor) {
      return res.status(404).json(NotFoundError('医生不存在'));
    }

    const where = { doctorId, status: '可预约' };
    
    if (date) {
      where.date = date;
    } else if (startDate && endDate) {
      where.date = { [Op.between]: [startDate, endDate] };
    } else {
      const today = new Date();
      const nextWeek = new Date(today.getTime() + 7 * 24 * 60 * 60 * 1000);
      where.date = { 
        [Op.between]: [
          today.toISOString().slice(0, 10),
          nextWeek.toISOString().slice(0, 10)
        ]
      };
    }

    const slots = await TimeSlot.findAll({
      where,
      order: [['date', 'ASC'], ['startTime', 'ASC']]
    });

    const availableSlots = slots
      .filter(slot => slot.currentAppointments < slot.maxAppointments)
      .map(slot => ({
        ...slot.toJSON(),
        remainingSlots: slot.maxAppointments - slot.currentAppointments
      }));

    res.json({
      success: true,
      data: availableSlots
    });
  } catch (error) {
    console.error('获取可预约时段错误:', error);
    sendErrorResponse(res, error);
  }
});

// 预约时段（带超卖防护）
router.post('/appointments-with-slot', authMiddleware, async (req, res) => {
  const transaction = await sequelize.transaction();
  
  try {
    if (req.user.role !== 'owner') {
      await transaction.rollback();
      return res.status(403).json(PermissionError('权限不足'));
    }

    const {
      doctorId,
      petId,
      timeSlotId,
      appointmentDate,
      appointmentTime,
      reason
    } = req.body;

    if (!doctorId || !petId || !timeSlotId) {
      await transaction.rollback();
      return res.status(400).json({
        success: false,
        code: ErrorCodes.VALIDATION_ERROR,
        message: '缺少必填字段'
      });
    }

    const petResult = await verifyPetOwnership(petId, req.user.id);
    if (!petResult.valid) {
      await transaction.rollback();
      return res.status(403).json(PermissionError(petResult.error));
    }

    const doctor = await Doctor.findByPk(doctorId);
    if (!doctor) {
      await transaction.rollback();
      return res.status(404).json(NotFoundError('医生不存在'));
    }

    const timeSlot = await TimeSlot.findOne({
      where: { 
        id: timeSlotId, 
        doctorId,
        status: '可预约'
      },
      lock: transaction.LOCK.UPDATE,
      transaction
    });

    if (!timeSlot) {
      await transaction.rollback();
      return res.status(404).json(NotFoundError('时段不存在或已关闭'));
    }

    if (timeSlot.currentAppointments >= timeSlot.maxAppointments) {
      await transaction.rollback();
      return res.status(400).json({
        success: false,
        code: 'SLOT_FULL',
        message: '该时段预约已满'
      });
    }

    const existingAppointment = await Appointment.findOne({
      where: {
        ownerId: req.user.id,
        doctorId,
        timeSlotId,
        appointmentDate: timeSlot.date,
        appointmentTime: timeSlot.startTime,
        status: { [Op.notIn]: ['已取消', '已完成'] }
      },
      transaction
    });

    if (existingAppointment) {
      await transaction.rollback();
      return res.status(400).json({
        success: false,
        code: 'DUPLICATE_APPOINTMENT',
        message: '您已预约该时段'
      });
    }

    const appointment = await Appointment.create({
      ownerId: req.user.id,
      doctorId,
      petId,
      timeSlotId,
      appointmentDate: appointmentDate || timeSlot.date,
      appointmentTime: appointmentTime || timeSlot.startTime,
      reason,
      status: '待确认'
    }, { transaction });

    await TimeSlot.increment(
      'currentAppointments', 
      { 
        where: { id: timeSlotId },
        transaction
      }
    );

    const pet = await Pet.findByPk(petId);
    const owner = await Owner.findByPk(req.user.id);

    await NotificationLog.create({
      ownerId: req.user.id,
      doctorId,
      appointmentId: appointment.id,
      notificationType: '预约提醒',
      title: '预约成功提醒',
      content: `您已成功预约 ${doctor.name} 医生在 ${timeSlot.date} ${timeSlot.startTime} 的时段，宠物：${pet?.name || '未知'}。`,
      sendChannel: '站内信',
      targetPhone: owner?.phone,
      scheduledTime: new Date(),
      status: '已发送',
      sendTime: new Date()
    }, { transaction });

    await transaction.commit();

    res.status(201).json({
      success: true,
      message: '预约成功',
      data: {
        appointment,
        timeSlot: {
          id: timeSlot.id,
          date: timeSlot.date,
          startTime: timeSlot.startTime,
          endTime: timeSlot.endTime
        }
      }
    });
  } catch (error) {
    await transaction.rollback();
    console.error('创建预约错误:', error);
    sendErrorResponse(res, error);
  }
});

// 疫苗记录 - 宠主端

// 获取宠主的疫苗记录列表
router.get('/vaccine-records', authMiddleware, async (req, res) => {
  try {
    if (req.user.role !== 'owner') {
      return res.status(403).json(PermissionError('权限不足'));
    }

    const { petId, status } = req.query;
    const where = { ownerId: req.user.id };
    
    if (petId) {
      const petResult = await verifyPetOwnership(petId, req.user.id);
      if (!petResult.valid) {
        return res.status(403).json(PermissionError(petResult.error));
      }
      where.petId = petId;
    }
    if (status) where.status = status;

    const records = await VaccineRecord.findAll({
      where,
      include: [
        { model: Pet, as: 'pet', attributes: ['id', 'name', 'breed', 'gender'] }
      ],
      order: [['vaccinationDate', 'DESC']]
    });

    const today = new Date().toISOString().slice(0, 10);
    const recordsWithStatus = records.map(r => {
      const record = r.toJSON();
      if (record.nextDueDate && record.nextDueDate < today) {
        record.status = '已过期';
      }
      return record;
    });

    res.json({
      success: true,
      data: recordsWithStatus
    });
  } catch (error) {
    console.error('获取疫苗记录错误:', error);
    sendErrorResponse(res, error);
  }
});

// 获取即将到期的疫苗提醒
router.get('/vaccine-reminders', authMiddleware, async (req, res) => {
  try {
    if (req.user.role !== 'owner') {
      return res.status(403).json(PermissionError('权限不足'));
    }

    const today = new Date();
    const next30Days = new Date(today.getTime() + 30 * 24 * 60 * 60 * 1000);

    const records = await VaccineRecord.findAll({
      where: {
        ownerId: req.user.id,
        nextDueDate: {
          [Op.between]: [
            today.toISOString().slice(0, 10),
            next30Days.toISOString().slice(0, 10)
          ]
        }
      },
      include: [
        { model: Pet, as: 'pet', attributes: ['id', 'name', 'breed'] }
      ],
      order: [['nextDueDate', 'ASC']]
    });

    const pendingNotifications = await NotificationLog.findAll({
      where: {
        ownerId: req.user.id,
        notificationType: '疫苗提醒',
        status: { [Op.in]: ['待发送', '发送中'] }
      }
    });

    res.json({
      success: true,
      data: {
        upcomingVaccines: records,
        pendingNotifications: pendingNotifications.length
      }
    });
  } catch (error) {
    console.error('获取疫苗提醒错误:', error);
    sendErrorResponse(res, error);
  }
});

// 留言评价 - 宠主端

// 获取评价列表（公开）
router.get('/reviews', async (req, res) => {
  try {
    const { page = 1, pageSize = 10, doctorId, rating } = req.query;
    const offset = (page - 1) * pageSize;

    const where = { status: '已发布' };
    if (doctorId) where.doctorId = doctorId;
    if (rating) where.rating = rating;

    const { count, rows } = await Review.findAndCountAll({
      where,
      include: [
        { model: Doctor, as: 'doctor', attributes: ['id', 'name', 'specialty'] }
      ],
      order: [['createdAt', 'DESC']],
      limit: parseInt(pageSize),
      offset: parseInt(offset)
    });

    const stats = await Review.findAll({
      where: { status: '已发布' },
      attributes: [
        'rating',
        [sequelize.fn('COUNT', sequelize.col('id')), 'count']
      ],
      group: ['rating']
    });

    const totalReviews = await Review.count({ where: { status: '已发布' } });
    const avgRatingResult = await Review.findOne({
      where: { status: '已发布' },
      attributes: [[sequelize.fn('AVG', sequelize.col('rating')), 'avgRating']]
    });

    res.json({
      success: true,
      data: {
        list: rows,
        total: count,
        page: parseInt(page),
        pageSize: parseInt(pageSize),
        stats: {
          totalReviews,
          avgRating: parseFloat(avgRatingResult.toJSON().avgRating) || 0,
          distribution: stats
        }
      }
    });
  } catch (error) {
    console.error('获取评价列表错误:', error);
    sendErrorResponse(res, error);
  }
});

// 获取我的评价
router.get('/my-reviews', authMiddleware, async (req, res) => {
  try {
    if (req.user.role !== 'owner') {
      return res.status(403).json(PermissionError('权限不足'));
    }

    const reviews = await Review.findAll({
      where: { ownerId: req.user.id },
      include: [
        { model: Doctor, as: 'doctor', attributes: ['id', 'name', 'specialty'] }
      ],
      order: [['createdAt', 'DESC']]
    });

    res.json({
      success: true,
      data: reviews
    });
  } catch (error) {
    console.error('获取我的评价错误:', error);
    sendErrorResponse(res, error);
  }
});

// 提交评价（带敏感词过滤）
router.post('/reviews', authMiddleware, async (req, res) => {
  const transaction = await sequelize.transaction();
  
  try {
    if (req.user.role !== 'owner') {
      await transaction.rollback();
      return res.status(403).json(PermissionError('权限不足'));
    }

    const {
      appointmentId,
      doctorId,
      isAnonymous,
      displayName,
      rating,
      serviceType,
      content,
      images
    } = req.body;

    if (!rating || rating < 1 || rating > 5) {
      await transaction.rollback();
      return res.status(400).json({
        success: false,
        code: ErrorCodes.VALIDATION_ERROR,
        message: '评分必须在1-5之间'
      });
    }

    if (!content || content.trim() === '') {
      await transaction.rollback();
      return res.status(400).json({
        success: false,
        code: ErrorCodes.VALIDATION_ERROR,
        message: '评价内容不能为空'
      });
    }

    if (containsSensitiveWords(content)) {
      await transaction.rollback();
      const sensitiveWords = getSensitiveWords(content);
      return res.status(400).json({
        success: false,
        code: 'CONTENT_VIOLATION',
        message: '评价内容包含违规词汇，无法发布'
      });
    }

    if (doctorId) {
      const doctor = await Doctor.findByPk(doctorId);
      if (!doctor) {
        await transaction.rollback();
        return res.status(404).json(NotFoundError('医生不存在'));
      }
    }

    if (appointmentId) {
      const appointment = await Appointment.findOne({
        where: { id: appointmentId, ownerId: req.user.id }
      });
      if (!appointment) {
        await transaction.rollback();
        return res.status(403).json(PermissionError('无权评价该预约'));
      }
    }

    const owner = await Owner.findByPk(req.user.id);
    
    const filteredContent = filterSensitiveWords(content);
    
    const review = await Review.create({
      ownerId: isAnonymous ? null : req.user.id,
      appointmentId,
      doctorId,
      isAnonymous: isAnonymous || false,
      displayName: isAnonymous ? null : (displayName || owner?.name),
      rating,
      serviceType,
      content: filteredContent,
      images: images ? JSON.stringify(images) : null,
      status: '已发布'
    }, { transaction });

    await transaction.commit();

    res.status(201).json({
      success: true,
      message: '评价提交成功',
      data: review
    });
  } catch (error) {
    await transaction.rollback();
    console.error('提交评价错误:', error);
    sendErrorResponse(res, error);
  }
});

// 点赞评价
router.post('/reviews/:id/like', authMiddleware, async (req, res) => {
  const transaction = await sequelize.transaction();
  
  try {
    const { id } = req.params;

    const review = await Review.findByPk(id, { 
      lock: transaction.LOCK.UPDATE,
      transaction 
    });
    
    if (!review) {
      await transaction.rollback();
      return res.status(404).json(NotFoundError('评价不存在'));
    }

    await review.increment('likeCount', { transaction });
    await review.reload({ transaction });

    await transaction.commit();

    res.json({
      success: true,
      message: '点赞成功',
      data: { likeCount: review.likeCount }
    });
  } catch (error) {
    await transaction.rollback();
    console.error('点赞评价错误:', error);
    sendErrorResponse(res, error);
  }
});

module.exports = router;
