// services/SurveyService.js
const { Survey, Question, Option } = require('../models');
const { sequelize } = require('../config/database');
const { generatePresignedUrl } = require('../config/s3Client');
const { Op } = require('sequelize');

class SurveyService {
    /**
     * Получить опрос с временными ссылками на файлы
     */
    // services/SurveyService.js - ИЗМЕНИТЬ метод getSurveyById
static async getSurveyById(id) {
    try {
        if (!id || isNaN(parseInt(id))) {
            throw new Error('Invalid survey ID');
        }

        const survey = await Survey.findByPk(id, {
            include: [
                {
                    model: Question,
                    as: 'questions',
                    required: false,
                    include: [
                        {
                            model: Option,
                            as: 'options',
                            required: false,
                            attributes: ['id', 'text'],
                            order: [['id', 'ASC']]
                        }
                    ],
                    attributes: ['id', 'text', 'correct_option', 'file_url', 'file_folder', 'file_name', 'file_type']
                }
            ],
            attributes: ['id', 'title', 'user_id', 'created_at']
        });

        if (!survey) {
            return null;
        }

        const result = survey.get({ plain: true });

        // Для каждого вопроса с файлом генерируем/проверяем ссылку
        const questionsWithUrls = await Promise.all(
            result.questions.map(async (q) => {
                let fileUrl = q.file_url;
                
                // Если есть файл в новой системе
                if (q.file_folder && q.file_name) {
                    const s3Key = `${q.file_folder}/${q.file_name}`;
                    const presignedResult = await generatePresignedUrl(s3Key, 3600);
                    
                    if (presignedResult.success) {
                        // ВАЖНО: НЕ кодируем URL, отправляем как есть
                        fileUrl = presignedResult.url;
                    }
                }
                // Если есть старый URL - оставляем как есть
                // else if (q.file_url) уже установлено выше
                
                return {
                    id: q.id,
                    text: q.text,
                    file_url: fileUrl, // ← НЕ закодированный URL
                    file_type: q.file_type,
                    correctOption: q.correct_option,
                    options: q.options || [],
                    // Дополнительные поля для отладки
                    _hasFile: !!(q.file_folder && q.file_name),
                    _fileKey: q.file_folder && q.file_name ? 
                             `${q.file_folder}/${q.file_name}` : null
                };
            })
        );

        return {
            id: result.id,
            title: result.title,
            userId: result.user_id,
            createdAt: result.created_at,
            questions: questionsWithUrls
        };
    } catch (error) {
        console.error('Service error:', error);
        throw error;
    }
}

/**
 * Правильное кодирование URL для фронтенда
 */
static encodeFileUrl(url) {
    if (!url) return null;
    
    try {
        // Разбираем URL на части
        const urlObj = new URL(url);
        
        // Кодируем query параметры
        const encodedSearch = encodeURIComponent(urlObj.search.substring(1));
        
        // Собираем обратно - pathname оставляем как есть, search кодируем
        const encodedUrl = `${urlObj.origin}${urlObj.pathname}?${encodedSearch}`;
        
        console.log('🔗 URL закодирован для фронтенда:');
        console.log('   Оригинальный:', url.substring(0, 80) + '...');
        console.log('   Закодированный:', encodedUrl.substring(0, 80) + '...');
        
        return encodedUrl;
    } catch (error) {
        // Если не удалось распарсить, кодируем целиком
        console.log('⚠️  Не удалось распарсить URL, кодируем целиком');
        return encodeURI(url);
    }
}


    /**
     * Создание опроса с файлами
     * ВАЖНО: Сохраняем file_url для совместимости с фронтом
     */
    static async createSurveyWithQuestions({ user_id, title, questions }) {
        return await sequelize.transaction(async (t) => {
            // 1. Создаем опрос
            const survey = await Survey.create(
                {
                    user_id,
                    title
                },
                { transaction: t }
            );

            // 2. Создаем вопросы и варианты ответов
            for (const question of questions) {
                const { text, correct_option, options, file_url, file_folder, file_name, file_type } = question;

                console.log('📝 Создание вопроса с файлом:', {
                    hasUrl: !!file_url,
                    folder: file_folder,
                    name: file_name,
                    type: file_type
                });

                // Валидация вопроса
                if (!text || !Array.isArray(options)) {
                    throw new Error('Некорректные данные вопроса');
                }

                // Сохраняем BOTH для обратной совместимости:
                // 1. file_url - для текущего фронта
                // 2. file_folder + file_name - для новой системы
                const createdQuestion = await Question.create(
                    {
                        survey_id: survey.id,
                        text,
                        correct_option,
                        file_url: file_url || null, // Сохраняем URL для фронта
                        file_folder: file_folder || null,
                        file_name: file_name || null,
                        file_type: file_type || null
                    },
                    { transaction: t }
                );

                // Создаем варианты ответов
                await Option.bulkCreate(
                    options.map((text, index) => ({
                        question_id: createdQuestion.id,
                        text,
                        option_order: index
                    })),
                    { transaction: t }
                );
            }

            return survey;
        });
    }

