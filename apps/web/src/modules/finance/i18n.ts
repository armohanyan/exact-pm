/** Strings of the finance module (namespace "finance"). */
const hy = {
  title: 'Ֆինանսներ',
  subtitle: 'Նախահաշիվ, պայմանագրեր, վճարումներ և դրամական հոսքեր',
  tabs: { estimate: 'Նախահաշիվ', contracts: 'Պայմանագրեր', payments: 'Վճարումներ', cashflow: 'Cash Flow' },
  dir: { in: 'Մուտք', out: 'Ելք', income: 'Եկամտային', expense: 'Ծախսային' },
  estimate: {
    contractTotal: 'Պայմանագրային արժեք (ընդհանուր)', direct: 'Ուղղակի ծախսեր', cost: 'Ինքնարժեք', unpriced: 'Չգնահատված տողեր', unpricedHint: 'Չգնահատված տողերը չեն անտեսվում (Ֆ-3)՝ գնահատեք դրանք ծավալաթերթում',
    markups: 'Վերադիրներ (Ֆ-9)', markupsHint: 'Ավելանում են հերթով՝ վերադիր ծախսեր → շահույթ → չնախատեսված → ԱԱՀ', materialFactor: 'Նյութի գործակից՝ {{f}} (Ֆ-8)',
    rows: { direct: 'Ուղղակի ծախսեր', overhead: 'Վերադիր ծախսեր', profit: 'Շահույթ', contingency: 'Չնախատեսված ծախսեր', beforeVat: 'Առանց ԱԱՀ', vat: 'ԱԱՀ', total: 'Ընդամենը' },
    byPackage: 'Ըստ աշխատանքային փաթեթների', package: 'Փաթեթ', contract: 'Պայմանագրային', labor: 'Աշխատուժ', material: 'Նյութ', machine: 'Մեքենաներ', costTotal: 'Ինքնարժեք',
    planVsActual: 'Պլան և փաստ ըստ փաթեթի (Ֆ-4)', planned: 'Պլան', actual: 'Փաստ', variance: 'Շեղում', showLines: 'Ցույց տալ տողերը',
    versions: 'Նախահաշվի տարբերակներ (Կ-9)', compare: 'Համեմատել', current: 'Ընթացիկ վիճակ', added: 'Ավելացված տողեր', removed: 'Հեռացված տողեր', changed: 'Փոփոխված տողեր',
    delta: 'Տարբերություն', noChanges: 'Տարբերություն չկա', from: 'Տարբերակ Ա', to: 'Տարբերակ Բ', lines: 'տող', reason: 'Պատճառ', by: 'Ով', export: 'Excel',
    qtyChange: 'Քանակ', priceChange: 'Գին', costChange: 'Ինքնարժեք', noVersions: 'Տարբերակներ դեռ չկան․ դրանք ստեղծվում են նախահաշիվը հաստատելիս',
  },
  contracts: {
    new: 'Նոր պայմանագիր', edit: 'Պայմանագրի խմբագրում', no: 'Համար', title: 'Առարկա', counterparty: 'Կողմ', party: 'Նախագծի կողմ', noParty: '— կապ չկա —', direction: 'Ուղղություն',
    value: 'Արժեք', currency: 'Արժույթ', fxRate: 'Փոխարժեք (դրամ / միավոր)', signedAt: 'Կնքման ամսաթիվ', advance: 'Կանխավճար', recovery: 'Կանխավճարի մարում, %', retention: 'Պահում, %',
    delay: 'Վճարման ուշացում, օր', packages: 'Կապված փաթեթներ', allPackages: 'Կողմի բոլոր փաթեթները', level: 'Մակարդակ', levels: { project: 'Նախագծի', program: 'Ծրագրի' },
    approved: 'Հաստատված ակտեր', paid: 'Վճարված', outstanding: 'Վճարման ենթակա', advancePaid: 'Վճարված կանխավճար', advanceRecovered: 'Մարված կանխավճար', retentionHeld: 'Պահված գումար',
    progress: 'Կատարում', empty: 'Պայմանագրեր դեռ չկան', deleteConfirm: 'Ջնջե՞լ պայմանագիրը', acts: 'ակտ', valueBase: 'Արժեքը {{c}}-ով', status: 'Կարգավիճակ', statuses: { active: 'Գործող', closed: 'Փակված' },
  },
  payments: {
    new: 'Նոր վճարում', date: 'Ամսաթիվ', contract: 'Պայմանագիր', kind: 'Տեսակ', kinds: { advance: 'Կանխավճար', act: 'Ըստ ակտի', retention: 'Պահման վերադարձ', other: 'Այլ' },
    act: 'Ակտ', amount: 'Գումար', rate: 'Օրվա փոխարժեք', amountBase: 'Գումարը {{c}}-ով', note: 'Նշում', empty: 'Վճարումներ դեռ չկան', deleteConfirm: 'Ջնջե՞լ վճարումը',
    rateHint: 'Փոխարժեքը վերցվում է օրվա համար և պահվում գործարքի հետ (Ֆ-27)', linkHint: 'Յուրաքանչյուր փոխանցում կապված է պայմանագրի և ակտի հետ (Ֆ-14)',
    totalIn: 'Մուտքեր', totalOut: 'Ելքեր', noRight: 'Վճարում գրանցելու իրավունք չունեք', approvedActs: 'Հաստատված ակտեր', payable: 'վճարման ենթակա՝ {{v}}',
  },
  cashflow: {
    title: 'Դրամական հոսքեր', mode: { developer: 'Կառուցապատողի տեսք․ ելքը՝ կապալառուների պայմանագրային արժեքը, մուտքը՝ վարկեր, վաճառքներ և այլ աղբյուրներ (Ֆ-25)', contractor: 'Կապալառուի տեսք․ ելքը՝ ինքնարժեքը, մուտքը՝ պատվիրատուից ստացվող գումարները (Ֆ-25)' },
    params: 'Վճարման ուշացում՝ {{d}} օր · պահում՝ {{r}}% (Ֆ-24)',
    plannedIn: 'Պլան. մուտք', plannedOut: 'Պլան. ելք', actualIn: 'Փաստ. մուտք', actualOut: 'Փաստ. ելք', plannedCum: 'Պլան. կուտակային', actualCum: 'Փաստ. կուտակային', plannedNet: 'Պլան. զուտ', actualNet: 'Փաստ. զուտ', month: 'Ամիս',
    chart: 'Ամսական հոսքեր և կուտակային մնացորդ', table: 'Ամսական աղյուսակ', entries: 'Այլ մուտքեր և ելքեր', newEntry: 'Նոր գրառում', source: 'Աղբյուր',
    sources: {
      client_payment: 'Պատվիրատուի վճարում', loan: 'Բանկային վարկ', sales: 'Վաճառքներ', equity: 'Սեփական միջոցներ', other_in: 'Այլ մուտք', subcontract: 'Կապալառուներին', materials: 'Նյութեր',
      labor: 'Աշխատուժ և տեխնիկա', machinery: 'Տեխնիկա', overhead: 'Վերադիր ծախսեր', other_out: 'Այլ ելք', actual_cost: 'Փաստացի ծախս',
    },
    planned: 'Պլանային', actual: 'Փաստացի', empty: 'Գրառումներ չկան', deleteConfirm: 'Ջնջե՞լ գրառումը', bySource: 'Փաստացի ըստ աղբյուրի', onlyActive: 'Միայն ակտիվ ամիսները',
  },
};
type Dict = typeof hy;
type DeepStr<T> = { [K in keyof T]: T[K] extends string ? string : DeepStr<T[K]> };

