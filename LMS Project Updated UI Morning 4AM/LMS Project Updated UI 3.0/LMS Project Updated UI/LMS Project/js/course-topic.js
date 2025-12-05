// js/course-topic.js (WITH MCQ ASSIGNMENT)

let currentCourseId = null;
let currentTopicIndex = 1;   // 1-based
let currentTopicID = null;
let totalTopics = 0;

// MCQ state
let mcqQuestions = [];       // [{QuestionID, QuestionText, OptionA..D}]
let mcqCurrentIndex = 0;     // 0-based
let mcqAnswers = {};         // {QuestionID: 'A' | 'B' | ...}
let mcqCompleted = false;

// NOTE: Make sure GOOGLE_SCRIPT_URL is defined globally in HTML:
// <script> const GOOGLE_SCRIPT_URL = "YOUR_WEB_APP_URL/exec"; </script>

document.addEventListener('DOMContentLoaded', async () => {
  const storedUserId = localStorage.getItem('lsm_user_id');
  const urlParams = new URLSearchParams(window.location.search);

  // Debug logs – URL params check
  console.log('Current search:', window.location.search);
  console.log('courseId param =', urlParams.get('courseId'));
  console.log('topicIndex param =', urlParams.get('topicIndex'));
  console.log('userId param =', urlParams.get('userId'));

  currentCourseId   = urlParams.get('courseId');
  const paramTopic  = urlParams.get('topicIndex');
  currentTopicIndex = parseInt(paramTopic, 10);
  const urlUserId   = urlParams.get('userId');

  // Default topicIndex = 1 if missing/NaN
  if (isNaN(currentTopicIndex) || currentTopicIndex < 1) {
    currentTopicIndex = 1;
  }

  console.log('Resolved currentTopicIndex =', currentTopicIndex);

  // Security check
  if (!currentCourseId || !urlUserId || !storedUserId || storedUserId !== urlUserId) {
    alert('Security error. Please login again.');
    window.location.href = 'login.html';
    return;
  }

  // Global access
  window.userId = urlUserId;

  try {
    await Promise.all([
      loadTopic(currentCourseId, currentTopicIndex),
      loadSidebarTopics(currentCourseId)
    ]);
  } catch (err) {
    console.error('Init topic page error:', err);
  }

  setupEventListeners();
});

/* ================== EVENT LISTENERS ================== */

function setupEventListeners() {
  // Back to dashboard
  const backBtn = document.getElementById('back-to-dashboard');
  if (backBtn) {
    backBtn.addEventListener('click', () => {
      showToast('Returning to dashboard...');
      window.location.href = 'dashboard.html';
    });
  }

  // Navigation
  document.getElementById('prev-topic')?.addEventListener('click', () => navigateTopic(-1));
  document.getElementById('next-topic')?.addEventListener('click', () => navigateTopic(1));

  // Mark complete
  document.getElementById('mark-complete')?.addEventListener('click', markTopicComplete);

  // OLD textarea assignment submit (optional)
  document.getElementById('submit-assignment')?.addEventListener('click', submitAssignment);

  // MCQ navigation + submit
  document.getElementById('mcq-prev')?.addEventListener('click', () => {
    saveCurrentMCQSelection();
    if (mcqCurrentIndex > 0) {
      mcqCurrentIndex--;
      renderCurrentMCQ();
    }
  });

  document.getElementById('mcq-next')?.addEventListener('click', () => {
    saveCurrentMCQSelection();
    if (mcqCurrentIndex < mcqQuestions.length - 1) {
      mcqCurrentIndex++;
      renderCurrentMCQ();
    }
  });

  document.getElementById('mcq-submit')?.addEventListener('click', submitMCQQuiz);
}

/* ================== LOAD SINGLE TOPIC ================== */

