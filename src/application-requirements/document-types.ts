import { LocalizedLabel } from '../admissions/document-kinds';

export interface DocumentType {
  code: string;
  label: LocalizedLabel;
}

export interface DocumentTypeGroup {
  code: string;
  label: LocalizedLabel;
  types: DocumentType[];
}

const type = (
  code: string,
  en: string,
  ru: string,
  uz: string,
): DocumentType => ({ code, label: { en, ru, uz } });

/**
 * The files the CRM team can ask an applicant for, by name. A requirement keeps
 * the code, so the applicant reads the name in their own language; anything not
 * listed is typed by hand. Codes are stored: rename labels, never codes.
 */
export const DOCUMENT_TYPE_GROUPS: DocumentTypeGroup[] = [
  {
    code: 'identity',
    label: {
      en: 'Identity and personal',
      ru: 'Личные документы',
      uz: 'Shaxsiy hujjatlar',
    },
    types: [
      type(
        'PASSPORT',
        'International passport',
        'Загранпаспорт',
        'Xorijga chiqish pasporti',
      ),
      type(
        'NATIONAL_ID',
        'National ID card',
        'ID-карта (внутренний паспорт)',
        'ID karta (ichki pasport)',
      ),
      type(
        'PHOTO',
        'Passport-size photo',
        'Фото паспортного формата',
        'Pasport o‘lchamidagi foto',
      ),
      type(
        'BIRTH_CERTIFICATE',
        'Birth certificate',
        'Свидетельство о рождении',
        'Tug‘ilganlik haqida guvohnoma',
      ),
      type(
        'PARENT_PASSPORT',
        'Parent’s or guardian’s passport',
        'Паспорт родителя или опекуна',
        'Ota-ona yoki vasiy pasporti',
      ),
      type(
        'PARENTAL_CONSENT',
        'Parental consent',
        'Согласие родителей',
        'Ota-ona roziligi',
      ),
      type(
        'GUARDIANSHIP',
        'Guardianship document',
        'Документ об опекунстве',
        'Vasiylik hujjati',
      ),
      type(
        'FAMILY_CERTIFICATE',
        'Family composition certificate',
        'Справка о составе семьи',
        'Oila tarkibi haqida ma’lumotnoma',
      ),
      type(
        'MARRIAGE_CERTIFICATE',
        'Marriage certificate',
        'Свидетельство о браке',
        'Nikoh haqida guvohnoma',
      ),
      type(
        'NAME_CHANGE',
        'Name change certificate',
        'Свидетельство о смене имени',
        'Ism o‘zgargani haqida guvohnoma',
      ),
      type(
        'RESIDENCE_PROOF',
        'Proof of address',
        'Подтверждение адреса',
        'Yashash manzili tasdig‘i',
      ),
      type(
        'MILITARY_DOCUMENT',
        'Military service document',
        'Военный билет или приписное',
        'Harbiy hisob hujjati',
      ),
      type(
        'POLICE_CLEARANCE',
        'Police clearance (no criminal record)',
        'Справка о несудимости',
        'Sudlanmaganlik haqida ma’lumotnoma',
      ),
    ],
  },
  {
    code: 'education',
    label: { en: 'Education', ru: 'Образование', uz: 'Ta’lim' },
    types: [
      type(
        'HIGH_SCHOOL_TRANSCRIPT',
        'High school transcript',
        'Табель оценок школы',
        'Maktab baholari tabeli',
      ),
      type(
        'HIGH_SCHOOL_DIPLOMA',
        'High school certificate (diploma)',
        'Школьный аттестат',
        'Maktab attestati',
      ),
      type(
        'LYCEUM_COLLEGE_DIPLOMA',
        'Lyceum or college diploma',
        'Диплом лицея или колледжа',
        'Litsey yoki kollej diplomi',
      ),
      type(
        'PREDICTED_GRADES',
        'Predicted grades',
        'Прогнозируемые оценки',
        'Kutilayotgan baholar',
      ),
      type(
        'FOUNDATION_CERTIFICATE',
        'Foundation or preparatory year certificate',
        'Сертификат Foundation или подготовительного курса',
        'Foundation yoki tayyorlov kursi sertifikati',
      ),
      type(
        'BACHELOR_TRANSCRIPT',
        'Bachelor’s transcript',
        'Приложение к диплому бакалавра',
        'Bakalavr diplomi ilovasi',
      ),
      type(
        'BACHELOR_DIPLOMA',
        'Bachelor’s diploma',
        'Диплом бакалавра',
        'Bakalavr diplomi',
      ),
      type(
        'MASTER_TRANSCRIPT',
        'Master’s transcript',
        'Приложение к диплому магистра',
        'Magistr diplomi ilovasi',
      ),
      type(
        'MASTER_DIPLOMA',
        'Master’s diploma',
        'Диплом магистра',
        'Magistr diplomi',
      ),
      type(
        'PHD_DIPLOMA',
        'Doctoral (PhD) diploma',
        'Диплом доктора (PhD)',
        'Doktorlik (PhD) diplomi',
      ),
      type(
        'ENROLLMENT_CERTIFICATE',
        'Certificate of current study',
        'Справка с места учёбы',
        'O‘qish joyidan ma’lumotnoma',
      ),
      type(
        'GRADUATION_LETTER',
        'Expected graduation letter',
        'Справка об ожидаемом выпуске',
        'Bitirish muddati haqida xat',
      ),
      type(
        'ACADEMIC_REFERENCE',
        'Academic transfer record',
        'Академическая справка',
        'Akademik ma’lumotnoma',
      ),
      type(
        'GPA_CERTIFICATE',
        'GPA certificate',
        'Справка о среднем балле (GPA)',
        'O‘rtacha ball (GPA) ma’lumotnomasi',
      ),
      type(
        'SYLLABUS',
        'Course descriptions (syllabus)',
        'Описание курсов (силлабус)',
        'Fanlar tavsifi (sillabus)',
      ),
      type(
        'CREDENTIAL_EVALUATION',
        'Credential evaluation or recognition (WES, nostrification)',
        'Оценка или признание диплома (WES, нострификация)',
        'Diplomni baholash yoki tan olish (WES, nostrifikatsiya)',
      ),
      type(
        'PROFESSIONAL_CERTIFICATE',
        'Professional or course certificate',
        'Профессиональный сертификат или сертификат курса',
        'Kasbiy yoki kurs sertifikati',
      ),
      type(
        'AWARD',
        'Award, olympiad or achievement',
        'Награда, олимпиада, достижение',
        'Mukofot, olimpiada, yutuq',
      ),
    ],
  },
  {
    code: 'language',
    label: {
      en: 'Language certificates',
      ru: 'Языковые сертификаты',
      uz: 'Til sertifikatlari',
    },
    types: [
      type(
        'IELTS',
        'IELTS certificate',
        'Сертификат IELTS',
        'IELTS sertifikati',
      ),
      type(
        'IELTS_UKVI',
        'IELTS for UKVI certificate',
        'Сертификат IELTS for UKVI',
        'IELTS for UKVI sertifikati',
      ),
      type(
        'TOEFL',
        'TOEFL certificate',
        'Сертификат TOEFL',
        'TOEFL sertifikati',
      ),
      type(
        'DUOLINGO',
        'Duolingo English Test',
        'Duolingo English Test',
        'Duolingo English Test',
      ),
      type(
        'PTE',
        'PTE Academic certificate',
        'Сертификат PTE Academic',
        'PTE Academic sertifikati',
      ),
      type(
        'CAMBRIDGE',
        'Cambridge English certificate (FCE, CAE, CPE)',
        'Сертификат Cambridge English (FCE, CAE, CPE)',
        'Cambridge English sertifikati (FCE, CAE, CPE)',
      ),
      type(
        'CEFR',
        'National or CEFR language certificate',
        'Национальный сертификат или CEFR',
        'Milliy til sertifikati yoki CEFR',
      ),
      type(
        'TOPIK',
        'TOPIK certificate (Korean)',
        'Сертификат TOPIK (корейский)',
        'TOPIK sertifikati (koreys tili)',
      ),
      type(
        'HSK',
        'HSK certificate (Chinese)',
        'Сертификат HSK (китайский)',
        'HSK sertifikati (xitoy tili)',
      ),
      type(
        'JLPT',
        'JLPT certificate (Japanese)',
        'Сертификат JLPT (японский)',
        'JLPT sertifikati (yapon tili)',
      ),
      type(
        'GERMAN',
        'German certificate (Goethe, TestDaF, DSH, telc)',
        'Сертификат по немецкому (Goethe, TestDaF, DSH, telc)',
        'Nemis tili sertifikati (Goethe, TestDaF, DSH, telc)',
      ),
      type(
        'FRENCH',
        'French certificate (DELF, DALF, TCF)',
        'Сертификат по французскому (DELF, DALF, TCF)',
        'Fransuz tili sertifikati (DELF, DALF, TCF)',
      ),
      type(
        'ITALIAN',
        'Italian certificate (CILS, CELI)',
        'Сертификат по итальянскому (CILS, CELI)',
        'Italyan tili sertifikati (CILS, CELI)',
      ),
      type(
        'SPANISH',
        'Spanish certificate (DELE, SIELE)',
        'Сертификат по испанскому (DELE, SIELE)',
        'Ispan tili sertifikati (DELE, SIELE)',
      ),
      type(
        'TURKISH',
        'Turkish certificate (TÖMER, YÖS)',
        'Сертификат по турецкому (TÖMER, YÖS)',
        'Turk tili sertifikati (TÖMER, YÖS)',
      ),
      type(
        'RUSSIAN',
        'Russian certificate (TORFL)',
        'Сертификат по русскому (ТРКИ)',
        'Rus tili sertifikati (TRKI)',
      ),
      type(
        'MEDIUM_OF_INSTRUCTION',
        'Medium of instruction letter',
        'Справка о языке обучения (MOI)',
        'O‘qitish tili haqida ma’lumotnoma (MOI)',
      ),
    ],
  },
  {
    code: 'tests',
    label: {
      en: 'Entrance and standardized tests',
      ru: 'Вступительные и стандартизированные тесты',
      uz: 'Kirish va standart testlar',
    },
    types: [
      type('SAT', 'SAT score report', 'Результат SAT', 'SAT natijasi'),
      type('ACT', 'ACT score report', 'Результат ACT', 'ACT natijasi'),
      type('AP', 'AP exam results', 'Результаты AP', 'AP natijalari'),
      type(
        'A_LEVEL',
        'A-Level certificate',
        'Сертификат A-Level',
        'A-Level sertifikati',
      ),
      type(
        'IGCSE',
        'IGCSE certificate',
        'Сертификат IGCSE',
        'IGCSE sertifikati',
      ),
      type('IB_DIPLOMA', 'IB diploma', 'Диплом IB', 'IB diplomi'),
      type('GRE', 'GRE score report', 'Результат GRE', 'GRE natijasi'),
      type('GMAT', 'GMAT score report', 'Результат GMAT', 'GMAT natijasi'),
      type('LSAT', 'LSAT score report', 'Результат LSAT', 'LSAT natijasi'),
      type(
        'MCAT',
        'MCAT, UCAT or BMAT score report',
        'Результат MCAT, UCAT или BMAT',
        'MCAT, UCAT yoki BMAT natijasi',
      ),
      type(
        'IMAT',
        'IMAT or TOLC results',
        'Результаты IMAT или TOLC',
        'IMAT yoki TOLC natijalari',
      ),
      type(
        'NATIONAL_EXAM',
        'National exam results (DTM, UNT, ENT)',
        'Результаты госэкзамена (ДТМ, ЕНТ)',
        'Davlat imtihoni natijalari (DTM)',
      ),
      type(
        'UNIVERSITY_EXAM',
        'University entrance exam result',
        'Результат вступительного экзамена вуза',
        'Universitet kirish imtihoni natijasi',
      ),
    ],
  },
  {
    code: 'application',
    label: {
      en: 'Application documents',
      ru: 'Документы для поступления',
      uz: 'Qabul hujjatlari',
    },
    types: [
      type('CV', 'CV (résumé)', 'Резюме (CV)', 'Rezyume (CV)'),
      type(
        'MOTIVATION_LETTER',
        'Motivation letter',
        'Мотивационное письмо',
        'Motivatsion xat',
      ),
      type(
        'PERSONAL_STATEMENT',
        'Personal statement',
        'Личное эссе (Personal statement)',
        'Shaxsiy esse (Personal statement)',
      ),
      type(
        'STATEMENT_OF_PURPOSE',
        'Statement of purpose',
        'Заявление о целях (SOP)',
        'Maqsadlar bayoni (SOP)',
      ),
      type('ESSAY', 'Essay', 'Эссе', 'Esse'),
      type(
        'RECOMMENDATION_LETTER',
        'Recommendation letter',
        'Рекомендательное письмо',
        'Tavsiyanoma',
      ),
      type('STUDY_PLAN', 'Study plan', 'Учебный план', 'O‘quv rejasi'),
      type(
        'RESEARCH_PROPOSAL',
        'Research proposal',
        'План исследования',
        'Tadqiqot rejasi',
      ),
      type('PORTFOLIO', 'Portfolio', 'Портфолио', 'Portfolio'),
      type(
        'WRITING_SAMPLE',
        'Writing sample or publication',
        'Образец работы или публикация',
        'Yozma ish namunasi yoki nashr',
      ),
      type(
        'WORK_EXPERIENCE',
        'Work experience certificate',
        'Справка с места работы',
        'Ish joyidan ma’lumotnoma',
      ),
      type(
        'INTERNSHIP',
        'Internship certificate',
        'Сертификат о стажировке',
        'Amaliyot sertifikati',
      ),
      type(
        'VOLUNTEER',
        'Volunteering certificate',
        'Сертификат волонтёра',
        'Volontyorlik sertifikati',
      ),
      type(
        'APPLICATION_FORM',
        'Signed application form',
        'Подписанная анкета',
        'Imzolangan ariza shakli',
      ),
      type(
        'APPLICATION_FEE_RECEIPT',
        'Application fee receipt',
        'Квитанция об оплате заявки',
        'Ariza to‘lovi kvitansiyasi',
      ),
      type(
        'GAP_YEAR_LETTER',
        'Study gap explanation',
        'Объяснение перерыва в учёбе',
        'O‘qishdagi tanaffus izohi',
      ),
    ],
  },
  {
    code: 'finance',
    label: { en: 'Finances', ru: 'Финансы', uz: 'Moliya' },
    types: [
      type(
        'BANK_STATEMENT',
        'Bank statement',
        'Банковская выписка',
        'Bank ko‘chirmasi',
      ),
      type(
        'BANK_BALANCE',
        'Bank balance certificate',
        'Справка об остатке на счёте',
        'Hisobdagi qoldiq haqida ma’lumotnoma',
      ),
      type(
        'SPONSOR_LETTER',
        'Sponsorship letter',
        'Спонсорское письмо',
        'Homiylik xati',
      ),
      type(
        'SPONSOR_INCOME',
        'Sponsor’s income certificate',
        'Справка о доходах спонсора',
        'Homiyning daromadi haqida ma’lumotnoma',
      ),
      type(
        'SPONSOR_EMPLOYMENT',
        'Sponsor’s employment certificate',
        'Справка с работы спонсора',
        'Homiyning ish joyidan ma’lumotnoma',
      ),
      type('TAX_RETURN', 'Tax document', 'Налоговый документ', 'Soliq hujjati'),
      type(
        'PROPERTY_DOCUMENT',
        'Property ownership document',
        'Документ о собственности',
        'Mulk huquqi hujjati',
      ),
      type(
        'SCHOLARSHIP_LETTER',
        'Scholarship or grant letter',
        'Письмо о стипендии или гранте',
        'Stipendiya yoki grant xati',
      ),
      type(
        'BLOCKED_ACCOUNT',
        'Blocked account confirmation',
        'Подтверждение блокированного счёта',
        'Bloklangan hisob tasdig‘i',
      ),
      type(
        'LOAN_LETTER',
        'Education loan approval',
        'Одобрение образовательного кредита',
        'Ta’lim krediti tasdig‘i',
      ),
      type(
        'TUITION_RECEIPT',
        'Tuition payment receipt',
        'Квитанция об оплате обучения',
        'O‘qish to‘lovi kvitansiyasi',
      ),
      type(
        'DEPOSIT_RECEIPT',
        'Deposit payment receipt',
        'Квитанция об оплате депозита',
        'Depozit to‘lovi kvitansiyasi',
      ),
    ],
  },
  {
    code: 'admission',
    label: {
      en: 'Offer and enrolment',
      ru: 'Оффер и зачисление',
      uz: 'Taklif va qabul',
    },
    types: [
      type(
        'CONDITIONAL_OFFER',
        'Conditional offer letter',
        'Условный оффер',
        'Shartli taklif xati',
      ),
      type('OFFER_LETTER', 'Offer letter', 'Оффер', 'Taklif xati'),
      type(
        'SIGNED_OFFER',
        'Signed offer acceptance',
        'Подписанное согласие с оффером',
        'Imzolangan taklif roziligi',
      ),
      type(
        'ADMISSION_LETTER',
        'Admission or invitation letter',
        'Письмо о зачислении или приглашение',
        'Qabul yoki taklif xati',
      ),
      type(
        'CAS',
        'CAS statement (UK)',
        'CAS (Великобритания)',
        'CAS (Buyuk Britaniya)',
      ),
      type(
        'I20',
        'Form I-20 or DS-2019 (USA)',
        'Форма I-20 или DS-2019 (США)',
        'I-20 yoki DS-2019 shakli (AQSh)',
      ),
      type(
        'COE',
        'Certificate of eligibility or enrolment (COE)',
        'Сертификат COE',
        'COE sertifikati',
      ),
      type(
        'JW202',
        'JW201/JW202 form (China)',
        'Форма JW201/JW202 (Китай)',
        'JW201/JW202 shakli (Xitoy)',
      ),
      type(
        'CONTRACT',
        'Study contract',
        'Договор на обучение',
        'O‘qish shartnomasi',
      ),
      type(
        'SERVICE_CONTRACT',
        'Agency service contract',
        'Договор на услуги агентства',
        'Agentlik xizmatlari shartnomasi',
      ),
      type(
        'ACCOMMODATION',
        'Accommodation confirmation',
        'Подтверждение проживания',
        'Turar joy tasdig‘i',
      ),
    ],
  },
  {
    code: 'visa',
    label: { en: 'Visa and travel', ru: 'Виза и поездка', uz: 'Viza va safar' },
    types: [
      type(
        'VISA_FORM',
        'Visa application form',
        'Визовая анкета',
        'Viza anketasi',
      ),
      type(
        'VISA_FEE_RECEIPT',
        'Visa fee receipt (SEVIS, IHS)',
        'Квитанция визового сбора (SEVIS, IHS)',
        'Viza yig‘imi kvitansiyasi (SEVIS, IHS)',
      ),
      type(
        'VISA_APPOINTMENT',
        'Visa appointment confirmation',
        'Подтверждение записи в посольство',
        'Elchixonaga yozilish tasdig‘i',
      ),
      type('VISA_APPROVAL', 'Visa approval', 'Одобрение визы', 'Viza tasdig‘i'),
      type('VISA_COPY', 'Copy of the visa', 'Копия визы', 'Viza nusxasi'),
      type(
        'VISA_REFUSAL',
        'Visa refusal letter',
        'Письмо об отказе в визе',
        'Viza rad etilgani haqida xat',
      ),
      type(
        'PREVIOUS_VISAS',
        'Previous visas and travel stamps',
        'Прошлые визы и штампы',
        'Avvalgi vizalar va shtamplar',
      ),
      type(
        'RESIDENCE_PERMIT',
        'Residence permit',
        'Вид на жительство',
        'Yashash uchun ruxsatnoma',
      ),
      type(
        'TRAVEL_INSURANCE',
        'Travel insurance',
        'Туристическая страховка',
        'Sayohat sug‘urtasi',
      ),
      type('FLIGHT_TICKET', 'Flight ticket', 'Авиабилет', 'Aviabilet'),
    ],
  },
  {
    code: 'health',
    label: { en: 'Health', ru: 'Здоровье', uz: 'Sog‘liq' },
    types: [
      type(
        'MEDICAL_CERTIFICATE',
        'Medical certificate',
        'Медицинская справка',
        'Tibbiy ma’lumotnoma',
      ),
      type(
        'VACCINATION',
        'Vaccination record',
        'Сертификат о прививках',
        'Emlash sertifikati',
      ),
      type(
        'TB_TEST',
        'Tuberculosis test',
        'Тест на туберкулёз',
        'Sil kasalligi testi',
      ),
      type('HIV_TEST', 'HIV test', 'Тест на ВИЧ', 'OIV testi'),
      type(
        'HEALTH_INSURANCE',
        'Health insurance',
        'Медицинская страховка',
        'Tibbiy sug‘urta',
      ),
      type(
        'DISABILITY_DOCUMENT',
        'Disability or special needs document',
        'Документ об инвалидности или особых потребностях',
        'Nogironlik yoki alohida ehtiyojlar hujjati',
      ),
    ],
  },
  {
    code: 'legal',
    label: {
      en: 'Translations and legalization',
      ru: 'Переводы и легализация',
      uz: 'Tarjima va legalizatsiya',
    },
    types: [
      type(
        'NOTARIZED_TRANSLATION',
        'Notarized translation',
        'Нотариальный перевод',
        'Notarial tarjima',
      ),
      type('APOSTILLE', 'Apostille', 'Апостиль', 'Apostil'),
      type(
        'CONSULAR_LEGALIZATION',
        'Consular legalization',
        'Консульская легализация',
        'Konsullik legalizatsiyasi',
      ),
      type(
        'POWER_OF_ATTORNEY',
        'Power of attorney',
        'Доверенность',
        'Ishonchnoma',
      ),
    ],
  },
];

const LABELS = new Map(
  DOCUMENT_TYPE_GROUPS.flatMap((g) => g.types).map((t) => [t.code, t.label]),
);

/** The name of a listed type in every language, or null for an unknown code. */
export const documentTypeLabel = (
  code: string | null | undefined,
): LocalizedLabel | null => (code && LABELS.get(code)) || null;
