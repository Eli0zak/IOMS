// Zoom Conflict Detection UI Helper
// يوفر واجهات مستخدم لفحص التعارض في حسابات Zoom واقتراح الحسابات المتاحة

/**
 * فحص تعارض حساب Zoom قبل حفظ الموعد
 * @param {string} zoomAccountId - معرف حساب Zoom
 * @param {number} dayOfWeek - يوم الأسبوع (0-6)
 * @param {string} startTime - وقت البداية (HH:MM)
 * @param {string} endTime - وقت النهاية (HH:MM)
 * @param {number} excludeScheduleId - معرف الموعد المراد استثناؤه (عند التعديل)
 * @returns {Promise<boolean>} - true إذا يمكن الحجز، false إذا ممتلئ
 */
async function checkZoomConflict(zoomAccountId, dayOfWeek, startTime, endTime, excludeScheduleId = null) {
    if (!zoomAccountId || !startTime || !endTime) {
        return true; // إذا لم يتم تحديد حساب Zoom، لا داعي للفحص
    }

    try {
        const result = await api.checkZoomAccountCapacity(
            zoomAccountId,
            dayOfWeek,
            startTime,
            endTime,
            excludeScheduleId
        );

        // إذا كان الحساب متاح تماماً أو نصف ممتلئ، اسمح بالحجز
        if (result.canBook) {
            if (result.status === 'half_full') {
                showZoomCapacityInfo(result);
            }
            return true;
        }

        // إذا كان الحساب ممتلئ، اعرض تحذير
        const userChoice = await showZoomConflictWarning(result, dayOfWeek, startTime, endTime, excludeScheduleId);
        return userChoice;

    } catch (error) {
        console.error('خطأ في فحص تعارض Zoom:', error);
        showNotification('فشل فحص التعارض - سيتم المتابعة بدون فحص', 'warning');
        return true; // في حالة الخطأ، اسمح بالمتابعة
    }
}

/**
 * عرض معلومات سعة الحساب (عندما يكون نصف ممتلئ)
 */
