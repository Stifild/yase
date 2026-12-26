// SPDX-License-Identifier: AGPL-3.0-or-later

import { el, formatNumber, rangeControl, selectControl } from "./dom.ts";
import { t } from "./i18n.ts";

/** Body-mass index: weight (kg) / height (m)^2. */
export const bmi = (weightKg: number, heightCm: number): number => {
  const metres = heightCm / 100;
  return metres > 0 ? weightKg / (metres * metres) : 0;
};

/** WHO cut-offs for adults, with a localized label. */
export const bmiCategory = (value: number): string => {
  if (value < 18.5) return t("widget_bmi_underweight", "Underweight");
  if (value < 25) return t("widget_bmi_normal", "Normal weight");
  if (value < 30) return t("widget_bmi_overweight", "Overweight");
  return t("widget_bmi_obese", "Obesity");
};

/** Mifflin-St Jeor resting energy expenditure (kcal per day). */
export const bmr = (weightKg: number, heightCm: number, age: number, male: boolean): number =>
  10 * weightKg + 6.25 * heightCm - 5 * age + (male ? 5 : -161);

export const BMI_ACTIVITY: { value: string; label: string; factor: number }[] = [
  { value: "sedentary", label: "Sedentary", factor: 1.2 },
  { value: "light", label: "Light", factor: 1.375 },
  { value: "moderate", label: "Moderate", factor: 1.55 },
  { value: "active", label: "Active", factor: 1.725 },
  { value: "very-active", label: "Very active", factor: 1.9 }
];

export const bodyWidget = (mode: "bmi" | "calories"): HTMLElement => {
  const result = el("output", "answer-widget-result");
  result.setAttribute("aria-live", "polite");

  const height = rangeControl(t("widget_height", "Height, cm"), 120, 230, 1, 175);
  const weight = rangeControl(t("widget_weight", "Weight, kg"), 30, 200, 1, 70);
  const age = rangeControl(t("widget_age", "Age"), 10, 100, 1, 30);
  const sex = selectControl(
    t("widget_sex", "Sex"),
    [
      { value: "male", label: t("widget_sex_male", "Male") },
      { value: "female", label: t("widget_sex_female", "Female") }
    ],
    "male"
  );
  const activity = selectControl(
    t("widget_activity", "Activity"),
    BMI_ACTIVITY.map((item) => ({
      value: item.value,
      label: t(`widget_activity_${item.value.replace("-", "_")}`, item.label)
    })),
    "moderate"
  );

  const fields = el("div", "answer-widget-fields");
  fields.append(height.label, weight.label);
  if (mode === "calories") fields.append(age.label, sex.label, activity.label);

  const update = (): void => {
    if (mode === "bmi") {
      const value = bmi(weight.input.valueAsNumber, height.input.valueAsNumber);
      const category = bmiCategory(value);
      result.textContent = `BMI ${formatNumber(value, 1)} · ${category}`;
      return;
    }
    const resting = bmr(
      weight.input.valueAsNumber,
      height.input.valueAsNumber,
      age.input.valueAsNumber,
      sex.select.value === "male"
    );
    const factor = BMI_ACTIVITY.find((item) => item.value === activity.select.value)?.factor ?? 1.2;
    result.textContent = `${t("widget_calories", "Daily calories")}: ${formatNumber(resting * factor)} kcal`;
  };

  for (const control of [height, weight, age]) {
    control.input.addEventListener("input", update);
  }
  for (const select of [sex.select, activity.select]) {
    select.addEventListener("change", update);
  }
  update();

  const widget = el("div", `answer-widget answer-body answer-body-${mode}`);
  widget.append(result, fields);
  return widget;
};
