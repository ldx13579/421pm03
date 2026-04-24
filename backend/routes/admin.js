const express = require('express');
const router = express.Router();
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { sequelize, Admin, Owner, Doctor, Pet, Appointment, Consultation } = require('../models');
const authMiddleware = require('../middleware/auth');
const { 
  ErrorCodes,
  sendErrorResponse
} = require('../utils/validators');

router.post('/login', async (req, res) => {
  try {
    const { username, password } = req.body;

    if (!username || !password) {
      return res.status(400).json({
        success: false,
        code: ErrorCodes.VALIDATION_ERROR,
        message: '用户名和密码不能为空'
      });
    }

    const admin = await Admin.findOne({ where: { username } });
    if (!admin) {
      return res.status(404).json({
        success: false,
        code: ErrorCodes.NOT_FOUND,
        message: '管理员不存在'
      });
    }

    const isMatch = await bcrypt.compare(password, admin.password);
    if (!isMatch) {
      return res.status(400).json({
        success: false,
        code: ErrorCodes.AUTHENTICATION_ERROR,
        message: '密码错误'
      });
    }

    const token = jwt.sign(
      { id: admin.id, username: admin.username, role: 'admin' },
      process.env.JWT_SECRET,
      { expiresIn: '24h' }
    );

    res.json({
      success: true,
      message: '登录成功',
      data: {
        token,
        user: {
          id: admin.id,
          username: admin.username,
          name: admin.name
        }
      }
    });
  } catch (error) {
    console.error('登录错误:', error);
    sendErrorResponse(res, error);
  }
});

router.get('/profile', authMiddleware, async (req, res) => {
  try {
    if (req.user.role !== 'admin') {
      return res.status(403).json({
        success: false,
        message: '权限不足'
      });
    }

    const admin = await Admin.findByPk(req.user.id, {
      attributes: { exclude: ['password'] }
    });

    if (!admin) {
      return res.status(404).json({
        success: false,
        message: '管理员不存在'
      });
    }

    res.json({
      success: true,
      data: admin
    });
  } catch (error) {
    console.error('获取个人信息错误:', error);
    sendErrorResponse(res, error);
  }
});

router.get('/stats', authMiddleware, async (req, res) => {
  try {
    if (req.user.role !== 'admin') {
      return res.status(403).json({
        success: false,
        message: '权限不足'
      });
    }

    const ownerCount = await Owner.count();
    const doctorCount = await Doctor.count();
    const petCount = await Pet.count();
    const appointmentCount = await Appointment.count();
    const consultationCount = await Consultation.count();

    res.json({
      success: true,
      data: {
        ownerCount,
        doctorCount,
        petCount,
        appointmentCount,
        consultationCount
      }
    });
  } catch (error) {
    console.error('获取统计数据错误:', error);
    sendErrorResponse(res, error);
  }
});

router.get('/owners', authMiddleware, async (req, res) => {
  try {
    if (req.user.role !== 'admin') {
      return res.status(403).json({
        success: false,
        message: '权限不足'
      });
    }

    const owners = await Owner.findAll({
      attributes: { exclude: ['password'] },
      include: [{ model: Pet, as: 'pets' }],
      order: [['createdAt', 'DESC']]
    });

    res.json({
      success: true,
      data: owners
    });
  } catch (error) {
    console.error('获取宠主列表错误:', error);
    sendErrorResponse(res, error);
  }
});

router.delete('/owners/:id', authMiddleware, async (req, res) => {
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
    const owner = await Owner.findByPk(id, { transaction });

    if (!owner) {
      await transaction.rollback();
      return res.status(404).json({
        success: false,
        code: ErrorCodes.NOT_FOUND,
        message: '宠主不存在'
      });
    }

    await Appointment.destroy({ where: { ownerId: id }, transaction });
    await Consultation.destroy({ where: { ownerId: id }, transaction });
    await Pet.destroy({ where: { ownerId: id }, transaction });
    await owner.destroy({ transaction });

    await transaction.commit();

    res.json({
      success: true,
      message: '宠主删除成功'
    });
  } catch (error) {
    await transaction.rollback();
    console.error('删除宠主错误:', error);
    sendErrorResponse(res, error);
  }
});

