const { depositPercent } = require('../config/env');

const round2 = (n) => Math.round(n * 100) / 100;

// بيحسب العربون والباقي من إجمالي سعر الحجز
const calcDeposit = (totalPrice) => {
  const depositAmount = round2((totalPrice * depositPercent) / 100);
  return {
    depositAmount,
    remainingAmount: round2(totalPrice - depositAmount),
  };
};

module.exports = { calcDeposit };