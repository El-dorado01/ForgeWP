import { useContext } from "react";
import { WpPostContext } from "../context";
import { isForgeWpCompileTime, isWordPress, resolveWpAsset } from "../hooks.js";
import { renderImage, type WpImageProps } from "./image-markup";

export type { StaticImageData, WpImageProps } from "./image-markup";

export function WpImage(props: WpImageProps) {
  const post = useContext(WpPostContext);
  return renderImage(props, {
    compileTime: isForgeWpCompileTime(),
    live: isWordPress(),
    post,
    resolveAsset: resolveWpAsset,
  });
}
