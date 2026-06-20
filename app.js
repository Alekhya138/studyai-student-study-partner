// ==========================================
// StudyAI App State Management
// ==========================================
const state = {
  subjects: [],
  examDate: '',
  dailyHours: 4,
  studyStyle: 'spaced',
  streak: 0,
  totalHoursStudied: 0,
  planGenerated: false,
  calendarDays: [],
  todayTasks: [],
  flashcards: [
    { id: 1, subject: 'General', question: 'What is the Feynman Technique?', answer: 'A learning method where you explain a concept in simple terms as if teaching a child. This quickly highlights gaps in your understanding.', status: 'new' },
    { id: 2, subject: 'General', question: 'What is Spaced Repetition?', answer: 'An active recall technique where you review material at increasing intervals (e.g., 1 day, 3 days, 7 days) to strengthen long-term memory retrieval.', status: 'new' }
  ],
  currentCardIndex: 0,
  chatHistory: []
};

// Initialize App
document.addEventListener('DOMContentLoaded', () => {
  loadFromLocalStorage();
  initTabs();
  initSubjectCreator();
  initPlannerForm();
  initPomodoroTimer();
  initFlashcardDeck();
  initAICoach();
  
  // Set default exam date to 14 days from now if empty
  const examInput = document.getElementById('examDate');
  if (!examInput.value) {
    const futureDate = new Date();
    futureDate.setDate(futureDate.getDate() + 14);
    examInput.value = futureDate.toISOString().split('T')[0];
  }

  updateDashboardStats();
  renderSubjects();
  
  if (state.planGenerated) {
    renderSchedule();
    evaluatePlanHealth();
  }
});

// Load / Save Local Storage
function saveToLocalStorage() {
  localStorage.setItem('studyai_state', JSON.stringify(state));
}

function loadFromLocalStorage() {
  const saved = localStorage.getItem('studyai_state');
  if (saved) {
    try {
      const parsed = JSON.parse(saved);
      Object.assign(state, parsed);
      // Ensure flashcards don't end up empty
      if (!state.flashcards || state.flashcards.length === 0) {
        state.flashcards = [
          { id: 1, subject: 'General', question: 'What is the Feynman Technique?', answer: 'A learning method where you explain a concept in simple terms as if teaching a child. This quickly highlights gaps in your understanding.', status: 'new' },
          { id: 2, subject: 'General', question: 'What is Spaced Repetition?', answer: 'An active recall technique where you review material at increasing intervals (e.g., 1 day, 3 days, 7 days) to strengthen long-term memory retrieval.', status: 'new' }
        ];
      }
    } catch (e) {
      console.error('Error loading saved state:', e);
    }
  }
}

// ==========================================
// Navigation and Tabs
// ==========================================
function initTabs() {
  const navBtns = document.querySelectorAll('.nav-btn');
  const panes = document.querySelectorAll('.tab-pane');

  navBtns.forEach(btn => {
    btn.addEventListener('click', () => {
      const targetTab = btn.getAttribute('data-tab');
      
      // Update Buttons
      navBtns.forEach(b => b.classList.remove('active'));
      btn.classList.add('active');

      // Update Panes
      panes.forEach(pane => {
        if (pane.id === targetTab) {
          pane.classList.add('active');
        } else {
          pane.classList.remove('active');
        }
      });
    });
  });

  // Logo link to Planner
  document.getElementById('headerLogo').addEventListener('click', () => {
    document.getElementById('btnTabPlanner').click();
  });
}

