/**
 * PSLE Paper Generator
 * Generates printable exam papers following PSLE format
 */

function shuffleCopy(list) {
    const arr = list.slice();
    for (let i = arr.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        const tmp = arr[i];
        arr[i] = arr[j];
        arr[j] = tmp;
    }
    return arr;
}

class PaperGenerator {
    constructor() {
        this.dataManager = new DataManager();
        this.universes = [];
        this.characters = [];
        this.allQuestions = [];
        this.scienceQuestions = [];
        this.selectedQuestions = [];
        this.showingAnswers = false;
        this.currentSubject = 'math';
        
        this.init();
    }
    
    async init() {
        try {
            // Load all data
            await this.dataManager.loadData();
            this.universes = this.dataManager.getUniverses();
            this.characters = this.dataManager.getCharacters();
            
            console.log('📊 Universes loaded:', this.universes);
            console.log('📊 Characters loaded:', this.characters.length);
            
            // Load all math difficulty levels
            await this.dataManager.ensureDifficultyLoaded('P5-P6');
            await this.dataManager.ensureDifficultyLoaded('Challenging');
            await this.dataManager.ensureDifficultyLoaded('PSLE');
            
            this.allQuestions = this.dataManager.data.questions;
            
            // Load science questions
            await this.loadScienceQuestions();
            
            // Populate universe checkboxes
            this.populateUniverseSelection();
            
            console.log(`📚 Loaded ${this.allQuestions.length} math questions from ${this.universes.length} universes`);
            console.log(`🔬 Loaded ${this.scienceQuestions.length} science questions`);
        } catch (error) {
            console.error('Error initializing paper generator:', error);
            alert('Error loading data. Please refresh the page.');
        }
    }
    
    async loadScienceQuestions() {
        try {
            const response = await fetch('data/questions-science.json');
            if (response.ok) {
                this.scienceQuestions = await response.json();
            }
        } catch (error) {
            console.error('Error loading science questions:', error);
            this.scienceQuestions = [];
        }
    }
    
    populateUniverseSelection() {
        const container = document.getElementById('universeSelection');
        container.replaceChildren();
        
        // Add "Select All" option
        const selectAllDiv = document.createElement('div');
        selectAllDiv.innerHTML = `
            <label>
                <input type="checkbox" id="selectAllUniverses" onchange="toggleAllUniverses(this.checked)" checked>
                <strong>Select All</strong>
            </label>
        `;
        container.appendChild(selectAllDiv);
        
        this.universes.forEach(universe => {
            const div = document.createElement('div');
            div.innerHTML = `
                <label>
                    <input type="checkbox" class="universe-checkbox" value="${universe.id}" checked>
                    ${universe.universe_name}
                </label>
            `;
            container.appendChild(div);
        });
    }
    
    getSelectedUniverses() {
        const checkboxes = document.querySelectorAll('.universe-checkbox:checked');
        return Array.from(checkboxes).map(cb => parseInt(cb.value));
    }
    
    getSelectedDifficulties() {
        const subject = document.getElementById('subject').value;
        const difficulties = [];
        
        if (subject === 'math') {
            if (document.getElementById('includeP5P6').checked) difficulties.push('P5-P6');
            if (document.getElementById('includeChallenging').checked) difficulties.push('Challenging');
            if (document.getElementById('includePSLE').checked) difficulties.push('PSLE');
        } else {
            if (document.getElementById('includeP3P4').checked) difficulties.push('P3-P4');
            if (document.getElementById('includeP5P6Sci').checked) difficulties.push('P5-P6');
        }
        
        return difficulties;
    }
    
    selectQuestions(numQuestions, difficulties, universeIds) {
        const subject = document.getElementById('subject').value;
        const questionPool = subject === 'science' ? this.scienceQuestions : this.allQuestions;
        
        // Filter questions by difficulty
        let filteredQuestions = questionPool.filter(q => 
            difficulties.includes(q.difficulty)
        );
        
        if (filteredQuestions.length === 0) {
            alert('No questions available for selected difficulties. Please select at least one difficulty level.');
            return [];
        }
        
        // Shuffle and select questions
        const shuffled = shuffleCopy(filteredQuestions);
        const selected = shuffled.slice(0, Math.min(numQuestions, shuffled.length));
        
        // Assign characters from selected universes
        selected.forEach(question => {
            this.assignCharactersToQuestion(question, universeIds);
        });
        
        return selected;
    }
    
