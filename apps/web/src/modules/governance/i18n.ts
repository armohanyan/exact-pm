/** Strings of the governance module (namespace "governance"). */
const hy = {
  title: 'Կառավարման համակարգ',
  subtitle: 'Փոփոխության հայտեր, լիազորումներ, փաստաթղթեր, գծագրեր և շեղումների բացատրություններ',
  tabs: { changeRequests: 'Փոփոխության հայտեր', delegations: 'Լիազորումներ', documents: 'Փաստաթղթեր', drawings: 'Գծագրեր', variances: 'Շեղումներ' },
  crTypes: { cost_only: 'Միայն ծախս', contract_budget: 'Պայմանագրային բյուջե', both: 'Ծախս և բյուջե', reserve: 'Պահուստից' },
  crStatus: { draft: 'Սևագիր', submitted: 'Սպասում է որոշման', approved: 'Հաստատված', rejected: 'Մերժված', in_progress: 'Կիրառվում է', closed: 'Փակված' },
  cr: {
    new: 'Նոր հայտ', no: 'Հայտ', titleField: 'Վերնագիր', reason: 'Պատճառ / հիմնավորում', type: 'Հայտի տեսակ', impact: 'Ազդեցություն', impactMoney: 'Ազդեցություն, դրամ',
    impactDays: 'Ազդեցություն, օր', requestedBy: 'Հայտատու', decidedBy: 'Որոշում կայացրեց', decision: 'Որոշման մեկնաբանություն', viaDelegation: 'լիազորմամբ',
    waiting: 'Սպասում է Ձեր որոշմանը', lines: 'Տողեր', linesCount: 'Տողեր', addExisting: 'Փոխել առկա տողի քանակը', addNew: 'Ավելացնել նոր տող',
    existing: 'Առկա տող', newLine: 'Նոր տող', boqLine: 'Ծավալաթերթի տող', searchLine: 'Որոնել կոդով կամ անվանումով…', currentQty: 'Ընթացիկ քանակ', newQty: 'Նոր քանակ',
    oldQty: 'Հին քանակ', deltaQty: 'Δ քանակ', deltaMoney: 'Δ պայմանագրային', deltaCost: 'Δ ինքնարժեք', days: 'Օր', unitPrice: 'Միավորի գին', rate: 'Միավոր աշխատանք (նորմա)',
    noRate: '— առանց նորմայի —', removeLine: 'Հեռացնել', preview: 'Ազդեցությունը մինչև հաստատումը (Կ-6)', previewHint: 'Գումարը՝ Δքանակ × սառեցված պայմանագրային գին, օրերը՝ մոտավոր՝ տողի տևողության համամասնությամբ',
    saveDraft: 'Պահպանել որպես սևագիր', submit: 'Ներկայացնել հաստատման', approve: 'Հաստատել', reject: 'Մերժել', rejectComment: 'Մերժման պատճառը',
    approveComment: 'Մեկնաբանություն (ըստ ցանկության)', close: 'Փակել հայտը', confirmDelete: 'Ջնջե՞լ սևագիր հայտը',
    blocked: { no_approval_right: 'Դուք չունեք հայտը հաստատելու իրավունք կամ գործող լիազորում', delegation_limit_exceeded: 'Հայտի ազդեցությունը գերազանցում է Ձեր լիազորման սահմանաչափը' },
    k7: 'Հաստատումից հետո նոր տողը ժամանակացույցում հայտնվում է առանց ժամկետի, իսկ փոխված քանակով տողը սպասում է ժամկետի վերահաստատման (Կ-7)։ Հայտը փակվում է, երբ ծավալը, բյուջեն և ժամանակացույցը համապատասխանում են իրար (Կ-5)։',
    closeCheck: 'Փակման ստուգում', readyToClose: 'Բոլոր տողերի ժամկետները վերահաստատված են — հայտը կարելի է փակել',
    missing: { needs_reschedule: 'Սպասում է ժամկետի վերահաստատման', no_dates: 'Ժամկետ նշված չէ', not_applied: 'Չի կիրառվել' },
    confirmDates: 'Վերահաստատել ժամկետները', confirmDatesHint: 'Մի քանի հատվածի բաժանված տողի ժամկետները խմբագրեք ժամանակացույցում',
    estimateVersion: 'Նախահաշվի տարբերակ', pmTask: 'Ղեկավարի առաջադրանքը', newLineSchedule: 'Նոր տող', segments: 'Հատվածներ', applied: 'Կիրառված',
    totals: 'Ընդամենը', empty: 'Փոփոխության հայտեր դեռ չկան',
  },
  del: {
    add: 'Նոր լիազորում', from: 'Լիազորող', to: 'Լիազորված', scope: 'Իրավունք', validUntil: 'Գործում է մինչև', maxAmount: 'Առավելագույն գումար', active: 'Գործող', expired: 'Ժամկետանց',
    unlimited: 'Առանց սահմանաչափի', scopes: { change_request: 'Փոփոխության հայտի հաստատում', act_approve: 'Կատարողականի հաստատում' }, hint: 'Պատվիրատուն կարող է լիազորել մեկ այլ շահակցի՝ նշելով ժամկետը և առավելագույն գումարը (Կ-2, Կ-8)',
    empty: 'Լիազորումներ չկան', confirmDelete: 'Չեղարկե՞լ լիազորումը',
  },
  docs: {
    optional: 'Ընտրովի փաստաթուղթ․ կարող է մնալ դատարկ կամ կիսատ, դա չի արգելափակում աշխատանքը և չի ազդում ցուցիչների վրա։', edit: 'Խմբագրել', preview: 'Նախադիտում',
    empty: 'Դեռ լրացված չէ', updated: 'Թարմացվել է', filled: 'Լրացված', markdownHint: 'Աջակցվում է՝ # վերնագիր, - ցուցակ, **թավ**',
    types: {
      charter: 'Նախագծի կանոնադրություն', requirements: 'Պահանջների ցանկ', scope_inclusions: 'Ներառված և չներառված աշխատանքներ', raci: 'Պատասխանատվության աղյուսակ (RACI)',
      communication_plan: 'Հաղորդակցության պլան', procurement_strategy: 'Գնումների ռազմավարություն', decision_log: 'Որոշումների մատյան', lessons_learned: 'Քաղած դասեր', closure_report: 'Փակման հաշվետվություն',
    },
    guide: {
      charter: 'Նպատակը, սահմանները, պատասխանատուները։', requirements: 'Պատվիրատուի պահանջները և դրանց կատարումը։', scope_inclusions: 'Ինչ է ներառված և ինչ՝ ոչ, որպեսզի խուսափենք ծավալի սահմանի շուրջ վեճերից։',
      raci: 'Ով է կատարում, հաստատում, խորհրդակցում և տեղեկացվում։', communication_plan: 'Հաշվետվությունների ձևը և հաճախությունը։', procurement_strategy: 'Ինչն է արվում սեփական ուժերով, ինչը՝ ենթակապալով։',
      decision_log: 'Ով, երբ և ինչու է որոշել։', lessons_learned: 'Ինչ կրկնել և ինչից խուսափել հաջորդ նախագծում։', closure_report: 'Վերջնական ծավալ, ծախս, ժամկետ, հանձնում։',
    },
  },
  dwg: {
    add: 'Նոր գծագիր', addRev: 'Նոր տարբերակ', code: 'Ծածկագիր', titleField: 'Անվանում', discipline: 'Բաժին', current: 'Գործող տարբերակ', rev: 'Տարբերակ', note: 'Փոփոխության նկարագրություն',
    archive: 'Արխիվ', showArchive: 'Ցույց տալ արխիվը', hideArchive: 'Թաքցնել արխիվը', noFile: 'Ֆայլ չկա', open: 'Բացել', file: 'Ֆայլ', attach: 'Կցել ֆայլ', attached: 'Կցված է',
    hint: 'Շինհրապարակում երևում է միայն գործող տարբերակը, հները պահվում են արխիվում (Վ-7)', empty: 'Գծագրեր չկան', noCurrent: 'Տարբերակ չկա', uploadedBy: 'Վերբեռնեց',
    disciplines: { AR: 'Ճարտարապետական', KR: 'Կոնստրուկտիվ', OV: 'Ջեռուցում և օդափոխություն', VK: 'Ջրամատակարարում և կոյուղի', EL: 'Էլեկտրական', GP: 'Գլխավոր հատակագիծ' },
  },
  errors: {
    cr_not_ready_to_close: 'Հայտը դեռ չի կարելի փակել․ ազդված տողերի ժամկետները վերահաստատված չեն', delegation_limit_exceeded: 'Ազդեցությունը գերազանցում է լիազորման սահմանաչափը',
    no_approval_right: 'Հաստատման իրավունք չունեք', cannot_delegate: 'Դուք չեք կարող լիազորել այս իրավունքը', self_delegation: 'Չի կարելի լիազորել ինքներդ Ձեզ',
    new_line_fields_required: 'Նոր տողի համար լրացրեք փաթեթը, կոդը, անվանումը և միավորը', price_or_rate_required: 'Նշեք միավորի գինը կամ նորման', cr_locked: 'Հայտն այլևս հնարավոր չէ խմբագրել',
    not_submitted: 'Հայտը ներկայացված չէ', schedule_edit_required: 'Պետք է ժամանակացույցի խմբագրման իրավունք', finish_before_start: 'Ավարտը սկզբից շուտ է',
  },
  var: {
    add: 'Նոր բացատրություն', period: 'Ժամանակահատված', metric: 'Ցուցիչ', metrics: { cost: 'Ծախս', schedule: 'Ժամկետ' }, deviation: 'Շեղում, %', cause: 'Պատճառը', action: 'Ուղղող գործողություն',
    author: 'Հեղինակ', threshold: 'Շեմ՝ {{pct}}%. շեմից մեծ շեղման համար նշվում է պատճառը և ուղղող գործողությունը (Վ-10)', empty: 'Շեղումների բացատրություններ չկան', confirmDelete: 'Ջնջե՞լ',
  },
};