// ==========================================
// Subject Builder
// ==========================================
function initSubjectCreator() {
  const addBtn = document.getElementById('btnAddSubject');
  const subInput = document.getElementById('subjectName');
  const diffSelect = document.getElementById('subjectDifficulty');

  addBtn.addEventListener('click', () => {
    const name = subInput.value.trim();
    const difficulty = diffSelect.value;

    if (!name) {
      alert('Please enter a subject name.');
      return;
    }

    // Check duplicate
    if (state.subjects.some(s => s.name.toLowerCase() === name.toLowerCase())) {
      alert('This subject is already added!');
      return;
    }

    state.subjects.push({ name, difficulty });
    saveToLocalStorage();
    renderSubjects();
    updateCardSubjectDropdown();

    subInput.value = '';
    subInput.focus();
  });

  // Enter key trigger
  subInput.addEventListener('keypress', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      addBtn.click();
    }
  });
}

function renderSubjects() {
  const grid = document.getElementById('addedSubjectsGrid');
  const placeholder = document.getElementById('noSubjectsPlaceholder');

  if (state.subjects.length === 0) {
    grid.style.display = 'none';
    placeholder.style.display = 'block';
    return;
  }

  placeholder.style.display = 'none';
  grid.style.display = 'grid';
  grid.innerHTML = '';

  state.subjects.forEach((sub, index) => {
    const chip = document.createElement('div');
    chip.className = 'subject-chip';
    chip.innerHTML = `
      <div class="subject-chip-info">
        <span class="subject-chip-name" title="${sub.name}">${sub.name}</span>
        <span class="subject-chip-diff ${sub.difficulty}">${sub.difficulty}</span>
      </div>
      <button class="subject-chip-delete" data-index="${index}" title="Remove Subject">
        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg>
      </button>
    `;

    chip.querySelector('.subject-chip-delete').addEventListener('click', (e) => {
      const idx = parseInt(e.currentTarget.getAttribute('data-index'));
      state.subjects.splice(idx, 1);
      saveToLocalStorage();
      renderSubjects();
      updateCardSubjectDropdown();
    });

    grid.appendChild(chip);
  });
}

function updateCardSubjectDropdown() {
  const select = document.getElementById('cardSubjectSelect');
  if (!select) return;

  select.innerHTML = '<option value="General">General</option>';
  state.subjects.forEach(sub => {
    select.innerHTML += `<option value="${sub.name}">${sub.name}</option>`;
  });
}

// ==========================================
// Study Planner Core Algorithm
// ==========================================
function initPlannerForm() {
  const form = document.getElementById('studyPlanForm');
  form.addEventListener('submit', (e) => {
    e.preventDefault();

    if (state.subjects.length === 0) {
      alert('Please add at least one subject before generating your plan.');
      return;
    }

    state.examDate = document.getElementById('examDate').value;
    state.dailyHours = parseFloat(document.getElementById('dailyHours').value);
    state.studyStyle = document.getElementById('studyStyle').value;

    generatePlan();
  });
}

