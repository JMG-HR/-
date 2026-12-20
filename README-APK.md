# بوابة JMG كتطبيق أندرويد (APK) — Java 21

## اللي جوه المشروع
- التطبيق بيحمل **كل صفحات الموقع** من جوه الـ APK نفسه (`app/src/main/assets/site/`) — نفس الموقع بالظبط، بنفس التعديلات الجديدة للتوافق مع الشاشات.
- الصفحات بتتقدّم من `https://appassets.androidplatform.net` (مش `file://`)، عشان `localStorage` وطلبات الـ Apps Script تشتغل زي الموقع.
- **زرار الرجوع**: بيرجع جوه البرنامج، ويقفل القايمة الجانبية أو أي نافذة مفتوحة الأول، ولو مفيش حاجة ترجع ليها بيطلع رسالة "اضغط رجوع مرة تانية للخروج" — الضغطة التانية في خلال ثانيتين بتقفل البرنامج.
- **البصمة**: أول دخول بكلمة المرور، وبعد كده البرنامج بيسأل البصمة **لوحده فورًا** أول ما تفتحه (من غير أي زرار).

## المتطلبات
- Android Studio (نسخة 2024 أو أحدث).
- JDK 21: من `Settings > Build, Execution, Deployment > Build Tools > Gradle > Gradle JDK` اختار **21**.
- المشروع مضبوط على مجموعة إصدارات متوافقة مع بعضها: JDK 21 + Gradle 8.13 + Android Gradle Plugin 8.13.0 + `compileSdk 36` + `buildToolsVersion 36.0.0` + `minSdk 23`. ده نفس اللي بيستخدمه الـ workflow بالظبط.
- اللغة: `sourceCompatibility = VERSION_21` في `app/build.gradle.kts`. لو نسخة الـ Studio عندك قديمة ورفضت 21، غيّر السطرين لـ `VERSION_17` — الكود مكتوب بلغة عادية ومش مستخدم أي حاجة خاصة بـ Java 21، فهيشتغل زي ما هو.

## خطوات البناء
0. المشروع فيه **Gradle wrapper كامل**: `gradlew` و`gradlew.bat` و`gradle/wrapper/gradle-wrapper.jar` و`gradle-wrapper.properties` (فيه checksum للنسخة 8.13). يعني مش محتاج تسطّب Gradle على الجهاز، وAndroid Studio هيسحب الـ wrapper لوحده. لو النسخة اللي عندك من Android Studio قديمة ورفضت `VERSION_21`، غيّر السطرين لـ `VERSION_17` — الكود مكتوب بلغة عادية ومش مستخدم أي حاجة خاصة بـ Java 21.
1. افتح فولدر `jmg-hr-portal-android` من Android Studio (Open ثم اختار الفولدر).
2. استنى الـ Gradle Sync يخلص (أول مرة بينزّل حاجات من النت).
3. وصّل التليفون بكابل، فعّل USB Debugging، واضغط Run — التطبيق هيتسطّب ويتفتح.
4. لعمل ملف APK للتوزيع: `Build > Generate Signed Bundle / APK > APK > Create new keystore` (احفظ ملف الـ keystore وكلمة مروره، هتحتاجه في كل تحديث) ثم `release`.
5. الملف هيطلع في `app/release/app-release.apk` — ابعته للموظفين يتسطّبوا عليه (لازم يسمحوا بـ "تثبيت من مصدر غير معروف").

## تحديث الموقع جوه التطبيق بعدين
أي تعديل في الموقع (HTML/CSS/JS) اعمله نسخ فوق `app/src/main/assets/site/` وبعدين ابني APK جديد. الـ `apps-script/` مش محتاج يدخل جوه التطبيق.

