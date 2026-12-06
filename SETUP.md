# دليل التشغيل

## 1. قاعدة البيانات
1. ارفع `IT_Helpdesk_Template.xlsx` (أو ملف بياناتك) إلى Google Drive.
2. افتحه ثم **File > Save as Google Sheets**، واعمل على النسخة الجديدة فقط.

| الورقة | المحتوى |
|---|---|
| Employees | EmpKey، Staff ID، Name، Job، Location، Email، Password Hash |
| Assets | العُهد مربوطة بالموظف عبر EmpKey. الصف الذي يكون فيه EmpKey فارغاً هو عهدة مكتب |
| Tickets | التذاكر، تمتلئ تلقائياً |
| Notes | الردود على التذاكر |
| Settings | AdminUser، AdminPassword، DefaultPassword |

حساب المستخدم يُستخرج تلقائياً من عمود Email (الجزء الذي قبل @). لا تغيّر أسماء الأعمدة في الصف الأول.

## 2. الكود
1. من الجدول: **Extensions > Apps Script**.
2. الصق محتوى `apps-script/Code.gs` في `Code.gs`.
3. اضغط **+** بجانب Files، واختر **HTML**، وسمّه `Index` بالضبط، ثم الصق `apps-script/Index.html`.
4. **Save**.

## 3. النشر
1. **Deploy > New deployment**، ثم من الترس اختر **Web app**.
2. Execute as: **Me**، و Who has access: **Anyone**.
3. **Deploy** ووافق على الصلاحيات. إذا ظهرت رسالة "Google hasn't verified this app" فاضغط Advanced ثم Go to … (unsafe).
4. انسخ **Web app URL** وأرسله للموظفين.

## 4. التحديث لاحقاً
بعد لصق نسخة جديدة من الكود: **Deploy > Manage deployments**، ثم القلم، ثم **Version: New version**، ثم **Deploy**. يبقى الرابط كما هو.

## 5. الجوال
- آيفون: Safari، ثم زر المشاركة، ثم **إضافة إلى الشاشة الرئيسية**.
- أندرويد: Chrome، ثم ⋮، ثم **إضافة إلى الشاشة الرئيسية**.

## الأمان
- غيّر `AdminPassword` فوراً.
- زر "نسيت كلمة المرور" يعيد كلمة المرور إلى الافتراضية لأي حساب. من يعرف حساب زميله يستطيع ذلك، فراقب إعادة التعيين.

## المرفقات
- يرفق الموظف حتى 5 ملفات مع التذكرة، بحد أقصى 10 ميجابايت للملف.
- تُحفظ الملفات في مجلد **IT Ticket Attachments** في Google Drive، وتُسجَّل في ورقة **Attachments** التي تُنشأ تلقائياً.
- عند النشر بعد تحديث الكود يطلب Google الموافقة على صلاحية Google Drive مرة واحدة. وافق عليها.