function generatePlan() {
  const today = new Date();
  const exam = new Date(state.examDate);

  // Set times to midnight for date diff
  today.setHours(0, 0, 0, 0);
  exam.setHours(0, 0, 0, 0);

  const diffTime = exam.getTime() - today.getTime();
  const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));

  if (diffDays <= 0) {
    alert('Please pick an exam target date in the future!');
    return;
  }

  // Weight difficulty: high = 3, medium = 2, low = 1
  const diffWeights = { high: 3, medium: 2, low: 1 };
  let totalWeight = 0;
  state.subjects.forEach(sub => {
    totalWeight += diffWeights[sub.difficulty] || 1;
  });

  // Formulate calendar days
  const calendar = [];
  const stylesInfo = {
    spaced: { prefix: 'Review & active recall on', suffix: 'spaced blocks' },
    pomodoro: { prefix: 'Focus rounds on', suffix: 'Pomodoro rounds' },
    block: { prefix: 'Deep study of', suffix: 'deep block sessions' },
    sprint: { prefix: 'High-intensity review of', suffix: 'cram sprint' }
  };
  const modeText = stylesInfo[state.studyStyle] || stylesInfo.spaced;

  for (let i = 0; i < diffDays; i++) {
    const dayDate = new Date(today);
    dayDate.setDate(today.getDate() + i);

    // Subject rotation based on weights
    const tasksForDay = [];
    
    // Distribute subjects proportionally
    let subjectIndex = i % state.subjects.length;
    let mainSubject = state.subjects[subjectIndex];

    // Determine target hours for the day
    let duration = state.dailyHours;

    // Define task milestones (e.g. active study vs practice)
    let milestone = 'Concept Comprehension';
    if (i >= diffDays * 0.75) {
      milestone = 'Full Simulation Mock Exam';
    } else if (i >= diffDays * 0.5) {
      milestone = 'Active Recall & Weak Spots';
    } else if (i >= diffDays * 0.25) {
      milestone = 'Formula & Flashcard Review';
    }

    tasksForDay.push({
      subject: mainSubject.name,
      difficulty: mainSubject.difficulty,
      hours: duration,
      milestone: milestone,
      completed: false,
      description: `${modeText.prefix} ${mainSubject.name} (${milestone})`
    });

    calendar.push({
      dayIndex: i + 1,
      dateString: dayDate.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' }),
      tasks: tasksForDay,
      isToday: i === 0
    });
  }

  state.calendarDays = calendar;
  state.planGenerated = true;
  
  // Set today's active tasks
  state.todayTasks = calendar[0] ? calendar[0].tasks.map((t, idx) => ({ ...t, id: idx })) : [];
  
  if (state.streak === 0) {
    state.streak = 1;
  }

  saveToLocalStorage();
  updateDashboardStats();
  renderSchedule();
  evaluatePlanHealth();

  // Navigate to Schedule page
  document.getElementById('btnTabSchedule').click();

  // Welcome message from AI Coach about new plan
  triggerCoachWelcomeMessage();
}

function renderSchedule() {
  const container = document.getElementById('timelineContainer');
  const checklist = document.getElementById('goalsChecklist');
  const dateDisplay = document.getElementById('goalsDateDisplay');

  if (!state.planGenerated || state.calendarDays.length === 0) {
    return;
  }

  // Set target date text
  const todayObj = state.calendarDays[0];
  dateDisplay.innerText = todayObj ? todayObj.dateString : 'Today';

  // 1. Render Checklist
  checklist.innerHTML = '';
  if (state.todayTasks.length === 0) {
    checklist.innerHTML = '<div class="empty-schedule-placeholder"><p>🎉 All goals for today are completed!</p></div>';
  } else {
    state.todayTasks.forEach(task => {
      const item = document.createElement('div');
      item.className = `checklist-item ${task.completed ? 'completed' : ''}`;
      item.setAttribute('data-id', task.id);
      item.innerHTML = `
        <div class="checkbox-custom">
          <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>
        </div>
        <div class="checklist-content">
          <span class="checklist-title">${task.description}</span>
          <div class="checklist-meta">
            <span class="checklist-badge ${task.difficulty}">${task.difficulty}</span>
            <span>•</span>
            <span>⏱️ ${task.hours} hrs needed</span>
          </div>
        </div>
      `;

      item.addEventListener('click', () => {
        task.completed = !task.completed;
        if (task.completed) {
          state.totalHoursStudied += task.hours;
        } else {
          state.totalHoursStudied = Math.max(0, state.totalHoursStudied - task.hours);
        }
        
        saveToLocalStorage();
        renderSchedule();
        updateDashboardStats();
      });

      checklist.appendChild(item);
    });
  }

  // 2. Render Timeline Calendar
  container.innerHTML = '';
  state.calendarDays.forEach(day => {
    const dayDiv = document.createElement('div');
    dayDiv.className = `timeline-day ${day.isToday ? 'today' : ''}`;
    
    let tasksHTML = '';
    day.tasks.forEach(t => {
      tasksHTML += `
        <div class="day-task-card ${t.difficulty}">
          <div>
            <span class="day-task-name">${t.subject}</span>
            <div class="day-task-details">${t.description}</div>
          </div>
          <span class="small-badge">${t.hours}h</span>
        </div>
      `;
    });

    dayDiv.innerHTML = `
      <div class="timeline-day-meta">
        <span class="day-number">Day ${day.dayIndex}</span>
        <span class="day-label">${day.dateString}</span>
        ${day.isToday ? '<span class="day-today-indicator">Today</span>' : ''}
      </div>
      <div class="timeline-day-tasks">
        ${tasksHTML}
      </div>
    `;

    container.appendChild(dayDiv);
  });
}