type Dict = typeof hy;
type DeepStr<T> = { [K in keyof T]: T[K] extends string ? string : DeepStr<T[K]> };

const ru: DeepStr<Dict> = {
  title: 'Система управления',
  subtitle: 'Запросы на изменение, доверенности, документы, чертежи и объяснения отклонений',
  tabs: { changeRequests: 'Запросы на изменение', delegations: 'Доверенности', documents: 'Документы', drawings: 'Чертежи', variances: 'Отклонения' },
  crTypes: { cost_only: 'Только затраты', contract_budget: 'Договорной бюджет', both: 'Затраты и бюджет', reserve: 'Из резерва' },
  crStatus: { draft: 'Черновик', submitted: 'Ожидает решения', approved: 'Утверждено', rejected: 'Отклонено', in_progress: 'Применяется', closed: 'Закрыто' },
  cr: {
    new: 'Новый запрос', no: 'Запрос', titleField: 'Заголовок', reason: 'Причина / обоснование', type: 'Тип запроса', impact: 'Влияние', impactMoney: 'Влияние, деньги',
    impactDays: 'Влияние, дни', requestedBy: 'Инициатор', decidedBy: 'Решение принял', decision: 'Комментарий к решению', viaDelegation: 'по доверенности',
    waiting: 'Ждёт вашего решения', lines: 'Строки', linesCount: 'Строки', addExisting: 'Изменить количество существующей строки', addNew: 'Добавить новую строку',
    existing: 'Существующая строка', newLine: 'Новая строка', boqLine: 'Строка ведомости объёмов', searchLine: 'Поиск по коду или названию…', currentQty: 'Текущее кол-во', newQty: 'Новое кол-во',
    oldQty: 'Старое кол-во', deltaQty: 'Δ кол-во', deltaMoney: 'Δ договорная', deltaCost: 'Δ себестоимость', days: 'Дни', unitPrice: 'Цена за ед.', rate: 'Единичная расценка',
    noRate: '— без расценки —', removeLine: 'Удалить', preview: 'Влияние до утверждения (Կ-6)', previewHint: 'Сумма — Δкол-во × замороженная договорная цена, дни — приблизительно, пропорционально длительности строки',
    saveDraft: 'Сохранить черновик', submit: 'Отправить на утверждение', approve: 'Утвердить', reject: 'Отклонить', rejectComment: 'Причина отклонения',
    approveComment: 'Комментарий (необязательно)', close: 'Закрыть запрос', confirmDelete: 'Удалить черновик?',
    blocked: { no_approval_right: 'У вас нет права утверждения или действующей доверенности', delegation_limit_exceeded: 'Влияние запроса превышает лимит вашей доверенности' },
    k7: 'После утверждения новая строка появляется в графике без сроков, а строка с изменённым количеством ждёт повторного подтверждения сроков (Կ-7). Запрос закрывается, когда объём, бюджет и график согласованы (Կ-5).',
    closeCheck: 'Проверка закрытия', readyToClose: 'Сроки всех строк подтверждены — запрос можно закрыть',
    missing: { needs_reschedule: 'Ждёт подтверждения сроков', no_dates: 'Сроки не указаны', not_applied: 'Не применено' },
    confirmDates: 'Подтвердить сроки', confirmDatesHint: 'Сроки строки, разбитой на несколько частей, редактируйте в графике',
    estimateVersion: 'Версия сметы', pmTask: 'Задача руководителю', newLineSchedule: 'Новая строка', segments: 'Части', applied: 'Применено',
    totals: 'Итого', empty: 'Запросов на изменение пока нет',
  },
  del: {
    add: 'Новая доверенность', from: 'Доверитель', to: 'Доверенное лицо', scope: 'Право', validUntil: 'Действует до', maxAmount: 'Максимальная сумма', active: 'Действует', expired: 'Истекла',
    unlimited: 'Без лимита', scopes: { change_request: 'Утверждение запросов на изменение', act_approve: 'Утверждение актов' }, hint: 'Заказчик может уполномочить другую сторону, указав срок и максимальную сумму (Կ-2, Կ-8)',
    empty: 'Доверенностей нет', confirmDelete: 'Отозвать доверенность?',
  },
  docs: {
    optional: 'Необязательный документ: может оставаться пустым или незаполненным, это не блокирует работу и не влияет на показатели.', edit: 'Редактировать', preview: 'Просмотр',
    empty: 'Ещё не заполнен', updated: 'Обновлено', filled: 'Заполнен', markdownHint: 'Поддерживается: # заголовок, - список, **жирный**',
    types: {
      charter: 'Устав проекта', requirements: 'Перечень требований', scope_inclusions: 'Включённые и исключённые работы', raci: 'Матрица ответственности (RACI)',
      communication_plan: 'План коммуникаций', procurement_strategy: 'Стратегия закупок', decision_log: 'Журнал решений', lessons_learned: 'Извлечённые уроки', closure_report: 'Отчёт о закрытии',
    },
    guide: {
      charter: 'Цель, границы, ответственные.', requirements: 'Требования заказчика и их выполнение.', scope_inclusions: 'Что включено и что нет — чтобы избежать споров о границах объёма.',
      raci: 'Кто выполняет, утверждает, консультирует и информируется.', communication_plan: 'Форма и периодичность отчётов.', procurement_strategy: 'Что делается своими силами, что — субподрядом.',
      decision_log: 'Кто, когда и почему решил.', lessons_learned: 'Что повторить и чего избегать в следующем проекте.', closure_report: 'Итоговый объём, стоимость, сроки, сдача.',
    },
  },
  dwg: {
    add: 'Новый чертёж', addRev: 'Новая ревизия', code: 'Шифр', titleField: 'Название', discipline: 'Раздел', current: 'Действующая ревизия', rev: 'Ревизия', note: 'Описание изменения',
    archive: 'Архив', showArchive: 'Показать архив', hideArchive: 'Скрыть архив', noFile: 'Нет файла', open: 'Открыть', file: 'Файл', attach: 'Прикрепить файл', attached: 'Прикреплён',
    hint: 'На площадке видна только действующая ревизия, старые хранятся в архиве (Վ-7)', empty: 'Чертежей нет', noCurrent: 'Нет ревизии', uploadedBy: 'Загрузил',
    disciplines: { AR: 'Архитектура', KR: 'Конструкции', OV: 'Отопление и вентиляция', VK: 'Водоснабжение и канализация', EL: 'Электрика', GP: 'Генплан' },
  },
  errors: {
    cr_not_ready_to_close: 'Запрос нельзя закрыть: сроки затронутых строк не подтверждены', delegation_limit_exceeded: 'Влияние превышает лимит доверенности',
    no_approval_right: 'Нет права утверждения', cannot_delegate: 'Вы не можете делегировать это право', self_delegation: 'Нельзя делегировать самому себе',
    new_line_fields_required: 'Для новой строки укажите пакет, код, название и единицу', price_or_rate_required: 'Укажите цену или расценку', cr_locked: 'Запрос больше нельзя изменять',
    not_submitted: 'Запрос не отправлен', schedule_edit_required: 'Нужно право редактирования графика', finish_before_start: 'Окончание раньше начала',
  },
  var: {
    add: 'Новое объяснение', period: 'Период', metric: 'Показатель', metrics: { cost: 'Затраты', schedule: 'Сроки' }, deviation: 'Отклонение, %', cause: 'Причина', action: 'Корректирующее действие',
    author: 'Автор', threshold: 'Порог: {{pct}}%. Для отклонения выше порога указываются причина и корректирующее действие (Վ-10)', empty: 'Объяснений отклонений нет', confirmDelete: 'Удалить?',
  },
};

