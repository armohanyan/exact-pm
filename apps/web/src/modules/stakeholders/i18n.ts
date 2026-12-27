/** Strings of the stakeholders module (namespace "stakeholders"). */
const hy = {
  title: 'Շահակիցներ',
  subtitle: 'Շահակիցների ցանկ, հարաբերության ձևը, ազդեցություն/հետաքրքրություն և հաշվետվությունների պարտավորություններ',
  add: 'Նոր շահակից', edit: 'Խմբագրել շահակցին', name: 'Անվանում / անուն', type: 'Տեսակ', customType: 'Այլ տեսակ…', customTypeName: 'Տեսակի անվանումը',
  organization: 'Կազմակերպություն', contact: 'Կոնտակտ', relationship: 'Հարաբերության ձևը', relationshipHint: 'Օր.՝ պայմանագիր, պաշտոնական գրություն, շաբաթական հանդիպում, ամսական հաշվետվություն', notes: 'Նշումներ',
  influence: 'Ազդեցություն', interest: 'Հետաքրքրություն', grid: 'Ազդեցություն / հետաքրքրություն',
  quadrants: { manage: 'Սերտ համագործակցել', satisfy: 'Պահել գոհ', inform: 'Պահել տեղեկացված', monitor: 'Հետևել' },
  types: { client: 'Պատվիրատու', contractor: 'Կապալառու', designer: 'Նախագծող', authority: 'Պետական գերատեսչություն', tech_supervisor: 'Տեխնիկական հսկող', subcontractor: 'Ենթակապալառու', supplier: 'Մատակարար', bank: 'Բանկ', other: 'Այլ' },
  reports: 'Հաշվետվություններ', addReport: 'Ավելացնել հաշվետվություն', editReport: 'Խմբագրել հաշվետվությունը', reportTitle: 'Ինչ է ներկայացվում', frequency: 'Հաճախականություն', owner: 'Պատասխանատու', nextDue: 'Հաջորդ ժամկետ',
  task: 'Առաջադրանք', reportHint: 'Հաշվետվության պարտավորությունն ավտոմատ դառնում է կրկնվող առաջադրանք՝ պատասխանատուով (Շ-3, Շ-4)', noReports: 'Հաշվետվություններ չկան',
  frequencies: { daily: 'Օրական', weekly: 'Շաբաթական', biweekly: 'Երկու շաբաթը մեկ', monthly: 'Ամսական', quarterly: 'Եռամսյակային' },
  empty: 'Շահակիցներ դեռ չկան', confirmDelete: 'Ջնջե՞լ շահակցին և նրա հաշվետվությունները', confirmDeleteReport: 'Ջնջե՞լ հաշվետվությունը (կրկնվող առաջադրանքը կչեղարկվի)',
};

type Dict = typeof hy;
type DeepStr<T> = { [K in keyof T]: T[K] extends string ? string : DeepStr<T[K]> };

const ru: DeepStr<Dict> = {
  title: 'Заинтересованные стороны',
  subtitle: 'Список сторон, форма взаимодействия, влияние/интерес и обязательства по отчётности',
  add: 'Новая сторона', edit: 'Изменить сторону', name: 'Название / имя', type: 'Тип', customType: 'Другой тип…', customTypeName: 'Название типа',
  organization: 'Организация', contact: 'Контакт', relationship: 'Форма взаимодействия', relationshipHint: 'Напр.: договор, официальное письмо, еженедельная встреча, ежемесячный отчёт', notes: 'Заметки',
  influence: 'Влияние', interest: 'Интерес', grid: 'Влияние / интерес',
  quadrants: { manage: 'Тесно работать', satisfy: 'Удовлетворять', inform: 'Информировать', monitor: 'Наблюдать' },
  types: { client: 'Заказчик', contractor: 'Подрядчик', designer: 'Проектировщик', authority: 'Госорган', tech_supervisor: 'Технический надзор', subcontractor: 'Субподрядчик', supplier: 'Поставщик', bank: 'Банк', other: 'Другое' },
  reports: 'Отчётность', addReport: 'Добавить отчёт', editReport: 'Изменить отчёт', reportTitle: 'Что предоставляется', frequency: 'Периодичность', owner: 'Ответственный', nextDue: 'Следующий срок',
  task: 'Задача', reportHint: 'Обязательство по отчётности автоматически становится повторяющейся задачей с ответственным (Շ-3, Շ-4)', noReports: 'Отчётов нет',
  frequencies: { daily: 'Ежедневно', weekly: 'Еженедельно', biweekly: 'Раз в две недели', monthly: 'Ежемесячно', quarterly: 'Ежеквартально' },
  empty: 'Сторон пока нет', confirmDelete: 'Удалить сторону и её отчёты?', confirmDeleteReport: 'Удалить отчёт (повторяющаяся задача будет отменена)?',
};

const en: DeepStr<Dict> = {
  title: 'Stakeholders',
  subtitle: 'Stakeholder register, relationship, influence/interest and reporting obligations',
  add: 'New stakeholder', edit: 'Edit stakeholder', name: 'Name', type: 'Type', customType: 'Other type…', customTypeName: 'Type name',
  organization: 'Organization', contact: 'Contact', relationship: 'Relationship', relationshipHint: 'E.g. contract, official letters, weekly meeting, monthly report', notes: 'Notes',
  influence: 'Influence', interest: 'Interest', grid: 'Influence / interest',
  quadrants: { manage: 'Manage closely', satisfy: 'Keep satisfied', inform: 'Keep informed', monitor: 'Monitor' },
  types: { client: 'Client', contractor: 'Contractor', designer: 'Designer', authority: 'Authority', tech_supervisor: 'Technical supervisor', subcontractor: 'Subcontractor', supplier: 'Supplier', bank: 'Bank', other: 'Other' },
  reports: 'Reports', addReport: 'Add report', editReport: 'Edit report', reportTitle: 'What is reported', frequency: 'Frequency', owner: 'Owner', nextDue: 'Next due',
  task: 'Task', reportHint: 'A reporting obligation automatically becomes a recurring task with an owner (Շ-3, Շ-4)', noReports: 'No reports',
  frequencies: { daily: 'Daily', weekly: 'Weekly', biweekly: 'Every two weeks', monthly: 'Monthly', quarterly: 'Quarterly' },
  empty: 'No stakeholders yet', confirmDelete: 'Delete the stakeholder and its reports?', confirmDeleteReport: 'Delete the report (its recurring task will be cancelled)?',
};

export default { hy, ru, en };
