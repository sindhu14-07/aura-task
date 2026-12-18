/**
 * ============================================================================
 * AuraTask - Purple Aesthetic To-Do List & Productivity Journal
 * Pure Vanilla JavaScript Application Logic
 * ============================================================================
 * Features:
 *  1. LocalStorage State Management (Tasks, Moods, Habits, Profile)
 *  2. Personalized Dashboard with Dynamic Greetings & Live Stats
 *  3. Motivational Quote Engine
 *  4. Task Management with Priority Hierarchy (High -> Med -> Low)
 *  5. Completed Tasks Section & Management
 *  6. Daily Mood & Reflection Journal
 *  7. Interactive Monthly Calendar with Mood & Task Indicators
 *  8. Weekly Habit Tracker with Streak Tracking
 *  9. Weekly Reward System & Tier Progression
 * 10. Canvas Confetti Animation & Custom Toast Notifications
 * ============================================================================
 */

// Strict mode for cleaner and safer JavaScript execution
'use strict';

/* ----------------------------------------------------------------------------
   1. GLOBAL STATE & STORAGE KEYS
   ---------------------------------------------------------------------------- */
const STORAGE_KEYS = {
  TASKS: 'auratask_tasks',
  MOODS: 'auratask_moods',
  HABITS: 'auratask_habits',
  PROFILE: 'auratask_profile'
};

let currentUser = null;
let syncTimer = null;

function getStorageKey(baseKey) {
  return currentUser && currentUser.id ? `${baseKey}_${currentUser.id}` : baseKey;
}

// Initial default motivational quotes
const MOTIVATIONAL_QUOTES = [
  { text: "Small progress is still progress.", author: "Daily Affirmation" },
  { text: "Believe you can, and you are halfway there.", author: "Theodore Roosevelt" },
  { text: "Focus on progress, not perfection.", author: "Bill Phillips" },
  { text: "The secret of getting ahead is getting started.", author: "Mark Twain" },
  { text: "Your future self will thank you.", author: "Self Reminder" },
  { text: "Discipline is choosing what you want most over what you want now.", author: "Abraham Lincoln" },
  { text: "You don't have to be extreme, just consistent.", author: "Gentle Growth" },
  { text: "Create healthy habits, not restrictions.", author: "Mindful Living" },
  { text: "Every day is a fresh beginning. Take a deep breath and start again.", author: "Mindfulness" },
  { text: "Make today so wonderful that yesterday gets jealous.", author: "Positive Mindset" }
];

// App State Container
let AppState = {
  profile: {
    name: 'Friend',
    streak: 1,
    lastActiveDate: ''
  },
  tasks: [],
  moods: {},      // keyed by "YYYY-MM-DD": { mood, emoji, note, timestamp }
  habits: [],     // array of { id, name, frequency, completions: { "YYYY-MM-DD": true } }
  calendarMonth: new Date().getMonth(),
  calendarYear: new Date().getFullYear(),
  selectedCalendarDate: getTodayDateString(),
  activeFilter: 'all',
  searchQuery: '',
  pendingDeleteAction: null // For custom confirmation modal
};

/* ----------------------------------------------------------------------------
   2. HELPER UTILITIES
   ---------------------------------------------------------------------------- */

/**
 * Returns today's date formatted as YYYY-MM-DD in local time
 */
function getTodayDateString() {
  const d = new Date();
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * Format date string (YYYY-MM-DD) into readable format (e.g., "Wednesday, Aug 26")
 */
function formatReadableDate(dateString) {
  if (!dateString) return '';
  const [year, month, day] = dateString.split('-').map(Number);
  const d = new Date(year, month - 1, day);
  return d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' });
}

/**
 * Generate a unique ID for tasks and habits
 */
function generateId() {
  return 'id_' + Date.now() + '_' + Math.random().toString(36).substr(2, 9);
}

/**
 * Sync current state to backend API (debounced)
 */
function syncDataToServer() {
  if (!currentUser || !window.location.protocol.startsWith('http')) return;
  if (syncTimer) clearTimeout(syncTimer);
  syncTimer = setTimeout(() => {
    fetch('/api/data', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'same-origin',
      body: JSON.stringify({
        profile: AppState.profile,
        tasks: AppState.tasks,
        moods: AppState.moods,
        habits: AppState.habits
      })
    }).catch((err) => console.warn('Background sync failed:', err));
  }, 300);
}

/**
 * Save current state to Local Storage (and server if signed in)
 */
function saveState() {
  try {
    localStorage.setItem(getStorageKey(STORAGE_KEYS.TASKS), JSON.stringify(AppState.tasks));
    localStorage.setItem(getStorageKey(STORAGE_KEYS.MOODS), JSON.stringify(AppState.moods));
    localStorage.setItem(getStorageKey(STORAGE_KEYS.HABITS), JSON.stringify(AppState.habits));
    localStorage.setItem(getStorageKey(STORAGE_KEYS.PROFILE), JSON.stringify(AppState.profile));
    syncDataToServer();
  } catch (error) {
    console.error('Error saving state to localStorage:', error);
  }
}

/**
 * Load state from Server or Local Storage, or initialize with friendly sample data
 */
function loadState(serverData = null) {
  try {
    if (serverData) {
      if (serverData.profile) AppState.profile = serverData.profile;
      if (Array.isArray(serverData.tasks)) AppState.tasks = serverData.tasks;
      if (serverData.moods && typeof serverData.moods === 'object') AppState.moods = serverData.moods;
      if (Array.isArray(serverData.habits)) AppState.habits = serverData.habits;

      if (currentUser && currentUser.name && (!AppState.profile.name || AppState.profile.name === 'Friend')) {
        AppState.profile.name = currentUser.name;
      }

      updateDailyStreak();
      return;
    }

    const savedProfile = localStorage.getItem(getStorageKey(STORAGE_KEYS.PROFILE));
    const savedTasks = localStorage.getItem(getStorageKey(STORAGE_KEYS.TASKS));
    const savedMoods = localStorage.getItem(getStorageKey(STORAGE_KEYS.MOODS));
    const savedHabits = localStorage.getItem(getStorageKey(STORAGE_KEYS.HABITS));

    if (savedProfile) AppState.profile = JSON.parse(savedProfile);
    if (savedTasks) AppState.tasks = JSON.parse(savedTasks);
    if (savedMoods) AppState.moods = JSON.parse(savedMoods);
    if (savedHabits) AppState.habits = JSON.parse(savedHabits);

    if (currentUser && currentUser.name && (!savedProfile || AppState.profile.name === 'Friend')) {
      AppState.profile.name = currentUser.name;
    }

    // If first time user, provide helpful starter entries
    if (!savedTasks && AppState.tasks.length === 0) {
      const today = getTodayDateString();
      AppState.tasks = [
        {
          id: generateId(),
          title: 'Review project requirements & plan goals',
          description: 'Break down daily tasks and organize study timeline.',
          priority: 'High',
          dueDate: today,
          category: 'Study',
          completed: false,
          completedDate: null,
          createdAt: new Date().toISOString()
        },
        {
          id: generateId(),
          title: 'Drink 2 liters of water throughout the day',
          description: 'Keep a water bottle on my desk.',
          priority: 'Medium',
          dueDate: today,
          category: 'Wellness',
          completed: false,
          completedDate: null,
          createdAt: new Date().toISOString()
        },
        {
          id: generateId(),
          title: 'Read 15 pages of personal growth book',
          description: 'Relax in the evening with a warm cup of herbal tea.',
          priority: 'Low',
          dueDate: today,
          category: 'Personal',
          completed: true,
          completedDate: today,
          createdAt: new Date().toISOString()
        }
      ];
    }

    if (!savedHabits && AppState.habits.length === 0) {
      const today = getTodayDateString();
      AppState.habits = [
        {
          id: generateId(),
          name: '💧 Drink 2L Water',
          frequency: 'daily',
          completions: { [today]: true }
        },
        {
          id: generateId(),
          name: '🏃 30-Min Workout / Walk',
          frequency: 'daily',
          completions: {}
        },
        {
          id: generateId(),
          name: '📖 Read 20 Pages',
          frequency: 'daily',
          completions: { [today]: true }
        },
        {
          id: generateId(),
          name: '💻 Practice Coding',
          frequency: 'daily',
          completions: {}
        }
      ];
    }

    if (!savedMoods && Object.keys(AppState.moods).length === 0) {
      const today = getTodayDateString();
      AppState.moods[today] = {
        mood: 'Motivated',
        emoji: '🔥',
        note: 'Excited to start fresh and achieve my weekly goals with focus and joy!',
        timestamp: new Date().toISOString()
      };
    }

    // Check & calculate daily login streak
    updateDailyStreak();

  } catch (error) {
    console.error('Error loading state from localStorage:', error);
  }
}

