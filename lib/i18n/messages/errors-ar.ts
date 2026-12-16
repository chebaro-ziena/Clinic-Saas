import type { MessagePattern } from "./en";

/** Dashboard server messages (actions, services, schemas) by their English text. */
export const arDashboardErrors: Record<string, string> = {
  "Your clinic has no doctor profile.": "لا يوجد ملف طبيب في عيادتك.",
  "Someone else just changed this appointment. Reload and try again.":
    "قام شخص آخر بتغيير هذا الموعد للتو. أعد تحميل الصفحة وحاول مرة أخرى.",
  "You can only change your own appointments.": "يمكنك تغيير مواعيدك فقط.",
  "This appointment hasn't started yet.": "لم يبدأ هذا الموعد بعد.",
  "You can't change this doctor's schedule.": "لا يمكنك تغيير جدول هذا الطبيب.",
  "Not found.": "غير موجود.",
  "Invalid schedule.": "جدول غير صالح.",
  "Working hours saved.": "تم حفظ أوقات العمل.",
  "Time off added.": "تمت إضافة الإجازة.",
  "Time off removed.": "تمت إزالة الإجازة.",
  "Choose a date and time.": "اختر التاريخ والوقت.",
  "End must be after start.": "يجب أن تكون النهاية بعد البداية.",
  "Billing isn't set up on this server yet (Stripe keys and prices are missing).":
    "لم يتم إعداد الفوترة على هذا الخادم بعد (مفاتيح Stripe والأسعار غير موجودة).",
  "Couldn't reach Stripe. Try again in a moment.":
    "تعذّر الاتصال بـ Stripe. حاول مرة أخرى بعد قليل.",
  "Pick a plan and try again.": "اختر خطة وحاول مرة أخرى.",
  "You already have a subscription. Use Manage billing to change plans.":
    "لديك اشتراك بالفعل. استخدم «إدارة الفوترة» لتغيير الخطة.",
  "Choose a plan first.": "اختر خطة أولاً.",
  "Pick a plan.": "اختر خطة.",
  "Stripe returned no checkout URL.": "لم يُرجع Stripe رابط الدفع.",
  "This address is already taken.": "هذا العنوان مستخدم بالفعل.",
  "Clinic settings saved.": "تم حفظ إعدادات العيادة.",
  "At least 3 characters.": "3 أحرف على الأقل.",
  "At most 40 characters.": "40 حرفاً على الأكثر.",
  "Use lowercase letters, numbers and dashes.":
    "استخدم أحرفاً إنجليزية صغيرة وأرقاماً وشرطات.",
  "This address is reserved.": "هذا العنوان محجوز.",
  "Choose a valid timezone.": "اختر منطقة زمنية صحيحة.",
  "This doctor no longer exists.": "هذا الطبيب لم يعد موجوداً.",
  "Doctor updated.": "تم تحديث الطبيب.",
  "Doctor removed from booking.": "تمت إزالة الطبيب من الحجز.",
  "A clinic needs at least one doctor.":
    "تحتاج العيادة إلى طبيب واحد على الأقل.",
  "This service no longer exists.": "هذه الخدمة لم تعد موجودة.",
  "Service updated.": "تم تحديث الخدمة.",
  "Service is now bookable.": "أصبحت الخدمة متاحة للحجز.",
  "Service hidden from booking.": "تم إخفاء الخدمة من الحجز.",
  "Service deleted.": "تم حذف الخدمة.",
  "Enter a price like 25 or 25.50.": "أدخل سعراً مثل 25 أو 25.50.",
  "At least 5 minutes.": "5 دقائق على الأقل.",
  "At most 8 hours.": "8 ساعات على الأكثر.",
  "Use steps of 5 minutes.": "استخدم مضاعفات 5 دقائق.",
  "The invite was saved but the email failed. Use Resend to try again.":
    "تم حفظ الدعوة لكن فشل إرسال البريد. استخدم «إعادة الإرسال» للمحاولة مجدداً.",
  "This invitation no longer exists.": "هذه الدعوة لم تعد موجودة.",
  "Invitation revoked. Its link no longer works.":
    "تم إلغاء الدعوة. لم يعد رابطها يعمل.",
  "A clinic needs at least one owner. Make someone else an owner first.":
    "تحتاج العيادة إلى مالك واحد على الأقل. اجعل شخصاً آخر مالكاً أولاً.",
  "This member is no longer on the team.": "هذا العضو لم يعد في الفريق.",
  "Pick a valid role.": "اختر دوراً صحيحاً.",
  "Removed from the team.": "تمت الإزالة من الفريق.",
  "This invitation link is not valid.": "رابط الدعوة هذا غير صالح.",
  "This invitation has expired. Ask for a new one.":
    "انتهت صلاحية هذه الدعوة. اطلب دعوة جديدة.",
  "This invitation was revoked.": "تم إلغاء هذه الدعوة.",
  "This invitation was already used.": "تم استخدام هذه الدعوة مسبقاً.",
  "This invitation is for a different email address. Sign in with that address.":
    "هذه الدعوة موجهة إلى بريد إلكتروني آخر. سجّل الدخول بذلك العنوان.",
  "Pick a role.": "اختر دوراً.",
  "Invalid invitation link.": "رابط دعوة غير صالح.",
  "This time slot is no longer available.": "هذا الوقت لم يعد متاحاً.",
};

