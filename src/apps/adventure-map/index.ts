import { bothWant, REACTION_INFO, type Reaction } from '../../../supabase/functions/line-webhook/reactions';
import {
  CATEGORY_CONFIG,
  colorToFade,
  filterPlaces,
  matchGuideSearch,
  guideDay,
  ACHIEVEMENT_BOOKS,
  AchievementBook,
  AchievementCategory,
  applyLedgerCategories,
  applyLedgerSettings,
  LEDGER_CATEGORY,
} from './data';
import {
  renderFilterBar,
  renderAttrBar,
  renderRegionCard,
  AttrFilter,
  renderSections,
  renderTodayPicks,
  setIslandExtras,
  renderGuides,
  GuideFilter,
  type GuideMonth,
  GUIDE_FILTER_ALL,
  setOccasionKinds,
  setGuideEvents,
  setGuideSaved,
  setGuideTaste,
  setStories,
  clearGuideMapFilter,
  setGuideMapCounty,
  focusGuide,
  focusGuideSection,
  clearGuideSavedMode,
  renderAchievements,
  achievementUnlock,
  AchievementFilter,
  type AchievementView,
  renderTrips,
  TripSpend,
  openPassphraseModal,
  openProposeModal,
  openMarkDoneModal,
  openAchievementNoteModal,
  openAchievementModal,
  openGuideModal,
  openTripModal,
  openIdentityModal,
  openConfirmModal,
  openScheduleModal,
  openCategoryManagerModal,
  openPkModal,
  openSwipeDeckModal,
  openNextTripModal,
  openShareModal,
  showToast,
  navQuery,
  vibrate,
  esc,
} from './ui';
import { BankData, PersonalSpend, PlaceEntry } from '../../shared/types';
import { geocodePlace, lookupArea } from './geocode';
// 行程地圖（含 Leaflet）與公帳是整包裡最大的兩塊，打開頁面時用不到：改成用到才載入，第一次打開快一點
import type { TripStop } from './tripmap';
import type { LedgerState } from './ledger';
import type { LightInput } from './lightup';
import { currentMonth, localDate } from './dates';
import { setupUpdateCheck } from './update-check';
import { markCachedRender, markFreshRender, readRenderMarks } from './vitals-marks';
import {
  setupPhotoViewer,
  setupPhotoFallback,
  setPhotoRecords,
  setPhotoToken,
  folderPhotos,
  livePhotos,
  trashedPhotos,
  photoRecord,
  replacePhotoRecord,
  type Photo,
  type PhotoRecord,
} from './photos';
import { countyOf } from './countymap';
import type { IslandFlag, IslandRoute } from './island3d';
import { captureCard, flyCard } from './fly';
import { renderRecentEvents, openEventModal, setEventTaste, type EventFilter, type EventSort, type LatLng } from './events';
import { renderOccasionCard, occasionKinds, todayTaipei } from './occasions';
import { guideMonthForOccasion } from './guide-timeline';
import { bookingReminder, daysLeftText, dismissKey, feastDates, feastDay, feastReactReply, parseSavedDates, reactionsFor, type SavedFeastDate } from '../../../supabase/functions/line-webhook/feast-rules';
import { feedbackEmoji, feedbackHistory, feedbackPending, type FeedbackRating } from '../../../supabase/functions/line-webhook/feedback-core';
import {
  OFFLINE_WAIT_MS,
  clearOfflineSnapshot,
  loadOfflineSnapshot,
  registerOfflineWorker,
  renderOfflineCard,
  renderTripDay,
  saveOfflineSnapshot,
  showOfflineView,
} from './offline';
import { rankGuides, webMonthPicks, type TasteBundle } from './pairtaste';
import { weekendDates } from '../../../supabase/functions/line-webhook/ranking';
import { shareLink, shareText, type ShareGuide } from '../../../supabase/functions/line-webhook/share-core';
import { savedPicks } from '../../../supabase/functions/line-webhook/saved';
import type { RainPlanOptions } from './rainplan';
import { placeSeasons, todayPicks } from './today';
import { QUICK_NONE, type QuickFilter, type QuickKey } from './quickfilter';
import type { PlaceMapHandle } from './placemap';
import { isWet } from '../../../supabase/functions/line-webhook/weather-rules';
import type { DayWeather } from './rainplan';
import { TAB_GROUP, groupDefaultTab, isTabGroup, isTabId, mobileOpeningTab, resolveTabParam, type TabGroup, type TabId } from './tabs';
import {
  fetchPlaces,
  fetchEvents,
  saveEvent,
  deleteEvent,
  type EventEntry,
  fetchGuides,
  fetchOccasions,
  fetchFeastDates,
  saveFeastDates,
  reactFeast,
  fetchStories,
  setGuideOccasions,
  type Occasion,
  fetchTasteBundle,
  fetchSavedGuides,
  fetchFeedbackLogs,
  answerFeedback,
  fetchWebText,
  askWeb,
  fetchWeatherAlerts,
  fetchGuideMeals,
  type WebTextRequest,
  type WebAskRequest,
  type WebReply,
  notifyGuideMatch,
  findWebFood,
  pickGuide,
  reactGuide,
  fetchEventTaste,
  fetchThrifty,
  Guide,
  fetchAchievements,
  setAchievement,
  setAchievementNote,
  saveAchievement,
  deleteAchievement,
  saveGuide,
  deleteGuide,
  shareGuideLink,
  unshareGuideLink,
  saveTrip,
  deleteTrip,
  Achievement,
  fetchTrips,
  Trip,
  type TripInput,
  proposePlace,
  recordEventSignal,
  updatePlace,
  setPlaceAttrs,
  setPlaceArea,
  deletePlace,
  resetToIdea,
  toggleLike,
  setReaction,
  clearStale,
  getStoredPassphrase,
  getDataVersion,
  hasDataCache,
  beginDataCacheRead,
  endDataCacheRead,
  beginDataCacheWrite,
  endDataCacheWrite,
  abandonDataCacheWrite,
  preloadBootstrap,
  clearPreloaded,
  storePassphrase,
  clearStoredPassphrase,
  getStoredIdentity,
  storeIdentity,
  Identity,
  fetchCategories,
  upsertCategory,
  deleteCategory,
  subscribeToChanges,
  fetchPhotos,
  fetchPhotoSession,
  storedPhotoToken,
  uploadPhoto,
  setPhotoCaption,
  movePhoto,
  trashPhoto,
  restorePhoto,
  setReadPassphrase,
  verifyPassphrase,
  fetchLedger,
  fetchPersonalSpend,
  fetchBankTx,
  fetchBankBalances,
  saveExpense,
  deleteExpense,
  setExpenseChecked,
  LedgerEntry,
  LedgerInput,
  fetchLedgerCategories,
  fetchLedgerSettings,
  saveLedgerCategory,
  deleteLedgerCategory,
  reorderLedgerCategories,
  setLedgerBudget,
  fetchLedgerHistory,
  restoreExpense,
  LedgerBalance,
  fetchLedgerBalances,
  saveLedgerBalance,
  deleteLedgerBalance,
  CountyStamp,
  fetchCountyStamps,
  stampCounty,
  unstampCounty,
  IDENTITIES,
  sendVitals,
} from './supabase';

/** 成就分頁上次看的冊子或相簿，只記在各自的裝置上 */
const ACH_BOOK_KEY = 'adv-ach-book';
/** 🥂 關掉的訂位提醒：「節日鍵:日期」的陣列 */
const FEAST_DISMISSED_KEY = 'adv-feast-dismissed';