/**
 * Updates streak based on active day checking
 */
function updateDailyStreak() {
  const today = getTodayDateString();
  const lastActive = AppState.profile.lastActiveDate;

  if (!lastActive) {
    AppState.profile.streak = 1;
    AppState.profile.lastActiveDate = today;
  } else if (lastActive !== today) {
    const lastDate = new Date(lastActive);
    const currentDate = new Date(today);
    const diffTime = Math.abs(currentDate - lastDate);
    const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));

    if (diffDays === 1) {
      // Consecutive day!
      AppState.profile.streak += 1;
    } else if (diffDays > 1) {
      // Streak reset
      AppState.profile.streak = 1;
    }
    AppState.profile.lastActiveDate = today;
  }
  saveState();
}

/**
 * Show a sleek Toast notification
 */
function showToast(message, type = 'info') {
  const container = document.getElementById('toast-container');
  if (!container) return;

  const toast = document.createElement('div');
  toast.className = 'toast';
  
  let icon = '✨';
  if (type === 'success') icon = '🎉';
  if (type === 'delete') icon = '🗑️';
  if (type === 'heart') icon = '💜';

  toast.innerHTML = `<span>${icon}</span> <span>${message}</span>`;
  container.appendChild(toast);

  // Auto remove after 3 seconds
  setTimeout(() => {
    toast.classList.add('toast-out');
    setTimeout(() => {
      if (container.contains(toast)) {
        container.removeChild(toast);
      }
    }, 300);
  }, 3000);
}

/* ----------------------------------------------------------------------------
   3. NAVIGATION CONTROLLER
   ---------------------------------------------------------------------------- */
function setupNavigation() {
  const navItems = document.querySelectorAll('.nav-item');
  const mobileNavItems = document.querySelectorAll('.mobile-nav-item');
  const sections = document.querySelectorAll('.page-section');
  const sidebar = document.getElementById('sidebar');
  const menuToggleBtn = document.getElementById('menu-toggle-btn');

  function switchSection(targetSectionId) {
    // Hide all sections
    sections.forEach(sec => sec.classList.remove('active'));

    // Show target section
    const targetSection = document.getElementById(targetSectionId);
    if (targetSection) {
      targetSection.classList.add('active');
    }

    // Update desktop sidebar active item
    navItems.forEach(item => {
      if (item.getAttribute('data-section') === targetSectionId) {
        item.classList.add('active');
      } else {
        item.classList.remove('active');
      }
    });

    // Update mobile bottom nav active item
    mobileNavItems.forEach(item => {
      if (item.getAttribute('data-section') === targetSectionId) {
        item.classList.add('active');
      } else {
        item.classList.remove('active');
      }
    });

    // Close sidebar on mobile
    if (sidebar && sidebar.classList.contains('open')) {
      sidebar.classList.remove('open');
    }

    // Scroll to top smoothly
    window.scrollTo({ top: 0, behavior: 'smooth' });

    // Refresh UI components for the active section
    if (targetSectionId === 'dashboard-section') renderDashboard();
    if (targetSectionId === 'tasks-section') renderTasks();
    if (targetSectionId === 'mood-section') renderMoodTracker();
    if (targetSectionId === 'calendar-section') renderCalendar();
    if (targetSectionId === 'habits-section') renderHabits();
    if (targetSectionId === 'rewards-section') renderRewards();
  }

  // Sidebar click listeners
  navItems.forEach(item => {
    item.addEventListener('click', () => {
      const sectionId = item.getAttribute('data-section');
      switchSection(sectionId);
    });
  });

  // Mobile nav click listeners
  mobileNavItems.forEach(item => {
    item.addEventListener('click', () => {
      const sectionId = item.getAttribute('data-section');
      switchSection(sectionId);
    });
  });

  // Mobile menu toggle button
  if (menuToggleBtn && sidebar) {
    menuToggleBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      sidebar.classList.toggle('open');
    });

    // Close sidebar when clicking outside on mobile
    document.addEventListener('click', (e) => {
      if (sidebar.classList.contains('open') && !sidebar.contains(e.target) && e.target !== menuToggleBtn) {
        sidebar.classList.remove('open');
      }
    });
  }

  // Dashboard quick links
  const viewAllTasksBtn = document.getElementById('dash-view-all-tasks');
  if (viewAllTasksBtn) {
    viewAllTasksBtn.addEventListener('click', () => switchSection('tasks-section'));
  }

  const viewMoodBtn = document.getElementById('dash-view-mood');
  if (viewMoodBtn) {
    viewMoodBtn.addEventListener('click', () => switchSection('mood-section'));
  }

  const viewHabitsBtn = document.getElementById('dash-view-habits');
  if (viewHabitsBtn) {
    viewHabitsBtn.addEventListener('click', () => switchSection('habits-section'));
  }

  const quickAddTaskBtn = document.getElementById('sidebar-quick-task-btn');
  if (quickAddTaskBtn) {
    quickAddTaskBtn.addEventListener('click', () => {
      switchSection('tasks-section');
      document.getElementById('task-title-input')?.focus();
    });
  }
}

/* ----------------------------------------------------------------------------
   4. USER PROFILE & DYNAMIC GREETING
   ---------------------------------------------------------------------------- */
function setupProfile() {
  const profileCard = document.getElementById('profile-card');
  const userDisplayName = document.getElementById('user-display-name');
  const nameModal = document.getElementById('name-modal');
  const nameInputField = document.getElementById('name-input-field');
  const closeNameModalBtn = document.getElementById('close-name-modal-btn');
  const cancelNameBtn = document.getElementById('cancel-name-btn');
  const saveNameBtn = document.getElementById('save-name-btn');

  // Update profile name in UI
  if (userDisplayName) {
    userDisplayName.textContent = AppState.profile.name || 'Friend';
  }

  // Open Name Modal
  if (profileCard && nameModal) {
    profileCard.addEventListener('click', () => {
      nameInputField.value = AppState.profile.name || '';
      nameModal.classList.add('active');
      nameInputField.focus();
    });
  }

  function closeModal() {
    nameModal.classList.remove('active');
  }

  if (closeNameModalBtn) closeNameModalBtn.addEventListener('click', closeModal);
  if (cancelNameBtn) cancelNameBtn.addEventListener('click', closeModal);

  if (saveNameBtn) {
    saveNameBtn.addEventListener('click', () => {
      const newName = nameInputField.value.trim();
      if (newName) {
        AppState.profile.name = newName;
        userDisplayName.textContent = newName;
        saveState();
        updateGreeting();
        showToast(`Welcome, ${newName}! ✨`, 'heart');
      }
      closeModal();
    });
  }

  updateGreeting();
}

/**
 * Updates dynamic greeting based on time of day
 */
