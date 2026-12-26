// SPDX-License-Identifier: AGPL-3.0-or-later

import { attachTimeZoneWidgets } from "./timeZoneWidget.ts";
import { attachUnitWidgets } from "./unitWidget.ts";

/** Attach interactive behavior to the server-rendered answer widgets in the
 * `#answers` area.  Widgets follow the `data-answer-widget` attribute so new
 * kinds can be added without changing the call site. */
export const attachAnswerWidgets = (root: ParentNode = document): void => {
  const answers = root.querySelector("#answers");
  if (!answers) return;

  attachUnitWidgets(answers);
  attachTimeZoneWidgets(answers);
};
