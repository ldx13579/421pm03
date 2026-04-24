const express = require('express');
const router = express.Router();
const { sequelize, MedicalRecord, Prescription, Appointment, Owner, Doctor, Pet, TimeSlot } = require('../models');
const authMiddleware = require('../middleware/auth');
const { ErrorCodes, sendErrorResponse } = require('../utils/validators');

// 电子病历管理 - 医生端

// 获取医生的病历列表
router.get('/medical-records', authMiddleware, async (req, res) => {
  try {
    if (req.user.role !== 'doctor') {
      return res.status(403).json({
        success: false,
        code: ErrorCodes.AUTHORIZATION_ERROR,
        message: '权限不足'
      });
    }

    const { page = 1, pageSize = 10, petId, ownerId, status } = req.query;
    const offset = (page - 1) * pageSize;

    const where = { doctorId: req.user.id };
    if (petId) where.petId = petId;
    if (ownerId) where.ownerId = ownerId;
    if (status) where.status = status;

    const { count, rows } = await MedicalRecord.findAndCountAll({
      where,
      include: [
        { model: Pet, as: 'pet', attributes: ['id', 'name', 'breed', 'gender'] },
        { model: Owner, as: 'owner', attributes: ['id', 'name', 'phone'] }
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
        pageSize: parseInt(pageSize),
        totalPages: Math.ceil(count / pageSize)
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
    if (req.user.role !== 'doctor') {
      return res.status(403).json({
        success: false,
        code: ErrorCodes.AUTHORIZATION_ERROR,
        message: '权限不足'
      });
    }

    const { id } = req.params;
    const record = await MedicalRecord.findOne({
      where: { id, doctorId: req.user.id },
      include: [
        { model: Pet, as: 'pet' },
        { model: Owner, as: 'owner', attributes: ['id', 'name', 'phone', 'email'] },
        { model: Appointment, as: 'appointment' },
        { model: Prescription, as: 'prescriptions' }
      ]
    });

    if (!record) {
      return res.status(404).json({
        success: false,
        code: ErrorCodes.NOT_FOUND,
        message: '病历不存在'
      });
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

// 创建病历
router.post('/medical-records', authMiddleware, async (req, res) => {
  const transaction = await sequelize.transaction();
  
  try {
    if (req.user.role !== 'doctor') {
      await transaction.rollback();
      return res.status(403).json({
        success: false,
        code: ErrorCodes.AUTHORIZATION_ERROR,
        message: '权限不足'
      });
    }

    const {
      appointmentId,
      petId,
      ownerId,
      recordDate,
      recordTime,
      chiefComplaint,
      presentIllness,
      physicalExam,
      diagnosis,
      diagnosisDetails,
      treatmentPlan,
      totalCost,
      costDetails,
      notes,
      medications
    } = req.body;

    if (!petId || !ownerId || !diagnosis) {
      await transaction.rollback();
      return res.status(400).json({
        success: false,
        code: ErrorCodes.VALIDATION_ERROR,
        message: '缺少必填字段'
      });
    }

    const record = await MedicalRecord.create({
      appointmentId,
      doctorId: req.user.id,
      petId,
      ownerId,
      recordDate: recordDate || new Date().toISOString().slice(0, 10),
      recordTime,
      chiefComplaint,
      presentIllness,
      physicalExam,
      diagnosis,
      diagnosisDetails,
      treatmentPlan,
      totalCost: totalCost || 0,
      costDetails,
      notes,
      status: '已确认'
    }, { transaction });

    if (medications && medications.length > 0) {
      const totalAmount = medications.reduce((sum, m) => sum + (m.price || 0) * (m.quantity || 1), 0);
      
      await Prescription.create({
        medicalRecordId: record.id,
        appointmentId,
        ownerId,
        doctorId: req.user.id,
        petId,
        prescriptionDate: recordDate || new Date().toISOString().slice(0, 10),
        diagnosis,
        medications: JSON.stringify(medications),
        totalAmount,
        status: '已开立'
      }, { transaction });
    }

    await transaction.commit();

    res.status(201).json({
      success: true,
      message: '病历创建成功',
      data: record
    });
  } catch (error) {
    await transaction.rollback();
    console.error('创建病历错误:', error);
    sendErrorResponse(res, error);
  }
});

// 更新病历
router.put('/medical-records/:id', authMiddleware, async (req, res) => {
  const transaction = await sequelize.transaction();
  
  try {
    if (req.user.role !== 'doctor') {
      await transaction.rollback();
      return res.status(403).json({
        success: false,
        code: ErrorCodes.AUTHORIZATION_ERROR,
        message: '权限不足'
      });
    }

    const { id } = req.params;
    const record = await MedicalRecord.findOne({
      where: { id, doctorId: req.user.id }
    }, { transaction });

    if (!record) {
      await transaction.rollback();
      return res.status(404).json({
        success: false,
        code: ErrorCodes.NOT_FOUND,
        message: '病历不存在'
      });
    }

    const {
      chiefComplaint,
      presentIllness,
      physicalExam,
      diagnosis,
      diagnosisDetails,
      treatmentPlan,
      totalCost,
      costDetails,
      notes,
      status
    } = req.body;

    await record.update({
      chiefComplaint,
      presentIllness,
      physicalExam,
      diagnosis,
      diagnosisDetails,
      treatmentPlan,
      totalCost,
      costDetails,
      notes,
      status
    }, { transaction });

    await transaction.commit();

    res.json({
      success: true,
      message: '病历更新成功',
      data: record
    });
  } catch (error) {
    await transaction.rollback();
    console.error('更新病历错误:', error);
    sendErrorResponse(res, error);
  }
});

// 处方管理

// 获取医生的处方列表
router.get('/prescriptions', authMiddleware, async (req, res) => {
  try {
    if (req.user.role !== 'doctor') {
      return res.status(403).json({
        success: false,
        code: ErrorCodes.AUTHORIZATION_ERROR,
        message: '权限不足'
      });
    }

    const { page = 1, pageSize = 10, status, petId } = req.query;
    const offset = (page - 1) * pageSize;

    const where = { doctorId: req.user.id };
    if (status) where.status = status;
    if (petId) where.petId = petId;

    const { count, rows } = await Prescription.findAndCountAll({
      where,
      include: [
        { model: Pet, as: 'pet', attributes: ['id', 'name', 'breed'] },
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
    console.error('获取处方列表错误:', error);
    sendErrorResponse(res, error);
  }
});

// 获取处方详情
router.get('/prescriptions/:id', authMiddleware, async (req, res) => {
  try {
    if (req.user.role !== 'doctor') {
      return res.status(403).json({
        success: false,
        code: ErrorCodes.AUTHORIZATION_ERROR,
        message: '权限不足'
      });
    }

    const { id } = req.params;
    const prescription = await Prescription.findOne({
      where: { id, doctorId: req.user.id },
      include: [
        { model: Pet, as: 'pet' },
        { model: Owner, as: 'owner', attributes: ['id', 'name', 'phone', 'email'] },
        { model: MedicalRecord, as: 'medicalRecord' }
      ]
    });

    if (!prescription) {
      return res.status(404).json({
        success: false,
        code: ErrorCodes.NOT_FOUND,
        message: '处方不存在'
      });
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

// 时段管理

// 获取医生的时段设置
router.get('/time-slots', authMiddleware, async (req, res) => {
  try {
    if (req.user.role !== 'doctor') {
      return res.status(403).json({
        success: false,
        code: ErrorCodes.AUTHORIZATION_ERROR,
        message: '权限不足'
      });
    }

    const { date, startDate, endDate } = req.query;
    const where = { doctorId: req.user.id };
    
    if (date) {
      where.date = date;
    } else if (startDate && endDate) {
      where.date = { [require('sequelize').Op.between]: [startDate, endDate] };
    } else {
      const today = new Date();
      const nextWeek = new Date(today.getTime() + 7 * 24 * 60 * 60 * 1000);
      where.date = { 
        [require('sequelize').Op.between]: [
          today.toISOString().slice(0, 10),
          nextWeek.toISOString().slice(0, 10)
        ]
      };
    }

    const slots = await TimeSlot.findAll({
      where,
      order: [['date', 'ASC'], ['startTime', 'ASC']]
    });

    res.json({
      success: true,
      data: slots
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
    if (req.user.role !== 'doctor') {
      await transaction.rollback();
      return res.status(403).json({
        success: false,
        code: ErrorCodes.AUTHORIZATION_ERROR,
        message: '权限不足'
      });
    }

    const { startDate, endDate, timeSlots, maxAppointments = 5 } = req.body;

    if (!startDate || !endDate || !timeSlots || !Array.isArray(timeSlots)) {
      await transaction.rollback();
      return res.status(400).json({
        success: false,
        code: ErrorCodes.VALIDATION_ERROR,
        message: '请提供有效的日期范围和时段配置'
      });
    }

    const start = new Date(startDate);
    const end = new Date(endDate);
    const slotsToCreate = [];

    for (let d = new Date(start); d <= end; d.setDate(d.getDate() + 1)) {
      const dayOfWeek = d.getDay();
      
      if (dayOfWeek === 0) continue;

      for (const slot of timeSlots) {
        slotsToCreate.push({
          doctorId: req.user.id,
          date: d.toISOString().slice(0, 10),
          startTime: slot.startTime,
          endTime: slot.endTime,
          maxAppointments: slot.maxAppointments || maxAppointments,
          currentAppointments: 0,
          status: '可预约'
        });
      }
    }

    await TimeSlot.bulkCreate(slotsToCreate, { 
      transaction,
      ignoreDuplicates: true
    });

    await transaction.commit();

    res.json({
      success: true,
      message: `成功创建 ${slotsToCreate.length} 个时段`,
      data: { created: slotsToCreate.length }
    });
  } catch (error) {
    await transaction.rollback();
    console.error('批量创建时段错误:', error);
    sendErrorResponse(res, error);
  }
});

// 更新单个时段
router.put('/time-slots/:id', authMiddleware, async (req, res) => {
  try {
    if (req.user.role !== 'doctor') {
      return res.status(403).json({
        success: false,
        code: ErrorCodes.AUTHORIZATION_ERROR,
        message: '权限不足'
      });
    }

    const { id } = req.params;
    const { status, maxAppointments, notes } = req.body;

    const slot = await TimeSlot.findOne({
      where: { id, doctorId: req.user.id }
    });

    if (!slot) {
      return res.status(404).json({
        success: false,
        code: ErrorCodes.NOT_FOUND,
        message: '时段不存在'
      });
    }

    await slot.update({ status, maxAppointments, notes });

    res.json({
      success: true,
      message: '时段更新成功',
      data: slot
    });
  } catch (error) {
    console.error('更新时段错误:', error);
    sendErrorResponse(res, error);
  }
});

// 删除时段
router.delete('/time-slots/:id', authMiddleware, async (req, res) => {
  try {
    if (req.user.role !== 'doctor') {
      return res.status(403).json({
        success: false,
        code: ErrorCodes.AUTHORIZATION_ERROR,
        message: '权限不足'
      });
    }

    const { id } = req.params;
    const slot = await TimeSlot.findOne({
      where: { id, doctorId: req.user.id }
    });

    if (!slot) {
      return res.status(404).json({
        success: false,
        code: ErrorCodes.NOT_FOUND,
        message: '时段不存在'
      });
    }

    if (slot.currentAppointments > 0) {
      return res.status(400).json({
        success: false,
        code: ErrorCodes.VALIDATION_ERROR,
        message: '该时段已有预约，无法删除'
      });
    }

    await slot.destroy();

    res.json({
      success: true,
      message: '时段删除成功'
    });
  } catch (error) {
    console.error('删除时段错误:', error);
    sendErrorResponse(res, error);
  }
});

module.exports = router;
