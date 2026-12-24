/* =========================================================
   JMG HR Portal — core.js
   i18n · API client · UI helpers · particles · shell
   ========================================================= */
(function () {
'use strict';

const CFG = Object.assign({ API_URL: '', LOGO: '', PERMISSION_HOURS: 4, WEEKEND: [5, 6] }, window.JMG_CONFIG || {});
const Brand = window.Brand;
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
const sleep = ms => new Promise(r => setTimeout(r, ms));
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const r2 = n => Math.round(n * 100) / 100;
const fmtNum = n => (Number.isInteger(n) ? n : r2(n));
/* Durations: minutes in, one shape out everywhere: "45m", "1h", "1h:05m", "1d", "1d:1h:05m". A day is 24 hours; trailing zero units are dropped. */
function fmtDur(min) {
  let n = Math.round(Number(min) || 0);
  const sign = n < 0 ? '-' : '';
  n = Math.abs(n);
  const sp = State.lang === 'ar' ? ' ' : ':';        // Arabic reads "1س 21د", English "1h:21m"
  const d = Math.floor(n / 1440), h = Math.floor((n % 1440) / 60), m = n % 60, p2 = v => String(v).padStart(2, '0');
  if (d) return sign + d + t('u_d') + (h || m ? sp + h + t('u_h') : '') + (m ? sp + p2(m) + t('u_m') : '');
  if (h) return sign + h + t('u_h') + (m ? sp + p2(m) + t('u_m') : '');
  return sign + m + t('u_m');
}

/* ------------------------------------------------ icons */
const ICONS = {
  home: '<path d="M3 11l9-8 9 8"/><path d="M5 10v10h14V10"/>',
  users: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0"/><path d="M16 4.5a3.5 3.5 0 0 1 0 7"/><path d="M18 14a6.5 6.5 0 0 1 3.5 6"/>',
  shield: '<path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/><path d="M9 12l2 2 4-4"/>',
  sliders: '<path d="M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M20 18h0"/><circle cx="16" cy="6" r="2"/><circle cx="10" cy="12" r="2"/><circle cx="18" cy="18" r="2"/>',
  logout: '<path d="M9 4H5v16h4"/><path d="M16 8l4 4-4 4M20 12H9"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
  moon: '<path d="M20 14.5A8 8 0 0 1 9.5 4 8 8 0 1 0 20 14.5z"/>',
  globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18"/>',
  bell: '<path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15z"/><path d="M10 21h4"/>',
  lock: '<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
  x: '<path d="M6 6l12 12M18 6L6 18"/>',
  check: '<path d="M5 12.5l4.5 4.5L19 7"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  key: '<circle cx="8" cy="15" r="4"/><path d="M11 12l9-9M16 7l3 3"/>',
  snow: '<path d="M12 2v20M4 7l16 10M20 7L4 17"/>',
  play: '<path d="M7 5l12 7-12 7z"/>',
  trash: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>',
  edit: '<path d="M4 20h4L19 9l-4-4L4 16z"/>',
  download: '<path d="M12 3v12M7 11l5 5 5-5M4 20h16"/>',
  calendar: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  pin: '<path d="M12 21s7-6 7-11a7 7 0 0 0-14 0c0 5 7 11 7 11z"/><circle cx="12" cy="10" r="2.5"/>',
  menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
  archive: '<path d="M3 7h18v3H3z"/><path d="M5 10v10h14V10"/><path d="M10 14h4"/>',
  wallet: '<path d="M4 7h14a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a1 1 0 0 1-1-1z"/><path d="M4 7l11-3v3"/><circle cx="16" cy="13.5" r="1.2"/>'
,
  id: '<rect x="2.5" y="5" width="19" height="14" rx="3"/><circle cx="8.5" cy="11" r="2.2"/><path d="M5 16.5a3.8 3.8 0 0 1 7 0"/><path d="M15 10h4M15 13.5h4"/>',
  folder: '<path d="M3 7a2 2 0 0 1 2-2h4l2 2.5h8a2 2 0 0 1 2 2V18a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',
  upload: '<path d="M12 20V8M7 12l5-5 5 5"/><path d="M4 4h16"/>',
  file: '<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5"/>',
  phone: '<path d="M7 3h3l2 5-2.5 1.5a11 11 0 0 0 5 5L16 12l5 2v3a2 2 0 0 1-2.2 2A17 17 0 0 1 5 5.2 2 2 0 0 1 7 3z"/>'
};
const icon = (n, s = 18) => `<svg class="ic" width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[n] || ''}</svg>`;
const TYPE_ICON = { Leave: 'calendar', Permission: 'clock', Mission: 'pin', Advance: 'wallet', Resignation: 'logout', HrLetter: 'file', Document: 'folder' };

/* ------------------------------------------------ i18n */
const I18N = {
  ar: {
    app_name: 'بوابة الموارد البشرية', app_sub: 'كل اللي يخص شغلك في مكان واحد',
    nav_employee: 'حسابي', nav_manager: 'طلبات الفريق',    nav_requests: 'طلباتي', requests_sub: 'اختار الطلب اللي محتاجه من الأزرار، وتابع حالته من هنا.', req_count: '{n} طلب',
    t_Resignation: 'استقالة', t_HrLetter: 'خطاب HR', t_Document: 'أصل ورقة',
    det_resignation: 'آخر يوم عمل {date}', det_hrletter: 'خطاب: {kind}', det_document: 'أصل ورقة: {doc}',
    f_last_day: 'آخر يوم عمل', f_reason: 'السبب', f_letter_kind: 'نوع الخطاب', f_doc_name: 'اسم الورقة المطلوبة', f_purpose: 'محتاجها ليه',
    lk_salary: 'تعريف بالراتب', lk_work: 'تعريف بالعمل', lk_exp: 'شهادة خبرة', lk_bank: 'خطاب للبنك', lk_other: 'حاجة تانية', lk_other_ph: 'اكتب نوع الخطاب',
    resign_hint: 'الطلب بيروح لمديرك والموارد البشرية. آخر يوم عمل باقتراحك، والموارد البشرية بتأكده معاك.',
    hrletter_hint: 'الخطاب بيتجهز بعد الموافقة، وبتستلمه من الموارد البشرية.',
    document_hint: 'اكتب اسم الورقة والجهة اللي محتاجها عشانها، والموارد البشرية بتجهز الأصل وتقولك تستلمه امتى.', nav_hr: 'الموارد البشرية', nav_settings: 'الإعدادات',
    let_title: 'لغة الخطابات', let_desc: 'كل خطاب بيتطبع بلغته. غيّر لغة أي خطاب من هنا من غير كود، والخطابات القديمة مش بتتغير.',
    let_res: 'خطاب الاستقالة', let_acc: 'خطاب قبول الاستقالة', let_hr: 'خطاب إلى من يهمه الأمر',
    let_save: 'احفظ لغة الخطابات', toast_let_lang: 'لغة الخطابات اتظبطت', opt_ar: 'عربي', opt_en: 'English',
    logout: 'خروج', theme_toggle: 'غيّر بين الليلي والنهاري', lang_label: 'English',
    notifications: 'الإشعارات', no_notifs: 'مفيش إشعارات جديدة',
    notif_new: '{who} قدّم طلب ({type}) جديد', notif_approved: 'طلبك ({type}) اتوافق عليه', notif_rejected: 'طلبك ({type}) اترفض',
    greet_m: 'صباح الخير يا {name}', greet_a: 'نهارك سعيد يا {name}', greet_e: 'مساء الخير يا {name}',
    role_Employee: 'موظف', role_Manager: 'مدير مباشر', role_HR: 'موارد بشرية', role_TeamLead: 'تيم ليدر', role_SubManager: 'مدير فرعي',
    att_locked: 'مقفول', att_locked_row: 'الشهر ده مقفول، مفيش تعديل على الأيام', sum_adj: 'التسويات',
    lock_title: 'قفل الشهر', lock_hint: 'لما الشهر يتصرف ويتقفل، مفيش حد يقدر يعدل أي يوم فيه. أي تصحيح بعد كده بيتعمل تسوية باسمها وسببها على الشهر المفتوح.',
    lock_closed: 'شهر {m} مقفول', lock_open: 'شهر {m} مفتوح للتعديل', lock_by: 'قفله {who} - {at}',
    lock_close_btn: 'اقفل الشهر', lock_reopen_btn: 'افتح الشهر تاني', lock_confirm_close: 'تقفل شهر {m}؟ بعد القفل مفيش تعديل على أي يوم فيه، والتصحيح بيبقى بتسوية على الشهر المفتوح.', lock_confirm_open: 'تفتح شهر {m} تاني؟ التعديل على الأيام هيرجع يشتغل، وكل حاجة بتتسجل في السجل.',
    lock_done_closed: 'الشهر اتقفل', lock_done_open: 'الشهر اتفتح تاني',
    adj_title: 'تسويات على المرتب', adj_hint: 'التسوية بتتسجل باسمها وسببها وبتتحسب في المرتب على طول، من غير ما نلمس أيام الشهر المقفول.', adj_add: 'أضف تسوية',
    adj_type: 'نوع التسوية', adj_bonus: 'حافز', adj_penalty: 'خصم', adj_advance: 'سلفة', adj_correction: 'تصحيح', adj_amount: 'المبلغ (ج.م)', adj_reason: 'السبب',
    adj_empty: 'مفيش تسويات على الشهر ده.', adj_need: 'اكتب مبلغ أكبر من صفر.', adj_need_reason: 'اكتب سبب التسوية.', adj_saved: 'التسوية اتسجلت', adj_deleted: 'التسوية اتشالت', adj_delete_confirm: 'تشيل التسوية دي؟',
    att_edit: 'تعديل', att_manual: 'يدوي', att_edit_title: 'تصحيح يوم', att_edit_hint: 'التعديل اليدوي بيغلب بصمة الجهاز لليوم ده، وبيتحسب في المرتب على طول.',
    att_in: 'وقت الحضور', att_out: 'وقت الانصراف', att_status: 'الحالة', att_late: 'التأخير (دقيقة)', att_note: 'السبب (اختياري)',
    att_perm_badge: '{n} د من الإذن', att_perm_badge_tip: 'الدقايق دي اتخصمت من رصيد ساعات الإذن بتاع الشهر، فمش بتتحسب تأخير',
    att_auto_out: 'نسيان بصمة', att_auto_out_tip: 'مفيش بصمة خروج لليوم ده، فالنظام قفله لوحده. الخروج ده مش بيدخل في حساب الإضافي',
    autoclose_title: 'قفل اليوم بدون بصمة خروج', autoclose_hint: 'لو الموظف سجّل حضوره ونسي الخروج، اليوم بيتقفل لوحده وبيتسجل خروجه بالوقت اللي تحت. الخروج ده مش بيتحسب أوفر تايم.',
    f_ao_time: 'وقت القفل', f_ao_on: 'مفعّل',
    pen_title: 'جزاء نسيان البصمة', pen_hint: 'اليوم اللي بيتقفل لوحده بيتحسب عليه الجزاء ده. المستويات بالعدد في الشهر: أول نسيان، ومن كام نسيان يزيد.',
    f_pen_on: 'مفعّل (بيتخصم من المرتب)', pen_after: 'من', pen_times: 'نسيان في الشهر', att_pen_badge: 'جزاء {n} يوم', sum_forgot: 'نسيان بصمة',
    att_need_time: 'اكتب وقت حضور أو انصراف، أو اختار "غايب".', att_saved: 'اليوم اتعدل', att_deleted: 'التعديل اليدوي اتشال',
    att_delete: 'امسح التعديل', att_delete_confirm: 'تمسح التعديل اليدوي وترجع لبيانات البصمة؟', th_edit: 'تعديل',
    loading: 'بيحمّل…', btn_close: 'اقفل', btn_no: 'لأ، رجوع', btn_yes: 'أيوه، كمّل', btn_save: 'حفظ', btn_copy: 'انسخ', copied: 'اتنسخ',

    login_h: 'أهلاً بيك في بوابة {company}', login_p: 'ادخل بالإيميل أو الكود الوظيفي وكمّل شغلك.', login_card: 'الدخول',
    f_login: 'الإيميل أو الكود الوظيفي', f_password: 'الباسورد', btn_login: 'دخول',

    err_BAD_LOGIN: 'البيانات دي مش مظبوطة، راجعها وجرّب تاني', err_FROZEN: 'الحساب ده متجمّد دلوقتي، كلّم الموارد البشرية',
    err_AUTH: 'الجلسة خلصت، ادخل تاني', err_FORBIDDEN: 'مش مسموحلك تعمل العملية دي',
    err_NO_LEAVE_BALANCE: 'رصيد الإجازات مش كفاية للمدة دي', err_NO_PERM_HOURS: 'رصيد الأذونات الشهري مش كفاية للمدة دي',
    err_BAD_RANGE: 'راجع التواريخ أو الساعات: لازم البداية تيجي قبل النهاية', err_MISSING: 'كمّل البيانات المطلوبة الأول', err_MONTH_LOCKED: 'الشهر ده مقفول، مفيش تعديل على أيامه. اعمل تسوية على الشهر المفتوح بدل كده.', err_BAD_PERIOD: 'الشهر مش مظبوط',
    err_LOCKED: 'الطلب ده اتقفل ومينفعش يتعدّل', err_NOT_FOUND: 'مش لاقيين العنصر ده',
    err_EMAIL_EXISTS: 'الإيميل ده مسجّل قبل كده', err_WRONG_PASSWORD: 'الباسورد الحالي مش صح',
    err_WEAK_PASSWORD: 'الباسورد لازم ٨ حروف على الأقل', err_BAD_EMAIL: 'الإيميل مش مكتوب صح',
    err_SELF: 'مينفعش تعمل كده على حسابك أنت', err_NETWORK: 'في مشكلة في الاتصال، جرّب تاني', err_DEPT_EXISTS: 'القسم ده موجود قبل كده', err_NO_API: 'الموقع لسه مش متوصل بالـ Backend. حط رابط الـ API في js/config.js', err_UNKNOWN: 'حصلت مشكلة مش متوقعة، جرّب تاني',

    t_Leave: 'إجازة', t_Permission: 'إذن', t_Mission: 'مأمورية',
    st_Pending: 'مستني الرد', st_Approved: 'اتوافق عليه', st_Rejected: 'اترفض', st_Cancelled: 'اتلغى', st_Active: 'شغّال', st_Frozen: 'متجمّد',
    th_no: 'رقم الطلب', th_type: 'النوع', th_details: 'التفاصيل', th_status: 'الحالة', th_action: 'تعمل إيه', th_emp: 'الموظف',
    th_name: 'الاسم', th_dept: 'القسم', th_manager: 'المدير', th_balance: 'رصيد الإجازات',
    det_leave: 'من {from} إلى {to} ({n} يوم عمل)', det_perm: 'يوم {date} من {from} إلى {to} ({n} ساعة)', det_mission: 'مأمورية إلى {dest} يوم {date}',
    exp_yes: 'فيه مصاريف انتقالات', exp_no: 'من غير مصاريف انتقالات', mgr_note: 'ملاحظة المدير: {note}',
    u_days: 'يوم', u_hours: 'ساعة', u_d: 'ي', u_h: 'س', u_m: 'د',

    emp_sub: 'ده ملخص رصيدك، ومن هنا بتقدّم طلباتك وتتابع حالتها.',
    btn_new_req: 'طلب جديد', btn_my_reqs: 'طلباتي',
    c_leave: 'الإجازات السنوية', c_total: 'الإجمالي', c_used: 'اللي استخدمته', c_left: 'الباقي', c_pending_n: 'منهم {n} مستنيين الرد',
    c_perm: 'رصيد الأذونات الشهري', perm_note: 'رصيد الأذونات ٤ ساعات في الشهر، بيتجدد أول الشهر ومش بيتنقل للشهر اللي بعده.',
    acc_title: 'عندك {n} طلب مستني الرد', acc_none: 'مفيش طلبات معلّقة دلوقتي',
    acc_p: 'هنبلغك أول ما مديرك يرد.', acc_p0: 'تقدّر تقدّم طلب جديد من الأزرار اللي فوق في أي وقت.',
    form_title: 'تقديم طلب جديد', f_type: 'نوع الطلب',
    f_from_date: 'من يوم', f_to_date: 'لحد يوم', f_perm_date: 'يوم الإذن', f_from_time: 'من الساعة', f_to_time: 'إلى الساعة',
    f_mission_date: 'يوم المأمورية', f_dest: 'المأمورية فين', ph_dest: 'مثلاً: التجمع الخامس', f_exp: 'المأمورية محتاجة سلفة أو بدل انتقال؟',
    btn_submit: 'ابعت الطلب', calc_days: 'المدة: {n} يوم عمل', calc_hours: 'المدة: {n} ساعة',
    toast_sent: 'الطلب اتبعت لمديرك', tbl_title: 'طلباتي', btn_cancel_req: 'الغي الطلب',
    locked: 'للعرض بس، مينفعش يتعدّل', confirm_cancel: 'متأكد إنك عايز تلغي الطلب ده؟', toast_cancelled: 'الطلب اتلغى',
    empty_reqs: 'لسه مقدّمتش أي طلبات. أول طلب هيظهر هنا.',
    chart_title: 'الإجازات شهر بشهر', chart_sub: 'أيام الإجازة المعتمدة السنة دي',

    mgr_sub: 'راجع طلبات فريقك وخد قرارك بسرعة.', m_pending: 'مستنية قرارك', m_team: 'عدد أفراد الفريق', m_approved: 'اتوافق عليها الشهر ده',
    mgr_card: 'طلبات الفريق', tab_pending: 'مستنية قرارك', tab_all: 'كل الطلبات',
    btn_approve: 'موافق', btn_reject: 'رفض', reject_title: 'رفض الطلب', reject_ph: 'سبب الرفض (اختياري)',
    reject_hint: 'تقدر تسيب الخانة فاضية لو مش عايز تكتب سبب.', btn_confirm_reject: 'أكّد الرفض',
    toast_approved: 'الطلب اتوافق عليه', toast_rejected: 'الطلب اترفض', empty_team: 'مفيش طلبات مستنية. خلصت كل حاجة.',
    mgr_hero_n: 'عندك {n} طلب مستني قرارك', mgr_hero_0: 'مفيش طلبات مستنية دلوقتي',

    hr_sub: 'الموظفين والأرصدة والتقارير في مكان واحد.', btn_export: 'صدّر Excel', btn_add_emp: 'ضيف موظف',
    h_total: 'إجمالي الموظفين', h_active: 'حسابات شغّالة', h_frozen: 'حسابات متجمّدة', h_pending: 'طلبات مستنية',
    add_title: 'ضيف موظف جديد', f_name: 'اسم الموظف', f_email: 'الإيميل (اختياري)', f_balance: 'رصيد الإجازات السنوي (يوم)', f_manager: 'المدير المباشر',
    f_dept: 'القسم', f_role: 'نوع الحساب', f_temp_pass: 'باسورد مؤقت', ph_temp: 'سيبها فاضية وهنولّد واحدة', none_opt: 'من غير مدير', btn_save_emp: 'احفظ الموظف',
    emp_created_title: 'الموظف اتضاف', emp_created_body: 'سلّم الموظف بيانات الدخول دي. الباسورد مش هيظهر تاني.', cred_id: 'الكود الوظيفي', cred_pass: 'الباسورد المؤقت',
    users_title: 'الموظفين', btn_freeze: 'جمّد الحساب', btn_unfreeze: 'فك التجميد', btn_delete: 'مسح الموظف', btn_edit_bal: 'عدّل الرصيد', btn_reset_pw: 'صفّر الباسورد',
    confirm_delete: 'هتمسح {name} نهائياً. متأكد؟', confirm_freeze: 'تجمّد حساب {name}؟', confirm_unfreeze: 'ترجّع حساب {name} شغّال؟',
    edit_bal_title: 'عدّل رصيد {name}', f_new_balance: 'الرصيد السنوي الجديد (يوم)', toast_saved: 'اتحفظ', toast_deleted: 'الموظف اتمسح', toast_frozen: 'الحساب اتجمّد', toast_unfrozen: 'الحساب رجع شغّال',
    reset_done_title: 'باسورد جديد', all_reqs_title: 'كل الطلبات', export_done: 'الملف اتنزّل',
    sheet_users: 'الموظفين', sheet_reqs: 'الطلبات', sheet_perms: 'الأذونات', sheet_att: 'الحضور والغياب', col_date: 'التاريخ', col_hours: 'الساعات', col_days: 'الأيام',
    empty_users: 'مفيش موظفين لسه. ابدأ بضيف أول موظف.', left_of: '{r} من {t}',
    no_dept: 'من غير قسم', btn_edit_emp: 'عدّل البيانات', edit_emp_title: 'عدّل بيانات {name}', f_manager2: 'مدير تاني للموافقة (اختياري)',
    f_approval_depts: 'الأقسام اللي المدير بيشوف موظفيها وبيوافق على طلباتها', approval_hint: 'المدير بيشوف الموظفين المعيّنين عليه + موظفي الأقسام اللي بتختارها هنا بس، ومبيشوفش أي قسم تاني. وبيظهر في قايمة "المدير المباشر" لما تختار قسمه أو أي قسم اتحدد له.',
    f_email_optin: 'فعّل تنبيهات الإيميل ليه', appr_label: 'بيوافق على: {list}',
    f_team: 'فريقه (المدير المباشر)', f_team_dept: 'القسم', team_all_depts: 'كل الأقسام', team_hint: 'علّم على اللي هيبقوا فريقه — هيتضافوا عليه كمدير مباشر على طول. شيل العلامة من أي حد عايز تشيله.', team_empty: 'مفيش موظفين في القسم ده', toast_team: 'الفريق اتحدّث: {add} اتضافوا و{del} اتشالوا',
    f_name_en: 'الاسم بالإنجليزي (اختياري — بيتطبع في الخطابات الإنجليزية)',
    letter_hr_note_lang: 'الجملة دي بتتطبع في الخطاب بلغته ({lang}). عدّلها أو سيبها زي ما هي.',
    dept_title: 'الأقسام', dept_clean_btn: 'تنظيف الأقسام القديمة', dept_clean_ask: 'هيتشال أي إعداد تابع لقسم مش موجود (مديرين وأيام راحة). الصفوف بتتأرشف مش بتتمسح، والأقسام اللي موجودة مش هتتأثر. تكمل؟', dept_clean_done: 'اتنضف: {roles} صف دور مؤرشف و{rest} إعداد أيام راحة.', dept_clean_none: 'مفيش أقسام قديمة، كل حاجة نضيفة.', dept_hint: 'أيام العمل بتتظبط من نافذة القسم، واللي مالوش إعداد بياخد الإعداد العام.', ph_dept_new: 'اسم القسم الجديد', btn_add_dept: 'ضيف قسم', btn_add_job: 'ضيف وظيفة',
    dept_add_title: 'ضيف قسم', dept_work_days: 'أيام العمل', dept_days_rest: 'أيام الراحة: {days}', dept_days_unset: 'مفيش إعداد محدد، القسم على الإعداد العام (راحة: {days})', dept_rest_chip: 'راحة: {days}', dept_rest_none: 'مفيش', dept_rest_hint_card: 'أيام العمل بتتحدد مع القسم في نافذة الإضافة أو التعديل، والراحة هي باقي الأيام. القسم اللي مالوش إعداد بياخد الإعداد العام.',
    rename_dept_title: 'غيّر اسم القسم', f_dept_name: 'اسم القسم', confirm_del_dept: 'هتمسح قسم {name}، والموظفين اللي فيه هيبقوا من غير قسم. متأكد؟',
    toast_dept_added: 'القسم اتضاف', toast_dept_renamed: 'اسم القسم اتعدّل', toast_dept_deleted: 'القسم اتمسح', toast_emp_saved: 'بيانات الموظف اتحفظت',
    flt_search: 'ابحث بالاسم أو الكود', flt_all_depts: 'كل الأقسام', flt_all_roles: 'كل الأدوار', flt_all_emps: 'كل الموظفين', flt_all_status: 'كل الحالات', flt_none: 'مفيش نتايج بالفلتر ده',
    export_title: 'صدّر تقرير Excel', f_ex_emp: 'الموظف', f_ex_dept: 'القسم', f_ex_period: 'الفترة', ex_all: 'كل البيانات', ex_range: 'فترة محددة', f_from: 'من', f_to: 'إلى',
    ex_split: 'قسّم البيانات بالشهور (شيت لكل شهر)', btn_download: 'نزّل الملف', ex_empty: 'مفيش بيانات في الاختيار ده',


    nav_attendance: 'الحضور والمرتبات', nav_rules: 'قواعد العمل', rules_sub: 'كل قواعد الحضور والمرتب في مكان واحد. أي تغيير هنا بيسري على كل الصفحات.', f_jobtitle: 'الوظيفة', no_title: 'من غير وظيفة', f_code: 'كود الموظف (اختياري)', ph_code: 'سيبه فاضي وهنولّد كود', f_salary: 'المرتب الشهري (ج.م)',
    archive_note: 'سبب الأرشفة (اختياري)', archive_note_ph: 'مثال: انتهاء العقد', btn_bulk_archive: 'أرشفة المحدد', bulk_archive_title: 'أرشفة {n} موظف', bulk_archive_hint: 'هيتأرشفوا كلهم مرة واحدة بنفس الملاحظة. حسابهم بيتقفل وبيختفوا من القوايم، وسجلاتهم وملفاتهم بتفضل زي ما هي — وتقدر ترجّعهم في أي وقت.', confirm_bulk_archive: 'هتأرشف {n} موظف؟ حسابهم هيتقفل وهما يختفوا من كل القوايم، وسجلاتهم بتبقى محفوظة في الأرشيف.', toast_bulk_archive: 'اتأرشف {n} موظف ({skip} اتخطى)', btn_bulk_restore: 'رجّع المحدد', confirm_bulk_restore: 'هترجّع {n} موظف من الأرشيف؟ حساباتهم هتتفتح تاني ويرجعوا في القوايم.', toast_bulk_restore: 'اترجّع {n} موظف ({skip} اتخطى)',
    arch_exp_empty: 'مفيش حاجة في الأرشيف تتصدّر', arch_exp_done: 'اتصدّر {n} سجل من الأرشيف',
    f_grace_from: 'سماح التأخير يسري من تاريخ', grace_from_hint: 'التواريخ اللي قبل التاريخ ده بتفضل بأرقامها القديمة، ومن التاريخ ده التأخير بيتحسب بعد خصم السماح.',
    f_shift_grace: 'سماح التأخير (دقائق)', shift_grace_hint: 'أول المدة دي من التأخير مش بتتحسب، واللي بعدها بس هو التأخير — بيطبق على رصيد الأذونات والحضور والمرتب.', shift_grace_chip: 'سماح {n} د',
    f_shift: 'الشيفت (مواعيد العمل)', no_shift: 'الشيفت الافتراضي', mgr_dept_none: 'مفيش مدير للقسم ده. حدده من بيانات المدير.',
    err_BAD_CODE: 'الكود لازم يكون حروف إنجليزي أو أرقام بس، وأقصى طول 20 خانة', err_CODE_EXISTS: 'الكود ده مستخدم عند موظف تاني', err_TITLE_EXISTS: 'الوظيفة دي موجودة قبل كده',
    err_BAD_TIME: 'راجع الوقت اللي كتبته', err_LAST_SHIFT: 'لازم يفضل شيفت واحد على الأقل',
    title_title: 'الوظايف', title_hint: 'الوظايف دي هي اللي بتظهر وإنت بتضيف موظف.', ph_title_new: 'وظيفة جديدة', btn_add_title: 'ضيف', rename_title_title: 'عدّل الوظيفة',
    confirm_del_title: 'هتمسح وظيفة {name}. الموظفين عليها هيبقوا من غير وظيفة. متأكد؟', toast_title_added: 'الوظيفة اتضافت', toast_title_renamed: 'الوظيفة اتعدّلت', toast_title_deleted: 'الوظيفة اتمسحت',
    mail_on: 'الإيميل شغّال', mail_off: 'التنبيهات مقفولة', mail_none: 'مفيش إيميل',
    maillog_title: 'سجل الإيميلات', maillog_hint: 'آخر الإيميلات اللي حاول النظام يبعتها. لو واحد فشل، السبب بيظهر جنبه.', th_time: 'الوقت', th_to: 'إلى', th_subject: 'الموضوع',
    ml_Pending: 'مستني', ml_Sent: 'اتبعت', ml_Failed: 'مانفعش', quota_left: 'الباقي من حد الإرسال النهارده: {n}', no_mail_log: 'لسه مفيش إيميلات اتبعتت',
    def_title: 'افتراضيات الموظف الجديد', def_desc: 'بتتطبق على أي موظف جديد، سواء ضفته من هنا أو سجّل من البصمة. الموظفين الموجودين مش بيتغيروا.', def_balance: 'رصيد الإجازات الافتراضي (يوم)', def_shift: 'الشفت الافتراضي', def_perm: 'أذونات الشهر (ساعات)', def_perm_note: 'عدد ساعات الأذونات اللي بياخدها كل موظف في الشهر.', def_save: 'احفظ الافتراضيات', toast_def: 'الافتراضيات اتحفظت',
    dirty_msg: 'في تغييرات لسه ما اتحفظتش. اضغط "حفظ" قبل ما تقفل الصفحة.', btn_test_mail: 'ابعتلي إيميل تجربة', toast_test_ok: 'اتبعت إيميل تجربة على {email}', test_fail: 'ماقدرناش نبعت الإيميل: {err}', test_need_email: 'اكتب إيميلك واحفظه الأول',
    att_sub: 'دوّر على موظف بالاسم أو الكود وشوف حضوره ومرتبه.', f_search_emp: 'دوّر بالاسم أو الكود', ph_search_emp: 'اكتب اسم الموظف أو كوده…', f_month: 'الشهر', btn_upload_punch: 'ارفع ملف البصمة', btn_export_payroll: 'صدّر المرتبات',
    att_pick: 'اختار موظف من البحث عشان يظهر حضوره ومرتبه.', att_none: 'مفيش موظف بالاسم أو الكود ده',
    th_date: 'التاريخ', th_day: 'اليوم', th_shift: 'الشيفت', th_in: 'أول بصمة', th_out: 'آخر بصمة', th_punches: 'كل البصمات', th_late: 'التأخير', th_ded_days: 'الخصم (أيام)', th_ded_amt: 'الخصم (ج.م)',
    d_present: 'حاضر', d_absent: 'غياب', d_leave: 'إجازة معتمدة', d_mission: 'مأمورية', d_off: 'راحة أسبوعية', d_nodata: 'مفيش بصمة', d_pending: 'لسه جاي',
    sum_salary: 'المرتب', sum_rate: 'قيمة اليوم', sum_present: 'أيام الحضور', sum_absent: 'أيام الغياب', sum_leave: 'أيام إجازة اتخصمت', sum_late: 'عدد مرات التأخير', sum_late_dur: 'إجمالي التأخير', sum_ded: 'إجمالي الخصومات', sum_net: 'صافي المرتب', cur: 'ج.م',
    no_data_note: 'مفيش بصمات مسجّلة للموظف ده في الفترة دي. الغياب والتأخير بيتحسبوا بعد رفع ملف البصمة بس. أما الإجازات المعتمدة فبتتخصم لو القواعد بتقول كده.',
    rules_title: 'قواعد التأخير والخصم', rules_hint: 'حدد بعد كام دقيقة تأخير يتخصم ربع يوم أو نص يوم أو يوم كامل. التأخير الأقل من أول مستوى مفيهوش خصم.',
    tier_after: 'بعد', tier_min: 'دقيقة تأخير', tier_deduct: 'يتخصم',
    tier_after_l: 'التأخير بعد (دقيقة)', tier_deduct_l: 'الخصم', pen_after_l: 'عدد النسيان في الشهر', f_hol_year: 'السنة', ded_025: 'ربع يوم', ded_05: 'نص يوم', ded_075: 'تلات أرباع يوم', ded_1: 'يوم', ded_15: 'يوم ونص', ded_2: 'يومين',
    btn_add_tier: 'ضيف مستوى', f_day_basis: 'قيمة اليوم = المرتب ÷', basis_30: '30 يوم', basis_working: 'أيام العمل الفعلية في الشهر', f_deduct_leave: 'اخصم أيام الإجازة المعتمدة من المرتب',
    btn_save_rules: 'احفظ القواعد', toast_rules: 'القواعد اتحفظت',
    shifts_title: 'الشيفتات (مواعيد العمل)', shifts_hint: 'أول شيفت في القايمة هو الافتراضي لأي موظف ملوش شيفت. التأخير بيتحسب من بداية الشيفت.', f_shift_name: 'اسم الشيفت', f_shift_start: 'بداية الشغل', f_shift_end: 'نهاية الشغل',
    btn_add_shift: 'ضيف شيفت', edit_shift_title: 'بيانات الشيفت', confirm_del_shift: 'هتمسح شيفت {name}. الموظفين عليه هيرجعوا للشيفت الافتراضي. متأكد؟', toast_shift_saved: 'الشيفت اتحفظ', toast_shift_deleted: 'الشيفت اتمسح',
    up_title: 'ارفع ملف البصمة', up_hint: 'ارفع ملف Excel أو CSV طالع من جهاز البصمة، واتأكد من الأعمدة والمعاينة قبل الرفع. لو رفعت نفس اليوم مرة تانية، البيانات بتتدمج من غير تكرار.',
    f_file: 'ملف البصمة', f_col_code: 'عمود الكود', f_col_name: 'عمود الاسم (اختياري)', f_col_dept: 'عمود القسم (اختياري)', f_col_date: 'عمود التاريخ', f_col_time: 'عمود الوقت', f_col_time2: 'عمود وقت تاني (اختياري)',
    f_combined: 'التاريخ والوقت في نفس العمود', up_none: '— مفيش —', up_preview: 'معاينة أول الصفوف', up_rows_found: 'اتقرا {n} صف سليم ({d} يوم)، وتجاهلنا {b} صف مش مفهوم.', btn_upload: 'ارفع البيانات', up_progress: 'بيرفع… {p}%',
    up_done: 'اترفع {added} يوم جديد وتحدّث {updated} يوم', up_unknown: 'أكواد مش مسجّلة في الموقع ({n}): {list}', err_up_cols: 'اختار عمود الكود والتاريخ والوقت', err_up_file: 'مش قادر أقرا الملف ده', up_sheet: 'الشيت',
    pay_title: 'صدّر المرتبات', pay_from: 'من شهر', pay_to: 'إلى شهر', pay_sheet: 'المرتبات', pay_details: 'التفاصيل', pay_empty: 'مفيش بيانات في الاختيار ده',
    col_code: 'الكود', col_name: 'الاسم', col_dept: 'القسم', col_title: 'الوظيفة', col_salary: 'المرتب', col_rate: 'سعر اليوم', col_present: 'أيام الحضور', col_absent: 'أيام الغياب', col_leave: 'أيام الإجازة المخصومة',
    col_late_n: 'مرات التأخير', col_late_amt: 'جزاء التأخير (ج.م)', col_adj: 'تسوية (ج.م)', col_late_days: 'خصم التأخير (أيام)', col_ded_days: 'إجمالي الخصم (أيام)', col_ded_amt: 'إجمالي الخصم (ج.م)', col_net: 'صافي المرتب', col_status: 'الحالة', col_first: 'أول بصمة', col_last: 'آخر بصمة',
    col_punches: 'كل البصمات', col_late_min: 'تأخير (دقيقة)', col_late_dur: 'تأخير (مدة)', totals: 'الإجمالي',

    f_col_name_req: 'عمود الاسم', f_name_ar: 'الاسم بالعربي', f_name_en: 'الاسم بالإنجليزي', name_auto_hint: 'الاسم العربي والإنجليزي بيتترجموا تلقائي من الاسم اللي بتكتبه. لو غيّرت الاسم بيترجم من جديد، وتقدر تعدّل الصيغة بنفسك.', f_frozen: 'الحساب مجمّد (مش هيقدر يدخل)', new_value_hint: 'لو كتبت اسم جديد هيتضاف تلقائي',
    btn_import_emps: 'استورد موظفين', imp_title: 'استورد موظفين من ملف', imp_hint: 'ارفع ملف Excel أو CSV فيه بيانات الموظفين (أو ملف البصمة). تقدر تنزّل الفورم الجاهز، تملاه، وترجّع ترفعه. أي قسم أو وظيفة جديدة بتتضاف تلقائي.',
    btn_dl_template: 'نزّل الفورم (Excel)', f_imp_mode: 'لو الكود موجود قبل كده', imp_skip: 'اتجاهل الصف', imp_update: 'حدّث بياناته',
    f_col_title: 'عمود الوظيفة (اختياري)', f_col_email: 'عمود الإيميل (اختياري)', f_col_salary: 'عمود المرتب (اختياري)', f_col_balance: 'عمود رصيد الإجازات (اختياري)', f_col_shift: 'عمود الشيفت (اختياري)', f_col_manager: 'عمود المدير (اختياري)', f_col_role: 'عمود نوع الحساب (اختياري)',
    imp_rows_found: 'اتقرا {n} موظف سليم من {t} صف', btn_import: 'استورد', imp_progress: 'بيستورد… {p}%', err_imp_cols: 'اختار عمود الاسم على الأقل',
    imp_result: 'اتضاف {c} موظف، واتحدّث {u}، واتجاهل {s}.', imp_new_depts: 'أقسام جديدة اتضافت: {list}', imp_new_titles: 'أدوار وظيفية جديدة اتضافت: {list}', imp_warn_email: 'اتجاهل {n} إيميل مكرر أو مكتوب غلط.', imp_warn_code: 'اتجاهل {n} كود مش صالح.',
    imp_creds_hint: 'الباسوردات المؤقتة بتظهر هنا مرة واحدة بس. نزّل الملف وسلّم كل موظف بياناته.', btn_dl_creds: 'نزّل بيانات الدخول (Excel)',
    imp_col_email: 'الإيميل', imp_col_balance: 'رصيد الإجازات', imp_col_shift: 'الشيفت', imp_col_manager: 'المدير (الكود أو الاسم)', imp_col_role: 'نوع الحساب (موظف / مدير / موارد بشرية)', imp_sheet: 'الموظفين',
    up_register: 'سجّل الموظفين الجدد تلقائي من الملف (الكود والاسم والقسم والوظيفة)', up_registered: 'اتسجّل {n} موظف جديد من الملف.',

    nav_mypay: 'حضوري ومرتبي', nav_team: 'بيانات فريقي', t_Advance: 'سلفة',
    mypay_sub: 'حضورك وانصرافك ومرتبك وخصوماتك في مكان واحد. للعرض فقط.', team_sub: 'دوّر على أي موظف في فريقك وشوف حضوره وخصوماته. بيظهرلك بيانات فريقك أنت بس.', readonly_note: 'للعرض بس: مفيش تعديل ولا تحميل.',
    team_pick: 'اختار موظف من فريقك عشان تشوف بياناته.', team_empty: 'لسه مفيش موظفين معيّنين عليك.',
    f_notes: 'ملاحظات (اختياري)', f_area: 'المنطقة أو اسم المشروع', ph_area: 'مثلاً: العاصمة الإدارية - برج B', f_transport: 'هل فيه مصاريف انتقالات؟', f_transport_amt: 'مبلغ الانتقالات (ج.م)', f_adv_amount: 'مبلغ السلفة (ج.م)',
    loc_hint: 'لما تضغط الزر هيتسجّل موقعك الحالي على الخريطة، ويظهر للمدير والموارد البشرية.', loc_getting: 'بنجيب موقعك…',
    adv_hint: 'أقصى مبلغ للسلفة: {max} ج.م، وبيتخصم على {n} قسط شهري. عدد طلبات السلفة المتاحة لك الشهر ده: {left}.', adv_hint_nolimit: 'بيتخصم على {n} قسط شهري. عدد طلبات السلفة المتاحة لك الشهر ده: {left}.', adv_no_salary: 'لسه مفيش مرتب متسجل ليك. كلّم الموارد البشرية عشان تقدر تطلب سلفة.',
    btn_submit_Leave: 'ابعت طلب إجازة', btn_submit_Permission: 'ابعت طلب إذن', btn_submit_Mission: 'طلب مأمورية وتسجيل موقعي', btn_submit_Advance: 'ابعت طلب سلفة',
    err_PAST_MONTH: 'تقدر تختار تاريخ قديم بس لو هو جوه الشهر الحالي', err_BAD_AMOUNT: 'اكتب مبلغ صحيح أكبر من صفر', err_NO_LOCATION: 'لازم نسجّل موقعك وقت المأمورية. شغّل خدمة الموقع في المتصفح وجرّب تاني',
    err_SETUP_FINANCE: 'مفيش مدير على قسم المالية (القسم اللي عليه صلاحية «المالية» في قلم القسم)، فطلب الفلوس مينفعش يبدأ. قول للـ HR يحدد مدير القسم ده من قلم القسم ← إعدادات القسم.',
    err_SETUP_ACCOUNTING: 'مفيش مدير على قسم الحسابات، فطلب الفلوس مينفعش يبدأ. قول للـ HR يحدد مدير القسم من قلم القسم ← إعدادات القسم.',
    err_ADV_MAX: 'المبلغ أكبر من الحد الأقصى المسموح للسلفة', err_ADV_LIMIT: 'وصلت للحد الأقصى لعدد طلبات السلفة في الشهر ده', err_ADV_NO_SALARY: 'لسه مفيش مرتب متسجل ليك',
    err_geo_denied: 'لازم تسمح للموقع بالوصول لمكانك عشان نسجّل المأمورية. افتح إعدادات المتصفح، واسمح بالموقع، وجرّب تاني.', err_geo_unavailable: 'مش قادرين نحدد موقعك. اتأكد إن خدمة الموقع (GPS) شغّالة وجرّب تاني.',
    det_advance: 'سلفة بمبلغ {amount} ج.م، بتتخصم على {n} قسط',
    det_advance_inst: 'سلفة على أقساط: {amount} ج.م على {nw} ({monthly} ج.م كل شهر)',
    adv_kind: 'نوع السلفة', adv_one: 'سلفة', adv_inst: 'سلفة على أقساط', adv_months: 'على كام شهر',
    adv_monthly: 'هتدفع {monthly} ج.م كل شهر، لمدة {nw}', adv_monthly_off: 'السلفة بتتخصم مرة واحدة من مرتب الشهر الجاي',
    adv_monthly_after: 'أول قسط بيتخصم من مرتب شهر {month}', adv_cap: 'أقصى مبلغ مسموح {max} ج.م، ولك {left} طلب سلفة في الشهر.',
    adv_two: 'السلفة بتتقبل لما مديرك والـ account manager يوافقوا الاتنين.',
    adv_wait_mgr: 'مستني موافقة مديرك', adv_wait_acc: 'مستني موافقة الـ account manager', adv_wait_hr: 'مستني موافقة الموارد البشرية',
    st_adv_payout: 'اتوافق عليها — مستنية الصرف من المحاسب', st_adv_paid: 'اتصرفت',
    loading_data: 'بيتم تحميل البيانات…', no_access_title: 'مش عندك صلاحية الصفحة دي', no_access_body: 'الصفحة دي متاحة للموارد البشرية، أو لأي قسم الـ HR إداله الصلاحية دي. لو محتاجها في شغلك، كلّم الموارد البشرية.', btn_back_home: 'رجوع للرئيسية', db_count_all: '{n} موظف، منهم {done} بياناتهم كاملة.', db_stale: 'مش قادرين نحدّث الأرقام دلوقتي ({err})، واللي ظاهر هو آخر تحميل. جرّب تحديث الصفحة.', ml_retry: 'أعد إرسال الفاشلة', ml_retry_done: 'اتبعت {n} من {all} إيميل كانوا فاشلين.', adv_stage_mine: 'دورك في الموافقة', adv_stage_other: 'مستني موافقة حد تاني', adv_mgr_ok: 'المدير وافق',
    payout_title: 'طلبات صرف مستنية', payout_empty: 'مفيش طلبات صرف مستنية', btn_payout_done: 'اتصرفت',
    pay_emp: 'الموظف', pay_amount: 'المبلغ', pay_inst: 'الأقساط',
    payout_confirm: 'تأكد إن سلفة {name} ({amount} ج.م) اتصرفت؟', toast_payout: 'اتسجل إن السلفة اتصرفت',
    notif_payout: 'سلفة {who} مستنية الصرف',
    f_adv_maxmonths: 'أقصى عدد شهور لسلفة الأقساط', adv_flow_hint: 'السلفة بتمشي بالترتيب: المالية الأول، بعدها مديرك المباشر، وبعدهم المحاسبة، وبتتصرف بعد آخر موافقة.', geo_skipped: 'اتسجلت من غير موقع، لأن المتصفح مش سامح بالوصول لمكانك.', exp_amt: 'مصاريف انتقالات: {amount} ج.م', note_label: 'ملاحظات: {note}', view_location: 'شوف الموقع على الخريطة',
    sum_transport: 'بدل الانتقالات (بيتضاف)', sum_adv: 'قسط السلفة المخصوم', sum_adv_left: 'المتبقي من السلف', msn_title: 'المأموريات', col_notes: 'ملاحظات', col_area: 'المنطقة / المشروع', col_amount: 'المبلغ', col_link: 'رابط الموقع',
    col_adv: 'قسط السلفة (خصم)', col_adv_left: 'المتبقي من السلفة', col_transport: 'بدل الانتقالات (إضافة)',
    slip_title: 'قصاصات المرتبات', btn_print_slips: 'قصاصات للطباعة', btn_print: 'اطبع',
    slip_pay: 'مرتبات', slip_dept: 'قسم', slip_leave: 'أيام الإجازة', slip_adv: 'قسط السلفة', slip_adv_left: 'متبقي السلفة', slip_transport: 'بدل الانتقالات',
    slip_sign: 'توقيع الاستلام:', slip_cur: 'ج.م', slip_count: 'قصاصة', slip_pages: 'صفحة',
    slip_hint: 'مقاس A4 — ١٠ قصاصات في الصفحة، ٢ مم بين كل قصاصة',
    slip_print_tip: 'في نافذة الطباعة: ورق A4 ومقياس ١٠٠٪، وشيل علامة «الرؤوس والتذييلات».',
    lock_short_close: 'قفل', lock_short_open: 'فتح',
    saved_block: 'اتحفظ: {b}',
    rules_group_pay: 'شهر المرتبات وسعر اليوم', rules_save_note: 'الحفظ بيسري على كل البلوكات اللي فوق في مرة واحدة.',
    abs_hint: 'الغياب من غير إذن بيتخصم من المرتب، والإجازة بتتخصم من الرصيد.',
    clear_btn: 'شيل التأخير', clear_undo: 'رجّع التأخير', clear_badge: 'شال التأخير', clear_tag: 'HR شال التأخير',
    clear_by: 'اتشال بواسطة {who} في {at}', clear_none: 'اليوم ده مفيش فيه تأخير ولا بصمة ناقصة',
    clear_confirm: 'تشيل تأخير يوم {d}؟ الدقايق هتبقى صفر، واليوم مش هيتحسب متأخر، ولو فيه بصمة ناقصة مش هتتحسب غلطة.',
    clear_undo_confirm: 'ترجّع تأخير يوم {d} زي ما القواعد كانت بتقول؟', clear_done: 'اتشال تأخير اليوم', clear_undone: 'رجّع تأخير اليوم',
    fx_btn: 'إضافة مؤثرات', fx_title: 'إضافة مؤثرات', fx_emp: 'الموظف', fx_type: 'النوع',
    fx_type_Leave: 'إجازة', fx_type_Permission: 'إذن', fx_type_Mission: 'مأمورية',
    fx_from: 'من تاريخ', fx_to: 'إلى تاريخ', fx_time_from: 'من الساعة', fx_time_to: 'إلى الساعة',
    fx_note: 'ملاحظة / السبب', fx_note_ph: 'مثال: نسي يقدّم الطلب', fx_mission_ph: 'المكان أو المشروع (بيظهر في خانة المأموريات)',
    fx_hint: 'المؤثر بيتحسب زي الطلب المعتمد بالظبط: في الحضور والمرتب والتصدير والقصاصات، وبيتعلم عليه «HR» في جدول الأيام عشان محدش يلخبطه بطلب الموظف.',
    fx_save: 'حفظ المؤثر', fx_saved: 'المؤثر اتسجل', fx_saved_edit: 'المؤثر اتعدل', fx_editing: 'بتعدّل مؤثر موجود', fx_cancel_edit: 'إلغاء التعديل',
    fx_list: 'مؤثرات الشهر ده', fx_list_hint: 'اللي منها متشال مش بيتحسب', fx_none: 'مفيش مؤثرات من HR على الشهر ده.',
    fx_edit: 'تعديل', fx_void: 'شيل', fx_restore: 'رجّع', fx_voided: 'متشال', fx_badge: 'HR',
    fx_void_confirm: 'تشيل المؤثر ده؟ الأرقام هترجع زي ما كانت قبل ما يتضاف، والسطر بيفضل في السجل.',
    fx_restore_confirm: 'ترجّع المؤثر ده وتحسبه تاني؟', fx_voided_toast: 'المؤثر اتشال', fx_restored: 'المؤثر رجع',
    adv_rules_title: 'قواعد السلف والمأموريات', adv_rules_hint: 'أقصى مبلغ للسلفة هو الأقل بين نسبة من المرتب ومبلغ ثابت تحدده. والقسط بيتخصم من المرتب تلقائي كل شهر.', f_adv_pct: 'أقصى نسبة من المرتب (%) — اكتب 0 لو مفيش حد', f_adv_max: 'أقصى مبلغ ثابت (ج.م) — اكتب 0 لو مفيش حد',
    f_adv_per_month: 'أقصى عدد طلبات سلفة في الشهر', f_adv_inst: 'عدد الأقساط الشهرية', f_req_location: 'اطلب تسجيل موقع الموظف وقت المأمورية',

    col_emps: 'عدد الموظفين', col_period: 'الفترة', nav_finance: 'المالية', d_holiday: 'إجازة رسمية', u_min: 'دقيقة',
    cycle_title: 'بداية ونهاية شهر المرتبات', f_cycle_start: 'شهر المرتبات عندنا بيبدأ يوم', cycle_hint: 'مثال: لو اخترت 26، يبقى شهر أكتوبر من 26 سبتمبر لحد 25 أكتوبر. اسم الشهر هو الشهر اللي بينتهي فيه. ده بيتطبق على الحضور والمرتبات ورصيد الأذونات الشهري.', period_range: 'من {from} إلى {to}',
    abs_title: 'قواعد الغياب والإجازات', f_absent_days: 'الغياب بدون إذن ولا إجازة: عدد الأيام اللي تتخصم', f_beyond_days: 'إجازة معتمدة بعد انتهاء الرصيد: عدد الأيام اللي تتخصم عن كل يوم', f_allow_beyond: 'اسمح بطلب إجازة حتى لو الرصيد خلص (وبتتخصم)', f_deduct_leave_all: 'اخصم الإجازة المعتمدة حتى لو لسه في رصيد',
    ot_title: 'قواعد الوقت الإضافي (أوفر تايم)', ot_hint: 'الوقت الإضافي بيتحسب بسعر الدقيقة من المرتب العادي: المرتب ÷ أيام الشهر ÷ دقايق الشيفت. مش بيظهر للموظف، وبيظهر للمدير عن فريقه وللموارد البشرية والمالية.',
    f_ot_min: 'أقل مدة تتحسب وقت إضافي (بالدقايق)', f_ot_mult_normal: 'مضاعف السعر في أيام العمل', f_ot_mult_off: 'مضاعف السعر في يوم الراحة الأسبوعية', f_ot_mult_hol: 'مضاعف السعر في الإجازات الرسمية', f_ot_include: 'ضيف الوقت الإضافي على المرتب', f_ot_offset: 'اخصم التأخير من الوقت الإضافي',
    ot_law_note: 'ملحوظة: قانون العمل المصري بيحدد عادةً زيادة على أجر الساعات الإضافية، وبتختلف حسب الوقت (نهار أو ليل) ويوم الراحة والإجازات الرسمية. المضاعف هنا مبدئيًا 1، يعني نفس سعر الدقيقة العادي زي ما طلبت. غيّره حسب سياسة الشركة والقانون الساري. دي مش استشارة قانونية.',
    hol_title: 'الإجازات الرسمية', hol_hint: 'اليوم بيتكتب عليه "إجازة رسمية"، ومش بيتحسب غياب ولا بيتخصم من رصيد الإجازات، والشغل فيه بيتحسب وقت إضافي.', btn_gen_holidays: 'ضيف إجازات مصر الرسمية لسنة {y}',
    hol_approx: 'تواريخ الأعياد الهجرية تقريبية حسب التقويم. راجعها مع القرار الرسمي وعدّلها لو اختلفت.', f_hol_date: 'التاريخ', f_hol_name: 'اسم الإجازة', btn_add_holiday: 'ضيف إجازة', toast_hol_added: 'اتضافت {n} إجازة', toast_hol_deleted: 'الإجازة اتمسحت', hol_empty: 'مفيش إجازات متسجلة للسنة دي', hol_est: 'تقريبي',
    sum_ot: 'الوقت الإضافي (أوفر تايم)', sum_ot_amt: 'قيمة الوقت الإضافي', sum_holidays: 'الإجازات الرسمية', col_ot_min: 'وقت إضافي (دقيقة)', col_ot_dur: 'وقت إضافي (مدة)', col_ot_amt: 'قيمة الوقت الإضافي', col_absent_amt: 'خصم الغياب', col_late_amt: 'خصم التأخير', col_leave_amt: 'خصم الإجازات', th_ot: 'وقت إضافي',
    bulk_selected: 'اتحدد {n} من {total}', u_more: 'باقي {n} موظف، بينزلوا لوحدهم وإنت بتنزل', btn_bulk_freeze: 'جمّد المحددين', btn_bulk_unfreeze: 'فك تجميد المحددين', btn_bulk_delete: 'امسح المحددين', btn_clear_sel: 'الغي التحديد', sel_all: 'حدد المعروض',
    confirm_bulk_delete: 'هتمسح {n} موظف نهائيًا ومش هتقدر ترجّعهم. متأكد؟', confirm_bulk_freeze: 'هتجمّد {n} حساب. متأكد؟', confirm_bulk_unfreeze: 'هترجّع {n} حساب للعمل. متأكد؟', toast_bulk: 'اتنفذ على {n} موظف',
    f_code_edit: 'كود الموظف', code_hint: 'لو غيّرت الكود، طلبات الموظف ورصيد أذوناته بيتنقلوا معاه. أما بصمات الجهاز فبتتربط بالكود الجديد من ساعتها بس.', code_auto_hint: 'لو سبت الكود فاضي هيتحدد تلقائي بالترتيب: 0001، 0002، 0003... وبيتخطى أي كود مستخدم.',
    dept_settings_title: 'إعدادات القسم', f_dept_features: 'الصلاحيات', toast_dept_saved: 'إعدادات القسم اتحفظت', ph_name_en: 'إنجليزي',
    f_dept_main: 'مدير القسم', dept_no_main: 'من غير مدير', dept_main_chip: 'مدير: {name}',
    f_dept_subs: 'مديرين فرعيين', f_dept_leads: 'تيم ليدر',
    dept_roles_hint: 'مدير القسم هو المسؤول الأول عنه. المديرين الفرعيين والتيم ليدر بيتحددوا من «نوع الحساب» في بيانات كل واحد، مش من هنا.',
    f_team_lead: 'تيم ليدر', team_lead_none: 'من غير تيم ليدر', team_lead_hint: 'التيم ليدر بيوافق على طلباته الأول. القايمة دي فيها حسابات نوعها «تيم ليدر» بس.',
    req_wait_stage: 'مستنية موافقة المرحلة {n} من {of}', trail_approved: 'اتوافق {at} {by}', trail_paid: 'اتصرف {at} {by}', trail_cancelled: 'اتلغى الطلب {at}',
    title_settings_title: 'إعدادات الوظيفة',
    toast_title_saved: 'إعدادات الوظيفة اتحفظت',
   
    dept_fin: 'المالية', dept_fin_hint: 'أي قسم عليه علامة "المالية" بتظهر لأعضائه صفحة المالية في القايمة.', f_dept_finance: 'ده قسم المالية (أعضاؤه يشوفوا صفحة المالية)', toast_dept_feat: 'إعدادات القسم اتحفظت', btn_dept_fin: 'فعّل صفحة المالية للقسم ده', btn_dept_db: 'فعّل صفحة الداتا بيس للقسم ده', dept_db: 'داتا بيس',
    fin_sub: 'مرتبات الشهر وخصوماتها والسلف والوقت الإضافي في مكان واحد.', fin_total_salaries: 'إجمالي المرتبات الأساسية', fin_penalties: 'إجمالي الخصومات', fin_absent: 'خصم الغياب', fin_late: 'خصم التأخير', fin_leave: 'خصم الإجازات',
    fin_adv: 'أقساط السلف المخصومة', fin_adv_out: 'إجمالي السلف المتبقية', fin_transport: 'بدل الانتقالات', fin_ot: 'الوقت الإضافي', fin_net: 'صافي المرتبات المستحقة', fin_emps: 'عدد الموظفين', fin_by_dept: 'حسب القسم',
    fin_top: 'أكبر الخصومات', fin_adv_table: 'السلف المتبقية', fin_ot_table: 'الوقت الإضافي', fin_all: 'كشف المرتبات', fin_no_dept: 'بدون قسم', fin_dept_total: 'إجمالي القسم:', btn_export_fin: 'صدّر ملخص المالية (Excel)', fin_readonly: 'التصدير متاح للموارد البشرية ولأي قسم عنده صلاحية المالية.', fin_export_by: 'اتصدّر بواسطة', fin_export_at: 'وقت التصدير', nav_audit: 'سجل التعديلات', audit_sub: 'كل تعديل مهم على الموظفين والمرتبات والصلاحيات: مين عمله وامتى.', audit_filter: 'تصفية', audit_action: 'نوع العملية', audit_search: 'بحث', audit_title: 'آخر التعديلات', audit_when: 'التاريخ', audit_who: 'اللي عمله', audit_target: 'على مين', audit_detail: 'التفاصيل', audit_count: '{n} حركة', audit_all: 'كل العمليات', audit_none: 'مفيش تعديلات مسجلة لحد الآن', audit_rows: '{n} صف', f_audit_access: 'يشوف سجل التعديلات', audit_access_hint: 'لما تفعّلها، الموظف ده يقدر يفتح صفحة سجل التعديلات ويشوف كل الحركات.',
    btn_letter: 'معاينة الخطاب', btn_open_letter: 'افتح الخطاب', letter_ready: 'الخطاب جاهز',
    btn_print: 'طباعة', btn_pdf: 'تنزيل PDF', btn_back: 'رجوع', pdf_hint: 'اختار "حفظ كـ PDF" من نافذة الطباعة',
    stamp_hint: 'نزّل الخطاب أو اطبعه، وروح للـ HR عشان يختموا الخطاب.',
    reject_need_reason: 'سبب الرفض إلزامي هنا: اكتب السبب عشان الموظف يشوفه في طلبه.',
    approve_hr_title: 'الموافقة على خطاب HR', approve_hr_hint: '{name} — {subject}. اختار اللي الخطاب يقوله وزود ملاحظاتك.',
    letter_states: 'الخطاب يوضّح', letter_salary: 'الراتب', letter_service: 'مدة الخدمة', letter_purpose: 'الغرض من الخطاب', letter_nid: 'الرقم القومي',
    letter_hr_note: 'ملاحظات HR (بتتطبع في الخطاب)', letter_hr_note_ph: 'اختياري — أي كلام تحبه يظهر في الخطاب',
    btn_approve_issue: 'موافق واعتمد الخطاب',
    letter_issued: 'الخطاب الصادر', reject_reason: 'سبب الرفض',
    letter_ready_body: 'الطلب اتبعت للمدير والموارد البشرية زي العادة. والخطاب جاهز — اطبعه أو نزّله PDF وسلّمه للـ HR.',
    nav_archive: 'الأرشيف', f_archive_access: 'صلاحية الأرشيف', archive_access_hint: 'يقدر يأرشف موظف ويرجّعه من صفحة «الأرشيف».',
    btn_archive: 'أرشف', btn_restore: 'رجّعه', toast_archived: 'اتأرشف', toast_restored: 'رجع تاني',
    confirm_archive: 'هنأرشف {name} ({code})؟ حسابه هيتقفل ومش هيقدر يدخل، وهيختفي من الموظفين والحضور والمرتبات والطلبات والداتا بيس. بياناته وملفاته وفولدر درايف بتاعه هيفضلوا زي ما هم، وتقدر ترجّعه من «الأرشيف» في أي وقت.',
    archive_sub: 'الموظفين اللي مشيوا. حسابهم مقفول وبياناتهم وملفاتهم محفوظة زي ما هي، وتقدر ترجّع أي حد في أي وقت.',
    archive_hint: 'اللي بيتأرشف: حسابه بيتقفل، وبيختفي من الموظفين والحضور والمرتبات والطلبات والداتا بيس. اللي بيفضل: سجله وملفاته وفولدر درايف بتاعه — حرف ما بيتمسحش.',
    archive_empty: 'مفيش موظفين في الأرشيف', archive_no_match: 'مفيش حد مطابق للبحث',
    archive_col_at: 'اتأرشف في', archive_col_by: 'بواسطة', archive_col_note: 'ملاحظة', archive_no_account: 'من غير حساب', archive_open: 'افتح السجل',
    archive_search_ph: 'دوّر بالاسم أو الكود', archive_stat_all: 'في الأرشيف', archive_stat_files: 'ملفاتهم',
    archive_stat_restore: 'أي حد فيهم يرجع', archive_stat_restore_v: 'بضغطة',
    archive_record_hint: 'سجل {code} جوه الأرشيف — تقراه وتعدّله من هنا من غير ما ترجّعه.',
    archive_docs_line: 'الملفات المرفوعة: {n}',
    archive_restore_confirm: 'نرجّع {name} ({code})؟ حسابه هيتفتح وكل بياناته وحضوره ومرتبه وطلباته هترجع زي ما كانت.',
    eq_sec: 'عهدة تم تسليمها', eq_sim: 'شريحة', eq_laptop: 'لابتوب', eq_pc: 'جهاز كمبيوتر',
    eq_note_ph: 'ملاحظات', eq_more: 'ملاحظات إضافية', eq_hint: 'اللي متسلّم للموظف وملاحظاته — بيتحفظ مع سجله وبيفضل معاه في الأرشيف.',
    fin_opts: 'خيارات الحساب', fin_none: 'مفيش بيانات للفترة دي', fin_cost: 'إجمالي تكلفة المرتبات',
    fin_no_salaries: 'المرتبات مش مسجلة', fin_no_sal_hint: 'مفيش مرتبات متسجلة للفترة دي. سجّل مرتب كل موظف من بيانات الموظفين، والحساب هيظهر هنا لوحده.',
    db_del_btn: 'احذف السجل', db_del_done: 'اتمسح السجل',
    db_del_confirm: 'هنمسح سجل بيانات {name} ({code}) وكل الملفات اللي عليه من درايف، ومش هينفع نرجّعه. الحساب نفسه مش هيتأثر. تكمّل؟',
    db_imp_dup_pre: 'في أكواد مكررة جوه الملف: {list}. آخر سطر هو اللي هيتسجل واللي قبله هيضيع - صحّح الملف الأول.',
    db_imp_exist_pre: 'أكواد عندها سجل بالفعل وهيتحدث: {list}',

    nav_brand: 'هوية الشركة', brand_sub: 'غيّر اسم الشركة واللوجو والألوان، والموقع كله بيتغيّر. الصفحة دي لحساب المالك بس.', brand_company: 'بيانات الشركة',
    f_company_name: 'اسم الشركة', f_company_name_ar: 'اسم الشركة بالعربي (اختياري)', f_tagline: 'الجملة اللي تحت الاسم (اختياري)', f_logo_url: 'رابط اللوجو للإيميلات (اختياري)',
    logo_url_hint: 'الإيميل بيحتاج رابط مباشر يبدأ بـ https:// للوجو (بعد ما ترفعه على الموقع أو أي استضافة). من غيره بيظهر اسم الشركة بدل اللوجو.',
    brand_logo: 'اللوجو', btn_upload_logo: 'ارفع لوجو', btn_remove_logo: 'مسح اللوجو',
    logo_hint: 'الأفضل PNG بخلفية شفافة. في خانتين: واحدة للي بيتحط على خلفية فاتحة وواحدة للغامقة، وكل مكان بياخد اللوجو اللي بتاعه. لو حطيت واحد بس، هو اللي بيظهر في الاتنين.',
    logo_on_light: 'لوجو على خلفية فاتحة',
    logo_on_light_hint: 'بيظهر في الإيميل، وخلفيته بيضا. حطّ اللوجو اللي كتابته غامقة.',
    logo_on_dark: 'لوجو على خلفية غامقة',
    logo_on_dark_hint: 'بيظهر في البوابة وصفحة الدخول والتطبيق، وخلفيتهم غامقة. حطّ اللوجو اللي كتابته فاتحة.',
    logo_one: 'لوجو واحد للاتنين',
    logo_one_hint: 'لو اللوجو شغّال على الفاتح والغامق، حطه هنا وسيب اللي فوق فاضيين. أي خانة فاضية بتاخد اللوجو ده.',
    logo_fails_white: 'اللوجو ده فاتح، فهيختفي في الإيميل لأن خلفيته بيضا. الإيميل هيكتب اسم الشركة مكانه، واللوجو هيظهر في البوابة بس.',
    logo_fails_dark: 'اللوجو ده غامق، فهيختفي في البوابة وصفحة الدخول لأن خلفيتهم غامقة. هما هيكتبوا اسم الشركة مكانه، واللوجو هيظهر في الإيميل بس.',
    logo_too_big: 'اللوجو كبير أوي. جرّب صورة أصغر.', logo_bad_type: 'الملف لازم يكون صورة PNG أو JPG أو WEBP أو SVG',
    brand_colors: 'الألوان', brand_presets: 'ألوان جاهزة', f_primary: 'اللون الأساسي (بدل الذهبي)', f_base: 'لون الخلفية الغامق', f_hero: 'ألوان الجريدينت في الهيدر (اختياري)',
    f_hero_from: 'بداية الجريدينت', f_hero_mid: 'منتصف الجريدينت', f_hero_to: 'نهاية الجريدينت', auto_color: 'تلقائي', brand_preview: 'معاينة',
    btn_save_brand: 'احفظ هوية الشركة', btn_reset_brand: 'رجّع الشكل الافتراضي', confirm_reset_brand: 'هترجّع اسم الشركة واللوجو والألوان للشكل الافتراضي. متأكد؟',
    toast_brand_saved: 'اتحفظت هوية الشركة وهتظهر لكل المستخدمين', brand_owner_only: 'الصفحة دي لحساب المالك بس',
    err_BAD_COLOR: 'اللون لازم يكون بصيغة #RRGGBB', err_BAD_LOGO: 'اللوجو غير صالح أو حجمه كبير', err_BAD_URL: 'الرابط لازم يبدأ بـ https://',
    set_sub: 'غيّر الباسورد وظبّط تنبيهات الإيميل.', pw_title: 'تغيير الباسورد',
    f_cur_pw: 'الباسورد الحالي', f_new_pw: 'الباسورد الجديد', f_conf_pw: 'أكّد الباسورد الجديد', btn_change_pw: 'غيّر الباسورد',
    pw_mismatch: 'الباسوردين مش زي بعض', toast_pw: 'الباسورد اتغيّر',
    btn_dept_fp: 'صلاحية ربط البصمة', dept_fp: 'ربط البصمة',
    fp_title: 'ربط البصمة', fp_desc: 'كود الربط بيوصّل برنامج البصمة بالموقع ده. انسخه أو نزّل الملف وافتحه في البرنامج.',
    fp_code: 'كود الربط', fp_copy: 'انسخ الكود', fp_file: 'نزّل ملف الربط', fp_new: 'كود جديد',
    fp_copied: 'اتنسخ', fp_new_ok: 'الكود القديم اتلغى، انسخ الجديد وحطه في البرنامج', fp_meta: 'الموقع: {site}',
    mail_title: 'تنبيهات الإيميل', mail_desc_emp: 'هيوصلك إيميل لما طلبك يتوافق عليه أو يترفض.', mail_desc_mgr: 'وكمان هيوصلك إيميل لما حد من فريقك يقدّم طلب جديد.',
    mail_toggle: 'فعّل تنبيهات الإيميل', f_notify_email: 'إيميل التنبيهات', btn_save_mail: 'احفظ إعدادات الإيميل', toast_mail: 'إعدادات الإيميل اتحفظت'
  },
  en: {
    app_name: 'HR Portal', app_sub: 'Employee Self-Service',
    nav_employee: 'My account', nav_manager: 'Team requests',    nav_requests: 'My requests', requests_sub: 'Pick the request you need from the buttons and follow its status here.', req_count: '{n} requests',
    t_Resignation: 'Resignation', t_HrLetter: 'HR letter', t_Document: 'Original document',
    det_resignation: 'Last working day {date}', det_hrletter: 'Letter: {kind}', det_document: 'Original document: {doc}',
    f_last_day: 'Last working day', f_reason: 'Reason', f_letter_kind: 'Letter type', f_doc_name: 'Document you need', f_purpose: 'What it is for',
    lk_salary: 'Salary certificate', lk_work: 'Employment certificate', lk_exp: 'Experience letter', lk_bank: 'Bank letter', lk_other: 'Something else', lk_other_ph: 'Type the letter',
    resign_hint: 'This goes to your manager and HR. You propose the last working day and HR confirms it with you.',
    hrletter_hint: 'The letter is prepared after approval; you collect it from HR.',
    document_hint: 'Name the document and the office you need it for; HR prepares the original and tells you when to collect it.', nav_hr: 'HR admin', nav_settings: 'Settings',
    let_title: 'Letter languages', let_desc: 'Each letter prints in its own language. Change any of them here without code; letters already issued stay as they are.',
    let_res: 'Resignation letter', let_acc: 'Resignation acceptance letter', let_hr: 'To whom it may concern letter',
    let_save: 'Save letter languages', toast_let_lang: 'Letter languages saved', opt_ar: 'Arabic', opt_en: 'English',
    logout: 'Sign out', theme_toggle: 'Toggle dark / light mode', lang_label: 'عربي',
    notifications: 'Notifications', no_notifs: "You're all caught up",
    notif_new: '{who} submitted a new {type} request', notif_approved: 'Your {type} request was approved', notif_rejected: 'Your {type} request was declined',
    greet_m: 'Good morning, {name}', greet_a: 'Good afternoon, {name}', greet_e: 'Good evening, {name}',
    role_Employee: 'Employee', role_Manager: 'Line manager', role_HR: 'HR', role_TeamLead: 'Team leader', role_SubManager: 'Sub-manager',
    att_locked: 'locked', att_locked_row: 'This month is closed; its days cannot be edited', sum_adj: 'Adjustments',
    lock_title: 'Close the month', lock_hint: 'Once a month has been paid and closed, nothing can change its days. Anything that still has to change goes in as a named adjustment with a reason, on the open month.',
    lock_closed: 'Month {m} is closed', lock_open: 'Month {m} is open for editing', lock_by: 'closed by {who} - {at}',
    lock_close_btn: 'Close the month', lock_reopen_btn: 'Reopen the month', lock_confirm_close: 'Close month {m}? No day of it can be edited afterwards; corrections go in as adjustments on the open month.', lock_confirm_open: 'Reopen month {m}? Editing its days works again, and it is all recorded in the log.',
    lock_done_closed: 'Month closed', lock_done_open: 'Month reopened',
    adj_title: 'Pay adjustments', adj_hint: 'An adjustment carries its own name and reason and shows in the pay straight away, without touching a closed month.', adj_add: 'Add adjustment',
    adj_type: 'Adjustment type', adj_bonus: 'Bonus', adj_penalty: 'Penalty', adj_advance: 'Advance', adj_correction: 'Correction', adj_amount: 'Amount (EGP)', adj_reason: 'Reason',
    adj_empty: 'No adjustments for this month.', adj_need: 'Enter an amount above zero.', adj_need_reason: 'Enter the reason.', adj_saved: 'Adjustment saved', adj_deleted: 'Adjustment removed', adj_delete_confirm: 'Remove this adjustment?',
    att_edit: 'Edit', att_manual: 'manual', att_edit_title: 'Correct a day', att_edit_hint: 'A manual correction wins over the device record for that day and shows in the pay immediately.',
    att_in: 'Time in', att_out: 'Time out', att_status: 'Status', att_late: 'Late (minutes)', att_note: 'Reason (optional)',
    att_perm_badge: '{n} min from permission', att_perm_badge_tip: 'These minutes came off this month\'s permission hours, so they are not counted as lateness',
    att_auto_out: 'forgot checkout', att_auto_out_tip: 'No checkout punch for this day, so the system closed it. That checkout never counts as overtime',
    autoclose_title: 'Closing a day with no checkout', autoclose_hint: 'If he checked in and forgot to check out, the day closes on its own and the checkout is recorded at the time below. That checkout never counts as overtime.',
    f_ao_time: 'Close time', f_ao_on: 'On',
    pen_title: 'Forgotten-punch penalty', pen_hint: 'A day that closed itself costs this. The levels count the forgets in the month: the first one, and from how many it goes up.',
    f_pen_on: 'On (deducted from the salary)', pen_after: 'From', pen_times: 'forgets in the month', att_pen_badge: '{n} day penalty', sum_forgot: 'Forgotten punch',
    att_need_time: 'Enter a time in or out, or pick "absent".', att_saved: 'Day updated', att_deleted: 'Manual correction removed',
    att_delete: 'Delete correction', att_delete_confirm: 'Delete the manual correction and go back to the device record?', th_edit: 'Edit',
    loading: 'Loading…', btn_close: 'Close', btn_no: 'No, go back', btn_yes: 'Yes, continue', btn_save: 'Save', btn_copy: 'Copy', copied: 'Copied',

    login_h: 'Welcome to the {company} Portal', login_p: 'Sign in with your email or employee ID to pick up where you left off.', login_card: 'Sign in',
    f_login: 'Email or employee ID', f_password: 'Password', btn_login: 'Sign in',

    err_BAD_LOGIN: "Those details don't match. Check and try again.", err_FROZEN: 'This account is frozen. Please contact HR.',
    err_AUTH: 'Your session expired. Please sign in again.', err_FORBIDDEN: "You don't have permission for this action.",
    err_NO_LEAVE_BALANCE: 'Not enough leave balance for these dates.', err_NO_PERM_HOURS: 'Not enough permission hours left this month.',
    err_BAD_RANGE: 'Check the dates or times: start must come before end.', err_MISSING: 'Please fill in the required fields.', err_MONTH_LOCKED: 'This month is closed; its days cannot change. Add an adjustment on the open month instead.', err_BAD_PERIOD: 'Invalid month',
    err_LOCKED: "This request is locked and can't be changed.", err_NOT_FOUND: 'Item not found.',
    err_EMAIL_EXISTS: 'This email is already registered.', err_WRONG_PASSWORD: 'Current password is incorrect.',
    err_WEAK_PASSWORD: 'Password must be at least 8 characters.', err_BAD_EMAIL: "That email doesn't look right.",
    err_SELF: "You can't do that to your own account.", err_NETWORK: 'Connection problem. Try again.', err_DEPT_EXISTS: 'This department already exists.', err_NO_API: 'The site is not connected to the backend yet. Set API_URL in js/config.js.', err_UNKNOWN: 'Something went wrong. Try again.',

    t_Leave: 'Leave', t_Permission: 'Permission', t_Mission: 'Mission',
    st_Pending: 'Pending', st_Approved: 'Approved', st_Rejected: 'Rejected', st_Cancelled: 'Cancelled', st_Active: 'Active', st_Frozen: 'Frozen',
    th_no: 'Request #', th_type: 'Type', th_details: 'Details', th_status: 'Status', th_action: 'Action', th_emp: 'Employee',
    th_name: 'Name', th_dept: 'Department', th_manager: 'Manager', th_balance: 'Leave balance',
    det_leave: '{from} to {to} ({n} working days)', det_perm: '{date}, {from} to {to} ({n} h)', det_mission: 'Mission to {dest} on {date}',
    exp_yes: 'Needs advance / transport allowance', exp_no: 'No advance needed', mgr_note: "Manager's note: {note}",
    u_days: 'days', u_hours: 'h', u_d: 'd', u_h: 'h', u_m: 'm',

    emp_sub: "Your balance, and where you submit and follow your requests.",
    btn_new_req: 'New request', btn_my_reqs: 'My requests',
    c_leave: 'Annual leave', c_total: 'Total', c_used: 'Used', c_left: 'Remaining', c_pending_n: '{n} of them pending',
    c_perm: 'Monthly permission hours', perm_note: '4 hours a month. Resets on the 1st and does not carry over.',
    acc_title: 'You have {n} pending request(s)', acc_none: 'No pending requests right now',
    acc_p: "We'll let you know as soon as your manager responds.", acc_p0: 'You can submit a new request any time from the buttons above.',
    form_title: 'New request', f_type: 'Request type',
    f_from_date: 'From', f_to_date: 'To', f_perm_date: "Today's date", f_from_time: 'From time', f_to_time: 'To time',
    f_mission_date: 'Mission date', f_dest: 'Mission destination', ph_dest: 'e.g. New Cairo', f_exp: 'Does this mission need an advance or transport allowance?',
    btn_submit: 'Send request', calc_days: 'Duration: {n} working day(s)', calc_hours: 'Duration: {n} hour(s)',
    toast_sent: 'Request sent to your manager', tbl_title: 'My requests', btn_cancel_req: 'Cancel request',
    locked: "Read-only / can't be edited", confirm_cancel: 'Cancel this request?', toast_cancelled: 'Request cancelled',
    empty_reqs: 'No requests yet. Your first one will show up here.',
    chart_title: 'Leave by month', chart_sub: 'Approved leave days this year',

    mgr_sub: "Review your team's requests and decide quickly.", m_pending: 'Awaiting your decision', m_team: 'Team size', m_approved: 'Approved this month',
    mgr_card: 'Team requests', tab_pending: 'Awaiting decision', tab_all: 'All requests',
    btn_approve: 'Approve', btn_reject: 'Reject', reject_title: 'Reject request', reject_ph: 'Reason for rejection (optional)',
    reject_hint: 'You can leave this empty if you prefer not to give a reason.', btn_confirm_reject: 'Confirm rejection',
    toast_approved: 'Request approved', toast_rejected: 'Request rejected', empty_team: "Nothing waiting. You're all caught up.",
    mgr_hero_n: '{n} request(s) waiting for your decision', mgr_hero_0: 'Nothing waiting right now',

    hr_sub: 'Manage people, balances and reports in one place.', btn_export: 'Export Excel', btn_add_emp: 'Add employee',
    h_total: 'Total employees', h_active: 'Active accounts', h_frozen: 'Frozen accounts', h_pending: 'Pending requests',
    add_title: 'Add a new employee', f_name: 'Employee name', f_email: 'Email (optional)', f_balance: 'Annual leave balance (days)', f_manager: 'Line manager',
    f_dept: 'Department', f_role: 'Account permission', f_temp_pass: 'Temporary password', ph_temp: "Leave empty and we'll generate one", none_opt: 'No manager', btn_save_emp: 'Save employee',
    emp_created_title: 'Employee added', emp_created_body: "Share these sign-in details with the employee. The password won't be shown again.", cred_id: 'Employee ID', cred_pass: 'Temporary password',
    users_title: 'Employees', btn_freeze: 'Freeze account', btn_unfreeze: 'Unfreeze', btn_delete: 'Delete employee', btn_edit_bal: 'Edit balance', btn_reset_pw: 'Reset password',
    confirm_delete: 'Delete {name} permanently?', confirm_freeze: 'Freeze the account of {name}?', confirm_unfreeze: 'Reactivate the account of {name}?',
    edit_bal_title: 'Edit balance for {name}', f_new_balance: 'New annual balance (days)', toast_saved: 'Saved', toast_deleted: 'Employee deleted', toast_frozen: 'Account frozen', toast_unfrozen: 'Account reactivated',
    reset_done_title: 'New password', all_reqs_title: 'All requests', export_done: 'File downloaded',
    sheet_users: 'Employees', sheet_reqs: 'Requests', sheet_perms: 'Permissions', sheet_att: 'Attendance', col_date: 'Date', col_hours: 'Hours', col_days: 'Days',
    empty_users: 'No employees yet. Start by adding the first one.', left_of: '{r} of {t}',
    no_dept: 'No department', btn_edit_emp: 'Edit details', edit_emp_title: 'Edit {name}', f_manager2: 'Second approver (optional)',
    f_approval_depts: 'Departments this manager runs (approves requests for)', approval_hint: "A manager sees the employees assigned to him plus the employees of the departments you tick here, and nothing else. He appears in the manager list when you pick his own department or any department given to him.",
    f_email_optin: 'Turn on email alerts for them', appr_label: 'Approves: {list}',
    f_team: 'His team (direct manager)', f_team_dept: 'Department', team_all_depts: 'All departments', team_hint: 'Tick the people who report to him: they get him as their direct manager right away. Untick anyone you want to take off his team.', team_empty: 'No employees in this department', toast_team: 'Team updated: {add} added, {del} removed',
    f_name_en: 'Name in English (optional, printed on English letters)',
    letter_hr_note_lang: 'This sentence prints in the letter, in its language ({lang}). Edit it or leave it as it is.',
    dept_title: 'Departments', dept_clean_btn: 'Clean old departments', dept_clean_ask: 'Settings belonging to a department that no longer exists (managers and rest days) will be cleared. Rows are archived, never deleted, and existing departments are untouched. Continue?', dept_clean_done: 'Cleaned: {roles} role rows archived and {rest} rest-day settings dropped.', dept_clean_none: 'No old departments, everything is clean.', dept_hint: 'Working days are set in the department dialog; a department with no setting uses the general one.', ph_dept_new: 'New department name', btn_add_dept: 'Add department', btn_add_job: 'Add job title',
    dept_add_title: 'Add department', dept_work_days: 'Working days', dept_days_rest: 'Weekly rest: {days}', dept_days_unset: 'No setting yet: the department follows the general one (rest: {days})', dept_rest_chip: 'Rest: {days}', dept_rest_none: 'none', dept_rest_hint_card: 'Working days are set with the department in the add or edit dialog and the rest days are whatever is left. A department with no setting keeps the general one.',
    rename_dept_title: 'Rename department', f_dept_name: 'Department name', confirm_del_dept: 'Delete the {name} department? Its employees will have no department. Continue?',
    toast_dept_added: 'Department added', toast_dept_renamed: 'Department renamed', toast_dept_deleted: 'Department deleted', toast_emp_saved: 'Employee saved',
    flt_search: 'Search by name or ID', flt_all_depts: 'All departments', flt_all_roles: 'All roles', flt_all_emps: 'All employees', flt_all_status: 'All statuses', flt_none: 'No results for this filter',
    export_title: 'Export Excel report', f_ex_emp: 'Employee', f_ex_dept: 'Department', f_ex_period: 'Period', ex_all: 'All data', ex_range: 'Date range', f_from: 'From', f_to: 'To',
    ex_split: 'Split data by month (one sheet per month)', btn_download: 'Download file', ex_empty: 'No data for this selection',


    nav_attendance: 'Attendance & payroll', nav_rules: 'Work rules', rules_sub: 'Every attendance and payroll rule in one place. A change here applies everywhere.', f_jobtitle: 'Job title', no_title: 'No job title', f_code: 'Employee code (optional)', ph_code: 'Leave empty to auto-generate', f_salary: 'Monthly salary (EGP)',
    archive_note: 'Reason for archiving (optional)', archive_note_ph: 'e.g. contract ended', btn_bulk_archive: 'Archive selected', bulk_archive_title: 'Archive {n} employees', bulk_archive_hint: 'They are archived together with the same note. Their accounts are closed and they disappear from every list; their records and files stay exactly as they are, and you can restore them at any time.', confirm_bulk_archive: 'Archive {n} employees? Their accounts close and they leave every list; their records stay in the archive.', toast_bulk_archive: 'Archived {n} ({skip} skipped)', btn_bulk_restore: 'Restore selected', confirm_bulk_restore: 'Restore {n} employees from the archive? Their accounts open again and they come back to the lists.', toast_bulk_restore: 'Restored {n} ({skip} skipped)',
    arch_exp_empty: 'There is nothing in the archive to export', arch_exp_done: 'Exported {n} archive records',
    f_grace_from: 'Late grace applies from', grace_from_hint: 'Dates before this one keep their old numbers; from this date the grace comes off the lateness.',
    f_shift_grace: 'Late grace (minutes)', shift_grace_hint: 'The first minutes of lateness do not count; only what comes after is lateness. Applies to the permission balance, the attendance page and the payroll.', shift_grace_chip: 'grace {n}m',
    f_shift: 'Shift (working hours)', no_shift: 'Default shift', mgr_dept_none: 'No manager is set for this department. Set it from the manager\'s edit screen.',
    err_BAD_CODE: 'Code must be English letters or digits only (up to 20)', err_CODE_EXISTS: 'This code already exists for another employee', err_TITLE_EXISTS: 'This job title already exists',
    err_BAD_TIME: 'Check the time you entered', err_LAST_SHIFT: 'At least one shift must remain',
    title_title: 'Job titles', title_hint: 'These are the titles offered when you add an employee.', ph_title_new: 'New job title', btn_add_title: 'Add', rename_title_title: 'Rename job title',
    confirm_del_title: 'Delete the {name} title? Employees with it will have no title. Continue?', toast_title_added: 'Job title added', toast_title_renamed: 'Job title renamed', toast_title_deleted: 'Job title deleted',
    mail_on: 'Email on', mail_off: 'Alerts off', mail_none: 'No email',
    maillog_title: 'Email log', maillog_hint: 'The latest emails the system tried to send. Failures show the reason.', th_time: 'Time', th_to: 'To', th_subject: 'Subject',
    ml_Pending: 'Queued', ml_Sent: 'Sent', ml_Failed: 'Failed', quota_left: 'Sending quota left today: {n}', no_mail_log: 'No emails sent yet',
    def_title: 'New employee defaults', def_desc: 'Applied to every new employee, whether you add them here or the fingerprint bridge registers them. Existing employees are not changed.', def_balance: 'Default annual leave (days)', def_shift: 'Default shift', def_perm: 'Monthly permission hours', def_perm_note: 'The permission hours every employee gets each month.', def_save: 'Save defaults', toast_def: 'Defaults saved',
    dirty_msg: 'You have changes that are not saved yet. Press "Save" before closing the page.', btn_test_mail: 'Send me a test email', toast_test_ok: 'Test email sent to {email}', test_fail: "Couldn't send the email: {err}", test_need_email: 'Enter your email and save it first',
    att_sub: 'Search an employee by name or code to see attendance and pay.', f_search_emp: 'Search by name or code', ph_search_emp: 'Type an employee name or code…', f_month: 'Month', btn_upload_punch: 'Upload fingerprint file', btn_export_payroll: 'Export payroll',
    att_pick: 'Pick an employee from the search to see attendance and pay.', att_none: 'No employee with this name or code',
    th_date: 'Date', th_day: 'Day', th_shift: 'Shift', th_in: 'First punch', th_out: 'Last punch', th_punches: 'All punches', th_late: 'Late', th_ded_days: 'Deduction (days)', th_ded_amt: 'Deduction (EGP)',
    d_present: 'Present', d_absent: 'Absent', d_leave: 'Approved leave', d_mission: 'Mission', d_off: 'Weekly off', d_nodata: 'No punch', d_pending: 'Upcoming',
    sum_salary: 'Salary', sum_rate: 'Day rate', sum_present: 'Days present', sum_absent: 'Days absent', sum_leave: 'Leave days deducted', sum_late: 'Late arrivals', sum_late_dur: 'Total lateness', sum_ded: 'Total deduction', sum_net: 'Net salary', cur: 'EGP',
    no_data_note: 'No fingerprints recorded for this employee this month. Absence and lateness are calculated only after a fingerprint file is uploaded, but approved leave is still deducted.',
    rules_title: 'Lateness & deduction rules', rules_hint: 'Set after how many minutes late a quarter day, half day or full day is deducted. Below the first level there is no deduction.',
    tier_after: 'After', tier_min: 'minutes late', tier_deduct: 'deduct',
    tier_after_l: 'Late after (minutes)', tier_deduct_l: 'Deduction', pen_after_l: 'Forgets in the month', f_hol_year: 'Year', ded_025: 'quarter day', ded_05: 'half day', ded_075: 'three quarters', ded_1: 'one day', ded_15: 'a day and a half', ded_2: 'two days',
    btn_add_tier: 'Add level', f_day_basis: 'Day rate = salary ÷', basis_30: '30 days', basis_working: 'actual working days in the month', f_deduct_leave: 'Deduct approved leave days from salary',
    btn_save_rules: 'Save rules', toast_rules: 'Rules saved',
    shifts_title: 'Shifts (working hours)', shifts_hint: 'The first shift is the default for employees without one. Lateness is counted from the shift start.', f_shift_name: 'Shift name', f_shift_start: 'Start', f_shift_end: 'End',
    btn_add_shift: 'Add shift', edit_shift_title: 'Shift details', confirm_del_shift: 'Delete the {name} shift? Its employees go back to the default shift. Continue?', toast_shift_saved: 'Shift saved', toast_shift_deleted: 'Shift deleted',
    up_title: 'Upload fingerprint file', up_hint: 'Upload the Excel or CSV from the fingerprint device, then check the columns and preview. Uploading the same day again merges without duplicates.',
    f_file: 'Fingerprint file', f_col_code: 'Code column', f_col_name: 'Name column (optional)', f_col_dept: 'Department column (optional)', f_col_date: 'Date column', f_col_time: 'Time column', f_col_time2: 'Second time column (optional)',
    f_combined: 'Date and time are in the same column', up_none: '— none —', up_preview: 'Preview of the first rows', up_rows_found: 'Read {n} valid rows ({d} days), ignored {b} unclear rows', btn_upload: 'Upload data', up_progress: 'Uploading… {p}%',
    up_done: 'Added {added} new days and updated {updated} days', up_unknown: 'Codes not registered on the site ({n}): {list}', err_up_cols: 'Choose the code, date and time columns', err_up_file: "Can't read this file", up_sheet: 'Sheet',
    pay_title: 'Export payroll', pay_from: 'From month', pay_to: 'To month', pay_sheet: 'Payroll', pay_details: 'Details', pay_empty: 'No data for this selection',
    col_code: 'Code', col_name: 'Name', col_dept: 'Department', col_title: 'Job title', col_salary: 'Salary', col_rate: 'Day rate', col_present: 'Days present', col_absent: 'Days absent', col_leave: 'Leave days deducted',
    col_late_n: 'Late arrivals', col_late_amt: 'Late penalty (EGP)', col_adj: 'Adjustment (EGP)', col_late_days: 'Late deduction (days)', col_ded_days: 'Total deduction (days)', col_ded_amt: 'Total deduction (EGP)', col_net: 'Net salary', col_status: 'Status', col_first: 'First punch', col_last: 'Last punch',
    col_punches: 'All punches', col_late_min: 'Late (min)', col_late_dur: 'Late (duration)', totals: 'Total',

    f_col_name_req: 'Name column', f_name_ar: 'Name in Arabic', f_name_en: 'Name in English', name_auto_hint: 'Translated automatically from the name. Renaming translates again, and you can type the spelling you prefer.', f_frozen: 'Account frozen (cannot sign in)', new_value_hint: 'A new name you type is added automatically',
    btn_import_emps: 'Import employees', imp_title: 'Import employees from a file', imp_hint: 'Upload an Excel or CSV with your employees (or the fingerprint file). Download the form, fill it in and upload it again. New departments and job titles are created automatically.',
    btn_dl_template: 'Download Excel form', f_imp_mode: 'If the code already exists', imp_skip: 'Skip it', imp_update: 'Update its data',
    f_col_title: 'Job title column (optional)', f_col_email: 'Email column (optional)', f_col_salary: 'Salary column (optional)', f_col_balance: 'Leave balance column (optional)', f_col_shift: 'Shift column (optional)', f_col_manager: 'Manager column (optional)', f_col_role: 'Account permission column (optional)',
    imp_rows_found: 'Read {n} valid employees from {t} rows', btn_import: 'Import', imp_progress: 'Importing… {p}%', err_imp_cols: 'Choose at least the name column',
    imp_result: 'Added {c} employees, updated {u}, skipped {s}.', imp_new_depts: 'New departments created: {list}', imp_new_titles: 'New job titles created: {list}', imp_warn_email: '{n} duplicate or invalid emails were ignored.', imp_warn_code: '{n} invalid codes were ignored.',
    imp_creds_hint: 'Temporary passwords are shown only once. Download the file and hand them to each employee.', btn_dl_creds: 'Download sign-in details (Excel)',
    imp_col_email: 'Email', imp_col_balance: 'Leave balance', imp_col_shift: 'Shift', imp_col_manager: 'Manager (code or name)', imp_col_role: 'Account permission (employee/manager/HR)', imp_sheet: 'Employees',
    up_register: 'Register new employees automatically from the file (code, name, department, job title)', up_registered: 'Registered {n} new employees from the file.',

    nav_mypay: 'My attendance & pay', nav_team: 'Team data', t_Advance: 'Advance',
    mypay_sub: 'Your punches, pay and deductions in one place. Read-only.', team_sub: 'Search anyone on your team and see attendance and deductions. Only your own team appears here.', readonly_note: 'Read-only: nothing can be edited or downloaded.',
    team_pick: 'Pick someone from your team to see their data.', team_empty: 'No employees are assigned to you yet.',
    f_notes: 'Notes (optional)', f_area: 'Area or project name', ph_area: 'e.g. New Capital - Tower B', f_transport: 'Any transport costs?', f_transport_amt: 'Transport amount (EGP)', f_adv_amount: 'Advance amount (EGP)',
    loc_hint: 'When you press the button we take your current location and pin it on the map.', loc_getting: 'Getting your location…',
    adv_hint: 'Your maximum advance: {max} EGP, deducted over {n} monthly installment(s). Requests left this month: {left}.', adv_hint_nolimit: 'Deducted over {n} monthly installment(s). Requests left this month: {left}.', adv_no_salary: 'No salary is recorded for you. Ask HR before requesting an advance.',
    btn_submit_Leave: 'Send leave request', btn_submit_Permission: 'Send permission request', btn_submit_Mission: 'Request mission and pin my location', btn_submit_Advance: 'Send advance request',
    err_PAST_MONTH: 'Past dates are only allowed inside the current month', err_BAD_AMOUNT: 'Enter a valid amount above zero', err_NO_LOCATION: 'We need your current location for a mission. Turn location on in the browser and try again',
    err_SETUP_FINANCE: 'The finance department (the one marked with the Finance permission) has no manager, so a money request cannot start. Ask HR to set that department\'s manager from the department pencil.',
    err_SETUP_ACCOUNTING: 'The accounting department has no manager, so a money request cannot start. Ask HR to set that department\'s manager from the department pencil.',
    err_ADV_MAX: 'The amount is above the allowed advance limit', err_ADV_LIMIT: 'You reached the maximum number of advance requests this month', err_ADV_NO_SALARY: 'No salary is recorded for you',
    err_geo_denied: 'Please allow location so the mission can be recorded. Open the browser settings, allow location for this site and try again.', err_geo_unavailable: "We couldn't get your location. Make sure GPS/location is on and try again.",
    det_advance: 'Advance of {amount} EGP over {n} installment(s)',
    det_advance_inst: 'Instalment advance: {amount} EGP over {nw} ({monthly} EGP a month)',
    adv_kind: 'Advance type', adv_one: 'Advance', adv_inst: 'Instalments', adv_months: 'Over how many months',
    adv_monthly: 'You pay {monthly} EGP a month for {nw}', adv_monthly_off: 'Deducted once, from next month\'s pay',
    adv_monthly_after: 'The first instalment comes off {month} pay', adv_cap: 'Up to {max} EGP, and {left} advance request(s) a month.',
    adv_two: 'An advance is accepted when your manager and the account manager both approve it.',
    adv_wait_mgr: 'Waiting for your manager', adv_wait_acc: 'Waiting for the account manager', adv_wait_hr: 'Waiting for HR',
    st_adv_payout: 'Approved - waiting for the accountant to pay it', st_adv_paid: 'Paid',
    loading_data: 'Loading…', no_access_title: 'You do not have access to this page', no_access_body: 'This page is for HR, or for a department HR gave this permission to. If you need it for your work, ask HR.', btn_back_home: 'Back to the home page', db_count_all: '{n} employees, {done} of them with complete records.', db_stale: 'Could not refresh the numbers ({err}); what you see is the last load. Reload the page.', ml_retry: 'Retry failed', ml_retry_done: 'Sent {n} of {all} failed e-mail(s).', adv_stage_mine: 'Your approval', adv_stage_other: 'Waiting for someone else', adv_mgr_ok: 'Manager approved',
    payout_title: 'Payouts waiting', payout_empty: 'No payouts waiting', btn_payout_done: 'Paid out',
    pay_emp: 'Employee', pay_amount: 'Amount', pay_inst: 'Instalments',
    payout_confirm: 'Mark {name}\'s advance ({amount} EGP) as paid out?', toast_payout: 'Recorded as paid out',
    notif_payout: '{who}\'s advance is waiting to be paid out',
    f_adv_maxmonths: 'Max months for an instalment advance', adv_flow_hint: 'An advance goes finance first, then your line manager, then accounting, and is paid out after the last approval.', geo_skipped: 'Sent without a location because the browser did not allow it.', exp_amt: 'Transport: {amount} EGP', note_label: 'Notes: {note}', view_location: 'View location on the map',
    sum_transport: 'Transport allowance (+)', sum_adv: 'Advance installment deducted', sum_adv_left: 'Advance remaining', msn_title: 'Missions', col_notes: 'Notes', col_area: 'Area / project', col_amount: 'Amount', col_link: 'Location link',
    col_adv: 'Advance installment (-)', col_adv_left: 'Advance remaining', col_transport: 'Transport allowance (+)',
    slip_title: 'Pay slips', btn_print_slips: 'Print slips', btn_print: 'Print',
    slip_pay: 'Payroll', slip_dept: 'Dept.', slip_leave: 'Leave days', slip_adv: 'Advance', slip_adv_left: 'Advance left', slip_transport: 'Transport',
    slip_sign: 'Received by:', slip_cur: 'EGP', slip_count: 'slips', slip_pages: 'pages',
    slip_hint: 'A4 — 10 slips per page, 2 mm apart',
    slip_print_tip: 'In the print dialog: A4 paper, 100% scale, and clear “Headers and footers”.',
    lock_short_close: 'Lock', lock_short_open: 'Unlock',
    saved_block: 'Saved: {b}',
    rules_group_pay: 'Payroll month and day rate', rules_save_note: 'Saving applies to every block above in one go.',
    abs_hint: 'Unexcused absence is deducted from the salary, and leave comes off the balance.',
    clear_btn: 'Clear lateness', clear_undo: 'Restore lateness', clear_badge: 'lateness cleared', clear_tag: 'HR cleared lateness',
    clear_by: 'cleared by {who} on {at}', clear_none: 'No lateness and no missing punch on this day',
    clear_confirm: 'Clear the lateness on {d}? The minutes go to zero, the day is no longer late, and a missing punch on it stops counting as a mistake.',
    clear_undo_confirm: 'Restore the lateness on {d} as the rules said?', clear_done: 'Lateness cleared for that day', clear_undone: 'Lateness restored',
    fx_btn: 'Add effect', fx_title: 'HR effects', fx_emp: 'Employee', fx_type: 'Type',
    fx_type_Leave: 'Leave', fx_type_Permission: 'Permission', fx_type_Mission: 'Mission',
    fx_from: 'From date', fx_to: 'To date', fx_time_from: 'From time', fx_time_to: 'To time',
    fx_note: 'Note / reason', fx_note_ph: 'e.g. he forgot to submit it', fx_mission_ph: 'Place or project (shows in the missions table)',
    fx_hint: 'The effect counts exactly like an approved request: attendance, pay, the Excel export and the printed slips. Its days carry an HR badge so nobody mistakes it for something the employee submitted.',
    fx_save: 'Save effect', fx_saved: 'Effect saved', fx_saved_edit: 'Effect updated', fx_editing: 'Editing an existing effect', fx_cancel_edit: 'Cancel edit',
    fx_list: 'This month’s effects', fx_list_hint: 'a voided one is not counted', fx_none: 'No HR effects on this month.',
    fx_edit: 'Edit', fx_void: 'Void', fx_restore: 'Restore', fx_voided: 'voided', fx_badge: 'HR',
    fx_void_confirm: 'Void this effect? The figures go back to what they were before it was added, and the row stays in the record.',
    fx_restore_confirm: 'Restore this effect and count it again?', fx_voided_toast: 'Effect voided', fx_restored: 'Effect restored',
    adv_rules_title: 'Advance & mission rules', adv_rules_hint: 'The advance cap is taken from the salary and from a fixed amount, whichever is lower. The installment is deducted from salary automatically.', f_adv_pct: 'Max share of salary (%) — 0 = none', f_adv_max: 'Max fixed amount (EGP) — 0 = none',
    f_adv_per_month: 'Max advance requests per month', f_adv_inst: 'Number of monthly installments', f_req_location: "Require the employee's location at the time of the mission (fixed pin)",

    col_emps: 'Employees', col_period: 'Period', nav_finance: 'Finance', d_holiday: 'Official holiday', u_min: 'min',
    cycle_title: 'Payroll month', f_cycle_start: 'Our month starts on day', cycle_hint: 'e.g. 26 means October runs from 26 September to 25 October. The month name is the month in which it ends. It applies to attendance, payroll and the monthly permission allowance.', period_range: 'From {from} to {to}',
    abs_title: 'Absence & leave rules', f_absent_days: 'Absence with no reason or permission: deduct (days)', f_beyond_days: 'Approved leave after the leave balance runs out: deduct (days)', f_allow_beyond: 'Allow leave requests after the balance is used (they are deducted)', f_deduct_leave_all: 'Deduct approved leave even inside the balance',
    ot_title: 'Overtime rules', ot_hint: 'Overtime is paid at the minute rate of the normal salary (salary ÷ days ÷ shift minutes). It is hidden from the employee and visible to the manager (own team) and HR.',
    f_ot_min: 'Minimum minutes that count as overtime', f_ot_mult_normal: 'Overtime multiplier on working days', f_ot_mult_off: 'Overtime multiplier on the weekly rest day', f_ot_mult_hol: 'Overtime multiplier on official holidays', f_ot_include: 'Add overtime to the salary', f_ot_offset: 'Deduct lateness from overtime',
    ot_law_note: 'Note: Egyptian labour law normally sets a premium on overtime pay (different for day, night, rest day and holidays). The default here is 1, the normal minute rate as you asked. Change it to match company policy and the law in force.',
    hol_title: 'Official holidays', hol_hint: 'The day is marked "Official holiday", is never an absence, does not use leave balance, and work on it counts as overtime.', btn_gen_holidays: 'Add Egypt official holidays for {y}',
    hol_approx: 'Hijri holiday dates are estimates from the calendar. Check them against the official announcement and edit if they differ.', f_hol_date: 'Date', f_hol_name: 'Holiday name', btn_add_holiday: 'Add holiday', toast_hol_added: '{n} holidays added', toast_hol_deleted: 'Holiday deleted', hol_empty: 'No holidays for this year', hol_est: 'estimated',
    sum_ot: 'Overtime', sum_ot_amt: 'Overtime value', sum_holidays: 'Official holidays', col_ot_min: 'Overtime (min)', col_ot_dur: 'Overtime (duration)', col_ot_amt: 'Overtime value', col_absent_amt: 'Absence deduction', col_late_amt: 'Lateness deduction', col_leave_amt: 'Leave deduction', th_ot: 'Overtime',
    bulk_selected: '{n} of {total} selected', u_more: '{n} more, loading as you scroll', btn_bulk_freeze: 'Freeze selected', btn_bulk_unfreeze: 'Unfreeze selected', btn_bulk_delete: 'Delete selected', btn_clear_sel: 'Clear selection', sel_all: 'Select the loaded rows',
    confirm_bulk_delete: 'Delete {n} employees permanently?', confirm_bulk_freeze: 'Freeze {n} accounts?', confirm_bulk_unfreeze: 'Reactivate {n} accounts?', toast_bulk: 'Done for {n} employees',
    f_code_edit: 'Employee code', code_hint: 'If you change the code, their requests and permission balance move with it. Device fingerprints link to the new code only.', code_auto_hint: 'Codes are generated automatically: 0001, 0002, 0003... skipping any code already used.',
    dept_settings_title: 'Department settings', f_dept_features: 'Permissions', toast_dept_saved: 'Department settings saved', ph_name_en: 'English',
    f_dept_main: 'Department manager', dept_no_main: 'No manager', dept_main_chip: 'Manager: {name}',
    f_dept_subs: 'Sub-managers', f_dept_leads: 'Team leaders',
    dept_roles_hint: 'The department manager answers for the department. Sub-managers and team leaders are set by the account type on each person\'s record, not here.',
    f_team_lead: 'Team leader', team_lead_none: 'No team leader', team_lead_hint: 'The team leader approves his requests first. Only accounts typed «Team leader» are offered here.',
    req_wait_stage: 'Waiting for approval, stage {n} of {of}', trail_approved: 'Approved {at} {by}', trail_paid: 'Disbursed {at} {by}', trail_cancelled: 'Request cancelled {at}',
    title_settings_title: 'Position settings',
    toast_title_saved: 'Position settings saved',
   
    dept_fin: 'Finance', dept_fin_hint: 'A department marked "Finance" gets the Finance page in its menu.', f_dept_finance: 'This is the finance department (its members get the Finance page)', toast_dept_feat: 'Department settings saved', btn_dept_fin: 'Finance page for this department', btn_dept_db: 'Employee database for this department', dept_db: 'Database',
    fin_sub: "This period's salaries, deductions, advances and overtime in one place.", fin_total_salaries: 'Total base salaries', fin_penalties: 'Total deductions & penalties', fin_absent: 'Absence deductions', fin_late: 'Lateness deductions', fin_leave: 'Leave deductions',
    fin_adv: 'Advance installments deducted', fin_adv_out: 'Total advances outstanding', fin_transport: 'Transport allowances', fin_ot: 'Overtime', fin_net: 'Net payroll due', fin_emps: 'Employees', fin_by_dept: 'By department',
    fin_top: 'Largest deductions', fin_adv_table: 'Outstanding advances', fin_ot_table: 'Overtime', fin_all: 'Payroll sheet', fin_no_dept: 'No department', fin_dept_total: 'Department total:', btn_export_fin: 'Export finance summary (Excel)', fin_readonly: 'Export is available to HR and to any department with the finance permission.', fin_export_by: 'Exported by', fin_export_at: 'Exported at', nav_audit: 'Audit log', audit_sub: 'Every important change to people, salaries and permissions: who did it and when.', audit_filter: 'Filter', audit_action: 'Action type', audit_search: 'Search', audit_title: 'Recent changes', audit_when: 'When', audit_who: 'By', audit_target: 'On', audit_detail: 'Details', audit_count: '{n} entries', audit_all: 'All actions', audit_none: 'Nothing recorded yet', audit_rows: '{n} rows', f_audit_access: 'Can see the audit log', audit_access_hint: 'When checked, this employee can open the audit log page and see every recorded change.',
    btn_letter: 'Preview letter', btn_open_letter: 'Open letter', letter_ready: 'Your letter is ready',
    btn_print: 'Print', btn_pdf: 'Save as PDF', btn_back: 'Back', pdf_hint: 'Choose "Save as PDF" in the print window',
    stamp_hint: 'Download or print the letter, then take it to HR to be stamped.',
    reject_need_reason: 'A written reason is required here: the employee reads it on his request.',
    approve_hr_title: 'Approve the HR letter', approve_hr_hint: '{name} — {subject}. Choose what the letter states and add your notes.',
    letter_states: 'The letter states', letter_salary: 'Salary', letter_service: 'Service period', letter_purpose: 'Purpose of the letter', letter_nid: 'National ID',
    letter_hr_note: 'HR notes (printed in the letter)', letter_hr_note_ph: 'Optional - anything you want printed in the letter',
    btn_approve_issue: 'Approve and issue the letter',
    letter_issued: 'Issued letter', reject_reason: 'Reason for rejection',
    letter_ready_body: 'The request went to your manager and HR as usual. The letter is ready - print it or save it as PDF and hand it to HR.',
    nav_archive: 'Archive', f_archive_access: 'Archive access', archive_access_hint: 'Can archive an employee and restore them from the Archive page.',
    btn_archive: 'Archive', btn_restore: 'Restore', toast_archived: 'Archived', toast_restored: 'Restored',
    confirm_archive: 'Archive {name} ({code})? The account is frozen, he cannot log in, and he disappears from the employee list, attendance, payroll, requests and the database. His record, files and Drive folder stay exactly as they are, and you can restore him from the Archive page at any time.',
    archive_sub: 'The people who left. Their account is frozen and their data and files are kept as they are - restore anybody, any time.',
    archive_hint: 'What archiving does: freezes the account and hides him from the employee list, attendance, payroll, requests and the database. What stays: his record, his files and his Drive folder - not one byte is deleted.',
    archive_empty: 'Nobody in the archive', archive_no_match: 'No match',
    archive_col_at: 'Archived at', archive_col_by: 'By', archive_col_note: 'Note', archive_no_account: 'no account', archive_open: 'Open record',
    archive_search_ph: 'Search by name or code', archive_stat_all: 'In the archive', archive_stat_files: 'Their files',
    archive_stat_restore: 'Any of them comes back', archive_stat_restore_v: 'one click',
    archive_record_hint: 'The record of {code}, inside the archive - read it and edit it here without restoring.',
    archive_docs_line: 'Attached files: {n}',
    archive_restore_confirm: 'Restore {name} ({code})? His account opens again and his data, attendance, pay and requests come back exactly as they were.',
    eq_sec: 'Equipment handed over', eq_sim: 'SIM card', eq_laptop: 'Laptop', eq_pc: 'Desktop computer',
    eq_note_ph: 'Notes', eq_more: 'Extra notes', eq_hint: 'What was handed to the employee and its notes - stored with his record and kept with him in the archive.',
    fin_opts: 'Calculation options', fin_none: 'No data for this period', fin_cost: 'Total payroll cost',
    fin_no_salaries: 'Salaries are not recorded', fin_no_sal_hint: 'No salaries are recorded for this period. Set each employee salary in the employee database and the totals appear here.',
    db_del_btn: 'Delete record', db_del_done: 'Record deleted',
    db_del_confirm: 'Delete the data record for {name} ({code}) and every file attached to it in Drive? This cannot be undone. The account itself is not affected.',
    db_imp_dup_pre: 'Duplicate codes inside the file: {list}. The last row is saved and the earlier one is lost - fix the file first.',
    db_imp_exist_pre: 'Codes that already have a record and will be updated: {list}',

    nav_brand: 'Company identity', brand_sub: 'Change the company name, logo and colours and the whole site follows. This page is for the owner account only.', brand_company: 'Company details',
    f_company_name: 'Company name', f_company_name_ar: 'Company name in Arabic (optional)', f_tagline: 'Tagline (optional)', f_logo_url: 'Logo link for emails (optional)',
    logo_url_hint: 'Emails need a direct https:// link to the logo (after you upload it to the site or any hosting). Without it the company name is shown instead.',
    brand_logo: 'Logo', btn_upload_logo: 'Upload logo', btn_remove_logo: 'Remove logo',
    logo_hint: 'A PNG with a transparent background is best. There are two slots, one for a light background and one for a dark one, and every surface takes the logo meant for it. Set only one and it is used everywhere.',
    logo_on_light: 'Logo on a light background',
    logo_on_light_hint: 'Shown in the e-mail, which is white. Use the artwork with dark lettering.',
    logo_on_dark: 'Logo on a dark background',
    logo_on_dark_hint: 'Shown in the portal, the sign-in screen and the app, which are dark. Use the artwork with light lettering.',
    logo_one: 'One logo for both',
    logo_one_hint: 'If your logo works on light and dark, put it here and leave the two above empty. Any empty slot uses this one.',
    logo_fails_white: 'This logo is light, so it would disappear in the e-mail, whose background is white. The e-mail writes the company name instead; the logo still shows in the portal.',
    logo_fails_dark: 'This logo is dark, so it would disappear in the portal and on the sign-in screen, whose background is dark. They write the company name instead; the logo still shows in the e-mail.',
    logo_too_big: 'The logo is too big. Try a smaller image.', logo_bad_type: 'The file must be a PNG, JPG, WEBP or SVG image',
    brand_colors: 'Colours', brand_presets: 'Ready-made colours', f_primary: 'Main colour (replaces the gold)', f_base: 'Dark background colour', f_hero: 'Header gradient colours (optional)',
    f_hero_from: 'Gradient start', f_hero_mid: 'Gradient middle', f_hero_to: 'Gradient end', auto_color: 'Auto', brand_preview: 'Preview',
    btn_save_brand: 'Save company identity', btn_reset_brand: 'Back to the default look', confirm_reset_brand: 'Reset the company name, logo and colours to the default look. Continue?',
    toast_brand_saved: 'Company identity saved. Everybody will see it', brand_owner_only: 'This page is for the owner account only',
    err_BAD_COLOR: 'The colour must look like #RRGGBB', err_BAD_LOGO: 'The logo is invalid or too big', err_BAD_URL: 'The link must start with https://',
    set_sub: 'Change your password and set up email alerts.', pw_title: 'Change password',
    f_cur_pw: 'Current password', f_new_pw: 'New password', f_conf_pw: 'Confirm new password', btn_change_pw: 'Change password',
    pw_mismatch: "The two passwords don't match", toast_pw: 'Password changed',
    btn_dept_fp: 'Fingerprint link permission', dept_fp: 'Fingerprint link',
    fp_title: 'Fingerprint link', fp_desc: 'This code connects the fingerprint app to this site. Copy it, or download the file and open it in the app.',
    fp_code: 'Pairing code', fp_copy: 'Copy code', fp_file: 'Download link file', fp_new: 'New code',
    fp_copied: 'Copied', fp_new_ok: 'The old code is now dead. Copy the new one into the app.', fp_meta: 'Site: {site}',
    mail_title: 'Email alerts', mail_desc_emp: "You'll get an email when your request is approved or rejected.", mail_desc_mgr: "You'll also get an email when someone on your team submits a request.",
    mail_toggle: 'Turn on email alerts', f_notify_email: 'Alert email', btn_save_mail: 'Save email settings', toast_mail: 'Email settings saved'
  }
}
/* English text for keys that had only an Arabic string */
Object.assign(I18N.en, {
  acc_p: "We'll tell you as soon as your manager replies.",
  approval_hint: "A manager sees only the employees assigned to them plus the departments you pick here, and no other department. They appear in the direct-manager list once you pick their department or any department assigned to them.",
  emp_created_body: "Hand these sign-in details to the employee. The password will not be shown again.",
  emp_sub: "Your balance, and where you submit and follow your requests.",
  empty_team: "No requests waiting. You are all caught up.",
  err_BAD_EMAIL: "That email address is not valid",
  err_BAD_LOGIN: "Those details are not right. Check them and try again",
  err_FORBIDDEN: "You are not allowed to do this",
  err_LOCKED: "This request is closed and cannot be changed",
  err_SELF: "You cannot do that to your own account",
  err_geo_unavailable: "We could not get your location. Make sure location services are on and try again.",
  err_up_file: "We could not read that file",
  f_perm_date: "Permission date",
  f_req_location: "Ask for the employee's location when the mission is recorded",
  fin_sub: "This month's payroll, deductions, advances and overtime in one place.",
  locked: "Read only, cannot be edited",
  mail_desc_emp: "You get an email when your request is approved or rejected.",
  mail_desc_mgr: "You also get an email when someone on your team submits a new request.",
  mgr_note: "Manager note: {note}",
  mgr_sub: "Review your team's requests and decide quickly.",
  no_notifs: "No new notifications",
  ph_temp: "Leave it empty and we will generate one",
  pw_mismatch: "The two passwords do not match",
  test_fail: "We could not send the email: {err}",
});

/* ---- employee database page (Dec 20, 2026) ---- */
Object.assign(I18N.ar, {
  nav_database: 'داتا بيس الموظفين', db_sub: 'بيانات كل الموظفين وملفاتهم في مكان واحد.',
  db_search_ph: 'دوّر بالاسم أو الكود أو الرقم القومي أو الموبايل', db_all_depts: 'كل الأقسام',
  db_tpl: 'تحميل القالب', db_import: 'رفع بيانات من إكسل',
  db_stat_all: 'الموظفين', db_stat_done: 'بياناتهم كاملة', db_stat_missing: 'ناقصة بيانات', db_stat_docs: 'ملفات مرفوعة',
  db_group: '{n} موظف', db_no_dept: 'من غير قسم', db_empty: 'مفيش نتايج مطابقة للبحث.',
  db_report: 'تقرير إكسل', rep_who: 'مين في التقرير؟', rep_all: 'كل الموظفين', rep_shown: 'المعروض دلوقتي (بعد البحث والفلتر)', rep_pick: 'أختار بنفسي',
  rep_search: 'دوّر بالاسم أو الكود', rep_cols: 'الخانات اللي تظهر في الملف', rep_cols_all: 'حدد الكل', rep_cols_none: 'شيل الكل',
  rep_count: '{n} موظف × {cols} خانة', rep_download: 'نزّل التقرير', rep_need_cols: 'اختار خانة واحدة على الأقل', rep_need_people: 'مفيش حد متحدد في التقرير',
  rep_sheet: 'الموظفين', rep_file: 'تقرير الموظفين', rep_yes: 'أيوه', db_col_name_en: 'الاسم بالإنجليزي', db_col_address2: 'عنوان تاني',
  db_col_sim_note: 'ملاحظة الشريحة', db_col_laptop_note: 'ملاحظة اللابتوب', db_col_pc_note: 'ملاحظة الجهاز', db_col_equip_notes: 'ملاحظات العهدة',
  db_open: 'افتح الملف', db_col_name: 'الموظف', db_col_dept: 'القسم', db_col_title: 'المسمى الوظيفي', db_col_mobile: 'الموبايل', db_col_nid: 'الرقم القومي', db_col_docs: 'الملفات', db_col_state: 'البيانات',
  db_state_ok: 'كاملة', db_state_part: 'ناقصة', db_state_none: 'من غير بيانات', db_orphan: 'مش في الحسابات',
  db_sec_basic: 'البيانات الأساسية', db_sec_contact: 'بيانات الاتصال', db_sec_personal: 'البيانات الشخصية', db_sec_qual: 'المؤهل والخدمة العسكرية',
  f_hire: 'تاريخ التعيين', f_mobile: 'رقم الموبايل', f_mobile2: 'رقم احتياطي', f_emergency: 'رقم الطوارئ', f_address: 'العنوان', f_address2: 'عنوان تاني / احتياطي',
  f_religion: 'الديانة', f_gender: 'الجنس', f_marital: 'الحالة الاجتماعية', f_nid: 'الرقم القومي', f_id_issue: 'تاريخ إصدار البطاقة',
  f_id_expiry: 'تاريخ انتهاء البطاقة', f_birth: 'تاريخ الميلاد', f_qual: 'المؤهل', f_military: 'الموقف من الخدمة العسكرية',
  g_male: 'ذكر', g_female: 'أنثى', r_muslim: 'الإسلام', r_christian: 'المسيحية', r_other: 'أخرى',
  m_single: 'أعزب', m_married: 'متزوج', m_divorced: 'مطلق', m_widowed: 'أرمل',
  mil_done: 'أدى الخدمة', mil_exempt: 'معفى', mil_postponed: 'مؤجل', mil_na: 'غير مطلوب',
  db_nid_hint: '١٤ رقم. لو كتبته، تاريخ الميلاد والجنس بيتسجلوا لوحدهم.',
  db_nid_bad: 'الرقم القومي لازم يكون ١٤ رقم.', db_id_expired: 'البطاقة منتهية', db_id_soon: 'بتنتهي قريب', db_days_left: 'فاضل {n} يوم',
  db_docs: 'الملفات والصور', db_docs_hint: 'العقود والأوراق المسكان بتتخزن في درايف، في فولدر باسم كود الموظف.',
  db_upload: 'ارفع ملفات', db_no_docs: 'مفيش ملفات مرفوعة للموظف ده.', db_doc_del_confirm: 'تشيل الملف ده من درايف؟',
  db_doc_deleted: 'الملف اتشال', db_uploading: 'بيرفع {n} من {t}…', db_uploaded: 'الملفات اترفعت',
  db_saved: 'البيانات اتحفظت', db_need_name: 'اكتب الاسم.',
  db_add: 'أضف موظف', db_link_ok: 'السجل ده مربوط بحساب {code} — نفس الكود هو الرابط.', db_link_none: 'السجل ده كوده مش موجود في الحسابات. بياناته وملفاته محفوظة، وبيتربط لوحده أول ما يبقى فيه حساب بنفس الكود.',
  db_link_btn: 'اربطه بموظف', db_link_title: 'اربط السجل بموظف', db_link_hint: 'السجل كوده {code} ومفيش حساب بيه. اختار الموظف اللي السجل ده بتاعه، وهينقل بكوده وملفاته على طول.',
  db_link_do: 'اربط', db_linked: 'السجل اتربط بالموظف', db_link_nofree: 'كل الموظفين عندهم سجلات بالفعل.', db_add_code_hint: 'سيبه فاضي وهنولّد كود جديد. لو كتبت كود موجود، هيفتح ملف الموظف ده بدل ما يعمل واحد جديد.',
  db_creds_title: 'الموظف اتعمل', db_creds_hint: 'الكود والباسورد بتوع الدخول. الباسورد بيبان هنا مرة واحدة — نزّله وسلّمه للموظف.',
  db_imp_title: 'رفع بيانات من إكسل', db_imp_hint: 'نزّل القالب واملا الأعمدة، أو ارفع أي ملف فيه عمود للكود. الكود هو المفتاح: لو موجود بيتحدث، ولو جديد بيتسجل. الخلية الفاضية مش بتمسح اللي متخزن.',
  db_imp_file: 'ملف الإكسل', db_imp_rows: 'الصفوف اللي هتتسجل: {n}', db_imp_done: 'اتسجل {s} موظف',
  db_imp_skip: 'اتخطى {n} صف', db_imp_nomatch: 'الصفوف دي مفيش موظف مطابق ليها: {list}',
  db_imp_split: 'منهم {c} جديد و {u} اتحدثوا', db_imp_noacct: 'الكودات دي اتسجلت ولسه ملهاش حساب في «الموظفين» (هتظهر «مش في الحسابات» لحد ما تضيفهم): {list}',
  db_imp_dup: 'الكودات دي كانت مكررة في الملف واتاخد آخر صف فيها: {list}',
  db_imp_generated: 'الصفوف دي مكنش ليها كود فاتعملها كود جديد: {list}', db_imp_noname: 'عمود الاسم مش متعرف عليه — اختار عمود الاسم من القايمة فوق قبل ما تسجل',
  db_imp_newdept: 'أقسام جديدة اتضافت: {list}', db_imp_newtitle: 'وظايف جديدة اتضافت: {list}',
  db_imp_accounts: 'اتعمل {n} حساب دخول للموظفين الجداد', db_imp_dl_creds: 'نزّل بيانات الدخول (كود وباسورد)',
  db_imp_acc_note: 'الحساب الجديد بيتعمل موظف عادي، من غير مدير وبمرتب ٠ ورصيد الإجازات الافتراضي — ظبطهم من صفحة الموظفين. الباسورد بيبان هنا مرة واحدة، نزّله وسلّمه للموظف.',
  db_imp_sheet: 'الورقة', db_imp_map: 'الأعمدة', db_imp_go: 'سجّل البيانات',
  db_col_code: 'كود الموظف', db_col_department: 'القسم', db_col_jobtitle: 'المسمى الوظيفي', db_col_email: 'الإيميل',
  db_col_mobile: 'الموبايل', db_col_mobile2: 'رقم احتياطي', db_col_emergency: 'رقم الطوارئ', db_col_address: 'العنوان',
  db_col_religion: 'الديانة', db_col_gender: 'الجنس', db_col_marital: 'الحالة الاجتماعية', db_col_nid: 'الرقم القومي',
  db_col_issue: 'تاريخ الإصدار', db_col_expiry: 'تاريخ الانتهاء', db_col_birth: 'تاريخ الميلاد', db_col_qual: 'المؤهل', db_col_military: 'الخدمة العسكرية', db_col_hire: 'تاريخ التعيين',
  err_BAD_NID: 'الرقم القومي لازم يكون ١٤ رقم', err_NO_CODE: 'الصف مالوش كود موظف', err_BAD_DATE: 'في تاريخ مش مظبوط. اكتبه كده: 2026-12-20', err_FILE_BIG: 'الملف كبير. أقصى حجم ١٠ ميجا للملف الواحد',
  err_BAD_FILE: 'نوع الملف ده مش مسموح. ارفع صورة أو PDF أو ملف وورد أو إكسل',
  err_DRIVE: 'مش قادر أوصل لدرايف. لازم تدّي صلاحية Drive للسكربت: افتح Apps Script ووافق على الصلاحيات، وبعدين جرّب تاني'
});
Object.assign(I18N.en, {
  nav_database: 'Employee database', db_sub: 'Every employee record and file in one place.',
  db_search_ph: 'Search by name, code, national ID or mobile', db_all_depts: 'All departments',
  db_tpl: 'Download the form', db_import: 'Import from Excel',
  db_stat_all: 'Employees', db_stat_done: 'Complete records', db_stat_missing: 'Missing data', db_stat_docs: 'Files uploaded',
  db_group: '{n} employees', db_no_dept: 'No department', db_empty: 'Nothing matches that search.',
  db_report: 'Excel report', rep_who: 'Who goes in the report?', rep_all: 'Every employee', rep_shown: 'What is shown now (after search and filters)', rep_pick: 'Pick them myself',
  rep_search: 'Search by name or code', rep_cols: 'Columns in the file', rep_cols_all: 'Select all', rep_cols_none: 'Clear all',
  rep_count: '{n} employees x {cols} columns', rep_download: 'Download the report', rep_need_cols: 'Tick at least one column', rep_need_people: 'Nobody is selected for the report',
  rep_sheet: 'Employees', rep_file: 'Employees report', rep_yes: 'Yes', db_col_name_en: 'Name in English', db_col_address2: 'Second address',
  db_col_sim_note: 'SIM note', db_col_laptop_note: 'Laptop note', db_col_pc_note: 'Device note', db_col_equip_notes: 'Equipment notes',
  db_open: 'Open record', db_col_name: 'Employee', db_col_dept: 'Department', db_col_title: 'Job title', db_col_mobile: 'Mobile', db_col_nid: 'National ID', db_col_docs: 'Files', db_col_state: 'Record',
  db_state_ok: 'Complete', db_state_part: 'Incomplete', db_state_none: 'No record', db_orphan: 'Not in the accounts',
  db_sec_basic: 'Basic details', db_sec_contact: 'Contact', db_sec_personal: 'Personal details', db_sec_qual: 'Qualification and military service',
  f_hire: 'Hire date', f_mobile: 'Mobile number', f_mobile2: 'Backup number', f_emergency: 'Emergency number', f_address: 'Address', f_address2: 'Second / backup address',
  f_religion: 'Religion', f_gender: 'Gender', f_marital: 'Marital status', f_nid: 'National ID', f_id_issue: 'ID issue date',
  f_id_expiry: 'ID expiry date', f_birth: 'Date of birth', f_qual: 'Qualification', f_military: 'Military service status',
  g_male: 'Male', g_female: 'Female', r_muslim: 'Islam', r_christian: 'Christianity', r_other: 'Other',
  m_single: 'Single', m_married: 'Married', m_divorced: 'Divorced', m_widowed: 'Widowed',
  mil_done: 'Served', mil_exempt: 'Exempt', mil_postponed: 'Postponed', mil_na: 'Not required',
  db_nid_hint: '14 digits. Once typed, the date of birth and gender fill themselves.',
  db_nid_bad: 'The national ID must be 14 digits.', db_id_expired: 'ID expired', db_id_soon: 'Expires soon', db_days_left: '{n} days left',
  db_docs: 'Files and photos', db_docs_hint: 'Scanned contracts and papers are stored in Drive, in a folder named after the employee code.',
  db_upload: 'Upload files', db_no_docs: 'No files uploaded for this employee yet.', db_doc_del_confirm: 'Remove this file from Drive?',
  db_doc_deleted: 'File removed', db_uploading: 'Uploading {n} of {t}…', db_uploaded: 'Files uploaded',
  db_saved: 'Record saved', db_need_name: 'Type a name.',
  db_add: 'Add an employee', db_link_ok: 'This record is tied to the account {code} - the code is the link.', db_link_none: 'No account has this code. The record and its papers are safe, and it links itself as soon as an account with this code exists.',
  db_link_btn: 'Link it to an employee', db_link_title: 'Link the record to an employee', db_link_hint: 'This record is coded {code} and no account has it. Pick the employee it belongs to; the record and its papers move to his code.',
  db_link_do: 'Link', db_linked: 'Record linked to the employee', db_link_nofree: 'Every employee already has a file.', db_add_code_hint: 'Leave it empty and a new code is generated. If you type a code that already exists, that employee file opens instead of creating a new one.',
  db_creds_title: 'Employee created', db_creds_hint: 'The sign-in code and password. The password shows here once: download it and hand it over.',
  db_imp_title: 'Import from Excel', db_imp_hint: 'Download the form and fill it in, or upload any file with an employee-code column. The code is the key: an existing code is updated, a new one is created. A blank cell never erases what is stored.',
  db_imp_file: 'Excel file', db_imp_rows: 'Rows to save: {n}', db_imp_done: '{s} records saved',
  db_imp_skip: '{n} rows skipped', db_imp_nomatch: 'These rows match no employee: {list}',
  db_imp_split: '{c} new and {u} updated', db_imp_noacct: 'These codes were saved and have no account in «Employees» yet (they show as "not in accounts" until you add them): {list}',
  db_imp_dup: 'These codes appeared twice in the file; the last row won: {list}',
  db_imp_generated: 'These rows had no code, so a new code was made for them: {list}', db_imp_noname: 'The name column was not recognised - pick it from the list above before saving',
  db_imp_newdept: 'New departments added: {list}', db_imp_newtitle: 'New job titles added: {list}',
  db_imp_accounts: '{n} sign-in accounts created for the new employees', db_imp_dl_creds: 'Download the sign-in details (code and password)',
  db_imp_acc_note: 'A new account is a plain employee, with no manager, a salary of 0 and the default leave balance - set those on the Employees page. The password is shown here once: download it and hand it over.',
  db_imp_sheet: 'Sheet', db_imp_map: 'Columns', db_imp_go: 'Save the records',
  db_col_code: 'Employee code', db_col_department: 'Department', db_col_jobtitle: 'Job title', db_col_email: 'Email',
  db_col_mobile: 'Mobile', db_col_mobile2: 'Backup number', db_col_emergency: 'Emergency number', db_col_address: 'Address',
  db_col_religion: 'Religion', db_col_gender: 'Gender', db_col_marital: 'Marital status', db_col_nid: 'National ID',
  db_col_issue: 'Issue date', db_col_expiry: 'Expiry date', db_col_birth: 'Date of birth', db_col_qual: 'Qualification', db_col_military: 'Military service', db_col_hire: 'Hire date',
  err_BAD_NID: 'The national ID must be 14 digits', err_NO_CODE: 'The row has no employee code', err_BAD_DATE: 'One of the dates is not valid. Write it as 2026-12-20', err_FILE_BIG: 'That file is too big. The limit is 10 MB per file',
  err_BAD_FILE: 'That file type is not allowed. Upload an image, PDF, Word or Excel file',
  err_DRIVE: 'Drive is not reachable. Give the script the Drive permission: open Apps Script, approve the permissions, then try again'
});
;

const State = {
  lang: localStorage.getItem('jmg_lang') || 'ar',
  theme: 'dark',   // dark only
  notifs: null
};
const langListeners = [];

function t(key, vars) {
  let s = I18N[State.lang] && I18N[State.lang][key];
  if (s == null) s = I18N.ar[key];
  if (s == null) return key;
  if (vars || s.indexOf('{company}') > -1) s = s.replace(/\{(\w+)\}/g, (m, k) => (vars && vars[k] != null ? vars[k] : k === 'company' ? Brand.name(State.lang) : vars ? '' : m));
  return s;
}
const errMsg = e => (I18N[State.lang]['err_' + (e && e.code)] || t('err_UNKNOWN'));
const locale = () => (State.lang === 'ar' ? 'ar-EG-u-nu-latn' : 'en-GB');

function applyI18n(root = document) {
  $$('[data-i18n]', root).forEach(el => { el.textContent = t(el.dataset.i18n); });
  $$('[data-i18n-ph]', root).forEach(el => { el.placeholder = t(el.dataset.i18nPh); });
  $$('[data-i18n-title]', root).forEach(el => { el.title = t(el.dataset.i18nTitle); el.setAttribute('aria-label', t(el.dataset.i18nTitle)); });
  document.title = pageTitle();
}
/* Every page carries its own name in the browser tab: "قاعدة بيانات الموظفين | JMG", not just "JMG". */
function pageTitle() {
  const pg = (document.body && document.body.dataset.page) || '';
  const brand = Brand.name(State.lang);
  if (!pg || pg === 'login') return t('app_name') + ' | ' + brand;
  const k = 'nav_' + pg;
  return (I18N[State.lang][k] ? t(k) : t('app_name')) + ' | ' + brand;
}
function setLang(l) {
  State.lang = l;
  localStorage.setItem('jmg_lang', l);
  document.documentElement.lang = l;
  document.documentElement.dir = l === 'ar' ? 'rtl' : 'ltr';
  applyI18n();
  refreshShellText();
  langListeners.forEach(f => f());
}

/* ------------------------------------------------ date helpers */
const pad = n => String(n).padStart(2, '0');
/* A clock time the way it is written on paper: 12-hour with ص / م in Arabic, AM / PM in English.
   Takes "HH:mm" from the server, or a Date / ISO stamp. Anything else comes back untouched. */
function fmtTime(v) {
  if (v === null || v === undefined || v === '') return '';
  let h, m;
  if (v instanceof Date) { h = v.getHours(); m = v.getMinutes(); }
  else {
    const s = String(v).trim();
    if (/^\d{1,2}:\d{2}/.test(s)) { const p = s.split(':'); h = Number(p[0]); m = Number(p[1]); }
    else { const d = new Date(s); if (isNaN(d.getTime())) return s; h = d.getHours(); m = d.getMinutes(); }
  }
  if (!(h >= 0 && h <= 23) || !(m >= 0 && m <= 59)) return String(v);
  const h12 = h % 12 === 0 ? 12 : h % 12;
  const ap = State.lang === 'ar' ? (h < 12 ? 'ص' : 'م') : (h < 12 ? 'AM' : 'PM');
  return `${h12}:${pad(m)} ${ap}`;
}
const isoDate = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const parseD = s => new Date(s + 'T12:00:00');
function workingDays(s, e, days) {
  const H = (State.holidays || {}), rest = Array.isArray(days) ? days : CFG.WEEKEND;
  if (!s || !e) return 0;
  const a = parseD(s), b = parseD(e);
  if (isNaN(a) || isNaN(b) || b < a) return 0;
  let n = 0;
  for (const d = new Date(a); d <= b; d.setDate(d.getDate() + 1)) if (!rest.includes(d.getDay()) && !H[isoDate(d)]) n++;
  return n;
}
/* Weekly rest days that apply to one department: its own setting when it has one, otherwise the general one. */
const restDays = (map, dept) => {
  const k = String(dept || ''), v = map && Object.prototype.hasOwnProperty.call(map, k) ? map[k] : null;
  return Array.isArray(v) ? v : CFG.WEEKEND;
};
const dayName = (i, style) => new Date(2024, 0, 7 + Number(i)).toLocaleDateString(locale(), { weekday: style || 'long' });
function hoursBetween(a, b) {
  if (!a || !b) return 0;
  const [h1, m1] = a.split(':').map(Number), [h2, m2] = b.split(':').map(Number);
  return r2(((h2 * 60 + m2) - (h1 * 60 + m1)) / 60);
}
const monthKey = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
const monthsWord = n => {
  n = Number(n) || 1;
  if (State.lang !== 'ar') return n === 1 ? 'month' : 'months';
  if (n === 1) return 'شهر';
  if (n === 2) return 'شهرين';
  return n <= 10 ? 'شهور' : 'شهر';
};

/* ------------------------------------------------ session */
const Session = {
  get() { try { const s = JSON.parse(localStorage.getItem('jmg_session')); if (s && s.exp > Date.now()) return s; } catch (e) { /* ignore */ } return null; },
  set(token, user) { localStorage.setItem('jmg_session', JSON.stringify({ token, user, exp: Date.now() + 6 * 3600e3 })); },
  patch(p) { const s = this.get(); if (s) { s.user = Object.assign(s.user, p); localStorage.setItem('jmg_session', JSON.stringify(s)); } },
  clear() { localStorage.removeItem('jmg_session'); }
};
/* The account type is the role the whole system reads. The main manager of a department is not a type: he is the
   person set as that department's manager. Old rows that still say «Manager» are read as a sub-manager. */
const ALL_ROLES = ['Employee', 'TeamLead', 'SubManager', 'Manager', 'HR'];
const MGR_ROLES = ['Manager', 'SubManager', 'TeamLead'];
const isMgrRole = r => MGR_ROLES.indexOf(r) > -1;
const normRole = r => (r === 'Manager' ? 'SubManager' : (['Employee', 'TeamLead', 'SubManager', 'HR'].indexOf(r) > -1 ? r : 'Employee'));
const homeFor = role => (role === 'HR' ? 'hr' : isMgrRole(role) ? 'manager' : 'employee');
const makeErr = code => { const e = new Error(code); e.code = code; return e; };

/* ------------------------------------------------ API */
let callFailures = 0;                                   // every failed call counts, so a background sync can tell whether it landed
async function call(action, payload) {
  try { return await callRaw(action, payload); }
  catch (e) { callFailures++; throw e; }
}
async function callRaw(action, payload) {
  if (!CFG.API_URL) throw makeErr('NO_API');
  let res, j;
  try {
    res = await fetch(CFG.API_URL, {
      method: 'POST', redirect: 'follow',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ action, payload: payload || {}, token: (Session.get() || {}).token || '' })
    });
  } catch (e) { throw makeErr('NETWORK'); }
  try { j = await res.json(); } catch (e) { throw makeErr('UNKNOWN'); }
  if (!j.ok) {
    if (j.code === 'AUTH') { Session.clear(); if (document.body.dataset.page !== 'login') location.replace('./'); }
    throw makeErr(j.code || 'UNKNOWN');
  }
  return j.data;
}
const cache = {
  get(k) { try { return JSON.parse(localStorage.getItem('jmg_c_' + k)); } catch (e) { return null; } },
  set(k, v) { try { localStorage.setItem('jmg_c_' + k, JSON.stringify(v)); } catch (e) { /* quota */ } }
};

