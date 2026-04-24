const { Op } = require('sequelize');
const { sequelize, VaccineRecord, NotificationLog, Owner, Pet, Appointment, TimeSlot, Doctor } = require('./models');

class Scheduler {
  constructor() {
    this.jobs = [];
    this.isRunning = false;
    this.vaccineScanInterval = null;
    this.retryInterval = null;
  }

  async start() {
    if (this.isRunning) {
      console.log('[Scheduler] 定时任务已在运行中');
      return;
    }

    this.isRunning = true;
    console.log('[Scheduler] 启动定时任务...');

    await this.scanVaccineReminders();
    await this.retryFailedNotifications();
    await this.sendAppointmentReminders();

    this.vaccineScanInterval = setInterval(async () => {
      await this.scanVaccineReminders();
    }, 60 * 60 * 1000);

    this.retryInterval = setInterval(async () => {
      await this.retryFailedNotifications();
    }, 30 * 60 * 1000);

    const now = new Date();
    const nextMidnight = new Date(now);
    nextMidnight.setHours(24, 0, 0, 0);
    const delayUntilMidnight = nextMidnight - now;

    setTimeout(() => {
      this.sendAppointmentReminders();
      setInterval(async () => {
        await this.sendAppointmentReminders();
      }, 24 * 60 * 60 * 1000);
    }, delayUntilMidnight);

    console.log('[Scheduler] 定时任务已启动');
    console.log('[Scheduler] - 疫苗提醒扫描: 每小时执行');
    console.log('[Scheduler] - 失败通知重试: 每30分钟执行');
    console.log('[Scheduler] - 预约提醒: 每天凌晨执行');
  }

  async stop() {
    this.isRunning = false;
    
    if (this.vaccineScanInterval) {
      clearInterval(this.vaccineScanInterval);
      this.vaccineScanInterval = null;
    }
    if (this.retryInterval) {
      clearInterval(this.retryInterval);
      this.retryInterval = null;
    }
    
    console.log('[Scheduler] 定时任务已停止');
  }

  async scanVaccineReminders() {
    const transaction = await sequelize.transaction();
    
    try {
      console.log(`[Scheduler] [${new Date().toISOString()}] 开始扫描疫苗提醒...`);

      const today = new Date();
      const todayStr = today.toISOString().slice(0, 10);
      
      const in3Days = new Date(today);
      in3Days.setDate(in3Days.getDate() + 3);
      const in3DaysStr = in3Days.toISOString().slice(0, 10);

      const upcomingVaccines = await VaccineRecord.findAll({
        where: {
          nextDueDate: {
            [Op.between]: [todayStr, in3DaysStr]
          },
          status: '已接种',
          reminderSent: false
        },
        include: [
          { model: Owner, as: 'owner', attributes: ['id', 'name', 'phone'] },
          { model: Pet, as: 'pet', attributes: ['id', 'name', 'breed'] }
        ],
        transaction
      });

      console.log(`[Scheduler] 发现 ${upcomingVaccines.length} 条即将到期的疫苗记录`);

      for (const record of upcomingVaccines) {
        const existingNotification = await NotificationLog.findOne({
          where: {
            vaccineRecordId: record.id,
            notificationType: '疫苗提醒',
            status: { [Op.notIn]: ['已取消'] }
          },
          transaction
        });

        if (existingNotification) {
          console.log(`[Scheduler] 疫苗记录 ID:${record.id} 已有待处理的提醒，跳过`);
          continue;
        }

        const owner = record.owner;
        const pet = record.pet;

        const notification = await NotificationLog.create({
          ownerId: owner?.id,
          vaccineRecordId: record.id,
          notificationType: '疫苗提醒',
          title: '疫苗接种提醒',
          content: `尊敬的 ${owner?.name || '宠主'}，您的宠物 ${pet?.name || '宠物'} 的 ${record.vaccineName} 疫苗接种时间为 ${record.nextDueDate}，请按时带宠物接种。`,
          sendChannel: '站内信',
          targetPhone: owner?.phone,
          scheduledTime: new Date(),
          status: '待发送',
          retryCount: 0,
          maxRetry: 3
        }, { transaction });

        await this.sendNotification(notification, transaction);

        await record.update({ reminderSent: true }, { transaction });

        console.log(`[Scheduler] 已创建疫苗提醒: 宠物=${pet?.name}, 疫苗=${record.vaccineName}, 日期=${record.nextDueDate}`);
      }

      await transaction.commit();
      console.log(`[Scheduler] 疫苗提醒扫描完成`);
    } catch (error) {
      await transaction.rollback();
      console.error('[Scheduler] 扫描疫苗提醒失败:', error);
    }
  }

