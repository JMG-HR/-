/* JMG HR Portal — letter.js
   A ready letter on the company's own letterhead: the employee's draft (resignation / «إلى من يهمه الأمر»),
   and the issued letters after approval (acceptance of resignation, and the HR letter HR filled in).
   Everything is filled from the employee's own record on the server; a field he never filled becomes a dotted
   blank line to write by hand, never «undefined». Arabic and English, A4, black on white, print / Save as PDF.
   The language each letter is issued in comes from Settings (resignation / acceptance / HR letter), and the two
   buttons on top still switch it on the spot without saving anything. */
(function () {
'use strict';
const A = App;
const { $, $$, esc, t, call, toast, errMsg } = A;
const BLANK = '………………………………';
const pick = v => (v === undefined || v === null || String(v).trim() === '') ? BLANK : String(v).trim();

let payload = {};
try { payload = JSON.parse(sessionStorage.getItem('jmg_letter') || '{}') || {}; } catch (e) { payload = {}; }
const type = payload.type === 'HrLetter' ? 'HrLetter' : 'Resignation';
const mode = payload.mode === 'issued' ? 'issued' : 'draft';
let lang = payload.lang || '';
let D = null;

/* which saved setting decides this letter's language: the acceptance letter is a resignation request, but it
   has its own language, so the two are kept apart */
const langKey = () => type === 'HrLetter' ? 'HrLetter' : (mode === 'issued' ? 'Acceptance' : 'Resignation');
/* the approved request of THIS letter type; each type keeps its own, so a later HR letter never hides it */
const issuedOf = () => (D && D.issued && D.issued[type]) || null;
const issuedLastDay = () => { const r = issuedOf(); return r ? r.lastDay : ''; };

const arDate = v => {
  if (!v) return BLANK;
  const d = new Date(String(v).slice(0, 10) + 'T12:00:00');
  if (isNaN(d)) return String(v);
  try { return d.toLocaleDateString('ar-EG-u-nu-latn', { day: 'numeric', month: 'long', year: 'numeric' }); } catch (e) { return String(v); }
};
const enDate = v => {
  if (!v) return BLANK;
  const d = new Date(String(v).slice(0, 10) + 'T12:00:00');
  if (isNaN(d)) return String(v);
  try { return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }); } catch (e) { return String(v); }
};
const dt = v => (lang === 'ar' ? arDate(v) : enDate(v));
/* the letter kind is picked from a list, so it is printed in the letter's own language even when the employee
   asked for it in the other one; anything he typed himself («something else») is printed as typed */
const KINDS = [
  ['تعريف بالراتب', 'Salary certificate'], ['تعريف بالعمل', 'Employment certificate'],
  ['شهادة خبرة', 'Experience letter'], ['خطاب للبنك', 'Bank letter']
];
/* Departments and job titles can carry their English name in the sheet (HR types it once). For the values they
   never typed in both, this short list covers the usual ones so a letter never mixes the two languages. */
const DEPT_DICT = [['Finance', 'المالية'], ['Sales', 'المبيعات'], ['Marketing', 'التسويق'], ['Operation', 'التشغيل'],
  ['Operations', 'التشغيل'], ['Administration', 'الإدارة'], ['HR', 'الموارد البشرية'], ['Human Resources', 'الموارد البشرية'],
  ['IT', 'تكنولوجيا المعلومات'], ['Purchasing', 'المشتريات'], ['Accounting', 'الحسابات'], ['Customer Service', 'خدمة العملاء'],
  ['Logistics', 'اللوجستيات'], ['Maintenance', 'الصيانة'], ['Production', 'الإنتاج'], ['Legal', 'الشؤون القانونية'], ['Design', 'التصميم']];