## إزاي البصمة شغالة بالظبط
1. أول مرة: الموظف بيدخل بكوده وكلمة المرور جوه التطبيق زي الموقع.
2. بعد الدخول، التطبيق بيطلب من السيرفر **توكن للجهاز** ويخزّنه مشفّر بمفتاح من Android Keystore (`EncryptedSharedPreferences`). السيرفر مش بيحفظ التوكن نفسه، بيحفظ الـ hash بتاعه بس (شيت `Devices`).
3. أي مرة بعد كده: `BiometricPrompt` بيظهر **فورًا** (مفيش زرار تدوس عليه). لو البصمة اتقريت، التطبيق بيبدّل توكن الجهاز بجلسة عادية (٦ ساعات) ويفتح على صفحة الموظف.
4. لو الموظف لغى البصمة أو فشلت أو اتقفلت: التطبيق بيروح لشاشة الدخول بالباسورد على طول.
5. لو التليفون مفيهوش بصمة متسجّلة: شاشة الدخول بالباسورد برضه، مفيش قفل.
6. `setConfirmationRequired(false)` يعني لمسة واحدة كافية، و`BIOMETRIC_STRONG | BIOMETRIC_WEAK` يعني بصمة بس — رقم شاشة القفل مش بديل للباسورد.

**إلغاء الربط:**
- تغيير كلمة المرور أو تصفيرها من الـ HR بيبطّل توكن الجهاز في نفس اللحظة (التوكن مربوط برقم إصدار الباسورد).
- تجميد الحساب أو حذف الموظف بيبطّله كمان.
- لو الموظف مسح التطبيق أو غيّر تليفونه، الربط بيروح معاه.
- حساب المالك المخفي (HOOK) مش في شيت المستخدمين، فربطه بيتلغي من التليفون نفسه (مسح بيانات التطبيق) أو بحذف صفّه من شيت `Devices`.

**مهم:** توكن الجلسة نفسه لسه ٦ ساعات زي الأول — البصمة بتاخد جلسة جديدة كل مرة تفتح فيها التطبيق، فمش بتطوّل عمر الجلسة ولا بتغيّر قواعد الموقع.

## البديل لو مش عايز APK
من غير أي كود: خلي الموظف يفتح الموقع في Chrome على التليفون، ويسجّل الدخول مرة، وChrome هيعرض عليه "حفظ كلمة المرور". بعد كده لما يفتح الموقع ويدوس على خانة كلمة المرور، Chrome بيطلب البصمة ويملاها لوحده. ده أسرع حل لكنه لسه محتاج لمسة على الخانة.

## حاجات لازم تعرفها
- **تصدير Excel**: زر التصدير في صفحات الـ HR بيستخدم تحميل `blob:` جوه المتصفح، وWebView مش بينزّل النوع ده مباشرة. التطبيق بيمسك الضغطة ويعرض رسالة إن التصدير من المتصفح؛ لو محتاج التصدير جوه التطبيق، الحل جاهز في الكود (`DownloadBridge`) ومحتاج خطوة إضافية لحفظ الملف في مجلد Downloads.
- **روابط الإيميل** في `Code.gs` بتشاور على GitHub Pages — لو عايزها تفتح التطبيق، ده محتاج App Links + دومين، مش ضروري دلوقتي.
- التطبيق بيستخدم نفس الـ Backend ونفس الـ `js/config.js`، فمفيش أي حاجة تتغير في جوجل.

---

## بناء الـ APK من GitHub من غير ما تسطّب أي حاجة على اللابتوب

المشروع فيه ملف جاهز: `.github/workflows/build-apk.yml`. لما ترفع المشروع على GitHub، جيت هَب بيبني الـ APK بنفسه على سيرفراته.

### الخطوات مرة واحدة
1. اعمل Repository جديد على GitHub (اسمه مثلاً `jmg-hr-app`) وارفع المشروع. الـ workflow بيشتغل في الحالتين: إما ترفع **محتويات** فولدر `jmg-hr-portal-android` في جذر الريبو، أو ترفع الزيب كله زي ما هو وتخلي المشروع جوه فولدر `jmg-hr-portal-android`. الـ workflow بيدوّر على المشروع بنفسه ويطبع اسم الفولدر في اللوج، وفيه نسخة من ملف الـ workflow في جذر الزيب كمان (`.github/workflows/build-apk.yml`) عشان تشتغل لو رفعت الزيب كله.
2. ادخل على تبويب **Actions** في الريبو، ولو ظهرلك زرار تفعيل الـ workflows اضغطه.
3. كل مرة ترفع تعديل على `main` (أو تدوس **Run workflow**) البناء بيبدأ لوحده، وبياخد حوالي 5–8 دقايق.

### لو البناء فشل، الرسالة دي معناها إيه
الـ workflow بيطبع قبل البناء: نسخة الجافا، ومسار `JAVA_HOME`، ونسخة Gradle من الـ wrapper، وباكدجات الـ SDK المتركبة، ومقاسات ملفات الـ wrapper. ابعتلي البلوك ده من اللوج وهو بيوضّح السبب:

| الرسالة في اللوج | السبب | الحل |
| --- | --- | --- |
| `No Gradle project found` | المشروع مش في مكان متوقع | تأكد إن `settings.gradle.kts` و`app` مرفوعين، إما في الجذر أو جوه `jmg-hr-portal-android` |
| `Permission denied` على `gradlew` | الـ zip اترفع من ويندوز وضاعت صلاحية التنفيذ | الـ workflow بيعمل `chmod +x gradlew` بنفسه |
| `Could not find or load main class org.gradle.wrapper.GradleWrapperMain` | `gradle-wrapper.jar` مش مرفوع | اتأكد إن `gradle/wrapper/gradle-wrapper.jar` موجود في الريبو |
| `Plugin [id: 'com.android.application', version: '8.13.0'] was not found` | الريبو مش بيوصل لـ `google()` | اتأكد إن `settings.gradle.kts` فيه `google()` في `pluginManagement` |
| `Minimum supported Gradle version is ...` | نسخة Gradle أقدم من المطلوب | استخدم `./gradlew` (الـ wrapper) مش `gradle`، والـ workflow بيعمل كده |
| `Failed to find target with hash string 'android-36'` | منصة 36 مش مركبة | الـ workflow بيركّبها بخطوة `sdkmanager` صريحة؛ لو ظهرت يبقى `ANDROID_HOME` مش متظبط |
| `Unsupported class file major version` | Gradle بيشتغل على JDK أقدم من 17 | الـ workflow بيثبّت JDK 21 بـ `setup-java`؛ اتأكد إن الخطوة دي نجحت |
| `SDK location not found` | مفيش `local.properties` | الـ workflow بيستخدم `ANDROID_HOME`، مش محتاج `local.properties` |

### منين تنزّل الـ APK
**Actions** ← اختار آخر Run اسمه **Build APK** ← تحت في صفحة الـ Run فيه قسم **Artifacts** ← نزّل **jmg-hr-portal-apk** ← فك الضغط هتلاقي `jmg-hr-portal-<رقم>-debug.apk` ← ابعته للموظف. الملف ده بيتسطّب عادي (لازم يسمح بالتثبيت من مصدر غير معروف).

### الفرق بين debug و signed — اقرأ ده
- **من غير أي keystore (الحالة الافتراضية)**: اللي بيتبني هو **debug APK**. ده بيتسطّب وبيشتغل عادي جدًا، لكنه موقّع بمفتاح debug وبيكون debuggable، ومينفعش يتحط على Google Play.
- **مهم**: عشان الأبلكيشن يتحدّث فوق النسخة القديمة من غير ما تتمسح، لازم المفتاح يبقى واحد كل مرة. الـ workflow بيحفظ مفتاح الـ debug في cache عشان يفضل ثابت، لكن لو الـ cache اتمسح (GitHub بيمسحه بعد فترة خمول) النسخة الجديدة هتحتاج تمسح القديمة الأول.
- **الحل الصح للتوزيع على الموظفين**: keystore واحد ليك. اعمله مرة واحدة على أي جهاز فيه JDK:
  ```
  keytool -genkeypair -v -keystore jmg-release.jks -alias jmg -keyalg RSA -keysize 2048 -validity 10000
  ```
  وبعدين حوّله لـ base64: `base64 -w0 jmg-release.jks > jmg-release.txt`، وفي GitHub: **Settings ← Secrets and variables ← Actions ← New repository secret** ضيف الأربعة دول:
  `KEYSTORE_BASE64` (محتوى `jmg-release.txt`)، `KEYSTORE_PASSWORD`، `KEY_ALIAS` (مثلاً `jmg`)، `KEY_PASSWORD`.
  احتفظ بملف `jmg-release.jks` وكلمات مروره في مكان آمن — لو ضاع، مش هتقدر تحدّث التطبيق عند الناس تاني.
- **بعد ما تضيف الـ secrets**: أي Run جديد هيبني **release APK موقّع**، ولو رفعت tag زي `v1.0.0` هيترفع كمان كـ Release في صفحة **Releases** في الريبو، وده أسهل لينك تبعته للموظفين.
