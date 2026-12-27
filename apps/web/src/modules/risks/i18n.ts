/** Strings of the risks module (namespace "risks"). */
const hy = {
  title: 'Ռիսկեր',
  subtitle: 'Ռիսկերի մատյան, ջերմային քարտեզ, պահուստ և արձագանքման գործողություններ',
  add: 'Նոր ռիսկ', edit: 'Խմբագրել ռիսկը', suggest: 'AI առաջարկներ',
  suggested: '{{count}} նոր առաջարկ ({{source}})', suggestedNone: 'Նոր առաջարկներ չկան', sources: { ai: 'Claude AI', rules: 'ռիսկերի գրադարան' },
  reserveMoney: 'Ռիսկի պահուստ, դրամ', reserveDays: 'Ռիսկի պահուստ, օր', reserveHint: 'Σ հավանականություն/5 × ազդեցություն՝ բաց ռիսկերով', active: 'Ակտիվ ռիսկեր', activeHint: 'բաց և արձագանքման փուլում',
  heat: 'Ջերմային քարտեզ 5×5', probability: 'Հավանականություն', impact: 'Ազդեցություն', clearFilter: 'Մաքրել ֆիլտրը', filtered: 'Ֆիլտր՝ Հ={{p}}, Ա={{i}}',
  proposed: 'AI առաջարկներ՝ սպասում են հաստատման', proposedHint: 'Առաջարկված ռիսկը մատյան է մտնում միայն մարդու հաստատումից հետո (Ռս-3)', approve: 'Ընդունել մատյան', reject: 'Մերժել',
  register: 'Ռիսկերի մատյան', code: 'Կոդ', titleField: 'Ռիսկ', description: 'Նկարագրություն', category: 'Կատեգորիա', p: 'Հ', impactMoney: 'Ազդեցություն, դրամ', impactDays: 'Ազդեցություն, օր',
  level: 'Մակարդակ', score: 'Գնահատական', owner: 'Պատասխանատու', response: 'Արձագանք', responseType: 'Արձագանքի տեսակ', responseAction: 'Արձագանքման գործողություն', task: 'Առաջադրանք',
  makeTask: 'Դարձնել առաջադրանք', taskCreated: 'Առաջադրանքը ստեղծվեց', needResponse: 'Նախ նշեք արձագանքման գործողությունը', showClosed: 'Ցույց տալ փակված և մերժված',
  empty: 'Ռիսկեր դեռ չկան', confirmDelete: 'Ջնջե՞լ ռիսկը', ai: 'AI',
  responseTypes: { avoid: 'Խուսափել', mitigate: 'Նվազեցնել', transfer: 'Փոխանցել', accept: 'Ընդունել' },
  statuses: { proposed: 'Առաջարկված', open: 'Բաց', mitigating: 'Արձագանքում', closed: 'Փակված', rejected: 'Մերժված' },
  categories: { design: 'Նախագծային', schedule: 'Ժամկետ', procurement: 'Գնումներ', resources: 'Ռեսուրսներ', site: 'Շինհրապարակ', safety: 'Անվտանգություն', authorities: 'Գերատեսչություններ', cost: 'Ծախս', equipment: 'Տեխնիկա', finance: 'Ֆինանսներ', quality: 'Որակ', stakeholders: 'Շահակիցներ', scope: 'Ծավալ' },
  pHint: '1 — շատ քիչ հավանական, 5 — գրեթե անխուսափելի',
  errors: { response_required: 'Նախ նշեք արձագանքման գործողությունը', not_proposed: 'Ռիսկն արդեն մշակված է', risk_not_in_register: 'Ռիսկը մատյանում չէ' },
};

type Dict = typeof hy;
type DeepStr<T> = { [K in keyof T]: T[K] extends string ? string : DeepStr<T[K]> };