const TITLE_DICT = [['Senior Accountant', 'محاسب أول'], ['Accountant', 'محاسب'], ['General Accountant', 'محاسب عام'],
  ['Sales Executive', 'تنفيذي مبيعات'], ['Sales Specialist', 'أخصائي مبيعات'], ['Sales Manager', 'مدير مبيعات'],
  ['Marketing Specialist', 'أخصائي تسويق'], ['Operations Coordinator', 'منسق عمليات'], ['Operation Manager', 'مدير تشغيل'],
  ['Administrator', 'إداري'], ['Admin Assistant', 'مساعد إداري'], ['HR Specialist', 'أخصائي موارد بشرية'],
  ['HR Manager', 'مدير موارد بشرية'], ['Receptionist', 'موظف استقبال'], ['Driver', 'سائق'], ['Engineer', 'مهندس'],
  ['Technician', 'فني'], ['Supervisor', 'مشرف'], ['Team Leader', 'قائد فريق'], ['General Manager', 'مدير عام'], ['Secretary', 'سكرتير']];
function pairText(pair, dict) {
  const ar = String((pair && pair.ar) || '').trim(), en = String((pair && pair.en) || '').trim();
  const known = ar && en && ar !== en;                       // the sheet carries both names
  const low = v => v.toLowerCase();
  if (lang === 'ar') {
    if (known) return ar;
    const hit = dict.filter(d => low(d[0]) === low(ar) || d[1] === ar)[0];
    return hit ? hit[1] : ar;
  }
  if (known) return en;
  const hit = dict.filter(d => d[1] === en || low(d[0]) === low(en))[0];
  return hit ? hit[0] : en;
}
const titleText = () => pairText(D && D.jobTitlePair, TITLE_DICT) || pick(D && D.jobTitle);
const deptText = () => pairText(D && D.deptPair, DEPT_DICT) || pick(D && D.department);

const kindText = v => {
  const raw = String(v || '').trim();
  if (!raw) return '';
  const hit = KINDS.filter(k => k[0] === raw || k[1] === raw)[0];
  return hit ? (lang === 'ar' ? hit[0] : hit[1]) : raw;
};
const money = n => (lang === 'ar' ? Number(n || 0).toLocaleString('en-US') + ' جنيه شهريًا' : 'EGP ' + Number(n || 0).toLocaleString('en-US') + ' per month');
function service() {
  const from = D.serviceFrom || '';
  if (!from) return '';
  const a = new Date(from + 'T12:00:00'), b = new Date((D.today || '') + 'T12:00:00');
  if (isNaN(a) || isNaN(b)) return '';
  let m = (b.getFullYear() - a.getFullYear()) * 12 + (b.getMonth() - a.getMonth());
  if (b.getDate() < a.getDate()) m -= 1;
  const y = Math.floor(m / 12), mo = m % 12;
  /* Arabic counts properly: سنة / سنتين / ٣ سنوات / ١١ سنة, and شهر / شهرين / ٩ شهور / ١١ شهر */
  const arY = n => (n === 1 ? 'سنة' : n === 2 ? 'سنتين' : n <= 10 ? n + ' سنوات' : n + ' سنة');
  const arM = n => (n === 1 ? 'شهر' : n === 2 ? 'شهرين' : n <= 10 ? n + ' شهور' : n + ' شهر');
  const arLen = !y && !mo ? 'أقل من شهر' : [y ? arY(y) : '', mo ? arM(mo) : ''].filter(Boolean).join(' و');
  const enLen = !y && !mo ? 'less than a month'
    : [y ? y + ' year' + (y > 1 ? 's' : '') : '', mo ? mo + ' month' + (mo > 1 ? 's' : '') : ''].filter(Boolean).join(' ');
  return lang === 'ar'
    ? `من ${dt(from)} حتى ${dt(issuedLastDay() || D.today)} (${arLen})`
    : `from ${dt(from)} to ${dt(issuedLastDay() || D.today)} (${enLen})`;
}

/* one tinted card, a fixed label column, one height per row, nothing wrapping onto a second line */
function card(rows) {
  const on = rows.filter(Boolean);
  if (!on.length) return '';
  return `<div class="card">${on.map(([k, v]) => `<div class="row"><span class="k">${esc(k)}</span><span class="v">${esc(pick(v))}</span></div>`).join('')}</div>`;
}

/* The signature block never floats: it is pinned to the bottom of the text area. The signature sits on the
   RIGHT and the date on the LEFT, on one baseline, with no rules above them, whatever the reading direction. */
