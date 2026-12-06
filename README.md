# IT Ticket · بوابة الدعم الفني وعهد تقنية المعلومات

نظام تذاكر دعم فني مربوط بسجل عُهد تقنية المعلومات. الخادم وقاعدة البيانات على **Google Apps Script** و**Google Sheets**، وهذه الصفحة على GitHub Pages تفتح النظام الحقيقي مباشرة.

## كيف يعمل
- `index.html` يفتح تطبيق Apps Script داخل الصفحة بملء الشاشة. الرابط محفوظ في المتغير `APP_URL` داخل الملف.
- كل البيانات (الموظفون، العُهد، التذاكر، الردود، المرفقات) في Google Sheets وGoogle Drive، ولا توجد أي بيانات في هذا المستودع.
- يمكن إضافة الصفحة إلى الشاشة الرئيسية في الجوال كتطبيق (`manifest.webmanifest`).

## محتويات المستودع
| المسار | الوصف |
|---|---|
| `index.html` | صفحة الدخول على GitHub Pages، تفتح النظام من Apps Script |
| `manifest.webmanifest` و`assets/` | اسم التطبيق وأيقونته عند إضافته للشاشة الرئيسية |
| `apps-script/Code.gs` | كود الخادم، يُلصق في Apps Script |
| `apps-script/Index.html` | واجهة النظام، تُلصق في Apps Script باسم `Index` |
| `template/IT_Helpdesk_Template.xlsx` | قالب فارغ لقاعدة البيانات |
| `docs/SETUP.md` | خطوات التشغيل |

## تغيير الرابط
إذا أنشأت نشراً جديداً (New deployment) وتغيّر الرابط، عدّل قيمة `APP_URL` في `index.html`. أما النشر بـ **New version** من Manage deployments فيُبقي الرابط كما هو.

## الخصوصية
- لا ترفع ملف بيانات الموظفين الحقيقي إلى GitHub. مكانه Google Sheets فقط.
- لا تضع كلمة مرور المسؤول في أي ملف داخل المستودع.
