/** Strings of the monthly act module (namespace "acts"). Print forms are trilingual (Հ-12): headings come from here. */
const hy = {
  title: 'Ամսական կատարողական',
  subtitle: 'Ամսվա վերջում կատարված ծավալներից ձևավորվում է կատարողականը, որն ուժի մեջ է մտնում ստուգումից և հաստատումից հետո',
  list: { new: 'Նոր ակտ', no: '№', period: 'Ամիս', party: 'Կապալառու', contract: 'Պայմանագիր', status: 'Կարգավիճակ', total: 'Ընդամենը', payable: 'Վճարման ենթակա', lastStep: 'Վերջին քայլ', empty: 'Ակտեր դեռ չկան', all: 'Բոլոր կապալառուները' },
  create: {
    title: 'Նոր կատարողական ակտ', period: 'Հաշվետու ամիս', contract: 'Պայմանագիր', party: 'Կապալառու', noContract: '— առանց պայմանագրի —',
    offPlatform: 'չի օգտվում հարթակից', offPlatformHint: 'Եթե կապալառուն հարթակից չի օգտվում, կառուցապատողը նրա կատարողականը մուտքագրում է ինքը (Կղ-11)', create: 'Ստեղծել',
  },
  form: {
    heading: 'ԿԱՏԱՐՎԱԾ ԱՇԽԱՏԱՆՔՆԵՐԻ ԱԿՏ №{{no}}', period: 'Հաշվետու ժամանակահատված՝ {{p}}', project: 'Օբյեկտ', contract: 'Պայմանագիր', contractor: 'Կապալառու', address: 'Հասցե',
    code: 'Կոդ', name: 'Աշխատանքի անվանում', unit: 'Միավ.', contractGroup: 'Պայմանագրային', currentGroup: 'Ընթացիկ ամիս', cumGroup: 'Շինարարության սկզբից', remainGroup: 'Մնացորդ',
    qty: 'Ծավալ', unitPrice: 'Միավորի արժեք', total: 'Ընդամենը', subtotalPkg: 'Ընդամենը փաթեթով', subtotalBuilding: 'Ընդամենը շենքով',
    enterOnly: 'Լրացրեք միայն ընթացիկ ամսվա ծավալը․ մնացածը հաշվում է հարթակը', onlyFilled: 'Միայն ծավալ ունեցող տողերը', unsaved: 'Կան չպահպանված փոփոխություններ',
  },
  totals: {
    direct: 'Ուղղակի ծախսեր', overhead: 'Վերադիր ծախսեր ({{p}}%)', profit: 'Շահույթ ({{p}}%)', contingency: 'Չնախատեսված ծախսեր ({{p}}%)', vat: 'ԱԱՀ ({{p}}%)', total: 'Ընդամենը կատարողական',
    advance: 'Կանխավճարի մարում ({{p}}%)', retention: 'Երաշխիքային պահում ({{p}}%)', other: 'Այլ պահումներ', deductions: 'Ընդամենը պահումներ', payable: 'Փոխանցման ենթակա գումար', advanceLeft: 'Չմարված կանխավճար՝ {{v}}',
  },
  sign: { title: 'Ստորագրություններ', client: 'Պատվիրատու', techSupervisor: 'Տեխնիկական հսկող', chiefEngineer: 'Կապալառուի գլխավոր ինժեներ', director: 'Կապալառուի տնօրեն', signature: 'Ստորագրություն', date: 'Ամսաթիվ', name: 'Անուն, ազգանուն' },
  steps: { submit: 'Ներկայացրել է', check: 'Ստուգել է', approve: 'Հաստատել է', reject: 'Վերադարձրել է' },
  capacity: { chief_engineer: 'Գլխավոր ինժեներ', tech_supervisor: 'Տեխնիկական հսկող', delegate: 'Լիազորված անձ', client: 'Պատվիրատու' },
  wf: {
    title: 'Հաստատման ընթացք', multi: 'Ներկայացում → գլխավոր ինժեների և տեխնիկական հսկողի ստուգում → պատվիրատուի հաստատում', single: '2-րդ փաթեթում բավարար է մեկ հաստատումը՝ պատվիրատուի կամ նրա լիազորածի (Հ-7)',
    waitChecks: 'Սպասում է ստուգման՝ {{who}}', waitApprove: 'Սպասում է պատվիրատուի հաստատմանը', approved: 'Ակտը հաստատված է և դարձել է պաշտոնական կատարողական', rejected: 'Ակտը վերադարձվել է․ խմբագրեք և ներկայացրեք կրկին',
    draft: 'Սևագիր․ լրացրեք ծավալները և ներկայացրեք', viaDelegation: 'Հաստատում եք լիազորությամբ (Կ-8)', gate: 'Որակի կանոն (Վ-15)․ աշխատանքը չի մտնում ակտ, քանի դեռ դրա ստուգաթերթը չի հաստատվել',
  },
  act: { save: 'Պահպանել', submit: 'Ներկայացնել', check: 'Ստուգված է', approve: 'Հաստատել', reject: 'Վերադարձնել', delete: 'Ջնջել', print: 'Տպել / PDF', excel: 'Excel', back: 'Բոլոր ակտերը' },
  msg: {
    saved: 'Պահպանված է', submitted: 'Ակտը ներկայացված է', checked: 'Ստուգումը գրանցված է', approved: 'Ակտը հաստատված է', rejected: 'Ակտը վերադարձված է', deleteConfirm: 'Ջնջե՞լ ակտը',
    rejectTitle: 'Վերադարձնել ակտը', rejectComment: 'Պատճառը (պարտադիր)', blocked: 'Չկա հաստատված որակի ստուգաթերթ', noChecklist: 'Որակի ստուգաթերթ չկա', over: 'Գերազանցում է պայմանագրային ծավալը', notPriced: 'Գին չկա', hiddenPrices: 'Գումարները ձեզ համար թաքցված են․ դուք լրացնում եք միայն ծավալները',
  },
};
type Dict = typeof hy;
type DeepStr<T> = { [K in keyof T]: T[K] extends string ? string : DeepStr<T[K]> };

