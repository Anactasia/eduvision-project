FROM node:18-alpine

WORKDIR /app

# Копируем package.json и package-lock.json
COPY package*.json ./

# Устанавливаем зависимости (dotenv тоже входит в dependencies)
RUN npm ci --production

# Копируем весь код backend и собранный фронт
COPY . .

# Порт из server.js (можно переопределять через .env)
EXPOSE 59523

# Запуск сервера
CMD ["node", "server.js"]
