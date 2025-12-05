// config/s3Client.js
const AWS = require('aws-sdk');
require('dotenv').config();

// ПРОСТАЯ и РАБОЧАЯ конфигурация для Yandex Cloud
const s3 = new AWS.S3({
    endpoint: 'https://storage.yandexcloud.net',
    accessKeyId: process.env.S3_ACCESS_KEY,
    secretAccessKey: process.env.S3_SECRET_KEY,
    region: 'ru-central1',
    s3ForcePathStyle: false, // ДОЛЖНО БЫТЬ false для Yandex Cloud!
    signatureVersion: 'v4'
});

console.log('✅ S3 клиент настроен для Yandex Cloud');
console.log('   Bucket:', process.env.S3_BUCKET);

/**
 * Простая загрузка файла
 */
async function uploadFile(file, folder = '') {
    try {
        const bucket = process.env.S3_BUCKET;
        
        if (!bucket) {
            throw new Error('S3_BUCKET не установлен');
        }

        // Генерация имени файла
        const timestamp = Date.now();
        const randomStr = Math.random().toString(36).substring(2, 10);
        const fileExtension = file.mimetype.split('/')[1] || 'bin';
        const fileName = `${timestamp}-${randomStr}.${fileExtension}`;
        const key = folder ? `${folder}/${fileName}` : fileName;

        console.log('📤 Загрузка файла:');
        console.log('   Key:', key);
        console.log('   Type:', file.mimetype);
        console.log('   Size:', file.size, 'байт');

        // САМЫЕ МИНИМАЛЬНЫЕ ПАРАМЕТРЫ
        const params = {
            Bucket: bucket,
            Key: key,
            Body: file.buffer,
            ContentType: file.mimetype
            // БЕЗ ACL, БЕЗ Metadata, БЕЗ ServerSideEncryption
        };

        console.log('   Начинаем загрузку...');
        const result = await s3.upload(params).promise();
        
        console.log('✅ Файл загружен успешно!');
        console.log('   Location:', result.Location);

        // Генерируем временную ссылку
        const presignedUrl = await generatePresignedUrl(key, 3600);
        
        return {
            success: true,
            key: key,
            fileName: fileName,
            folder: folder,
            originalName: file.originalname,
            mimetype: file.mimetype,
            size: file.size,
            // Для фронта - временная ссылка
            url: presignedUrl.success ? presignedUrl.url : result.Location,
            expiresAt: presignedUrl.success ? presignedUrl.expiresAt : null
        };
        
    } catch (error) {
        console.error('❌ Ошибка загрузки:', error.message);
        console.error('   Code:', error.code);
        console.error('   Status:', error.statusCode);
        
        return {
            success: false,
            error: error.message,
            code: error.code
        };
    }
}

/**
 * Генерация временной ссылки
 */
async function generatePresignedUrl(s3Key, expiresIn = 3600) {
    try {
        if (!s3Key) {
            throw new Error('Не указан ключ файла');
        }

        const params = {
            Bucket: process.env.S3_BUCKET,
            Key: s3Key,
            Expires: expiresIn
        };

        const url = await s3.getSignedUrlPromise('getObject', params);
        
        return {
            success: true,
            url: url,
            expiresAt: new Date(Date.now() + expiresIn * 1000),
            expiresIn: expiresIn
        };
        
    } catch (error) {
        console.error('❌ Ошибка генерации ссылки:', error.message);
        return {
            success: false,
            error: error.message
        };
    }
}

/**
 * Простой тест подключения
 */
async function testConnection() {
    try {
        console.log('🔌 Тестирование подключения...');
        const data = await s3.listBuckets().promise();
        console.log('✅ Подключение успешно! Бакетов:', data.Buckets.length);
        return true;
    } catch (error) {
        console.error('❌ Ошибка подключения:', error.message);
        return false;
    }
}

module.exports = {
    s3,
    uploadFile,
    generatePresignedUrl,
    testConnection
};