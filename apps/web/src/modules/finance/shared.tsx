/** Helpers shared by the Scope, Norm base, Finance and Acts modules. */
import { useEffect, useState } from 'react';
import i18n from 'i18next';
import { useTranslation } from 'react-i18next';
import { CURRENCIES, UNITS } from '@exact/shared';
import { api } from '@/lib/api';
import { Badge } from '@/components/ui';

/**
 * Error codes returned by our endpoints, merged into the common "errors" namespace so that toasts
 * (useAction → errorText) show a translated message.
 */
const ERRORS = {
  hy: {
    approved_requires_change_request: 'Հաստատված ծավալը փոխվում է միայն հաստատված փոփոխության հայտով',
    bad_formula: 'Հաշվարկի բանաձևը սխալ է',
    unknown_package: 'Անհայտ աշխատանքային փաթեթ',
    unknown_rate: 'Անհայտ միավոր արժեք',
    boq_item_in_use: 'Տողը օգտագործվում է այլ բաժիններում',
    package_in_use: 'Փաթեթը դատարկ չէ',
    approval_forbidden: 'Հաստատման իրավունք չունեք',
    over_contract: 'Կուտակային ծավալը գերազանցում է ծավալաթերթի քանակը․ անհրաժեշտ է հաստատված փոփոխության հայտ',
    quality_gate: 'Աշխատանքը չունի հաստատված որակի ստուգաթերթ (Վ-15)',
    act_exists: 'Այս ամսվա համար ակտն արդեն կա',
    act_locked: 'Ակտն արդեն ներկայացված է և չի խմբագրվում',
    act_empty: 'Ակտում ծավալ չկա',
    checks_pending: 'Ակտը դեռ չի ստուգվել գլխավոր ինժեների և տեխնիկական հսկողի կողմից',
    already_checked: 'Դուք արդեն ստուգել եք այս ակտը',
    act_not_ready: 'Ակտը պատրաստ չէ հաստատման',
    act_not_submitted: 'Ակտը ներկայացված չէ',
    check_not_required: 'Այս փաթեթում ստուգման քայլ չկա',
    act_required: 'Վճարումը պետք է կապված լինի հաստատված ակտի հետ',
    act_not_approved: 'Ակտը դեռ հաստատված չէ',
    fx_rate_missing: 'Այդ օրվա փոխարժեքը բացակայում է․ մուտքագրեք ձեռքով',
    contract_in_use: 'Պայմանագիրն ունի ակտեր կամ վճարումներ',
    not_contract_owner: 'Պայմանագիրը խմբագրում է միայն այն կնքած կողմը',
    owner_only: 'Հասանելի է միայն նախագծի սեփականատիրոջը',
    code_taken: 'Այս կոդն արդեն կա',
    material_in_use: 'Նյութը օգտագործվում է',
    rate_in_use: 'Միավոր արժեքն օգտագործվում է ծավալաթերթում',
    bad_excel_file: 'Excel ֆայլը չհաջողվեց կարդալ',
    unknown_contract: 'Անհայտ պայմանագիր',
    unknown_party: 'Անհայտ կողմ',
    prices_hidden: 'Գները ձեզ համար թաքցված են',
  },
  ru: {
    approved_requires_change_request: 'Утверждённый объём меняется только утверждённым запросом на изменение',
    bad_formula: 'Ошибка в формуле расчёта',
    unknown_package: 'Неизвестный рабочий пакет',
    unknown_rate: 'Неизвестная единичная расценка',
    boq_item_in_use: 'Строка используется в других разделах',
    package_in_use: 'Пакет не пуст',
    approval_forbidden: 'Нет права утверждения',
    over_contract: 'Нарастающий объём превышает объём ведомости — нужен утверждённый запрос на изменение',
    quality_gate: 'Нет утверждённого чек-листа качества (Վ-15)',
    act_exists: 'Акт за этот месяц уже существует',
    act_locked: 'Акт уже отправлен и не редактируется',
    act_empty: 'В акте нет объёмов',
    checks_pending: 'Акт ещё не проверен главным инженером и техническим надзором',
    already_checked: 'Вы уже проверили этот акт',
    act_not_ready: 'Акт не готов к утверждению',
    act_not_submitted: 'Акт не отправлен',
    check_not_required: 'В этом пакете нет шага проверки',
    act_required: 'Платёж должен быть привязан к утверждённому акту',
    act_not_approved: 'Акт ещё не утверждён',
    fx_rate_missing: 'Нет курса на эту дату — введите вручную',
    contract_in_use: 'По договору есть акты или платежи',
    not_contract_owner: 'Договор редактирует только сторона, заключившая его',
    owner_only: 'Доступно только владельцу проекта',
    code_taken: 'Такой код уже есть',
    material_in_use: 'Материал используется',
    rate_in_use: 'Расценка используется в ведомости',
    bad_excel_file: 'Не удалось прочитать файл Excel',
    unknown_contract: 'Неизвестный договор',
    unknown_party: 'Неизвестная сторона',
    prices_hidden: 'Цены для вас скрыты',
  },
  en: {
    approved_requires_change_request: 'An approved quantity changes only through an approved change request',
    bad_formula: 'Invalid quantity formula',
    unknown_package: 'Unknown work package',
    unknown_rate: 'Unknown unit rate',
    boq_item_in_use: 'The line is used in other modules',
    package_in_use: 'The package is not empty',
    approval_forbidden: 'You do not have this approval right',
    over_contract: 'Cumulative quantity exceeds the BOQ quantity — an approved change request is required',
    quality_gate: 'No approved quality checklist for this work (Վ-15)',
    act_exists: 'An act for this month already exists',
    act_locked: 'The act has been submitted and is locked',
    act_empty: 'The act has no quantities',
    checks_pending: 'The act has not yet been checked by the chief engineer and the technical supervisor',
    already_checked: 'You have already checked this act',
    act_not_ready: 'The act is not ready for approval',
    act_not_submitted: 'The act is not submitted',
    check_not_required: 'No check step on this tier',
    act_required: 'The payment must be linked to an approved act',
    act_not_approved: 'The act is not approved yet',
    fx_rate_missing: 'No exchange rate for that day — enter it manually',
    contract_in_use: 'The contract has acts or payments',
    not_contract_owner: 'Only the party that signed the contract can edit it',
    owner_only: 'Available to the project owner only',
    code_taken: 'This code already exists',
    material_in_use: 'The material is in use',
    rate_in_use: 'The rate is used in a BOQ',
    bad_excel_file: 'Could not read the Excel file',
    unknown_contract: 'Unknown contract',
    unknown_party: 'Unknown party',
    prices_hidden: 'Prices are hidden for you',
  },
};
let registered = false;
export function useFinanceErrors() {
  if (!registered && i18n.isInitialized) {
    for (const l of ['hy', 'ru', 'en'] as const) i18n.addResourceBundle(l, 'common', { errors: ERRORS[l] }, true, false);
    registered = true;
  }
}

