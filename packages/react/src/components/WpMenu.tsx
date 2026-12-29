import React from "react";
import { isForgeWpCompileTime, useWpMenu } from "../hooks";
import type { WpMenuItem, WpMenuLocation } from "../types";

export interface WpMenuProps {
  /**
   * Optional manual items. If not passed, it will load dynamically
   * using the useWpMenu hook for the specified location.
   */
  items?: Array<WpMenuItem | { id?: number | string; title: string; url: string; path?: string; target?: string; classes?: string[]; children?: any[] }>;
  /** Menu location key — matches a key in your cms/menus.json */
  location?: WpMenuLocation;
  className?: string;
  linkClassName?: string;
  submenuClassName?: string;
  /** Optional `aria-label` for the `<nav>` landmark. */
  ariaLabel?: string;
  /** Custom render function per menu item (for mega menus / rich dropdowns) */
  renderItem?: (item: WpMenuItem, index: number) => React.ReactNode;
}

/**
 * WpMenu — Renders a navigation menu with optional hierarchical submenus.
 *
 * This component is framework-level infrastructure — it contains no
 * styling assumptions beyond className passthrough.
 *
 * On export, the compiler replaces the items with PHP that prints the menu assigned
 * to the location in WordPress. Menus with `items` or `renderItem` keep the items
 * known at build time.
 */
export function WpMenu({
  items: manualItems,
  location = "primary",
  className = "",
  linkClassName = "",
  submenuClassName = "",
  ariaLabel,
  renderItem,
}: WpMenuProps) {
  const { items: dynamicItems } = useWpMenu(location);
  const items = (manualItems as WpMenuItem[] | undefined) || dynamicItems;

  // Read by compileMenuMarkers() in @forgewp/compiler, which removes them.
  const liveMenu =
    !manualItems && !renderItem && isForgeWpCompileTime()
      ? {
          "data-forgewp-menu": location,
          "data-forgewp-menu-link": linkClassName,
          "data-forgewp-menu-submenu": submenuClassName,
        }
      : undefined;

  return (
    <nav className={className} aria-label={ariaLabel || undefined} {...liveMenu}>
      {items.map((item, idx) => {
        if (renderItem) {
          return <React.Fragment key={item.id ?? idx}>{renderItem(item, idx)}</React.Fragment>;
        }

        const hasChildren = item.children && item.children.length > 0;
        return (
          <div key={item.id ?? idx} className={item.classes?.join(" ") || undefined}>
            <a
              href={item.url}
              className={linkClassName}
              target={item.target || undefined}
              rel={item.target === "_blank" ? "noopener noreferrer" : undefined}
            >
              {item.title}
            </a>
            {hasChildren && (
              <div className={submenuClassName}>
                {item.children!.map((child, cIdx) => (
                  <a
                    key={child.id ?? cIdx}
                    href={child.url}
                    className={linkClassName}
                    target={child.target || undefined}
                    rel={child.target === "_blank" ? "noopener noreferrer" : undefined}
                  >
                    {child.title}
                  </a>
                ))}
              </div>
            )}
          </div>
        );
      })}
    </nav>
  );
}

