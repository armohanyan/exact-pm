/**
 * Common UI strings in three languages (Հ-11, Հ-12). Entered names stay in the language they were typed in.
 * Module-specific strings live next to each module in modules/<name>/i18n.ts as their own namespace.
 */
const hy = {
  app: { name: 'Exact PM', tagline: 'Շինարարական նախագծերի կառավարում' },
  levels: { portfolio: 'Պորտֆոլիո', program: 'Ծրագիր', project: 'Նախագիծ', standalone: 'Առանց ծրագրի' },
  menu: {
    dashboard: 'Dashboard',
    domains: '7 տիրույթ',
    scope: 'Ծավալ',
    finance: 'Ֆինանսներ',
    schedule: 'Ժամանակացույց',
    resources: 'Ռեսուրսներ',
    risks: 'Ռիսկեր',
    stakeholders: 'Շահակիցներ',
    governance: 'Կառավարման համակարգ',
    execution: 'Իրականացում և վերահսկում',
    dailyLog: 'Օրական մատյան',
    checklists: 'Ստուգաթերթեր',
    acts: 'Ամսական կատարողական',
    meetings: 'Ժողովներ և հանդիպումներ',
    tasks: 'Հանձնարարություններ',
    issues: 'Թերություններ և բաց հարցեր',
    settings: 'Նախագծի կարգավորումներ',
    normBase: 'Նորմատիվ բազա',
    orgSettings: 'Կազմակերպություն',
    portfolio: 'Պորտֆոլիո',
  },
  actions: {
    save: 'Պահպանել', cancel: 'Չեղարկել', add: 'Ավելացնել', create: 'Ստեղծել', edit: 'Խմբագրել', delete: 'Ջնջել', close: 'Փակել',
    approve: 'Հաստատել', reject: 'Մերժել', submit: 'Ներկայացնել', check: 'Ստուգել', return: 'Վերադարձնել', print: 'Տպել / PDF',
    exportExcel: 'Excel', import: 'Ներմուծել', search: 'Որոնում', filter: 'Ֆիլտր', back: 'Հետ', confirm: 'Հաստատե՞լ', upload: 'Վերբեռնել',
    logout: 'Դուրս գալ', login: 'Մուտք', register: 'Գրանցվել', open: 'Բացել', more: 'Ավելին', refresh: 'Թարմացնել', all: 'Բոլորը',
  },
  status: {
    draft: 'Սևագիր', approved: 'Հաստատված', submitted: 'Ներկայացված', checked: 'Ստուգված', rejected: 'Մերժված', closed: 'Փակված',
    open: 'Բաց', in_progress: 'Ընթացքում', done: 'Կատարված', todo: 'Անելիք', cancelled: 'Չեղարկված', planned: 'Պլանավորված',
    held: 'Կայացած', active: 'Ընթացիկ', planning: 'Պլանավորում', answered: 'Պատասխանված', returned: 'Վերադարձված', proposed: 'Առաջարկված',
    mitigating: 'Արձագանքում', pending: 'Սպասող', paid: 'Վճարված', ordered: 'Պատվիրված', received: 'Ստացված', partially_received: 'Մասամբ ստացված',
  },
  roles: {
    pm: 'Նախագծի ղեկավար', coordinator: 'Համակարգող', site_engineer: 'Տեղամասի ինժեներ', chief_engineer: 'Գլխավոր ինժեներ',
    tech_supervisor: 'Տեխնիկական հսկող', client: 'Պատվիրատու', procurement: 'Գնումների պատասխանատու', warehouse: 'Պահեստապետ',
    finance: 'Ֆինանսիստ', designer: 'Նախագծող', subcontractor: 'Ենթակապալառու', safety_officer: 'Անվտանգության պատասխանատու', director: 'Տնօրեն',
  },
  sides: { developer: 'Կառուցապատող', contractor: 'Կապալառու', client: 'Պատվիրատու', external: 'Արտաքին' },
  kinds: { construction: 'Շինարարական', development: 'Կառուցապատման' },
  units: { m: 'մ', m2: 'մ²', m3: 'մ³', t: 'տ', kg: 'կգ', pcs: 'հատ', set: 'կոմպլ.', l: 'լ', h: 'ժ', day: 'օր', month: 'ամիս', lump: 'ընդհ.', km: 'կմ', kw: 'կՎտ', pt: 'բն.' },
  plan: { '1': '1-ին փաթեթ · անվճար', '2': '2-րդ փաթեթ', '3': '3-րդ փաթեթ · ամբողջական', upgrade: 'Այս գործառույթը հասանելի է ավելի բարձր փաթեթում', upgradeCta: 'Անցնել ավելի բարձր փաթեթի' },
  common: {
    loading: 'Բեռնվում է…', empty: 'Տվյալներ չկան', total: 'Ընդամենը', name: 'Անվանում', code: 'Կոդ', unit: 'Միավոր', qty: 'Քանակ',
    date: 'Ամսաթիվ', start: 'Սկիզբ', finish: 'Ավարտ', status: 'Կարգավիճակ', owner: 'Պատասխանատու', due: 'Վերջնաժամկետ', note: 'Նշում',
    description: 'Նկարագրություն', amount: 'Գումար', currency: 'Արժույթ', price: 'Գին', type: 'Տեսակ', package: 'Աշխատանքային փաթեթ',
    building: 'Շենք', floor: 'Հարկ', yes: 'Այո', no: 'Ոչ', none: '—', hiddenPrice: 'Գինը թաքցված է', saved: 'Պահպանված է',
    error: 'Սխալ', forbidden: 'Հասանելիություն չունեք', notFound: 'Չի գտնվել', language: 'Լեզու', notifications: 'Ծանուցումներ', logoutAll: 'Դուրս գալ բոլոր սարքերից', openMenu: 'Բացել մենյուն', account: 'Հաշիվ',
    noNotifications: 'Նոր ծանուցումներ չկան', markAllRead: 'Նշել բոլորը կարդացված', viewAs: 'Դերեր', overdue: 'Ժամկետանց', month: 'Ամիս', period: 'Ժամանակահատված',
    days: 'օր', select: 'Ընտրել…', comment: 'Մեկնաբանություն', from: 'Սկսած', to: 'Մինչև', projects: 'Նախագծեր',
  },
  auth: {
    title: 'Մուտք Exact PM', email: 'Էլ. հասցե', password: 'Գաղտնաբառ', name: 'Անուն ազգանուն', orgName: 'Կազմակերպության անվանում',
    noAccount: 'Հաշիվ չունե՞ք', haveAccount: 'Արդեն ունե՞ք հաշիվ', invalid: 'Սխալ էլ. հասցե կամ գաղտնաբառ', demo: 'Դեմո մուտքեր (գաղտնաբառ՝ Demo1234!)',
    registerTitle: 'Ստեղծել կազմակերպություն', inviteTitle: 'Հրավեր նախագծին', acceptInvite: 'Միանալ նախագծին',
  },
  errors: { wrong_current_password: 'Ընթացիկ գաղտնաբառը սխալ է', bad_origin: 'Հարցումը մերժվեց անվտանգության նկատառումով', cannot_demote_self: 'Չեք կարող հանել Ձեր ադմինի իրավունքը', file_type_not_allowed: 'Ֆայլի այս տեսակը թույլատրված չէ', plan_upgrade_required: 'Պահանջվում է ավելի բարձր փաթեթ', validation: 'Ստուգեք լրացված դաշտերը', forbidden: 'Գործողությունը թույլատրված չէ', generic: 'Ինչ-որ բան սխալ գնաց' },
};

