import type {
  ConfigSchema,
  ManifestIncompatibility,
} from '@danmaku-anywhere/dango'
import type {
  Bookmark,
  CommentEntity,
  CustomEpisode,
  CustomEpisodeLite,
  DanmakuSourceType,
  Episode,
  EpisodeLite,
  EpisodeMeta,
  Season,
  SeasonInsert,
  WithSeason,
} from '@danmaku-anywhere/danmaku-model'
import type {
  KazumiChapterPayload,
  KazumiChapterResult,
  KazumiSearchPayload,
  KazumiSearchResult,
  SetHeaderRule,
} from '@danmaku-anywhere/extension-protocol'
import type {
  MatchEpisodeInput,
  MatchEpisodeResult,
  SeasonGetAllRequest,
  SeasonQueryFilter,
  SeasonSearchRequest,
} from '@/common/anime/dto'
import type {
  AuthActionResult,
  AuthSessionState,
  AuthSignInInput,
  AuthSignOutResult,
  AuthSignUpInput,
} from '@/common/auth/types'
import type {
  BackupData,
  BackupRestoreResult,
  CloudBackupItem,
} from '@/common/backup/dto'
import type {
  BookmarkAddInput,
  BookmarkDeleteBySeasonInput,
  BookmarkDeleteInput,
  BookmarkRefreshInput,
} from '@/common/bookmark/dto'
import type {
  CustomEpisodeQueryFilter,
  DanmakuFetchDto,
  DanmakuFetchResult,
  DanmakuImportData,
  DanmakuImportResult,
  EpisodeFetchBySeasonParams,
  EpisodeQueryFilter,
} from '@/common/danmaku/dto'
import type { LogEntry } from '@/common/Logger'
import type { ModelManagementState } from '@/common/models/dto'
import type { ModelEntry } from '@/common/models/schema'
import type { AiProviderConfigInput } from '@/common/options/aiProviderConfig/schema'
import type { OcclusionModel } from '@/common/options/danmakuOptions/constant'
import type {
  MountConfig,
  MountConfigAiConfig,
} from '@/common/options/mountConfig/schema'
import type {
  SourceCapabilityAnswer,
  UrlSourceAnswer,
} from '@/common/providers/sourceCapabilities'
import type {
  CommitResult,
  ManualLink,
  MappingCommit,
} from '@/common/titleMapping/commit'
import type { TitleMappingRow } from '@/common/titleMapping/TitleMapping'
import type { OcclusionStatus } from '@/content/player/occlusion/types'
import type { RPCDef } from '../../rpc/types'

type IconSetDto =
  | {
      state: 'active'
    }
  | {
      state: 'inactive'
    }
  | {
      state: 'available'
    }
  | {
      state: 'unavailable'
    }

export type TestAiProviderResponse =
  | {
      state: 'success'
    }
  | {
      state: 'invalid'
      message: string
    }
  | {
      state: 'error'
      message: string
    }

export interface ExtractedTitle {
  isShow: boolean
  title: string
  episode?: number
  episodeTitle?: string
}

export interface ProviderCookieSet {
  url: string
  title?: string
}

export interface ProviderLoginStatus {
  hasLoginProbe: boolean
  cookieSet?: ProviderCookieSet
  ok: boolean
}

export interface ProviderManifestSpec {
  name: string
  hasLoginProbe: boolean
  cookieSet?: ProviderCookieSet
  configSchema?: ConfigSchema
}

export interface ProviderManifestInfo {
  id: string
  name: string
  version: string
  configSchema?: ConfigSchema
  kind: 'preinstalled' | 'user' | 'bundled'
}

export interface IncompatibleManifestInfo {
  id: string
  name: string
  version?: string
  incompatibility: ManifestIncompatibility
}

export interface ProviderManifestList {
  manifests: ProviderManifestInfo[]
  incompatible: IncompatibleManifestInfo[]
  lastCheckedAt: number | null
}

export interface ManifestUpdate {
  manifestId: string
  fromVersion: string
  toVersion: string
}

export interface ManifestValidationIssue {
  path: string
  message: string
  incompatibility?: ManifestIncompatibility
}

export type ManifestValidationResult =
  | { valid: true }
  | { valid: false; issues: ManifestValidationIssue[] }

export interface ManifestTestSearchRow {
  providerIds: Record<string, unknown>
  indexedId: string
  title: string
  type?: string
  imageUrl?: string
  episodeCount?: number
}