const ru: DeepStr<Dict> = {
  title: 'Финансы',
  subtitle: 'Смета, договоры, платежи и денежные потоки',
  tabs: { estimate: 'Смета', contracts: 'Договоры', payments: 'Платежи', cashflow: 'Cash Flow' },
  dir: { in: 'Приход', out: 'Расход', income: 'Доходный', expense: 'Расходный' },
  estimate: {
    contractTotal: 'Договорная стоимость (итого)', direct: 'Прямые затраты', cost: 'Себестоимость', unpriced: 'Неоценённые строки', unpricedHint: 'Неоценённые строки не игнорируются (Ֆ-3) — оцените их в ведомости',
    markups: 'Начисления (Ֆ-9)', markupsHint: 'Начисляются последовательно: накладные → прибыль → непредвиденные → НДС', materialFactor: 'Коэффициент материалов: {{f}} (Ֆ-8)',
    rows: { direct: 'Прямые затраты', overhead: 'Накладные расходы', profit: 'Прибыль', contingency: 'Непредвиденные', beforeVat: 'Без НДС', vat: 'НДС', total: 'Итого' },
    byPackage: 'По рабочим пакетам', package: 'Пакет', contract: 'Договорная', labor: 'Труд', material: 'Материал', machine: 'Машины', costTotal: 'Себестоимость',
    planVsActual: 'План и факт по пакетам (Ֆ-4)', planned: 'План', actual: 'Факт', variance: 'Отклонение', showLines: 'Показать строки',
    versions: 'Версии сметы (Կ-9)', compare: 'Сравнить', current: 'Текущее состояние', added: 'Добавленные строки', removed: 'Удалённые строки', changed: 'Изменённые строки',
    delta: 'Разница', noChanges: 'Различий нет', from: 'Версия А', to: 'Версия Б', lines: 'строк', reason: 'Причина', by: 'Кто', export: 'Excel',
    qtyChange: 'Кол-во', priceChange: 'Цена', costChange: 'Себестоимость', noVersions: 'Версий пока нет — они создаются при утверждении сметы',
  },
  contracts: {
    new: 'Новый договор', edit: 'Редактирование договора', no: 'Номер', title: 'Предмет', counterparty: 'Контрагент', party: 'Сторона проекта', noParty: '— без связи —', direction: 'Направление',
    value: 'Стоимость', currency: 'Валюта', fxRate: 'Курс (драм / ед.)', signedAt: 'Дата подписания', advance: 'Аванс', recovery: 'Погашение аванса, %', retention: 'Удержание, %',
    delay: 'Отсрочка платежа, дн.', packages: 'Связанные пакеты', allPackages: 'Все пакеты стороны', level: 'Уровень', levels: { project: 'Проекта', program: 'Программы' },
    approved: 'Утверждённые акты', paid: 'Оплачено', outstanding: 'К оплате', advancePaid: 'Выплаченный аванс', advanceRecovered: 'Погашенный аванс', retentionHeld: 'Удержано',
    progress: 'Выполнение', empty: 'Договоров пока нет', deleteConfirm: 'Удалить договор?', acts: 'акт.', valueBase: 'Стоимость в {{c}}', status: 'Статус', statuses: { active: 'Действующий', closed: 'Закрыт' },
  },
  payments: {
    new: 'Новый платёж', date: 'Дата', contract: 'Договор', kind: 'Вид', kinds: { advance: 'Аванс', act: 'По акту', retention: 'Возврат удержания', other: 'Прочее' },
    act: 'Акт', amount: 'Сумма', rate: 'Курс дня', amountBase: 'Сумма в {{c}}', note: 'Примечание', empty: 'Платежей пока нет', deleteConfirm: 'Удалить платёж?',
    rateHint: 'Курс берётся на дату и сохраняется с операцией (Ֆ-27)', linkHint: 'Каждый перевод привязан к договору и акту (Ֆ-14)',
    totalIn: 'Поступления', totalOut: 'Выплаты', noRight: 'Нет права регистрировать платежи', approvedActs: 'Утверждённые акты', payable: 'к оплате: {{v}}',
  },
  cashflow: {
    title: 'Денежные потоки', mode: { developer: 'Вид девелопера: расход — договорная стоимость подрядчиков, приход — кредиты, продажи и другие источники (Ֆ-25)', contractor: 'Вид подрядчика: расход — себестоимость, приход — оплаты заказчика (Ֆ-25)' },
    params: 'Отсрочка платежа: {{d}} дн. · удержание: {{r}}% (Ֆ-24)',
    plannedIn: 'План. приход', plannedOut: 'План. расход', actualIn: 'Факт. приход', actualOut: 'Факт. расход', plannedCum: 'План. нарастающий', actualCum: 'Факт. нарастающий', plannedNet: 'План. чистый', actualNet: 'Факт. чистый', month: 'Месяц',
    chart: 'Месячные потоки и нарастающий остаток', table: 'Помесячная таблица', entries: 'Прочие поступления и выплаты', newEntry: 'Новая запись', source: 'Источник',
    sources: { client_payment: 'Оплата заказчика', loan: 'Банковский кредит', sales: 'Продажи', equity: 'Собственные средства', other_in: 'Прочий приход', subcontract: 'Подрядчикам', materials: 'Материалы', labor: 'Труд и техника', machinery: 'Техника', overhead: 'Накладные', other_out: 'Прочий расход', actual_cost: 'Фактические затраты' },
    planned: 'Плановая', actual: 'Фактическая', empty: 'Записей нет', deleteConfirm: 'Удалить запись?', bySource: 'Факт по источникам', onlyActive: 'Только активные месяцы',
  },
};
const en: DeepStr<Dict> = {
  title: 'Finance',
  subtitle: 'Estimate, contracts, payments and cash flow',
  tabs: { estimate: 'Estimate', contracts: 'Contracts', payments: 'Payments', cashflow: 'Cash flow' },
  dir: { in: 'In', out: 'Out', income: 'Income', expense: 'Expense' },
  estimate: {
    contractTotal: 'Contract value (total)', direct: 'Direct cost', cost: 'Cost price', unpriced: 'Unpriced lines', unpricedHint: 'Unpriced lines are never silently ignored (Ֆ-3) — price them in the BOQ',
    markups: 'Markups (Ֆ-9)', markupsHint: 'Applied in sequence: overhead → profit → contingency → VAT', materialFactor: 'Material factor: {{f}} (Ֆ-8)',
    rows: { direct: 'Direct cost', overhead: 'Overhead', profit: 'Profit', contingency: 'Contingency', beforeVat: 'Before VAT', vat: 'VAT', total: 'Total' },
    byPackage: 'By work package', package: 'Package', contract: 'Contract', labor: 'Labour', material: 'Material', machine: 'Machinery', costTotal: 'Cost',
    planVsActual: 'Plan vs actual by package (Ֆ-4)', planned: 'Plan', actual: 'Actual', variance: 'Variance', showLines: 'Show lines',
    versions: 'Estimate versions (Կ-9)', compare: 'Compare', current: 'Current state', added: 'Added lines', removed: 'Removed lines', changed: 'Changed lines',
    delta: 'Difference', noChanges: 'No differences', from: 'Version A', to: 'Version B', lines: 'lines', reason: 'Reason', by: 'By', export: 'Excel',
    qtyChange: 'Qty', priceChange: 'Price', costChange: 'Cost', noVersions: 'No versions yet — they are created when the estimate is approved',
  },
  contracts: {
    new: 'New contract', edit: 'Edit contract', no: 'No.', title: 'Subject', counterparty: 'Counterparty', party: 'Project party', noParty: '— not linked —', direction: 'Direction',
    value: 'Value', currency: 'Currency', fxRate: 'Exchange rate (AMD / unit)', signedAt: 'Signed on', advance: 'Advance', recovery: 'Advance recovery, %', retention: 'Retention, %',
    delay: 'Payment delay, days', packages: 'Linked packages', allPackages: "All of the party's packages", level: 'Level', levels: { project: 'Project', program: 'Program' },
    approved: 'Approved acts', paid: 'Paid', outstanding: 'Outstanding', advancePaid: 'Advance paid', advanceRecovered: 'Advance recovered', retentionHeld: 'Retention held',
    progress: 'Progress', empty: 'No contracts yet', deleteConfirm: 'Delete the contract?', acts: 'acts', valueBase: 'Value in {{c}}', status: 'Status', statuses: { active: 'Active', closed: 'Closed' },
  },
  payments: {
    new: 'New payment', date: 'Date', contract: 'Contract', kind: 'Kind', kinds: { advance: 'Advance', act: 'For an act', retention: 'Retention release', other: 'Other' },
    act: 'Act', amount: 'Amount', rate: 'Rate of the day', amountBase: 'Amount in {{c}}', note: 'Note', empty: 'No payments yet', deleteConfirm: 'Delete the payment?',
    rateHint: 'The rate of the day is stored with the transaction (Ֆ-27)', linkHint: 'Every transfer is linked to a contract and an act (Ֆ-14)',
    totalIn: 'Received', totalOut: 'Paid out', noRight: 'You may not record payments', approvedActs: 'Approved acts', payable: 'payable: {{v}}',
  },
  cashflow: {
    title: 'Cash flow', mode: { developer: "Developer view: outflow = contractors' contract value, inflow = loans, sales and other sources (Ֆ-25)", contractor: 'Contractor view: outflow = cost price, inflow = payments from the client (Ֆ-25)' },
    params: 'Payment delay: {{d}} days · retention: {{r}}% (Ֆ-24)',
    plannedIn: 'Planned in', plannedOut: 'Planned out', actualIn: 'Actual in', actualOut: 'Actual out', plannedCum: 'Planned cumulative', actualCum: 'Actual cumulative', plannedNet: 'Planned net', actualNet: 'Actual net', month: 'Month',
    chart: 'Monthly flows and cumulative balance', table: 'Monthly table', entries: 'Other inflows and outflows', newEntry: 'New entry', source: 'Source',
    sources: { client_payment: 'Client payment', loan: 'Bank loan', sales: 'Sales', equity: 'Equity', other_in: 'Other inflow', subcontract: 'To contractors', materials: 'Materials', labor: 'Labour & machinery', machinery: 'Machinery', overhead: 'Overhead', other_out: 'Other outflow', actual_cost: 'Actual cost' },
    planned: 'Planned', actual: 'Actual', empty: 'No entries', deleteConfirm: 'Delete the entry?', bySource: 'Actual by source', onlyActive: 'Active months only',
  },
};
export default { hy, ru, en };
