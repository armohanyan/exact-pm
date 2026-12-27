/** Strings of the scope module (namespace "scope"). Use: const { t } = useTranslation('scope'). */
const hy = {
  title: 'Ծավալաթերթ',
  subtitle: 'Նախագծի մուտքի կետը․ նախահաշիվը, ժամանակացույցը և ռեսուրսները վերցնում են տողերն այստեղից',
  stats: { lines: 'Տողեր', contractDirect: 'Պայմանագրային արժեք (ուղղակի)', costTotal: 'Ինքնարժեք', unpriced: 'Չգնահատված տողեր', drafts: 'Սևագիր տողեր' },
  actions: {
    addLine: 'Նոր տող', packages: 'Փաթեթներ', import: 'Ներմուծել Excel', template: 'Ներմուծման ձևանմուշ', export: 'Excel',
    approve: 'Հաստատել նախահաշիվը', reprice: 'Թարմացնել սևագրերի գները', normBase: 'Նորմատիվ բազա',
  },
  filters: { search: 'Որոնել կոդով կամ անվանումով…', allPackages: 'Բոլոր փաթեթները', allStatuses: 'Բոլոր տողերը', draft: 'Սևագիր', approved: 'Հաստատված', unpriced: 'Չգնահատված', incomplete: 'Թերի նորմաներով' },
  cols: {
    code: 'Կոդ', name: 'Աշխատանք', unit: 'Միավ.', qty: 'Քանակ', floor: 'Հարկ', location: 'Տեղադիրք', rate: 'Միավոր արժեք',
    unitPrice: 'Պայմ. գին', amount: 'Պայմ. գումար', labor: 'Աշխատուժ', material: 'Նյութ', machine: 'Մեքենաներ', costAmount: 'Ինքնարժեք',
    done: 'Կատարված', status: 'Կարգավիճակ',
  },
  subtotal: 'Փաթեթի հանրագումար',
  badges: { unpriced: 'Չգնահատված', incomplete: 'Թերի նորմա', formula: 'հաշվարկ' },
  empty: 'Ծավալաթերթը դատարկ է։ Ավելացրեք տող կամ ներմուծեք Excel-ից։',
  item: {
    newTitle: 'Նոր տող ծավալաթերթում', editTitle: 'Տողի խմբագրում', package: 'Աշխատանքային փաթեթ', rate: 'Միավոր արժեք (նորմատիվ բազայից)',
    noRate: '— առանց միավոր արժեքի —', manual: 'Գները ձեռքով', contractPrice: 'Պայմանագրային գին միավորի համար',
    costLabor: 'Աշխատուժ / միավոր', costMaterial: 'Նյութ / միավոր', costMachine: 'Մեքենաներ / միավոր',
    formula: 'Հաշվարկ (օր.՝ 217×1.1)', formulaResult: 'Արդյունք՝ {{v}}', formulaBad: 'Բանաձևը սխալ է',
    approvedLocked: 'Տողը հաստատված է․ քանակը և գները փոխվում են միայն հաստատված փոփոխության հայտով (Ծ-5)',
    frozen: 'Միավոր արժեքն ընտրելիս գները ֆիքսվում են տողում․ բազայի հետագա փոփոխությունները հաստատված տողերին չեն ազդում (Ֆ-5)',
    deleteConfirm: 'Ջնջե՞լ այս սևագիր տողը և նրա ժամանակացույցի տողը',
    created: 'Տողն ավելացվեց, ժամանակացույցում ստեղծվեց համապատասխան տող',
    ratePrices: 'Պայմ.՝ {{c}} · Ինքնարժեք՝ {{k}}',
  },
  pkg: {
    title: 'Աշխատանքային փաթեթներ', add: 'Նոր փաթեթ', code: 'Կոդ', name: 'Անվանում', building: 'Շենք', party: 'Կապալառու',
    noParty: '— սեփական ուժերով —', lines: 'Տողեր', deleteConfirm: 'Ջնջե՞լ փաթեթը', singleBuilding: 'Նախագիծը մեկ շենք է․ շենքի մակարդակը լրացվում է ավտոմատ (Ծ-6)',
    addBuilding: 'Նոր շենք', buildings: 'Շենքեր',
  },
  approve: {
    title: 'Նախահաշվի հաստատում', text: '{{n}} սևագիր տող կհաստատվի, և կպահպանվի նախահաշվի նոր տարբերակ (Կ-9)։ Հաստատվելուց հետո քանակը փոխվում է միայն փոփոխության հայտով։',
    label: 'Տարբերակի անվանում', reason: 'Պատճառ / մեկնաբանություն', done: 'Նախահաշիվը հաստատված է',
  },
  reprice: { confirm: 'Սևագիր տողերի գները թարմացնե՞լ նորմատիվ բազայից։ Հաստատված տողերը չեն փոխվի (Ֆ-5)։', done: 'Թարմացվեց {{n}} տող' },
  import: {
    title: 'Ծավալաթերթի ներմուծում Excel-ից', intro: 'Ձևանմուշում կան նաև աշխատուժի, նյութի, մեքենաների արժեքների, պայմանագրային գնի, մարդ-ժամի, մեքենա-ժամի և նյութերի նորմաների սյունակներ։ Ներմուծված աշխատանքները, գներն ու նորմաներն ավտոմատ անցնում են նորմատիվ բազա (Ֆ-16)։',
    choose: 'Ընտրել ֆայլ', preview: 'Նախադիտում', rows: 'Տողեր', valid: 'Ճիշտ', invalid: 'Սխալներով', conflicts: 'Տարբերություններ բազայի հետ', newPackages: 'Նոր փաթեթներ',
    errors: 'Սխալներ', row: 'Տող', column: 'Սյունակ', value: 'Արժեք', status: 'Վիճակ', ok: 'Ճիշտ', hasError: 'Սխալ', willSkip: 'Սխալով տողերը չեն ներմուծվի',
    conflictTitle: 'Նույն աշխատանքը բազայում արդեն կա այլ գնով կամ նորմայով (Ֆ-18)', existing: 'Բազայում', incoming: 'Ֆայլում', keep: 'Թողնել բազայինը', replace: 'Փոխարինել',
    commit: 'Ներմուծել {{n}} տող', result: 'Ներմուծվեց {{lines}} տող․ նոր միավոր արժեքներ՝ {{ratesCreated}}, փոխարինված՝ {{ratesReplaced}}, նոր նյութեր՝ {{materialsCreated}}',
    materialConflict: 'Նյութի գինը տարբեր է՝ {{code}}: բազայում {{a}}, ֆայլում {{b}}',
    codes: {
      required: 'Պարտադիր դաշտ', unknown_unit: 'Անհայտ միավոր', unknown_package: 'Անհայտ փաթեթ (նշեք նաև անվանումը՝ նորը ստեղծելու համար)',
      bad_number: 'Թիվը սխալ է', bad_formula: 'Բանաձևը սխալ է', negative: 'Բացասական արժեք', bad_norm: 'Նորման սխալ է', material_price_required: 'Նոր նյութի գինը պարտադիր է',
    },
    warnings: { formula_mismatch: 'Քանակը չի համընկնում հաշվարկին', duplicate_in_file: 'Կրկնվող տող', incomplete_hours: 'Մարդ-ժամը դատարկ է՝ թերի (Ֆ-17)' },
    fields: { laborCost: 'Աշխատուժ', machineCost: 'Մեքենաներ', materialCost: 'Նյութ', contractPrice: 'Պայմ. գին', laborHours: 'Մարդ-ժամ', machineHours: 'Մեքենա-ժամ', materials: 'Նորմաներ' },
    newPackage: 'նոր փաթեթ',
  },
};

