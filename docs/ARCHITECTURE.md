# البنية — Daftar (P-004)

## الطبقات
**الواجهة** (`src/js`) — وحدات كلاسيكية تسجّل نفسها على `globalThis` وتُستورد بترتيب الاعتماد في `src/js/main.js`:
```
ui/ (views · app · templates · router)  →  services/ (store · sync-manager · auth-manager · notification-manager · calendar-week)
                                        →  utils.js (api() — كل طلبات الخادم)  →  localStorage / fetch
```
- `i18n.js` و`ui/platform.js` وحدات ESM فوق Foundation: `I18n` (ar/en/de) و`StudioPlatform` (الوضع الداكن، التوست، Service Worker).
- `ui/actions.js`: أزرار الـHTML المولّد تنادي التطبيق عبر `data-run="StudioModalView.method"` و`data-args` (لا معالجات inline، الـCSP يمنعها).

**الخادم** (`app/`) — Foundation full-stack:
```
app/routes.php → Middleware (Localize · RequireAuth) → Controllers → Services → Repositories → Database / Models\User
```
| الطبقة | الملفات |
|---|---|
| Controllers | `PageController` (الصفحات)، `AuthController`، `SyncController`، `SpaceController`، `PushController`، `HealthController` |
| Services | `AuthService` (توكن HS256 بـ`APP_KEY`، كوكي `p004_auth` + `p004_csrf`)، `AccessPolicy` (الأدوار)، `SyncService` (تطبيق التغييرات والتعارضات)، `SpaceService` (العائلة)، `ReminderService` + `PushService` + `WebPush` (VAPID)، `ChangeLogService` |
| Repositories | `EntityRepository` (الكيانات المتزامنة)، `UserRepository`، `SettingsRepository`، `ChangeLogRepository`، `SpaceRepository`، `ReminderRepository`، `PushRepository` |

الصفحات (`/`, `/projects`, `/kanban`, `/entities`, `/settings`, `/guide`) تُرسم بـTwig على الخادم بلغة الكوكي `p004_lang`، ويخزّنها الـService Worker للعمل دون إنترنت، ثم يملؤها JavaScript من البيانات المحلية.

### الـAPI
كل الردود `{ ok: true, data }` أو `{ ok: false, error: { code, message } }`. `401 auth_required` = الجلسة انتهت.

| الطريقة | المسار | الوظيفة |
|---|---|---|
| GET | `/api/health` | هل الخادم والقاعدة متاحان |
| POST | `/api/auth/login` · `/api/auth/register` · `/api/auth/logout` | الدخول والتسجيل والخروج |
| GET | `/api/auth/me` | الحساب والإعدادات |
| POST | `/api/auth/claim` | ضم بيانات الجهاز (الضيف) للحساب، دون استبدال الموجود |
| GET · POST | `/api/users` · `/api/users/{id}/role` | إدارة الأدوار (admin) |
| POST | `/api/sync` | إرسال الطابور واستلام ما تغيّر + التعارضات + العائلة + الإعدادات |
| POST | `/api/sync/resolve` | حسم تعارض: `keep_local` · `keep_server` · `keep_both` |
| GET | `/api/change-log` | سجل المزامنة (فلاتر: `source`, `entity_type`, `status`) |
| GET · POST | `/api/space` | مساحة العائلة: `create` · `join` · `leave` · `new_code` · `set_role` · `remove` |
| GET · POST | `/api/push` | مفتاح VAPID وتذكيرات الآن · `subscribe` · `unsubscribe` · `test` |

### المزامنة
1. كل تعديل محلي يدخل طابوراً (`p004.syncQueue`) بـ`operation_id` فريد.
2. `/api/sync` يطبّق الطابور بترتيب `client_timestamp` داخل Transaction واحدة (كل شيء أو لا شيء)، ويتجاهل العملية المكررة.
3. تعديل أقدم من نسخة الخادم، أو تعديل محذوف، أو حذف معدَّل = **تعارض** يُسجَّل في `change_log` ولا يُطبَّق.
4. الرد يحمل كل ما تغيّر منذ `last_sync_timestamp` (وقت الخادم)، ويطبّقه العميل إلا ما ينتظر في طابوره.
5. ساعة الجهاز المتقدمة لا تفوز: `client_timestamp` يُقصّ إلى وقت الخادم.

## البيانات
**على الجهاز** (localStorage، مفاتيح `p004.*`): `p004.data` (المشاريع، العناصر، الجهات، التصنيفات، الإعدادات)، `p004.syncQueue`، `p004.syncConflicts`، `p004.lastSync`، `p004.authUser`، `p004.dataOwner`، `p004.lang`، `p004.space`، `p004.kanbanPhases`، `p004.reminderLead`، `p004.week*`، `p004.agendaFilter`.