export interface ManifestTestEpisodeRow {
  providerIds: Record<string, unknown>
  indexedId: string
  title: string
  episodeNumber?: number | string
  params?: Record<string, unknown>
}

export interface ManifestSource {
  manifest: unknown
  kind: 'preinstalled' | 'user' | 'bundled'
}

export interface ManifestTestSearchInput {
  manifest: unknown
  keyword: string
  configValues?: Record<string, unknown>
}

export interface ManifestTestEpisodesInput {
  manifest: unknown
  configValues?: Record<string, unknown>
  providerIds: Record<string, unknown>
}

export interface ManifestTestDanmakuInput {
  manifest: unknown
  configValues?: Record<string, unknown>
  providerIds: Record<string, unknown>
  params?: Record<string, unknown>
}

export type BackgroundMethods = {
  iconSet: RPCDef<IconSetDto, void>
  authGetSession: RPCDef<void, AuthSessionState | null>
  authSignUp: RPCDef<AuthSignUpInput, AuthActionResult>
  authSignIn: RPCDef<AuthSignInInput, AuthActionResult>
  authSignOut: RPCDef<void, AuthSignOutResult>
  authDeleteAccount: RPCDef<void, AuthSignOutResult>
  mediaParseUrl: RPCDef<{ url: string }, WithSeason<EpisodeMeta>>
  mediaFindUrlSource: RPCDef<{ url: string }, UrlSourceAnswer>
  seasonSearch: RPCDef<SeasonSearchRequest, (Season | SeasonInsert)[]>
  seasonUpsert: RPCDef<SeasonInsert, Season>
  seasonFilter: RPCDef<SeasonQueryFilter, Season[]>
  seasonGetAll: RPCDef<SeasonGetAllRequest, Season[]>
  seasonDelete: RPCDef<SeasonQueryFilter, void>
  seasonRefresh: RPCDef<SeasonQueryFilter, void>
  episodeFetchBySeason: RPCDef<
    EpisodeFetchBySeasonParams,
    WithSeason<EpisodeMeta>[]
  >
  episodeMatch: RPCDef<MatchEpisodeInput, MatchEpisodeResult>
  episodeFilterLite: RPCDef<EpisodeQueryFilter, WithSeason<EpisodeLite>[]>
  episodeFilter: RPCDef<EpisodeQueryFilter, WithSeason<Episode>[]>
  episodeFetch: RPCDef<DanmakuFetchDto, DanmakuFetchResult>
  episodePreloadNext: RPCDef<WithSeason<EpisodeMeta>, void>
  episodeDelete: RPCDef<EpisodeQueryFilter, void>
  episodeFilterCustom: RPCDef<CustomEpisodeQueryFilter, CustomEpisode[]>
  episodeFilterCustomLite: RPCDef<CustomEpisodeQueryFilter, CustomEpisodeLite[]>
  episodeDeleteCustom: RPCDef<CustomEpisodeQueryFilter, void>
  episodeImport: RPCDef<DanmakuImportData[], DanmakuImportResult>
  titleMappingCommit: RPCDef<MappingCommit, CommitResult>
  titleMappingSaveManual: RPCDef<ManualLink, void>
  titleMappingSetProvider: RPCDef<
    { id: string; providerConfigId: string; seasonId: number | null },
    void
  >
  titleMappingSetLocal: RPCDef<{ id: string; folderPath: string | null }, void>
  titleMappingDelete: RPCDef<{ id: string }, void>
  titleMappingDeleteMany: RPCDef<{ ids: string[] }, void>
  titleMappingGetAll: RPCDef<void, TitleMappingRow[]>
  danmakuCountPurgeable: RPCDef<number, number>
  danmakuPurgeCache: RPCDef<number, number>
  providerProbeLogin: RPCDef<{ manifestId: string }, ProviderLoginStatus>
  providerGetCapabilities: RPCDef<
    { providerConfigId: string },
    SourceCapabilityAnswer
  >
  providerGetManifestSpec: RPCDef<
    { manifestId: string; locale?: string },
    ProviderManifestSpec
  >
  providerListManifests: RPCDef<{ locale?: string }, ProviderManifestList>
  providerRefreshCatalog: RPCDef<{ locale?: string }, ProviderManifestList>
  providerGetPendingUpdates: RPCDef<void, ManifestUpdate[]>
  providerApplyUpdates: RPCDef<{ manifestIds: string[] }, void>
  providerValidateManifest: RPCDef<
    { manifest: unknown },
    ManifestValidationResult
  >
  providerTestRunSearch: RPCDef<
    ManifestTestSearchInput,
    ManifestTestSearchRow[]
  >
  providerTestRunEpisodes: RPCDef<
    ManifestTestEpisodesInput,
    ManifestTestEpisodeRow[]
  >
  providerTestRunDanmaku: RPCDef<
    ManifestTestDanmakuInput,
    { commentCount: number }
  >
  providerSaveUserManifest: RPCDef<
    { manifest: unknown; mode: 'create' | 'update'; expectedId?: string },
    void
  >
  providerGetManifestSource: RPCDef<
    { manifestId: string },
    ManifestSource | null
  >
  providerDeleteUserManifest: RPCDef<{ manifestId: string }, void>
  fetchImage: RPCDef<{ src: string }, string | null>
  getActiveTabUrl: RPCDef<{ tabId?: number } | void, string | null>
  getFrameId: RPCDef<void, number>
  getExtensionManifest: RPCDef<void, chrome.runtime.ManifestV3>
  getAlarm: RPCDef<string, chrome.alarms.Alarm | null>
  remoteLog: RPCDef<LogEntry, void>
  exportDebugData: RPCDef<void, { id: string }>
  getFontList: RPCDef<void, chrome.fontSettings.FontName[]>
  getPlatformInfo: RPCDef<void, chrome.runtime.PlatformInfo>
  mountConfigCreate: RPCDef<unknown, MountConfig>
  mountConfigGetAll: RPCDef<void, MountConfig[]>
  kazumiSearchContent: RPCDef<KazumiSearchPayload, KazumiSearchResult[]>
  kazumiGetChapters: RPCDef<KazumiChapterPayload, KazumiChapterResult[][]>
  setHeaders: RPCDef<SetHeaderRule, number>
  removeHeaders: RPCDef<{ ruleId: number }, void>
  extractTitle: RPCDef<
    {
      text: string
      options: MountConfigAiConfig
    },
    ExtractedTitle
  >
  openPopupInNewWindow: RPCDef<
    { path: string; tabId?: number; width?: number; height?: number },
    void
  >
  openPopupInNewTab: RPCDef<{ path: string; tabId?: number }, void>
  providerConfigDelete: RPCDef<string, void>
  testAiProvider: RPCDef<AiProviderConfigInput, TestAiProviderResponse>
  backupExport: RPCDef<void, BackupData>
  backupImport: RPCDef<unknown, BackupRestoreResult>
  cloudBackupList: RPCDef<void, CloudBackupItem[]>
  cloudBackupCreate: RPCDef<void, { success: boolean; id: string }>
  cloudBackupDownload: RPCDef<string, unknown>
  dataWipeDanmaku: RPCDef<{ includeCustomEpisodes: boolean }, void>
  optionsEnsureUpgraded: RPCDef<void, void>
  optionsUpgrade: RPCDef<void, void>
  bookmarkAdd: RPCDef<BookmarkAddInput, Bookmark>
  bookmarkDelete: RPCDef<BookmarkDeleteInput, void>
  bookmarkDeleteBySeason: RPCDef<BookmarkDeleteBySeasonInput, void>
  bookmarkGetAll: RPCDef<void, Bookmark[]>
  bookmarkRefresh: RPCDef<BookmarkRefreshInput, Bookmark>
  occlusionGetModels: RPCDef<void, ModelManagementState>
  occlusionRefreshModels: RPCDef<void, ModelManagementState>
  occlusionResolveModel: RPCDef<{ id: string }, ModelEntry>
  occlusionDownloadModel: RPCDef<{ id: string }, ModelManagementState>
  occlusionDeleteModel: RPCDef<{ id: string }, ModelManagementState>
  occlusionAddCorsRule: RPCDef<{ url: string }, number>
  occlusionRemoveCorsRule: RPCDef<{ ruleId: number }, void>
}

