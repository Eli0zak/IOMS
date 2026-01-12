# إصلاح ميزة "المهام المعلقة من الأمس"

## المشكلة
كانت ميزة "المهام المعلقة من الأمس" لا تعرض أي بيانات في لوحة التحكم.

## الأسباب الجذرية

### 1. عدم إنشاء السجلات اليومية تلقائياً
- النظام لم يكن ينشئ سجلات `daily_logs` تلقائياً للجلسات المجدولة
- كان يعتمد على الإنشاء اليدوي فقط

### 2. عدم تطابق أسماء العناصر
- في `dashboard.html`: العنصر اسمه `pending-closures-list` و `pending-count`
- في `dashboard.js`: الكود كان يبحث عن `pending-closures-container` و `pending-closures-count`

### 3. تنسيق العرض غير متوافق
- دالة `renderPendingClosure` كانت تستخدم `session-item` بينما HTML يستخدم `list-group`

## الحلول المطبقة

### 1. إضافة نظام إنشاء السجلات اليومية التلقائي

#### في `server/index.js`:

```javascript
/**
 * إنشاء السجلات اليومية للجلسات المجدولة
 * يتم استدعاؤها عند بدء تشغيل السيرفر وكل يوم في منتصف الليل
 */
function createDailyLogsForToday() {
    try {
        const today = new Date();
        const dayOfWeek = today.getDay();
        const todayDate = today.toISOString().split('T')[0];

        // الحصول على جميع الجلسات المجدولة لهذا اليوم
        const schedules = db.prepare(`
            SELECT s.*, g.is_active
            FROM schedules s
            JOIN groups g ON s.group_id = g.id
            WHERE s.day_of_week = ? AND g.is_active = 1
        `).all(dayOfWeek);

        // إنشاء سجل يومي لكل جلسة
        for (const schedule of schedules) {
            const existing = db.prepare(`
                SELECT id FROM daily_logs 
                WHERE group_id = ? AND schedule_id = ? AND session_date = ?
            `).get(schedule.group_id, schedule.id, todayDate);

            if (!existing) {
                db.prepare(`
                    INSERT INTO daily_logs (group_id, schedule_id, session_date, session_type, status)
                    VALUES (?, ?, ?, ?, 'Pending')
                `).run(schedule.group_id, schedule.id, todayDate, schedule.session_type);
            }
        }
    } catch (error) {
        console.error('❌ Error creating daily logs:', error);
    }
}
```

#### جدولة التنفيذ:
- عند بدء تشغيل السيرفر
- كل يوم في منتصف الليل تلقائياً

```javascript
async function startServer() {
    // ...
    
    // Create daily logs for today's sessions
    createDailyLogsForToday();

    // Schedule daily logs creation at midnight every day
    const now = new Date();
    const tomorrow = new Date(now);
    tomorrow.setDate(tomorrow.getDate() + 1);
    tomorrow.setHours(0, 0, 0, 0);
    const msUntilMidnight = tomorrow - now;

    setTimeout(() => {
        createDailyLogsForToday();
        setInterval(createDailyLogsForToday, 24 * 60 * 60 * 1000);
    }, msUntilMidnight);
}
```

### 2. تصحيح أسماء العناصر في `dashboard.js`

**قبل:**
```javascript
const container = document.getElementById('pending-closures-container');
const countBadge = document.getElementById('pending-closures-count');
```

**بعد:**
```javascript
const container = document.getElementById('pending-closures-list');
const countBadge = document.getElementById('pending-count');
```

### 3. تحديث دالة `renderPendingClosure`

**قبل:** كانت تستخدم `session-item`

**بعد:** تستخدم `list-group-item` لتتوافق مع Bootstrap