function updateDashboardStats() {
  document.getElementById('statStreak').innerText = state.streak;
  document.getElementById('statHours').innerText = `${state.totalHoursStudied.toFixed(1)}h`;
  
  // Calculate completion percentage
  let pct = 0;
  if (state.planGenerated && state.todayTasks.length > 0) {
    const completedCount = state.todayTasks.filter(t => t.completed).length;
    pct = Math.round((completedCount / state.todayTasks.length) * 100);
  }
  
  // Update header stats
  document.getElementById('statProgress').innerText = `${pct}%`;

  // Update ring on the schedule tab
  const ring = document.getElementById('todayProgressRing');
  const percentText = document.getElementById('todayProgressPercent');
  if (ring && percentText) {
    percentText.innerText = `${pct}%`;
    const radius = ring.r.baseVal.value;
    const circumference = 2 * Math.PI * radius;
    const offset = circumference - (pct / 100) * circumference;
    ring.style.strokeDasharray = circumference;
    ring.style.strokeDashoffset = offset;
  }
}

// Evaluate schedule difficulty distribution
function evaluatePlanHealth() {
  const bar = document.querySelector('.health-bar');
  const label = document.getElementById('healthScoreLabel');
  const advice = document.getElementById('healthAdviceText');
  if (!bar || !label || !advice) return;

  if (!state.planGenerated || state.subjects.length === 0) {
    bar.style.width = '10%';
    label.innerText = 'Not Configured';
    advice.innerText = 'Set up a study plan to evaluate the structure health.';
    return;
  }

  // Evaluate hours load
  let score = 90;
  let text = 'Excellent Balance';
  let message = 'Your plan distributes work evenly. Focus on active review sessions!';

  if (state.dailyHours > 6) {
    score = 65;
    text = 'High Fatigue Risk';
    message = 'Studying over 6 hours daily can decrease retention. Try Pomodoro mode to divide content.';
  } else if (state.dailyHours < 2) {
    score = 80;
    text = 'Moderate Load';
    message = 'Slightly low study volume. Ensure you use flashcards for quick revision intervals.';
  }

  const hardSubjects = state.subjects.filter(s => s.difficulty === 'high').length;
  if (hardSubjects > 2 && state.dailyHours < 4) {
    score -= 15;
    text = 'Compressed Pressure';
    message = 'Multiple hard subjects with low daily hours. Consider increasing study time by 1 hour.';
  }

  bar.style.width = `${score}%`;
  label.innerText = `${text} (${score}/100)`;
  advice.innerText = message;
}

// ==========================================
// Active Study: Pomodoro Timer
// ==========================================
let timerInterval = null;
let timerTimeLeft = 25 * 60; // seconds
let timerTotalDuration = 25 * 60;
let timerIsRunning = false;