type InputWithFrameId<TInput> = TInput extends void
  ? {
      frameId: number
    }
  : {
      frameId: number
      data: TInput
    }

type FrameContext = {
  frameId: number
}

export type PanelSubstate =
  | 'loading'
  | 'matched'
  | 'mounted'
  | 'noMatch'
  | 'idle'
  | 'error'
  | 'disconnected'

export interface PanelMediaInfo {
  title: string
  seasonDecorator?: string
  // Auto-match always yields a numeric episode; manually-mounted episodes may
  // carry a string label (or none) since their numbering is free-form.
  episode?: number | string
  episodeTitle?: string
  originalTitle?: string
}

// The danmaku pipeline's contribution to the info panel. Derived in the
// controller frame and pushed to player frames; `null` over the wire means no
// state has been derived yet.
export interface PipelineEntry {
  source: 'pipeline'
  substate: PanelSubstate
  media?: PanelMediaInfo
  commentCount?: number
  provider?: DanmakuSourceType
}

export interface ControllerSession {
  id: string
  startedAt: number
}

export type PlayerContent =
  | { kind: 'mount'; comments: CommentEntity[] }
  | { kind: 'unmount' }
  | { kind: 'keep' }

/**
 * The controller's desired state for one frame. `version` grows with every
 * change and `contentVersion` is the version that last changed what is
 * mounted, so a player can drop anything older than what it already applied.
 */