/* The Excel library is 880 KB and only the export and import buttons use it, so it is fetched the first
   time one of them is pressed instead of on every page load. */
let xlsxPromise = null;
function loadXLSX() {
  if (window.XLSX) return Promise.resolve(window.XLSX);
  if (!xlsxPromise) {
    xlsxPromise = new Promise((resolve, reject) => {
      const sc = document.createElement('script');
      sc.src = 'js/vendor/xlsx.full.min.js';
      sc.async = true;
      sc.onload = () => resolve(window.XLSX);
      sc.onerror = () => { xlsxPromise = null; reject(makeErr('NETWORK')); };
      document.head.appendChild(sc);
    });
  }
  return xlsxPromise;
}

/* ------------------------------------------------ UI helpers */
function toast(msg, kind = 'ok') {
  if (kind === 'err' && inQuiet()) return;   // a background refresh that failed keeps quiet: the screen keeps the last good data
  let box = $('#toasts');
  if (!box) { box = document.createElement('div'); box.id = 'toasts'; box.setAttribute('role', 'status'); document.body.appendChild(box); }
  const el = document.createElement('div');
  el.className = 'toast ' + kind;
  el.innerHTML = icon(kind === 'err' ? 'x' : 'check', 16) + '<span>' + esc(msg) + '</span>';
  box.appendChild(el);
  setTimeout(() => { el.classList.add('out'); setTimeout(() => el.remove(), 320); }, 3400);
}
function modal({ title, body, actions = [], onClose }) {
  const ov = document.createElement('div');
  ov.className = 'overlay';
  ov.innerHTML = `<div class="modal" role="dialog" aria-modal="true"><div class="modal-h"><h3>${esc(title)}</h3><button class="btn-icon" data-x aria-label="${esc(t('btn_close'))}">${icon('x')}</button></div><div class="modal-b">${body || ''}</div><div class="modal-f"></div></div>`;
  const foot = $('.modal-f', ov);
  const onKey = e => { if (e.key === 'Escape') close(); };
  let closed = false;
  function close() {
    if (closed) return; closed = true;
    document.removeEventListener('keydown', onKey); ov.classList.add('out'); setTimeout(() => ov.remove(), 200);
    if (onClose) onClose();
  }
  actions.forEach(a => {
    const b = document.createElement('button');
    b.className = 'btn ' + (a.cls || 'btn-soft'); b.textContent = a.label;
    b.onclick = async () => {
      if (a.onClick) { b.classList.add('busy'); let r; try { r = await a.onClick(ov); } finally { b.classList.remove('busy'); } if (r === false) return; }
      if (a.close !== false) close();
    };
    foot.appendChild(b);
  });
  $('[data-x]', ov).onclick = close;
  ov.addEventListener('mousedown', e => { if (e.target === ov) close(); });
  document.addEventListener('keydown', onKey);
  document.body.appendChild(ov);
  const first = $('input,textarea,select', ov) || $('.modal-f .btn:last-child', ov);
  if (first) first.focus();
  return { el: ov, close };
}
function confirmDialog(message, { danger = false } = {}) {
  return new Promise(res => {
    let done = false;
    const fin = v => { if (!done) { done = true; res(v); } };
    modal({
      title: message, body: '',
      onClose: () => fin(false),                         // closed by X, Esc, backdrop or "No"
      actions: [
        { label: t('btn_no'), cls: 'btn-soft' },
        { label: t('btn_yes'), cls: danger ? 'btn-bad' : 'btn-gold', onClick: () => { fin(true); } }
      ]
    });
  });
}
function nm(o, base) {
  base = base || 'name';
  if (!o) return '';
  return o[base + (State.lang === 'ar' ? 'Ar' : 'En')] || o[base] || '';
}
const typeLabel = ty => t('t_' + ty);
const badge = st => `<span class="badge ${esc(st)}">${esc(t('st_' + st))}</span>`;
/* Where an advance stands: which of the two approvals it is waiting for, and whether the money has moved.
   The pair is fixed on the request when it is submitted, so the page never has to guess who is next. */
