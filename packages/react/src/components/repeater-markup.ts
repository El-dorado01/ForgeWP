import React from "react";
import { withImageMarker } from "../editable-schema.js";

/**
 * The markup that an export turns into a PHP loop: the row template, printed once with a marker
 * for each subfield. It has no React hooks, so Server Components can use it too.
 */
export function renderRepeaterMarkup<T>(
  name: string,
  children: (row: T, index: number) => React.ReactNode,
  /** A default row, which tells which subfields are imported images. */
  sample?: T,
): React.ReactElement {
  // Record the properties that the row template reads.
  const accessedKeys = new Set<string>();
  const row = new Proxy({}, {
    get(_target, prop) {
      if (typeof prop !== "string") return undefined;
      accessedKeys.add(prop);
      return withImageMarker(
        () => `__FORGEWP_REPEATER_FIELD_${prop}__`,
        (sample as Record<string, unknown> | undefined)?.[prop],
      );
    },
  }) as unknown as T;
  const rendered = children(row, 0);

  return React.createElement(
    "forgewp-repeater-start",
    { name, subfields: Array.from(accessedKeys).join(",") },
    rendered,
    React.createElement("forgewp-repeater-end"),
  );
}