```javascript
function renderPendingClosure(log) {
  const overdue = isOverdue(log.session_date);
  const sessionTypeText = log.session_type === 'Mentor' ? 'تمرين' : 'محاضرة';
  const sessionTypeBadge = log.session_type === 'Mentor' ? 'bg-info' : 'bg-primary';

  return `
    <div class="list-group-item list-group-item-action ${overdue ? 'border-danger' : ''}">
      <div class="d-flex w-100 justify-content-between align-items-center">
        <div class="flex-grow-1">
          <h6 class="mb-1 fw-bold">${log.group_name}</h6>
          <div class="d-flex gap-2 align-items-center">
            <small class="text-muted">
              <span>📅</span> ${formatDate(log.session_date)}
            </small>
            <span class="badge ${sessionTypeBadge} text-white">${sessionTypeText}</span>
            ${overdue ? '<span class="badge bg-danger">⚠️ متأخر</span>' : ''}
          </div>
        </div>
        <button class="btn btn-warning btn-sm" onclick="openClosingModal(${log.id})">
          ✅ إغلاق الجلسة
        </button>
      </div>
    </div>
  `;
}
```

### 4. إضافة معالجة أفضل للأخطاء

```javascript
async function loadPendingClosures() {
  const container = document.getElementById('pending-closures-list');
  const countBadge = document.getElementById('pending-count');

  if (!container) {
    console.error('Element pending-closures-list not found');
    return;
  }

  try {
    const pending = await api.getPendingClosures();

    if (countBadge) {
      countBadge.textContent = pending.length;
    }

    if (pending.length === 0) {
      container.innerHTML = `
        <div class="list-group-item text-center text-muted py-4">
          <div style="font-size: 3rem;">✨</div>
          <div class="fw-bold mt-2">تم الانتهاء من كل شيء!</div>
          <div class="small">لا توجد إغلاقات معلقة</div>
        </div>
      `;
    } else {
      container.innerHTML = pending.map(log => renderPendingClosure(log)).join('');
    }

  } catch (error) {
    console.error('Error loading pending closures:', error);
    if (container) {
      container.innerHTML = '<div class="list-group-item alert alert-danger">فشل تحميل الإغلاقات المعلقة</div>';
    }
  }
}
```

## ملفات إضافية

### `server/create-yesterday-logs.js`
سكريبت مساعد لإنشاء سجلات لأمس للاختبار:

```bash
node server/create-yesterday-logs.js
```

## كيفية الاختبار

### 1. إعادة تشغيل السيرفر
```bash
npm start
```

### 2. التحقق من إنشاء السجلات
عند بدء تشغيل السيرفر، يجب أن ترى رسالة:
```
📅 Creating daily logs for YYYY-MM-DD (Day X)...
   ✅ Created N daily logs, skipped M existing logs.
```

### 3. إنشاء سجلات لأمس (للاختبار)
```bash
node server/create-yesterday-logs.js
```

### 4. فتح لوحة التحكم
افتح `http://localhost:3000/dashboard.html` وتحقق من قسم "المهام المعلقة من أمس"

## النتيجة المتوقعة

### إذا كانت هناك جلسات معلقة من أمس:
- سيظهر عدد الجلسات في الشارة (badge)
- ستظهر قائمة بالجلسات مع:
  - اسم المجموعة
  - تاريخ الجلسة
  - نوع الجلسة (محاضرة/تمرين)
  - علامة "متأخر" إذا كان التاريخ قديم
  - زر "إغلاق الجلسة"

### إذا لم تكن هناك جلسات معلقة:
- سيظهر رسالة "تم الانتهاء من كل شيء! ✨"
- "لا توجد إغلاقات معلقة"

## ملاحظات مهمة

1. **التحديث التلقائي**: يتم تحديث البيانات كل 30 ثانية تلقائياً
2. **منتصف الليل**: يتم إنشاء السجلات الجديدة تلقائياً في منتصف كل ليلة
3. **الجلسات النشطة فقط**: يتم إنشاء سجلات للمجموعات النشطة فقط (`is_active = 1`)
4. **عدم التكرار**: النظام يتحقق من عدم وجود سجل قبل الإنشاء لتجنب التكرار

## الملفات المعدلة

1. ✅ `server/index.js` - إضافة دوال إنشاء السجلات التلقائية
2. ✅ `public/js/dashboard.js` - تصحيح أسماء العناصر وتحديث التنسيق
3. ✅ `server/create-yesterday-logs.js` - سكريبت مساعد للاختبار (جديد)

## الخطوات التالية (اختياري)

1. إضافة إشعارات للوكلاء عند وجود جلسات معلقة
2. إضافة تقرير بالجلسات المتأخرة
3. إضافة خاصية الإغلاق الجماعي للجلسات