const ru: DeepStr<Dict> = {
  title: 'Ежемесячный акт',
  subtitle: 'В конце месяца из выполненных объёмов формируется акт, который вступает в силу только после проверки и утверждения',
  list: { new: 'Новый акт', no: '№', period: 'Месяц', party: 'Подрядчик', contract: 'Договор', status: 'Статус', total: 'Итого', payable: 'К оплате', lastStep: 'Последний шаг', empty: 'Актов пока нет', all: 'Все подрядчики' },
  create: {
    title: 'Новый акт выполненных работ', period: 'Отчётный месяц', contract: 'Договор', party: 'Подрядчик', noContract: '— без договора —',
    offPlatform: 'не пользуется платформой', offPlatformHint: 'Если подрядчик не пользуется платформой, девелопер вводит его акт сам (Կղ-11)', create: 'Создать',
  },
  form: {
    heading: 'АКТ ВЫПОЛНЕННЫХ РАБОТ №{{no}}', period: 'Отчётный период: {{p}}', project: 'Объект', contract: 'Договор', contractor: 'Подрядчик', address: 'Адрес',
    code: 'Код', name: 'Наименование работ', unit: 'Ед.', contractGroup: 'По договору', currentGroup: 'За текущий месяц', cumGroup: 'С начала строительства', remainGroup: 'Остаток',
    qty: 'Объём', unitPrice: 'Цена за ед.', total: 'Сумма', subtotalPkg: 'Итого по пакету', subtotalBuilding: 'Итого по зданию',
    enterOnly: 'Вводите только объём текущего месяца — остальное рассчитывает платформа', onlyFilled: 'Только строки с объёмом', unsaved: 'Есть несохранённые изменения',
  },
  totals: {
    direct: 'Прямые затраты', overhead: 'Накладные расходы ({{p}}%)', profit: 'Прибыль ({{p}}%)', contingency: 'Непредвиденные ({{p}}%)', vat: 'НДС ({{p}}%)', total: 'Итого по акту',
    advance: 'Погашение аванса ({{p}}%)', retention: 'Гарантийное удержание ({{p}}%)', other: 'Прочие удержания', deductions: 'Итого удержания', payable: 'Сумма к перечислению', advanceLeft: 'Непогашенный аванс: {{v}}',
  },
  sign: { title: 'Подписи', client: 'Заказчик', techSupervisor: 'Технический надзор', chiefEngineer: 'Главный инженер подрядчика', director: 'Директор подрядчика', signature: 'Подпись', date: 'Дата', name: 'Ф.И.О.' },
  steps: { submit: 'Отправил', check: 'Проверил', approve: 'Утвердил', reject: 'Вернул' },
  capacity: { chief_engineer: 'Главный инженер', tech_supervisor: 'Технический надзор', delegate: 'Уполномоченное лицо', client: 'Заказчик' },
  wf: {
    title: 'Ход утверждения', multi: 'Отправка → проверка главным инженером и техническим надзором → утверждение заказчиком', single: 'В пакете 2 достаточно одного утверждения — заказчиком или уполномоченным (Հ-7)',
    waitChecks: 'Ожидает проверки: {{who}}', waitApprove: 'Ожидает утверждения заказчиком', approved: 'Акт утверждён и стал официальным выполнением', rejected: 'Акт возвращён — исправьте и отправьте снова',
    draft: 'Черновик — заполните объёмы и отправьте', viaDelegation: 'Вы утверждаете по доверенности (Կ-8)', gate: 'Правило качества (Վ-15): работа не входит в акт, пока её чек-лист не утверждён',
  },
  act: { save: 'Сохранить', submit: 'Отправить', check: 'Проверено', approve: 'Утвердить', reject: 'Вернуть', delete: 'Удалить', print: 'Печать / PDF', excel: 'Excel', back: 'Все акты' },
  msg: {
    saved: 'Сохранено', submitted: 'Акт отправлен', checked: 'Проверка зарегистрирована', approved: 'Акт утверждён', rejected: 'Акт возвращён', deleteConfirm: 'Удалить акт?',
    rejectTitle: 'Вернуть акт', rejectComment: 'Причина (обязательно)', blocked: 'Нет утверждённого чек-листа качества', noChecklist: 'Нет чек-листа качества', over: 'Превышает договорный объём', notPriced: 'Нет цены', hiddenPrices: 'Суммы для вас скрыты — вы вводите только объёмы',
  },
};
const en: DeepStr<Dict> = {
  title: 'Monthly act',
  subtitle: 'At month end the executed quantities form the act; it takes effect only after checks and approval',
  list: { new: 'New act', no: 'No.', period: 'Month', party: 'Contractor', contract: 'Contract', status: 'Status', total: 'Total', payable: 'Payable', lastStep: 'Last step', empty: 'No acts yet', all: 'All contractors' },
  create: {
    title: 'New act of completed works', period: 'Reporting month', contract: 'Contract', party: 'Contractor', noContract: '— no contract —',
    offPlatform: 'not on the platform', offPlatformHint: 'If the contractor does not use the platform, the developer enters its act (Կղ-11)', create: 'Create',
  },
  form: {
    heading: 'ACT OF COMPLETED WORKS No. {{no}}', period: 'Reporting period: {{p}}', project: 'Site', contract: 'Contract', contractor: 'Contractor', address: 'Address',
    code: 'Code', name: 'Work', unit: 'Unit', contractGroup: 'Contract', currentGroup: 'Current month', cumGroup: 'Since start', remainGroup: 'Remainder',
    qty: 'Qty', unitPrice: 'Unit price', total: 'Total', subtotalPkg: 'Package subtotal', subtotalBuilding: 'Building subtotal',
    enterOnly: 'Enter only the current-month quantity — everything else is computed', onlyFilled: 'Only lines with quantity', unsaved: 'You have unsaved changes',
  },
  totals: {
    direct: 'Direct cost', overhead: 'Overhead ({{p}}%)', profit: 'Profit ({{p}}%)', contingency: 'Contingency ({{p}}%)', vat: 'VAT ({{p}}%)', total: 'Act total',
    advance: 'Advance recovery ({{p}}%)', retention: 'Retention ({{p}}%)', other: 'Other deductions', deductions: 'Total deductions', payable: 'Amount payable', advanceLeft: 'Unrecovered advance: {{v}}',
  },
  sign: { title: 'Signatures', client: 'Client', techSupervisor: 'Technical supervisor', chiefEngineer: "Contractor's chief engineer", director: "Contractor's director", signature: 'Signature', date: 'Date', name: 'Name' },
  steps: { submit: 'Submitted', check: 'Checked', approve: 'Approved', reject: 'Returned' },
  capacity: { chief_engineer: 'Chief engineer', tech_supervisor: 'Technical supervisor', delegate: 'Authorised person', client: 'Client' },
  wf: {
    title: 'Approval workflow', multi: 'Submit → checks by the chief engineer and the technical supervisor → client approval', single: 'Tier 2: one approval by the client or an authorised person is enough (Հ-7)',
    waitChecks: 'Waiting for checks: {{who}}', waitApprove: 'Waiting for client approval', approved: 'The act is approved and is now the official executed quantity', rejected: 'The act was returned — edit and submit again',
    draft: 'Draft — enter quantities and submit', viaDelegation: 'You approve under a delegation (Կ-8)', gate: 'Quality rule (Վ-15): a work enters the act only after its checklist is approved',
  },
  act: { save: 'Save', submit: 'Submit', check: 'Mark checked', approve: 'Approve', reject: 'Return', delete: 'Delete', print: 'Print / PDF', excel: 'Excel', back: 'All acts' },
  msg: {
    saved: 'Saved', submitted: 'Act submitted', checked: 'Check recorded', approved: 'Act approved', rejected: 'Act returned', deleteConfirm: 'Delete the act?',
    rejectTitle: 'Return the act', rejectComment: 'Reason (required)', blocked: 'No approved quality checklist', noChecklist: 'No quality checklist', over: 'Exceeds the contract quantity', notPriced: 'No price', hiddenPrices: 'Amounts are hidden for you — you enter quantities only',
  },
};
export default { hy, ru, en };