    assignCharactersToQuestion(question, universeIds) {
        // Pick a random universe from selected ones
        const universeId = universeIds[Math.floor(Math.random() * universeIds.length)];
        const universe = this.universes.find(u => u.id === universeId);
        
        // Get characters from this universe
        let universeCharacters = this.characters.filter(c => c.universe_id === universeId);
        
        // Assign characters based on required roles, including any token past the role list.
        const roles = (question.placeholder_roles || []).slice();
        const tokenBlob = [question.template].concat(question.options || [], question.correct_answer || '').join(' ');
        const tokenIndexes = tokenBlob.match(/CHARACTER_(\d+)/g) || [];
        tokenIndexes.forEach((token) => {
            const index = parseInt(token.split('_')[1], 10);
            while (roles.length <= index) roles.push('protagonist');
        });
        const assignedCharacters = {};
        const assignedGenders = {}; // Track gender for each CHARACTER_N index
        const usedCharacters = new Set(); // Track used character names to avoid duplicates
        
        if (universeCharacters.length < roles.length) {
            const roomier = universeIds
                .map(id => this.characters.filter(c => c.universe_id === id))
                .filter(list => list.length >= roles.length);
            if (roomier.length > 0) {
                universeCharacters = roomier[Math.floor(Math.random() * roomier.length)];
            }
        }

        const pickNamed = (list) => {
            const unused = (list || []).filter(c => c && c.name && !usedCharacters.has(c.name));
            if (!unused.length) return null;
            return unused[Math.floor(Math.random() * unused.length)];
        };

        roles.forEach((role, index) => {
            const inUniverse = universeCharacters.filter(c =>
                c.roles && c.roles.includes(role) && !usedCharacters.has(c.name)
            );
            const inSelected = this.characters.filter(c =>
                universeIds.includes(c.universe_id) && c.roles && c.roles.includes(role) && !usedCharacters.has(c.name)
            );
            const anyRole = this.characters.filter(c =>
                c.roles && c.roles.includes(role) && !usedCharacters.has(c.name)
            );
            const char = pickNamed(inUniverse)
                || pickNamed(universeCharacters)
                || pickNamed(inSelected)
                || pickNamed(anyRole)
                || pickNamed(this.characters);
            if (char) {
                assignedCharacters[`CHARACTER_${index}`] = char.name;
                assignedGenders[index] = char.gender || 'male';
                usedCharacters.add(char.name);
            }
        });
        
        // Replace placeholders in template
        let questionText = question.template;
        Object.keys(assignedCharacters).forEach(placeholder => {
            const regex = new RegExp(`\\{${placeholder}\\}`, 'g');
            questionText = questionText.replace(regex, assignedCharacters[placeholder]);
        });
        questionText = this.substituteGenderPronouns(questionText, assignedGenders);
        
        // Replace placeholders in diagram if present
        if (question.diagram) {
            let diagram = question.diagram;
            Object.keys(assignedCharacters).forEach(placeholder => {
                const regex = new RegExp(`\\{${placeholder}\\}`, 'g');
                diagram = diagram.replace(regex, assignedCharacters[placeholder]);
            });
            diagram = this.substituteGenderPronouns(diagram, assignedGenders);
            question.diagramSubstituted = diagram;
        }
        
        // Replace placeholders in experiment_setup if present
        if (question.experiment_setup) {
            let setup = question.experiment_setup;
            Object.keys(assignedCharacters).forEach(placeholder => {
                const regex = new RegExp(`\\{${placeholder}\\}`, 'g');
                setup = setup.replace(regex, assignedCharacters[placeholder]);
            });
            setup = this.substituteGenderPronouns(setup, assignedGenders);
            question.experimentSetupSubstituted = setup;
        }
        
        // Replace placeholders in experiment_data if present
        if (question.experiment_data) {
            let data = question.experiment_data;
            Object.keys(assignedCharacters).forEach(placeholder => {
                const regex = new RegExp(`\\{${placeholder}\\}`, 'g');
                data = data.replace(regex, assignedCharacters[placeholder]);
            });
            data = this.substituteGenderPronouns(data, assignedGenders);
            question.experimentDataSubstituted = data;
        }

        // Replace placeholders in options if present
        if (question.options) {
            question.optionsSubstituted = question.options.map(opt => {
                let text = opt;
                Object.keys(assignedCharacters).forEach(placeholder => {
                    const regex = new RegExp(`\\{${placeholder}\\}`, 'g');
                    text = text.replace(regex, assignedCharacters[placeholder]);
                });
                return this.substituteGenderPronouns(text, assignedGenders);
            });
        }

        // Replace placeholders in correct_answer if present
        if (question.correct_answer) {
            let ca = question.correct_answer;
            Object.keys(assignedCharacters).forEach(placeholder => {
                const regex = new RegExp(`\\{${placeholder}\\}`, 'g');
                ca = ca.replace(regex, assignedCharacters[placeholder]);
            });
            question.correct_answer_substituted = this.substituteGenderPronouns(ca, assignedGenders);
        }
        
        question.questionText = questionText;
        question.universeName = universe ? universe.universe_name : 'General';
    }

