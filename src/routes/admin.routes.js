const express = require('express');
const {
  getOverview,
  getToday,
  getRevenue,
  getOccupancy,
  getUsers,
  updateUser,
} = require('../controllers/admin.controller');
const { protect } = require('../middlewares/auth.middleware');
const { restrictTo } = require('../middlewares/role.middleware');

const router = express.Router();

router.use(protect);

// الاستقبال والإدارة
router.get('/overview', restrictTo('admin', 'staff'), getOverview);
router.get('/today', restrictTo('admin', 'staff'), getToday);

// أرقام مالية وإدارة المستخدمين: للأدمن بس
router.get('/revenue', restrictTo('admin'), getRevenue);
router.get('/occupancy', restrictTo('admin'), getOccupancy);
router.get('/users', restrictTo('admin'), getUsers);
router.patch('/users/:id', restrictTo('admin'), updateUser);

module.exports = router;