/* The approval chain frozen on the request when it was submitted: [{need:[ids], by, at}]. A request from before
   this existed carries only s1/s2 (an old advance) and keeps working. */
function reqStages(r) {
  const ap = r && r.approvals; if (!ap) return null;
  if (Array.isArray(ap.st) && ap.st.length) return ap.st;
  const out = [];
  ['s1', 's2'].forEach(k => { if (ap[k] && ap[k].need) out.push({ need: [ap[k].need], by: ap[k].by || '', at: ap[k].at || '' }); });
  return out.length ? out : null;
}
function advState(r) {
  const stages = reqStages(r); if (!stages) return null;
  const open = stages.filter(s => !s.by);
  return { stages: stages, open: open, need: open.length ? (open[0].need || [])[0] : '', waiting: open.length > 0, payout: r.payout || '' };
}
function advStateText(r) {
  const st = advState(r); if (!st) return '';
  if (r.status === 'Pending' && st.waiting) {
    if ((st.open[0].need || []).indexOf('HR') > -1) return t('adv_wait_hr');
    return t('req_wait_stage', { n: st.stages.length - st.open.length + 1, of: st.stages.length });
  }
  if (r.status === 'Approved' && (r.type === 'Advance' || (r.type === 'Mission' && r.needsExpenses))) return st.payout === 'Paid' ? t('st_adv_paid') : (st.payout === 'Waiting' ? t('st_adv_payout') : '');
  return '';
}
/* The trail the request keeps: approved on, and for money disbursed on. */
function reqTrail(r) {
  if (!r || !r.approvals) return '';
  const bits = [];
  /* only an approved request says «اتوافق»: a cancelled or rejected one must not wear an approval line */
  if (r.status === 'Approved' && r.decidedAt) bits.push(t('trail_approved', { at: fmtWhen(r.decidedAt), by: r.decidedByName || '' }));
  if (r.status === 'Cancelled' && r.decidedAt) bits.push(t('trail_cancelled', { at: fmtWhen(r.decidedAt) }));
  if (r.payoutAt) bits.push(t('trail_paid', { at: fmtWhen(r.payoutAt), by: r.payoutByName || '' }));
  return bits.join(' · ');
}
function fmtWhen(iso) { try { const d = new Date(iso); return d.toLocaleDateString(State.lang === 'ar' ? 'ar-EG' : 'en-GB', { day: '2-digit', month: '2-digit', year: 'numeric' }); } catch (e) { return String(iso || '').slice(0, 10); } }
/* Can this viewer decide this request right now? Only the person whose stage is open sees the buttons. */
function canDecideNow(r, user) {
  if (!r || r.status !== 'Pending') return false;
  const st = advState(r); if (!st) return true;              // a request from before the chain keeps the plain flow
  if (!st.waiting) return false;
  const need = st.open[0].need || [];
  return need.indexOf(user.id) > -1 || (need.indexOf('HR') > -1 && user.role === 'HR');
}
function describe(r) {
  let h;
  if (r.type === 'Leave') h = esc(t('det_leave', { from: r.startDate, to: r.endDate, n: fmtNum(r.duration) }));
  else if (r.type === 'Permission') h = esc(t('det_perm', { date: r.startDate, from: fmtTime(r.startTime), to: fmtTime(r.endTime), n: fmtNum(r.duration) }));
  else if (r.type === 'Advance') {
    const n = Math.max(1, r.installments || 1), monthly = r.monthly || r2((Number(r.amount) || 0) / n);
    h = esc(t(r.advanceKind === 'Installments' ? 'det_advance_inst' : 'det_advance', { amount: fmtNum(r.amount), n: n, nw: n + ' ' + monthsWord(n), monthly: fmtNum(monthly) }));
    const st = advStateText(r);
    if (st) h += `<span class="sm">${esc(st)}</span>`;
  }
  else if (r.type === 'Resignation') h = esc(t('det_resignation', { date: r.startDate }));
  else if (r.type === 'HrLetter') h = esc(t('det_hrletter', { kind: r.mission }));
  else if (r.type === 'Document') h = esc(t('det_document', { doc: r.mission }));
  else {
    h = esc(t('det_mission', { dest: r.mission, date: r.startDate })) + `<span class="sm">${esc(r.needsExpenses ? (r.amount > 0 ? t('exp_amt', { amount: fmtNum(r.amount) }) : t('exp_yes')) : t('exp_no'))}</span>`;
    if (/^https:\/\/www\.google\.com\/maps/.test(r.mapUrl || '')) h += `<a class="maplink" href="${esc(r.mapUrl)}" target="_blank" rel="noopener">${icon('pin', 13)}${esc(t('view_location'))}</a>`;
  }
  if (r.notes) h += `<span class="sm">${esc(t('note_label', { note: r.notes }))}</span>`;
  const tr = reqTrail(r);
  if (tr) h += `<span class="sm">${esc(tr)}</span>`;
  return h;
}
const typeCell = ty => `<span class="type-pill">${icon(TYPE_ICON[ty], 16)}${esc(typeLabel(ty))}</span>`;
const lockedCell = () => `<span class="locked">${icon('lock', 15)}${esc(t('locked'))}</span>`;
function greet(user) {
  const h = new Date().getHours();
  const k = h < 12 ? 'greet_m' : h < 17 ? 'greet_a' : 'greet_e';
  return t(k, { name: String(nm(user) || '').split(' ')[0] });
}
function countUp(el, to, dur = 900) {
  if (!el) return;
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) { el.textContent = fmtNum(to); return; }
  const dec = Number.isInteger(to) ? 0 : 1, t0 = performance.now();
  (function f(now) {
    const p = Math.min(1, (now - t0) / dur), e = 1 - Math.pow(1 - p, 3);
    el.textContent = p < 1 ? (to * e).toFixed(dec) : String(fmtNum(to));
    if (p < 1) requestAnimationFrame(f);
  })(t0);
}
function stagger(root = document) { $$('.reveal', root).forEach((el, i) => el.style.setProperty('--i', i)); }
function setBusy(btn, on) { if (btn) { btn.classList.toggle('busy', on); btn.disabled = on; } }

