// controllers/FileUrlController.js
const { generatePresignedUrl } = require('../config/s3Client');
const SurveyService = require('../services/SurveyService');

/**
 * Получить временную ссылку на файл вопроса
 */
exports.getQuestionFileUrl = async (req, res) => {
    try {
        const { questionId } = req.params;
        
        if (!questionId) {
            return res.status(400).json({ error: 'Не указан ID вопроса' });
        }

        const result = await SurveyService.getFileUrlForQuestion(questionId);
        
        if (!result.success) {
            return res.status(404).json({ error: result.error });
        }

        res.json({
            success: true,
            url: result.url,
            expiresAt: result.expiresAt,
            questionId: result.questionId,
            fileType: result.fileType
        });

    } catch (error) {
        console.error('❌ Ошибка получения ссылки на файл:', error);
        res.status(500).json({ error: 'Внутренняя ошибка сервера' });
    }
};

/**
 * Получить временную ссылку по S3 ключу
 */
exports.getFileUrlByKey = async (req, res) => {
    try {
        const { s3Key } = req.params;
        const { expiresIn = 3600 } = req.query; // Время жизни в секундах
        
        if (!s3Key) {
            return res.status(400).json({ error: 'Не указан ключ файла' });
        }

        const result = await generatePresignedUrl(s3Key, parseInt(expiresIn));
        
        if (!result.success) {
            return res.status(500).json({ error: result.error });
        }

        res.json({
            success: true,
            url: result.url,
            expiresAt: result.expiresAt,
            expiresIn: result.expiresIn,
            key: result.key
        });

    } catch (error) {
        console.error('❌ Ошибка генерации ссылки:', error);
        res.status(500).json({ error: 'Ошибка сервера' });
    }
};

/**
 * Получить ссылки для всех файлов опроса (пакетно)
 */
exports.getSurveyFilesUrls = async (req, res) => {
    try {
        const { surveyId } = req.params;
        const { expiresIn = 86400 } = req.query; // 24 часа по умолчанию
        
        if (!surveyId) {
            return res.status(400).json({ error: 'Не указан ID опроса' });
        }

        const survey = await SurveyService.getSurveyById(surveyId);
        
        if (!survey) {
            return res.status(404).json({ error: 'Опрос не найден' });
        }

        res.json({
            success: true,
            surveyId: surveyId,
            questions: survey.questions.map(q => ({
                questionId: q.id,
                fileUrl: q.file_url,
                fileUrlExpiresAt: q.file_url_expires_at,
                fileType: q.file_type
            }))
        });

    } catch (error) {
        console.error('❌ Ошибка получения ссылок опроса:', error);
        res.status(500).json({ error: 'Внутренняя ошибка сервера' });
    }
};