    /**
     * Substitute gender pronoun placeholders based on assigned character genders.
     * @param {string} text - Text containing pronoun placeholders.
     * @param {Object} genders - Map of character index to 'male'|'female'.
     */
    substituteGenderPronouns(text, genders) {
        Object.keys(genders).forEach(index => {
            const isFemale = genders[index] === 'female';
            const i = index;
            text = text.replace(new RegExp(`\\{HE_SHE_CAP_${i}\\}`, 'g'),        isFemale ? 'She'      : 'He');
            text = text.replace(new RegExp(`\\{HIS_HER_CAP_${i}\\}`, 'g'),        isFemale ? 'Her'      : 'His');
            text = text.replace(new RegExp(`\\{HE_SHE_${i}\\}`, 'g'),             isFemale ? 'she'      : 'he');
            text = text.replace(new RegExp(`\\{HIM_HER_${i}\\}`, 'g'),            isFemale ? 'her'      : 'him');
            text = text.replace(new RegExp(`\\{HIS_HER_${i}\\}`, 'g'),            isFemale ? 'her'      : 'his');
            text = text.replace(new RegExp(`\\{HIS_HERS_${i}\\}`, 'g'),           isFemale ? 'hers'     : 'his');
            text = text.replace(new RegExp(`\\{HIMSELF_HERSELF_${i}\\}`, 'g'),    isFemale ? 'herself'  : 'himself');
        });
        return text;
    }
    
    generatePaper() {
        const subject = document.getElementById('subject').value;
        const paperType = document.getElementById('paperType').value;
        const numQuestions = parseInt(document.getElementById('numQuestions').value);
        const schoolName = document.getElementById('schoolName').value || 'School Name';
        const examDate = document.getElementById('examDate').value || new Date().toLocaleDateString('en-SG');
        
        const difficulties = this.getSelectedDifficulties();
        
        if (difficulties.length === 0) {
            alert('Please select at least one difficulty level.');
            return;
        }
        
        const universeIds = this.getSelectedUniverses();
        if (universeIds.length === 0) {
            alert('Please select at least one character universe.');
            return;
        }
        
        this.selectedQuestions = this.selectQuestions(numQuestions, difficulties, universeIds);
        
        if (this.selectedQuestions.length === 0) {
            return;
        }
        
        this.renderPaper(paperType, schoolName, examDate, subject);
        
        // Show print and answer buttons
        document.getElementById('printBtn').style.display = 'inline-block';
        document.getElementById('answerBtn').style.display = 'inline-block';
        
        // Scroll to preview
        document.getElementById('previewContainer').scrollIntoView({ behavior: 'smooth' });
    }
    
    renderPaper(paperType, schoolName, examDate, subject) {
        const subjectName = subject === 'science' ? 'Science' : 'Mathematics';
        const container = document.getElementById('previewContainer');
        container.style.display = 'block';
        
        let html = `
            <div class="paper-header">
                <h1>${schoolName}</h1>
                <h2>Primary School Leaving Examination</h2>
                <h2>${subjectName} ${paperType === 'mcq' ? 'Paper 1' : paperType === 'structured' ? 'Paper 2' : 'Practice Paper'}</h2>
            </div>
            
            <div class="paper-info">
                <div>
                    <label>Name:</label>
                    <div style="flex: 1; border-bottom: 1px solid #000;"></div>
                </div>
                <div>
                    <label>Class:</label>
                    <div style="flex: 1; border-bottom: 1px solid #000;"></div>
                </div>
                <div>
                    <label>Date:</label>
                    <span>${examDate}</span>
                </div>
                <div>
                    <label>Time:</label>
                    <span>${this.calculateTime(this.selectedQuestions.length)}</span>
                </div>
            </div>
            
            <div style="background: #fff3cd; padding: 15px; border-radius: 8px; margin-bottom: 30px;">
                <strong>Instructions:</strong>
                <ul style="margin: 10px 0 0 20px; line-height: 1.8;">
                    <li>This paper consists of ${this.selectedQuestions.length} questions.</li>
                    ${paperType === 'mcq' ? '<li>For each question, choose the correct answer from the options given.</li>' : ''}
                    ${paperType === 'structured' ? '<li>Write your answers in the spaces provided.</li>' : ''}
                    <li>Show all your working clearly.</li>
                    <li>Calculators are not allowed.</li>
                </ul>
            </div>
        `;
        
        this.selectedQuestions.forEach((question, index) => {
            html += this.renderQuestion(question, index + 1, paperType);
        });
        
        container.innerHTML = html;
    }
    