type Dict = typeof hy;
type DeepStr<T> = { [K in keyof T]: T[K] extends string ? string : DeepStr<T[K]> };

const ru: DeepStr<Dict> = {
  title: 'Ведомость объёмов',
  subtitle: 'Точка входа проекта: смета, график и ресурсы берут строки отсюда',
  stats: { lines: 'Строки', contractDirect: 'Договорная стоимость (прямая)', costTotal: 'Себестоимость', unpriced: 'Неоценённые строки', drafts: 'Черновые строки' },
  actions: { addLine: 'Новая строка', packages: 'Пакеты', import: 'Импорт Excel', template: 'Шаблон импорта', export: 'Excel', approve: 'Утвердить смету', reprice: 'Обновить цены черновиков', normBase: 'Нормативная база' },
  filters: { search: 'Поиск по коду или наименованию…', allPackages: 'Все пакеты', allStatuses: 'Все строки', draft: 'Черновик', approved: 'Утверждено', unpriced: 'Неоценённые', incomplete: 'С неполными нормами' },
  cols: { code: 'Код', name: 'Работа', unit: 'Ед.', qty: 'Кол-во', floor: 'Этаж', location: 'Место', rate: 'Расценка', unitPrice: 'Дог. цена', amount: 'Дог. сумма', labor: 'Труд', material: 'Материал', machine: 'Машины', costAmount: 'Себестоимость', done: 'Выполнено', status: 'Статус' },
  subtotal: 'Итого по пакету',
  badges: { unpriced: 'Не оценено', incomplete: 'Неполная норма', formula: 'расчёт' },
  empty: 'Ведомость пуста. Добавьте строку или импортируйте из Excel.',
  item: {
    newTitle: 'Новая строка ведомости', editTitle: 'Редактирование строки', package: 'Рабочий пакет', rate: 'Единичная расценка (из нормативной базы)', noRate: '— без расценки —', manual: 'Цены вручную',
    contractPrice: 'Договорная цена за единицу', costLabor: 'Труд / ед.', costMaterial: 'Материал / ед.', costMachine: 'Машины / ед.', formula: 'Расчёт (напр. 217×1.1)', formulaResult: 'Результат: {{v}}', formulaBad: 'Ошибка в формуле',
    approvedLocked: 'Строка утверждена: количество и цены меняются только утверждённым запросом на изменение (Ծ-5)',
    frozen: 'При выборе расценки цены фиксируются в строке; дальнейшие изменения базы не влияют на утверждённые строки (Ֆ-5)',
    deleteConfirm: 'Удалить эту черновую строку и её строку графика?', created: 'Строка добавлена, в графике создана соответствующая строка', ratePrices: 'Дог.: {{c}} · Себест.: {{k}}',
  },
  pkg: { title: 'Рабочие пакеты', add: 'Новый пакет', code: 'Код', name: 'Наименование', building: 'Здание', party: 'Подрядчик', noParty: '— собственными силами —', lines: 'Строки', deleteConfirm: 'Удалить пакет?', singleBuilding: 'Проект — одно здание: уровень здания заполняется автоматически (Ծ-6)', addBuilding: 'Новое здание', buildings: 'Здания' },
  approve: { title: 'Утверждение сметы', text: 'Будет утверждено {{n}} черновых строк и сохранена новая версия сметы (Կ-9). После утверждения объём меняется только запросом на изменение.', label: 'Название версии', reason: 'Причина / комментарий', done: 'Смета утверждена' },
  reprice: { confirm: 'Обновить цены черновых строк из нормативной базы? Утверждённые строки не изменятся (Ֆ-5).', done: 'Обновлено строк: {{n}}' },
  import: {
    title: 'Импорт ведомости из Excel', intro: 'В шаблоне есть колонки стоимости труда, материалов, машин, договорной цены, человеко-часов, машино-часов и норм материалов. Импортированные работы, цены и нормы автоматически попадают в нормативную базу (Ֆ-16).',
    choose: 'Выбрать файл', preview: 'Предпросмотр', rows: 'Строки', valid: 'Верные', invalid: 'С ошибками', conflicts: 'Расхождения с базой', newPackages: 'Новые пакеты', errors: 'Ошибки', row: 'Строка', column: 'Колонка', value: 'Значение', status: 'Состояние', ok: 'Верно', hasError: 'Ошибка', willSkip: 'Строки с ошибками не будут импортированы',
    conflictTitle: 'Такая работа уже есть в базе с другой ценой или нормой (Ֆ-18)', existing: 'В базе', incoming: 'В файле', keep: 'Оставить базовую', replace: 'Заменить', commit: 'Импортировать строк: {{n}}',
    result: 'Импортировано строк: {{lines}}; новых расценок: {{ratesCreated}}, заменено: {{ratesReplaced}}, новых материалов: {{materialsCreated}}', materialConflict: 'Цена материала отличается: {{code}}: в базе {{a}}, в файле {{b}}',
    codes: { required: 'Обязательное поле', unknown_unit: 'Неизвестная единица', unknown_package: 'Неизвестный пакет (укажите наименование, чтобы создать новый)', bad_number: 'Неверное число', bad_formula: 'Ошибка в формуле', negative: 'Отрицательное значение', bad_norm: 'Неверная норма', material_price_required: 'Для нового материала нужна цена' },
    warnings: { formula_mismatch: 'Количество не совпадает с расчётом', duplicate_in_file: 'Повторяющаяся строка', incomplete_hours: 'Нет человеко-часов — неполная (Ֆ-17)' },
    fields: { laborCost: 'Труд', machineCost: 'Машины', materialCost: 'Материал', contractPrice: 'Дог. цена', laborHours: 'Чел.-ч', machineHours: 'Маш.-ч', materials: 'Нормы' },
    newPackage: 'новый пакет',
  },
};

