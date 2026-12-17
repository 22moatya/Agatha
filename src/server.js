const mongoose = require('mongoose');
const app = require('./app');
const connectDB = require('./config/db');
const { port } = require('./config/env');
const { expireUnpaidBookings } = require('./jobs/expireBookings');

const start = async () => {
  await connectDB();

  const server = app.listen(port, () => {
    console.log(`Server running on port ${port}`);
  });

  // إلغاء الحجوزات اللي مهلة دفعها خلصت (كل دقيقة)
  const timer = setInterval(() => {
    expireUnpaidBookings().catch((err) =>
      console.error('Expire job failed:', err.message)
    );
  }, 60 * 1000);
  timer.unref();

  // إيقاف نضيف: منع طلبات جديدة، وإنهاء الجارية، وقفل الاتصال بالقاعدة
  const shutdown = (signal) => {
    console.log(`${signal} received. Shutting down gracefully...`);
    clearInterval(timer);

    server.close(async () => {
      await mongoose.connection.close();
      process.exit(0);
    });

    setTimeout(() => process.exit(1), 10000).unref();
  };

  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));

  process.on('unhandledRejection', (err) => {
    console.error('Unhandled rejection:', err.message);
    server.close(() => process.exit(1));
  });
};

start();