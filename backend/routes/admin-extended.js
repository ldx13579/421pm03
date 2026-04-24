const express = require('express');
const router = express.Router();
const { Op } = require('sequelize');
const { sequelize, MedicalRecord, Prescription, PrescriptionItem, Appointment, Owner, Doctor, Pet, TimeSlot, VaccineRecord, Review, NotificationLog } = require('../models');
const authMiddleware = require('../middleware/auth');
const { filterSensitiveWords, containsSensitiveWords } = require('../utils/sensitiveWords');
const { ErrorCodes, sendErrorResponse } = require('../utils/validators');

// 疫苗记录管理 - 管理员/医生端

// 获取疫苗记录列表
router.get('/vaccine-records', authMiddleware, async (req, res) => {
  try {
    if (req.user.role !== 'admin' && req.user.role !== 'doctor') {
      return res.status(403).json({
        success: false,
        code: ErrorCodes.AUTHORIZATION_ERROR,
        message: '权限不足'
      });
    }

    const { page = 1, pageSize = 10, petId, ownerId, status } = req.query;
    const offset = (page - 1) * pageSize;

    const where = {};
    if (petId) where.petId = petId;
    if (ownerId) where.ownerId = ownerId;
    if (status) where.status = status;

    const { count, rows } = await VaccineRecord.findAndCountAll({
      where,
      include: [
        { model: Pet, as: 'pet', attributes: ['id', 'name', 'breed', 'gender'] },
        { model: Owner, as: 'owner', attributes: ['id', 'name', 'phone'] }
      ],
      order: [['vaccinationDate', 'DESC']],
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
    console.error('获取疫苗记录错误:', error);
    sendErrorResponse(res, error);
  }
});

// 创建疫苗记录
router.post('/vaccine-records', authMiddleware, async (req, res) => {
  const transaction = await sequelize.transaction();
  
  try {
    if (req.user.role !== 'admin' && req.user.role !== 'doctor') {
      await transaction.rollback();
      return res.status(403).json({
        success: false,
        code: ErrorCodes.AUTHORIZATION_ERROR,
        message: '权限不足'
      });
    }

    const {
      petId,
      ownerId,
      vaccineName,
      vaccineType,
      manufacturer,
      batchNo,
      vaccinationDate,
      validMonths,
      vetName,
      notes
    } = req.body;

    if (!petId || !ownerId || !vaccineName || !vaccinationDate) {
      await transaction.rollback();
      return res.status(400).json({
        success: false,
        code: ErrorCodes.VALIDATION_ERROR,
        message: '缺少必填字段'
      });
    }

    const pet = await Pet.findOne({ 
      where: { id: petId, ownerId },
      transaction
    });
    if (!pet) {
      await transaction.rollback();
      return res.status(404).json({
        success: false,
        code: ErrorCodes.NOT_FOUND,
        message: '宠物不存在或不属于该宠主'
      });
    }

    const owner = await Owner.findByPk(ownerId, { transaction });
    if (!owner) {
      await transaction.rollback();
      return res.status(404).json({
        success: false,
        code: ErrorCodes.NOT_FOUND,
        message: '宠主不存在'
      });
    }

    if (notes && containsSensitiveWords(notes)) {
      await transaction.rollback();
      return res.status(400).json({
        success: false,
        code: 'CONTENT_VIOLATION',
        message: '备注内容包含违规词汇'
      });
    }

    const nextDueDate = new Date(vaccinationDate);
    nextDueDate.setMonth(nextDueDate.getMonth() + (validMonths || 12));

    const record = await VaccineRecord.create({
      petId,
      ownerId,
      vaccineName,
      vaccineType,
      manufacturer,
      batchNo,
      vaccinationDate,
      nextDueDate: nextDueDate.toISOString().slice(0, 10),
      validMonths: validMonths || 12,
      vetName: vetName || (req.user.role === 'doctor' ? req.user.username : null),
      status: '已接种',
      reminderSent: false,
      notes: notes ? filterSensitiveWords(notes) : null
    }, { transaction });

    const scheduledReminderDate = new Date(nextDueDate);
    scheduledReminderDate.setDate(scheduledReminderDate.getDate() - 3);

    await NotificationLog.create({
      ownerId,
      vaccineRecordId: record.id,
      notificationType: '疫苗提醒',
      title: '疫苗接种提醒',
      content: `您的宠物 ${pet.name} 的 ${vaccineName} 疫苗接种时间即将到来，接种日期：${nextDueDate.toISOString().slice(0, 10)}。`,
      sendChannel: '站内信',
      targetPhone: owner.phone,
      scheduledTime: scheduledReminderDate,
      status: '待发送',
      retryCount: 0,
      maxRetry: 3
    }, { transaction });

    await transaction.commit();

    res.status(201).json({
      success: true,
      message: '疫苗记录创建成功，已安排提醒',
      data: record
    });
  } catch (error) {
    await transaction.rollback();
    console.error('创建疫苗记录错误:', error);
    sendErrorResponse(res, error);
  }
});

// 更新疫苗记录
router.put('/vaccine-records/:id', authMiddleware, async (req, res) => {
  const transaction = await sequelize.transaction();
  
  try {
    if (req.user.role !== 'admin' && req.user.role !== 'doctor') {
      await transaction.rollback();
      return res.status(403).json({
        success: false,
        code: ErrorCodes.AUTHORIZATION_ERROR,
        message: '权限不足'
      });
    }

    const { id } = req.params;
    const {
      vaccineName,
      vaccineType,
      manufacturer,
      batchNo,
      vaccinationDate,
      validMonths,
      vetName,
      notes,
      status
    } = req.body;

    const record = await VaccineRecord.findByPk(id, { transaction });
    if (!record) {
      await transaction.rollback();
      return res.status(404).json({
        success: false,
        code: ErrorCodes.NOT_FOUND,
        message: '疫苗记录不存在'
      });
    }

    if (notes && containsSensitiveWords(notes)) {
      await transaction.rollback();
      return res.status(400).json({
        success: false,
        code: 'CONTENT_VIOLATION',
        message: '备注内容包含违规词汇'
      });
    }

    const updateData = {
      vaccineName,
      vaccineType,
      manufacturer,
      batchNo,
      vetName,
      notes: notes ? filterSensitiveWords(notes) : null,
      status
    };

    let nextDueDateChanged = false;
    let newNextDueDate = null;

    if (vaccinationDate) {
      updateData.vaccinationDate = vaccinationDate;
      const nextDueDate = new Date(vaccinationDate);
      nextDueDate.setMonth(nextDueDate.getMonth() + (validMonths || record.validMonths || 12));
      updateData.nextDueDate = nextDueDate.toISOString().slice(0, 10);
      nextDueDateChanged = true;
      newNextDueDate = nextDueDate;
    }

    if (validMonths) {
      updateData.validMonths = validMonths;
      const baseDate = vaccinationDate || record.vaccinationDate;
      const nextDueDate = new Date(baseDate);
      nextDueDate.setMonth(nextDueDate.getMonth() + validMonths);
      updateData.nextDueDate = nextDueDate.toISOString().slice(0, 10);
      nextDueDateChanged = true;
      newNextDueDate = nextDueDate;
    }

    await record.update(updateData, { transaction });

    if (nextDueDateChanged && newNextDueDate) {
      await NotificationLog.update(
        { status: '已取消', errorMessage: '疫苗记录更新，提醒取消' },
        { 
          where: { vaccineRecordId: id, notificationType: '疫苗提醒', status: '待发送' },
          transaction 
        }
      );

      const pet = await Pet.findByPk(record.petId, { transaction });
      const owner = await Owner.findByPk(record.ownerId, { transaction });

      const scheduledReminderDate = new Date(newNextDueDate);
      scheduledReminderDate.setDate(scheduledReminderDate.getDate() - 3);

      await NotificationLog.create({
        ownerId: record.ownerId,
        vaccineRecordId: record.id,
        notificationType: '疫苗提醒',
        title: '疫苗接种提醒',
        content: `您的宠物 ${pet?.name || '宠物'} 的 ${record.vaccineName} 疫苗接种时间更新为：${newNextDueDate.toISOString().slice(0, 10)}。`,
        sendChannel: '站内信',
        targetPhone: owner?.phone,
        scheduledTime: scheduledReminderDate,
        status: '待发送',
        retryCount: 0,
        maxRetry: 3
      }, { transaction });
    }

    await transaction.commit();

    res.json({
      success: true,
      message: '疫苗记录更新成功',
      data: record
    });
  } catch (error) {
    await transaction.rollback();
    console.error('更新疫苗记录错误:', error);
    sendErrorResponse(res, error);
  }
});

// 删除疫苗记录
router.delete('/vaccine-records/:id', authMiddleware, async (req, res) => {
  const transaction = await sequelize.transaction();
  
  try {
    if (req.user.role !== 'admin') {
      await transaction.rollback();
      return res.status(403).json({
        success: false,
        code: ErrorCodes.AUTHORIZATION_ERROR,
        message: '权限不足'
      });
    }

    const { id } = req.params;
    const record = await VaccineRecord.findByPk(id, { transaction });

    if (!record) {
      await transaction.rollback();
      return res.status(404).json({
        success: false,
        code: ErrorCodes.NOT_FOUND,
        message: '疫苗记录不存在'
      });
    }

    await NotificationLog.update(
      { status: '已取消', errorMessage: '关联疫苗记录已删除' },
      { 
        where: { vaccineRecordId: id, status: { [Op.notIn]: ['已发送', '已取消'] } },
        transaction 
      }
    );

    await record.destroy({ transaction });

    await transaction.commit();

    res.json({
      success: true,
      message: '疫苗记录删除成功'
    });
  } catch (error) {
    await transaction.rollback();
    console.error('删除疫苗记录错误:', error);
    sendErrorResponse(res, error);
  }
});

// 评价管理 - 管理员端

// 获取所有评价（含审核功能）
router.get('/reviews', authMiddleware, async (req, res) => {
  try {
    if (req.user.role !== 'admin') {
      return res.status(403).json({
        success: false,
        code: ErrorCodes.AUTHORIZATION_ERROR,
        message: '权限不足'
      });
    }

    const { page = 1, pageSize = 10, status, doctorId, rating } = req.query;
    const offset = (page - 1) * pageSize;

    const where = {};
    if (status) where.status = status;
    if (doctorId) where.doctorId = doctorId;
    if (rating) where.rating = rating;

    const { count, rows } = await Review.findAndCountAll({
      where,
      include: [
        { model: Doctor, as: 'doctor', attributes: ['id', 'name', 'specialty'] },
        { model: Owner, as: 'owner', attributes: ['id', 'name', 'phone'] }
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
    console.error('获取评价列表错误:', error);
    sendErrorResponse(res, error);
  }
});

// 回复评价
router.put('/reviews/:id/reply', authMiddleware, async (req, res) => {
  const transaction = await sequelize.transaction();
  
  try {
    if (req.user.role !== 'admin') {
      await transaction.rollback();
      return res.status(403).json({
        success: false,
        code: ErrorCodes.AUTHORIZATION_ERROR,
        message: '权限不足'
      });
    }

    const { id } = req.params;
    const { reply } = req.body;

    if (!reply || reply.trim() === '') {
      await transaction.rollback();
      return res.status(400).json({
        success: false,
        code: ErrorCodes.VALIDATION_ERROR,
        message: '回复内容不能为空'
      });
    }

    if (containsSensitiveWords(reply)) {
      await transaction.rollback();
      return res.status(400).json({
        success: false,
        code: 'CONTENT_VIOLATION',
        message: '回复内容包含违规词汇'
      });
    }

    const review = await Review.findByPk(id, { transaction });
    if (!review) {
      await transaction.rollback();
      return res.status(404).json({
        success: false,
        code: ErrorCodes.NOT_FOUND,
        message: '评价不存在'
      });
    }

    await review.update({
      reply: filterSensitiveWords(reply),
      replyAt: new Date()
    }, { transaction });

    await transaction.commit();

    res.json({
      success: true,
      message: '回复成功',
      data: review
    });
  } catch (error) {
    await transaction.rollback();
    console.error('回复评价错误:', error);
    sendErrorResponse(res, error);
  }
});

// 更新评价状态（审核/隐藏）
router.put('/reviews/:id/status', authMiddleware, async (req, res) => {
  const transaction = await sequelize.transaction();
  
  try {
    if (req.user.role !== 'admin') {
      await transaction.rollback();
      return res.status(403).json({
        success: false,
        code: ErrorCodes.AUTHORIZATION_ERROR,
        message: '权限不足'
      });
    }

    const { id } = req.params;
    const { status } = req.body;

    if (!['待审核', '已发布', '已隐藏'].includes(status)) {
      await transaction.rollback();
      return res.status(400).json({
        success: false,
        code: ErrorCodes.VALIDATION_ERROR,
        message: '无效的状态值'
      });
    }

    const review = await Review.findByPk(id, { transaction });
    if (!review) {
      await transaction.rollback();
      return res.status(404).json({
        success: false,
        code: ErrorCodes.NOT_FOUND,
        message: '评价不存在'
      });
    }

    await review.update({ status }, { transaction });

    await transaction.commit();

    res.json({
      success: true,
      message: '状态更新成功',
      data: review
    });
  } catch (error) {
    await transaction.rollback();
    console.error('更新评价状态错误:', error);
    sendErrorResponse(res, error);
  }
});

// 删除评价
router.delete('/reviews/:id', authMiddleware, async (req, res) => {
  const transaction = await sequelize.transaction();
  
  try {
    if (req.user.role !== 'admin') {
      await transaction.rollback();
      return res.status(403).json({
        success: false,
        code: ErrorCodes.AUTHORIZATION_ERROR,
        message: '权限不足'
      });
    }

    const { id } = req.params;
    const review = await Review.findByPk(id, { transaction });

    if (!review) {
      await transaction.rollback();
      return res.status(404).json({
        success: false,
        code: ErrorCodes.NOT_FOUND,
        message: '评价不存在'
      });
    }

    await review.destroy({ transaction });

    await transaction.commit();

    res.json({
      success: true,
      message: '评价删除成功'
    });
  } catch (error) {
    await transaction.rollback();
    console.error('删除评价错误:', error);
    sendErrorResponse(res, error);
  }
});

// 时段管理 - 管理员端

// 获取所有医生的时段
router.get('/time-slots', authMiddleware, async (req, res) => {
  try {
    if (req.user.role !== 'admin') {
      return res.status(403).json({
        success: false,
        code: ErrorCodes.AUTHORIZATION_ERROR,
        message: '权限不足'
      });
    }

    const { doctorId, date, startDate, endDate } = req.query;
    const where = {};
    if (doctorId) where.doctorId = doctorId;
    
    if (date) {
      where.date = date;
    } else if (startDate && endDate) {
      where.date = { [Op.between]: [startDate, endDate] };
    }

    const slots = await TimeSlot.findAll({
      where,
      include: [
        { model: Doctor, as: 'doctor', attributes: ['id', 'name', 'specialty'] }
      ],
      order: [['date', 'ASC'], ['startTime', 'ASC']]
    });

    const slotsWithStats = slots.map(slot => ({
      ...slot.toJSON(),
      remainingSlots: slot.maxAppointments - slot.currentAppointments,
      isFull: slot.currentAppointments >= slot.maxAppointments
    }));

    res.json({
      success: true,
      data: slotsWithStats
    });
  } catch (error) {
    console.error('获取时段列表错误:', error);
    sendErrorResponse(res, error);
  }
});

// 批量创建时段
router.post('/time-slots/batch', authMiddleware, async (req, res) => {
  const transaction = await sequelize.transaction();
  
  try {
    if (req.user.role !== 'admin') {
      await transaction.rollback();
      return res.status(403).json({
        success: false,
        code: ErrorCodes.AUTHORIZATION_ERROR,
        message: '权限不足'
      });
    }

    const { doctorId, dates, timeSlots, maxAppointments = 5 } = req.body;

    if (!doctorId || !dates || !dates.length || !timeSlots || !timeSlots.length) {
      await transaction.rollback();
      return res.status(400).json({
        success: false,
        code: ErrorCodes.VALIDATION_ERROR,
        message: '缺少必填字段'
      });
    }

    const doctor = await Doctor.findByPk(doctorId, { transaction });
    if (!doctor) {
      await transaction.rollback();
      return res.status(404).json({
        success: false,
        code: ErrorCodes.NOT_FOUND,
        message: '医生不存在'
      });
    }

    const createdSlots = [];

    for (const date of dates) {
      for (const timeSlot of timeSlots) {
        const existingSlot = await TimeSlot.findOne({
          where: {
            doctorId,
            date,
            startTime: timeSlot.startTime
          },
          transaction
        });

        if (!existingSlot) {
          const slot = await TimeSlot.create({
            doctorId,
            date,
            startTime: timeSlot.startTime,
            endTime: timeSlot.endTime,
            maxAppointments,
            currentAppointments: 0,
            status: '可预约'
          }, { transaction });
          createdSlots.push(slot);
        }
      }
    }

    await transaction.commit();

    res.status(201).json({
      success: true,
      message: `成功创建 ${createdSlots.length} 个时段`,
      data: createdSlots
    });
  } catch (error) {
    await transaction.rollback();
    console.error('批量创建时段错误:', error);
    sendErrorResponse(res, error);
  }
});

// 更新时段状态
router.put('/time-slots/:id/status', authMiddleware, async (req, res) => {
  const transaction = await sequelize.transaction();
  
  try {
    if (req.user.role !== 'admin') {
      await transaction.rollback();
      return res.status(403).json({
        success: false,
        code: ErrorCodes.AUTHORIZATION_ERROR,
        message: '权限不足'
      });
    }

    const { id } = req.params;
    const { status } = req.body;

    if (!['可预约', '已关闭', '已满'].includes(status)) {
      await transaction.rollback();
      return res.status(400).json({
        success: false,
        code: ErrorCodes.VALIDATION_ERROR,
        message: '无效的状态值'
      });
    }

    const timeSlot = await TimeSlot.findByPk(id, { transaction });
    if (!timeSlot) {
      await transaction.rollback();
      return res.status(404).json({
        success: false,
        code: ErrorCodes.NOT_FOUND,
        message: '时段不存在'
      });
    }

    await timeSlot.update({ status }, { transaction });

    await transaction.commit();

    res.json({
      success: true,
      message: '时段状态更新成功',
      data: timeSlot
    });
  } catch (error) {
    await transaction.rollback();
    console.error('更新时段状态错误:', error);
    sendErrorResponse(res, error);
  }
});

// 病历和处方的管理视图

// 获取所有病历
router.get('/medical-records', authMiddleware, async (req, res) => {
  try {
    if (req.user.role !== 'admin') {
      return res.status(403).json({
        success: false,
        code: ErrorCodes.AUTHORIZATION_ERROR,
        message: '权限不足'
      });
    }

    const { page = 1, pageSize = 10, doctorId, ownerId, petId, startDate, endDate } = req.query;
    const offset = (page - 1) * pageSize;

    const where = {};
    if (doctorId) where.doctorId = doctorId;
    if (ownerId) where.ownerId = ownerId;
    if (petId) where.petId = petId;
    if (startDate && endDate) {
      where.recordDate = { [Op.between]: [startDate, endDate] };
    }

    const { count, rows } = await MedicalRecord.findAndCountAll({
      where,
      include: [
        { model: Pet, as: 'pet', attributes: ['id', 'name', 'breed'] },
        { model: Owner, as: 'owner', attributes: ['id', 'name', 'phone'] },
        { model: Doctor, as: 'doctor', attributes: ['id', 'name', 'specialty'] }
      ],
      order: [['recordDate', 'DESC']],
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

// 获取所有处方（含结构化明细）
router.get('/prescriptions', authMiddleware, async (req, res) => {
  try {
    if (req.user.role !== 'admin') {
      return res.status(403).json({
        success: false,
        code: ErrorCodes.AUTHORIZATION_ERROR,
        message: '权限不足'
      });
    }

    const { page = 1, pageSize = 10, doctorId, ownerId, status, startDate, endDate } = req.query;
    const offset = (page - 1) * pageSize;

    const where = {};
    if (doctorId) where.doctorId = doctorId;
    if (ownerId) where.ownerId = ownerId;
    if (status) where.status = status;
    if (startDate && endDate) {
      where.createdAt = { [Op.between]: [new Date(startDate), new Date(endDate)] };
    }

    const { count, rows } = await Prescription.findAndCountAll({
      where,
      include: [
        { model: Pet, as: 'pet', attributes: ['id', 'name', 'breed'] },
        { model: Owner, as: 'owner', attributes: ['id', 'name', 'phone'] },
        { model: Doctor, as: 'doctor', attributes: ['id', 'name', 'specialty'] },
        { model: PrescriptionItem, as: 'items' }
      ],
      order: [['createdAt', 'DESC']],
      limit: parseInt(pageSize),
      offset: parseInt(offset)
    });

    const drugStats = await PrescriptionItem.findAll({
      attributes: [
        'drugName',
        'drugType',
        [sequelize.fn('SUM', sequelize.col('quantity')), 'totalQuantity'],
        [sequelize.fn('SUM', sequelize.col('subtotal')), 'totalAmount']
      ],
      group: ['drugName', 'drugType'],
      order: [[sequelize.fn('SUM', sequelize.col('quantity')), 'DESC']],
      limit: 10
    });

    res.json({
      success: true,
      data: {
        list: rows,
        total: count,
        page: parseInt(page),
        pageSize: parseInt(pageSize),
        stats: {
          popularDrugs: drugStats
        }
      }
    });
  } catch (error) {
    console.error('获取处方列表错误:', error);
    sendErrorResponse(res, error);
  }
});

// 获取通知日志
router.get('/notification-logs', authMiddleware, async (req, res) => {
  try {
    if (req.user.role !== 'admin') {
      return res.status(403).json({
        success: false,
        code: ErrorCodes.AUTHORIZATION_ERROR,
        message: '权限不足'
      });
    }

    const { page = 1, pageSize = 20, status, notificationType, ownerId } = req.query;
    const offset = (page - 1) * pageSize;

    const where = {};
    if (status) where.status = status;
    if (notificationType) where.notificationType = notificationType;
    if (ownerId) where.ownerId = ownerId;

    const { count, rows } = await NotificationLog.findAndCountAll({
      where,
      include: [
        { model: Owner, as: 'owner', attributes: ['id', 'name', 'phone'] }
      ],
      order: [['createdAt', 'DESC']],
      limit: parseInt(pageSize),
      offset: parseInt(offset)
    });

    const stats = await NotificationLog.findAll({
      attributes: [
        'status',
        [sequelize.fn('COUNT', sequelize.col('id')), 'count']
      ],
      group: ['status']
    });

    res.json({
      success: true,
      data: {
        list: rows,
        total: count,
        page: parseInt(page),
        pageSize: parseInt(pageSize),
        stats
      }
    });
  } catch (error) {
    console.error('获取通知日志错误:', error);
    sendErrorResponse(res, error);
  }
});

module.exports = router;
