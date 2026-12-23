import type { ComponentType, ReactNode } from "react";
import { Route, Switch, WpLink } from "@forgewp/react";
import * as HomePage from "./page";

/**
 * Automatically discover all layouts in src/app/layouts via Vite eager glob.
 * Any layout file created (e.g. dashboard.tsx, auth.tsx, blank.tsx) is instantly
 * available without needing manual imports or registration.
 */
const layoutModules = import.meta.glob<Record<string, any>>("./layouts/*.{tsx,jsx,ts,js}", { eager: true });
const layouts: Record<string, ComponentType<{ children: ReactNode }>> = {};

for (const filePath in layoutModules) {
  const match = filePath.match(/\/([^/]+)\.(tsx|jsx|ts|js)$/);
  if (match) {
    const layoutName = match[1];
    const mod = layoutModules[filePath];
    const comp = mod.default || Object.values(mod).find((v) => typeof v === "function");
    if (comp) {
      layouts[layoutName] = comp as ComponentType<{ children: ReactNode }>;
    }
  }
}

/**
 * A page module's component: its default export, or else its only exported
 * function (pages scaffolded before 0.6.4 had a named export only).
 */
function pageComponent(mod: any): ComponentType<any> | undefined {
  if (mod?.default) return mod.default;
  const fns = Object.values(mod ?? {}).filter((v) => typeof v === "function");
  return fns.length === 1 ? (fns[0] as ComponentType<any>) : undefined;
}

/**
 * Layout-aware wrapper for local React dev routing.
 * Resolves layout dynamically from `export const pageConfig = { layout: '...' }`
 */
function withLayout(componentOrModule: any, customConfig?: any) {
  return function PageWithLayout(props: any) {
    const Component =
      typeof componentOrModule === "function"
        ? componentOrModule
        : pageComponent(componentOrModule) || (() => null);

    const config =
      customConfig ||
      componentOrModule?.pageConfig ||
      (Component as any)?.pageConfig ||
      {};

    const layoutKey = config.layout ?? "default";

    if (layoutKey === false || layoutKey === "blank") {
      const BlankLayout = layouts["blank"] || (({ children }: any) => <>{children}</>);
      return (
        <BlankLayout>
          <Component {...props} />
        </BlankLayout>
      );
    }

    const Layout = layouts[layoutKey] || layouts["default"] || (({ children }: any) => <>{children}</>);

    return (
      <Layout>
        <Component {...props} />
      </Layout>
    );
  };
}

/**
 * Local Developer Routes — ForgeWP.
 *
 * Edit this file to add new routes/components for your local Vite preview server.
 *
 * @example
 * // 1. Create a component in src/app/about.tsx
 * // 2. Import it here: import * as AboutPage from "./about";
 * // 3. Add the Route: <Route path="/about" component={withLayout(AboutPage)} />
 */
export default function AppRoutes() {
  return (
    <Switch>
      {/* Home preview */}
      <Route path="/" component={withLayout(HomePage)} />

      {/* Fallback route */}
      <Route
        component={withLayout(() => (
          <div className="flex min-h-[60vh] flex-col items-center justify-center text-center p-6">
            <h1 className="text-4xl font-bold font-serif text-zinc-950">404</h1>
            <p className="mt-2 text-zinc-600">Page not found locally.</p>
            <div className="mt-4 flex flex-col items-center gap-2 text-sm">
              <WpLink href="/" className="text-brand font-semibold hover:underline">← Go back home</WpLink>
            </div>
          </div>
        ))}
      />
    </Switch>
  );
}
