/**
 * @forgewp/react
 *
 * Lightweight WordPress data hooks and primitives for React.
 * A thin data bridge — not a framework, not a rendering engine.
 *
 * Public API surface (intentionally minimal):
 *
 *   Components:    WpQueryLoop, WpMenu, WpPagination, WpShortcode, WpFormFields,
 *                  WpFormSubmitButton
 *   Hooks:         useWpTitle, useWpContent, useWpExcerpt, useWpPermalink,
 *                  useWpDate, useWpAuthor, useWpFeaturedImage, useWpCustomField
 *   Functions:     submitWpForm
 *   Types:         WpPost, WpMenuItem, WpMenuData, WpMenuLocation
 *   Context:       WpPostContext (advanced use only)
 */

// Components
export { WpQueryLoop } from './components/WpQueryLoop';
export type { WpQueryLoopProps } from './components/WpQueryLoop';

export { WpMenu } from './components/WpMenu';
export { WpPagination } from './components/WpPagination';
export type { WpPaginationProps } from './components/WpPagination';
export type { WpMenuProps } from './components/WpMenu';

export { WpShortcode } from './components/WpShortcode';
export type { WpShortcodeProps } from './components/WpShortcode';

export { BlockArea } from './components/BlockArea';
export type { BlockAreaProps } from './components/BlockArea';

export { WpEditable, WpEditablePreviewProvider } from './components/WpEditable';
export type { WpEditableProps } from './components/WpEditable';

export { Hydrate } from './components/Hydrate';
export type { HydrateProps } from './components/Hydrate';

export { WpHead } from './components/WpHead';
export type { WpHeadProps } from './components/WpHead';

export { SEO } from './components/SEO';
export type { SEOProps } from './components/SEO';

export { PresetsStyle } from './components/PresetsStyle';
export type { PresetsStyleProps } from './components/PresetsStyle';

export { WpImage } from './components/WpImage';
export type { WpImageProps, StaticImageData } from './components/WpImage';

export { WpRepeater } from './components/WpRepeater';
export type { WpRepeaterProps } from './components/WpRepeater';

export { WpIcon, registerIconProvider, clearIconProviders } from './components/WpIcon';
export type { WpIconProps, WpIconProviderLoader } from './components/WpIcon';

export { WpFormFields } from './components/WpFormFields';
export type {
  WpFormFieldsProps,
  WpFormFieldDescriptor,
} from './components/WpFormFields';

export { WpFormSubmitButton } from './components/WpFormSubmitButton';
export type { WpFormSubmitButtonProps } from './components/WpFormSubmitButton';

export { WpLink, Link } from './components/Link';
export type { LinkProps } from './components/Link';

export {
  Router,
  Route,
  Switch,
  useLocation,
  useSearch,
  useParams,
  useRoute,
  matchPath,
  normalizePath,
} from './components/Router';
export type { RouterProps, RouteProps, SwitchProps } from './components/Router';

// Hooks & Utilities
export {
  useWpTitle,
  useWpArchiveTitle,
  useWpContent,
  useWpExcerpt,
  useWpPermalink,
  useWpDate,
  useWpModifiedDate,
  useWpAuthor,
  useWpFeaturedImage,
  useWpCustomField,
  useWpField,
  useReducedMotion,
  getStaticMotionStyle,
  useWpOption,
  useWpThemeMod,
  useWpThemeUri,
  resolveWpAsset,
  useWpPageLink,
  useWpMenu,
  type UseWpPageLinkOptions,
  type UseWpMenuOptions,
  type UseWpI18nOptions,
  useWpQuery,
  useWpPrefetch,
  defineBlock,
  defineTheme,
  useWpMeta,
  submitWpForm,
  getForgeWpAntiSpamFields,
  submitWpComment,
  useWpForm,
  useWpFormFieldLabels,
  type UseWpFormOptions,
  type UseWpFormFieldLabelsOptions,
  type SubmitWpCommentInput,
  type SubmitWpCommentOptions,
  type WpCommentResult,
  resolveDualHost,
  WpBlockContext,
  defineEditable,
  getEditableDefaults,
  buildPageEditable,
  pickEditable,
  mergeEditable,
  text,
  richText,
  image,
  boolean,
  repeater,
  color,
  url,
  select,
  number,
  icon,
  isEditorPreview,
  useIsEditorPreview,
  isDecoupled,
  useIsDecoupled,
  isWordPress,
  useIsWordPress,
  decodeHtmlEntities,
  useWpPagePath,
  useWpSearchParams,
  useWpLocation,
  useWpSearch,
  useWpTerms,
  useWpPost,
  useWpPosts,
  useWpComments,
  type UseWpTermsOptions,
  type UseWpPostOptions,
  type UseWpPostsOptions,
  type UseWpCommentsOptions,
  useWpTaxonomyList,
  useWpI18n,
  useWpLanguage,
  useWpSeo,
  useWpEditables,
  type UseWpSeoOptions,
  type UseWpEditablesOptions,
} from './hooks';

export type { WpTerm } from './hooks';

export type {
  BlockDefinition,
  BlockAttributeDefinition,
  BlockInnerBlocksConfig,
  BlockShellConfig,
  ThemeSettings,
  ColorPreset,
  FontSizePreset,
  FontFamilyPreset,
  EditableField,
  EditableSchema,
  TextField,
  RichTextField,
  ImageField,
  BooleanField,
  RepeaterField,
  RepeaterMode,
  ImageFieldVal,
  ColorField,
  UrlField,
  SelectField,
  NumberField,
  IconField,
  InferAttributes,
  InferFieldType,
  PageEditableSectionSource,
  WpOptionField,
  WpOptionsSchema,
  WpFormResult,
  SubmitWpFormOptions,
  WpFormState,
  WpFormStatus,
} from './hooks';