function updateGreeting() {
  const greetingTitle = document.getElementById('greeting-title');
  const liveDateDisplay = document.getElementById('live-date-display');
  const userName = AppState.profile.name || 'Friend';

  const hour = new Date().getHours();
  let timeGreeting = 'Good Morning';
  if (hour >= 12 && hour < 17) timeGreeting = 'Good Afternoon';
  else if (hour >= 17) timeGreeting = 'Good Evening';

  if (greetingTitle) {
    greetingTitle.textContent = `${timeGreeting}, ${userName}! Let's make today productive ✨`;
  }

  if (liveDateDisplay) {
    const today = new Date();
    const options = { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' };
    liveDateDisplay.textContent = `Today is ${today.toLocaleDateString('en-US', options)}`;
  }
}

/* ----------------------------------------------------------------------------
   5. MOTIVATIONAL QUOTES ROTATOR
   ---------------------------------------------------------------------------- */
function setupQuotes() {
  const quoteText = document.getElementById('dashboard-quote');
  const quoteAuthor = document.getElementById('dashboard-quote-author');
  const newQuoteBtn = document.getElementById('new-quote-btn');

  function displayRandomQuote() {
    const randomIndex = Math.floor(Math.random() * MOTIVATIONAL_QUOTES.length);
    const q = MOTIVATIONAL_QUOTES[randomIndex];
    if (quoteText) quoteText.textContent = `"${q.text}"`;
    if (quoteAuthor) quoteAuthor.textContent = `— ${q.author}`;
  }

  if (newQuoteBtn) {
    newQuoteBtn.addEventListener('click', () => {
      displayRandomQuote();
      showToast('Fresh inspiration loaded! 💡');
    });
  }

  // Load initial random quote
  displayRandomQuote();
}

/* ----------------------------------------------------------------------------
   6. DASHBOARD CONTROLLER
   ---------------------------------------------------------------------------- */
function renderDashboard() {
  // Update Stat Counters
  const totalTasks = AppState.tasks.length;
  const completedTasks = AppState.tasks.filter(t => t.completed).length;
  const pendingTasks = AppState.tasks.filter(t => !t.completed).length;
  const highPriorityTasks = AppState.tasks.filter(t => !t.completed && t.priority === 'High').length;
  const currentStreak = AppState.profile.streak || 1;

  document.getElementById('stat-total-tasks').textContent = totalTasks;
  document.getElementById('stat-completed-tasks').textContent = completedTasks;
  document.getElementById('stat-pending-tasks').textContent = pendingTasks;
  document.getElementById('stat-high-priority').textContent = highPriorityTasks;
  document.getElementById('stat-current-streak').textContent = currentStreak;

  // Sidebar badge
  const sidebarStreak = document.getElementById('sidebar-streak');
  if (sidebarStreak) sidebarStreak.textContent = `${currentStreak} ${currentStreak === 1 ? 'Day' : 'Days'}`;

  const navPendingBadge = document.getElementById('nav-pending-badge');
  if (navPendingBadge) navPendingBadge.textContent = pendingTasks;

  // Render Top Priority Tasks (Top 4 Pending High/Medium Tasks)
  const priorityContainer = document.getElementById('dashboard-priority-tasks');
  if (priorityContainer) {
    priorityContainer.innerHTML = '';
    const urgentTasks = AppState.tasks
      .filter(t => !t.completed)
      .sort((a, b) => {
        const priorityOrder = { High: 1, Medium: 2, Low: 3 };
        return (priorityOrder[a.priority] || 4) - (priorityOrder[b.priority] || 4);
      })
      .slice(0, 4);

    if (urgentTasks.length === 0) {
      priorityContainer.innerHTML = `
        <div style="text-align: center; padding: 24px; color: var(--text-muted);">
          <span style="font-size: 1.8rem; display: block; margin-bottom: 6px;">🎉</span>
          <p style="font-size: 0.9rem; font-weight: 600;">All priority tasks are complete! Great job!</p>
        </div>
      `;
    } else {
      urgentTasks.forEach(task => {
        const item = document.createElement('div');
        item.className = `compact-task-item priority-${task.priority}`;
        item.innerHTML = `
          <div class="compact-task-left">
            <input type="checkbox" class="custom-checkbox" data-task-id="${task.id}" />
            <div>
              <div class="compact-task-title">${escapeHTML(task.title)}</div>
              <span class="task-tag">${task.category || 'General'}</span>
            </div>
          </div>
          <span class="group-badge ${task.priority.toLowerCase()}-badge" style="font-size: 0.7rem;">
            ${task.priority}
          </span>
        `;
        priorityContainer.appendChild(item);
      });

      // Bind quick checkbox events
      priorityContainer.querySelectorAll('.custom-checkbox').forEach(box => {
        box.addEventListener('change', (e) => {
          const taskId = e.target.getAttribute('data-task-id');
          toggleTaskCompleted(taskId);
        });
      });
    }
  }

  // Dashboard Today Mood Snapshot
  const today = getTodayDateString();
  const todayMood = AppState.moods[today];
  const moodStatusText = document.getElementById('dash-mood-status');
  const quickMoodButtons = document.querySelectorAll('.quick-mood-btn');

  quickMoodButtons.forEach(btn => {
    const moodVal = btn.getAttribute('data-mood');
    if (todayMood && todayMood.mood === moodVal) {
      btn.classList.add('active');
    } else {
      btn.classList.remove('active');
    }

    btn.onclick = () => {
      saveQuickMood(moodVal, btn.textContent.trim());
    };
  });

  if (moodStatusText) {
    if (todayMood) {
      moodStatusText.innerHTML = `Today's mood is <strong>${todayMood.mood} ${todayMood.emoji}</strong>. "${escapeHTML(todayMood.note || 'Keep shining!')}"`;
    } else {
      moodStatusText.textContent = 'No mood recorded today yet. Click an emoji above!';
    }
  }

  // Dashboard Habit Quick Snapshot
  const quickHabitsContainer = document.getElementById('dash-quick-habits');
  if (quickHabitsContainer) {
    quickHabitsContainer.innerHTML = '';
    if (AppState.habits.length === 0) {
      quickHabitsContainer.innerHTML = `<p style="font-size: 0.85rem; color: var(--text-muted); text-align: center;">No habits added yet.</p>`;
    } else {
      AppState.habits.slice(0, 3).forEach(habit => {
        const isDone = !!(habit.completions && habit.completions[today]);
        const item = document.createElement('div');
        item.className = 'habit-quick-item';
        item.innerHTML = `
          <span class="habit-quick-name">${escapeHTML(habit.name)}</span>
          <button class="habit-check-pill ${isDone ? 'done' : ''}" data-habit-id="${habit.id}">
            ${isDone ? '✓ Completed' : '+ Mark Done'}
          </button>
        `;
        quickHabitsContainer.appendChild(item);
      });

      quickHabitsContainer.querySelectorAll('.habit-check-pill').forEach(btn => {
        btn.addEventListener('click', () => {
          const habitId = btn.getAttribute('data-habit-id');
          toggleHabitCompletion(habitId, today);
          renderDashboard();
        });
      });
    }
  }
}

/**
 * Quick save mood from dashboard
 */
function saveQuickMood(moodName, emoji) {
  const today = getTodayDateString();
  const existing = AppState.moods[today] || {};
  AppState.moods[today] = {
    mood: moodName,
    emoji: emoji,
    note: existing.note || 'Feeling ' + moodName.toLowerCase() + ' today.',
    timestamp: new Date().toISOString()
  };
  saveState();
  showToast(`Mood logged: ${moodName} ${emoji}`, 'heart');
  renderDashboard();
  renderCalendar();
}

/* ----------------------------------------------------------------------------
   7. TASK MANAGEMENT (High, Medium, Low Priority Hierarchy)
   ---------------------------------------------------------------------------- */
function setupTaskManagement() {
  const taskForm = document.getElementById('task-form');
  const taskTitleInput = document.getElementById('task-title-input');
  const taskPrioritySelect = document.getElementById('task-priority-select');
  const taskDueDate = document.getElementById('task-due-date');
  const taskCategorySelect = document.getElementById('task-category-select');
  const taskDescInput = document.getElementById('task-desc-input');
  const editTaskIdInput = document.getElementById('edit-task-id');
  const cancelTaskEditBtn = document.getElementById('cancel-task-edit-btn');
  const saveTaskBtn = document.getElementById('save-task-btn');
  const taskFormTitle = document.getElementById('task-form-title');
  const openAddTaskModalBtn = document.getElementById('open-add-task-modal-btn');
  const searchInput = document.getElementById('task-search-input');
  const filterTabs = document.querySelectorAll('.filter-tab');
  const clearCompletedBtn = document.getElementById('clear-completed-btn');
  const toggleCompletedList = document.getElementById('toggle-completed-list');

  // Form Submit (Add or Edit Task)
  if (taskForm) {
    taskForm.addEventListener('submit', (e) => {
      e.preventDefault();
      const title = taskTitleInput.value.trim();
      if (!title) {
        showToast('Please enter a task name!', 'info');
        return;
      }

      const priority = taskPrioritySelect.value;
      const dueDate = taskDueDate.value || '';
      const category = taskCategorySelect.value || 'General';
      const desc = taskDescInput.value.trim();
      const editId = editTaskIdInput.value;

      if (editId) {
        // Edit existing task
        const taskIndex = AppState.tasks.findIndex(t => t.id === editId);
        if (taskIndex !== -1) {
          AppState.tasks[taskIndex].title = title;
          AppState.tasks[taskIndex].priority = priority;
          AppState.tasks[taskIndex].dueDate = dueDate;
          AppState.tasks[taskIndex].category = category;
          AppState.tasks[taskIndex].description = desc;
          showToast('Task updated successfully! ✨', 'success');
        }
      } else {
        // Create new task
        const newTask = {
          id: generateId(),
          title: title,
          description: desc,
          priority: priority,
          dueDate: dueDate,
          category: category,
          completed: false,
          completedDate: null,
          createdAt: new Date().toISOString()
        };
        AppState.tasks.push(newTask);
        showToast('New task added! ✨', 'success');
      }

      saveState();
      resetTaskForm();
      renderTasks();
      renderDashboard();
    });
  }

  // Cancel edit button
  if (cancelTaskEditBtn) {
    cancelTaskEditBtn.addEventListener('click', resetTaskForm);
  }

  // Focus add task when clicking "+ New Task"
  if (openAddTaskModalBtn) {
    openAddTaskModalBtn.addEventListener('click', () => {
      resetTaskForm();
      taskTitleInput.focus();
      document.getElementById('task-form-container').scrollIntoView({ behavior: 'smooth' });
    });
  }

  // Search input handler
  if (searchInput) {
    searchInput.addEventListener('input', (e) => {
      AppState.searchQuery = e.target.value.toLowerCase().trim();
      renderTasks();
    });
  }

  // Filter tabs handler
  filterTabs.forEach(tab => {
    tab.addEventListener('click', () => {
      filterTabs.forEach(t => t.classList.remove('active'));
      tab.classList.add('active');
      AppState.activeFilter = tab.getAttribute('data-filter');
      renderTasks();
    });
  });

  // Clear completed tasks button
  if (clearCompletedBtn) {
    clearCompletedBtn.addEventListener('click', () => {
      const completedCount = AppState.tasks.filter(t => t.completed).length;
      if (completedCount === 0) {
        showToast('No completed tasks to clear.');
        return;
      }
      openConfirmModal(
        'Clear Completed Tasks',
        `Are you sure you want to permanently clear ${completedCount} completed tasks?`,
        () => {
          AppState.tasks = AppState.tasks.filter(t => !t.completed);
          saveState();
          showToast('Completed tasks cleared! 🧹', 'delete');
          renderTasks();
          renderDashboard();
        }
      );
    });
  }

  // Toggle completed list accordion
  if (toggleCompletedList) {
    toggleCompletedList.addEventListener('click', (e) => {
      if (e.target === clearCompletedBtn) return; // Don't toggle on clear button
      const list = document.getElementById('completed-tasks-list');
      const arrow = document.getElementById('completed-toggle-icon');
      if (list.style.display === 'none') {
        list.style.display = 'flex';
        arrow.textContent = '▼';
      } else {
        list.style.display = 'none';
        arrow.textContent = '▶';
      }
    });
  }
}

/**
 * Resets task form to default creation state
 */
function resetTaskForm() {
  document.getElementById('edit-task-id').value = '';
  document.getElementById('task-title-input').value = '';
  document.getElementById('task-desc-input').value = '';
  document.getElementById('task-due-date').value = '';
  document.getElementById('task-priority-select').value = 'Medium';
  document.getElementById('task-category-select').value = 'General';
  document.getElementById('cancel-task-edit-btn').style.display = 'none';
  document.getElementById('save-task-btn').innerHTML = '<span>Add Task ✨</span>';
  document.getElementById('task-form-title').textContent = '✨ Add a New Task';
}

/**
 * Prepare task form for editing
 */
function editTask(taskId) {
  const task = AppState.tasks.find(t => t.id === taskId);
  if (!task) return;

  document.getElementById('edit-task-id').value = task.id;
  document.getElementById('task-title-input').value = task.title;
  document.getElementById('task-desc-input').value = task.description || '';
  document.getElementById('task-due-date').value = task.dueDate || '';
  document.getElementById('task-priority-select').value = task.priority;
  document.getElementById('task-category-select').value = task.category || 'General';
  document.getElementById('cancel-task-edit-btn').style.display = 'inline-block';
  document.getElementById('save-task-btn').innerHTML = '<span>Update Task ✨</span>';
  document.getElementById('task-form-title').textContent = '✏️ Edit Task';

  document.getElementById('task-form-container').scrollIntoView({ behavior: 'smooth' });
  document.getElementById('task-title-input').focus();
}

/**
 * Toggle task completion state
 */
function toggleTaskCompleted(taskId) {
  const task = AppState.tasks.find(t => t.id === taskId);
  if (!task) return;

  task.completed = !task.completed;
  if (task.completed) {
    task.completedDate = getTodayDateString();
    showToast(`Task completed: "${task.title}" 🎉`, 'success');
    triggerConfetti();
  } else {
    task.completedDate = null;
    showToast('Task moved back to active list.');
  }

  saveState();
  renderTasks();
  renderDashboard();
  renderRewards();
  renderCalendar();
}

/**
 * Delete a task with confirmation
 */
function deleteTask(taskId) {
  const task = AppState.tasks.find(t => t.id === taskId);
  if (!task) return;

  openConfirmModal(
    'Delete Task',
    `Are you sure you want to delete "${task.title}"?`,
    () => {
      AppState.tasks = AppState.tasks.filter(t => t.id !== taskId);
      saveState();
      showToast('Task deleted.', 'delete');
      renderTasks();
      renderDashboard();
      renderRewards();
    }
  );
}

/**
 * Main Render function for Task Management screen
 */
function renderTasks() {
  const highList = document.getElementById('high-tasks-list');
  const mediumList = document.getElementById('medium-tasks-list');
  const lowList = document.getElementById('low-tasks-list');
  const completedList = document.getElementById('completed-tasks-list');
  const emptyState = document.getElementById('tasks-empty-state');

  const groupHigh = document.getElementById('group-high');
  const groupMedium = document.getElementById('group-medium');
  const groupLow = document.getElementById('group-low');
  const completedSection = document.getElementById('completed-section');

  // Clear lists
  highList.innerHTML = '';
  mediumList.innerHTML = '';
  lowList.innerHTML = '';
  completedList.innerHTML = '';

  // Update Toolbar Counts
  const allCount = AppState.tasks.length;
  const pendingCount = AppState.tasks.filter(t => !t.completed).length;
  const highCount = AppState.tasks.filter(t => !t.completed && t.priority === 'High').length;
  const completedCount = AppState.tasks.filter(t => t.completed).length;

  document.getElementById('count-all').textContent = allCount;
  document.getElementById('count-pending').textContent = pendingCount;
  document.getElementById('count-high').textContent = highCount;
  document.getElementById('count-completed').textContent = completedCount;
  document.getElementById('completed-header-count').textContent = completedCount;

  // Filter tasks
  let filteredTasks = AppState.tasks.filter(task => {
    // Search filter
    if (AppState.searchQuery) {
      const matchTitle = task.title.toLowerCase().includes(AppState.searchQuery);
      const matchDesc = (task.description || '').toLowerCase().includes(AppState.searchQuery);
      const matchCat = (task.category || '').toLowerCase().includes(AppState.searchQuery);
      if (!matchTitle && !matchDesc && !matchCat) return false;
    }

    // Tab filter
    if (AppState.activeFilter === 'pending') return !task.completed;
    if (AppState.activeFilter === 'high') return !task.completed && task.priority === 'High';
    if (AppState.activeFilter === 'completed') return task.completed;
    return true; // 'all'
  });

  // Separate active and completed
  const activeTasks = filteredTasks.filter(t => !t.completed);
  const completedTasks = filteredTasks.filter(t => t.completed);

  // Group active tasks strictly by priority
  const highTasks = activeTasks.filter(t => t.priority === 'High');
  const mediumTasks = activeTasks.filter(t => t.priority === 'Medium');
  const lowTasks = activeTasks.filter(t => t.priority === 'Low');

  // Render High Priority Group
  if (highTasks.length > 0 && AppState.activeFilter !== 'completed') {
    groupHigh.style.display = 'flex';
    highTasks.forEach(task => highList.appendChild(createTaskCard(task)));
  } else {
    groupHigh.style.display = 'none';
  }

  // Render Medium Priority Group
  if (mediumTasks.length > 0 && AppState.activeFilter !== 'completed' && AppState.activeFilter !== 'high') {
    groupMedium.style.display = 'flex';
    mediumTasks.forEach(task => mediumList.appendChild(createTaskCard(task)));
  } else {
    groupMedium.style.display = 'none';
  }

  // Render Low Priority Group
  if (lowTasks.length > 0 && AppState.activeFilter !== 'completed' && AppState.activeFilter !== 'high') {
    groupLow.style.display = 'flex';
    lowTasks.forEach(task => lowList.appendChild(createTaskCard(task)));
  } else {
    groupLow.style.display = 'none';
  }

  // Render Completed Tasks
  if (completedTasks.length > 0 && AppState.activeFilter !== 'high') {
    completedSection.style.display = 'block';
    completedTasks.forEach(task => {
      const item = document.createElement('div');
      item.className = 'completed-task-item';
      item.innerHTML = `
        <div class="task-left">
          <input type="checkbox" class="custom-checkbox" checked data-task-id="${task.id}" />
          <div>
            <div class="task-title">${escapeHTML(task.title)}</div>
            <span style="font-size: 0.74rem; color: var(--text-muted);">
              Done on ${formatReadableDate(task.completedDate || getTodayDateString())}
            </span>
          </div>
        </div>
        <button class="action-btn delete-btn" title="Delete Task" data-task-id="${task.id}">🗑️</button>
      `;
      completedList.appendChild(item);
    });
  } else {
    completedSection.style.display = AppState.activeFilter === 'completed' ? 'block' : 'none';
  }

  // Check if no tasks matched
  if (activeTasks.length === 0 && completedTasks.length === 0) {
    emptyState.style.display = 'block';
  } else {
    emptyState.style.display = 'none';
  }

  // Bind dynamic event listeners on cards
  document.querySelectorAll('.task-card, .completed-task-item').forEach(card => {
    const checkBtn = card.querySelector('.custom-checkbox');
    const editBtn = card.querySelector('.edit-btn');
    const deleteBtn = card.querySelector('.delete-btn');

    if (checkBtn) {
      checkBtn.addEventListener('change', () => {
        toggleTaskCompleted(checkBtn.getAttribute('data-task-id'));
      });
    }

    if (editBtn) {
      editBtn.addEventListener('click', () => {
        editTask(editBtn.getAttribute('data-task-id'));
      });
    }

    if (deleteBtn) {
      deleteBtn.addEventListener('click', () => {
        deleteTask(deleteBtn.getAttribute('data-task-id'));
      });
    }
  });
}

/**
 * Create DOM element for a task card
 */
function createTaskCard(task) {
  const card = document.createElement('div');
  card.className = 'task-card';

  let dueBadge = '';
  if (task.dueDate) {
    dueBadge = `<span class="task-due">📅 ${formatReadableDate(task.dueDate)}</span>`;
  }

  card.innerHTML = `
    <div class="task-left">
      <input type="checkbox" class="custom-checkbox" data-task-id="${task.id}" ${task.completed ? 'checked' : ''} />
      <div class="task-content">
        <div class="task-title">${escapeHTML(task.title)}</div>
        ${task.description ? `<div class="task-desc">${escapeHTML(task.description)}</div>` : ''}
        <div class="task-meta">
          <span class="task-tag">${task.category || 'General'}</span>
          ${dueBadge}
        </div>
      </div>
    </div>
    <div class="task-actions">
      <button class="action-btn edit-btn" title="Edit Task" data-task-id="${task.id}">✏️</button>
      <button class="action-btn delete-btn" title="Delete Task" data-task-id="${task.id}">🗑️</button>
    </div>
  `;
  return card;
}

/* ----------------------------------------------------------------------------
   8. MOOD TRACKER & DAILY JOURNAL
   ---------------------------------------------------------------------------- */
function setupMoodTracker() {
  const moodOptions = document.querySelectorAll('.mood-option');
  const reflectionInput = document.getElementById('daily-reflection-input');
  const saveMoodBtn = document.getElementById('save-mood-btn');
  const moodSaveStatus = document.getElementById('mood-save-status');

  let selectedMood = null;
  let selectedEmoji = null;

  moodOptions.forEach(opt => {
    opt.addEventListener('click', () => {
      moodOptions.forEach(o => o.classList.remove('selected'));
      opt.classList.add('selected');
      selectedMood = opt.getAttribute('data-mood');
      selectedEmoji = opt.getAttribute('data-emoji');
      if (moodSaveStatus) {
        moodSaveStatus.textContent = `Selected: ${selectedMood} ${selectedEmoji}`;
      }
    });
  });

  if (saveMoodBtn) {
    saveMoodBtn.addEventListener('click', () => {
      const today = getTodayDateString();
      const existing = AppState.moods[today] || {};
      const note = reflectionInput.value.trim();

      if (!selectedMood && !existing.mood) {
        showToast('Please pick a mood emoji first! 💜', 'info');
        return;
      }

      AppState.moods[today] = {
        mood: selectedMood || existing.mood || 'Calm',
        emoji: selectedEmoji || existing.emoji || '😌',
        note: note || existing.note || '',
        timestamp: new Date().toISOString()
      };

      saveState();
      showToast("Today's reflection saved! 💜", 'heart');
      renderMoodTracker();
      renderDashboard();
      renderCalendar();
      renderRewards();
    });
  }
}

/**
 * Render Mood Tracker UI
 */
function renderMoodTracker() {
  const today = getTodayDateString();
  const todayEntry = AppState.moods[today];
  const moodOptions = document.querySelectorAll('.mood-option');
  const reflectionInput = document.getElementById('daily-reflection-input');
  const moodSaveStatus = document.getElementById('mood-save-status');
  const historyTimeline = document.getElementById('mood-history-timeline');
  const historyCount = document.getElementById('mood-history-count');
  const currentDateLabel = document.getElementById('mood-current-date-label');

  if (currentDateLabel) {
    currentDateLabel.textContent = formatReadableDate(today);
  }

  // Pre-fill today's entry if exists
  if (todayEntry) {
    moodOptions.forEach(opt => {
      if (opt.getAttribute('data-mood') === todayEntry.mood) {
        opt.classList.add('selected');
      } else {
        opt.classList.remove('selected');
      }
    });
    if (reflectionInput) reflectionInput.value = todayEntry.note || '';
    if (moodSaveStatus) moodSaveStatus.textContent = `Saved today: ${todayEntry.mood} ${todayEntry.emoji}`;
  } else {
    moodOptions.forEach(opt => opt.classList.remove('selected'));
    if (reflectionInput) reflectionInput.value = '';
    if (moodSaveStatus) moodSaveStatus.textContent = 'Select a mood to save today\'s record';
  }

  // Render Mood History Timeline
  if (historyTimeline) {
    historyTimeline.innerHTML = '';
    const dateKeys = Object.keys(AppState.moods).sort((a, b) => b.localeCompare(a));
    if (historyCount) historyCount.textContent = `${dateKeys.length} Entries`;

    if (dateKeys.length === 0) {
      historyTimeline.innerHTML = `<p style="font-size: 0.85rem; color: var(--text-muted); text-align: center; padding: 20px;">No mood history recorded yet.</p>`;
    } else {
      dateKeys.forEach(dateStr => {
        const item = AppState.moods[dateStr];
        const card = document.createElement('div');
        card.className = 'mood-history-item';
        card.innerHTML = `
          <div class="mood-history-header">
            <div class="history-mood-badge">
              <span>${item.emoji}</span>
              <span>${item.mood}</span>
            </div>
            <span class="history-date">${formatReadableDate(dateStr)}</span>
          </div>
          ${item.note ? `<p class="history-note">"${escapeHTML(item.note)}"</p>` : '<p class="history-note" style="color: var(--text-muted);">No reflection written.</p>'}
        `;
        historyTimeline.appendChild(card);
      });
    }
  }
}

/* ----------------------------------------------------------------------------
   9. INTERACTIVE MONTHLY CALENDAR
   ---------------------------------------------------------------------------- */
function setupCalendar() {
  const prevBtn = document.getElementById('cal-prev-month');
  const nextBtn = document.getElementById('cal-next-month');
  const todayBtn = document.getElementById('calendar-today-btn');

  if (prevBtn) {
    prevBtn.addEventListener('click', () => {
      AppState.calendarMonth -= 1;
      if (AppState.calendarMonth < 0) {
        AppState.calendarMonth = 11;
        AppState.calendarYear -= 1;
      }
      renderCalendar();
    });
  }

  if (nextBtn) {
    nextBtn.addEventListener('click', () => {
      AppState.calendarMonth += 1;
      if (AppState.calendarMonth > 11) {
        AppState.calendarMonth = 0;
        AppState.calendarYear += 1;
      }
      renderCalendar();
    });
  }

  if (todayBtn) {
    todayBtn.addEventListener('click', () => {
      const now = new Date();
      AppState.calendarMonth = now.getMonth();
      AppState.calendarYear = now.getFullYear();
      AppState.selectedCalendarDate = getTodayDateString();
      renderCalendar();
      showToast('Jumped to current month 📅');
    });
  }
}

/**
 * Main render function for Calendar
 */
function renderCalendar() {
  const monthYearDisplay = document.getElementById('cal-month-year-display');
  const datesGrid = document.getElementById('calendar-dates-grid');

  if (!datesGrid) return;
  datesGrid.innerHTML = '';

  const monthNames = [
    'January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December'
  ];

  if (monthYearDisplay) {
    monthYearDisplay.textContent = `${monthNames[AppState.calendarMonth]} ${AppState.calendarYear}`;
  }

  // Get calendar math
  const firstDayIndex = new Date(AppState.calendarYear, AppState.calendarMonth, 1).getDay();
  const lastDayCurrentMonth = new Date(AppState.calendarYear, AppState.calendarMonth + 1, 0).getDate();
  const lastDayPrevMonth = new Date(AppState.calendarYear, AppState.calendarMonth, 0).getDate();

  const todayStr = getTodayDateString();

  // 1. Previous Month Spillover Days
  for (let i = firstDayIndex; i > 0; i--) {
    const dayNum = lastDayPrevMonth - i + 1;
    const cell = document.createElement('div');
    cell.className = 'cal-day-cell other-month';
    cell.innerHTML = `<span class="cal-date-num">${dayNum}</span>`;
    datesGrid.appendChild(cell);
  }

  // 2. Current Month Days
  for (let day = 1; day <= lastDayCurrentMonth; day++) {
    const monthFormatted = String(AppState.calendarMonth + 1).padStart(2, '0');
    const dayFormatted = String(day).padStart(2, '0');
    const fullDateStr = `${AppState.calendarYear}-${monthFormatted}-${dayFormatted}`;

    const cell = document.createElement('div');
    cell.className = 'cal-day-cell';
    if (fullDateStr === todayStr) cell.classList.add('today');
    if (fullDateStr === AppState.selectedCalendarDate) cell.classList.add('selected');

    // Mood badge on this date
    const moodRecord = AppState.moods[fullDateStr];
    const hasCompletedTasks = AppState.tasks.some(t => t.completed && t.completedDate === fullDateStr);

    let emojiHTML = '';
    if (moodRecord && moodRecord.emoji) {
      emojiHTML = `<span class="cal-mood-emoji" title="${moodRecord.mood}">${moodRecord.emoji}</span>`;
    }

    let dotHTML = '';
    if (hasCompletedTasks) {
      dotHTML = `<span class="cal-task-dot" title="Tasks completed on this day"></span>`;
    }

    cell.innerHTML = `
      <span class="cal-date-num">${day}</span>
      ${emojiHTML}
      ${dotHTML}
    `;

    // Click handler to view day details
    cell.addEventListener('click', () => {
      AppState.selectedCalendarDate = fullDateStr;
      renderCalendar();
      renderSelectedDayDetails(fullDateStr);
    });

    datesGrid.appendChild(cell);
  }

  // 3. Next Month Spillover Days
  const totalSlotsFilled = firstDayIndex + lastDayCurrentMonth;
  const remainingSlots = (7 - (totalSlotsFilled % 7)) % 7;
  for (let nextDay = 1; nextDay <= remainingSlots; nextDay++) {
    const cell = document.createElement('div');
    cell.className = 'cal-day-cell other-month';
    cell.innerHTML = `<span class="cal-date-num">${nextDay}</span>`;
    datesGrid.appendChild(cell);
  }

  // Update selected day details
  renderSelectedDayDetails(AppState.selectedCalendarDate || todayStr);
}

/**
 * Render Day Details card on the right side of the calendar
 */
function renderSelectedDayDetails(dateStr) {
  const title = document.getElementById('selected-day-title');
  const moodDisplay = document.getElementById('selected-day-mood');
  const reflectionText = document.getElementById('selected-day-reflection');
  const tasksList = document.getElementById('selected-day-tasks');

  if (title) title.textContent = formatReadableDate(dateStr);

  // Mood details
  const moodRecord = AppState.moods[dateStr];
  if (moodDisplay) {
    if (moodRecord) {
      moodDisplay.innerHTML = `
        <span class="mood-display-emoji">${moodRecord.emoji}</span>
        <span class="mood-display-text">${moodRecord.mood}</span>
      `;
    } else {
      moodDisplay.innerHTML = `
        <span class="mood-display-emoji">✨</span>
        <span class="mood-display-text" style="color: var(--text-muted);">No mood recorded for this date.</span>
      `;
    }
  }

  // Reflection text
  if (reflectionText) {
    if (moodRecord && moodRecord.note) {
      reflectionText.textContent = `"${moodRecord.note}"`;
      reflectionText.style.color = 'var(--text-main)';
    } else {
      reflectionText.textContent = 'No reflection notes written for this date.';
      reflectionText.style.color = 'var(--text-muted)';
    }
  }

  // Completed tasks on this date
  if (tasksList) {
    tasksList.innerHTML = '';
    const dateTasks = AppState.tasks.filter(t => t.completed && t.completedDate === dateStr);
    if (dateTasks.length === 0) {
      tasksList.innerHTML = `<li style="color: var(--text-muted);">No completed tasks recorded on this date.</li>`;
    } else {
      dateTasks.forEach(t => {
        const li = document.createElement('li');
        li.innerHTML = `<span>✅</span> <span>${escapeHTML(t.title)}</span>`;
        tasksList.appendChild(li);
      });
    }
  }
}

/* ----------------------------------------------------------------------------
   10. HABIT TRACKER (7-Day Grid & Streaks)
   ---------------------------------------------------------------------------- */
function setupHabitTracker() {
  const habitForm = document.getElementById('habit-form');
  const habitNameInput = document.getElementById('habit-name-input');
  const habitFreqSelect = document.getElementById('habit-frequency');
  const openAddHabitBtn = document.getElementById('open-add-habit-btn');
  const cancelHabitBtn = document.getElementById('cancel-habit-btn');
  const presetPills = document.querySelectorAll('.preset-pill');

  // Preset habit chips
  presetPills.forEach(pill => {
    pill.addEventListener('click', () => {
      habitNameInput.value = pill.getAttribute('data-habit');
      habitNameInput.focus();
    });
  });

  // Open add habit form
  if (openAddHabitBtn) {
    openAddHabitBtn.addEventListener('click', () => {
      const container = document.getElementById('habit-form-container');
      container.scrollIntoView({ behavior: 'smooth' });
      habitNameInput.focus();
    });
  }

  // Cancel habit form
  if (cancelHabitBtn) {
    cancelHabitBtn.addEventListener('click', () => {
      habitNameInput.value = '';
    });
  }

  // Save new habit
  if (habitForm) {
    habitForm.addEventListener('submit', (e) => {
      e.preventDefault();
      const name = habitNameInput.value.trim();
      if (!name) {
        showToast('Please enter a habit name!', 'info');
        return;
      }

      const frequency = habitFreqSelect.value;
      const newHabit = {
        id: generateId(),
        name: name,
        frequency: frequency,
        completions: {}
      };

      AppState.habits.push(newHabit);
      saveState();
      habitNameInput.value = '';
      showToast(`Habit added: "${name}" 🌱`, 'success');
      renderHabits();
      renderDashboard();
      renderRewards();
    });
  }
}

/**
 * Toggle habit completion on a specific date
 */
function toggleHabitCompletion(habitId, dateStr) {
  const habit = AppState.habits.find(h => h.id === habitId);
  if (!habit) return;

  if (!habit.completions) habit.completions = {};

  if (habit.completions[dateStr]) {
    delete habit.completions[dateStr];
    showToast(`Marked habit undone.`);
  } else {
    habit.completions[dateStr] = true;
    showToast(`Habit complete for today! 🌱`, 'success');
    triggerConfetti();
  }

  saveState();
  renderHabits();
  renderRewards();
}

/**
 * Delete a habit with confirmation
 */
function deleteHabit(habitId) {
  const habit = AppState.habits.find(h => h.id === habitId);
  if (!habit) return;

  openConfirmModal(
    'Delete Habit',
    `Are you sure you want to delete "${habit.name}" and all its history?`,
    () => {
      AppState.habits = AppState.habits.filter(h => h.id !== habitId);
      saveState();
      showToast('Habit deleted.', 'delete');
      renderHabits();
      renderDashboard();
      renderRewards();
    }
  );
}

/**
 * Calculate streak and total completion for a habit
 */
function calculateHabitStats(habit) {
  if (!habit.completions) return { total: 0, streak: 0 };
  const completionDates = Object.keys(habit.completions);
  const total = completionDates.length;

  let streak = 0;
  const today = new Date();

  // Check backwards from today
  for (let i = 0; i < 60; i++) {
    const d = new Date();
    d.setDate(today.getDate() - i);
    const year = d.getFullYear();
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    const dateStr = `${year}-${month}-${day}`;

    if (habit.completions[dateStr]) {
      streak++;
    } else {
      // If today is not checked yet, don't break streak if yesterday was checked
      if (i === 0) continue;
      break;
    }
  }

  return { total, streak };
}

/**
 * Render Habit Tracker Section
 */
function renderHabits() {
  const listBody = document.getElementById('habits-list-body');
  const daysHeader = document.getElementById('habit-days-header');
  const emptyState = document.getElementById('habits-empty-state');

  if (!listBody || !daysHeader) return;
  listBody.innerHTML = '';
  daysHeader.innerHTML = '';

  // Generate 7-day header (Mon through Sun of current week)
  const currentWeekDays = getCurrentWeekDays();
  currentWeekDays.forEach(item => {
    const span = document.createElement('div');
    span.style.textAlign = 'center';
    span.innerHTML = `<div>${item.shortDay}</div><div style="font-size:0.75rem; color: var(--text-muted);">${item.dateNum}</div>`;
    daysHeader.appendChild(span);
  });

  if (AppState.habits.length === 0) {
    emptyState.style.display = 'block';
  } else {
    emptyState.style.display = 'none';

    AppState.habits.forEach(habit => {
      const stats = calculateHabitStats(habit);
      const row = document.createElement('div');
      row.className = 'habit-row';

      // 7-day buttons grid
      let daysButtonsHTML = '';
      currentWeekDays.forEach(item => {
        const isDone = habit.completions && habit.completions[item.dateStr];
        daysButtonsHTML += `
          <button class="habit-day-btn ${isDone ? 'completed' : ''}" 
                  data-habit-id="${habit.id}" 
                  data-date="${item.dateStr}" 
                  title="${item.shortDay}, ${item.dateStr}">
            ${isDone ? '✓' : ''}
          </button>
        `;
      });

      row.innerHTML = `
        <div class="habit-name-cell">
          <span class="habit-title">${escapeHTML(habit.name)}</span>
          <span class="habit-freq-label">${habit.frequency === 'daily' ? 'Every Day' : habit.frequency}</span>
        </div>
        <div class="habit-week-grid">
          ${daysButtonsHTML}
        </div>
        <div class="habit-streak-cell">
          <span class="streak-pill">🔥 ${stats.streak}d streak</span>
          <span class="total-count-text">(${stats.total} total)</span>
        </div>
        <div class="habit-action-cell">
          <button class="action-btn delete-btn habit-del-btn" data-habit-id="${habit.id}" title="Delete Habit">🗑️</button>
        </div>
      `;

      listBody.appendChild(row);
    });

    // Bind check button click events
    listBody.querySelectorAll('.habit-day-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        const habitId = btn.getAttribute('data-habit-id');
        const dateStr = btn.getAttribute('data-date');
        toggleHabitCompletion(habitId, dateStr);
      });
    });

    // Bind delete buttons
    listBody.querySelectorAll('.habit-del-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        const habitId = btn.getAttribute('data-habit-id');
        deleteHabit(habitId);
      });
    });
  }
}

