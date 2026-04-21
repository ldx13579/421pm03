const express = require('express');
const router = express.Router();
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { Owner, Pet, Appointment, Consultation, Doctor } = require('../models');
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
    const { username, password, name, phone, email } = req.body;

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

    const existingOwner = await Owner.findOne({ where: { username } });
    if (existingOwner) {
      return res.status(400).json({
        success: false,
        code: ErrorCodes.DUPLICATE_ERROR,
        message: '用户名已存在'
      });
    }

    const hashedPassword = await bcrypt.hash(password, 10);
    const owner = await Owner.create({
      username,
      password: hashedPassword,
      name,
      phone,
      email
    });

    res.status(201).json({
      success: true,
      message: '注册成功',
      data: {
        id: owner.id,
        username: owner.username,
        name: owner.name,
        phone: owner.phone,
        email: owner.email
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

    const owner = await Owner.findOne({ where: { username } });
    if (!owner) {
      return res.status(404).json({
        success: false,
        code: ErrorCodes.NOT_FOUND,
        message: '用户不存在'
      });
    }

    const isMatch = await bcrypt.compare(password, owner.password);
    if (!isMatch) {
      return res.status(400).json({
        success: false,
        code: ErrorCodes.AUTHENTICATION_ERROR,
        message: '密码错误'
      });
    }

    const token = jwt.sign(
      { id: owner.id, username: owner.username, role: 'owner' },
      process.env.JWT_SECRET,
      { expiresIn: '24h' }
    );

    res.json({
      success: true,
      message: '登录成功',
      data: {
        token,
        user: {
          id: owner.id,
          username: owner.username,
          name: owner.name,
          phone: owner.phone,
          email: owner.email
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
    if (req.user.role !== 'owner') {
      return res.status(403).json({
        success: false,
        message: '权限不足'
      });
    }

    const owner = await Owner.findByPk(req.user.id, {
      attributes: { exclude: ['password'] }
    });

    if (!owner) {
      return res.status(404).json({
        success: false,
        message: '用户不存在'
      });
    }

    res.json({
      success: true,
      data: owner
    });
  } catch (error) {
    console.error('获取个人信息错误:', error);
    sendErrorResponse(res, error);
  }
});

router.put('/profile', authMiddleware, async (req, res) => {
  try {
    if (req.user.role !== 'owner') {
      return res.status(403).json({
        success: false,
        code: ErrorCodes.AUTHORIZATION_ERROR,
        message: '权限不足'
      });
    }

    const { name, phone, email, password } = req.body;
    const owner = await Owner.findByPk(req.user.id);

    if (!owner) {
      return res.status(404).json({
        success: false,
        code: ErrorCodes.NOT_FOUND,
        message: '用户不存在'
      });
    }

    const updateData = { name, phone, email };
    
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

    await owner.update(updateData);

    const updatedOwner = await Owner.findByPk(req.user.id, {
      attributes: { exclude: ['password'] }
    });

    res.json({
      success: true,
      message: '个人信息更新成功',
      data: updatedOwner
    });
  } catch (error) {
    console.error('更新个人信息错误:', error);
    sendErrorResponse(res, error);
  }
});

router.get('/pets', authMiddleware, async (req, res) => {
  try {
    if (req.user.role !== 'owner') {
      return res.status(403).json({
        success: false,
        message: '权限不足'
      });
    }

    const pets = await Pet.findAll({
      where: { ownerId: req.user.id },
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

router.post('/pets', authMiddleware, async (req, res) => {
  try {
    if (req.user.role !== 'owner') {
      return res.status(403).json({
        success: false,
        message: '权限不足'
      });
    }

    const { name, breed, age, gender, vaccineStatus } = req.body;

    if (!name) {
      return res.status(400).json({
        success: false,
        message: '宠物名称不能为空'
      });
    }

    const pet = await Pet.create({
      ownerId: req.user.id,
      name,
      breed,
      age,
      gender: gender || '未知',
      vaccineStatus
    });

    res.status(201).json({
      success: true,
      message: '宠物添加成功',
      data: pet
    });
  } catch (error) {
    console.error('添加宠物错误:', error);
    sendErrorResponse(res, error);
  }
});

router.put('/pets/:id', authMiddleware, async (req, res) => {
  try {
    if (req.user.role !== 'owner') {
      return res.status(403).json({
        success: false,
        message: '权限不足'
      });
    }

    const { id } = req.params;
    const { name, breed, age, gender, vaccineStatus } = req.body;

    const pet = await Pet.findOne({
      where: { id, ownerId: req.user.id }
    });

    if (!pet) {
      return res.status(404).json({
        success: false,
        message: '宠物不存在'
      });
    }

    await pet.update({ name, breed, age, gender, vaccineStatus });

    res.json({
      success: true,
      message: '宠物信息更新成功',
      data: pet
    });
  } catch (error) {
    console.error('更新宠物错误:', error);
    sendErrorResponse(res, error);
  }
});

router.delete('/pets/:id', authMiddleware, async (req, res) => {
  try {
    if (req.user.role !== 'owner') {
      return res.status(403).json({
        success: false,
        message: '权限不足'
      });
    }

    const { id } = req.params;
    const pet = await Pet.findOne({
      where: { id, ownerId: req.user.id }
    });

    if (!pet) {
      return res.status(404).json({
        success: false,
        message: '宠物不存在'
      });
    }

    await pet.destroy();

    res.json({
      success: true,
      message: '宠物删除成功'
    });
  } catch (error) {
    console.error('删除宠物错误:', error);
    sendErrorResponse(res, error);
  }
});

router.get('/doctors', authMiddleware, async (req, res) => {
  try {
    if (req.user.role !== 'owner') {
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

router.get('/appointments', authMiddleware, async (req, res) => {
  try {
    if (req.user.role !== 'owner') {
      return res.status(403).json({
        success: false,
        message: '权限不足'
      });
    }

    const appointments = await Appointment.findAll({
      where: { ownerId: req.user.id },
      include: [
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

router.post('/appointments', authMiddleware, async (req, res) => {
  try {
    if (req.user.role !== 'owner') {
      return res.status(403).json({
        success: false,
        message: '权限不足'
      });
    }

    const { doctorId, petId, appointmentDate, appointmentTime, reason } = req.body;

    if (!doctorId || !petId || !appointmentDate || !appointmentTime) {
      return res.status(400).json({
        success: false,
        message: '请填写完整的预约信息'
      });
    }

    const doctor = await Doctor.findByPk(doctorId);
    if (!doctor) {
      return res.status(404).json({
        success: false,
        message: '医生不存在'
      });
    }

    const pet = await Pet.findOne({
      where: { id: petId, ownerId: req.user.id }
    });
    if (!pet) {
      return res.status(404).json({
        success: false,
        message: '宠物不存在'
      });
    }

    const appointment = await Appointment.create({
      ownerId: req.user.id,
      doctorId,
      petId,
      appointmentDate,
      appointmentTime,
      reason
    });

    res.status(201).json({
      success: true,
      message: '预约成功',
      data: appointment
    });
  } catch (error) {
    console.error('创建预约错误:', error);
    sendErrorResponse(res, error);
  }
});

router.get('/consultations', authMiddleware, async (req, res) => {
  try {
    if (req.user.role !== 'owner') {
      return res.status(403).json({
        success: false,
        message: '权限不足'
      });
    }

    const consultations = await Consultation.findAll({
      where: { ownerId: req.user.id },
      include: [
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

router.post('/consultations', authMiddleware, async (req, res) => {
  try {
    if (req.user.role !== 'owner') {
      return res.status(403).json({
        success: false,
        message: '权限不足'
      });
    }

    const { doctorId, petId, question } = req.body;

    if (!doctorId || !petId || !question) {
      return res.status(400).json({
        success: false,
        message: '请填写完整的咨询信息'
      });
    }

    const doctor = await Doctor.findByPk(doctorId);
    if (!doctor) {
      return res.status(404).json({
        success: false,
        message: '医生不存在'
      });
    }

    const pet = await Pet.findOne({
      where: { id: petId, ownerId: req.user.id }
    });
    if (!pet) {
      return res.status(404).json({
        success: false,
        message: '宠物不存在'
      });
    }

    const consultation = await Consultation.create({
      ownerId: req.user.id,
      doctorId,
      petId,
      question
    });

    res.status(201).json({
      success: true,
      message: '咨询提交成功',
      data: consultation
    });
  } catch (error) {
    console.error('创建咨询错误:', error);
    sendErrorResponse(res, error);
  }
});

module.exports = router;