export const unitOptions = (t: (k: string) => string) => UNITS.map((u) => ({ value: u, label: t(`units.${u}`) }));
export const currencyOptions = CURRENCIES.map((c) => ({ value: c, label: c }));

/** Rate of the day for a currency (Ֆ-27), AMD per unit. */
export function useFxRate(currency: string, date: string | null | undefined, onRate: (r: number | null) => void) {
  useEffect(() => {
    if (!date || currency === 'AMD') {
      onRate(currency === 'AMD' ? 1 : null);
      return;
    }
    let off = false;
    api
      .get<{ rate: number | null }>(`/fx-rates/lookup?date=${date}&currency=${currency}`)
      .then((r) => !off && onRate(r.rate))
      .catch(() => !off && onRate(null));
    return () => {
      off = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currency, date]);
}

/** Controlled number input that keeps the typed text (commas, empty) while editing. */
export function NumInput({ value, onChange, className, disabled, placeholder, step, min }: { value: number | null | undefined; onChange: (v: number | null) => void; className?: string; disabled?: boolean; placeholder?: string; step?: string; min?: number }) {
  const [text, setText] = useState(value == null ? '' : String(value));
  useEffect(() => {
    const cur = text.trim() === '' ? null : Number(text.replace(',', '.'));
    if (cur !== value) setText(value == null ? '' : String(value));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);
  return (
    <input
      inputMode="decimal"
      type="text"
      step={step}
      min={min}
      disabled={disabled}
      placeholder={placeholder}
      value={text}
      onChange={(e) => {
        setText(e.target.value);
        const s = e.target.value.replace(/\s/g, '').replace(',', '.');
        if (s === '') onChange(null);
        else if (Number.isFinite(Number(s))) onChange(Number(s));
      }}
      className={
        className ??
        'block w-full rounded-lg border-0 bg-white px-3 py-2 text-sm text-slate-800 ring-1 ring-inset ring-slate-300 placeholder:text-slate-400 focus:ring-2 focus:ring-inset focus:ring-brand-500 disabled:bg-slate-50 disabled:text-slate-500'
      }
    />
  );
}

export function DirectionBadge({ dir }: { dir: 'in' | 'out' | 'income' | 'expense' }) {
  const { t } = useTranslation('finance');
  const income = dir === 'in' || dir === 'income';
  return <Badge tone={income ? 'green' : 'red'}>{t(`dir.${dir}`)}</Badge>;
}

export const pct = (n: number | null | undefined) => (n == null ? '—' : `${Math.round(n * 1000) / 10}%`);