async function loadTopic(courseId, topicIndex) {
  const titleEl = document.getElementById('topic-title');
  showLoading(titleEl, 'Loading topic...');

  try {
    const params = new URLSearchParams({
      action: 'getTopicDetail',
      courseId: courseId,
      topicIndex: topicIndex,     // 1-based
      userId: window.userId
    });

    const response = await fetch(`${GOOGLE_SCRIPT_URL}?${params.toString()}`);
    const data = await response.json();

    if (data.status === 'success' && data.data) {
      const topic = data.data;

      currentTopicID    = topic.TopicID;
      totalTopics       = topic.TotalTopics || 0;
      currentTopicIndex = topic.TopicIndex || topicIndex;

      // MCQ completed flag (from backend if available)
      mcqCompleted = !!data.isAssignmentCompleted;

      displayTopicContent(topic);
      updateNavigationButtons();

      // Load MCQ assignment for this topic
      await loadMCQAssignment(currentCourseId, currentTopicID);

      // After MCQ info is known, update mark-complete button behavior
      updateCompletionStatus(data.isCompleted || false);
      updateAssignmentControls();
    } else {
      console.error('getTopicDetail error:', data.message);
      throw new Error(data.message || 'Topic not found for this course/index');
    }
  } catch (error) {
    console.error('Topic load error:', error);
    showError('Failed to load topic');
  }
}

function displayTopicContent(topic) {
  // Title
  const titleEl = document.getElementById('topic-title');
  if (titleEl) {
    titleEl.textContent = `${topic.TopicIndex}. ${topic.Title}`;
    titleEl.classList.remove('loading');
    titleEl.style.color = '';
  }

  // Notes
  const notesEl = document.getElementById('topic-notes');
  if (notesEl) {
    const safeNotes = topic.NotesContent || '';
    notesEl.innerHTML = safeNotes
      ? safeNotes.replace(/\n/g, '<br>')
      : '<span class="text-muted">No notes for this topic.</span>';
  }

  // Text-based Assignment question (fallback)
  const assignmentEl = document.getElementById('assignment-question');
  if (assignmentEl) {
    assignmentEl.textContent = topic.AssignmentQuestion || 'No assignment for this topic.';
  }

  // Video (YouTube)
  const videoFrame = document.getElementById('topic-video');
  if (videoFrame) {
    if (topic.VideoURL) {
      const parts   = topic.VideoURL.split('v=');
      const idPart  = parts.length > 1 ? parts[1] : topic.VideoURL.split('/').pop();
      const videoId = idPart.split('&')[0].split('?')[0];
      videoFrame.src = `https://www.youtube.com/embed/${videoId}`;
    } else {
      videoFrame.src = '';
    }
  }

  // Sidebar course title
  const sidebarTitle = document.getElementById('course-title-sidebar');
  if (sidebarTitle) {
    sidebarTitle.textContent = topic.CourseTitle || `Course: ${currentCourseId}`;
  }
}

/* ================== LOAD SIDEBAR TOPICS ================== */

async function loadSidebarTopics(courseId) {
  const listContainer = document.getElementById('sidebar-topic-list');
  if (!listContainer) return;

  showLoading(listContainer, 'Loading topics...');

  try {
    const params = new URLSearchParams({
      action: 'getCourseTopicsList',
      courseId: courseId
    });

    const response = await fetch(`${GOOGLE_SCRIPT_URL}?${params.toString()}`);
    const data = await response.json();

    if (data.status === 'success' && Array.isArray(data.data) && data.data.length) {
      displayTopicList(data.data);
    } else {
      listContainer.innerHTML = '<li class="error">No topics found for this course</li>';
    }
  } catch (error) {
    console.error('Sidebar topics error:', error);
    listContainer.innerHTML = '<li class="error">Failed to load topics</li>';
  }
}

function displayTopicList(topics) {
  const container = document.getElementById('sidebar-topic-list');
  if (!container) return;

  container.innerHTML = '';

  // Sort by Order or TopicIndex
  topics.sort((a, b) => (Number(a.Order || a.TopicIndex || 0)) - (Number(b.Order || b.TopicIndex || 0)));

  topics.forEach((topic, idx) => {
    const listIndex = idx + 1;

    const li = document.createElement('li');
    li.className = `topic-item ${listIndex === currentTopicIndex ? 'active' : ''}`;

    const link = document.createElement('a');
    link.href = '#';
    link.innerHTML = `
      <span class="topic-number">${listIndex}.</span>
      <span class="topic-name">${topic.Title}</span>
    `;

    link.addEventListener('click', (e) => {
      e.preventDefault();
      console.log('Sidebar click -> listIndex =', listIndex, 'totalTopics =', topics.length);
      switchTopic(listIndex);
    });

    li.appendChild(link);
    container.appendChild(li);
  });

  totalTopics = topics.length;
  updateNavigationButtons();
}