/**
 * Returns array of 7 days for the current week
 */
function getCurrentWeekDays() {
  const result = [];
  const now = new Date();
  const dayOfWeek = now.getDay(); // 0 is Sun
  const startOffset = dayOfWeek === 0 ? -6 : 1 - dayOfWeek; // Start from Monday

  const monday = new Date(now);
  monday.setDate(now.getDate() + startOffset);

  const shortNames = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

  for (let i = 0; i < 7; i++) {
    const d = new Date(monday);
    d.setDate(monday.getDate() + i);

    const year = d.getFullYear();
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    const dateStr = `${year}-${month}-${day}`;

    result.push({
      shortDay: shortNames[i],
      dateNum: d.getDate(),
      dateStr: dateStr
    });
  }
  return result;
}

/* ----------------------------------------------------------------------------
   11. WEEKLY REWARD SYSTEM & CALCULATIONS
   ---------------------------------------------------------------------------- */
function setupRewards() {
  const celebrateBtn = document.getElementById('celebrate-btn');
  if (celebrateBtn) {
    celebrateBtn.addEventListener('click', () => {
      triggerConfetti();
      showToast('🌟 Keep shining! You are doing amazing!');
    });
  }
}

/**
 * Calculate weekly productivity percentage and unlock reward tier
 */
