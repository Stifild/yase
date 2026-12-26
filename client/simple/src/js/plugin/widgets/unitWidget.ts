// SPDX-License-Identifier: AGPL-3.0-or-later

import { formatNumber } from "./dom.ts";

type UnitOption = { symbol: string; factor: number; offset: number };

const optionOf = (select: HTMLSelectElement): UnitOption | undefined => {
  const [option] = select.selectedOptions;
  if (!option) return;
  const factor = Number(option.dataset.factor);
  const offset = Number(option.dataset.offset ?? "0");
  if (!Number.isFinite(factor) || factor === 0) return;
  return { symbol: option.value, factor: factor, offset: offset };
};

const convert = (value: number, from: UnitOption, to: UnitOption): number => {
  const si = value * from.factor + from.offset;
  return (si - to.offset) / to.factor;
};

const attach = (widget: HTMLElement): void => {
  const output = widget.querySelector<HTMLOutputElement>(".answer-unit-result");
  const input = widget.querySelector<HTMLInputElement>(".answer-unit-value");
  const source = widget.querySelector<HTMLSelectElement>(".answer-unit-source");
  const target = widget.querySelector<HTMLSelectElement>(".answer-unit-target");
  if (!(output && input && source && target)) return;

  const update = (): void => {
    const from = optionOf(source);
    const to = optionOf(target);
    const value = input.valueAsNumber;
    if (!(from && to && Number.isFinite(value))) return;

    const result = convert(value, from, to);
    output.textContent = `${formatNumber(result, 10)} ${to.symbol}`;
  };

  input.addEventListener("input", update);
  source.addEventListener("change", update);
  target.addEventListener("change", update);
};

export const attachUnitWidgets = (root: ParentNode = document): void => {
  for (const widget of root.querySelectorAll<HTMLElement>('[data-answer-widget="unit"]')) {
    attach(widget);
  }
};