    /**
     * Получить временную ссылку для конкретного файла
     */
    static async getFileUrlForQuestion(questionId) {
        try {
            const question = await Question.findByPk(questionId);
            
            if (!question) {
                return { success: false, error: 'Вопрос не найден' };
            }

            let s3Key = null;
            
            // Пробуем получить ключ из новой системы
            if (question.file_folder && question.file_name) {
                s3Key = `${question.file_folder}/${question.file_name}`;
            }
            // Или из старого URL
            else if (question.file_url) {
                try {
                    const urlObj = new URL(question.file_url);
                    // Извлекаем ключ из URL: https://bucket.storage.yandexcloud.net/key
                    s3Key = urlObj.pathname.substring(1); // Убираем первый /
                } catch (e) {
                    console.error('❌ Не удалось извлечь ключ из URL:', question.file_url);
                }
            }

            if (!s3Key) {
                return { success: false, error: 'Файл не найден' };
            }

            // Генерируем новую ссылку на 1 час
            const presignedResult = await generatePresignedUrl(s3Key, 3600);
            
            if (presignedResult.success) {
                // Обновляем file_url в базе (опционально, для кэширования)
                // Можно закомментировать если не хотите обновлять базу
                await question.update({
                    file_url: presignedResult.url
                });
                
                return {
                    success: true,
                    url: presignedResult.url,
                    expiresAt: presignedResult.expiresAt,
                    questionId: questionId,
                    fileType: question.file_type
                };
            } else {
                return {
                    success: false,
                    error: presignedResult.error
                };
            }
            
        } catch (error) {
            console.error('❌ Ошибка получения ссылки:', error);
            return { success: false, error: error.message };
        }
    }

    /**
     * Обновление опроса (сохраняем совместимость)
     */
    static async updateSurvey(surveyId, userId, { title, questions, files }) {
        return await sequelize.transaction(async (t) => {
            // 1. Проверяем, что опрос существует и принадлежит пользователю
            const survey = await Survey.findOne({
                where: { id: surveyId, user_id: userId },
                transaction: t
            });
            if (!survey) throw new Error('Survey not found or not owned by user');

            // 2. Обновляем заголовок опроса
            await survey.update({ title }, { transaction: t });

            // 3. Обрабатываем каждый вопрос
            const incomingQuestionIds = [];
            for (const question of questions) {
                const { 
                    id: questionId, 
                    text, 
                    correct_option, 
                    options, 
                    file_url, // Фронт присылает URL
                    file_folder, 
                    file_name, 
                    file_type 
                } = question;

                // Сохраняем ВСЕ поля для совместимости
                const updateData = {
                    text: text,
                    correct_option: correct_option,
                    file_url: file_url || null, // Сохраняем URL от фронта
                    file_folder: file_folder || null,
                    file_name: file_name || null,
                    file_type: file_type || null
                };

                if (questionId) {
                    // UPDATE EXISTING QUESTION
                    const existingQuestion = await Question.findOne({
                        where: { id: questionId },
                        transaction: t
                    });

                    if (!existingQuestion) {
                        throw new Error(`Question ${questionId} not found`);
                    }

                    await existingQuestion.update(updateData, { transaction: t });
                    incomingQuestionIds.push(questionId);

                    // Обновляем опции
                    await this._updateQuestionOptions(questionId, options, t);
                } else {
                    // CREATE NEW QUESTION
                    const newQuestion = await Question.create(
                        {
                            survey_id: surveyId,
                            text,
                            correct_option,
                            file_url: file_url || null,
                            file_folder: file_folder || null,
                            file_name: file_name || null,
                            file_type: file_type || null
                        },
                        { transaction: t }
                    );

                    incomingQuestionIds.push(newQuestion.id);

                    // Создаем опции для нового вопроса
                    await Option.bulkCreate(
                        options.map((opt, index) => ({
                            question_id: newQuestion.id,
                            text: opt,
                            option_order: index
                        })),
                        { transaction: t }
                    );
                }
            }

            // 4. Удаляем вопросы, которых нет в новом списке
            const questionsToDelete = await Question.findAll({
                where: {
                    survey_id: surveyId,
                    id: { [Op.notIn]: incomingQuestionIds }
                },
                transaction: t
            });

            if (questionsToDelete.length > 0) {
                const questionIdsToDelete = questionsToDelete.map((q) => q.id);
                await Option.destroy({
                    where: { question_id: questionIdsToDelete },
                    transaction: t
                });
                await Question.destroy({
                    where: { id: questionIdsToDelete },
                    transaction: t
                });
            }

            return this.getSurveyById(surveyId);
        });
    }