function renderRewards() {
  const weekDays = getCurrentWeekDays();
  const weekDateStrings = weekDays.map(w => w.dateStr);

  // 1. Weekly Completed Tasks
  const weeklyCompletedTasks = AppState.tasks.filter(t => t.completed && weekDateStrings.includes(t.completedDate)).length;
  const totalActiveAndCompletedThisWeek = AppState.tasks.length || 1;

  // 2. Weekly Habits Checkoffs
  let weeklyHabitCheckoffs = 0;
  let totalPossibleHabitSlots = (AppState.habits.length * 7) || 1;

  AppState.habits.forEach(h => {
    if (h.completions) {
      weekDateStrings.forEach(dateStr => {
        if (h.completions[dateStr]) weeklyHabitCheckoffs++;
      });
    }
  });

  // 3. Mindful Mood Days this week
  let weeklyMoodDays = 0;
  weekDateStrings.forEach(dateStr => {
    if (AppState.moods[dateStr]) weeklyMoodDays++;
  });

  // Calculate composite score (Tasks % weighted 50%, Habits % weighted 50%)
  const taskRate = Math.min(100, (weeklyCompletedTasks / totalActiveAndCompletedThisWeek) * 100);
  const habitRate = Math.min(100, (weeklyHabitCheckoffs / totalPossibleHabitSlots) * 100);

  let compositeScore = Math.round((taskRate * 0.5) + (habitRate * 0.5));
  if (isNaN(compositeScore)) compositeScore = 0;

  // If user completed tasks or habits today, give bonus encouragement
  if (compositeScore === 0 && (weeklyCompletedTasks > 0 || weeklyHabitCheckoffs > 0)) {
    compositeScore = 45;
  }

  // Update Mini Breakdown Stats
  document.getElementById('reward-tasks-stat').textContent = `${weeklyCompletedTasks} / ${AppState.tasks.length}`;
  document.getElementById('reward-habits-stat').textContent = `${weeklyHabitCheckoffs} Checkoffs`;
  document.getElementById('reward-mood-stat').textContent = `${weeklyMoodDays} / 7 Days`;

  // Update Progress Bar
  const progressPercentText = document.getElementById('weekly-progress-percent');
  const progressBarFill = document.getElementById('weekly-progress-fill');
  if (progressPercentText) progressPercentText.textContent = `${compositeScore}%`;
  if (progressBarFill) progressBarFill.style.width = `${compositeScore}%`;

  // Determine Tier
  const medalDisplay = document.getElementById('reward-active-medal');
  const tierTitle = document.getElementById('reward-tier-title');
  const tierDesc = document.getElementById('reward-tier-desc');

  const tierChampion = document.getElementById('tier-champion');
  const tierGold = document.getElementById('tier-gold');
  const tierSilver = document.getElementById('tier-silver');
  const tierBronze = document.getElementById('tier-bronze');

  // Reset unlocked classes
  [tierChampion, tierGold, tierSilver, tierBronze].forEach(t => t?.classList.remove('unlocked'));

  if (compositeScore >= 90) {
    medalDisplay.textContent = '🏆';
    tierTitle.textContent = 'Productivity Champion';
    tierDesc.textContent = 'Outstanding excellence! You are mastering your daily goals and building lifelong healthy habits.';
    tierChampion?.classList.add('unlocked');
  } else if (compositeScore >= 75) {
    medalDisplay.textContent = '🥇';
    tierTitle.textContent = 'Great Job!';
    tierDesc.textContent = 'Fantastic focus and high commitment to your routine. You are well on track for gold!';
    tierGold?.classList.add('unlocked');
  } else if (compositeScore >= 50) {
    medalDisplay.textContent = '🥈';
    tierTitle.textContent = 'Keep Going!';
    tierDesc.textContent = 'Solid momentum! Complete a few more tasks and habits this week to reach top gold.';
    tierSilver?.classList.add('unlocked');
  } else {
    medalDisplay.textContent = '🌱';
    tierTitle.textContent = 'Small Steps Matter!';
    tierDesc.textContent = 'Every journey begins with a single step. Complete a task and check off a habit today to boost your score!';
    tierBronze?.classList.add('unlocked');
  }
}

