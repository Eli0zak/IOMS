# Migration: Move Zoom Account ID to Schedules

## التغييرات المطلوبة

### 1. تعديل Schema

#### قبل:
- `groups.zoom_account_id` - حساب Zoom على مستوى المجموعة
- `schedules` - لا يحتوي على zoom_account_id

#### بعد:
- `groups.zoom_account_id` - (اختياري) قيمة افتراضية
- `schedules.zoom_account_id` - حساب Zoom لكل موعد

### 2. الملفات التي تحتاج تعديل

#### Backend:
- ✅ `server/init-db.js` - إضافة zoom_account_id لجدول schedules
- ✅ `server/index.js` - تحديث endpoints لاستخدام schedules.zoom_account_id

#### Frontend:
- ✅ `public/js/my-groups.js` - تحديث modal إضافة/تعديل الموعد
- ✅ `public/js/admin.js` - تحديث modal إضافة/تعديل الموعد
- ✅ `public/js/zoom-conflict-ui.js` - تحديث منطق الفحص

### 3. خطوات التنفيذ

1. تعديل schema في init-db.js
2. إعادة تهيئة قاعدة البيانات
3. تحديث backend endpoints
4. تحديث frontend forms
5. تحديث منطق فحص التعارض

⚠️ **تحذير**: هذا سيتطلب إعادة تهيئة قاعدة البيانات وفقدان البيانات الحالية!