/* ================== NAVIGATION ================== */

function navigateTopic(direction) {
  const newIndex = currentTopicIndex + direction;
  if (newIndex >= 1 && newIndex <= totalTopics) {
    window.location.href =
      `course-topic.html?courseId=${encodeURIComponent(currentCourseId)}` +
      `&topicIndex=${newIndex}&userId=${encodeURIComponent(window.userId)}`;
  } else {
    showToast('No more topics available');
  }
}

function switchTopic(newIndex) {
  if (newIndex >= 1 && newIndex <= totalTopics) {
    const url =
      `course-topic.html?courseId=${encodeURIComponent(currentCourseId)}` +
      `&topicIndex=${newIndex}&userId=${encodeURIComponent(window.userId)}`;

    console.log('Navigating to:', url);
    window.location.href = url;
  } else {
    console.log('Invalid newIndex', newIndex, 'totalTopics', totalTopics);
  }
}

/* ================== MCQ ASSIGNMENT ================== */

async function loadMCQAssignment(courseId, topicId) {
  const container = document.getElementById('mcq-container');
  if (!container) return;

  try {
    const params = new URLSearchParams({
      action: 'getTopicMCQs',
      courseId: courseId,
      topicId: topicId,
      userId: window.userId
    });

    const res = await fetch(`${GOOGLE_SCRIPT_URL}?${params.toString()}`);
    const data = await res.json();

    if (data.status === 'success' && Array.isArray(data.data) && data.data.length) {
      mcqQuestions = data.data.map(q => ({
        QuestionID:   q.QuestionID,
        QuestionText: q.QuestionText,
        OptionA:      q.OptionA,
        OptionB:      q.OptionB,
        OptionC:      q.OptionC,
        OptionD:      q.OptionD
      }));
      mcqCurrentIndex = 0;
      mcqAnswers = {};
      mcqCompleted = data.isAssignmentCompleted || false;
      renderCurrentMCQ();
    } else {
      mcqQuestions = [];
      container.innerHTML = '<p>No MCQ assignment for this topic.</p>';
    }
  } catch (err) {
    console.error('loadMCQAssignment error:', err);
    container.innerHTML = '<p>Failed to load assignment.</p>';
  }
}

function renderCurrentMCQ() {
  if (!mcqQuestions.length) return;

  const q = mcqQuestions[mcqCurrentIndex];
  const qTextEl   = document.getElementById('mcq-question-text');
  const optsEl    = document.getElementById('mcq-options');
  const progEl    = document.getElementById('mcq-progress');
  const submitBtn = document.getElementById('mcq-submit');

  const selected = mcqAnswers[q.QuestionID] || null;

  qTextEl.textContent = `${mcqCurrentIndex + 1}. ${q.QuestionText}`;

  const optionsHtml = ['A','B','C','D'].map(letter => {
    const text = q[`Option${letter}`];
    if (!text) return '';
    const checked = selected === letter ? 'checked' : '';
    return `
      <label class="mcq-option">
        <input type="radio" name="mcq-option" value="${letter}" ${checked}>
        <span>${letter}. ${text}</span>
      </label>
    `;
  }).join('');

  optsEl.innerHTML = optionsHtml;
  progEl.textContent = `Question ${mcqCurrentIndex + 1} of ${mcqQuestions.length}`;

  const prevBtn = document.getElementById('mcq-prev');
  const nextBtn = document.getElementById('mcq-next');
  if (prevBtn) prevBtn.disabled = mcqCurrentIndex === 0;
  if (nextBtn) nextBtn.disabled = mcqCurrentIndex === mcqQuestions.length - 1;

  if (submitBtn) {
    submitBtn.disabled = !canEnableSubmit();
  }

  // Radio change event
  const radios = optsEl.querySelectorAll('input[name="mcq-option"]');
  radios.forEach(r => {
    r.addEventListener('change', () => {
      mcqAnswers[q.QuestionID] = r.value;
      if (submitBtn) {
        submitBtn.disabled = !canEnableSubmit();
      }
    });
  });
}