type Dict = typeof hy;
type DeepStr<T> = { [K in keyof T]: T[K] extends string ? string : DeepStr<T[K]> };

const ru: DeepStr<Dict> = {
  app: { name: 'Exact PM', tagline: 'Управление строительными проектами' },
  levels: { portfolio: 'Портфель', program: 'Программа', project: 'Проект', standalone: 'Без программы' },
  menu: {
    dashboard: 'Дашборд', domains: '7 доменов', scope: 'Объёмы', finance: 'Финансы', schedule: 'График', resources: 'Ресурсы', risks: 'Риски',
    stakeholders: 'Заинтересованные стороны', governance: 'Система управления', execution: 'Исполнение и контроль', dailyLog: 'Ежедневный журнал',
    checklists: 'Чек-листы', acts: 'Ежемесячный акт', meetings: 'Совещания', tasks: 'Поручения', issues: 'Дефекты и открытые вопросы',
    settings: 'Настройки проекта', normBase: 'Нормативная база', orgSettings: 'Организация', portfolio: 'Портфель',
  },
  actions: {
    save: 'Сохранить', cancel: 'Отмена', add: 'Добавить', create: 'Создать', edit: 'Изменить', delete: 'Удалить', close: 'Закрыть',
    approve: 'Утвердить', reject: 'Отклонить', submit: 'Отправить', check: 'Проверить', return: 'Вернуть', print: 'Печать / PDF',
    exportExcel: 'Excel', import: 'Импорт', search: 'Поиск', filter: 'Фильтр', back: 'Назад', confirm: 'Подтвердить?', upload: 'Загрузить',
    logout: 'Выйти', login: 'Войти', register: 'Регистрация', open: 'Открыть', more: 'Ещё', refresh: 'Обновить', all: 'Все',
  },
  status: {
    draft: 'Черновик', approved: 'Утверждено', submitted: 'Отправлено', checked: 'Проверено', rejected: 'Отклонено', closed: 'Закрыто',
    open: 'Открыто', in_progress: 'В работе', done: 'Выполнено', todo: 'К выполнению', cancelled: 'Отменено', planned: 'Запланировано',
    held: 'Проведено', active: 'Активный', planning: 'Планирование', answered: 'Отвечено', returned: 'Возвращено', proposed: 'Предложено',
    mitigating: 'Реагирование', pending: 'Ожидает', paid: 'Оплачено', ordered: 'Заказано', received: 'Получено', partially_received: 'Частично получено',
  },
  roles: {
    pm: 'Руководитель проекта', coordinator: 'Координатор', site_engineer: 'Инженер участка', chief_engineer: 'Главный инженер',
    tech_supervisor: 'Технический надзор', client: 'Заказчик', procurement: 'Снабженец', warehouse: 'Кладовщик', finance: 'Финансист',
    designer: 'Проектировщик', subcontractor: 'Субподрядчик', safety_officer: 'Ответственный по ТБ', director: 'Директор',
  },
  sides: { developer: 'Девелопер', contractor: 'Подрядчик', client: 'Заказчик', external: 'Внешний' },
  kinds: { construction: 'Строительный', development: 'Девелоперский' },
  units: { m: 'м', m2: 'м²', m3: 'м³', t: 'т', kg: 'кг', pcs: 'шт', set: 'компл.', l: 'л', h: 'ч', day: 'дн', month: 'мес', lump: 'общ.', km: 'км', kw: 'кВт', pt: 'кв.' },
  plan: { '1': 'Пакет 1 · бесплатно', '2': 'Пакет 2', '3': 'Пакет 3 · полный', upgrade: 'Функция доступна в более высоком пакете', upgradeCta: 'Перейти на более высокий пакет' },
  common: {
    loading: 'Загрузка…', empty: 'Нет данных', total: 'Итого', name: 'Наименование', code: 'Код', unit: 'Ед.', qty: 'Кол-во', date: 'Дата',
    start: 'Начало', finish: 'Окончание', status: 'Статус', owner: 'Ответственный', due: 'Срок', note: 'Примечание', description: 'Описание',
    amount: 'Сумма', currency: 'Валюта', price: 'Цена', type: 'Тип', package: 'Рабочий пакет', building: 'Здание', floor: 'Этаж', yes: 'Да',
    no: 'Нет', none: '—', hiddenPrice: 'Цена скрыта', saved: 'Сохранено', error: 'Ошибка', forbidden: 'Нет доступа', notFound: 'Не найдено',
    language: 'Язык', notifications: 'Уведомления', logoutAll: 'Выйти на всех устройствах', openMenu: 'Открыть меню', account: 'Аккаунт', noNotifications: 'Новых уведомлений нет', markAllRead: 'Отметить все прочитанными',
    viewAs: 'Роли', overdue: 'Просрочено', month: 'Месяц', period: 'Период', days: 'дн.', select: 'Выбрать…', comment: 'Комментарий', from: 'С', to: 'По', projects: 'Проекты',
  },
  auth: {
    title: 'Вход в Exact PM', email: 'Эл. почта', password: 'Пароль', name: 'Имя и фамилия', orgName: 'Название организации',
    noAccount: 'Нет аккаунта?', haveAccount: 'Уже есть аккаунт?', invalid: 'Неверная почта или пароль', demo: 'Демо-входы (пароль: Demo1234!)',
    registerTitle: 'Создать организацию', inviteTitle: 'Приглашение в проект', acceptInvite: 'Присоединиться к проекту',
  },
  errors: { wrong_current_password: 'Неверный текущий пароль', bad_origin: 'Запрос отклонён из соображений безопасности', cannot_demote_self: 'Нельзя снять с себя права администратора', file_type_not_allowed: 'Этот тип файла не разрешён', plan_upgrade_required: 'Требуется более высокий пакет', validation: 'Проверьте заполненные поля', forbidden: 'Действие не разрешено', generic: 'Что-то пошло не так' },
};

