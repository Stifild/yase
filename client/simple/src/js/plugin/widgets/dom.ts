// SPDX-License-Identifier: AGPL-3.0-or-later

import { uiLocale } from "./i18n.ts";

export const el = <K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className?: string,
  text?: string
): HTMLElementTagNameMap[K] => {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
};

export const formatNumber = (value: number, maximumFractionDigits = 0): string =>
  new Intl.NumberFormat(uiLocale(), { maximumFractionDigits: maximumFractionDigits }).format(value);

export const field = (caption: string, ...controls: HTMLElement[]): HTMLLabelElement => {
  const label = el("label", "answer-widget-field");
  label.append(el("span", "answer-widget-label", caption), ...controls);
  return label;
};

export type Choice = { value: string; label: string };

export const selectControl = (
  caption: string,
  choices: Choice[],
  value: string
): { label: HTMLLabelElement; select: HTMLSelectElement } => {
  const select = el("select", "answer-widget-select");
  for (const choice of choices) {
    const option = el("option", undefined, choice.label);
    option.value = choice.value;
    select.append(option);
  }
  select.value = value;
  return { label: field(caption, select), select: select };
};

export type RangeControl = { label: HTMLLabelElement; input: HTMLInputElement; display: HTMLElement };

export const rangeControl = (
  caption: string,
  min: number,
  max: number,
  step: number,
  value: number,
  format?: (value: number) => string
): RangeControl => {
  const input = el("input", "answer-widget-range");
  input.type = "range";
  input.min = String(min);
  input.max = String(max);
  input.step = String(step);
  input.value = String(value);

  const display = el("span", "answer-widget-range-value");
  const render = (): void => {
    const current = Number(input.value);
    display.textContent = format ? format(current) : String(current);
  };
  input.addEventListener("input", render);
  render();

  const label = el("label", "answer-widget-field answer-widget-range-field");
  label.append(el("span", "answer-widget-label", caption), input, display);
  return { label: label, input: input, display: display };
};