/* ------------------------------------------------ 3D tilt */
function initTilt(root = document) {
  if (matchMedia('(hover: none)').matches || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  $$('[data-tilt]', root).forEach(el => {
    if (el._tilt) return; el._tilt = true;
    const max = parseFloat(el.dataset.tilt) || 7;
    el.addEventListener('mousemove', e => {
      const r = el.getBoundingClientRect(), px = (e.clientX - r.left) / r.width, py = (e.clientY - r.top) / r.height;
      el.style.transform = `perspective(1000px) rotateX(${((0.5 - py) * max).toFixed(2)}deg) rotateY(${((px - 0.5) * max).toFixed(2)}deg) translateY(-3px)`;
      el.style.setProperty('--gx', (px * 100).toFixed(1) + '%'); el.style.setProperty('--gy', (py * 100).toFixed(1) + '%');
    });
    el.addEventListener('mouseleave', () => { el.style.transform = ''; });
  });
}

/* ------------------------------------------------ gold particles canvas */
function initParticles() {
  const cv = $('#bg');
  if (!cv || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const ctx = cv.getContext('2d');
  let W, H, P = [], raf;
  const m = { x: -1e4, y: -1e4 };
  const mk = () => ({ x: Math.random() * W, y: Math.random() * H, vx: (Math.random() - .5) * .3, vy: (Math.random() - .5) * .3, r: Math.random() * 1.8 + .8, a: Math.random() * .45 + .4, ph: Math.random() * 6.28 });
  function size() {
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    W = innerWidth; H = innerHeight; cv.width = W * dpr; cv.height = H * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const n = Math.min(W < 700 || (navigator.hardwareConcurrency || 8) <= 4 ? 26 : 55, Math.round(W * H / 22000));
    while (P.length < n) P.push(mk()); P.length = n;
  }
  let last = 0;
  function frame(ts) {
    if (ts - last < 32) { raf = requestAnimationFrame(frame); return; }   // ~30fps is plenty and much lighter
    last = ts;
    ctx.clearRect(0, 0, W, H);
    const dark = State.theme === 'dark';
    ctx.globalCompositeOperation = dark ? 'lighter' : 'source-over';
    const R = Brand.rgbs(), core = R.light, glow = R.gold;
    for (const p of P) {
      const dx = m.x - p.x, dy = m.y - p.y, d = Math.hypot(dx, dy);
      if (d < 220) { const f = (1 - d / 220) * .06; p.vx += dx / d * f; p.vy += dy / d * f; }
      p.vx += Math.sin(ts / 2400 + p.ph) * .003; p.vy += Math.cos(ts / 2900 + p.ph) * .003;
      p.vx *= .985; p.vy *= .985;
      const sp = Math.hypot(p.vx, p.vy); if (sp > 1.8) { p.vx *= 1.8 / sp; p.vy *= 1.8 / sp; }
      p.x += p.vx; p.y += p.vy;
      if (p.x < -10) p.x = W + 10; else if (p.x > W + 10) p.x = -10;
      if (p.y < -10) p.y = H + 10; else if (p.y > H + 10) p.y = -10;
      const al = p.a * (.7 + .3 * Math.sin(ts / 650 + p.ph));
      ctx.beginPath(); ctx.fillStyle = `rgba(${glow},${(al * .16).toFixed(3)})`; ctx.arc(p.x, p.y, p.r * 5, 0, 6.283); ctx.fill();
      ctx.beginPath(); ctx.fillStyle = `rgba(${core},${al.toFixed(3)})`; ctx.arc(p.x, p.y, p.r, 0, 6.283); ctx.fill();
      if (d < 160) { ctx.beginPath(); ctx.strokeStyle = `rgba(${core},${((1 - d / 160) * .35).toFixed(3)})`; ctx.lineWidth = .8; ctx.moveTo(p.x, p.y); ctx.lineTo(m.x, m.y); ctx.stroke(); }
    }
    raf = requestAnimationFrame(frame);
  }
  size();
  addEventListener('resize', size);
  addEventListener('mousemove', e => { m.x = e.clientX; m.y = e.clientY; }, { passive: true });
  addEventListener('touchmove', e => { const q = e.touches[0]; if (q) { m.x = q.clientX; m.y = q.clientY; } }, { passive: true });
  document.addEventListener('mouseleave', () => { m.x = m.y = -1e4; });
  document.addEventListener('visibilitychange', () => { if (document.hidden) cancelAnimationFrame(raf); else raf = requestAnimationFrame(frame); });
  raf = requestAnimationFrame(frame);
}

/* ------------------------------------------------ app shell (sidebar + topbar + bell) */
function logoHTML() {
  const href = homeFor((Session.get() || { user: {} }).user.role), name = esc(Brand.name(State.lang)), src = Brand.logoSrc('dark', CFG.LOGO);
  const img = src ? `<img src="${esc(src)}" alt="${name}" onerror="this.style.display='none';this.nextElementSibling.style.display='block'">` : '';
  return `<a class="logo-full" href="${href}">${img}<span class="logo-text"${src ? '' : ' style="display:block"'}>${name}</span></a>`;
}
function navItems(user) {
  const role = user.role, a = [];
  if (role === 'HR') a.push(['hr', 'shield', 'nav_hr']);
  if (isMgrRole(role)) a.push(['manager', 'users', 'nav_manager']);   // a team leader or a sub-manager: the account type is what carries a team
  if (isMgrRole(role)) a.push(['team', 'users', 'nav_team']);
  a.push(['employee', 'home', 'nav_employee']);
  if (user.hasEmployee !== false) a.push(['mypay', 'wallet', 'nav_mypay']);            // an account with no employee record (the owner) has no attendance or pay to show
  if (role === 'HR') a.push(['attendance', 'clock', 'nav_attendance']);
  if (role === 'HR') a.push(['rules', 'sliders', 'nav_rules']);                      // the work rules, on their own page
  if (role === 'HR' || user.canDb) a.push(['database', 'id', 'nav_database']);            // the employee database: HR, or a department HR gave it to
  if (role === 'HR' || user.canFinance) a.push(['finance', 'wallet', 'nav_finance']);       // directly under attendance
  if (user.canAudit) a.push(['audit', 'clock', 'nav_audit']);
  if (user.canArchive) a.push(['archive', 'archive', 'nav_archive']);                     // the archive: who left, and one click to bring them back                          // who changed what: HR, or anybody HR granted it
  if (user.owner) a.push(['brand', 'sliders', 'nav_brand']);                           // company identity: visible to the hidden owner account only
  a.push(['settings', 'sliders', 'nav_settings']);
  return a;
}
function navHTML(user) {
  const cur = location.pathname.split('/').pop().replace(/\.html$/, '');
  return navItems(user).map(([href, ic, key]) => `<a class="side-link ${cur === href ? 'active' : ''}" href="${href}">${icon(ic, 20)}<span data-i18n="${key}">${esc(t(key))}</span></a>`).join('');
}
function buildShell(user, page) {
  const side = $('#sidebar'), top = $('#topbar');
  const cur = location.pathname.split('/').pop().replace(/\.html$/, '');
  if (side) {
    side.innerHTML = `
      <div class="side-top">${logoHTML()}</div>
      <nav class="side-nav">${navHTML(user)}</nav>
      <div class="side-bottom">
        <div class="me"><div class="av">${esc((nm(user) || '?').trim().charAt(0))}</div><div><b data-me-name>${esc(nm(user))}</b><span data-i18n="role_${esc(user.role)}">${esc(t('role_' + user.role))}</span></div></div>
        <button class="side-link" id="logoutBtn">${icon('logout', 20)}<span data-i18n="logout">${esc(t('logout'))}</span></button>
      </div>`;
    const bd = document.createElement('div'); bd.className = 'drawer-backdrop'; bd.id = 'backdrop'; document.body.appendChild(bd);
    bd.onclick = () => toggleDrawer(false);
    $('#logoutBtn').onclick = async () => { try { await call('logout'); } catch (e) { /* ignore */ } Session.clear(); location.replace('./'); };
  }
  if (top) {
    top.innerHTML = `
      <button class="btn-icon menu-btn" id="menuBtn" data-i18n-title="app_name" title="">${icon('menu', 20)}</button>
      <span class="grow"></span>
      <button class="btn-icon lang" id="langBtn">${icon('globe', 18)}<span></span></button>
      <div class="bell-wrap">
        <button class="btn-icon bell" id="bellBtn" data-i18n-title="notifications" aria-haspopup="true">${icon('bell', 20)}<span class="count" id="bellCount" hidden>0</span></button>
        <div class="panel" id="bellPanel" hidden></div>
      </div>
      <div class="av" data-me-av title="${esc(nm(user))}">${esc((nm(user) || '?').trim().charAt(0))}</div>`;
    $('#menuBtn').onclick = () => toggleDrawer(true);
    wireToggles();
    const bell = $('#bellBtn'), panel = $('#bellPanel');
    bell.onclick = e => { e.stopPropagation(); const open = panel.hidden; panel.hidden = !open; if (open) { renderBell(true); localStorage.setItem('jmg_seen_' + user.id, String(Date.now())); $('#bellCount').hidden = true; } };
    document.addEventListener('click', e => { if (!panel.contains(e.target)) panel.hidden = true; });
  }
  const hero = $('.hero');
  if (hero && !$('.hero-bg', hero)) hero.insertAdjacentHTML('afterbegin', '<div class="hero-bg"></div>');
  refreshShellText();
}
function toggleDrawer(on) { const s = $('#sidebar'), b = $('#backdrop'); if (s) s.classList.toggle('open', on); if (b) b.classList.toggle('show', on); }
function refreshShellText() {
  const lb = $('#langBtn span'); if (lb) lb.textContent = t('lang_label');
  const ses = Session.get();
  if (ses) { $$('[data-me-name]').forEach(e => { e.textContent = nm(ses.user); }); $$('[data-me-av]').forEach(e => { e.textContent = (nm(ses.user) || '?').trim().charAt(0); e.title = nm(ses.user); }); }
  if (State.notifs) renderBell(false);
}
function wireToggles() {
  const lb = $('#langBtn');
  if (lb) { const sp = $('span', lb); if (sp) sp.textContent = t('lang_label'); lb.onclick = () => setLang(State.lang === 'ar' ? 'en' : 'ar'); }
}
async function loadNotifs(force) {
  const s = Session.get(); if (!s) return;
  const ck = 'notif_' + s.user.id, hit = cache.get(ck);
  if (!force && hit && Date.now() - hit.ts < 45000) { State.notifs = hit.d; renderBell(false); return; }
  try {
    State.notifs = await call('notifications'); cache.set(ck, { ts: Date.now(), d: State.notifs }); renderBell(false);
    const perms = State.notifs.perms;                                   // the finance page appears / disappears when HR changes the department settings
    if (perms) {
      const keys = ['canFinance', 'canFingerprint', 'canDb', 'canRequests', 'canAudit', 'canArchive'];
      const moved = keys.filter(k => perms[k] !== undefined && !!s.user[k] !== !!perms[k]);
      if (moved.length) {
        const patch = {}; moved.forEach(k => { patch[k] = !!perms[k]; });
        Session.patch(patch);
        const nv = $('.side-nav'); if (nv) nv.innerHTML = navHTML(Session.get().user);   // the menu follows the department, no re-login
      }
    }
  } catch (e) { /* silent */ }
}
function renderBell(panelOpen) {
  const s = Session.get(), n = State.notifs; if (!s || !n) return;
  const seen = Number(localStorage.getItem('jmg_seen_' + s.user.id) || 0);
  const unread = n.pendingTotal + n.items.filter(i => i.kind !== 'new_request' && new Date(i.at).getTime() > seen).length;
  const c = $('#bellCount'); if (c) { c.textContent = unread > 9 ? '9+' : unread; c.hidden = unread === 0 || !!panelOpen; }
  const p = $('#bellPanel'); if (!p) return;
  const dest = k => (k === 'new_request' ? (s.user.role === 'HR' ? 'hr' : 'manager') : 'employee');
  p.innerHTML = `<h4>${esc(t('notifications'))}</h4>` + (n.items.length ? n.items.map(i => {
    const txt = t('notif_' + i.kind, { who: nm(i, 'who'), type: typeLabel(i.type) });
    const when = new Date(i.at).toLocaleDateString(locale(), { dateStyle: 'medium' }) + ' ' + fmtTime(new Date(i.at));
    return `<a class="notif" href="${dest(i.kind)}"><span class="ni ${esc(i.kind)}">${icon(i.kind === 'rejected' ? 'x' : i.kind === 'approved' ? 'check' : 'bell', 16)}</span><span>${esc(txt)}<small>${esc(when)}</small></span></a>`;
  }).join('') : `<div class="none">${esc(t('no_notifs'))}</div>`);
}

/* ------------------------------------------------ phone card tables
   Below 560px the wide tables stack into cards. Each cell needs its column title as a label,
   so it is copied from the table header every time the table is re-rendered. */
function labelCards() {
  $$('table.tbl-card').forEach(tb => {
    const heads = $$('thead th', tb).map(th => (th.textContent || '').trim());
    $$('tbody td', tb).forEach(td => {
      const v = heads[td.cellIndex] || '';
      if (td.getAttribute('data-label') !== v) td.setAttribute('data-label', v);
    });
  });
}
let cardsQueued = false;
function queueCardLabels() {
  if (cardsQueued) return;
  cardsQueued = true;
  requestAnimationFrame(() => { cardsQueued = false; labelCards(); });
}
if (document.body) {
  new MutationObserver(queueCardLabels).observe(document.body, { childList: true, subtree: true });
  queueCardLabels();
}

/* ------------------------------------------------ boot */
// fire-and-forget request (survives page close); used for emails so the user never waits for them
function bg(action, payload) {
  if (!CFG.API_URL) return;
  try {
    fetch(CFG.API_URL, { method: 'POST', keepalive: true, redirect: 'follow', headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ action, payload: payload || {}, token: (Session.get() || {}).token || '' }) }).catch(() => {});
  } catch (e) { /* ignore */ }
}
/* ------------------------------------------------ quiet background sync
   The page asks the server every ~25s whether anything changed. When it did, the data is swapped in place:
   nothing is reloaded, no card replays its entrance animation, and the scroll position, the focus, the text
   selection and anything half-typed in a field survive. A refresh that fails says nothing at all and simply
   tries again on the next tick, so a flaky network never costs the user the screen he is reading. */