// Types
export type {
  WpPost,
  WpAttachment,
  WpMenuItem,
  WpMenuData,
  WpMenuLocation,
  WpQueryArgs,
  WpQueryResults,
  WpTaxQuery,
  WpMetaQuery,
} from './types';

// Config helpers & types
export {
  defineWpForm,
  definePageConfig,
  defineWpPosts,
  defineWpMenus,
  defineWpUsers,
  defineWpRoles,
  defineTranslations,
  defineWpThemeMods,
  defineWpOptions,
  optionText,
  optionUrl,
  optionEmail,
  optionTextarea,
  optionToggle,
  optionNumber,
  optionPostPicker,
} from './config';
export type {
  WpFormConfig,
  WpFormConfirmationConfig,
  WpFormField,
  WpFormFieldType,
  PageConfig,
  WpPostBase,
  WpPostsConfig,
  WpUserSeed,
} from './config';

// Context (exposed for advanced integrations — use sparingly)
export { WpPostContext } from './context';

// Unified server-safe client, editable resolver, and auth guards (also resolved via
// `"react-server"` conditional export in Next.js App Router Server Components)
export {
  createWpServerClient,
  isNativeWordPressExport,
  getWpI18n,
  getWpEditable,
  toNextMetadata,
  WpJsonLd,
  WpPostTerms,
  WpServerPostTerms,
  WpTermsLoop,
  WpServerTermsLoop,
  WpComments,
  WpServerComments,
  WpRequireAuth,
  WpAuthGate,
  guardProtectedPage,
  ForgeWpAuthRedirectError,
  DEFAULT_AUTH_COOKIE_NAME,
  filterForwardedWordPressCookies,
  buildForwardedAuthHeaders,
} from './server';
export type {
  WpServerClient,
  WpServerClientOptions,
  WpServerAuthMeOptions,
  WpServerEditablesTarget,
  WpServerI18nOptions,
  WpServerI18n,
  NextMetadataLike,
  WpJsonLdProps,
  WpServerPostsQueryOptions,
  WpServerTermsQueryOptions,
  WpServerCommentsQueryOptions,
  WpServerPageRecord,
  WpServerPostRecord,
  WpServerRouteRecord,
  WpServerMenuItem,
  WpServerSiteInfo,
  WpServerBlockNode,
  WpServerAuth,
  WpPostTermsProps,
  WpServerPostTermsProps,
  WpTermsLoopProps,
  WpServerTermsLoopProps,
  WpCommentsProps,
  WpServerCommentsProps,
  WpCommentRenderHelpers,
  WpRequireAuthProps,
  WpAuthGateProps,
  ProtectedPageConfigLike,
  GuardProtectedPageOptions,
  GuardProtectedPageResult,
} from './server';

export {
  ForgeWpRuntimeError,
  FORGEWP_RESOURCES,
  defineResource,
  getResourceDefinition,
  normalizeSiteSettings,
  normalizeFormResource,
  normalizeFormsCollection,
  normalizeMenuItemsContract,
  normalizeMenusCollection,
  normalizeRoutesResource,
  normalizeI18nResource,
  normalizeAuthMeResource,
  isAuthMeAllowed,
  normalizePostResource,
  normalizePostsListResource,
  normalizeTermResource,
  normalizeTermsListResource,
  normalizeCommentResource,
  normalizeCommentsListResource,
  normalizeSeoResource,
  normalizeEditableImage,
  normalizeEditablesResource,
  createForgeWpRuntime,
  configureForgeWpRuntime,
  getForgeWpRuntime,
  resetForgeWpRuntime,
  createNativeSource,
  createRestSource,
  createFixtureSource,
  isProductionRuntime,
} from './runtime/index';
export type {
  ForgeWpRuntime,
  ForgeWpRuntimeMode,
  ForgeWpRuntimeOptions,
  ForgeWpRuntimeErrorCode,
  ForgeWpRuntimeErrorOptions,
  ForgeWpResourceAuth,
  ForgeWpResourceDefinition,
  ForgeWpResourceMap,
  ForgeWpResourceName,
  ForgeWpResourceParams,
  ForgeWpSource,
  SiteSettingsResource,
  SiteSettingsSiteMeta,
  FormFieldContract,
  FormResource,
  FormsCollectionResource,
  MenuItemContract,
  MenusCollectionResource,
  RouteRecordContract,
  RoutesResource,
  I18nResource,
  AuthMeUserContract,
  AuthMeResource,
  PostAuthorContract,
  PostImageContract,
  PostTermRefContract,
  PostBlockContract,
  PostResource,
  PostsListResource,
  TermResource,
  TermsListResource,
  CommentAuthorContract,
  CommentResource,
  CommentsListResource,
  SeoProvider,
  SeoObjectType,
  SeoRobotsContract,
  SeoImageContract,
  SeoOpenGraphContract,
  SeoTwitterContract,
  SeoAlternatesContract,
  SeoResource,
  EditableImageContract,
  EditablesResource,
  RestSourceOptions,
  PrimableForgeWpSource,
  FixtureSourceOptions,
} from './runtime/index';
