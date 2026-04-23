const express = require('express');
const router = express.Router();
const { sequelize, MedicalRecord, Prescription, Appointment, Owner, Doctor, Pet, TimeSlot, VaccineRecord, Review } = require('../models');
const authMiddleware = require('../middleware/auth');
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
  try {
    if (req.user.role !== 'admin' && req.user.role !== 'doctor') {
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
      return res.status(400).json({
        success: false,
        code: ErrorCodes.VALIDATION_ERROR,
        message: '缺少必填字段'
      });
    }

    const pet = await Pet.findByPk(petId);
    if (!pet) {
      return res.status(404).json({
        success: false,
        code: ErrorCodes.NOT_FOUND,
        message: '宠物不存在'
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
      notes
    });

    res.status(201).json({
      success: true,
      message: '疫苗记录创建成功',
      data: record
    });
  } catch (error) {
    console.error('创建疫苗记录错误:', error);
    sendErrorResponse(res, error);
  }
});

// 更新疫苗记录
router.put('/vaccine-records/:id', authMiddleware, async (req, res) => {
  try {
    if (req.user.role !== 'admin' && req.user.role !== 'doctor') {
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

    const record = await VaccineRecord.findByPk(id);
    if (!record) {
      return res.status(404).json({
        success: false,
        code: ErrorCodes.NOT_FOUND,
        message: '疫苗记录不存在'
      });
    }

    const updateData = {
      vaccineName,
      vaccineType,
      manufacturer,
      batchNo,
      vetName,
      notes,
      status
    };

    if (vaccinationDate) {
      updateData.vaccinationDate = vaccinationDate;
      const nextDueDate = new Date(vaccinationDate);
      nextDueDate.setMonth(nextDueDate.getMonth() + (validMonths || record.validMonths || 12));
      updateData.nextDueDate = nextDueDate.toISOString().slice(0, 10);
    }

    if (validMonths) {
      updateData.validMonths = validMonths;
      const baseDate = vaccinationDate || record.vaccinationDate;
      const nextDueDate = new Date(baseDate);
      nextDueDate.setMonth(nextDueDate.getMonth() + validMonths);
      updateData.nextDueDate = nextDueDate.toISOString().slice(0, 10);
    }

    await record.update(updateData);

    res.json({
      success: true,
      message: '疫苗记录更新成功',
      data: record
    });
  } catch (error) {
    console.error('更新疫苗记录错误:', error);
    sendErrorResponse(res, error);
  }
});

// 删除疫苗记录
router.delete('/vaccine-records/:id', authMiddleware, async (req, res) => {
  try {
    if (req.user.role !== 'admin') {
      return res.status(403).json({
        success: false,
        code: ErrorCodes.AUTHORIZATION_ERROR,
        message: '权限不足'
      });
    }

    const { id } = req.params;
    const record = await VaccineRecord.findByPk(id);

    if (!record) {
      return res.status(404).json({
        success: false,
        code: ErrorCodes.NOT_FOUND,
        message: '疫苗记录不存在'
      });
    }

    await record.destroy();

    res.json({
      success: true,
      message: '疫苗记录删除成功'
    });
  } catch (error) {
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
  try {
    if (req.user.role !== 'admin') {
      return res.status(403).json({
        success: false,
        code: ErrorCodes.AUTHORIZATION_ERROR,
        message: '权限不足'
      });
    }

    const { id } = req.params;
    const { reply } = req.body;

    if (!reply || reply.trim() === '') {
      return res.status(400).json({
        success: false,
        code: ErrorCodes.VALIDATION_ERROR,
        message: '回复内容不能为空'
      });
    }

    const review = await Review.findByPk(id);
    if (!review) {
      return res.status(404).json({
        success: false,
        code: ErrorCodes.NOT_FOUND,
        message: '评价不存在'
      });
    }

    await review.update({
      reply,
      replyAt: new Date()
    });

    res.json({
      success: true,
      message: '回复成功',
      data: review
    });
  } catch (error) {
    console.error('回复评价错误:', error);
    sendErrorResponse(res, error);
  }
});

// 更新评价状态（审核/隐藏）
router.put('/reviews/:id/status', authMiddleware, async (req, res) => {
  try {
    if (req.user.role !== 'admin') {
      return res.status(403).json({
        success: false,
        code: ErrorCodes.AUTHORIZATION_ERROR,
        message: '权限不足'
      });
    }

    const { id } = req.params;
    const { status } = req.body;

    if (!['待审核', '已发布', '已隐藏'].includes(status)) {
      return res.status(400).json({
        success: false,
        code: ErrorCodes.VALIDATION_ERROR,
        message: '无效的状态值'
      });
    }

    const review = await Review.findByPk(id);
    if (!review) {
      return res.status(404).json({
        success: false,
        code: ErrorCodes.NOT_FOUND,
        message: '评价不存在'
      });
    }

    await review.update({ status });

    res.json({
      success: true,
      message: '状态更新成功',
      data: review
    });
  } catch (error) {
    console.error('更新评价状态错误:', error);
    sendErrorResponse(res, error);
  }
});

// 删除评价
router.delete('/reviews/:id', authMiddleware, async (req, res) => {
  try {
    if (req.user.role !== 'admin') {
      return res.status(403).json({
        success: false,
        code: ErrorCodes.AUTHORIZATION_ERROR,
        message: '权限不足'
      });
    }

    const { id } = req.params;
    const review = await Review.findByPk(id);

    if (!review) {
      return res.status(404).json({
        success: false,
        code: ErrorCodes.NOT_FOUND,
        message: '评价不存在'
      });
    }

    await review.destroy();

    res.json({
      success: true,
      message: '评价删除成功'
    });
  } catch (error) {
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
      where.date = { [require('sequelize').Op.between]: [startDate, endDate] };
    }

    const slots = await TimeSlot.findAll({
      where,
      include: [
        { model: Doctor, as: 'doctor', attributes: ['id', 'name', 'specialty'] }
      ],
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
      where.recordDate = { [require('sequelize').Op.between]: [startDate, endDate] };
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

// 获取所有处方
router.get('/prescriptions', authMiddleware, async (req, res) => {
  try {
    if (req.user.role !== 'admin') {
      return res.status(403).json({
        success: false,
        code: ErrorCodes.AUTHORIZATION_ERROR,
        message: '权限不足'
      });
    }

    const { page = 1, pageSize = 10, doctorId, ownerId, status } = req.query;
    const offset = (page - 1) * pageSize;

    const where = {};
    if (doctorId) where.doctorId = doctorId;
    if (ownerId) where.ownerId = ownerId;
    if (status) where.status = status;

    const { count, rows } = await Prescription.findAndCountAll({
      where,
      include: [
        { model: Pet, as: 'pet', attributes: ['id', 'name', 'breed'] },
        { model: Owner, as: 'owner', attributes: ['id', 'name', 'phone'] },
        { model: Doctor, as: 'doctor', attributes: ['id', 'name', 'specialty'] }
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

module.exports = router;