const ru: DeepStr<Dict> = {
  title: 'Риски',
  subtitle: 'Реестр рисков, тепловая карта, резерв и меры реагирования',
  add: 'Новый риск', edit: 'Изменить риск', suggest: 'Предложения ИИ',
  suggested: 'Новых предложений: {{count}} ({{source}})', suggestedNone: 'Новых предложений нет', sources: { ai: 'Claude AI', rules: 'библиотека рисков' },
  reserveMoney: 'Резерв на риски, деньги', reserveDays: 'Резерв на риски, дни', reserveHint: 'Σ вероятность/5 × влияние по открытым рискам', active: 'Активные риски', activeHint: 'открытые и в работе',
  heat: 'Тепловая карта 5×5', probability: 'Вероятность', impact: 'Влияние', clearFilter: 'Сбросить фильтр', filtered: 'Фильтр: В={{p}}, Вл={{i}}',
  proposed: 'Предложения ИИ — ждут утверждения', proposedHint: 'Предложенный риск попадает в реестр только после утверждения человеком (Ռս-3)', approve: 'Принять в реестр', reject: 'Отклонить',
  register: 'Реестр рисков', code: 'Код', titleField: 'Риск', description: 'Описание', category: 'Категория', p: 'В', impactMoney: 'Влияние, деньги', impactDays: 'Влияние, дни',
  level: 'Уровень', score: 'Оценка', owner: 'Ответственный', response: 'Реагирование', responseType: 'Тип реагирования', responseAction: 'Мера реагирования', task: 'Задача',
  makeTask: 'Сделать задачей', taskCreated: 'Задача создана', needResponse: 'Сначала укажите меру реагирования', showClosed: 'Показать закрытые и отклонённые',
  empty: 'Рисков пока нет', confirmDelete: 'Удалить риск?', ai: 'ИИ',
  responseTypes: { avoid: 'Избежать', mitigate: 'Снизить', transfer: 'Передать', accept: 'Принять' },
  statuses: { proposed: 'Предложен', open: 'Открыт', mitigating: 'Реагирование', closed: 'Закрыт', rejected: 'Отклонён' },
  categories: { design: 'Проектирование', schedule: 'Сроки', procurement: 'Закупки', resources: 'Ресурсы', site: 'Площадка', safety: 'Безопасность', authorities: 'Органы власти', cost: 'Затраты', equipment: 'Техника', finance: 'Финансы', quality: 'Качество', stakeholders: 'Стороны', scope: 'Объём' },
  pHint: '1 — маловероятно, 5 — почти неизбежно',
  errors: { response_required: 'Сначала укажите меру реагирования', not_proposed: 'Риск уже обработан', risk_not_in_register: 'Риск не в реестре' },
};

const en: DeepStr<Dict> = {
  title: 'Risks',
  subtitle: 'Risk register, heat map, reserve and response actions',
  add: 'New risk', edit: 'Edit risk', suggest: 'AI suggestions',
  suggested: '{{count}} new suggestions ({{source}})', suggestedNone: 'No new suggestions', sources: { ai: 'Claude AI', rules: 'risk library' },
  reserveMoney: 'Risk reserve, money', reserveDays: 'Risk reserve, days', reserveHint: 'Σ probability/5 × impact over open risks', active: 'Active risks', activeHint: 'open and mitigating',
  heat: 'Heat map 5×5', probability: 'Probability', impact: 'Impact', clearFilter: 'Clear filter', filtered: 'Filter: P={{p}}, I={{i}}',
  proposed: 'AI suggestions — awaiting approval', proposedHint: 'A suggested risk enters the register only after a human approves it (Ռս-3)', approve: 'Accept into register', reject: 'Reject',
  register: 'Risk register', code: 'Code', titleField: 'Risk', description: 'Description', category: 'Category', p: 'P', impactMoney: 'Impact, money', impactDays: 'Impact, days',
  level: 'Level', score: 'Score', owner: 'Owner', response: 'Response', responseType: 'Response type', responseAction: 'Response action', task: 'Task',
  makeTask: 'Make task', taskCreated: 'Task created', needResponse: 'Enter the response action first', showClosed: 'Show closed and rejected',
  empty: 'No risks yet', confirmDelete: 'Delete the risk?', ai: 'AI',
  responseTypes: { avoid: 'Avoid', mitigate: 'Mitigate', transfer: 'Transfer', accept: 'Accept' },
  statuses: { proposed: 'Proposed', open: 'Open', mitigating: 'Mitigating', closed: 'Closed', rejected: 'Rejected' },
  categories: { design: 'Design', schedule: 'Schedule', procurement: 'Procurement', resources: 'Resources', site: 'Site', safety: 'Safety', authorities: 'Authorities', cost: 'Cost', equipment: 'Equipment', finance: 'Finance', quality: 'Quality', stakeholders: 'Stakeholders', scope: 'Scope' },
  pHint: '1 — very unlikely, 5 — almost certain',
  errors: { response_required: 'Enter the response action first', not_proposed: 'The risk was already processed', risk_not_in_register: 'The risk is not in the register' },
};

export default { hy, ru, en };