const en: DeepStr<Dict> = {
  title: 'Bill of quantities',
  subtitle: 'The entry point of the project: the estimate, schedule and resources take their lines from here',
  stats: { lines: 'Lines', contractDirect: 'Contract value (direct)', costTotal: 'Cost price', unpriced: 'Unpriced lines', drafts: 'Draft lines' },
  actions: { addLine: 'New line', packages: 'Packages', import: 'Import Excel', template: 'Import template', export: 'Excel', approve: 'Approve estimate', reprice: 'Reprice draft lines', normBase: 'Norm base' },
  filters: { search: 'Search by code or name…', allPackages: 'All packages', allStatuses: 'All lines', draft: 'Draft', approved: 'Approved', unpriced: 'Unpriced', incomplete: 'Incomplete norms' },
  cols: { code: 'Code', name: 'Work', unit: 'Unit', qty: 'Qty', floor: 'Floor', location: 'Location', rate: 'Unit rate', unitPrice: 'Unit price', amount: 'Amount', labor: 'Labour', material: 'Material', machine: 'Machinery', costAmount: 'Cost', done: 'Done', status: 'Status' },
  subtotal: 'Package subtotal',
  badges: { unpriced: 'Unpriced', incomplete: 'Incomplete norm', formula: 'formula' },
  empty: 'The BOQ is empty. Add a line or import from Excel.',
  item: {
    newTitle: 'New BOQ line', editTitle: 'Edit line', package: 'Work package', rate: 'Unit rate (from the norm base)', noRate: '— no unit rate —', manual: 'Manual prices',
    contractPrice: 'Contract price per unit', costLabor: 'Labour / unit', costMaterial: 'Material / unit', costMachine: 'Machinery / unit', formula: 'Formula (e.g. 217×1.1)', formulaResult: 'Result: {{v}}', formulaBad: 'Invalid formula',
    approvedLocked: 'This line is approved: quantity and prices change only through an approved change request (Ծ-5)',
    frozen: 'Selecting a unit rate freezes its prices on the line; later norm-base changes never affect approved lines (Ֆ-5)',
    deleteConfirm: 'Delete this draft line and its schedule row?', created: 'Line added; a schedule row was created for it', ratePrices: 'Contract: {{c}} · Cost: {{k}}',
  },
  pkg: { title: 'Work packages', add: 'New package', code: 'Code', name: 'Name', building: 'Building', party: 'Contractor', noParty: '— own forces —', lines: 'Lines', deleteConfirm: 'Delete the package?', singleBuilding: 'Single-building project: the building level is filled automatically (Ծ-6)', addBuilding: 'New building', buildings: 'Buildings' },
  approve: { title: 'Approve estimate', text: '{{n}} draft lines will be approved and a new estimate version saved (Կ-9). After approval quantities change only through change requests.', label: 'Version name', reason: 'Reason / comment', done: 'Estimate approved' },
  reprice: { confirm: 'Update the prices of draft lines from the norm base? Approved lines are not changed (Ֆ-5).', done: '{{n}} lines repriced' },
  import: {
    title: 'Import BOQ from Excel', intro: 'The template also has labour, material, machinery cost, contract price, man-hours, machine-hours and material norm columns. Imported works, prices and norms are added to the norm base automatically (Ֆ-16).',
    choose: 'Choose file', preview: 'Preview', rows: 'Rows', valid: 'Valid', invalid: 'With errors', conflicts: 'Differences with the base', newPackages: 'New packages', errors: 'Errors', row: 'Row', column: 'Column', value: 'Value', status: 'Status', ok: 'OK', hasError: 'Error', willSkip: 'Rows with errors will be skipped',
    conflictTitle: 'The same work already exists in the base with a different price or norm (Ֆ-18)', existing: 'In base', incoming: 'In file', keep: 'Keep base', replace: 'Replace', commit: 'Import {{n}} lines',
    result: 'Imported {{lines}} lines; new rates: {{ratesCreated}}, replaced: {{ratesReplaced}}, new materials: {{materialsCreated}}', materialConflict: 'Material price differs: {{code}}: base {{a}}, file {{b}}',
    codes: { required: 'Required', unknown_unit: 'Unknown unit', unknown_package: 'Unknown package (give its name to create it)', bad_number: 'Invalid number', bad_formula: 'Invalid formula', negative: 'Negative value', bad_norm: 'Invalid norm', material_price_required: 'A new material needs a price' },
    warnings: { formula_mismatch: 'Quantity differs from the formula', duplicate_in_file: 'Duplicate row', incomplete_hours: 'No man-hours — incomplete (Ֆ-17)' },
    fields: { laborCost: 'Labour', machineCost: 'Machinery', materialCost: 'Material', contractPrice: 'Contract price', laborHours: 'Man-h', machineHours: 'Machine-h', materials: 'Norms' },
    newPackage: 'new package',
  },
};

export default { hy, ru, en };
