/**
 * ClassPulse — Landing Page Interactive Product Preview, Scroll-Spy & Analytics Controller
 * Powers hero preview tabs (mouse + keyboard), active navbar link tracking, and SVG chart inspection.
 */

document.addEventListener('DOMContentLoaded', () => {
  // 1. Interactive Hero Dashboard Preview Tabs (Overview, Live Polls, Attendance)
  const tabBtns = Array.from(document.querySelectorAll('[data-preview-tab]'));
  const panels = Array.from(document.querySelectorAll('[data-preview-panel]'));

  function activateTab(btn) {
    const target = btn.getAttribute('data-preview-tab');
    tabBtns.forEach((b) => {
      const active = b === btn;
      b.classList.toggle('active', active);
      b.setAttribute('aria-selected', active ? 'true' : 'false');
    });
    panels.forEach((panel) => {
      panel.classList.toggle('active', panel.getAttribute('data-preview-panel') === target);
    });
  }

  tabBtns.forEach((btn, idx) => {
    btn.addEventListener('click', () => activateTab(btn));
    btn.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
        e.preventDefault();
        const nextIdx =
          e.key === 'ArrowRight'
            ? (idx + 1) % tabBtns.length
            : (idx - 1 + tabBtns.length) % tabBtns.length;
        activateTab(tabBtns[nextIdx]);
        tabBtns[nextIdx].focus();
      }
    });
  });

  // 2. Interactive Analytics Trend Point Inspection (Sample Demonstration Data)
  const trendData = [
    { week: 'Week 1', attendance: '88%', engagement: '79%', active: '130 students' },
    { week: 'Week 2', attendance: '90%', engagement: '82%', active: '133 students' },
    { week: 'Week 3', attendance: '89%', engagement: '84%', active: '132 students' },
    { week: 'Week 4', attendance: '92%', engagement: '87%', active: '136 students' },
    { week: 'Week 5', attendance: '91%', engagement: '85%', active: '135 students' },
    { week: 'Week 6', attendance: '93%', engagement: '89%', active: '138 students' },
    { week: 'Week 7', attendance: '91.4%', engagement: '86.2%', active: '135 students' },
  ];

  const readoutWeek = document.getElementById('analytics-readout-week');
  const readoutMetrics = document.getElementById('analytics-readout-metrics');

  document.querySelectorAll('[data-week-index]').forEach((point) => {
    const updateReadout = () => {
      const idx = Number(point.getAttribute('data-week-index'));
      const row = trendData[idx];
      if (!row) return;
      if (readoutWeek) readoutWeek.textContent = `${row.week} Snapshot (Sample Data)`;
      if (readoutMetrics) {
        readoutMetrics.textContent = `Attendance: ${row.attendance} · Engagement: ${row.engagement} · ${row.active}`;
      }
    };
    point.addEventListener('mouseenter', updateReadout);
    point.addEventListener('focus', updateReadout);
    point.addEventListener('click', updateReadout);
  });

  // 3. Active Navigation Scroll-Spy for Sticky SaaS Navbar
  const navAnchors = Array.from(document.querySelectorAll('.nav-links a[href^="#"]'));
  const observedSections = navAnchors
    .map((a) => ({ link: a, el: document.querySelector(a.getAttribute('href')) }))
    .filter((item) => item.el);

  if (observedSections.length > 0 && 'IntersectionObserver' in window) {
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            navAnchors.forEach((a) => a.classList.remove('active'));
            const match = observedSections.find((s) => s.el === entry.target);
            if (match) match.link.classList.add('active');
          }
        });
      },
      { rootMargin: '-25% 0px -60% 0px', threshold: 0.05 }
    );
    observedSections.forEach((s) => observer.observe(s.el));
  }

  // 4. Direct Signed-In Users to Live Portal Analytics
  const liveBtn = document.getElementById('analytics-open-live-link');
  if (liveBtn && typeof getCurrentUser === 'function') {
    const user = getCurrentUser();
    if (user) {
      liveBtn.href = user.role === 'teacher' ? '/teacher-dashboard.html' : '/student-dashboard.html';
      liveBtn.textContent = user.role === 'teacher' ? 'Open Faculty Analytics' : 'Open Student Portal';
    }
  }
});