/* ----------------------------------------------------------------------------
   12. CUSTOM MODALS (Delete Confirmation)
   ---------------------------------------------------------------------------- */
function setupConfirmationModal() {
  const confirmModal = document.getElementById('confirm-modal');
  const closeBtn = document.getElementById('close-confirm-modal-btn');
  const cancelBtn = document.getElementById('confirm-cancel-btn');
  const actionBtn = document.getElementById('confirm-action-btn');

  function closeModal() {
    confirmModal.classList.remove('active');
    AppState.pendingDeleteAction = null;
  }

  if (closeBtn) closeBtn.addEventListener('click', closeModal);
  if (cancelBtn) cancelBtn.addEventListener('click', closeModal);

  if (actionBtn) {
    actionBtn.addEventListener('click', () => {
      if (typeof AppState.pendingDeleteAction === 'function') {
        AppState.pendingDeleteAction();
      }
      closeModal();
    });
  }
}

function openConfirmModal(title, message, onConfirm) {
  const confirmModal = document.getElementById('confirm-modal');
  const titleEl = document.getElementById('confirm-modal-title');
  const msgEl = document.getElementById('confirm-modal-msg');

  if (titleEl) titleEl.textContent = title;
  if (msgEl) msgEl.textContent = message;

  AppState.pendingDeleteAction = onConfirm;
  confirmModal.classList.add('active');
}