    renderQuestion(question, number, paperType) {
        const isMCQ = paperType === 'mcq' || (paperType === 'mixed' && Math.random() > 0.5);
        
        let html = `
            <div class="question-item">
        `;
        
        // Add diagram if present
        if (question.diagramSubstituted) {
            html += `<div class="question-diagram">${question.diagramSubstituted}</div>`;
        }
        
        // Add experiment setup if present
        if (question.experimentSetupSubstituted) {
            html += `<div class="experiment-setup" style="background: #e8f4f8; padding: 15px; margin-bottom: 15px; border-radius: 6px; border-left: 4px solid #2196F3;"><strong>🧪 Experiment Setup:</strong><br>${question.experimentSetupSubstituted}</div>`;
        }
        
        // Add experiment data if present
        if (question.experimentDataSubstituted) {
            html += `<div class="experiment-data" style="background: #f0f4f8; padding: 15px; margin-bottom: 15px; border-radius: 6px; border-left: 4px solid #607D8B;">${question.experimentDataSubstituted}</div>`;
        }
        
        html += `<div class="question-text"><span class="question-number">${number}.</span> ${question.questionText}</div>
        `;
        
        if (isMCQ) {
            html += '<div class="mcq-options">';
            const displayOptions = question.optionsSubstituted || question.options;
            displayOptions.forEach((option, i) => {
                const label = String.fromCharCode(65 + i); // A, B, C, D
                const isCorrect = i === question.answer;
                html += `
                    <div class="mcq-option">
                        <span class="option-label">(${label})</span>
                        <span>${option}</span>
                        ${this.showingAnswers && isCorrect ? ' <strong style="color: #27ae60;">✓ CORRECT</strong>' : ''}
                    </div>
                `;
            });
            html += '</div>';
            
            if (!this.showingAnswers) {
                html += '<div style="margin-top: 15px;"><strong>Answer: _______</strong></div>';
            } else {
                html += `<div style="margin-top: 15px; color: #27ae60;"><strong>Answer: ${String.fromCharCode(65 + question.answer)}</strong></div>`;
            }
        } else {
            // Structured question - show answer space
            const displayOptions = question.optionsSubstituted || question.options;
            const correctAnswer = question.correct_answer_substituted
                || question.correct_answer
                || displayOptions[question.answer];
            
            if (this.showingAnswers) {
                html += `<div style="margin-top: 15px; padding: 15px; background: #d4edda; border-radius: 6px;">
                    <strong style="color: #155724;">Answer: ${correctAnswer}</strong>
                </div>`;
            } else {
                html += `
                    <div class="answer-space"></div>
                    <div class="answer-space"></div>
                `;
            }
        }
        
        html += '</div>';
        return html;
    }
    
    calculateTime(numQuestions) {
        // Roughly 2 minutes per question
        const minutes = numQuestions * 2;
        const hours = Math.floor(minutes / 60);
        const mins = minutes % 60;
        return hours > 0 ? `${hours} hour${hours > 1 ? 's' : ''} ${mins} minutes` : `${mins} minutes`;
    }
    
    showAnswerKey() {
        this.showingAnswers = !this.showingAnswers;
        const subject = document.getElementById('subject').value;
        const paperType = document.getElementById('paperType').value;
        const schoolName = document.getElementById('schoolName').value || 'School Name';
        const examDate = document.getElementById('examDate').value || new Date().toLocaleDateString('en-SG');
        
        this.renderPaper(paperType, schoolName, examDate, subject);
        
        const btn = document.getElementById('answerBtn');
        btn.textContent = this.showingAnswers ? 'Hide Answers' : 'Show Answers';
    }
    
