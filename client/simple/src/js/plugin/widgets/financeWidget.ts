// SPDX-License-Identifier: AGPL-3.0-or-later

import { el, formatNumber, rangeControl } from "./dom.ts";
import { t } from "./i18n.ts";

/** Monthly payment of a fixed-rate loan: principal * r / (1 - (1 + r)^-n). */
export const loanPayment = (principal: number, yearlyRate: number, years: number): number => {
  const months = years * 12;
  if (months <= 0) return 0;
  const monthlyRate = yearlyRate / 100 / 12;
  if (monthlyRate === 0) return principal / months;
  const factor = (1 + monthlyRate) ** months;
  return (principal * monthlyRate * factor) / (factor - 1);
};

/** Compound savings after *years* with an initial sum and monthly deposits. */
export const savingsTotal = (principal: number, yearlyRate: number, years: number, monthlyDeposit: number): number => {
  const months = years * 12;
  const monthlyRate = yearlyRate / 100 / 12;
  let total = principal;
  for (let i = 0; i < months; i += 1) {
    total = total * (1 + monthlyRate) + monthlyDeposit;
  }
  return total;
};

const render = (): HTMLElement => {
  const defaults = { principal: 100_000, rate: 12, years: 5, deposit: 5000 };
  const result = el("output", "answer-widget-result");
  result.setAttribute("aria-live", "polite");

  const principal = rangeControl(t("widget_amount", "Amount"), 1000, 1_000_000, 1000, defaults.principal, (v) =>
    formatNumber(v)
  );
  const rate = rangeControl(t("widget_rate", "Rate, %"), 0, 30, 0.5, defaults.rate, (v) => `${v}%`);
  const years = rangeControl(
    t("widget_years", "Years"),
    1,
    30,
    1,
    defaults.years,
    (v) => `${v} ${t("widget_year_short", "y")}`
  );
  const deposit = rangeControl(t("widget_deposit", "Monthly deposit"), 0, 50_000, 500, defaults.deposit, (v) =>
    formatNumber(v)
  );

  const update = (): void => {
    const loan = loanPayment(principal.input.valueAsNumber, rate.input.valueAsNumber, years.input.valueAsNumber);
    const total = savingsTotal(
      principal.input.valueAsNumber,
      rate.input.valueAsNumber,
      years.input.valueAsNumber,
      deposit.input.valueAsNumber
    );
    result.textContent = `${t("widget_payment", "Monthly payment")}: ${formatNumber(loan)} · ${t("widget_savings", "Savings total")}: ${formatNumber(total)}`;
  };

  for (const control of [principal, rate, years, deposit]) {
    control.input.addEventListener("input", update);
  }
  update();

  const fields = el("div", "answer-widget-fields");
  fields.append(principal.label, rate.label, years.label, deposit.label);

  const widget = el("div", "answer-widget answer-finance");
  widget.append(result, fields);
  return widget;
};

export const financeWidget = (): HTMLElement => render();
