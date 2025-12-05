// routes/upload.js
const express = require('express');
const router = express.Router();
const multer = require('multer');
const uploadController = require('../controllers/UploadController');
const fileUrlController = require('../controllers/FileUrlController');

// Настройка multer для хранения файлов в памяти
const storage = multer.memoryStorage();
const upload = multer({
    storage: storage,
    limits: {
        fileSize: process.env.MAX_FILE_SIZE ? parseInt(process.env.MAX_FILE_SIZE) : 50 * 1024 * 1024, // 50MB по умолчанию
        files: 10 // Максимальное количество файлов
    },
    fileFilter: (req, file, cb) => {
        // Базовый фильтр по MIME-типам
        const allowedTypes = [
            'image/jpeg', 'image/png', 'image/gif', 'image/webp', 'image/bmp', 'image/svg+xml',
            'audio/mpeg', 'audio/mp3', 'audio/wav', 'audio/x-wav', 'audio/ogg', 'audio/webm', 'audio/aac',
            'video/mp4', 'video/quicktime', 'video/x-msvideo', 'video/x-matroska', 'video/webm',
            'application/pdf', 'application/msword', 'text/plain'
        ];
        
        if (allowedTypes.includes(file.mimetype)) {
            cb(null, true);
        } else {
            cb(new Error(`Неподдерживаемый тип файла: ${file.mimetype}`), false);
        }
    }
});

// Роуты для загрузки файлов
router.post('/upload-image', upload.single('file'), uploadController.uploadImage);
router.post('/upload-audio', upload.single('file'), uploadController.uploadAudio);
router.post('/upload-video', upload.single('file'), uploadController.uploadVideo);
router.post('/upload-multiple', upload.array('files', 10), uploadController.uploadMultiple);
router.delete('/delete-file', uploadController.deleteFile);

// Новые роуты для получения временных ссылок
router.get('/file-url/question/:questionId', fileUrlController.getQuestionFileUrl);
router.get('/file-url/:s3Key', fileUrlController.getFileUrlByKey);
router.get('/survey/:surveyId/files-urls', fileUrlController.getSurveyFilesUrls);


// Тестовый роут для проверки загрузки
router.post('/test-upload', upload.single('file'), async (req, res) => {
    try {
        const file = req.file;
        
        if (!file) {
            return res.status(400).json({ error: 'Файл не получен' });
        }
        
        console.log('✅ Тестовый файл получен:', {
            name: file.originalname,
            type: file.mimetype,
            size: file.size
        });
        
        res.json({
            success: true,
            message: 'Файл получен сервером',
            file: {
                name: file.originalname,
                type: file.mimetype,
                size: file.size
            }
        });
        
    } catch (error) {
        console.error('❌ Ошибка тестовой загрузки:', error);
        res.status(500).json({ error: 'Ошибка сервера' });
    }
});

module.exports = router;