/* ----------------------------------------------------------------------------
   13. CANVAS CONFETTI CELEBRATION (Zero Dependencies)
   ---------------------------------------------------------------------------- */
function triggerConfetti() {
  const canvas = document.getElementById('confetti-canvas');
  if (!canvas) return;

  const ctx = canvas.getContext('2d');
  canvas.width = window.innerWidth;
  canvas.height = window.innerHeight;

  const colors = ['#a855f7', '#7c3aed', '#ec4899', '#f59e0b', '#10b981', '#fbbf24', '#ffffff'];
  const confettiParticles = [];
  const particleCount = 80;

  for (let i = 0; i < particleCount; i++) {
    confettiParticles.push({
      x: canvas.width / 2 + (Math.random() - 0.5) * 300,
      y: canvas.height / 2 + (Math.random() - 0.5) * 100,
      radius: Math.random() * 6 + 4,
      color: colors[Math.floor(Math.random() * colors.length)],
      vx: (Math.random() - 0.5) * 12,
      vy: (Math.random() - 1.5) * 10,
      gravity: 0.25,
      opacity: 1,
      rotation: Math.random() * 360,
      rotationSpeed: (Math.random() - 0.5) * 10
    });
  }

  let animationFrameId;
  function animate() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    let activeParticles = 0;

    confettiParticles.forEach(p => {
      p.x += p.vx;
      p.y += p.vy;
      p.vy += p.gravity;
      p.opacity -= 0.012;
      p.rotation += p.rotationSpeed;

      if (p.opacity > 0) {
        activeParticles++;
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate((p.rotation * Math.PI) / 180);
        ctx.fillStyle = p.color;
        ctx.globalAlpha = Math.max(0, p.opacity);
        ctx.fillRect(-p.radius, -p.radius, p.radius * 2, p.radius * 1.5);
        ctx.restore();
      }
    });

    if (activeParticles > 0) {
      animationFrameId = requestAnimationFrame(animate);
    } else {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      cancelAnimationFrame(animationFrameId);
    }
  }

  animate();
}