    /**
     * Start online quiz mode
     */
    startOnlineQuiz() {
        const subject = document.getElementById('subject').value;
        const numQuestions = parseInt(document.getElementById('numQuestions').value);
        const difficulties = this.getSelectedDifficulties();
        
        if (difficulties.length === 0) {
            alert('Please select at least one difficulty level.');
            return;
        }
        
        const universeIds = this.getSelectedUniverses();
        if (universeIds.length === 0) {
            alert('Please select at least one character universe.');
            return;
        }
        
        // Select and prepare questions
        this.selectedQuestions = this.selectQuestions(numQuestions, difficulties, universeIds);
        
        if (this.selectedQuestions.length === 0) {
            return;
        }
        
        // Hide configuration, show quiz
        document.querySelector('.generator-container').style.display = 'none';
        const quizSection = document.getElementById('onlineQuizSection');
        quizSection.classList.remove('hidden');
        quizSection.style.display = 'block';
        
        // Reset submit button visibility
        document.getElementById('submitOnlineBtn').style.display = 'inline-block';
        
        // Render online quiz
        this.renderOnlineQuiz();
        
        window.scrollTo(0, 0);
    }
    
    /**
     * Render online quiz interface
     */
    renderOnlineQuiz() {
        const container = document.getElementById('onlineQuestionContainer');
        const infoDiv = document.getElementById('onlineQuizInfo');
        
        infoDiv.innerHTML = `${this.selectedQuestions.length} Questions | Time: ${this.calculateTime(this.selectedQuestions.length)}`;
        
        let html = '';
        
        this.selectedQuestions.forEach((question, index) => {
            // Use the pre-substituted questionText created by assignCharactersToQuestion
            const questionText = question.questionText || question.template;
            const selectedAnswer = null; // Track if user selected this
            
            html += `
                <div class="question-item" data-question-index="${index}">
                    <div class="question-number">Question ${index + 1}</div>`;
            
            // Add diagram if present
            if (question.diagramSubstituted) {
                html += `<div class="question-diagram">${question.diagramSubstituted}</div>`;
            }
            
            // Add experiment setup if present
            if (question.experimentSetupSubstituted) {
                html += `<div class="experiment-setup" style="background: #e8f4f8; padding: 15px; margin-bottom: 15px; border-radius: 6px; border-left: 4px solid #2196F3;"><strong>🧪 Experiment Setup:</strong><br>${question.experimentSetupSubstituted}</div>`;
            }
            
            // Add experiment data if present
            if (question.experimentDataSubstituted) {
                html += `<div class="experiment-data" style="background: #f0f4f8; padding: 15px; margin-bottom: 15px; border-radius: 6px; border-left: 4px solid #607D8B;">${question.experimentDataSubstituted}</div>`;
            }
            
            html += `<div class="question-text">${questionText}</div>
                    <div class="options">
            `;
            
            question.options.forEach((option, optIndex) => {
                const letter = String.fromCharCode(65 + optIndex); // A, B, C, D
                html += `
                    <div class="option" data-question="${index}" data-option="${optIndex}">
                        <span class="option-letter">${letter}</span>
                        <span class="option-text">${option}</span>
                    </div>
                `;
            });
            
            html += `
                    </div>
                    <div id="feedback-${index}" class="feedback-message" style="margin-top: 15px; padding: 12px; border-radius: 6px; display: none;"></div>
                </div>
            `;
        });
        
        container.innerHTML = html;
        
        // Add click handlers to options
        container.querySelectorAll('.option').forEach(optionEl => {
            optionEl.addEventListener('click', (e) => {
                const questionIndex = parseInt(optionEl.getAttribute('data-question'));
                const optionIndex = parseInt(optionEl.getAttribute('data-option'));
                
                // Remove selected class from all options in this question
                const questionDiv = optionEl.closest('.question-item');
                questionDiv.querySelectorAll('.option').forEach(opt => opt.classList.remove('selected'));
                
                // Add selected class to clicked option
                optionEl.classList.add('selected');
            });
        });
    }
    