  async sendAppointmentReminders() {
    const transaction = await sequelize.transaction();
    
    try {
      console.log(`[Scheduler] [${new Date().toISOString()}] 开始发送预约提醒...`);

      const tomorrow = new Date();
      tomorrow.setDate(tomorrow.getDate() + 1);
      const tomorrowStr = tomorrow.toISOString().slice(0, 10);

      const upcomingAppointments = await Appointment.findAll({
        where: {
          appointmentDate: tomorrowStr,
          status: { [Op.in]: ['待确认', '已确认'] }
        },
        include: [
          { model: Owner, as: 'owner', attributes: ['id', 'name', 'phone'] },
          { model: Pet, as: 'pet', attributes: ['id', 'name', 'breed'] },
          { model: Doctor, as: 'doctor', attributes: ['id', 'name', 'specialty'] }
        ],
        transaction
      });

      console.log(`[Scheduler] 发现 ${upcomingAppointments.length} 个明天的预约`);

      for (const appointment of upcomingAppointments) {
        const existingNotification = await NotificationLog.findOne({
          where: {
            appointmentId: appointment.id,
            notificationType: '预约提醒',
            status: { [Op.notIn]: ['已取消'] }
          },
          transaction
        });

        if (existingNotification) {
          console.log(`[Scheduler] 预约 ID:${appointment.id} 已有待处理的提醒，跳过`);
          continue;
        }

        const owner = appointment.owner;
        const pet = appointment.pet;
        const doctor = appointment.doctor;

        const notification = await NotificationLog.create({
          ownerId: owner?.id,
          doctorId: doctor?.id,
          appointmentId: appointment.id,
          notificationType: '预约提醒',
          title: '就诊预约提醒',
          content: `尊敬的 ${owner?.name || '宠主'}，您预约的 ${doctor?.name || '医生'} 在 ${appointment.appointmentDate} ${appointment.appointmentTime} 的就诊时间即将到来，请准时带宠物 ${pet?.name || '宠物'} 前往医院。`,
          sendChannel: '站内信',
          targetPhone: owner?.phone,
          scheduledTime: new Date(),
          status: '待发送',
          retryCount: 0,
          maxRetry: 3
        }, { transaction });

        await this.sendNotification(notification, transaction);

        console.log(`[Scheduler] 已创建预约提醒: 宠主=${owner?.name}, 医生=${doctor?.name}, 时间=${appointment.appointmentDate} ${appointment.appointmentTime}`);
      }

      await transaction.commit();
      console.log(`[Scheduler] 预约提醒发送完成`);
    } catch (error) {
      await transaction.rollback();
      console.error('[Scheduler] 发送预约提醒失败:', error);
    }
  }

  async retryFailedNotifications() {
    const transaction = await sequelize.transaction();
    
    try {
      console.log(`[Scheduler] [${new Date().toISOString()}] 开始重试失败的通知...`);

      const failedNotifications = await NotificationLog.findAll({
        where: {
          status: '发送失败',
          retryCount: { [Op.lt]: sequelize.col('maxRetry') }
        },
        order: [['updatedAt', 'ASC']],
        limit: 20,
        transaction
      });

      console.log(`[Scheduler] 发现 ${failedNotifications.length} 条需要重试的通知`);

      for (const notification of failedNotifications) {
        await this.sendNotification(notification, transaction);
        console.log(`[Scheduler] 已重试通知 ID:${notification.id}, 类型:${notification.notificationType}`);
      }

      await transaction.commit();
      console.log(`[Scheduler] 失败通知重试完成`);
    } catch (error) {
      await transaction.rollback();
      console.error('[Scheduler] 重试失败通知失败:', error);
    }
  }

  async sendNotification(notification, transaction) {
    try {
      await notification.update({
        status: '发送中',
        sendTime: new Date()
      }, { transaction });

      const sendResult = await this.doSend(notification);

      if (sendResult.success) {
        await notification.update({
          status: '已发送',
          sendTime: new Date(),
          errorMessage: null
        }, { transaction });
        
        console.log(`[Scheduler] 通知发送成功: ID=${notification.id}, 类型=${notification.notificationType}`);
        return true;
      } else {
        const newRetryCount = notification.retryCount + 1;
        const shouldRetry = newRetryCount < notification.maxRetry;

        await notification.update({
          status: shouldRetry ? '发送失败' : '发送失败',
          retryCount: newRetryCount,
          errorMessage: sendResult.error || '发送失败'
        }, { transaction });

        console.log(`[Scheduler] 通知发送失败: ID=${notification.id}, 重试次数:${newRetryCount}/${notification.maxRetry}`);
        return false;
      }
    } catch (error) {
      console.error('[Scheduler] 发送通知异常:', error);
      const newRetryCount = notification.retryCount + 1;
      await notification.update({
        status: '发送失败',
        retryCount: newRetryCount,
        errorMessage: error.message
      }, { transaction });
      return false;
    }
  }

  async doSend(notification) {
    console.log(`[Scheduler] 模拟发送${notification.sendChannel}通知:`, {
      id: notification.id,
      type: notification.notificationType,
      title: notification.title,
      phone: notification.targetPhone
    });

    const success = Math.random() > 0.1;

    if (success) {
      return { success: true };
    } else {
      return { 
        success: false, 
        error: '模拟发送失败（可配置为真实短信/邮件服务）' 
      };
    }
  }

  async manualScanVaccines() {
    console.log('[Scheduler] 执行手动疫苗扫描...');
    await this.scanVaccineReminders();
    return { message: '手动疫苗扫描完成' };
  }

  async manualRetryNotifications() {
    console.log('[Scheduler] 执行手动失败通知重试...');
    await this.retryFailedNotifications();
    return { message: '手动失败通知重试完成' };
  }

  getStatus() {
    return {
      isRunning: this.isRunning,
      jobs: [
        {
          name: '疫苗提醒扫描',
          interval: '每小时',
          nextRun: this.vaccineScanInterval ? '运行中' : '未启动'
        },
        {
          name: '失败通知重试',
          interval: '每30分钟',
          nextRun: this.retryInterval ? '运行中' : '未启动'
        },
        {
          name: '预约提醒',
          interval: '每天凌晨',
          nextRun: '定时执行'
        }
      ]
    };
  }
}

const scheduler = new Scheduler();

module.exports = scheduler;