**على الخادم** (MySQL، ملف واحد `database/schema.sql`، بلا ترحيل):

| الجدول | المحتوى |
|---|---|
| `users` | الحسابات من MS (`ms_uid`، `plan`، جلسة MS) و`role`: admin · manager · editor · viewer · user |
| `projects` · `items` · `clients` · `categories` | الكيانات المتزامنة، مفتاحها `(id, user_id)`، مع `client_ts` و`updated_ms` و`is_deleted` |
| `user_settings` | إعدادات المستخدم (مفتاح/قيمة) |
| `change_log` | كل تغيير: `applied` · `conflict` · `resolved` |
| `spaces` · `space_members` | مساحة العائلة (عضو واحد لكل حساب) |
| `reminders` · `push_subscriptions` · `app_keys` | التذكيرات المرسلة، الأجهزة، مفتاح VAPID |

حقل جديد لكيان متزامن: عمود في `database/schema.sql` (ثم `db:install --fresh`) + سطر في `EntityRepository::SCHEMA` + الحقل في `src/js/services/store.js`.

## الإضافات
- **Web Push** بلا مكتبات: رسالة فارغة موقّعة VAPID توقظ الـService Worker (`src/sw.extra.js`) فيسأل `/api/push` عمّا يعرضه. الخدمة `cron-004` تشغّل `php bin/console reminders:send` كل دقيقة.
- **ثلاث لغات**: ar (RTL) · en · de. نفس ملفات `src/i18n/*.json` للواجهة والخادم.

## تفاصيل
### فكرة المنتج

**دفتر مكان واحد لخطتك وخطة عائلتك: مواعيد ومهام ومشاريع، منفصلة أو مرتبطة.**

### المفاهيم
| المفهوم | المعنى | مثال |
|---|---|---|
| عنصر | أي شيء في الخطة، له نوع | مهمة، موعد، دوام، تسليم |
| مشروع | يجمع عناصر، وله مراحل اختيارية | تسليم مشروع |
| جهة | من نرتبط به: شخص أو شركة أو غيرها | الدكتور، الزبون |
| مساحة | العائلة التي تشاركها ما تختار | "أنا"، "العائلة" |
| عضو | حساب داخل مساحة | الزوج/الزوجة |

### أنواع العناصر وحالاتها
- مهمة: للتنفيذ ← تمت / ملغاة.
- موعد: **يجب حجزه** (بلا تاريخ) ← **محجوز** (بتاريخ) ← تم / ملغى.
- دوام: يتكرر أسبوعياً، مع استثناء يوم (عطلة أو تغيير).
- تسليم: تاريخ نهائي لمشروع.

المراحل اختيارية للمشروع فقط، ولكل مشروع مراحله، وإحداها تُعلَّم "منتهية".
الربط اختياري: عنصر بمشروع، وبجهة، وبعنصر يسبقه.

### المشاركة
- لكل فرد حسابه، وكل ما ينشئه خاص به حتى يختار مشاركته.
- مساحة عائلة واحدة لكل حساب، والانضمام برمز دعوة (دون خادم بريد).
- تُشارك المهام والمواعيد والدوام والمشاريع. الجهة المرتبطة يظهر اسمها وهاتفها فقط.
- من ليس له حساب (طفل مثلاً) يُسجَّل كجهة، والضيف لا يشارك.
- الأدوار: مالك (يدير الأعضاء)، عضو (يعدّل المشترك)، مشاهد (يقرأ المشترك). الحذف وإلغاء المشاركة لصاحب العنصر.
- مؤجل: أكثر من مساحة، وإسناد عنصر لعضو.

### الحقول
القاعدة: كل معلومة تُدخَل مرة واحدة في مكان واحد، والباقي يشير إليها.

| الكيان | الحقول | ملاحظة |
|---|---|---|
| عنصر | العنوان*، النوع*، التاريخ، الوقت، المشروع، الجهة، التصنيف، يأتي بعد | الوقت لا يُقبل بلا تاريخ، والموعد بلا تاريخ "يجب حجزه" |
| دوام (عنصر) | يبدأ من*، الأيام*، من–إلى، آخر يوم، الأيام المتخطاة | بدل "تم" و"ملغى" و"يأتي بعد" |
| مشروع | الاسم*، الجهة، موعد التسليم، المرحلة | |
| جهة | الاسم*، الهاتف، البريد، ملاحظات | اسمها وهاتفها لا يُنسخان في العنصر أو المشروع |
| حساب | اسم المستخدم*، كلمة المرور*، الاسم | البريد يُضاف للنموذج حين توجد دعوات أو استعادة كلمة المرور |

### الصفحات
اليوم/الأجندة، المشاريع (قائمة أو كانبان)، الجهات، الإعدادات.
