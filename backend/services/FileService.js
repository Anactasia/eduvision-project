// services/FileService.js
const { uploadFile: s3Upload, generatePresignedUrl } = require('../config/s3Client');
const path = require('path');

// Конфигурация валидации
const VALIDATION_CONFIG = {
    MAX_FILE_SIZE: process.env.MAX_FILE_SIZE ? parseInt(process.env.MAX_FILE_SIZE) : 50 * 1024 * 1024,
    ALLOWED_TYPES: {
        image: ['image/jpeg', 'image/png', 'image/gif', 'image/webp', 'image/bmp', 'image/svg+xml'],
        audio: [
            'audio/mpeg', 'audio/mp3',
            'audio/wav', 'audio/x-wav',
            'audio/ogg', 'audio/webm',
            'audio/aac', 'audio/flac',
            'audio/x-m4a', 'audio/m4a'
        ],
        video: [
            'video/mp4',
            'video/quicktime',
            'video/x-msvideo',
            'video/x-matroska',
            'video/webm',
            'video/3gpp',
            'video/ogg'
        ],
        document: [
            'application/pdf',
            'application/msword',
            'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
            'application/vnd.ms-excel',
            'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
            'text/plain'
        ]
    }
};

class FileService {
    /**
     * Получение бакета
     */
    static getBucket() {
        return process.env.S3_BUCKET || 'eduvision-storage-test';
    }

    /**
     * Валидация файла
     */
    static validateFile(file, fileType) {
        if (!file || !file.mimetype || !file.size) {
            throw new Error('Некорректный объект файла');
        }

        const allowedTypes = VALIDATION_CONFIG.ALLOWED_TYPES[fileType];
        if (!allowedTypes) {
            throw new Error(`Неизвестный тип контента: ${fileType}. Допустимы: image, audio, video, document`);
        }

        if (!allowedTypes.includes(file.mimetype)) {
            throw new Error(`Недопустимый MIME-тип файла: ${file.mimetype}. Разрешены: ${allowedTypes.join(', ')}`);
        }

        if (file.size > VALIDATION_CONFIG.MAX_FILE_SIZE) {
            const maxSizeMB = VALIDATION_CONFIG.MAX_FILE_SIZE / (1024 * 1024);
            throw new Error(`Файл слишком большой (${(file.size / (1024 * 1024)).toFixed(2)}MB). Максимальный размер: ${maxSizeMB}MB`);
        }

        console.log('✅ Файл прошел валидацию:', {
            name: file.originalname,
            type: file.mimetype,
            size: `${(file.size / 1024 / 1024).toFixed(2)}MB`,
            category: fileType
        });
    }

    /**
     * Определение категории файла
     */
    static detectFileCategory(mimeType) {
        if (mimeType.startsWith('image/')) return 'image';
        if (mimeType.startsWith('audio/')) return 'audio';
        if (mimeType.startsWith('video/')) return 'video';
        if (mimeType.startsWith('application/') || mimeType.startsWith('text/')) return 'document';
        return 'other';
    }

    /**
     * Загрузка файла (ИСПРАВЛЕННАЯ ВЕРСИЯ)
     */
    static async uploadFile(file, category = null, customFolder = null) {
        try {
            console.log('📤 Начало загрузки файла:', {
                name: file.originalname,
                size: file.size,
                mimetype: file.mimetype
            });

            // Определяем категорию
            const fileCategory = category || this.detectFileCategory(file.mimetype);
            
            // Валидация файла
            this.validateFile(file, fileCategory);

            // Определяем папку
            let folder = customFolder;
            if (!folder) {
                const subfolders = {
                    image: 'media/images',
                    audio: 'media/audio',
                    video: 'media/videos',
                    document: 'media/documents',
                    other: 'media/others'
                };
                folder = subfolders[fileCategory] || `media/${fileCategory}`;
            }

            console.log('📁 Папка назначения:', folder);

            // Загружаем файл через s3Client
            const uploadResult = await s3Upload(file, folder);
            
            if (!uploadResult.success) {
                throw new Error(uploadResult.error || 'Ошибка загрузки в Yandex Cloud');
            }

            console.log('✅ Файл успешно загружен в Yandex Cloud:', {
                key: uploadResult.key,
                url: uploadResult.url,
                fileName: uploadResult.fileName
            });

            // ВОЗВРАЩАЕМ ДАННЫЕ В ФОРМАТЕ, КОТОРЫЙ ОЖИДАЕТСЯ
            return {
                success: true,
                category: fileCategory,
                folder: uploadResult.folder,
                fileName: uploadResult.fileName,
                s3Key: uploadResult.key,
                url: uploadResult.url, // Уже временная ссылка из s3Upload
                originalName: uploadResult.originalName,
                mimeType: uploadResult.mimetype,
                size: uploadResult.size,
                uploadedAt: new Date().toISOString()
            };

        } catch (error) {
            console.error('❌ Ошибка загрузки файла:', error.message);
            
            return {
                success: false,
                error: error.message,
                category: category
            };
        }
    }

    /**
     * Массовая загрузка файлов
     */
    static async uploadMultiple(files, category = null) {
        const results = [];
        
        for (const file of files) {
            const result = await this.uploadFile(file, category);
            results.push(result);
        }
        
        return {
            total: files.length,
            successful: results.filter(r => r.success).length,
            failed: results.filter(r => !r.success).length,
            results: results
        };
    }

    /**
     * Удаление файла
     */
    static async deleteFile(s3Key) {
        try {
            // Пока просто логируем, нужно добавить deleteFile в s3Client
            console.log('🗑️ Удаление файла:', s3Key);
            
            return {
                success: true,
                key: s3Key,
                message: 'Функция удаления пока не реализована'
            };
            
        } catch (error) {
            console.error('❌ Ошибка удаления файла:', error.message);
            return { success: false, error: error.message, key: s3Key };
        }
    }

    /**
     * Генерация pre-signed URL
     */
    static async generatePresignedUrl(s3Key, expiresIn = 3600) {
        try {
            const result = await generatePresignedUrl(s3Key, expiresIn);
            
            return result;
            
        } catch (error) {
            console.error('❌ Ошибка генерации pre-signed URL:', error.message);
            return { success: false, error: error.message };
        }
    }

    /**
     * Получение информации о файле
     */
    static async getFileInfo(s3Key) {
        try {
            // Простая реализация
            return {
                success: true,
                key: s3Key,
                url: `https://${this.getBucket()}.storage.yandexcloud.net/${s3Key}`
            };
        } catch (error) {
            console.error('❌ Ошибка получения информации о файле:', error.message);
            return { success: false, error: error.message };
        }
    }
}

module.exports = FileService;