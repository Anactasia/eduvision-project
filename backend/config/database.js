const { Sequelize } = require('sequelize');
require('dotenv').config();

// Если нет DATABASE_URL, используем старый способ для обратной совместимости
let sequelize;

if (process.env.DATABASE_URL) {
  // Новый способ через DATABASE_URL (для Docker)
  sequelize = new Sequelize(process.env.DATABASE_URL, {
    dialect: 'postgres',
    logging: false,
    dialectOptions: {
      ssl: process.env.NODE_ENV === 'production' ? {
        require: true,
        rejectUnauthorized: false
      } : false
    }
  });
} else {
  // Старый способ (для локальной разработки без Docker)
  sequelize = new Sequelize(
    process.env.DATABASE || 'eduvision_pg_1',
    process.env.DATABASE_USER || 'postgres',
    process.env.DATABASE_PASSWORD,
    {
      host: process.env.DATABASE_HOST || 'localhost',
      port: process.env.DATABASE_PORT || 5432,
      dialect: process.env.DATABASE_DIALECT || 'postgres',
      logging: false
    }
  );
}

async function connectDB() {
    try {
        await sequelize.authenticate();
        console.log('✅ Успешное подключение к базе данных');
    } catch (error) {
        console.error('❌ Ошибка подключения:', error);
    }
}

module.exports = { sequelize, connectDB };