    static async _updateQuestionOptions(questionId, newOptions, transaction) {
        const existingOptions = await Option.findAll({
            where: { question_id: questionId },
            order: [['id', 'ASC']],
            transaction
        });

        // Обновляем существующие опции
        const updatePromises = existingOptions.slice(0, newOptions.length).map((opt, i) =>
            opt.update(
                {
                    text: newOptions[i],
                    option_order: i
                },
                { transaction }
            )
        );

        await Promise.all(updatePromises);

        // Добавляем новые опции
        if (newOptions.length > existingOptions.length) {
            const newOptsToCreate = newOptions.slice(existingOptions.length);
            await Option.bulkCreate(
                newOptsToCreate.map((opt, i) => ({
                    question_id: questionId,
                    text: opt,
                    option_order: existingOptions.length + i
                })),
                { transaction }
            );
        }

        // Удаляем лишние опции
        if (existingOptions.length > newOptions.length) {
            await Option.destroy({
                where: {
                    id: existingOptions.slice(newOptions.length).map((o) => o.id)
                },
                transaction
            });
        }
    }

    /**
     * Добавить вопрос (сохраняем совместимость)
     */
    static async addQuestion(surveyId, { text, correct_option, options, file_url, file_folder, file_name, file_type }) {
        return await sequelize.transaction(async (t) => {
            const survey = await Survey.findByPk(surveyId, { transaction: t });
            if (!survey) {
                throw new Error('Survey not found');
            }

            // Create the question (сохраняем всё)
            const createdQuestion = await Question.create(
                {
                    survey_id: survey.id,
                    text,
                    correct_option,
                    file_url: file_url || null,
                    file_folder: file_folder || null,
                    file_name: file_name || null,
                    file_type: file_type || null
                },
                { transaction: t }
            );

            // Create the options for the question
            const optionsToCreate = options.map((optionText, index) => ({
                question_id: createdQuestion.id,
                text: optionText,
                option_order: index
            }));

            await Option.bulkCreate(optionsToCreate, { transaction: t });

            return createdQuestion;
        });
    }

    /**
     * Получить опросы пользователя (упрощенная версия)
     */
    static async getSurveysByUserId(userId) {
        return await Survey.findAll({ 
            where: { user_id: userId },
            attributes: ['id', 'title', 'created_at']
        });
    }

    /**
     * Удалить опрос
     */
    static async deleteSurvey(id) {
        const survey = await Survey.findByPk(id);
        if (!survey) throw new Error('Survey not found');

        return await sequelize.transaction(async (t) => {
            // Получаем все вопросы опроса
            const questions = await Question.findAll({ 
                where: { survey_id: id },
                transaction: t 
            });

            const questionIds = questions.map((q) => q.id);
            
            // Удаляем варианты ответов
            await Option.destroy({ 
                where: { question_id: questionIds } 
            }, { transaction: t });

            // Удаляем вопросы
            await Question.destroy({ 
                where: { survey_id: id } 
            }, { transaction: t });

            // Удаляем сам опрос
            await survey.destroy({ transaction: t });
            
            console.log('✅ Опрос удален');
        });
    }
}

module.exports = SurveyService;