function readFeastDismissed(): string[] {
  try {
    const v: unknown = JSON.parse(localStorage.getItem(FEAST_DISMISSED_KEY) ?? '[]');
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

function readAchBook(): AchievementView {
  try {
    const saved = localStorage.getItem(ACH_BOOK_KEY);
    if (saved === 'light') return 'light';
    if (saved === 'albums') return 'albums';
    if (saved && saved in ACHIEVEMENT_BOOKS) return saved as AchievementBook;
  } catch {
    // 讀不到就用預設冊子
  }
  return 'travel';
}


/** 偏好偵探看誰的喜好（資料裡的身分名，畫面上叫寶寶）；線索多久重讀一次 */
/** renderActiveTab 一次畫的一組；dirtyTabs 記哪幾組資料變了還沒重畫 */
type RenderGroup = 'today' | 'plan' | 'guides' | 'achievements' | 'trips' | 'events' | 'ledger';
const DETECTIVE_PERSON = '小黃';
/** 手機版（底部群組列、✨ 推薦）的寬度，和 map.css 的 max-width: 899px 一致 */
const MOBILE_QUERY = '(max-width: 899px)';
const isMobileView = (): boolean => window.matchMedia(MOBILE_QUERY).matches;
/** 今天推薦查天氣的點（士林站，跟 LINE 去哪玩的預設起點一樣） */
const SHILIN = { lat: 25.0936, lng: 121.5262 };
const TODAY_WEATHER_TIMEOUT_MS = 5000;
/** 願望清單地圖分包等多久算載入失敗 */
const PLACE_MAP_TIMEOUT_MS = 12000;
const TODAY_WEATHER_TTL_MS = 60 * 60 * 1000;
/** 查不到（逾時、失敗）只記 5 分鐘，之後進推薦頁再試 */
const TODAY_WEATHER_MISS_TTL_MS = 5 * 60 * 1000;
const TASTE_TTL_MS = 5 * 60 * 1000;

type LedgerModule = typeof import('./ledger');
let ledgerModule: LedgerModule | null = null;
let ledgerLoading: Promise<LedgerModule> | null = null;

/** 公帳程式只載一次；失敗時清掉，下次再試 */
function loadLedgerModule(): Promise<LedgerModule> {
  ledgerLoading ??= import('./ledger').then(
    (mod) => (ledgerModule = mod),
    (err) => {
      ledgerLoading = null;
      throw err;
    }
  );
  return ledgerLoading;
}

type LightModule = typeof import('./lightup');
/** 讀地點的結果：失敗時 init 要決定開離線版或提示，所以不直接丟例外 */
type PlacesResult = { ok: true; rows: PlaceEntry[]; unchanged?: boolean } | { ok: false; err: unknown };
let lightModule: LightModule | null = null;
let lightLoading: Promise<LightModule> | null = null;

/** 🏮 點亮台灣只載一次；失敗時清掉，下次再試 */
function loadLightModule(): Promise<LightModule> {
  lightLoading ??= import('./lightup').then(
    (mod) => (lightModule = mod),
    (err) => {
      lightLoading = null;
      throw err;
    }
  );
  return lightLoading;
}

/** 只影響行程最上面面板的資料表（plancheck.ts 讀的） */
const PLAN_CHECK_ONLY = new Set(['dating_map_night_checks', 'dating_map_rain_swaps', 'dating_map_rain_keeps', 'dating_map_votes']);

/** 弱網路下載不到分包時提示，不讓按鈕看起來沒反應 */
function chunkFailed(err: unknown): null {
  console.error('載入程式失敗', err);
  showToast('載入失敗，請檢查網路再試一次');
  return null;
}

/** 按下「📍 離我近的」才向瀏覽器要定位；拒絕、逾時或不支援都回 null */
function readCurrentPosition(): Promise<LatLng | null> {
  if (!('geolocation' in navigator)) return Promise.resolve(null);
  return new Promise((resolve) => {
    navigator.geolocation.getCurrentPosition(
      (pos) => resolve({ lat: pos.coords.latitude, lng: pos.coords.longitude }),
      (err) => {
        console.warn('定位失敗', err.code, err.message);
        resolve(null);
      },
      { enableHighAccuracy: false, timeout: 8000, maximumAge: 300000 }
    );
  });
}

class DatingMapApp {
  private allPlaces: PlaceEntry[] = [];
  private events: EventEntry[] = [];
  private currentEventFilter: EventFilter = 'all';
  private currentEventSort: EventSort = 'default';
  /** 「📍 離我近的」取得的位置，只留在這次開著的頁面，不存 localStorage */
  private eventOrigin: LatLng | null = null;
  private wantedEventSort: EventSort = 'default';
  private pendingOrigin: Promise<LatLng | null> | null = null;
  private guides: Guide[] = [];
  private rainPlanModule: Promise<typeof import('./rainplan') | null> | null = null;
  private planCheckModule: Promise<typeof import('./plancheck') | null> | null = null;
  /** 節慶時令表；讀不到時是空陣列，節慶卡只剩天氣 */
  private occasions: Occasion[] = [];
  /** 🥂 吃大餐存的生日、紀念日 */
  private feastSaved: SavedFeastDate[] = [];
  /** 🕵️ 寶寶偏好偵探的線索；null＝還沒讀或讀不到（view 還沒建時整張卡不畫） */
  private tasteBundle: TasteBundle | null = null;
  private tasteLoadedAt = 0;
  private tasteLoading = false;
  private currentGuideFilter: GuideFilter = GUIDE_FILTER_ALL;
  private guideMonth: GuideMonth = Number(todayTaipei().slice(5, 7));
  private achievements: Achievement[] = [];
  private currentAchFilter: AchievementFilter = 'all';
  private currentAchBook: AchievementView = readAchBook();
  /** 🏮 點亮台灣的手動章；表還沒建時是空陣列 */
  private countyStamps: CountyStamp[] = [];
  private lightPending = false;
  /** ?tab=explore 連進來：等級卡第一次畫出來時展開並捲過去，只做一次 */
  private exploreFocus = false;
  /** 切換分頁（setupTabBar 設定），給點亮台灣「看這裡的懶人包」跳去懶人包分頁 */
  private gotoTab: (tab: string) => void = () => {};
  /** 目前所在的分頁與需要補畫的分頁群組（⚡ 按需渲染：首屏只畫當前分頁，切分頁才補畫） */
  private activeTab: string = 'proposed';
  private tabBarReady = false;
  private dirtyTabs = new Set<RenderGroup>();
  private trips: Trip[] = [];
  private ledger: LedgerEntry[] = [];
  private ledgerBalances: LedgerBalance[] = [];
  /** 阿康個人卡消費；null＝讀取失敗（公帳其他部分照常顯示） */
  private personalSpend: PersonalSpend[] | null = [];
  /** 銀行對帳單整理的交易與餘額；null＝讀取失敗 */
  private bank: BankData | null = { tx: [], balances: [] };
  private ledgerState: LedgerState = { month: currentMonth(), view: 'list' };
  private ledgerPanelPending = false;
  private currentCat: string = 'all';
  private currentAttr: AttrFilter = { region: 'all', rainOnly: false };
  /** 願望清單快速篩選（📍 附近、💕 寶寶要去、🆕 新加入）；位置只留在這次開著的頁面 */
  private ideaQuick: QuickFilter = QUICK_NONE;
  private quickLocating = false;
  /** 願望清單清單｜地圖；地圖分包載入後留著同一個地圖，之後重畫只換點 */
  private ideaView: 'list' | 'map' = 'list';
  private placeMap: PlaceMapHandle | null = null;
  private placeMapLoading = false;
  private placeMapLatest: PlaceEntry[] = [];
  private currentSearch: string = '';
  private searchTimer: number | null = null;
  private identity: Identity | null = null;
  private refreshTimer: number | null = null;
  private photoLoadSeq = 0;
  /** 第一次就用記住的密碼驗過（init 用來判斷同時讀的那批資料能不能用） */
  private verifiedFirstTry = false;
  /** 最近一次 loadAllData 裡公帳那幾種的讀取（不擋第一次畫面） */
  private ledgerLoad: Promise<void> = Promise.resolve();
  private readonly builtinCategoryKeys = new Set(Object.keys(CATEGORY_CONFIG));

  constructor() {
    this.init();
  }

  private async init() {
    this.identity = getStoredIdentity();
    this.updateIdentityBadge();
    registerOfflineWorker();
    setupUpdateCheck();

    // 📴 沒訊號（或訊號弱到連不上）而手機裡有存離線版：直接開離線版，不卡在密碼與讀資料
    const offline = loadOfflineSnapshot();
    if (offline && getStoredPassphrase() && navigator.onLine === false) {
      showOfflineView(offline, { preview: false });
      return;
    }

    // ⚡ 記住的密碼幾乎都是對的：驗密碼和讀資料同時開始，不再「驗完→分類→地點第 1 頁→第 2 頁→其他」一輪等一輪
    // （手機實測這段原本要 3–3.7 秒）。密碼不對時 RLS 什麼都讀不到，這批結果丟掉，輸入正確密碼後再讀一次
    const storedPw = getStoredPassphrase();
    let early: Promise<PlacesResult> | null = null;
    let earlyLedger: Promise<void> = Promise.resolve();
    if (storedPw) {
      setReadPassphrase(storedPw);

      // ⚡ 先顯示上次的資料：手機裡存過就先整批從存的讀（不碰網路，一下就好），
      // 等網路那批送出去之後再畫，網路讀回來會再畫一次。存的讀完才開始讀網路，兩批不會交錯
      let cached = null as PlacesResult | null;
      if (hasDataCache()) {
        beginDataCacheRead();
        try {
          cached = await this.loadAllData();
          // 存的讀很快，公帳也等它讀完再畫，模式才不會在它們還沒讀時就切走
          await this.ledgerLoad;
        } catch (err) {
          console.warn('手機裡存的資料打不開，直接讀網路', err);
        } finally {
          endDataCacheRead();
        }
      }

      let hasCachedRender = false;
      if (cached && cached.ok && cached.rows.length) {
        this.allPlaces = cached.rows;
        hasCachedRender = true;
        this.setupTabBar();
        this.renderAll();
        markCachedRender();
      }

      beginDataCacheWrite();
      early = this.loadAllData(hasCachedRender ? getDataVersion() : null);
      early.catch(() => {});
      earlyLedger = this.ledgerLoad;
    }

    if ((await this.unlock(offline != null)) === 'offline' && offline) {
      if (early) abandonDataCacheWrite();
      showOfflineView(offline, { preview: false });
      return;
    }

    let places: PlacesResult;
    if (early && this.verifiedFirstTry) {
      places = await early;
      if (places.ok && places.unchanged) {
        // ⚡ 資料庫沒有變動：保留手機原本的快取，省去重寫 IndexedDB 與整頁重畫
        abandonDataCacheWrite();
      } else {
        // 公帳那幾種也讀完、存好了，才整理手機裡存的那份
        void earlyLedger.then(() => endDataCacheWrite(true));
      }
    } else {
      // 先等丟掉的那批讀完，免得它比較晚回來、把正確資料蓋成空的
      if (early) {
        await early.catch(() => undefined);
        await earlyLedger;
        await endDataCacheWrite(false);
      }
      places = await this.loadAllData();
    }

    if (places.ok) {
      this.allPlaces = places.rows;
    } else {
      console.error('讀取破關地圖資料失敗', places.err);
      if (offline) {
        showOfflineView(offline, { preview: false });
        return;
      }
      showToast('資料讀取失敗，稍後再試試');
      this.allPlaces = [];
    }

    this.setupTabBar();
    if (!(places.ok && places.unchanged)) {
      this.renderAll();
      void this.ledgerLoad.then(() => this.renderAll());
    }
    // 📈 速度紀錄：網路資料畫好（或確定沒變）的時間點；讀取失敗不標
    // 解鎖成功、第一次畫面畫好才載入收集分包；密碼框與離線版前面已經 return，不會走到這裡
    if (places.ok) {
      markFreshRender(places.unchanged === true);
      void import('./vitals')
        .then((m) => m.startVitals({ send: sendVitals, readMarks: readRenderMarks }))
        .catch((err) => console.warn('速度紀錄沒載入', err));
    }
    this.saveOffline();
    this.setupFab();
    this.setupIdentityBadge();
    this.setupCategoryManager();
    this.setupPk();
    this.setupSwipe();
    this.setupNextTrip();
    this.setupFoodFinder();
    this.setupFeast();
    this.setupLineTools();
    this.setupRealtime();
    this.setupSearch();
    this.setupBackToTop();
    this.setupTabbarAutoHide();
    this.setupFilterToggle();
    this.setupPullToRefresh();
    this.setupIntro();
    setupPhotoViewer({
      editCaption: (record) => this.editPhotoCaption(record),
      move: (record) => this.movePhotoTo(record),
      trash: (record) => this.trashPhoto(record),
      pick: (photos) => this.pickManyPhotos(photos),
    });
    this.setupPhotos();
  }

  /** 📷 照片清單不擋首屏，畫面出來後才讀；存過的通行碼先用，免得等 Worker 回應 */
  private setupPhotos() {
    setPhotoToken(storedPhotoToken());
    setupPhotoFallback(() => this.loadPhotoSession());
    void this.loadPhotos();
    void this.loadPhotoSession();
    // 卡片每次重畫都換掉 DOM，用委派只綁一次
    document.addEventListener('click', (e) => {
      const target = e.target as HTMLElement;
      const btn = target.closest<HTMLElement>('[data-photo-add]');
      if (btn) this.pickPhotos(btn.dataset.photoAdd === 'achievement' ? 'achievement' : 'place', Number(btn.dataset.photoTarget));
      const from = target.closest<HTMLElement>('[data-photo-pick]')?.dataset.photoPick;
      // 全部照片不給「全選」，免得一按就選到所有回憶
      if (from === 'live') void this.pickManyPhotos(livePhotos(), { names: true });
      if (from === 'trash') void this.restoreManyPhotos();
      // 回憶相簿的「沒有掛在任何地方」與垃圾桶
      const move = photoRecord(Number(target.closest<HTMLElement>('[data-photo-move]')?.dataset.photoMove));
      if (move) void this.movePhotoTo(move);
      const restore = photoRecord(Number(target.closest<HTMLElement>('[data-photo-restore]')?.dataset.photoRestore));
      if (restore) void this.savePhoto((pw) => restorePhoto(pw, restore.id), '照片救回來了');
    });
  }

  /** 改一張照片：存好就換掉畫面上那一列；失敗的提示由 withPassphrase 顯示 */
  private async savePhoto(task: (pw: string) => Promise<PhotoRecord>, message: string): Promise<PhotoRecord | null> {
    const next = await this.withPassphrase(task);
    if (!next) return null;
    replacePhotoRecord(next);
    this.renderAll();
    showToast(message);
    return next;
  }

  private async loadPhotoManage() {
    try {
      return await import('./photo-manage');
    } catch (err) {
      console.error('照片管理載入失敗', err);
      showToast('載入失敗，請檢查網路後再試');
      return null;
    }
  }

  private async editPhotoCaption(record: PhotoRecord): Promise<PhotoRecord | null> {
    const caption = await (await this.loadPhotoManage())?.askCaption(record.caption);
    if (caption == null || caption === record.caption) return null;
    return this.savePhoto((pw) => setPhotoCaption(pw, record.id, caption), '說明存好了');
  }

  private async pickManyPhotos(photos: Photo[], show: { names?: boolean; all?: boolean } = { all: true }): Promise<PhotoRecord[]> {
    const manage = await this.loadPhotoManage();
    if (!manage) return [];
    return manage.openPhotoPicker(photos, show, [
      { label: '📍 換地方', run: async (list, onProgress) => {
        const target = await this.askPhotoTarget(list);
        if (!target) return [];
        return this.changePhotos(list, (pw, id) => movePhoto(pw, id, target), onProgress, (n) => `${n} 張換到「${target.name}」了`);
      } },
      { label: '🗑️ 刪除', run: async (list, onProgress) => {
        if (!(await openConfirmModal(`要刪除這 ${list.length} 張照片嗎？會先放進回憶相簿的垃圾桶，30 天內都能救回。`))) return [];
        return this.changePhotos(list, trashPhoto, onProgress, (n) => `${n} 張放進垃圾桶了，30 天內可以救回`);
      } },
    ]);
  }

  private async restoreManyPhotos() {
    const manage = await this.loadPhotoManage();
    await manage?.openPhotoPicker(trashedPhotos().map(({ photo }) => photo), { names: true, all: true }, [
      { label: '↩️ 救回', run: (list, onProgress) => this.changePhotos(list, restorePhoto, onProgress, (n) => `${n} 張照片救回來了`) },
    ]);
  }

  /** 一張一張改，中途失敗就停；回傳已經改好的，畫面跟資料庫一致 */
  private async changePhotos(
    list: PhotoRecord[],
    task: (pw: string, id: number) => Promise<PhotoRecord>,
    onProgress: (done: number) => void,
    message: (done: number) => string
  ): Promise<PhotoRecord[]> {
    const saved: PhotoRecord[] = [];
    await this.withPassphrase(async (pw) => {
      for (const record of list.slice(saved.length)) {
        saved.push(await task(pw, record.id));
        onProgress(saved.length);
      }
    });
    if (!saved.length) return saved;
    saved.forEach(replacePhotoRecord);
    this.renderAll();
    showToast(message(saved.length) + (saved.length < list.length ? `，其餘 ${list.length - saved.length} 張失敗，請再試一次` : ''));
    return saved;
  }

  /** 只列照片看得到的地方：行程裡的地點、已解鎖的成就 */
  private async askPhotoTarget(list: PhotoRecord[]) {
    const manage = await this.loadPhotoManage();
    if (!manage) return null;
    const placeById = new Map(this.allPlaces.map((p) => [p.id, p]));
    const targets = [
      ...this.achievements.flatMap((a) => {
        const unlock = achievementUnlock(a, placeById);
        return unlock ? [{ kind: 'achievement' as const, id: a.id, name: a.title, detail: unlock.date || '' }] : [];
      }),
      ...this.allPlaces
        .filter((p) => p.status === 'confirmed' || p.status === 'done')
        .map((p) => ({ kind: 'place' as const, id: p.id, name: p.name, detail: p.area || '' })),
    ].filter((t) => list.some((r) => t.kind !== r.target_kind || t.id !== r.target_id));
    return manage.askTarget(targets);
  }

  private async movePhotoTo(record: PhotoRecord): Promise<PhotoRecord | null> {
    const target = await this.askPhotoTarget([record]);
    if (!target) return null;
    return this.savePhoto((pw) => movePhoto(pw, record.id, target), `照片換到「${target.name}」了`);
  }

  private async trashPhoto(record: PhotoRecord): Promise<PhotoRecord | null> {
    if (!(await openConfirmModal('照片會先放進回憶相簿的垃圾桶，30 天內都能救回。'))) return null;
    return this.savePhoto((pw) => trashPhoto(pw, record.id), '已放進垃圾桶，30 天內可以救回');
  }

  /** 選檔視窗要在點擊當下就開（瀏覽器規定），選完才載入上傳分包 */
  private pickPhotos(kind: 'place' | 'achievement', id: number) {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'image/*';
    input.multiple = true;
    input.hidden = true;
    input.addEventListener('cancel', () => input.remove());
    input.addEventListener('change', () => {
      const files = [...(input.files || [])];
      input.remove();
      if (files.length) void this.addPhotos(kind, id, files);
    });
    // iPhone 上沒掛進頁面的 input 有時收不到 change
    document.body.appendChild(input);
    input.click();
  }

  private async addPhotos(kind: 'place' | 'achievement', id: number, files: File[]) {
    const identity = await this.ensureIdentity();
    if (!identity) return;
    const targetName = kind === 'place'
      ? this.allPlaces.find((p) => p.id === id)?.name
      : this.achievements.find((a) => a.id === id)?.title;
    try {
      const { openPhotoUpload } = await import('./photo-upload');
      openPhotoUpload({
        targetName: targetName || '回憶',
        files,
        upload: async (item) => {
          const pw = getStoredPassphrase();
          if (!pw) throw new Error('密碼已失效，請重新整理頁面');
          await uploadPhoto(pw, identity, { kind, id }, item);
        },
        onSaved: () => void this.loadPhotos(),
      });
    } catch (err) {
      console.error('上傳功能載入失敗', err);
      showToast('載入失敗，請檢查網路後再試');
    }
  }

  /** 讀不到就沿用目前的清單，其他功能照常；連續觸發時只用最後一次的結果 */
  private async loadPhotos() {
    const seq = ++this.photoLoadSeq;
    try {
      const rows = await fetchPhotos();
      if (seq === this.photoLoadSeq && setPhotoRecords(rows)) this.renderAll();
    } catch (err) {
      console.warn('讀取照片清單失敗', err);
    }
  }

  private async loadPhotoSession() {
    const pw = getStoredPassphrase();
    if (!pw) return;
    try {
      if (setPhotoToken(await fetchPhotoSession(pw))) this.renderAll();
    } catch (err) {
      console.warn('照片服務連不上，照片先顯示佔位圖', err);
    }
  }

  /**
   * 第一次畫面要的資料全部同時讀：分類、地點、活動、懶人包、公帳…（各自讀不到時的處理跟原本一樣）。
   * 地點另外回傳成功與否，讓 init 決定開離線版或提示讀取失敗
   */
  private async loadAllData(knownVersion?: string | null): Promise<PlacesResult> {
    // ⚡ 先用一個請求把進站要的資料全部讀回來（dating_map_bootstrap_if_changed / dating_map_bootstrap）；
    // 若資料庫沒有任何變動直接回 unchanged，跳過後續所有 fetch 與解析
    const boot = await preloadBootstrap(knownVersion);
    if (boot === 'unchanged') {
      this.ledgerLoad = Promise.resolve();
      return { ok: true as const, rows: this.allPlaces, unchanged: true };
    }
    const placesP: Promise<PlacesResult> = fetchPlaces().then(
      (rows) => ({ ok: true as const, rows }),
      (err: unknown) => ({ ok: false as const, err })
    );
    // 💰 公帳那幾種同時開始讀，但不擋第一次畫面：讀完由 init 補畫一次
    // （旅行卡片的花費、點亮台灣、公帳分頁會晚一點更新）。等它們讀完用 this.ledgerLoad
    this.ledgerLoad = Promise.all([
      this.loadLedger(),
      this.loadLedgerCategories(),
      this.loadLedgerSettings(),
      this.loadPersonalSpend(),
      this.loadBank(),
    ]).then(() => undefined);
    const core = Promise.all([
      this.loadCategories(),
      placesP,
      this.loadEvents(),
      this.loadGuides(),
      this.loadOccasions(),
      this.loadFeastDates(),
      this.loadStories(),
      this.loadAchievements(),
      this.loadTrips(),
      this.loadCountyStamps(),
    ]);
    // 上面每個 fetch 一開始就同步拿走自己那份了，剩下的清掉，之後重讀不會拿到這批
    clearPreloaded();
    const [, places] = await core;
    return places;
  }

  /**
   * 進站先驗密碼（記在 localStorage，驗過一次之後自動帶入）；沒通過就停在鎖定畫面。
   * 記住的密碼會跟讀資料同時送出（見 init），密碼不對時 RLS 不會回任何資料，畫面也不會用那批結果。
   * canOffline＝手機裡有離線版：記住的密碼連不上（或 OFFLINE_WAIT_MS 內沒回應）就回 'offline'，改開離線版
   */
  private async unlock(canOffline = false): Promise<'ok' | 'offline'> {
    let pw = getStoredPassphrase();
    let errorMsg: string | undefined;
    let first = true;

    for (;;) {
      if (!pw) {
        pw = await openPassphraseModal(errorMsg);
        if (!pw) {
          await this.waitForUnlockClick();
          errorMsg = undefined;
          continue;
        }
      }

      const firstTry = first;
      const offlineAllowed = canOffline && first;
      first = false;
      try {
        const verify = verifyPassphrase(pw);
        const ok = offlineAllowed
          ? await Promise.race([
              verify,
              new Promise<never>((_, reject) => window.setTimeout(() => reject(new Error('驗證密碼逾時')), OFFLINE_WAIT_MS)),
            ])
          : await verify;
        if (ok) {
          storePassphrase(pw);
          setReadPassphrase(pw);
          this.verifiedFirstTry = firstTry;
          return 'ok';
        }
        clearStoredPassphrase();
        clearOfflineSnapshot();
        errorMsg = '密碼錯誤，請再試一次';
      } catch (err) {
        console.error('驗證密碼失敗', err);
        if (offlineAllowed) return 'offline';
        errorMsg = '連線失敗，請稍後再試';
      }
      pw = null;
    }
  }

  /** 取消輸入密碼後顯示的鎖定提示，按下按鈕才重新跳出密碼框 */
  private waitForUnlockClick(): Promise<void> {
    return new Promise((resolve) => {
      const lock = document.createElement('div');
      lock.className = 'adv-locked';
      lock.innerHTML = `
        <div class="adv-locked-icon" aria-hidden="true">🔒</div>
        <p>破關地圖需要密碼才能查看</p>
        <button type="button" class="adv-modal-btn adv-modal-btn--primary">輸入密碼</button>
      `;
      document.body.appendChild(lock);
      lock.querySelector('button')?.addEventListener('click', () => {
        lock.remove();
        resolve();
      });
    });
  }

  /** 首次造訪說明流程用的三段式看板，看過一次後用 localStorage 記住不再顯示 */
  private setupIntro() {
    const INTRO_KEY = 'adv-intro-dismissed';
    const intro = document.getElementById('adv-intro');
    if (!intro) return;

    let dismissed = false;
    try {
      dismissed = localStorage.getItem(INTRO_KEY) === '1';
    } catch {
      dismissed = false;
    }
    if (dismissed) return;

    intro.hidden = false;
    document.getElementById('adv-intro-close')?.addEventListener('click', () => {
      intro.hidden = true;
      try {
        localStorage.setItem(INTRO_KEY, '1');
      } catch {
        // 私密瀏覽模式等情境下寫入會失敗，忽略即可，下次造訪再顯示一次
      }
    });
  }

  private async loadCategories() {
    try {
      const rows = await fetchCategories();
      const dbKeys = new Set(rows.map((r) => r.key));

      for (const key of Object.keys(CATEGORY_CONFIG)) {
        if (!this.builtinCategoryKeys.has(key) && !dbKeys.has(key)) {
          delete CATEGORY_CONFIG[key];
        }
      }

      for (const row of rows) {
        CATEGORY_CONFIG[row.key] = {
          color: row.color,
          fade: colorToFade(row.color),
          label: row.label,
          placeholder: '/images/placeholders/quest.webp',
        };
      }
    } catch (err) {
      console.error('讀取分類失敗', err);
    }
  }

  private setupCategoryManager() {
    document.getElementById('adv-category-manage-btn')?.addEventListener('click', () => {
      openCategoryManagerModal(
        CATEGORY_CONFIG,
        this.builtinCategoryKeys,
        {
          add: (label, color) =>
            this.withPassphrase((pw) => upsertCategory(pw, label, label, color, this.identity || undefined)).then(
              (r) => r !== null
            ),
          updateColor: (key, color) => {
            const cfg = CATEGORY_CONFIG[key];
            return this.withPassphrase((pw) =>
              upsertCategory(pw, key, cfg?.label || key, color, this.identity || undefined)
            ).then((r) => r !== null);
          },
          remove: (key) => {
            if (this.allPlaces.some((p) => p.category === key)) {
              return Promise.resolve('這個分類還有地點在使用，無法刪除');
            }
            return this.withPassphrase((pw) => deleteCategory(pw, key)).then((r) =>
              r === null ? '刪除失敗，請確認密碼' : null
            );
          },
        },
        () => this.renderAll()
      );
    });
  }

  private setupPk() {
    document.getElementById('adv-pk-btn')?.addEventListener('click', () => this.startPk());
  }

  private setupSwipe() {
    document.getElementById('adv-swipe-btn')?.addEventListener('click', () => this.startSwipe());
  }

  private setupNextTrip() {
    document.getElementById('adv-next-trip-btn')?.addEventListener('click', () =>
      openNextTripModal(this.allPlaces)
    );
  }

  /** 🍴 去哪吃：跟 LINE 找吃的同一套，按了才載入 */
  private setupFoodFinder() {
    document.getElementById('adv-food-btn')?.addEventListener('click', () => {
      import('./foodfinder')
        .then((mod) =>
          mod.openFoodFinder({
            find: async (query) => {
              const person = await this.ensureIdentity();
              if (!person) return null;
              return this.withPassphrase((pw) => findWebFood(pw, person, query));
            },
          })
        )
        .catch(chunkFailed);
    });
  }

  /** 🥂 吃大餐：跟 LINE「吃大餐」同一套規則，按下才載入 */
  private setupFeast() {
    document.getElementById('adv-feast-btn')?.addEventListener('click', () => this.openFeast());
  }

  private openFeast(dateKey?: string) {
    import('./feast')
      .then((mod) =>
        mod.openFeast({
          occasions: this.occasions,
          saved: this.feastSaved,
          today: todayTaipei(),
          dateKey,
          saveDates: async (dates) => {
            const done = await this.withPassphrase((pw) => saveFeastDates(pw, dates));
            if (!done) return null;
            this.feastSaved = parseSavedDates(done);
            this.renderFeastRemind();
            return this.feastSaved;
          },
          react: async (pick, reaction) => {
            const person = await this.ensureIdentity();
            if (!person) return null;
            const after = await this.withPassphrase((pw) => reactFeast(pw, person, pick, reaction));
            if (after) showToast(feastReactReply(pick.name, person, reaction, reactionsFor(pick.keys, after)));
            return after;
          },
        })
      )
      .catch(chunkFailed);
  }

  /** 生日、紀念日讀不到就當沒存，節日的提醒照常 */
  private async loadFeastDates() {
    try {
      this.feastSaved = parseSavedDates(await fetchFeastDates());
    } catch (err) {
      console.warn('讀取生日、紀念日失敗', err);
      this.feastSaved = [];
    }
  }

  /** 🥂 21 天內的節日、生日、紀念日提醒訂位；關掉的記在這台裝置，明年同一天會再出現 */
  private renderFeastRemind() {
    const mount = document.getElementById('adv-feast-remind');
    if (!mount) return;
    const today = todayTaipei();
    const dismissed = readFeastDismissed();
    const day = bookingReminder(feastDates(this.occasions, this.feastSaved, today), today, dismissed);
    mount.hidden = !day;
    if (!day) {
      mount.innerHTML = '';
      return;
    }
    mount.innerHTML = `
      <span class="adv-feast-remind__text">${esc(`${day.emoji} ${day.label} ${feastDay(day.date)}・${daysLeftText(day.daysLeft)}，餐廳訂了嗎？`)}</span>
      <button type="button" class="adv-feast-remind__go">🥂 找餐廳</button>
      <button type="button" class="adv-feast-remind__close" aria-label="關掉這個日子的提醒">✕</button>`;
    mount.querySelector('.adv-feast-remind__go')?.addEventListener('click', () => this.openFeast(day.key));
    mount.querySelector('.adv-feast-remind__close')?.addEventListener('click', () => {
      try {
        // 過去的日子不用再記
        const keep = dismissed.filter((k) => k.slice(-10) >= today);
        localStorage.setItem(FEAST_DISMISSED_KEY, JSON.stringify([...keep, dismissKey(day)]));
      } catch {
        // 私密瀏覽模式寫不進去：這次先收起來，重新整理會再出現
        mount.hidden = true;
        return;
      }
      this.renderFeastRemind();
    });
  }

  /** 🔗 貼連結收藏、📍 附近有什麼：和 LINE bot 共用算法，用到才載入 */
  private setupLineTools() {
    const load = () => import('./linetools').catch(chunkFailed);
    const deps = {
      places: () => this.allPlaces,
      auth: async () => {
        const person = await this.ensureIdentity();
        if (!person) return null;
        const pw = await this.withPassphrase(async (p) => p);
        return pw ? { passphrase: pw, person } : null;
      },
      refresh: () => this.refresh(),
    };
    document.getElementById('adv-link-save-btn')?.addEventListener('click', async () => (await load())?.openLinkSave(deps));
    document.getElementById('adv-nearby-btn')?.addEventListener('click', async () =>
      (await load())?.openNearby((id) => this.focusGuideFromOutside(id))
    );
  }

  /**
   * 分頁狀態（手機底部群組列＋子畫面切換列＋桌面主題切換共用）：子畫面寫在 #adv-app-root[data-active-tab]，
   * 群組（tabs.ts TAB_GROUP）寫在 data-active-group。手機底部固定四個群組，群組內的子畫面在上方 #adv-subnav 切，
   * 每個群組記得上次看的子畫面；桌面的「規劃看板」是左邊願望清單＋右欄提案／行程，懶人包、成就、旅行各自獨立一頁。
   */
  private setupTabBar() {
    if (this.tabBarReady) return;
    const tabbar = document.getElementById('adv-tabbar');
    if (!tabbar) return;
    this.tabBarReady = true;

    const root = document.getElementById('adv-app-root');
    const board = document.getElementById('adv-board');
    const deskbar = document.getElementById('adv-deskbar');
    const subnav = document.getElementById('adv-subnav');
    const PLAN_TABS = ['proposed', 'itinerary', 'idea'];
    let lastPlanTab = 'proposed';
    // 每個群組上次看的子畫面（這次開著的頁面內）
    const lastByGroup = new Map<TabGroup, TabId>();
    const hasProposed = () => this.allPlaces.some((p) => p.status === 'proposed');

    const setActive = (requested: string) => {
      // ✨ 推薦只在手機；桌面（或轉成桌面寬）改看願望清單
      const tab: TabId = requested === 'today' && !isMobileView() ? 'idea' : isTabId(requested) ? requested : 'proposed';
      const group = TAB_GROUP[tab];
      this.activeTab = tab;
      lastByGroup.set(group, tab);
      if (PLAN_TABS.includes(tab)) lastPlanTab = tab;
      tabbar.querySelectorAll<HTMLElement>('[data-group-target]').forEach((btn) => {
        const active = btn.dataset.groupTarget === group;
        btn.classList.toggle('adv-group--active', active);
        btn.setAttribute('aria-pressed', String(active));
      });
      subnav?.querySelectorAll<HTMLElement>('[data-tab-target]').forEach((btn) => {
        const active = btn.dataset.tabTarget === tab;
        btn.classList.toggle('adv-subnav__btn--active', active);
        btn.setAttribute('aria-pressed', String(active));
      });
      const deskTab = PLAN_TABS.includes(tab) ? 'plan' : tab;
      document.querySelectorAll('.adv-section[data-tab]').forEach((el) => {
        el.classList.toggle('adv-section--active', (el as HTMLElement).dataset.tab === tab);
      });
      deskbar?.querySelectorAll<HTMLElement>('.adv-deskbar__btn').forEach((btn) => {
        const active = btn.dataset.deskTarget === deskTab;
        btn.classList.toggle('adv-deskbar__btn--active', active);
        btn.setAttribute('aria-pressed', String(active));
      });
      document.querySelectorAll<HTMLElement>('[data-flow-step]').forEach((btn) => {
        btn.setAttribute('aria-current', String(btn.dataset.flowStep === tab));
      });
      if (root) {
        root.dataset.activeTab = tab;
        root.dataset.activeGroup = group;
      }
      const topSearch = document.getElementById('adv-search-input') as HTMLInputElement | null;
      if (topSearch) {
        topSearch.placeholder =
          tab === 'guides'
            ? '🔍 搜懶人包：路線、縣市、捷運站、景點、美食…'
            : '🔍 搜尋地點名稱、地址、捷運站…';
      }
      // ⚡ 按需補畫：切到尚未渲染（或資料已變動）的分頁時立刻畫出
      if (this.dirtyTabs.has(this.activeRenderGroup())) {
        this.renderActiveTab();
      } else if (tab === 'guides') {
        this.renderTaste();
        this.renderFeedback();
        this.renderHelper();
      }
      // 已經捲過看板頂端才拉回看板開頭；還在上方就不動，避免每次換頁都重看一次 Hero
      if (board) {
        const boardTop = board.getBoundingClientRect().top + window.scrollY;
        if (window.scrollY > boardTop) window.scrollTo({ top: boardTop, behavior: 'smooth' });
      }
    };

    tabbar.querySelectorAll<HTMLElement>('[data-group-target]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const group = btn.dataset.groupTarget;
        if (!isTabGroup(group)) return;
        setActive(lastByGroup.get(group) ?? groupDefaultTab(group, hasProposed()));
      });
    });

    subnav?.querySelectorAll<HTMLElement>('[data-tab-target]').forEach((btn) => {
      btn.addEventListener('click', () => setActive(btn.dataset.tabTarget || 'today'));
    });

    deskbar?.querySelectorAll<HTMLElement>('.adv-deskbar__btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const target = btn.dataset.deskTarget || 'plan';
        setActive(target === 'plan' ? lastPlanTab : target);
      });
    });

    // 桌面流程條：三段都在畫面上，點了把那一段捲進來並閃一下
    document.querySelectorAll<HTMLElement>('[data-flow-step]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const tab = btn.dataset.flowStep || 'idea';
        setActive(tab);
        const section = document.querySelector<HTMLElement>(`.adv-board .adv-section[data-tab="${tab}"]`);
        if (!section) return;
        const smooth = !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        section.scrollIntoView({ block: 'nearest', behavior: smooth ? 'smooth' : 'auto' });
        section.classList.remove('adv-flash');
        void section.offsetWidth;
        section.classList.add('adv-flash');
      });
    });

    // 空狀態裡的「去某分頁」按鈕
    root?.addEventListener('click', (e) => {
      const target = (e.target as HTMLElement).closest<HTMLElement>('[data-goto-tab]');
      if (target?.dataset.gotoTab) setActive(target.dataset.gotoTab);
    });

    // 手機轉成桌面寬時推薦不顯示，改看願望清單
    window.matchMedia(MOBILE_QUERY).addEventListener('change', () => {
      if (this.activeTab === 'today' && !isMobileView()) setActive('idea');
    });

    this.gotoTab = setActive;

    // LINE 的「帳本」帶 ?tab=ledger、「看雷達圖」帶 ?tab=explore；其他舊分頁名稱照樣對到新的群組（tabs.ts resolveTabParam）
    const linked = resolveTabParam(new URLSearchParams(location.search).get('tab'));
    if (linked?.exploreFocus) this.exploreFocus = true;
    setActive(linked ? linked.tab : this.defaultTab());
  }

  /**
   * 開場分頁。手機：有提案就看提案，否則看 ✨ 推薦；
   * 桌面：停在第一個有內容的分頁，不要讓第一眼看到空白的「提案中」
   */
  private defaultTab(): string {
    const count = (status: PlaceEntry['status'][]) => this.allPlaces.filter((p) => status.includes(p.status)).length;
    if (isMobileView()) return mobileOpeningTab(count(['proposed']) > 0);
    if (count(['proposed'])) return 'proposed';
    if (count(['confirmed', 'done'])) return 'itinerary';
    if (count(['idea'])) return 'idea';
    return this.guides.length ? 'guides' : 'proposed';
  }

  private startSwipe() {
    const ideas = this.allPlaces.filter((p) => p.status === 'idea');
    if (!ideas.length) {
      showToast('願望清單是空的，先新增幾個地點吧');
      return;
    }
    openSwipeDeckModal(ideas, (place) => this.goIdea(place));
  }

  private async startPk() {
    const candidates = this.allPlaces.filter((p) => p.status === 'proposed');
    if (candidates.length < 2) {
      showToast('至少要有兩個提案才能 PK 喔');
      return;
    }

    const winner = await openPkModal(candidates);
    if (winner) {
      showToast(`🏆 PK 冠軍：${winner.name}！`);
      await this.confirmPlace(winner);
    }
  }

  private setupRealtime() {
    subscribeToChanges(async (table) => {
      // 投票、出發前檢查、雨天換過：讓面板重讀；只動這幾張表就不用整頁重抓
      if (PLAN_CHECK_ONLY.has(table)) {
        const mod = await this.planCheckModule;
        mod?.invalidatePlanCheck();
        this.renderAll();
        return;
      }
      if (table === 'dating_map_outing_log' || table === 'dating_map_places') void this.planCheckModule?.then((mod) => mod?.invalidatePlanCheck());
      if (table === 'dating_map_categories') {
        await this.loadCategories();
        this.renderAll();
        return;
      }
      // 對方記了一筆只重讀公帳，不用整頁重抓
      if (table === 'dating_map_ledger' || table === 'dating_map_ledger_categories' || table === 'dating_map_ledger_balances' || table === 'dating_map_settings') {
        await Promise.all([this.loadLedger(), this.loadLedgerCategories(), this.loadLedgerSettings(), this.loadFeastDates()]);
        this.renderAll();
        return;
      }
      // 📷 對方加了照片、改說明、換地方或刪除：只重讀照片清單
      if (table === 'dating_map_photos') {
        await this.loadPhotos();
        return;
      }
      // 排程匯入個人卡消費：只重讀那張表
      if (table === 'dating_map_personal_spend') {
        await this.loadPersonalSpend();
        this.renderAll();
        return;
      }
      // 🏮 點亮台灣：對方蓋了章只重讀手動章
      if (table === 'dating_map_county_stamps') {
        await this.loadCountyStamps();
        this.renderAll();
        return;
      }
      // 排程匯入銀行對帳單：只重讀這兩張表
      if (table === 'dating_map_bank_tx' || table === 'dating_map_bank_balances') {
        await this.loadBank();
        this.renderAll();
        return;
      }
      this.scheduleRealtimeRefresh();
    });
  }

  private scheduleRealtimeRefresh() {
    if (this.refreshTimer !== null) window.clearTimeout(this.refreshTimer);
    this.refreshTimer = window.setTimeout(() => {
      this.refreshTimer = null;
      this.refresh();
    }, 300);
  }

  private updateIdentityBadge() {
    const el = document.getElementById('adv-identity-badge');
    if (el) el.textContent = this.identity ? `你是：${this.identity}` : '設定身份';
  }

  private setupIdentityBadge() {
    document.getElementById('adv-identity-badge')?.addEventListener('click', async () => {
      const identity = await openIdentityModal();
      if (!identity) return;
      this.identity = identity;
      storeIdentity(identity);
      this.updateIdentityBadge();
      // 回饋卡列的是「這個身分」還沒答的
      this.renderFeedback(true);
    });
  }

  /** 身分是低調小按鈕，只有真的需要標記「誰按讚/誰提案」時才問一次，不擋住開場畫面 */
  private async ensureIdentity(): Promise<Identity | null> {
    if (this.identity) return this.identity;
    const identity = await openIdentityModal();
    if (!identity) return null;
    this.identity = identity;
    storeIdentity(identity);
    this.updateIdentityBadge();
    return identity;
  }

  private activeRenderGroup(): RenderGroup {
    if (this.activeTab === 'today') return 'today';
    if (this.activeTab === 'guides') return 'guides';
    if (this.activeTab === 'achievements') return 'achievements';
    if (this.activeTab === 'trips') return 'trips';
    if (this.activeTab === 'events') return 'events';
    if (this.activeTab === 'ledger') return 'ledger';
    return 'plan';
  }

  /** 輕量更新所有分頁的數字 badge，讓尚未點開的分頁也能顯示正確數量 */
  private updateSectionBadges(filtered: PlaceEntry[]) {
    const counts: Record<string, number> = {
      idea: 0,
      proposed: 0,
      itinerary: 0,
      guides: this.filterGuides().length,
      achievements: this.filterAchievements().length,
      trips: this.filterTrips().length,
      events: this.events.length,
    };
    for (const p of filtered) {
      if (p.status === 'idea') counts.idea++;
      else if (p.status === 'proposed') counts.proposed++;
      else counts.itinerary++;
    }
    document.querySelectorAll<HTMLElement>('.adv-section-count[data-section]').forEach((el) => {
      const sec = el.dataset.section;
      if (sec && sec in counts) el.textContent = String(counts[sec]);
    });
  }

  private renderAll() {
    const { region, rainOnly } = this.currentAttr;
    const filtered = filterPlaces(this.allPlaces, this.currentCat, this.currentSearch, region, rainOnly);

    renderFilterBar(this.allPlaces, filterPlaces(this.allPlaces, 'all', this.currentSearch, region, rainOnly), this.currentCat, (cat) => {
      this.currentCat = cat;
      this.renderAll();
      this.closeFilterSheet();
    });
    renderAttrBar(
      filterPlaces(this.allPlaces, this.currentCat, this.currentSearch),
      this.currentAttr,
      (next) => {
        this.currentAttr = next;
        this.renderAll();
        this.closeFilterSheet();
      }
    );
    renderRegionCard(this.allPlaces, region);
    this.updateFilterToggleCount();
    this.updateSectionBadges(filtered);
    this.renderTripDay(loadOfflineSnapshot());
    this.renderFeastRemind();

    // ⚡ 標記全部分頁需要更新，但只立刻渲染使用者當下看得到的分頁（省下 70%+ 首屏 DOM 生成）
    this.dirtyTabs = new Set<RenderGroup>(['today', 'plan', 'guides', 'achievements', 'trips', 'events', 'ledger']);
    this.renderActiveTab(filtered);
  }

  private renderActiveTab(preFiltered?: PlaceEntry[]) {
    const group = this.activeRenderGroup();
    this.dirtyTabs.delete(group);

    if (group === 'today') {
      this.renderToday();
      return;
    }

    if (group === 'plan') {
      const { region, rainOnly } = this.currentAttr;
      const filtered = preFiltered ?? filterPlaces(this.allPlaces, this.currentCat, this.currentSearch, region, rainOnly);
      setIslandExtras(this.islandExtras());
      renderSections(filtered, {
        onGo: (p) => this.goIdea(p),
        onConfirm: (p) => this.confirmPlace(p),
        onUnpropose: (p) => this.changeStatus(p, 'idea'),
        onMarkDone: (p) => this.markDone(p),
        onReopen: (p) => this.changeStatus(p, 'confirmed'),
        onToggleLike: (p) => this.toggleLike(p),
        onReaction: (p, r) => void this.reactPlace(p, r),
        onEdit: (p) => this.editPlace(p),
        onDelete: (p) => this.deletePlace(p),
        onReschedule: (p) => this.reschedulePlace(p),
        onReorder: (dayKey, orderedIds) => this.reorderDay(dayKey, orderedIds),
        onShare: (p) => this.sharePlace(p),
        onDismissStale: (p) => void this.dismissStale(p),
        onBulkReset: (places, scope) => this.bulkReset(places, scope),
      }, {
        filter: this.ideaQuick,
        rainOnly: this.currentAttr.rainOnly,
        locating: this.quickLocating,
        onToggle: (key) => void this.toggleQuick(key),
        advancedCount: this.advancedFilterCount(),
        onAdvanced: (trigger) => this.toggleFilterSheet(trigger),
        view: this.ideaView,
        onView: (view) => {
          this.ideaView = view;
          this.renderAll();
        },
        renderMap: (mount, places) => this.renderPlaceMap(mount, places),
      });
      renderOfflineCard(loadOfflineSnapshot());
      this.renderRainPlan();
      this.renderPlanCheck();
      return;
    }

    if (group === 'events') {
      renderRecentEvents(
        this.events,
        this.currentSearch,
        this.currentEventFilter,
        this.currentEventSort,
        this.eventOrigin,
        {
          onFilterChange: (next) => {
            this.currentEventFilter = next;
            this.renderAll();
          },
          onSortChange: (next) => this.changeEventSort(next),
          onAddEvent: () => this.addEvent(),
          onDeleteEvent: (ev) => this.removeEvent(ev),
          onSaveToIdea: (ev) => this.saveEventToIdea(ev),
          onSkip: (ev) => this.skipEvent(ev),
        }
      );
      return;
    }

    if (group === 'guides') {
      setIslandExtras(this.islandExtras());
      this.syncGuideTaste();
      setOccasionKinds(occasionKinds(this.occasions));
      setGuideEvents(this.events);
      const guideMonth: GuideMonth = this.currentSearch.trim() ? 'all' : this.guideMonth;
      const today = todayTaipei();
      renderGuides(
        this.filterGuides(),
        this.allPlaces,
        this.currentGuideFilter,
        (filter) => {
          this.currentGuideFilter = filter;
          this.renderAll();
        },
        {
          onOpenStreetMap: (guides, places) => void this.openGuideMap(guides, places),
          onApply: (g) => this.applyGuide(g),
          onReact: (g, action) => this.reactToGuide(g, action),
          onEdit: (g) => this.editGuide(g),
          onDelete: (g) => this.deleteGuide(g),
          onShare: (g) => void this.shareGuide(g),
          loadMeals: (g) => {
            const pw = getStoredPassphrase();
            return pw && this.identity ? fetchGuideMeals(pw, this.identity, g.id) : Promise.resolve([]);
          },
        },
        {
          month: guideMonth,
          occasions: this.occasions,
          today,
          onMonthChange: (month) => {
            if (month === this.guideMonth) return;
            this.guideMonth = month;
            this.renderAll();
          },
          picks: this.monthPicksFor(guideMonth, today),
          onPick: (id) => this.focusGuideInMonth(id),
        }
      );
      this.renderOccasion();
      this.renderTaste();
      this.renderFeedback();
      this.renderHelper();
      return;
    }

    if (group === 'achievements') {
      renderAchievements(
        this.achievements,
        this.filterAchievements(),
        this.allPlaces,
        this.currentAchBook,
        (book) => {
          this.currentAchBook = book;
          this.currentAchFilter = 'all';
          if (book === 'light') vibrate(10);
          try {
            localStorage.setItem(ACH_BOOK_KEY, book);
          } catch {
            // 私密瀏覽模式寫不進去，只是下次回到預設冊子
          }
          this.renderAll();
        },
        this.currentAchFilter,
        (filter) => {
          this.currentAchFilter = filter;
          this.renderAll();
        },
        {
          onUnlock: (a) => this.unlockAchievement(a),
          onUndo: (a) => this.undoAchievement(a),
          onNote: (a) => this.writeAchievementNote(a),
          onEdit: (a) => this.editAchievement(a),
          onDelete: (a) => this.deleteAchievement(a),
          onCreate: (category) => this.editAchievement(undefined, category),
        },
        lightModule ? lightModule.litCount(lightModule.computeLights(this.lightInput())) : null
      );
      this.renderLightPanel();
      this.renderExplorePanel();
      return;
    }

    if (group === 'trips') {
      renderTrips(
        this.trips,
        this.filterTrips(),
        (t) => this.tripPlaces(t).length,
        (t) => this.tripSpend(t.slug),
        {
          onOpenMap: (t) => this.openTripMap(t),
          onSpend: (t) => this.addExpense({ trip_slug: t.slug }),
          onEdit: (t) => this.editTrip(t),
          onDelete: (t) => this.deleteTrip(t),
        }
      );
      return;
    }

    if (group === 'ledger') {
      this.renderLedgerPanel();
    }
  }

  /** 🏮 點亮台灣的計算材料：已解鎖成就沿用成就分頁的判斷，只傳日期與連結地點 */
  private lightInput(): LightInput {
    const placeById = new Map(this.allPlaces.map((p) => [p.id, p]));
    return {
      places: this.allPlaces,
      trips: this.trips,
      ledger: this.ledger,
      achievements: this.achievements.flatMap((a) => {
        const unlock = achievementUnlock(a, placeById);
        return unlock ? [{ title: a.title, emoji: a.emoji, date: unlock.date, place_ids: a.place_ids }] : [];
      }),
      stamps: this.countyStamps,
      guides: this.guides,
      today: localDate(),
    };
  }

  /**
   * 🏮 點亮台灣：程式很小，第一次 renderAll 就在背景載入（冊子按鈕要顯示 N/22），載完整個重畫一次；
   * 只有選到這本冊子才畫地圖與集章冊
   */
  private renderLightPanel() {
    if (!lightModule) {
      if (!this.lightPending) {
        this.lightPending = true;
        loadLightModule()
          .then(() => this.renderAll(), (err) => {
            if (this.currentAchBook === 'light') chunkFailed(err);
            else console.error('載入點亮台灣失敗', err);
          })
          .finally(() => (this.lightPending = false));
      }
      return;
    }
    const mount = document.getElementById('adv-light-mount');
    if (!mount || this.currentAchBook !== 'light') return;
    lightModule.renderLightUp(mount, this.lightInput(), {
      onStamp: (key, date, note) => this.stampCounty(key, date, note),
      onUnstamp: (key) => this.unstampCounty(key),
      onShowGuides: (county) => this.showGuidesIn(county),
    });
  }

  /** 📊 探索雷達與等級卡：跟點亮台灣同一個分包（縣市與離島要用它的證據），沒載完先不畫 */
  private renderExplorePanel() {
    const mount = document.getElementById('adv-explore-mount');
    if (!mount || !lightModule) return;
    const placeById = new Map(this.allPlaces.map((p) => [p.id, p]));
    const input = this.lightInput();
    const lights = lightModule.computeLights(input);
    lightModule.renderExplore(
      mount,
      {
        doneCategories: this.allPlaces.filter((p) => p.status === 'done').map((p) => p.category),
        lit: lightModule.litKeys(lights),
        achievementsUnlocked: this.achievements.filter((a) => achievementUnlock(a, placeById) !== null).length,
        achievementsTotal: this.achievements.length,
      },
      { focus: this.exploreFocus }
    );
    this.exploreFocus = false;
  }

  private async loadCountyStamps() {
    this.countyStamps = await fetchCountyStamps();
  }

  private async stampCounty(key: string, date: string, note: string): Promise<boolean> {
    const saved = await this.withPassphrase((pw) => stampCounty(pw, key, date, note).then(() => true));
    if (!saved) return false;
    vibrate([10, 40, 20]);
    showToast(`🏮 ${key} 蓋好章了`);
    await this.loadCountyStamps();
    this.renderAll();
    return true;
  }

  private async unstampCounty(key: string): Promise<boolean> {
    const saved = await this.withPassphrase((pw) => unstampCounty(pw, key).then(() => true));
    if (!saved) return false;
    showToast(`已撤銷 ${key} 的手動章`);
    await this.loadCountyStamps();
    this.renderAll();
    return true;
  }

  /** 「看這裡的懶人包」：清掉其他篩選，打開懶人包的地圖選並選好縣市 */
  private showGuidesIn(county: string) {
    this.currentGuideFilter = GUIDE_FILTER_ALL;
    setGuideMapCounty(county);
    this.renderAll();
    this.gotoTab('guides');
    document.getElementById('adv-guide-map')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  /**
   * 公帳分頁：程式還沒載完就先跳過、載完再補畫。第一次 renderAll 就會開始載，
   * 畫面先出來、公帳在背景補上，點「💰 記帳」時通常已經好了
   */
  private renderLedgerPanel() {
    if (!ledgerModule) {
      if (!this.ledgerPanelPending) {
        this.ledgerPanelPending = true;
        loadLedgerModule()
          .then(() => this.renderLedgerPanel(), chunkFailed)
          .finally(() => (this.ledgerPanelPending = false));
      }
      return;
    }
    const { renderLedger } = ledgerModule;
    renderLedger(this.ledger, this.allPlaces, this.trips, this.ledgerBalances, this.personalSpend, this.bank, this.ledgerState, {
      onAdd: (preset) => this.addExpense(preset),
      onEdit: (e) => this.editExpense(e),
      onSetChecked: (ids, checked) => this.setExpenseChecked(ids, checked),
      onDeleteMany: (ids) => this.deleteExpenses(ids),
      onStateChange: (state) => {
        this.ledgerState = state;
        this.renderAll();
      },
      onSaveBalance: (input) => this.saveBalance(input),
      onDeleteBalance: (id) => this.deleteBalance(id),
      onOpenHistory: () => this.openLedgerHistory(),
    });
  }

  /** 核對點表還沒建（migration 未執行）時只是看不到核對點，流水照常 */
  private async loadLedger() {
    const [ledger, balances] = await Promise.allSettled([fetchLedger(), fetchLedgerBalances()]);
    if (ledger.status === 'rejected') console.error('讀取公帳失敗', ledger.reason);
    if (balances.status === 'rejected') console.error('讀取餘額核對點失敗', balances.reason);
    this.ledger = ledger.status === 'fulfilled' ? ledger.value : [];
    this.ledgerBalances = balances.status === 'fulfilled' ? balances.value : [];
  }

  /** 讀不到就記成 null，回顧的 💳 卡片會標示讀取失敗，公帳其他部分照常 */
  private async loadPersonalSpend() {
    try {
      this.personalSpend = await fetchPersonalSpend();
    } catch (err) {
      console.error('讀取個人卡消費失敗', err);
      this.personalSpend = null;
    }
  }

  /** 讀不到就記成 null，回顧的 🏦 卡片會標示讀取失敗，公帳其他部分照常 */
  private async loadBank() {
    try {
      const [tx, balances] = await Promise.all([fetchBankTx(), fetchBankBalances()]);
      this.bank = { tx, balances };
    } catch (err) {
      console.error('讀取銀行對帳單資料失敗', err);
      this.bank = null;
    }
  }

  private async saveBalance(input: { checked_on: string; bank: number; card_owed: number; note: string | null }) {
    const ok = await this.withPassphrase((pw) => saveLedgerBalance(pw, input, this.identity).then(() => true));
    if (ok) await this.afterLedgerSave(this.ledgerState.month, '📌 記下核對點了');
  }

  private async deleteBalance(id: number) {
    const confirmed = await openConfirmModal('要刪除這個核對點嗎？帳不會動。');
    if (!confirmed) return;
    const ok = await this.withPassphrase((pw) => deleteLedgerBalance(pw, id).then(() => true));
    if (ok) await this.afterLedgerSave(this.ledgerState.month, '已刪除核對點');
  }

  private async openLedgerHistory() {
    const history = await fetchLedgerHistory(null, 200).catch((err) => {
      console.error('讀取改帳紀錄失敗', err);
      return null;
    });
    if (!history) {
      showToast('讀不到改帳紀錄');
      return;
    }
    const ledgerMod = await loadLedgerModule().catch(chunkFailed);
    if (!ledgerMod) return;
    ledgerMod.openLedgerHistoryModal(history, this.ledger, this.allPlaces, this.trips, async (historyId) => {
      const id = await this.withPassphrase((pw) => restoreExpense(pw, historyId));
      if (id === null) return false;
      // 跳到復原那筆所在的月份
      const spentOn = history.find((h) => h.id === historyId)?.old_row?.spent_on;
      await this.afterLedgerSave(spentOn ? spentOn.slice(0, 7) : this.ledgerState.month, '↩️ 復原了');
      return true;
    });
  }

  /** 存完切到那筆所在的月份，補記上個月的帳也看得到 */
  private async afterLedgerSave(month: string, message: string) {
    vibrate(10);
    showToast(message);
    this.ledgerState = { ...this.ledgerState, month };
    await this.loadLedger();
    this.renderAll();
  }

  private async addExpense(preset?: Partial<LedgerInput>) {
    const identity = await this.ensureIdentity();
    const ledgerMod = await loadLedgerModule().catch(chunkFailed);
    if (!ledgerMod) return;
    const result = await ledgerMod.openExpenseModal({
      preset,
      identity,
      places: this.allPlaces,
      trips: this.trips,
      entries: this.ledger,
    });
    if (result?.action !== 'save') return;

    const { input } = result;
    const saved = await this.withPassphrase((pw) => saveExpense(pw, null, input, identity));
    if (saved !== null) {
      const amount = `$${Math.abs(input.amount).toLocaleString('zh-TW')}`;
      await this.afterLedgerSave(
        input.spent_on.slice(0, 7),
        input.kind === 'deposit' ? `💰 ${input.paid_by} 入金 ${amount}` : `記下來了：${amount}`
      );
      // 「再記一筆」：沿用日期、誰付、付款方式、旅行，對著帳單連續補記
      if (result.again) {
        await this.addExpense({
          kind: input.kind,
          spent_on: input.spent_on,
          paid_by: input.paid_by,
          method: input.method,
          trip_slug: input.trip_slug,
          orig_currency: input.orig_currency,
        });
      }
    }
  }

  private async editExpense(entry: LedgerEntry) {
    // 讀不到紀錄（表還沒建或斷線）照樣能改，只是看不到改帳紀錄
    const history = await fetchLedgerHistory(entry.id).catch((err) => {
      console.error('讀取改帳紀錄失敗', err);
      return [];
    });
    const ledgerMod = await loadLedgerModule().catch(chunkFailed);
    if (!ledgerMod) return;
    const result = await ledgerMod.openExpenseModal({
      existing: entry,
      identity: this.identity,
      places: this.allPlaces,
      trips: this.trips,
      entries: this.ledger,
      history,
      balances: this.ledgerBalances,
    });
    if (!result) return;

    if (result.action === 'delete') {
      const confirmed = await openConfirmModal('要刪除這筆帳嗎？');
      if (!confirmed) return;
      const ok = await this.withPassphrase((pw) => deleteExpense(pw, entry.id).then(() => true));
      if (ok) await this.afterLedgerSave(this.ledgerState.month, '已刪除');
      return;
    }

    const { input } = result;
    const saved = await this.withPassphrase((pw) => saveExpense(pw, entry.id, input, null));
    if (saved !== null) await this.afterLedgerSave(input.spent_on.slice(0, 7), '已儲存修改');
  }

  /** 一筆一筆走原本的刪除 RPC，每筆都留改帳紀錄、可各自復原；中途失敗也重讀，畫面跟資料庫一致 */
  private async deleteExpenses(ids: number[]) {
    const confirmed = await openConfirmModal(`要刪除這 ${ids.length} 筆帳嗎？刪掉的可從「改帳紀錄」復原。`);
    if (!confirmed) return;
    ledgerModule?.endLedgerPick();
    let done = 0;
    await this.withPassphrase(async (pw) => {
      for (const id of ids.slice(done)) {
        await deleteExpense(pw, id);
        done++;
      }
    });
    await this.afterLedgerSave(
      this.ledgerState.month,
      done === ids.length ? `已刪除 ${done} 筆` : `只刪了 ${done}／${ids.length} 筆，其餘失敗`
    );
  }

  private async setExpenseChecked(ids: number[], checked: boolean) {
    const ok = await this.withPassphrase((pw) => setExpenseChecked(pw, ids, checked).then(() => true));
    if (ok) await this.afterLedgerSave(this.ledgerState.month, checked ? `✓ 已標記 ${ids.length} 筆` : `已取消 ${ids.length} 筆`);
  }

  /** 分類表還沒建（migration 未執行）時讀取會失敗，沿用 data.ts 的備援分類 */
  private async loadLedgerCategories() {
    try {
      applyLedgerCategories(await fetchLedgerCategories());
    } catch (err) {
      console.error('讀取公帳分類失敗，使用預設分類', err);
    }
  }

  /** 設定表還沒建或讀不到時沿用 data.ts 的備援常數 LEDGER_MONTHLY_BUDGET */
  private async loadLedgerSettings() {
    try {
      applyLedgerSettings(await fetchLedgerSettings());
    } catch (err) {
      console.error('讀取公帳設定失敗，使用預設總預算', err);
    }
  }

  private manageLedgerCategories() {
    const usage = new Map<string, number>();
    this.ledger.forEach((e) => e.category && usage.set(e.category, (usage.get(e.category) || 0) + 1));

    // 成功就重讀分類並重畫頁面，管理視窗依新的 LEDGER_CATEGORY 重畫清單
    const apply = async (task: (pw: string) => Promise<unknown>, failMsg: string): Promise<string | null> => {
      const ok = await this.withPassphrase((pw) => task(pw).then(() => true));
      if (!ok) return failMsg;
      await this.loadLedgerCategories();
      this.renderAll();
      return null;
    };

    loadLedgerModule().then((ledgerMod) => ledgerMod.openLedgerCategoryModal(usage, {
      // 預算走另一支 RPC，有變才送
      save: (key, input) =>
        apply(async (pw) => {
          const saved = await saveLedgerCategory(pw, key, input);
          const before = key ? LEDGER_CATEGORY[key]?.budget ?? null : null;
          if (input.budget !== before) await setLedgerBudget(pw, saved, input.budget);
        }, '儲存失敗'),
      remove: (key) => apply((pw) => deleteLedgerCategory(pw, key), '刪除失敗（用過的分類只能隱藏）'),
      reorder: (keys) => apply((pw) => reorderLedgerCategories(pw, keys), '排序失敗'),
    }), chunkFailed);
  }

  /** 這趟旅行地區裡存過、有座標的地點（依 Trip.area_prefix 比對 area） */
  private tripPlaces(trip: Trip): PlaceEntry[] {
    const prefix = trip.area_prefix;
    if (!prefix) return [];
    return this.allPlaces.filter((p) => p.area?.startsWith(prefix) && p.lat != null && p.lng != null);
  }

  /** 這趟的支出（退款是負數，一起加）；沒有就不顯示 */
  private tripSpend(slug: string): TripSpend | null {
    const rows = this.ledger.filter((e) => e.kind === 'expense' && e.trip_slug === slug);
    if (!rows.length) return null;
    const today = localDate();
    return {
      total: rows.reduce((s, e) => s + e.amount, 0),
      count: rows.length,
      today: rows.filter((e) => e.spent_on === today).reduce((s, e) => s + e.amount, 0),
    };
  }

  /** 立體小島：去過的地點插 🚩，每趟旅行的懶人包各天連成 🎀（同 openTripMap 的對應方式） */
  private islandExtras(): { flags: IslandFlag[]; routes: IslandRoute[] } {
    const placeById = new Map(this.allPlaces.map((p) => [p.id, p]));
    const flags = this.allPlaces.flatMap((p) => {
      const county = countyOf(p.area);
      return p.status === 'done' && county && p.lat != null && p.lng != null
        ? [{ name: p.name, county, lat: p.lat, lng: p.lng, photo: folderPhotos(p.id).length > 0 }]
        : [];
    });
    const routes = this.trips.flatMap((t) => {
      const url = `/adventure-map/${t.slug}/`;
      const days = this.guides
        .filter((g) => g.source_url === url)
        .map((g) =>
          g.stops.flatMap((s) => {
            const p = s.place_id != null ? placeById.get(s.place_id) : undefined;
            const county = countyOf(p?.area);
            return p && county && p.lat != null && p.lng != null ? [{ county, lat: p.lat, lng: p.lng }] : [];
          })
        )
        .filter((d) => d.length > 1);
      return days.length ? [{ title: t.title, days }] : [];
    });
    return { flags, routes };
  }

  private async openGuideMap(guides: Guide[], places: PlaceEntry[]) {
    const guideMap = await import('./guide-map').catch(chunkFailed);
    if (!guideMap) return;
    guideMap.openGuideMap({
      guides,
      places,
      onGuideSelect: (id) => this.focusGuideFromOutside(id),
    });
  }

  private async openTripMap(trip: Trip) {
    const tripmap = await import('./tripmap').catch(chunkFailed);
    if (!tripmap) return;
    // 懶人包的「🔗 原文」指到這趟的介紹頁，就是這趟的各天；懶人包已依 sort_order 排好，
    // 每條各自一條路線（day），顯示的天數取標題的「Day 3 路線 A」，沒寫就是第幾條
    const url = `/adventure-map/${trip.slug}/`;
    const placeById = new Map(this.allPlaces.map((p) => [p.id, p]));
    const stops: TripStop[] = this.guides
      .filter((g) => g.source_url === url)
      .flatMap((g, i) => {
        const parsed = guideDay(g.title);
        const dayLabel = parsed ? `Day ${parsed.day}${parsed.route ? ` ${parsed.route}` : ''}` : `Day ${i + 1}`;
        // 時段只寫在換時段的那站，後面的站沿用
        let period: string | null = null;
        return g.stops.flatMap((s) => {
          period = s.time_text || period;
          const p = s.place_id != null ? placeById.get(s.place_id) : undefined;
          return p && p.lat != null && p.lng != null
            ? [{ placeId: p.id, label: s.label, day: i + 1, dayLabel, period, lat: p.lat, lng: p.lng }]
            : [];
        });
      });
    tripmap.openTripMap({
      trip,
      places: this.tripPlaces(trip),
      stops,
      onToggleLike: async (place) => {
        const identity = await this.ensureIdentity();
        if (!identity) return null;
        const saved = await this.withPassphrase((pw) => toggleLike(pw, place.id, identity));
        if (!saved) return null;
        this.allPlaces = this.allPlaces.map((p) => (p.id === saved.id ? { ...p, liked_by: saved.liked_by } : p));
        this.renderAll();
        return saved;
      },
      onReaction: async (place, reaction) => {
        const saved = await this.reactPlace(place, reaction, false);
        if (saved) this.renderAll();
        return saved;
      },
      onAddExpense: (place) => this.addExpense({ trip_slug: trip.slug, place_id: place.id }),
    });
  }

  private async loadTrips() {
    try {
      this.trips = await fetchTrips();
    } catch (err) {
      console.error('讀取旅行介紹頁失敗', err);
      this.trips = [];
    }
  }

  /** 沒給 t 就是新增；只存卡片欄位，介紹頁 html 之後用 SQL 補 */
  private async editTrip(t?: Trip) {
    const input = await openTripModal(this.allPlaces, t);
    if (!input) return;

    const identity = t ? null : await this.ensureIdentity();
    const saved = await this.withPassphrase((pw) => saveTrip(pw, t?.slug ?? null, input, identity));
    if (saved) {
      showToast(t ? '已儲存修改' : `✈️ 新增旅行：${input.title}`);
      await this.refresh();
    }
  }

  private async deleteTrip(t: Trip) {
    const confirmed = await openConfirmModal(`要刪除旅行「${t.title}」嗎？連到這趟的懶人包與地點不受影響。`);
    if (!confirmed) return;

    const saved = await this.withPassphrase((pw) => deleteTrip(pw, t.slug).then(() => true));
    if (saved) {
      showToast('已刪除');
      await this.refresh();
    }
  }

  /** 旅行分頁跟懶人包一樣只吃搜尋：比對標題、日期、摘要與標籤 */
  private filterTrips(): Trip[] {
    const q = this.currentSearch.trim().toLowerCase();
    if (!q) return this.trips;
    return this.trips.filter((t) =>
      [t.title, t.date_text, t.summary, ...t.tags].some((s) => (s || '').toLowerCase().includes(q))
    );
  }

  private async loadAchievements() {
    try {
      this.achievements = await fetchAchievements();
    } catch (err) {
      console.error('讀取成就失敗', err);
      this.achievements = [];
    }
  }

  private filterAchievements(): Achievement[] {
    const q = this.currentSearch.trim().toLowerCase();
    if (!q) return this.achievements;
    return this.achievements.filter((a) =>
      [a.title, a.description, a.when_text].some((v) => v && v.toLowerCase().includes(q))
    );
  }

  private async unlockAchievement(a: Achievement) {
    const form = await openMarkDoneModal(`解鎖「${a.title}」`);
    if (!form) return;

    const identity = form.note ? await this.ensureIdentity() : this.identity;
    const saved = await this.withPassphrase(async (pw) => {
      const row = await setAchievement(pw, a.id, { date: form.visitDate, by: identity || undefined });
      // 心得記在自己名下，另一個人之後再補自己的
      return form.note && identity ? setAchievementNote(pw, a.id, identity, form.note) : row;
    });
    if (saved) {
      vibrate([10, 40, 10, 40, 20]);
      showToast(`🏆 成就解鎖：${a.title}`);
      await this.refresh();
    }
  }

  private async writeAchievementNote(a: Achievement) {
    const identity = await this.ensureIdentity();
    if (!identity) return;
    const current = a.notes?.[identity] ?? (a.done_by === identity ? a.done_note || '' : '');
    const note = await openAchievementNoteModal(a.title, identity, current);
    if (note === null || note === current) return;

    const saved = await this.withPassphrase((pw) => setAchievementNote(pw, a.id, identity, note));
    if (saved) {
      showToast(note ? '📝 心得存好了' : '已刪掉你的心得');
      await this.refresh();
    }
  }

  private async undoAchievement(a: Achievement) {
    const confirmed = await openConfirmModal(`要取消「${a.title}」的解鎖紀錄嗎？`);
    if (!confirmed) return;

    const saved = await this.withPassphrase((pw) => setAchievement(pw, a.id, null));
    if (saved) {
      const placeById = new Map(this.allPlaces.map((p) => [p.id, p]));
      const stillByPlace = achievementUnlock({ ...a, done_date: null }, placeById) !== null;
      showToast(stillByPlace ? '已取消手動紀錄（連結的地點去過了，仍算解鎖）' : '已取消解鎖');
      await this.refresh();
    }
  }

  /** 沒給 a 就是新增 */
  private async editAchievement(a?: Achievement, category?: AchievementCategory) {
    const input = await openAchievementModal(this.allPlaces, a, category);
    if (!input) return;

    const saved = await this.withPassphrase((pw) => saveAchievement(pw, a?.id ?? null, input));
    if (saved !== null) {
      showToast(a ? '已儲存修改' : `🎯 新增成就：${input.title}`);
      await this.refresh();
    }
  }

  private async deleteAchievement(a: Achievement) {
    const confirmed = await openConfirmModal(`要刪除成就「${a.title}」嗎？解鎖紀錄會一起刪掉，連結的地點不受影響。`);
    if (!confirmed) return;

    const saved = await this.withPassphrase((pw) => deleteAchievement(pw, a.id));
    if (saved !== null) {
      showToast('已刪除');
      await this.refresh();
    }
  }

  private async changeEventSort(next: EventSort) {
    // 記住使用者最後按的是哪個；定位還在問的時候改按「快結束的」，回來的定位不能把它蓋掉
    this.wantedEventSort = next;
    if (next === 'default' || this.eventOrigin) {
      this.currentEventSort = next;
      this.renderAll();
      return;
    }
    // 連按兩次只要一次定位，失敗也只跳一次 toast
    if (this.pendingOrigin) return;
    this.pendingOrigin = readCurrentPosition();
    const origin = await this.pendingOrigin;
    this.pendingOrigin = null;
    if (origin) this.eventOrigin = origin;
    if (this.wantedEventSort !== 'nearby') return;
    if (origin) {
      this.currentEventSort = 'nearby';
    } else {
      this.currentEventSort = 'default';
      this.wantedEventSort = 'default';
      showToast('讀不到你的位置，先照結束日排');
    }
    this.renderAll();
  }

  private async loadEvents() {
    try {
      const [events, taste] = await Promise.all([fetchEvents(), fetchEventTaste()]);
      this.events = events;
      setEventTaste(taste);
    } catch (err) {
      console.error('讀取近期活動失敗', err);
      this.events = [];
    }
  }

  /** 🙅 沒興趣：跟 LINE 一樣記 skip，重讀喜好後這個活動就不再列出 */
  private async skipEvent(ev: EventEntry) {
    await this.ensureIdentity();
    const ok = await this.withPassphrase(async () => {
      await recordEventSignal(ev.id, 'skip', null);
      return true;
    });
    if (!ok) return;
    setEventTaste(await fetchEventTaste());
    this.renderAll();
    showToast(`好，「${ev.title}」不再推給你們，類似的也會往後排`);
  }

  private async addEvent() {
    const input = await openEventModal();
    if (!input) return;
    const saved = await this.withPassphrase(async () => {
      await saveEvent(null, input);
      return true;
    });
    if (!saved) return;
    await this.loadEvents();
    this.renderAll();
    showToast(`已新增活動「${input.title}」`);
  }

  private async removeEvent(ev: EventEntry) {
    const ok = await openConfirmModal(`確定要刪除「${ev.title}」嗎？`);
    if (!ok) return;
    const done = await this.withPassphrase(async () => {
      await deleteEvent(ev.id);
      return true;
    });
    if (!done) return;
    await this.loadEvents();
    this.renderAll();
    showToast('已刪除活動');
  }

  private async saveEventToIdea(ev: EventEntry) {
    const identity = await this.ensureIdentity();
    const catMap: Record<EventEntry['category'], string> = {
      exhibition: 'museum',
      market: 'shop',
      season: 'scenery',
      music: 'diy',
    };
    const period = ev.start_date === ev.end_date ? ev.start_date : `${ev.start_date}～${ev.end_date}`;
    const noteParts = [`🎪 活動期間：${period}`, ev.venue ? `地點：${ev.venue}` : '', ev.cost ?? '', ev.url ?? ''].filter(Boolean);
    const created = await this.withPassphrase(async (pw) =>
      proposePlace({
        passphrase: pw,
        name: ev.title,
        category: catMap[ev.category],
        note: noteParts.join('｜'),
        proposed_by: identity ?? undefined,
        lat: ev.lat ?? undefined,
        lng: ev.lng ?? undefined,
        address: ev.address ?? undefined,
        status: 'idea',
      })
    );
    if (!created) return;
    // 讓活動推薦學到你們喜歡這類活動；記不到只寫 console，不擋收進願望清單
    recordEventSignal(ev.id, 'want', created.id).catch((err) => console.warn('記活動喜好失敗', err));
    this.allPlaces = [...this.allPlaces, created];
    this.renderAll();
    showToast(`已將「${ev.title}」收進願望清單`);
  }

  private async loadOccasions() {
    try {
      this.occasions = await fetchOccasions();
    } catch (err) {
      console.error('讀取節慶表失敗', err);
      this.occasions = [];
    }
  }

  /** 📖 景點故事：表還沒建或讀不到就當沒有，懶人包照常顯示 */
  private async loadStories() {
    try {
      const { places, guides } = await fetchStories();
      setStories(places, guides);
    } catch (err) {
      console.warn('讀取景點故事失敗，先不顯示故事', err);
      setStories([], []);
    }
  }

  /** 🧭 行程最上面的投票／出發前檢查／雨天換過的面板（plancheck.ts），跟 LINE 同一份資料 */
  private renderPlanCheck() {
    this.planCheckModule ??= import('./plancheck').catch(chunkFailed);
    void this.planCheckModule.then((mod) => {
      if (!mod) {
        this.planCheckModule = null;
        return;
      }
      mod.renderPlanCheck(() => this.renderAll());
    });
  }

  /** 🧭 行程 7 天內有排的日子才載入 rainplan.ts：每天一列天氣，會下雨的多「☔ 雨天備案」；天氣查完模組自己重畫那幾列 */
  private renderRainPlan() {
    const today = todayTaipei();
    const last = new Date(Date.parse(`${today}T00:00:00Z`) + 6 * 86_400_000).toISOString().slice(0, 10);
    const upcoming = this.allPlaces.some(
      (p) => (p.status === 'confirmed' || p.status === 'done') && p.visit_date != null && p.visit_date >= today && p.visit_date <= last
    );
    if (!upcoming) return;
    this.rainPlanModule ??= import('./rainplan').catch(chunkFailed);
    const options: RainPlanOptions = {
      places: this.allPlaces,
      guides: this.guides,
      onPickGuide: (id) => {
        this.focusGuideFromOutside(id);
      },
      // 特報要密碼與身分；還沒登入就不跳視窗，只看降雨機率與雨量
      alerts: (spots) => {
        const pw = getStoredPassphrase();
        return pw && this.identity ? fetchWeatherAlerts(pw, this.identity, spots) : Promise.resolve(null);
      },
    };
    void this.rainPlanModule.then((mod) => {
      if (!mod) {
        this.rainPlanModule = null;
        return;
      }
      mod.renderDayWeather(options);
    });
  }

  /** ✨ 今天推薦：today.ts 挑地點，天氣查士林今天白天（5 秒逾時、快取 1 小時），查完只重畫這一段 */
  private renderToday() {
    const mount = document.getElementById('adv-today-mount');
    if (!mount) return;
    const today = todayTaipei();
    this.loadTodayWeather(today);
    const w = this.todayWeather?.date === today ? this.todayWeather.day : null;
    const wet = w ? isWet(w) : null;
    renderTodayPicks(
      mount,
      {
        picks: todayPicks(this.allPlaces, { today, inSeason: placeSeasons(this.guides), wet }),
        weather: w ? { wet: wet === true, rainChance: w.rainChance } : null,
        month: Number(today.slice(5, 7)),
      },
      {
        onPropose: (p) => void this.goIdea(p),
        onNope: (p) => void this.reactPlace(p, 'nope'),
        onMonthGuides: () => {
          this.resetGuideNavigation(Number(today.slice(5, 7)));
          this.renderAll();
          this.gotoTab('guides');
        },
      }
    );
  }

  /** 今天的天氣（士林站）；查不到或逾時記 null，推薦就不篩室內 */
  private todayWeather: { date: string; at: number; day: DayWeather | null } | null = null;
  private todayWeatherLoading = false;

  private loadTodayWeather(today: string) {
    const cached = this.todayWeather;
    const ttl = cached?.day ? TODAY_WEATHER_TTL_MS : TODAY_WEATHER_MISS_TTL_MS;
    const fresh = cached?.date === today && Date.now() - cached.at < ttl;
    if (fresh || this.todayWeatherLoading) return;
    this.todayWeatherLoading = true;
    // 推薦頁天氣查不到不跳錯誤：分包載不到也只寫 console，不記住失敗，之後按雨天備案會再載一次並照常提示
    const load =
      this.rainPlanModule ??
      import('./rainplan').then((mod) => {
        this.rainPlanModule = Promise.resolve(mod);
        return mod;
      });
    const timeout = new Promise<null>((resolve) => window.setTimeout(() => resolve(null), TODAY_WEATHER_TIMEOUT_MS));
    const request = load.then(async (mod) => {
      if (!mod) return null;
      const byDay = await mod.requestWeather([{ date: today, at: SHILIN }], today);
      return byDay.get(today) ?? null;
    });
    // 逾時後才回來的成功結果照樣寫進去並重畫推薦（☔ 橫幅、只推室內）
    void request
      .then((day) => {
        if (!day || this.todayWeather?.date !== today || this.todayWeather.day) return;
        this.todayWeather = { date: today, at: Date.now(), day };
        if (this.activeTab === 'today') this.renderToday();
      })
      .catch(() => undefined); // 失敗由下面 race 的 catch 寫 console，這裡不重複記
    void Promise.race([request, timeout])
      .catch((err: unknown) => {
        console.warn('今天推薦的天氣沒查到，先不篩室內', err);
        return null;
      })
      .then((day) => {
        this.todayWeatherLoading = false;
        this.todayWeather = { date: today, at: Date.now(), day };
        if (this.activeTab === 'today') this.renderToday();
      });
  }

  /** 懶人包分頁頂部的節慶＋天氣卡；天氣查完只重畫這張卡 */
  private renderOccasion() {
    renderOccasionCard({
      occasions: this.occasions,
      guides: this.filterGuides(),
      places: this.allPlaces,
      feastSaved: this.feastSaved,
      onPick: (id) => this.focusGuideFromOutside(id),
      onShowOccasion: (occasion) => {
        const today = todayTaipei();
        const month = guideMonthForOccasion(occasion, today);
        this.resetGuideNavigation(month);
        this.renderAll();
        this.gotoTab('guides');
        requestAnimationFrame(() => focusGuideSection(`occasion:${occasion.key}:${occasion.start_date}`));
      },
      onFilterCelebration: () => {
        this.currentGuideFilter = { ...GUIDE_FILTER_ALL, celebration: 'yes' };
        clearGuideMapFilter();
        this.renderAll();
        document.getElementById('adv-guide-seasons')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      },
      rerender: () => this.renderOccasion(),
    });
  }

  /**
   * 懶人包分頁頂部的「🕵️ 寶寶偏好偵探」卡：分包用到才載入，線索 5 分鐘內不重讀。
   * 讀不到（view 還沒建、網路失敗）就不畫，不跳錯誤訊息
   */
  private renderTaste() {
    const mount = document.getElementById('adv-taste-mount');
    if (!mount) return;
    // 沒打開懶人包分頁就不讀 view、不載分包；切到懶人包時 setActive 會再叫一次
    if (document.getElementById('adv-app-root')?.dataset.activeTab !== 'guides') return;
    const stale = Date.now() - this.tasteLoadedAt > TASTE_TTL_MS;
    if (stale && !this.tasteLoading) {
      this.tasteLoading = true;
      Promise.all([this.ensureTasteBundle(), this.ensureThrifty(), this.ensureSaved()]).finally(() => {
        this.tasteLoading = false;
        // 重畫整頁：懶人包的「適合我們」排序也要用剛讀到的線索
        this.renderAll();
      });
      return;
    }
    const rows = this.tasteBundle ? (this.tasteBundle.byPerson.get(DETECTIVE_PERSON) ?? []) : null;
    if (!rows) {
      mount.hidden = true;
      return;
    }
    import('./taste')
      .then((mod) => mod.renderTasteCard(mount, rows, { name: '寶寶' }))
      .catch((err) => {
        console.warn('載入偏好偵探失敗', err);
        mount.hidden = true;
      });
  }

  /** 讀兩人的個人與情境喜好；懶人包分頁與長假規劃器共用，5 分鐘內不重讀；讀不到回 null，不影響原本的排序和規劃 */
  private async ensureTasteBundle(): Promise<TasteBundle | null> {
    if (this.tasteBundle && Date.now() - this.tasteLoadedAt <= TASTE_TTL_MS) return this.tasteBundle;
    try {
      this.tasteBundle = await fetchTasteBundle();
    } catch (err) {
      console.warn('讀取偏好偵探失敗', err);
      this.tasteBundle = null;
    }
    this.tasteLoadedAt = Date.now();
    return this.tasteBundle;
  }

  /**
   * ❤️ 喜歡／📌 收藏／👍 就去這條：跟 LINE 每日推薦的按鈕寫同一張推薦紀錄，日期用 LINE「去哪玩」預設的這週末；
   * 喜歡、收藏完請 LINE bot 檢查兩人是不是都想去
   */
  private async reactToGuide(guide: Guide, action: 'like' | 'save' | 'pick') {
    const person = await this.ensureIdentity();
    if (!person) return;
    const date = weekendDates(new Date())[0] ?? todayTaipei();
    const result = await this.withPassphrase(async (pw) => {
      const title =
        action === 'pick' ? await pickGuide(pw, person, guide.id, date) : await reactGuide(pw, person, guide.id, date, action);
      return { pw, title: title || guide.title };
    });
    if (!result) return;
    const md = `${Number(date.slice(5, 7))}/${Number(date.slice(8, 10))}`;
    if (action === 'like') showToast(`❤️ 記下了，之後多推「${result.title}」這類的`);
    else if (action === 'save') showToast(`📌 收進收藏了：「${result.title}」`);
    else showToast(`👍 就去「${result.title}」（${md}）！記下了，之後會多推這類的`);
    if (action !== 'pick') {
      void notifyGuideMatch(result.pw, person, guide.id);
      this.applySaved(await fetchSavedGuides());
      this.renderAll();
    }
  }

  /** 收藏標記：切到懶人包時跟偏好一起讀 */
  private async ensureSaved(): Promise<void> {
    this.applySaved(await fetchSavedGuides());
  }

  /** 卡片標誰收藏了，「📌 我的收藏」用跟 LINE 一樣的 savedPicks 排（自己的在前、各最多 5 條） */
  private applySaved({ byGuide, rows }: Awaited<ReturnType<typeof fetchSavedGuides>>): void {
    const label = (p: string) => (p === '小黃' ? '寶寶' : p);
    setGuideSaved(byGuide, savedPicks(rows.slice(0, 40), this.identity ?? '', new Date(), label));
  }

  /**
   * 懶人包分頁的「📝 週末去了嗎？」：補答 LINE 週一問過的出遊回饋、看最近的回饋（feedback.ts，用到才載入）。
   * 哪些要答跟 LINE「回饋」同一支 feedbackPending；5 分鐘內不重讀，回答後立刻重讀
   */
  private feedbackLoadedAt = 0;
  private feedbackLoading = false;
  private renderFeedback(force = false) {
    const mount = document.getElementById('adv-feedback-mount');
    if (!mount) return;
    if (document.getElementById('adv-app-root')?.dataset.activeTab !== 'guides') return;
    if (this.feedbackLoading || (!force && Date.now() - this.feedbackLoadedAt <= TASTE_TTL_MS)) return;
    if (!this.guides.length) return;
    this.feedbackLoading = true;
    const today = todayTaipei();
    const titles = new Map(this.guides.map((g) => [g.id, g.title]));
    const titleOf = (id: number) => titles.get(Number(id)) ?? null;
    Promise.all([import('./feedback'), fetchFeedbackLogs(today)])
      .then(([ui, rows]) => {
        this.feedbackLoadedAt = Date.now();
        const person = this.identity;
        ui.renderFeedbackCard(
          mount,
          {
            pending: person ? feedbackPending(rows, today, person, titleOf) : [],
            history: feedbackHistory(rows, titleOf),
            needIdentity: !person && rows.length > 0,
          },
          (item, rating) => this.answerFeedback(item.log_id, item.title, rating)
        );
      })
      .catch((err) => {
        console.warn('載入出遊回饋失敗', err);
        mount.hidden = true;
      })
      .finally(() => {
        this.feedbackLoading = false;
      });
  }

  private async answerFeedback(logId: number, title: string, rating: FeedbackRating): Promise<boolean> {
    const person = await this.ensureIdentity();
    if (!person) return false;
    try {
      const saved = await this.withPassphrase((pw) => answerFeedback(pw, logId, rating, person));
      if (saved == null) return false;
      showToast(`記下了：${saved || title} ${feedbackEmoji(rating)}`);
      vibrate(10);
      this.renderFeedback(true);
      return true;
    } catch (err) {
      console.warn('寫入回饋失敗', err);
      showToast('沒記到，等一下再按一次');
      return false;
    }
  }

  /** 懶人包分頁頂部「🤖 小幫手」：用到才載入，按鈕送 LINE 同名指令，回同一段文字 */
  private renderHelper() {
    const mount = document.getElementById('adv-helper-mount');
    if (!mount || mount.dataset.ready === '1') return;
    if (document.getElementById('adv-app-root')?.dataset.activeTab !== 'guides') return;
    import('./helper')
      .then((mod) => mod.renderHelperCard(mount, (req) => this.askHelper(req), (req) => this.askLine(req)))
      .catch((err) => console.warn('載入小幫手失敗', err));
  }

  private async askHelper(req: WebTextRequest): Promise<string | null> {
    const person = await this.ensureIdentity();
    if (!person) return null;
    return this.withPassphrase((pw) => fetchWebText(pw, person, req));
  }

  /** 小幫手的去哪玩、排一天、約中間等：LINE bot 跑同一支指令，回同一張卡的文字與按鈕 */
  private async askLine(req: WebAskRequest): Promise<WebReply[] | null> {
    const person = await this.ensureIdentity();
    if (!person) return null;
    return this.withPassphrase((pw) => askWeb(pw, person, req));
  }

  /** 懶人包分頁的排序分數：跟 LINE「去哪玩」同一套（ranking.ts），以今天為出遊日 */
  private syncGuideTaste() {
    const placeById = new Map(this.allPlaces.map((p) => [p.id, p]));
    setGuideTaste(
      rankGuides(this.guides, placeById, { bundle: this.tasteBundle, thrifty: this.thrifty, occasions: this.occasions, date: todayTaipei() })
    );
  }

  /** 省錢月：跟 LINE 推薦一樣，便宜的路線加分、卡片標 💸 */
  private thrifty = false;
  private thriftyLoaded = false;
  private async ensureThrifty(): Promise<void> {
    if (this.thriftyLoaded) return;
    this.thriftyLoaded = true;
    this.thrifty = await fetchThrifty(getStoredPassphrase(), todayTaipei());
  }

  private async loadGuides() {
    try {
      this.guides = await fetchGuides();
    } catch (err) {
      console.error('讀取懶人包失敗', err);
      this.guides = [];
    }
  }

  /** 沒給 g 就是提案新的懶人包 */
  private async editGuide(g?: Guide) {
    const input = await openGuideModal(this.allPlaces, this.guides, g);
    if (!input) return;

    const identity = g ? null : await this.ensureIdentity();
    const savedId = await this.withPassphrase((pw) => saveGuide(pw, g?.id ?? null, input, identity));
    if (savedId == null) return;
    // 節慶另外存；分開呼叫，失敗重試時才不會把懶人包再新增一次
    const before = [...(g?.occasions ?? [])].sort().join(',');
    const occasionsOk =
      [...input.occasions].sort().join(',') === before ||
      (await this.withPassphrase((pw) => setGuideOccasions(pw, savedId, input.occasions).then(() => true))) === true;
    showToast(occasionsOk ? (g ? '已儲存修改' : `📚 提案懶人包：${input.title}`) : '懶人包已存，但節慶沒存成功，請再改一次');
    await this.refresh();
  }

  private async deleteGuide(g: Guide) {
    const confirmed = await openConfirmModal(`要刪除懶人包「${g.title}」嗎？各站一起刪掉，清單裡的地點不受影響。`);
    if (!confirmed) return;

    const saved = await this.withPassphrase((pw) => deleteGuide(pw, g.id).then(() => true));
    if (saved) {
      showToast('已刪除');
      await this.refresh();
    }
  }

  /** 📤 傳給朋友：開分享連結（開不了就只傳文字），文字跟 LINE「📤 傳給朋友」同一份（share-core.ts） */
  private async shareGuide(g: Guide) {
    const pw = getStoredPassphrase();
    let token: string | null = null;
    if (pw) {
      try {
        token = await shareGuideLink(pw, g.id, this.identity || null);
      } catch (err) {
        console.error('開分享連結失敗', err);
      }
    }
    const placeById = new Map(this.allPlaces.map((p) => [p.id, p]));
    const share: ShareGuide = {
      title: g.title,
      summary: g.summary,
      stops: g.stops.map((s) => {
        const p = s.place_id != null ? placeById.get(s.place_id) : undefined;
        return {
          label: s.label,
          time_text: s.time_text,
          transit: s.transit,
          tip: s.tip,
          must_try: s.must_try,
          cost: s.cost,
          place: p ? { name: p.name, category: p.category, lat: p.lat ?? null, lng: p.lng ?? null } : null,
        };
      }),
    };
    const link = shareLink(token);
    openShareModal({
      title: g.title,
      text: shareText(share, link),
      link,
      onUnshare: async () => {
        const pass = getStoredPassphrase();
        if (!pass) throw new Error('沒有密碼');
        return unshareGuideLink(pass, g.id);
      },
    });
  }

  /** 搜尋框套用到懶人包：支援空白多關鍵字，比對路線、縣市、捷運站、景點、必吃與提醒 */
  private filterGuides(): Guide[] {
    if (!this.currentSearch.trim()) return this.guides;
    const placeById = new Map(this.allPlaces.map((p) => [p.id, p]));
    return this.guides.filter((g) => matchGuideSearch(g, this.currentSearch, placeById));
  }

  private resetGuideNavigation(month: GuideMonth) {
    this.currentSearch = '';
    if (this.searchTimer !== null) {
      window.clearTimeout(this.searchTimer);
      this.searchTimer = null;
    }
    document.querySelectorAll<HTMLInputElement>('#adv-search-input, #adv-guide-search-input').forEach((input) => {
      input.value = '';
    });
    const clearButton = document.getElementById('adv-guide-search-clear');
    if (clearButton) clearButton.hidden = true;
    this.currentGuideFilter = GUIDE_FILTER_ALL;
    clearGuideMapFilter();
    clearGuideSavedMode();
    this.guideMonth = month;
  }

  /** 🌟 這個月先去：候選是篩選前的全部懶人包，跟 LINE「本月首選」同一支；同一份資料與月份只算一次 */
  private monthPicksCache: { key: string; guides: Guide[]; places: PlaceEntry[]; bundle: TasteBundle | null; picks: ReturnType<typeof webMonthPicks> } | null = null;
  private monthPicksFor(month: GuideMonth, today: string): ReturnType<typeof webMonthPicks> {
    if (month === 'all') return [];
    const key = `${month}:${today}:${this.thrifty}:${this.occasions.length}`;
    const c = this.monthPicksCache;
    if (c && c.key === key && c.guides === this.guides && c.places === this.allPlaces && c.bundle === this.tasteBundle) return c.picks;
    const placeById = new Map(this.allPlaces.map((p) => [p.id, p]));
    const picks = webMonthPicks(this.guides, placeById, { bundle: this.tasteBundle, thrifty: this.thrifty, occasions: this.occasions, month, today });
    this.monthPicksCache = { key, guides: this.guides, places: this.allPlaces, bundle: this.tasteBundle, picks };
    return picks;
  }

  /** 點首選：清掉篩選但留在同一個月，捲到那條並展開 */
  private focusGuideInMonth(id: number) {
    this.resetGuideNavigation(this.guideMonth);
    this.renderAll();
    requestAnimationFrame(() => focusGuide(id));
  }

  private focusGuideFromOutside(id: number) {
    this.resetGuideNavigation('all');
    this.renderAll();
    this.gotoTab('guides');
    requestAnimationFrame(() => focusGuide(id));
  }

  /** 照懶人包排行程：把每一站對應的地點依原本順序定案到同一天 */
  private async applyGuide(guide: Guide) {
    const stopPlaces = guide.stops
      .map((s) => this.allPlaces.find((p) => p.id === s.place_id))
      .filter((p, i, arr): p is PlaceEntry => p != null && arr.indexOf(p) === i);
    const todo = stopPlaces.filter((p) => p.status === 'idea' || p.status === 'proposed');
    const skipped = stopPlaces.length - todo.length;

    if (!todo.length) {
      showToast('這個懶人包的地點都已經在行程裡了');
      return;
    }

    const date = await openScheduleModal(`「${guide.title}」排哪一天？`);
    if (date === null) return;
    if (!date) {
      showToast('要選日期才能照順序排進行程喔');
      return;
    }

    const start = this.nextSortOrderForDay(date);
    const ok = await this.withPassphrase(async (pw) => {
      for (const [i, place] of todo.entries()) {
        await updatePlace({
          passphrase: pw,
          id: place.id,
          status: 'confirmed',
          visit_date: date,
          sort_order: start + i,
        });
      }
      return true;
    });

    if (ok) {
      showToast(`已排進 ${date}：${todo.length} 站${skipped ? `（${skipped} 站原本就在行程中）` : ''}`);
      await this.refresh();
    }
  }

  /** 🧳 長假規劃器（tripplanner.ts，按下才載入）；寫入走下面兩個方法 */
  private async openTripPlanner() {
    const planner = await import('./tripplanner').catch(chunkFailed);
    if (!planner) return;
    const taste = await this.ensureTasteBundle();
    planner.openTripPlanner({
      guides: this.guides,
      places: this.allPlaces,
      occasions: this.occasions,
      taste,
      onSchedule: (days) => this.scheduleTripDays(days),
      onSaveTrip: (input) => this.savePlannedTrip(input),
      onOpenGuide: (id) => this.focusGuideFromOutside(id),
    });
  }

  /** 長假規劃器「📅 排進行程」：每天的懶人包各站依序定案到那天；來不及的、已在行程中、或前幾天已排過的地點跳過 */
  private async scheduleTripDays(days: { guide: Guide; date: string; skipPlaceIds: number[] }[]) {
    const seen = new Set<number>();
    const plan = days.map(({ guide, date, skipPlaceIds }) => {
      const todo = guide.stops
        .filter((s) => s.place_id == null || !skipPlaceIds.includes(s.place_id))
        .map((s) => this.allPlaces.find((p) => p.id === s.place_id))
        .filter((p): p is PlaceEntry => p != null && (p.status === 'idea' || p.status === 'proposed'))
        .filter((p) => (seen.has(p.id) ? false : (seen.add(p.id), true)));
      return { date, todo };
    });
    const count = plan.reduce((n, d) => n + d.todo.length, 0);
    if (!count) {
      showToast('沒有可以排的地點：都在行程裡，或來不及去');
      return;
    }

    const ok = await this.withPassphrase(async (pw) => {
      for (const { date, todo } of plan) {
        const start = this.nextSortOrderForDay(date);
        for (const [i, place] of todo.entries()) {
          await updatePlace({ passphrase: pw, id: place.id, status: 'confirmed', visit_date: date, sort_order: start + i });
        }
      }
      return true;
    });
    if (ok) {
      showToast(`已排進 ${plan.filter((d) => d.todo.length).length} 天、共 ${count} 站`);
      await this.refresh();
    }
  }

  /** 長假規劃器「✈️ 存成旅行卡片」：同「＋ 新增旅行」，只存卡片欄位 */
  private async savePlannedTrip(input: TripInput) {
    const identity = await this.ensureIdentity();
    const saved = await this.withPassphrase((pw) => saveTrip(pw, null, input, identity));
    if (saved) {
      showToast(`✈️ 新增旅行：${input.title}`);
      await this.refresh();
    }
  }

  /** 搜尋框（頂部全站搜尋＋懶人包專屬搜尋雙向同步）：debounce 後做本地篩選 */
  private setupSearch() {
    const topInput = document.getElementById('adv-search-input') as HTMLInputElement | null;
    const guideInput = document.getElementById('adv-guide-search-input') as HTMLInputElement | null;
    const guideClear = document.getElementById('adv-guide-search-clear') as HTMLButtonElement | null;
    const inputs = [topInput, guideInput].filter((el): el is HTMLInputElement => el !== null);
    if (!inputs.length) return;

    const syncClearBtn = (val: string) => {
      if (guideClear) guideClear.hidden = !val.trim();
    };

    const applySearch = (val: string, immediate = false) => {
      for (const el of inputs) {
        if (el.value !== val) el.value = val;
      }
      syncClearBtn(val);
      if (this.searchTimer !== null) window.clearTimeout(this.searchTimer);
      if (immediate) {
        this.currentSearch = val;
        this.searchTimer = null;
        this.renderAll();
      } else {
        this.searchTimer = window.setTimeout(() => {
          this.currentSearch = val;
          this.searchTimer = null;
          this.renderAll();
        }, 150);
      }
    };

    for (const el of inputs) {
      el.addEventListener('input', () => applySearch(el.value));
    }

    guideClear?.addEventListener('click', () => {
      applySearch('', true);
      guideInput?.focus();
    });

    syncClearBtn(this.currentSearch);
  }

  /** 手機捲動夠遠時顯示「回到頂部」按鈕 */
  private setupBackToTop() {
    const btn = document.getElementById('adv-back-top');
    if (!btn) return;

    const onScroll = () => {
      btn.classList.toggle('adv-back-top--visible', window.scrollY > 400);
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    btn.addEventListener('click', () => window.scrollTo({ top: 0, behavior: 'smooth' }));
  }

  /**
   * 手機的「🎚️ 篩選」（搜尋框旁）與願望清單快速篩選列最後的「⚙️ 篩選」：分類／地區／雨天收在底部面板，按了才打開。
   * 只切 #adv-app-root 的 class；桌面上面板是 display: contents，篩選照常攤開（map.css）
   */
  private filterSheetReturn: HTMLElement | null = null;

  private setupFilterToggle() {
    const btn = document.getElementById('adv-filter-toggle');
    const sheet = document.getElementById('adv-filter-sheet');
    if (btn) btn.addEventListener('click', () => this.toggleFilterSheet(btn));
    document.getElementById('adv-filter-sheet-done')?.addEventListener('click', () => this.closeFilterSheet());
    // 點面板外面的暗處也關
    sheet?.addEventListener('click', (e) => {
      if (e.target === sheet) this.closeFilterSheet();
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && document.getElementById('adv-app-root')?.classList.contains('adv-filters-open')) this.closeFilterSheet();
    });
  }

  private toggleFilterSheet(trigger: HTMLElement) {
    const root = document.getElementById('adv-app-root');
    if (root?.classList.contains('adv-filters-open')) this.closeFilterSheet();
    else this.openFilterSheet(trigger);
  }

  private openFilterSheet(trigger: HTMLElement) {
    const root = document.getElementById('adv-app-root');
    const panel = document.getElementById('adv-filter-sheet-panel');
    if (!root) return;
    root.classList.add('adv-filters-open');
    document.getElementById('adv-filter-toggle')?.setAttribute('aria-expanded', 'true');
    if (panel && isMobileView()) {
      panel.setAttribute('role', 'dialog');
      panel.setAttribute('aria-modal', 'true');
      this.filterSheetReturn = trigger;
      document.getElementById('adv-filter-sheet-done')?.focus();
    }
  }

  /** 選了一個篩選、按完成、點外面或按 Esc 都關；焦點回到打開它的按鈕 */
  private closeFilterSheet() {
    const root = document.getElementById('adv-app-root');
    if (!root?.classList.contains('adv-filters-open')) return;
    root.classList.remove('adv-filters-open');
    document.getElementById('adv-filter-toggle')?.setAttribute('aria-expanded', 'false');
    const panel = document.getElementById('adv-filter-sheet-panel');
    panel?.removeAttribute('role');
    panel?.removeAttribute('aria-modal');
    const back = this.filterSheetReturn;
    this.filterSheetReturn = null;
    // 快速篩選列會重畫，原本那顆「⚙️ 篩選」可能已換掉，改找新的那顆
    const target = back?.isConnected ? back : back?.hasAttribute('data-quick-advanced') ? document.querySelector<HTMLElement>('[data-quick-advanced]') : null;
    target?.focus();
  }

  /** 套用中的分類／地區／雨天篩選數 */
  private advancedFilterCount(): number {
    return (
      (this.currentCat !== 'all' ? 1 : 0) +
      (this.currentAttr.region !== 'all' ? 1 : 0) +
      (this.currentAttr.rainOnly ? 1 : 0)
    );
  }

  /** 收起來時也看得出清單被濾過：按鈕上顯示套用中的篩選數 */
  private updateFilterToggleCount() {
    const badge = document.getElementById('adv-filter-toggle-n');
    if (!badge) return;
    const n = this.advancedFilterCount();
    badge.textContent = String(n);
    badge.hidden = n === 0;
  }

  /**
   * 手機底部分頁列（約 110px＋iPhone 底部安全區）往下捲時收起、往上捲就出現，清單多一截可看。
   * 只加 class，收起的樣子與只在手機生效寫在 map.css（.adv-bar-hidden）
   */
  private setupTabbarAutoHide() {
    const root = document.documentElement;
    let lastY = window.scrollY;
    let ticking = false;
    const update = () => {
      ticking = false;
      const y = window.scrollY;
      const dy = y - lastY;
      // 小幅晃動不算，累積到 8px 才判斷方向
      if (Math.abs(dy) < 8) return;
      lastY = y;
      // 捲到底（含 iOS 回彈）時顯示，最底下的卡片才不會被蓋住卻叫不出分頁列
      const nearBottom = window.innerHeight + y >= root.scrollHeight - 80;
      root.classList.toggle('adv-bar-hidden', dy > 0 && y > 120 && !nearBottom);
    };
    window.addEventListener(
      'scroll',
      () => {
        if (ticking) return;
        ticking = true;
        requestAnimationFrame(update);
      },
      { passive: true }
    );
  }

  /** 頁面頂端下拉刷新，模擬原生 App 手感 */
  private setupPullToRefresh() {
    const indicator = document.getElementById('adv-pull-refresh');
    if (!indicator) return;

    const threshold = 70;
    let startY = 0;
    let pulling = false;
    let refreshing = false;

    const onTouchStart = (e: TouchEvent) => {
      if (window.scrollY > 0 || refreshing) return;
      startY = e.touches[0].clientY;
      pulling = true;
    };

    const onTouchMove = (e: TouchEvent) => {
      if (!pulling) return;
      const dy = e.touches[0].clientY - startY;
      if (dy <= 0) return;
      const dist = Math.min(dy, threshold * 1.6);
      indicator.style.top = `${dist - 40}px`;
      indicator.style.opacity = `${Math.min(dist / threshold, 1)}`;
      indicator.classList.toggle('adv-pull-refresh--ready', dist >= threshold);
    };

    const onTouchEnd = async (e: TouchEvent) => {
      if (!pulling) return;
      pulling = false;
      const endY = e.changedTouches[0]?.clientY ?? startY;
      const dy = endY - startY;
      indicator.classList.remove('adv-pull-refresh--ready');

      if (dy >= threshold && !refreshing) {
        refreshing = true;
        indicator.style.top = '16px';
        indicator.style.opacity = '1';
        indicator.classList.add('adv-pull-refresh--spinning');
        vibrate(10);
        await this.refresh();
        indicator.classList.remove('adv-pull-refresh--spinning');
        indicator.style.top = '';
        indicator.style.opacity = '';
        refreshing = false;
      } else {
        indicator.style.top = '';
        indicator.style.opacity = '';
      }
    };

    document.addEventListener('touchstart', onTouchStart, { passive: true });
    document.addEventListener('touchmove', onTouchMove, { passive: true });
    document.addEventListener('touchend', onTouchEnd);
  }

  /** 分享單一地點：支援時用系統分享面板，否則複製連結到剪貼簿 */
  private async sharePlace(place: PlaceEntry) {
    const url = `https://www.google.com/maps?q=${navQuery(place)}`;
    const text = `${place.name}${place.address ? ' - ' + place.address : ''}`;

    if (navigator.share) {
      try {
        await navigator.share({ title: place.name, text, url });
      } catch {
        // 使用者取消分享面板，不需處理
      }
      return;
    }

    try {
      await navigator.clipboard.writeText(`${text}\n${url}`);
      vibrate(8);
      showToast('已複製地點連結');
    } catch {
      showToast('複製失敗');
    }
  }

  private setupFab() {
    const fab = document.getElementById('adv-fab');
    fab?.addEventListener('click', () => this.createProposal());
    document.getElementById('adv-guide-new')?.addEventListener('click', () => this.editGuide());
    document.getElementById('adv-trip-new')?.addEventListener('click', () => this.editTrip());
    document.getElementById('adv-trip-planner')?.addEventListener('click', () => this.openTripPlanner());
    document.getElementById('adv-ledger-new')?.addEventListener('click', () => this.addExpense());
    document.getElementById('adv-tabbar-ledger-new')?.addEventListener('click', () => this.addExpense());
    document.getElementById('adv-ledger-cats')?.addEventListener('click', () => this.manageLedgerCategories());
  }

  private async withPassphrase<T>(action: (pw: string) => Promise<T>): Promise<T | null> {
    let pw = getStoredPassphrase();
    let errorMsg: string | undefined;

    for (let attempt = 0; attempt < 3; attempt++) {
      if (!pw) {
        pw = await openPassphraseModal(errorMsg);
        if (!pw) return null;
      }

      try {
        const result = await action(pw);
        storePassphrase(pw);
        return result;
      } catch (err: any) {
        const message = err?.message || '';
        if (message.includes('密碼錯誤')) {
          clearStoredPassphrase();
          pw = null;
          errorMsg = '密碼錯誤，請再試一次';
          continue;
        }
        console.error(err);
        showToast('操作失敗，請稍後再試');
        return null;
      }
    }
    return null;
  }

  private async createProposal() {
    const result = await openProposeModal({});
    if (!result) return;

    // 在問密碼前查好，密碼輸錯重試時不必重查
    const hit = await geocodePlace(result.name, result.address);
    const area = hit ? await lookupArea(hit.lat, hit.lng, result.address) : null;

    const saved = await this.withPassphrase(async (pw) => {
      const created = await proposePlace({
        passphrase: pw,
        name: result.name,
        category: result.category,
        note: result.note,
        proposed_by: result.proposedBy,
        address: result.address,
        lat: hit?.lat,
        lng: hit?.lng,
        status: 'proposed',
      });
      return area ? setPlaceArea(pw, created.id, area) : created;
    });

    if (saved) {
      showToast(hit ? `提案送出啦！已定位到：${hit.matched}` : '提案送出啦！（找不到座標，地圖上暫時不會顯示）');
      await this.refresh();
    }
  }

  /** 快速篩選：☔ 直接切 currentAttr.rainOnly（跟屬性列同一個狀態）；📍 第一次開才向瀏覽器要定位，拿不到就維持關著 */
  private async toggleQuick(key: QuickKey) {
    if (key === 'rain') {
      this.currentAttr = { ...this.currentAttr, rainOnly: !this.currentAttr.rainOnly };
    } else if (key === 'near') {
      if (this.ideaQuick.near) {
        this.ideaQuick = { ...this.ideaQuick, near: null };
      } else {
        if (this.quickLocating) return;
        this.quickLocating = true;
        this.renderAll();
        const pos = await readCurrentPosition();
        this.quickLocating = false;
        if (pos) this.ideaQuick = { ...this.ideaQuick, near: pos };
        else showToast('沒拿到位置，先用其他篩選');
      }
    } else {
      this.ideaQuick = { ...this.ideaQuick, [key]: !this.ideaQuick[key] };
    }
    this.renderAll();
  }

  /** 地圖分包第一次用到才載；載不到就提示並切回清單 */
  private renderPlaceMap(mount: HTMLElement, places: PlaceEntry[]) {
    this.placeMapLatest = places;
    if (this.placeMap) {
      this.placeMap.update(places);
      return;
    }
    if (this.placeMapLoading) return;
    this.placeMapLoading = true;
    // 分包下載偶爾會卡住不回（預載同一支失敗時），等太久就當載入失敗，不讓畫面停在空白地圖
    const timeout = new Promise<never>((_, reject) =>
      window.setTimeout(() => reject(new Error('地圖分包載入逾時')), PLACE_MAP_TIMEOUT_MS)
    );
    void Promise.race([import('./placemap'), timeout])
      .then((mod) => mod.openPlaceMap(mount, this.placeMapLatest, (p) => void this.goIdea(p)))
      .then((handle) => {
        this.placeMap = handle;
        // 載入期間篩選又變了，用最新的再畫一次
        handle.update(this.placeMapLatest);
      })
      .catch((err: unknown) => {
        chunkFailed(err);
        this.ideaView = 'list';
        this.renderAll();
      })
      .finally(() => {
        this.placeMapLoading = false;
      });
  }

  private async goIdea(idea: PlaceEntry) {
    const identity = await this.ensureIdentity();
    if (!identity) return;

    const from = captureCard(idea.id);
    const saved = await this.withPassphrase(async (pw) => {
      // dating_map_toggle_like 是切換：已經按過讚的再呼叫會把讚取消，所以只在還沒讚時補一個
      if (!(idea.liked_by ?? []).includes(identity)) await toggleLike(pw, idea.id, identity);
      return updatePlace({
        passphrase: pw,
        id: idea.id,
        status: 'proposed',
        proposed_by: idea.proposed_by || identity,
      });
    });

    if (saved) {
      showToast(`${identity} 想去，已加入提案中！`);
      await this.refresh();
      flyCard(from, idea.id, 'proposed');
    }
  }

  private async changeStatus(place: PlaceEntry, status: 'idea' | 'confirmed') {
    const from = captureCard(place.id);
    const saved = await this.withPassphrase((pw) =>
      updatePlace({ passphrase: pw, id: place.id, status })
    );
    if (saved) {
      showToast(status === 'confirmed' ? '定案了！期待這次約會 🎉' : '已回到願望清單');
      await this.refresh();
      flyCard(from, place.id, status === 'confirmed' ? 'itinerary' : 'idea');
    }
  }

  /** 討論到一半放棄重來：地點不刪，只退回願望清單並清掉日期 */
  private async bulkReset(places: PlaceEntry[], scope: string) {
    if (!places.length) return;
    const confirmed = await openConfirmModal(
      `把${scope}的 ${places.length} 個地點全部退回願望清單？日期與排序會清掉，地點本身不會刪除。`
    );
    if (!confirmed) return;

    const count = await this.withPassphrase((pw) => resetToIdea(pw, places.map((p) => p.id)));
    if (count !== null) {
      showToast(`已退回 ${count} 個地點到願望清單`);
      await this.refresh();
    }
  }

  private nextSortOrderForDay(date: string): number {
    const sameDay = this.allPlaces.filter(
      (p) => (p.status === 'confirmed' || p.status === 'done') && p.visit_date === date
    );
    return sameDay.length
      ? Math.max(...sameDay.map((p) => p.sort_order ?? 0)) + 1
      : 0;
  }

  private async confirmPlace(place: PlaceEntry) {
    const date = await openScheduleModal('這次約會排哪一天？');
    if (date === null) return;

    const from = captureCard(place.id);
    const saved = await this.withPassphrase((pw) =>
      updatePlace({
        passphrase: pw,
        id: place.id,
        status: 'confirmed',
        visit_date: date || undefined,
        sort_order: date ? this.nextSortOrderForDay(date) : undefined,
      })
    );
    if (saved) {
      showToast('定案了！期待這次約會 🎉');
      await this.refresh();
      flyCard(from, place.id, 'itinerary');
    }
  }

  private async reschedulePlace(place: PlaceEntry) {
    const date = await openScheduleModal('改到哪一天？', place.visit_date);
    if (!date) return;

    const saved = await this.withPassphrase((pw) =>
      updatePlace({
        passphrase: pw,
        id: place.id,
        visit_date: date,
        sort_order: this.nextSortOrderForDay(date),
      })
    );
    if (saved) {
      showToast('已更新日期');
      await this.refresh();
    }
  }

  private async reorderDay(dayKey: string, orderedIds: number[]) {
    const changed = orderedIds
      .map((id, index) => ({ id, sort_order: index }))
      .filter(({ id, sort_order }) => {
        const place = this.allPlaces.find((p) => p.id === id);
        return place && place.sort_order !== sort_order;
      });

    if (!changed.length) return;

    // 樂觀更新本地順序，避免拖曳後畫面跳動
    changed.forEach(({ id, sort_order }) => {
      const place = this.allPlaces.find((p) => p.id === id);
      if (place) place.sort_order = sort_order;
    });
    // 重畫：站序編號跟著更新，⬆️⬇️ 按鈕移動的卡片也才會換位置
    this.renderAll();

    const ok = await this.withPassphrase(async (pw) => {
      for (const { id, sort_order } of changed) {
        await updatePlace({ passphrase: pw, id, sort_order });
      }
      return true;
    });

    if (!ok) await this.refresh();
  }

  private async markDone(place: PlaceEntry, date?: string) {
    const form = await openMarkDoneModal(date ? `🏁 ${place.name} 去過了` : undefined, date);
    if (!form) return;

    const combinedNote = place.note
      ? `${place.note}\n\n🏁 ${form.visitDate}：${form.note}`
      : form.note;

    const from = captureCard(place.id);
    const saved = await this.withPassphrase((pw) =>
      updatePlace({
        passphrase: pw,
        id: place.id,
        status: 'done',
        visit_date: form.visitDate,
        note: combinedNote || undefined,
      })
    );
    if (saved) {
      vibrate([10, 40, 10, 40, 20]);
      // 在 refresh 前判斷：這個地點連結的成就裡，哪些是這次才解鎖的
      const placeById = new Map(this.allPlaces.map((p) => [p.id, p]));
      const unlocked = this.achievements.filter(
        (a) => a.place_ids.includes(place.id) && achievementUnlock(a, placeById) === null
      );
      showToast(unlocked.length ? `恭喜破關！🏆 成就解鎖：${unlocked.map((a) => a.title).join('、')}` : '恭喜破關！🏆');
      await this.refresh();
      flyCard(from, place.id, 'itinerary', true);
    }
  }

  /** 投表情（🔥 超想去／💸 太貴／👎 不要），跟 LINE 同一支 RPC；refresh=false 時只更新記憶體裡那一筆 */
  private async reactPlace(place: PlaceEntry, reaction: Reaction, refresh = true): Promise<PlaceEntry | null> {
    const identity = await this.ensureIdentity();
    if (!identity) return null;
    const saved = await this.withPassphrase((pw) => setReaction(pw, place.id, identity, reaction));
    if (!saved) return null;
    const mine = (saved.reactions ?? {})[identity];
    const info = REACTION_INFO[reaction];
    const both = reaction === 'fire' && mine === 'fire' && bothWant(saved, IDENTITIES);
    showToast(
      both
        ? `💞 你們都想去「${place.name}」！排個日子吧`
        : mine === reaction
          ? `${info.emoji} ${info.label}：${place.name}${reaction === 'nope' ? '（之後不推）' : ''}`
          : `已取消 ${info.emoji}`,
    );
    this.allPlaces = this.allPlaces.map((p) => (p.id === saved.id ? { ...p, reactions: saved.reactions, liked_by: saved.liked_by } : p));
    if (refresh) await this.refresh();
    return saved;
  }

  /** 「仍在營業」：清掉歇業／展期標記；展期的備註日期沒改，下週檢查仍會標回去 */
  private async dismissStale(place: PlaceEntry) {
    const saved = await this.withPassphrase((pw) => clearStale(pw, place.id));
    if (!saved) return;
    showToast(`已清掉「${place.name}」的標記`);
    await this.refresh();
  }

  private async toggleLike(place: PlaceEntry) {
    const identity = await this.ensureIdentity();
    if (!identity) return;
    const saved = await this.withPassphrase((pw) => toggleLike(pw, place.id, identity));
    if (saved) await this.refresh();
  }

  private async editPlace(place: PlaceEntry) {
    const result = await openProposeModal({
      name: place.name,
      category: place.category,
      address: place.address || place.mrt_station,
      note: place.note,
      proposedBy: place.proposed_by,
      region: place.region,
      isIndoor: place.is_indoor,
    }, 'edit');
    if (!result) return;

    const attrsChanged =
      (result.region !== undefined && result.region !== place.region) ||
      (result.isIndoor !== undefined && result.isIndoor !== place.is_indoor);

    // 原本沒座標，或地址改了，才重新定位；座標變動時 trigger 會一併重算地區
    const addressChanged = !!result.address && result.address !== (place.address || place.mrt_station);
    const hit = place.lat == null || addressChanged ? await geocodePlace(result.name, result.address) : null;
    // 座標一變 trigger 就清空 area，要在 updatePlace 之後寫回
    const area = hit ? await lookupArea(hit.lat, hit.lng, result.address) : null;

    const saved = await this.withPassphrase(async (pw) => {
      let updated = await updatePlace({
        passphrase: pw,
        id: place.id,
        name: result.name,
        category: result.category,
        address: result.address,
        note: result.note,
        lat: hit?.lat,
        lng: hit?.lng,
      });
      if (area) updated = await setPlaceArea(pw, place.id, area);
      if (!attrsChanged) return updated;
      return setPlaceAttrs(pw, place.id, { region: result.region, is_indoor: result.isIndoor });
    });

    if (saved) {
      showToast(hit ? `已更新，並定位到：${hit.matched}` : '已更新');
      await this.refresh();
    }
  }

  private async deletePlace(place: PlaceEntry) {
    const confirmed = await openConfirmModal(`要刪除「${place.name}」嗎？這個動作無法復原。`);
    if (!confirmed) return;

    const saved = await this.withPassphrase((pw) => deletePlace(pw, place.id));
    if (saved !== null) {
      showToast('已刪除');
      await this.refresh();
    }
  }

  private async refresh() {
    try {
      this.allPlaces = await fetchPlaces();
    } catch (err) {
      console.error(err);
    }
    await Promise.all([this.loadEvents(), this.loadGuides(), this.loadOccasions(), this.loadFeastDates(), this.loadStories(), this.loadAchievements(), this.loadTrips(), this.loadLedger(), this.loadLedgerCategories(), this.loadLedgerSettings(), this.loadPersonalSpend(), this.loadBank(), this.loadCountyStamps(), this.loadPhotos()]);
    this.renderAll();
    this.saveOffline();
  }

  /** 📴 用剛讀到的地點與懶人包重存離線版（今天起 7 天），存好後更新 🧭 行程最上面那一行 */
  private saveOffline() {
    // 地點或懶人包沒讀到（連線斷斷續續）就不存，留著上一份完整的
    if (!this.allPlaces.length || !this.guides.length) return;
    void saveOfflineSnapshot(this.allPlaces, this.guides).then((snap) => {
      if (!snap) return;
      renderOfflineCard(snap);
      this.renderTripDay(snap);
    });
  }

  /** 🎒 旅途中首頁；「🏁 到了」走跟卡片「去過了」同一個打卡流程（寫心得、日期是今天） */
  private renderTripDay(snap: ReturnType<typeof loadOfflineSnapshot>) {
    // 存的那份可能比畫面舊（剛打完卡、還沒重存完）：今天哪些打過卡以剛讀到的地點為準
    const today = todayTaipei();
    const byId = new Map(this.allPlaces.map((p) => [p.id, p]));
    const doneToday = (id: number | null, fallback: boolean) => {
      const p = id != null ? byId.get(id) : undefined;
      return p ? p.status === 'done' && p.visit_date === today : fallback;
    };
    const live = snap && {
      ...snap,
      days: snap.days.map((d) =>
        d.date !== today
          ? d
          : {
              ...d,
              places: d.places.map((p) => ({ ...p, done: doneToday(p.id, p.done) })),
              guides: d.guides.map((g) => ({ ...g, stops: g.stops.map((st) => ({ ...st, done: doneToday(st.placeId, st.done) })) })),
            }
      ),
    };
    renderTripDay(live, (placeId) => {
      const place = this.allPlaces.find((p) => p.id === placeId);
      if (place) void this.markDone(place, todayTaipei());
      else showToast('找不到這個地點，重新整理再試試');
    }, (logId, title) => {
      // 跟出遊回饋的「❌ 沒去」同一筆紀錄，兩支手機和 LINE 都會一起不算
      void this.answerFeedback(logId, title, 'skipped').then((ok) => {
        if (ok) this.saveOffline();
      });
    });
  }
}

if (document.getElementById('adv-app-root')) {
  new DatingMapApp();
}