function showZoomCapacityInfo(result) {
    const days = ['الأحد', 'الإثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];

    const message = `
        <div style="display: flex; align-items: start; gap: 1rem; padding: 1rem; background: #fffbeb; border: 2px solid #f59e0b; border-radius: 0.5rem;">
            <div style="font-size: 2rem;">🟡</div>
            <div style="flex: 1;">
                <div style="font-weight: 600; color: #92400e; margin-bottom: 0.5rem;">
                    ${result.message}
                </div>
                <div style="font-size: 0.875rem; color: #78350f;">
                    حساب Zoom: <strong>${result.zoom_account_id}</strong><br>
                    اليوم: ${days[result.day_of_week]} | الوقت: ${formatTime(result.start_time)} - ${formatTime(result.end_time)}<br>
                    عدد الجلسات المتداخلة: ${result.count} من 2
                </div>
            </div>
        </div>
    `;

    showNotification('تنبيه: الحساب نصف ممتلئ', 'warning');
}

/**
 * عرض تحذير التعارض مع خيارات للمستخدم
 * @returns {Promise<boolean>} - true إذا اختار المستخدم المتابعة أو اختيار حساب آخر
 */
function showZoomConflictWarning(result, dayOfWeek, startTime, endTime, excludeScheduleId) {
    return new Promise((resolve) => {
        const days = ['الأحد', 'الإثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];

        const conflictsList = result.conflictingSessions.map(session => `
            <li style="padding: 0.75rem; background: white; border-radius: 0.375rem; margin: 0.5rem 0; border-right: 4px solid #ef4444;">
                <div style="font-weight: 600; color: #991b1b; margin-bottom: 0.25rem;">
                    ${session.group_name}
                </div>
                <div style="font-size: 0.875rem; color: #7f1d1d;">
                    ${formatTime(session.start_time)} - ${formatTime(session.end_time)} | 
                    ${session.session_type === 'Instructor' ? 'محاضر' : 'تمرين'}
                </div>
            </li>
        `).join('');

        const modalContent = `
            <div class="conflict-warning">
                <div style="display: flex; align-items: start; gap: 1rem; margin-bottom: 1rem;">
                    <div style="font-size: 3rem;">⛔</div>
                    <div style="flex: 1;">
                        <h3 style="color: #991b1b; margin: 0 0 0.5rem 0;">
                            ${result.message}
                        </h3>
                        <p style="color: #7f1d1d; margin: 0;">
                            حساب Zoom <strong>${result.zoom_account_id}</strong> وصل للسعة القصوى (2 جلسات متزامنة)
                        </p>
                    </div>
                </div>

                <div style="background: white; padding: 1rem; border-radius: 0.5rem; margin: 1rem 0;">
                    <div style="font-weight: 600; margin-bottom: 0.5rem; color: #374151;">
                        📅 الموعد المطلوب:
                    </div>
                    <div style="color: #6b7280;">
                        ${days[dayOfWeek]} | ${formatTime(startTime)} - ${formatTime(endTime)}
                    </div>
                </div>

                <div style="margin: 1rem 0;">
                    <div style="font-weight: 600; margin-bottom: 0.5rem; color: #374151;">
                        🔴 الجلسات المتعارضة:
                    </div>
                    <ul style="list-style: none; padding: 0; margin: 0;">
                        ${conflictsList}
                    </ul>
                </div>

                <div style="background: #fef3c7; padding: 1rem; border-radius: 0.5rem; border-right: 4px solid #f59e0b;">
                    <strong>💡 الحل:</strong> اختر حساب Zoom آخر متاح أو غيّر وقت الجلسة
                </div>
            </div>
        `;

        const modalFooter = `
            <button type="button" class="btn btn-secondary" onclick="closeConflictModal(false)">
                إلغاء
            </button>
            <button type="button" class="btn btn-primary" onclick="showAvailableAccountsFromConflict(${dayOfWeek}, '${startTime}', '${endTime}', ${excludeScheduleId})">
                🔍 عرض الحسابات المتاحة
            </button>
        `;

        const modal = createModal('⚠️ تعارض في حساب Zoom', modalContent, modalFooter);
        modal.dataset.conflictResolve = 'pending';

        // Store resolve function globally
        window.currentConflictResolve = resolve;
    });
}

/**
 * إغلاق modal التعارض
 */
function closeConflictModal(canProceed) {
    if (window.currentConflictResolve) {
        window.currentConflictResolve(canProceed);
        window.currentConflictResolve = null;
    }
    const overlay = document.querySelector('.modal-overlay');
    if (overlay) overlay.remove();
}

/**
 * عرض modal الحسابات المتاحة من داخل تحذير التعارض
 */
async function showAvailableAccountsFromConflict(dayOfWeek, startTime, endTime, excludeScheduleId) {
    closeConflictModal(false);
    const selectedAccount = await showAvailableAccountsModal(dayOfWeek, startTime, endTime, excludeScheduleId);

    if (selectedAccount) {
        // تحديث حقل Zoom Account في النموذج
        const zoomAccountInput = document.getElementById('group-zoom-account') ||
            document.getElementById('schedule-zoom-account');
        if (zoomAccountInput) {
            zoomAccountInput.value = selectedAccount;
            showNotification(`تم اختيار الحساب: ${selectedAccount}`, 'success');
        }

        if (window.currentConflictResolve) {
            window.currentConflictResolve(true);
            window.currentConflictResolve = null;
        }
    }
}

/**
 * عرض modal الحسابات المتاحة
 * @returns {Promise<string|null>} - معرف الحساب المختار أو null
 */
function showAvailableAccountsModal(dayOfWeek, startTime, endTime, excludeScheduleId = null) {
    return new Promise(async (resolve) => {
        const days = ['الأحد', 'الإثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];

        try {
            const result = await api.getAvailableZoomAccounts(dayOfWeek, startTime, endTime, excludeScheduleId);

            if (result.accounts.length === 0) {
                showNotification('لا توجد حسابات Zoom مسجلة في النظام', 'warning');
                resolve(null);
                return;
            }

            const accountsList = result.accounts.map(account => {
                const statusClass = account.status; // available, half_full, full
                const statusIcon = account.status === 'available' ? '✅' :
                    account.status === 'half_full' ? '🟡' : '⛔';

                const conflictsInfo = account.conflictingSessions.length > 0 ? `
                    <div style="margin-top: 0.5rem; padding-top: 0.5rem; border-top: 1px solid rgba(0,0,0,0.1);">
                        <div style="font-size: 0.75rem; font-weight: 600; margin-bottom: 0.25rem;">
                            الجلسات المتداخلة:
                        </div>
                        ${account.conflictingSessions.map(s => `
                            <div style="font-size: 0.75rem; color: #6b7280;">
                                • ${s.group_name} (${formatTime(s.start_time)} - ${formatTime(s.end_time)})
                            </div>
                        `).join('')}
                    </div>
                ` : '';

                const isDisabled = !account.available;
                const clickHandler = isDisabled ? '' : `onclick="selectZoomAccount('${account.zoom_account_id}')"`;
                const cursorStyle = isDisabled ? 'cursor: not-allowed; opacity: 0.6;' : 'cursor: pointer;';

                return `
                    <div class="zoom-account-card ${statusClass}" 
                         ${clickHandler}
                         style="padding: 1rem; border-radius: 0.5rem; border: 2px solid; margin: 0.75rem 0; ${cursorStyle}">
                        <div style="display: flex; justify-content: space-between; align-items: start; margin-bottom: 0.5rem;">
                            <div>
                                <div style="font-size: 1.125rem; font-weight: 600; margin-bottom: 0.25rem;">
                                    ${statusIcon} ${account.zoom_account_id}
                                </div>
                                <div style="font-size: 0.875rem;">
                                    ${account.label}
                                </div>
                            </div>
                            <div style="background: rgba(0,0,0,0.05); padding: 0.25rem 0.75rem; border-radius: 1rem; font-size: 0.875rem; font-weight: 600;">
                                ${account.count}/2
                            </div>
                        </div>
                        ${conflictsInfo}
                    </div>
                `;
            }).join('');

            const modalContent = `
                <div style="margin-bottom: 1rem;">
                    <div style="background: #f3f4f6; padding: 1rem; border-radius: 0.5rem; margin-bottom: 1rem;">
                        <div style="font-weight: 600; margin-bottom: 0.5rem;">
                            📅 الموعد المطلوب:
                        </div>
                        <div style="color: #6b7280;">
                            ${days[dayOfWeek]} | ${formatTime(startTime)} - ${formatTime(endTime)}
                        </div>
                    </div>

                    <div style="display: flex; gap: 0.5rem; margin-bottom: 1rem;">
                        <span style="display: inline-flex; align-items: center; gap: 0.25rem; font-size: 0.875rem;">
                            ✅ متاح تماماً
                        </span>
                        <span style="display: inline-flex; align-items: center; gap: 0.25rem; font-size: 0.875rem;">
                            🟡 باقي مكان واحد
                        </span>
                        <span style="display: inline-flex; align-items: center; gap: 0.25rem; font-size: 0.875rem;">
                            ⛔ ممتلئ
                        </span>
                    </div>

                    <div style="max-height: 400px; overflow-y: auto;">
                        ${accountsList}
                    </div>

                    <div style="background: #dbeafe; padding: 1rem; border-radius: 0.5rem; margin-top: 1rem; border-right: 4px solid #3b82f6;">
                        <strong>💡 نصيحة:</strong> اختر حساباً متاحاً تماماً (✅) لضمان عدم التعارض
                    </div>
                </div>
            `;

            const modalFooter = `
                <button type="button" class="btn btn-secondary" onclick="closeAvailableAccountsModal(null)">
                    إلغاء
                </button>
            `;

            const modal = createModal('🔍 الحسابات المتاحة', modalContent, modalFooter);

            // Store resolve function globally
            window.currentAccountResolve = resolve;

        } catch (error) {
            console.error('خطأ في تحميل الحسابات المتاحة:', error);
            showNotification('فشل تحميل الحسابات المتاحة', 'error');
            resolve(null);
        }
    });
}

/**
 * اختيار حساب Zoom من القائمة
 */
function selectZoomAccount(accountId) {
    if (window.currentAccountResolve) {
        window.currentAccountResolve(accountId);
        window.currentAccountResolve = null;
    }
    const overlay = document.querySelector('.modal-overlay');
    if (overlay) overlay.remove();
}

/**
 * إغلاق modal الحسابات المتاحة
 */
function closeAvailableAccountsModal(result) {
    if (window.currentAccountResolve) {
        window.currentAccountResolve(result);
        window.currentAccountResolve = null;
    }
    const overlay = document.querySelector('.modal-overlay');
    if (overlay) overlay.remove();
}

/**
 * عرض زر "عرض الحسابات المتاحة" في نموذج المجموعة
 */
function addAvailableAccountsButton(zoomAccountInputId, dayInputId, startTimeInputId, endTimeInputId) {
    const zoomAccountInput = document.getElementById(zoomAccountInputId);
    if (!zoomAccountInput) return;

    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'btn btn-secondary btn-sm';
    button.style.marginTop = '0.5rem';
    button.innerHTML = '🔍 عرض الحسابات المتاحة';
    button.onclick = async () => {
        const dayInput = document.getElementById(dayInputId);
        const startTimeInput = document.getElementById(startTimeInputId);
        const endTimeInput = document.getElementById(endTimeInputId);

        if (!dayInput || !startTimeInput || !endTimeInput) {
            showNotification('الرجاء تحديد اليوم والوقت أولاً', 'warning');
            return;
        }

        const dayOfWeek = parseInt(dayInput.value);
        const startTime = startTimeInput.value;
        const endTime = endTimeInput.value;

        if (dayOfWeek === undefined || !startTime || !endTime) {
            showNotification('الرجاء تحديد اليوم ووقت البداية والنهاية', 'warning');
            return;
        }

        const selectedAccount = await showAvailableAccountsModal(dayOfWeek, startTime, endTime);
        if (selectedAccount) {
            zoomAccountInput.value = selectedAccount;
            showNotification(`تم اختيار الحساب: ${selectedAccount}`, 'success');
        }
    };

    zoomAccountInput.parentElement.appendChild(button);
}
