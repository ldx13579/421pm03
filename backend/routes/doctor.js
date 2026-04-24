const express = require('express');
const router = express.Router();
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { Doctor, Appointment, Consultation, Owner, Pet } = require('../models');
const authMiddleware = require('../middleware/auth');
const { 
  validatePassword, 
  validateUsername, 
  validateEmail, 
  validatePhone,
  ErrorCodes,
  sendErrorResponse
} = require('../utils/validators');

router.post('/register', async (req, res) => {
  try {
    const { username, password, name, phone, email, specialty } = req.body;

    if (!username || !password) {
      return res.status(400).json({
        success: false,
        code: ErrorCodes.VALIDATION_ERROR,
        message: '用户名和密码不能为空'
      });
    }

    const usernameValidation = validateUsername(username);
    if (!usernameValidation.valid) {
      return res.status(400).json({
        success: false,
        code: ErrorCodes.VALIDATION_ERROR,
        message: usernameValidation.errors.join('; ')
      });
    }

    const passwordValidation = validatePassword(password);
    if (!passwordValidation.valid) {
      return res.status(400).json({
        success: false,
        code: ErrorCodes.PASSWORD_WEAK,
        message: passwordValidation.errors.join('; ')
      });
    }

    if (email) {
      const emailValidation = validateEmail(email);
      if (!emailValidation.valid) {
        return res.status(400).json({
          success: false,
          code: ErrorCodes.VALIDATION_ERROR,
          message: emailValidation.errors.join('; ')
        });
      }
    }

    if (phone) {
      const phoneValidation = validatePhone(phone);
      if (!phoneValidation.valid) {
        return res.status(400).json({
          success: false,
          code: ErrorCodes.VALIDATION_ERROR,
          message: phoneValidation.errors.join('; ')
        });
      }
    }

    const existingDoctor = await Doctor.findOne({ where: { username } });
    if (existingDoctor) {
      return res.status(400).json({
        success: false,
        code: ErrorCodes.DUPLICATE_ERROR,
        message: '用户名已存在'
      });
    }

    const hashedPassword = await bcrypt.hash(password, 10);
    const doctor = await Doctor.create({
      username,
      password: hashedPassword,
      name,
      phone,
      email,
      specialty
    });

    res.status(201).json({
      success: true,
      message: '注册成功',
      data: {
        id: doctor.id,
        username: doctor.username,
        name: doctor.name,
        phone: doctor.phone,
        email: doctor.email,
        specialty: doctor.specialty
      }
    });
  } catch (error) {
    console.error('注册错误:', error);
    sendErrorResponse(res, error);
  }
});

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

    const doctor = await Doctor.findOne({ where: { username } });
    if (!doctor) {
      return res.status(404).json({
        success: false,
        code: ErrorCodes.NOT_FOUND,
        message: '用户不存在'
      });
    }

    const isMatch = await bcrypt.compare(password, doctor.password);
    if (!isMatch) {
      return res.status(400).json({
        success: false,
        code: ErrorCodes.AUTHENTICATION_ERROR,
        message: '密码错误'
      });
    }

    const token = jwt.sign(
      { id: doctor.id, username: doctor.username, role: 'doctor' },
      process.env.JWT_SECRET,
      { expiresIn: '24h' }
    );

    res.json({
      success: true,
      message: '登录成功',
      data: {
        token,
        user: {
          id: doctor.id,
          username: doctor.username,
          name: doctor.name,
          phone: doctor.phone,
          email: doctor.email,
          specialty: doctor.specialty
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
    if (req.user.role !== 'doctor') {
      return res.status(403).json({
        success: false,
        message: '权限不足'
      });
    }

    const doctor = await Doctor.findByPk(req.user.id, {
      attributes: { exclude: ['password'] }
    });

    if (!doctor) {
      return res.status(404).json({
        success: false,
        message: '用户不存在'
      });
    }

    res.json({
      success: true,
      data: doctor
    });
  } catch (error) {
    console.error('获取个人信息错误:', error);
    sendErrorResponse(res, error);
  }
});

router.put('/profile', authMiddleware, async (req, res) => {
  try {
    if (req.user.role !== 'doctor') {
      return res.status(403).json({
        success: false,
        code: ErrorCodes.AUTHORIZATION_ERROR,
        message: '权限不足'
      });
    }

    const { name, phone, email, specialty, password } = req.body;
    const doctor = await Doctor.findByPk(req.user.id);

    if (!doctor) {
      return res.status(404).json({
        success: false,
        code: ErrorCodes.NOT_FOUND,
        message: '用户不存在'
      });
    }

    const updateData = { name, phone, email, specialty };
    
    if (email) {
      const emailValidation = validateEmail(email);
      if (!emailValidation.valid) {
        return res.status(400).json({
          success: false,
          code: ErrorCodes.VALIDATION_ERROR,
          message: emailValidation.errors.join('; ')
        });
      }
    }

    if (phone) {
      const phoneValidation = validatePhone(phone);
      if (!phoneValidation.valid) {
        return res.status(400).json({
          success: false,
          code: ErrorCodes.VALIDATION_ERROR,
          message: phoneValidation.errors.join('; ')
        });
      }
    }

    if (password) {
      const passwordValidation = validatePassword(password);
      if (!passwordValidation.valid) {
        return res.status(400).json({
          success: false,
          code: ErrorCodes.PASSWORD_WEAK,
          message: passwordValidation.errors.join('; ')
        });
      }
      updateData.password = await bcrypt.hash(password, 10);
    }

    await doctor.update(updateData);

    const updatedDoctor = await Doctor.findByPk(req.user.id, {
      attributes: { exclude: ['password'] }
    });

    res.json({
      success: true,
      message: '个人信息更新成功',
      data: updatedDoctor
    });
  } catch (error) {
    console.error('更新个人信息错误:', error);
    sendErrorResponse(res, error);
  }
});

router.get('/appointments', authMiddleware, async (req, res) => {
  try {
    if (req.user.role !== 'doctor') {
      return res.status(403).json({
        success: false,
        message: '权限不足'
      });
    }

    const appointments = await Appointment.findAll({
      where: { doctorId: req.user.id },
      include: [
        { model: Owner, as: 'owner', attributes: { exclude: ['password'] } },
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

router.put('/appointments/:id/status', authMiddleware, async (req, res) => {
  try {
    if (req.user.role !== 'doctor') {
      return res.status(403).json({
        success: false,
        message: '权限不足'
      });
    }

    const { id } = req.params;
    const { status } = req.body;

    if (!['待确认', '已确认', '已完成', '已取消'].includes(status)) {
      return res.status(400).json({
        success: false,
        message: '无效的状态值'
      });
    }

    const appointment = await Appointment.findOne({
      where: { id, doctorId: req.user.id }
    });

    if (!appointment) {
      return res.status(404).json({
        success: false,
        message: '预约不存在'
      });
    }

    await appointment.update({ status });

    res.json({
      success: true,
      message: '预约状态更新成功',
      data: appointment
    });
  } catch (error) {
    console.error('更新预约状态错误:', error);
    sendErrorResponse(res, error);
  }
});

router.get('/consultations', authMiddleware, async (req, res) => {
  try {
    if (req.user.role !== 'doctor') {
      return res.status(403).json({
        success: false,
        message: '权限不足'
      });
    }

    const consultations = await Consultation.findAll({
      where: { doctorId: req.user.id },
      include: [
        { model: Owner, as: 'owner', attributes: { exclude: ['password'] } },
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

router.put('/consultations/:id/reply', authMiddleware, async (req, res) => {
  try {
    if (req.user.role !== 'doctor') {
      return res.status(403).json({
        success: false,
        message: '权限不足'
      });
    }

    const { id } = req.params;
    const { answer } = req.body;

    if (!answer || answer.trim() === '') {
      return res.status(400).json({
        success: false,
        message: '回复内容不能为空'
      });
    }

    const consultation = await Consultation.findOne({
      where: { id, doctorId: req.user.id }
    });

    if (!consultation) {
      return res.status(404).json({
        success: false,
        message: '咨询不存在'
      });
    }

    await consultation.update({
      answer,
      status: '已回复'
    });

    res.json({
      success: true,
      message: '回复成功',
      data: consultation
    });
  } catch (error) {
    console.error('回复咨询错误:', error);
    sendErrorResponse(res, error);
  }
});

module.exports = router;
