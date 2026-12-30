import React, { useContext } from "react";
import { WpPostContext } from "../context";
import { isForgeWpCompileTime, matchImageShape } from "../hooks";
import { renderRepeaterMarkup } from "./repeater-markup";
import { getForgeWpRuntime } from "../runtime/index.js";

export interface WpRepeaterProps<T> {
  name: string;                                    // Post meta key for the repeater
  defaultValue?: T[];                              // Mock values for local dev/Vite SPA
  children: (row: T, index: number) => React.ReactNode; // Render-prop loop
}

/**
 * `<WpRepeater>` — Isomorphic framework primitive for post meta loops.
 *
 * In Local Dev: Maps the render-prop loop over mock values.
 * In an export: prints the row once, with a marker for each subfield, between tags that become a PHP loop.
 */
export function WpRepeater<T extends Record<string, any>>({
  name,
  defaultValue = [],
  children,
}: WpRepeaterProps<T>) {
  // Everywhere but in an export, the rows themselves are here.
  const hasRows = !isForgeWpCompileTime();

  const post = useContext(WpPostContext);

  if (hasRows) {
    let runtimeRows: unknown;
    try {
      const editables = getForgeWpRuntime().peek('editables');
      if (editables && !editables.protected) {
        runtimeRows = editables.fields?.[name];
      }
    } catch {
      // Runtime unconfigured
    }
    const candidate =
      Array.isArray(runtimeRows) && runtimeRows.length > 0
        ? runtimeRows
        : Array.isArray(post?.customFields?.[name]) && post.customFields[name].length > 0
          ? post.customFields[name]
          : defaultValue;
    const dataArray: T[] = Array.isArray(candidate) ? matchImageShape(candidate as T[], defaultValue) : [];
    return (
      <>
        {dataArray.map((row, index) => children(row, index))}
      </>
    );
  }

  return renderRepeaterMarkup(name, children, defaultValue[0]);
}
