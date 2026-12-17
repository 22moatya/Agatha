const express = require('express');
const {
  getAmenities,
  createAmenity,
  updateAmenity,
  deleteAmenity,
} = require('../controllers/amenity.controller');
const { protect } = require('../middlewares/auth.middleware');
const { restrictTo } = require('../middlewares/role.middleware');

const router = express.Router();

router.get('/', getAmenities);

router.post('/', protect, restrictTo('admin'), createAmenity);
router.patch('/:id', protect, restrictTo('admin'), updateAmenity);
router.delete('/:id', protect, restrictTo('admin'), deleteAmenity);

module.exports = router;