function signBlock(who, sub) {
  const sigL = lang === 'ar' ? 'التوقيع' : 'Signature';
  const dateL = lang === 'ar' ? 'التاريخ' : 'Date';
  const sig = `<div class="side r"><div class="who">${esc(who)}</div>${sub ? `<div class="sub">${esc(sub)}</div>` : ''}<div class="space"></div><div class="cap">${esc(sigL)}</div></div>`;
  const dat = `<div class="side l"><div class="space"></div><div class="cap">${esc(dateL)}</div></div>`;
  return `<div class="sign">${lang === 'ar' ? sig + dat : dat + sig}</div>`;
}
const companyName = () => (lang === 'ar' ? D.company : (D.companyEn || D.company)) || '';
const companySign = () => signBlock(
  lang === 'ar' ? 'إدارة الموارد البشرية' : 'Human Resources Department',
  companyName()
);
const personSign = () => signBlock(
  pick(lang === 'ar' ? (D.nameAr || D.name) : (D.nameEn || D.name)),
  [titleText(), deptText()].join(' — ')
);

function build() {
  const ar = lang === 'ar';
  const L = {
    date: ar ? 'التاريخ' : 'Date',
    greeting: ar ? 'تحية طيبة وبعد،' : 'Dear Sir/Madam,',
    subject: ar ? 'الموضوع' : 'Subject',
    close: ar ? 'وتفضلوا بقبول فائق الاحترام،' : 'Yours sincerely,',
    name: ar ? 'الاسم' : 'Name', code: ar ? 'كود الموظف' : 'Employee code',
    title: ar ? 'الوظيفة' : 'Job title', dept: ar ? 'القسم' : 'Department',
    hire: ar ? 'تاريخ التعيين' : 'Hire date', nid: ar ? 'الرقم القومي' : 'National ID',
    phone: ar ? 'رقم الهاتف' : 'Phone', lastDay: ar ? 'آخر يوم عمل' : 'Last working day',
    approved: ar ? 'تاريخ القبول' : 'Approval date',
    salary: ar ? 'الراتب الشهري' : 'Monthly salary', service: ar ? 'مدة الخدمة' : 'Service period',
    purpose: ar ? 'الغرض من الخطاب' : 'Purpose of letter'
  };
  const nm = ar ? (D.nameAr || D.name) : (D.nameEn || D.name);
  const jobT = titleText(), depT = deptText();
  const issued = issuedOf();
  const opts = (issued && issued.opts) || {};
  const subject = type === 'HrLetter'
    ? (payload.subject || (issued && issued.subject) || '')
    : (mode === 'issued' ? (ar ? 'قبول طلب الاستقالة' : 'Acceptance of resignation') : (ar ? 'استقالة' : 'Resignation'));
  const lastDay = (issued && issued.lastDay) || payload.lastDay || '';
  /* HR writes their own note; when it is just the standard sentence in the other language it is not printed a
     second time next to the letter's own sentence */
  const STD_NOTE = ['وقد أُعطي هذا الخطاب بناءً على طلبه، ودون أدنى مسؤولية على الشركة تجاه الغرض المذكور.',
    'This letter is issued at his request and the company bears no responsibility towards the stated purpose.'];
  const noteTxt = String(opts.note || '').trim();

  let h = '', body = '', sign = personSign(), rows = [];
  if (mode === 'issued' && type === 'Resignation') {
    h = ar ? 'خطاب قبول استقالة' : 'Resignation Acceptance Letter';
    body = ar
      ? `<p>بالإشارة إلى طلب الاستقالة المقدم من سيادتكم بتاريخ ${dt(issued ? issued.at : D.today)}، والمُعتمد من الإدارة المختصة، نود إفادتكم بأن الشركة <b>توافق على طلب الاستقالة</b>، وأن آخر يوم عمل لكم هو <b>${dt(lastDay)}</b>.</p>
         <p>ونرجو التكرم بتسليم العهدة والمستندات الخاصة بالعمل وإتمام إجراءات التسليم قبل هذا التاريخ، على أن تُصرف المستحقات وفقًا للوائح الشركة.</p>
         <p>نشكركم على الفترة التي قضيتموها معنا، ونتمنى لكم التوفيق في خطواتكم القادمة.</p>`
      : `<p>With reference to the resignation request you submitted on ${dt(issued ? issued.at : D.today)} and approved by the authorised management, we would like to inform you that the company <b>accepts your resignation</b>. Your last working day will be <b>${dt(lastDay)}</b>.</p>
         <p>Kindly hand over all company property and documents and complete the clearance procedures before that date; your dues will be settled in accordance with the company's regulations.</p>
         <p>We thank you for your time with the company and wish you every success in your next steps.</p>`;
    rows = [[L.name, nm], [L.code, D.code], [L.title, jobT], [L.dept, depT], [L.lastDay, dt(lastDay)], [L.approved, issued ? dt(issued.at) : '']];
    sign = companySign();
  } else if (mode === 'issued' && type === 'HrLetter') {
    h = ar ? 'خطاب إلى من يهمه الأمر' : 'To Whom It May Concern';
    body = ar
      ? `<p>نفيد سيادتكم بأن السيد/ <b>${esc(pick(nm))}</b>، كود الموظف <b>${esc(pick(D.code))}</b>، يعمل لدينا بوظيفة <b>${esc(jobT)}</b> بقسم <b>${esc(depT)}</b> منذ <b>${dt(D.serviceFrom)}</b>، وهو على رأس العمل حتى تاريخه.</p>
         <p>${esc(noteTxt || STD_NOTE[0])}</p>`
      : `<p>This is to certify that Mr. <b>${esc(pick(nm))}</b>, employee code <b>${esc(pick(D.code))}</b>, has been employed with us as <b>${esc(jobT)}</b> in the <b>${esc(depT)}</b> department since <b>${dt(D.serviceFrom)}</b>, and remains in service as of the date of this letter.</p>
         <p>${esc(noteTxt || STD_NOTE[1])}</p>`;
    rows = [
      opts.salary ? [L.salary, D.salary ? money(D.salary) : ''] : null,
      opts.service ? [L.service, service()] : null,
      opts.purpose ? [L.purpose, kindText(subject)] : null,
      opts.nid ? [L.nid, D.nationalId] : null,
      [L.code, D.code]
    ];
    sign = companySign();
  } else if (type === 'Resignation') {
    h = ar ? 'خطاب استقالة' : 'Resignation Letter';
    body = ar
      ? `<p>أنا الموقع أدناه <b>${esc(pick(nm))}</b>، كود الموظف <b>${esc(pick(D.code))}</b>، أعمل بوظيفة <b>${esc(jobT)}</b> بقسم <b>${esc(depT)}</b>، وتاريخ تعييني بالشركة ${dt(D.serviceFrom)}.</p>
         <p>أتقدّم إلى سيادتكم بطلب الاستقالة من وظيفتي بالشركة، ويكون آخر يوم عمل لي هو <b>${dt(lastDay)}</b>، وألتزم بتسليم العهدة والمستندات الخاصة بالعمل وإتمام إجراءات التسليم قبل هذا التاريخ.</p>
         ${payload.reason ? `<p>سبب الاستقالة: ${esc(payload.reason)}</p>` : ''}`
      : `<p>I, the undersigned <b>${esc(pick(nm))}</b>, employee code <b>${esc(pick(D.code))}</b>, working as <b>${esc(jobT)}</b> in the <b>${esc(depT)}</b> department, and employed by the company since ${dt(D.serviceFrom)}, hereby submit my resignation from my position.</p>
         <p>My last working day will be <b>${dt(lastDay)}</b>. I will hand over all company property and documents and complete the clearance procedures before that date.</p>
         ${payload.reason ? `<p>Reason for resignation: ${esc(payload.reason)}</p>` : ''}`;
    rows = [[L.name, nm], [L.code, D.code], [L.title, jobT], [L.dept, depT], [L.hire, dt(D.serviceFrom)], [L.nid, D.nationalId], [L.phone, D.mobile]];
  } else {
    h = ar ? 'خطاب إلى من يهمه الأمر' : 'To Whom It May Concern';
    body = ar
      ? `<p>أنا الموقع أدناه <b>${esc(pick(nm))}</b>، كود الموظف <b>${esc(pick(D.code))}</b>، أعمل بوظيفة <b>${esc(jobT)}</b> بقسم <b>${esc(depT)}</b> بالشركة.</p>
         ${payload.notes ? `<p>${esc(payload.notes)}</p>` : ''}
         <p>وأرجو من سيادتكم التكرم بالنظر في طلبي ومساعدتي فيه، ولكم جزيل الشكر.</p>`
      : `<p>I, the undersigned <b>${esc(pick(nm))}</b>, employee code <b>${esc(pick(D.code))}</b>, working as <b>${esc(jobT)}</b> in the <b>${esc(depT)}</b> department of the company.</p>
         ${payload.notes ? `<p>${esc(payload.notes)}</p>` : ''}
         <p>I would appreciate your kind consideration of my request. Thank you.</p>`;
    rows = [[L.name, nm], [L.code, D.code], [L.title, jobT], [L.dept, depT], [L.hire, dt(D.serviceFrom)], [L.nid, D.nationalId], [L.phone, D.mobile]];
    sign = companySign();
  }

  const co = companyName();
  const withCo = base => co ? base + ' — ' + co : base;                  // an unset brand name is left out, never printed as a placeholder
  const to = mode === 'issued' && type === 'Resignation'
    ? (ar ? `السيد/ ${pick(nm)} — كود الموظف ${pick(D.code)}` : `Mr. ${pick(nm)} — Employee code ${pick(D.code)}`)
    : (type === 'Resignation'
      ? withCo(ar ? 'السيد/ مدير الموارد البشرية' : 'The Human Resources Manager')
      : '');                                   // «إلى من يهمه الأمر» is already the heading; printing it twice is noise

  /* the HR letter carries the subject in its heading block and the data in the card, so no second subject line */
  const showSubj = type === 'Resignation';
  return `<div class="sheet">
    <img class="bg" src="letterhead.png" alt="">
    <div class="body ${ar ? 'ar' : 'en'}">
      <div class="h">${esc(h)}</div><div class="hr"></div>
      <div class="date">${esc(L.date)}: ${esc(dt(D.today))}</div>
      ${to ? `<div class="to">${esc(to)}</div>` : ''}
      <div class="greet">${esc(L.greeting)}</div>
      ${showSubj ? `<div class="subj">${esc(L.subject)}: ${esc(pick(kindText(subject)))}</div>` : ''}
      ${card(rows)}
      ${body}
      <p>${esc(L.close)}</p>
      ${sign}
      <div class="stamp">${esc(ar ? 'هذه الورقة غير سارية بدون ختم الشركة' : 'This document is not valid without the company stamp')}</div>
    </div>
  </div>`;
}

