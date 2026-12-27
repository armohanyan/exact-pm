/** Strings of the norm base module (namespace "normbase"). */
const hy = {
  title: 'Նորմատիվ բազա',
  subtitle: 'Կազմակերպության միավոր արժեքները և նյութերը՝ մեկ գնով (Մ-7, Ֆ-1, Ֆ-10)։ Նախագիծը կարող է ունենալ իր գները։',
  tabs: { rates: 'Միավոր արժեքներ', materials: 'Նյութեր' },
  filters: { search: 'Որոնել կոդով կամ անվանումով…', allScopes: 'Բազային և նախագծային', org: 'Միայն բազային', project: 'Միայն նախագծային', incomplete: 'Միայն թերի' },
  cols: {
    code: 'Կոդ', name: 'Անվանում', unit: 'Միավ.', labor: 'Աշխատուժ', material: 'Նյութ', machine: 'Մեքենաներ', cost: 'Ինքնարժեք', contract: 'Պայմ. գին',
    laborHours: 'Մարդ-ժամ', machineHours: 'Մեքենա-ժամ', source: 'Աղբյուր', used: 'Օգտագործված', price: 'Գին', currency: 'Արժույթ', updated: 'Թարմացված',
  },
  badges: { incomplete: 'Թերի', project: 'Նախագծի գին' },
  rate: {
    new: 'Նոր միավոր արժեք', edit: 'Միավոր արժեքի խմբագրում', project: 'Նախագիծ (դատարկ՝ բազային)', orgBase: '— կազմակերպության բազա —',
    laborCost: 'Աշխատուժ / միավոր', machineCost: 'Մեքենաներ / միավոր', materialOverride: 'Նյութ / միավոր (եթե նորմաներ չկան)', contractPrice: 'Պայմանագրային գին',
    laborHours: 'Մարդ-ժամ / միավոր', machineHours: 'Մեքենա-ժամ / միավոր', norms: 'Նյութերի նորմաներ', addNorm: 'Ավելացնել նյութ', norm: 'Նորմա', material: 'Նյութ',
    materialCost: 'Նյութի արժեք = Σ նորմա × գին × գործակից (Ֆ-8)', total: 'Ինքնարժեք միավորի համար', incompleteHint: 'Առանց մարդ-ժամի աշխատանքը նշվում է որպես թերի (Ֆ-17)',
    override: 'Ստեղծել նախագծային գին', overrideFor: 'Նախագծի համար', frozenHint: 'Գնի փոփոխությունը չի փոխում արդեն հաստատված նախահաշիվները (Ֆ-5)։ Սևագիր տողերը թարմացվում են ծավալաթերթից։',
    deleteConfirm: 'Ջնջե՞լ միավոր արժեքը',
  },
  material: { new: 'Նոր նյութ', edit: 'Նյութի խմբագրում', deleteConfirm: 'Ջնջե՞լ նյութը', single: 'Նյութի գինը պահվում է մեկ տեղում և օգտագործվում բոլոր նորմաներում (Ֆ-10)' },
  empty: 'Բազան դատարկ է',
};
type Dict = typeof hy;
type DeepStr<T> = { [K in keyof T]: T[K] extends string ? string : DeepStr<T[K]> };

const ru: DeepStr<Dict> = {
  title: 'Нормативная база',
  subtitle: 'Единичные расценки и материалы организации, с одной ценой (Մ-7, Ֆ-1, Ֆ-10). У проекта могут быть свои цены.',
  tabs: { rates: 'Единичные расценки', materials: 'Материалы' },
  filters: { search: 'Поиск по коду или наименованию…', allScopes: 'Базовые и проектные', org: 'Только базовые', project: 'Только проектные', incomplete: 'Только неполные' },
  cols: { code: 'Код', name: 'Наименование', unit: 'Ед.', labor: 'Труд', material: 'Материал', machine: 'Машины', cost: 'Себестоимость', contract: 'Дог. цена', laborHours: 'Чел.-ч', machineHours: 'Маш.-ч', source: 'Источник', used: 'Использовано', price: 'Цена', currency: 'Валюта', updated: 'Обновлено' },
  badges: { incomplete: 'Неполная', project: 'Цена проекта' },
  rate: {
    new: 'Новая расценка', edit: 'Редактирование расценки', project: 'Проект (пусто — базовая)', orgBase: '— база организации —', laborCost: 'Труд / ед.', machineCost: 'Машины / ед.',
    materialOverride: 'Материал / ед. (если нет норм)', contractPrice: 'Договорная цена', laborHours: 'Чел.-ч / ед.', machineHours: 'Маш.-ч / ед.', norms: 'Нормы материалов', addNorm: 'Добавить материал', norm: 'Норма', material: 'Материал',
    materialCost: 'Стоимость материала = Σ норма × цена × коэффициент (Ֆ-8)', total: 'Себестоимость за единицу', incompleteHint: 'Без человеко-часов работа помечается как неполная (Ֆ-17)',
    override: 'Создать цену проекта', overrideFor: 'Для проекта', frozenHint: 'Изменение цены не меняет уже утверждённые сметы (Ֆ-5). Черновые строки обновляются из ведомости.', deleteConfirm: 'Удалить расценку?',
  },
  material: { new: 'Новый материал', edit: 'Редактирование материала', deleteConfirm: 'Удалить материал?', single: 'Цена материала хранится в одном месте и используется во всех нормах (Ֆ-10)' },
  empty: 'База пуста',
};
const en: DeepStr<Dict> = {
  title: 'Norm base',
  subtitle: 'Organization unit rates and materials with one price each (Մ-7, Ֆ-1, Ֆ-10). A project may have its own prices.',
  tabs: { rates: 'Unit rates', materials: 'Materials' },
  filters: { search: 'Search by code or name…', allScopes: 'Base and project', org: 'Base only', project: 'Project only', incomplete: 'Incomplete only' },
  cols: { code: 'Code', name: 'Name', unit: 'Unit', labor: 'Labour', material: 'Material', machine: 'Machinery', cost: 'Cost', contract: 'Contract price', laborHours: 'Man-h', machineHours: 'Machine-h', source: 'Source', used: 'Used in', price: 'Price', currency: 'Currency', updated: 'Updated' },
  badges: { incomplete: 'Incomplete', project: 'Project price' },
  rate: {
    new: 'New unit rate', edit: 'Edit unit rate', project: 'Project (empty = base)', orgBase: '— organization base —', laborCost: 'Labour / unit', machineCost: 'Machinery / unit',
    materialOverride: 'Material / unit (when no norms)', contractPrice: 'Contract price', laborHours: 'Man-hours / unit', machineHours: 'Machine-hours / unit', norms: 'Material norms', addNorm: 'Add material', norm: 'Norm', material: 'Material',
    materialCost: 'Material cost = Σ norm × price × factor (Ֆ-8)', total: 'Cost per unit', incompleteHint: 'Without man-hours the work is flagged incomplete (Ֆ-17)',
    override: 'Create project price', overrideFor: 'For project', frozenHint: 'Price changes never change approved estimates (Ֆ-5). Draft lines are repriced from the BOQ.', deleteConfirm: 'Delete the unit rate?',
  },
  material: { new: 'New material', edit: 'Edit material', deleteConfirm: 'Delete the material?', single: 'A material price is kept in one place and used by every norm (Ֆ-10)' },
  empty: 'The base is empty',
};
export default { hy, ru, en };