const en: DeepStr<Dict> = {
  title: 'Governance',
  subtitle: 'Change requests, delegations, documents, drawings and variance explanations',
  tabs: { changeRequests: 'Change requests', delegations: 'Delegations', documents: 'Documents', drawings: 'Drawings', variances: 'Variances' },
  crTypes: { cost_only: 'Cost only', contract_budget: 'Contract budget', both: 'Cost & budget', reserve: 'From reserve' },
  crStatus: { draft: 'Draft', submitted: 'Awaiting decision', approved: 'Approved', rejected: 'Rejected', in_progress: 'Being applied', closed: 'Closed' },
  cr: {
    new: 'New request', no: 'Request', titleField: 'Title', reason: 'Reason / justification', type: 'Request type', impact: 'Impact', impactMoney: 'Impact, money',
    impactDays: 'Impact, days', requestedBy: 'Requested by', decidedBy: 'Decided by', decision: 'Decision comment', viaDelegation: 'via delegation',
    waiting: 'Waiting for your decision', lines: 'Lines', linesCount: 'Lines', addExisting: 'Change qty of an existing line', addNew: 'Add a new line',
    existing: 'Existing line', newLine: 'New line', boqLine: 'BOQ line', searchLine: 'Search by code or name…', currentQty: 'Current qty', newQty: 'New qty',
    oldQty: 'Old qty', deltaQty: 'Δ qty', deltaMoney: 'Δ contract', deltaCost: 'Δ cost', days: 'Days', unitPrice: 'Unit price', rate: 'Unit rate',
    noRate: '— no rate —', removeLine: 'Remove', preview: 'Impact before approval (Կ-6)', previewHint: 'Money = Δqty × frozen contract unit price; days ≈ proportional extension of the line duration',
    saveDraft: 'Save draft', submit: 'Submit for approval', approve: 'Approve', reject: 'Reject', rejectComment: 'Reason for rejection',
    approveComment: 'Comment (optional)', close: 'Close request', confirmDelete: 'Delete the draft request?',
    blocked: { no_approval_right: 'You have no approval right or valid delegation', delegation_limit_exceeded: 'The impact exceeds the limit of your delegation' },
    k7: 'After approval a new line appears in the schedule without dates, and a line with a changed quantity waits for its dates to be re-confirmed (Կ-7). The request closes when scope, budget and schedule agree (Կ-5).',
    closeCheck: 'Close check', readyToClose: 'Dates of all lines are re-confirmed — the request can be closed',
    missing: { needs_reschedule: 'Waiting for date re-confirmation', no_dates: 'No dates', not_applied: 'Not applied' },
    confirmDates: 'Re-confirm dates', confirmDatesHint: 'Edit dates of a line split into several parts in the schedule',
    estimateVersion: 'Estimate version', pmTask: 'PM task', newLineSchedule: 'New line', segments: 'Segments', applied: 'Applied',
    totals: 'Total', empty: 'No change requests yet',
  },
  del: {
    add: 'New delegation', from: 'From', to: 'To', scope: 'Right', validUntil: 'Valid until', maxAmount: 'Max amount', active: 'Active', expired: 'Expired',
    unlimited: 'No limit', scopes: { change_request: 'Approve change requests', act_approve: 'Approve monthly acts' }, hint: 'The client may delegate to another stakeholder with a validity date and a maximum amount (Կ-2, Կ-8)',
    empty: 'No delegations', confirmDelete: 'Revoke the delegation?',
  },
  docs: {
    optional: 'Optional document: it may stay empty or incomplete — it never blocks work or affects the indicators.', edit: 'Edit', preview: 'Preview',
    empty: 'Not filled yet', updated: 'Updated', filled: 'Filled', markdownHint: 'Supported: # heading, - list, **bold**',
    types: {
      charter: 'Project charter', requirements: 'Requirements list', scope_inclusions: 'Inclusions & exclusions', raci: 'Responsibility matrix (RACI)',
      communication_plan: 'Communication plan', procurement_strategy: 'Procurement strategy', decision_log: 'Decision log', lessons_learned: 'Lessons learned', closure_report: 'Closure report',
    },
    guide: {
      charter: 'Purpose, boundaries, responsible people.', requirements: 'Client requirements and how they are met.', scope_inclusions: 'What is included and what is not — to avoid scope disputes.',
      raci: 'Who does, approves, is consulted and informed.', communication_plan: 'Report formats and frequency.', procurement_strategy: 'What is done in-house and what is subcontracted.',
      decision_log: 'Who decided what, when and why.', lessons_learned: 'What to repeat and what to avoid next time.', closure_report: 'Final scope, cost, time, handover.',
    },
  },
  dwg: {
    add: 'New drawing', addRev: 'New revision', code: 'Code', titleField: 'Title', discipline: 'Discipline', current: 'Current revision', rev: 'Revision', note: 'Change description',
    archive: 'Archive', showArchive: 'Show archive', hideArchive: 'Hide archive', noFile: 'No file', open: 'Open', file: 'File', attach: 'Attach file', attached: 'Attached',
    hint: 'Only the current revision is shown on site; older ones stay in the archive (Վ-7)', empty: 'No drawings', noCurrent: 'No revision', uploadedBy: 'Uploaded by',
    disciplines: { AR: 'Architecture', KR: 'Structure', OV: 'HVAC', VK: 'Water & sewerage', EL: 'Electrical', GP: 'Site plan' },
  },
  errors: {
    cr_not_ready_to_close: 'Cannot close yet: dates of the affected lines are not re-confirmed', delegation_limit_exceeded: 'Impact exceeds the delegation limit',
    no_approval_right: 'No approval right', cannot_delegate: 'You cannot delegate this right', self_delegation: 'You cannot delegate to yourself',
    new_line_fields_required: 'A new line needs package, code, name and unit', price_or_rate_required: 'Enter a unit price or pick a rate', cr_locked: 'The request can no longer be edited',
    not_submitted: 'The request is not submitted', schedule_edit_required: 'Schedule edit right required', finish_before_start: 'Finish is before start',
  },
  var: {
    add: 'New explanation', period: 'Period', metric: 'Metric', metrics: { cost: 'Cost', schedule: 'Schedule' }, deviation: 'Deviation, %', cause: 'Cause', action: 'Corrective action',
    author: 'Author', threshold: 'Threshold: {{pct}}%. Deviations above it need a cause and a corrective action (Վ-10)', empty: 'No variance explanations', confirmDelete: 'Delete?',
  },
};

export default { hy, ru, en };
