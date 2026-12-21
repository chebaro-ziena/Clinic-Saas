import { dashboardAr } from "./dashboard-ar";
import type { Messages } from "./en";
import { arErrorPatterns, arDashboardErrors } from "./errors-ar";

export const ar: Messages = {
  meta: {
    title: "ClinicSaas",
    description: "حجز المواعيد عبر الإنترنت للعيادات",
    bookTitle: (clinic) => `احجز موعداً، ${clinic}`,
    bookDescription: (clinic, doctors) =>
      doctors
        ? `احجز عبر الإنترنت في ${clinic} مع ${doctors}. اختر الخدمة ووقتاً متاحاً.`
        : `احجز عبر الإنترنت في ${clinic}. اختر الخدمة ووقتاً متاحاً.`,
    clinicNotFound: "العيادة غير موجودة",
    booked: "تم تأكيد الحجز",
    portal: "مواعيدي",
    reschedule: "تغيير موعد",
  },
  common: {
    language: "اللغة",
    signOut: "تسجيل الخروج",
    goHome: "الصفحة الرئيسية",
    tryAgain: "حاول مرة أخرى",
    errorTitle: "حدث خطأ ما",
    errorBody: "يرجى المحاولة مرة أخرى. إذا استمرت المشكلة، تواصل مع الدعم.",
    minutes: (count) => `${count} دقيقة`,
  },
  status: {
    PENDING: "قيد الانتظار",
    CONFIRMED: "مؤكد",
    COMPLETED: "مكتمل",
    NO_SHOW: "لم يحضر",
    CANCELLED: "ملغى",
  },
  nav: {
    label: "لوحة التحكم",
    overview: "نظرة عامة",
    appointments: "المواعيد",
    analytics: "الإحصاءات",
    patients: "المرضى",
    doctors: "الأطباء",
    services: "الخدمات",
    availability: "أوقات العمل",
    team: "الفريق",
    billing: "الفوترة",
    settings: "الإعدادات",
    audit: "سجل التغييرات",
  },
  home: {
    title: "الحجز عبر الإنترنت لعيادتك",
    lead: "انشر أوقاتك المتاحة ودع المرضى يحجزون المواعيد الشاغرة في ثوانٍ.",
    cta: "ابدأ الآن",
    myAppointments: "مواعيدي",
    scrollHint: "مرّر للاستكشاف",
    showcaseLabel: "كيف يعمل ClinicSaas",
    steps: [
      {
        title: "استقبال هادئ",
        body: "يحجز المرضى المواعيد الشاغرة عبر الإنترنت ليلًا ونهارًا، فيتفرّغ موظفو الاستقبال لمن في العيادة.",
        alt: "استقبال عيادة حديثة بمكتب من الرخام ومنطقة انتظار",
      },
      {
        title: "يومك كاملًا في لمحة",
        body: "جداول جميع الأطباء وحالة المواعيد وسجلّ المرضى في لوحة تحكم واحدة.",
        alt: "حاسوب محمول يعرض لوحة جدول المرضى في ClinicSaas",
      },
      {
        title: "اعرف أداء عيادتك",
        body: "الحجوزات والإلغاءات وساعات الذروة، لتخطّط للموظفين والمواعيد بثقة.",
        alt: "تقرير مطبوع لتحليلات أداء العيادة",
      },
    ],
    finalTitle: "جاهزون متى شئت",
    finalLead: "ابدأ تجربة مجانية لمدة 14 يومًا دون بطاقة.",
    signIn: "تسجيل الدخول",
  },
  signIn: {
    title: "تسجيل الدخول",
    description: "تدير العيادات جداولها، ويطّلع المرضى على حجوزاتهم.",
    email: "البريد الإلكتروني",
    magicLink: "أرسل رابط الدخول",
    google: "المتابعة باستخدام Google",
    noProvider:
      "لم يتم إعداد أي وسيلة لتسجيل الدخول. اضبط AUTH_GOOGLE_* أو AUTH_RESEND_KEY في ملف .env.",
  },
  booking: {
    notAccepting:
      "هذه العيادة لا تستقبل الحجوزات عبر الإنترنت حالياً. يرجى التواصل مع العيادة مباشرة.",
    noServices: "لا توجد لدى هذه العيادة خدمات متاحة للحجز عبر الإنترنت بعد.",
    chooseService: "اختر الخدمة",
    chooseDoctor: "اختر الطبيب",
    pickTime: "اختر اليوم والوقت",
    yourDetails: "بياناتك",
    timezoneNote: (timeZone) => `الأوقات معروضة بتوقيت العيادة (${timeZone}).`,
    days: "الأيام",
    noTimes: (date) => `لا توجد أوقات متاحة يوم ${date}. جرّب يوماً آخر.`,
    freeTimes: (date) => `الأوقات المتاحة يوم ${date}`,
    summary: (service, doctor, when) => `${service} مع ${doctor}، ${when}`,
    form: {
      name: "الاسم الكامل",
      email: "البريد الإلكتروني",
      phone: "رقم الهاتف (اختياري)",
      notes: "هل هناك ما يجب أن تعرفه العيادة؟ (اختياري)",
      submit: "تأكيد الحجز",
      pending: "جارٍ الحجز…",
    },
    loadError: "تعذّر تحميل صفحة الحجز. يرجى المحاولة مرة أخرى.",
    notFoundTitle: "العيادة غير موجودة",
    notFoundBody: "تحقق من رابط الحجز الذي وصلك من العيادة.",
  },
  booked: {
    title: "تم حجز موعدك",
    description: "أرسلنا تأكيداً مع دعوة تقويم إلى بريدك الإلكتروني.",
    clinic: "العيادة",
    service: "الخدمة",
    with: "مع",
    when: "الموعد",
    where: "العنوان",
    changeBefore: "تحتاج إلى تغييره؟ سجّل الدخول إلى",
    changeLink: "مواعيدي",
    changeAfter: (hours) =>
      `بالبريد الإلكتروني الذي حجزت به لإلغاء الموعد أو تغييره، حتى ${hours} ساعة قبل موعده.`,
    again: "احجز موعداً آخر",
  },
  portal: {
    title: "مواعيدي",
    description: (email, hours) =>
      `المواعيد المحجوزة بالبريد ${email}. يمكنك الإلغاء أو تغيير الموعد عبر الإنترنت حتى ${hours} ساعة قبله، وبعد ذلك يرجى الاتصال بالعيادة.`,
    moved: "تم نقل موعدك. أرسلنا إليك الموعد الجديد بالبريد الإلكتروني.",
    upcoming: "المواعيد القادمة",
    noUpcoming: (email) =>
      `لا توجد مواعيد قادمة. تظهر المواعيد هنا عندما تحجز بالبريد ${email}.`,
    past: "السابقة والملغاة",
    reschedule: "تغيير الموعد",
    bookAgain: "احجز مجدداً",
    cancel: "إلغاء",
    cancelling: "جارٍ الإلغاء…",
    cancelConfirm: (label) => `هل تريد إلغاء ${label}؟ لا يمكن التراجع عن ذلك.`,
    cancelLabel: (service, when) => `${service} في ${when}`,
    back: "العودة إلى مواعيدي",
    rescheduleTitle: (service) => `تغيير موعد ${service}`,
    rescheduleNow: (when, doctor, clinic, tz) =>
      `الموعد الحالي: ${when} مع ${doctor} في ${clinic}. الأوقات بتوقيت ${tz}.`,
    noTimesDay: "لا توجد أوقات متاحة في هذا اليوم. جرّب يوماً آخر.",
    times: "الأوقات",
    moveTo: (when) => `النقل إلى ${when}`,
    moving: "جارٍ النقل…",
    loadError: "تعذّر تحميل مواعيدك. يرجى المحاولة مرة أخرى.",
  },
  errors: {
    "Please fix the highlighted fields.": "يرجى تصحيح الحقول المحددة.",
    "Pick a service.": "اختر خدمة.",
    "Pick a doctor.": "اختر طبيباً.",
    "Pick a time.": "اختر وقتاً.",
    "Pick a valid date.": "اختر تاريخاً صحيحاً.",
    "At least 2 characters.": "حرفان على الأقل.",
    "Enter a valid email.": "أدخل بريداً إلكترونياً صحيحاً.",
    "Use digits, spaces and + ( ) - only.":
      "استخدم الأرقام والمسافات و + ( ) - فقط.",
    "Please reload the page and try again.":
      "يرجى إعادة تحميل الصفحة والمحاولة مرة أخرى.",
    "Sorry, that time was just taken. Please pick another slot.":
      "عذراً، تم حجز هذا الوقت للتو. يرجى اختيار وقت آخر.",
    "This clinic isn't taking online bookings right now.":
      "هذه العيادة لا تستقبل الحجوزات عبر الإنترنت حالياً.",
    "This clinic is not taking bookings.": "هذه العيادة لا تستقبل الحجوزات.",
    "This service is no longer available.": "هذه الخدمة لم تعد متاحة.",
    "This doctor is no longer taking bookings.":
      "هذا الطبيب لم يعد يستقبل الحجوزات.",
    "This appointment no longer exists.": "هذا الموعد لم يعد موجوداً.",
    "Appointment cancelled. The clinic has been told.":
      "تم إلغاء الموعد وإبلاغ العيادة.",
    "Pick a time and try again.": "اختر وقتاً وحاول مرة أخرى.",
    "That time was just taken. Please pick another one.":
      "تم حجز هذا الوقت للتو. يرجى اختيار وقت آخر.",
    "It's less than 24 hours until this appointment. Please call the clinic to change it.":
      "بقي أقل من 24 ساعة على هذا الموعد. يرجى الاتصال بالعيادة لتغييره.",
    "This appointment was just changed. Reload the page and try again.":
      "تم تغيير هذا الموعد للتو. أعد تحميل الصفحة وحاول مرة أخرى.",
    "This appointment can't be moved anymore.":
      "لم يعد بالإمكان نقل هذا الموعد.",
    "Pick a different time.": "اختر وقتاً مختلفاً.",
    "This service can't be booked online anymore. Please call the clinic.":
      "لم يعد بالإمكان حجز هذه الخدمة عبر الإنترنت. يرجى الاتصال بالعيادة.",
    ...arDashboardErrors,
  },
  errorPatterns: arErrorPatterns,
  dash: dashboardAr,
};