function saveCurrentMCQSelection() {
  if (!mcqQuestions.length) return;
  const q = mcqQuestions[mcqCurrentIndex];
  const selectedInput = document.querySelector('input[name="mcq-option"]:checked');
  if (selectedInput) {
    mcqAnswers[q.QuestionID] = selectedInput.value;
  }
}
function getTopicMCQs_(e) {
  var courseId = (e.parameter.courseId || '').trim();
  var topicId  = (e.parameter.topicId  || '').trim();
  var userId   = (e.parameter.userId   || '').trim();

  if (!courseId || !topicId) {
    return { status: 'error', message: 'Missing courseId/topicId' };
  }

  var ss = SpreadsheetApp.openById(SS_ID);
  var sh = ss.getSheetByName(SH_MCQ_ASSIGN);
  if (!sh) {
    return { status: 'error', message: 'MCQAssignments sheet not found' };
  }

  var data = sh.getDataRange().getValues();
  data.shift(); // header

  var result = [];
  data.forEach(function(row) {
    var rowCourse = String(row[0] || '').trim();
    var rowTopic  = String(row[1] || '').trim();
    if (rowCourse === courseId && rowTopic === topicId) {
      result.push({
        QuestionID:   row[2],
        QuestionText: row[3],
        OptionA:      row[4],
        OptionB:      row[5],
        OptionC:      row[6],
        OptionD:      row[7]
      });
    }
  });

  var isCompleted = hasMCQSubmission_(userId, courseId, topicId);

  return {
    status: 'success',
    data: result,
    isAssignmentCompleted: isCompleted
  };
}


function canEnableSubmit() {
  const attempted = Object.keys(mcqAnswers).length;
  const onLast = mcqCurrentIndex === mcqQuestions.length - 1;
  return onLast && attempted > 0;
}

async function submitMCQQuiz() {
  if (!mcqQuestions.length) return;

  saveCurrentMCQSelection();

  // Kam se kam 1 question attempt
  if (Object.keys(mcqAnswers).length === 0) {
    showToast('Attempt at least one question before submitting');
    return;
  }

  const submitBtn = document.getElementById('mcq-submit');
  const resultEl  = document.getElementById('mcq-result');
  if (submitBtn) {
    submitBtn.disabled = true;
    submitBtn.textContent = 'Submitting...';
  }

  try {
    const answersArray = Object.entries(mcqAnswers).map(([questionId, selected]) => ({
      questionId,
      selected
    }));

    const params = new URLSearchParams({
      action: 'submitMCQAssignment',
      userId: window.userId,
      courseId: currentCourseId,
      topicId: currentTopicID,
      answers: JSON.stringify(answersArray)
    });

    const res = await fetch(`${GOOGLE_SCRIPT_URL}?${params.toString()}`, { method: 'POST' });
    const data = await res.json();

    if (data.status === 'success' && data.data) {
      const { totalQuestions, attemptedCount, correctCount } = data.data;
      if (resultEl) {
        resultEl.textContent =
          `You attempted ${attemptedCount} out of ${totalQuestions} and got ${correctCount} correct.`;
      }
      mcqCompleted = true;
      showToast('Assignment submitted successfully!');
      updateCompletionStatus(false); // re-evaluate mark-complete button
    } else {
      throw new Error(data.message || 'Failed to submit MCQ assignment');
    }
  } catch (err) {
    console.error('submitMCQQuiz error:', err);
    showToast('Failed to submit MCQ assignment');
    if (submitBtn) submitBtn.disabled = false;
  } finally {
    if (submitBtn) submitBtn.textContent = 'Submit Quiz';
  }
}

function updateAssignmentControls() {
  const submitBtn = document.getElementById('mcq-submit');
  const markBtn   = document.getElementById('mark-complete');

  // Agar MCQ hai to old textarea assignment ko hide kar do
  if (mcqQuestions.length > 0) {
    const ta  = document.getElementById('assignment-submission');
    const qEl = document.getElementById('assignment-question');
    const oldBtn = document.getElementById('submit-assignment');
    if (ta) ta.style.display = 'none';
    if (qEl) qEl.style.display = 'none';
    if (oldBtn) oldBtn.style.display = 'none';

    if (submitBtn) {
      submitBtn.disabled = mcqQuestions.length === 0;
    }
    if (markBtn && !mcqCompleted) {
      markBtn.textContent = 'Complete assignment to unlock';
      markBtn.disabled = true;
    }
  }
}