    /**
     * Submit and grade online quiz
     */
    submitOnlineQuiz() {
        let correct = 0;
        let answered = 0;
        
        this.selectedQuestions.forEach((question, index) => {
            const questionDiv = document.querySelector(`[data-question-index="${index}"]`);
            const selectedOption = questionDiv.querySelector('.option.selected');
            const feedbackDiv = document.getElementById(`feedback-${index}`);
            
            if (selectedOption) {
                answered++;
                const userAnswer = parseInt(selectedOption.getAttribute('data-option'));
                const isCorrect = userAnswer === question.answer;
                
                if (isCorrect) {
                    correct++;
                    selectedOption.classList.add('correct');
                    feedbackDiv.style.display = 'block';
                    feedbackDiv.style.background = '#d4edda';
                    feedbackDiv.style.color = '#155724';
                    feedbackDiv.innerHTML = '✓ Correct!';
                } else {
                    selectedOption.classList.add('incorrect');
                    // Also highlight the correct answer
                    const correctOption = questionDiv.querySelector(`.option[data-option="${question.answer}"]`);
                    if (correctOption) {
                        correctOption.classList.add('correct');
                    }
                    feedbackDiv.style.display = 'block';
                    feedbackDiv.style.background = '#f8d7da';
                    feedbackDiv.style.color = '#721c24';
                    const correctLabel = String.fromCharCode(65 + question.answer);
                    feedbackDiv.innerHTML = `✗ Incorrect. The correct answer is (${correctLabel}) ${question.options[question.answer]}`;
                }
            } else {
                feedbackDiv.style.display = 'block';
                feedbackDiv.style.background = '#fff3cd';
                feedbackDiv.style.color = '#856404';
                feedbackDiv.innerHTML = '⚠ Not answered';
                // Highlight correct answer
                const correctOption = questionDiv.querySelector(`.option[data-option="${question.answer}"]`);
                if (correctOption) {
                    correctOption.classList.add('correct');
                }
            }
            
            // Disable further clicks on options
            questionDiv.querySelectorAll('.option').forEach(opt => {
                opt.style.pointerEvents = 'none';
            });
        });
        
        // Show summary
        const percentage = answered > 0 ? Math.round((correct / answered) * 100) : 0;
        const summaryHtml = `
            <div style="background: #e3f2fd; border: 2px solid #2196f3; border-radius: 12px; padding: 25px; margin-top: 30px; text-align: center;">
                <h3 style="color: #1565c0; margin-bottom: 15px;">Quiz Results</h3>
                <div style="font-size: 18px; color: #424242;">
                    <p style="margin: 10px 0;"><strong>Answered:</strong> ${answered} / ${this.selectedQuestions.length}</p>
                    <p style="margin: 10px 0;"><strong>Correct:</strong> ${correct} / ${answered}</p>
                    <p style="margin: 10px 0; font-size: 24px; color: ${percentage >= 70 ? '#27ae60' : '#e74c3c'};"><strong>Score: ${percentage}%</strong></p>
                </div>
            </div>
        `;
        
        document.getElementById('onlineQuestionContainer').insertAdjacentHTML('beforeend', summaryHtml);
        document.getElementById('submitOnlineBtn').style.display = 'none';
        
        window.scrollTo(0, document.body.scrollHeight);
    }
}

// Global functions
function toggleAllUniverses(checked) {
    document.querySelectorAll('.universe-checkbox').forEach(cb => {
        cb.checked = checked;
    });
}

function updateModeUI() {
    const mode = document.getElementById('quizMode').value;
    const paperTypeGroup = document.getElementById('paperTypeGroup');
    const generateBtn = document.getElementById('generateBtn');
    
    if (mode === 'online') {
        paperTypeGroup.style.display = 'none';
        generateBtn.textContent = 'Start Online Quiz';
    } else {
        paperTypeGroup.style.display = 'block';
        generateBtn.textContent = 'Generate Paper';
    }
}

function updateSubjectUI() {
    const subject = document.getElementById('subject').value;
    const mathDifficulties = document.getElementById('mathDifficulties');
    const scienceDifficulties = document.getElementById('scienceDifficulties');
    
    if (subject === 'science') {
        mathDifficulties.style.display = 'none';
        scienceDifficulties.style.display = 'block';
    } else {
        mathDifficulties.style.display = 'block';
        scienceDifficulties.style.display = 'none';
    }
}

function generatePaper() {
    const mode = document.getElementById('quizMode').value;
    if (mode === 'online') {
        paperGenerator.startOnlineQuiz();
    } else {
        paperGenerator.generatePaper();
    }
}

function submitOnlineQuiz() {
    paperGenerator.submitOnlineQuiz();
}

function backToConfig() {
    document.querySelector('.generator-container').style.display = 'block';
    document.getElementById('onlineQuizSection').classList.add('hidden');
    document.getElementById('onlineQuizSection').style.display = 'none';
    window.scrollTo(0, 0);
}

function showAnswerKey() {
    paperGenerator.showAnswerKey();
}

// Initialize on page load
let paperGenerator;
window.addEventListener('DOMContentLoaded', () => {
    paperGenerator = new PaperGenerator();
    updateModeUI(); // Initialize UI based on default mode
});
