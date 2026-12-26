// SPDX-License-Identifier: AGPL-3.0-or-later

import { settings } from "../../toolkit.ts";

export const t = (key: string, fallback: string): string => settings.translations?.[key] ?? fallback;

export const uiLocale = (): string | undefined => document.documentElement.lang || undefined;
