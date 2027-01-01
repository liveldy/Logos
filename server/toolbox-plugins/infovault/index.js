var So;
const vi = ((So = globalThis.__LOGOS_HOST__) == null ? void 0 : So["react/jsx-runtime"]) || {}, Ye = vi.Fragment, o = vi.jsx, t = vi.jsxs;
var fo;
const g = ((fo = globalThis.__LOGOS_HOST__) == null ? void 0 : fo.react) || {};
g.default;
g.Children;
g.Component;
g.Fragment;
g.Profiler;
g.PureComponent;
g.StrictMode;
g.Suspense;
g.__SECRET_INTERNALS_DO_NOT_USE_OR_YOU_WILL_BE_FIRED;
g.act;
g.cloneElement;
g.createContext;
g.createElement;
g.createFactory;
g.createRef;
g.forwardRef;
g.isValidElement;
g.lazy;
g.memo;
g.startTransition;
g.unstable_act;
const ei = g.useCallback;
g.useContext;
g.useDebugValue;
g.useDeferredValue;
const en = g.useEffect;
g.useId;
g.useImperativeHandle;
g.useInsertionEffect;
g.useLayoutEffect;
const eo = g.useMemo;
g.useReducer;
const F = g.useRef, m = g.useState;
g.useSyncExternalStore;
g.useTransition;
g.version;
const Ai = "Asia/Shanghai";
function yi(C) {
  return /* @__PURE__ */ new Date();
}
function io(C, q, ae) {
  const M = yi();
  return M ? M.toLocaleString("zh-CN", {
    hour12: !1,
    ...q,
    timeZone: Ai
  }) : "";
}
function on(C, q, ae) {
  const M = yi();
  return M ? M.toLocaleDateString("zh-CN", {
    ...q,
    timeZone: Ai
  }) : typeof C == "string" ? C : "";
}
function nn(C) {
  const q = yi() || /* @__PURE__ */ new Date(), ae = new Intl.DateTimeFormat("en-US", {
    timeZone: Ai,
    hour12: !1,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit"
  }), M = {};
  for (const j of ae.formatToParts(q))
    M[j.type] = j.value;
  const Q = Number(M.hour);
  return {
    year: Number(M.year),
    month: Number(M.month),
    day: Number(M.day),
    hour: Q === 24 ? 0 : Q,
    minute: Number(M.minute),
    second: Number(M.second)
  };
}
function cn(C) {
  const q = nn();
  return `${q.year}-${String(q.month).padStart(2, "0")}-${String(q.day).padStart(2, "0")}`;
}
var mo;
const e = ((mo = globalThis.__LOGOS_HOST__) == null ? void 0 : mo["lucide-react"]) || {};
e.AArrowDown;
e.AArrowDownIcon;
e.AArrowUp;
e.AArrowUpIcon;
e.ALargeSmall;
e.ALargeSmallIcon;
e.Accessibility;
e.AccessibilityIcon;
e.Activity;
e.ActivityIcon;
e.ActivitySquare;
e.ActivitySquareIcon;
e.AirVent;
e.AirVentIcon;
e.Airplay;
e.AirplayIcon;
e.AlarmCheck;
e.AlarmCheckIcon;
e.AlarmClock;
e.AlarmClockCheck;
e.AlarmClockCheckIcon;
e.AlarmClockIcon;
e.AlarmClockMinus;
e.AlarmClockMinusIcon;
e.AlarmClockOff;
e.AlarmClockOffIcon;
e.AlarmClockPlus;
e.AlarmClockPlusIcon;
e.AlarmMinus;
e.AlarmMinusIcon;
e.AlarmPlus;
e.AlarmPlusIcon;
e.AlarmSmoke;
e.AlarmSmokeIcon;
e.Album;
e.AlbumIcon;
e.AlertCircle;
e.AlertCircleIcon;
e.AlertOctagon;
e.AlertOctagonIcon;
e.AlertTriangle;
e.AlertTriangleIcon;
e.AlignCenter;
e.AlignCenterHorizontal;
e.AlignCenterHorizontalIcon;
e.AlignCenterIcon;
e.AlignCenterVertical;
e.AlignCenterVerticalIcon;
e.AlignEndHorizontal;
e.AlignEndHorizontalIcon;
e.AlignEndVertical;
e.AlignEndVerticalIcon;
e.AlignHorizontalDistributeCenter;
e.AlignHorizontalDistributeCenterIcon;
e.AlignHorizontalDistributeEnd;
e.AlignHorizontalDistributeEndIcon;
e.AlignHorizontalDistributeStart;
e.AlignHorizontalDistributeStartIcon;
e.AlignHorizontalJustifyCenter;
e.AlignHorizontalJustifyCenterIcon;
e.AlignHorizontalJustifyEnd;
e.AlignHorizontalJustifyEndIcon;
e.AlignHorizontalJustifyStart;
e.AlignHorizontalJustifyStartIcon;
e.AlignHorizontalSpaceAround;
e.AlignHorizontalSpaceAroundIcon;
e.AlignHorizontalSpaceBetween;
e.AlignHorizontalSpaceBetweenIcon;
e.AlignJustify;
e.AlignJustifyIcon;
e.AlignLeft;
e.AlignLeftIcon;
e.AlignRight;
e.AlignRightIcon;
e.AlignStartHorizontal;
e.AlignStartHorizontalIcon;
e.AlignStartVertical;
e.AlignStartVerticalIcon;
e.AlignVerticalDistributeCenter;
e.AlignVerticalDistributeCenterIcon;
e.AlignVerticalDistributeEnd;
e.AlignVerticalDistributeEndIcon;
e.AlignVerticalDistributeStart;
e.AlignVerticalDistributeStartIcon;
e.AlignVerticalJustifyCenter;
e.AlignVerticalJustifyCenterIcon;
e.AlignVerticalJustifyEnd;
e.AlignVerticalJustifyEndIcon;
e.AlignVerticalJustifyStart;
e.AlignVerticalJustifyStartIcon;
e.AlignVerticalSpaceAround;
e.AlignVerticalSpaceAroundIcon;
e.AlignVerticalSpaceBetween;
e.AlignVerticalSpaceBetweenIcon;
e.Ambulance;
e.AmbulanceIcon;
e.Ampersand;
e.AmpersandIcon;
e.Ampersands;
e.AmpersandsIcon;
e.Amphora;
e.AmphoraIcon;
e.Anchor;
e.AnchorIcon;
e.Angry;
e.AngryIcon;
e.Annoyed;
e.AnnoyedIcon;
e.Antenna;
e.AntennaIcon;
e.Anvil;
e.AnvilIcon;
e.Aperture;
e.ApertureIcon;
e.AppWindow;
e.AppWindowIcon;
e.AppWindowMac;
e.AppWindowMacIcon;
e.Apple;
e.AppleIcon;
e.Archive;
e.ArchiveIcon;
e.ArchiveRestore;
e.ArchiveRestoreIcon;
e.ArchiveX;
e.ArchiveXIcon;
e.AreaChart;
e.AreaChartIcon;
e.Armchair;
e.ArmchairIcon;
e.ArrowBigDown;
e.ArrowBigDownDash;
e.ArrowBigDownDashIcon;
e.ArrowBigDownIcon;
e.ArrowBigLeft;
e.ArrowBigLeftDash;
e.ArrowBigLeftDashIcon;
e.ArrowBigLeftIcon;
e.ArrowBigRight;
e.ArrowBigRightDash;
e.ArrowBigRightDashIcon;
e.ArrowBigRightIcon;
e.ArrowBigUp;
e.ArrowBigUpDash;
e.ArrowBigUpDashIcon;
e.ArrowBigUpIcon;
const an = e.ArrowDown;
e.ArrowDown01;
e.ArrowDown01Icon;
e.ArrowDown10;
e.ArrowDown10Icon;
e.ArrowDownAZ;
e.ArrowDownAZIcon;
e.ArrowDownAz;
e.ArrowDownAzIcon;
e.ArrowDownCircle;
e.ArrowDownCircleIcon;
e.ArrowDownFromLine;
e.ArrowDownFromLineIcon;
e.ArrowDownIcon;
e.ArrowDownLeft;
e.ArrowDownLeftFromCircle;
e.ArrowDownLeftFromCircleIcon;
e.ArrowDownLeftFromSquare;
e.ArrowDownLeftFromSquareIcon;
e.ArrowDownLeftIcon;
e.ArrowDownLeftSquare;
e.ArrowDownLeftSquareIcon;
e.ArrowDownNarrowWide;
e.ArrowDownNarrowWideIcon;
e.ArrowDownRight;
e.ArrowDownRightFromCircle;
e.ArrowDownRightFromCircleIcon;
e.ArrowDownRightFromSquare;
e.ArrowDownRightFromSquareIcon;
e.ArrowDownRightIcon;
e.ArrowDownRightSquare;
e.ArrowDownRightSquareIcon;
e.ArrowDownSquare;
e.ArrowDownSquareIcon;
e.ArrowDownToDot;
e.ArrowDownToDotIcon;
e.ArrowDownToLine;
e.ArrowDownToLineIcon;
e.ArrowDownUp;
e.ArrowDownUpIcon;
e.ArrowDownWideNarrow;
e.ArrowDownWideNarrowIcon;
e.ArrowDownZA;
e.ArrowDownZAIcon;
e.ArrowDownZa;
e.ArrowDownZaIcon;
e.ArrowLeft;
e.ArrowLeftCircle;
e.ArrowLeftCircleIcon;
e.ArrowLeftFromLine;
e.ArrowLeftFromLineIcon;
e.ArrowLeftIcon;
e.ArrowLeftRight;
e.ArrowLeftRightIcon;
e.ArrowLeftSquare;
e.ArrowLeftSquareIcon;
e.ArrowLeftToLine;
e.ArrowLeftToLineIcon;
e.ArrowRight;
e.ArrowRightCircle;
e.ArrowRightCircleIcon;
e.ArrowRightFromLine;
e.ArrowRightFromLineIcon;
e.ArrowRightIcon;
e.ArrowRightLeft;
e.ArrowRightLeftIcon;
e.ArrowRightSquare;
e.ArrowRightSquareIcon;
e.ArrowRightToLine;
e.ArrowRightToLineIcon;
const tn = e.ArrowUp;
e.ArrowUp01;
e.ArrowUp01Icon;
e.ArrowUp10;
e.ArrowUp10Icon;
e.ArrowUpAZ;
e.ArrowUpAZIcon;
e.ArrowUpAz;
e.ArrowUpAzIcon;
e.ArrowUpCircle;
e.ArrowUpCircleIcon;
e.ArrowUpDown;
e.ArrowUpDownIcon;
e.ArrowUpFromDot;
e.ArrowUpFromDotIcon;
e.ArrowUpFromLine;
e.ArrowUpFromLineIcon;
e.ArrowUpIcon;
e.ArrowUpLeft;
e.ArrowUpLeftFromCircle;
e.ArrowUpLeftFromCircleIcon;
e.ArrowUpLeftFromSquare;
e.ArrowUpLeftFromSquareIcon;
e.ArrowUpLeftIcon;
e.ArrowUpLeftSquare;
e.ArrowUpLeftSquareIcon;
e.ArrowUpNarrowWide;
e.ArrowUpNarrowWideIcon;
e.ArrowUpRight;
e.ArrowUpRightFromCircle;
e.ArrowUpRightFromCircleIcon;
e.ArrowUpRightFromSquare;
e.ArrowUpRightFromSquareIcon;
e.ArrowUpRightIcon;
e.ArrowUpRightSquare;
e.ArrowUpRightSquareIcon;
e.ArrowUpSquare;
e.ArrowUpSquareIcon;
e.ArrowUpToLine;
e.ArrowUpToLineIcon;
e.ArrowUpWideNarrow;
e.ArrowUpWideNarrowIcon;
e.ArrowUpZA;
e.ArrowUpZAIcon;
e.ArrowUpZa;
e.ArrowUpZaIcon;
e.ArrowsUpFromLine;
e.ArrowsUpFromLineIcon;
e.Asterisk;
e.AsteriskIcon;
e.AsteriskSquare;
e.AsteriskSquareIcon;
e.AtSign;
e.AtSignIcon;
e.Atom;
e.AtomIcon;
e.AudioLines;
e.AudioLinesIcon;
e.AudioWaveform;
e.AudioWaveformIcon;
const rn = e.Award;
e.AwardIcon;
e.Axe;
e.AxeIcon;
e.Axis3D;
e.Axis3DIcon;
e.Axis3d;
e.Axis3dIcon;
e.Baby;
e.BabyIcon;
e.Backpack;
e.BackpackIcon;
e.Badge;
e.BadgeAlert;
e.BadgeAlertIcon;
e.BadgeCent;
e.BadgeCentIcon;
e.BadgeCheck;
e.BadgeCheckIcon;
e.BadgeDollarSign;
e.BadgeDollarSignIcon;
e.BadgeEuro;
e.BadgeEuroIcon;
e.BadgeHelp;
e.BadgeHelpIcon;
e.BadgeIcon;
e.BadgeIndianRupee;
e.BadgeIndianRupeeIcon;
e.BadgeInfo;
e.BadgeInfoIcon;
e.BadgeJapaneseYen;
e.BadgeJapaneseYenIcon;
e.BadgeMinus;
e.BadgeMinusIcon;
e.BadgePercent;
e.BadgePercentIcon;
e.BadgePlus;
e.BadgePlusIcon;
e.BadgePoundSterling;
e.BadgePoundSterlingIcon;
e.BadgeRussianRuble;
e.BadgeRussianRubleIcon;
e.BadgeSwissFranc;
e.BadgeSwissFrancIcon;
e.BadgeX;
e.BadgeXIcon;
e.BaggageClaim;
e.BaggageClaimIcon;
e.Ban;
e.BanIcon;
e.Banana;
e.BananaIcon;
e.Bandage;
e.BandageIcon;
e.Banknote;
e.BanknoteIcon;
e.BarChart;
e.BarChart2;
e.BarChart2Icon;
e.BarChart3;
e.BarChart3Icon;
e.BarChart4;
e.BarChart4Icon;
e.BarChartBig;
e.BarChartBigIcon;
e.BarChartHorizontal;
e.BarChartHorizontalBig;
e.BarChartHorizontalBigIcon;
e.BarChartHorizontalIcon;
e.BarChartIcon;
e.Barcode;
e.BarcodeIcon;
e.Baseline;
e.BaselineIcon;
e.Bath;
e.BathIcon;
e.Battery;
e.BatteryCharging;
e.BatteryChargingIcon;
e.BatteryFull;
e.BatteryFullIcon;
e.BatteryIcon;
e.BatteryLow;
e.BatteryLowIcon;
e.BatteryMedium;
e.BatteryMediumIcon;
e.BatteryWarning;
e.BatteryWarningIcon;
e.Beaker;
e.BeakerIcon;
e.Bean;
e.BeanIcon;
e.BeanOff;
e.BeanOffIcon;
e.Bed;
e.BedDouble;
e.BedDoubleIcon;
e.BedIcon;
e.BedSingle;
e.BedSingleIcon;
e.Beef;
e.BeefIcon;
e.Beer;
e.BeerIcon;
e.BeerOff;
e.BeerOffIcon;
e.Bell;
e.BellDot;
e.BellDotIcon;
e.BellElectric;
e.BellElectricIcon;
e.BellIcon;
e.BellMinus;
e.BellMinusIcon;
e.BellOff;
e.BellOffIcon;
e.BellPlus;
e.BellPlusIcon;
e.BellRing;
e.BellRingIcon;
e.BetweenHorizonalEnd;
e.BetweenHorizonalEndIcon;
e.BetweenHorizonalStart;
e.BetweenHorizonalStartIcon;
e.BetweenHorizontalEnd;
e.BetweenHorizontalEndIcon;
e.BetweenHorizontalStart;
e.BetweenHorizontalStartIcon;
e.BetweenVerticalEnd;
e.BetweenVerticalEndIcon;
e.BetweenVerticalStart;
e.BetweenVerticalStartIcon;
e.BicepsFlexed;
e.BicepsFlexedIcon;
e.Bike;
e.BikeIcon;
e.Binary;
e.BinaryIcon;
e.Binoculars;
e.BinocularsIcon;
e.Biohazard;
e.BiohazardIcon;
e.Bird;
e.BirdIcon;
e.Bitcoin;
e.BitcoinIcon;
e.Blend;
e.BlendIcon;
e.Blinds;
e.BlindsIcon;
e.Blocks;
e.BlocksIcon;
e.Bluetooth;
e.BluetoothConnected;
e.BluetoothConnectedIcon;
e.BluetoothIcon;
e.BluetoothOff;
e.BluetoothOffIcon;
e.BluetoothSearching;
e.BluetoothSearchingIcon;
e.Bold;
e.BoldIcon;
e.Bolt;
e.BoltIcon;
e.Bomb;
e.BombIcon;
e.Bone;
e.BoneIcon;
e.Book;
e.BookA;
e.BookAIcon;
e.BookAudio;
e.BookAudioIcon;
e.BookCheck;
e.BookCheckIcon;
e.BookCopy;
e.BookCopyIcon;
e.BookDashed;
e.BookDashedIcon;
e.BookDown;
e.BookDownIcon;
e.BookHeadphones;
e.BookHeadphonesIcon;
e.BookHeart;
e.BookHeartIcon;
e.BookIcon;
e.BookImage;
e.BookImageIcon;
e.BookKey;
e.BookKeyIcon;
e.BookLock;
e.BookLockIcon;
e.BookMarked;
e.BookMarkedIcon;
e.BookMinus;
e.BookMinusIcon;
e.BookOpen;
e.BookOpenCheck;
e.BookOpenCheckIcon;
e.BookOpenIcon;
e.BookOpenText;
e.BookOpenTextIcon;
e.BookPlus;
e.BookPlusIcon;
e.BookTemplate;
e.BookTemplateIcon;
e.BookText;
e.BookTextIcon;
e.BookType;
e.BookTypeIcon;
e.BookUp;
e.BookUp2;
e.BookUp2Icon;
e.BookUpIcon;
e.BookUser;
e.BookUserIcon;
e.BookX;
e.BookXIcon;
e.Bookmark;
e.BookmarkCheck;
e.BookmarkCheckIcon;
e.BookmarkIcon;
e.BookmarkMinus;
e.BookmarkMinusIcon;
const ln = e.BookmarkPlus;
e.BookmarkPlusIcon;
e.BookmarkX;
e.BookmarkXIcon;
e.BoomBox;
e.BoomBoxIcon;
e.Bot;
e.BotIcon;
e.BotMessageSquare;
e.BotMessageSquareIcon;
e.BotOff;
e.BotOffIcon;
e.Box;
e.BoxIcon;
e.BoxSelect;
e.BoxSelectIcon;
e.Boxes;
e.BoxesIcon;
e.Braces;
e.BracesIcon;
e.Brackets;
e.BracketsIcon;
e.Brain;
e.BrainCircuit;
e.BrainCircuitIcon;
e.BrainCog;
e.BrainCogIcon;
e.BrainIcon;
e.BrickWall;
e.BrickWallIcon;
e.Briefcase;
e.BriefcaseBusiness;
e.BriefcaseBusinessIcon;
e.BriefcaseConveyorBelt;
e.BriefcaseConveyorBeltIcon;
e.BriefcaseIcon;
e.BriefcaseMedical;
e.BriefcaseMedicalIcon;
e.BringToFront;
e.BringToFrontIcon;
e.Brush;
e.BrushIcon;
e.Bug;
e.BugIcon;
e.BugOff;
e.BugOffIcon;
e.BugPlay;
e.BugPlayIcon;
e.Building;
e.Building2;
e.Building2Icon;
e.BuildingIcon;
e.Bus;
e.BusFront;
e.BusFrontIcon;
e.BusIcon;
e.Cable;
e.CableCar;
e.CableCarIcon;
e.CableIcon;
e.Cake;
e.CakeIcon;
e.CakeSlice;
e.CakeSliceIcon;
e.Calculator;
e.CalculatorIcon;
e.Calendar;
e.Calendar1;
e.Calendar1Icon;
e.CalendarArrowDown;
e.CalendarArrowDownIcon;
e.CalendarArrowUp;
e.CalendarArrowUpIcon;
e.CalendarCheck;
e.CalendarCheck2;
e.CalendarCheck2Icon;
e.CalendarCheckIcon;
e.CalendarClock;
e.CalendarClockIcon;
e.CalendarCog;
e.CalendarCogIcon;
e.CalendarDays;
e.CalendarDaysIcon;
e.CalendarFold;
e.CalendarFoldIcon;
e.CalendarHeart;
e.CalendarHeartIcon;
e.CalendarIcon;
e.CalendarMinus;
e.CalendarMinus2;
e.CalendarMinus2Icon;
e.CalendarMinusIcon;
e.CalendarOff;
e.CalendarOffIcon;
e.CalendarPlus;
e.CalendarPlus2;
e.CalendarPlus2Icon;
e.CalendarPlusIcon;
e.CalendarRange;
e.CalendarRangeIcon;
e.CalendarSearch;
e.CalendarSearchIcon;
e.CalendarSync;
e.CalendarSyncIcon;
e.CalendarX;
e.CalendarX2;
e.CalendarX2Icon;
e.CalendarXIcon;
const dn = e.Camera;
e.CameraIcon;
e.CameraOff;
e.CameraOffIcon;
e.CandlestickChart;
e.CandlestickChartIcon;
e.Candy;
e.CandyCane;
e.CandyCaneIcon;
e.CandyIcon;
e.CandyOff;
e.CandyOffIcon;
e.Cannabis;
e.CannabisIcon;
e.Captions;
e.CaptionsIcon;
e.CaptionsOff;
e.CaptionsOffIcon;
e.Car;
e.CarFront;
e.CarFrontIcon;
e.CarIcon;
e.CarTaxiFront;
e.CarTaxiFrontIcon;
e.Caravan;
e.CaravanIcon;
e.Carrot;
e.CarrotIcon;
e.CaseLower;
e.CaseLowerIcon;
e.CaseSensitive;
e.CaseSensitiveIcon;
e.CaseUpper;
e.CaseUpperIcon;
e.CassetteTape;
e.CassetteTapeIcon;
e.Cast;
e.CastIcon;
e.Castle;
e.CastleIcon;
e.Cat;
e.CatIcon;
e.Cctv;
e.CctvIcon;
e.ChartArea;
e.ChartAreaIcon;
e.ChartBar;
e.ChartBarBig;
e.ChartBarBigIcon;
e.ChartBarDecreasing;
e.ChartBarDecreasingIcon;
e.ChartBarIcon;
e.ChartBarIncreasing;
e.ChartBarIncreasingIcon;
e.ChartBarStacked;
e.ChartBarStackedIcon;
e.ChartCandlestick;
e.ChartCandlestickIcon;
e.ChartColumn;
e.ChartColumnBig;
e.ChartColumnBigIcon;
e.ChartColumnDecreasing;
e.ChartColumnDecreasingIcon;
e.ChartColumnIcon;
e.ChartColumnIncreasing;
e.ChartColumnIncreasingIcon;
e.ChartColumnStacked;
e.ChartColumnStackedIcon;
e.ChartGantt;
e.ChartGanttIcon;
e.ChartLine;
e.ChartLineIcon;
e.ChartNetwork;
e.ChartNetworkIcon;
e.ChartNoAxesColumn;
e.ChartNoAxesColumnDecreasing;
e.ChartNoAxesColumnDecreasingIcon;
e.ChartNoAxesColumnIcon;
e.ChartNoAxesColumnIncreasing;
e.ChartNoAxesColumnIncreasingIcon;
e.ChartNoAxesCombined;
e.ChartNoAxesCombinedIcon;
e.ChartNoAxesGantt;
e.ChartNoAxesGanttIcon;
e.ChartPie;
e.ChartPieIcon;
e.ChartScatter;
e.ChartScatterIcon;
e.ChartSpline;
e.ChartSplineIcon;
const oo = e.Check;
e.CheckCheck;
e.CheckCheckIcon;
e.CheckCircle;
e.CheckCircle2;
e.CheckCircle2Icon;
e.CheckCircleIcon;
e.CheckIcon;
e.CheckSquare;
e.CheckSquare2;
e.CheckSquare2Icon;
e.CheckSquareIcon;
e.ChefHat;
e.ChefHatIcon;
e.Cherry;
e.CherryIcon;
e.ChevronDown;
e.ChevronDownCircle;
e.ChevronDownCircleIcon;
e.ChevronDownIcon;
e.ChevronDownSquare;
e.ChevronDownSquareIcon;
e.ChevronFirst;
e.ChevronFirstIcon;
e.ChevronLast;
e.ChevronLastIcon;
e.ChevronLeft;
e.ChevronLeftCircle;
e.ChevronLeftCircleIcon;
e.ChevronLeftIcon;
e.ChevronLeftSquare;
e.ChevronLeftSquareIcon;
e.ChevronRight;
e.ChevronRightCircle;
e.ChevronRightCircleIcon;
e.ChevronRightIcon;
e.ChevronRightSquare;
e.ChevronRightSquareIcon;
e.ChevronUp;
e.ChevronUpCircle;
e.ChevronUpCircleIcon;
e.ChevronUpIcon;
e.ChevronUpSquare;
e.ChevronUpSquareIcon;
e.ChevronsDown;
e.ChevronsDownIcon;
e.ChevronsDownUp;
e.ChevronsDownUpIcon;
e.ChevronsLeft;
e.ChevronsLeftIcon;
e.ChevronsLeftRight;
e.ChevronsLeftRightEllipsis;
e.ChevronsLeftRightEllipsisIcon;
e.ChevronsLeftRightIcon;
e.ChevronsRight;
e.ChevronsRightIcon;
e.ChevronsRightLeft;
e.ChevronsRightLeftIcon;
e.ChevronsUp;
e.ChevronsUpDown;
e.ChevronsUpDownIcon;
e.ChevronsUpIcon;
e.Chrome;
e.ChromeIcon;
e.Church;
e.ChurchIcon;
e.Cigarette;
e.CigaretteIcon;
e.CigaretteOff;
e.CigaretteOffIcon;
e.Circle;
e.CircleAlert;
e.CircleAlertIcon;
e.CircleArrowDown;
e.CircleArrowDownIcon;
e.CircleArrowLeft;
e.CircleArrowLeftIcon;
e.CircleArrowOutDownLeft;
e.CircleArrowOutDownLeftIcon;
e.CircleArrowOutDownRight;
e.CircleArrowOutDownRightIcon;
e.CircleArrowOutUpLeft;
e.CircleArrowOutUpLeftIcon;
e.CircleArrowOutUpRight;
e.CircleArrowOutUpRightIcon;
e.CircleArrowRight;
e.CircleArrowRightIcon;
e.CircleArrowUp;
e.CircleArrowUpIcon;
e.CircleCheck;
e.CircleCheckBig;
e.CircleCheckBigIcon;
e.CircleCheckIcon;
e.CircleChevronDown;
e.CircleChevronDownIcon;
e.CircleChevronLeft;
e.CircleChevronLeftIcon;
e.CircleChevronRight;
e.CircleChevronRightIcon;
e.CircleChevronUp;
e.CircleChevronUpIcon;
e.CircleDashed;
e.CircleDashedIcon;
e.CircleDivide;
e.CircleDivideIcon;
e.CircleDollarSign;
e.CircleDollarSignIcon;
e.CircleDot;
e.CircleDotDashed;
e.CircleDotDashedIcon;
e.CircleDotIcon;
e.CircleEllipsis;
e.CircleEllipsisIcon;
e.CircleEqual;
e.CircleEqualIcon;
e.CircleFadingArrowUp;
e.CircleFadingArrowUpIcon;
e.CircleFadingPlus;
e.CircleFadingPlusIcon;
e.CircleGauge;
e.CircleGaugeIcon;
e.CircleHelp;
e.CircleHelpIcon;
e.CircleIcon;
e.CircleMinus;
e.CircleMinusIcon;
e.CircleOff;
e.CircleOffIcon;
e.CircleParking;
e.CircleParkingIcon;
e.CircleParkingOff;
e.CircleParkingOffIcon;
e.CirclePause;
e.CirclePauseIcon;
e.CirclePercent;
e.CirclePercentIcon;
e.CirclePlay;
e.CirclePlayIcon;
e.CirclePlus;
e.CirclePlusIcon;
e.CirclePower;
e.CirclePowerIcon;
e.CircleSlash;
e.CircleSlash2;
e.CircleSlash2Icon;
e.CircleSlashIcon;
e.CircleSlashed;
e.CircleSlashedIcon;
e.CircleStop;
e.CircleStopIcon;
e.CircleUser;
e.CircleUserIcon;
e.CircleUserRound;
e.CircleUserRoundIcon;
e.CircleX;
e.CircleXIcon;
e.CircuitBoard;
e.CircuitBoardIcon;
e.Citrus;
e.CitrusIcon;
e.Clapperboard;
e.ClapperboardIcon;
e.Clipboard;
e.ClipboardCheck;
e.ClipboardCheckIcon;
e.ClipboardCopy;
e.ClipboardCopyIcon;
e.ClipboardEdit;
e.ClipboardEditIcon;
e.ClipboardIcon;
e.ClipboardList;
e.ClipboardListIcon;
e.ClipboardMinus;
e.ClipboardMinusIcon;
e.ClipboardPaste;
e.ClipboardPasteIcon;
e.ClipboardPen;
e.ClipboardPenIcon;
e.ClipboardPenLine;
e.ClipboardPenLineIcon;
e.ClipboardPlus;
e.ClipboardPlusIcon;
e.ClipboardSignature;
e.ClipboardSignatureIcon;
e.ClipboardType;
e.ClipboardTypeIcon;
e.ClipboardX;
e.ClipboardXIcon;
e.Clock;
e.Clock1;
e.Clock10;
e.Clock10Icon;
e.Clock11;
e.Clock11Icon;
e.Clock12;
e.Clock12Icon;
e.Clock1Icon;
e.Clock2;
e.Clock2Icon;
e.Clock3;
e.Clock3Icon;
e.Clock4;
e.Clock4Icon;
e.Clock5;
e.Clock5Icon;
e.Clock6;
e.Clock6Icon;
e.Clock7;
e.Clock7Icon;
e.Clock8;
e.Clock8Icon;
e.Clock9;
e.Clock9Icon;
e.ClockAlert;
e.ClockAlertIcon;
e.ClockArrowDown;
e.ClockArrowDownIcon;
e.ClockArrowUp;
e.ClockArrowUpIcon;
e.ClockIcon;
e.Cloud;
e.CloudAlert;
e.CloudAlertIcon;
e.CloudCog;
e.CloudCogIcon;
e.CloudDownload;
e.CloudDownloadIcon;
e.CloudDrizzle;
e.CloudDrizzleIcon;
e.CloudFog;
e.CloudFogIcon;
e.CloudHail;
e.CloudHailIcon;
e.CloudIcon;
e.CloudLightning;
e.CloudLightningIcon;
e.CloudMoon;
e.CloudMoonIcon;
e.CloudMoonRain;
e.CloudMoonRainIcon;
e.CloudOff;
e.CloudOffIcon;
e.CloudRain;
e.CloudRainIcon;
e.CloudRainWind;
e.CloudRainWindIcon;
e.CloudSnow;
e.CloudSnowIcon;
e.CloudSun;
e.CloudSunIcon;
e.CloudSunRain;
e.CloudSunRainIcon;
e.CloudUpload;
e.CloudUploadIcon;
e.Cloudy;
e.CloudyIcon;
e.Clover;
e.CloverIcon;
e.Club;
e.ClubIcon;
e.Code;
e.Code2;
e.Code2Icon;
e.CodeIcon;
e.CodeSquare;
e.CodeSquareIcon;
e.CodeXml;
e.CodeXmlIcon;
e.Codepen;
e.CodepenIcon;
e.Codesandbox;
e.CodesandboxIcon;
e.Coffee;
e.CoffeeIcon;
e.Cog;
e.CogIcon;
e.Coins;
e.CoinsIcon;
e.Columns;
e.Columns2;
e.Columns2Icon;
e.Columns3;
e.Columns3Icon;
e.Columns4;
e.Columns4Icon;
e.ColumnsIcon;
e.Combine;
e.CombineIcon;
e.Command;
e.CommandIcon;
e.Compass;
e.CompassIcon;
e.Component;
e.ComponentIcon;
e.Computer;
e.ComputerIcon;
e.ConciergeBell;
e.ConciergeBellIcon;
e.Cone;
e.ConeIcon;
e.Construction;
e.ConstructionIcon;
e.Contact;
e.Contact2;
e.Contact2Icon;
e.ContactIcon;
e.ContactRound;
e.ContactRoundIcon;
e.Container;
e.ContainerIcon;
e.Contrast;
e.ContrastIcon;
e.Cookie;
e.CookieIcon;
e.CookingPot;
e.CookingPotIcon;
const no = e.Copy;
e.CopyCheck;
e.CopyCheckIcon;
e.CopyIcon;
e.CopyMinus;
e.CopyMinusIcon;
e.CopyPlus;
e.CopyPlusIcon;
e.CopySlash;
e.CopySlashIcon;
e.CopyX;
e.CopyXIcon;
e.Copyleft;
e.CopyleftIcon;
e.Copyright;
e.CopyrightIcon;
e.CornerDownLeft;
e.CornerDownLeftIcon;
e.CornerDownRight;
e.CornerDownRightIcon;
e.CornerLeftDown;
e.CornerLeftDownIcon;
e.CornerLeftUp;
e.CornerLeftUpIcon;
e.CornerRightDown;
e.CornerRightDownIcon;
e.CornerRightUp;
e.CornerRightUpIcon;
e.CornerUpLeft;
e.CornerUpLeftIcon;
e.CornerUpRight;
e.CornerUpRightIcon;
e.Cpu;
e.CpuIcon;
e.CreativeCommons;
e.CreativeCommonsIcon;
const un = e.CreditCard;
e.CreditCardIcon;
e.Croissant;
e.CroissantIcon;
e.Crop;
e.CropIcon;
e.Cross;
e.CrossIcon;
e.Crosshair;
e.CrosshairIcon;
e.Crown;
e.CrownIcon;
e.Cuboid;
e.CuboidIcon;
e.CupSoda;
e.CupSodaIcon;
e.CurlyBraces;
e.CurlyBracesIcon;
e.Currency;
e.CurrencyIcon;
e.Cylinder;
e.CylinderIcon;
e.Dam;
e.DamIcon;
e.Database;
e.DatabaseBackup;
e.DatabaseBackupIcon;
e.DatabaseIcon;
e.DatabaseZap;
e.DatabaseZapIcon;
e.Delete;
e.DeleteIcon;
e.Dessert;
e.DessertIcon;
e.Diameter;
e.DiameterIcon;
e.Diamond;
e.DiamondIcon;
e.DiamondMinus;
e.DiamondMinusIcon;
e.DiamondPercent;
e.DiamondPercentIcon;
e.DiamondPlus;
e.DiamondPlusIcon;
e.Dice1;
e.Dice1Icon;
e.Dice2;
e.Dice2Icon;
e.Dice3;
e.Dice3Icon;
e.Dice4;
e.Dice4Icon;
e.Dice5;
e.Dice5Icon;
e.Dice6;
e.Dice6Icon;
e.Dices;
e.DicesIcon;
e.Diff;
e.DiffIcon;
e.Disc;
e.Disc2;
e.Disc2Icon;
e.Disc3;
e.Disc3Icon;
e.DiscAlbum;
e.DiscAlbumIcon;
e.DiscIcon;
e.Divide;
e.DivideCircle;
e.DivideCircleIcon;
e.DivideIcon;
e.DivideSquare;
e.DivideSquareIcon;
e.Dna;
e.DnaIcon;
e.DnaOff;
e.DnaOffIcon;
e.Dock;
e.DockIcon;
e.Dog;
e.DogIcon;
e.DollarSign;
e.DollarSignIcon;
e.Donut;
e.DonutIcon;
e.DoorClosed;
e.DoorClosedIcon;
e.DoorOpen;
e.DoorOpenIcon;
e.Dot;
e.DotIcon;
e.DotSquare;
e.DotSquareIcon;
const wi = e.Download;
e.DownloadCloud;
e.DownloadCloudIcon;
e.DownloadIcon;
e.DraftingCompass;
e.DraftingCompassIcon;
e.Drama;
e.DramaIcon;
e.Dribbble;
e.DribbbleIcon;
e.Drill;
e.DrillIcon;
e.Droplet;
e.DropletIcon;
e.DropletOff;
e.DropletOffIcon;
e.Droplets;
e.DropletsIcon;
e.Drum;
e.DrumIcon;
e.Drumstick;
e.DrumstickIcon;
e.Dumbbell;
e.DumbbellIcon;
e.Ear;
e.EarIcon;
e.EarOff;
e.EarOffIcon;
e.Earth;
e.EarthIcon;
e.EarthLock;
e.EarthLockIcon;
e.Eclipse;
e.EclipseIcon;
e.Edit;
e.Edit2;
e.Edit2Icon;
const co = e.Edit3;
e.Edit3Icon;
e.EditIcon;
e.Egg;
e.EggFried;
e.EggFriedIcon;
e.EggIcon;
e.EggOff;
e.EggOffIcon;
e.Ellipsis;
e.EllipsisIcon;
e.EllipsisVertical;
e.EllipsisVerticalIcon;
e.Equal;
e.EqualApproximately;
e.EqualApproximatelyIcon;
e.EqualIcon;
e.EqualNot;
e.EqualNotIcon;
e.EqualSquare;
e.EqualSquareIcon;
e.Eraser;
e.EraserIcon;
e.EthernetPort;
e.EthernetPortIcon;
e.Euro;
e.EuroIcon;
e.Expand;
e.ExpandIcon;
e.ExternalLink;
e.ExternalLinkIcon;
const Oe = e.Eye;
e.EyeClosed;
e.EyeClosedIcon;
e.EyeIcon;
const ii = e.EyeOff;
e.EyeOffIcon;
e.Facebook;
e.FacebookIcon;
e.Factory;
e.FactoryIcon;
e.Fan;
e.FanIcon;
e.FastForward;
e.FastForwardIcon;
e.Feather;
e.FeatherIcon;
e.Fence;
e.FenceIcon;
e.FerrisWheel;
e.FerrisWheelIcon;
e.Figma;
e.FigmaIcon;
e.File;
e.FileArchive;
e.FileArchiveIcon;
e.FileAudio;
e.FileAudio2;
e.FileAudio2Icon;
e.FileAudioIcon;
e.FileAxis3D;
e.FileAxis3DIcon;
e.FileAxis3d;
e.FileAxis3dIcon;
e.FileBadge;
e.FileBadge2;
e.FileBadge2Icon;
e.FileBadgeIcon;
e.FileBarChart;
e.FileBarChart2;
e.FileBarChart2Icon;
e.FileBarChartIcon;
e.FileBox;
e.FileBoxIcon;
e.FileChartColumn;
e.FileChartColumnIcon;
e.FileChartColumnIncreasing;
e.FileChartColumnIncreasingIcon;
e.FileChartLine;
e.FileChartLineIcon;
e.FileChartPie;
e.FileChartPieIcon;
e.FileCheck;
e.FileCheck2;
e.FileCheck2Icon;
e.FileCheckIcon;
e.FileClock;
e.FileClockIcon;
e.FileCode;
e.FileCode2;
e.FileCode2Icon;
e.FileCodeIcon;
e.FileCog;
e.FileCog2;
e.FileCog2Icon;
e.FileCogIcon;
e.FileDiff;
e.FileDiffIcon;
e.FileDigit;
e.FileDigitIcon;
e.FileDown;
e.FileDownIcon;
e.FileEdit;
e.FileEditIcon;
e.FileHeart;
e.FileHeartIcon;
e.FileIcon;
e.FileImage;
e.FileImageIcon;
e.FileInput;
e.FileInputIcon;
e.FileJson;
e.FileJson2;
e.FileJson2Icon;
e.FileJsonIcon;
e.FileKey;
e.FileKey2;
e.FileKey2Icon;
e.FileKeyIcon;
e.FileLineChart;
e.FileLineChartIcon;
e.FileLock;
e.FileLock2;
e.FileLock2Icon;
e.FileLockIcon;
e.FileMinus;
e.FileMinus2;
e.FileMinus2Icon;
e.FileMinusIcon;
e.FileMusic;
e.FileMusicIcon;
e.FileOutput;
e.FileOutputIcon;
e.FilePen;
e.FilePenIcon;
e.FilePenLine;
e.FilePenLineIcon;
e.FilePieChart;
e.FilePieChartIcon;
e.FilePlus;
e.FilePlus2;
e.FilePlus2Icon;
e.FilePlusIcon;
e.FileQuestion;
e.FileQuestionIcon;
e.FileScan;
e.FileScanIcon;
e.FileSearch;
e.FileSearch2;
e.FileSearch2Icon;
e.FileSearchIcon;
e.FileSignature;
e.FileSignatureIcon;
e.FileSliders;
e.FileSlidersIcon;
e.FileSpreadsheet;
e.FileSpreadsheetIcon;
e.FileStack;
e.FileStackIcon;
e.FileSymlink;
e.FileSymlinkIcon;
e.FileTerminal;
e.FileTerminalIcon;
const sn = e.FileText;
e.FileTextIcon;
e.FileType;
e.FileType2;
e.FileType2Icon;
e.FileTypeIcon;
e.FileUp;
e.FileUpIcon;
e.FileUser;
e.FileUserIcon;
e.FileVideo;
e.FileVideo2;
e.FileVideo2Icon;
e.FileVideoIcon;
e.FileVolume;
e.FileVolume2;
e.FileVolume2Icon;
e.FileVolumeIcon;
e.FileWarning;
e.FileWarningIcon;
e.FileX;
e.FileX2;
e.FileX2Icon;
e.FileXIcon;
e.Files;
e.FilesIcon;
e.Film;
e.FilmIcon;
e.Filter;
e.FilterIcon;
e.FilterX;
e.FilterXIcon;
e.Fingerprint;
e.FingerprintIcon;
e.FireExtinguisher;
e.FireExtinguisherIcon;
e.Fish;
e.FishIcon;
e.FishOff;
e.FishOffIcon;
e.FishSymbol;
e.FishSymbolIcon;
e.Flag;
e.FlagIcon;
e.FlagOff;
e.FlagOffIcon;
e.FlagTriangleLeft;
e.FlagTriangleLeftIcon;
e.FlagTriangleRight;
e.FlagTriangleRightIcon;
e.Flame;
e.FlameIcon;
e.FlameKindling;
e.FlameKindlingIcon;
e.Flashlight;
e.FlashlightIcon;
e.FlashlightOff;
e.FlashlightOffIcon;
e.FlaskConical;
e.FlaskConicalIcon;
e.FlaskConicalOff;
e.FlaskConicalOffIcon;
e.FlaskRound;
e.FlaskRoundIcon;
e.FlipHorizontal;
e.FlipHorizontal2;
e.FlipHorizontal2Icon;
e.FlipHorizontalIcon;
e.FlipVertical;
e.FlipVertical2;
e.FlipVertical2Icon;
e.FlipVerticalIcon;
e.Flower;
e.Flower2;
e.Flower2Icon;
e.FlowerIcon;
e.Focus;
e.FocusIcon;
e.FoldHorizontal;
e.FoldHorizontalIcon;
e.FoldVertical;
e.FoldVerticalIcon;
const Ln = e.Folder;
e.FolderArchive;
e.FolderArchiveIcon;
e.FolderCheck;
e.FolderCheckIcon;
e.FolderClock;
e.FolderClockIcon;
e.FolderClosed;
e.FolderClosedIcon;
e.FolderCode;
e.FolderCodeIcon;
e.FolderCog;
e.FolderCog2;
e.FolderCog2Icon;
e.FolderCogIcon;
e.FolderDot;
e.FolderDotIcon;
e.FolderDown;
e.FolderDownIcon;
e.FolderEdit;
e.FolderEditIcon;
e.FolderGit;
e.FolderGit2;
e.FolderGit2Icon;
e.FolderGitIcon;
e.FolderHeart;
e.FolderHeartIcon;
e.FolderIcon;
e.FolderInput;
e.FolderInputIcon;
e.FolderKanban;
e.FolderKanbanIcon;
e.FolderKey;
e.FolderKeyIcon;
e.FolderLock;
e.FolderLockIcon;
e.FolderMinus;
e.FolderMinusIcon;
e.FolderOpen;
e.FolderOpenDot;
e.FolderOpenDotIcon;
e.FolderOpenIcon;
e.FolderOutput;
e.FolderOutputIcon;
e.FolderPen;
e.FolderPenIcon;
const In = e.FolderPlus;
e.FolderPlusIcon;
e.FolderRoot;
e.FolderRootIcon;
e.FolderSearch;
e.FolderSearch2;
e.FolderSearch2Icon;
e.FolderSearchIcon;
e.FolderSymlink;
e.FolderSymlinkIcon;
e.FolderSync;
e.FolderSyncIcon;
e.FolderTree;
e.FolderTreeIcon;
e.FolderUp;
e.FolderUpIcon;
e.FolderX;
e.FolderXIcon;
e.Folders;
e.FoldersIcon;
e.Footprints;
e.FootprintsIcon;
e.ForkKnife;
e.ForkKnifeCrossed;
e.ForkKnifeCrossedIcon;
e.ForkKnifeIcon;
e.Forklift;
e.ForkliftIcon;
e.FormInput;
e.FormInputIcon;
e.Forward;
e.ForwardIcon;
e.Frame;
e.FrameIcon;
e.Framer;
e.FramerIcon;
e.Frown;
e.FrownIcon;
e.Fuel;
e.FuelIcon;
e.Fullscreen;
e.FullscreenIcon;
e.FunctionSquare;
e.FunctionSquareIcon;
e.GalleryHorizontal;
e.GalleryHorizontalEnd;
e.GalleryHorizontalEndIcon;
e.GalleryHorizontalIcon;
e.GalleryThumbnails;
e.GalleryThumbnailsIcon;
e.GalleryVertical;
e.GalleryVerticalEnd;
e.GalleryVerticalEndIcon;
e.GalleryVerticalIcon;
e.Gamepad;
e.Gamepad2;
e.Gamepad2Icon;
e.GamepadIcon;
e.GanttChart;
e.GanttChartIcon;
e.GanttChartSquare;
e.GanttChartSquareIcon;
e.Gauge;
e.GaugeCircle;
e.GaugeCircleIcon;
e.GaugeIcon;
e.Gavel;
e.GavelIcon;
e.Gem;
e.GemIcon;
e.Ghost;
e.GhostIcon;
e.Gift;
e.GiftIcon;
e.GitBranch;
e.GitBranchIcon;
e.GitBranchPlus;
e.GitBranchPlusIcon;
e.GitCommit;
e.GitCommitHorizontal;
e.GitCommitHorizontalIcon;
e.GitCommitIcon;
e.GitCommitVertical;
e.GitCommitVerticalIcon;
e.GitCompare;
e.GitCompareArrows;
e.GitCompareArrowsIcon;
e.GitCompareIcon;
e.GitFork;
e.GitForkIcon;
e.GitGraph;
e.GitGraphIcon;
e.GitMerge;
e.GitMergeIcon;
e.GitPullRequest;
e.GitPullRequestArrow;
e.GitPullRequestArrowIcon;
e.GitPullRequestClosed;
e.GitPullRequestClosedIcon;
e.GitPullRequestCreate;
e.GitPullRequestCreateArrow;
e.GitPullRequestCreateArrowIcon;
e.GitPullRequestCreateIcon;
e.GitPullRequestDraft;
e.GitPullRequestDraftIcon;
e.GitPullRequestIcon;
e.Github;
e.GithubIcon;
e.Gitlab;
e.GitlabIcon;
e.GlassWater;
e.GlassWaterIcon;
e.Glasses;
e.GlassesIcon;
e.Globe;
e.Globe2;
e.Globe2Icon;
e.GlobeIcon;
e.GlobeLock;
e.GlobeLockIcon;
e.Goal;
e.GoalIcon;
e.Grab;
e.GrabIcon;
e.GraduationCap;
e.GraduationCapIcon;
e.Grape;
e.GrapeIcon;
e.Grid;
e.Grid2X2;
e.Grid2X2Icon;
e.Grid2X2Plus;
e.Grid2X2PlusIcon;
e.Grid2x2;
e.Grid2x2Check;
e.Grid2x2CheckIcon;
e.Grid2x2Icon;
e.Grid2x2Plus;
e.Grid2x2PlusIcon;
e.Grid2x2X;
e.Grid2x2XIcon;
e.Grid3X3;
e.Grid3X3Icon;
e.Grid3x3;
e.Grid3x3Icon;
e.GridIcon;
e.Grip;
e.GripHorizontal;
e.GripHorizontalIcon;
e.GripIcon;
const hn = e.GripVertical;
e.GripVerticalIcon;
e.Group;
e.GroupIcon;
e.Guitar;
e.GuitarIcon;
e.Ham;
e.HamIcon;
e.Hammer;
e.HammerIcon;
e.Hand;
e.HandCoins;
e.HandCoinsIcon;
e.HandHeart;
e.HandHeartIcon;
e.HandHelping;
e.HandHelpingIcon;
e.HandIcon;
e.HandMetal;
e.HandMetalIcon;
e.HandPlatter;
e.HandPlatterIcon;
e.Handshake;
e.HandshakeIcon;
e.HardDrive;
e.HardDriveDownload;
e.HardDriveDownloadIcon;
e.HardDriveIcon;
e.HardDriveUpload;
e.HardDriveUploadIcon;
e.HardHat;
e.HardHatIcon;
e.Hash;
e.HashIcon;
e.Haze;
e.HazeIcon;
e.HdmiPort;
e.HdmiPortIcon;
e.Heading;
e.Heading1;
e.Heading1Icon;
e.Heading2;
e.Heading2Icon;
e.Heading3;
e.Heading3Icon;
e.Heading4;
e.Heading4Icon;
e.Heading5;
e.Heading5Icon;
e.Heading6;
e.Heading6Icon;
e.HeadingIcon;
e.HeadphoneOff;
e.HeadphoneOffIcon;
e.Headphones;
e.HeadphonesIcon;
e.Headset;
e.HeadsetIcon;
e.Heart;
e.HeartCrack;
e.HeartCrackIcon;
e.HeartHandshake;
e.HeartHandshakeIcon;
e.HeartIcon;
e.HeartOff;
e.HeartOffIcon;
e.HeartPulse;
e.HeartPulseIcon;
e.Heater;
e.HeaterIcon;
e.HelpCircle;
e.HelpCircleIcon;
e.HelpingHand;
e.HelpingHandIcon;
e.Hexagon;
e.HexagonIcon;
e.Highlighter;
e.HighlighterIcon;
e.History;
e.HistoryIcon;
e.Home;
e.HomeIcon;
e.Hop;
e.HopIcon;
e.HopOff;
e.HopOffIcon;
e.Hospital;
e.HospitalIcon;
e.Hotel;
e.HotelIcon;
e.Hourglass;
e.HourglassIcon;
e.House;
e.HouseIcon;
e.HousePlug;
e.HousePlugIcon;
e.HousePlus;
e.HousePlusIcon;
e.IceCream;
e.IceCream2;
e.IceCream2Icon;
e.IceCreamBowl;
e.IceCreamBowlIcon;
e.IceCreamCone;
e.IceCreamConeIcon;
e.IceCreamIcon;
e.Icon;
const ao = e.IdCard;
e.IdCardIcon;
e.Image;
e.ImageDown;
e.ImageDownIcon;
e.ImageIcon;
e.ImageMinus;
e.ImageMinusIcon;
e.ImageOff;
e.ImageOffIcon;
e.ImagePlay;
e.ImagePlayIcon;
const Cn = e.ImagePlus;
e.ImagePlusIcon;
e.ImageUp;
e.ImageUpIcon;
e.ImageUpscale;
e.ImageUpscaleIcon;
e.Images;
e.ImagesIcon;
e.Import;
e.ImportIcon;
e.Inbox;
e.InboxIcon;
e.Indent;
e.IndentDecrease;
e.IndentDecreaseIcon;
e.IndentIcon;
e.IndentIncrease;
e.IndentIncreaseIcon;
e.IndianRupee;
e.IndianRupeeIcon;
e.Infinity;
e.InfinityIcon;
e.Info;
e.InfoIcon;
e.Inspect;
e.InspectIcon;
e.InspectionPanel;
e.InspectionPanelIcon;
e.Instagram;
e.InstagramIcon;
e.Italic;
e.ItalicIcon;
e.IterationCcw;
e.IterationCcwIcon;
e.IterationCw;
e.IterationCwIcon;
e.JapaneseYen;
e.JapaneseYenIcon;
e.Joystick;
e.JoystickIcon;
e.Kanban;
e.KanbanIcon;
e.KanbanSquare;
e.KanbanSquareDashed;
e.KanbanSquareDashedIcon;
e.KanbanSquareIcon;
e.Key;
e.KeyIcon;
const to = e.KeyRound;
e.KeyRoundIcon;
e.KeySquare;
e.KeySquareIcon;
e.Keyboard;
e.KeyboardIcon;
e.KeyboardMusic;
e.KeyboardMusicIcon;
e.KeyboardOff;
e.KeyboardOffIcon;
e.Lamp;
e.LampCeiling;
e.LampCeilingIcon;
e.LampDesk;
e.LampDeskIcon;
e.LampFloor;
e.LampFloorIcon;
e.LampIcon;
e.LampWallDown;
e.LampWallDownIcon;
e.LampWallUp;
e.LampWallUpIcon;
e.LandPlot;
e.LandPlotIcon;
e.Landmark;
e.LandmarkIcon;
e.Languages;
e.LanguagesIcon;
e.Laptop;
e.Laptop2;
e.Laptop2Icon;
e.LaptopIcon;
e.LaptopMinimal;
e.LaptopMinimalCheck;
e.LaptopMinimalCheckIcon;
e.LaptopMinimalIcon;
e.Lasso;
e.LassoIcon;
e.LassoSelect;
e.LassoSelectIcon;
e.Laugh;
e.LaughIcon;
e.Layers;
e.Layers2;
e.Layers2Icon;
e.Layers3;
e.Layers3Icon;
e.LayersIcon;
e.Layout;
e.LayoutDashboard;
e.LayoutDashboardIcon;
e.LayoutGrid;
e.LayoutGridIcon;
e.LayoutIcon;
e.LayoutList;
e.LayoutListIcon;
e.LayoutPanelLeft;
e.LayoutPanelLeftIcon;
e.LayoutPanelTop;
e.LayoutPanelTopIcon;
e.LayoutTemplate;
e.LayoutTemplateIcon;
e.Leaf;
e.LeafIcon;
e.LeafyGreen;
e.LeafyGreenIcon;
e.Lectern;
e.LecternIcon;
e.LetterText;
e.LetterTextIcon;
e.Library;
e.LibraryBig;
e.LibraryBigIcon;
e.LibraryIcon;
e.LibrarySquare;
e.LibrarySquareIcon;
e.LifeBuoy;
e.LifeBuoyIcon;
e.Ligature;
e.LigatureIcon;
e.Lightbulb;
e.LightbulbIcon;
e.LightbulbOff;
e.LightbulbOffIcon;
e.LineChart;
e.LineChartIcon;
e.Link;
e.Link2;
e.Link2Icon;
e.Link2Off;
e.Link2OffIcon;
e.LinkIcon;
e.Linkedin;
e.LinkedinIcon;
e.List;
e.ListCheck;
e.ListCheckIcon;
e.ListChecks;
e.ListChecksIcon;
e.ListCollapse;
e.ListCollapseIcon;
e.ListEnd;
e.ListEndIcon;
e.ListFilter;
e.ListFilterIcon;
e.ListFilterPlus;
e.ListFilterPlusIcon;
e.ListIcon;
e.ListMinus;
e.ListMinusIcon;
e.ListMusic;
e.ListMusicIcon;
e.ListOrdered;
e.ListOrderedIcon;
e.ListPlus;
e.ListPlusIcon;
e.ListRestart;
e.ListRestartIcon;
e.ListStart;
e.ListStartIcon;
e.ListTodo;
e.ListTodoIcon;
e.ListTree;
e.ListTreeIcon;
e.ListVideo;
e.ListVideoIcon;
e.ListX;
e.ListXIcon;
e.Loader;
const pn = e.Loader2;
e.Loader2Icon;
e.LoaderCircle;
e.LoaderCircleIcon;
e.LoaderIcon;
e.LoaderPinwheel;
e.LoaderPinwheelIcon;
e.Locate;
e.LocateFixed;
e.LocateFixedIcon;
e.LocateIcon;
e.LocateOff;
e.LocateOffIcon;
const ro = e.Lock;
e.LockIcon;
e.LockKeyhole;
e.LockKeyholeIcon;
e.LockKeyholeOpen;
e.LockKeyholeOpenIcon;
e.LockOpen;
e.LockOpenIcon;
e.LogIn;
e.LogInIcon;
e.LogOut;
e.LogOutIcon;
e.Logs;
e.LogsIcon;
e.Lollipop;
e.LollipopIcon;
e.LucideAArrowDown;
e.LucideAArrowUp;
e.LucideALargeSmall;
e.LucideAccessibility;
e.LucideActivity;
e.LucideActivitySquare;
e.LucideAirVent;
e.LucideAirplay;
e.LucideAlarmCheck;
e.LucideAlarmClock;
e.LucideAlarmClockCheck;
e.LucideAlarmClockMinus;
e.LucideAlarmClockOff;
e.LucideAlarmClockPlus;
e.LucideAlarmMinus;
e.LucideAlarmPlus;
e.LucideAlarmSmoke;
e.LucideAlbum;
e.LucideAlertCircle;
e.LucideAlertOctagon;
e.LucideAlertTriangle;
e.LucideAlignCenter;
e.LucideAlignCenterHorizontal;
e.LucideAlignCenterVertical;
e.LucideAlignEndHorizontal;
e.LucideAlignEndVertical;
e.LucideAlignHorizontalDistributeCenter;
e.LucideAlignHorizontalDistributeEnd;
e.LucideAlignHorizontalDistributeStart;
e.LucideAlignHorizontalJustifyCenter;
e.LucideAlignHorizontalJustifyEnd;
e.LucideAlignHorizontalJustifyStart;
e.LucideAlignHorizontalSpaceAround;
e.LucideAlignHorizontalSpaceBetween;
e.LucideAlignJustify;
e.LucideAlignLeft;
e.LucideAlignRight;
e.LucideAlignStartHorizontal;
e.LucideAlignStartVertical;
e.LucideAlignVerticalDistributeCenter;
e.LucideAlignVerticalDistributeEnd;
e.LucideAlignVerticalDistributeStart;
e.LucideAlignVerticalJustifyCenter;
e.LucideAlignVerticalJustifyEnd;
e.LucideAlignVerticalJustifyStart;
e.LucideAlignVerticalSpaceAround;
e.LucideAlignVerticalSpaceBetween;
e.LucideAmbulance;
e.LucideAmpersand;
e.LucideAmpersands;
e.LucideAmphora;
e.LucideAnchor;
e.LucideAngry;
e.LucideAnnoyed;
e.LucideAntenna;
e.LucideAnvil;
e.LucideAperture;
e.LucideAppWindow;
e.LucideAppWindowMac;
e.LucideApple;
e.LucideArchive;
e.LucideArchiveRestore;
e.LucideArchiveX;
e.LucideAreaChart;
e.LucideArmchair;
e.LucideArrowBigDown;
e.LucideArrowBigDownDash;
e.LucideArrowBigLeft;
e.LucideArrowBigLeftDash;
e.LucideArrowBigRight;
e.LucideArrowBigRightDash;
e.LucideArrowBigUp;
e.LucideArrowBigUpDash;
e.LucideArrowDown;
e.LucideArrowDown01;
e.LucideArrowDown10;
e.LucideArrowDownAZ;
e.LucideArrowDownAz;
e.LucideArrowDownCircle;
e.LucideArrowDownFromLine;
e.LucideArrowDownLeft;
e.LucideArrowDownLeftFromCircle;
e.LucideArrowDownLeftFromSquare;
e.LucideArrowDownLeftSquare;
e.LucideArrowDownNarrowWide;
e.LucideArrowDownRight;
e.LucideArrowDownRightFromCircle;
e.LucideArrowDownRightFromSquare;
e.LucideArrowDownRightSquare;
e.LucideArrowDownSquare;
e.LucideArrowDownToDot;
e.LucideArrowDownToLine;
e.LucideArrowDownUp;
e.LucideArrowDownWideNarrow;
e.LucideArrowDownZA;
e.LucideArrowDownZa;
e.LucideArrowLeft;
e.LucideArrowLeftCircle;
e.LucideArrowLeftFromLine;
e.LucideArrowLeftRight;
e.LucideArrowLeftSquare;
e.LucideArrowLeftToLine;
e.LucideArrowRight;
e.LucideArrowRightCircle;
e.LucideArrowRightFromLine;
e.LucideArrowRightLeft;
e.LucideArrowRightSquare;
e.LucideArrowRightToLine;
e.LucideArrowUp;
e.LucideArrowUp01;
e.LucideArrowUp10;
e.LucideArrowUpAZ;
e.LucideArrowUpAz;
e.LucideArrowUpCircle;
e.LucideArrowUpDown;
e.LucideArrowUpFromDot;
e.LucideArrowUpFromLine;
e.LucideArrowUpLeft;
e.LucideArrowUpLeftFromCircle;
e.LucideArrowUpLeftFromSquare;
e.LucideArrowUpLeftSquare;
e.LucideArrowUpNarrowWide;
e.LucideArrowUpRight;
e.LucideArrowUpRightFromCircle;
e.LucideArrowUpRightFromSquare;
e.LucideArrowUpRightSquare;
e.LucideArrowUpSquare;
e.LucideArrowUpToLine;
e.LucideArrowUpWideNarrow;
e.LucideArrowUpZA;
e.LucideArrowUpZa;
e.LucideArrowsUpFromLine;
e.LucideAsterisk;
e.LucideAsteriskSquare;
e.LucideAtSign;
e.LucideAtom;
e.LucideAudioLines;
e.LucideAudioWaveform;
e.LucideAward;
e.LucideAxe;
e.LucideAxis3D;
e.LucideAxis3d;
e.LucideBaby;
e.LucideBackpack;
e.LucideBadge;
e.LucideBadgeAlert;
e.LucideBadgeCent;
e.LucideBadgeCheck;
e.LucideBadgeDollarSign;
e.LucideBadgeEuro;
e.LucideBadgeHelp;
e.LucideBadgeIndianRupee;
e.LucideBadgeInfo;
e.LucideBadgeJapaneseYen;
e.LucideBadgeMinus;
e.LucideBadgePercent;
e.LucideBadgePlus;
e.LucideBadgePoundSterling;
e.LucideBadgeRussianRuble;
e.LucideBadgeSwissFranc;
e.LucideBadgeX;
e.LucideBaggageClaim;
e.LucideBan;
e.LucideBanana;
e.LucideBandage;
e.LucideBanknote;
e.LucideBarChart;
e.LucideBarChart2;
e.LucideBarChart3;
e.LucideBarChart4;
e.LucideBarChartBig;
e.LucideBarChartHorizontal;
e.LucideBarChartHorizontalBig;
e.LucideBarcode;
e.LucideBaseline;
e.LucideBath;
e.LucideBattery;
e.LucideBatteryCharging;
e.LucideBatteryFull;
e.LucideBatteryLow;
e.LucideBatteryMedium;
e.LucideBatteryWarning;
e.LucideBeaker;
e.LucideBean;
e.LucideBeanOff;
e.LucideBed;
e.LucideBedDouble;
e.LucideBedSingle;
e.LucideBeef;
e.LucideBeer;
e.LucideBeerOff;
e.LucideBell;
e.LucideBellDot;
e.LucideBellElectric;
e.LucideBellMinus;
e.LucideBellOff;
e.LucideBellPlus;
e.LucideBellRing;
e.LucideBetweenHorizonalEnd;
e.LucideBetweenHorizonalStart;
e.LucideBetweenHorizontalEnd;
e.LucideBetweenHorizontalStart;
e.LucideBetweenVerticalEnd;
e.LucideBetweenVerticalStart;
e.LucideBicepsFlexed;
e.LucideBike;
e.LucideBinary;
e.LucideBinoculars;
e.LucideBiohazard;
e.LucideBird;
e.LucideBitcoin;
e.LucideBlend;
e.LucideBlinds;
e.LucideBlocks;
e.LucideBluetooth;
e.LucideBluetoothConnected;
e.LucideBluetoothOff;
e.LucideBluetoothSearching;
e.LucideBold;
e.LucideBolt;
e.LucideBomb;
e.LucideBone;
e.LucideBook;
e.LucideBookA;
e.LucideBookAudio;
e.LucideBookCheck;
e.LucideBookCopy;
e.LucideBookDashed;
e.LucideBookDown;
e.LucideBookHeadphones;
e.LucideBookHeart;
e.LucideBookImage;
e.LucideBookKey;
e.LucideBookLock;
e.LucideBookMarked;
e.LucideBookMinus;
e.LucideBookOpen;
e.LucideBookOpenCheck;
e.LucideBookOpenText;
e.LucideBookPlus;
e.LucideBookTemplate;
e.LucideBookText;
e.LucideBookType;
e.LucideBookUp;
e.LucideBookUp2;
e.LucideBookUser;
e.LucideBookX;
e.LucideBookmark;
e.LucideBookmarkCheck;
e.LucideBookmarkMinus;
e.LucideBookmarkPlus;
e.LucideBookmarkX;
e.LucideBoomBox;
e.LucideBot;
e.LucideBotMessageSquare;
e.LucideBotOff;
e.LucideBox;
e.LucideBoxSelect;
e.LucideBoxes;
e.LucideBraces;
e.LucideBrackets;
e.LucideBrain;
e.LucideBrainCircuit;
e.LucideBrainCog;
e.LucideBrickWall;
e.LucideBriefcase;
e.LucideBriefcaseBusiness;
e.LucideBriefcaseConveyorBelt;
e.LucideBriefcaseMedical;
e.LucideBringToFront;
e.LucideBrush;
e.LucideBug;
e.LucideBugOff;
e.LucideBugPlay;
e.LucideBuilding;
e.LucideBuilding2;
e.LucideBus;
e.LucideBusFront;
e.LucideCable;
e.LucideCableCar;
e.LucideCake;
e.LucideCakeSlice;
e.LucideCalculator;
e.LucideCalendar;
e.LucideCalendar1;
e.LucideCalendarArrowDown;
e.LucideCalendarArrowUp;
e.LucideCalendarCheck;
e.LucideCalendarCheck2;
e.LucideCalendarClock;
e.LucideCalendarCog;
e.LucideCalendarDays;
e.LucideCalendarFold;
e.LucideCalendarHeart;
e.LucideCalendarMinus;
e.LucideCalendarMinus2;
e.LucideCalendarOff;
e.LucideCalendarPlus;
e.LucideCalendarPlus2;
e.LucideCalendarRange;
e.LucideCalendarSearch;
e.LucideCalendarSync;
e.LucideCalendarX;
e.LucideCalendarX2;
e.LucideCamera;
e.LucideCameraOff;
e.LucideCandlestickChart;
e.LucideCandy;
e.LucideCandyCane;
e.LucideCandyOff;
e.LucideCannabis;
e.LucideCaptions;
e.LucideCaptionsOff;
e.LucideCar;
e.LucideCarFront;
e.LucideCarTaxiFront;
e.LucideCaravan;
e.LucideCarrot;
e.LucideCaseLower;
e.LucideCaseSensitive;
e.LucideCaseUpper;
e.LucideCassetteTape;
e.LucideCast;
e.LucideCastle;
e.LucideCat;
e.LucideCctv;
e.LucideChartArea;
e.LucideChartBar;
e.LucideChartBarBig;
e.LucideChartBarDecreasing;
e.LucideChartBarIncreasing;
e.LucideChartBarStacked;
e.LucideChartCandlestick;
e.LucideChartColumn;
e.LucideChartColumnBig;
e.LucideChartColumnDecreasing;
e.LucideChartColumnIncreasing;
e.LucideChartColumnStacked;
e.LucideChartGantt;
e.LucideChartLine;
e.LucideChartNetwork;
e.LucideChartNoAxesColumn;
e.LucideChartNoAxesColumnDecreasing;
e.LucideChartNoAxesColumnIncreasing;
e.LucideChartNoAxesCombined;
e.LucideChartNoAxesGantt;
e.LucideChartPie;
e.LucideChartScatter;
e.LucideChartSpline;
e.LucideCheck;
e.LucideCheckCheck;
e.LucideCheckCircle;
e.LucideCheckCircle2;
e.LucideCheckSquare;
e.LucideCheckSquare2;
e.LucideChefHat;
e.LucideCherry;
e.LucideChevronDown;
e.LucideChevronDownCircle;
e.LucideChevronDownSquare;
e.LucideChevronFirst;
e.LucideChevronLast;
e.LucideChevronLeft;
e.LucideChevronLeftCircle;
e.LucideChevronLeftSquare;
e.LucideChevronRight;
e.LucideChevronRightCircle;
e.LucideChevronRightSquare;
e.LucideChevronUp;
e.LucideChevronUpCircle;
e.LucideChevronUpSquare;
e.LucideChevronsDown;
e.LucideChevronsDownUp;
e.LucideChevronsLeft;
e.LucideChevronsLeftRight;
e.LucideChevronsLeftRightEllipsis;
e.LucideChevronsRight;
e.LucideChevronsRightLeft;
e.LucideChevronsUp;
e.LucideChevronsUpDown;
e.LucideChrome;
e.LucideChurch;
e.LucideCigarette;
e.LucideCigaretteOff;
e.LucideCircle;
e.LucideCircleAlert;
e.LucideCircleArrowDown;
e.LucideCircleArrowLeft;
e.LucideCircleArrowOutDownLeft;
e.LucideCircleArrowOutDownRight;
e.LucideCircleArrowOutUpLeft;
e.LucideCircleArrowOutUpRight;
e.LucideCircleArrowRight;
e.LucideCircleArrowUp;
e.LucideCircleCheck;
e.LucideCircleCheckBig;
e.LucideCircleChevronDown;
e.LucideCircleChevronLeft;
e.LucideCircleChevronRight;
e.LucideCircleChevronUp;
e.LucideCircleDashed;
e.LucideCircleDivide;
e.LucideCircleDollarSign;
e.LucideCircleDot;
e.LucideCircleDotDashed;
e.LucideCircleEllipsis;
e.LucideCircleEqual;
e.LucideCircleFadingArrowUp;
e.LucideCircleFadingPlus;
e.LucideCircleGauge;
e.LucideCircleHelp;
e.LucideCircleMinus;
e.LucideCircleOff;
e.LucideCircleParking;
e.LucideCircleParkingOff;
e.LucideCirclePause;
e.LucideCirclePercent;
e.LucideCirclePlay;
e.LucideCirclePlus;
e.LucideCirclePower;
e.LucideCircleSlash;
e.LucideCircleSlash2;
e.LucideCircleSlashed;
e.LucideCircleStop;
e.LucideCircleUser;
e.LucideCircleUserRound;
e.LucideCircleX;
e.LucideCircuitBoard;
e.LucideCitrus;
e.LucideClapperboard;
e.LucideClipboard;
e.LucideClipboardCheck;
e.LucideClipboardCopy;
e.LucideClipboardEdit;
e.LucideClipboardList;
e.LucideClipboardMinus;
e.LucideClipboardPaste;
e.LucideClipboardPen;
e.LucideClipboardPenLine;
e.LucideClipboardPlus;
e.LucideClipboardSignature;
e.LucideClipboardType;
e.LucideClipboardX;
e.LucideClock;
e.LucideClock1;
e.LucideClock10;
e.LucideClock11;
e.LucideClock12;
e.LucideClock2;
e.LucideClock3;
e.LucideClock4;
e.LucideClock5;
e.LucideClock6;
e.LucideClock7;
e.LucideClock8;
e.LucideClock9;
e.LucideClockAlert;
e.LucideClockArrowDown;
e.LucideClockArrowUp;
e.LucideCloud;
e.LucideCloudAlert;
e.LucideCloudCog;
e.LucideCloudDownload;
e.LucideCloudDrizzle;
e.LucideCloudFog;
e.LucideCloudHail;
e.LucideCloudLightning;
e.LucideCloudMoon;
e.LucideCloudMoonRain;
e.LucideCloudOff;
e.LucideCloudRain;
e.LucideCloudRainWind;
e.LucideCloudSnow;
e.LucideCloudSun;
e.LucideCloudSunRain;
e.LucideCloudUpload;
e.LucideCloudy;
e.LucideClover;
e.LucideClub;
e.LucideCode;
e.LucideCode2;
e.LucideCodeSquare;
e.LucideCodeXml;
e.LucideCodepen;
e.LucideCodesandbox;
e.LucideCoffee;
e.LucideCog;
e.LucideCoins;
e.LucideColumns;
e.LucideColumns2;
e.LucideColumns3;
e.LucideColumns4;
e.LucideCombine;
e.LucideCommand;
e.LucideCompass;
e.LucideComponent;
e.LucideComputer;
e.LucideConciergeBell;
e.LucideCone;
e.LucideConstruction;
e.LucideContact;
e.LucideContact2;
e.LucideContactRound;
e.LucideContainer;
e.LucideContrast;
e.LucideCookie;
e.LucideCookingPot;
e.LucideCopy;
e.LucideCopyCheck;
e.LucideCopyMinus;
e.LucideCopyPlus;
e.LucideCopySlash;
e.LucideCopyX;
e.LucideCopyleft;
e.LucideCopyright;
e.LucideCornerDownLeft;
e.LucideCornerDownRight;
e.LucideCornerLeftDown;
e.LucideCornerLeftUp;
e.LucideCornerRightDown;
e.LucideCornerRightUp;
e.LucideCornerUpLeft;
e.LucideCornerUpRight;
e.LucideCpu;
e.LucideCreativeCommons;
e.LucideCreditCard;
e.LucideCroissant;
e.LucideCrop;
e.LucideCross;
e.LucideCrosshair;
e.LucideCrown;
e.LucideCuboid;
e.LucideCupSoda;
e.LucideCurlyBraces;
e.LucideCurrency;
e.LucideCylinder;
e.LucideDam;
e.LucideDatabase;
e.LucideDatabaseBackup;
e.LucideDatabaseZap;
e.LucideDelete;
e.LucideDessert;
e.LucideDiameter;
e.LucideDiamond;
e.LucideDiamondMinus;
e.LucideDiamondPercent;
e.LucideDiamondPlus;
e.LucideDice1;
e.LucideDice2;
e.LucideDice3;
e.LucideDice4;
e.LucideDice5;
e.LucideDice6;
e.LucideDices;
e.LucideDiff;
e.LucideDisc;
e.LucideDisc2;
e.LucideDisc3;
e.LucideDiscAlbum;
e.LucideDivide;
e.LucideDivideCircle;
e.LucideDivideSquare;
e.LucideDna;
e.LucideDnaOff;
e.LucideDock;
e.LucideDog;
e.LucideDollarSign;
e.LucideDonut;
e.LucideDoorClosed;
e.LucideDoorOpen;
e.LucideDot;
e.LucideDotSquare;
e.LucideDownload;
e.LucideDownloadCloud;
e.LucideDraftingCompass;
e.LucideDrama;
e.LucideDribbble;
e.LucideDrill;
e.LucideDroplet;
e.LucideDropletOff;
e.LucideDroplets;
e.LucideDrum;
e.LucideDrumstick;
e.LucideDumbbell;
e.LucideEar;
e.LucideEarOff;
e.LucideEarth;
e.LucideEarthLock;
e.LucideEclipse;
e.LucideEdit;
e.LucideEdit2;
e.LucideEdit3;
e.LucideEgg;
e.LucideEggFried;
e.LucideEggOff;
e.LucideEllipsis;
e.LucideEllipsisVertical;
e.LucideEqual;
e.LucideEqualApproximately;
e.LucideEqualNot;
e.LucideEqualSquare;
e.LucideEraser;
e.LucideEthernetPort;
e.LucideEuro;
e.LucideExpand;
e.LucideExternalLink;
e.LucideEye;
e.LucideEyeClosed;
e.LucideEyeOff;
e.LucideFacebook;
e.LucideFactory;
e.LucideFan;
e.LucideFastForward;
e.LucideFeather;
e.LucideFence;
e.LucideFerrisWheel;
e.LucideFigma;
e.LucideFile;
e.LucideFileArchive;
e.LucideFileAudio;
e.LucideFileAudio2;
e.LucideFileAxis3D;
e.LucideFileAxis3d;
e.LucideFileBadge;
e.LucideFileBadge2;
e.LucideFileBarChart;
e.LucideFileBarChart2;
e.LucideFileBox;
e.LucideFileChartColumn;
e.LucideFileChartColumnIncreasing;
e.LucideFileChartLine;
e.LucideFileChartPie;
e.LucideFileCheck;
e.LucideFileCheck2;
e.LucideFileClock;
e.LucideFileCode;
e.LucideFileCode2;
e.LucideFileCog;
e.LucideFileCog2;
e.LucideFileDiff;
e.LucideFileDigit;
e.LucideFileDown;
e.LucideFileEdit;
e.LucideFileHeart;
e.LucideFileImage;
e.LucideFileInput;
e.LucideFileJson;
e.LucideFileJson2;
e.LucideFileKey;
e.LucideFileKey2;
e.LucideFileLineChart;
e.LucideFileLock;
e.LucideFileLock2;
e.LucideFileMinus;
e.LucideFileMinus2;
e.LucideFileMusic;
e.LucideFileOutput;
e.LucideFilePen;
e.LucideFilePenLine;
e.LucideFilePieChart;
e.LucideFilePlus;
e.LucideFilePlus2;
e.LucideFileQuestion;
e.LucideFileScan;
e.LucideFileSearch;
e.LucideFileSearch2;
e.LucideFileSignature;
e.LucideFileSliders;
e.LucideFileSpreadsheet;
e.LucideFileStack;
e.LucideFileSymlink;
e.LucideFileTerminal;
e.LucideFileText;
e.LucideFileType;
e.LucideFileType2;
e.LucideFileUp;
e.LucideFileUser;
e.LucideFileVideo;
e.LucideFileVideo2;
e.LucideFileVolume;
e.LucideFileVolume2;
e.LucideFileWarning;
e.LucideFileX;
e.LucideFileX2;
e.LucideFiles;
e.LucideFilm;
e.LucideFilter;
e.LucideFilterX;
e.LucideFingerprint;
e.LucideFireExtinguisher;
e.LucideFish;
e.LucideFishOff;
e.LucideFishSymbol;
e.LucideFlag;
e.LucideFlagOff;
e.LucideFlagTriangleLeft;
e.LucideFlagTriangleRight;
e.LucideFlame;
e.LucideFlameKindling;
e.LucideFlashlight;
e.LucideFlashlightOff;
e.LucideFlaskConical;
e.LucideFlaskConicalOff;
e.LucideFlaskRound;
e.LucideFlipHorizontal;
e.LucideFlipHorizontal2;
e.LucideFlipVertical;
e.LucideFlipVertical2;
e.LucideFlower;
e.LucideFlower2;
e.LucideFocus;
e.LucideFoldHorizontal;
e.LucideFoldVertical;
e.LucideFolder;
e.LucideFolderArchive;
e.LucideFolderCheck;
e.LucideFolderClock;
e.LucideFolderClosed;
e.LucideFolderCode;
e.LucideFolderCog;
e.LucideFolderCog2;
e.LucideFolderDot;
e.LucideFolderDown;
e.LucideFolderEdit;
e.LucideFolderGit;
e.LucideFolderGit2;
e.LucideFolderHeart;
e.LucideFolderInput;
e.LucideFolderKanban;
e.LucideFolderKey;
e.LucideFolderLock;
e.LucideFolderMinus;
e.LucideFolderOpen;
e.LucideFolderOpenDot;
e.LucideFolderOutput;
e.LucideFolderPen;
e.LucideFolderPlus;
e.LucideFolderRoot;
e.LucideFolderSearch;
e.LucideFolderSearch2;
e.LucideFolderSymlink;
e.LucideFolderSync;
e.LucideFolderTree;
e.LucideFolderUp;
e.LucideFolderX;
e.LucideFolders;
e.LucideFootprints;
e.LucideForkKnife;
e.LucideForkKnifeCrossed;
e.LucideForklift;
e.LucideFormInput;
e.LucideForward;
e.LucideFrame;
e.LucideFramer;
e.LucideFrown;
e.LucideFuel;
e.LucideFullscreen;
e.LucideFunctionSquare;
e.LucideGalleryHorizontal;
e.LucideGalleryHorizontalEnd;
e.LucideGalleryThumbnails;
e.LucideGalleryVertical;
e.LucideGalleryVerticalEnd;
e.LucideGamepad;
e.LucideGamepad2;
e.LucideGanttChart;
e.LucideGanttChartSquare;
e.LucideGauge;
e.LucideGaugeCircle;
e.LucideGavel;
e.LucideGem;
e.LucideGhost;
e.LucideGift;
e.LucideGitBranch;
e.LucideGitBranchPlus;
e.LucideGitCommit;
e.LucideGitCommitHorizontal;
e.LucideGitCommitVertical;
e.LucideGitCompare;
e.LucideGitCompareArrows;
e.LucideGitFork;
e.LucideGitGraph;
e.LucideGitMerge;
e.LucideGitPullRequest;
e.LucideGitPullRequestArrow;
e.LucideGitPullRequestClosed;
e.LucideGitPullRequestCreate;
e.LucideGitPullRequestCreateArrow;
e.LucideGitPullRequestDraft;
e.LucideGithub;
e.LucideGitlab;
e.LucideGlassWater;
e.LucideGlasses;
e.LucideGlobe;
e.LucideGlobe2;
e.LucideGlobeLock;
e.LucideGoal;
e.LucideGrab;
e.LucideGraduationCap;
e.LucideGrape;
e.LucideGrid;
e.LucideGrid2X2;
e.LucideGrid2X2Plus;
e.LucideGrid2x2;
e.LucideGrid2x2Check;
e.LucideGrid2x2Plus;
e.LucideGrid2x2X;
e.LucideGrid3X3;
e.LucideGrid3x3;
e.LucideGrip;
e.LucideGripHorizontal;
e.LucideGripVertical;
e.LucideGroup;
e.LucideGuitar;
e.LucideHam;
e.LucideHammer;
e.LucideHand;
e.LucideHandCoins;
e.LucideHandHeart;
e.LucideHandHelping;
e.LucideHandMetal;
e.LucideHandPlatter;
e.LucideHandshake;
e.LucideHardDrive;
e.LucideHardDriveDownload;
e.LucideHardDriveUpload;
e.LucideHardHat;
e.LucideHash;
e.LucideHaze;
e.LucideHdmiPort;
e.LucideHeading;
e.LucideHeading1;
e.LucideHeading2;
e.LucideHeading3;
e.LucideHeading4;
e.LucideHeading5;
e.LucideHeading6;
e.LucideHeadphoneOff;
e.LucideHeadphones;
e.LucideHeadset;
e.LucideHeart;
e.LucideHeartCrack;
e.LucideHeartHandshake;
e.LucideHeartOff;
e.LucideHeartPulse;
e.LucideHeater;
e.LucideHelpCircle;
e.LucideHelpingHand;
e.LucideHexagon;
e.LucideHighlighter;
e.LucideHistory;
e.LucideHome;
e.LucideHop;
e.LucideHopOff;
e.LucideHospital;
e.LucideHotel;
e.LucideHourglass;
e.LucideHouse;
e.LucideHousePlug;
e.LucideHousePlus;
e.LucideIceCream;
e.LucideIceCream2;
e.LucideIceCreamBowl;
e.LucideIceCreamCone;
e.LucideIdCard;
e.LucideImage;
e.LucideImageDown;
e.LucideImageMinus;
e.LucideImageOff;
e.LucideImagePlay;
e.LucideImagePlus;
e.LucideImageUp;
e.LucideImageUpscale;
e.LucideImages;
e.LucideImport;
e.LucideInbox;
e.LucideIndent;
e.LucideIndentDecrease;
e.LucideIndentIncrease;
e.LucideIndianRupee;
e.LucideInfinity;
e.LucideInfo;
e.LucideInspect;
e.LucideInspectionPanel;
e.LucideInstagram;
e.LucideItalic;
e.LucideIterationCcw;
e.LucideIterationCw;
e.LucideJapaneseYen;
e.LucideJoystick;
e.LucideKanban;
e.LucideKanbanSquare;
e.LucideKanbanSquareDashed;
e.LucideKey;
e.LucideKeyRound;
e.LucideKeySquare;
e.LucideKeyboard;
e.LucideKeyboardMusic;
e.LucideKeyboardOff;
e.LucideLamp;
e.LucideLampCeiling;
e.LucideLampDesk;
e.LucideLampFloor;
e.LucideLampWallDown;
e.LucideLampWallUp;
e.LucideLandPlot;
e.LucideLandmark;
e.LucideLanguages;
e.LucideLaptop;
e.LucideLaptop2;
e.LucideLaptopMinimal;
e.LucideLaptopMinimalCheck;
e.LucideLasso;
e.LucideLassoSelect;
e.LucideLaugh;
e.LucideLayers;
e.LucideLayers2;
e.LucideLayers3;
e.LucideLayout;
e.LucideLayoutDashboard;
e.LucideLayoutGrid;
e.LucideLayoutList;
e.LucideLayoutPanelLeft;
e.LucideLayoutPanelTop;
e.LucideLayoutTemplate;
e.LucideLeaf;
e.LucideLeafyGreen;
e.LucideLectern;
e.LucideLetterText;
e.LucideLibrary;
e.LucideLibraryBig;
e.LucideLibrarySquare;
e.LucideLifeBuoy;
e.LucideLigature;
e.LucideLightbulb;
e.LucideLightbulbOff;
e.LucideLineChart;
e.LucideLink;
e.LucideLink2;
e.LucideLink2Off;
e.LucideLinkedin;
e.LucideList;
e.LucideListCheck;
e.LucideListChecks;
e.LucideListCollapse;
e.LucideListEnd;
e.LucideListFilter;
e.LucideListFilterPlus;
e.LucideListMinus;
e.LucideListMusic;
e.LucideListOrdered;
e.LucideListPlus;
e.LucideListRestart;
e.LucideListStart;
e.LucideListTodo;
e.LucideListTree;
e.LucideListVideo;
e.LucideListX;
e.LucideLoader;
e.LucideLoader2;
e.LucideLoaderCircle;
e.LucideLoaderPinwheel;
e.LucideLocate;
e.LucideLocateFixed;
e.LucideLocateOff;
e.LucideLock;
e.LucideLockKeyhole;
e.LucideLockKeyholeOpen;
e.LucideLockOpen;
e.LucideLogIn;
e.LucideLogOut;
e.LucideLogs;
e.LucideLollipop;
e.LucideLuggage;
e.LucideMSquare;
e.LucideMagnet;
e.LucideMail;
e.LucideMailCheck;
e.LucideMailMinus;
e.LucideMailOpen;
e.LucideMailPlus;
e.LucideMailQuestion;
e.LucideMailSearch;
e.LucideMailWarning;
e.LucideMailX;
e.LucideMailbox;
e.LucideMails;
e.LucideMap;
e.LucideMapPin;
e.LucideMapPinCheck;
e.LucideMapPinCheckInside;
e.LucideMapPinHouse;
e.LucideMapPinMinus;
e.LucideMapPinMinusInside;
e.LucideMapPinOff;
e.LucideMapPinPlus;
e.LucideMapPinPlusInside;
e.LucideMapPinX;
e.LucideMapPinXInside;
e.LucideMapPinned;
e.LucideMartini;
e.LucideMaximize;
e.LucideMaximize2;
e.LucideMedal;
e.LucideMegaphone;
e.LucideMegaphoneOff;
e.LucideMeh;
e.LucideMemoryStick;
e.LucideMenu;
e.LucideMenuSquare;
e.LucideMerge;
e.LucideMessageCircle;
e.LucideMessageCircleCode;
e.LucideMessageCircleDashed;
e.LucideMessageCircleHeart;
e.LucideMessageCircleMore;
e.LucideMessageCircleOff;
e.LucideMessageCirclePlus;
e.LucideMessageCircleQuestion;
e.LucideMessageCircleReply;
e.LucideMessageCircleWarning;
e.LucideMessageCircleX;
e.LucideMessageSquare;
e.LucideMessageSquareCode;
e.LucideMessageSquareDashed;
e.LucideMessageSquareDiff;
e.LucideMessageSquareDot;
e.LucideMessageSquareHeart;
e.LucideMessageSquareLock;
e.LucideMessageSquareMore;
e.LucideMessageSquareOff;
e.LucideMessageSquarePlus;
e.LucideMessageSquareQuote;
e.LucideMessageSquareReply;
e.LucideMessageSquareShare;
e.LucideMessageSquareText;
e.LucideMessageSquareWarning;
e.LucideMessageSquareX;
e.LucideMessagesSquare;
e.LucideMic;
e.LucideMic2;
e.LucideMicOff;
e.LucideMicVocal;
e.LucideMicrochip;
e.LucideMicroscope;
e.LucideMicrowave;
e.LucideMilestone;
e.LucideMilk;
e.LucideMilkOff;
e.LucideMinimize;
e.LucideMinimize2;
e.LucideMinus;
e.LucideMinusCircle;
e.LucideMinusSquare;
e.LucideMonitor;
e.LucideMonitorCheck;
e.LucideMonitorCog;
e.LucideMonitorDot;
e.LucideMonitorDown;
e.LucideMonitorOff;
e.LucideMonitorPause;
e.LucideMonitorPlay;
e.LucideMonitorSmartphone;
e.LucideMonitorSpeaker;
e.LucideMonitorStop;
e.LucideMonitorUp;
e.LucideMonitorX;
e.LucideMoon;
e.LucideMoonStar;
e.LucideMoreHorizontal;
e.LucideMoreVertical;
e.LucideMountain;
e.LucideMountainSnow;
e.LucideMouse;
e.LucideMouseOff;
e.LucideMousePointer;
e.LucideMousePointer2;
e.LucideMousePointerBan;
e.LucideMousePointerClick;
e.LucideMousePointerSquareDashed;
e.LucideMove;
e.LucideMove3D;
e.LucideMove3d;
e.LucideMoveDiagonal;
e.LucideMoveDiagonal2;
e.LucideMoveDown;
e.LucideMoveDownLeft;
e.LucideMoveDownRight;
e.LucideMoveHorizontal;
e.LucideMoveLeft;
e.LucideMoveRight;
e.LucideMoveUp;
e.LucideMoveUpLeft;
e.LucideMoveUpRight;
e.LucideMoveVertical;
e.LucideMusic;
e.LucideMusic2;
e.LucideMusic3;
e.LucideMusic4;
e.LucideNavigation;
e.LucideNavigation2;
e.LucideNavigation2Off;
e.LucideNavigationOff;
e.LucideNetwork;
e.LucideNewspaper;
e.LucideNfc;
e.LucideNotebook;
e.LucideNotebookPen;
e.LucideNotebookTabs;
e.LucideNotebookText;
e.LucideNotepadText;
e.LucideNotepadTextDashed;
e.LucideNut;
e.LucideNutOff;
e.LucideOctagon;
e.LucideOctagonAlert;
e.LucideOctagonMinus;
e.LucideOctagonPause;
e.LucideOctagonX;
e.LucideOmega;
e.LucideOption;
e.LucideOrbit;
e.LucideOrigami;
e.LucideOutdent;
e.LucidePackage;
e.LucidePackage2;
e.LucidePackageCheck;
e.LucidePackageMinus;
e.LucidePackageOpen;
e.LucidePackagePlus;
e.LucidePackageSearch;
e.LucidePackageX;
e.LucidePaintBucket;
e.LucidePaintRoller;
e.LucidePaintbrush;
e.LucidePaintbrush2;
e.LucidePaintbrushVertical;
e.LucidePalette;
e.LucidePalmtree;
e.LucidePanelBottom;
e.LucidePanelBottomClose;
e.LucidePanelBottomDashed;
e.LucidePanelBottomInactive;
e.LucidePanelBottomOpen;
e.LucidePanelLeft;
e.LucidePanelLeftClose;
e.LucidePanelLeftDashed;
e.LucidePanelLeftInactive;
e.LucidePanelLeftOpen;
e.LucidePanelRight;
e.LucidePanelRightClose;
e.LucidePanelRightDashed;
e.LucidePanelRightInactive;
e.LucidePanelRightOpen;
e.LucidePanelTop;
e.LucidePanelTopClose;
e.LucidePanelTopDashed;
e.LucidePanelTopInactive;
e.LucidePanelTopOpen;
e.LucidePanelsLeftBottom;
e.LucidePanelsLeftRight;
e.LucidePanelsRightBottom;
e.LucidePanelsTopBottom;
e.LucidePanelsTopLeft;
e.LucidePaperclip;
e.LucideParentheses;
e.LucideParkingCircle;
e.LucideParkingCircleOff;
e.LucideParkingMeter;
e.LucideParkingSquare;
e.LucideParkingSquareOff;
e.LucidePartyPopper;
e.LucidePause;
e.LucidePauseCircle;
e.LucidePauseOctagon;
e.LucidePawPrint;
e.LucidePcCase;
e.LucidePen;
e.LucidePenBox;
e.LucidePenLine;
e.LucidePenOff;
e.LucidePenSquare;
e.LucidePenTool;
e.LucidePencil;
e.LucidePencilLine;
e.LucidePencilOff;
e.LucidePencilRuler;
e.LucidePentagon;
e.LucidePercent;
e.LucidePercentCircle;
e.LucidePercentDiamond;
e.LucidePercentSquare;
e.LucidePersonStanding;
e.LucidePhilippinePeso;
e.LucidePhone;
e.LucidePhoneCall;
e.LucidePhoneForwarded;
e.LucidePhoneIncoming;
e.LucidePhoneMissed;
e.LucidePhoneOff;
e.LucidePhoneOutgoing;
e.LucidePi;
e.LucidePiSquare;
e.LucidePiano;
e.LucidePickaxe;
e.LucidePictureInPicture;
e.LucidePictureInPicture2;
e.LucidePieChart;
e.LucidePiggyBank;
e.LucidePilcrow;
e.LucidePilcrowLeft;
e.LucidePilcrowRight;
e.LucidePilcrowSquare;
e.LucidePill;
e.LucidePillBottle;
e.LucidePin;
e.LucidePinOff;
e.LucidePipette;
e.LucidePizza;
e.LucidePlane;
e.LucidePlaneLanding;
e.LucidePlaneTakeoff;
e.LucidePlay;
e.LucidePlayCircle;
e.LucidePlaySquare;
e.LucidePlug;
e.LucidePlug2;
e.LucidePlugZap;
e.LucidePlugZap2;
e.LucidePlus;
e.LucidePlusCircle;
e.LucidePlusSquare;
e.LucidePocket;
e.LucidePocketKnife;
e.LucidePodcast;
e.LucidePointer;
e.LucidePointerOff;
e.LucidePopcorn;
e.LucidePopsicle;
e.LucidePoundSterling;
e.LucidePower;
e.LucidePowerCircle;
e.LucidePowerOff;
e.LucidePowerSquare;
e.LucidePresentation;
e.LucidePrinter;
e.LucidePrinterCheck;
e.LucideProjector;
e.LucideProportions;
e.LucidePuzzle;
e.LucidePyramid;
e.LucideQrCode;
e.LucideQuote;
e.LucideRabbit;
e.LucideRadar;
e.LucideRadiation;
e.LucideRadical;
e.LucideRadio;
e.LucideRadioReceiver;
e.LucideRadioTower;
e.LucideRadius;
e.LucideRailSymbol;
e.LucideRainbow;
e.LucideRat;
e.LucideRatio;
e.LucideReceipt;
e.LucideReceiptCent;
e.LucideReceiptEuro;
e.LucideReceiptIndianRupee;
e.LucideReceiptJapaneseYen;
e.LucideReceiptPoundSterling;
e.LucideReceiptRussianRuble;
e.LucideReceiptSwissFranc;
e.LucideReceiptText;
e.LucideRectangleEllipsis;
e.LucideRectangleHorizontal;
e.LucideRectangleVertical;
e.LucideRecycle;
e.LucideRedo;
e.LucideRedo2;
e.LucideRedoDot;
e.LucideRefreshCcw;
e.LucideRefreshCcwDot;
e.LucideRefreshCw;
e.LucideRefreshCwOff;
e.LucideRefrigerator;
e.LucideRegex;
e.LucideRemoveFormatting;
e.LucideRepeat;
e.LucideRepeat1;
e.LucideRepeat2;
e.LucideReplace;
e.LucideReplaceAll;
e.LucideReply;
e.LucideReplyAll;
e.LucideRewind;
e.LucideRibbon;
e.LucideRocket;
e.LucideRockingChair;
e.LucideRollerCoaster;
e.LucideRotate3D;
e.LucideRotate3d;
e.LucideRotateCcw;
e.LucideRotateCcwSquare;
e.LucideRotateCw;
e.LucideRotateCwSquare;
e.LucideRoute;
e.LucideRouteOff;
e.LucideRouter;
e.LucideRows;
e.LucideRows2;
e.LucideRows3;
e.LucideRows4;
e.LucideRss;
e.LucideRuler;
e.LucideRussianRuble;
e.LucideSailboat;
e.LucideSalad;
e.LucideSandwich;
e.LucideSatellite;
e.LucideSatelliteDish;
e.LucideSave;
e.LucideSaveAll;
e.LucideSaveOff;
e.LucideScale;
e.LucideScale3D;
e.LucideScale3d;
e.LucideScaling;
e.LucideScan;
e.LucideScanBarcode;
e.LucideScanEye;
e.LucideScanFace;
e.LucideScanHeart;
e.LucideScanLine;
e.LucideScanQrCode;
e.LucideScanSearch;
e.LucideScanText;
e.LucideScatterChart;
e.LucideSchool;
e.LucideSchool2;
e.LucideScissors;
e.LucideScissorsLineDashed;
e.LucideScissorsSquare;
e.LucideScissorsSquareDashedBottom;
e.LucideScreenShare;
e.LucideScreenShareOff;
e.LucideScroll;
e.LucideScrollText;
e.LucideSearch;
e.LucideSearchCheck;
e.LucideSearchCode;
e.LucideSearchSlash;
e.LucideSearchX;
e.LucideSection;
e.LucideSend;
e.LucideSendHorizonal;
e.LucideSendHorizontal;
e.LucideSendToBack;
e.LucideSeparatorHorizontal;
e.LucideSeparatorVertical;
e.LucideServer;
e.LucideServerCog;
e.LucideServerCrash;
e.LucideServerOff;
e.LucideSettings;
e.LucideSettings2;
e.LucideShapes;
e.LucideShare;
e.LucideShare2;
e.LucideSheet;
e.LucideShell;
e.LucideShield;
e.LucideShieldAlert;
e.LucideShieldBan;
e.LucideShieldCheck;
e.LucideShieldClose;
e.LucideShieldEllipsis;
e.LucideShieldHalf;
e.LucideShieldMinus;
e.LucideShieldOff;
e.LucideShieldPlus;
e.LucideShieldQuestion;
e.LucideShieldX;
e.LucideShip;
e.LucideShipWheel;
e.LucideShirt;
e.LucideShoppingBag;
e.LucideShoppingBasket;
e.LucideShoppingCart;
e.LucideShovel;
e.LucideShowerHead;
e.LucideShrink;
e.LucideShrub;
e.LucideShuffle;
e.LucideSidebar;
e.LucideSidebarClose;
e.LucideSidebarOpen;
e.LucideSigma;
e.LucideSigmaSquare;
e.LucideSignal;
e.LucideSignalHigh;
e.LucideSignalLow;
e.LucideSignalMedium;
e.LucideSignalZero;
e.LucideSignature;
e.LucideSignpost;
e.LucideSignpostBig;
e.LucideSiren;
e.LucideSkipBack;
e.LucideSkipForward;
e.LucideSkull;
e.LucideSlack;
e.LucideSlash;
e.LucideSlashSquare;
e.LucideSlice;
e.LucideSliders;
e.LucideSlidersHorizontal;
e.LucideSlidersVertical;
e.LucideSmartphone;
e.LucideSmartphoneCharging;
e.LucideSmartphoneNfc;
e.LucideSmile;
e.LucideSmilePlus;
e.LucideSnail;
e.LucideSnowflake;
e.LucideSofa;
e.LucideSortAsc;
e.LucideSortDesc;
e.LucideSoup;
e.LucideSpace;
e.LucideSpade;
e.LucideSparkle;
e.LucideSparkles;
e.LucideSpeaker;
e.LucideSpeech;
e.LucideSpellCheck;
e.LucideSpellCheck2;
e.LucideSpline;
e.LucideSplit;
e.LucideSplitSquareHorizontal;
e.LucideSplitSquareVertical;
e.LucideSprayCan;
e.LucideSprout;
e.LucideSquare;
e.LucideSquareActivity;
e.LucideSquareArrowDown;
e.LucideSquareArrowDownLeft;
e.LucideSquareArrowDownRight;
e.LucideSquareArrowLeft;
e.LucideSquareArrowOutDownLeft;
e.LucideSquareArrowOutDownRight;
e.LucideSquareArrowOutUpLeft;
e.LucideSquareArrowOutUpRight;
e.LucideSquareArrowRight;
e.LucideSquareArrowUp;
e.LucideSquareArrowUpLeft;
e.LucideSquareArrowUpRight;
e.LucideSquareAsterisk;
e.LucideSquareBottomDashedScissors;
e.LucideSquareChartGantt;
e.LucideSquareCheck;
e.LucideSquareCheckBig;
e.LucideSquareChevronDown;
e.LucideSquareChevronLeft;
e.LucideSquareChevronRight;
e.LucideSquareChevronUp;
e.LucideSquareCode;
e.LucideSquareDashed;
e.LucideSquareDashedBottom;
e.LucideSquareDashedBottomCode;
e.LucideSquareDashedKanban;
e.LucideSquareDashedMousePointer;
e.LucideSquareDivide;
e.LucideSquareDot;
e.LucideSquareEqual;
e.LucideSquareFunction;
e.LucideSquareGanttChart;
e.LucideSquareKanban;
e.LucideSquareLibrary;
e.LucideSquareM;
e.LucideSquareMenu;
e.LucideSquareMinus;
e.LucideSquareMousePointer;
e.LucideSquareParking;
e.LucideSquareParkingOff;
e.LucideSquarePen;
e.LucideSquarePercent;
e.LucideSquarePi;
e.LucideSquarePilcrow;
e.LucideSquarePlay;
e.LucideSquarePlus;
e.LucideSquarePower;
e.LucideSquareRadical;
e.LucideSquareScissors;
e.LucideSquareSigma;
e.LucideSquareSlash;
e.LucideSquareSplitHorizontal;
e.LucideSquareSplitVertical;
e.LucideSquareSquare;
e.LucideSquareStack;
e.LucideSquareTerminal;
e.LucideSquareUser;
e.LucideSquareUserRound;
e.LucideSquareX;
e.LucideSquircle;
e.LucideSquirrel;
e.LucideStamp;
e.LucideStar;
e.LucideStarHalf;
e.LucideStarOff;
e.LucideStars;
e.LucideStepBack;
e.LucideStepForward;
e.LucideStethoscope;
e.LucideSticker;
e.LucideStickyNote;
e.LucideStopCircle;
e.LucideStore;
e.LucideStretchHorizontal;
e.LucideStretchVertical;
e.LucideStrikethrough;
e.LucideSubscript;
e.LucideSubtitles;
e.LucideSun;
e.LucideSunDim;
e.LucideSunMedium;
e.LucideSunMoon;
e.LucideSunSnow;
e.LucideSunrise;
e.LucideSunset;
e.LucideSuperscript;
e.LucideSwatchBook;
e.LucideSwissFranc;
e.LucideSwitchCamera;
e.LucideSword;
e.LucideSwords;
e.LucideSyringe;
e.LucideTable;
e.LucideTable2;
e.LucideTableCellsMerge;
e.LucideTableCellsSplit;
e.LucideTableColumnsSplit;
e.LucideTableOfContents;
e.LucideTableProperties;
e.LucideTableRowsSplit;
e.LucideTablet;
e.LucideTabletSmartphone;
e.LucideTablets;
e.LucideTag;
e.LucideTags;
e.LucideTally1;
e.LucideTally2;
e.LucideTally3;
e.LucideTally4;
e.LucideTally5;
e.LucideTangent;
e.LucideTarget;
e.LucideTelescope;
e.LucideTent;
e.LucideTentTree;
e.LucideTerminal;
e.LucideTerminalSquare;
e.LucideTestTube;
e.LucideTestTube2;
e.LucideTestTubeDiagonal;
e.LucideTestTubes;
e.LucideText;
e.LucideTextCursor;
e.LucideTextCursorInput;
e.LucideTextQuote;
e.LucideTextSearch;
e.LucideTextSelect;
e.LucideTextSelection;
e.LucideTheater;
e.LucideThermometer;
e.LucideThermometerSnowflake;
e.LucideThermometerSun;
e.LucideThumbsDown;
e.LucideThumbsUp;
e.LucideTicket;
e.LucideTicketCheck;
e.LucideTicketMinus;
e.LucideTicketPercent;
e.LucideTicketPlus;
e.LucideTicketSlash;
e.LucideTicketX;
e.LucideTickets;
e.LucideTicketsPlane;
e.LucideTimer;
e.LucideTimerOff;
e.LucideTimerReset;
e.LucideToggleLeft;
e.LucideToggleRight;
e.LucideToilet;
e.LucideTornado;
e.LucideTorus;
e.LucideTouchpad;
e.LucideTouchpadOff;
e.LucideTowerControl;
e.LucideToyBrick;
e.LucideTractor;
e.LucideTrafficCone;
e.LucideTrain;
e.LucideTrainFront;
e.LucideTrainFrontTunnel;
e.LucideTrainTrack;
e.LucideTramFront;
e.LucideTrash;
e.LucideTrash2;
e.LucideTreeDeciduous;
e.LucideTreePalm;
e.LucideTreePine;
e.LucideTrees;
e.LucideTrello;
e.LucideTrendingDown;
e.LucideTrendingUp;
e.LucideTrendingUpDown;
e.LucideTriangle;
e.LucideTriangleAlert;
e.LucideTriangleRight;
e.LucideTrophy;
e.LucideTruck;
e.LucideTurtle;
e.LucideTv;
e.LucideTv2;
e.LucideTvMinimal;
e.LucideTvMinimalPlay;
e.LucideTwitch;
e.LucideTwitter;
e.LucideType;
e.LucideTypeOutline;
e.LucideUmbrella;
e.LucideUmbrellaOff;
e.LucideUnderline;
e.LucideUndo;
e.LucideUndo2;
e.LucideUndoDot;
e.LucideUnfoldHorizontal;
e.LucideUnfoldVertical;
e.LucideUngroup;
e.LucideUniversity;
e.LucideUnlink;
e.LucideUnlink2;
e.LucideUnlock;
e.LucideUnlockKeyhole;
e.LucideUnplug;
e.LucideUpload;
e.LucideUploadCloud;
e.LucideUsb;
e.LucideUser;
e.LucideUser2;
e.LucideUserCheck;
e.LucideUserCheck2;
e.LucideUserCircle;
e.LucideUserCircle2;
e.LucideUserCog;
e.LucideUserCog2;
e.LucideUserMinus;
e.LucideUserMinus2;
e.LucideUserPen;
e.LucideUserPlus;
e.LucideUserPlus2;
e.LucideUserRound;
e.LucideUserRoundCheck;
e.LucideUserRoundCog;
e.LucideUserRoundMinus;
e.LucideUserRoundPen;
e.LucideUserRoundPlus;
e.LucideUserRoundSearch;
e.LucideUserRoundX;
e.LucideUserSearch;
e.LucideUserSquare;
e.LucideUserSquare2;
e.LucideUserX;
e.LucideUserX2;
e.LucideUsers;
e.LucideUsers2;
e.LucideUsersRound;
e.LucideUtensils;
e.LucideUtensilsCrossed;
e.LucideUtilityPole;
e.LucideVariable;
e.LucideVault;
e.LucideVegan;
e.LucideVenetianMask;
e.LucideVerified;
e.LucideVibrate;
e.LucideVibrateOff;
e.LucideVideo;
e.LucideVideoOff;
e.LucideVideotape;
e.LucideView;
e.LucideVoicemail;
e.LucideVolleyball;
e.LucideVolume;
e.LucideVolume1;
e.LucideVolume2;
e.LucideVolumeOff;
e.LucideVolumeX;
e.LucideVote;
e.LucideWallet;
e.LucideWallet2;
e.LucideWalletCards;
e.LucideWalletMinimal;
e.LucideWallpaper;
e.LucideWand;
e.LucideWand2;
e.LucideWandSparkles;
e.LucideWarehouse;
e.LucideWashingMachine;
e.LucideWatch;
e.LucideWaves;
e.LucideWavesLadder;
e.LucideWaypoints;
e.LucideWebcam;
e.LucideWebhook;
e.LucideWebhookOff;
e.LucideWeight;
e.LucideWheat;
e.LucideWheatOff;
e.LucideWholeWord;
e.LucideWifi;
e.LucideWifiHigh;
e.LucideWifiLow;
e.LucideWifiOff;
e.LucideWifiZero;
e.LucideWind;
e.LucideWindArrowDown;
e.LucideWine;
e.LucideWineOff;
e.LucideWorkflow;
e.LucideWorm;
e.LucideWrapText;
e.LucideWrench;
e.LucideX;
e.LucideXCircle;
e.LucideXOctagon;
e.LucideXSquare;
e.LucideYoutube;
e.LucideZap;
e.LucideZapOff;
e.LucideZoomIn;
e.LucideZoomOut;
e.Luggage;
e.LuggageIcon;
e.MSquare;
e.MSquareIcon;
e.Magnet;
e.MagnetIcon;
e.Mail;
e.MailCheck;
e.MailCheckIcon;
e.MailIcon;
e.MailMinus;
e.MailMinusIcon;
e.MailOpen;
e.MailOpenIcon;
e.MailPlus;
e.MailPlusIcon;
e.MailQuestion;
e.MailQuestionIcon;
e.MailSearch;
e.MailSearchIcon;
e.MailWarning;
e.MailWarningIcon;
e.MailX;
e.MailXIcon;
e.Mailbox;
e.MailboxIcon;
e.Mails;
e.MailsIcon;
e.Map;
e.MapIcon;
e.MapPin;
e.MapPinCheck;
e.MapPinCheckIcon;
e.MapPinCheckInside;
e.MapPinCheckInsideIcon;
e.MapPinHouse;
e.MapPinHouseIcon;
e.MapPinIcon;
e.MapPinMinus;
e.MapPinMinusIcon;
e.MapPinMinusInside;
e.MapPinMinusInsideIcon;
e.MapPinOff;
e.MapPinOffIcon;
e.MapPinPlus;
e.MapPinPlusIcon;
e.MapPinPlusInside;
e.MapPinPlusInsideIcon;
e.MapPinX;
e.MapPinXIcon;
e.MapPinXInside;
e.MapPinXInsideIcon;
e.MapPinned;
e.MapPinnedIcon;
e.Martini;
e.MartiniIcon;
e.Maximize;
e.Maximize2;
e.Maximize2Icon;
e.MaximizeIcon;
e.Medal;
e.MedalIcon;
e.Megaphone;
e.MegaphoneIcon;
e.MegaphoneOff;
e.MegaphoneOffIcon;
e.Meh;
e.MehIcon;
e.MemoryStick;
e.MemoryStickIcon;
e.Menu;
e.MenuIcon;
e.MenuSquare;
e.MenuSquareIcon;
e.Merge;
e.MergeIcon;
e.MessageCircle;
e.MessageCircleCode;
e.MessageCircleCodeIcon;
e.MessageCircleDashed;
e.MessageCircleDashedIcon;
e.MessageCircleHeart;
e.MessageCircleHeartIcon;
e.MessageCircleIcon;
e.MessageCircleMore;
e.MessageCircleMoreIcon;
e.MessageCircleOff;
e.MessageCircleOffIcon;
e.MessageCirclePlus;
e.MessageCirclePlusIcon;
e.MessageCircleQuestion;
e.MessageCircleQuestionIcon;
e.MessageCircleReply;
e.MessageCircleReplyIcon;
e.MessageCircleWarning;
e.MessageCircleWarningIcon;
e.MessageCircleX;
e.MessageCircleXIcon;
e.MessageSquare;
e.MessageSquareCode;
e.MessageSquareCodeIcon;
e.MessageSquareDashed;
e.MessageSquareDashedIcon;
e.MessageSquareDiff;
e.MessageSquareDiffIcon;
e.MessageSquareDot;
e.MessageSquareDotIcon;
e.MessageSquareHeart;
e.MessageSquareHeartIcon;
e.MessageSquareIcon;
e.MessageSquareLock;
e.MessageSquareLockIcon;
e.MessageSquareMore;
e.MessageSquareMoreIcon;
e.MessageSquareOff;
e.MessageSquareOffIcon;
e.MessageSquarePlus;
e.MessageSquarePlusIcon;
e.MessageSquareQuote;
e.MessageSquareQuoteIcon;
e.MessageSquareReply;
e.MessageSquareReplyIcon;
e.MessageSquareShare;
e.MessageSquareShareIcon;
e.MessageSquareText;
e.MessageSquareTextIcon;
e.MessageSquareWarning;
e.MessageSquareWarningIcon;
e.MessageSquareX;
e.MessageSquareXIcon;
e.MessagesSquare;
e.MessagesSquareIcon;
e.Mic;
e.Mic2;
e.Mic2Icon;
e.MicIcon;
e.MicOff;
e.MicOffIcon;
e.MicVocal;
e.MicVocalIcon;
e.Microchip;
e.MicrochipIcon;
e.Microscope;
e.MicroscopeIcon;
e.Microwave;
e.MicrowaveIcon;
e.Milestone;
e.MilestoneIcon;
e.Milk;
e.MilkIcon;
e.MilkOff;
e.MilkOffIcon;
e.Minimize;
e.Minimize2;
e.Minimize2Icon;
e.MinimizeIcon;
e.Minus;
e.MinusCircle;
e.MinusCircleIcon;
e.MinusIcon;
e.MinusSquare;
e.MinusSquareIcon;
e.Monitor;
e.MonitorCheck;
e.MonitorCheckIcon;
e.MonitorCog;
e.MonitorCogIcon;
e.MonitorDot;
e.MonitorDotIcon;
e.MonitorDown;
e.MonitorDownIcon;
e.MonitorIcon;
e.MonitorOff;
e.MonitorOffIcon;
e.MonitorPause;
e.MonitorPauseIcon;
e.MonitorPlay;
e.MonitorPlayIcon;
e.MonitorSmartphone;
e.MonitorSmartphoneIcon;
e.MonitorSpeaker;
e.MonitorSpeakerIcon;
e.MonitorStop;
e.MonitorStopIcon;
e.MonitorUp;
e.MonitorUpIcon;
e.MonitorX;
e.MonitorXIcon;
e.Moon;
e.MoonIcon;
e.MoonStar;
e.MoonStarIcon;
e.MoreHorizontal;
e.MoreHorizontalIcon;
e.MoreVertical;
e.MoreVerticalIcon;
e.Mountain;
e.MountainIcon;
e.MountainSnow;
e.MountainSnowIcon;
e.Mouse;
e.MouseIcon;
e.MouseOff;
e.MouseOffIcon;
e.MousePointer;
e.MousePointer2;
e.MousePointer2Icon;
e.MousePointerBan;
e.MousePointerBanIcon;
e.MousePointerClick;
e.MousePointerClickIcon;
e.MousePointerIcon;
e.MousePointerSquareDashed;
e.MousePointerSquareDashedIcon;
e.Move;
e.Move3D;
e.Move3DIcon;
e.Move3d;
e.Move3dIcon;
e.MoveDiagonal;
e.MoveDiagonal2;
e.MoveDiagonal2Icon;
e.MoveDiagonalIcon;
e.MoveDown;
e.MoveDownIcon;
e.MoveDownLeft;
e.MoveDownLeftIcon;
e.MoveDownRight;
e.MoveDownRightIcon;
e.MoveHorizontal;
e.MoveHorizontalIcon;
e.MoveIcon;
e.MoveLeft;
e.MoveLeftIcon;
e.MoveRight;
e.MoveRightIcon;
e.MoveUp;
e.MoveUpIcon;
e.MoveUpLeft;
e.MoveUpLeftIcon;
e.MoveUpRight;
e.MoveUpRightIcon;
e.MoveVertical;
e.MoveVerticalIcon;
e.Music;
e.Music2;
e.Music2Icon;
e.Music3;
e.Music3Icon;
e.Music4;
e.Music4Icon;
e.MusicIcon;
e.Navigation;
e.Navigation2;
e.Navigation2Icon;
e.Navigation2Off;
e.Navigation2OffIcon;
e.NavigationIcon;
e.NavigationOff;
e.NavigationOffIcon;
e.Network;
e.NetworkIcon;
e.Newspaper;
e.NewspaperIcon;
e.Nfc;
e.NfcIcon;
e.Notebook;
e.NotebookIcon;
e.NotebookPen;
e.NotebookPenIcon;
e.NotebookTabs;
e.NotebookTabsIcon;
e.NotebookText;
e.NotebookTextIcon;
e.NotepadText;
e.NotepadTextDashed;
e.NotepadTextDashedIcon;
e.NotepadTextIcon;
e.Nut;
e.NutIcon;
e.NutOff;
e.NutOffIcon;
e.Octagon;
e.OctagonAlert;
e.OctagonAlertIcon;
e.OctagonIcon;
e.OctagonMinus;
e.OctagonMinusIcon;
e.OctagonPause;
e.OctagonPauseIcon;
e.OctagonX;
e.OctagonXIcon;
e.Omega;
e.OmegaIcon;
e.Option;
e.OptionIcon;
e.Orbit;
e.OrbitIcon;
e.Origami;
e.OrigamiIcon;
e.Outdent;
e.OutdentIcon;
e.Package;
e.Package2;
e.Package2Icon;
e.PackageCheck;
e.PackageCheckIcon;
e.PackageIcon;
e.PackageMinus;
e.PackageMinusIcon;
e.PackageOpen;
e.PackageOpenIcon;
e.PackagePlus;
e.PackagePlusIcon;
e.PackageSearch;
e.PackageSearchIcon;
e.PackageX;
e.PackageXIcon;
e.PaintBucket;
e.PaintBucketIcon;
e.PaintRoller;
e.PaintRollerIcon;
e.Paintbrush;
e.Paintbrush2;
e.Paintbrush2Icon;
e.PaintbrushIcon;
e.PaintbrushVertical;
e.PaintbrushVerticalIcon;
e.Palette;
e.PaletteIcon;
e.Palmtree;
e.PalmtreeIcon;
e.PanelBottom;
e.PanelBottomClose;
e.PanelBottomCloseIcon;
e.PanelBottomDashed;
e.PanelBottomDashedIcon;
e.PanelBottomIcon;
e.PanelBottomInactive;
e.PanelBottomInactiveIcon;
e.PanelBottomOpen;
e.PanelBottomOpenIcon;
e.PanelLeft;
e.PanelLeftClose;
e.PanelLeftCloseIcon;
e.PanelLeftDashed;
e.PanelLeftDashedIcon;
e.PanelLeftIcon;
e.PanelLeftInactive;
e.PanelLeftInactiveIcon;
e.PanelLeftOpen;
e.PanelLeftOpenIcon;
e.PanelRight;
e.PanelRightClose;
e.PanelRightCloseIcon;
e.PanelRightDashed;
e.PanelRightDashedIcon;
e.PanelRightIcon;
e.PanelRightInactive;
e.PanelRightInactiveIcon;
e.PanelRightOpen;
e.PanelRightOpenIcon;
e.PanelTop;
e.PanelTopClose;
e.PanelTopCloseIcon;
e.PanelTopDashed;
e.PanelTopDashedIcon;
e.PanelTopIcon;
e.PanelTopInactive;
e.PanelTopInactiveIcon;
e.PanelTopOpen;
e.PanelTopOpenIcon;
e.PanelsLeftBottom;
e.PanelsLeftBottomIcon;
e.PanelsLeftRight;
e.PanelsLeftRightIcon;
e.PanelsRightBottom;
e.PanelsRightBottomIcon;
e.PanelsTopBottom;
e.PanelsTopBottomIcon;
e.PanelsTopLeft;
e.PanelsTopLeftIcon;
e.Paperclip;
e.PaperclipIcon;
e.Parentheses;
e.ParenthesesIcon;
e.ParkingCircle;
e.ParkingCircleIcon;
e.ParkingCircleOff;
e.ParkingCircleOffIcon;
e.ParkingMeter;
e.ParkingMeterIcon;
e.ParkingSquare;
e.ParkingSquareIcon;
e.ParkingSquareOff;
e.ParkingSquareOffIcon;
e.PartyPopper;
e.PartyPopperIcon;
e.Pause;
e.PauseCircle;
e.PauseCircleIcon;
e.PauseIcon;
e.PauseOctagon;
e.PauseOctagonIcon;
e.PawPrint;
e.PawPrintIcon;
e.PcCase;
e.PcCaseIcon;
e.Pen;
e.PenBox;
e.PenBoxIcon;
e.PenIcon;
e.PenLine;
e.PenLineIcon;
e.PenOff;
e.PenOffIcon;
e.PenSquare;
e.PenSquareIcon;
e.PenTool;
e.PenToolIcon;
e.Pencil;
e.PencilIcon;
e.PencilLine;
e.PencilLineIcon;
e.PencilOff;
e.PencilOffIcon;
e.PencilRuler;
e.PencilRulerIcon;
e.Pentagon;
e.PentagonIcon;
e.Percent;
e.PercentCircle;
e.PercentCircleIcon;
e.PercentDiamond;
e.PercentDiamondIcon;
e.PercentIcon;
e.PercentSquare;
e.PercentSquareIcon;
e.PersonStanding;
e.PersonStandingIcon;
e.PhilippinePeso;
e.PhilippinePesoIcon;
e.Phone;
e.PhoneCall;
e.PhoneCallIcon;
e.PhoneForwarded;
e.PhoneForwardedIcon;
e.PhoneIcon;
e.PhoneIncoming;
e.PhoneIncomingIcon;
e.PhoneMissed;
e.PhoneMissedIcon;
e.PhoneOff;
e.PhoneOffIcon;
e.PhoneOutgoing;
e.PhoneOutgoingIcon;
e.Pi;
e.PiIcon;
e.PiSquare;
e.PiSquareIcon;
e.Piano;
e.PianoIcon;
e.Pickaxe;
e.PickaxeIcon;
e.PictureInPicture;
e.PictureInPicture2;
e.PictureInPicture2Icon;
e.PictureInPictureIcon;
e.PieChart;
e.PieChartIcon;
e.PiggyBank;
e.PiggyBankIcon;
e.Pilcrow;
e.PilcrowIcon;
e.PilcrowLeft;
e.PilcrowLeftIcon;
e.PilcrowRight;
e.PilcrowRightIcon;
e.PilcrowSquare;
e.PilcrowSquareIcon;
e.Pill;
e.PillBottle;
e.PillBottleIcon;
e.PillIcon;
e.Pin;
e.PinIcon;
e.PinOff;
e.PinOffIcon;
e.Pipette;
e.PipetteIcon;
e.Pizza;
e.PizzaIcon;
e.Plane;
e.PlaneIcon;
e.PlaneLanding;
e.PlaneLandingIcon;
e.PlaneTakeoff;
e.PlaneTakeoffIcon;
e.Play;
e.PlayCircle;
e.PlayCircleIcon;
e.PlayIcon;
e.PlaySquare;
e.PlaySquareIcon;
e.Plug;
e.Plug2;
e.Plug2Icon;
e.PlugIcon;
e.PlugZap;
e.PlugZap2;
e.PlugZap2Icon;
e.PlugZapIcon;
const ne = e.Plus;
e.PlusCircle;
e.PlusCircleIcon;
e.PlusIcon;
e.PlusSquare;
e.PlusSquareIcon;
e.Pocket;
e.PocketIcon;
e.PocketKnife;
e.PocketKnifeIcon;
e.Podcast;
e.PodcastIcon;
e.Pointer;
e.PointerIcon;
e.PointerOff;
e.PointerOffIcon;
e.Popcorn;
e.PopcornIcon;
e.Popsicle;
e.PopsicleIcon;
e.PoundSterling;
e.PoundSterlingIcon;
e.Power;
e.PowerCircle;
e.PowerCircleIcon;
e.PowerIcon;
e.PowerOff;
e.PowerOffIcon;
e.PowerSquare;
e.PowerSquareIcon;
e.Presentation;
e.PresentationIcon;
e.Printer;
e.PrinterCheck;
e.PrinterCheckIcon;
e.PrinterIcon;
e.Projector;
e.ProjectorIcon;
e.Proportions;
e.ProportionsIcon;
e.Puzzle;
e.PuzzleIcon;
e.Pyramid;
e.PyramidIcon;
e.QrCode;
e.QrCodeIcon;
e.Quote;
e.QuoteIcon;
e.Rabbit;
e.RabbitIcon;
e.Radar;
e.RadarIcon;
e.Radiation;
e.RadiationIcon;
e.Radical;
e.RadicalIcon;
e.Radio;
e.RadioIcon;
e.RadioReceiver;
e.RadioReceiverIcon;
e.RadioTower;
e.RadioTowerIcon;
e.Radius;
e.RadiusIcon;
e.RailSymbol;
e.RailSymbolIcon;
e.Rainbow;
e.RainbowIcon;
e.Rat;
e.RatIcon;
e.Ratio;
e.RatioIcon;
e.Receipt;
e.ReceiptCent;
e.ReceiptCentIcon;
e.ReceiptEuro;
e.ReceiptEuroIcon;
e.ReceiptIcon;
e.ReceiptIndianRupee;
e.ReceiptIndianRupeeIcon;
e.ReceiptJapaneseYen;
e.ReceiptJapaneseYenIcon;
e.ReceiptPoundSterling;
e.ReceiptPoundSterlingIcon;
e.ReceiptRussianRuble;
e.ReceiptRussianRubleIcon;
e.ReceiptSwissFranc;
e.ReceiptSwissFrancIcon;
e.ReceiptText;
e.ReceiptTextIcon;
e.RectangleEllipsis;
e.RectangleEllipsisIcon;
e.RectangleHorizontal;
e.RectangleHorizontalIcon;
e.RectangleVertical;
e.RectangleVerticalIcon;
e.Recycle;
e.RecycleIcon;
e.Redo;
e.Redo2;
e.Redo2Icon;
e.RedoDot;
e.RedoDotIcon;
e.RedoIcon;
e.RefreshCcw;
e.RefreshCcwDot;
e.RefreshCcwDotIcon;
e.RefreshCcwIcon;
const lo = e.RefreshCw;
e.RefreshCwIcon;
e.RefreshCwOff;
e.RefreshCwOffIcon;
e.Refrigerator;
e.RefrigeratorIcon;
e.Regex;
e.RegexIcon;
e.RemoveFormatting;
e.RemoveFormattingIcon;
e.Repeat;
e.Repeat1;
e.Repeat1Icon;
e.Repeat2;
e.Repeat2Icon;
e.RepeatIcon;
e.Replace;
e.ReplaceAll;
e.ReplaceAllIcon;
e.ReplaceIcon;
e.Reply;
e.ReplyAll;
e.ReplyAllIcon;
e.ReplyIcon;
e.Rewind;
e.RewindIcon;
e.Ribbon;
e.RibbonIcon;
e.Rocket;
e.RocketIcon;
e.RockingChair;
e.RockingChairIcon;
e.RollerCoaster;
e.RollerCoasterIcon;
e.Rotate3D;
e.Rotate3DIcon;
e.Rotate3d;
e.Rotate3dIcon;
e.RotateCcw;
e.RotateCcwIcon;
e.RotateCcwSquare;
e.RotateCcwSquareIcon;
const gn = e.RotateCw;
e.RotateCwIcon;
e.RotateCwSquare;
e.RotateCwSquareIcon;
e.Route;
e.RouteIcon;
e.RouteOff;
e.RouteOffIcon;
e.Router;
e.RouterIcon;
e.Rows;
e.Rows2;
e.Rows2Icon;
e.Rows3;
e.Rows3Icon;
e.Rows4;
e.Rows4Icon;
e.RowsIcon;
e.Rss;
e.RssIcon;
e.Ruler;
e.RulerIcon;
e.RussianRuble;
e.RussianRubleIcon;
e.Sailboat;
e.SailboatIcon;
e.Salad;
e.SaladIcon;
e.Sandwich;
e.SandwichIcon;
e.Satellite;
e.SatelliteDish;
e.SatelliteDishIcon;
e.SatelliteIcon;
e.Save;
e.SaveAll;
e.SaveAllIcon;
e.SaveIcon;
e.SaveOff;
e.SaveOffIcon;
e.Scale;
e.Scale3D;
e.Scale3DIcon;
e.Scale3d;
e.Scale3dIcon;
e.ScaleIcon;
e.Scaling;
e.ScalingIcon;
e.Scan;
e.ScanBarcode;
e.ScanBarcodeIcon;
e.ScanEye;
e.ScanEyeIcon;
e.ScanFace;
e.ScanFaceIcon;
e.ScanHeart;
e.ScanHeartIcon;
e.ScanIcon;
e.ScanLine;
e.ScanLineIcon;
e.ScanQrCode;
e.ScanQrCodeIcon;
e.ScanSearch;
e.ScanSearchIcon;
e.ScanText;
e.ScanTextIcon;
e.ScatterChart;
e.ScatterChartIcon;
e.School;
e.School2;
e.School2Icon;
e.SchoolIcon;
e.Scissors;
e.ScissorsIcon;
e.ScissorsLineDashed;
e.ScissorsLineDashedIcon;
e.ScissorsSquare;
e.ScissorsSquareDashedBottom;
e.ScissorsSquareDashedBottomIcon;
e.ScissorsSquareIcon;
e.ScreenShare;
e.ScreenShareIcon;
e.ScreenShareOff;
e.ScreenShareOffIcon;
e.Scroll;
e.ScrollIcon;
const uo = e.ScrollText;
e.ScrollTextIcon;
const Sn = e.Search;
e.SearchCheck;
e.SearchCheckIcon;
e.SearchCode;
e.SearchCodeIcon;
e.SearchIcon;
e.SearchSlash;
e.SearchSlashIcon;
e.SearchX;
e.SearchXIcon;
e.Section;
e.SectionIcon;
const fn = e.Send;
e.SendHorizonal;
e.SendHorizonalIcon;
e.SendHorizontal;
e.SendHorizontalIcon;
e.SendIcon;
e.SendToBack;
e.SendToBackIcon;
e.SeparatorHorizontal;
e.SeparatorHorizontalIcon;
e.SeparatorVertical;
e.SeparatorVerticalIcon;
e.Server;
e.ServerCog;
e.ServerCogIcon;
e.ServerCrash;
e.ServerCrashIcon;
e.ServerIcon;
e.ServerOff;
e.ServerOffIcon;
e.Settings;
e.Settings2;
e.Settings2Icon;
e.SettingsIcon;
e.Shapes;
e.ShapesIcon;
e.Share;
e.Share2;
e.Share2Icon;
e.ShareIcon;
e.Sheet;
e.SheetIcon;
e.Shell;
e.ShellIcon;
e.Shield;
e.ShieldAlert;
e.ShieldAlertIcon;
e.ShieldBan;
e.ShieldBanIcon;
e.ShieldCheck;
e.ShieldCheckIcon;
e.ShieldClose;
e.ShieldCloseIcon;
e.ShieldEllipsis;
e.ShieldEllipsisIcon;
e.ShieldHalf;
e.ShieldHalfIcon;
e.ShieldIcon;
e.ShieldMinus;
e.ShieldMinusIcon;
e.ShieldOff;
e.ShieldOffIcon;
e.ShieldPlus;
e.ShieldPlusIcon;
e.ShieldQuestion;
e.ShieldQuestionIcon;
e.ShieldX;
e.ShieldXIcon;
e.Ship;
e.ShipIcon;
e.ShipWheel;
e.ShipWheelIcon;
e.Shirt;
e.ShirtIcon;
e.ShoppingBag;
e.ShoppingBagIcon;
e.ShoppingBasket;
e.ShoppingBasketIcon;
e.ShoppingCart;
e.ShoppingCartIcon;
e.Shovel;
e.ShovelIcon;
e.ShowerHead;
e.ShowerHeadIcon;
e.Shrink;
e.ShrinkIcon;
e.Shrub;
e.ShrubIcon;
e.Shuffle;
e.ShuffleIcon;
e.Sidebar;
e.SidebarClose;
e.SidebarCloseIcon;
e.SidebarIcon;
e.SidebarOpen;
e.SidebarOpenIcon;
e.Sigma;
e.SigmaIcon;
e.SigmaSquare;
e.SigmaSquareIcon;
e.Signal;
e.SignalHigh;
e.SignalHighIcon;
e.SignalIcon;
e.SignalLow;
e.SignalLowIcon;
e.SignalMedium;
e.SignalMediumIcon;
e.SignalZero;
e.SignalZeroIcon;
e.Signature;
e.SignatureIcon;
e.Signpost;
e.SignpostBig;
e.SignpostBigIcon;
e.SignpostIcon;
e.Siren;
e.SirenIcon;
e.SkipBack;
e.SkipBackIcon;
e.SkipForward;
e.SkipForwardIcon;
e.Skull;
e.SkullIcon;
e.Slack;
e.SlackIcon;
e.Slash;
e.SlashIcon;
e.SlashSquare;
e.SlashSquareIcon;
e.Slice;
e.SliceIcon;
e.Sliders;
e.SlidersHorizontal;
e.SlidersHorizontalIcon;
e.SlidersIcon;
e.SlidersVertical;
e.SlidersVerticalIcon;
e.Smartphone;
e.SmartphoneCharging;
e.SmartphoneChargingIcon;
e.SmartphoneIcon;
e.SmartphoneNfc;
e.SmartphoneNfcIcon;
e.Smile;
e.SmileIcon;
e.SmilePlus;
e.SmilePlusIcon;
e.Snail;
e.SnailIcon;
e.Snowflake;
e.SnowflakeIcon;
e.Sofa;
e.SofaIcon;
e.SortAsc;
e.SortAscIcon;
e.SortDesc;
e.SortDescIcon;
e.Soup;
e.SoupIcon;
e.Space;
e.SpaceIcon;
e.Spade;
e.SpadeIcon;
e.Sparkle;
e.SparkleIcon;
const mn = e.Sparkles;
e.SparklesIcon;
e.Speaker;
e.SpeakerIcon;
e.Speech;
e.SpeechIcon;
e.SpellCheck;
e.SpellCheck2;
e.SpellCheck2Icon;
e.SpellCheckIcon;
e.Spline;
e.SplineIcon;
e.Split;
e.SplitIcon;
e.SplitSquareHorizontal;
e.SplitSquareHorizontalIcon;
e.SplitSquareVertical;
e.SplitSquareVerticalIcon;
e.SprayCan;
e.SprayCanIcon;
e.Sprout;
e.SproutIcon;
e.Square;
e.SquareActivity;
e.SquareActivityIcon;
e.SquareArrowDown;
e.SquareArrowDownIcon;
e.SquareArrowDownLeft;
e.SquareArrowDownLeftIcon;
e.SquareArrowDownRight;
e.SquareArrowDownRightIcon;
e.SquareArrowLeft;
e.SquareArrowLeftIcon;
e.SquareArrowOutDownLeft;
e.SquareArrowOutDownLeftIcon;
e.SquareArrowOutDownRight;
e.SquareArrowOutDownRightIcon;
e.SquareArrowOutUpLeft;
e.SquareArrowOutUpLeftIcon;
e.SquareArrowOutUpRight;
e.SquareArrowOutUpRightIcon;
e.SquareArrowRight;
e.SquareArrowRightIcon;
e.SquareArrowUp;
e.SquareArrowUpIcon;
e.SquareArrowUpLeft;
e.SquareArrowUpLeftIcon;
e.SquareArrowUpRight;
e.SquareArrowUpRightIcon;
e.SquareAsterisk;
e.SquareAsteriskIcon;
e.SquareBottomDashedScissors;
e.SquareBottomDashedScissorsIcon;
e.SquareChartGantt;
e.SquareChartGanttIcon;
e.SquareCheck;
e.SquareCheckBig;
e.SquareCheckBigIcon;
e.SquareCheckIcon;
e.SquareChevronDown;
e.SquareChevronDownIcon;
e.SquareChevronLeft;
e.SquareChevronLeftIcon;
e.SquareChevronRight;
e.SquareChevronRightIcon;
e.SquareChevronUp;
e.SquareChevronUpIcon;
e.SquareCode;
e.SquareCodeIcon;
e.SquareDashed;
e.SquareDashedBottom;
e.SquareDashedBottomCode;
e.SquareDashedBottomCodeIcon;
e.SquareDashedBottomIcon;
e.SquareDashedIcon;
e.SquareDashedKanban;
e.SquareDashedKanbanIcon;
e.SquareDashedMousePointer;
e.SquareDashedMousePointerIcon;
e.SquareDivide;
e.SquareDivideIcon;
e.SquareDot;
e.SquareDotIcon;
e.SquareEqual;
e.SquareEqualIcon;
e.SquareFunction;
e.SquareFunctionIcon;
e.SquareGanttChart;
e.SquareGanttChartIcon;
e.SquareIcon;
e.SquareKanban;
e.SquareKanbanIcon;
e.SquareLibrary;
e.SquareLibraryIcon;
e.SquareM;
e.SquareMIcon;
e.SquareMenu;
e.SquareMenuIcon;
e.SquareMinus;
e.SquareMinusIcon;
e.SquareMousePointer;
e.SquareMousePointerIcon;
e.SquareParking;
e.SquareParkingIcon;
e.SquareParkingOff;
e.SquareParkingOffIcon;
e.SquarePen;
e.SquarePenIcon;
e.SquarePercent;
e.SquarePercentIcon;
e.SquarePi;
e.SquarePiIcon;
e.SquarePilcrow;
e.SquarePilcrowIcon;
e.SquarePlay;
e.SquarePlayIcon;
e.SquarePlus;
e.SquarePlusIcon;
e.SquarePower;
e.SquarePowerIcon;
e.SquareRadical;
e.SquareRadicalIcon;
e.SquareScissors;
e.SquareScissorsIcon;
e.SquareSigma;
e.SquareSigmaIcon;
e.SquareSlash;
e.SquareSlashIcon;
e.SquareSplitHorizontal;
e.SquareSplitHorizontalIcon;
e.SquareSplitVertical;
e.SquareSplitVerticalIcon;
e.SquareSquare;
e.SquareSquareIcon;
e.SquareStack;
e.SquareStackIcon;
e.SquareTerminal;
e.SquareTerminalIcon;
e.SquareUser;
e.SquareUserIcon;
e.SquareUserRound;
e.SquareUserRoundIcon;
e.SquareX;
e.SquareXIcon;
e.Squircle;
e.SquircleIcon;
e.Squirrel;
e.SquirrelIcon;
e.Stamp;
e.StampIcon;
e.Star;
e.StarHalf;
e.StarHalfIcon;
e.StarIcon;
e.StarOff;
e.StarOffIcon;
e.Stars;
e.StarsIcon;
e.StepBack;
e.StepBackIcon;
e.StepForward;
e.StepForwardIcon;
e.Stethoscope;
e.StethoscopeIcon;
e.Sticker;
e.StickerIcon;
e.StickyNote;
e.StickyNoteIcon;
e.StopCircle;
e.StopCircleIcon;
e.Store;
e.StoreIcon;
e.StretchHorizontal;
e.StretchHorizontalIcon;
e.StretchVertical;
e.StretchVerticalIcon;
e.Strikethrough;
e.StrikethroughIcon;
e.Subscript;
e.SubscriptIcon;
e.Subtitles;
e.SubtitlesIcon;
e.Sun;
e.SunDim;
e.SunDimIcon;
e.SunIcon;
e.SunMedium;
e.SunMediumIcon;
e.SunMoon;
e.SunMoonIcon;
e.SunSnow;
e.SunSnowIcon;
e.Sunrise;
e.SunriseIcon;
e.Sunset;
e.SunsetIcon;
e.Superscript;
e.SuperscriptIcon;
e.SwatchBook;
e.SwatchBookIcon;
e.SwissFranc;
e.SwissFrancIcon;
e.SwitchCamera;
e.SwitchCameraIcon;
e.Sword;
e.SwordIcon;
e.Swords;
e.SwordsIcon;
e.Syringe;
e.SyringeIcon;
e.Table;
e.Table2;
e.Table2Icon;
e.TableCellsMerge;
e.TableCellsMergeIcon;
e.TableCellsSplit;
e.TableCellsSplitIcon;
e.TableColumnsSplit;
e.TableColumnsSplitIcon;
e.TableIcon;
e.TableOfContents;
e.TableOfContentsIcon;
e.TableProperties;
e.TablePropertiesIcon;
e.TableRowsSplit;
e.TableRowsSplitIcon;
e.Tablet;
e.TabletIcon;
e.TabletSmartphone;
e.TabletSmartphoneIcon;
e.Tablets;
e.TabletsIcon;
const wn = e.Tag;
e.TagIcon;
e.Tags;
e.TagsIcon;
e.Tally1;
e.Tally1Icon;
e.Tally2;
e.Tally2Icon;
e.Tally3;
e.Tally3Icon;
e.Tally4;
e.Tally4Icon;
e.Tally5;
e.Tally5Icon;
e.Tangent;
e.TangentIcon;
e.Target;
e.TargetIcon;
e.Telescope;
e.TelescopeIcon;
e.Tent;
e.TentIcon;
e.TentTree;
e.TentTreeIcon;
e.Terminal;
e.TerminalIcon;
e.TerminalSquare;
e.TerminalSquareIcon;
e.TestTube;
e.TestTube2;
e.TestTube2Icon;
e.TestTubeDiagonal;
e.TestTubeDiagonalIcon;
e.TestTubeIcon;
e.TestTubes;
e.TestTubesIcon;
e.Text;
e.TextCursor;
e.TextCursorIcon;
e.TextCursorInput;
e.TextCursorInputIcon;
e.TextIcon;
e.TextQuote;
e.TextQuoteIcon;
e.TextSearch;
e.TextSearchIcon;
e.TextSelect;
e.TextSelectIcon;
e.TextSelection;
e.TextSelectionIcon;
e.Theater;
e.TheaterIcon;
e.Thermometer;
e.ThermometerIcon;
e.ThermometerSnowflake;
e.ThermometerSnowflakeIcon;
e.ThermometerSun;
e.ThermometerSunIcon;
e.ThumbsDown;
e.ThumbsDownIcon;
e.ThumbsUp;
e.ThumbsUpIcon;
e.Ticket;
e.TicketCheck;
e.TicketCheckIcon;
e.TicketIcon;
e.TicketMinus;
e.TicketMinusIcon;
e.TicketPercent;
e.TicketPercentIcon;
e.TicketPlus;
e.TicketPlusIcon;
e.TicketSlash;
e.TicketSlashIcon;
e.TicketX;
e.TicketXIcon;
e.Tickets;
e.TicketsIcon;
e.TicketsPlane;
e.TicketsPlaneIcon;
e.Timer;
e.TimerIcon;
e.TimerOff;
e.TimerOffIcon;
e.TimerReset;
e.TimerResetIcon;
e.ToggleLeft;
e.ToggleLeftIcon;
e.ToggleRight;
e.ToggleRightIcon;
e.Toilet;
e.ToiletIcon;
e.Tornado;
e.TornadoIcon;
e.Torus;
e.TorusIcon;
e.Touchpad;
e.TouchpadIcon;
e.TouchpadOff;
e.TouchpadOffIcon;
e.TowerControl;
e.TowerControlIcon;
e.ToyBrick;
e.ToyBrickIcon;
e.Tractor;
e.TractorIcon;
e.TrafficCone;
e.TrafficConeIcon;
e.Train;
e.TrainFront;
e.TrainFrontIcon;
e.TrainFrontTunnel;
e.TrainFrontTunnelIcon;
e.TrainIcon;
e.TrainTrack;
e.TrainTrackIcon;
e.TramFront;
e.TramFrontIcon;
e.Trash;
const ki = e.Trash2;
e.Trash2Icon;
e.TrashIcon;
e.TreeDeciduous;
e.TreeDeciduousIcon;
e.TreePalm;
e.TreePalmIcon;
e.TreePine;
e.TreePineIcon;
e.Trees;
e.TreesIcon;
e.Trello;
e.TrelloIcon;
e.TrendingDown;
e.TrendingDownIcon;
e.TrendingUp;
e.TrendingUpDown;
e.TrendingUpDownIcon;
e.TrendingUpIcon;
e.Triangle;
e.TriangleAlert;
e.TriangleAlertIcon;
e.TriangleIcon;
e.TriangleRight;
e.TriangleRightIcon;
e.Trophy;
e.TrophyIcon;
e.Truck;
e.TruckIcon;
e.Turtle;
e.TurtleIcon;
e.Tv;
e.Tv2;
e.Tv2Icon;
e.TvIcon;
e.TvMinimal;
e.TvMinimalIcon;
e.TvMinimalPlay;
e.TvMinimalPlayIcon;
e.Twitch;
e.TwitchIcon;
e.Twitter;
e.TwitterIcon;
e.Type;
e.TypeIcon;
e.TypeOutline;
e.TypeOutlineIcon;
e.Umbrella;
e.UmbrellaIcon;
e.UmbrellaOff;
e.UmbrellaOffIcon;
e.Underline;
e.UnderlineIcon;
e.Undo;
e.Undo2;
e.Undo2Icon;
e.UndoDot;
e.UndoDotIcon;
e.UndoIcon;
e.UnfoldHorizontal;
e.UnfoldHorizontalIcon;
e.UnfoldVertical;
e.UnfoldVerticalIcon;
e.Ungroup;
e.UngroupIcon;
e.University;
e.UniversityIcon;
e.Unlink;
e.Unlink2;
e.Unlink2Icon;
e.UnlinkIcon;
const kn = e.Unlock;
e.UnlockIcon;
e.UnlockKeyhole;
e.UnlockKeyholeIcon;
e.Unplug;
e.UnplugIcon;
e.Upload;
e.UploadCloud;
e.UploadCloudIcon;
e.UploadIcon;
e.Usb;
e.UsbIcon;
const Pn = e.User;
e.User2;
e.User2Icon;
e.UserCheck;
e.UserCheck2;
e.UserCheck2Icon;
e.UserCheckIcon;
e.UserCircle;
e.UserCircle2;
e.UserCircle2Icon;
e.UserCircleIcon;
e.UserCog;
e.UserCog2;
e.UserCog2Icon;
e.UserCogIcon;
e.UserIcon;
e.UserMinus;
e.UserMinus2;
e.UserMinus2Icon;
e.UserMinusIcon;
e.UserPen;
e.UserPenIcon;
e.UserPlus;
e.UserPlus2;
e.UserPlus2Icon;
e.UserPlusIcon;
e.UserRound;
e.UserRoundCheck;
e.UserRoundCheckIcon;
e.UserRoundCog;
e.UserRoundCogIcon;
e.UserRoundIcon;
e.UserRoundMinus;
e.UserRoundMinusIcon;
e.UserRoundPen;
e.UserRoundPenIcon;
e.UserRoundPlus;
e.UserRoundPlusIcon;
e.UserRoundSearch;
e.UserRoundSearchIcon;
e.UserRoundX;
e.UserRoundXIcon;
e.UserSearch;
e.UserSearchIcon;
e.UserSquare;
e.UserSquare2;
e.UserSquare2Icon;
e.UserSquareIcon;
e.UserX;
e.UserX2;
e.UserX2Icon;
e.UserXIcon;
e.Users;
e.Users2;
e.Users2Icon;
e.UsersIcon;
e.UsersRound;
e.UsersRoundIcon;
e.Utensils;
e.UtensilsCrossed;
e.UtensilsCrossedIcon;
e.UtensilsIcon;
e.UtilityPole;
e.UtilityPoleIcon;
e.Variable;
e.VariableIcon;
e.Vault;
e.VaultIcon;
e.Vegan;
e.VeganIcon;
e.VenetianMask;
e.VenetianMaskIcon;
e.Verified;
e.VerifiedIcon;
e.Vibrate;
e.VibrateIcon;
e.VibrateOff;
e.VibrateOffIcon;
e.Video;
e.VideoIcon;
e.VideoOff;
e.VideoOffIcon;
e.Videotape;
e.VideotapeIcon;
e.View;
e.ViewIcon;
e.Voicemail;
e.VoicemailIcon;
e.Volleyball;
e.VolleyballIcon;
e.Volume;
e.Volume1;
e.Volume1Icon;
e.Volume2;
e.Volume2Icon;
e.VolumeIcon;
e.VolumeOff;
e.VolumeOffIcon;
e.VolumeX;
e.VolumeXIcon;
e.Vote;
e.VoteIcon;
e.Wallet;
e.Wallet2;
e.Wallet2Icon;
e.WalletCards;
e.WalletCardsIcon;
e.WalletIcon;
e.WalletMinimal;
e.WalletMinimalIcon;
e.Wallpaper;
e.WallpaperIcon;
e.Wand;
e.Wand2;
e.Wand2Icon;
e.WandIcon;
e.WandSparkles;
e.WandSparklesIcon;
e.Warehouse;
e.WarehouseIcon;
e.WashingMachine;
e.WashingMachineIcon;
e.Watch;
e.WatchIcon;
e.Waves;
e.WavesIcon;
e.WavesLadder;
e.WavesLadderIcon;
e.Waypoints;
e.WaypointsIcon;
e.Webcam;
e.WebcamIcon;
e.Webhook;
e.WebhookIcon;
e.WebhookOff;
e.WebhookOffIcon;
e.Weight;
e.WeightIcon;
e.Wheat;
e.WheatIcon;
e.WheatOff;
e.WheatOffIcon;
e.WholeWord;
e.WholeWordIcon;
e.Wifi;
e.WifiHigh;
e.WifiHighIcon;
e.WifiIcon;
e.WifiLow;
e.WifiLowIcon;
e.WifiOff;
e.WifiOffIcon;
e.WifiZero;
e.WifiZeroIcon;
e.Wind;
e.WindArrowDown;
e.WindArrowDownIcon;
e.WindIcon;
e.Wine;
e.WineIcon;
e.WineOff;
e.WineOffIcon;
e.Workflow;
e.WorkflowIcon;
e.Worm;
e.WormIcon;
e.WrapText;
e.WrapTextIcon;
e.Wrench;
e.WrenchIcon;
const _ = e.X;
e.XCircle;
e.XCircleIcon;
e.XIcon;
e.XOctagon;
e.XOctagonIcon;
e.XSquare;
e.XSquareIcon;
e.Youtube;
e.YoutubeIcon;
e.Zap;
e.ZapIcon;
e.ZapOff;
e.ZapOffIcon;
const bn = e.ZoomIn;
e.ZoomInIcon;
const vn = e.ZoomOut;
e.ZoomOutIcon;
e.createLucideIcon;
e.icons;
var wo;
const d = ((wo = globalThis.__LOGOS_HOST__) == null ? void 0 : wo["src/api"]) || {};
d.ALL_METASEARCH_ENGINES;
d.CLIENT_APP_VERSION;
d.DEFAULT_ARCHIVE_POLICY;
d.DEFAULT_LINGUISTICS_PREFS;
d.DEFAULT_METASEARCH_ENGINE_SPECS;
d.DEFAULT_METASEARCH_PREFS;
d.DEFAULT_METASEARCH_PRESETS;
d.DEFAULT_NOTIFICATION_PREFS;
d.DEFAULT_READING_PREFS;
d.DEFAULT_WORKBENCH_TOOLS;
d.MAX_SHARE_BYTES;
d.OPTIONAL_TOOL_KEYS;
d.PORTABLE_BUILTIN_CATALOG;
d.UNIFIED_SERVER_URL;
const ce = d.api;
d.clearHolosOAuthTx;
d.clearLocalToolUserData;
d.compareSemver;
d.createHolosPKCE;
d.downloadSharedItemFile;
d.downloadUrlAsFile;
d.ensureNativeToolboxPackages;
d.getActiveAccountId;
d.getAuthHeaders;
d.getAuthToken;
d.getClientId;
d.getDefaultServerUrl;
d.getEffectiveMetaSearchEngines;
d.getEffectiveMetaSearchPresets;
d.getLegacyGuestLLM;
d.getLocalToolboxStatusMap;
d.getSavedUserLLM;
d.handlePDFExportDelivery;
d.hasNativeToolboxCache;
d.isAbortError;
const An = d.isMobileViewportOrDevice;
d.loadArchivePolicyPrefs;
d.loadAssistantGlobalPrompt;
d.loadAssistantSkills;
const yn = d.loadFeatureModelRoutesPrefs;
d.loadMetaSearchPrefs;
const Dn = d.loadModelLibraryPrefs;
d.loadNotificationPrefs;
d.loadReadingPrefs;
d.loadUserLinguisticsPrefs;
d.loadWorkbenchToolsPrefs;
d.localizeMetaSearchLabel;
d.parseQrActionValue;
d.parseSkillFileToItems;
d.peekHolosOAuthTx;
d.removeNativeToolboxPackages;
d.resolveArtifactUrl;
d.resolveLLMForFeature;
d.resolvePublicAddFriendUrl;
d.resolvePublicOrigin;
d.resolvePublicShareUrl;
d.resolveWebOAuthRedirectUri;
d.sanitizeReadingWPM;
d.saveBlobToDevice;
const so = d.saveDataUrlToDevice;
d.saveHolosOAuthTx;
d.saveLocalArchivePolicyPrefs;
d.saveLocalAssistantGlobalPrompt;
d.saveLocalAssistantSkills;
d.saveLocalFeatureModelRoutesPrefs;
d.saveLocalLinguisticsPrefs;
d.saveLocalMetaSearchPrefs;
d.saveLocalModelLibraryPrefs;
d.saveLocalNotificationPrefs;
d.saveLocalReadingPrefs;
d.saveLocalWorkbenchToolsPrefs;
const Lo = d.saveTextToDevice;
d.saveUserLLM;
d.setActiveAccountId;
d.setAuthToken;
d.workbenchFromInstalledIDs;
d.workbenchToInstalledIDs;
var ko;
const xe = ((ko = globalThis.__LOGOS_HOST__) == null ? void 0 : ko["src/config/edition"]) || {};
xe.EDITION_APP_VERSION;
xe.FORMAL_APP_VERSION;
const Ue = xe.IS_PORTABLE_EDITION;
xe.PORTABLE_APP_VERSION;
xe.storagePrefix;
var Po;
const z = ((Po = globalThis.__LOGOS_HOST__) == null ? void 0 : Po["src/i18n"]) || {};
z.EN_DICT;
z.I18nProvider;
z.ZH_CN_DICT;
z.applyLocaleDocumentAttr;
z.getCustomLanguagePack;
z.getStoredLocale;
z.saveCustomLanguagePack;
z.saveStoredLocale;
z.translateKey;
z.translateText;
const Fn = z.useI18n;
function Bn(C) {
  return C.find((q) => q.is_default) || C[0];
}
var bo;
const Mn = ((bo = globalThis.__LOGOS_HOST__) == null ? void 0 : bo["src/utils/clipboard"]) || {}, Tn = Mn.copyTextReliable;
var vo;
const x = ((vo = globalThis.__LOGOS_HOST__) == null ? void 0 : vo["src/utils/desktopFilePicker"]) || {};
x.arrayBufferToBase64;
x.getDesktopPickerApp;
x.installDesktopFileInputInterceptor;
const Rn = x.isDesktopCustomPickerAvailable;
x.openDesktopFilePicker;
x.parseAcceptExtensions;
x.pickDesktopFiles;
const qn = x.pickDesktopImageDataURL;
x.pickDesktopPreviewFile;
x.pickDesktopSavePath;
x.resolveActiveDesktopPicker;
x.subscribeDesktopFilePicker;
var Ao;
const B = ((Ao = globalThis.__LOGOS_HOST__) == null ? void 0 : Ao["src/utils/infovaultModel"]) || {}, Io = B.INFOVAULT_FIELD_TYPES, oi = B.LIVE_API_PRESETS;
B.createDefaultInfoVaultData;
const ho = B.createDefaultInfoVaultPresets, R = B.createInfoVaultId, On = B.extractJsonPath;
B.extractResumeFillFromVault;
const ti = B.getFieldNonEmptyValues, Pi = B.getFieldValues, He = B.getInfoVaultCooldownKey;
B.getInfoVaultLocalKey;
const ge = B.getInfoVaultLocalLockKey, ni = B.loadLocalInfoVault, Co = B.normalizeInfoVaultData, ci = B.saveLocalInfoVault, po = B.sectionToMarkdown, ai = B.sha256Hex, go = B.withFieldValues;
var yo;
const Un = ((yo = globalThis.__LOGOS_HOST__) == null ? void 0 : yo["src/components/CustomSelect"]) || {}, Ne = Un.CustomSelect;
var Do;
const Bo = ((Do = globalThis.__LOGOS_HOST__) == null ? void 0 : Do["src/components/DialogContext"]) || {};
Bo.DialogProvider;
const Hn = Bo.useDialog;
var Fo;
const Nn = ((Fo = globalThis.__LOGOS_HOST__) == null ? void 0 : Fo["src/components/ImageScanCropModal"]) || {}, xn = Nn.ImageScanCropModal, En = (C) => {
  switch (C) {
    case "personal":
      return /* @__PURE__ */ o(Pn, { size: 15 });
    case "cards":
      return /* @__PURE__ */ o(un, { size: 15 });
    case "certs":
      return /* @__PURE__ */ o(rn, { size: 15 });
    default:
      return /* @__PURE__ */ o(Ln, { size: 15 });
  }
};
function bi(C, q, ae = "cobalt") {
  let j = 148;
  C.items.forEach((A) => {
    const K = A.fields.reduce((w, O) => w + Math.max(1, ti(O).length), 0);
    j += 64 + Math.max(1, K) * 40 + 28;
  });
  const c = Math.max(360, j), S = document.createElement("canvas");
  S.width = 960 * 2, S.height = c * 2;
  const h = S.getContext("2d");
  h.scale(2, 2);
  const Ee = h.createLinearGradient(0, 0, 960, c);
  Ee.addColorStop(0, "#f8fafc"), Ee.addColorStop(1, "#eef2f6"), h.fillStyle = Ee, h.fillRect(0, 0, 960, c), h.fillStyle = ae === "slate" ? "#334155" : "#1d4ed8", h.fillRect(0, 0, 960, 8), h.fillStyle = "#0f172a", h.font = '700 30px "PingFang SC", "Microsoft YaHei", sans-serif', h.fillText(C.title, 44, 64), h.fillStyle = "#64748b", h.font = '400 14px "PingFang SC", "Microsoft YaHei", sans-serif', h.fillText(`知明 Logos · 信息匣卡片导出 · ${on()}`, 44, 92);
  let te = 122;
  return C.items.forEach((A) => {
    const K = A.fields.reduce(($, V) => $ + Math.max(1, ti(V).length), 0), w = 56 + Math.max(1, K) * 40 + 18;
    h.fillStyle = "#ffffff", h.strokeStyle = "#dbe4f0", h.lineWidth = 1.5, h.beginPath(), h.roundRect(44, te, 872, w, 14), h.fill(), h.stroke(), h.fillStyle = "#0f172a", h.font = '600 19px "PingFang SC", "Microsoft YaHei", sans-serif', h.fillText(A.title, 66, te + 34), A.subtitle && (h.fillStyle = "#64748b", h.font = '400 13px "PingFang SC", "Microsoft YaHei", sans-serif', h.fillText(A.subtitle, 66, te + 54));
    let O = te + (A.subtitle ? 76 : 62);
    A.fields.forEach(($) => {
      const V = ti($);
      ($.sensitive && !q ? ["••••••••"] : V.length > 0 ? V : [$.field_type === "live_api" ? "未查询" : "未填写"]).forEach((_e, Se) => {
        h.fillStyle = "#f1f5f9", h.beginPath(), h.roundRect(64, O - 20, 832, 32, 7), h.fill(), Se === 0 && (h.fillStyle = "#475569", h.font = '500 13.5px "PingFang SC", "Microsoft YaHei", sans-serif', h.fillText($.label.slice(0, 14), 76, O + 1)), h.fillStyle = "#0f172a", h.font = '400 14px "PingFang SC", "Microsoft YaHei", sans-serif', h.fillText(String(_e).replace(/\n/g, " ").slice(0, 56), 244, O + 1), O += 40;
      });
    }), te += w + 20;
  }), S.toDataURL("image/png");
}
const _n = ({
  ownerKey: C = "guest",
  cloudUser: q,
  isMobileDevice: ae,
  onSendToAssistant: M,
  onCreateDocFromTool: Q,
  onOpenResume: j
}) => {
  var Qi, ji;
  const { tx: c } = Fn(), S = Hn(), h = !Ue && !!q, te = !(typeof window < "u" && !!((ji = (Qi = window == null ? void 0 : window.go) == null ? void 0 : Qi.main) != null && ji.App)) && (ae ?? An()), [A, K] = m("browse"), [w, O] = m(() => ni(C)), [$, V] = m("sec_personal"), [Y, _e] = m(""), [Se, Mo] = m(""), [To, Di] = m({}), [Fi, Bi] = m(""), [Mi, Ti] = m(!1), [ze, Ri] = m(""), [ri, re] = m(!1), [Ro, Z] = m(!1), [fe, qi] = m(""), [Ve, Ge] = m(!1), [me, Le] = m(null), [we, We] = m(""), [Xe, Ke] = m(""), [$e, li] = m(""), [qo, ke] = m(!1), [di, Oi] = m(""), [Pe, Ui] = m("custom"), [be, ui] = m(null), [ve, Hi] = m(null), [Oo, Ie] = m(!1), [Ae, Uo] = m(!1), [G, he] = m(null), [Ce, Ni] = m(null), [ye, le] = m(1), [de, si] = m(!1), [xi, Ei] = m(""), [Ho, De] = m(!1), [No, Ze] = m(null), [_i, Li] = m(!1), zi = F(!1);
  zi.current = _i;
  const E = F(null), ee = F(w);
  ee.current = w;
  const U = F(!1), Vi = F(0), pe = F(0), Fe = F(C), Be = F(h);
  Fe.current = C, Be.current = h;
  const Je = F(!1), Gi = F(null), Qe = F(null), Ii = F(!1), je = F(S);
  je.current = S;
  const Me = F(c);
  Me.current = c;
  const hi = F(0), Ci = F(!1), pi = F(0), gi = F(!1), H = ei(async (i, n) => {
    if (E.current && (window.clearTimeout(E.current), E.current = null), !U.current) return;
    if (pe.current > 0) {
      gi.current = !0;
      return;
    }
    const a = i ?? Fe.current, l = n ?? Be.current, r = ee.current;
    if (!ci(a, r) && !Je.current && (Je.current = !0, je.current.toast(Me.current("本地缓存已满，请登录云端同步或清理大图附件", "Local storage full — sync online or remove large images"), "warn")), !l) {
      U.current = !1, Li(!1);
      return;
    }
    const s = ++Vi.current;
    pe.current += 1, Ti(!0);
    try {
      await ce.saveInfoVault(r), pi.current = 0, s === Vi.current && (U.current = !1, Li(!1));
    } catch (L) {
      const p = (L == null ? void 0 : L.name) === "AbortError" || /aborted/i.test(String((L == null ? void 0 : L.message) || ""));
      Li(!0), !p && Date.now() - pi.current > 15e3 && document.visibilityState !== "hidden" && (pi.current = Date.now(), je.current.toast(
        (L == null ? void 0 : L.name) === "TimeoutError" ? Me.current("同步信息匣超时，已保留本地改动并将在稍后重试", "InfoVault sync timed out; local edits preserved") : (L == null ? void 0 : L.message) || Me.current("同步信息匣失败，已保留本地改动并将在下次保存重试", "Failed to sync InfoVault; local edits preserved"),
        "warn"
      ));
    } finally {
      if (pe.current = Math.max(0, pe.current - 1), gi.current && U.current) {
        gi.current = !1, H(Fe.current, Be.current);
        return;
      }
      pe.current === 0 && Ti(!1);
    }
  }, []), Si = ei(async (i = !1) => {
    if (U.current || pe.current > 0 || Ci.current || !i && Date.now() - hi.current < 15e3)
      return;
    if (h) {
      Ci.current = !0;
      try {
        const u = await ce.getInfoVault();
        if (hi.current = 0, re(!!u.has_password), Z(!!u.locked), u.locked)
          return;
        if (u.data) {
          const s = Co(u.data), L = ni(C), p = Date.parse(s.updated_at || "") || 0;
          if ((Date.parse(L.updated_at || "") || 0) > p + 1e3 && L.sections.length > 0 && zi.current) {
            ee.current = L, O(L), U.current = !0, H(C, !0);
            return;
          }
          ee.current = s, O(s), ci(C, s), V(
            (y) => {
              var ue;
              return s.sections.some((se) => se.id === y) ? y : ((ue = s.sections[0]) == null ? void 0 : ue.id) || "";
            }
          );
        }
        return;
      } catch (u) {
        hi.current = Date.now(), console.warn("loadVault server error:", u), document.visibilityState !== "hidden" && je.current.toast(Me.current("云端信息匣拉取失败，请检查网络连接", "Failed to fetch cloud InfoVault"), "warn");
        return;
      } finally {
        Ci.current = !1;
      }
    }
    const n = localStorage.getItem(ge(C)) || "", a = Number(localStorage.getItem(He(C)) || "0"), l = !!n, r = l && Date.now() > a;
    if (re(l), Z(r), !r) {
      const u = ni(C);
      ee.current = u, O(u), V(
        (s) => {
          var L;
          return u.sections.some((p) => p.id === s) ? s : ((L = u.sections[0]) == null ? void 0 : L.id) || "";
        }
      );
    }
  }, [C, h, H]);
  en(() => {
    Si();
    const i = () => void Si(), n = () => {
      U.current && H();
    }, a = () => {
      document.visibilityState === "hidden" && U.current && H();
    };
    return window.addEventListener("logos:infovault-updated", i), window.addEventListener("beforeunload", n), document.addEventListener("visibilitychange", a), () => {
      window.removeEventListener("logos:infovault-updated", i), window.removeEventListener("beforeunload", n), document.removeEventListener("visibilitychange", a), U.current && H(Fe.current, Be.current), E.current && (window.clearTimeout(E.current), E.current = null);
    };
  }, [Si, H]);
  const J = ei(
    (i, n = !1) => {
      const a = ee.current, r = { ...typeof i == "function" ? i(a) : i, updated_at: (/* @__PURE__ */ new Date()).toISOString() };
      if (ee.current = r, U.current = !0, O(r), !ci(Fe.current, r) && !Je.current && (Je.current = !0, S.toast(c("本地缓存已满，建议清理过大图片或登录后云端同步", "Local storage full — remove oversized images or sign in"), "warn")), !Be.current) {
        U.current = !1;
        return;
      }
      if (E.current && (window.clearTimeout(E.current), E.current = null), n) {
        H();
        return;
      }
      E.current = window.setTimeout(() => {
        E.current = null, H();
      }, 950);
    },
    [S, c, H]
  ), Wi = async (i, n) => {
    if (!n) {
      S.toast(c("内容为空", "Field is empty"), "warn");
      return;
    }
    await Tn(n) ? (Bi(i), S.toast(c("已复制", "Copied"), "info"), window.setTimeout(() => Bi((l) => l === i ? "" : l), 1400)) : S.toast(c("复制失败，请手动选中复制", "Copy failed"), "error");
  }, xo = async (i) => {
    if (i == null || i.preventDefault(), !!fe.trim()) {
      Ge(!0);
      try {
        if (h) {
          const n = await ce.unlockInfoVault(fe);
          if (Z(!!n.locked), re(!!n.has_password), n.data) {
            const a = Co(n.data);
            O(a), ci(C, a);
          }
        } else {
          const n = localStorage.getItem(ge(C)) || "";
          if (await ai(fe.trim()) !== n) throw new Error(c("密码不正确", "Wrong password"));
          localStorage.setItem(He(C), String(Date.now() + 3600 * 1e3)), Z(!1), O(ni(C));
        }
        qi("");
      } catch (n) {
        S.toast((n == null ? void 0 : n.message) || c("解锁失败", "Unlock failed"), "error");
      } finally {
        Ge(!1);
      }
    }
  }, Eo = async () => {
    U.current && await H(), h ? await ce.lockInfoVault() : localStorage.removeItem(He(C)), Z(!0);
  }, _o = async () => {
    Ge(!0);
    try {
      if (me === "set") {
        if (Xe.trim().length < 4) {
          S.toast(c("密码长度至少 4 位", "Password must be at least 4 characters"), "warn");
          return;
        }
        if (h) {
          const i = await ce.setInfoVaultPassword(we, Xe);
          re(!!i.has_password), Z(!!i.locked);
        } else {
          if (ri && await ai(we.trim()) !== (localStorage.getItem(ge(C)) || ""))
            throw new Error(c("原密码不正确", "Current password incorrect"));
          const i = await ai(Xe.trim());
          localStorage.setItem(ge(C), i), localStorage.setItem(He(C), String(Date.now() + 3600 * 1e3)), re(!0), Z(!1);
        }
        S.toast(c("信息匣密码已设置（解锁后 1 小时免密）", "InfoVault password saved"), "info");
      } else if (me === "remove") {
        if (h) {
          const i = await ce.removeInfoVaultPassword(we);
          re(!!i.has_password), Z(!1);
        } else {
          if (await ai(we.trim()) !== (localStorage.getItem(ge(C)) || ""))
            throw new Error(c("原密码不正确", "Current password incorrect"));
          localStorage.removeItem(ge(C)), localStorage.removeItem(He(C)), re(!1), Z(!1);
        }
        S.toast(c("已移除信息匣密码", "Password removed"), "info");
      }
      Le(null), We(""), Ke("");
    } catch (i) {
      S.toast((i == null ? void 0 : i.message) || c("操作失败", "Operation failed"), "error");
    } finally {
      Ge(!1);
    }
  }, I = eo(
    () => w.sections.find((i) => i.id === $) || w.sections[0],
    [w.sections, $]
  ), Xi = eo(() => {
    const i = Se.trim().toLowerCase();
    return ((I == null ? void 0 : I.items) || []).filter((a) => Y && !a.tags.includes(Y) ? !1 : i ? [
      a.title,
      a.subtitle || "",
      a.notes || "",
      ...a.tags,
      ...a.fields.map((r) => `${r.label} ${r.sensitive ? "" : Pi(r).join(" ")}`)
    ].join(" ").toLowerCase().includes(i) : !0);
  }, [I, Y, Se]), T = ei((i, n, a = !1) => {
    J((l) => ({
      ...l,
      sections: l.sections.map((r) => r.id === i ? n(r) : r)
    }), a);
  }, [J]), fi = (i, n, a, l) => {
    T(i, (r) => ({
      ...r,
      items: r.items.map(
        (u) => u.id === n ? {
          ...u,
          attachments: [...u.attachments, { id: R("att"), name: l, url: a, kind: "image" }]
        } : u
      )
    }), !0);
  }, zo = (i, n) => {
    const a = {
      id: R("preset"),
      name: n.title.trim() || c("自定义预设", "Custom Preset"),
      subtitle: n.subtitle || "",
      section_kind: i.kind,
      tags: [...n.tags || []],
      fields: n.fields.map((l) => ({
        label: l.label,
        field_type: l.field_type || "text",
        sensitive: !!l.sensitive,
        resume_key: l.resume_key || ""
      }))
    };
    J((l) => ({
      ...l,
      presets: [...l.presets || ho(), a]
    }), !0), S.toast(c(`已将「${a.name}」保存为预设条目`, `Saved "${a.name}" as a preset`), "success");
  }, Ki = async (i, n, a) => {
    if (Ue) {
      S.toast(c("离线版暂不支持云端 AI 识图填表", "AI image extraction requires online mode"), "warn");
      return;
    }
    const l = ee.current.sections.find((s) => s.id === i), r = l == null ? void 0 : l.items.find((s) => s.id === n);
    if (!r || !a) return;
    const u = r.fields.map((s) => s.label).filter(Boolean);
    Ei(n);
    try {
      const s = C === "guest" ? "" : C, L = yn(null, s), p = Dn(null, s), v = L.diagram_vision || L.assistant, y = (v != null && v.profile_id ? p.find((oe) => oe.id === v.profile_id) : void 0) || Bn(p), ue = "请从证件/卡片/证书照片中准确识别关键文字，严格按每行「字段名: 识别值」格式输出，不要额外解释。" + (u.length ? `优先匹配这些字段名：${u.join("、")}。` : ""), se = await ce.recognizeHandwriting(a, "text", {
        profile_id: (v == null ? void 0 : v.profile_id) || (y == null ? void 0 : y.id),
        model: (v == null ? void 0 : v.model) || (y == null ? void 0 : y.model),
        provider: y == null ? void 0 : y.provider,
        base_url: y == null ? void 0 : y.base_url,
        api_key: y != null && y.api_key && !y.api_key.includes("****") ? y.api_key : void 0,
        context_hint: ue
      }), W = `${se.text || ""}
${se.markdown || ""}`.trim();
      if (!W) {
        S.toast(c("未从图片中识别到有效文字", "No text detected in image"), "warn");
        return;
      }
      const ie = /* @__PURE__ */ new Map();
      for (const oe of W.split(/\r?\n/)) {
        const D = /^\s*[-*]?\s*\**([^:：\n]{1,18})\**\s*[:：]\s*(.+?)\s*$/.exec(oe);
        if (D) {
          const X = D[1].trim().toLowerCase(), N = D[2].replace(/\*\*/g, "").trim();
          X && N && !ie.has(X) && ie.set(X, N);
        }
      }
      const Te = /\b(\d{17}[\dXx])\b/.exec(W), Re = /\b(\d{4}[\s-]?\d{4}[\s-]?\d{4}[\s-]?\d{4}(?:[\s-]?\d{1,3})?)\b/.exec(W), f = W.match(/\d{4}[年./-]\d{1,2}[月./-]\d{1,2}日?/g) || [], k = /\b[\w.+-]+@[\w-]+\.[\w.-]+\b/.exec(W), b = new RegExp("(?<!\\d)(1[3-9]\\d{9})(?!\\d)").exec(W);
      let P = 0;
      const jo = (oe) => {
        const D = oe.trim().toLowerCase();
        for (const [X, N] of ie.entries())
          if (X === D || X.includes(D) || D.includes(X)) return N;
        return (D.includes("身份证") || D.includes("证件号")) && Te ? Te[1] : D.includes("卡号") && Re ? Re[1].replace(/\s+/g, "") : (D.includes("日期") || D.includes("时间") || D.includes("出生")) && f.length > 0 ? f[0] || "" : D.includes("邮箱") && k ? k[0] : (D.includes("手机") || D.includes("电话")) && b ? b[1] : "";
      };
      T(i, (oe) => ({
        ...oe,
        items: oe.items.map((D) => {
          if (D.id !== n) return D;
          const X = D.fields.map((N) => {
            const qe = jo(N.label);
            if (!qe) return N;
            const Yi = Pi(N).filter((Yo) => Yo.trim());
            return Yi.includes(qe) ? N : (P += 1, go(N, [...Yi, qe]));
          });
          return P === 0 && ie.size > 0 && ie.forEach((N, qe) => {
            P += 1, X.push({ id: R("fld"), label: qe, value: N, values: [N], field_type: "text" });
          }), { ...D, fields: X };
        })
      }), !0), P > 0 ? S.toast(c(`AI 已自动填入 ${P} 个字段`, `AI auto-filled ${P} fields`), "success") : S.toast(c("识别完成，但未匹配到可填入字段，请核对图片清晰度", "Recognized text, no matching fields found"), "warn");
    } catch (s) {
      S.toast((s == null ? void 0 : s.message) || c("AI 识图填表失败", "AI extraction failed"), "error");
    } finally {
      Ei("");
    }
  }, Vo = (i, n) => {
    var l;
    Ni({ url: i, name: n }), le(1);
    const a = typeof window < "u" && (window.innerWidth <= 900 || /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent));
    if (si(a && window.innerHeight > window.innerWidth), a)
      try {
        const r = document.documentElement, u = (l = r.requestFullscreen) == null ? void 0 : l.call(r);
        Promise.resolve(u).then(() => {
          var s, L;
          return (L = (s = screen.orientation) == null ? void 0 : s.lock) == null ? void 0 : L.call(s, "landscape");
        }).catch(() => {
        });
      } catch {
      }
  }, $i = () => {
    var i, n, a;
    Ni(null), le(1), si(!1);
    try {
      (n = (i = screen.orientation) == null ? void 0 : i.unlock) == null || n.call(i), document.fullscreenElement && ((a = document.exitFullscreen) == null || a.call(document).catch(() => {
      }));
    } catch {
    }
  }, Go = async (i, n) => {
    if (Gi.current = { secId: i, itemId: n }, Rn()) {
      if (Ii.current) return;
      Ii.current = !0;
      try {
        const a = await qn(c("选择图片", "Select image"));
        if (a != null && a.cancelled) return;
        if (a != null && a.error) {
          S.toast(String(a.error), "warn");
          return;
        }
        typeof (a == null ? void 0 : a.dataUrl) == "string" && a.dataUrl && fi(i, n, a.dataUrl, a.filename || "photo.jpg");
      } catch (a) {
        S.toast((a == null ? void 0 : a.message) || c("打开图片选择器失败", "Failed to pick image"), "error");
      } finally {
        Ii.current = !1;
      }
      return;
    }
    Qe.current && (Qe.current.value = "", Qe.current.click());
  }, Wo = (i) => {
    const n = Gi.current;
    if (!i || !i.length || !n) return;
    const a = i[0];
    if (a.size > 5 * 1024 * 1024) {
      S.toast(c("图片请控制在 5MB 以内", "Image must be <= 5MB"), "warn");
      return;
    }
    const l = new FileReader();
    l.onload = () => {
      const r = typeof l.result == "string" ? l.result : "";
      r && fi(n.secId, n.itemId, r, a.name || "photo.jpg");
    }, l.readAsDataURL(a);
  }, mi = (i, n, a, l) => {
    a === l || a < 0 || l < 0 || T(i, (r) => ({
      ...r,
      items: r.items.map((u) => {
        if (u.id !== n || l >= u.fields.length) return u;
        const s = [...u.fields], [L] = s.splice(a, 1);
        return s.splice(l, 0, L), { ...u, fields: s };
      })
    }));
  }, Zi = async (i, n, a) => {
    const l = a.live_api;
    if (!l || !l.endpoint.trim()) {
      S.toast(c("请先在编辑模式下配置接口地址", "Configure API endpoint in Edit mode first"), "warn");
      return;
    }
    const r = `${n}:${a.id}`;
    Ri(r);
    try {
      let u = "";
      if (!Ue)
        u = (await ce.queryInfoVaultLiveAPI({
          endpoint: l.endpoint.trim(),
          method: l.method || "GET",
          auth_token: l.auth_token || "",
          json_path: l.json_path || ""
        })).value || "";
      else {
        const p = await (await fetch(l.endpoint.trim(), {
          method: l.method || "GET",
          headers: l.auth_token ? { Authorization: l.auth_token.includes(" ") ? l.auth_token : `Bearer ${l.auth_token}` } : void 0
        })).json();
        u = On(p, l.json_path || "");
      }
      const s = io();
      T(i, (L) => ({
        ...L,
        items: L.items.map(
          (p) => p.id === n ? {
            ...p,
            fields: p.fields.map(
              (v) => v.id === a.id ? { ...v, value: u, values: [u], live_api: { ...l, last_result: u, last_fetched_at: s } } : v
            )
          } : p
        )
      })), S.toast(c("即时接口查询成功", "Live API updated"), "info");
    } catch (u) {
      S.toast((u == null ? void 0 : u.message) || c("即时接口查询失败", "Live API failed"), "error");
    } finally {
      Ri("");
    }
  }, Xo = () => {
    if (!I) return;
    const i = bi(I, Ae, "cobalt");
    he({
      dataUrl: i,
      filename: `${I.title}_信息卡片.png`,
      section: I,
      includeSensitive: Ae,
      themeStyle: "cobalt"
    }), Ie(!1);
  }, Ko = async () => {
    if (G)
      try {
        const i = await so(G.dataUrl, G.filename);
        if (i.cancelled) return;
        S.toast(
          i.savedPath ? c(`信息卡片已保存至：${i.savedPath}`, `Card saved to: ${i.savedPath}`) : c("已保存信息卡片 PNG", "Saved card PNG"),
          "success"
        );
      } catch (i) {
        S.toast((i == null ? void 0 : i.message) || c("保存卡片失败", "Failed to save card"), "error");
      }
  }, $o = async () => {
    if (!I) return;
    const i = po(I, Ae);
    if (Q)
      await Q(`信息匣 · ${I.title}`, i), S.toast(c("已导出单栏为知识库文档", "Exported section to KB doc"), "info");
    else {
      const n = await Lo(i, `${I.title}.md`, "text/markdown;charset=utf-8");
      n.cancelled || S.toast(
        n.savedPath ? c(`已保存至：${n.savedPath}`, `Saved to: ${n.savedPath}`) : c("已导出 Markdown 文档", "Exported Markdown doc"),
        "success"
      );
    }
    Ie(!1);
  }, Zo = async () => {
    const i = [
      "# 知明 Logos · 信息匣档案汇编",
      `> 导出时间：${io()} · 共 ${w.sections.length} 个分栏`,
      "",
      ...w.sections.map((a) => po(a, Ae))
    ].join(`
---

`), n = await Lo(
      i,
      `信息匣全集_${cn()}.md`,
      "text/markdown;charset=utf-8"
    );
    Q && await Q("信息匣全集汇编", i), n.cancelled || S.toast(
      n.savedPath ? c(`书籍汇编已保存至：${n.savedPath}`, `Book Markdown saved to: ${n.savedPath}`) : c("已导出全部信息汇编书籍 Markdown", "Exported all sections as book Markdown"),
      "success"
    ), Ie(!1);
  }, Jo = () => {
    const i = di.trim();
    if (!i) return;
    const n = R("sec"), a = {
      id: n,
      title: i,
      kind: Pe,
      icon: Pe === "personal" ? "user" : Pe === "cards" ? "card" : Pe === "certs" ? "award" : "folder",
      items: []
    };
    J({ ...w, sections: [...w.sections, a] }), V(n), Oi(""), Ui("custom"), ke(!1), K("edit");
  }, Qo = async (i) => {
    var l;
    if (w.sections.length <= 1) {
      S.toast(c("至少保留一个分栏", "Keep at least one section"), "warn");
      return;
    }
    if (!await S.confirm({
      title: c("删除分栏", "Delete Section"),
      message: c(`确定删除分栏「${i.title}」及其全部条目吗？`, `Delete section "${i.title}" and all its items?`),
      danger: !0
    })) return;
    const a = w.sections.filter((r) => r.id !== i.id);
    J({ ...w, sections: a }), V(((l = a[0]) == null ? void 0 : l.id) || "");
  }, Ji = (i) => {
    const n = i.kind === "cards" ? [
      { id: R("fld"), label: "证件/卡号", value: "", field_type: "phone", sensitive: !0 },
      { id: R("fld"), label: "持卡人/姓名", value: "", field_type: "text", resume_key: "name" },
      { id: R("fld"), label: "有效期", value: "", field_type: "date" }
    ] : i.kind === "certs" ? [
      { id: R("fld"), label: "证书/奖项名称", value: "", field_type: "text" },
      { id: R("fld"), label: "颁发机构", value: "", field_type: "text" },
      { id: R("fld"), label: "获得时间", value: "", field_type: "date" },
      { id: R("fld"), label: "编号/链接", value: "", field_type: "url" }
    ] : [{ id: R("fld"), label: "字段名称", value: "", field_type: "text" }], a = {
      id: R("item"),
      title: i.kind === "cards" ? c("新卡片/证件", "New Card / ID") : i.kind === "certs" ? c("新证书/奖项", "New Certificate") : c("新信息条目", "New Entry"),
      subtitle: "",
      tags: Y ? [Y] : [],
      fields: n,
      attachments: [],
      notes: "",
      updated_at: (/* @__PURE__ */ new Date()).toISOString()
    };
    T(i.id, (l) => ({ ...l, items: [...l.items, a] })), K("edit");
  };
  return Ro ? /* @__PURE__ */ o("div", { className: "infovault-lock-screen", children: /* @__PURE__ */ t("div", { className: "infovault-lock-card", children: [
    /* @__PURE__ */ o("div", { className: "infovault-lock-icon", children: /* @__PURE__ */ o(ro, { size: 28 }) }),
    /* @__PURE__ */ o("h3", { children: c("信息匣已锁定", "InfoVault Locked") }),
    /* @__PURE__ */ o("p", { children: c("输入密码以浏览或编辑您的个人信息、证件卡片与证书奖项。解锁后 1 小时内免密。", "Enter your password to access saved records.") }),
    /* @__PURE__ */ t("form", { onSubmit: (i) => void xo(i), style: { display: "flex", flexDirection: "column", gap: 10, width: "100%" }, children: [
      /* @__PURE__ */ o("input", { type: "password", className: "input", placeholder: c("请输入信息匣密码", "Password"), value: fe, onChange: (i) => qi(i.target.value), autoFocus: !0 }),
      /* @__PURE__ */ t("button", { type: "submit", className: "btn btn-primary", disabled: Ve || !fe.trim(), children: [
        /* @__PURE__ */ o(kn, { size: 14 }),
        " ",
        Ve ? c("验证中…", "Unlocking…") : c("解锁信息匣", "Unlock")
      ] })
    ] })
  ] }) }) : /* @__PURE__ */ t("div", { className: "infovault-root", children: [
    /* @__PURE__ */ o(
      "input",
      {
        ref: Qe,
        type: "file",
        accept: "image/*",
        style: { position: "fixed", left: -9999, top: -9999, width: 1, height: 1, opacity: 0, pointerEvents: "none" },
        onChange: (i) => {
          Wo(i.target.files), i.target.value = "";
        }
      }
    ),
    /* @__PURE__ */ t("div", { className: "infovault-toolbar", children: [
      /* @__PURE__ */ t("div", { className: "infovault-mode-toggle", children: [
        /* @__PURE__ */ t("button", { type: "button", className: `btn btn-sm ${A === "browse" ? "btn-primary" : "btn-ghost"}`, onClick: () => {
          U.current && H(), K("browse");
        }, children: [
          /* @__PURE__ */ o(Oe, { size: 13 }),
          " ",
          c("浏览", "Browse")
        ] }),
        /* @__PURE__ */ t("button", { type: "button", className: `btn btn-sm ${A === "edit" ? "btn-primary" : "btn-ghost"}`, onClick: () => K("edit"), children: [
          /* @__PURE__ */ o(co, { size: 13 }),
          " ",
          c("编辑", "Edit")
        ] })
      ] }),
      /* @__PURE__ */ t("div", { style: { position: "relative", flex: "1 1 160px", minWidth: 130 }, children: [
        /* @__PURE__ */ o(Sn, { size: 13, style: { position: "absolute", left: 9, top: "50%", transform: "translateY(-50%)", color: "var(--text-faint)" } }),
        /* @__PURE__ */ o("input", { className: "input", style: { paddingLeft: 28, height: 30, fontSize: 12.5 }, placeholder: c("搜索信息、卡号或标签…", "Search records..."), value: Se, onChange: (i) => Mo(i.target.value) })
      ] }),
      /* @__PURE__ */ t("div", { style: { display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center" }, children: [
        Mi && /* @__PURE__ */ o("span", { className: "badge", style: { fontSize: 11 }, children: c("保存中…", "Saving…") }),
        !Mi && _i && /* @__PURE__ */ o("button", { type: "button", className: "btn btn-sm badge-warn", style: { fontSize: 11 }, onClick: () => void H(), children: c("待同步·点击重试", "Unsynced · Retry") }),
        /* @__PURE__ */ t("button", { type: "button", className: "btn btn-sm", onClick: () => Ie(!0), children: [
          /* @__PURE__ */ o(wi, { size: 13 }),
          " ",
          c("导出", "Export")
        ] }),
        j && /* @__PURE__ */ t("button", { type: "button", className: "btn btn-sm", onClick: j, children: [
          /* @__PURE__ */ o(uo, { size: 13 }),
          " ",
          c("去格式化文档填充", "Fill Document")
        ] }),
        M && /* @__PURE__ */ t("button", { type: "button", className: "btn btn-sm", onClick: () => M(c("请读取我的信息匣内容，并帮我整理一份结构清晰的信息概览。", "Inspect my InfoVault and summarize.")), children: [
          /* @__PURE__ */ o(fn, { size: 13 }),
          " ",
          c("助手协作", "Ask AI")
        ] }),
        ri ? /* @__PURE__ */ t(Ye, { children: [
          /* @__PURE__ */ t("button", { type: "button", className: "btn btn-sm", onClick: () => void Eo(), children: [
            /* @__PURE__ */ o(ro, { size: 13 }),
            " ",
            c("锁定", "Lock")
          ] }),
          /* @__PURE__ */ t("button", { type: "button", className: "btn btn-sm", onClick: () => {
            We(""), Ke(""), Le("remove");
          }, children: [
            /* @__PURE__ */ o(to, { size: 13 }),
            " ",
            c("移除密码", "Remove PW")
          ] })
        ] }) : /* @__PURE__ */ t("button", { type: "button", className: "btn btn-sm", onClick: () => {
          We(""), Ke(""), Le("set");
        }, children: [
          /* @__PURE__ */ o(to, { size: 13 }),
          " ",
          c("设置密码", "Set PW")
        ] })
      ] })
    ] }),
    /* @__PURE__ */ t("div", { className: "infovault-sections-bar", children: [
      w.sections.map((i) => {
        const n = (I == null ? void 0 : I.id) === i.id;
        return /* @__PURE__ */ t("button", { type: "button", className: `infovault-sec-tab ${n ? "active" : ""}`, onClick: () => V(i.id), children: [
          En(i.kind),
          /* @__PURE__ */ o("span", { children: i.title }),
          /* @__PURE__ */ o("span", { className: "infovault-sec-count", children: i.items.length })
        ] }, i.id);
      }),
      /* @__PURE__ */ t("button", { type: "button", className: "infovault-sec-tab infovault-sec-add", onClick: () => ke(!0), children: [
        /* @__PURE__ */ o(In, { size: 14 }),
        " ",
        c("新增分栏", "New Section")
      ] })
    ] }),
    /* @__PURE__ */ t("div", { className: "infovault-tags-bar", children: [
      /* @__PURE__ */ t("button", { type: "button", className: `infovault-tag-chip ${Y ? "" : "active"}`, onClick: () => _e(""), children: [
        /* @__PURE__ */ o(wn, { size: 11 }),
        " ",
        c("全部", "All")
      ] }),
      w.tags_library.map((i) => /* @__PURE__ */ t("span", { className: `infovault-tag-chip ${Y === i ? "active" : ""}`, children: [
        /* @__PURE__ */ o("button", { type: "button", className: "infovault-tag-btn", onClick: () => _e((n) => n === i ? "" : i), children: i }),
        A === "edit" && /* @__PURE__ */ o(
          "button",
          {
            type: "button",
            className: "infovault-tag-del",
            onClick: () => J({
              ...w,
              tags_library: w.tags_library.filter((n) => n !== i),
              sections: w.sections.map((n) => ({
                ...n,
                items: n.items.map((a) => ({ ...a, tags: a.tags.filter((l) => l !== i) }))
              }))
            }),
            children: /* @__PURE__ */ o(_, { size: 10 })
          }
        )
      ] }, i)),
      A === "edit" && /* @__PURE__ */ t("span", { style: { display: "inline-flex", alignItems: "center", gap: 4 }, children: [
        /* @__PURE__ */ o(
          "input",
          {
            className: "input",
            style: { width: 88, height: 24, fontSize: 11.5, padding: "0 7px" },
            placeholder: c("新标签…", "New tag"),
            value: $e,
            onChange: (i) => li(i.target.value),
            onKeyDown: (i) => {
              if (i.key === "Enter" && $e.trim()) {
                i.preventDefault();
                const n = $e.trim();
                w.tags_library.includes(n) || J({ ...w, tags_library: [...w.tags_library, n] }), li("");
              }
            }
          }
        ),
        /* @__PURE__ */ o(
          "button",
          {
            type: "button",
            className: "btn btn-sm",
            style: { height: 24, padding: "0 7px" },
            onClick: () => {
              const i = $e.trim();
              i && (w.tags_library.includes(i) || J({ ...w, tags_library: [...w.tags_library, i] }), li(""));
            },
            children: /* @__PURE__ */ o(ne, { size: 12 })
          }
        )
      ] })
    ] }),
    I && /* @__PURE__ */ t("div", { className: "infovault-body", children: [
      A === "edit" && /* @__PURE__ */ t("div", { className: "infovault-sec-edit-row", children: [
        /* @__PURE__ */ o("input", { className: "input", style: { maxWidth: 220, height: 30, fontSize: 13 }, value: I.title, onChange: (i) => T(I.id, (n) => ({ ...n, title: i.target.value })) }),
        /* @__PURE__ */ t(Ne, { className: "select", style: { width: "auto", minWidth: 120, height: 30, fontSize: 12.5 }, value: I.kind, onChange: (i) => T(I.id, (n) => ({ ...n, kind: i.target.value })), children: [
          /* @__PURE__ */ o("option", { value: "personal", children: c("个人信息", "Personal") }),
          /* @__PURE__ */ o("option", { value: "cards", children: c("卡片与证件", "Cards & IDs") }),
          /* @__PURE__ */ o("option", { value: "certs", children: c("证书与奖项", "Certificates") }),
          /* @__PURE__ */ o("option", { value: "custom", children: c("自定义分栏", "Custom") })
        ] }),
        /* @__PURE__ */ t("button", { type: "button", className: "btn btn-sm", onClick: () => {
          Ze(null), De(!0);
        }, children: [
          /* @__PURE__ */ o(ne, { size: 13 }),
          " ",
          c("预设条目", "Presets")
        ] }),
        /* @__PURE__ */ t("button", { type: "button", className: "btn btn-sm btn-primary", onClick: () => Ji(I), children: [
          /* @__PURE__ */ o(ne, { size: 13 }),
          " ",
          c("新增条目", "Add Entry")
        ] }),
        /* @__PURE__ */ t("button", { type: "button", className: "btn btn-sm btn-danger", style: { marginLeft: "auto" }, onClick: () => void Qo(I), children: [
          /* @__PURE__ */ o(ki, { size: 13 }),
          " ",
          c("删除分栏", "Delete Section")
        ] })
      ] }),
      Xi.length === 0 ? /* @__PURE__ */ t("div", { className: "infovault-empty", children: [
        /* @__PURE__ */ o(ao, { size: 30, color: "var(--text-faint)" }),
        /* @__PURE__ */ o("div", { children: c("当前分栏暂无匹配条目", "No entries in this section") }),
        /* @__PURE__ */ t("button", { type: "button", className: "btn btn-sm btn-primary", onClick: () => Ji(I), children: [
          /* @__PURE__ */ o(ne, { size: 13 }),
          " ",
          c("新建条目", "Add Entry")
        ] })
      ] }) : /* @__PURE__ */ o("div", { className: "infovault-grid", children: Xi.map((i) => /* @__PURE__ */ t("div", { className: "infovault-card", children: [
        /* @__PURE__ */ t("div", { className: "infovault-card-head", children: [
          A === "edit" ? /* @__PURE__ */ t("div", { style: { display: "flex", flexDirection: "column", gap: 5, flex: 1, minWidth: 0 }, children: [
            /* @__PURE__ */ o("input", { className: "input", style: { height: 28, fontWeight: 600, fontSize: 13 }, value: i.title, onChange: (n) => T(I.id, (a) => ({ ...a, items: a.items.map((l) => l.id === i.id ? { ...l, title: n.target.value } : l) })) }),
            /* @__PURE__ */ o("input", { className: "input", style: { height: 26, fontSize: 12 }, value: i.subtitle || "", placeholder: c("副标题/说明", "Subtitle"), onChange: (n) => T(I.id, (a) => ({ ...a, items: a.items.map((l) => l.id === i.id ? { ...l, subtitle: n.target.value } : l) })) })
          ] }) : /* @__PURE__ */ t("div", { style: { minWidth: 0, flex: 1 }, children: [
            /* @__PURE__ */ o("div", { className: "infovault-card-title", children: i.title }),
            i.subtitle && /* @__PURE__ */ o("div", { className: "infovault-card-sub", children: i.subtitle })
          ] }),
          A === "edit" && /* @__PURE__ */ t("div", { style: { display: "inline-flex", gap: 4, flexShrink: 0 }, children: [
            /* @__PURE__ */ o(
              "button",
              {
                type: "button",
                className: "btn btn-sm btn-icon",
                title: c("将此条目保存为预设条目", "Save entry as preset"),
                onClick: () => zo(I, i),
                children: /* @__PURE__ */ o(ln, { size: 13 })
              }
            ),
            /* @__PURE__ */ o("button", { type: "button", className: "btn btn-sm btn-icon btn-danger", onClick: () => T(I.id, (n) => ({ ...n, items: n.items.filter((a) => a.id !== i.id) })), children: /* @__PURE__ */ o(ki, { size: 13 }) })
          ] })
        ] }),
        (i.attachments.length > 0 || A === "edit") && /* @__PURE__ */ t("div", { className: "infovault-att-row", children: [
          i.attachments.map((n) => /* @__PURE__ */ t("div", { className: "infovault-att-thumb", style: { cursor: "zoom-in" }, children: [
            /* @__PURE__ */ o(
              "img",
              {
                src: n.url,
                alt: n.name,
                title: c("点击查看大图（移动端自动横屏全图）", "Click to view fullscreen"),
                onClick: () => Vo(n.url, n.name)
              }
            ),
            A === "edit" && !Ue && /* @__PURE__ */ o(
              "button",
              {
                type: "button",
                className: "infovault-att-ai",
                disabled: xi === i.id,
                title: c("AI 识图自动填入条目字段", "AI extract fields from image"),
                onClick: (a) => {
                  a.stopPropagation(), Ki(I.id, i.id, n.url);
                },
                children: xi === i.id ? /* @__PURE__ */ o(pn, { size: 10, className: "spin" }) : /* @__PURE__ */ o(mn, { size: 10 })
              }
            ),
            A === "edit" && /* @__PURE__ */ o(
              "button",
              {
                type: "button",
                className: "infovault-att-del",
                onClick: () => T(I.id, (a) => ({
                  ...a,
                  items: a.items.map(
                    (l) => l.id === i.id ? { ...l, attachments: l.attachments.filter((r) => r.id !== n.id) } : l
                  )
                })),
                children: /* @__PURE__ */ o(_, { size: 11 })
              }
            )
          ] }, n.id)),
          A === "edit" && /* @__PURE__ */ t(Ye, { children: [
            /* @__PURE__ */ t("button", { type: "button", className: "infovault-att-add", onClick: () => void Go(I.id, i.id), children: [
              /* @__PURE__ */ o(Cn, { size: 15 }),
              /* @__PURE__ */ o("span", { children: c("选择图片", "Pick Image") })
            ] }),
            te && /* @__PURE__ */ t("button", { type: "button", className: "infovault-att-add", onClick: () => ui({ secId: I.id, itemId: i.id, initialUrl: null, startCamera: !0 }), children: [
              /* @__PURE__ */ o(dn, { size: 15 }),
              /* @__PURE__ */ o("span", { children: c("拍摄扫描", "Scan") })
            ] })
          ] })
        ] }),
        /* @__PURE__ */ o("div", { className: "infovault-item-tags", children: A === "edit" ? w.tags_library.map((n) => {
          const a = i.tags.includes(n);
          return /* @__PURE__ */ o(
            "button",
            {
              type: "button",
              className: `infovault-tag-chip sm ${a ? "active" : ""}`,
              onClick: () => T(I.id, (l) => ({
                ...l,
                items: l.items.map(
                  (r) => r.id === i.id ? { ...r, tags: a ? r.tags.filter((u) => u !== n) : [...r.tags, n] } : r
                )
              })),
              children: n
            },
            n
          );
        }) : i.tags.map((n) => /* @__PURE__ */ o("span", { className: "badge", style: { fontSize: 10.5 }, children: n }, n)) }),
        /* @__PURE__ */ t("div", { className: "infovault-fields", children: [
          i.fields.map((n, a) => {
            var ue, se, W, ie, Te, Re;
            const l = `${i.id}:${n.id}`, r = n.field_type || "text", u = Pi(n), s = ti(n), L = !n.sensitive || !!To[l], p = (f) => T(I.id, (k) => ({
              ...k,
              items: k.items.map(
                (b) => b.id === i.id ? { ...b, fields: b.fields.map((P) => P.id === n.id ? { ...P, ...f } : P) } : b
              )
            })), v = (f) => T(I.id, (k) => ({
              ...k,
              items: k.items.map(
                (b) => b.id === i.id ? { ...b, fields: b.fields.map((P) => P.id === n.id ? go(P, f) : P) } : b
              )
            })), y = r === "date" ? "date" : r === "number" || r === "currency" ? "number" : r === "email" ? "email" : r === "url" ? "url" : r === "phone" ? "tel" : "text";
            return A === "edit" ? /* @__PURE__ */ t(
              "div",
              {
                className: "infovault-field-edit-card",
                draggable: !0,
                onDragStart: () => Hi({ itemId: i.id, index: a }),
                onDragOver: (f) => {
                  ve && ve.itemId === i.id && f.preventDefault();
                },
                onDrop: () => {
                  ve && ve.itemId === i.id && mi(I.id, i.id, ve.index, a), Hi(null);
                },
                children: [
                  /* @__PURE__ */ t("div", { className: "infovault-field-edit", children: [
                    /* @__PURE__ */ o("span", { className: "infovault-drag-handle", title: c("拖动排序", "Drag to reorder"), children: /* @__PURE__ */ o(hn, { size: 13 }) }),
                    /* @__PURE__ */ o("input", { className: "input", style: { width: 96, height: 28, fontSize: 12 }, value: n.label, placeholder: c("字段名", "Label"), onChange: (f) => p({ label: f.target.value }) }),
                    /* @__PURE__ */ o(
                      Ne,
                      {
                        className: "select",
                        style: { width: 96, height: 28, fontSize: 11.5 },
                        value: r,
                        onChange: (f) => {
                          const k = f.target.value;
                          p({
                            field_type: k,
                            ...k === "live_api" && !n.live_api ? { live_api: { preset: "wise", endpoint: oi.wise.endpoint, method: "GET", json_path: oi.wise.jsonPath } } : {}
                          });
                        },
                        children: Io.map((f) => /* @__PURE__ */ o("option", { value: f.value, children: c(f.zh, f.en) }, f.value))
                      }
                    ),
                    r !== "live_api" && /* @__PURE__ */ o(
                      "button",
                      {
                        type: "button",
                        className: "btn btn-sm btn-icon",
                        title: c("添加值", "Add Value"),
                        "aria-label": c("添加值", "Add Value"),
                        onClick: () => v([...u, ""]),
                        children: /* @__PURE__ */ o(ne, { size: 12 })
                      }
                    ),
                    /* @__PURE__ */ o("button", { type: "button", className: "btn btn-sm btn-icon", disabled: a === 0, onClick: () => mi(I.id, i.id, a, a - 1), title: c("上移", "Move Up"), children: /* @__PURE__ */ o(tn, { size: 11 }) }),
                    /* @__PURE__ */ o("button", { type: "button", className: "btn btn-sm btn-icon", disabled: a === i.fields.length - 1, onClick: () => mi(I.id, i.id, a, a + 1), title: c("下移", "Move Down"), children: /* @__PURE__ */ o(an, { size: 11 }) }),
                    /* @__PURE__ */ o("button", { type: "button", className: `btn btn-sm btn-icon ${n.sensitive ? "btn-primary" : ""}`, title: c("切换敏感掩码", "Mask"), onClick: () => p({ sensitive: !n.sensitive }), children: n.sensitive ? /* @__PURE__ */ o(ii, { size: 12 }) : /* @__PURE__ */ o(Oe, { size: 12 }) }),
                    /* @__PURE__ */ o("button", { type: "button", className: "btn btn-sm btn-icon", title: c("删除", "Delete"), onClick: () => T(I.id, (f) => ({ ...f, items: f.items.map((k) => k.id === i.id ? { ...k, fields: k.fields.filter((b) => b.id !== n.id) } : k) })), children: /* @__PURE__ */ o(_, { size: 12 }) })
                  ] }),
                  r === "live_api" ? /* @__PURE__ */ t("div", { className: "infovault-live-api-box", children: [
                    /* @__PURE__ */ t(
                      Ne,
                      {
                        className: "select",
                        style: { height: 28, fontSize: 12 },
                        value: ((ue = n.live_api) == null ? void 0 : ue.preset) || "custom",
                        onChange: (f) => {
                          var P;
                          const k = f.target.value, b = oi[k];
                          p({
                            live_api: {
                              preset: k,
                              endpoint: b.endpoint,
                              method: b.method,
                              json_path: b.jsonPath,
                              auth_token: ((P = n.live_api) == null ? void 0 : P.auth_token) || ""
                            }
                          });
                        },
                        children: [
                          /* @__PURE__ */ o("option", { value: "wise", children: "Wise API" }),
                          /* @__PURE__ */ o("option", { value: "paypal", children: "PayPal API" }),
                          /* @__PURE__ */ o("option", { value: "stripe", children: "Stripe API" }),
                          /* @__PURE__ */ o("option", { value: "custom", children: c("自定义 JSON 接口", "Custom JSON API") })
                        ]
                      }
                    ),
                    /* @__PURE__ */ o("input", { className: "input mono", style: { height: 28, fontSize: 11.5 }, placeholder: "https://...", value: ((se = n.live_api) == null ? void 0 : se.endpoint) || "", onChange: (f) => p({ live_api: { ...n.live_api || { preset: "custom", endpoint: "" }, endpoint: f.target.value } }) }),
                    /* @__PURE__ */ o("input", { className: "input mono", style: { height: 28, fontSize: 11.5 }, placeholder: c("Bearer Token / API Key（可选，不记录日志）", "Bearer Token / API Key"), value: ((W = n.live_api) == null ? void 0 : W.auth_token) || "", onChange: (f) => p({ live_api: { ...n.live_api || { preset: "custom", endpoint: "" }, auth_token: f.target.value } }) }),
                    /* @__PURE__ */ t("div", { style: { display: "flex", gap: 6, alignItems: "center" }, children: [
                      /* @__PURE__ */ o("input", { className: "input mono", style: { height: 28, fontSize: 11.5, flex: 1 }, placeholder: c("JSON 提取路径，如 available.0.amount", "JSON path"), value: ((ie = n.live_api) == null ? void 0 : ie.json_path) || "", onChange: (f) => p({ live_api: { ...n.live_api || { preset: "custom", endpoint: "" }, json_path: f.target.value } }) }),
                      /* @__PURE__ */ t("button", { type: "button", className: "btn btn-sm btn-primary", disabled: ze === l, onClick: () => void Zi(I.id, i.id, n), children: [
                        /* @__PURE__ */ o(lo, { size: 12, className: ze === l ? "spin" : "" }),
                        " ",
                        c("测试查询", "Test")
                      ] })
                    ] }),
                    /* @__PURE__ */ o("div", { style: { fontSize: 11, color: "var(--text-faint)", lineHeight: 1.45 }, children: oi[((Te = n.live_api) == null ? void 0 : Te.preset) || "custom"].note })
                  ] }) : /* @__PURE__ */ o("div", { className: "infovault-field-vals-edit", children: u.map((f, k) => /* @__PURE__ */ t("div", { className: "infovault-field-val-edit-row", children: [
                    u.length > 1 && /* @__PURE__ */ t("span", { className: "infovault-val-idx", children: [
                      "#",
                      k + 1
                    ] }),
                    r === "multiline" ? /* @__PURE__ */ o(
                      "textarea",
                      {
                        className: "textarea",
                        rows: 2,
                        style: { fontSize: 12.5, flex: 1, minWidth: 0 },
                        value: f,
                        placeholder: c("输入多行内容", "Multiline content"),
                        onChange: (b) => {
                          const P = [...u];
                          P[k] = b.target.value, v(P);
                        }
                      }
                    ) : /* @__PURE__ */ o(
                      "input",
                      {
                        className: "input",
                        type: y,
                        step: r === "currency" ? "0.01" : void 0,
                        style: { height: 28, fontSize: 12.5, flex: 1, minWidth: 0 },
                        value: f,
                        placeholder: c("内容", "Value"),
                        onChange: (b) => {
                          const P = [...u];
                          P[k] = b.target.value, v(P);
                        }
                      }
                    ),
                    u.length > 1 && /* @__PURE__ */ o(
                      "button",
                      {
                        type: "button",
                        className: "btn btn-sm btn-icon",
                        title: c("删除值", "Remove Value"),
                        "aria-label": c("删除值", "Remove Value"),
                        onClick: () => v(u.filter((b, P) => P !== k)),
                        children: /* @__PURE__ */ o(_, { size: 11 })
                      }
                    )
                  ] }, `${n.id}_v_${k}`)) })
                ]
              },
              n.id
            ) : /* @__PURE__ */ t("div", { className: `infovault-field-row${s.length > 1 ? " is-multi" : ""}`, children: [
              /* @__PURE__ */ o("span", { className: "infovault-field-label", children: n.label }),
              s.length <= 1 ? /* @__PURE__ */ t(Ye, { children: [
                /* @__PURE__ */ t("span", { className: "infovault-field-val", children: [
                  s[0] ? L ? s[0] : "••••••••" : /* @__PURE__ */ o("em", { className: "infovault-empty-val", children: r === "live_api" ? c("点击右侧刷新查询", "Click refresh") : c("未填写", "Empty") }),
                  r === "live_api" && ((Re = n.live_api) == null ? void 0 : Re.last_fetched_at) && /* @__PURE__ */ o("span", { style: { fontSize: 10.5, color: "var(--text-faint)", marginLeft: 6 }, children: n.live_api.last_fetched_at })
                ] }),
                /* @__PURE__ */ t("div", { style: { display: "flex", gap: 4, flexShrink: 0 }, children: [
                  r === "live_api" && /* @__PURE__ */ o("button", { type: "button", className: "btn btn-sm btn-icon", disabled: ze === l, title: c("即时查询余额/接口", "Query Live API"), onClick: () => void Zi(I.id, i.id, n), children: /* @__PURE__ */ o(lo, { size: 12, className: ze === l ? "spin" : "" }) }),
                  n.sensitive && s[0] && /* @__PURE__ */ o("button", { type: "button", className: "btn btn-sm btn-icon", onClick: () => Di((f) => ({ ...f, [l]: !f[l] })), children: L ? /* @__PURE__ */ o(ii, { size: 12 }) : /* @__PURE__ */ o(Oe, { size: 12 }) }),
                  /* @__PURE__ */ o("button", { type: "button", className: "btn btn-sm btn-icon", disabled: !s[0], onClick: () => void Wi(l, s[0] || ""), children: Fi === l ? /* @__PURE__ */ o(oo, { size: 12, color: "var(--ok)" }) : /* @__PURE__ */ o(no, { size: 12 }) })
                ] })
              ] }) : /* @__PURE__ */ o("div", { className: "infovault-field-vals-list", children: s.map((f, k) => {
                const b = `${l}:${k}`;
                return /* @__PURE__ */ t("div", { className: "infovault-field-val-item", children: [
                  /* @__PURE__ */ o("span", { className: "infovault-field-val", children: L ? f : "••••••••" }),
                  /* @__PURE__ */ t("div", { style: { display: "flex", gap: 4, flexShrink: 0 }, children: [
                    k === 0 && n.sensitive && /* @__PURE__ */ o("button", { type: "button", className: "btn btn-sm btn-icon", onClick: () => Di((P) => ({ ...P, [l]: !P[l] })), children: L ? /* @__PURE__ */ o(ii, { size: 12 }) : /* @__PURE__ */ o(Oe, { size: 12 }) }),
                    /* @__PURE__ */ o("button", { type: "button", className: "btn btn-sm btn-icon", onClick: () => void Wi(b, f), title: c("复制", "Copy"), children: Fi === b ? /* @__PURE__ */ o(oo, { size: 12, color: "var(--ok)" }) : /* @__PURE__ */ o(no, { size: 12 }) })
                  ] })
                ] }, b);
              }) })
            ] }, n.id);
          }),
          A === "edit" && /* @__PURE__ */ t("button", { type: "button", className: "btn btn-sm", style: { alignSelf: "flex-start" }, onClick: () => T(I.id, (n) => ({ ...n, items: n.items.map((a) => a.id === i.id ? { ...a, fields: [...a.fields, { id: R("fld"), label: "", value: "", values: [""], field_type: "text" }] } : a) })), children: [
            /* @__PURE__ */ o(ne, { size: 12 }),
            " ",
            c("新增字段", "Add Field")
          ] })
        ] })
      ] }, i.id)) })
    ] }),
    Oo && /* @__PURE__ */ o("div", { className: "modal-backdrop", onClick: () => Ie(!1), children: /* @__PURE__ */ t("div", { className: "modal-card", style: { maxWidth: 410 }, onClick: (i) => i.stopPropagation(), children: [
      /* @__PURE__ */ t("div", { className: "modal-head", children: [
        /* @__PURE__ */ o("strong", { children: c("导出信息匣内容", "Export InfoVault") }),
        /* @__PURE__ */ o("button", { type: "button", className: "btn btn-sm btn-icon", onClick: () => Ie(!1), children: /* @__PURE__ */ o(_, { size: 14 }) })
      ] }),
      /* @__PURE__ */ t("div", { className: "modal-body", style: { display: "flex", flexDirection: "column", gap: 10 }, children: [
        /* @__PURE__ */ t("label", { style: { display: "flex", alignItems: "center", gap: 8, fontSize: 13, cursor: "pointer" }, children: [
          /* @__PURE__ */ o("input", { type: "checkbox", checked: Ae, onChange: (i) => Uo(i.target.checked) }),
          /* @__PURE__ */ o("span", { children: c("包含敏感掩码字段明文（默认脱敏）", "Include plaintext sensitive fields") })
        ] }),
        /* @__PURE__ */ t("button", { type: "button", className: "btn btn-primary", onClick: Xo, children: [
          /* @__PURE__ */ o(ao, { size: 14 }),
          " ",
          c(`预览并导出当前栏「${(I == null ? void 0 : I.title) || ""}」信息卡片 (PNG)`, "Preview & Export Section Card (PNG)")
        ] }),
        /* @__PURE__ */ t("button", { type: "button", className: "btn", onClick: () => void $o(), children: [
          /* @__PURE__ */ o(sn, { size: 14 }),
          " ",
          c(`导出当前栏「${(I == null ? void 0 : I.title) || ""}」为 Markdown 文档`, "Export Section as Doc")
        ] }),
        /* @__PURE__ */ t("button", { type: "button", className: "btn", onClick: () => void Zo(), children: [
          /* @__PURE__ */ o(uo, { size: 14 }),
          " ",
          c("导出全部分栏为书籍汇编 (.md)", "Export All as Book (.md)")
        ] })
      ] })
    ] }) }),
    G && /* @__PURE__ */ o("div", { className: "modal-backdrop", onClick: () => he(null), children: /* @__PURE__ */ t("div", { className: "modal-card iv-card-preview-modal", onClick: (i) => i.stopPropagation(), children: [
      /* @__PURE__ */ t("div", { className: "modal-head", children: [
        /* @__PURE__ */ o("strong", { children: c(`信息卡片预览 · ${G.section.title}`, `Card Preview · ${G.section.title}`) }),
        /* @__PURE__ */ o("button", { type: "button", className: "btn btn-sm btn-icon", onClick: () => he(null), children: /* @__PURE__ */ o(_, { size: 14 }) })
      ] }),
      /* @__PURE__ */ t("div", { className: "modal-body iv-card-preview-body", children: [
        /* @__PURE__ */ t("div", { className: "iv-card-preview-controls", children: [
          /* @__PURE__ */ o("div", { className: "iv-style-switch", children: [
            ["cobalt", c("钴蓝", "Cobalt")],
            ["slate", c("石板灰", "Slate")]
          ].map(([i, n]) => /* @__PURE__ */ o(
            "button",
            {
              type: "button",
              className: `btn btn-sm ${G.themeStyle === i ? "btn-primary" : "btn-ghost"}`,
              onClick: () => he(
                (a) => a ? {
                  ...a,
                  themeStyle: i,
                  dataUrl: bi(a.section, a.includeSensitive, i)
                } : null
              ),
              children: n
            },
            i
          )) }),
          /* @__PURE__ */ t("label", { style: { display: "inline-flex", alignItems: "center", gap: 6, fontSize: 12.5, cursor: "pointer" }, children: [
            /* @__PURE__ */ o(
              "input",
              {
                type: "checkbox",
                checked: G.includeSensitive,
                onChange: (i) => {
                  const n = i.target.checked;
                  he(
                    (a) => a ? {
                      ...a,
                      includeSensitive: n,
                      dataUrl: bi(a.section, n, a.themeStyle)
                    } : null
                  );
                }
              }
            ),
            /* @__PURE__ */ o("span", { children: c("显示敏感明文", "Show sensitive fields") })
          ] })
        ] }),
        /* @__PURE__ */ o("div", { className: "iv-card-preview-stage", children: /* @__PURE__ */ o("img", { src: G.dataUrl, alt: G.section.title, className: "iv-card-preview-img" }) })
      ] }),
      /* @__PURE__ */ t("div", { className: "modal-foot", children: [
        /* @__PURE__ */ o("button", { type: "button", className: "btn btn-sm", onClick: () => he(null), children: c("关闭", "Close") }),
        /* @__PURE__ */ t("button", { type: "button", className: "btn btn-sm btn-primary", onClick: () => void Ko(), children: [
          /* @__PURE__ */ o(wi, { size: 13 }),
          " ",
          c("保存 PNG", "Save PNG")
        ] })
      ] })
    ] }) }),
    be && /* @__PURE__ */ o(
      xn,
      {
        initialImageUrl: be.initialUrl,
        startWithCamera: be.startCamera,
        showAutoFillButton: !Ue,
        onConfirm: (i, n, a) => {
          const l = be.secId, r = be.itemId;
          fi(l, r, i, n), ui(null), a && Ki(l, r, i);
        },
        onClose: () => ui(null)
      }
    ),
    qo && /* @__PURE__ */ o("div", { className: "modal-backdrop", onClick: () => ke(!1), children: /* @__PURE__ */ t("div", { className: "modal-card", style: { maxWidth: 380 }, onClick: (i) => i.stopPropagation(), children: [
      /* @__PURE__ */ t("div", { className: "modal-head", children: [
        /* @__PURE__ */ o("strong", { children: c("新增信息匣分栏", "New Section") }),
        /* @__PURE__ */ o("button", { type: "button", className: "btn btn-sm btn-icon", onClick: () => ke(!1), children: /* @__PURE__ */ o(_, { size: 14 }) })
      ] }),
      /* @__PURE__ */ t("div", { className: "modal-body", style: { display: "flex", flexDirection: "column", gap: 10 }, children: [
        /* @__PURE__ */ o("input", { className: "input", placeholder: c("例如：常用地址、银行账户…", "Section title"), value: di, onChange: (i) => Oi(i.target.value), autoFocus: !0 }),
        /* @__PURE__ */ t(Ne, { className: "select", value: Pe, onChange: (i) => Ui(i.target.value), children: [
          /* @__PURE__ */ o("option", { value: "custom", children: c("自定义分栏", "Custom") }),
          /* @__PURE__ */ o("option", { value: "personal", children: c("个人信息", "Personal") }),
          /* @__PURE__ */ o("option", { value: "cards", children: c("卡片与证件", "Cards & IDs") }),
          /* @__PURE__ */ o("option", { value: "certs", children: c("证书与奖项", "Certificates") })
        ] })
      ] }),
      /* @__PURE__ */ t("div", { className: "modal-foot", children: [
        /* @__PURE__ */ o("button", { type: "button", className: "btn btn-sm", onClick: () => ke(!1), children: c("取消", "Cancel") }),
        /* @__PURE__ */ o("button", { type: "button", className: "btn btn-sm btn-primary", disabled: !di.trim(), onClick: Jo, children: c("创建", "Create") })
      ] })
    ] }) }),
    Ce && /* @__PURE__ */ o(
      "div",
      {
        className: "modal-backdrop",
        style: { padding: de ? 0 : void 0 },
        onClick: $i,
        children: /* @__PURE__ */ t(
          "div",
          {
            className: de ? "iv-lightbox-landscape" : "modal-card",
            style: de ? {
              position: "fixed",
              top: "50%",
              left: "50%",
              width: "100vh",
              height: "100vw",
              transform: "translate(-50%, -50%) rotate(90deg)",
              background: "#020617",
              display: "flex",
              flexDirection: "column",
              zIndex: 2510
            } : { width: "min(94vw, 940px)", maxHeight: "92vh", display: "flex", flexDirection: "column" },
            onClick: (i) => i.stopPropagation(),
            children: [
              /* @__PURE__ */ t(
                "div",
                {
                  className: "modal-head",
                  style: de ? { background: "rgba(15,23,42,0.85)", color: "#f8fafc", borderColor: "rgba(148,163,184,0.2)", padding: "8px 14px" } : void 0,
                  children: [
                    /* @__PURE__ */ o("strong", { style: { overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }, children: Ce.name || c("附件预览", "Image Preview") }),
                    /* @__PURE__ */ t("div", { style: { display: "flex", gap: 6, alignItems: "center", flexShrink: 0, flexWrap: "wrap" }, children: [
                      /* @__PURE__ */ o(
                        "button",
                        {
                          type: "button",
                          className: "btn btn-sm btn-icon",
                          title: c("旋转横屏/竖屏", "Toggle Landscape"),
                          onClick: () => si((i) => !i),
                          children: /* @__PURE__ */ o(gn, { size: 13 })
                        }
                      ),
                      /* @__PURE__ */ o(
                        "button",
                        {
                          type: "button",
                          className: "btn btn-sm btn-icon",
                          title: c("缩小", "Zoom Out"),
                          onClick: () => le((i) => Math.max(0.4, Math.round((i - 0.2) * 100) / 100)),
                          children: /* @__PURE__ */ o(vn, { size: 13 })
                        }
                      ),
                      /* @__PURE__ */ t("span", { className: "mono", style: { fontSize: 11.5, minWidth: 42, textAlign: "center" }, children: [
                        Math.round(ye * 100),
                        "%"
                      ] }),
                      /* @__PURE__ */ o(
                        "button",
                        {
                          type: "button",
                          className: "btn btn-sm btn-icon",
                          title: c("放大", "Zoom In"),
                          onClick: () => le((i) => Math.min(4, Math.round((i + 0.2) * 100) / 100)),
                          children: /* @__PURE__ */ o(bn, { size: 13 })
                        }
                      ),
                      /* @__PURE__ */ o(
                        "button",
                        {
                          type: "button",
                          className: "btn btn-sm",
                          onClick: () => le(1),
                          children: c("适应", "Fit")
                        }
                      ),
                      /* @__PURE__ */ t(
                        "button",
                        {
                          type: "button",
                          className: "btn btn-sm",
                          onClick: () => void so(Ce.url, Ce.name || `infovault_${Date.now()}.jpg`),
                          children: [
                            /* @__PURE__ */ o(wi, { size: 13 }),
                            " ",
                            c("保存", "Save")
                          ]
                        }
                      ),
                      /* @__PURE__ */ o("button", { type: "button", className: "btn btn-sm btn-icon", onClick: $i, children: /* @__PURE__ */ o(_, { size: 14 }) })
                    ] })
                  ]
                }
              ),
              /* @__PURE__ */ o(
                "div",
                {
                  className: "modal-body",
                  style: { flex: 1, minHeight: 200, display: "flex", alignItems: "center", justifyContent: "center", background: "#0f172a", borderRadius: de ? 0 : 10, padding: de ? 8 : 14, overflow: "auto" },
                  onWheel: (i) => {
                    if (i.ctrlKey || Math.abs(i.deltaY) > 0) {
                      i.preventDefault();
                      const n = i.deltaY < 0 ? 0.15 : -0.15;
                      le((a) => Math.min(4, Math.max(0.4, Math.round((a + n) * 100) / 100)));
                    }
                  },
                  onDoubleClick: () => le((i) => Math.abs(i - 1) < 0.05 ? 1.8 : 1),
                  children: /* @__PURE__ */ o(
                    "img",
                    {
                      src: Ce.url,
                      alt: Ce.name,
                      style: {
                        maxWidth: ye <= 1 ? "100%" : "none",
                        maxHeight: ye <= 1 ? de ? "calc(100vw - 64px)" : "72vh" : "none",
                        transform: ye === 1 ? void 0 : `scale(${ye})`,
                        transformOrigin: "center center",
                        objectFit: "contain",
                        borderRadius: 6,
                        transition: "transform 0.12s ease"
                      }
                    }
                  )
                }
              )
            ]
          }
        )
      }
    ),
    Ho && (() => {
      const i = w.presets || ho(), n = i.find((r) => r.id === No) || null, a = (r) => J({ ...w, presets: r }), l = (r) => {
        if (!I) return;
        const u = {
          id: R("it"),
          title: r.name,
          subtitle: r.subtitle || "",
          tags: [...r.tags || []],
          attachments: [],
          updated_at: (/* @__PURE__ */ new Date()).toISOString(),
          fields: (r.fields || []).map((s) => ({
            id: R("fld"),
            label: s.label,
            value: "",
            field_type: s.field_type || "text",
            sensitive: !!s.sensitive,
            resume_key: s.resume_key || ""
          }))
        };
        T(I.id, (s) => ({ ...s, items: [...s.items, u] })), De(!1), K("edit"), S.toast(c(`已根据预设「${r.name}」新增条目`, `Created entry from "${r.name}"`), "success");
      };
      return /* @__PURE__ */ o("div", { className: "modal-backdrop", onClick: () => De(!1), children: /* @__PURE__ */ t("div", { className: "modal-card", style: { width: "min(94vw, 680px)", maxHeight: "86vh", display: "flex", flexDirection: "column" }, onClick: (r) => r.stopPropagation(), children: [
        /* @__PURE__ */ t("div", { className: "modal-head", children: [
          /* @__PURE__ */ o("strong", { children: n ? c(`编辑预设：${n.name}`, `Edit Preset: ${n.name}`) : c("预设条目管理", "Entry Presets") }),
          /* @__PURE__ */ t("div", { style: { display: "flex", gap: 6 }, children: [
            !n && /* @__PURE__ */ t(
              "button",
              {
                type: "button",
                className: "btn btn-sm btn-primary",
                onClick: () => {
                  const r = {
                    id: R("preset"),
                    name: c("自定义预设", "Custom Preset"),
                    subtitle: "",
                    section_kind: (I == null ? void 0 : I.kind) || "custom",
                    tags: [],
                    fields: [{ label: c("名称", "Name"), field_type: "text" }, { label: c("编号", "Number"), field_type: "text" }]
                  };
                  a([...i, r]), Ze(r.id);
                },
                children: [
                  /* @__PURE__ */ o(ne, { size: 12 }),
                  " ",
                  c("新建预设", "New Preset")
                ]
              }
            ),
            /* @__PURE__ */ o("button", { type: "button", className: "btn btn-sm btn-icon", onClick: () => De(!1), children: /* @__PURE__ */ o(_, { size: 14 }) })
          ] })
        ] }),
        /* @__PURE__ */ o("div", { className: "modal-body", style: { flex: 1, overflowY: "auto", display: "flex", flexDirection: "column", gap: 10 }, children: n ? /* @__PURE__ */ t(Ye, { children: [
          /* @__PURE__ */ t("div", { style: { display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }, children: [
            /* @__PURE__ */ o(
              "input",
              {
                className: "input",
                value: n.name,
                placeholder: c("预设名称", "Preset name"),
                onChange: (r) => a(i.map((u) => u.id === n.id ? { ...u, name: r.target.value } : u))
              }
            ),
            /* @__PURE__ */ o(
              "input",
              {
                className: "input",
                value: n.subtitle || "",
                placeholder: c("副标题说明", "Subtitle"),
                onChange: (r) => a(i.map((u) => u.id === n.id ? { ...u, subtitle: r.target.value } : u))
              }
            )
          ] }),
          /* @__PURE__ */ t("div", { style: { display: "flex", flexDirection: "column", gap: 6 }, children: [
            n.fields.map((r, u) => /* @__PURE__ */ t("div", { style: { display: "flex", gap: 6, alignItems: "center", flexWrap: "wrap" }, children: [
              /* @__PURE__ */ o(
                "input",
                {
                  className: "input",
                  style: { flex: 1, minWidth: 120, height: 28, fontSize: 12 },
                  value: r.label,
                  placeholder: c("字段名", "Field label"),
                  onChange: (s) => {
                    const L = n.fields.map((p, v) => v === u ? { ...p, label: s.target.value } : p);
                    a(i.map((p) => p.id === n.id ? { ...p, fields: L } : p));
                  }
                }
              ),
              /* @__PURE__ */ o(
                Ne,
                {
                  className: "select",
                  style: { width: 104, height: 28, fontSize: 11.5 },
                  value: r.field_type || "text",
                  onChange: (s) => {
                    const L = n.fields.map((p, v) => v === u ? { ...p, field_type: s.target.value } : p);
                    a(i.map((p) => p.id === n.id ? { ...p, fields: L } : p));
                  },
                  children: Io.map((s) => /* @__PURE__ */ o("option", { value: s.value, children: s.zh }, s.value))
                }
              ),
              /* @__PURE__ */ o(
                "button",
                {
                  type: "button",
                  className: `btn btn-sm btn-icon ${r.sensitive ? "btn-primary" : ""}`,
                  title: c("敏感掩码", "Mask"),
                  onClick: () => {
                    const s = n.fields.map((L, p) => p === u ? { ...L, sensitive: !L.sensitive } : L);
                    a(i.map((L) => L.id === n.id ? { ...L, fields: s } : L));
                  },
                  children: r.sensitive ? /* @__PURE__ */ o(ii, { size: 12 }) : /* @__PURE__ */ o(Oe, { size: 12 })
                }
              ),
              /* @__PURE__ */ o(
                "button",
                {
                  type: "button",
                  className: "btn btn-sm btn-icon",
                  onClick: () => {
                    const s = n.fields.filter((L, p) => p !== u);
                    a(i.map((L) => L.id === n.id ? { ...L, fields: s } : L));
                  },
                  children: /* @__PURE__ */ o(_, { size: 12 })
                }
              )
            ] }, u)),
            /* @__PURE__ */ t(
              "button",
              {
                type: "button",
                className: "btn btn-sm",
                style: { alignSelf: "flex-start" },
                onClick: () => {
                  const r = [...n.fields, { label: c("新字段", "New Field"), field_type: "text" }];
                  a(i.map((u) => u.id === n.id ? { ...u, fields: r } : u));
                },
                children: [
                  /* @__PURE__ */ o(ne, { size: 12 }),
                  " ",
                  c("添加字段", "Add Field")
                ]
              }
            )
          ] })
        ] }) : i.map((r) => /* @__PURE__ */ t("div", { style: { display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, padding: "10px 12px", borderRadius: 10, border: "1px solid var(--border)", background: "var(--bg)" }, children: [
          /* @__PURE__ */ t("div", { style: { minWidth: 0, flex: 1 }, children: [
            /* @__PURE__ */ o("div", { style: { fontWeight: 600, fontSize: 13 }, children: r.name }),
            /* @__PURE__ */ o("div", { style: { fontSize: 11.5, color: "var(--text-muted)", marginTop: 2 }, children: r.fields.map((u) => u.label).join(" · ") || c("暂无字段", "No fields") })
          ] }),
          /* @__PURE__ */ t("div", { style: { display: "flex", gap: 6, flexShrink: 0 }, children: [
            /* @__PURE__ */ o("button", { type: "button", className: "btn btn-sm btn-primary", onClick: () => l(r), children: c("套用", "Use") }),
            /* @__PURE__ */ o("button", { type: "button", className: "btn btn-sm btn-icon", title: c("编辑预设", "Edit"), onClick: () => Ze(r.id), children: /* @__PURE__ */ o(co, { size: 12 }) }),
            /* @__PURE__ */ o("button", { type: "button", className: "btn btn-sm btn-icon btn-danger", title: c("删除预设", "Delete"), onClick: () => a(i.filter((u) => u.id !== r.id)), children: /* @__PURE__ */ o(ki, { size: 12 }) })
          ] })
        ] }, r.id)) }),
        /* @__PURE__ */ o("div", { className: "modal-foot", children: n ? /* @__PURE__ */ o("button", { type: "button", className: "btn btn-sm btn-primary", onClick: () => Ze(null), children: c("返回列表", "Back") }) : /* @__PURE__ */ o("button", { type: "button", className: "btn btn-sm", onClick: () => De(!1), children: c("关闭", "Close") }) })
      ] }) });
    })(),
    me && /* @__PURE__ */ o("div", { className: "modal-backdrop", onClick: () => Le(null), children: /* @__PURE__ */ t("div", { className: "modal-card", style: { maxWidth: 380 }, onClick: (i) => i.stopPropagation(), children: [
      /* @__PURE__ */ t("div", { className: "modal-head", children: [
        /* @__PURE__ */ o("strong", { children: me === "set" ? c("设置信息匣密码", "Set Password") : c("移除信息匣密码", "Remove Password") }),
        /* @__PURE__ */ o("button", { type: "button", className: "btn btn-sm btn-icon", onClick: () => Le(null), children: /* @__PURE__ */ o(_, { size: 14 }) })
      ] }),
      /* @__PURE__ */ t("div", { className: "modal-body", style: { display: "flex", flexDirection: "column", gap: 10 }, children: [
        ri && /* @__PURE__ */ o("input", { type: "password", className: "input", placeholder: c("请输入原密码", "Current password"), value: we, onChange: (i) => We(i.target.value) }),
        me === "set" && /* @__PURE__ */ o("input", { type: "password", className: "input", placeholder: c("请输入新密码（至少 4 位）", "New password (min 4 chars)"), value: Xe, onChange: (i) => Ke(i.target.value), autoFocus: !0 })
      ] }),
      /* @__PURE__ */ t("div", { className: "modal-foot", children: [
        /* @__PURE__ */ o("button", { type: "button", className: "btn btn-sm", onClick: () => Le(null), children: c("取消", "Cancel") }),
        /* @__PURE__ */ o("button", { type: "button", className: "btn btn-sm btn-primary", disabled: Ve, onClick: () => void _o(), children: Ve ? c("处理中…", "Working…") : c("确认", "Confirm") })
      ] })
    ] }) })
  ] });
}, zn = (C) => /* @__PURE__ */ o(_n, { ...C });
export {
  zn as default
};