export interface PlayerSegment {
  /** When in the episode this video starts. */
  startSec: number
  /** How much of the video before it each video repeats. */
  overlapSec: number
}

export interface PlayerApplyCommand {
  session: string
  version: number
  contentVersion: number
  content: PlayerContent
  visible: boolean
  /** null while segment mode is off. */
  segment: PlayerSegment | null
}

// Controller -> Player communication
// Here the frameId is used to identify the DESTINATION frame
export type PlayerRelayCommands = {
  'relay:command:apply': RPCDef<
    InputWithFrameId<PlayerApplyCommand>,
    void,
    FrameContext
  >
  'relay:command:start': RPCDef<
    InputWithFrameId<{ query: string; session: ControllerSession }>,
    void,
    FrameContext
  >
  'relay:command:seek': RPCDef<InputWithFrameId<number>, void, FrameContext>
  'relay:command:previewOffset': RPCDef<
    InputWithFrameId<number>,
    void,
    FrameContext
  >
  'relay:command:enterPip': RPCDef<InputWithFrameId<void>, void, FrameContext>
  'relay:command:controllerReady': RPCDef<
    InputWithFrameId<{ session: ControllerSession }>,
    void,
    FrameContext
  >
  'relay:command:debugSkipButton': RPCDef<
    InputWithFrameId<void>,
    void,
    FrameContext
  >
  'relay:command:getSegmentationStats': RPCDef<
    InputWithFrameId<void>,
    SegmentationStats,
    FrameContext
  >
  'relay:command:setOcclusionDebugOverlay': RPCDef<
    InputWithFrameId<boolean>,
    void,
    FrameContext
  >
  'relay:command:syncPanelState': RPCDef<
    InputWithFrameId<PipelineEntry | null>,
    void,
    FrameContext
  >
}

export type SegmentationStats = {
  running: boolean
  model: OcclusionModel | null
  fps: number | null
  lastError: string | null
  debugOverlay: boolean
}

type PlayerReadyData = {
  url: string
  documentId: string
}

export interface VideoInfo {
  src: string
  width: number
  height: number
  playing: boolean
  muted: boolean
}

// Player -> Controller communication
// Here the frameId is used to identify the SOURCE frame
export type PlayerRelayEvents = {
  'relay:event:playerReady': RPCDef<InputWithFrameId<PlayerReadyData>, void>
  'relay:event:playerUnload': RPCDef<InputWithFrameId<void>, void>
  'relay:event:videoChange': RPCDef<InputWithFrameId<VideoInfo>, void>
  'relay:event:videoRemoved': RPCDef<InputWithFrameId<void>, void>
  'relay:event:videoStateChange': RPCDef<
    InputWithFrameId<Pick<VideoInfo, 'playing' | 'muted'>>,
    void
  >
  'relay:event:segmentVideoLoaded': RPCDef<InputWithFrameId<number>, void>
  'relay:event:segmentVideoFinished': RPCDef<
    InputWithFrameId<number | null>,
    void
  >
  // The new start, or null when the viewer leaves segment mode.
  'relay:event:segmentEdited': RPCDef<InputWithFrameId<number | null>, void>
  // Seconds to add to the overlap, below zero to take some off.
  'relay:event:segmentOverlapStep': RPCDef<InputWithFrameId<number>, void>
  'relay:event:preloadNextEpisode': RPCDef<InputWithFrameId<void>, void>
  'relay:event:showPopover': RPCDef<InputWithFrameId<void>, void>
  'relay:event:userInteraction': RPCDef<InputWithFrameId<void>, void>
  'relay:event:occlusionStatus': RPCDef<InputWithFrameId<OcclusionStatus>, void>
  // The player pulls the current pipeline entry once its full server is up, so a
  // push that dropped during the handshake does not leave it stale.
  'relay:event:requestPanelState': RPCDef<InputWithFrameId<void>, void>
}