const en: DeepStr<Dict> = {
  app: { name: 'Exact PM', tagline: 'Construction project management' },
  levels: { portfolio: 'Portfolio', program: 'Program', project: 'Project', standalone: 'No program' },
  menu: {
    dashboard: 'Dashboard', domains: '7 domains', scope: 'Scope', finance: 'Finance', schedule: 'Schedule', resources: 'Resources', risks: 'Risks',
    stakeholders: 'Stakeholders', governance: 'Governance', execution: 'Execution & control', dailyLog: 'Daily log', checklists: 'Checklists',
    acts: 'Monthly act', meetings: 'Meetings', tasks: 'Tasks', issues: 'Defects & open issues', settings: 'Project settings',
    normBase: 'Norm base', orgSettings: 'Organization', portfolio: 'Portfolio',
  },
  actions: {
    save: 'Save', cancel: 'Cancel', add: 'Add', create: 'Create', edit: 'Edit', delete: 'Delete', close: 'Close', approve: 'Approve',
    reject: 'Reject', submit: 'Submit', check: 'Check', return: 'Return', print: 'Print / PDF', exportExcel: 'Excel', import: 'Import',
    search: 'Search', filter: 'Filter', back: 'Back', confirm: 'Confirm?', upload: 'Upload', logout: 'Log out', login: 'Log in',
    register: 'Sign up', open: 'Open', more: 'More', refresh: 'Refresh', all: 'All',
  },
  status: {
    draft: 'Draft', approved: 'Approved', submitted: 'Submitted', checked: 'Checked', rejected: 'Rejected', closed: 'Closed', open: 'Open',
    in_progress: 'In progress', done: 'Done', todo: 'To do', cancelled: 'Cancelled', planned: 'Planned', held: 'Held', active: 'Active',
    planning: 'Planning', answered: 'Answered', returned: 'Returned', proposed: 'Proposed', mitigating: 'Mitigating', pending: 'Pending',
    paid: 'Paid', ordered: 'Ordered', received: 'Received', partially_received: 'Partially received',
  },
  roles: {
    pm: 'Project manager', coordinator: 'Coordinator', site_engineer: 'Site engineer', chief_engineer: 'Chief engineer',
    tech_supervisor: 'Technical supervisor', client: 'Client', procurement: 'Procurement', warehouse: 'Warehouse keeper', finance: 'Finance',
    designer: 'Designer', subcontractor: 'Subcontractor', safety_officer: 'Safety officer', director: 'Director',
  },
  sides: { developer: 'Developer', contractor: 'Contractor', client: 'Client', external: 'External' },
  kinds: { construction: 'Construction', development: 'Development' },
  units: { m: 'm', m2: 'm²', m3: 'm³', t: 't', kg: 'kg', pcs: 'pcs', set: 'set', l: 'l', h: 'h', day: 'day', month: 'month', lump: 'lump', km: 'km', kw: 'kW', pt: 'apt' },
  plan: { '1': 'Tier 1 · free', '2': 'Tier 2', '3': 'Tier 3 · full', upgrade: 'This feature is available on a higher tier', upgradeCta: 'Upgrade tier' },
  common: {
    loading: 'Loading…', empty: 'No data', total: 'Total', name: 'Name', code: 'Code', unit: 'Unit', qty: 'Qty', date: 'Date', start: 'Start',
    finish: 'Finish', status: 'Status', owner: 'Owner', due: 'Due', note: 'Note', description: 'Description', amount: 'Amount',
    currency: 'Currency', price: 'Price', type: 'Type', package: 'Work package', building: 'Building', floor: 'Floor', yes: 'Yes', no: 'No',
    none: '—', hiddenPrice: 'Price hidden', saved: 'Saved', error: 'Error', forbidden: 'No access', notFound: 'Not found', language: 'Language', logoutAll: 'Sign out on all devices', openMenu: 'Open menu', account: 'Account',
    notifications: 'Notifications', noNotifications: 'No new notifications', markAllRead: 'Mark all read', viewAs: 'Roles', overdue: 'Overdue',
    month: 'Month', period: 'Period', days: 'days', select: 'Select…', comment: 'Comment', from: 'From', to: 'To', projects: 'Projects',
  },
  auth: {
    title: 'Sign in to Exact PM', email: 'Email', password: 'Password', name: 'Full name', orgName: 'Organization name',
    noAccount: 'No account yet?', haveAccount: 'Already have an account?', invalid: 'Wrong email or password', demo: 'Demo logins (password: Demo1234!)',
    registerTitle: 'Create your organization', inviteTitle: 'Project invitation', acceptInvite: 'Join the project',
  },
  errors: { wrong_current_password: 'The current password is wrong', bad_origin: 'Request rejected for security reasons', cannot_demote_self: 'You cannot remove your own admin rights', file_type_not_allowed: 'This file type is not allowed', plan_upgrade_required: 'A higher tier is required', validation: 'Please check the fields', forbidden: 'Action not allowed', generic: 'Something went wrong' },
};

export const common = { hy, ru, en };
