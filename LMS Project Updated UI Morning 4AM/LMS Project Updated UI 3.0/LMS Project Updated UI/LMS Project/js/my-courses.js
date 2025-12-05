// js/my-courses.js - FIXED: Sirf ENROLLED courses hi dikhega
var GOOGLE_SCRIPT_URL = "https://script.google.com/macros/s/AKfycbyZUvLNfmlfsuF3BfcstIPAyxV0OWs0dDQ2xBkNChbNMUTuMkQfeJyF6hOhrwZiwIc5uA/exec";

document.addEventListener('DOMContentLoaded', async () => {
  const userId = localStorage.getItem('lsm_user_id');
  const coursesContainer = document.getElementById('courses-container');
  const loadingMessage = document.getElementById('loading-message');

  if (!userId) {
    showError('Please login to access your courses.', coursesContainer);
    return;
  }

  if (coursesContainer) {
    await loadMyCourses(userId, coursesContainer, loadingMessage);
  }
});

async function loadMyCourses(userId, coursesContainer, loadingMessage) {
  showLoading(coursesContainer, loadingMessage, 'Loading your enrolled courses...');

  try {
    const url = `${GOOGLE_SCRIPT_URL}?action=getAllCourses&userId=${encodeURIComponent(userId)}`;
    const response = await fetch(url);
    const data = await response.json();

    hideLoading(loadingMessage);

    if (data.status === 'success' && Array.isArray(data.data) && data.data.length > 0) {
      // 🔥 FIXED: SIRF ENROLLED COURSES (Progress !== null)
      const enrolledCourses = data.data.filter(course => 
        course.Progress !== null && 
        course.Progress !== undefined && 
        course.Progress.totalTopics > 0
      );

      if (enrolledCourses.length > 0) {
        displayEnrolledCourses(enrolledCourses, userId, coursesContainer);
      } else {
        showNoCourses(coursesContainer);
      }
    } else {
      showNoCourses(coursesContainer);
    }
  } catch (error) {
    console.error('Courses load error:', error);
    hideLoading(loadingMessage);
    showError('Failed to load courses. Please try again.', coursesContainer);
  }
}

function displayEnrolledCourses(enrolledCourses, userId, coursesContainer) {
  coursesContainer.innerHTML = '';

  enrolledCourses.forEach(course => {
    const progress = course.Progress || { progressPercentage: 0, topicsCompleted: 0, totalTopics: 0 };
    const progressPercent = progress.progressPercentage || 0;

    let nextTopicIndex = 1;
    if (progress.totalTopics > 0 && progressPercent < 100) {
      nextTopicIndex = (progress.topicsCompleted || 0) + 1;
    }

    const progressColor = getProgressColor(progressPercent);

    const continueLink =
      `course-topic.html?courseId=${encodeURIComponent(course.CourseID)}` +
      `&topicIndex=${nextTopicIndex}&userId=${encodeURIComponent(userId)}`;

    const certificateLink =
      `certificate.html?courseId=${encodeURIComponent(course.CourseID)}` +
      `&userId=${encodeURIComponent(userId)}`;

    let buttonText = 'Continue Learning';
    let finalLink = continueLink;

    if (progressPercent >= 100) {
      buttonText = 'View Certificate 🎉';
      finalLink = certificateLink;
    } else if (progressPercent === 0 && progress.totalTopics > 0) {
      buttonText = 'Start Course';
    }

    const card = createCourseCard(
      course,
      progressPercent,
      progress.topicsCompleted || 0,
      progress.totalTopics || 0,
      buttonText,
      finalLink,
      progressColor
    );
    coursesContainer.appendChild(card);
  });
}

function createCourseCard(course, progressPercent, completedTopics, totalTopics, buttonText, link, progressColor) {
  const card = document.createElement('div');
  card.className = 'course-card';
  const safeDesc = course.Description || '';
  card.innerHTML = `
    <div class="course-image">
      <img src="${course.ImageUrl || `https://via.placeholder.com/300x200?text=${encodeURIComponent(course.Title)}`}" 
           alt="${course.Title}" 
           onerror="this.src='https://via.placeholder.com/300x200?text=Course'">
    </div>
    <div class="course-content">
      <h3>${course.Title}</h3>
      <div class="course-meta">
        <span class="instructor">👨‍🏫 ${course.Instructor}</span>
        <span class="duration">⏱️ ${course.Duration}</span>
        <span class="category">${course.Category || ''}</span>
      </div>
      <p class="description">
        ${safeDesc.substring(0, 120)}${safeDesc.length > 120 ? '...' : ''}
      </p>
      
      <div class="progress-section">
        <div class="progress-bar-container">
          <div class="progress-label">
            <span>${progressPercent}% Complete</span>
            <span>(${completedTopics}/${totalTopics} topics)</span>
          </div>
          <div class="progress-bar">
            <div class="progress-fill" style="width: ${progressPercent}%; background: ${progressColor};"></div>
          </div>
        </div>
      </div>
      
      <a href="${link}" class="btn btn-primary course-btn">
        ${buttonText}
      </a>
    </div>
  `;
  return card;
}

function getProgressColor(percent) {
  if (percent >= 100) return '#27ae60';
  if (percent >= 70) return '#3498db';
  if (percent >= 40) return '#f39c12';
  return '#e74c3c';
}

function showLoading(container, loadingEl, message) {
  if (loadingEl) {
    loadingEl.style.display = 'block';
    loadingEl.textContent = message;
  } else if (container) {
    container.innerHTML = `<div class="loading">${message}</div>`;
  }
}

function hideLoading(loadingEl) {
  if (loadingEl) loadingEl.style.display = 'none';
}

function showNoCourses(container) {
  if (!container) return;
  container.innerHTML = `
    <div class="no-courses">
      <div class="empty-state">
        <div class="empty-icon">📚</div>
        <h3>No Enrolled Courses</h3>
        <p>You haven't enrolled in any courses yet. <strong>Enroll now to start learning!</strong></p>
        <div class="action-buttons">
          <a href="index.html" class="btn btn-primary">Browse All Courses</a>
          <a href="dashboard.html" class="btn btn-secondary">Go to Dashboard</a>
        </div>
      </div>
    </div>
  `;
}

function showError(message, container) {
  if (!container) return;
  container.innerHTML = `
    <div class="error-state">
      <div class="error-icon">⚠️</div>
      <h3>Oops! Something went wrong</h3>
      <p>${message}</p>
      <div class="action-buttons">
        <button onclick="location.reload()" class="btn btn-primary">Retry</button>
        <a href="dashboard.html" class="btn btn-secondary">Go to Dashboard</a>
      </div>
    </div>
  `;
}