router.get('/doctors', authMiddleware, async (req, res) => {
  try {
    if (req.user.role !== 'admin') {
      return res.status(403).json({
        success: false,
        message: '权限不足'
      });
    }

    const doctors = await Doctor.findAll({
      attributes: { exclude: ['password'] },
      order: [['createdAt', 'DESC']]
    });

    res.json({
      success: true,
      data: doctors
    });
  } catch (error) {
    console.error('获取医生列表错误:', error);
    sendErrorResponse(res, error);
  }
});

router.delete('/doctors/:id', authMiddleware, async (req, res) => {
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
    const doctor = await Doctor.findByPk(id, { transaction });

    if (!doctor) {
      await transaction.rollback();
      return res.status(404).json({
        success: false,
        code: ErrorCodes.NOT_FOUND,
        message: '医生不存在'
      });
    }

    await Appointment.destroy({ where: { doctorId: id }, transaction });
    await Consultation.destroy({ where: { doctorId: id }, transaction });
    await doctor.destroy({ transaction });

    await transaction.commit();

    res.json({
      success: true,
      message: '医生删除成功'
    });
  } catch (error) {
    await transaction.rollback();
    console.error('删除医生错误:', error);
    sendErrorResponse(res, error);
  }
});

router.get('/pets', authMiddleware, async (req, res) => {
  try {
    if (req.user.role !== 'admin') {
      return res.status(403).json({
        success: false,
        message: '权限不足'
      });
    }

    const pets = await Pet.findAll({
      include: [{ model: Owner, as: 'owner', attributes: { exclude: ['password'] } }],
      order: [['createdAt', 'DESC']]
    });

    res.json({
      success: true,
      data: pets
    });
  } catch (error) {
    console.error('获取宠物列表错误:', error);
    sendErrorResponse(res, error);
  }
});

router.delete('/pets/:id', authMiddleware, async (req, res) => {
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
    const pet = await Pet.findByPk(id, { transaction });

    if (!pet) {
      await transaction.rollback();
      return res.status(404).json({
        success: false,
        code: ErrorCodes.NOT_FOUND,
        message: '宠物不存在'
      });
    }

    await Appointment.destroy({ where: { petId: id }, transaction });
    await Consultation.destroy({ where: { petId: id }, transaction });
    await pet.destroy({ transaction });

    await transaction.commit();

    res.json({
      success: true,
      message: '宠物删除成功'
    });
  } catch (error) {
    await transaction.rollback();
    console.error('删除宠物错误:', error);
    sendErrorResponse(res, error);
  }
});

router.get('/appointments', authMiddleware, async (req, res) => {
  try {
    if (req.user.role !== 'admin') {
      return res.status(403).json({
        success: false,
        message: '权限不足'
      });
    }

    const appointments = await Appointment.findAll({
      include: [
        { model: Owner, as: 'owner', attributes: { exclude: ['password'] } },
        { model: Doctor, as: 'doctor', attributes: { exclude: ['password'] } },
        { model: Pet, as: 'pet' }
      ],
      order: [['appointmentDate', 'DESC'], ['appointmentTime', 'DESC']]
    });

    res.json({
      success: true,
      data: appointments
    });
  } catch (error) {
    console.error('获取预约列表错误:', error);
    sendErrorResponse(res, error);
  }
});

router.get('/consultations', authMiddleware, async (req, res) => {
  try {
    if (req.user.role !== 'admin') {
      return res.status(403).json({
        success: false,
        message: '权限不足'
      });
    }

    const consultations = await Consultation.findAll({
      include: [
        { model: Owner, as: 'owner', attributes: { exclude: ['password'] } },
        { model: Doctor, as: 'doctor', attributes: { exclude: ['password'] } },
        { model: Pet, as: 'pet' }
      ],
      order: [['createdAt', 'DESC']]
    });

    res.json({
      success: true,
      data: consultations
    });
  } catch (error) {
    console.error('获取咨询列表错误:', error);
    sendErrorResponse(res, error);
  }
});

module.exports = router;