let quietDepth = 0;
const inQuiet = () => quietDepth > 0;
const FIELD_SEL = 'input, textarea, select';
const fieldKey = el => (el.id ? 'i:' + el.id : (el.name ? 'n:' + el.name : null));
function byKey(root, k) {
  if (!k) return null;
  if (k.slice(0, 2) === 'i:') return document.getElementById(k.slice(2));
  const n = k.slice(2);
  return root.querySelector('[name="' + (window.CSS && CSS.escape ? CSS.escape(n) : n.replace(/"/g, '\\"')) + '"]');
}
function snapshotView(root) {
  const fields = {};
  $$(FIELD_SEL, root).forEach(el => {
    const k = fieldKey(el); if (!k) return;
    fields[k] = (el.type === 'checkbox' || el.type === 'radio') ? el.checked : el.value;
  });
  const act = document.activeElement, mine = act && act !== document.body && root.contains(act);
  const isField = !!(mine && act.matches && act.matches(FIELD_SEL));
  return {
    x: window.scrollX, y: window.scrollY, fields,
    focus: mine ? fieldKey(act) : null, isField,
    sel: isField && act.selectionStart != null ? [act.selectionStart, act.selectionEnd, act.selectionDirection] : null
  };
}
function restoreView(root, st) {
  Object.keys(st.fields).forEach(k => {
    const el = byKey(root, k); if (!el) return;
    if (el.type === 'checkbox' || el.type === 'radio') { if (el.checked !== st.fields[k]) el.checked = st.fields[k]; }
    else if (el.value !== st.fields[k]) el.value = st.fields[k];
  });
  if (st.focus) {
    const el = byKey(root, st.focus);
    if (el && el !== document.activeElement) {
      try { el.focus({ preventScroll: true }); } catch (e) { el.focus(); }
      if (st.sel && el.setSelectionRange) { try { el.setSelectionRange(st.sel[0], st.sel[1], st.sel[2] || 'none'); } catch (e) { /* not a text field */ } }
    }
  }
  if (Math.abs(window.scrollX - st.x) > 1 || Math.abs(window.scrollY - st.y) > 1) window.scrollTo(st.x, st.y);
}
async function quiet(fn) {
  if (quietDepth) return false;
  if (document.querySelector('.overlay')) return false;     // a dialog is open: the page under it is not ours to touch
  const root = document.body, st = snapshotView(root), fails = callFailures;
  let ok = true;
  quietDepth++;
  document.documentElement.classList.add('quiet-sync');
  try { await fn(); }
  catch (e) { ok = false; }                                  // keep the last good data, say nothing
  if (callFailures !== fails) ok = false;                    // the fetch did not land: ask again on the next tick
  quietDepth--;
  restoreView(root, st);
  requestAnimationFrame(() => requestAnimationFrame(() => document.documentElement.classList.remove('quiet-sync')));
  return ok;
}

// light polling: asks the server "did anything change?" every ~25s (only while the tab is visible) and refreshes in place only if yes
function watch(onChange) {
  let last = null, lastB = null, busy = false;
  async function tick() {
    if (document.hidden || busy) return;
    if (document.querySelector('.overlay')) return;          // never sync under an open dialog or a half-filled form
    busy = true;
    try {
      const d = await call('ping');
      if (lastB !== null && d.b !== lastB) quiet(refreshBrand);
      lastB = d.b;
      /* the mark only moves once the refresh actually landed, so a failed one is retried on the next tick */
      if (last === null || d.v === last) last = d.v;
      else if (await quiet(onChange)) { last = d.v; loadNotifs(true); }
    } catch (e) { /* keep what is on screen, try again on the next tick */ }
    busy = false;
  }
  setInterval(tick, 25000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) tick(); });
  tick();
}

// paints the parts of the page that carry the company name / logo (after the brand loaded or changed)
function paintBrand() {
  const name = Brand.name(State.lang);
  $$('.logo-full').forEach(el => {
    const im = $('img', el), tx = $('.logo-text', el), src = Brand.logoSrc('dark', CFG.LOGO);
    if (im) { if (src) { im.style.display = ''; im.src = src; im.alt = name; } else { im.style.display = 'none'; } }
    if (tx) { tx.textContent = name; tx.style.display = src ? 'none' : 'block'; }
  });
  const tg = $('#tagline'); if (tg) { const v = Brand.get().tagline; tg.textContent = v; tg.hidden = !v; }
  document.title = pageTitle();
  applyI18n();
}
let brandBusy = false;
async function refreshBrand() {                                    // pull the saved identity; apply only when it changed
  if (!CFG.API_URL || brandBusy) return;
  brandBusy = true;
  try { const b = await call('brand'); if (b && (b.v !== Brand.get().v || b.name !== Brand.get().name)) { Brand.apply(b, true); paintBrand(); } } catch (e) { /* keep the cached look */ }
  brandBusy = false;
}
Brand.onChange(() => { if (document.body) paintBrand(); });

/* Somebody opened a page his department was not given: say so in the page itself, keep the shell so he can move on,
   and never leave him staring at a bounce. The server refuses the data on top of this. */
function refusePage() {
  const s = Session.get(), main = document.querySelector('.main');
  if (!main) return false;
  const hero = main.querySelector('.hero'); if (hero) hero.remove();
  const content = main.querySelector('.content') || main;
  const back = homeFor(s ? s.user.role : 'Employee');
  content.innerHTML = `<section class="card reveal"><div class="empty" style="padding:40px 18px;display:grid;gap:10px;justify-items:center">
      <b style="font-size:16px">${esc(t('no_access_title'))}</b>
      <span class="hint" style="max-width:420px;text-align:center">${esc(t('no_access_body'))}</span>
      <a class="btn btn-gold" href="${esc(back)}" style="margin-top:6px">${esc(t('btn_back_home'))}</a>
    </div></section>`;
  return false;
}
function boot(opts) {
  if (/\.html$/.test(location.pathname) && history.replaceState) {
    history.replaceState(null, '', location.pathname.replace(/(^|\/)index\.html$/, '$1').replace(/\.html$/, '') + location.search + location.hash);
  }
  document.documentElement.setAttribute('data-theme', State.theme);
  document.documentElement.lang = State.lang;
  document.documentElement.dir = State.lang === 'ar' ? 'rtl' : 'ltr';
  document.body.dataset.page = opts.page;
  /* rows and cards rise in on this first paint only; every later render swaps in place and plays nothing */
  document.body.classList.add('boot');
  setTimeout(() => document.body.classList.remove('boot'), 2200);
  const s = Session.get();
  paintBrand(); refreshBrand();
  if (opts.page === 'login') {
    if (s) { location.replace(homeFor(s.user.role)); return; }
    applyI18n(); wireToggles();
    const hero = $('.login-hero'); if (hero && !$('.hero-bg', hero)) hero.insertAdjacentHTML('afterbegin', '<div class="hero-bg"></div>');
    initParticles(); stagger(); initTilt();
    if (opts.onReady) opts.onReady();
    return;
  }
  if (!s) { location.replace('./'); return; }
  if (opts.roles && !opts.roles.includes(s.user.role) && !(opts.allow && opts.allow(s.user))) { location.replace(homeFor(s.user.role)); return; }   // a page can name a permission that also opens its door
  buildShell(s.user, opts.page);
  applyI18n(); initParticles(); stagger(); initTilt();
  const g = $('#greet'); if (g) { g.textContent = greet(s.user); langListeners.push(() => { g.textContent = greet(s.user); }); }
  loadNotifs();
  if (opts.onReady) opts.onReady(s.user);
}

// Excel with the temporary passwords of newly created employees (shown only once)
async function downloadCreds(created) {
  if (!created.length) return;
  try { await loadXLSX(); } catch (e) { toast(errMsg(e), 'err'); return; }
  const rows = created.map(x => [x.id, nm(x) || x.name, x.department || '', x.jobTitle || '', x.password]);
  const ws = XLSX.utils.aoa_to_sheet([[t('cred_id'), t('col_name'), t('col_dept'), t('col_title'), t('cred_pass')], ...rows]);
  ws['!cols'] = [12, 28, 18, 20, 18].map(w => ({ wch: w }));
  const wb = XLSX.utils.book_new(); wb.Workbook = { Views: [{ RTL: State.lang === 'ar' }] };
  XLSX.utils.book_append_sheet(wb, ws, t('users_title'));
  XLSX.writeFile(wb, Brand.slug() + '-new-employees-' + isoDate(new Date()) + '.xlsx');
}
function showImportResult(r) {
  const warnE = r.warnings.filter(w => w.code === 'BAD_EMAIL').length, warnC = r.warnings.filter(w => w.code === 'BAD_CODE').length;
  const lines = [t('imp_result', { c: r.created.length, u: r.updated, s: r.skipped })];
  if (r.newDepts.length) lines.push(t('imp_new_depts', { list: Array.from(new Set(r.newDepts)).join(', ') }));
  if (r.newTitles.length) lines.push(t('imp_new_titles', { list: Array.from(new Set(r.newTitles)).join(', ') }));
  if (warnE) lines.push(t('imp_warn_email', { n: warnE }));
  if (warnC) lines.push(t('imp_warn_code', { n: warnC }));
  const acts = [{ label: t('btn_close'), cls: 'btn-soft' }];
  if (r.created.length) { lines.push(t('imp_creds_hint')); acts.unshift({ label: t('btn_dl_creds'), cls: 'btn-gold', close: false, onClick: () => { downloadCreds(r.created); return false; } }); }
  modal({ title: t('imp_title'), body: lines.map(l => `<p>${esc(l)}</p>`).join(''), actions: acts });
}

/* ------------------------------------------------ updating a block in place
   An action re-reads its data from the server, and the answer has to land without the screen being rebuilt:
   no flash, no scroll jump, no lost focus. This swaps in only the nodes whose markup actually changed, matching
   them by a stable key (data-k / data-date / data-req). When the shape itself changed (another employee, another
   month, an empty table) it rebuilds the block once, because there is nothing to match. */
function patchHTML(host, html) {
  if (!host) return -1;
  const keyOf = el => { const d = el.dataset || {}; return d.k || d.date || d.req || null; };
  const tmp = document.createElement(host.tagName);
  tmp.innerHTML = html;
  const olds = Array.from(host.children), news = Array.from(tmp.children);
  const same = olds.length === news.length && news.every((el, i) => keyOf(el) && keyOf(olds[i]) === keyOf(el));
  if (!same) { if (host.innerHTML !== html) { host.innerHTML = html; return -2; } return 0; }
  /* labelCards() stamps every cell with its column title after it is painted, so a node that is on screen
     carries one attribute the freshly built markup cannot have. Ignore it, or every row would look changed. */
  const norm = el => { const c = el.cloneNode(true); c.querySelectorAll('[data-label]').forEach(n => n.removeAttribute('data-label')); return c.outerHTML; };
  let n = 0;
  news.forEach((el, i) => { if (norm(olds[i]) !== norm(el)) { host.replaceChild(el, olds[i]); n++; } });
  return n;
}

window.App = {
  CFG, $, $$, esc, icon, t, call, cache, Session, State, boot, toast, modal, confirmDialog, errMsg, applyI18n, setBusy,
  ALL_ROLES, MGR_ROLES, isMgrRole, normRole, labelCards, Brand, refreshBrand, paintBrand, badge, describe, typeCell, typeLabel, lockedCell, advState, advStateText, canDecideNow, countUp, stagger, initTilt, fmtNum, fmtDur, fmtTime, r2, homeFor, loadNotifs: () => loadNotifs(true), logoHTML, locale,
  workingDays, restDays, dayName, hoursBetween, monthKey, monthsWord, isoDate, parseD, nm, downloadCreds, showImportResult, loadXLSX, refusePage,
  bg, watch, quiet, quieting: inQuiet, patchHTML,
  onLang: f => langListeners.push(f)
};
})();
