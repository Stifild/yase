// SPDX-License-Identifier: AGPL-3.0-or-later

import { uiLocale } from "./i18n.ts";

const formatter = (timeZone: string): Intl.DateTimeFormat => {
  try {
    return new Intl.DateTimeFormat(uiLocale(), {
      timeZone: timeZone,
      dateStyle: "medium",
      timeStyle: "medium"
    });
  } catch {
    // not every IANA zone is known to every engine: fall back to UTC
    return new Intl.DateTimeFormat(uiLocale(), {
      timeZone: "UTC",
      dateStyle: "medium",
      timeStyle: "medium"
    });
  }
};

const attach = (widget: HTMLElement): void => {
  const output = widget.querySelector<HTMLOutputElement>(".answer-tz-result");
  const shift = widget.querySelector<HTMLInputElement>(".answer-tz-shift");
  const shiftDisplay = widget.querySelector<HTMLElement>(".answer-tz-shift-value");
  const zone = widget.dataset.tzZone;
  if (!(output && shift && zone)) return;
  const format = formatter(zone);

  const update = (): void => {
    const hours = Number(shift.value);
    if (shiftDisplay) shiftDisplay.textContent = `${hours > 0 ? "+" : ""}${hours} h`;

    const now = new Date(Date.now() + hours * 3_600_000);
    const name = (widget.dataset.tzName ?? zone).replace("_", " ");
    output.textContent = `${name}: ${format.format(now)}`;
  };

  shift.addEventListener("input", update);
  if (shift.value === "0") update();
};

export const attachTimeZoneWidgets = (root: ParentNode = document): void => {
  for (const widget of root.querySelectorAll<HTMLElement>('[data-answer-widget="timezone"]')) {
    attach(widget);
  }
};