function initPomodoroTimer() {
  const startBtn = document.getElementById('btnTimerStart');
  const resetBtn = document.getElementById('btnTimerReset');
  const clockText = document.getElementById('timerText');
  const statusLabel = document.getElementById('timerStatusLabel');
  const subjectAssign = document.getElementById('timerSubjectAssign');
  const modeBtns = document.querySelectorAll('.mode-btn');

  // Load subject assign details
  function updateTimerSubjectLabel() {
    if (state.subjects.length > 0) {
      subjectAssign.innerText = state.subjects[0].name;
    } else {
      subjectAssign.innerText = 'General Revision';
    }
  }
  updateTimerSubjectLabel();

  // Mode Selection
  modeBtns.forEach(btn => {
    btn.addEventListener('click', () => {
      modeBtns.forEach(b => b.classList.remove('active'));
      btn.classList.add('active');

      const minutes = parseInt(btn.getAttribute('data-duration'));
      timerTimeLeft = minutes * 60;
      timerTotalDuration = minutes * 60;
      
      let label = 'Ready to Focus';
      if (minutes === 5) label = 'Short Break';
      if (minutes === 15) label = 'Long Rest';

      statusLabel.innerText = label;
      
      pauseTimer();
      updateClockDisplay();
    });
  });

  // Start / Pause Control
  startBtn.addEventListener('click', () => {
    if (timerIsRunning) {
      pauseTimer();
    } else {
      startTimer();
    }
  });

  // Reset Control
  resetBtn.addEventListener('click', () => {
    pauseTimer();
    const activeBtn = document.querySelector('.mode-btn.active');
    const minutes = activeBtn ? parseInt(activeBtn.getAttribute('data-duration')) : 25;
    timerTimeLeft = minutes * 60;
    timerTotalDuration = minutes * 60;
    updateClockDisplay();
  });

  function startTimer() {
    timerIsRunning = true;
    startBtn.innerText = 'Pause Session';
    startBtn.classList.remove('btn-primary');
    startBtn.classList.add('btn-secondary');
    
    // Status text adjustment
    const activeBtn = document.querySelector('.mode-btn.active');
    const minutes = activeBtn ? parseInt(activeBtn.getAttribute('data-duration')) : 25;
    statusLabel.innerText = minutes === 25 ? 'Deep Focus Session' : 'Rest Phase';

    timerInterval = setInterval(() => {
      timerTimeLeft--;
      updateClockDisplay();

      if (timerTimeLeft <= 0) {
        clearInterval(timerInterval);
        timerIsRunning = false;
        
        // Play Alarm Audio safely (synth beep fallback if blocked)
        const alarmAudio = document.getElementById('soundTimerEnd');
        if (alarmAudio) {
          alarmAudio.play().catch(() => {
            // Audio context fallback
            const ctx = new (window.AudioContext || window.webkitAudioContext)();
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();
            osc.connect(gain);
            gain.connect(ctx.destination);
            osc.frequency.setValueAtTime(880, ctx.currentTime); // A5 note
            gain.gain.setValueAtTime(0.5, ctx.currentTime);
            osc.start();
            osc.stop(ctx.currentTime + 0.8);
          });
        }
        
        alert('Timer round completed! Great job.');
        
        // If it was a pomodoro, credit some hours
        if (timerTotalDuration === 25 * 60) {
          state.totalHoursStudied += 0.42; // credit 25 mins
          saveToLocalStorage();
          updateDashboardStats();
          renderSchedule();
        }

        // Reset display
        startBtn.innerText = 'Start Session';
        startBtn.classList.add('btn-primary');
        startBtn.classList.remove('btn-secondary');
        statusLabel.innerText = 'Session Finished';
      }
    }, 1000);
  }

  function pauseTimer() {
    timerIsRunning = false;
    clearInterval(timerInterval);
    startBtn.innerText = 'Resume';
    startBtn.classList.add('btn-primary');
    startBtn.classList.remove('btn-secondary');
    statusLabel.innerText = 'Session Paused';
  }

  function updateClockDisplay() {
    const mins = Math.floor(timerTimeLeft / 60);
    const secs = timerTimeLeft % 60;
    clockText.innerText = `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;

    // Update circular outline dash
    const circle = document.getElementById('timerProgressCircle');
    if (circle) {
      const progress = timerTimeLeft / timerTotalDuration;
      const circumference = 534; // 2 * PI * 85
      const offset = progress * circumference;
      circle.style.strokeDashoffset = circumference - offset;
    }
  }

  // Hook into Quick Pomodoro button in schedule tab
  document.getElementById('btnQuickPomodoro').addEventListener('click', () => {
    document.getElementById('btnTabActiveStudy').click();
    document.getElementById('btnModePomodoro').click();
    startTimer();
  });
}

// ==========================================
// Active Recall: Flashcards
// ==========================================
function initFlashcardDeck() {
  const cardElement = document.getElementById('flashcardElement');
  const indexDisplay = document.getElementById('cardIndexDisplay');
  const frontText = document.getElementById('cardFrontText');
  const backText = document.getElementById('cardBackText');
  const tagDisplay = document.getElementById('cardTag');

  const prevBtn = document.getElementById('btnPrevCard');
  const nextBtn = document.getElementById('btnNextCard');
  
  const masterBtn = document.getElementById('btnMarkMastered');
  const reviewBtn = document.getElementById('btnMarkReview');
  const deleteBtn = document.getElementById('btnDeleteCard');

  // Modal actions
  const openModalBtn = document.getElementById('btnOpenCardCreator');
  const closeModalBtn = document.getElementById('btnCloseCardCreator');
  const modal = document.getElementById('cardCreatorModal');
  const form = document.getElementById('flashcardForm');

  // Click card to flip
  cardElement.addEventListener('click', () => {
    cardElement.classList.toggle('flipped');
  });

  // Prev / Next actions
  prevBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    if (state.flashcards.length === 0) return;
    cardElement.classList.remove('flipped');
    setTimeout(() => {
      state.currentCardIndex = (state.currentCardIndex - 1 + state.flashcards.length) % state.flashcards.length;
      renderActiveCard();
    }, 150);
  });

  nextBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    if (state.flashcards.length === 0) return;
    cardElement.classList.remove('flipped');
    setTimeout(() => {
      state.currentCardIndex = (state.currentCardIndex + 1) % state.flashcards.length;
      renderActiveCard();
    }, 150);
  });

  // Mastered / Review
  masterBtn.addEventListener('click', () => {
    if (state.flashcards.length === 0) return;
    state.flashcards[state.currentCardIndex].status = 'mastered';
    saveToLocalStorage();
    alert('Marked as Mastered! Excellent progress.');
    renderActiveCard();
  });

  reviewBtn.addEventListener('click', () => {
    if (state.flashcards.length === 0) return;
    state.flashcards[state.currentCardIndex].status = 'review';
    saveToLocalStorage();
    alert('Tagged for quick review session later.');
    renderActiveCard();
  });

  deleteBtn.addEventListener('click', () => {
    if (state.flashcards.length === 0) return;
    state.flashcards.splice(state.currentCardIndex, 1);
    state.currentCardIndex = Math.max(0, state.currentCardIndex - 1);
    saveToLocalStorage();
    renderActiveCard();
  });

  // Modal open/close
  openModalBtn.addEventListener('click', () => {
    updateCardSubjectDropdown();
    modal.classList.add('active');
  });
  closeModalBtn.addEventListener('click', () => modal.classList.remove('active'));

  // Form submit add card
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const tag = document.getElementById('cardSubjectSelect').value;
    const question = document.getElementById('cardQuestion').value.trim();
    const answer = document.getElementById('cardAnswer').value.trim();

    state.flashcards.push({
      id: Date.now(),
      subject: tag,
      question,
      answer,
      status: 'new'
    });

    state.currentCardIndex = state.flashcards.length - 1;
    saveToLocalStorage();
    renderActiveCard();

    // Reset Form
    document.getElementById('cardQuestion').value = '';
    document.getElementById('cardAnswer').value = '';
    modal.classList.remove('active');
  });

  function renderActiveCard() {
    if (state.flashcards.length === 0) {
      frontText.innerText = 'No flashcards in your collection. Click "+ New Card" to add one!';
      backText.innerText = 'Create a card and start active recall practice!';
      tagDisplay.innerText = 'Empty';
      indexDisplay.innerText = '0 / 0';
      return;
    }

    const card = state.flashcards[state.currentCardIndex];
    let statusGlow = '';
    if (card.status === 'mastered') statusGlow = ' [Mastered]';
    if (card.status === 'review') statusGlow = ' [Needs Review]';

    frontText.innerText = card.question;
    backText.innerText = card.answer;
    tagDisplay.innerText = `${card.subject}${statusGlow}`;
    indexDisplay.innerText = `${state.currentCardIndex + 1} / ${state.flashcards.length}`;
  }

  // Initial load
  renderActiveCard();
}

// ==========================================
// Chatbot Engine: AI Coach
// ==========================================
function initAICoach() {
  const form = document.getElementById('chatForm');
  const input = document.getElementById('chatInput');
  const messageStream = document.getElementById('chatMessages');
  const chips = document.querySelectorAll('.prompt-chip');

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const val = input.value.trim();
    if (!val) return;

    submitUserMessage(val);
    input.value = '';
  });

  chips.forEach(chip => {
    chip.addEventListener('click', () => {
      const prompt = chip.getAttribute('data-prompt');
      submitUserMessage(prompt);
    });
  });

  function submitUserMessage(text) {
    // Append user message bubble
    appendMessage(text, 'user');
    
    // Simulate AI response stream
    setTimeout(() => {
      generateCoachResponse(text);
    }, 600);
  }

  function appendMessage(text, sender) {
    const bubble = document.createElement('div');
    bubble.className = `chat-message ${sender}`;
    
    const time = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    bubble.innerHTML = `
      <div class="message-content">${formatMessageMarkdown(text)}</div>
      <span class="message-time">${time}</span>
    `;

    messageStream.appendChild(bubble);
    messageStream.scrollTop = messageStream.scrollHeight;
  }

  function formatMessageMarkdown(text) {
    // Basic formatting helper
    return text
      .replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>')
      .replace(/\*(.*?)\*/g, '<em>$1</em>')
      .replace(/\n/g, '<br>');
  }

  function generateCoachResponse(userText) {
    const query = userText.toLowerCase();
    let reply = "";

    // 1. Contextual elements
    const hasSubjects = state.subjects.length > 0;
    const subjectList = state.subjects.map(s => s.name).join(', ');
    const hardSubjects = state.subjects.filter(s => s.difficulty === 'high').map(s => s.name).join(', ');

    // 2. Response routing
    if (query.includes('active recall') || query.includes('recall') || query.includes('strategies')) {
      reply = `🧠 **Active Recall is the gold standard of studying.** Here is how we should apply it to your profile:\n\n`;
      if (hasSubjects) {
        reply += `For your target courses (${subjectList}), avoid simply highlight reading. Instead, close the book and write down everything you remember. `;
        if (hardSubjects) {
          reply += `Specifically for hard topics like **${hardSubjects}**, create quiz questions after reading each page and answer them tomorrow morning.`;
        }
      } else {
        reply += `Pick your core topic. Close your laptop/book, write a quick 3-sentence summary of what you just learned, and verify against the source material.`;
      }
    } 
    else if (query.includes('pomodoro') || query.includes('time') || query.includes('burnout')) {
      reply = `⏱️ **The Pomodoro Technique maintains cognitive stamina.**\n\n1. Use our active timer in the **Active Study** tab set to 25 minutes.\n2. Work with 100% focus—no phones or tabs.\n3. Take a strict 5-minute break to walk around (don't browse social media, let your brain reset).\n4. After 4 rounds, take a longer 15-minute break.\n\n*Tip:* If you study **${state.dailyHours} hours a day**, that translates to about 8 to 9 Pomodoro blocks. Plan for 4 blocks in the morning and 4 in the evening.`;
    }
    else if (query.includes('anxious') || query.includes('anxiety') || query.includes('stress') || query.includes('exam pressure')) {
      reply = `😌 **Exam anxiety is completely manageable.**\n\nTry these cognitive framing steps:\n- **Box Breathing:** Inhale for 4 seconds, hold for 4, exhale for 4, hold for 4. Repeat 3 times before starting your study block.\n- **Mock Practice:** The best way to reduce anxiety is familiarity. Set up mock exams on our schedule calendar. Simulating the exam environment reduces physiological stress on the actual date.\n- **Study Limits:** Ensure you wrap up your study hours at least 1.5 hours before bedtime. Rest is vital for sleep consolidation.`;
    }
    else if (query.includes('feynman') || query.includes('explain')) {
      reply = `🎓 **The Feynman Technique works in 4 easy steps:**\n\n1. **Choose a Concept:** Pick a tough topic (e.g. from *${hasSubjects ? state.subjects[0].name : 'your notes'}*).\n2. **Teach a Child:** Write out an explanation using simple language. Avoid jargon.\n3. **Identify Gaps:** Look at where you struggled to explain clearly. Go back to your notes to fill those holes.\n4. **Simplify & Analogize:** Use analogies (e.g., 'electrical current is like water flow through pipes') to solidify the mental model.`;
    }
    else if (query.includes('goal') || query.includes('today')) {
      if (state.planGenerated && state.todayTasks.length > 0) {
        const taskName = state.todayTasks[0].subject;
        reply = `🎯 **Today's Focus Goal:**\nYou need to study **${taskName}** for **${state.dailyHours} hours**. Focus on core concepts today. Try creating 3 flashcards immediately after your study session to lock in what you learned!`;
      } else {
        reply = `🎯 You don't have a plan configured yet. Go to the **Planner** tab, add your subjects, and generate your schedule to get customized daily study goals!`;
      }
    }
    else {
      // General conversational fallback
      reply = `💡 That's an interesting question! As your **AI Study Partner**, I recommend focusing on **Active Recall** and **Spaced Repetition** for your coursework${hasSubjects ? ` (${subjectList})` : ''}.\n\nTry setting our Pomodoro timer to start deep work, or create new flashcards in the deck workspace to build active recall habits. What specific topic can I explain for you?`;
    }

    appendMessage(reply, 'assistant');
  }

  // Connect "Get Coaching Tips" button from Schedule Tab
  const getCoachingTipsBtn = document.getElementById('btnAskCoachForGoal');
  if (getCoachingTipsBtn) {
    getCoachingTipsBtn.addEventListener('click', () => {
      document.getElementById('btnTabCoach').click();
      submitUserMessage('What are my study goals today and how should I approach them?');
    });
  }
}

function triggerCoachWelcomeMessage() {
  const messageStream = document.getElementById('chatMessages');
  if (!messageStream) return;

  const subjectNames = state.subjects.map(s => s.name).join(', ');
  const welcomeText = `🚀 **Your AI Study Plan has been generated successfully!**\n\nYou have an exam target on **${state.examDate}** studying **${state.dailyHours} hours daily**.\n\nWe have scheduled revision targets for: **${subjectNames}**.\n\n*My top recommendations:* Start with the first day goals in the **Schedule** tab, and use the **Pomodoro Timer** to study in blocks. Let me know if you need study tips for any of these subjects!`;
  
  const bubble = document.createElement('div');
  bubble.className = 'chat-message assistant';
  const time = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  bubble.innerHTML = `
    <div class="message-content">${welcomeText.replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>').replace(/\*(.*?)\*/g, '<em>$1</em>').replace(/\n/g, '<br>')}</div>
    <span class="message-time">${time}</span>
  `;

  messageStream.appendChild(bubble);
  messageStream.scrollTop = messageStream.scrollHeight;
}
