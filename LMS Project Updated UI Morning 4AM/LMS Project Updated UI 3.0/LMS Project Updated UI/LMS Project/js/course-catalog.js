// js/course-catalog.js (FINAL & CORRECTED VERSION)

// NOTE: यदि GOOGLE_SCRIPT_URL config.js में परिभाषित नहीं है, तो इसे यहाँ अनकमेंट करें और अपडेट करें:
// const GOOGLE_SCRIPT_URL = "https://script.google.com/macros/s/AKfycbw.../exec";

// Use API_URL from config.js if available, otherwise fallback (replace with your actual URL)
const API_URL = (typeof GOOGLE_SCRIPT_URL !== 'undefined') ? GOOGLE_SCRIPT_URL : "https://script.google.com/macros/s/AKfycbyZUvLNfmlfsuF3BfcstIPAyxV0OWs0dDQ2xBkNChbNMUTuMkQfeJyF6hOhrwZiwIc5uA/exec"; 

document.addEventListener('DOMContentLoaded', () => {
    // 1. Auth and Navigation Update
    const userId = localStorage.getItem('lsm_user_id');
    const authControls = document.getElementById('auth-controls');
    const navDashboard = document.getElementById('nav-dashboard');

    if (userId) {
        // Logged In: Show only Logout/Dashboard
        if (authControls) authControls.innerHTML = `<a href="dashboard.html" class="btn btn-secondary">Dashboard</a>`;
        if (navDashboard) navDashboard.href = "dashboard.html";
    } else {
        // Logged Out: Show Login/Register
        if (navDashboard) navDashboard.href = "login.html"; 
    }
    
    // 2. Load Course Catalog
    const catalogContainer = document.getElementById('course-catalog-container'); 

    if (catalogContainer) {
        // userId को API में पास करें ताकि यह कोर्स के साथ प्रगति डेटा भी लौटा सके
        fetchCourseCatalog(catalogContainer, userId);
    }
});

/**
 * Fetches course data and user progress from the backend using a single API call.
 */
async function fetchCourseCatalog(catalogContainer, userId) {
    
    catalogContainer.innerHTML = '<p style="text-align:center;">Loading available courses...</p>'; 

    try {
        // === FIXED: Calling 'getAllCourses' (which handles both catalog and progress check) ===
        // userId पास किया जाता है ताकि Apps Script प्रत्येक कोर्स ऑब्जेक्ट के अंदर progress डेटा जोड़ सके।
        const courseResponse = await fetch(`${API_URL}?action=getAllCourses&userId=${userId || ''}`);
        const courseData = await courseResponse.json();

        if (courseData.status === "success" && courseData.data && courseData.data.length > 0) {
            
            // B. Create Progress Map from the fetched course data
            let progressMap = {};
            if (userId) {
                // courseData.data में अब Progress ऑब्जेक्ट शामिल है (यदि छात्र एनरोल्ड है)
                courseData.data.forEach(course => {
                    // Progress ऑब्जेक्ट का अस्तित्व Enrollment को दर्शाता है
                    if (course.Progress && course.Progress.totalTopics > 0) { 
                        progressMap[course.CourseID] = course.Progress; 
                    }
                });
            }

            // C. Display Courses
            displayCatalog(courseData.data, progressMap, catalogContainer);
            
        } else {
            catalogContainer.innerHTML = '<p style="text-align:center;">No courses are currently available in the catalog.</p>';
        }

    } catch (error) {
        console.error('Catalog data fetch failed:', error);
        catalogContainer.innerHTML = '<p style="color: red; text-align:center;">Error: Failed to load courses. Please try again later.</p>';
    }
}

/**
 * Renders the course cards into the container.
 */
function displayCatalog(courses, progressMap, catalogContainer) {
    catalogContainer.innerHTML = ''; // Clear loading message

    courses.forEach(course => {
        const isEnrolled = progressMap[course.CourseID] !== undefined;
        
        // --- Safe Description Handling ---
        const descriptionText = String(course.Description || "").trim();
        const shortDescription = descriptionText.length > 100 
                                 ? descriptionText.substring(0, 100) + '...'
                                 : descriptionText;

        // --- Image URL Handling ---
        const encodedTitle = course.Title ? course.Title.replace(/\s/g, '+') : 'Course+Image';
        const courseSpecificPlaceholderUrl = `https://via.placeholder.com/300x180?text=${encodedTitle}`;
        const imageUrl = (course.ImageUrl && course.ImageUrl.trim() !== "") 
                             ? course.ImageUrl // Apps Script में ImageURL की जगह ImageUrl का उपयोग किया गया है
                             : courseSpecificPlaceholderUrl; 

        // --- Button Logic ---
        let actionArea = '';
        
        if (isEnrolled) {
            const courseProgress = progressMap[course.CourseID];
            
            // Apps Script से returned fields का उपयोग करें: topicsCompleted
            let nextTopicIndex = (courseProgress.topicsCompleted || 0) + 1;
            if (courseProgress.totalTopics && nextTopicIndex > courseProgress.totalTopics) {
                nextTopicIndex = 1; // Start over or handle completion view
            }
            
            // Enrolled: Show Progress and Continue button
            actionArea = `
                <div class="course-footer">
                    <p class="progress-text">Progress: ${courseProgress.progressPercentage || 0}%</p>
                    <a href="course-topic.html?courseId=${course.CourseID}&topicIndex=${nextTopicIndex}&userId=${localStorage.getItem('lsm_user_id')}" class="action-link">Continue Learning</a>
                </div>
            `;
        } else {
            // Not Enrolled: Show Enroll/View Details
            const userId = localStorage.getItem('lsm_user_id');
            let enrollLink = userId 
                             ? `enroll.html?id=${course.CourseID}` // If logged in
                             : `login.html`; // If not logged in
                             
            const onclickAttr = userId ? '' : `onclick="localStorage.setItem('pendingEnrollCourseId', '${course.CourseID}')"`;

            actionArea = `
                <div class="course-footer enroll-links">
                    <a href="course-detail.html?id=${course.CourseID}">View Details</a>
                    <a href="${enrollLink}" ${onclickAttr}>Enroll</a>
                </div>
            `;
        }

        // --- Construct Card HTML ---
        const cardHTML = `
            <div class="course-card">
                
                <div class="course-image-container">
                    <img src="${imageUrl}" 
                         alt="${course.Title} Image" 
                         onerror="this.onerror=null; this.src='${courseSpecificPlaceholderUrl}';">
                </div>
                
                <div class="course-header">
                    <h3>${course.Title} <span class="course-id">(${course.CourseID})</span></h3>
                </div>
                
                <div class="course-info">
                    <p><strong>Instructor:</strong> <span class="instructor-name">${course.Instructor || 'Expert'}</span></p>
                    <p class="description">${shortDescription}</p>
                    <p><strong>Duration:</strong> ${course.Duration || 'Self-paced'}</p>
                </div>
                
                ${actionArea}
            </div>
        `;
        
        // Append to container
        catalogContainer.innerHTML += cardHTML;
    });
}