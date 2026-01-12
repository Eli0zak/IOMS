# 🎓 IOMS - نظام إدارة المعاهد التعليمية

## 📋 نظرة عامة

**IOMS** (Institute Operations Management System) هو نظام متكامل لإدارة المعاهد التعليمية، يوفر أدوات شاملة لإدارة المجموعات، الجداول الزمنية، المهام، والتقارير اليومية.

### ✨ الميزات الرئيسية

- 👥 **إدارة المستخدمين** - نظام صلاحيات متقدم (Admin/Agent)
- 📚 **إدارة المجموعات** - تتبع كامل للمجموعات التعليمية
- 📅 **الجداول الزمنية** - جدولة مرنة للجلسات (محاضر/تمرين)
- ✅ **المهام المخصصة** - تعيين ومتابعة المهام
- 📊 **التقارير اليومية** - تتبع النشاطات والإحصائيات
- 🔍 **البحث المتقدم** - بحث ذكي مع فلاتر
- 🎨 **نظام الثيمات** - 5 ثيمات جاهزة + تخصيص كامل
- ⌨️ **اختصارات المفاتيح** - 20+ اختصار للإنتاجية
- ↩️ **التراجع/الإعادة** - تتبع كامل للتغييرات
- 📁 **السحب والإفلات** - رفع ملفات وإعادة ترتيب

---

## 🚀 الميزات الجديدة v4.0

### 1️⃣ نظام العد للسعة (Capacity-Based Conflict Detection) 🛡️

**المشكلة القديمة**: النظام كان يمنع الحجز إذا وجد جلسة واحدة على الأكونت.

**الحل الجديد**: النظام الآن **يعد** الجلسات المتداخلة ويسمح بـ **2 جلسات كحد أقصى** على نفس أكونت Zoom.

```
العدد = 0  →  🟢 متاح تماماً
العدد = 1  →  🟡 باقي مكان واحد
العدد ≥ 2  →  🔴 ممتلئ (يمنع الحجز)
```

**الاستخدام**:
```javascript
const result = await api.checkZoomAccountCapacity('FMR65', 0, '19:00', '22:00');
// {count: 1, status: 'half_full', canBook: true, ...}
```

---

### 2️⃣ اقتراح الأكونتات المتاحة (Smart Availability Finder) 🔍

**الميزة**: عند اختيار الوقت، يعرض النظام **تلقائياً** قائمة بجميع الأكونتات مع حالة توفرها.

**الترتيب التلقائي**:
1. الأكونتات المتاحة تماماً ✅
2. الأكونتات نصف الممتلئة 🟡
3. الأكونتات الممتلئة ⛔

**الاستخدام**:
```javascript
const available = await api.getAvailableZoomAccounts(0, '19:00', '22:00');
// {total_accounts: 5, available_count: 3, accounts: [...]}
```

---

### 3️⃣ الإشارات الضوئية للمستحقات (Financial Traffic Lights) 🚦

**الميزة**: كل مجموعة لها لون حسب المستحقات المالية، مع ترتيب تلقائي (الأحمر أولاً).

```
المبلغ = 0 جنيه       →  🟢 أخضر (الوضع تمام)
المبلغ < 2000 جنيه   →  🟡 أصفر (تنبيه عادي)
المبلغ > 2000 جنيه   →  🔴 أحمر (خطر - أولوية قصوى)
```

**الاستخدام**:
```javascript
// تحديث المستحقات
await api.updateGroupDues(groupId, 2500);

// الحصول على المجموعات مرتبة
const groups = await api.getGroupsWithFinancialStatus();
```

---

## 🛠️ التقنيات المستخدمة

### Backend:
- **Node.js** + **Express.js** - Server
- **SQL.js** - قاعدة بيانات SQLite
- **JWT** - المصادقة والتوثيق
- **bcrypt** - تشفير كلمات المرور

### Frontend:
- **Vanilla JavaScript** - بدون مكتبات خارجية
- **CSS3** - تصميم متجاوب كامل
- **HTML5** - واجهات حديثة

---

## 📦 التثبيت والتشغيل

### المتطلبات:
- Node.js (v16 أو أحدث)
- npm

### خطوات التثبيت:

```bash
# 1. تثبيت المكتبات
npm install

# 2. تهيئة قاعدة البيانات
npm run init-db

# 3. تشغيل السيرفر
npm run dev
```

السيرفر سيعمل على: `http://localhost:3000`

---

## 👤 بيانات الدخول الافتراضية

### مسؤول (Admin):
- **اسم المستخدم**: `admin`
- **كلمة المرور**: `password123`