/** English status/role words as they appear inside server messages. */
const STATUS_WORDS: Record<string, string> = {
  pending: "قيد الانتظار",
  confirmed: "مؤكد",
  completed: "مكتمل",
  "no-show": "لم يحضر",
  cancelled: "ملغى",
};
const ROLE_WORDS: Record<string, string> = {
  owner: "مالك",
  doctor: "طبيب",
  staff: "موظف",
};
const DAY_WORDS: Record<string, string> = {
  Sunday: "الأحد",
  Monday: "الاثنين",
  Tuesday: "الثلاثاء",
  Wednesday: "الأربعاء",
  Thursday: "الخميس",
  Friday: "الجمعة",
  Saturday: "السبت",
};

const word = (words: Record<string, string>, value = "") =>
  words[value.toLowerCase()] ?? words[value] ?? value;

export const arErrorPatterns: MessagePattern[] = [
  {
    pattern: /^Marked as (.+)\.$/,
    translate: ([, status]) => `تم التحديد كـ «${word(STATUS_WORDS, status)}».`,
  },
  {
    pattern: /^Already (.+)\.$/,
    translate: ([, status]) => `الحالة «${word(STATUS_WORDS, status)}» بالفعل.`,
  },
  {
    pattern: /^A (.+) appointment can't become (.+)\.$/,
    translate: ([, from, to]) =>
      `لا يمكن تحويل موعد «${word(STATUS_WORDS, from)}» إلى «${word(STATUS_WORDS, to)}».`,
  },
  {
    pattern: /^(.+) added\. Set their working hours so patients can book\.$/,
    translate: ([, name]) =>
      `تمت إضافة ${name}. حدد أوقات عمله ليتمكن المرضى من الحجز.`,
  },
  {
    pattern:
      /^This doctor still has (\d+) upcoming appointments?\. Cancel them first\.$/,
    translate: ([, count]) =>
      `لا يزال لدى هذا الطبيب مواعيد قادمة (${count}). ألغِها أولاً.`,
  },
  {
    pattern: /^"(.+)" added\.$/,
    translate: ([, name]) => `تمت إضافة «${name}».`,
  },
  {
    pattern: /^Invitation sent to (.+)\.$/,
    translate: ([, email]) => `تم إرسال الدعوة إلى ${email}.`,
  },
  {
    pattern: /^Sent a new link to (.+)\.$/,
    translate: ([, email]) => `تم إرسال رابط جديد إلى ${email}.`,
  },
  {
    pattern: /^(.+) is already on your team\.$/,
    translate: ([, email]) => `${email} موجود في فريقك بالفعل.`,
  },
  {
    pattern: /^Role changed to (.+)\.$/,
    translate: ([, role]) => `تم تغيير الدور إلى ${word(ROLE_WORDS, role)}.`,
  },
  {
    pattern:
      /^The (.+) plan includes (\d+) doctors?\. Upgrade on the Billing page to add more\.$/,
    translate: ([, plan, count]) =>
      `تتضمن خطة ${plan} عدد ${count} من الأطباء. رقِّ خطتك من صفحة الفوترة لإضافة المزيد.`,
  },
  {
    pattern:
      /^The (.+) plan includes (\d+) team members \(pending invites count\)\. Upgrade on the Billing page to add more\.$/,
    translate: ([, plan, count]) =>
      `تتضمن خطة ${plan} عدد ${count} من أعضاء الفريق (تُحتسب الدعوات المعلّقة). رقِّ خطتك من صفحة الفوترة لإضافة المزيد.`,
  },
  {
    pattern: /^(\w+): times must be within the day\.$/,
    translate: ([, day]) =>
      `${word(DAY_WORDS, day)}: يجب أن تكون الأوقات ضمن اليوم.`,
  },
  {
    pattern: /^(\w+): (\d\d:\d\d) to (\d\d:\d\d) must end after it starts\.$/,
    translate: ([, day, from, to]) =>
      `${word(DAY_WORDS, day)}: الفترة من ${from} إلى ${to} يجب أن تنتهي بعد بدايتها.`,
  },
  {
    pattern:
      /^(\w+): (\d\d:\d\d) to (\d\d:\d\d) overlaps (\d\d:\d\d) to (\d\d:\d\d)\.$/,
    translate: ([, day, a, b, c, d]) =>
      `${word(DAY_WORDS, day)}: الفترة من ${a} إلى ${b} تتداخل مع الفترة من ${c} إلى ${d}.`,
  },
];