/* ----------------------------------------------------------------------------
   14. SECURITY HELPER (XSS Protection)
   ---------------------------------------------------------------------------- */
function escapeHTML(str) {
  if (!str) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

/* ----------------------------------------------------------------------------
   16. PROGRESSIVE WEB APP (PWA) INSTALLATION & SERVICE WORKER
   ---------------------------------------------------------------------------- */
let deferredPrompt = null;

function setupPWA() {
  const installBtn = document.getElementById('install-pwa-btn');

  // Register Service Worker if supported
  if ('serviceWorker' in navigator && window.location.protocol.startsWith('http')) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('./sw.js')
        .then((reg) => console.log('AuraTask PWA Service Worker Registered:', reg.scope))
        .catch((err) => console.warn('Service Worker Registration Failed:', err));
    });
  }

  // Listen for beforeinstallprompt event
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredPrompt = e;
  });

  // Install button click handler
  if (installBtn) {
    installBtn.addEventListener('click', async () => {
      if (deferredPrompt) {
        deferredPrompt.prompt();
        const { outcome } = await deferredPrompt.userChoice;
        if (outcome === 'accepted') {
          showToast('Thank you for installing AuraTask! ✨', 'success');
          installBtn.style.display = 'none';
        }
        deferredPrompt = null;
      } else {
        // If opened directly via file://, show friendly guidance
        openConfirmModal(
          '📲 Install AuraTask on your PC',
          'To install as a desktop app right now from Chrome:\n\n1. Click the 3 dots (⋮) in the top-right corner of Chrome.\n2. Click "Save and share" (or "More tools").\n3. Click "Install AuraTask" or "Create shortcut" (check "Open as window").\n\nOr run "start-pwa-server.bat" in your ToDoList folder!',
          () => {}
        );
        // Change confirm button text for info
        const confirmBtn = document.getElementById('confirm-action-btn');
        if (confirmBtn) confirmBtn.textContent = 'Got it! 👍';
      }
    });
  }

  // Check if already installed
  window.addEventListener('appinstalled', () => {
    if (installBtn) installBtn.style.display = 'none';
    showToast('AuraTask installed successfully! 📲', 'success');
  });
}

/* ----------------------------------------------------------------------------
   15. INITIALIZATION ON DOM READY
   ---------------------------------------------------------------------------- */
function setupLogout() {
  const logoutBtn = document.getElementById('logout-btn');
  if (!logoutBtn) return;

  logoutBtn.style.display = 'inline-flex';
  logoutBtn.addEventListener('click', async () => {
    try {
      await fetch('/api/auth/logout', { method: 'POST', credentials: 'same-origin' });
    } catch {
      // Ignore network errors on logout and still redirect
    }
    window.location.replace('./login.html');
  });
}

function startApp(serverData = null) {
  // 1. Load data from Server / LocalStorage
  loadState(serverData);

  // 2. Setup modules & event handlers
  setupNavigation();
  setupProfile();
  setupQuotes();
  setupTaskManagement();
  setupMoodTracker();
  setupCalendar();
  setupHabitTracker();
  setupRewards();
  setupConfirmationModal();
  setupPWA();

  // 3. Render initial views
  renderDashboard();
  renderTasks();
  renderMoodTracker();
  renderCalendar();
  renderHabits();
  renderRewards();

  // 4. Handle window resize for canvas
  window.addEventListener('resize', () => {
    const canvas = document.getElementById('confetti-canvas');
    if (canvas) {
      canvas.width = window.innerWidth;
      canvas.height = window.innerHeight;
    }
  });
}

document.addEventListener('DOMContentLoaded', async () => {
  const appContainer = document.querySelector('.app-container');

  // When served over HTTP/HTTPS, require authentication
  if (window.location.protocol.startsWith('http')) {
    if (appContainer) appContainer.classList.add('auth-loading-hidden');

    try {
      const meRes = await fetch('/api/auth/me', { credentials: 'same-origin' });
      if (!meRes.ok) {
        window.location.replace('./login.html');
        return;
      }

      const meData = await meRes.json();
      currentUser = meData.user;
      setupLogout();

      let serverData = null;
      try {
        const dataRes = await fetch('/api/data', { credentials: 'same-origin' });
        if (dataRes.ok) {
          const payload = await dataRes.json();
          serverData = payload.data || null;
        }
      } catch {
        // Fallback to user-namespaced localStorage if offline
      }

      if (appContainer) appContainer.classList.remove('auth-loading-hidden');
      startApp(serverData);
      return;
    } catch {
      // Offline / network error fallback: allow local cached session if available
      if (appContainer) appContainer.classList.remove('auth-loading-hidden');
    }
  }

  // Fallback for file:// or offline mode
  startApp(null);
});