### وكلاء (Agents):
- **معتز** / `password123`
- **سارة** / `password123`
- **أحمد** / `password123`

---

## 📁 هيكل المشروع

```
ioms/
├── public/              # Frontend files
│   ├── css/            # ملفات الأنماط
│   │   ├── style.css
│   │   └── advanced-features.css
│   ├── js/             # ملفات JavaScript
│   │   ├── api.js
│   │   ├── theme-manager.js
│   │   ├── search-manager.js
│   │   ├── keyboard-shortcuts.js
│   │   ├── undo-redo-manager.js
│   │   └── drag-drop-manager.js
│   ├── index.html
│   ├── login.html
│   ├── admin.html
│   ├── dashboard.html
│   ├── my-groups.html
│   ├── weekly-schedule.html
│   └── features-demo.html
├── server/             # Backend files
│   ├── index.js       # Express server
│   ├── database.js    # Database wrapper
│   ├── init-db.js     # Database initialization
│   └── ioms.db        # SQLite database
├── .env               # Environment variables
├── package.json
└── README.md
```

---

## 🎯 API Endpoints

### المصادقة:
- `POST /api/auth/login` - تسجيل الدخول
- `GET /api/auth/me` - الحصول على المستخدم الحالي

### المجموعات:
- `GET /api/groups` - جميع المجموعات
- `GET /api/groups/:id` - مجموعة محددة
- `POST /api/groups` - إنشاء مجموعة
- `PUT /api/groups/:id` - تحديث مجموعة
- `DELETE /api/groups/:id` - حذف مجموعة
- `GET /api/groups/with-financial-status` - المجموعات مع الإشارات المالية 🆕
- `PUT /api/groups/:id/update-dues` - تحديث المستحقات 🆕

### الجداول:
- `GET /api/schedules/group/:groupId` - جداول مجموعة
- `POST /api/schedules` - إنشاء جدول
- `PUT /api/schedules/:id` - تحديث جدول
- `DELETE /api/schedules/:id` - حذف جدول

### أكونتات Zoom:
- `POST /api/zoom-accounts/check-capacity` - فحص السعة 🆕
- `POST /api/zoom-accounts/available` - الأكونتات المتاحة 🆕

### السجلات اليومية:
- `GET /api/daily-logs` - جميع السجلات
- `GET /api/daily-logs/:id` - سجل محدد
- `POST /api/daily-logs` - إنشاء سجل
- `PUT /api/daily-logs/:id/close` - إغلاق جلسة
- `GET /api/daily-logs/group/:groupId` - سجلات مجموعة

### المهام:
- `GET /api/tasks` - جميع المهام
- `POST /api/tasks` - إنشاء مهمة
- `PUT /api/tasks/:id/complete` - إكمال مهمة
- `DELETE /api/tasks/:id` - حذف مهمة

### التقارير:
- `GET /api/reports/adherence` - تقرير الالتزام
- `GET /api/reports/upload-lag` - تقرير التأخير
- `GET /api/reports/financial-watchlist` - قائمة المراقبة المالية
- `GET /api/reports/daily-summary/:date` - ملخص يومي
- `GET /api/reports/available-dates` - التواريخ المتاحة

---

## ⌨️ اختصارات لوحة المفاتيح

### عامة:
- `Ctrl+K` - فتح البحث المتقدم
- `Ctrl+Shift+D` - تبديل الوضع الداكن/الفاتح
- `Ctrl+Shift+P` - فتح لوحة التخصيص
- `Ctrl+Shift+H` - عرض جميع الاختصارات
- `Esc` - إغلاق النوافذ المنبثقة

### التحرير:
- `Ctrl+Z` - تراجع
- `Ctrl+Y` - إعادة
- `Ctrl+S` - حفظ

### التنقل:
- `Alt+1` - الصفحة الرئيسية
- `Alt+2` - المجموعات
- `Alt+3` - الجدول الأسبوعي
- `Alt+4` - لوحة التحكم

---

## 🎨 الثيمات المتاحة

1. **Light** - الوضع الفاتح (افتراضي)
2. **Dark** - الوضع الداكن
3. **Blue** - الثيم الأزرق
4. **Green** - الثيم الأخضر
5. **Purple** - الثيم البنفسجي

### تخصيص إضافي:
- 4 أحجام خطوط (صغير، متوسط، كبير، كبير جداً)
- وضع مضغوط لتوفير المساحة
- تفعيل/تعطيل الرسوم المتحركة
- ألوان مخصصة

---

## 🧪 الاختبار

### اختبار الميزات الجديدة:

```javascript
// في Console المتصفح

// 1. اختبار نظام العد للسعة
const capacity = await api.checkZoomAccountCapacity('FMR65', 0, '19:00', '22:00');
console.log('السعة:', capacity);

// 2. اختبار اقتراح الأكونتات
const available = await api.getAvailableZoomAccounts(0, '19:00', '22:00');
console.log('الأكونتات المتاحة:', available.available_count);

// 3. اختبار الإشارات الضوئية
await api.updateGroupDues(1, 2500);
const groups = await api.getGroupsWithFinancialStatus();
console.log('المجموعات مرتبة:', groups);
```

### صفحة التجربة:
افتح `http://localhost:3000/features-demo.html` لتجربة جميع الميزات المتقدمة.

---

## 📊 قاعدة البيانات

### الجداول الرئيسية:

#### `users` - المستخدمون
- `id`, `username`, `password`, `role`, `created_at`

#### `groups` - المجموعات
- `id`, `name`, `track`, `round`, `system_type`
- `agent_id`, `zoom_account_id`
- `whatsapp_link`, `drive_link`, `classroom_link`
- `is_active`, `total_due_amount` 🆕, `created_at`

#### `schedules` - الجداول
- `id`, `group_id`, `day_of_week`, `start_time`, `end_time`
- `session_type`, `zoom_link`, `host_name`
- `registration_form_link`, `created_at`

#### `daily_logs` - السجلات اليومية
- `id`, `group_id`, `schedule_id`, `session_date`, `session_type`
- `attendance_count`, `total_due_amount`
- `checklist_uploaded`, `checklist_contacted`, `checklist_practice_sent`
- `notes`, `status`, `closed_at`, `created_at`

#### `custom_tasks` - المهام المخصصة
- `id`, `assigned_to`, `created_by`, `description`
- `priority`, `is_completed`, `completed_at`, `created_at`

#### `activity_logs` - سجل النشاطات
- `id`, `user_id`, `user_name`, `activity_type`
- `activity_description`, `entity_type`, `entity_id`
- `entity_name`, `metadata`, `created_at`

---

## 🔐 الأمان

- ✅ تشفير كلمات المرور باستخدام bcrypt
- ✅ JWT للمصادقة والتوثيق
- ✅ نظام صلاحيات متقدم (RBAC)
- ✅ حماية من SQL Injection
- ✅ CORS مُفعّل

---

## 📱 التجاوب

النظام متجاوب بالكامل ويعمل على:
- ✅ سطح المكتب (1920×1080+)
- ✅ الأجهزة اللوحية (768×1024)
- ✅ الهواتف المحمولة (375×667+)

---

## 🌐 المتصفحات المدعومة

- ✅ Chrome/Edge (v90+)
- ✅ Firefox (v88+)
- ✅ Safari (v14+)
- ✅ Opera (v76+)

---

## 📝 سجل التغييرات

### v4.0.0 (15 ديسمبر 2024)
- ✅ إضافة نظام العد للسعة (Capacity-Based Detection)
- ✅ إضافة اقتراح الأكونتات المتاحة (Smart Availability Finder)
- ✅ إضافة الإشارات الضوئية للمستحقات (Financial Traffic Lights)
- ✅ تحديث قاعدة البيانات (عمود total_due_amount)
- ✅ إضافة 4 endpoints جديدة

### v3.0.0
- ✅ نظام التقارير اليومية
- ✅ سجل النشاطات
- ✅ التوليد التلقائي للسجلات

### v2.0.0
- ✅ نظام الثيمات والتخصيص
- ✅ البحث المتقدم
- ✅ اختصارات لوحة المفاتيح
- ✅ التراجع/الإعادة
- ✅ السحب والإفلات

### v1.0.0
- ✅ الإصدار الأولي
- ✅ إدارة المستخدمين والمجموعات
- ✅ الجداول الزمنية
- ✅ المهام المخصصة

---

## 🤝 المساهمة

هذا المشروع مفتوح المصدر. المساهمات مرحب بها!

---

## 📞 الدعم

للحصول على المساعدة أو الإبلاغ عن مشاكل، يرجى فتح issue على GitHub.

---

## 📄 الترخيص

MIT License - يمكنك استخدام هذا المشروع بحرية.

---

## 🎉 شكر خاص

تم تطوير هذا النظام بعناية فائقة لتحسين إدارة المعاهد التعليمية.

**تم التطوير بواسطة فريق IOMS** ❤️

---

## 🚀 البدء السريع

```bash
# التثبيت
npm install

# تهيئة قاعدة البيانات
npm run init-db

# التشغيل
npm run dev

# افتح المتصفح
http://localhost:3000
```

**استمتع بالنظام!** 🎓
