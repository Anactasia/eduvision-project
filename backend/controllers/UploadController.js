// controllers/UploadController.js
const FileService = require('../services/FileService');

/**
 * Загрузка изображения для опросов
 */
exports.uploadImage = async (req, res) => {
    try {
        console.log('🖼️ ЗАПРОС НА ЗАГРУЗКУ ИЗОБРАЖЕНИЯ:');
        console.log('mediaType (body):', req.body.mediaType || 'image');
        
        const file = req.file;
        if (!file) {
            console.error('❌ Файл не получен');
            return res.status(400).json({ 
                error: 'Файл не предоставлен' 
            });
        }

        console.log('📁 Файл получен:', {
            originalname: file.originalname,
            mimetype: file.mimetype,
            size: `${(file.size / 1024).toFixed(2)} KB`,
            encoding: file.encoding
        });

        // Определяем категорию файла
        const mediaType = req.body.mediaType || 'image';
        
        // Загружаем файл через FileService
        const uploadResult = await FileService.uploadFile(file, mediaType);

        if (!uploadResult.success) {
            console.error('❌ Ошибка загрузки файла:', uploadResult.error);
            return res.status(500).json({ 
                error: 'Ошибка при загрузке файла',
                details: uploadResult.error 
            });
        }

        // КОДИРУЕМ URL для фронтенда
        const encodedUrl = encodeURI(uploadResult.url);
        
        console.log('✅ Файл загружен, URL закодирован');
        console.log('   Original URL:', uploadResult.url);
        console.log('   Encoded URL:', encodedUrl);

        res.status(200).json({
            success: true,
            url: encodedUrl, // ← Закодированный URL
            folder: uploadResult.folder,
            fileName: uploadResult.fileName,
            fileType: uploadResult.mimeType,
            originalName: uploadResult.originalName,
            size: uploadResult.size
        });


    } catch (error) {
        console.error('❌ Критическая ошибка при загрузке файла:', error);
        res.status(500).json({ 
            error: 'Внутренняя ошибка сервера',
            message: error.message 
        });
    }
};

/**
 * Загрузка аудиофайла
 */
exports.uploadAudio = async (req, res) => {
    try {
        const file = req.file;
        if (!file) {
            return res.status(400).json({ error: 'Файл не предоставлен' });
        }

        // Загружаем как аудио
        const uploadResult = await FileService.uploadFile(file, 'audio');

        if (!uploadResult.success) {
            return res.status(500).json({ 
                error: 'Ошибка при загрузке аудиофайла',
                details: uploadResult.error 
            });
        }

        res.status(200).json({
            success: true,
            url: uploadResult.url,
            folder: uploadResult.folder,
            fileName: uploadResult.fileName,
            fileType: uploadResult.mimeType,
            originalName: uploadResult.originalName,
            size: uploadResult.size
        });

    } catch (error) {
        console.error('❌ Ошибка загрузки аудио:', error);
        res.status(500).json({ error: 'Внутренняя ошибка сервера' });
    }
};

/**
 * Загрузка видеофайла
 */
exports.uploadVideo = async (req, res) => {
    try {
        const file = req.file;
        if (!file) {
            return res.status(400).json({ error: 'Файл не предоставлен' });
        }

        // Загружаем как видео
        const uploadResult = await FileService.uploadFile(file, 'video');

        if (!uploadResult.success) {
            return res.status(500).json({ 
                error: 'Ошибка при загрузке видеофайла',
                details: uploadResult.error 
            });
        }

        res.status(200).json({
            success: true,
            url: uploadResult.url,
            folder: uploadResult.folder,
            fileName: uploadResult.fileName,
            fileType: uploadResult.mimeType,
            originalName: uploadResult.originalName,
            size: uploadResult.size
        });

    } catch (error) {
        console.error('❌ Ошибка загрузки видео:', error);
        res.status(500).json({ error: 'Внутренняя ошибка сервера' });
    }
};

/**
 * Удаление файла
 */
exports.deleteFile = async (req, res) => {
    try {
        const { s3Key } = req.body;

        if (!s3Key) {
            return res.status(400).json({ error: 'Не указан ключ файла' });
        }

        const result = await FileService.deleteFile(s3Key);

        if (!result.success) {
            return res.status(400).json({ error: result.error });
        }

        res.status(200).json({
            success: true,
            message: 'Файл успешно удален',
            key: result.key
        });

    } catch (error) {
        console.error('❌ Ошибка при удалении файла:', error);
        res.status(500).json({ error: 'Ошибка при удалении файла' });
    }
};

/**
 * Массовая загрузка файлов
 */
exports.uploadMultiple = async (req, res) => {
    try {
        const files = req.files;
        const mediaType = req.body.mediaType || 'image';

        if (!files || files.length === 0) {
            return res.status(400).json({ error: 'Файлы не предоставлены' });
        }

        const result = await FileService.uploadMultiple(files, mediaType);

        res.status(200).json({
            success: true,
            message: 'Загрузка файлов завершена',
            data: result
        });

    } catch (error) {
        console.error('❌ Ошибка при массовой загрузке файлов:', error);
        res.status(500).json({ error: 'Ошибка при загрузке файлов' });
    }
};