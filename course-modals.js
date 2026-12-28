/**
 * ==============================================================================
 * course-modals.js — מנוע ההדרכה והפצת הקורס
 * אלגברה ליניארית 2 (20229) • האוניברסיטה הפתוחה
 * ==============================================================================
 * 1. חלון מדריך ומפת האתר (מוצג אוטומטית בכניסה ראשונה אי-פעם לעמוד הראשי בלבד)
 * 2. חלון שיתוף ומאגר הקורסים (מוצג בעמוד הראשי בלבד החל מ-24 שעות לאחר כניסה ראשונה וכל 5 ימים)
 * מנוהל במלואו באמצעות localStorage ללא איסוף מידע וללא שרת.
 * ==============================================================================
 */

(function () {
    'use strict';

    if (window.__LIN2_MODALS_INITIALIZED__) return;
    window.__LIN2_MODALS_INITIALIZED__ = true;

    const COURSE_URL = 'https://linear2.pages.dev/';
    const PORTAL_URL = 'https://all-the-courses.pages.dev/';

    const STORAGE_KEYS = {
        FIRST_VISIT: 'lin2_modal_first_seen_ts',
        WELCOME_SHOWN: 'lin2_welcome_modal_shown',
        SHARE_LAST_SHOWN: 'lin2_last_share_popup_ts'
    };

    const ONE_DAY_MS = 24 * 60 * 60 * 1000;
    const FIVE_DAYS_MS = 5 * ONE_DAY_MS;

    let activeWelcomeEscHandler = null;
    let activeShareEscHandler = null;

    function isMainPage() {
        try {
            const pathname = (window.location.pathname || '').toLowerCase().replace(/\\/g, '/');
            if (pathname === '' || pathname === '/' || pathname.endsWith('/')) return true;
            const segments = pathname.split('/').filter(Boolean);
            if (segments.length === 0) return true;
            const lastSegment = segments[segments.length - 1];
            return lastSegment === 'index.html' || lastSegment === 'index.htm' || lastSegment === 'index';
        } catch (e) {
            return false;
        }
    }

    function isStorageAvailable() {
        try {
            const testKey = '__lin2_ls_test__';
            localStorage.setItem(testKey, '1');
            localStorage.removeItem(testKey);
            return true;
        } catch (e) {
            return false;
        }
    }

    function injectStyles() {
        if (document.getElementById('lin2-modals-styles')) return;

        const styleEl = document.createElement('style');
        styleEl.id = 'lin2-modals-styles';
        styleEl.textContent = `
            @keyframes lin2FadeInBackdrop {
                from { opacity: 0; }
                to { opacity: 1; }
            }
            @keyframes lin2ScaleInModal {
                from { opacity: 0; transform: scale(0.94) translateY(16px); }
                to { opacity: 1; transform: scale(1) translateY(0); }
            }
            @keyframes lin2ToastSlide {
                from { opacity: 0; transform: translate(-50%, -20px); }
                to { opacity: 1; transform: translate(-50%, 0); }
            }

            .lin2-backdrop {
                position: fixed;
                inset: 0;
                background: rgba(15, 23, 42, 0.72);
                backdrop-filter: blur(4px);
                -webkit-backdrop-filter: blur(4px);
                z-index: 99999;
                display: flex;
                align-items: center;
                justify-content: center;
                padding: 16px;
                opacity: 0;
                animation: lin2FadeInBackdrop 0.25s ease-out forwards;
                font-family: 'Heebo', 'Rubik', system-ui, -apple-system, sans-serif;
                direction: rtl;
                text-align: right;
                box-sizing: border-box;
                -webkit-font-smoothing: antialiased;
                -moz-osx-font-smoothing: grayscale;
            }
            .lin2-backdrop * {
                box-sizing: border-box;
            }

            .lin2-modal-card {
                position: relative;
                width: 100%;
                background: #ffffff;
                color: #0f172a;
                border: 1.5px solid #ddd6fe;
                border-radius: 22px;
                box-shadow: 0 24px 54px -12px rgba(15, 23, 42, 0.42), 0 0 28px rgba(124, 58, 237, 0.22);
                display: flex;
                flex-direction: column;
                max-height: 88vh;
                opacity: 0;
                animation: lin2ScaleInModal 0.28s cubic-bezier(0.16, 1, 0.3, 1) forwards;
                overflow: hidden;
            }
            .lin2-modal-card.welcome-size {
                max-width: 800px;
            }
            .lin2-modal-card.share-size {
                max-width: 560px;
            }

            .lin2-close-btn {
                position: absolute;
                top: 14px;
                left: 14px;
                width: 36px;
                height: 36px;
                border-radius: 50%;
                background: #f1f5f9;
                border: 1px solid #cbd5e1;
                color: #334155;
                font-size: 17px;
                font-weight: 700;
                line-height: 1;
                cursor: pointer;
                display: flex;
                align-items: center;
                justify-content: center;
                transition: all 0.2s ease;
                z-index: 10;
            }
            .lin2-close-btn:hover {
                background: #ef4444;
                color: #ffffff;
                border-color: #ef4444;
                transform: rotate(90deg);
            }

            .lin2-header {
                padding: 20px 26px 14px 56px;
                border-bottom: 1px solid #ddd6fe;
                background: linear-gradient(180deg, #f5f3ff 0%, #ffffff 100%);
                position: relative;
                flex-shrink: 0;
            }
            .lin2-badge {
                display: inline-flex;
                align-items: center;
                gap: 6px;
                padding: 4px 12px;
                border-radius: 9999px;
                font-size: 12.5px;
                font-weight: 800;
                background: #f5f3ff;
                color: #6d28d9;
                border: 1px solid #ddd6fe;
                margin-bottom: 8px;
            }
            .lin2-title {
                margin: 0 0 4px 0;
                font-size: 20px;
                font-weight: 900;
                color: #6d28d9;
                line-height: 1.3;
            }
            .lin2-subtitle {
                margin: 0;
                font-size: 13.5px;
                color: #475569;
                line-height: 1.45;
            }

            .lin2-body {
                padding: 18px 26px;
                overflow-y: auto;
                -webkit-overflow-scrolling: touch;
                flex-grow: 1;
            }

            .lin2-guide-card {
                background: linear-gradient(135deg, #f5f3ff 0%, #ffffff 100%);
                border: 1px solid #ddd6fe;
                border-radius: 14px;
                padding: 14px 16px;
                margin-bottom: 16px;
            }
            .lin2-guide-title {
                font-size: 14.5px;
                font-weight: 800;
                color: #6d28d9;
                margin-bottom: 4px;
                display: flex;
                align-items: center;
                gap: 8px;
            }
            .lin2-guide-text {
                font-size: 13.5px;
                color: #334155;
                line-height: 1.55;
                margin: 0;
            }

            .lin2-acc-container {
                display: flex;
                flex-direction: column;
                gap: 10px;
                margin-bottom: 10px;
            }
            .lin2-acc-item {
                border: 1.5px solid #e2e8f0;
                background: #ffffff;
                border-radius: 14px;
                transition: border-color 0.2s ease, box-shadow 0.2s ease, background-color 0.2s ease;
                overflow: hidden;
                flex-shrink: 0;
            }
            .lin2-acc-item:hover {
                border-color: #ddd6fe;
                background: #f5f3ff;
                box-shadow: 0 4px 14px rgba(124, 58, 237, 0.16);
            }
            .lin2-acc-item.open {
                border-color: #7c3aed;
                box-shadow: 0 4px 18px rgba(124, 58, 237, 0.18);
                background: #ffffff;
            }
            .lin2-acc-header {
                width: 100%;
                background: none;
                border: none;
                padding: 13px 16px;
                display: flex;
                align-items: center;
                justify-content: space-between;
                cursor: pointer;
                text-align: right;
                gap: 12px;
                font-family: inherit;
            }
            .lin2-acc-header-left {
                display: flex;
                align-items: center;
                gap: 12px;
                flex: 1;
                min-width: 0;
            }
            .lin2-acc-icon {
                font-size: 20px;
                width: 38px;
                height: 38px;
                border-radius: 10px;
                background: #f5f3ff;
                border: 1px solid #ddd6fe;
                display: flex;
                align-items: center;
                justify-content: center;
                flex-shrink: 0;
            }
            .lin2-acc-header-text {
                flex: 1;
                min-width: 0;
            }
            .lin2-acc-name {
                font-size: 14.5px;
                font-weight: 800;
                color: #0f172a;
                line-height: 1.35;
                margin-bottom: 2px;
            }
            .lin2-acc-item.open .lin2-acc-name {
                color: #6d28d9;
            }
            .lin2-acc-snippet {
                font-size: 12.5px;
                color: #64748b;
                line-height: 1.4;
                white-space: nowrap;
                overflow: hidden;
                text-overflow: ellipsis;
            }
            .lin2-acc-chevron {
                font-size: 12px;
                color: #94a3b8;
                width: 28px;
                height: 28px;
                border-radius: 50%;
                display: flex;
                align-items: center;
                justify-content: center;
                transition: transform 0.25s ease, color 0.2s ease, background 0.2s ease;
                flex-shrink: 0;
            }
            .lin2-acc-item.open .lin2-acc-chevron {
                transform: rotate(180deg);
                color: #7c3aed;
                background: #f5f3ff;
            }

            .lin2-acc-content {
                display: none;
                padding: 0 18px 16px 18px;
                animation: lin2FadeInBackdrop 0.2s ease-out forwards;
            }
            .lin2-acc-item.open .lin2-acc-content {
                display: block;
            }
            .lin2-acc-desc {
                font-size: 13.5px;
                color: #0f172a;
                line-height: 1.65;
                padding-top: 12px;
                border-top: 1px dashed #ddd6fe;
            }
            .lin2-acc-desc code {
                background: #f1f5f9;
                padding: 1px 5px;
                border-radius: 5px;
                font-size: 12px;
                color: #0f172a;
                direction: ltr;
                unicode-bidi: isolate;
            }
            .lin2-acc-tags {
                display: flex;
                flex-wrap: wrap;
                gap: 6px;
                margin: 12px 0 8px 0;
            }
            .lin2-tag {
                font-size: 11.5px;
                font-weight: 700;
                background: #f5f3ff;
                color: #6d28d9;
                border: 1px solid #ddd6fe;
                padding: 2px 10px;
                border-radius: 9999px;
            }
            .lin2-acc-action-btn {
                display: inline-flex;
                align-items: center;
                gap: 6px;
                font-size: 12.5px;
                font-weight: 800;
                color: #ffffff;
                background: #7c3aed;
                padding: 7px 14px;
                border-radius: 9px;
                text-decoration: none;
                margin-top: 6px;
                transition: background 0.15s ease, transform 0.15s ease;
            }
            .lin2-acc-action-btn:hover {
                background: #6d28d9;
                transform: translateX(-2px);
            }

            .lin2-footer {
                padding: 14px 26px;
                border-top: 1px solid #e2e8f0;
                background: #f8fafc;
                display: flex;
                align-items: center;
                justify-content: space-between;
                gap: 12px;
                flex-wrap: wrap;
                flex-shrink: 0;
            }
            .lin2-footer-notice {
                font-size: 12.5px;
                color: #475569;
                font-weight: 600;
                line-height: 1.45;
                flex: 1;
                min-width: 200px;
            }
            .lin2-btn-row {
                display: flex;
                gap: 8px;
                align-items: center;
            }
            .lin2-btn-primary {
                background: #7c3aed;
                color: #ffffff;
                border: none;
                padding: 8px 18px;
                border-radius: 10px;
                font-size: 13.5px;
                font-weight: 800;
                cursor: pointer;
                display: inline-flex;
                align-items: center;
                justify-content: center;
                gap: 6px;
                text-decoration: none;
                transition: background 0.15s ease, transform 0.15s ease;
            }
            .lin2-btn-primary:hover {
                background: #6d28d9;
                transform: translateY(-1px);
            }
            .lin2-btn-secondary {
                background: #ffffff;
                border: 1.5px solid #cbd5e1;
                color: #334155;
                padding: 8px 14px;
                border-radius: 10px;
                font-size: 13px;
                font-weight: 700;
                cursor: pointer;
                display: inline-flex;
                align-items: center;
                justify-content: center;
                gap: 6px;
                text-decoration: none;
                transition: all 0.15s ease;
            }
            .lin2-btn-secondary:hover {
                background: #f1f5f9;
                border-color: #94a3b8;
            }
            .lin2-btn-success {
                background: #10b981 !important;
                border-color: #10b981 !important;
                color: #ffffff !important;
            }

            .lin2-share-box {
                background: #f5f3ff;
                border: 1.5px solid #ddd6fe;
                border-radius: 14px;
                padding: 14px 16px;
                margin-bottom: 14px;
            }
            .lin2-share-text {
                margin: 0;
                font-size: 13.5px;
                color: #1e293b;
                line-height: 1.6;
                font-weight: 600;
            }
            .lin2-share-hub-card {
                display: flex;
                align-items: center;
                justify-content: space-between;
                gap: 14px;
                padding: 14px 16px;
                background: linear-gradient(135deg, #f0fdf4 0%, #dcfce7 100%);
                border: 1.5px solid #bbf7d0;
                border-radius: 14px;
                flex-wrap: wrap;
            }
            .lin2-hub-btn {
                padding: 8px 16px;
                background: #16a34a;
                color: #ffffff;
                text-decoration: none;
                border-radius: 10px;
                font-weight: 800;
                font-size: 13px;
                display: inline-flex;
                align-items: center;
                gap: 6px;
                box-shadow: 0 4px 12px rgba(22, 163, 74, 0.25);
                white-space: nowrap;
                transition: background 0.15s ease, transform 0.15s ease;
            }
            .lin2-hub-btn:hover {
                background: #15803d;
                transform: translateY(-1px);
            }

            .lin2-toast {
                position: fixed;
                top: 24px;
                left: 50%;
                transform: translateX(-50%);
                background: #0f172a;
                color: #ffffff;
                padding: 11px 22px;
                border-radius: 9999px;
                font-size: 13.5px;
                font-weight: 700;
                display: flex;
                align-items: center;
                gap: 8px;
                box-shadow: 0 10px 30px rgba(0, 0, 0, 0.35);
                border: 1px solid #7c3aed;
                z-index: 100000;
                animation: lin2ToastSlide 0.3s cubic-bezier(0.16, 1, 0.3, 1);
            }

            @media (max-width: 640px) {
                .lin2-header {
                    padding: 18px 18px 12px 52px;
                }
                .lin2-title {
                    font-size: 17.5px;
                }
                .lin2-body {
                    padding: 14px 16px;
                }
                .lin2-footer {
                    padding: 12px 16px 16px 16px;
                }
                .lin2-btn-row {
                    flex-direction: column;
                    width: 100%;
                }
                .lin2-btn-primary, .lin2-btn-secondary {
                    width: 100%;
                }
            }
        `;
        document.head.appendChild(styleEl);
    }

    function showToast(message, emoji) {
        const existing = document.querySelector('.lin2-toast');
        if (existing) existing.remove();

        const toast = document.createElement('div');
        toast.className = 'lin2-toast no-invert';
        toast.innerHTML = `<span>${emoji || '✅'}</span><span>${message}</span>`;
        document.body.appendChild(toast);

        setTimeout(() => {
            toast.style.opacity = '0';
            toast.style.transition = 'opacity 0.25s ease';
            setTimeout(() => toast.remove(), 260);
        }, 3000);
    }

    function copyCourseLink(btnElement) {
        const handleSuccess = () => {
            showToast('הקישור הועתק ללוח: ' + COURSE_URL, '📋');
            if (btnElement) {
                const origHtml = btnElement.innerHTML;
                btnElement.classList.add('lin2-btn-success');
                btnElement.innerHTML = '<span>✓</span><span>הקישור הועתק!</span>';
                setTimeout(() => {
                    btnElement.classList.remove('lin2-btn-success');
                    btnElement.innerHTML = origHtml;
                }, 2200);
            }
        };

        if (navigator.clipboard && navigator.clipboard.writeText) {
            navigator.clipboard.writeText(COURSE_URL).then(handleSuccess).catch(() => {
                fallbackCopy(COURSE_URL, handleSuccess);
            });
        } else {
            fallbackCopy(COURSE_URL, handleSuccess);
        }
    }

    function fallbackCopy(text, callback) {
        const textArea = document.createElement('textarea');
        textArea.value = text;
        textArea.style.position = 'fixed';
        textArea.style.top = '-9999px';
        textArea.style.left = '-9999px';
        document.body.appendChild(textArea);
        textArea.focus();
        textArea.select();
        try {
            document.execCommand('copy');
            if (callback) callback();
        } catch (e) {
            showToast('הקישור הישיר: ' + text, '🔗');
        }
        document.body.removeChild(textArea);
    }

    function removeWelcomeModal() {
        if (activeWelcomeEscHandler) {
            document.removeEventListener('keydown', activeWelcomeEscHandler);
            activeWelcomeEscHandler = null;
        }
        const existing = document.getElementById('lin2-welcome-backdrop');
        if (existing) existing.remove();
    }

    function removeShareModal() {
        if (activeShareEscHandler) {
            document.removeEventListener('keydown', activeShareEscHandler);
            activeShareEscHandler = null;
        }
        const existing = document.getElementById('lin2-share-backdrop');
        if (existing) existing.remove();
    }

    function createWelcomeModal() {
        try { localStorage.setItem(STORAGE_KEYS.WELCOME_SHOWN, 'true'); } catch (e) {}

        injectStyles();
        removeWelcomeModal();

        const backdrop = document.createElement('div');
        backdrop.id = 'lin2-welcome-backdrop';
        backdrop.className = 'lin2-backdrop no-invert';

        backdrop.innerHTML = `
            <div class="lin2-modal-card welcome-size" role="dialog" aria-modal="true" aria-labelledby="lin2-welcome-title">
                <button type="button" class="lin2-close-btn" id="lin2-welcome-close-x" aria-label="סגור חלון">✕</button>

                <div class="lin2-header">
                    <div class="lin2-badge">
                        <span>💎</span>
                        <span>מדריך התמצאות ולמידה בקורס</span>
                    </div>
                    <h2 class="lin2-title" id="lin2-welcome-title">אלגברה ליניארית 2 (20229)</h2>
                    <p class="lin2-subtitle">מפת האתר העדכנית: פרקי הלימוד, סימולציות אינטראקטיביות, תרגול ומאגרי בחינות</p>
                </div>

                <div class="lin2-body">
                    <div class="lin2-guide-card">
                        <div class="lin2-guide-title">
                            <span>🧭</span>
                            <span>ברוכים הבאים! איך מפיקים את המקסימום מהאתר:</span>
                        </div>
                        <p class="lin2-guide-text">
                            כל אחד מ-5 הכלים והמרכזים מטה סגור ומסודר לנוחיותכם. לחצו על כל סעיף כדי לפתוח פירוט מלא ולקפוץ ישר לחלק הרלוונטי באתר:
                        </p>
                    </div>

                    <div class="lin2-acc-container">
                        <!-- פריט 1 (סגור בהתחלה) -->
                        <div class="lin2-acc-item" id="lin2-acc-1">
                            <button type="button" class="lin2-acc-header" onclick="window.__lin2ToggleAcc(1)">
                                <div class="lin2-acc-header-left">
                                    <div class="lin2-acc-icon">📚</div>
                                    <div class="lin2-acc-header-text">
                                        <div class="lin2-acc-name">1. פרקי הלימוד (11 פרקים) ו-3 מצבי התצוגה</div>
                                        <div class="lin2-acc-snippet">כל 11 הפרקים מהמכפלה הפנימית ועד הפירוק הפרימרי וצורת ז׳ורדן ב-3 מצבי תצוגה</div>
                                    </div>
                                </div>
                                <div class="lin2-acc-chevron">▼</div>
                            </button>
                            <div class="lin2-acc-content">
                                <div class="lin2-acc-desc">
                                    כיסוי מלא של <strong>11 פרקי הלימוד</strong> (<code>2_20229_1.html</code> עד <code>2_20229_11.html</code>):
                (1) המכפלה הפנימית, (2) העתקות לינאריות במרחבי מכפלה פנימית, (3) לכסון אוניטרי, (4) תבניות בילינאריות וריבועיות, (5) תבניות בהצגה אלכסונית, (6) תבניות ריבועיות ממשיות, (7) עוד על פולינומים, (8) שילוש מטריצות, (9) משפט קיילי-המילטון והפולינום המינימלי, (10) הפירוק הפרימרי, ו-(11) צורות ז׳ורדן.
                <div style="background: #f5f3ff; border: 1.5px solid #ddd6fe; border-radius: 12px; padding: 10px 14px; margin-top: 8px;">
                    <strong style="color: #6d28d9; font-size: 13px; display: block; margin-bottom: 4px;">🎚️ 3 מצבי התצוגה בראש כל פרק:</strong>
                    <span style="font-size: 12.5px; color: #1e293b;"><strong>🏛️ מצב פורמלי</strong> (הוכחות מדויקות ותנאים) • <strong>📖 בגובה העיניים</strong> (הסבר אינטואיטיבי) • <strong>⚡ משפטים נטו</strong> (סיכום משפטים ממוקד).</span>
                </div>
                                </div>
                                <div class="lin2-acc-tags">
                                    <span class="lin2-tag">11 פרקים מלאים</span>
                                    <span class="lin2-tag">3 מצבי תצוגה</span>
                                    <span class="lin2-tag">מבנה 3 חלקים</span>
                                </div>
                                <a href="2_20229_1.html" class="lin2-acc-action-btn">
                                    <span>כניסה לפרק 1: המכפלה הפנימית</span>
                                    <span>←</span>
                                </a>
                            </div>
                        </div>

                        <!-- פריט 2 (סגור בהתחלה) -->
                        <div class="lin2-acc-item" id="lin2-acc-2">
                            <button type="button" class="lin2-acc-header" onclick="window.__lin2ToggleAcc(2)">
                                <div class="lin2-acc-header-left">
                                    <div class="lin2-acc-icon">🌊</div>
                                    <div class="lin2-acc-header-text">
                                        <div class="lin2-acc-name">2. סימולציות ומעבדות גרפיות — מה לומדים מהן</div>
                                        <div class="lin2-acc-snippet">היטל אורתוגונלי, גרם-שמידט, העתקות צמודות/אוניטריות, תבניות ריבועיות ובלוקי ז׳ורדן</div>
                                    </div>
                                </div>
                                <div class="lin2-acc-chevron">▼</div>
                            </button>
                            <div class="lin2-acc-content">
                                <div class="lin2-acc-desc">
                                    המחשות ויזואליות אינטראקטיביות בתוך הפרקים ובמעבדה הגרפית:
                <ul style="margin: 6px 0; padding-right: 18px; line-height: 1.6; font-size: 12.5px; color: #1e293b;">
                    <li><strong>🎯 מה מומחש בקורס:</strong> מרחבי מכפלה פנימית והיטלים אורתוגונליים, אורתוגונליזציה של גרם-שמידט צעד-אחר-שלב, התנהגות העתקות צמודות ואוניטריות, תבניות ריבועיות, הפירוק הפרימרי ומבנה בלוקי ז׳ורדן.</li>
                    <li><strong>💡 מעבדה מורחבת:</strong> שחקו עם פרמטרים ווקטורים במרחב וגלו גם 14 סימולציות גרפיות בתוך <a href="game.html" style="color: #7c3aed; font-weight: 700; text-decoration: underline;">אליפות לינארית 2 (game.html)</a>.</li>
                </ul>
                                </div>
                                <div class="lin2-acc-tags">
                                    <span class="lin2-tag">מכפלה פנימית וז׳ורדן</span>
                                    <span class="lin2-tag">שינוי פרמטרים</span>
                                    <span class="lin2-tag">14 סימולציות במעבדה</span>
                                </div>
                                <a href="2_20229_1.html" class="lin2-acc-action-btn">
                                    <span>למעבדות בפרק הראשון</span>
                                    <span>←</span>
                                </a>
                            </div>
                        </div>

                        <!-- פריט 3 (סגור בהתחלה) -->
                        <div class="lin2-acc-item" id="lin2-acc-3">
                            <button type="button" class="lin2-acc-header" onclick="window.__lin2ToggleAcc(3)">
                                <div class="lin2-acc-header-left">
                                    <div class="lin2-acc-icon">🎯</div>
                                    <div class="lin2-acc-header-text">
                                        <div class="lin2-acc-name">3. תרגול שאלות, Active Recall ומצבי הפתרון</div>
                                        <div class="lin2-acc-snippet">שאלות הכוונה ❓, פתרונות ב-3 שכבות (רמז/שלד/מלא), אמריקאיות והוכח/הפרך</div>
                                    </div>
                                </div>
                                <div class="lin2-acc-chevron">▼</div>
                            </button>
                            <div class="lin2-acc-content">
                                <div class="lin2-acc-desc">
                                    תרגול אקטיבי משולב בכל פרקי הלימוד:
                <ul style="margin: 6px 0; padding-right: 18px; line-height: 1.6; font-size: 12.5px; color: #1e293b;">
                    <li><strong>❓ שאלות הכוונה (Active Recall):</strong> לחצו על ❓ לצד תתי-סעיפים כדי לבדוק הבנה עצמית לפני הצגת הפתרון.</li>
                    <li><strong>🎚️ פתרון ב-3 שכבות:</strong> רמז (כיוון מחשבה), שלד פתרון (שלבים מובילים), ופתרון פורמלי מלא ברמת בחינה.</li>
                    <li><strong>🧠 אמריקאיות, הוכח/הפרך וניתוח מסיחים:</strong> זיהוי מלכודות נפוצות ובניית דוגמאות נגדיות מנצחות.</li>
                </ul>
                                </div>
                                <div class="lin2-acc-tags">
                                    <span class="lin2-tag">שאלות הכוונה ❓</span>
                                    <span class="lin2-tag">רמז / שלד / פתרון מלא</span>
                                    <span class="lin2-tag">דוגמאות נגדיות</span>
                                </div>
                                <a href="2_20229_1.html" class="lin2-acc-action-btn">
                                    <span>לתרגול בפרקים</span>
                                    <span>←</span>
                                </a>
                            </div>
                        </div>

                        <!-- פריט 4 (סגור בהתחלה) -->
                        <div class="lin2-acc-item" id="lin2-acc-4">
                            <button type="button" class="lin2-acc-header" onclick="window.__lin2ToggleAcc(4)">
                                <div class="lin2-acc-header-left">
                                    <div class="lin2-acc-icon">📑</div>
                                    <div class="lin2-acc-header-text">
                                        <div class="lin2-acc-name">4. מאגר 82 הבחינות, 20 האלגוריתמים, מחזורים ו-Google Drive</div>
                                        <div class="lin2-acc-snippet">82 בחינות (2012–2026ב), 20 אלגוריתמים, טבלת המחזורים המלאה וקישורי דרייב</div>
                                    </div>
                                </div>
                                <div class="lin2-acc-chevron">▼</div>
                            </button>
                            <div class="lin2-acc-content">
                                <div class="lin2-acc-desc">
                                    פורטל בחינות שלם לבחינה באלגברה ליניארית 2:
                <ul style="margin: 6px 0; padding-right: 18px; line-height: 1.6; font-size: 12.5px; color: #1e293b;">
                    <li><strong>📝 מאגר 82 הבחינות הרשמיות (2012–2026ב):</strong> לצד <strong>20 האלגוריתמים הנפוצים</strong>, טבלת המחזורים המלאה וכרטיסיות מחזורים פתורות, טענות הוכח/הפרך ודוגמאות נגדיות.</li>
                    <li><strong>📁 קישורי Google Drive ומצב מיקוד:</strong> טפסי מקור סרוקים, פתרונות רשמיים ומחברות בחינה מצטיינות (91–100) לצד תרגול במצב מיקוד נקי.</li>
                </ul>
                                </div>
                                <div class="lin2-acc-tags">
                                    <span class="lin2-tag">82 בחינות (2012–2026ב)</span>
                                    <span class="lin2-tag">20 אלגוריתמים</span>
                                    <span class="lin2-tag">מחזורים ו-Google Drive</span>
                                </div>
                                <a href="exams.html" class="lin2-acc-action-btn">
                                    <span>מאגר 82 הבחינות והדרייב</span>
                                    <span>←</span>
                                </a>
                            </div>
                        </div>

                        <!-- פריט 5 (סגור בהתחלה) -->
                        <div class="lin2-acc-item" id="lin2-acc-5">
                            <button type="button" class="lin2-acc-header" onclick="window.__lin2ToggleAcc(5)">
                                <div class="lin2-acc-header-left">
                                    <div class="lin2-acc-icon">📝</div>
                                    <div class="lin2-acc-header-text">
                                        <div class="lin2-acc-name">5. סיכום הקורס המקיף ואליפות ליניארית 2</div>
                                        <div class="lin2-acc-snippet">מחברת סיכום עם מרקרים ל-11 הפרקים + משחק האליפות עם 14 סימולציות ומרתון מבחנים</div>
                                    </div>
                                </div>
                                <div class="lin2-acc-chevron">▼</div>
                            </button>
                            <div class="lin2-acc-content">
                                <div class="lin2-acc-desc">
                                    כלי החזרה המסכמים לבחינה:
                <ul style="margin: 6px 0; padding-right: 18px; line-height: 1.6; font-size: 12.5px; color: #1e293b;">
                    <li><strong>📝 סיכום הקורס המקיף (<a href="summary.html" style="color: #7c3aed; font-weight: 700; text-decoration: underline;">summary.html</a>):</strong> מחברת דיגיטלית מסודרת עם מרקרים פסטליים וטבלאות השוואה ממכפלה פנימית ועד צורות ז׳ורדן.</li>
                    <li><strong>🎮 אליפות ליניארית 2 (<a href="game.html" style="color: #7c3aed; font-weight: 700; text-decoration: underline;">game.html</a>):</strong> משחק שליטה עם XP, ספריית 11 היחידות, מעבדה גרפית בת 14 סימולציות ומרתון 32 מבחני או"פ.</li>
                </ul>
                                </div>
                                <div class="lin2-acc-tags">
                                    <span class="lin2-tag">מחברת סיכום</span>
                                    <span class="lin2-tag">14 סימולציות</span>
                                    <span class="lin2-tag">אליפות לינארית 2</span>
                                </div>
                                <a href="summary.html" class="lin2-acc-action-btn">
                                    <span>לסיכום הקורס המקיף</span>
                                    <span>←</span>
                                </a>
                            </div>
                        </div>
                    </div>
                </div>

                <div class="lin2-footer">
                    <div class="lin2-footer-notice">
                        💬 מכירים חברים שלומדים את הקורס? נשמח שתשתפו אותם בקישור הישיר לאתר.
                    </div>
                    <div class="lin2-btn-row">
                        <button type="button" class="lin2-btn-secondary" id="lin2-welcome-copy-btn">
                            📋 העתקת קישור לאתר
                        </button>
                        <button type="button" class="lin2-btn-primary" id="lin2-welcome-start-btn">
                            🚀 הבנתי, בואו נתחיל
                        </button>
                    </div>
                </div>
            </div>
        `;

        document.body.appendChild(backdrop);

        const closeBtnX = document.getElementById('lin2-welcome-close-x');
        const startBtn = document.getElementById('lin2-welcome-start-btn');
        const copyBtn = document.getElementById('lin2-welcome-copy-btn');

        if (closeBtnX) closeBtnX.addEventListener('click', window.closeCourseWelcomeModal);
        if (startBtn) startBtn.addEventListener('click', window.closeCourseWelcomeModal);
        if (copyBtn) {
            copyBtn.addEventListener('click', function () {
                copyCourseLink(this);
            });
        }

        backdrop.addEventListener('click', (e) => {
            if (e.target === backdrop) window.closeCourseWelcomeModal();
        });

        activeWelcomeEscHandler = (e) => {
            if (e.key === 'Escape') window.closeCourseWelcomeModal();
        };
        document.addEventListener('keydown', activeWelcomeEscHandler);
    }

    function createShareModal() {
        injectStyles();
        removeShareModal();

        const backdrop = document.createElement('div');
        backdrop.id = 'lin2-share-backdrop';
        backdrop.className = 'lin2-backdrop no-invert';

        backdrop.innerHTML = `
            <div class="lin2-modal-card share-size" role="dialog" aria-modal="true" aria-labelledby="lin2-share-title">
                <button type="button" class="lin2-close-btn" id="lin2-share-close-x" aria-label="סגור חלון">✕</button>

                <div class="lin2-header">
                    <div class="lin2-badge">
                        <span>💙</span>
                        <span>לומדים ונהנים? עוזרים גם לחברים!</span>
                    </div>
                    <h2 class="lin2-title" id="lin2-share-title">נהנים מהלימוד בליניארית 2? שתפו והמליצו! 😊</h2>
                    <p class="lin2-subtitle">שיתוף קורס אלגברה ליניארית 2 ומאגר הקורסים החינמי</p>
                </div>

                <div class="lin2-body">
                    <div class="lin2-share-box">
                        <p class="lin2-share-text">מאגר הקורסים והסיכומים שלנו מתעדכן באופן שוטף לרווחת הסטודנטים. אם האתר עוזר לכם לשלוט במרחבי מכפלה פנימית, תבניות ריבועיות, קיילי-המילטון וצורת ז׳ורדן — נשמח שתשתפו את הקישור הישיר עם חברים!</p>
                    </div>

                    <div style="background: #ffffff; border: 1.5px solid #cbd5e1; border-radius: 14px; padding: 12px 14px; margin-bottom: 14px;">
                        <label for="lin2-share-link-input" style="display: block; font-size: 13px; font-weight: 800; color: #0f172a; margin-bottom: 8px;">
                            📋 קישור ישיר לאתר (נטו קישור):
                        </label>
                        <div style="display: flex; gap: 8px; align-items: center;">
                            <input id="lin2-share-link-input" type="text" readonly value="https://linear2.pages.dev/"
                                style="flex: 1; padding: 9px 12px; border: 1.5px solid #94a3b8; border-radius: 8px; font-size: 12.5px; background: #f8fafc; color: #0f172a; direction: ltr; text-align: left; font-family: monospace; font-weight: 600; outline: none;">
                            <button type="button" class="lin2-btn-primary" id="lin2-share-copy-btn" style="padding: 9px 15px; font-size: 13px; white-space: nowrap;">
                                <span>📋</span>
                                <span>העתק קישור</span>
                            </button>
                        </div>
                    </div>

                    <div class="lin2-share-hub-card">
                        <div style="flex: 1; min-width: 210px;">
                            <h4 style="margin: 0; font-size: 14px; font-weight: 800; color: #166534;">
                                🌐 מחפשים קורסים נוספים במדעי המחשב ומתמטיקה?
                            </h4>
                            <p style="margin: 4px 0 0 0; font-size: 12.5px; color: #15803d; line-height: 1.45;">
                                כל 11 הקורסים בפורטל הראשי: מתמטיקה (אינפי 1–2, ליניארית 1–2), שפות תכנות, OOP, מודלים חישוביים, בינה מלאכותית, מערכות הפעלה, רשתות וסייבר!
                            </p>
                        </div>
                        <a href="https://all-the-courses.pages.dev/" target="_blank" rel="noopener noreferrer" class="lin2-hub-btn">
                            <span>למאגר הקורסים הראשי</span>
                            <span>←</span>
                        </a>
                    </div>
                </div>

                <div class="lin2-footer">
                    <div class="lin2-footer-notice">
                        הכל פתוח וחינמי לחלוטין לטובת כל הסטודנטים באוניברסיטה הפתוחה.
                    </div>
                    <div class="lin2-btn-row">
                        <button type="button" class="lin2-btn-secondary" id="lin2-share-dismiss-btn">
                            סגור חלון
                        </button>
                    </div>
                </div>
            </div>
        `;

        document.body.appendChild(backdrop);

        const closeBtnX = document.getElementById('lin2-share-close-x');
        const dismissBtn = document.getElementById('lin2-share-dismiss-btn');
        const copyBtn = document.getElementById('lin2-share-copy-btn');

        if (closeBtnX) closeBtnX.addEventListener('click', window.closeCourseShareModal);
        if (dismissBtn) dismissBtn.addEventListener('click', window.closeCourseShareModal);
        if (copyBtn) {
            copyBtn.addEventListener('click', function () {
                const input = document.getElementById('lin2-share-link-input');
                if (input) {
                    input.select();
                    if (input.setSelectionRange) input.setSelectionRange(0, 99999);
                }
                copyCourseLink(this);
            });
        }

        backdrop.addEventListener('click', (e) => {
            if (e.target === backdrop) window.closeCourseShareModal();
        });

        activeShareEscHandler = (e) => {
            if (e.key === 'Escape') window.closeCourseShareModal();
        };
        document.addEventListener('keydown', activeShareEscHandler);
    }

    window.__lin2ToggleAcc = function (index) {
        const item = document.getElementById(`lin2-acc-${index}`);
        if (!item) return;
        const isOpen = item.classList.contains('open');

        document.querySelectorAll('.lin2-acc-item').forEach(el => {
            if (el !== item) el.classList.remove('open');
        });

        if (isOpen) {
            item.classList.remove('open');
        } else {
            item.classList.add('open');
        }
    };

    window.showCourseWelcomeModal = function () {
        createWelcomeModal();
    };

    window.closeCourseWelcomeModal = function () {
        try { localStorage.setItem(STORAGE_KEYS.WELCOME_SHOWN, 'true'); } catch (e) {}
        if (activeWelcomeEscHandler) {
            document.removeEventListener('keydown', activeWelcomeEscHandler);
            activeWelcomeEscHandler = null;
        }
        const backdrop = document.getElementById('lin2-welcome-backdrop');
        if (!backdrop) return;
        backdrop.style.opacity = '0';
        backdrop.style.transition = 'opacity 0.22s ease';
        setTimeout(() => {
            if (backdrop.parentNode) backdrop.remove();
        }, 220);
    };

    window.showCourseShareModal = function () {
        createShareModal();
    };

    window.closeCourseShareModal = function () {
        try { localStorage.setItem(STORAGE_KEYS.SHARE_LAST_SHOWN, Date.now().toString()); } catch (e) {}
        if (activeShareEscHandler) {
            document.removeEventListener('keydown', activeShareEscHandler);
            activeShareEscHandler = null;
        }
        const backdrop = document.getElementById('lin2-share-backdrop');
        if (!backdrop) return;
        backdrop.style.opacity = '0';
        backdrop.style.transition = 'opacity 0.22s ease';
        setTimeout(() => {
            if (backdrop.parentNode) backdrop.remove();
        }, 220);
    };


    function isChromeExtPopupBlocking() {
        try {
            if (window.__chromeExtPopupShownThisLoad === true) return true;
            const extEl = document.getElementById('modal-chrome-extension');
            return !!(extEl && !extEl.classList.contains('hidden'));
        } catch (e) {
            return false;
        }
    }

    function evaluateTriggers() {
        try {
            if (!isMainPage()) return;
            if (!isStorageAvailable()) return;

            const now = Date.now();
            let firstVisitTs = parseInt(localStorage.getItem(STORAGE_KEYS.FIRST_VISIT) || '0', 10);
            if (!firstVisitTs || isNaN(firstVisitTs)) {
                firstVisitTs = now;
                localStorage.setItem(STORAGE_KEYS.FIRST_VISIT, firstVisitTs.toString());
            }

            // מניעת התנגשות: אם הודעת תוסף ה-Chrome מוצגת/מתוכננת בכניסה זו, דחה את המודאל לכניסה הבאה
            if (isChromeExtPopupBlocking()) return;

            const welcomeShown = localStorage.getItem(STORAGE_KEYS.WELCOME_SHOWN) === 'true';

            // תרחיש 1: כניסה ראשונה אי-פעם לעמוד הראשי של האתר בלבד
            if (!welcomeShown) {
                window.__courseModalScheduledThisLoad = true;
                setTimeout(() => {
                    if (isChromeExtPopupBlocking()) return;
                    try { localStorage.setItem(STORAGE_KEYS.WELCOME_SHOWN, 'true'); } catch (e) {}
                    createWelcomeModal();
                }, 800);
                return;
            }

            // תרחיש 2: משתמש חוזר (לאחר 24 שעות ומחזורי כל 5 ימים) - בעמוד הראשי בלבד
            const timeSinceFirstVisit = now - firstVisitTs;
            const lastShareTs = parseInt(localStorage.getItem(STORAGE_KEYS.SHARE_LAST_SHOWN) || '0', 10);

            if (timeSinceFirstVisit >= ONE_DAY_MS) {
                const timeSinceLastShare = now - lastShareTs;
                if (!lastShareTs || isNaN(lastShareTs) || timeSinceLastShare >= FIVE_DAYS_MS) {
                    window.__courseModalScheduledThisLoad = true;
                    setTimeout(() => {
                        if (isChromeExtPopupBlocking()) return;
                        try { localStorage.setItem(STORAGE_KEYS.SHARE_LAST_SHOWN, Date.now().toString()); } catch (e) {}
                        createShareModal();
                    }, 1200);
                }
            }
        } catch (e) {
            console.error('[lin2Modals] Error evaluating triggers:', e);
        }
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', evaluateTriggers);
    } else {
        evaluateTriggers();
    }
})();