/* ================== MARK COMPLETE ================== */

async function markTopicComplete() {
  const btn = document.getElementById('mark-complete');
  if (!btn) return;

  showLoadingBtn(btn, 'Saving...');

  try {
    const params = new URLSearchParams({
      action: 'markTopicComplete',
      userId: window.userId,
      courseId: currentCourseId,
      topicId: currentTopicID
    });

    const response = await fetch(`${GOOGLE_SCRIPT_URL}?${params.toString()}`, {
      method: 'POST'
    });
    const data = await response.json();

    if (data.status === 'success') {
      updateCompletionStatus(true);
      showToast('✅ Topic marked complete!');
    } else {
      throw new Error(data.message || 'Failed to mark topic complete');
    }
  } catch (error) {
    console.error('markTopicComplete error:', error);
    showToast('❌ Failed to mark complete');
    hideLoadingBtn(btn, 'Mark as Complete');
  }
}

/* ================== TEXTAREA ASSIGNMENT (OPTIONAL) ================== */

async function submitAssignment() {
  const btn = document.getElementById('submit-assignment');
  const textarea = document.getElementById('assignment-submission');
  if (!btn || !textarea) return;

  const submission = textarea.value.trim();
  if (submission.length < 10) {
    showToast('Please write a detailed answer (10+ chars)');
    return;
  }

  showLoadingBtn(btn, 'Submitting...');

  try {
    const params = new URLSearchParams({
      action: 'submitAssignment',
      userId: window.userId,
      courseId: currentCourseId,
      topicId: currentTopicID,
      submission: submission
    });

    const response = await fetch(`${GOOGLE_SCRIPT_URL}?${params.toString()}`, {
      method: 'POST'
    });
    const data = await response.json();

    if (data.status === 'success') {
      textarea.value = '';
      btn.textContent = '✅ Submitted';
      btn.disabled = true;
      showToast('Assignment submitted successfully!');
    } else {
      throw new Error(data.message || 'Failed to submit assignment');
    }
  } catch (error) {
    console.error('submitAssignment error:', error);
    showToast('Failed to submit assignment');
    hideLoadingBtn(btn, 'Submit Assignment');
  }
}

/* ================== UI HELPERS ================== */

function updateNavigationButtons() {
  const prevBtn = document.getElementById('prev-topic');
  const nextBtn = document.getElementById('next-topic');

  if (prevBtn) prevBtn.disabled = currentTopicIndex <= 1;
  if (nextBtn) nextBtn.disabled = totalTopics === 0 || currentTopicIndex >= totalTopics;
}

function updateCompletionStatus(isCompleted) {
  const btn = document.getElementById('mark-complete');
  if (!btn) return;

  // If MCQ exists and not completed, lock the button
  if (mcqQuestions.length > 0 && !mcqCompleted) {
    btn.textContent = 'Complete assignment to unlock';
    btn.disabled = true;
    return;
  }

  if (isCompleted) {
    btn.textContent = '✅ Completed';
    btn.disabled = true;
  } else {
    btn.textContent = 'Mark as Complete';
    btn.disabled = false;
  }
}

function showLoading(element, message) {
  if (!element) return;
  element.textContent = message;
  element.classList.add('loading');
}

function showError(message) {
  const titleEl = document.getElementById('topic-title');
  if (!titleEl) return;
  titleEl.textContent = message;
  titleEl.style.color = 'red';
}

function showLoadingBtn(btn, text) {
  if (!btn) return;
  btn.disabled = true;
  btn.textContent = text;
}

function hideLoadingBtn(btn, text) {
  if (!btn) return;
  btn.disabled = false;
  btn.textContent = text;
}

function showToast(message) {
  const toast = document.createElement('div');
  toast.className = 'toast';
  toast.textContent = message;
  document.body.appendChild(toast);
  setTimeout(() => toast.remove(), 3000);
}