function paint() {
  if (!D) return;
  $('#sheetWrap').innerHTML = build();
  document.documentElement.lang = lang; document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
  $$('.lang-btn').forEach(b => b.classList.toggle('on', b.dataset.lang === lang));
  document.title = (type === 'Resignation' ? (mode === 'issued' ? (lang === 'ar' ? 'خطاب قبول استقالة' : 'Resignation acceptance') : (lang === 'ar' ? 'خطاب استقالة' : 'Resignation letter'))
    : (lang === 'ar' ? 'خطاب إلى من يهمه الأمر' : 'To whom it may concern')) + ' | ' + (D.company || 'JMG');
}

A.boot({
  page: 'letter',
  roles: ['Employee', 'TeamLead', 'SubManager', 'Manager', 'HR'],
  async onReady() {
    try { D = await call('myLetter', {}); }
    catch (e) { $('#sheetWrap').innerHTML = `<p class="err-line" style="display:block">${esc(errMsg(e))}</p>`; return; }
    if (!lang) lang = (D.langs && D.langs[langKey()]) || A.State.lang || 'ar';   // the language HR saved for this letter type
    paint();
    $$('.lang-btn').forEach(b => b.addEventListener('click', () => { lang = b.dataset.lang; paint(); }));
    $('#prBtn').addEventListener('click', () => window.print());
    $('#pdfBtn').addEventListener('click', () => { toast(t('pdf_hint')); setTimeout(() => window.print(), 300); });
    $('#backBtn').addEventListener('click', () => { if (history.length > 1) history.back(); else location.replace('employee.html'); });
  }
});
})();
