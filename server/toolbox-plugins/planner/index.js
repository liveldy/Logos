var g2;
const O0 = ((g2 = globalThis.__LOGOS_HOST__) == null ? void 0 : g2["react/jsx-runtime"]) || {}, Q0 = O0.Fragment, v = O0.jsx, P = O0.jsxs;
var h2;
const U = ((h2 = globalThis.__LOGOS_HOST__) == null ? void 0 : h2.react) || {};
U.default;
U.Children;
U.Component;
U.Fragment;
U.Profiler;
U.PureComponent;
U.StrictMode;
U.Suspense;
U.__SECRET_INTERNALS_DO_NOT_USE_OR_YOU_WILL_BE_FIRED;
U.act;
U.cloneElement;
U.createContext;
U.createElement;
U.createFactory;
U.createRef;
U.forwardRef;
U.isValidElement;
U.lazy;
U.memo;
U.startTransition;
U.unstable_act;
U.useCallback;
U.useContext;
U.useDebugValue;
U.useDeferredValue;
const B0 = U.useEffect;
U.useId;
U.useImperativeHandle;
U.useInsertionEffect;
U.useLayoutEffect;
const D0 = U.useMemo;
U.useReducer;
U.useRef;
const u0 = U.useState;
U.useSyncExternalStore;
U.useTransition;
U.version;
const v2 = "Asia/Shanghai";
function j2(z) {
  return /* @__PURE__ */ new Date();
}
function k2(z) {
  const p = j2() || /* @__PURE__ */ new Date(), T = new Intl.DateTimeFormat("en-US", {
    timeZone: v2,
    hour12: !1,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit"
  }), N = {};
  for (const H of T.formatToParts(p))
    N[H.type] = H.value;
  const b = Number(N.hour);
  return {
    year: Number(N.year),
    month: Number(N.month),
    day: Number(N.day),
    hour: b === 24 ? 0 : b,
    minute: Number(N.minute),
    second: Number(N.second)
  };
}
function H0(z) {
  const p = k2();
  return `${p.year}-${String(p.month).padStart(2, "0")}-${String(p.day).padStart(2, "0")}`;
}
var d2;
const e = ((d2 = globalThis.__LOGOS_HOST__) == null ? void 0 : d2["lucide-react"]) || {};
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
const z0 = e.AlarmClock;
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
e.ArrowDown;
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
e.ArrowUp;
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
e.Award;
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
e.BookmarkPlus;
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
const M2 = e.CalendarClock;
e.CalendarClockIcon;
e.CalendarCog;
e.CalendarCogIcon;
const z2 = e.CalendarDays;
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
e.Camera;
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
e.Check;
e.CheckCheck;
e.CheckCheckIcon;
e.CheckCircle;
const K0 = e.CheckCircle2;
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
const P2 = e.ChevronDown;
e.ChevronDownCircle;
e.ChevronDownCircleIcon;
e.ChevronDownIcon;
e.ChevronDownSquare;
e.ChevronDownSquareIcon;
e.ChevronFirst;
e.ChevronFirstIcon;
e.ChevronLast;
e.ChevronLastIcon;
const b2 = e.ChevronLeft;
e.ChevronLeftCircle;
e.ChevronLeftCircleIcon;
e.ChevronLeftIcon;
e.ChevronLeftSquare;
e.ChevronLeftSquareIcon;
const N2 = e.ChevronRight;
e.ChevronRightCircle;
e.ChevronRightCircleIcon;
e.ChevronRightIcon;
e.ChevronRightSquare;
e.ChevronRightSquareIcon;
const T2 = e.ChevronUp;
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
const V0 = e.Circle;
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
const $0 = e.Clock;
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
e.Copy;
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
e.CreditCard;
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
e.Download;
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
const e2 = e.Edit3;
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
const H2 = e.Eye;
e.EyeClosed;
e.EyeClosedIcon;
e.EyeIcon;
e.EyeOff;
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
const Y2 = e.FileText;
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
e.Folder;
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
const G2 = e.FolderOpen;
e.FolderOpenDot;
e.FolderOpenDotIcon;
e.FolderOpenIcon;
e.FolderOutput;
e.FolderOutputIcon;
e.FolderPen;
e.FolderPenIcon;
e.FolderPlus;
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
e.GripVertical;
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
e.IdCard;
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
e.ImagePlus;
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
e.KeyRound;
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
e.Loader2;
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
e.Lock;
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
const P0 = e.Plus;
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
const O2 = e.RefreshCw;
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
e.RotateCw;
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
const q2 = e.Save;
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
e.ScrollText;
e.ScrollTextIcon;
e.Search;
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
e.Send;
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
const Z2 = e.Sparkles;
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
const R2 = e.Tag;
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
const U2 = e.Trash2;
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
e.Unlock;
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
e.User;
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
const X2 = e.X;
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
e.ZoomIn;
e.ZoomInIcon;
e.ZoomOut;
e.ZoomOutIcon;
e.createLucideIcon;
e.icons;
var l2;
const E0 = ((l2 = globalThis.__LOGOS_HOST__) == null ? void 0 : l2["src/config/edition"]) || {};
E0.EDITION_APP_VERSION;
E0.FORMAL_APP_VERSION;
E0.IS_PORTABLE_EDITION;
E0.PORTABLE_APP_VERSION;
const n2 = E0.storagePrefix;
var C2;
const f0 = ((C2 = globalThis.__LOGOS_HOST__) == null ? void 0 : C2["src/i18n"]) || {};
f0.EN_DICT;
f0.I18nProvider;
f0.ZH_CN_DICT;
f0.applyLocaleDocumentAttr;
f0.getCustomLanguagePack;
f0.getStoredLocale;
f0.saveCustomLanguagePack;
f0.saveStoredLocale;
f0.translateKey;
f0.translateText;
const W2 = f0.useI18n;
var F2;
const n0 = ((F2 = globalThis.__LOGOS_HOST__) == null ? void 0 : F2["src/utils/bookUtils"]) || {};
n0.BOOK_DOC_PAGE_SIZE;
n0.SHARE_TOC_PAGE_SIZE;
n0.SIDEBAR_PAGE_SIZE;
n0.blobToBookCoverDataUrl;
n0.buildSmartGroupedPages;
n0.computeSmartRowBudget;
n0.deriveUnifiedDocMeta;
n0.detectDocKind;
n0.extractPrimaryH1;
n0.formatDataUrlSize;
n0.groupAndOrderBookDocs;
n0.groupConsecutiveDocs;
n0.hasFDocSuffix;
n0.hasHandwritingDocSuffix;
n0.hasLegacyResumeDocSuffix;
const J2 = n0.hasPlanDocSuffix;
n0.hasQuotesDocSuffix;
n0.hasResumeDocSuffix;
n0.hasSheetDocSuffix;
n0.isCustomImageCover;
const Q2 = n0.isDocEffectivelyArchived;
n0.nextUntitledDocTitle;
n0.sanitizeCoverValue;
n0.sanitizeDocFileStem;
n0.sortDocsList;
n0.splitDerivedDocExt;
n0.stripDerivedDocExt;
const K2 = /^\s*[-*+]\s+\[([ xX~-])\]\s+(.+)$/, V2 = /^\s*(?:`{3,}|~{3,})/;
function $2(z) {
  let p = 2166136261;
  for (let T = 0; T < z.length; T += 1)
    p ^= z.charCodeAt(T), p = Math.imul(p, 16777619);
  return (p >>> 0).toString(16).padStart(8, "0");
}
function e1(z, p) {
  return `pl_${$2(`${z}:${p.trim()}`)}`;
}
function n1(z) {
  let p = z.trim();
  return p.startsWith("**") && p.endsWith("**") && p.length >= 4 && (p = p.slice(2, -2).trim()), p;
}
function Y0(z) {
  const p = String(z || "").trim().toLowerCase();
  return p === "x" || p === "done" || p === "completed" ? "done" : p === "~" || p === "-" || p === "doing" || p === "in_progress" ? "doing" : "todo";
}
function i1(z) {
  return z === "done" ? "x" : z === "doing" ? "~" : " ";
}
function S0(z) {
  const T = String(z || "").replace(/\r\n/g, `
`).replace(/\r/g, `
`).split(`
`), N = [];
  let b = !1;
  for (let H = 0; H < T.length; H += 1) {
    const Y = T[H];
    if (V2.test(Y)) {
      b = !b;
      continue;
    }
    if (b) continue;
    const V = K2.exec(Y);
    if (!V) continue;
    const X = Y0(V[1]), i0 = V[2].split("|"), a0 = n1(i0[0] || "");
    if (!a0) continue;
    const G = {
      id: "",
      title: a0,
      status: X,
      line_index: H
    };
    for (let a = 1; a < i0.length; a += 1) {
      const Q = i0[a].trim();
      if (!Q) continue;
      const _ = Q.toLowerCase();
      _.startsWith("@time ") ? G.time = Q.slice(6).trim() : _.startsWith("@end ") ? G.end_time = Q.slice(5).trim() : _.startsWith("@repeat ") ? G.repeat = Q.slice(8).trim().toLowerCase() : _.startsWith("@priority ") ? G.priority = Q.slice(10).trim().toLowerCase() : _.startsWith("@tags ") ? G.tags = Q.slice(6).split(",").map((r0) => r0.trim()).filter(Boolean) : _.startsWith("@note ") ? G.note = Q.slice(6).trim().replace(/\\n/g, `
`) : _.startsWith("@sched ") ? G.sched_id = Q.slice(7).trim() : _.startsWith("@id ") && (G.id = Q.slice(4).trim());
    }
    G.id || (G.id = e1(H, G.title)), N.push(G);
  }
  return N;
}
function _0(z) {
  var T, N, b, H, Y, V, X;
  const p = [
    `- [${i1(z.status)}] **${String(z.title || "").trim().replace(/\|/g, "/")}**`
  ];
  if ((T = z.time) != null && T.trim() && p.push(`@time ${z.time.trim()}`), (N = z.end_time) != null && N.trim() && p.push(`@end ${z.end_time.trim()}`), (b = z.repeat) != null && b.trim() && z.repeat !== "once" && p.push(`@repeat ${z.repeat.trim()}`), (H = z.priority) != null && H.trim() && p.push(`@priority ${z.priority.trim()}`), z.tags && z.tags.length > 0 && p.push(`@tags ${z.tags.map((i0) => i0.trim()).filter(Boolean).join(",")}`), (Y = z.note) != null && Y.trim()) {
    const i0 = z.note.replace(/\r\n/g, `
`).replace(/\r/g, `
`).trim().replace(/\n/g, "\\n").replace(/\|/g, "/");
    p.push(`@note ${i0}`);
  }
  return (V = z.sched_id) != null && V.trim() && p.push(`@sched ${z.sched_id.trim()}`), (X = z.id) != null && X.trim() && p.push(`@id ${z.id.trim()}`), p.join(" | ");
}
function G0(z = "我的计划表") {
  return `# ${(z || "我的计划表").trim()}

> 计划表（.plan.md）支持与常规 Markdown 笔记、公式、绘图自由混用；支持为计划项设定时间、重复周期、长文本计划说明与绑定定时任务，并在日历视图中结合农历、节气与节假日统筹查看。

## 日程计划

`;
}
function t1(z, p) {
  var i0, a0, G, a, Q, _, r0;
  const T = String(z || "").replace(/\r\n/g, `
`).replace(/\r/g, `
`) || G0(), N = S0(T), b = T.split(`
`), H = p.id ? N.find((t0) => t0.id === p.id) : void 0;
  if (H && H.line_index >= 0 && H.line_index < b.length) {
    const t0 = {
      ...H,
      ...p,
      id: H.id,
      title: (p.title || H.title).trim(),
      status: Y0(p.status || H.status),
      line_index: H.line_index
    };
    return b[H.line_index] = _0(t0), { content: b.join(`
`), item: t0 };
  }
  const Y = {
    id: ((i0 = p.id) == null ? void 0 : i0.trim()) || `pl_${Date.now().toString(36).slice(-5)}${Math.random().toString(36).slice(2, 4)}`,
    title: p.title.trim(),
    status: Y0(p.status || "todo"),
    time: ((a0 = p.time) == null ? void 0 : a0.trim()) || void 0,
    end_time: ((G = p.end_time) == null ? void 0 : G.trim()) || void 0,
    repeat: ((a = p.repeat) == null ? void 0 : a.trim()) || void 0,
    priority: ((Q = p.priority) == null ? void 0 : Q.trim()) || void 0,
    tags: p.tags,
    note: ((_ = p.note) == null ? void 0 : _.trim()) || void 0,
    sched_id: ((r0 = p.sched_id) == null ? void 0 : r0.trim()) || void 0,
    line_index: b.length
  }, V = _0(Y);
  let X = -1;
  return N.length > 0 ? X = N[N.length - 1].line_index + 1 : (X = b.findIndex((t0) => /^##\s*(日程|计划|schedule|tasks?)/i.test(t0.trim())), X >= 0 && (X += 1)), X >= 0 && X <= b.length ? (b.splice(X, 0, V), Y.line_index = X, { content: b.join(`
`), item: Y }) : (b.length > 0 && b[b.length - 1].trim() !== "" && b.push(""), Y.line_index = b.length, b.push(V), { content: b.join(`
`), item: Y });
}
function a1(z, p, T) {
  const N = String(z || "").replace(/\r\n/g, `
`).replace(/\r/g, `
`), b = S0(N), H = N.split(`
`), Y = b.find((V) => V.id === p);
  return Y && Y.line_index >= 0 && Y.line_index < H.length && (H[Y.line_index] = _0({ ...Y, status: T })), H.join(`
`);
}
function o1(z, p) {
  const T = String(z || "").replace(/\r\n/g, `
`).replace(/\r/g, `
`), N = S0(T), b = T.split(`
`), H = N.find((Y) => Y.id === p);
  return H && H.line_index >= 0 && H.line_index < b.length && b.splice(H.line_index, 1), b.join(`
`);
}
function i2(z, p, T) {
  const N = String(z || "").replace(/\r\n/g, `
`).replace(/\r/g, `
`), b = S0(N), H = N.split(`
`), Y = b.find((V) => V.id === p);
  return Y && Y.line_index >= 0 && Y.line_index < H.length && (H[Y.line_index] = _0({ ...Y, sched_id: T || void 0 })), H.join(`
`);
}
var w0 = { exports: {} };
/*! lunar-javascript v1.7.9 */
var r1 = w0.exports, t2;
function u1() {
  return t2 || (t2 = 1, (function(z) {
    (function(p, T) {
      if (z.exports)
        z.exports = T();
      else {
        var N = T();
        for (var b in N)
          p[b] = N[b];
      }
    })(r1, function() {
      var p = /* @__PURE__ */ (function() {
        var s = function(u) {
          return t(u.getFullYear(), u.getMonth() + 1, u.getDate(), u.getHours(), u.getMinutes(), u.getSeconds());
        }, n = function(u) {
          var g = Math.floor(u + 0.5), d = u + 0.5 - g, f;
          g >= 2299161 && (f = Math.floor((g - 186721625e-2) / 36524.25), g += 1 + f - Math.floor(f / 4)), g += 1524;
          var S = Math.floor((g - 122.1) / 365.25);
          g -= Math.floor(365.25 * S);
          var l = Math.floor(g / 30.601);
          g -= Math.floor(30.601 * l);
          var E = g;
          l > 13 ? (l -= 13, S -= 4715) : (l -= 1, S -= 4716), d *= 24;
          var D = Math.floor(d);
          d -= D, d *= 60;
          var A = Math.floor(d);
          d -= A, d *= 60;
          var I = Math.round(d);
          return I > 59 && (I -= 60, A++), A > 59 && (A -= 60, D++), D > 23 && (D -= 24, E += 1), t(S, l, E, D, A, I);
        }, t = function(u, g, d, f, S, l) {
          var E = u, D = g, A = d, I = f, L = S, w = l;
          if (u *= 1, isNaN(u))
            throw new Error("wrong solar year " + E);
          if (g *= 1, isNaN(g))
            throw new Error("wrong solar month " + D);
          if (d *= 1, isNaN(d))
            throw new Error("wrong solar day " + A);
          if (f *= 1, isNaN(f))
            throw new Error("wrong hour " + I);
          if (S *= 1, isNaN(S))
            throw new Error("wrong minute " + L);
          if (l *= 1, isNaN(l))
            throw new Error("wrong second " + w);
          if (u === 1582 && g === 10 && d > 4 && d < 15)
            throw new Error("wrong solar year " + u + " month " + g + " day " + d);
          if (g < 1 || g > 12)
            throw new Error("wrong month " + g);
          if (d < 1 || d > 31)
            throw new Error("wrong day " + d);
          if (u !== 1582 || g !== 10) {
            var y = G.getDaysOfMonth(u, g);
            if (d > y)
              throw new Error("only " + y + " days in solar year " + u + " month " + g);
          }
          if (f < 0 || f > 23)
            throw new Error("wrong hour " + f);
          if (S < 0 || S > 59)
            throw new Error("wrong minute " + S);
          if (l < 0 || l > 59)
            throw new Error("wrong second " + l);
          return {
            _p: {
              year: u,
              month: g,
              day: d,
              hour: f,
              minute: S,
              second: l
            },
            subtract: function(h) {
              return G.getDaysBetween(h.getYear(), h.getMonth(), h.getDay(), this._p.year, this._p.month, this._p.day);
            },
            subtractMinute: function(h) {
              var x = this.subtract(h), m = this._p.hour * 60 + this._p.minute, r = h.getHour() * 60 + h.getMinute(), o = m - r;
              return o < 0 && (o += 1440, x--), o += x * 1440, o;
            },
            isAfter: function(h) {
              return this._p.year > h.getYear() ? !0 : this._p.year < h.getYear() ? !1 : this._p.month > h.getMonth() ? !0 : this._p.month < h.getMonth() ? !1 : this._p.day > h.getDay() ? !0 : this._p.day < h.getDay() ? !1 : this._p.hour > h.getHour() ? !0 : this._p.hour < h.getHour() ? !1 : this._p.minute > h.getMinute() ? !0 : this._p.minute < h.getMinute() ? !1 : this._p.second > h.getSecond();
            },
            isBefore: function(h) {
              return this._p.year > h.getYear() ? !1 : this._p.year < h.getYear() ? !0 : this._p.month > h.getMonth() ? !1 : this._p.month < h.getMonth() ? !0 : this._p.day > h.getDay() ? !1 : this._p.day < h.getDay() ? !0 : this._p.hour > h.getHour() ? !1 : this._p.hour < h.getHour() ? !0 : this._p.minute > h.getMinute() ? !1 : this._p.minute < h.getMinute() ? !0 : this._p.second < h.getSecond();
            },
            getYear: function() {
              return this._p.year;
            },
            getMonth: function() {
              return this._p.month;
            },
            getDay: function() {
              return this._p.day;
            },
            getHour: function() {
              return this._p.hour;
            },
            getMinute: function() {
              return this._p.minute;
            },
            getSecond: function() {
              return this._p.second;
            },
            getWeek: function() {
              return (Math.floor(this.getJulianDay() + 0.5) + 7000001) % 7;
            },
            getWeekInChinese: function() {
              return G.WEEK[this.getWeek()];
            },
            /**
             * 获取当天的阳历周
             * @param start 星期几作为一周的开始，1234560分别代表星期一至星期天
             */
            getSolarWeek: function(h) {
              return N.fromYmd(this._p.year, this._p.month, this._p.day, h);
            },
            isLeapYear: function() {
              return G.isLeapYear(this._p.year);
            },
            getFestivals: function() {
              var h = [], x = G.FESTIVAL[this._p.month + "-" + this._p.day];
              x && h.push(x);
              var m = Math.ceil(this._p.day / 7), r = this.getWeek();
              return x = G.WEEK_FESTIVAL[this._p.month + "-" + m + "-" + r], x && h.push(x), this._p.day + 7 > G.getDaysOfMonth(this._p.year, this._p.month) && (x = G.WEEK_FESTIVAL[this._p.month + "-0-" + r], x && h.push(x)), h;
            },
            getOtherFestivals: function() {
              var h = [], x = G.OTHER_FESTIVAL[this._p.month + "-" + this._p.day];
              return x && (h = h.concat(x)), h;
            },
            getXingzuo: function() {
              return this.getXingZuo();
            },
            getXingZuo: function() {
              var h = 11, x = this._p.month * 100 + this._p.day;
              return x >= 321 && x <= 419 ? h = 0 : x >= 420 && x <= 520 ? h = 1 : x >= 521 && x <= 621 ? h = 2 : x >= 622 && x <= 722 ? h = 3 : x >= 723 && x <= 822 ? h = 4 : x >= 823 && x <= 922 ? h = 5 : x >= 923 && x <= 1023 ? h = 6 : x >= 1024 && x <= 1122 ? h = 7 : x >= 1123 && x <= 1221 ? h = 8 : x >= 1222 || x <= 119 ? h = 9 : x <= 218 && (h = 10), G.XINGZUO[h];
            },
            toYmd: function() {
              for (var h = this._p.month, x = this._p.day, m = this._p.year + ""; m.length < 4; )
                m = "0" + m;
              return [m, (h < 10 ? "0" : "") + h, (x < 10 ? "0" : "") + x].join("-");
            },
            toYmdHms: function() {
              return this.toYmd() + " " + [(this._p.hour < 10 ? "0" : "") + this._p.hour, (this._p.minute < 10 ? "0" : "") + this._p.minute, (this._p.second < 10 ? "0" : "") + this._p.second].join(":");
            },
            toString: function() {
              return this.toYmd();
            },
            toFullString: function() {
              var h = this.toYmdHms();
              this.isLeapYear() && (h += " 闰年"), h += " 星期" + this.getWeekInChinese();
              for (var x = this.getFestivals(), m = 0, r = x.length; m < r; m++)
                h += " (" + x[m] + ")";
              return h += " " + this.getXingZuo() + "座", h;
            },
            nextYear: function(h) {
              var x = h;
              if (h *= 1, isNaN(h))
                throw new Error("wrong years " + x);
              var m = this._p.year + h, r = this._p.month, o = this._p.day;
              return m === 1582 && r === 10 ? o > 4 && o < 15 && (o += 10) : r === 2 && o > 28 && (G.isLeapYear(m) || (o = 28)), t(m, r, o, this._p.hour, this._p.minute, this._p.second);
            },
            nextMonth: function(h) {
              var x = h;
              if (h *= 1, isNaN(h))
                throw new Error("wrong months " + x);
              var m = b.fromYm(this._p.year, this._p.month).next(h), r = m.getYear(), o = m.getMonth(), c = this._p.day;
              if (r === 1582 && o === 10)
                c > 4 && c < 15 && (c += 10);
              else {
                var C = G.getDaysOfMonth(r, o);
                c > C && (c = C);
              }
              return t(r, o, c, this._p.hour, this._p.minute, this._p.second);
            },
            nextDay: function(h) {
              var x = h;
              if (h *= 1, isNaN(h))
                throw new Error("wrong days " + x);
              var m = this._p.year, r = this._p.month, o = this._p.day;
              if (m === 1582 && r === 10 && o > 4 && (o -= 10), h > 0) {
                o += h;
                for (var c = G.getDaysOfMonth(m, r); o > c; )
                  o -= c, r++, r > 12 && (r = 1, m++), c = G.getDaysOfMonth(m, r);
              } else if (h < 0) {
                for (; o + h <= 0; )
                  r--, r < 1 && (r = 12, m--), o += G.getDaysOfMonth(m, r);
                o += h;
              }
              return m === 1582 && r === 10 && o > 4 && (o += 10), t(m, r, o, this._p.hour, this._p.minute, this._p.second);
            },
            nextWorkday: function(h) {
              var x = h;
              if (h *= 1, isNaN(h))
                throw new Error("wrong days " + x);
              var m = t(this._p.year, this._p.month, this._p.day, this._p.hour, this._p.minute, this._p.second);
              if (h !== 0)
                for (var r = Math.abs(h), o = h < 1 ? -1 : 1; r > 0; ) {
                  m = m.next(o);
                  var c = !0, C = Q.getHoliday(m.getYear(), m.getMonth(), m.getDay());
                  if (C)
                    c = C.isWork();
                  else {
                    var B = m.getWeek();
                    (B === 0 || B === 6) && (c = !1);
                  }
                  c && (r -= 1);
                }
              return m;
            },
            next: function(h, x) {
              return x ? this.nextWorkday(h) : this.nextDay(h);
            },
            nextHour: function(h) {
              var x = h;
              if (h *= 1, isNaN(h))
                throw new Error("wrong hours " + x);
              var m = this._p.hour + h, r = m < 0 ? -1 : 1, o = Math.abs(m), c = Math.floor(o / 24) * r;
              o = o % 24 * r, o < 0 && (o += 24, c--);
              var C = this.next(c);
              return t(C.getYear(), C.getMonth(), C.getDay(), o, C.getMinute(), C.getSecond());
            },
            getLunar: function() {
              return T.fromSolar(this);
            },
            getJulianDay: function() {
              var h = this._p.year, x = this._p.month, m = this._p.day + ((this._p.second / 60 + this._p.minute) / 60 + this._p.hour) / 24, r = 0, o = !1;
              return h * 372 + x * 31 + Math.floor(m) >= 588829 && (o = !0), x <= 2 && (x += 12, h--), o && (r = Math.floor(h / 100), r = 2 - r + Math.floor(r / 4)), Math.floor(365.25 * (h + 4716)) + Math.floor(30.6001 * (x + 1)) + m + r - 1524.5;
            },
            getSalaryRate: function() {
              if (this._p.month === 1 && this._p.day === 1 || this._p.month === 5 && this._p.day === 1 || this._p.month === 10 && this._p.day >= 1 && this._p.day <= 3)
                return 3;
              var h = this.getLunar();
              if (h.getMonth() === 1 && h.getDay() >= 1 && h.getDay() <= 3 || h.getMonth() === 5 && h.getDay() === 5 || h.getMonth() === 8 && h.getDay() === 15 || h.getJieQi() === "清明")
                return 3;
              var x = Q.getHoliday(this._p.year, this._p.month, this._p.day);
              if (x) {
                if (!x.isWork())
                  return 2;
              } else {
                var m = this.getWeek();
                if (m === 6 || m === 0)
                  return 2;
              }
              return 1;
            }
          };
        }, i = function(u, g, d, f, S, l) {
          S *= 1, isNaN(S) && (S = 2), S !== 1 && (S = 2), l *= 1, isNaN(l) && (l = 1900);
          var E = [], D = a.index(g.substring(1), a.ZHI, -1) - 2;
          if (D < 0 && (D += 12), ((a.index(u.substring(0, 1), a.GAN, -1) + 1) * 2 + D) % 10 !== a.index(g.substring(0, 1), a.GAN, -1))
            return E;
          var A = a.getJiaZiIndex(u) - 57;
          A < 0 && (A += 60), A++, D *= 2;
          var I = a.index(f.substring(1), a.ZHI, -1) * 2, L = [I];
          I === 0 && S === 2 && (L = [0, 23]);
          for (var w = l - 1, y = (/* @__PURE__ */ new Date()).getFullYear(); A <= y; ) {
            if (A >= w) {
              var h = T.fromYmd(A, 1, 1), x = h.getJieQiList(), m = h.getJieQiTable(), r = m[x[4 + D]];
              if (r.getYear() >= l) {
                var o = a.getJiaZiIndex(d) - a.getJiaZiIndex(r.getLunar().getDayInGanZhiExact2());
                o < 0 && (o += 60), o > 0 && (r = r.next(o));
                for (var c = 0, C = L.length; c < C; c++) {
                  var B = L[c], j = 0, M = 0;
                  o === 0 && B === r.getHour() && (j = r.getMinute(), M = r.getSecond());
                  var O = p.fromYmdHms(r.getYear(), r.getMonth(), r.getDay(), B, j, M);
                  o === 30 && (O = O.nextHour(-1));
                  var Z = O.getLunar(), K = S === 2 ? Z.getDayInGanZhiExact2() : Z.getDayInGanZhiExact();
                  Z.getYearInGanZhiExact() === u && Z.getMonthInGanZhiExact() === g && K === d && Z.getTimeInGanZhi() === f && E.push(O);
                }
              }
            }
            A += 60;
          }
          return E;
        };
        return {
          J2000: 2451545,
          fromYmd: function(u, g, d) {
            return t(u, g, d, 0, 0, 0);
          },
          fromYmdHms: function(u, g, d, f, S, l) {
            return t(u, g, d, f, S, l);
          },
          fromDate: function(u) {
            return s(u);
          },
          fromJulianDay: function(u) {
            return n(u);
          },
          fromBaZi: function(u, g, d, f, S, l) {
            return i(u, g, d, f, S, l);
          }
        };
      })(), T = /* @__PURE__ */ (function() {
        var s = function(D, A) {
          D.jieQiList = [], D.jieQi = {};
          for (var I = A.getJieQiJulianDays(), L = 0, w = a.JIE_QI_IN_USE.length; L < w; L++) {
            var y = a.JIE_QI_IN_USE[L];
            D.jieQiList.push(y), D.jieQi[y] = p.fromJulianDay(I[L]);
          }
        }, n = function(D, A, I) {
          var L = I - 4, w = L % 10, y = L % 12;
          w < 0 && (w += 10), y < 0 && (y += 12);
          var h = w, x = y, m = w, r = y, o = A.getYear(), c = A.toYmd(), C = A.toYmdHms(), B = D.jieQi[k.getMessage("jq.liChun")];
          B.getYear() !== o && (B = D.jieQi.LI_CHUN);
          var j = B.toYmd(), M = B.toYmdHms();
          I === o ? (c < j && (h--, x--), C < M && (m--, r--)) : I < o && (c >= j && (h++, x++), C >= M && (m++, r++)), D.yearGanIndex = w, D.yearZhiIndex = y, D.yearGanIndexByLiChun = (h < 0 ? h + 10 : h) % 10, D.yearZhiIndexByLiChun = (x < 0 ? x + 12 : x) % 12, D.yearGanIndexExact = (m < 0 ? m + 10 : m) % 10, D.yearZhiIndexExact = (r < 0 ? r + 12 : r) % 12;
        }, t = function(D, A) {
          var I = null, L, w, y = a.JIE_QI_IN_USE.length, h = -3;
          for (L = 0; L < y; L += 2) {
            w = D.jieQi[a.JIE_QI_IN_USE[L]];
            var x = A.toYmd(), m = I == null ? x : I.toYmd();
            if (x >= m && x < w.toYmd())
              break;
            I = w, h++;
          }
          var r = ((D.yearGanIndexByLiChun + (h < 0 ? 1 : 0)) % 5 + 1) * 2 % 10;
          for (D.monthGanIndex = ((h < 0 ? h + 10 : h) + r) % 10, D.monthZhiIndex = ((h < 0 ? h + 12 : h) + a.BASE_MONTH_ZHI_INDEX) % 12, I = null, h = -3, L = 0; L < y; L += 2) {
            w = D.jieQi[a.JIE_QI_IN_USE[L]];
            var o = A.toYmdHms(), c = I == null ? o : I.toYmdHms();
            if (o >= c && o < w.toYmdHms())
              break;
            I = w, h++;
          }
          r = ((D.yearGanIndexExact + (h < 0 ? 1 : 0)) % 5 + 1) * 2 % 10, D.monthGanIndexExact = ((h < 0 ? h + 10 : h) + r) % 10, D.monthZhiIndexExact = ((h < 0 ? h + 12 : h) + a.BASE_MONTH_ZHI_INDEX) % 12;
        }, i = function(D, A, I, L) {
          var w = p.fromYmdHms(A.getYear(), A.getMonth(), A.getDay(), 12, 0, 0), y = Math.floor(w.getJulianDay()) - 11, h = y % 10, x = y % 12;
          D.dayGanIndex = h, D.dayZhiIndex = x;
          var m = h, r = x;
          D.dayGanIndexExact2 = m, D.dayZhiIndexExact2 = r;
          var o = (I < 10 ? "0" : "") + I + ":" + (L < 10 ? "0" : "") + L;
          o >= "23:00" && o <= "23:59" && (m++, m >= 10 && (m -= 10), r++, r >= 12 && (r -= 12)), D.dayGanIndexExact = m, D.dayZhiIndexExact = r;
        }, u = function(D, A, I) {
          var L = a.getTimeZhiIndex((A < 10 ? "0" : "") + A + ":" + (I < 10 ? "0" : "") + I);
          D.timeZhiIndex = L, D.timeGanIndex = (D.dayGanIndexExact % 5 * 2 + L) % 10;
        }, g = function(D, A) {
          D.weekIndex = A.getWeek();
        }, d = function(D, A, I, L, w, y) {
          var h = {};
          return s(h, y), n(h, w, D), t(h, w), i(h, w, A, I), u(h, A, I), g(h, w), h;
        }, f = function(D) {
          for (var A = 0, I = 0, L = 0, w = X.fromYear(D.getYear()), y = w.getMonths(), h = 0, x = y.length; h < x; h++) {
            var m = y[h], r = D.subtract(p.fromJulianDay(m.getFirstJulianDay()));
            if (r < m.getDayCount()) {
              A = m.getYear(), I = m.getMonth(), L = r + 1;
              break;
            }
          }
          return E(A, I, L, D.getHour(), D.getMinute(), D.getSecond(), D, w);
        }, S = function(D) {
          return f(p.fromDate(D));
        }, l = function(D, A, I, L, w, y) {
          var h = D, x = A, m = I, r = L, o = w, c = y;
          if (D *= 1, isNaN(D))
            throw new Error("wrong lunar year " + h);
          if (A *= 1, isNaN(A))
            throw new Error("wrong lunar month " + x);
          if (I *= 1, isNaN(I))
            throw new Error("wrong lunar day " + m);
          if (L *= 1, isNaN(L))
            throw new Error("wrong hour " + r);
          if (w *= 1, isNaN(w))
            throw new Error("wrong minute " + o);
          if (y *= 1, isNaN(y))
            throw new Error("wrong second " + c);
          if (L < 0 || L > 23)
            throw new Error("wrong hour " + L);
          if (w < 0 || w > 59)
            throw new Error("wrong minute " + w);
          if (y < 0 || y > 59)
            throw new Error("wrong second " + y);
          var C = X.fromYear(D), B = C.getMonth(A);
          if (B == null)
            throw new Error("wrong lunar year " + D + " month " + A);
          if (I < 1)
            throw new Error("lunar day must bigger than 0");
          var j = B.getDayCount();
          if (I > j)
            throw new Error("only " + j + " days in lunar year " + D + " month " + A);
          var M = p.fromJulianDay(B.getFirstJulianDay() + I - 1), O = p.fromYmdHms(M.getYear(), M.getMonth(), M.getDay(), L, w, y);
          return M.getYear() !== D && (C = X.fromYear(M.getYear())), E(D, A, I, L, w, y, O, C);
        }, E = function(D, A, I, L, w, y, h, x) {
          var m = d(D, L, w, y, h, x);
          return {
            _p: {
              lang: k.getLanguage(),
              year: D,
              month: A,
              day: I,
              hour: L,
              minute: w,
              second: y,
              timeGanIndex: m.timeGanIndex,
              timeZhiIndex: m.timeZhiIndex,
              dayGanIndex: m.dayGanIndex,
              dayZhiIndex: m.dayZhiIndex,
              dayGanIndexExact: m.dayGanIndexExact,
              dayZhiIndexExact: m.dayZhiIndexExact,
              dayGanIndexExact2: m.dayGanIndexExact2,
              dayZhiIndexExact2: m.dayZhiIndexExact2,
              monthGanIndex: m.monthGanIndex,
              monthZhiIndex: m.monthZhiIndex,
              monthGanIndexExact: m.monthGanIndexExact,
              monthZhiIndexExact: m.monthZhiIndexExact,
              yearGanIndex: m.yearGanIndex,
              yearZhiIndex: m.yearZhiIndex,
              yearGanIndexByLiChun: m.yearGanIndexByLiChun,
              yearZhiIndexByLiChun: m.yearZhiIndexByLiChun,
              yearGanIndexExact: m.yearGanIndexExact,
              yearZhiIndexExact: m.yearZhiIndexExact,
              weekIndex: m.weekIndex,
              jieQi: m.jieQi,
              jieQiList: m.jieQiList,
              solar: h,
              eightChar: null
            },
            getYear: function() {
              return this._p.year;
            },
            getMonth: function() {
              return this._p.month;
            },
            getDay: function() {
              return this._p.day;
            },
            getHour: function() {
              return this._p.hour;
            },
            getMinute: function() {
              return this._p.minute;
            },
            getSecond: function() {
              return this._p.second;
            },
            getTimeGanIndex: function() {
              return this._p.timeGanIndex;
            },
            getTimeZhiIndex: function() {
              return this._p.timeZhiIndex;
            },
            getDayGanIndex: function() {
              return this._p.dayGanIndex;
            },
            getDayGanIndexExact: function() {
              return this._p.dayGanIndexExact;
            },
            getDayGanIndexExact2: function() {
              return this._p.dayGanIndexExact2;
            },
            getDayZhiIndex: function() {
              return this._p.dayZhiIndex;
            },
            getDayZhiIndexExact: function() {
              return this._p.dayZhiIndexExact;
            },
            getDayZhiIndexExact2: function() {
              return this._p.dayZhiIndexExact2;
            },
            getMonthGanIndex: function() {
              return this._p.monthGanIndex;
            },
            getMonthGanIndexExact: function() {
              return this._p.monthGanIndexExact;
            },
            getMonthZhiIndex: function() {
              return this._p.monthZhiIndex;
            },
            getMonthZhiIndexExact: function() {
              return this._p.monthZhiIndexExact;
            },
            getYearGanIndex: function() {
              return this._p.yearGanIndex;
            },
            getYearGanIndexByLiChun: function() {
              return this._p.yearGanIndexByLiChun;
            },
            getYearGanIndexExact: function() {
              return this._p.yearGanIndexExact;
            },
            getYearZhiIndex: function() {
              return this._p.yearZhiIndex;
            },
            getYearZhiIndexByLiChun: function() {
              return this._p.yearZhiIndexByLiChun;
            },
            getYearZhiIndexExact: function() {
              return this._p.yearZhiIndexExact;
            },
            getGan: function() {
              return this.getYearGan();
            },
            getZhi: function() {
              return this.getYearZhi();
            },
            getYearGan: function() {
              return a.GAN[this._p.yearGanIndex + 1];
            },
            getYearGanByLiChun: function() {
              return a.GAN[this._p.yearGanIndexByLiChun + 1];
            },
            getYearGanExact: function() {
              return a.GAN[this._p.yearGanIndexExact + 1];
            },
            getYearZhi: function() {
              return a.ZHI[this._p.yearZhiIndex + 1];
            },
            getYearZhiByLiChun: function() {
              return a.ZHI[this._p.yearZhiIndexByLiChun + 1];
            },
            getYearZhiExact: function() {
              return a.ZHI[this._p.yearZhiIndexExact + 1];
            },
            getYearInGanZhi: function() {
              return this.getYearGan() + this.getYearZhi();
            },
            getYearInGanZhiByLiChun: function() {
              return this.getYearGanByLiChun() + this.getYearZhiByLiChun();
            },
            getYearInGanZhiExact: function() {
              return this.getYearGanExact() + this.getYearZhiExact();
            },
            getMonthGan: function() {
              return a.GAN[this._p.monthGanIndex + 1];
            },
            getMonthGanExact: function() {
              return a.GAN[this._p.monthGanIndexExact + 1];
            },
            getMonthZhi: function() {
              return a.ZHI[this._p.monthZhiIndex + 1];
            },
            getMonthZhiExact: function() {
              return a.ZHI[this._p.monthZhiIndexExact + 1];
            },
            getMonthInGanZhi: function() {
              return this.getMonthGan() + this.getMonthZhi();
            },
            getMonthInGanZhiExact: function() {
              return this.getMonthGanExact() + this.getMonthZhiExact();
            },
            getDayGan: function() {
              return a.GAN[this._p.dayGanIndex + 1];
            },
            getDayGanExact: function() {
              return a.GAN[this._p.dayGanIndexExact + 1];
            },
            getDayGanExact2: function() {
              return a.GAN[this._p.dayGanIndexExact2 + 1];
            },
            getDayZhi: function() {
              return a.ZHI[this._p.dayZhiIndex + 1];
            },
            getDayZhiExact: function() {
              return a.ZHI[this._p.dayZhiIndexExact + 1];
            },
            getDayZhiExact2: function() {
              return a.ZHI[this._p.dayZhiIndexExact2 + 1];
            },
            getDayInGanZhi: function() {
              return this.getDayGan() + this.getDayZhi();
            },
            getDayInGanZhiExact: function() {
              return this.getDayGanExact() + this.getDayZhiExact();
            },
            getDayInGanZhiExact2: function() {
              return this.getDayGanExact2() + this.getDayZhiExact2();
            },
            getTimeGan: function() {
              return a.GAN[this._p.timeGanIndex + 1];
            },
            getTimeZhi: function() {
              return a.ZHI[this._p.timeZhiIndex + 1];
            },
            getTimeInGanZhi: function() {
              return this.getTimeGan() + this.getTimeZhi();
            },
            getShengxiao: function() {
              return this.getYearShengXiao();
            },
            getYearShengXiao: function() {
              return a.SHENGXIAO[this._p.yearZhiIndex + 1];
            },
            getYearShengXiaoByLiChun: function() {
              return a.SHENGXIAO[this._p.yearZhiIndexByLiChun + 1];
            },
            getYearShengXiaoExact: function() {
              return a.SHENGXIAO[this._p.yearZhiIndexExact + 1];
            },
            getMonthShengXiao: function() {
              return a.SHENGXIAO[this._p.monthZhiIndex + 1];
            },
            getMonthShengXiaoExact: function() {
              return a.SHENGXIAO[this._p.monthZhiIndexExact + 1];
            },
            getDayShengXiao: function() {
              return a.SHENGXIAO[this._p.dayZhiIndex + 1];
            },
            getTimeShengXiao: function() {
              return a.SHENGXIAO[this._p.timeZhiIndex + 1];
            },
            getYearInChinese: function() {
              for (var r = this._p.year + "", o = "", c = 48, C = 0, B = r.length; C < B; C++)
                o += a.NUMBER[r.charCodeAt(C) - c];
              return o;
            },
            getMonthInChinese: function() {
              var r = this._p.month;
              return (r < 0 ? "闰" : "") + a.MONTH[Math.abs(r)];
            },
            getDayInChinese: function() {
              return a.DAY[this._p.day];
            },
            getPengZuGan: function() {
              return a.PENGZU_GAN[this._p.dayGanIndex + 1];
            },
            getPengZuZhi: function() {
              return a.PENGZU_ZHI[this._p.dayZhiIndex + 1];
            },
            getPositionXi: function() {
              return this.getDayPositionXi();
            },
            getPositionXiDesc: function() {
              return this.getDayPositionXiDesc();
            },
            getPositionYangGui: function() {
              return this.getDayPositionYangGui();
            },
            getPositionYangGuiDesc: function() {
              return this.getDayPositionYangGuiDesc();
            },
            getPositionYinGui: function() {
              return this.getDayPositionYinGui();
            },
            getPositionYinGuiDesc: function() {
              return this.getDayPositionYinGuiDesc();
            },
            getPositionFu: function() {
              return this.getDayPositionFu();
            },
            getPositionFuDesc: function() {
              return this.getDayPositionFuDesc();
            },
            getPositionCai: function() {
              return this.getDayPositionCai();
            },
            getPositionCaiDesc: function() {
              return this.getDayPositionCaiDesc();
            },
            getDayPositionXi: function() {
              return a.POSITION_XI[this._p.dayGanIndex + 1];
            },
            getDayPositionXiDesc: function() {
              return a.POSITION_DESC[this.getDayPositionXi()];
            },
            getDayPositionYangGui: function() {
              return a.POSITION_YANG_GUI[this._p.dayGanIndex + 1];
            },
            getDayPositionYangGuiDesc: function() {
              return a.POSITION_DESC[this.getDayPositionYangGui()];
            },
            getDayPositionYinGui: function() {
              return a.POSITION_YIN_GUI[this._p.dayGanIndex + 1];
            },
            getDayPositionYinGuiDesc: function() {
              return a.POSITION_DESC[this.getDayPositionYinGui()];
            },
            getDayPositionFu: function(r) {
              return (r === 1 ? a.POSITION_FU : a.POSITION_FU_2)[this._p.dayGanIndex + 1];
            },
            getDayPositionFuDesc: function(r) {
              return a.POSITION_DESC[this.getDayPositionFu(r)];
            },
            getDayPositionCai: function() {
              return a.POSITION_CAI[this._p.dayGanIndex + 1];
            },
            getDayPositionCaiDesc: function() {
              return a.POSITION_DESC[this.getDayPositionCai()];
            },
            getTimePositionXi: function() {
              return a.POSITION_XI[this._p.timeGanIndex + 1];
            },
            getTimePositionXiDesc: function() {
              return a.POSITION_DESC[this.getTimePositionXi()];
            },
            getTimePositionYangGui: function() {
              return a.POSITION_YANG_GUI[this._p.timeGanIndex + 1];
            },
            getTimePositionYangGuiDesc: function() {
              return a.POSITION_DESC[this.getTimePositionYangGui()];
            },
            getTimePositionYinGui: function() {
              return a.POSITION_YIN_GUI[this._p.timeGanIndex + 1];
            },
            getTimePositionYinGuiDesc: function() {
              return a.POSITION_DESC[this.getTimePositionYinGui()];
            },
            getTimePositionFu: function(r) {
              return (r === 1 ? a.POSITION_FU : a.POSITION_FU_2)[this._p.timeGanIndex + 1];
            },
            getTimePositionFuDesc: function(r) {
              return a.POSITION_DESC[this.getTimePositionFu(r)];
            },
            getTimePositionCai: function() {
              return a.POSITION_CAI[this._p.timeGanIndex + 1];
            },
            getTimePositionCaiDesc: function() {
              return a.POSITION_DESC[this.getTimePositionCai()];
            },
            getDayPositionTaiSui: function(r) {
              var o, c;
              switch (r) {
                case 1:
                  o = this.getDayInGanZhi(), c = this._p.yearZhiIndex;
                  break;
                case 3:
                  o = this.getDayInGanZhi(), c = this._p.yearZhiIndexExact;
                  break;
                default:
                  o = this.getDayInGanZhiExact2(), c = this._p.yearZhiIndexByLiChun;
              }
              var C;
              return [k.getMessage("jz.jiaZi"), k.getMessage("jz.yiChou"), k.getMessage("jz.bingYin"), k.getMessage("jz.dingMao"), k.getMessage("jz.wuChen"), k.getMessage("jz.jiSi")].join(",").indexOf(o) > -1 ? C = k.getMessage("bg.zhen") : [k.getMessage("jz.bingZi"), k.getMessage("jz.dingChou"), k.getMessage("jz.wuYin"), k.getMessage("jz.jiMao"), k.getMessage("jz.gengChen"), k.getMessage("jz.xinSi")].join(",").indexOf(o) > -1 ? C = k.getMessage("bg.li") : [k.getMessage("jz.wuZi"), k.getMessage("jz.jiChou"), k.getMessage("jz.gengYin"), k.getMessage("jz.xinMao"), k.getMessage("jz.renChen"), k.getMessage("jz.guiSi")].join(",").indexOf(o) > -1 ? C = k.getMessage("ps.center") : [k.getMessage("jz.gengZi"), k.getMessage("jz.xinChou"), k.getMessage("jz.renYin"), k.getMessage("jz.guiMao"), k.getMessage("jz.jiaChen"), k.getMessage("jz.yiSi")].join(",").indexOf(o) > -1 ? C = k.getMessage("bg.dui") : [k.getMessage("jz.renZi"), k.getMessage("jz.guiChou"), k.getMessage("jz.jiaYin"), k.getMessage("jz.yiMao"), k.getMessage("jz.bingChen"), k.getMessage("jz.dingSi")].join(",").indexOf(o) > -1 ? C = k.getMessage("bg.kan") : C = a.POSITION_TAI_SUI_YEAR[c], C;
            },
            getDayPositionTaiSuiDesc: function(r) {
              return a.POSITION_DESC[this.getDayPositionTaiSui(r)];
            },
            getMonthPositionTaiSui: function(r) {
              var o, c;
              switch (r) {
                case 3:
                  o = this._p.monthZhiIndexExact, c = this._p.monthGanIndexExact;
                  break;
                default:
                  o = this._p.monthZhiIndex, c = this._p.monthGanIndex;
              }
              var C = o - a.BASE_MONTH_ZHI_INDEX;
              return C < 0 && (C += 12), [k.getMessage("bg.gen"), a.POSITION_GAN[c], k.getMessage("bg.kun"), k.getMessage("bg.xun")][C % 4];
            },
            getMonthPositionTaiSuiDesc: function(r) {
              return a.POSITION_DESC[this.getMonthPositionTaiSui(r)];
            },
            getYearPositionTaiSui: function(r) {
              var o;
              switch (r) {
                case 1:
                  o = this._p.yearZhiIndex;
                  break;
                case 3:
                  o = this._p.yearZhiIndexExact;
                  break;
                default:
                  o = this._p.yearZhiIndexByLiChun;
              }
              return a.POSITION_TAI_SUI_YEAR[o];
            },
            getYearPositionTaiSuiDesc: function(r) {
              return a.POSITION_DESC[this.getYearPositionTaiSui(r)];
            },
            _checkLang: function() {
              var r = k.getLanguage();
              if (this._p.lang !== r) {
                for (var o = 0, c = a.JIE_QI_IN_USE.length; o < c; o++) {
                  var C = a.JIE_QI_IN_USE[o], B = this._p.jieQiList[o], j = this._p.jieQi[B];
                  this._p.jieQiList[o] = C, this._p.jieQi[C] = j;
                }
                this._p.lang = r;
              }
            },
            _getJieQiSolar: function(r) {
              return this._checkLang(), this._p.jieQi[r];
            },
            getChong: function() {
              return this.getDayChong();
            },
            getChongGan: function() {
              return this.getDayChongGan();
            },
            getChongGanTie: function() {
              return this.getDayChongGanTie();
            },
            getChongShengXiao: function() {
              return this.getDayChongShengXiao();
            },
            getChongDesc: function() {
              return this.getDayChongDesc();
            },
            getSha: function() {
              return this.getDaySha();
            },
            getDayChong: function() {
              return a.CHONG[this._p.dayZhiIndex];
            },
            getDayChongGan: function() {
              return a.CHONG_GAN[this._p.dayGanIndex];
            },
            getDayChongGanTie: function() {
              return a.CHONG_GAN_TIE[this._p.dayGanIndex];
            },
            getDayChongShengXiao: function() {
              for (var r = this.getChong(), o = 0, c = a.ZHI.length; o < c; o++)
                if (a.ZHI[o] === r)
                  return a.SHENGXIAO[o];
              return "";
            },
            getDayChongDesc: function() {
              return "(" + this.getDayChongGan() + this.getDayChong() + ")" + this.getDayChongShengXiao();
            },
            getDaySha: function() {
              return a.SHA[this.getDayZhi()];
            },
            getTimeChong: function() {
              return a.CHONG[this._p.timeZhiIndex];
            },
            getTimeChongGan: function() {
              return a.CHONG_GAN[this._p.timeGanIndex];
            },
            getTimeChongGanTie: function() {
              return a.CHONG_GAN_TIE[this._p.timeGanIndex];
            },
            getTimeChongShengXiao: function() {
              for (var r = this.getTimeChong(), o = 0, c = a.ZHI.length; o < c; o++)
                if (a.ZHI[o] === r)
                  return a.SHENGXIAO[o];
              return "";
            },
            getTimeChongDesc: function() {
              return "(" + this.getTimeChongGan() + this.getTimeChong() + ")" + this.getTimeChongShengXiao();
            },
            getTimeSha: function() {
              return a.SHA[this.getTimeZhi()];
            },
            getYearNaYin: function() {
              return a.NAYIN[this.getYearInGanZhi()];
            },
            getMonthNaYin: function() {
              return a.NAYIN[this.getMonthInGanZhi()];
            },
            getDayNaYin: function() {
              return a.NAYIN[this.getDayInGanZhi()];
            },
            getTimeNaYin: function() {
              return a.NAYIN[this.getTimeInGanZhi()];
            },
            getSeason: function() {
              return a.SEASON[Math.abs(this._p.month)];
            },
            _convertJieQi: function(r) {
              var o = r;
              return o === "DONG_ZHI" ? o = k.getMessage("jq.dongZhi") : o === "DA_HAN" ? o = k.getMessage("jq.daHan") : o === "XIAO_HAN" ? o = k.getMessage("jq.xiaoHan") : o === "LI_CHUN" ? o = k.getMessage("jq.liChun") : o === "DA_XUE" ? o = k.getMessage("jq.daXue") : o === "YU_SHUI" ? o = k.getMessage("jq.yuShui") : o === "JING_ZHE" && (o = k.getMessage("jq.jingZhe")), o;
            },
            getJie: function() {
              for (var r = 0, o = a.JIE_QI_IN_USE.length; r < o; r += 2) {
                var c = a.JIE_QI_IN_USE[r], C = this._getJieQiSolar(c);
                if (C.getYear() === this._p.solar.getYear() && C.getMonth() === this._p.solar.getMonth() && C.getDay() === this._p.solar.getDay())
                  return this._convertJieQi(c);
              }
              return "";
            },
            getQi: function() {
              for (var r = 1, o = a.JIE_QI_IN_USE.length; r < o; r += 2) {
                var c = a.JIE_QI_IN_USE[r], C = this._getJieQiSolar(c);
                if (C.getYear() === this._p.solar.getYear() && C.getMonth() === this._p.solar.getMonth() && C.getDay() === this._p.solar.getDay())
                  return this._convertJieQi(c);
              }
              return "";
            },
            getJieQi: function() {
              for (var r in this._p.jieQi) {
                var o = this._getJieQiSolar(r);
                if (o.getYear() === this._p.solar.getYear() && o.getMonth() === this._p.solar.getMonth() && o.getDay() === this._p.solar.getDay())
                  return this._convertJieQi(r);
              }
              return "";
            },
            getWeek: function() {
              return this._p.weekIndex;
            },
            getWeekInChinese: function() {
              return G.WEEK[this.getWeek()];
            },
            getXiu: function() {
              return a.XIU[this.getDayZhi() + this.getWeek()];
            },
            getXiuLuck: function() {
              return a.XIU_LUCK[this.getXiu()];
            },
            getXiuSong: function() {
              return a.XIU_SONG[this.getXiu()];
            },
            getZheng: function() {
              return a.ZHENG[this.getXiu()];
            },
            getAnimal: function() {
              return a.ANIMAL[this.getXiu()];
            },
            getGong: function() {
              return a.GONG[this.getXiu()];
            },
            getShou: function() {
              return a.SHOU[this.getGong()];
            },
            getFestivals: function() {
              var r = [], o = a.FESTIVAL[this._p.month + "-" + this._p.day];
              return o && r.push(o), Math.abs(this._p.month) === 12 && this._p.day >= 29 && this._p.year !== this.next(1).getYear() && r.push(k.getMessage("jr.chuXi")), r;
            },
            getOtherFestivals: function() {
              var r = [], o = a.OTHER_FESTIVAL[this._p.month + "-" + this._p.day];
              o && (r = r.concat(o));
              var c = this._p.solar.toYmd();
              this._p.solar.toYmd() === this._getJieQiSolar(k.getMessage("jq.qingMing")).next(-1).toYmd() && r.push("寒食节");
              var C = this._getJieQiSolar(k.getMessage("jq.liChun")), B = 4 - C.getLunar().getDayGanIndex();
              return B < 0 && (B += 10), c === C.next(B + 40).toYmd() && r.push("春社"), C = this._getJieQiSolar(k.getMessage("jq.liQiu")), B = 4 - C.getLunar().getDayGanIndex(), B < 0 && (B += 10), c === C.next(B + 40).toYmd() && r.push("秋社"), r;
            },
            getBaZi: function() {
              var r = this.getEightChar(), o = [];
              return o.push(r.getYear()), o.push(r.getMonth()), o.push(r.getDay()), o.push(r.getTime()), o;
            },
            getBaZiWuXing: function() {
              var r = this.getEightChar(), o = [];
              return o.push(r.getYearWuXing()), o.push(r.getMonthWuXing()), o.push(r.getDayWuXing()), o.push(r.getTimeWuXing()), o;
            },
            getBaZiNaYin: function() {
              var r = this.getEightChar(), o = [];
              return o.push(r.getYearNaYin()), o.push(r.getMonthNaYin()), o.push(r.getDayNaYin()), o.push(r.getTimeNaYin()), o;
            },
            getBaZiShiShenGan: function() {
              var r = this.getEightChar(), o = [];
              return o.push(r.getYearShiShenGan()), o.push(r.getMonthShiShenGan()), o.push(r.getDayShiShenGan()), o.push(r.getTimeShiShenGan()), o;
            },
            getBaZiShiShenZhi: function() {
              var r = this.getEightChar(), o = [];
              return o.push(r.getYearShiShenZhi()[0]), o.push(r.getMonthShiShenZhi()[0]), o.push(r.getDayShiShenZhi()[0]), o.push(r.getTimeShiShenZhi()[0]), o;
            },
            getBaZiShiShenYearZhi: function() {
              return this.getEightChar().getYearShiShenZhi();
            },
            getBaZiShiShenMonthZhi: function() {
              return this.getEightChar().getMonthShiShenZhi();
            },
            getBaZiShiShenDayZhi: function() {
              return this.getEightChar().getDayShiShenZhi();
            },
            getBaZiShiShenTimeZhi: function() {
              return this.getEightChar().getTimeShiShenZhi();
            },
            getZhiXing: function() {
              var r = this._p.dayZhiIndex - this._p.monthZhiIndex;
              return r < 0 && (r += 12), a.ZHI_XING[r + 1];
            },
            getDayTianShen: function() {
              var r = this.getMonthZhi(), o = a.ZHI_TIAN_SHEN_OFFSET[r];
              return a.TIAN_SHEN[(this._p.dayZhiIndex + o) % 12 + 1];
            },
            getTimeTianShen: function() {
              var r = this.getDayZhiExact(), o = a.ZHI_TIAN_SHEN_OFFSET[r];
              return a.TIAN_SHEN[(this._p.timeZhiIndex + o) % 12 + 1];
            },
            getDayTianShenType: function() {
              return a.TIAN_SHEN_TYPE[this.getDayTianShen()];
            },
            getTimeTianShenType: function() {
              return a.TIAN_SHEN_TYPE[this.getTimeTianShen()];
            },
            getDayTianShenLuck: function() {
              return a.TIAN_SHEN_TYPE_LUCK[this.getDayTianShenType()];
            },
            getTimeTianShenLuck: function() {
              return a.TIAN_SHEN_TYPE_LUCK[this.getTimeTianShenType()];
            },
            getDayPositionTai: function() {
              return a.POSITION_TAI_DAY[a.getJiaZiIndex(this.getDayInGanZhi())];
            },
            getMonthPositionTai: function() {
              var r = this._p.month;
              return r < 0 ? "" : a.POSITION_TAI_MONTH[r - 1];
            },
            getDayYi: function(r) {
              return r *= 1, isNaN(r) && (r = 1), a.getDayYi(r === 2 ? this.getMonthInGanZhiExact() : this.getMonthInGanZhi(), this.getDayInGanZhi());
            },
            getDayJi: function(r) {
              return r *= 1, isNaN(r) && (r = 1), a.getDayJi(r === 2 ? this.getMonthInGanZhiExact() : this.getMonthInGanZhi(), this.getDayInGanZhi());
            },
            getDayJiShen: function() {
              return a.getDayJiShen(this.getMonthZhiIndex(), this.getDayInGanZhi());
            },
            getDayXiongSha: function() {
              return a.getDayXiongSha(this.getMonthZhiIndex(), this.getDayInGanZhi());
            },
            getTimeYi: function() {
              return a.getTimeYi(this.getDayInGanZhiExact(), this.getTimeInGanZhi());
            },
            getTimeJi: function() {
              return a.getTimeJi(this.getDayInGanZhiExact(), this.getTimeInGanZhi());
            },
            getYueXiang: function() {
              return a.YUE_XIANG[this._p.day];
            },
            _getYearNineStar: function(r) {
              var o = a.getJiaZiIndex(r) + 1, c = a.getJiaZiIndex(this.getYearInGanZhi()) + 1, C = o - c;
              C > 1 ? C -= 60 : C < -1 && (C += 60);
              var B = Math.floor((this._p.year + C + 2696) / 60) % 3, j = (62 + B * 3 - o) % 9;
              return j === 0 && (j = 9), _.fromIndex(j - 1);
            },
            getYearNineStar: function(r) {
              var o;
              switch (r) {
                case 1:
                  o = this.getYearInGanZhi();
                  break;
                case 3:
                  o = this.getYearInGanZhiExact();
                  break;
                default:
                  o = this.getYearInGanZhiByLiChun();
              }
              return this._getYearNineStar(o);
            },
            getMonthNineStar: function(r) {
              var o, c;
              switch (r) {
                case 1:
                  o = this._p.yearZhiIndex, c = this._p.monthZhiIndex;
                  break;
                case 3:
                  o = this._p.yearZhiIndexExact, c = this._p.monthZhiIndexExact;
                  break;
                default:
                  o = this._p.yearZhiIndexByLiChun, c = this._p.monthZhiIndex;
              }
              var C = 27 - o % 3 * 3;
              return c < a.BASE_MONTH_ZHI_INDEX && (C -= 3), _.fromIndex((C - c) % 9);
            },
            getDayNineStar: function() {
              var r = this._p.solar.toYmd(), o = this._getJieQiSolar(k.getMessage("jq.dongZhi")), c = this._getJieQiSolar("DONG_ZHI"), C = this._getJieQiSolar(k.getMessage("jq.xiaZhi")), B = a.getJiaZiIndex(o.getLunar().getDayInGanZhi()), j = a.getJiaZiIndex(c.getLunar().getDayInGanZhi()), M = a.getJiaZiIndex(C.getLunar().getDayInGanZhi()), O, Z, K;
              B > 29 ? O = o.next(60 - B) : O = o.next(-B);
              var F0 = O.toYmd();
              j > 29 ? Z = c.next(60 - j) : Z = c.next(-j);
              var d0 = Z.toYmd();
              M > 29 ? K = C.next(60 - M) : K = C.next(-M);
              var C0 = K.toYmd(), I0 = 0;
              return r >= F0 && r < C0 ? I0 = this._p.solar.subtract(O) % 9 : r >= C0 && r < d0 ? I0 = 8 - this._p.solar.subtract(K) % 9 : r >= d0 ? I0 = this._p.solar.subtract(Z) % 9 : r < F0 && (I0 = (8 + O.subtract(this._p.solar)) % 9), _.fromIndex(I0);
            },
            getTimeNineStar: function() {
              var r = this._p.solar.toYmd(), o = !1;
              (r >= this._getJieQiSolar(k.getMessage("jq.dongZhi")).toYmd() && r < this._getJieQiSolar(k.getMessage("jq.xiaZhi")).toYmd() || r >= this._getJieQiSolar("DONG_ZHI").toYmd()) && (o = !0);
              var c = o ? [0, 3, 6] : [8, 5, 2], C = c[this.getDayZhiIndex() % 3], B = this.getTimeZhiIndex(), j = o ? C + B : C + 9 - B;
              return _.fromIndex(j % 9);
            },
            getSolar: function() {
              return this._p.solar;
            },
            getJieQiTable: function() {
              return this._checkLang(), this._p.jieQi;
            },
            getJieQiList: function() {
              return this._p.jieQiList;
            },
            getNextJie: function(r) {
              for (var o = [], c = 0, C = a.JIE_QI_IN_USE.length / 2; c < C; c++)
                o.push(a.JIE_QI_IN_USE[c * 2]);
              return this._getNearJieQi(!0, o, r);
            },
            getPrevJie: function(r) {
              for (var o = [], c = 0, C = a.JIE_QI_IN_USE.length / 2; c < C; c++)
                o.push(a.JIE_QI_IN_USE[c * 2]);
              return this._getNearJieQi(!1, o, r);
            },
            getNextQi: function(r) {
              for (var o = [], c = 0, C = a.JIE_QI_IN_USE.length / 2; c < C; c++)
                o.push(a.JIE_QI_IN_USE[c * 2 + 1]);
              return this._getNearJieQi(!0, o, r);
            },
            getPrevQi: function(r) {
              for (var o = [], c = 0, C = a.JIE_QI_IN_USE.length / 2; c < C; c++)
                o.push(a.JIE_QI_IN_USE[c * 2 + 1]);
              return this._getNearJieQi(!1, o, r);
            },
            getNextJieQi: function(r) {
              return this._getNearJieQi(!0, null, r);
            },
            getPrevJieQi: function(r) {
              return this._getNearJieQi(!1, null, r);
            },
            _buildJieQi: function(r, o) {
              for (var c = !1, C = !1, B = 0, j = a.JIE_QI.length; B < j; B++)
                if (a.JIE_QI[B] === r) {
                  B % 2 === 0 ? C = !0 : c = !0;
                  break;
                }
              return {
                _p: {
                  name: r,
                  solar: o,
                  jie: c,
                  qi: C
                },
                getName: function() {
                  return this._p.name;
                },
                getSolar: function() {
                  return this._p.solar;
                },
                setName: function(M) {
                  this._p.name = M;
                },
                setSolar: function(M) {
                  this._p.solar = M;
                },
                isJie: function() {
                  return this._p.jie;
                },
                isQi: function() {
                  return this._p.qi;
                },
                toString: function() {
                  return this.getName();
                }
              };
            },
            _getNearJieQi: function(r, o, c) {
              var C = null, B = null, j = {}, M = !1;
              if (o != null)
                for (var O = 0, Z = o.length; O < Z; O++)
                  j[o[O]] = !0, M = !0;
              var K = this._p.solar[c ? "toYmd" : "toYmdHms"]();
              for (var F0 in this._p.jieQi) {
                var d0 = this._convertJieQi(F0);
                if (!(M && !j[d0])) {
                  var C0 = this._getJieQiSolar(F0), I0 = C0[c ? "toYmd" : "toYmdHms"]();
                  if (r) {
                    if (I0 <= K)
                      continue;
                    (B == null || I0 < B[c ? "toYmd" : "toYmdHms"]()) && (C = d0, B = C0);
                  } else {
                    if (I0 > K)
                      continue;
                    (B == null || I0 > B[c ? "toYmd" : "toYmdHms"]()) && (C = d0, B = C0);
                  }
                }
              }
              return B == null ? null : this._buildJieQi(C, B);
            },
            getCurrentJieQi: function() {
              for (var r in this._p.jieQi) {
                var o = this._getJieQiSolar(r);
                if (o.getYear() === this._p.solar.getYear() && o.getMonth() === this._p.solar.getMonth() && o.getDay() === this._p.solar.getDay())
                  return this._buildJieQi(this._convertJieQi(r), o);
              }
              return null;
            },
            getCurrentJie: function() {
              for (var r = 0, o = a.JIE_QI_IN_USE.length; r < o; r += 2) {
                var c = a.JIE_QI_IN_USE[r], C = this._getJieQiSolar(c);
                if (C.getYear() === this._p.solar.getYear() && C.getMonth() === this._p.solar.getMonth() && C.getDay() === this._p.solar.getDay())
                  return this._buildJieQi(this._convertJieQi(c), C);
              }
              return null;
            },
            getCurrentQi: function() {
              for (var r = 1, o = a.JIE_QI_IN_USE.length; r < o; r += 2) {
                var c = a.JIE_QI_IN_USE[r], C = this._getJieQiSolar(c);
                if (C.getYear() === this._p.solar.getYear() && C.getMonth() === this._p.solar.getMonth() && C.getDay() === this._p.solar.getDay())
                  return this._buildJieQi(this._convertJieQi(c), C);
              }
              return null;
            },
            getEightChar: function() {
              return this._p.eightChar || (this._p.eightChar = r0.fromLunar(this)), this._p.eightChar;
            },
            next: function(r) {
              return this._p.solar.next(r).getLunar();
            },
            getYearXun: function() {
              return a.getXun(this.getYearInGanZhi());
            },
            getMonthXun: function() {
              return a.getXun(this.getMonthInGanZhi());
            },
            getDayXun: function() {
              return a.getXun(this.getDayInGanZhi());
            },
            getTimeXun: function() {
              return a.getXun(this.getTimeInGanZhi());
            },
            getYearXunByLiChun: function() {
              return a.getXun(this.getYearInGanZhiByLiChun());
            },
            getYearXunExact: function() {
              return a.getXun(this.getYearInGanZhiExact());
            },
            getMonthXunExact: function() {
              return a.getXun(this.getMonthInGanZhiExact());
            },
            getDayXunExact: function() {
              return a.getXun(this.getDayInGanZhiExact());
            },
            getDayXunExact2: function() {
              return a.getXun(this.getDayInGanZhiExact2());
            },
            getYearXunKong: function() {
              return a.getXunKong(this.getYearInGanZhi());
            },
            getMonthXunKong: function() {
              return a.getXunKong(this.getMonthInGanZhi());
            },
            getDayXunKong: function() {
              return a.getXunKong(this.getDayInGanZhi());
            },
            getTimeXunKong: function() {
              return a.getXunKong(this.getTimeInGanZhi());
            },
            getYearXunKongByLiChun: function() {
              return a.getXunKong(this.getYearInGanZhiByLiChun());
            },
            getYearXunKongExact: function() {
              return a.getXunKong(this.getYearInGanZhiExact());
            },
            getMonthXunKongExact: function() {
              return a.getXunKong(this.getMonthInGanZhiExact());
            },
            getDayXunKongExact: function() {
              return a.getXunKong(this.getDayInGanZhiExact());
            },
            getDayXunKongExact2: function() {
              return a.getXunKong(this.getDayInGanZhiExact2());
            },
            toString: function() {
              return this.getYearInChinese() + "年" + this.getMonthInChinese() + "月" + this.getDayInChinese();
            },
            toFullString: function() {
              var r = this.toString();
              r += " " + this.getYearInGanZhi() + "(" + this.getYearShengXiao() + ")年", r += " " + this.getMonthInGanZhi() + "(" + this.getMonthShengXiao() + ")月", r += " " + this.getDayInGanZhi() + "(" + this.getDayShengXiao() + ")日", r += " " + this.getTimeZhi() + "(" + this.getTimeShengXiao() + ")时", r += " 纳音[" + this.getYearNaYin() + " " + this.getMonthNaYin() + " " + this.getDayNaYin() + " " + this.getTimeNaYin() + "]", r += " 星期" + this.getWeekInChinese();
              var o = this.getFestivals(), c, C;
              for (c = 0, C = o.length; c < C; c++)
                r += " (" + o[c] + ")";
              for (o = this.getOtherFestivals(), c = 0, C = o.length; c < C; c++)
                r += " (" + o[c] + ")";
              var B = this.getJieQi();
              return B.length > 0 && (r += " [" + B + "]"), r += " " + this.getGong() + "方" + this.getShou(), r += " 星宿[" + this.getXiu() + this.getZheng() + this.getAnimal() + "](" + this.getXiuLuck() + ")", r += " 彭祖百忌[" + this.getPengZuGan() + " " + this.getPengZuZhi() + "]", r += " 喜神方位[" + this.getDayPositionXi() + "](" + this.getDayPositionXiDesc() + ")", r += " 阳贵神方位[" + this.getDayPositionYangGui() + "](" + this.getDayPositionYangGuiDesc() + ")", r += " 阴贵神方位[" + this.getDayPositionYinGui() + "](" + this.getDayPositionYinGuiDesc() + ")", r += " 福神方位[" + this.getDayPositionFu() + "](" + this.getDayPositionFuDesc() + ")", r += " 财神方位[" + this.getDayPositionCai() + "](" + this.getDayPositionCaiDesc() + ")", r += " 冲[" + this.getDayChongDesc() + "]", r += " 煞[" + this.getDaySha() + "]", r;
            },
            _buildNameAndIndex: function(r, o) {
              return {
                _p: {
                  name: r,
                  index: o
                },
                getName: function() {
                  return this._p.name;
                },
                setName: function(c) {
                  this._p.name = c;
                },
                getIndex: function() {
                  return this._p.index;
                },
                setIndex: function(c) {
                  this._p.index = c;
                },
                toString: function() {
                  return this.getName();
                },
                toFullString: function() {
                  return this.getName() + "第" + this.getIndex() + "天";
                }
              };
            },
            getShuJiu: function() {
              var r = p.fromYmd(this._p.solar.getYear(), this._p.solar.getMonth(), this._p.solar.getDay()), o = this._getJieQiSolar("DONG_ZHI"), c = p.fromYmd(o.getYear(), o.getMonth(), o.getDay());
              r.isBefore(c) && (o = this._getJieQiSolar(k.getMessage("jq.dongZhi")), c = p.fromYmd(o.getYear(), o.getMonth(), o.getDay()));
              var C = p.fromYmd(o.getYear(), o.getMonth(), o.getDay()).next(81);
              if (r.isBefore(c) || !r.isBefore(C))
                return null;
              var B = r.subtract(c);
              return this._buildNameAndIndex(a.NUMBER[Math.floor(B / 9) + 1] + "九", B % 9 + 1);
            },
            getFu: function() {
              var r = p.fromYmd(this._p.solar.getYear(), this._p.solar.getMonth(), this._p.solar.getDay()), o = this._getJieQiSolar(k.getMessage("jq.xiaZhi")), c = this._getJieQiSolar(k.getMessage("jq.liQiu")), C = p.fromYmd(o.getYear(), o.getMonth(), o.getDay()), B = 6 - o.getLunar().getDayGanIndex();
              if (B < 0 && (B += 10), B += 20, C = C.next(B), r.isBefore(C))
                return null;
              var j = r.subtract(C);
              if (j < 10)
                return this._buildNameAndIndex("初伏", j + 1);
              if (C = C.next(10), j = r.subtract(C), j < 10)
                return this._buildNameAndIndex("中伏", j + 1);
              C = C.next(10);
              var M = p.fromYmd(c.getYear(), c.getMonth(), c.getDay());
              if (j = r.subtract(C), M.isAfter(C)) {
                if (j < 10)
                  return this._buildNameAndIndex("中伏", j + 11);
                C = C.next(10), j = r.subtract(C);
              }
              return j < 10 ? this._buildNameAndIndex("末伏", j + 1) : null;
            },
            getLiuYao: function() {
              return a.LIU_YAO[(Math.abs(this._p.month) + this._p.day - 2) % 6];
            },
            getWuHou: function() {
              var r = this.getPrevJieQi(!0), o = a.find(r.getName(), a.JIE_QI), c = p.fromYmd(this._p.solar.getYear(), this._p.solar.getMonth(), this._p.solar.getDay()), C = r.getSolar(), B = p.fromYmd(C.getYear(), C.getMonth(), C.getDay()), j = Math.floor(c.subtract(B) / 5);
              return j > 2 && (j = 2), a.WU_HOU[(o.index * 3 + j) % a.WU_HOU.length];
            },
            getHou: function() {
              var r = this.getPrevJieQi(!0), o = this._p.solar.subtract(r.getSolar()), c = a.HOU.length - 1, C = Math.floor(o / 5);
              return C > c && (C = c), r.getName() + " " + a.HOU[C];
            },
            getDayLu: function() {
              var r = a.LU[this.getDayGan()], o = a.LU[this.getDayZhi()], c = r + "命互禄";
              return o && (c += " " + o + "命进禄"), c;
            },
            getTime: function() {
              return t0.fromYmdHms(this._p.year, this._p.month, this._p.day, this._p.hour, this._p.minute, this._p.second);
            },
            getTimes: function() {
              var r = [];
              r.push(t0.fromYmdHms(this._p.year, this._p.month, this._p.day, 0, 0, 0));
              for (var o = 0; o < 12; o++)
                r.push(t0.fromYmdHms(this._p.year, this._p.month, this._p.day, (o + 1) * 2 - 1, 0, 0));
              return r;
            },
            getFoto: function() {
              return o0.fromLunar(this);
            },
            getTao: function() {
              return s0.fromLunar(this);
            }
          };
        };
        return {
          fromYmdHms: function(D, A, I, L, w, y) {
            return l(D, A, I, L, w, y);
          },
          fromYmd: function(D, A, I) {
            return l(D, A, I, 0, 0, 0);
          },
          fromSolar: function(D) {
            return f(D);
          },
          fromDate: function(D) {
            return S(D);
          }
        };
      })(), N = /* @__PURE__ */ (function() {
        var s = function(t, i) {
          var u = p.fromDate(t);
          return n(u.getYear(), u.getMonth(), u.getDay(), i);
        }, n = function(t, i, u, g) {
          var d = t, f = i, S = u;
          if (t *= 1, isNaN(t))
            throw new Error("wrong solar year " + d);
          if (i *= 1, isNaN(i))
            throw new Error("wrong solar month " + f);
          if (u *= 1, isNaN(u))
            throw new Error("wrong solar day " + S);
          return g *= 1, isNaN(g) && (g = 0), {
            _p: {
              year: t,
              month: i,
              day: u,
              start: g
            },
            getYear: function() {
              return this._p.year;
            },
            getMonth: function() {
              return this._p.month;
            },
            getDay: function() {
              return this._p.day;
            },
            getStart: function() {
              return this._p.start;
            },
            /**
             * 获取当前日期是在当月第几周
             * @return number 周序号，从1开始
             */
            getIndex: function() {
              var l = p.fromYmd(this._p.year, this._p.month, 1).getWeek() - this._p.start;
              return l < 0 && (l += 7), Math.ceil((this._p.day + l) / 7);
            },
            /**
             * 获取当前日期是在当年第几周
             * @return number 周序号，从1开始
             */
            getIndexInYear: function() {
              var l = p.fromYmd(this._p.year, 1, 1).getWeek() - this._p.start;
              return l < 0 && (l += 7), Math.ceil((G.getDaysInYear(this._p.year, this._p.month, this._p.day) + l) / 7);
            },
            /**
             * 周推移
             * @param weeks 推移的周数，负数为倒推
             * @param separateMonth 是否按月单独计算
             * @return object 推移后的阳历周
             */
            next: function(l, E) {
              var D = l;
              if (l *= 1, isNaN(l))
                throw new Error("wrong weeks " + D);
              var A = this._p.start;
              if (l === 0)
                return n(this._p.year, this._p.month, this._p.day, A);
              var I = p.fromYmd(this._p.year, this._p.month, this._p.day);
              if (E) {
                for (var L = l, w = n(this._p.year, this._p.month, this._p.day, A), y = this._p.month, h = L > 0; L !== 0; ) {
                  I = I.next(h ? 7 : -7), w = n(I.getYear(), I.getMonth(), I.getDay(), A);
                  var x = w.getMonth();
                  if (y !== x) {
                    var m = w.getIndex();
                    if (h)
                      if (m === 1) {
                        var r = w.getFirstDay();
                        w = n(r.getYear(), r.getMonth(), r.getDay(), A), x = w.getMonth();
                      } else
                        I = p.fromYmd(w.getYear(), w.getMonth(), 1), w = n(I.getYear(), I.getMonth(), I.getDay(), A);
                    else {
                      var o = G.getWeeksOfMonth(w.getYear(), w.getMonth(), A);
                      if (o === m) {
                        var c = w.getFirstDay().next(6);
                        w = n(c.getYear(), c.getMonth(), c.getDay(), A), x = w.getMonth();
                      } else
                        I = p.fromYmd(w.getYear(), w.getMonth(), G.getDaysOfMonth(w.getYear(), w.getMonth())), w = n(I.getYear(), I.getMonth(), I.getDay(), A);
                    }
                    y = x;
                  }
                  L -= h ? 1 : -1;
                }
                return w;
              } else
                return I = I.next(l * 7), n(I.getYear(), I.getMonth(), I.getDay(), A);
            },
            /**
             * 获取本周第一天的阳历日期（可能跨月）
             * @return object 本周第一天的阳历日期
             */
            getFirstDay: function() {
              var l = p.fromYmd(this._p.year, this._p.month, this._p.day), E = l.getWeek() - this._p.start;
              return E < 0 && (E += 7), l.next(-E);
            },
            /**
             * 获取本周第一天的阳历日期（仅限当月）
             * @return object 本周第一天的阳历日期
             */
            getFirstDayInMonth: function() {
              for (var l = 0, E = this.getDays(), D = 0; D < E.length; D++)
                if (this._p.month === E[D].getMonth()) {
                  l = D;
                  break;
                }
              return E[l];
            },
            /**
             * 获取本周的阳历日期列表（可能跨月）
             * @return Array 本周的阳历日期列表
             */
            getDays: function() {
              var l = this.getFirstDay(), E = [];
              E.push(l);
              for (var D = 1; D < 7; D++)
                E.push(l.next(D));
              return E;
            },
            /**
             * 获取本周的阳历日期列表（仅限当月）
             * @return Array 本周的阳历日期列表（仅限当月）
             */
            getDaysInMonth: function() {
              for (var l = this.getDays(), E = [], D = 0; D < l.length; D++) {
                var A = l[D];
                this._p.month === A.getMonth() && E.push(A);
              }
              return E;
            },
            toString: function() {
              return this.getYear() + "." + this.getMonth() + "." + this.getIndex();
            },
            toFullString: function() {
              return this.getYear() + "年" + this.getMonth() + "月第" + this.getIndex() + "周";
            }
          };
        };
        return {
          /**
           * 指定年月日生成当天所在的阳历周
           * @param y 年份
           * @param m 月份
           * @param d 日期
           * @param start 星期几作为一周的开始，1234560分别代表星期一至星期天
           * @return object 阳历周
           */
          fromYmd: function(t, i, u, g) {
            return n(t, i, u, g);
          },
          /**
           * 指定日期生成当天所在的阳历周
           * @param date 日期
           * @param start 星期几作为一周的开始，1234560分别代表星期一至星期天
           * @return object 阳历周
           */
          fromDate: function(t, i) {
            return s(t, i);
          }
        };
      })(), b = /* @__PURE__ */ (function() {
        var s = function(t) {
          var i = p.fromDate(t);
          return n(i.getYear(), i.getMonth());
        }, n = function(t, i) {
          var u = t, g = i;
          if (t *= 1, isNaN(t))
            throw new Error("wrong solar year " + u);
          if (i *= 1, isNaN(i))
            throw new Error("wrong solar month " + g);
          return {
            _p: {
              year: t,
              month: i
            },
            getYear: function() {
              return this._p.year;
            },
            getMonth: function() {
              return this._p.month;
            },
            next: function(d) {
              var f = d;
              if (d *= 1, isNaN(d))
                throw new Error("wrong months " + f);
              var S = d < 0 ? -1 : 1, l = Math.abs(d), E = this._p.year + Math.floor(l / 12) * S;
              return l = this._p.month + l % 12 * S, l > 12 ? (l -= 12, E++) : l < 1 && (l += 12, E--), n(E, l);
            },
            getDays: function() {
              var d = [], f = p.fromYmd(this._p.year, this._p.month, 1);
              d.push(f);
              for (var S = G.getDaysOfMonth(this._p.year, this._p.month), l = 1; l < S; l++)
                d.push(f.next(l));
              return d;
            },
            getWeeks: function(d) {
              d *= 1, isNaN(d) && (d = 0);
              for (var f = [], S = N.fromYmd(this._p.year, this._p.month, 1, d); ; ) {
                f.push(S), S = S.next(1, !1);
                var l = S.getFirstDay();
                if (l.getYear() > this._p.year || l.getMonth() > this._p.month)
                  break;
              }
              return f;
            },
            toString: function() {
              return this.getYear() + "-" + this.getMonth();
            },
            toFullString: function() {
              return this.getYear() + "年" + this.getMonth() + "月";
            }
          };
        };
        return {
          fromYm: function(t, i) {
            return n(t, i);
          },
          fromDate: function(t) {
            return s(t);
          }
        };
      })(), H = /* @__PURE__ */ (function() {
        var s = function(t) {
          var i = p.fromDate(t);
          return n(i.getYear(), i.getMonth());
        }, n = function(t, i) {
          var u = t, g = i;
          if (t *= 1, isNaN(t))
            throw new Error("wrong solar year " + u);
          if (i *= 1, isNaN(i))
            throw new Error("wrong solar month " + g);
          return {
            _p: {
              year: t,
              month: i
            },
            getYear: function() {
              return this._p.year;
            },
            getMonth: function() {
              return this._p.month;
            },
            /**
             * 获取当月是第几季度
             * @return number 季度序号，从1开始
             */
            getIndex: function() {
              return Math.ceil(this._p.month / 3);
            },
            /**
             * 季度推移
             * @param seasons 推移的季度数，负数为倒推
             * @return object 推移后的季度
             */
            next: function(d) {
              var f = d;
              if (d *= 1, isNaN(d))
                throw new Error("wrong seasons " + f);
              var S = b.fromYm(this._p.year, this._p.month).next(3 * d);
              return n(S.getYear(), S.getMonth());
            },
            /**
             * 获取本季度的月份
             * @return Array 本季度的月份列表
             */
            getMonths: function() {
              for (var d = [], f = this.getIndex() - 1, S = 0; S < 3; S++)
                d.push(b.fromYm(this._p.year, 3 * f + S + 1));
              return d;
            },
            toString: function() {
              return this.getYear() + "." + this.getIndex();
            },
            toFullString: function() {
              return this.getYear() + "年" + this.getIndex() + "季度";
            }
          };
        };
        return {
          fromYm: function(t, i) {
            return n(t, i);
          },
          fromDate: function(t) {
            return s(t);
          }
        };
      })(), Y = /* @__PURE__ */ (function() {
        var s = function(t) {
          var i = p.fromDate(t);
          return n(i.getYear(), i.getMonth());
        }, n = function(t, i) {
          var u = t, g = i;
          if (t *= 1, isNaN(t))
            throw new Error("wrong solar year " + u);
          if (i *= 1, isNaN(i))
            throw new Error("wrong solar month " + g);
          return {
            _p: {
              year: t,
              month: i
            },
            getYear: function() {
              return this._p.year;
            },
            getMonth: function() {
              return this._p.month;
            },
            /**
             * 获取当月是第几半年
             * @return number 半年序号，从1开始
             */
            getIndex: function() {
              return Math.ceil(this._p.month / 6);
            },
            /**
             * 半年推移
             * @param halfYears 推移的半年数，负数为倒推
             * @return object 推移后的半年
             */
            next: function(d) {
              var f = d;
              if (d *= 1, isNaN(d))
                throw new Error("wong halfYears " + f);
              var S = b.fromYm(this._p.year, this._p.month).next(6 * d);
              return n(S.getYear(), S.getMonth());
            },
            /**
             * 获取本半年的月份
             * @return Array 本半年的月份列表
             */
            getMonths: function() {
              for (var d = [], f = this.getIndex() - 1, S = 0; S < 6; S++)
                d.push(b.fromYm(this._p.year, 6 * f + S + 1));
              return d;
            },
            toString: function() {
              return this.getYear() + "." + this.getIndex();
            },
            toFullString: function() {
              return this.getYear() + "年" + ["上", "下"][this.getIndex() - 1] + "半年";
            }
          };
        };
        return {
          fromYm: function(t, i) {
            return n(t, i);
          },
          fromDate: function(t) {
            return s(t);
          }
        };
      })(), V = /* @__PURE__ */ (function() {
        var s = function(t) {
          return n(p.fromDate(t).getYear());
        }, n = function(t) {
          var i = t;
          if (t *= 1, isNaN(t))
            throw new Error("wrong solar year " + i);
          return {
            _p: {
              year: t
            },
            getYear: function() {
              return this._p.year;
            },
            next: function(u) {
              var g = u;
              if (u *= 1, isNaN(u))
                throw new Error("wrong years " + g);
              return n(this._p.year + u);
            },
            getMonths: function() {
              var u = [], g = b.fromYm(this._p.year, 1);
              u.push(g);
              for (var d = 1; d < 12; d++)
                u.push(g.next(d));
              return u;
            },
            toString: function() {
              return this.getYear() + "";
            },
            toFullString: function() {
              return this.getYear() + "年";
            }
          };
        };
        return {
          fromYear: function(t) {
            return n(t);
          },
          fromDate: function(t) {
            return s(t);
          }
        };
      })(), X = /* @__PURE__ */ (function() {
        var s = ["下", "上", "中"], n = ["七", "八", "九", "一", "二", "三", "四", "五", "六"], t = [75, 94, 170, 265, 322, 398, 469, 553, 583, 610, 678, 735, 754, 773, 849, 887, 936, 1050, 1069, 1126, 1145, 1164, 1183, 1259, 1278, 1308, 1373, 1403, 1441, 1460, 1498, 1555, 1593, 1612, 1631, 1642, 2033, 2128, 2147, 2242, 2614, 2728, 2910, 3062, 3244, 3339, 3616, 3711, 3730, 3825, 4007, 4159, 4197, 4322, 4341, 4379, 4417, 4531, 4599, 4694, 4713, 4789, 4808, 4971, 5085, 5104, 5161, 5180, 5199, 5294, 5305, 5476, 5677, 5696, 5772, 5791, 5848, 5886, 6049, 6068, 6144, 6163, 6258, 6402, 6440, 6497, 6516, 6630, 6641, 6660, 6679, 6736, 6774, 6850, 6869, 6899, 6918, 6994, 7013, 7032, 7051, 7070, 7089, 7108, 7127, 7146, 7222, 7271, 7290, 7309, 7366, 7385, 7404, 7442, 7461, 7480, 7491, 7499, 7594, 7624, 7643, 7662, 7681, 7719, 7738, 7814, 7863, 7882, 7901, 7939, 7958, 7977, 7996, 8034, 8053, 8072, 8091, 8121, 8159, 8186, 8216, 8235, 8254, 8273, 8311, 8330, 8341, 8349, 8368, 8444, 8463, 8474, 8493, 8531, 8569, 8588, 8626, 8664, 8683, 8694, 8702, 8713, 8721, 8751, 8789, 8808, 8816, 8827, 8846, 8884, 8903, 8922, 8941, 8971, 9036, 9066, 9085, 9104, 9123, 9142, 9161, 9180, 9199, 9218, 9256, 9294, 9313, 9324, 9343, 9362, 9381, 9419, 9438, 9476, 9514, 9533, 9544, 9552, 9563, 9571, 9582, 9601, 9639, 9658, 9666, 9677, 9696, 9734, 9753, 9772, 9791, 9802, 9821, 9886, 9897, 9916, 9935, 9954, 9973, 9992], i = [37, 56, 113, 132, 151, 189, 208, 227, 246, 284, 303, 341, 360, 379, 417, 436, 458, 477, 496, 515, 534, 572, 591, 629, 648, 667, 697, 716, 792, 811, 830, 868, 906, 925, 944, 963, 982, 1001, 1020, 1039, 1058, 1088, 1153, 1202, 1221, 1240, 1297, 1335, 1392, 1411, 1422, 1430, 1517, 1525, 1536, 1574, 3358, 3472, 3806, 3988, 4751, 4941, 5066, 5123, 5275, 5343, 5438, 5457, 5495, 5533, 5552, 5715, 5810, 5829, 5905, 5924, 6421, 6535, 6793, 6812, 6888, 6907, 7002, 7184, 7260, 7279, 7374, 7556, 7746, 7757, 7776, 7833, 7852, 7871, 7966, 8015, 8110, 8129, 8148, 8224, 8243, 8338, 8406, 8425, 8482, 8501, 8520, 8558, 8596, 8607, 8615, 8645, 8740, 8778, 8835, 8865, 8930, 8960, 8979, 8998, 9017, 9055, 9074, 9093, 9112, 9150, 9188, 9237, 9275, 9332, 9351, 9370, 9408, 9427, 9446, 9457, 9465, 9495, 9560, 9590, 9628, 9647, 9685, 9715, 9742, 9780, 9810, 9818, 9829, 9848, 9867, 9905, 9924, 9943, 9962, 1e4], u = null, g = [11, 12, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10], d = function(l, E) {
          for (var D = 0, A = l.length; D < A; D++)
            if (l[D] === E)
              return !0;
          return !1;
        }, f = function(l) {
          var E = l;
          if (l *= 1, isNaN(l))
            throw new Error("wrong lunar year " + E);
          var D = (function() {
            var A = l - 4, I = A % 10, L = A % 12;
            return I < 0 && (I += 10), L < 0 && (L += 12), {
              ganIndex: I,
              zhiIndex: L
            };
          })();
          return {
            _p: {
              year: l,
              ganIndex: D.ganIndex,
              zhiIndex: D.zhiIndex,
              months: [],
              jieQiJulianDays: []
            },
            getYear: function() {
              return this._p.year;
            },
            getGanIndex: function() {
              return this._p.ganIndex;
            },
            getZhiIndex: function() {
              return this._p.zhiIndex;
            },
            getGan: function() {
              return a.GAN[this._p.ganIndex + 1];
            },
            getZhi: function() {
              return a.ZHI[this._p.zhiIndex + 1];
            },
            getGanZhi: function() {
              return this.getGan() + this.getZhi();
            },
            getJieQiJulianDays: function() {
              return this._p.jieQiJulianDays;
            },
            getDayCount: function() {
              for (var A = 0, I = 0, L = this._p.months.length; I < L; I++) {
                var w = this._p.months[I];
                w.getYear() === this._p.year && (A += w.getDayCount());
              }
              return A;
            },
            getMonthsInYear: function() {
              for (var A = [], I = 0, L = this._p.months.length; I < L; I++) {
                var w = this._p.months[I];
                w.getYear() === this._p.year && A.push(w);
              }
              return A;
            },
            getMonths: function() {
              return this._p.months;
            },
            getMonth: function(A) {
              var I = A;
              if (A *= 1, isNaN(A))
                throw new Error("wrong lunarMonth " + I);
              for (var L = 0, w = this._p.months.length; L < w; L++) {
                var y = this._p.months[L];
                if (y.getYear() === this._p.year && y.getMonth() === A)
                  return y;
              }
              return null;
            },
            getLeapMonth: function() {
              for (var A = 0, I = this._p.months.length; A < I; A++) {
                var L = this._p.months[A];
                if (L.getYear() === this._p.year && L.isLeap())
                  return Math.abs(L.getMonth());
              }
              return 0;
            },
            _getZaoByGan: function(A, I) {
              var L = A - p.fromJulianDay(this.getMonth(1).getFirstJulianDay()).getLunar().getDayGanIndex();
              return L < 0 && (L += 10), I.replace("几", a.NUMBER[L + 1]);
            },
            _getZaoByZhi: function(A, I) {
              var L = A - p.fromJulianDay(this.getMonth(1).getFirstJulianDay()).getLunar().getDayZhiIndex();
              return L < 0 && (L += 12), I.replace("几", a.NUMBER[L + 1]);
            },
            getTouLiang: function() {
              return this._getZaoByZhi(0, "几鼠偷粮");
            },
            getCaoZi: function() {
              return this._getZaoByZhi(0, "草子几分");
            },
            getGengTian: function() {
              return this._getZaoByZhi(1, "几牛耕田");
            },
            getHuaShou: function() {
              return this._getZaoByZhi(3, "花收几分");
            },
            getZhiShui: function() {
              return this._getZaoByZhi(4, "几龙治水");
            },
            getTuoGu: function() {
              return this._getZaoByZhi(6, "几马驮谷");
            },
            getQiangMi: function() {
              return this._getZaoByZhi(9, "几鸡抢米");
            },
            getKanCan: function() {
              return this._getZaoByZhi(9, "几姑看蚕");
            },
            getGongZhu: function() {
              return this._getZaoByZhi(11, "几屠共猪");
            },
            getJiaTian: function() {
              return this._getZaoByGan(0, "甲田几分");
            },
            getFenBing: function() {
              return this._getZaoByGan(2, "几人分饼");
            },
            getDeJin: function() {
              return this._getZaoByGan(7, "几日得金");
            },
            getRenBing: function() {
              return this._getZaoByGan(2, this._getZaoByZhi(2, "几人几丙"));
            },
            getRenChu: function() {
              return this._getZaoByGan(3, this._getZaoByZhi(2, "几人几锄"));
            },
            getYuan: function() {
              return s[Math.floor((this._p.year + 2696) / 60) % 3] + "元";
            },
            getYun: function() {
              return n[Math.floor((this._p.year + 2696) / 20) % 9] + "运";
            },
            getNineStar: function() {
              var A = a.getJiaZiIndex(this.getGanZhi()) + 1, I = Math.floor((this._p.year + 2696) / 60) % 3, L = (62 + I * 3 - A) % 9;
              return L === 0 && (L = 9), _.fromIndex(L - 1);
            },
            getPositionXi: function() {
              return a.POSITION_XI[this._p.ganIndex + 1];
            },
            getPositionXiDesc: function() {
              return a.POSITION_DESC[this.getPositionXi()];
            },
            getPositionYangGui: function() {
              return a.POSITION_YANG_GUI[this._p.ganIndex + 1];
            },
            getPositionYangGuiDesc: function() {
              return a.POSITION_DESC[this.getPositionYangGui()];
            },
            getPositionYinGui: function() {
              return a.POSITION_YIN_GUI[this._p.ganIndex + 1];
            },
            getPositionYinGuiDesc: function() {
              return a.POSITION_DESC[this.getPositionYinGui()];
            },
            getPositionFu: function(A) {
              return (A === 1 ? a.POSITION_FU : a.POSITION_FU_2)[this._p.ganIndex + 1];
            },
            getPositionFuDesc: function(A) {
              return a.POSITION_DESC[this.getPositionFu(A)];
            },
            getPositionCai: function() {
              return a.POSITION_CAI[this._p.ganIndex + 1];
            },
            getPositionCaiDesc: function() {
              return a.POSITION_DESC[this.getPositionCai()];
            },
            getPositionTaiSui: function() {
              return a.POSITION_TAI_SUI_YEAR[this._p.zhiIndex];
            },
            getPositionTaiSuiDesc: function() {
              return a.POSITION_DESC[this.getPositionTaiSui()];
            },
            toString: function() {
              return this.getYear() + "";
            },
            toFullString: function() {
              return this.getYear() + "年";
            },
            next: function(A) {
              var I = A;
              if (A *= 1, isNaN(A))
                throw new Error("wrong years " + I);
              return X.fromYear(this._p.year + A);
            },
            _compute: function() {
              this._p.months = [], this._p.jieQiJulianDays = [];
              var A = [], I = [], L = [], w = [], y, h, x = this._p.year, m = Math.floor((x - 2e3) * 365.2422 + 180), r = Math.floor((m - 355 + 183) / 365.2422) * 365.2422 + 355;
              for (a0.calcQi(r) > m && (r -= 365.2422), y = 0; y < 26; y++)
                A.push(a0.calcQi(r + 15.2184 * y));
              for (y = 0, h = a.JIE_QI_IN_USE.length; y < h; y++)
                y === 0 ? m = a0.qiAccurate2(A[0] - 15.2184) : y <= 26 ? m = a0.qiAccurate2(A[y - 1]) : m = a0.qiAccurate2(A[25] + 15.2184 * (y - 26)), this._p.jieQiJulianDays.push(m + p.J2000);
              for (r = a0.calcShuo(A[0]), r > A[0] && (r -= 29.53), y = 0; y < 16; y++)
                I.push(a0.calcShuo(r + 29.5306 * y));
              for (y = 0; y < 15; y++)
                L.push(Math.floor(I[y + 1] - I[y])), w.push(y);
              var o = x - 1, c = 16;
              if (d(t, x))
                c = 13;
              else if (d(i, x))
                c = 14;
              else if (I[13] <= A[24]) {
                for (y = 1; I[y + 1] > A[2 * y] && y < 13; )
                  y++;
                c = y;
              }
              for (h = c; h < 15; h++)
                w[h] -= 1;
              var C = -1, B = -1, j = o;
              for (y = 0; y < 15; y++) {
                var M = I[y] + p.J2000, O = w[y], Z = g[O % 12];
                1724360 <= M && M < 1729794 || 1807724 <= M && M < 1808699 ? Z = g[(O + 1) % 12] : (M === 1729794 || M === 1808699) && (Z = 12), C === -1 && (C = Z, B = Z), Z < C && (j += 1, B = 1), C = Z, y === c ? Z = -Z : (M === 1729794 || M === 1808699) && (Z = -11), this._p.months.push(i0._(j, Z, L[y], I[y] + p.J2000, B)), B++;
              }
              return this;
            }
          }._compute();
        }, S = function(l) {
          var E;
          return !u || u.getYear() !== l ? (E = f(l), u = E) : E = u, E;
        };
        return {
          fromYear: function(l) {
            return S(l);
          }
        };
      })(), i0 = /* @__PURE__ */ (function() {
        var s = function(t, i) {
          var u = t, g = i;
          if (t *= 1, isNaN(t))
            throw new Error("wrong lunar year " + u);
          if (i *= 1, isNaN(i))
            throw new Error("wrong lunar month " + g);
          return X.fromYear(t).getMonth(i);
        }, n = function(t, i, u, g, d) {
          return {
            _p: {
              year: t,
              month: i,
              dayCount: u,
              firstJulianDay: g,
              index: d,
              zhiIndex: (Math.abs(i) - 1 + a.BASE_MONTH_ZHI_INDEX) % 12
            },
            getIndex: function() {
              return this._p.index;
            },
            getGanIndex: function() {
              var f = (X.fromYear(this._p.year).getGanIndex() + 1) % 5 * 2;
              return (Math.abs(this._p.month) - 1 + f) % 10;
            },
            getZhiIndex: function() {
              return this._p.zhiIndex;
            },
            getGan: function() {
              return a.GAN[this.getGanIndex() + 1];
            },
            getZhi: function() {
              return a.ZHI[this._p.zhiIndex + 1];
            },
            getGanZhi: function() {
              return this.getGan() + this.getZhi();
            },
            getYear: function() {
              return this._p.year;
            },
            getMonth: function() {
              return this._p.month;
            },
            getDayCount: function() {
              return this._p.dayCount;
            },
            getFirstJulianDay: function() {
              return this._p.firstJulianDay;
            },
            isLeap: function() {
              return this._p.month < 0;
            },
            getPositionXi: function() {
              return a.POSITION_XI[this.getGanIndex() + 1];
            },
            getPositionXiDesc: function() {
              return a.POSITION_DESC.get(this.getPositionXi());
            },
            getPositionYangGui: function() {
              return a.POSITION_YANG_GUI[this.getGanIndex() + 1];
            },
            getPositionYangGuiDesc: function() {
              return a.POSITION_DESC.get(this.getPositionYangGui());
            },
            getPositionYinGui: function() {
              return a.POSITION_YIN_GUI[this.getGanIndex() + 1];
            },
            getPositionYinGuiDesc: function() {
              return a.POSITION_DESC.get(this.getPositionYinGui());
            },
            getPositionFu: function(f) {
              return (f === 1 ? a.POSITION_FU : a.POSITION_FU_2)[this.getGanIndex() + 1];
            },
            getPositionFuDesc: function(f) {
              return a.POSITION_DESC.get(this.getPositionFu(f));
            },
            getPositionCai: function() {
              return a.POSITION_CAI[this.getGanIndex() + 1];
            },
            getPositionCaiDesc: function() {
              return a.POSITION_DESC.get(this.getPositionCai());
            },
            getPositionTaiSui: function() {
              var f, S = Math.abs(this._p.month);
              switch (S) {
                case 1:
                case 5:
                case 9:
                  f = "艮";
                  break;
                case 3:
                case 7:
                case 11:
                  f = "坤";
                  break;
                case 4:
                case 8:
                case 12:
                  f = "巽";
                  break;
                default:
                  f = a.POSITION_GAN[p.fromJulianDay(this.getFirstJulianDay()).getLunar().getMonthGanIndex()];
              }
              return f;
            },
            getPositionTaiSuiDesc: function() {
              return a.POSITION_DESC[this.getPositionTaiSui()];
            },
            getNineStar: function() {
              var f = X.fromYear(this._p.year).getZhiIndex() % 3, S = this._p.month;
              S < 0 && (S = -S);
              var l = (13 + S) % 12, E = 27 - f * 3;
              l < a.BASE_MONTH_ZHI_INDEX && (E -= 3);
              var D = (E - l) % 9;
              return _.fromIndex(D);
            },
            next: function(f) {
              var S = f;
              if (f *= 1, isNaN(f))
                throw new Error("wrong days " + S);
              if (f === 0)
                return i0.fromYm(this._p.year, this._p.month);
              var l = Math.abs(f), E = this._p.year, D = E, A = this._p.month, I = 0, L = X.fromYear(E).getMonths(), w, y, h;
              if (f > 0) {
                for (; ; ) {
                  for (h = L.length, w = 0; w < h; w++)
                    if (y = L[w], y.getYear() === D && y.getMonth() === A) {
                      I = w;
                      break;
                    }
                  var x = h - I - 1;
                  if (l < x)
                    break;
                  l -= x;
                  var m = L[h - 1];
                  D = m.getYear(), A = m.getMonth(), E++, L = X.fromYear(E).getMonths();
                }
                return L[I + l];
              } else {
                for (; ; ) {
                  for (h = L.length, w = 0; w < h; w++)
                    if (y = L[w], y.getYear() === D && y.getMonth() === A) {
                      I = w;
                      break;
                    }
                  if (l <= I)
                    break;
                  l -= I;
                  var r = L[0];
                  D = r.getYear(), A = r.getMonth(), E--, L = X.fromYear(E).getMonths();
                }
                return L[I - l];
              }
            },
            toString: function() {
              return this.getYear() + "年" + (this.isLeap() ? "闰" : "") + a.MONTH[Math.abs(this.getMonth())] + "月(" + this.getDayCount() + ")天";
            }
          };
        };
        return {
          fromYm: function(t, i) {
            return s(t, i);
          },
          _: function(t, i, u, g, d) {
            return n(t, i, u, g, d);
          }
        };
      })(), a0 = (function() {
        var s = function(n) {
          var t = "0000000000", i = t + t;
          return n = n.replace(/J/g, "00"), n = n.replace(/I/g, "000"), n = n.replace(/H/g, "0000"), n = n.replace(/G/g, "00000"), n = n.replace(/t/g, "02"), n = n.replace(/s/g, "002"), n = n.replace(/r/g, "0002"), n = n.replace(/q/g, "00002"), n = n.replace(/p/g, "000002"), n = n.replace(/o/g, "0000002"), n = n.replace(/n/g, "00000002"), n = n.replace(/m/g, "000000002"), n = n.replace(/l/g, "0000000002"), n = n.replace(/k/g, "01"), n = n.replace(/j/g, "0101"), n = n.replace(/i/g, "001"), n = n.replace(/h/g, "001001"), n = n.replace(/g/g, "0001"), n = n.replace(/f/g, "00001"), n = n.replace(/e/g, "000001"), n = n.replace(/d/g, "0000001"), n = n.replace(/c/g, "00000001"), n = n.replace(/b/g, "000000001"), n = n.replace(/a/g, "0000000001"), n = n.replace(/A/g, i + i + i), n = n.replace(/B/g, i + i + t), n = n.replace(/C/g, i + i), n = n.replace(/D/g, i + t), n = n.replace(/E/g, i), n = n.replace(/F/g, t), n;
        };
        return {
          PI_2: 2 * Math.PI,
          ONE_THIRD: 1 / 3,
          SECOND_PER_DAY: 86400,
          SECOND_PER_RAD: 648e3 / Math.PI,
          NUT_B: [
            2.1824,
            -33.75705,
            36e-6,
            -1720,
            920,
            3.5069,
            1256.66393,
            11e-6,
            -132,
            57,
            1.3375,
            16799.4182,
            -51e-6,
            -23,
            10,
            4.3649,
            -67.5141,
            72e-6,
            21,
            -9,
            0.04,
            -628.302,
            0,
            -14,
            0,
            2.36,
            8328.691,
            0,
            7,
            0,
            3.46,
            1884.966,
            0,
            -5,
            2,
            5.44,
            16833.175,
            0,
            -4,
            2,
            3.69,
            25128.11,
            0,
            -3,
            0,
            3.55,
            628.362,
            0,
            2,
            0
          ],
          DT_AT: [
            -4e3,
            108371.7,
            -13036.8,
            392,
            0,
            -500,
            17201,
            -627.82,
            16.17,
            -0.3413,
            -150,
            12200.6,
            -346.41,
            5.403,
            -0.1593,
            150,
            9113.8,
            -328.13,
            -1.647,
            0.0377,
            500,
            5707.5,
            -391.41,
            0.915,
            0.3145,
            900,
            2203.4,
            -283.45,
            13.034,
            -0.1778,
            1300,
            490.1,
            -57.35,
            2.085,
            -72e-4,
            1600,
            120,
            -9.81,
            -1.532,
            0.1403,
            1700,
            10.2,
            -0.91,
            0.51,
            -0.037,
            1800,
            13.4,
            -0.72,
            0.202,
            -0.0193,
            1830,
            7.8,
            -1.81,
            0.416,
            -0.0247,
            1860,
            8.3,
            -0.13,
            -0.406,
            0.0292,
            1880,
            -5.4,
            0.32,
            -0.183,
            0.0173,
            1900,
            -2.3,
            2.06,
            0.169,
            -0.0135,
            1920,
            21.2,
            1.69,
            -0.304,
            0.0167,
            1940,
            24.2,
            1.22,
            -0.064,
            31e-4,
            1960,
            33.2,
            0.51,
            0.231,
            -0.0109,
            1980,
            51,
            1.29,
            -0.026,
            32e-4,
            2e3,
            63.87,
            0.1,
            0,
            0,
            2005,
            64.7,
            0.21,
            0,
            0,
            2012,
            66.8,
            0.22,
            0,
            0,
            // 2018, 69.0, 0.36, 0, 0,
            // 使用skyfeild的DE440s△T预测数据拟合
            2016,
            68.1024,
            0.5456,
            -0.0542,
            -1172e-6,
            2020,
            69.3612,
            0.0422,
            -0.0502,
            6216e-6,
            2024,
            69.1752,
            -0.0335,
            -48e-4,
            811e-6,
            2028,
            69.0206,
            -0.0275,
            55e-4,
            -14e-6,
            2032,
            68.9981,
            0.0163,
            54e-4,
            6e-6,
            2036,
            69.1498,
            0.0599,
            53e-4,
            26e-6,
            2040,
            69.4751,
            0.1035,
            51e-4,
            46e-6,
            2044,
            69.9737,
            0.1469,
            5e-3,
            66e-6,
            2048,
            70.6451,
            0.1903,
            49e-4,
            85e-6,
            2050,
            71.0457
          ],
          XL0: [
            1e10,
            20,
            578,
            920,
            1100,
            1124,
            1136,
            1148,
            1217,
            1226,
            1229,
            1229,
            1229,
            1229,
            1937,
            2363,
            2618,
            2633,
            2660,
            2666,
            17534704567,
            0,
            0,
            334165646,
            4.669256804,
            6283.075849991,
            3489428,
            4.6261024,
            12566.1517,
            349706,
            2.744118,
            5753.384885,
            341757,
            2.828866,
            3.523118,
            313590,
            3.62767,
            77713.771468,
            267622,
            4.418084,
            7860.419392,
            234269,
            6.135162,
            3930.209696,
            132429,
            0.742464,
            11506.76977,
            127317,
            2.037097,
            529.690965,
            119917,
            1.109629,
            1577.343542,
            99025,
            5.23268,
            5884.92685,
            90186,
            2.04505,
            26.29832,
            85722,
            3.50849,
            398.149,
            77979,
            1.17883,
            5223.69392,
            75314,
            2.53339,
            5507.55324,
            50526,
            4.58293,
            18849.22755,
            49238,
            4.20507,
            775.52261,
            35666,
            2.91954,
            0.06731,
            31709,
            5.84902,
            11790.62909,
            28413,
            1.89869,
            796.29801,
            27104,
            0.31489,
            10977.0788,
            24281,
            0.34481,
            5486.77784,
            20616,
            4.80647,
            2544.31442,
            20539,
            1.86948,
            5573.1428,
            20226,
            2.45768,
            6069.77675,
            15552,
            0.83306,
            213.2991,
            13221,
            3.41118,
            2942.46342,
            12618,
            1.08303,
            20.7754,
            11513,
            0.64545,
            0.98032,
            10285,
            0.636,
            4694.00295,
            10190,
            0.97569,
            15720.83878,
            10172,
            4.2668,
            7.11355,
            9921,
            6.2099,
            2146.1654,
            9761,
            0.681,
            155.4204,
            8580,
            5.9832,
            161000.6857,
            8513,
            1.2987,
            6275.9623,
            8471,
            3.6708,
            71430.6956,
            7964,
            1.8079,
            17260.1547,
            7876,
            3.037,
            12036.4607,
            7465,
            1.7551,
            5088.6288,
            7387,
            3.5032,
            3154.6871,
            7355,
            4.6793,
            801.8209,
            6963,
            0.833,
            9437.7629,
            6245,
            3.9776,
            8827.3903,
            6115,
            1.8184,
            7084.8968,
            5696,
            2.7843,
            6286.599,
            5612,
            4.3869,
            14143.4952,
            5558,
            3.4701,
            6279.5527,
            5199,
            0.1891,
            12139.5535,
            5161,
            1.3328,
            1748.0164,
            5115,
            0.2831,
            5856.4777,
            4900,
            0.4874,
            1194.447,
            4104,
            5.3682,
            8429.2413,
            4094,
            2.3985,
            19651.0485,
            3920,
            6.1683,
            10447.3878,
            3677,
            6.0413,
            10213.2855,
            3660,
            2.5696,
            1059.3819,
            3595,
            1.7088,
            2352.8662,
            3557,
            1.776,
            6812.7668,
            3329,
            0.5931,
            17789.8456,
            3041,
            0.4429,
            83996.8473,
            3005,
            2.7398,
            1349.8674,
            2535,
            3.1647,
            4690.4798,
            2474,
            0.2148,
            3.5904,
            2366,
            0.4847,
            8031.0923,
            2357,
            2.0653,
            3340.6124,
            2282,
            5.222,
            4705.7323,
            2189,
            5.5559,
            553.5694,
            2142,
            1.4256,
            16730.4637,
            2109,
            4.1483,
            951.7184,
            2030,
            0.3713,
            283.8593,
            1992,
            5.2221,
            12168.0027,
            1986,
            5.7747,
            6309.3742,
            1912,
            3.8222,
            23581.2582,
            1889,
            5.3863,
            149854.4001,
            1790,
            2.2149,
            13367.9726,
            1748,
            4.5605,
            135.0651,
            1622,
            5.9884,
            11769.8537,
            1508,
            4.1957,
            6256.7775,
            1442,
            4.1932,
            242.7286,
            1435,
            3.7236,
            38.0277,
            1397,
            4.4014,
            6681.2249,
            1362,
            1.8893,
            7632.9433,
            1250,
            1.1305,
            5.5229,
            1205,
            2.6223,
            955.5997,
            1200,
            1.0035,
            632.7837,
            1129,
            0.1774,
            4164.312,
            1083,
            0.3273,
            103.0928,
            1052,
            0.9387,
            11926.2544,
            1050,
            5.3591,
            1592.596,
            1033,
            6.1998,
            6438.4962,
            1001,
            6.0291,
            5746.2713,
            980,
            0.999,
            11371.705,
            980,
            5.244,
            27511.468,
            938,
            2.624,
            5760.498,
            923,
            0.483,
            522.577,
            922,
            4.571,
            4292.331,
            905,
            5.337,
            6386.169,
            862,
            4.165,
            7058.598,
            841,
            3.299,
            7234.794,
            836,
            4.539,
            25132.303,
            813,
            6.112,
            4732.031,
            812,
            6.271,
            426.598,
            801,
            5.821,
            28.449,
            787,
            0.996,
            5643.179,
            776,
            2.957,
            23013.54,
            769,
            3.121,
            7238.676,
            758,
            3.974,
            11499.656,
            735,
            4.386,
            316.392,
            731,
            0.607,
            11513.883,
            719,
            3.998,
            74.782,
            706,
            0.323,
            263.084,
            676,
            5.911,
            90955.552,
            663,
            3.665,
            17298.182,
            653,
            5.791,
            18073.705,
            630,
            4.717,
            6836.645,
            615,
            1.458,
            233141.314,
            612,
            1.075,
            19804.827,
            596,
            3.321,
            6283.009,
            596,
            2.876,
            6283.143,
            555,
            2.452,
            12352.853,
            541,
            5.392,
            419.485,
            531,
            0.382,
            31441.678,
            519,
            4.065,
            6208.294,
            513,
            2.361,
            10973.556,
            494,
            5.737,
            9917.697,
            450,
            3.272,
            11015.106,
            449,
            3.653,
            206.186,
            447,
            2.064,
            7079.374,
            435,
            4.423,
            5216.58,
            421,
            1.906,
            245.832,
            413,
            0.921,
            3738.761,
            402,
            0.84,
            20.355,
            387,
            1.826,
            11856.219,
            379,
            2.344,
            3.881,
            374,
            2.954,
            3128.389,
            370,
            5.031,
            536.805,
            365,
            1.018,
            16200.773,
            365,
            1.083,
            88860.057,
            352,
            5.978,
            3894.182,
            352,
            2.056,
            244287.6,
            351,
            3.713,
            6290.189,
            340,
            1.106,
            14712.317,
            339,
            0.978,
            8635.942,
            339,
            3.202,
            5120.601,
            333,
            0.837,
            6496.375,
            325,
            3.479,
            6133.513,
            316,
            5.089,
            21228.392,
            316,
            1.328,
            10873.986,
            309,
            3.646,
            10.637,
            303,
            1.802,
            35371.887,
            296,
            3.397,
            9225.539,
            288,
            6.026,
            154717.61,
            281,
            2.585,
            14314.168,
            262,
            3.856,
            266.607,
            262,
            2.579,
            22483.849,
            257,
            1.561,
            23543.231,
            255,
            3.949,
            1990.745,
            251,
            3.744,
            10575.407,
            240,
            1.161,
            10984.192,
            238,
            0.106,
            7.046,
            236,
            4.272,
            6040.347,
            234,
            3.577,
            10969.965,
            211,
            3.714,
            65147.62,
            210,
            0.754,
            13521.751,
            207,
            4.228,
            5650.292,
            202,
            0.814,
            170.673,
            201,
            4.629,
            6037.244,
            200,
            0.381,
            6172.87,
            199,
            3.933,
            6206.81,
            199,
            5.197,
            6262.3,
            197,
            1.046,
            18209.33,
            195,
            1.07,
            5230.807,
            195,
            4.869,
            36.028,
            194,
            4.313,
            6244.943,
            192,
            1.229,
            709.933,
            192,
            5.595,
            6282.096,
            192,
            0.602,
            6284.056,
            189,
            3.744,
            23.878,
            188,
            1.904,
            15.252,
            188,
            0.867,
            22003.915,
            182,
            3.681,
            15110.466,
            181,
            0.491,
            1.484,
            179,
            3.222,
            39302.097,
            179,
            1.259,
            12559.038,
            62833196674749,
            0,
            0,
            20605886,
            2.67823456,
            6283.07584999,
            430343,
            2.635127,
            12566.1517,
            42526,
            1.59047,
            3.52312,
            11926,
            5.79557,
            26.29832,
            10898,
            2.96618,
            1577.34354,
            9348,
            2.5921,
            18849.2275,
            7212,
            1.1385,
            529.691,
            6777,
            1.8747,
            398.149,
            6733,
            4.4092,
            5507.5532,
            5903,
            2.888,
            5223.6939,
            5598,
            2.1747,
            155.4204,
            4541,
            0.398,
            796.298,
            3637,
            0.4662,
            775.5226,
            2896,
            2.6471,
            7.1135,
            2084,
            5.3414,
            0.9803,
            1910,
            1.8463,
            5486.7778,
            1851,
            4.9686,
            213.2991,
            1729,
            2.9912,
            6275.9623,
            1623,
            0.0322,
            2544.3144,
            1583,
            1.4305,
            2146.1654,
            1462,
            1.2053,
            10977.0788,
            1246,
            2.8343,
            1748.0164,
            1188,
            3.258,
            5088.6288,
            1181,
            5.2738,
            1194.447,
            1151,
            2.075,
            4694.003,
            1064,
            0.7661,
            553.5694,
            997,
            1.303,
            6286.599,
            972,
            4.239,
            1349.867,
            945,
            2.7,
            242.729,
            858,
            5.645,
            951.718,
            758,
            5.301,
            2352.866,
            639,
            2.65,
            9437.763,
            610,
            4.666,
            4690.48,
            583,
            1.766,
            1059.382,
            531,
            0.909,
            3154.687,
            522,
            5.661,
            71430.696,
            520,
            1.854,
            801.821,
            504,
            1.425,
            6438.496,
            433,
            0.241,
            6812.767,
            426,
            0.774,
            10447.388,
            413,
            5.24,
            7084.897,
            374,
            2.001,
            8031.092,
            356,
            2.429,
            14143.495,
            350,
            4.8,
            6279.553,
            337,
            0.888,
            12036.461,
            337,
            3.862,
            1592.596,
            325,
            3.4,
            7632.943,
            322,
            0.616,
            8429.241,
            318,
            3.188,
            4705.732,
            297,
            6.07,
            4292.331,
            295,
            1.431,
            5746.271,
            290,
            2.325,
            20.355,
            275,
            0.935,
            5760.498,
            270,
            4.804,
            7234.794,
            253,
            6.223,
            6836.645,
            228,
            5.003,
            17789.846,
            225,
            5.672,
            11499.656,
            215,
            5.202,
            11513.883,
            208,
            3.955,
            10213.286,
            208,
            2.268,
            522.577,
            206,
            2.224,
            5856.478,
            206,
            2.55,
            25132.303,
            203,
            0.91,
            6256.778,
            189,
            0.532,
            3340.612,
            188,
            4.735,
            83996.847,
            179,
            1.474,
            4164.312,
            178,
            3.025,
            5.523,
            177,
            3.026,
            5753.385,
            159,
            4.637,
            3.286,
            157,
            6.124,
            5216.58,
            155,
            3.077,
            6681.225,
            154,
            4.2,
            13367.973,
            143,
            1.191,
            3894.182,
            138,
            3.093,
            135.065,
            136,
            4.245,
            426.598,
            134,
            5.765,
            6040.347,
            128,
            3.085,
            5643.179,
            127,
            2.092,
            6290.189,
            125,
            3.077,
            11926.254,
            125,
            3.445,
            536.805,
            114,
            3.244,
            12168.003,
            112,
            2.318,
            16730.464,
            111,
            3.901,
            11506.77,
            111,
            5.32,
            23.878,
            105,
            3.75,
            7860.419,
            103,
            2.447,
            1990.745,
            96,
            0.82,
            3.88,
            96,
            4.08,
            6127.66,
            91,
            5.42,
            206.19,
            91,
            0.42,
            7079.37,
            88,
            5.17,
            11790.63,
            81,
            0.34,
            9917.7,
            80,
            3.89,
            10973.56,
            78,
            2.4,
            1589.07,
            78,
            2.58,
            11371.7,
            77,
            3.98,
            955.6,
            77,
            3.36,
            36.03,
            76,
            1.3,
            103.09,
            75,
            5.18,
            10969.97,
            75,
            4.96,
            6496.37,
            73,
            5.21,
            38.03,
            72,
            2.65,
            6309.37,
            70,
            5.61,
            3738.76,
            69,
            2.6,
            3496.03,
            69,
            0.39,
            15.25,
            69,
            2.78,
            20.78,
            65,
            1.13,
            7058.6,
            64,
            4.28,
            28.45,
            61,
            5.63,
            10984.19,
            60,
            0.73,
            419.48,
            60,
            5.28,
            10575.41,
            58,
            5.55,
            17298.18,
            58,
            3.19,
            4732.03,
            5291887,
            0,
            0,
            871984,
            1.072097,
            6283.07585,
            30913,
            0.86729,
            12566.1517,
            2734,
            0.053,
            3.5231,
            1633,
            5.1883,
            26.2983,
            1575,
            3.6846,
            155.4204,
            954,
            0.757,
            18849.228,
            894,
            2.057,
            77713.771,
            695,
            0.827,
            775.523,
            506,
            4.663,
            1577.344,
            406,
            1.031,
            7.114,
            381,
            3.441,
            5573.143,
            346,
            5.141,
            796.298,
            317,
            6.053,
            5507.553,
            302,
            1.192,
            242.729,
            289,
            6.117,
            529.691,
            271,
            0.306,
            398.149,
            254,
            2.28,
            553.569,
            237,
            4.381,
            5223.694,
            208,
            3.754,
            0.98,
            168,
            0.902,
            951.718,
            153,
            5.759,
            1349.867,
            145,
            4.364,
            1748.016,
            134,
            3.721,
            1194.447,
            125,
            2.948,
            6438.496,
            122,
            2.973,
            2146.165,
            110,
            1.271,
            161000.686,
            104,
            0.604,
            3154.687,
            100,
            5.986,
            6286.599,
            92,
            4.8,
            5088.63,
            89,
            5.23,
            7084.9,
            83,
            3.31,
            213.3,
            76,
            3.42,
            5486.78,
            71,
            6.19,
            4690.48,
            68,
            3.43,
            4694,
            65,
            1.6,
            2544.31,
            64,
            1.98,
            801.82,
            61,
            2.48,
            10977.08,
            50,
            1.44,
            6836.65,
            49,
            2.34,
            1592.6,
            46,
            1.31,
            4292.33,
            46,
            3.81,
            149854.4,
            43,
            0.04,
            7234.79,
            40,
            4.94,
            7632.94,
            39,
            1.57,
            71430.7,
            38,
            3.17,
            6309.37,
            35,
            0.99,
            6040.35,
            35,
            0.67,
            1059.38,
            31,
            3.18,
            2352.87,
            31,
            3.55,
            8031.09,
            30,
            1.92,
            10447.39,
            30,
            2.52,
            6127.66,
            28,
            4.42,
            9437.76,
            28,
            2.71,
            3894.18,
            27,
            0.67,
            25132.3,
            26,
            5.27,
            6812.77,
            25,
            0.55,
            6279.55,
            23,
            1.38,
            4705.73,
            22,
            0.64,
            6256.78,
            20,
            6.07,
            640.88,
            28923,
            5.84384,
            6283.07585,
            3496,
            0,
            0,
            1682,
            5.4877,
            12566.1517,
            296,
            5.196,
            155.42,
            129,
            4.722,
            3.523,
            71,
            5.3,
            18849.23,
            64,
            5.97,
            242.73,
            40,
            3.79,
            553.57,
            11408,
            3.14159,
            0,
            772,
            4.134,
            6283.076,
            77,
            3.84,
            12566.15,
            42,
            0.42,
            155.42,
            88,
            3.14,
            0,
            17,
            2.77,
            6283.08,
            5,
            2.01,
            155.42,
            3,
            2.21,
            12566.15,
            27962,
            3.1987,
            84334.66158,
            10164,
            5.42249,
            5507.55324,
            8045,
            3.8801,
            5223.6939,
            4381,
            3.7044,
            2352.8662,
            3193,
            4.0003,
            1577.3435,
            2272,
            3.9847,
            1047.7473,
            1814,
            4.9837,
            6283.0758,
            1639,
            3.5646,
            5856.4777,
            1444,
            3.7028,
            9437.7629,
            1430,
            3.4112,
            10213.2855,
            1125,
            4.8282,
            14143.4952,
            1090,
            2.0857,
            6812.7668,
            1037,
            4.0566,
            71092.8814,
            971,
            3.473,
            4694.003,
            915,
            1.142,
            6620.89,
            878,
            4.44,
            5753.385,
            837,
            4.993,
            7084.897,
            770,
            5.554,
            167621.576,
            719,
            3.602,
            529.691,
            692,
            4.326,
            6275.962,
            558,
            4.41,
            7860.419,
            529,
            2.484,
            4705.732,
            521,
            6.25,
            18073.705,
            903,
            3.897,
            5507.553,
            618,
            1.73,
            5223.694,
            380,
            5.244,
            2352.866,
            166,
            1.627,
            84334.662,
            10001398880,
            0,
            0,
            167069963,
            3.098463508,
            6283.075849991,
            1395602,
            3.0552461,
            12566.1517,
            308372,
            5.198467,
            77713.771468,
            162846,
            1.173877,
            5753.384885,
            157557,
            2.846852,
            7860.419392,
            92480,
            5.45292,
            11506.76977,
            54244,
            4.56409,
            3930.2097,
            47211,
            3.661,
            5884.92685,
            34598,
            0.96369,
            5507.55324,
            32878,
            5.89984,
            5223.69392,
            30678,
            0.29867,
            5573.1428,
            24319,
            4.2735,
            11790.62909,
            21183,
            5.84715,
            1577.34354,
            18575,
            5.02194,
            10977.0788,
            17484,
            3.01194,
            18849.22755,
            10984,
            5.05511,
            5486.77784,
            9832,
            0.8868,
            6069.7768,
            8650,
            5.6896,
            15720.8388,
            8583,
            1.2708,
            161000.6857,
            6490,
            0.2725,
            17260.1547,
            6292,
            0.9218,
            529.691,
            5706,
            2.0137,
            83996.8473,
            5574,
            5.2416,
            71430.6956,
            4938,
            3.245,
            2544.3144,
            4696,
            2.5781,
            775.5226,
            4466,
            5.5372,
            9437.7629,
            4252,
            6.0111,
            6275.9623,
            3897,
            5.3607,
            4694.003,
            3825,
            2.3926,
            8827.3903,
            3749,
            0.8295,
            19651.0485,
            3696,
            4.9011,
            12139.5535,
            3566,
            1.6747,
            12036.4607,
            3454,
            1.8427,
            2942.4634,
            3319,
            0.2437,
            7084.8968,
            3192,
            0.1837,
            5088.6288,
            3185,
            1.7778,
            398.149,
            2846,
            1.2134,
            6286.599,
            2779,
            1.8993,
            6279.5527,
            2628,
            4.589,
            10447.3878,
            2460,
            3.7866,
            8429.2413,
            2393,
            4.996,
            5856.4777,
            2359,
            0.2687,
            796.298,
            2329,
            2.8078,
            14143.4952,
            2210,
            1.95,
            3154.6871,
            2035,
            4.6527,
            2146.1654,
            1951,
            5.3823,
            2352.8662,
            1883,
            0.6731,
            149854.4001,
            1833,
            2.2535,
            23581.2582,
            1796,
            0.1987,
            6812.7668,
            1731,
            6.152,
            16730.4637,
            1717,
            4.4332,
            10213.2855,
            1619,
            5.2316,
            17789.8456,
            1381,
            5.1896,
            8031.0923,
            1364,
            3.6852,
            4705.7323,
            1314,
            0.6529,
            13367.9726,
            1041,
            4.3329,
            11769.8537,
            1017,
            1.5939,
            4690.4798,
            998,
            4.201,
            6309.374,
            966,
            3.676,
            27511.468,
            874,
            6.064,
            1748.016,
            779,
            3.674,
            12168.003,
            771,
            0.312,
            7632.943,
            756,
            2.626,
            6256.778,
            746,
            5.648,
            11926.254,
            693,
            2.924,
            6681.225,
            680,
            1.423,
            23013.54,
            674,
            0.563,
            3340.612,
            663,
            5.661,
            11371.705,
            659,
            3.136,
            801.821,
            648,
            2.65,
            19804.827,
            615,
            3.029,
            233141.314,
            612,
            5.134,
            1194.447,
            563,
            4.341,
            90955.552,
            552,
            2.091,
            17298.182,
            534,
            5.1,
            31441.678,
            531,
            2.407,
            11499.656,
            523,
            4.624,
            6438.496,
            513,
            5.324,
            11513.883,
            477,
            0.256,
            11856.219,
            461,
            1.722,
            7234.794,
            458,
            3.766,
            6386.169,
            458,
            4.466,
            5746.271,
            423,
            1.055,
            5760.498,
            422,
            1.557,
            7238.676,
            415,
            2.599,
            7058.598,
            401,
            3.03,
            1059.382,
            397,
            1.201,
            1349.867,
            379,
            4.907,
            4164.312,
            360,
            5.707,
            5643.179,
            352,
            3.626,
            244287.6,
            348,
            0.761,
            10973.556,
            342,
            3.001,
            4292.331,
            336,
            4.546,
            4732.031,
            334,
            3.138,
            6836.645,
            324,
            4.164,
            9917.697,
            316,
            1.691,
            11015.106,
            307,
            0.238,
            35371.887,
            298,
            1.306,
            6283.143,
            298,
            1.75,
            6283.009,
            293,
            5.738,
            16200.773,
            286,
            5.928,
            14712.317,
            281,
            3.515,
            21228.392,
            280,
            5.663,
            8635.942,
            277,
            0.513,
            26.298,
            268,
            4.207,
            18073.705,
            266,
            0.9,
            12352.853,
            260,
            2.962,
            25132.303,
            255,
            2.477,
            6208.294,
            242,
            2.8,
            709.933,
            231,
            1.054,
            22483.849,
            229,
            1.07,
            14314.168,
            216,
            1.314,
            154717.61,
            215,
            6.038,
            10873.986,
            200,
            0.561,
            7079.374,
            198,
            2.614,
            951.718,
            197,
            4.369,
            167283.762,
            186,
            2.861,
            5216.58,
            183,
            1.66,
            39302.097,
            183,
            5.912,
            3738.761,
            175,
            2.145,
            6290.189,
            173,
            2.168,
            10575.407,
            171,
            3.702,
            1592.596,
            171,
            1.343,
            3128.389,
            164,
            5.55,
            6496.375,
            164,
            5.856,
            10984.192,
            161,
            1.998,
            10969.965,
            161,
            1.909,
            6133.513,
            157,
            4.955,
            25158.602,
            154,
            6.216,
            23543.231,
            153,
            5.357,
            13521.751,
            150,
            5.77,
            18209.33,
            150,
            5.439,
            155.42,
            139,
            1.778,
            9225.539,
            139,
            1.626,
            5120.601,
            128,
            2.46,
            13916.019,
            123,
            0.717,
            143571.324,
            122,
            2.654,
            88860.057,
            121,
            4.414,
            3894.182,
            121,
            1.192,
            3.523,
            120,
            4.03,
            553.569,
            119,
            1.513,
            17654.781,
            117,
            3.117,
            14945.316,
            113,
            2.698,
            6040.347,
            110,
            3.085,
            43232.307,
            109,
            0.998,
            955.6,
            108,
            2.939,
            17256.632,
            107,
            5.285,
            65147.62,
            103,
            0.139,
            11712.955,
            103,
            5.85,
            213.299,
            102,
            3.046,
            6037.244,
            101,
            2.842,
            8662.24,
            100,
            3.626,
            6262.3,
            98,
            2.36,
            6206.81,
            98,
            5.11,
            6172.87,
            98,
            2,
            15110.47,
            97,
            2.67,
            5650.29,
            97,
            2.75,
            6244.94,
            96,
            4.02,
            6282.1,
            96,
            5.31,
            6284.06,
            92,
            0.1,
            29088.81,
            85,
            3.26,
            20426.57,
            84,
            2.6,
            28766.92,
            81,
            3.58,
            10177.26,
            80,
            5.81,
            5230.81,
            78,
            2.53,
            16496.36,
            77,
            4.06,
            6127.66,
            73,
            0.04,
            5481.25,
            72,
            5.96,
            12559.04,
            72,
            5.92,
            4136.91,
            71,
            5.49,
            22003.91,
            70,
            3.41,
            7.11,
            69,
            0.62,
            11403.68,
            69,
            3.9,
            1589.07,
            69,
            1.96,
            12416.59,
            69,
            4.51,
            426.6,
            67,
            1.61,
            11087.29,
            66,
            4.5,
            47162.52,
            66,
            5.08,
            283.86,
            66,
            4.32,
            16858.48,
            65,
            1.04,
            6062.66,
            64,
            1.59,
            18319.54,
            63,
            5.7,
            45892.73,
            63,
            4.6,
            66567.49,
            63,
            3.82,
            13517.87,
            62,
            2.62,
            11190.38,
            61,
            1.54,
            33019.02,
            60,
            5.58,
            10344.3,
            60,
            5.38,
            316428.23,
            60,
            5.78,
            632.78,
            59,
            6.12,
            9623.69,
            57,
            0.16,
            17267.27,
            57,
            3.86,
            6076.89,
            57,
            1.98,
            7668.64,
            56,
            4.78,
            20199.09,
            55,
            4.56,
            18875.53,
            55,
            3.51,
            17253.04,
            54,
            3.07,
            226858.24,
            54,
            4.83,
            18422.63,
            53,
            5.02,
            12132.44,
            52,
            3.63,
            5333.9,
            52,
            0.97,
            155427.54,
            51,
            3.36,
            20597.24,
            50,
            0.99,
            11609.86,
            50,
            2.21,
            1990.75,
            48,
            1.62,
            12146.67,
            48,
            1.17,
            12569.67,
            47,
            4.62,
            5436.99,
            47,
            1.81,
            12562.63,
            47,
            0.59,
            21954.16,
            47,
            0.76,
            7342.46,
            46,
            0.27,
            4590.91,
            46,
            3.77,
            156137.48,
            45,
            5.66,
            10454.5,
            44,
            5.84,
            3496.03,
            43,
            0.24,
            17996.03,
            41,
            5.93,
            51092.73,
            41,
            4.21,
            12592.45,
            40,
            5.14,
            1551.05,
            40,
            5.28,
            15671.08,
            39,
            3.69,
            18052.93,
            39,
            4.94,
            24356.78,
            38,
            2.72,
            11933.37,
            38,
            5.23,
            7477.52,
            38,
            4.99,
            9779.11,
            37,
            3.7,
            9388.01,
            37,
            4.44,
            4535.06,
            36,
            2.16,
            28237.23,
            36,
            2.54,
            242.73,
            36,
            0.22,
            5429.88,
            35,
            6.15,
            19800.95,
            35,
            2.92,
            36949.23,
            34,
            5.63,
            2379.16,
            34,
            5.73,
            16460.33,
            34,
            5.11,
            5849.36,
            33,
            6.19,
            6268.85,
            10301861,
            1.1074897,
            6283.07584999,
            172124,
            1.064423,
            12566.1517,
            70222,
            3.14159,
            0,
            3235,
            1.0217,
            18849.2275,
            3080,
            2.8435,
            5507.5532,
            2497,
            1.3191,
            5223.6939,
            1849,
            1.4243,
            1577.3435,
            1008,
            5.9138,
            10977.0788,
            865,
            1.42,
            6275.962,
            863,
            0.271,
            5486.778,
            507,
            1.686,
            5088.629,
            499,
            6.014,
            6286.599,
            467,
            5.987,
            529.691,
            440,
            0.518,
            4694.003,
            410,
            1.084,
            9437.763,
            387,
            4.75,
            2544.314,
            375,
            5.071,
            796.298,
            352,
            0.023,
            83996.847,
            344,
            0.949,
            71430.696,
            341,
            5.412,
            775.523,
            322,
            6.156,
            2146.165,
            286,
            5.484,
            10447.388,
            284,
            3.42,
            2352.866,
            255,
            6.132,
            6438.496,
            252,
            0.243,
            398.149,
            243,
            3.092,
            4690.48,
            225,
            3.689,
            7084.897,
            220,
            4.952,
            6812.767,
            219,
            0.42,
            8031.092,
            209,
            1.282,
            1748.016,
            193,
            5.314,
            8429.241,
            185,
            1.82,
            7632.943,
            175,
            3.229,
            6279.553,
            173,
            1.537,
            4705.732,
            158,
            4.097,
            11499.656,
            158,
            5.539,
            3154.687,
            150,
            3.633,
            11513.883,
            148,
            3.222,
            7234.794,
            147,
            3.653,
            1194.447,
            144,
            0.817,
            14143.495,
            135,
            6.151,
            5746.271,
            134,
            4.644,
            6836.645,
            128,
            2.693,
            1349.867,
            123,
            5.65,
            5760.498,
            118,
            2.577,
            13367.973,
            113,
            3.357,
            17789.846,
            110,
            4.497,
            4292.331,
            108,
            5.828,
            12036.461,
            102,
            5.621,
            6256.778,
            99,
            1.14,
            1059.38,
            98,
            0.66,
            5856.48,
            93,
            2.32,
            10213.29,
            92,
            0.77,
            16730.46,
            88,
            1.5,
            11926.25,
            86,
            1.42,
            5753.38,
            85,
            0.66,
            155.42,
            81,
            1.64,
            6681.22,
            80,
            4.11,
            951.72,
            66,
            4.55,
            5216.58,
            65,
            0.98,
            25132.3,
            64,
            4.19,
            6040.35,
            64,
            0.52,
            6290.19,
            63,
            1.51,
            5643.18,
            59,
            6.18,
            4164.31,
            57,
            2.3,
            10973.56,
            55,
            2.32,
            11506.77,
            55,
            2.2,
            1592.6,
            55,
            5.27,
            3340.61,
            54,
            5.54,
            553.57,
            53,
            5.04,
            9917.7,
            53,
            0.92,
            11371.7,
            52,
            3.98,
            17298.18,
            52,
            3.6,
            10969.97,
            49,
            5.91,
            3894.18,
            49,
            2.51,
            6127.66,
            48,
            1.67,
            12168,
            46,
            0.31,
            801.82,
            42,
            3.7,
            10575.41,
            42,
            4.05,
            10984.19,
            40,
            2.17,
            7860.42,
            40,
            4.17,
            26.3,
            38,
            5.82,
            7058.6,
            37,
            3.39,
            6496.37,
            36,
            1.08,
            6309.37,
            36,
            5.34,
            7079.37,
            34,
            3.62,
            11790.63,
            32,
            0.32,
            16200.77,
            31,
            4.24,
            3738.76,
            29,
            4.55,
            11856.22,
            29,
            1.26,
            8635.94,
            27,
            3.45,
            5884.93,
            26,
            5.08,
            10177.26,
            26,
            5.38,
            21228.39,
            24,
            2.26,
            11712.96,
            24,
            1.05,
            242.73,
            24,
            5.59,
            6069.78,
            23,
            3.63,
            6284.06,
            23,
            1.64,
            4732.03,
            22,
            3.46,
            213.3,
            21,
            1.05,
            3496.03,
            21,
            3.92,
            13916.02,
            21,
            4.01,
            5230.81,
            20,
            5.16,
            12352.85,
            20,
            0.69,
            1990.75,
            19,
            2.73,
            6062.66,
            19,
            5.01,
            11015.11,
            18,
            6.04,
            6283.01,
            18,
            2.85,
            7238.68,
            18,
            5.6,
            6283.14,
            18,
            5.16,
            17253.04,
            18,
            2.54,
            14314.17,
            17,
            1.58,
            7.11,
            17,
            0.98,
            3930.21,
            17,
            4.75,
            17267.27,
            16,
            2.19,
            6076.89,
            16,
            2.19,
            18073.7,
            16,
            6.12,
            3.52,
            16,
            4.61,
            9623.69,
            16,
            3.4,
            16496.36,
            15,
            0.19,
            9779.11,
            15,
            5.3,
            13517.87,
            15,
            4.26,
            3128.39,
            15,
            0.81,
            709.93,
            14,
            0.5,
            25158.6,
            14,
            4.38,
            4136.91,
            13,
            0.98,
            65147.62,
            13,
            3.31,
            154717.61,
            13,
            2.11,
            1589.07,
            13,
            1.92,
            22483.85,
            12,
            6.03,
            9225.54,
            12,
            1.53,
            12559.04,
            12,
            5.82,
            6282.1,
            12,
            5.61,
            5642.2,
            12,
            2.38,
            167283.76,
            12,
            0.39,
            12132.44,
            12,
            3.98,
            4686.89,
            12,
            5.81,
            12569.67,
            12,
            0.56,
            5849.36,
            11,
            0.45,
            6172.87,
            11,
            5.8,
            16858.48,
            11,
            6.22,
            12146.67,
            11,
            2.27,
            5429.88,
            435939,
            5.784551,
            6283.07585,
            12363,
            5.57935,
            12566.1517,
            1234,
            3.1416,
            0,
            879,
            3.628,
            77713.771,
            569,
            1.87,
            5573.143,
            330,
            5.47,
            18849.228,
            147,
            4.48,
            5507.553,
            110,
            2.842,
            161000.686,
            101,
            2.815,
            5223.694,
            85,
            3.11,
            1577.34,
            65,
            5.47,
            775.52,
            61,
            1.38,
            6438.5,
            50,
            4.42,
            6286.6,
            47,
            3.66,
            7084.9,
            46,
            5.39,
            149854.4,
            42,
            0.9,
            10977.08,
            40,
            3.2,
            5088.63,
            35,
            1.81,
            5486.78,
            32,
            5.35,
            3154.69,
            30,
            3.52,
            796.3,
            29,
            4.62,
            4690.48,
            28,
            1.84,
            4694,
            27,
            3.14,
            71430.7,
            27,
            6.17,
            6836.65,
            26,
            1.42,
            2146.17,
            25,
            2.81,
            1748.02,
            24,
            2.18,
            155.42,
            23,
            4.76,
            7234.79,
            21,
            3.38,
            7632.94,
            21,
            0.22,
            4705.73,
            20,
            4.22,
            1349.87,
            20,
            2.01,
            1194.45,
            20,
            4.58,
            529.69,
            19,
            1.59,
            6309.37,
            18,
            5.7,
            6040.35,
            18,
            6.03,
            4292.33,
            17,
            2.9,
            9437.76,
            17,
            2,
            8031.09,
            17,
            5.78,
            83996.85,
            16,
            0.05,
            2544.31,
            15,
            0.95,
            6127.66,
            14,
            0.36,
            10447.39,
            14,
            1.48,
            2352.87,
            13,
            0.77,
            553.57,
            13,
            5.48,
            951.72,
            13,
            5.27,
            6279.55,
            13,
            3.76,
            6812.77,
            11,
            5.41,
            6256.78,
            10,
            0.68,
            1592.6,
            10,
            4.95,
            398.15,
            10,
            1.15,
            3894.18,
            10,
            5.2,
            244287.6,
            10,
            1.94,
            11856.22,
            9,
            5.39,
            25132.3,
            8,
            6.18,
            1059.38,
            8,
            0.69,
            8429.24,
            8,
            5.85,
            242.73,
            7,
            5.26,
            14143.5,
            7,
            0.52,
            801.82,
            6,
            2.24,
            8635.94,
            6,
            4,
            13367.97,
            6,
            2.77,
            90955.55,
            6,
            5.17,
            7058.6,
            5,
            1.46,
            233141.31,
            5,
            4.13,
            7860.42,
            5,
            3.91,
            26.3,
            5,
            3.89,
            12036.46,
            5,
            5.58,
            6290.19,
            5,
            5.54,
            1990.75,
            5,
            0.83,
            11506.77,
            5,
            6.22,
            6681.22,
            4,
            5.26,
            10575.41,
            4,
            1.91,
            7477.52,
            4,
            0.43,
            10213.29,
            4,
            1.09,
            709.93,
            4,
            5.09,
            11015.11,
            4,
            4.22,
            88860.06,
            4,
            3.57,
            7079.37,
            4,
            1.98,
            6284.06,
            4,
            3.93,
            10973.56,
            4,
            6.18,
            9917.7,
            4,
            0.36,
            10177.26,
            4,
            2.75,
            3738.76,
            4,
            3.33,
            5643.18,
            4,
            5.36,
            25158.6,
            14459,
            4.27319,
            6283.07585,
            673,
            3.917,
            12566.152,
            77,
            0,
            0,
            25,
            3.73,
            18849.23,
            4,
            2.8,
            6286.6,
            386,
            2.564,
            6283.076,
            31,
            2.27,
            12566.15,
            5,
            3.44,
            5573.14,
            2,
            2.05,
            18849.23,
            1,
            2.06,
            77713.77,
            1,
            4.41,
            161000.69,
            1,
            3.82,
            149854.4,
            1,
            4.08,
            6127.66,
            1,
            5.26,
            6438.5,
            9,
            1.22,
            6283.08,
            1,
            0.66,
            12566.15
          ],
          XL1: [
            [22639.586, 0.78475822, 8328.691424623, 1.5229241, 25.0719, -0.123598, 4586.438, 0.1873974, 7214.06286536, -2.184756, -18.86, 0.0828, 2369.914, 2.542952, 15542.75428998, -0.661832, 6.212, -0.0408, 769.026, 3.140313, 16657.38284925, 3.04585, 50.144, -0.2472, 666.418, 1.527671, 628.30195521, -0.02664, 0.062, -54e-4, 411.596, 4.826607, 16866.932315, -1.28012, -1.07, -59e-4, 211.656, 4.115028, -1114.6285593, -3.70768, -43.93, 0.2064, 205.436, 0.230523, 6585.7609101, -2.15812, -18.92, 0.0882, 191.956, 4.898507, 23871.4457146, 0.86109, 31.28, -0.164, 164.729, 2.586078, 14914.4523348, -0.6352, 6.15, -0.035, 147.321, 5.4553, -7700.3894694, -1.5496, -25.01, 0.118, 124.988, 0.48608, 7771.377145, -0.3309, 3.11, -0.02, 109.38, 3.88323, 8956.9933798, 1.4963, 25.13, -0.129, 55.177, 5.57033, -1324.178025, 0.6183, 7.3, -0.035, 45.1, 0.89898, 25195.62374, 0.2428, 24, -0.129, 39.533, 3.81213, -8538.24089, 2.803, 26.1, -0.118, 38.43, 4.30115, 22756.817155, -2.8466, -12.6, 0.042, 36.124, 5.49587, 24986.074274, 4.5688, 75.2, -0.371, 30.773, 1.94559, 14428.125731, -4.3695, -37.7, 0.166, 28.397, 3.28586, 7842.364821, -2.2114, -18.8, 0.077, 24.358, 5.64142, 16171.056245, -0.6885, 6.3, -0.046, 18.585, 4.41371, -557.31428, -1.8538, -22, 0.1, 17.954, 3.58454, 8399.6791, -0.3576, 3.2, -0.03, 14.53, 4.9416, 23243.143759, 0.888, 31.2, -0.16, 14.38, 0.9709, 32200.137139, 2.384, 56.4, -0.29, 14.251, 5.7641, -2.3012, 1.523, 25.1, -0.12, 13.899, 0.3735, 31085.50858, -1.324, 12.4, -0.08, 13.194, 1.7595, -9443.319984, -5.231, -69, 0.33, 9.679, 3.0997, -16029.080894, -3.072, -50.1, 0.24, 9.366, 0.3016, 24080.99518, -3.465, -19.9, 0.08, 8.606, 4.1582, -1742.930514, -3.681, -44, 0.21, 8.453, 2.8416, 16100.06857, 1.192, 28.2, -0.14, 8.05, 2.6292, 14286.15038, -0.609, 6.1, -0.03, 7.63, 6.2388, 17285.684804, 3.019, 50.2, -0.25, 7.447, 1.4845, 1256.60391, -0.053, 0.1, -0.01, 7.371, 0.2736, 5957.458955, -2.131, -19, 0.09, 7.063, 5.6715, 33.757047, -0.308, -3.6, 0.02, 6.383, 4.7843, 7004.5134, 2.141, 32.4, -0.16, 5.742, 2.6572, 32409.686605, -1.942, 5, -0.05, 4.374, 4.3443, 22128.5152, -2.82, -13, 0.05, 3.998, 3.2545, 33524.31516, 1.766, 49, -0.25, 3.21, 2.2443, 14985.44001, -2.516, -16, 0.06, 2.915, 1.7138, 24499.74767, 0.834, 31, -0.17, 2.732, 1.9887, 13799.82378, -4.343, -38, 0.17, 2.568, 5.4122, -7072.08751, -1.576, -25, 0.11, 2.521, 3.2427, 8470.66678, -2.238, -19, 0.07, 2.489, 4.0719, -486.3266, -3.734, -44, 0.2, 2.146, 5.6135, -1952.47998, 0.645, 7, -0.03, 1.978, 2.7291, 39414.2, 0.199, 37, -0.21, 1.934, 1.5682, 33314.7657, 6.092, 100, -0.5, 1.871, 0.4166, 30457.20662, -1.297, 12, -0.1, 1.753, 2.0582, -8886.0057, -3.38, -47, 0.2, 1.437, 2.386, -695.87607, 0.59, 7, 0, 1.373, 3.026, -209.54947, 4.33, 51, -0.2, 1.262, 5.94, 16728.37052, 1.17, 28, -0.1, 1.224, 6.172, 6656.74859, -4.04, -41, 0.2, 1.187, 5.873, 6099.43431, -5.89, -63, 0.3, 1.177, 1.014, 31571.83518, 2.41, 56, -0.3, 1.162, 3.84, 9585.29534, 1.47, 25, -0.1, 1.143, 5.639, 8364.73984, -2.18, -19, 0.1, 1.078, 1.229, 70.98768, -1.88, -22, 0.1, 1.059, 3.326, 40528.82856, 3.91, 81, -0.4, 0.99, 5.013, 40738.37803, -0.42, 30, -0.2, 0.948, 5.687, -17772.01141, -6.75, -94, 0.5, 0.876, 0.298, -0.35232, 0, 0, 0, 0.822, 2.994, 393.02097, 0, 0, 0, 0.788, 1.836, 8326.39022, 3.05, 50, -0.2, 0.752, 4.985, 22614.8418, 0.91, 31, -0.2, 0.74, 2.875, 8330.99262, 0, 0, 0, 0.669, 0.744, -24357.77232, -4.6, -75, 0.4, 0.644, 1.314, 8393.12577, -2.18, -19, 0.1, 0.639, 5.888, 575.33849, 0, 0, 0, 0.635, 1.116, 23385.11911, -2.87, -13, 0, 0.584, 5.197, 24428.75999, 2.71, 53, -0.3, 0.583, 3.513, -9095.55517, 0.95, 4, 0, 0.572, 6.059, 29970.88002, -5.03, -32, 0.1, 0.565, 2.96, 0.32863, 1.52, 25, -0.1, 0.561, 4.001, -17981.56087, -2.43, -43, 0.2, 0.557, 0.529, 7143.07519, -0.3, 3, 0, 0.546, 2.311, 25614.37623, 4.54, 75, -0.4, 0.536, 4.229, 15752.30376, -4.99, -45, 0.2, 0.493, 3.316, -8294.9344, -1.83, -29, 0.1, 0.491, 1.744, 8362.4485, 1.21, 21, -0.1, 0.478, 1.803, -10071.6219, -5.2, -69, 0.3, 0.454, 0.857, 15333.2048, 3.66, 57, -0.3, 0.445, 2.071, 8311.7707, -2.18, -19, 0.1, 0.426, 0.345, 23452.6932, -3.44, -20, 0.1, 0.42, 4.941, 33733.8646, -2.56, -2, 0, 0.413, 1.642, 17495.2343, -1.31, -1, 0, 0.404, 1.458, 23314.1314, -0.99, 9, -0.1, 0.395, 2.132, 38299.5714, -3.51, -6, 0, 0.382, 2.7, 31781.3846, -1.92, 5, 0, 0.375, 4.827, 6376.2114, 2.17, 32, -0.2, 0.361, 3.867, 16833.1753, -0.97, 3, 0, 0.358, 5.044, 15056.4277, -4.4, -38, 0.2, 0.35, 5.157, -8257.7037, -3.4, -47, 0.2, 0.344, 4.233, 157.7344, 0, 0, 0, 0.34, 2.672, 13657.8484, -0.58, 6, 0, 0.329, 5.61, 41853.0066, 3.29, 74, -0.4, 0.325, 5.895, -39.8149, 0, 0, 0, 0.309, 4.387, 21500.2132, -2.79, -13, 0.1, 0.302, 1.278, 786.0419, 0, 0, 0, 0.302, 5.341, -24567.3218, -0.27, -24, 0.1, 0.301, 1.045, 5889.8848, -1.57, -12, 0, 0.294, 4.201, -2371.2325, -3.65, -44, 0.2, 0.293, 3.704, 21642.1886, -6.55, -57, 0.2, 0.29, 4.069, 32828.4391, 2.36, 56, -0.3, 0.289, 3.472, 31713.8105, -1.35, 12, -0.1, 0.285, 5.407, -33.7814, 0.31, 4, 0, 0.283, 5.998, -16.9207, -3.71, -44, 0.2, 0.283, 2.772, 38785.898, 0.23, 37, -0.2, 0.274, 5.343, 15613.742, -2.54, -16, 0.1, 0.263, 3.997, 25823.9257, 0.22, 24, -0.1, 0.254, 0.6, 24638.3095, -1.61, 2, 0, 0.253, 1.344, 6447.1991, 0.29, 10, -0.1, 0.25, 0.887, 141.9754, -3.76, -44, 0.2, 0.247, 0.317, 5329.157, -2.1, -19, 0.1, 0.245, 0.141, 36.0484, -3.71, -44, 0.2, 0.231, 2.287, 14357.1381, -2.49, -16, 0.1, 0.227, 5.158, 2.6298, 0, 0, 0, 0.219, 5.085, 47742.8914, 1.72, 63, -0.3, 0.211, 2.145, 6638.7244, -2.18, -19, 0.1, 0.201, 4.415, 39623.7495, -4.13, -14, 0, 0.194, 2.091, 588.4927, 0, 0, 0, 0.193, 3.057, -15400.7789, -3.1, -50, 0, 0.186, 5.598, 16799.3582, -0.72, 6, 0, 0.185, 3.886, 1150.677, 0, 0, 0, 0.183, 1.619, 7178.0144, 1.52, 25, 0, 0.181, 2.635, 8328.3391, 1.52, 25, 0, 0.181, 2.077, 8329.0437, 1.52, 25, 0, 0.179, 3.215, -9652.8694, -0.9, -18, 0, 0.176, 1.716, -8815.018, -5.26, -69, 0, 0.175, 5.673, 550.7553, 0, 0, 0, 0.17, 2.06, 31295.058, -5.6, -39, 0, 0.167, 1.239, 7211.7617, -0.7, 6, 0, 0.165, 4.499, 14967.4158, -0.7, 6, 0, 0.164, 3.595, 15540.4531, 0.9, 31, 0, 0.164, 4.237, 522.3694, 0, 0, 0, 0.163, 4.633, 15545.0555, -2.2, -19, 0, 0.161, 0.478, 6428.0209, -2.2, -19, 0, 0.158, 2.03, 13171.5218, -4.3, -38, 0, 0.157, 2.28, 7216.3641, -3.7, -44, 0, 0.154, 5.65, 7935.6705, 1.5, 25, 0, 0.152, 0.46, 29828.9047, -1.3, 12, 0, 0.151, 1.19, -0.7113, 0, 0, 0, 0.15, 1.42, 23942.4334, -1, 9, 0, 0.144, 2.75, 7753.3529, 1.5, 25, 0, 0.137, 2.08, 7213.7105, -2.2, -19, 0, 0.137, 1.44, 7214.4152, -2.2, -19, 0, 0.136, 4.46, -1185.6162, -1.8, -22, 0, 0.136, 3.03, 8000.1048, -2.2, -19, 0, 0.134, 2.83, 14756.7124, -0.7, 6, 0, 0.131, 5.05, 6821.0419, -2.2, -19, 0, 0.128, 5.99, -17214.6971, -4.9, -72, 0, 0.127, 5.35, 8721.7124, 1.5, 25, 0, 0.126, 4.49, 46628.2629, -2, 19, 0, 0.125, 5.94, 7149.6285, 1.5, 25, 0, 0.124, 1.09, 49067.0695, 1.1, 55, 0, 0.121, 2.88, 15471.7666, 1.2, 28, 0, 0.111, 3.92, 41643.4571, 7.6, 125, -1, 0.11, 1.96, 8904.0299, 1.5, 25, 0, 0.106, 3.3, -18.0489, -2.2, -19, 0, 0.105, 2.3, -4.931, 1.5, 25, 0, 0.104, 2.22, -6.559, -1.9, -22, 0, 0.101, 1.44, 1884.9059, -0.1, 0, 0, 0.1, 5.92, 5471.1324, -5.9, -63, 0, 0.099, 1.12, 15149.7333, -0.7, 6, 0, 0.096, 4.73, 15508.9972, -0.4, 10, 0, 0.095, 5.18, 7230.9835, 1.5, 25, 0, 0.093, 3.37, 39900.5266, 3.9, 81, 0, 0.092, 2.01, 25057.0619, 2.7, 53, 0, 0.092, 1.21, -79.6298, 0, 0, 0, 0.092, 1.65, -26310.2523, -4, -68, 0, 0.091, 1.01, 42062.5561, -1, 23, 0, 0.09, 6.1, 29342.5781, -5, -32, 0, 0.09, 4.43, 15542.402, -0.7, 6, 0, 0.09, 3.8, 15543.1066, -0.7, 6, 0, 0.089, 4.15, 6063.3859, -2.2, -19, 0, 0.086, 4.03, 52.9691, 0, 0, 0, 0.085, 0.49, 47952.4409, -2.6, 11, 0, 0.085, 1.6, 7632.8154, 2.1, 32, 0, 0.084, 0.22, 14392.0773, -0.7, 6, 0, 0.083, 6.22, 6028.4466, -4, -41, 0, 0.083, 0.63, -7909.9389, 2.8, 26, 0, 0.083, 5.2, -77.5523, 0, 0, 0, 0.082, 2.74, 8786.1467, -2.2, -19, 0, 0.08, 2.43, 9166.5428, -2.8, -26, 0, 0.08, 3.7, -25405.1732, 4.1, 27, 0, 0.078, 5.68, 48857.52, 5.4, 106, -1, 0.077, 1.85, 8315.5735, -2.2, -19, 0, 0.075, 5.46, -18191.1103, 1.9, 8, 0, 0.075, 1.41, -16238.6304, 1.3, 1, 0, 0.074, 5.06, 40110.0761, -0.4, 30, 0, 0.072, 2.1, 64.4343, -3.7, -44, 0, 0.071, 2.17, 37671.2695, -3.5, -6, 0, 0.069, 1.71, 16693.4313, -0.7, 6, 0, 0.069, 3.33, -26100.7028, -8.3, -119, 1, 0.068, 1.09, 8329.4028, 1.5, 25, 0, 0.068, 3.62, 8327.9801, 1.5, 25, 0, 0.068, 2.41, 16833.1509, -1, 3, 0, 0.067, 3.4, 24709.2971, -3.5, -20, 0, 0.067, 1.65, 8346.7156, -0.3, 3, 0, 0.066, 2.61, 22547.2677, 1.5, 39, 0, 0.066, 3.5, 15576.5113, -1, 3, 0, 0.065, 5.76, 33037.9886, -2, 5, 0, 0.065, 4.58, 8322.1325, -0.3, 3, 0, 0.065, 6.2, 17913.9868, 3, 50, 0, 0.065, 1.5, 22685.8295, -1, 9, 0, 0.065, 2.37, 7180.3058, -1.9, -15, 0, 0.064, 1.06, 30943.5332, 2.4, 56, 0, 0.064, 1.89, 8288.8765, 1.5, 25, 0, 0.064, 4.7, 6.0335, 0.3, 4, 0, 0.063, 2.83, 8368.5063, 1.5, 25, 0, 0.063, 5.66, -2580.7819, 0.7, 7, 0, 0.062, 3.78, 7056.3285, -2.2, -19, 0, 0.061, 1.49, 8294.91, 1.8, 29, 0, 0.061, 0.12, -10281.1714, -0.9, -18, 0, 0.061, 3.06, -8362.4729, -1.2, -21, 0, 0.061, 4.43, 8170.9571, 1.5, 25, 0, 0.059, 5.78, -13.1179, -3.7, -44, 0, 0.059, 5.97, 6625.5702, -2.2, -19, 0, 0.058, 5.01, -0.508, -0.3, 0, 0, 0.058, 2.73, 7161.0938, -2.2, -19, 0, 0.057, 0.19, 7214.0629, -2.2, -19, 0, 0.057, 4, 22199.5029, -4.7, -35, 0, 0.057, 5.38, 8119.142, 5.8, 76, 0, 0.056, 1.07, 7542.6495, 1.5, 25, 0, 0.056, 0.28, 8486.4258, 1.5, 25, 0, 0.054, 4.19, 16655.0816, 4.6, 75, 0, 0.053, 0.72, 7267.032, -2.2, -19, 0, 0.053, 3.12, 12.6192, 0.6, 7, 0, 0.052, 2.99, -32896.013, -1.8, -49, 0, 0.052, 3.46, 1097.708, 0, 0, 0, 0.051, 5.37, -6443.786, -1.6, -25, 0, 0.051, 1.35, 7789.401, -2.2, -19, 0, 0.051, 5.83, 40042.502, 0.2, 38, 0, 0.051, 3.63, 9114.733, 1.5, 25, 0, 0.05, 1.51, 8504.484, -2.5, -22, 0, 0.05, 5.23, 16659.684, 1.5, 25, 0, 0.05, 1.15, 7247.82, -2.5, -23, 0, 0.047, 0.25, -1290.421, 0.3, 0, 0, 0.047, 4.67, -32686.464, -6.1, -100, 0, 0.047, 3.49, 548.678, 0, 0, 0, 0.047, 2.37, 6663.308, -2.2, -19, 0, 0.046, 0.98, 1572.084, 0, 0, 0, 0.046, 2.04, 14954.262, -0.7, 6, 0, 0.046, 3.72, 6691.693, -2.2, -19, 0, 0.045, 6.19, -235.287, 0, 0, 0, 0.044, 2.96, 32967.001, -0.1, 27, 0, 0.044, 3.82, -1671.943, -5.6, -66, 0, 0.043, 5.82, 1179.063, 0, 0, 0, 0.043, 0.07, 34152.617, 1.7, 49, 0, 0.043, 3.71, 6514.773, -0.3, 0, 0, 0.043, 5.62, 15.732, -2.5, -23, 0, 0.043, 5.8, 8351.233, -2.2, -19, 0, 0.042, 0.27, 7740.199, 1.5, 25, 0, 0.042, 6.14, 15385.02, -0.7, 6, 0, 0.042, 6.13, 7285.051, -4.1, -41, 0, 0.041, 1.27, 32757.451, 4.2, 78, 0, 0.041, 4.46, 8275.722, 1.5, 25, 0, 0.04, 0.23, 8381.661, 1.5, 25, 0, 0.04, 5.87, -766.864, 2.5, 29, 0, 0.04, 1.66, 254.431, 0, 0, 0, 0.04, 0.4, 9027.981, -0.4, 0, 0, 0.04, 2.96, 7777.936, 1.5, 25, 0, 0.039, 4.67, 33943.068, 6.1, 100, 0, 0.039, 3.52, 8326.062, 1.5, 25, 0, 0.039, 3.75, 21013.887, -6.5, -57, 0, 0.039, 5.6, 606.978, 0, 0, 0, 0.039, 1.19, 8331.321, 1.5, 25, 0, 0.039, 2.84, 7211.433, -2.2, -19, 0, 0.038, 0.67, 7216.693, -2.2, -19, 0, 0.038, 6.22, 25161.867, 0.6, 28, 0, 0.038, 4.4, 7806.322, 1.5, 25, 0, 0.038, 4.16, 9179.168, -2.2, -19, 0, 0.037, 4.73, 14991.999, -0.7, 6, 0, 0.036, 0.35, 67.514, -0.6, -7, 0, 0.036, 3.7, 25266.611, -1.6, 0, 0, 0.036, 5.39, 16328.796, -0.7, 6, 0, 0.035, 1.44, 7174.248, -2.2, -19, 0, 0.035, 5, 15684.73, -4.4, -38, 0, 0.035, 0.39, -15.419, -2.2, -19, 0, 0.035, 6.07, 15020.385, -0.7, 6, 0, 0.034, 6.01, 7371.797, -2.2, -19, 0, 0.034, 0.96, -16623.626, -3.4, -54, 0, 0.033, 6.24, 9479.368, 1.5, 25, 0, 0.033, 3.21, 23661.896, 5.2, 82, 0, 0.033, 4.06, 8311.418, -2.2, -19, 0, 0.033, 2.4, 1965.105, 0, 0, 0, 0.033, 5.17, 15489.785, -0.7, 6, 0, 0.033, 5.03, 21986.54, 0.9, 31, 0, 0.033, 4.1, 16691.14, 2.7, 46, 0, 0.033, 5.13, 47114.589, 1.7, 63, 0, 0.033, 4.45, 8917.184, 1.5, 25, 0, 0.033, 4.23, 2.078, 0, 0, 0, 0.032, 2.33, 75.251, 1.5, 25, 0, 0.032, 2.1, 7253.878, -2.2, -19, 0, 0.032, 3.11, -0.224, 1.5, 25, 0, 0.032, 4.43, 16640.462, -0.7, 6, 0, 0.032, 5.68, 8328.363, 0, 0, 0, 0.031, 5.32, 8329.02, 3, 50, 0, 0.031, 3.7, 16118.093, -0.7, 6, 0, 0.03, 3.67, 16721.817, -0.7, 6, 0, 0.03, 5.27, -1881.492, -1.2, -15, 0, 0.03, 5.72, 8157.839, -2.2, -19, 0, 0.029, 5.73, -18400.313, -6.7, -94, 0, 0.029, 2.76, 16, -2.2, -19, 0, 0.029, 1.75, 8879.447, 1.5, 25, 0, 0.029, 0.32, 8851.061, 1.5, 25, 0, 0.029, 0.9, 14704.903, 3.7, 57, 0, 0.028, 2.9, 15595.723, -0.7, 6, 0, 0.028, 5.88, 16864.631, 0.2, 24, 0, 0.028, 0.63, 16869.234, -2.8, -26, 0, 0.028, 4.04, -18609.863, -2.4, -43, 0, 0.027, 5.83, 6727.736, -5.9, -63, 0, 0.027, 6.12, 418.752, 4.3, 51, 0, 0.027, 0.14, 41157.131, 3.9, 81, 0, 0.026, 3.8, 15.542, 0, 0, 0, 0.026, 1.68, 50181.698, 4.8, 99, -1, 0.026, 0.32, 315.469, 0, 0, 0, 0.025, 5.67, 19.188, 0.3, 0, 0, 0.025, 3.16, 62.133, -2.2, -19, 0, 0.025, 3.76, 15502.939, -0.7, 6, 0, 0.025, 4.53, 45999.961, -2, 19, 0, 0.024, 3.21, 837.851, -4.4, -51, 0, 0.024, 2.82, 38157.596, 0.3, 37, 0, 0.024, 5.21, 15540.124, -0.7, 6, 0, 0.024, 0.26, 14218.576, 0, 13, 0, 0.024, 3.01, 15545.384, -0.7, 6, 0, 0.024, 1.16, -17424.247, -0.6, -21, 0, 0.023, 2.34, -67.574, 0.6, 7, 0, 0.023, 2.44, 18.024, -1.9, -22, 0, 0.023, 3.7, 469.4, 0, 0, 0, 0.023, 0.72, 7136.511, -2.2, -19, 0, 0.023, 4.5, 15582.569, -0.7, 6, 0, 0.023, 2.8, -16586.395, -4.9, -72, 0, 0.023, 1.51, 80.182, 0, 0, 0, 0.023, 1.09, 5261.583, -1.5, -12, 0, 0.023, 0.56, 54956.954, -0.5, 44, 0, 0.023, 4.01, 8550.86, -2.2, -19, 0, 0.023, 4.46, 38995.448, -4.1, -14, 0, 0.023, 3.82, 2358.126, 0, 0, 0, 0.022, 3.77, 32271.125, 0.5, 34, 0, 0.022, 0.82, 15935.775, -0.7, 6, 0, 0.022, 1.07, 24013.421, -2.9, -13, 0, 0.022, 0.4, 8940.078, -2.2, -19, 0, 0.022, 2.06, 15700.489, -0.7, 6, 0, 0.022, 4.27, 15124.002, -5, -45, 0, 0.021, 1.16, 56071.583, 3.2, 88, 0, 0.021, 5.58, 9572.189, -2.2, -19, 0, 0.02, 1.7, -17.273, -3.7, -44, 0, 0.02, 3.05, 214.617, 0, 0, 0, 0.02, 4.41, 8391.048, -2.2, -19, 0, 0.02, 5.95, 23869.145, 2.4, 56, 0, 0.02, 0.42, 40947.927, -4.7, -21, 0, 0.019, 1.39, 5818.897, 0.3, 10, 0, 0.019, 0.71, 23873.747, -0.7, 6, 0, 0.019, 2.81, 7291.615, -2.2, -19, 0, 0.019, 5.09, 8428.018, -2.2, -19, 0, 0.019, 4.14, 6518.187, -1.6, -12, 0, 0.019, 3.85, 21.33, 0, 0, 0, 0.018, 0.66, 14445.046, -0.7, 6, 0, 0.018, 1.65, 0.966, -4, -48, 0, 0.018, 5.64, -17143.709, -6.8, -94, 0, 0.018, 6.01, 7736.432, -2.2, -19, 0, 0.018, 2.74, 31153.083, -1.9, 5, 0, 0.018, 4.58, 6116.355, -2.2, -19, 0, 0.018, 2.28, 46.401, 0.3, 0, 0, 0.018, 3.8, 10213.597, 1.4, 25, 0, 0.018, 2.84, 56281.132, -1.1, 36, 0, 0.018, 3.53, 8249.062, 1.5, 25, 0, 0.017, 4.43, 20871.911, -3, -13, 0, 0.017, 4.44, 627.596, 0, 0, 0, 0.017, 1.85, 628.308, 0, 0, 0, 0.017, 1.19, 8408.321, 2, 25, 0, 0.017, 1.95, 7214.056, -2, -19, 0, 0.017, 1.57, 7214.07, -2, -19, 0, 0.017, 1.65, 13870.811, -6, -60, 0, 0.017, 0.3, 22.542, -4, -44, 0, 0.017, 2.62, -119.445, 0, 0, 0, 0.016, 4.87, 5747.909, 2, 32, 0, 0.016, 4.45, 14339.108, -1, 6, 0, 0.016, 1.83, 41366.68, 0, 30, 0, 0.016, 4.53, 16309.618, -3, -23, 0, 0.016, 2.54, 15542.754, -1, 6, 0, 0.016, 6.05, 1203.646, 0, 0, 0, 0.015, 5.2, 2751.147, 0, 0, 0, 0.015, 1.8, -10699.924, -5, -69, 0, 0.015, 0.4, 22824.391, -3, -20, 0, 0.015, 2.1, 30666.756, -6, -39, 0, 0.015, 2.1, 6010.417, -2, -19, 0, 0.015, 0.7, -23729.47, -5, -75, 0, 0.015, 1.4, 14363.691, -1, 6, 0, 0.015, 5.8, 16900.689, -2, 0, 0, 0.015, 5.2, 23800.458, 3, 53, 0, 0.015, 5.3, 6035, -2, -19, 0, 0.015, 1.2, 8251.139, 2, 25, 0, 0.015, 3.6, -8.86, 0, 0, 0, 0.015, 0.8, 882.739, 0, 0, 0, 0.015, 3, 1021.329, 0, 0, 0, 0.015, 0.6, 23296.107, 1, 31, 0, 0.014, 5.4, 7227.181, 2, 25, 0, 0.014, 0.1, 7213.352, -2, -19, 0, 0.014, 4, 15506.706, 3, 50, 0, 0.014, 3.4, 7214.774, -2, -19, 0, 0.014, 4.6, 6665.385, -2, -19, 0, 0.014, 0.1, -8.636, -2, -22, 0, 0.014, 3.1, 15465.202, -1, 6, 0, 0.014, 4.9, 508.863, 0, 0, 0, 0.014, 3.5, 8406.244, 2, 25, 0, 0.014, 1.3, 13313.497, -8, -82, 0, 0.014, 2.8, 49276.619, -3, 0, 0, 0.014, 0.1, 30528.194, -3, -10, 0, 0.013, 1.7, 25128.05, 1, 31, 0, 0.013, 2.9, 14128.405, -1, 6, 0, 0.013, 3.4, 57395.761, 3, 80, 0, 0.013, 2.7, 13029.546, -1, 6, 0, 0.013, 3.9, 7802.556, -2, -19, 0, 0.013, 1.6, 8258.802, -2, -19, 0, 0.013, 2.2, 8417.709, -2, -19, 0, 0.013, 0.7, 9965.21, -2, -19, 0, 0.013, 3.4, 50391.247, 0, 48, 0, 0.013, 3, 7134.433, -2, -19, 0, 0.013, 2.9, 30599.182, -5, -31, 0, 0.013, 3.6, -9723.857, 1, 0, 0, 0.013, 4.8, 7607.084, -2, -19, 0, 0.012, 0.8, 23837.689, 1, 35, 0, 0.012, 3.6, 4.409, -4, -44, 0, 0.012, 5, 16657.031, 3, 50, 0, 0.012, 4.4, 16657.735, 3, 50, 0, 0.012, 1.1, 15578.803, -4, -38, 0, 0.012, 6, -11.49, 0, 0, 0, 0.012, 1.9, 8164.398, 0, 0, 0, 0.012, 2.4, 31852.372, -4, -17, 0, 0.012, 2.4, 6607.085, -2, -19, 0, 0.012, 4.2, 8359.87, 0, 0, 0, 0.012, 0.5, 5799.713, -2, -19, 0, 0.012, 2.7, 7220.622, 0, 0, 0, 0.012, 4.3, -139.72, 0, 0, 0, 0.012, 2.3, 13728.836, -2, -16, 0, 0.011, 3.6, 14912.146, 1, 31, 0, 0.011, 4.7, 14916.748, -2, -19, 0],
            [1.6768, 4.66926, 628.301955, -0.0266, 0.1, -5e-3, 0.51642, 3.3721, 6585.76091, -2.158, -18.9, 0.09, 0.41383, 5.7277, 14914.452335, -0.635, 6.2, -0.04, 0.37115, 3.9695, 7700.389469, 1.55, 25, -0.12, 0.2756, 0.7416, 8956.99338, 1.496, 25.1, -0.13, 0.24599, 4.2253, -2.3012, 1.523, 25.1, -0.12, 0.07118, 0.1443, 7842.36482, -2.211, -19, 0.08, 0.06128, 2.4998, 16171.05625, -0.688, 6, 0, 0.04516, 0.443, 8399.6791, -0.36, 3, 0, 0.04048, 5.771, 14286.15038, -0.61, 6, 0, 0.03747, 4.626, 1256.60391, -0.05, 0, 0, 0.03707, 3.415, 5957.45895, -2.13, -19, 0.1, 0.03649, 1.8, 23243.14376, 0.89, 31, -0.2, 0.02438, 0.042, 16029.08089, 3.07, 50, -0.2, 0.02165, 1.017, -1742.93051, -3.68, -44, 0.2, 0.01923, 3.097, 17285.6848, 3.02, 50, -0.3, 0.01692, 1.28, 0.3286, 1.52, 25, -0.1, 0.01361, 0.298, 8326.3902, 3.05, 50, -0.2, 0.01293, 4.013, 7072.0875, 1.58, 25, -0.1, 0.01276, 4.413, 8330.9926, 0, 0, 0, 0.0127, 0.101, 8470.6668, -2.24, -19, 0.1, 0.01097, 1.203, 22128.5152, -2.82, -13, 0, 0.01088, 2.545, 15542.7543, -0.66, 6, 0, 835e-5, 0.19, 7214.0629, -2.18, -19, 0.1, 734e-5, 4.855, 24499.7477, 0.83, 31, -0.2, 686e-5, 5.13, 13799.8238, -4.34, -38, 0.2, 631e-5, 0.93, -486.3266, -3.73, -44, 0, 585e-5, 0.699, 9585.2953, 1.5, 25, 0, 566e-5, 4.073, 8328.3391, 1.5, 25, 0, 566e-5, 0.638, 8329.0437, 1.5, 25, 0, 539e-5, 2.472, -1952.48, 0.6, 7, 0, 509e-5, 2.88, -0.7113, 0, 0, 0, 469e-5, 3.56, 30457.2066, -1.3, 12, 0, 387e-5, 0.78, -0.3523, 0, 0, 0, 378e-5, 1.84, 22614.8418, 0.9, 31, 0, 362e-5, 5.53, -695.8761, 0.6, 7, 0, 317e-5, 2.8, 16728.3705, 1.2, 28, 0, 303e-5, 6.07, 157.7344, 0, 0, 0, 3e-3, 2.53, 33.757, -0.3, -4, 0, 295e-5, 4.16, 31571.8352, 2.4, 56, 0, 289e-5, 5.98, 7211.7617, -0.7, 6, 0, 285e-5, 2.06, 15540.4531, 0.9, 31, 0, 283e-5, 2.65, 2.6298, 0, 0, 0, 282e-5, 6.17, 15545.0555, -2.2, -19, 0, 278e-5, 1.23, -39.8149, 0, 0, 0, 272e-5, 3.82, 7216.3641, -3.7, -44, 0, 27e-4, 4.37, 70.9877, -1.9, -22, 0, 256e-5, 5.81, 13657.8484, -0.6, 6, 0, 244e-5, 5.64, -0.2237, 1.5, 25, 0, 24e-4, 2.96, 8311.7707, -2.2, -19, 0, 239e-5, 0.87, -33.7814, 0.3, 4, 0, 216e-5, 2.31, 15.9995, -2.2, -19, 0, 186e-5, 3.46, 5329.157, -2.1, -19, 0, 169e-5, 2.4, 24357.772, 4.6, 75, 0, 161e-5, 5.8, 8329.403, 1.5, 25, 0, 161e-5, 5.2, 8327.98, 1.5, 25, 0, 16e-4, 4.26, 23385.119, -2.9, -13, 0, 156e-5, 1.26, 550.755, 0, 0, 0, 155e-5, 1.25, 21500.213, -2.8, -13, 0, 152e-5, 0.6, -16.921, -3.7, -44, 0, 15e-4, 2.71, -79.63, 0, 0, 0, 15e-4, 5.29, 15.542, 0, 0, 0, 148e-5, 1.06, -2371.232, -3.7, -44, 0, 141e-5, 0.77, 8328.691, 1.5, 25, 0, 141e-5, 3.67, 7143.075, -0.3, 0, 0, 138e-5, 5.45, 25614.376, 4.5, 75, 0, 129e-5, 4.9, 23871.446, 0.9, 31, 0, 126e-5, 4.03, 141.975, -3.8, -44, 0, 124e-5, 6.01, 522.369, 0, 0, 0, 12e-4, 4.94, -10071.622, -5.2, -69, 0, 118e-5, 5.07, -15.419, -2.2, -19, 0, 107e-5, 3.49, 23452.693, -3.4, -20, 0, 104e-5, 4.78, 17495.234, -1.3, 0, 0, 103e-5, 1.44, -18.049, -2.2, -19, 0, 102e-5, 5.63, 15542.402, -0.7, 6, 0, 102e-5, 2.59, 15543.107, -0.7, 6, 0, 1e-3, 4.11, -6.559, -1.9, -22, 0, 97e-5, 0.08, 15400.779, 3.1, 50, 0, 96e-5, 5.84, 31781.385, -1.9, 5, 0, 94e-5, 1.08, 8328.363, 0, 0, 0, 94e-5, 2.46, 16799.358, -0.7, 6, 0, 94e-5, 1.69, 6376.211, 2.2, 32, 0, 93e-5, 3.64, 8329.02, 3, 50, 0, 93e-5, 2.65, 16655.082, 4.6, 75, 0, 9e-4, 1.9, 15056.428, -4.4, -38, 0, 89e-5, 1.59, 52.969, 0, 0, 0, 88e-5, 2.02, -8257.704, -3.4, -47, 0, 88e-5, 3.02, 7213.711, -2.2, -19, 0, 87e-5, 0.5, 7214.415, -2.2, -19, 0, 87e-5, 0.49, 16659.684, 1.5, 25, 0, 82e-5, 5.64, -4.931, 1.5, 25, 0, 79e-5, 5.17, 13171.522, -4.3, -38, 0, 76e-5, 3.6, 29828.905, -1.3, 12, 0, 76e-5, 4.08, 24567.322, 0.3, 24, 0, 76e-5, 4.58, 1884.906, -0.1, 0, 0, 73e-5, 0.33, 31713.811, -1.4, 12, 0, 73e-5, 0.93, 32828.439, 2.4, 56, 0, 71e-5, 5.91, 38785.898, 0.2, 37, 0, 69e-5, 2.2, 15613.742, -2.5, -16, 0, 66e-5, 3.87, 15.732, -2.5, -23, 0, 66e-5, 0.86, 25823.926, 0.2, 24, 0, 65e-5, 2.52, 8170.957, 1.5, 25, 0, 63e-5, 0.18, 8322.132, -0.3, 0, 0, 6e-4, 5.84, 8326.062, 1.5, 25, 0, 6e-4, 5.15, 8331.321, 1.5, 25, 0, 6e-4, 2.18, 8486.426, 1.5, 25, 0, 58e-5, 2.3, -1.731, -4, -44, 0, 58e-5, 5.43, 14357.138, -2, -16, 0, 57e-5, 3.09, 8294.91, 2, 29, 0, 57e-5, 4.67, -8362.473, -1, -21, 0, 56e-5, 4.15, 16833.151, -1, 0, 0, 54e-5, 1.93, 7056.329, -2, -19, 0, 54e-5, 5.27, 8315.574, -2, -19, 0, 52e-5, 5.6, 8311.418, -2, -19, 0, 52e-5, 2.7, -77.552, 0, 0, 0, 51e-5, 4.3, 7230.984, 2, 25, 0, 5e-4, 0.4, -0.508, 0, 0, 0, 49e-5, 5.4, 7211.433, -2, -19, 0, 49e-5, 4.4, 7216.693, -2, -19, 0, 49e-5, 4.3, 16864.631, 0, 24, 0, 49e-5, 2.2, 16869.234, -3, -26, 0, 47e-5, 6.1, 627.596, 0, 0, 0, 47e-5, 5, 12.619, 1, 7, 0, 45e-5, 4.9, -8815.018, -5, -69, 0, 44e-5, 1.6, 62.133, -2, -19, 0, 42e-5, 2.9, -13.118, -4, -44, 0, 42e-5, 4.1, -119.445, 0, 0, 0, 41e-5, 4.3, 22756.817, -3, -13, 0, 41e-5, 3.6, 8288.877, 2, 25, 0, 4e-4, 0.5, 6663.308, -2, -19, 0, 4e-4, 1.1, 8368.506, 2, 25, 0, 39e-5, 4.1, 6443.786, 2, 25, 0, 39e-5, 3.1, 16657.383, 3, 50, 0, 38e-5, 0.1, 16657.031, 3, 50, 0, 38e-5, 3, 16657.735, 3, 50, 0, 38e-5, 4.6, 23942.433, -1, 9, 0, 37e-5, 4.3, 15385.02, -1, 6, 0, 37e-5, 5, 548.678, 0, 0, 0, 36e-5, 1.8, 7213.352, -2, -19, 0, 36e-5, 1.7, 7214.774, -2, -19, 0, 35e-5, 1.1, 7777.936, 2, 25, 0, 35e-5, 1.6, -8.86, 0, 0, 0, 35e-5, 4.4, 23869.145, 2, 56, 0, 35e-5, 2, 6691.693, -2, -19, 0, 34e-5, 1.3, -1185.616, -2, -22, 0, 34e-5, 2.2, 23873.747, -1, 6, 0, 33e-5, 2, -235.287, 0, 0, 0, 33e-5, 3.1, 17913.987, 3, 50, 0, 33e-5, 1, 8351.233, -2, -19, 0],
            [487e-5, 4.6693, 628.30196, -0.027, 0, -0.01, 228e-5, 2.6746, -2.3012, 1.523, 25, -0.12, 15e-4, 3.372, 6585.76091, -2.16, -19, 0.1, 12e-4, 5.728, 14914.45233, -0.64, 6, 0, 108e-5, 3.969, 7700.38947, 1.55, 25, -0.1, 8e-4, 0.742, 8956.99338, 1.5, 25, -0.1, 254e-6, 6.002, 0.3286, 1.52, 25, -0.1, 21e-5, 0.144, 7842.3648, -2.21, -19, 0, 18e-5, 2.5, 16171.0562, -0.7, 6, 0, 13e-5, 0.44, 8399.6791, -0.4, 3, 0, 126e-6, 5.03, 8326.3902, 3, 50, 0, 12e-5, 5.77, 14286.1504, -0.6, 6, 0, 118e-6, 5.96, 8330.9926, 0, 0, 0, 11e-5, 1.8, 23243.1438, 0.9, 31, 0, 11e-5, 3.42, 5957.459, -2.1, -19, 0, 11e-5, 4.63, 1256.6039, -0.1, 0, 0, 99e-6, 4.7, -0.7113, 0, 0, 0, 7e-5, 0.04, 16029.0809, 3.1, 50, 0, 7e-5, 5.14, 8328.3391, 1.5, 25, 0, 7e-5, 5.85, 8329.0437, 1.5, 25, 0, 6e-5, 1.02, -1742.9305, -3.7, -44, 0, 6e-5, 3.1, 17285.6848, 3, 50, 0, 54e-6, 5.69, -0.352, 0, 0, 0, 43e-6, 0.52, 15.542, 0, 0, 0, 41e-6, 2.03, 2.63, 0, 0, 0, 4e-5, 0.1, 8470.667, -2.2, -19, 0, 4e-5, 4.01, 7072.088, 1.6, 25, 0, 36e-6, 2.93, -8.86, -0.3, 0, 0, 3e-5, 1.2, 22128.515, -2.8, -13, 0, 3e-5, 2.54, 15542.754, -0.7, 6, 0, 27e-6, 4.43, 7211.762, -0.7, 6, 0, 26e-6, 0.51, 15540.453, 0.9, 31, 0, 26e-6, 1.44, 15545.055, -2.2, -19, 0, 25e-6, 5.37, 7216.364, -3.7, -44, 0],
            [12e-6, 1.041, -2.3012, 1.52, 25, -0.1, 17e-7, 0.31, -0.711, 0, 0, 0]
          ],
          QI_KB: [
            1640650479938e-6,
            15.218425,
            1642476703182e-6,
            15.21874996,
            1683430515601e-6,
            15.218750011,
            1752157640664e-6,
            15.218749978,
            1807675003759e-6,
            15.218620279,
            1883627765182e-6,
            15.218612292,
            19073691281e-4,
            15.218449176,
            1936603140413e-6,
            15.218425,
            193914552418e-5,
            15.218466998,
            19471807983e-4,
            15.218524844,
            1964362041824e-6,
            15.218533526,
            1987372340971e-6,
            15.218513908,
            1999653819126e-6,
            15.218530782,
            2007445469786e-6,
            15.218535181,
            2021324917146e-6,
            15.218526248,
            2047257232342e-6,
            15.218519654,
            2070282898213e-6,
            15.218425,
            207320487285e-5,
            15.218515221,
            2080144500926e-6,
            15.218530782,
            2086703688963e-6,
            15.218523776,
            2110033182763e-6,
            15.218425,
            2111190300888e-6,
            15.218425,
            2113731271005e-6,
            15.218515671,
            2120670840263e-6,
            15.218425,
            2123973309063e-6,
            15.218425,
            2125068997336e-6,
            15.218477932,
            2136026312633e-6,
            15.218472436,
            2156099495538e-6,
            15.218425,
            2159021324663e-6,
            15.218425,
            2162308575254e-6,
            15.218461742,
            2178485706538e-6,
            15.218425,
            2178759662849e-6,
            15.218445786,
            21853340208e-4,
            15.218425,
            2187525481425e-6,
            15.218425,
            2188621191481e-6,
            15.218437494,
            232214776e-2
          ],
          QB: s("FrcFs22AFsckF2tsDtFqEtF1posFdFgiFseFtmelpsEfhkF2anmelpFlF1ikrotcnEqEq2FfqmcDsrFor22FgFrcgDscFs22FgEeFtE2sfFs22sCoEsaF2tsD1FpeE2eFsssEciFsFnmelpFcFhkF2tcnEqEpFgkrotcnEqrEtFermcDsrE222FgBmcmr22DaEfnaF222sD1FpeForeF2tssEfiFpEoeFssD1iFstEqFppDgFstcnEqEpFg11FscnEqrAoAF2ClAEsDmDtCtBaDlAFbAEpAAAAAD2FgBiBqoBbnBaBoAAAAAAAEgDqAdBqAFrBaBoACdAAf1AACgAAAeBbCamDgEifAE2AABa1C1BgFdiAAACoCeE1ADiEifDaAEqAAFe1AcFbcAAAAAF1iFaAAACpACmFmAAAAAAAACrDaAAADG0"),
          SHUO_KB: [1457698231017e-6, 29.53067166, 1546082512234e-6, 29.53085106, 16406407353e-4, 29.5306, 1642472151543e-6, 29.53085439, 16834305093e-4, 29.53086148, 1752148041079e-6, 29.53085097, 1807665420323e-6, 29.53059851, 18836181141e-4, 29.5306, 19073607047e-4, 29.5306, 19365962249e-4, 29.5306, 19391356753e-4, 29.5306, 1947168],
          SB: s("EqoFscDcrFpmEsF2DfFideFelFpFfFfFiaipqti1ksttikptikqckstekqttgkqttgkqteksttikptikq2fjstgjqttjkqttgkqtekstfkptikq2tijstgjiFkirFsAeACoFsiDaDiADc1AFbBfgdfikijFifegF1FhaikgFag1E2btaieeibggiffdeigFfqDfaiBkF1kEaikhkigeidhhdiegcFfakF1ggkidbiaedksaFffckekidhhdhdikcikiakicjF1deedFhFccgicdekgiFbiaikcfi1kbFibefgEgFdcFkFeFkdcfkF1kfkcickEiFkDacFiEfbiaejcFfffkhkdgkaiei1ehigikhdFikfckF1dhhdikcfgjikhfjicjicgiehdikcikggcifgiejF1jkieFhegikggcikFegiegkfjebhigikggcikdgkaFkijcfkcikfkcifikiggkaeeigefkcdfcfkhkdgkegieidhijcFfakhfgeidieidiegikhfkfckfcjbdehdikggikgkfkicjicjF1dbidikFiggcifgiejkiegkigcdiegfggcikdbgfgefjF1kfegikggcikdgFkeeijcfkcikfkekcikdgkabhkFikaffcfkhkdgkegbiaekfkiakicjhfgqdq2fkiakgkfkhfkfcjiekgFebicggbedF1jikejbbbiakgbgkacgiejkijjgigfiakggfggcibFifjefjF1kfekdgjcibFeFkijcfkfhkfkeaieigekgbhkfikidfcjeaibgekgdkiffiffkiakF1jhbakgdki1dj1ikfkicjicjieeFkgdkicggkighdF1jfgkgfgbdkicggfggkidFkiekgijkeigfiskiggfaidheigF1jekijcikickiggkidhhdbgcfkFikikhkigeidieFikggikhkffaffijhidhhakgdkhkijF1kiakF1kfheakgdkifiggkigicjiejkieedikgdfcggkigieeiejfgkgkigbgikicggkiaideeijkefjeijikhkiggkiaidheigcikaikffikijgkiahi1hhdikgjfifaakekighie1hiaikggikhkffakicjhiahaikggikhkijF1kfejfeFhidikggiffiggkigicjiekgieeigikggiffiggkidheigkgfjkeigiegikifiggkidhedeijcfkFikikhkiggkidhh1ehigcikaffkhkiggkidhh1hhigikekfiFkFikcidhh1hitcikggikhkfkicjicghiediaikggikhkijbjfejfeFhaikggifikiggkigiejkikgkgieeigikggiffiggkigieeigekijcijikggifikiggkideedeijkefkfckikhkiggkidhh1ehijcikaffkhkiggkidhh1hhigikhkikFikfckcidhh1hiaikgjikhfjicjicgiehdikcikggifikigiejfejkieFhegikggifikiggfghigkfjeijkhigikggifikiggkigieeijcijcikfksikifikiggkidehdeijcfdckikhkiggkhghh1ehijikifffffkhsFngErD1pAfBoDd1BlEtFqA2AqoEpDqElAEsEeB2BmADlDkqBtC1FnEpDqnEmFsFsAFnllBbFmDsDiCtDmAB2BmtCgpEplCpAEiBiEoFqFtEqsDcCnFtADnFlEgdkEgmEtEsCtDmADqFtAFrAtEcCqAE1BoFqC1F1DrFtBmFtAC2ACnFaoCgADcADcCcFfoFtDlAFgmFqBq2bpEoAEmkqnEeCtAE1bAEqgDfFfCrgEcBrACfAAABqAAB1AAClEnFeCtCgAADqDoBmtAAACbFiAAADsEtBqAB2FsDqpFqEmFsCeDtFlCeDtoEpClEqAAFrAFoCgFmFsFqEnAEcCqFeCtFtEnAEeFtAAEkFnErAABbFkADnAAeCtFeAfBoAEpFtAABtFqAApDcCGJ"),
          nutationLon2: function(n) {
            for (var t = -1.742 * n, i = n * n, u = 0, g = 0, d = this.NUT_B.length; g < d; g += 5)
              u += (this.NUT_B[g + 3] + t) * Math.sin(this.NUT_B[g] + this.NUT_B[g + 1] * n + this.NUT_B[g + 2] * i), t = 0;
            return u / 100 / this.SECOND_PER_RAD;
          },
          eLon: function(n, t) {
            n /= 10;
            for (var i = 0, u = 1, g, d, f, S, l = 1, E, D = this.XL0[l + 1] - this.XL0[l], A = 0; A < 6; A++, u *= n)
              if (g = Math.floor(this.XL0[l + A]), d = Math.floor(this.XL0[l + 1 + A]), E = d - g, E !== 0) {
                t < 0 ? f = d : (f = Math.floor(3 * t * E / D + 0.5 + g), A !== 0 && (f += 3), f > d && (f = d)), S = 0;
                for (var I = g; I < f; I += 3)
                  S += this.XL0[I] * Math.cos(this.XL0[I + 1] + n * this.XL0[I + 2]);
                i += S * u;
              }
            i /= this.XL0[0];
            var L = n * n;
            return i += (-0.0728 - 2.7702 * n - 1.1019 * L - 0.0996 * L * n) / this.SECOND_PER_RAD, i;
          },
          mLon: function(n, t) {
            var i = this.XL1, u = i[0].length, g = 1, d = 0, f, S, l = n * n, E = l * n, D = E * n, A = D * n, I = n - 10;
            d += (3.81034409 + 8399.684730072 * n - 3319e-8 * l + 311e-10 * E - 2033e-13 * D) * this.SECOND_PER_RAD, d += 5028.792262 * n + 1.1124406 * l + 7699e-8 * E - 23479e-9 * D - 178e-10 * A, I > 0 && (d += -0.866 + 1.43 * I + 0.054 * I * I), l /= 1e4, E /= 1e8, D /= 1e8, t *= 6, t < 0 && (t = u);
            for (var L = 0, w = i.length; L < w; L++, g *= n) {
              var y = i[L], h = y.length, x = Math.floor(t * h / u + 0.5);
              for (L > 0 && (x += 6), x >= h && (x = h), f = 0, S = 0; f < x; f += 6)
                S += y[f] * Math.cos(y[f + 1] + n * y[f + 2] + l * y[f + 3] + E * y[f + 4] + D * y[f + 5]);
              d += S * g;
            }
            return d /= this.SECOND_PER_RAD, d;
          },
          gxcSunLon: function(n) {
            var t = n * n, i = -0.043126 + 628.301955 * n - 2732e-9 * t, u = 0.016708634 - 42037e-9 * n - 1267e-10 * t;
            return -20.49552 * (1 + u * Math.cos(i)) / this.SECOND_PER_RAD;
          },
          ev: function(n) {
            var t = 628.307585 * n;
            return 628.332 + 21 * Math.sin(1.527 + t) + 0.44 * Math.sin(1.48 + t * 2) + 0.129 * Math.sin(5.82 + t) * n + 55e-5 * Math.sin(4.21 + t) * n * n;
          },
          saLon: function(n, t) {
            return this.eLon(n, t) + this.nutationLon2(n) + this.gxcSunLon(n) + Math.PI;
          },
          dtExt: function(n, t) {
            var i = (n - 1820) / 100;
            return -20 + t * i * i;
          },
          dtCalc: function(n) {
            var t = this.DT_AT.length, i = this.DT_AT[t - 2], u = this.DT_AT[t - 1];
            if (n >= i) {
              var g = 31;
              return n > i + 100 ? this.dtExt(n, g) : this.dtExt(n, g) - (this.dtExt(i, g) - u) * (i + 100 - n) / 100;
            }
            var d;
            for (d = 0; d < t && !(n < this.DT_AT[d + 5]); d += 5)
              ;
            var f = (n - this.DT_AT[d]) / (this.DT_AT[d + 5] - this.DT_AT[d]) * 10, S = f * f, l = S * f;
            return this.DT_AT[d + 1] + this.DT_AT[d + 2] * f + this.DT_AT[d + 3] * S + this.DT_AT[d + 4] * l;
          },
          dtT: function(n) {
            return this.dtCalc(n / 365.2425 + 2e3) / this.SECOND_PER_DAY;
          },
          mv: function(n) {
            var t = 8399.71 - 914 * Math.sin(0.7848 + 8328.691425 * n + 1523e-7 * n * n);
            return t -= 179 * Math.sin(2.543 + 15542.7543 * n) + 160 * Math.sin(0.1874 + 7214.0629 * n) + 62 * Math.sin(3.14 + 16657.3828 * n) + 34 * Math.sin(4.827 + 16866.9323 * n) + 22 * Math.sin(4.9 + 23871.4457 * n) + 12 * Math.sin(2.59 + 14914.4523 * n) + 7 * Math.sin(0.23 + 6585.7609 * n) + 5 * Math.sin(0.9 + 25195.624 * n) + 5 * Math.sin(2.32 - 7700.3895 * n) + 5 * Math.sin(3.88 + 8956.9934 * n) + 5 * Math.sin(0.49 + 7771.3771 * n), t;
          },
          saLonT: function(n) {
            var t, i = 628.3319653318;
            return t = (n - 1.75347 - Math.PI) / i, i = this.ev(t), t += (n - this.saLon(t, 10)) / i, i = this.ev(t), t += (n - this.saLon(t, -1)) / i, t;
          },
          msaLon: function(n, t, i) {
            return this.mLon(n, t) + -34e-7 - (this.eLon(n, i) + this.gxcSunLon(n) + Math.PI);
          },
          msaLonT: function(n) {
            var t, i = 7771.37714500204;
            return t = (n + 1.08472) / i, t += (n - this.msaLon(t, 3, 3)) / i, i = this.mv(t) - this.ev(t), t += (n - this.msaLon(t, 20, 10)) / i, t += (n - this.msaLon(t, -1, 60)) / i, t;
          },
          saLonT2: function(n) {
            var t = 628.3319653318, i = (n - 1.75347 - Math.PI) / t;
            return i -= (5297e-9 * i * i + 0.0334166 * Math.cos(4.669257 + 628.307585 * i) + 2061e-7 * Math.cos(2.67823 + 628.307585 * i) * i) / t, i += (n - a0.eLon(i, 8) - Math.PI + (20.5 + 17.2 * Math.sin(2.1824 - 33.75705 * i)) / this.SECOND_PER_RAD) / t, i;
          },
          msaLonT2: function(n) {
            var t, i, u = 7771.37714500204;
            t = (n + 1.08472) / u;
            var g = t * t;
            return t -= (-3309e-8 * g + 0.10976 * Math.cos(0.784758 + 8328.6914246 * t + 152292e-9 * g) + 0.02224 * Math.cos(0.1874 + 7214.0628654 * t - 21848e-8 * g) - 0.03342 * Math.cos(4.669257 + 628.307585 * t)) / u, g = t * t, i = this.mLon(t, 20) - (4.8950632 + 628.3319653318 * t + 5297e-9 * g + 0.0334166 * Math.cos(4.669257 + 628.307585 * t) + 2061e-7 * Math.cos(2.67823 + 628.307585 * t) * t + 349e-6 * Math.cos(4.6261 + 1256.61517 * t) - 20.5 / this.SECOND_PER_RAD), u = 7771.38 - 914 * Math.sin(0.7848 + 8328.691425 * t + 1523e-7 * g) - 179 * Math.sin(2.543 + 15542.7543 * t) - 160 * Math.sin(0.1874 + 7214.0629 * t), t += (n - i) / u, t;
          },
          qiHigh: function(n) {
            var t = this.saLonT2(n) * 36525;
            t = t - this.dtT(t) + this.ONE_THIRD;
            var i = (t + 0.5) % 1 * this.SECOND_PER_DAY;
            return (i < 1200 || i > this.SECOND_PER_DAY - 1200) && (t = this.saLonT(n) * 36525 - this.dtT(t) + this.ONE_THIRD), t;
          },
          shuoHigh: function(n) {
            var t = this.msaLonT2(n) * 36525;
            t = t - this.dtT(t) + this.ONE_THIRD;
            var i = (t + 0.5) % 1 * this.SECOND_PER_DAY;
            return (i < 1800 || i > this.SECOND_PER_DAY - 1800) && (t = this.msaLonT(n) * 36525 - this.dtT(t) + this.ONE_THIRD), t;
          },
          qiLow: function(n) {
            var t = 628.3319653318, i = (n - 4.895062166) / t;
            i -= (53 * i * i + 334116 * Math.cos(4.67 + 628.307585 * i) + 2061 * Math.cos(2.678 + 628.3076 * i) * i) / t / 1e7;
            var u = 4895062166e-2 + 6283319653318e-3 * i + 53 * i * i + 334166 * Math.cos(4.669257 + 628.307585 * i) + 3489 * Math.cos(4.6261 + 1256.61517 * i) + 2060.6 * Math.cos(2.67823 + 628.307585 * i) * i - 994 - 834 * Math.sin(2.1824 - 33.75705 * i);
            return i -= (u / 1e7 - n) / 628.332 + (32 * (i + 1.8) * (i + 1.8) - 20) / this.SECOND_PER_DAY / 36525, i * 36525 + this.ONE_THIRD;
          },
          shuoLow: function(n) {
            var t = 7771.37714500204, i = (n + 1.08472) / t;
            return i -= (-331e-7 * i * i + 0.10976 * Math.cos(0.785 + 8328.6914 * i) + 0.02224 * Math.cos(0.187 + 7214.0629 * i) - 0.03342 * Math.cos(4.669 + 628.3076 * i)) / t + (32 * (i + 1.8) * (i + 1.8) - 20) / this.SECOND_PER_DAY / 36525, i * 36525 + this.ONE_THIRD;
          },
          calcShuo: function(n) {
            var t = this.SHUO_KB.length, i = 0, u = 14, g;
            n += p.J2000;
            var d = this.SHUO_KB[0] - u, f = this.SHUO_KB[t - 1] - u, S = 2436935;
            if (n < d || n >= S)
              i = Math.floor(this.shuoHigh(Math.floor((n + u - 2451551) / 29.5306) * Math.PI * 2) + 0.5);
            else if (n >= d && n < f) {
              for (g = 0; g < t && !(n + u < this.SHUO_KB[g + 2]); g += 2)
                ;
              i = this.SHUO_KB[g] + this.SHUO_KB[g + 1] * Math.floor((n + u - this.SHUO_KB[g]) / this.SHUO_KB[g + 1]), i = Math.floor(i + 0.5), i === 1683460 && i++, i -= p.J2000;
            } else if (n >= f && n < S) {
              i = Math.floor(this.shuoLow(Math.floor((n + u - 2451551) / 29.5306) * Math.PI * 2) + 0.5);
              var l = Math.floor((n - f) / 29.5306), E = this.SB.substring(l, l + 1);
              E === "1" ? i += 1 : E === "2" && (i -= 1);
            }
            return i;
          },
          calcQi: function(n) {
            var t = this.QI_KB.length, i = 0, u = 7, g;
            n += p.J2000;
            var d = this.QI_KB[0] - u, f = this.QI_KB[t - 1] - u, S = 2436935;
            if (n < d || n >= S)
              i = Math.floor(this.qiHigh(Math.floor((n + u - 2451259) / 365.2422 * 24) * Math.PI / 12) + 0.5);
            else if (n >= d && n < f) {
              for (g = 0; g < t && !(n + u < this.QI_KB[g + 2]); g += 2)
                ;
              i = this.QI_KB[g] + this.QI_KB[g + 1] * Math.floor((n + u - this.QI_KB[g]) / this.QI_KB[g + 1]), i = Math.floor(i + 0.5), i === 1683460 && i++, i -= p.J2000;
            } else if (n >= f && n < S) {
              i = Math.floor(this.qiLow(Math.floor((n + u - 2451259) / 365.2422 * 24) * Math.PI / 12) + 0.5);
              var l = Math.floor((n - f) / 365.2422 * 24), E = this.QB.substring(l, l + 1);
              E === "1" ? i += 1 : E === "2" && (i -= 1);
            }
            return i;
          },
          qiAccurate: function(n) {
            var t = this.saLonT(n) * 36525;
            return t - this.dtT(t) + this.ONE_THIRD;
          },
          qiAccurate2: function(n) {
            var t = Math.PI / 12, i = Math.floor((n + 293) / 365.2422 * 24) * t, u = this.qiAccurate(i);
            return u - n > 5 ? this.qiAccurate(i - t) : u - n < -5 ? this.qiAccurate(i + t) : u;
          }
        };
      })(), G = /* @__PURE__ */ (function() {
        return {
          WEEK: ["{w.sun}", "{w.mon}", "{w.tues}", "{w.wed}", "{w.thur}", "{w.fri}", "{w.sat}"],
          DAYS_OF_MONTH: [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31],
          XINGZUO: ["{xz.aries}", "{xz.taurus}", "{xz.gemini}", "{xz.cancer}", "{xz.leo}", "{xz.virgo}", "{xz.libra}", "{xz.scorpio}", "{xz.sagittarius}", "{xz.capricornus}", "{xz.aquarius}", "{xz.pisces}"],
          FESTIVAL: {
            "1-1": "{jr.yuanDan}",
            "2-14": "{jr.qingRen}",
            "3-8": "{jr.fuNv}",
            "3-12": "{jr.zhiShu}",
            "3-15": "{jr.xiaoFei}",
            "4-1": "{jr.yuRen}",
            "5-1": "{jr.wuYi}",
            "5-4": "{jr.qingNian}",
            "6-1": "{jr.erTong}",
            "7-1": "{jr.jianDang}",
            "8-1": "{jr.jianJun}",
            "9-10": "{jr.jiaoShi}",
            "10-1": "{jr.guoQing}",
            "10-31": "{jr.wanShengYe}",
            "11-1": "{jr.wanSheng}",
            "12-24": "{jr.pingAn}",
            "12-25": "{jr.shengDan}"
          },
          OTHER_FESTIVAL: {
            "1-8": ["周恩来逝世纪念日"],
            "1-10": ["中国人民警察节"],
            "1-14": ["日记情人节"],
            "1-21": ["列宁逝世纪念日"],
            "1-26": ["国际海关日"],
            "1-27": ["国际大屠杀纪念日"],
            "2-2": ["世界湿地日"],
            "2-4": ["世界抗癌日"],
            "2-7": ["京汉铁路罢工纪念日"],
            "2-10": ["国际气象节"],
            "2-19": ["邓小平逝世纪念日"],
            "2-20": ["世界社会公正日"],
            "2-21": ["国际母语日"],
            "2-24": ["第三世界青年日"],
            "3-1": ["国际海豹日"],
            "3-3": ["世界野生动植物日", "全国爱耳日"],
            "3-5": ["周恩来诞辰纪念日", "中国青年志愿者服务日"],
            "3-6": ["世界青光眼日"],
            "3-7": ["女生节"],
            "3-12": ["孙中山逝世纪念日"],
            "3-14": ["马克思逝世纪念日", "白色情人节"],
            "3-17": ["国际航海日"],
            "3-18": ["全国科技人才活动日", "全国爱肝日"],
            "3-20": ["国际幸福日"],
            "3-21": ["世界森林日", "世界睡眠日", "国际消除种族歧视日"],
            "3-22": ["世界水日"],
            "3-23": ["世界气象日"],
            "3-24": ["世界防治结核病日"],
            "3-29": ["中国黄花岗七十二烈士殉难纪念日"],
            "4-2": ["国际儿童图书日", "世界自闭症日"],
            "4-4": ["国际地雷行动日"],
            "4-7": ["世界卫生日"],
            "4-8": ["国际珍稀动物保护日"],
            "4-12": ["世界航天日"],
            "4-14": ["黑色情人节"],
            "4-15": ["全民国家安全教育日"],
            "4-22": ["世界地球日", "列宁诞辰纪念日"],
            "4-23": ["世界读书日"],
            "4-24": ["中国航天日"],
            "4-25": ["儿童预防接种宣传日"],
            "4-26": ["世界知识产权日", "全国疟疾日"],
            "4-28": ["世界安全生产与健康日"],
            "4-30": ["全国交通安全反思日"],
            "5-2": ["世界金枪鱼日"],
            "5-3": ["世界新闻自由日"],
            "5-5": ["马克思诞辰纪念日"],
            "5-8": ["世界红十字日"],
            "5-11": ["世界肥胖日"],
            "5-12": ["全国防灾减灾日", "护士节"],
            "5-14": ["玫瑰情人节"],
            "5-15": ["国际家庭日"],
            "5-19": ["中国旅游日"],
            "5-20": ["网络情人节"],
            "5-22": ["国际生物多样性日"],
            "5-25": ["525心理健康节"],
            "5-27": ["上海解放日"],
            "5-29": ["国际维和人员日"],
            "5-30": ["中国五卅运动纪念日"],
            "5-31": ["世界无烟日"],
            "6-3": ["世界自行车日"],
            "6-5": ["世界环境日"],
            "6-6": ["全国爱眼日"],
            "6-8": ["世界海洋日"],
            "6-11": ["中国人口日"],
            "6-14": ["世界献血日", "亲亲情人节"],
            "6-17": ["世界防治荒漠化与干旱日"],
            "6-20": ["世界难民日"],
            "6-21": ["国际瑜伽日"],
            "6-25": ["全国土地日"],
            "6-26": ["国际禁毒日", "联合国宪章日"],
            "7-1": ["香港回归纪念日"],
            "7-6": ["国际接吻日", "朱德逝世纪念日"],
            "7-7": ["七七事变纪念日"],
            "7-11": ["世界人口日", "中国航海日"],
            "7-14": ["银色情人节"],
            "7-18": ["曼德拉国际日"],
            "7-30": ["国际友谊日"],
            "8-3": ["男人节"],
            "8-5": ["恩格斯逝世纪念日"],
            "8-6": ["国际电影节"],
            "8-8": ["全民健身日"],
            "8-9": ["国际土著人日"],
            "8-12": ["国际青年节"],
            "8-14": ["绿色情人节"],
            "8-19": ["世界人道主义日", "中国医师节"],
            "8-22": ["邓小平诞辰纪念日"],
            "8-29": ["全国测绘法宣传日"],
            "9-3": ["中国抗日战争胜利纪念日"],
            "9-5": ["中华慈善日"],
            "9-8": ["世界扫盲日"],
            "9-9": ["毛泽东逝世纪念日", "全国拒绝酒驾日"],
            "9-14": ["世界清洁地球日", "相片情人节"],
            "9-15": ["国际民主日"],
            "9-16": ["国际臭氧层保护日"],
            "9-17": ["世界骑行日"],
            "9-18": ["九一八事变纪念日"],
            "9-20": ["全国爱牙日"],
            "9-21": ["国际和平日"],
            "9-27": ["世界旅游日"],
            "9-30": ["中国烈士纪念日"],
            "10-1": ["国际老年人日"],
            "10-2": ["国际非暴力日"],
            "10-4": ["世界动物日"],
            "10-11": ["国际女童日"],
            "10-10": ["辛亥革命纪念日"],
            "10-13": ["国际减轻自然灾害日", "中国少年先锋队诞辰日"],
            "10-14": ["葡萄酒情人节"],
            "10-16": ["世界粮食日"],
            "10-17": ["全国扶贫日"],
            "10-20": ["世界统计日"],
            "10-24": ["世界发展信息日", "程序员节"],
            "10-25": ["抗美援朝纪念日"],
            "11-5": ["世界海啸日"],
            "11-8": ["记者节"],
            "11-9": ["全国消防日"],
            "11-11": ["光棍节"],
            "11-12": ["孙中山诞辰纪念日"],
            "11-14": ["电影情人节"],
            "11-16": ["国际宽容日"],
            "11-17": ["国际大学生节"],
            "11-19": ["世界厕所日"],
            "11-28": ["恩格斯诞辰纪念日"],
            "11-29": ["国际声援巴勒斯坦人民日"],
            "12-1": ["世界艾滋病日"],
            "12-2": ["全国交通安全日"],
            "12-3": ["世界残疾人日"],
            "12-4": ["全国法制宣传日"],
            "12-5": ["世界弱能人士日", "国际志愿人员日"],
            "12-7": ["国际民航日"],
            "12-9": ["世界足球日", "国际反腐败日"],
            "12-10": ["世界人权日"],
            "12-11": ["国际山岳日"],
            "12-12": ["西安事变纪念日"],
            "12-13": ["国家公祭日"],
            "12-14": ["拥抱情人节"],
            "12-18": ["国际移徙者日"],
            "12-26": ["毛泽东诞辰纪念日"]
          },
          WEEK_FESTIVAL: { "3-0-1": "全国中小学生安全教育日", "5-2-0": "母亲节", "5-3-0": "全国助残日", "6-3-0": "父亲节", "9-3-6": "全民国防教育日", "10-1-1": "世界住房日", "11-4-4": "感恩节" },
          isLeapYear: function(s) {
            return s < 1600 ? s % 4 === 0 : s % 4 === 0 && s % 100 !== 0 || s % 400 === 0;
          },
          getDaysOfMonth: function(s, n) {
            var t = s, i = n;
            if (s *= 1, isNaN(s))
              throw new Error("wrong solar year " + t);
            if (n *= 1, isNaN(n))
              throw new Error("wrong solar month " + i);
            if (s === 1582 && n === 10)
              return 21;
            var u = n - 1, g = this.DAYS_OF_MONTH[u];
            return u === 1 && this.isLeapYear(s) && g++, g;
          },
          getDaysOfYear: function(s) {
            var n = s;
            if (s *= 1, isNaN(s))
              throw new Error("wrong solar year " + n);
            return s === 1582 ? 355 : this.isLeapYear(s) ? 366 : 365;
          },
          getDaysInYear: function(s, n, t) {
            var i = s, u = n, g = t;
            if (s *= 1, isNaN(s))
              throw new Error("wrong solar year " + i);
            if (n *= 1, isNaN(n))
              throw new Error("wrong solar month " + u);
            if (t *= 1, isNaN(t))
              throw new Error("wrong solar day " + g);
            for (var d = 0, f = 1; f < n; f++)
              d += this.getDaysOfMonth(s, f);
            var S = t;
            if (s === 1582 && n === 10) {
              if (t >= 15)
                S -= 10;
              else if (t > 4)
                throw new Error("wrong solar year " + s + " month " + n + " day " + t);
            }
            return d += S, d;
          },
          getDaysBetween: function(s, n, t, i, u, g) {
            var d = s, f = n, S = t, l = i, E = u, D = g;
            if (s *= 1, isNaN(s))
              throw new Error("wrong solar year " + d);
            if (n *= 1, isNaN(n))
              throw new Error("wrong solar month " + f);
            if (t *= 1, isNaN(t))
              throw new Error("wrong solar day " + S);
            if (i *= 1, isNaN(i))
              throw new Error("wrong solar year " + l);
            if (u *= 1, isNaN(u))
              throw new Error("wrong solar month " + E);
            if (g *= 1, isNaN(g))
              throw new Error("wrong solar day " + D);
            var A, I, L;
            if (s === i)
              A = this.getDaysInYear(i, u, g) - this.getDaysInYear(s, n, t);
            else if (s > i) {
              for (I = this.getDaysOfYear(i) - this.getDaysInYear(i, u, g), L = i + 1; L < s; L++)
                I += this.getDaysOfYear(L);
              I += this.getDaysInYear(s, n, t), A = -I;
            } else {
              for (I = this.getDaysOfYear(s) - this.getDaysInYear(s, n, t), L = s + 1; L < i; L++)
                I += this.getDaysOfYear(L);
              I += this.getDaysInYear(i, u, g), A = I;
            }
            return A;
          },
          getWeeksOfMonth: function(s, n, t) {
            var i = p.fromYmd(s, n, 1).getWeek() - t;
            return i < 0 && (i += 7), Math.ceil((this.getDaysOfMonth(s, n) + i) / 7);
          }
        };
      })(), a = /* @__PURE__ */ (function() {
        return {
          BASE_MONTH_ZHI_INDEX: 2,
          JIE_QI: ["{jq.dongZhi}", "{jq.xiaoHan}", "{jq.daHan}", "{jq.liChun}", "{jq.yuShui}", "{jq.jingZhe}", "{jq.chunFen}", "{jq.qingMing}", "{jq.guYu}", "{jq.liXia}", "{jq.xiaoMan}", "{jq.mangZhong}", "{jq.xiaZhi}", "{jq.xiaoShu}", "{jq.daShu}", "{jq.liQiu}", "{jq.chuShu}", "{jq.baiLu}", "{jq.qiuFen}", "{jq.hanLu}", "{jq.shuangJiang}", "{jq.liDong}", "{jq.xiaoXue}", "{jq.daXue}"],
          JIE_QI_IN_USE: ["DA_XUE", "{jq.dongZhi}", "{jq.xiaoHan}", "{jq.daHan}", "{jq.liChun}", "{jq.yuShui}", "{jq.jingZhe}", "{jq.chunFen}", "{jq.qingMing}", "{jq.guYu}", "{jq.liXia}", "{jq.xiaoMan}", "{jq.mangZhong}", "{jq.xiaZhi}", "{jq.xiaoShu}", "{jq.daShu}", "{jq.liQiu}", "{jq.chuShu}", "{jq.baiLu}", "{jq.qiuFen}", "{jq.hanLu}", "{jq.shuangJiang}", "{jq.liDong}", "{jq.xiaoXue}", "{jq.daXue}", "DONG_ZHI", "XIAO_HAN", "DA_HAN", "LI_CHUN", "YU_SHUI", "JING_ZHE"],
          CHANG_SHENG_OFFSET: {
            "{tg.jia}": 1,
            "{tg.bing}": 10,
            "{tg.wu}": 10,
            "{tg.geng}": 7,
            "{tg.ren}": 4,
            "{tg.yi}": 6,
            "{tg.ding}": 9,
            "{tg.ji}": 9,
            "{tg.xin}": 0,
            "{tg.gui}": 3
          },
          MONTH_ZHI: ["", "{dz.yin}", "{dz.mao}", "{dz.chen}", "{dz.si}", "{dz.wu}", "{dz.wei}", "{dz.shen}", "{dz.you}", "{dz.xu}", "{dz.hai}", "{dz.zi}", "{dz.chou}"],
          CHANG_SHENG: ["{ds.changSheng}", "{ds.muYu}", "{ds.guanDai}", "{ds.linGuan}", "{ds.diWang}", "{ds.shuai}", "{ds.bing}", "{ds.si}", "{ds.mu}", "{ds.jue}", "{ds.tai}", "{ds.yang}"],
          XUN: [
            "{jz.jiaZi}",
            "{jz.jiaXu}",
            "{jz.jiaShen}",
            "{jz.jiaWu}",
            "{jz.jiaChen}",
            "{jz.jiaYin}"
          ],
          XUN_KONG: [
            "{dz.xu}{dz.hai}",
            "{dz.shen}{dz.you}",
            "{dz.wu}{dz.wei}",
            "{dz.chen}{dz.si}",
            "{dz.yin}{dz.mao}",
            "{dz.zi}{dz.chou}"
          ],
          LIU_YAO: [
            "{ly.xianSheng}",
            "{ly.youYin}",
            "{ly.xianFu}",
            "{ly.foMie}",
            "{ly.daAn}",
            "{ly.chiKou}"
          ],
          HOU: ["{h.first}", "{h.second}", "{h.third}"],
          WU_HOU: [
            "{h.qiuYinJie}",
            "{h.miJiao}",
            "{h.shuiQuan}",
            "{h.yanBei}",
            "{h.queShi}",
            "{h.zhiShi}",
            "{h.jiShi}",
            "{h.zhengNiao}",
            "{h.shuiZe}",
            "{h.dongFeng}",
            "{h.zheChongShiZhen}",
            "{h.yuZhi}",
            "{h.taJi}",
            "{h.houYan}",
            "{h.caoMuMengDong}",
            "{h.taoShi}",
            "{h.cangGeng}",
            "{h.yingHua}",
            "{h.xuanNiaoZhi}",
            "{h.leiNai}",
            "{h.shiDian}",
            "{h.tongShi}",
            "{h.tianShu}",
            "{h.hongShi}",
            "{h.pingShi}",
            "{h.mingJiu}",
            "{h.daiSheng}",
            "{h.louGuo}",
            "{h.qiuYinChu}",
            "{h.wangGua}",
            "{h.kuCai}",
            "{h.miCao}",
            "{h.maiQiu}",
            "{h.tangLang}",
            "{h.juShi}",
            "{h.fanShe}",
            "{h.luJia}",
            "{h.tiaoShi}",
            "{h.banXia}",
            "{h.wenFeng}",
            "{h.xiShuai}",
            "{h.yingShi}",
            "{h.fuCao}",
            "{h.tuRun}",
            "{h.daYu}",
            "{h.liangFeng}",
            "{h.baiLu}",
            "{h.hanChan}",
            "{h.yingNai}",
            "{h.tianDi}",
            "{h.heNai}",
            "{h.hongYanLai}",
            "{h.xuanNiaoGui}",
            "{h.qunNiao}",
            "{h.leiShi}",
            "{h.zheChongPiHu}",
            "{h.shuiShiHe}",
            "{h.hongYanLaiBin}",
            "{h.queRu}",
            "{h.juYou}",
            "{h.caiNai}",
            "{h.caoMuHuangLuo}",
            "{h.zheChongXianFu}",
            "{h.shuiShiBing}",
            "{h.diShi}",
            "{h.zhiRu}",
            "{h.hongCang}",
            "{h.tianQi}",
            "{h.biSe}",
            "{h.heDan}",
            "{h.huShi}",
            "{h.liTing}"
          ],
          GAN: ["", "{tg.jia}", "{tg.yi}", "{tg.bing}", "{tg.ding}", "{tg.wu}", "{tg.ji}", "{tg.geng}", "{tg.xin}", "{tg.ren}", "{tg.gui}"],
          POSITION_XI: ["", "{bg.gen}", "{bg.qian}", "{bg.kun}", "{bg.li}", "{bg.xun}", "{bg.gen}", "{bg.qian}", "{bg.kun}", "{bg.li}", "{bg.xun}"],
          POSITION_YANG_GUI: ["", "{bg.kun}", "{bg.kun}", "{bg.dui}", "{bg.qian}", "{bg.gen}", "{bg.kan}", "{bg.li}", "{bg.gen}", "{bg.zhen}", "{bg.xun}"],
          POSITION_YIN_GUI: ["", "{bg.gen}", "{bg.kan}", "{bg.qian}", "{bg.dui}", "{bg.kun}", "{bg.kun}", "{bg.gen}", "{bg.li}", "{bg.xun}", "{bg.zhen}"],
          POSITION_FU: ["", "{bg.xun}", "{bg.xun}", "{bg.zhen}", "{bg.zhen}", "{bg.kan}", "{bg.li}", "{bg.kun}", "{bg.kun}", "{bg.qian}", "{bg.dui}"],
          POSITION_FU_2: ["", "{bg.kan}", "{bg.kun}", "{bg.qian}", "{bg.xun}", "{bg.gen}", "{bg.kan}", "{bg.kun}", "{bg.qian}", "{bg.xun}", "{bg.gen}"],
          POSITION_CAI: ["", "{bg.gen}", "{bg.gen}", "{bg.kun}", "{bg.kun}", "{bg.kan}", "{bg.kan}", "{bg.zhen}", "{bg.zhen}", "{bg.li}", "{bg.li}"],
          POSITION_TAI_SUI_YEAR: ["{bg.kan}", "{bg.gen}", "{bg.gen}", "{bg.zhen}", "{bg.xun}", "{bg.xun}", "{bg.li}", "{bg.kun}", "{bg.kun}", "{bg.dui}", "{bg.kan}", "{bg.kan}"],
          POSITION_GAN: ["{bg.zhen}", "{bg.zhen}", "{bg.li}", "{bg.li}", "{ps.center}", "{ps.center}", "{bg.dui}", "{bg.dui}", "{bg.kan}", "{bg.kan}"],
          POSITION_ZHI: ["{bg.kan}", "{ps.center}", "{bg.zhen}", "{bg.zhen}", "{ps.center}", "{bg.li}", "{bg.li}", "{ps.center}", "{bg.dui}", "{bg.dui}", "{ps.center}", "{bg.kan}"],
          POSITION_TAI_DAY: [
            "{ts.zhan}{ts.men}{ts.dui} {ps.wai}{ps.dongNan}",
            "{ts.dui}{ts.mo}{ts.ce} {ps.wai}{ps.dongNan}",
            "{ts.chu}{ts.zao}{ts.lu} {ps.wai}{ps.zhengNan}",
            "{ts.cangKu}{ts.men} {ps.wai}{ps.zhengNan}",
            "{ts.fang}{ts.chuang}{ts.xi} {ps.wai}{ps.zhengNan}",
            "{ts.zhan}{ts.men}{ts.chuang} {ps.wai}{ps.zhengNan}",
            "{ts.zhan}{ts.dui}{ts.mo} {ps.wai}{ps.zhengNan}",
            "{ts.chu}{ts.zao}{ts.ce} {ps.wai}{ps.xiNan}",
            "{ts.cangKu}{ts.lu} {ps.wai}{ps.xiNan}",
            "{ts.fang}{ts.chuang}{ts.men} {ps.wai}{ps.xiNan}",
            "{ts.zhan}{ts.men}{ts.xi} {ps.wai}{ps.xiNan}",
            "{ts.dui}{ts.mo}{ts.chuang} {ps.wai}{ps.xiNan}",
            "{ts.chu}{ts.zao}{ts.dui} {ps.wai}{ps.xiNan}",
            "{ts.cangKu}{ts.ce} {ps.wai}{ps.zhengXi}",
            "{ts.fang}{ts.chuang}{ts.lu} {ps.wai}{ps.zhengXi}",
            "{ts.zhan}{ts.daMen} {ps.wai}{ps.zhengXi}",
            "{ts.dui}{ts.mo}{ts.xi} {ps.wai}{ps.zhengXi}",
            "{ts.chu}{ts.zao}{ts.chuang} {ps.wai}{ps.zhengXi}",
            "{ts.cangKu}{ts.dui} {ps.wai}{ps.xiBei}",
            "{ts.fang}{ts.chuang}{ts.ce} {ps.wai}{ps.xiBei}",
            "{ts.zhan}{ts.men}{ts.lu} {ps.wai}{ps.xiBei}",
            "{ts.dui}{ts.mo}{ts.men} {ps.wai}{ps.xiBei}",
            "{ts.chu}{ts.zao}{ts.xi} {ps.wai}{ps.xiBei}",
            "{ts.cangKu}{ts.chuang} {ps.wai}{ps.xiBei}",
            "{ts.fang}{ts.chuang}{ts.dui} {ps.wai}{ps.zhengBei}",
            "{ts.zhan}{ts.men}{ts.ce} {ps.wai}{ps.zhengBei}",
            "{ts.dui}{ts.mo}{ts.lu} {ps.wai}{ps.zhengBei}",
            "{ts.chu}{ts.zao}{ts.men} {ps.wai}{ps.zhengBei}",
            "{ts.cangKu}{ts.xi} {ps.wai}{ps.zhengBei}",
            "{ts.zhan}{ts.fang}{ts.chuang} {ps.fangNei}{ps.bei}",
            "{ts.zhan}{ts.men}{ts.dui} {ps.fangNei}{ps.bei}",
            "{ts.dui}{ts.mo}{ts.ce} {ps.fangNei}{ps.bei}",
            "{ts.chu}{ts.zao}{ts.lu} {ps.fangNei}{ps.bei}",
            "{ts.cangKu}{ts.men} {ps.fangNei}{ps.bei}",
            "{ts.fang}{ts.chuang}{ts.xi} {ps.fangNei}{ps.center}",
            "{ts.zhan}{ts.men}{ts.chuang} {ps.fangNei}{ps.center}",
            "{ts.zhan}{ts.dui}{ts.mo} {ps.fangNei}{ps.nan}",
            "{ts.chu}{ts.zao}{ts.ce} {ps.fangNei}{ps.nan}",
            "{ts.cangKu}{ts.lu} {ps.fangNei}{ps.nan}",
            "{ts.fang}{ts.chuang}{ts.men} {ps.fangNei}{ps.xi}",
            "{ts.zhan}{ts.men}{ts.xi} {ps.fangNei}{ps.dong}",
            "{ts.dui}{ts.mo}{ts.chuang} {ps.fangNei}{ps.dong}",
            "{ts.chu}{ts.zao}{ts.dui} {ps.fangNei}{ps.dong}",
            "{ts.cangKu}{ts.ce} {ps.fangNei}{ps.dong}",
            "{ts.fang}{ts.chuang}{ts.lu} {ps.fangNei}{ps.center}",
            "{ts.zhan}{ts.daMen} {ps.wai}{ps.dongBei}",
            "{ts.dui}{ts.mo}{ts.xi} {ps.wai}{ps.dongBei}",
            "{ts.chu}{ts.zao}{ts.chuang} {ps.wai}{ps.dongBei}",
            "{ts.cangKu}{ts.dui} {ps.wai}{ps.dongBei}",
            "{ts.fang}{ts.chuang}{ts.ce} {ps.wai}{ps.dongBei}",
            "{ts.zhan}{ts.men}{ts.lu} {ps.wai}{ps.dongBei}",
            "{ts.dui}{ts.mo}{ts.men} {ps.wai}{ps.zhengDong}",
            "{ts.chu}{ts.zao}{ts.xi} {ps.wai}{ps.zhengDong}",
            "{ts.cangKu}{ts.chuang} {ps.wai}{ps.zhengDong}",
            "{ts.fang}{ts.chuang}{ts.dui} {ps.wai}{ps.zhengDong}",
            "{ts.zhan}{ts.men}{ts.ce} {ps.wai}{ps.zhengDong}",
            "{ts.dui}{ts.mo}{ts.lu} {ps.wai}{ps.dongNan}",
            "{ts.chu}{ts.zao}{ts.men} {ps.wai}{ps.dongNan}",
            "{ts.cangKu}{ts.xi} {ps.wai}{ps.dongNan}",
            "{ts.zhan}{ts.fang}{ts.chuang} {ps.wai}{ps.dongNan}"
          ],
          POSITION_TAI_MONTH: [
            "{ts.zhan}{ts.fang}{ts.chuang}",
            "{ts.zhan}{ts.hu}{ts.win}",
            "{ts.zhan}{ts.men}{ts.tang}",
            "{ts.zhan}{ts.chu}{ts.zao}",
            "{ts.zhan}{ts.fang}{ts.chuang}",
            "{ts.zhan}{ts.chuang}{ts.cang}",
            "{ts.zhan}{ts.dui}{ts.mo}",
            "{ts.zhan}{ts.ce}{ts.hu}",
            "{ts.zhan}{ts.men}{ts.fang}",
            "{ts.zhan}{ts.fang}{ts.chuang}",
            "{ts.zhan}{ts.zao}{ts.lu}",
            "{ts.zhan}{ts.fang}{ts.chuang}"
          ],
          ZHI: ["", "{dz.zi}", "{dz.chou}", "{dz.yin}", "{dz.mao}", "{dz.chen}", "{dz.si}", "{dz.wu}", "{dz.wei}", "{dz.shen}", "{dz.you}", "{dz.xu}", "{dz.hai}"],
          ZHI_XING: [
            "",
            "{zx.jian}",
            "{zx.chu}",
            "{zx.man}",
            "{zx.ping}",
            "{zx.ding}",
            "{zx.zhi}",
            "{zx.po}",
            "{zx.wei}",
            "{zx.cheng}",
            "{zx.shou}",
            "{zx.kai}",
            "{zx.bi}"
          ],
          JIA_ZI: [
            "{jz.jiaZi}",
            "{jz.yiChou}",
            "{jz.bingYin}",
            "{jz.dingMao}",
            "{jz.wuChen}",
            "{jz.jiSi}",
            "{jz.gengWu}",
            "{jz.xinWei}",
            "{jz.renShen}",
            "{jz.guiYou}",
            "{jz.jiaXu}",
            "{jz.yiHai}",
            "{jz.bingZi}",
            "{jz.dingChou}",
            "{jz.wuYin}",
            "{jz.jiMao}",
            "{jz.gengChen}",
            "{jz.xinSi}",
            "{jz.renWu}",
            "{jz.guiWei}",
            "{jz.jiaShen}",
            "{jz.yiYou}",
            "{jz.bingXu}",
            "{jz.dingHai}",
            "{jz.wuZi}",
            "{jz.jiChou}",
            "{jz.gengYin}",
            "{jz.xinMao}",
            "{jz.renChen}",
            "{jz.guiSi}",
            "{jz.jiaWu}",
            "{jz.yiWei}",
            "{jz.bingShen}",
            "{jz.dingYou}",
            "{jz.wuXu}",
            "{jz.jiHai}",
            "{jz.gengZi}",
            "{jz.xinChou}",
            "{jz.renYin}",
            "{jz.guiMao}",
            "{jz.jiaChen}",
            "{jz.yiSi}",
            "{jz.bingWu}",
            "{jz.dingWei}",
            "{jz.wuShen}",
            "{jz.jiYou}",
            "{jz.gengXu}",
            "{jz.xinHai}",
            "{jz.renZi}",
            "{jz.guiChou}",
            "{jz.jiaYin}",
            "{jz.yiMao}",
            "{jz.bingChen}",
            "{jz.dingSi}",
            "{jz.wuWu}",
            "{jz.jiWei}",
            "{jz.gengShen}",
            "{jz.xinYou}",
            "{jz.renXu}",
            "{jz.guiHai}"
          ],
          TIAN_SHEN: ["", "{sn.qingLong}", "{sn.mingTang}", "{sn.tianXing}", "{sn.zhuQue}", "{sn.jinKui}", "{sn.tianDe}", "{sn.baiHu}", "{sn.yuTang}", "{sn.tianLao}", "{sn.xuanWu}", "{sn.siMing}", "{sn.gouChen}"],
          ZHI_TIAN_SHEN_OFFSET: {
            "{dz.zi}": 4,
            "{dz.chou}": 2,
            "{dz.yin}": 0,
            "{dz.mao}": 10,
            "{dz.chen}": 8,
            "{dz.si}": 6,
            "{dz.wu}": 4,
            "{dz.wei}": 2,
            "{dz.shen}": 0,
            "{dz.you}": 10,
            "{dz.xu}": 8,
            "{dz.hai}": 6
          },
          TIAN_SHEN_TYPE: {
            "{sn.qingLong}": "{s.huangDao}",
            "{sn.mingTang}": "{s.huangDao}",
            "{sn.jinKui}": "{s.huangDao}",
            "{sn.tianDe}": "{s.huangDao}",
            "{sn.yuTang}": "{s.huangDao}",
            "{sn.siMing}": "{s.huangDao}",
            "{sn.tianXing}": "{s.heiDao}",
            "{sn.zhuQue}": "{s.heiDao}",
            "{sn.baiHu}": "{s.heiDao}",
            "{sn.tianLao}": "{s.heiDao}",
            "{sn.xuanWu}": "{s.heiDao}",
            "{sn.gouChen}": "{s.heiDao}"
          },
          TIAN_SHEN_TYPE_LUCK: {
            "{s.huangDao}": "{s.goodLuck}",
            "{s.heiDao}": "{s.badLuck}"
          },
          PENGZU_GAN: ["", "{tg.jia}不开仓财物耗散", "{tg.yi}不栽植千株不长", "{tg.bing}不修灶必见灾殃", "{tg.ding}不剃头头必生疮", "{tg.wu}不受田田主不祥", "{tg.ji}不破券二比并亡", "{tg.geng}不经络织机虚张", "{tg.xin}不合酱主人不尝", "{tg.ren}不泱水更难提防", "{tg.gui}不词讼理弱敌强"],
          PENGZU_ZHI: ["", "{dz.zi}不问卜自惹祸殃", "{dz.chou}不冠带主不还乡", "{dz.yin}不祭祀神鬼不尝", "{dz.mao}不穿井水泉不香", "{dz.chen}不哭泣必主重丧", "{dz.si}不远行财物伏藏", "{dz.wu}不苫盖屋主更张", "{dz.wei}不服药毒气入肠", "{dz.shen}不安床鬼祟入房", "{dz.you}不会客醉坐颠狂", "{dz.xu}不吃犬作怪上床", "{dz.hai}不嫁娶不利新郎"],
          NUMBER: ["{n.zero}", "{n.one}", "{n.two}", "{n.three}", "{n.four}", "{n.five}", "{n.six}", "{n.seven}", "{n.eight}", "{n.nine}", "{n.ten}", "{n.eleven}", "{n.twelve}"],
          MONTH: [
            "",
            "{m.one}",
            "{m.two}",
            "{m.three}",
            "{m.four}",
            "{m.five}",
            "{m.six}",
            "{m.seven}",
            "{m.eight}",
            "{m.nine}",
            "{m.ten}",
            "{m.eleven}",
            "{m.twelve}"
          ],
          SEASON: [
            "",
            "{od.first}{sz.chun}",
            "{od.second}{sz.chun}",
            "{od.third}{sz.chun}",
            "{od.first}{sz.xia}",
            "{od.second}{sz.xia}",
            "{od.third}{sz.xia}",
            "{od.first}{sz.qiu}",
            "{od.second}{sz.qiu}",
            "{od.third}{sz.qiu}",
            "{od.first}{sz.dong}",
            "{od.second}{sz.dong}",
            "{od.third}{sz.dong}"
          ],
          SHENGXIAO: ["", "{sx.rat}", "{sx.ox}", "{sx.tiger}", "{sx.rabbit}", "{sx.dragon}", "{sx.snake}", "{sx.horse}", "{sx.goat}", "{sx.monkey}", "{sx.rooster}", "{sx.dog}", "{sx.pig}"],
          DAY: [
            "",
            "{d.one}",
            "{d.two}",
            "{d.three}",
            "{d.four}",
            "{d.five}",
            "{d.six}",
            "{d.seven}",
            "{d.eight}",
            "{d.nine}",
            "{d.ten}",
            "{d.eleven}",
            "{d.twelve}",
            "{d.thirteen}",
            "{d.fourteen}",
            "{d.fifteen}",
            "{d.sixteen}",
            "{d.seventeen}",
            "{d.eighteen}",
            "{d.nighteen}",
            "{d.twenty}",
            "{d.twentyOne}",
            "{d.twentyTwo}",
            "{d.twentyThree}",
            "{d.twentyFour}",
            "{d.twentyFive}",
            "{d.twentySix}",
            "{d.twentySeven}",
            "{d.twentyEight}",
            "{d.twentyNine}",
            "{d.thirty}"
          ],
          YUE_XIANG: [
            "",
            "{yx.shuo}",
            "{yx.jiShuo}",
            "{yx.eMeiXin}",
            "{yx.eMeiXin}",
            "{yx.eMei}",
            "{yx.xi}",
            "{yx.shangXian}",
            "{yx.shangXian}",
            "{yx.jiuYe}",
            "{yx.night}",
            "{yx.night}",
            "{yx.night}",
            "{yx.jianYingTu}",
            "{yx.xiaoWang}",
            "{yx.wang}",
            "{yx.jiWang}",
            "{yx.liDai}",
            "{yx.juDai}",
            "{yx.qinDai}",
            "{yx.gengDai}",
            "{yx.jianKuiTu}",
            "{yx.xiaXian}",
            "{yx.xiaXian}",
            "{yx.youMing}",
            "{yx.youMing}",
            "{yx.eMeiCan}",
            "{yx.eMeiCan}",
            "{yx.can}",
            "{yx.xiao}",
            "{yx.hui}"
          ],
          XIU: {
            "{dz.shen}1": "{xx.bi}",
            "{dz.shen}2": "{xx.yi}",
            "{dz.shen}3": "{xx.ji}",
            "{dz.shen}4": "{xx.kui}",
            "{dz.shen}5": "{xx.gui}",
            "{dz.shen}6": "{xx.di}",
            "{dz.shen}0": "{xx.xu}",
            "{dz.zi}1": "{xx.bi}",
            "{dz.zi}2": "{xx.yi}",
            "{dz.zi}3": "{xx.ji}",
            "{dz.zi}4": "{xx.kui}",
            "{dz.zi}5": "{xx.gui}",
            "{dz.zi}6": "{xx.di}",
            "{dz.zi}0": "{xx.xu}",
            "{dz.chen}1": "{xx.bi}",
            "{dz.chen}2": "{xx.yi}",
            "{dz.chen}3": "{xx.ji}",
            "{dz.chen}4": "{xx.kui}",
            "{dz.chen}5": "{xx.gui}",
            "{dz.chen}6": "{xx.di}",
            "{dz.chen}0": "{xx.xu}",
            "{dz.si}1": "{xx.wei}",
            "{dz.si}2": "{xx.zi}",
            "{dz.si}3": "{xx.zhen}",
            "{dz.si}4": "{xx.dou}",
            "{dz.si}5": "{xx.lou}",
            "{dz.si}6": "{xx.liu}",
            "{dz.si}0": "{xx.fang}",
            "{dz.you}1": "{xx.wei}",
            "{dz.you}2": "{xx.zi}",
            "{dz.you}3": "{xx.zhen}",
            "{dz.you}4": "{xx.dou}",
            "{dz.you}5": "{xx.lou}",
            "{dz.you}6": "{xx.liu}",
            "{dz.you}0": "{xx.fang}",
            "{dz.chou}1": "{xx.wei}",
            "{dz.chou}2": "{xx.zi}",
            "{dz.chou}3": "{xx.zhen}",
            "{dz.chou}4": "{xx.dou}",
            "{dz.chou}5": "{xx.lou}",
            "{dz.chou}6": "{xx.liu}",
            "{dz.chou}0": "{xx.fang}",
            "{dz.yin}1": "{xx.xin}",
            "{dz.yin}2": "{xx.shi}",
            "{dz.yin}3": "{xx.can}",
            "{dz.yin}4": "{xx.jiao}",
            "{dz.yin}5": "{xx.niu}",
            "{dz.yin}6": "{xx.vei}",
            "{dz.yin}0": "{xx.xing}",
            "{dz.wu}1": "{xx.xin}",
            "{dz.wu}2": "{xx.shi}",
            "{dz.wu}3": "{xx.can}",
            "{dz.wu}4": "{xx.jiao}",
            "{dz.wu}5": "{xx.niu}",
            "{dz.wu}6": "{xx.vei}",
            "{dz.wu}0": "{xx.xing}",
            "{dz.xu}1": "{xx.xin}",
            "{dz.xu}2": "{xx.shi}",
            "{dz.xu}3": "{xx.can}",
            "{dz.xu}4": "{xx.jiao}",
            "{dz.xu}5": "{xx.niu}",
            "{dz.xu}6": "{xx.vei}",
            "{dz.xu}0": "{xx.xing}",
            "{dz.hai}1": "{xx.zhang}",
            "{dz.hai}2": "{xx.tail}",
            "{dz.hai}3": "{xx.qiang}",
            "{dz.hai}4": "{xx.jing}",
            "{dz.hai}5": "{xx.kang}",
            "{dz.hai}6": "{xx.nv}",
            "{dz.hai}0": "{xx.mao}",
            "{dz.mao}1": "{xx.zhang}",
            "{dz.mao}2": "{xx.tail}",
            "{dz.mao}3": "{xx.qiang}",
            "{dz.mao}4": "{xx.jing}",
            "{dz.mao}5": "{xx.kang}",
            "{dz.mao}6": "{xx.nv}",
            "{dz.mao}0": "{xx.mao}",
            "{dz.wei}1": "{xx.zhang}",
            "{dz.wei}2": "{xx.tail}",
            "{dz.wei}3": "{xx.qiang}",
            "{dz.wei}4": "{xx.jing}",
            "{dz.wei}5": "{xx.kang}",
            "{dz.wei}6": "{xx.nv}",
            "{dz.wei}0": "{xx.mao}"
          },
          XIU_LUCK: {
            "{xx.jiao}": "{s.goodLuck}",
            "{xx.kang}": "{s.badLuck}",
            "{xx.di}": "{s.badLuck}",
            "{xx.fang}": "{s.goodLuck}",
            "{xx.xin}": "{s.badLuck}",
            "{xx.tail}": "{s.goodLuck}",
            "{xx.ji}": "{s.goodLuck}",
            "{xx.dou}": "{s.goodLuck}",
            "{xx.niu}": "{s.badLuck}",
            "{xx.nv}": "{s.badLuck}",
            "{xx.xu}": "{s.badLuck}",
            "{xx.wei}": "{s.badLuck}",
            "{xx.shi}": "{s.goodLuck}",
            "{xx.qiang}": "{s.goodLuck}",
            "{xx.kui}": "{s.badLuck}",
            "{xx.lou}": "{s.goodLuck}",
            "{xx.vei}": "{s.goodLuck}",
            "{xx.mao}": "{s.badLuck}",
            "{xx.bi}": "{s.goodLuck}",
            "{xx.zi}": "{s.badLuck}",
            "{xx.can}": "{s.goodLuck}",
            "{xx.jing}": "{s.goodLuck}",
            "{xx.gui}": "{s.badLuck}",
            "{xx.liu}": "{s.badLuck}",
            "{xx.xing}": "{s.badLuck}",
            "{xx.zhang}": "{s.goodLuck}",
            "{xx.yi}": "{s.badLuck}",
            "{xx.zhen}": "{s.goodLuck}"
          },
          XIU_SONG: {
            "{xx.jiao}": "角星造作主荣昌，外进田财及女郎，嫁娶婚姻出贵子，文人及第见君王，惟有埋葬不可用，三年之后主瘟疫，起工修筑坟基地，堂前立见主人凶。",
            "{xx.kang}": "亢星造作长房当，十日之中主有殃，田地消磨官失职，接运定是虎狼伤，嫁娶婚姻用此日，儿孙新妇守空房，埋葬若还用此日，当时害祸主重伤。",
            "{xx.di}": "氐星造作主灾凶，费尽田园仓库空，埋葬不可用此日，悬绳吊颈祸重重，若是婚姻离别散，夜招浪子入房中，行船必定遭沉没，更生聋哑子孙穷。",
            "{xx.fang}": "房星造作田园进，钱财牛马遍山岗，更招外处田庄宅，荣华富贵福禄康，埋葬若然用此日，高官进职拜君王，嫁娶嫦娥至月殿，三年抱子至朝堂。",
            "{xx.xin}": "心星造作大为凶，更遭刑讼狱囚中，忤逆官非宅产退，埋葬卒暴死相从，婚姻若是用此日，子死儿亡泪满胸，三年之内连遭祸，事事教君没始终。",
            "{xx.tail}": "尾星造作主天恩，富贵荣华福禄增，招财进宝兴家宅，和合婚姻贵子孙，埋葬若能依此日，男清女正子孙兴，开门放水招田宅，代代公侯远播名。",
            "{xx.ji}": "箕星造作主高强，岁岁年年大吉昌，埋葬修坟大吉利，田蚕牛马遍山岗，开门放水招田宅，箧满金银谷满仓，福荫高官加禄位，六亲丰禄乐安康。",
            "{xx.dou}": "斗星造作主招财，文武官员位鼎台，田宅家财千万进，坟堂修筑贵富来，开门放水招牛马，旺蚕男女主和谐，遇此吉宿来照护，时支福庆永无灾。",
            "{xx.niu}": "牛星造作主灾危，九横三灾不可推，家宅不安人口退，田蚕不利主人衰，嫁娶婚姻皆自损，金银财谷渐无之，若是开门并放水，牛猪羊马亦伤悲。",
            "{xx.nv}": "女星造作损婆娘，兄弟相嫌似虎狼，埋葬生灾逢鬼怪，颠邪疾病主瘟惶，为事遭官财失散，泻利留连不可当，开门放水用此日，全家财散主离乡。",
            "{xx.xu}": "虚星造作主灾殃，男女孤眠不一双，内乱风声无礼节，儿孙媳妇伴人床，开门放水遭灾祸，虎咬蛇伤又卒亡，三三五五连年病，家破人亡不可当。",
            "{xx.wei}": "危星不可造高楼，自遭刑吊见血光，三年孩子遭水厄，后生出外永不还，埋葬若还逢此日，周年百日取高堂，三年两载一悲伤，开门放水到官堂。",
            "{xx.shi}": "室星修造进田牛，儿孙代代近王侯，家贵荣华天上至，寿如彭祖八千秋，开门放水招财帛，和合婚姻生贵儿，埋葬若能依此日，门庭兴旺福无休。",
            "{xx.qiang}": "壁星造作主增财，丝蚕大熟福滔天，奴婢自来人口进，开门放水出英贤，埋葬招财官品进，家中诸事乐陶然，婚姻吉利主贵子，早播名誉著祖鞭。",
            "{xx.kui}": "奎星造作得祯祥，家内荣和大吉昌，若是埋葬阴卒死，当年定主两三伤，看看军令刑伤到，重重官事主瘟惶，开门放水遭灾祸，三年两次损儿郎。",
            "{xx.lou}": "娄星修造起门庭，财旺家和事事兴，外进钱财百日进，一家兄弟播高名，婚姻进益生贵子，玉帛金银箱满盈，放水开门皆吉利，男荣女贵寿康宁。",
            "{xx.vei}": "胃星造作事如何，家贵荣华喜气多，埋葬贵临官禄位，夫妇齐眉永保康，婚姻遇此家富贵，三灾九祸不逢他，从此门前多吉庆，儿孙代代拜金阶。",
            "{xx.mao}": "昴星造作进田牛，埋葬官灾不得休，重丧二日三人死，尽卖田园不记增，开门放水招灾祸，三岁孩儿白了头，婚姻不可逢此日，死别生离是可愁。",
            "{xx.bi}": "毕星造作主光前，买得田园有余钱，埋葬此日添官职，田蚕大熟永丰年，开门放水多吉庆，合家人口得安然，婚姻若得逢此日，生得孩儿福寿全。",
            "{xx.zi}": "觜星造作有徒刑，三年必定主伶丁，埋葬卒死多因此，取定寅年使杀人，三丧不止皆由此，一人药毒二人身，家门田地皆退败，仓库金银化作尘。",
            "{xx.can}": "参星造作旺人家，文星照耀大光华，只因造作田财旺，埋葬招疾哭黄沙，开门放水加官职，房房子孙见田加，婚姻许遁遭刑克，男女朝开幕落花。",
            "{xx.jing}": "井星造作旺蚕田，金榜题名第一光，埋葬须防惊卒死，狂颠风疾入黄泉，开门放水招财帛，牛马猪羊旺莫言，贵人田塘来入宅，儿孙兴旺有余钱。",
            "{xx.gui}": "鬼星起造卒人亡，堂前不见主人郎，埋葬此日官禄至，儿孙代代近君王，开门放水须伤死，嫁娶夫妻不久长，修土筑墙伤产女，手扶双女泪汪汪。",
            "{xx.liu}": "柳星造作主遭官，昼夜偷闭不暂安，埋葬瘟惶多疾病，田园退尽守冬寒，开门放水遭聋瞎，腰驼背曲似弓弯，更有棒刑宜谨慎，妇人随客走盘桓。",
            "{xx.xing}": "星宿日好造新房，进职加官近帝王，不可埋葬并放水，凶星临位女人亡，生离死别无心恋，要自归休别嫁郎，孔子九曲殊难度，放水开门天命伤。",
            "{xx.zhang}": "张星日好造龙轩，年年并见进庄田，埋葬不久升官职，代代为官近帝前，开门放水招财帛，婚姻和合福绵绵，田蚕人满仓库满，百般顺意自安然。",
            "{xx.yi}": "翼星不利架高堂，三年二载见瘟惶，埋葬若还逢此日，子孙必定走他乡，婚姻此日不宜利，归家定是不相当，开门放水家须破，少女恋花贪外郎。",
            "{xx.zhen}": "轸星临水造龙宫，代代为官受皇封，富贵荣华增寿禄，库满仓盈自昌隆，埋葬文昌来照助，宅舍安宁不见凶，更有为官沾帝宠，婚姻龙子入龙宫。"
          },
          ZHENG: {
            "{xx.jiao}": "{wx.mu}",
            "{xx.jing}": "{wx.mu}",
            "{xx.kui}": "{wx.mu}",
            "{xx.dou}": "{wx.mu}",
            "{xx.kang}": "{wx.jin}",
            "{xx.gui}": "{wx.jin}",
            "{xx.lou}": "{wx.jin}",
            "{xx.niu}": "{wx.jin}",
            "{xx.di}": "{wx.tu}",
            "{xx.liu}": "{wx.tu}",
            "{xx.vei}": "{wx.tu}",
            "{xx.nv}": "{wx.tu}",
            "{xx.fang}": "{wx.ri}",
            "{xx.xing}": "{wx.ri}",
            "{xx.mao}": "{wx.ri}",
            "{xx.xu}": "{wx.ri}",
            "{xx.xin}": "{wx.yue}",
            "{xx.zhang}": "{wx.yue}",
            "{xx.bi}": "{wx.yue}",
            "{xx.wei}": "{wx.yue}",
            "{xx.tail}": "{wx.huo}",
            "{xx.yi}": "{wx.huo}",
            "{xx.zi}": "{wx.huo}",
            "{xx.shi}": "{wx.huo}",
            "{xx.ji}": "{wx.shui}",
            "{xx.zhen}": "{wx.shui}",
            "{xx.can}": "{wx.shui}",
            "{xx.qiang}": "{wx.shui}"
          },
          ANIMAL: {
            "{xx.jiao}": "{dw.jiao}",
            "{xx.dou}": "{dw.xie}",
            "{xx.kui}": "{dw.lang}",
            "{xx.jing}": "{dw.han}",
            "{xx.kang}": "{dw.long}",
            "{xx.niu}": "{dw.niu}",
            "{xx.lou}": "{dw.gou}",
            "{xx.gui}": "{dw.yang}",
            "{xx.nv}": "{dw.fu}",
            "{xx.di}": "{dw.he}",
            "{xx.vei}": "{dw.zhi}",
            "{xx.liu}": "{dw.zhang}",
            "{xx.fang}": "{dw.tu}",
            "{xx.xu}": "{dw.shu}",
            "{xx.mao}": "{dw.ji}",
            "{xx.xing}": "{dw.ma}",
            "{xx.xin}": "{dw.huLi}",
            "{xx.wei}": "{dw.yan}",
            "{xx.bi}": "{dw.wu}",
            "{xx.zhang}": "{dw.lu}",
            "{xx.tail}": "{dw.hu}",
            "{xx.shi}": "{dw.zhu}",
            "{xx.zi}": "{dw.hou}",
            "{xx.yi}": "{dw.she}",
            "{xx.ji}": "{dw.bao}",
            "{xx.qiang}": "{dw.xu}",
            "{xx.can}": "{dw.yuan}",
            "{xx.zhen}": "{dw.yin}"
          },
          GONG: {
            "{xx.jiao}": "{ps.dong}",
            "{xx.jing}": "{ps.nan}",
            "{xx.kui}": "{ps.xi}",
            "{xx.dou}": "{ps.bei}",
            "{xx.kang}": "{ps.dong}",
            "{xx.gui}": "{ps.nan}",
            "{xx.lou}": "{ps.xi}",
            "{xx.niu}": "{ps.bei}",
            "{xx.di}": "{ps.dong}",
            "{xx.liu}": "{ps.nan}",
            "{xx.vei}": "{ps.xi}",
            "{xx.nv}": "{ps.bei}",
            "{xx.fang}": "{ps.dong}",
            "{xx.xing}": "{ps.nan}",
            "{xx.mao}": "{ps.xi}",
            "{xx.xu}": "{ps.bei}",
            "{xx.xin}": "{ps.dong}",
            "{xx.zhang}": "{ps.nan}",
            "{xx.bi}": "{ps.xi}",
            "{xx.wei}": "{ps.bei}",
            "{xx.tail}": "{ps.dong}",
            "{xx.yi}": "{ps.nan}",
            "{xx.zi}": "{ps.xi}",
            "{xx.shi}": "{ps.bei}",
            "{xx.ji}": "{ps.dong}",
            "{xx.zhen}": "{ps.nan}",
            "{xx.can}": "{ps.xi}",
            "{xx.qiang}": "{ps.bei}"
          },
          SHOU: {
            "{ps.dong}": "{sn.qingLong}",
            "{ps.nan}": "{sn.zhuQue}",
            "{ps.xi}": "{sn.baiHu}",
            "{ps.bei}": "{sn.xuanWu}"
          },
          FESTIVAL: {
            "1-1": "{jr.chunJie}",
            "1-15": "{jr.yuanXiao}",
            "2-2": "{jr.longTou}",
            "5-5": "{jr.duanWu}",
            "7-7": "{jr.qiXi}",
            "8-15": "{jr.zhongQiu}",
            "9-9": "{jr.chongYang}",
            "12-8": "{jr.laBa}"
          },
          OTHER_FESTIVAL: { "1-4": ["接神日"], "1-5": ["隔开日"], "1-7": ["人日"], "1-8": ["谷日", "顺星节"], "1-9": ["天日"], "1-10": ["地日"], "1-20": ["天穿节"], "1-25": ["填仓节"], "1-30": ["正月晦"], "2-1": ["中和节"], "2-2": ["社日节"], "3-3": ["上巳节"], "5-20": ["分龙节"], "5-25": ["会龙节"], "6-6": ["天贶节"], "6-24": ["观莲节"], "6-25": ["五谷母节"], "7-15": ["中元节"], "7-22": ["财神节"], "7-29": ["地藏节"], "8-1": ["天灸日"], "10-1": ["寒衣节"], "10-10": ["十成节"], "10-15": ["下元节"], "12-7": ["驱傩日"], "12-16": ["尾牙"], "12-24": ["祭灶日"] },
          CHONG: ["{dz.wu}", "{dz.wei}", "{dz.shen}", "{dz.you}", "{dz.xu}", "{dz.hai}", "{dz.zi}", "{dz.chou}", "{dz.yin}", "{dz.mao}", "{dz.chen}", "{dz.si}"],
          CHONG_GAN: ["{tg.wu}", "{tg.ji}", "{tg.geng}", "{tg.xin}", "{tg.ren}", "{tg.gui}", "{tg.jia}", "{tg.yi}", "{tg.bing}", "{tg.ding}"],
          CHONG_GAN_TIE: ["{tg.ji}", "{tg.wu}", "{tg.xin}", "{tg.geng}", "{tg.gui}", "{tg.ren}", "{tg.yi}", "{tg.jia}", "{tg.ding}", "{tg.bing}"],
          CHONG_GAN_4: ["{tg.geng}", "{tg.xin}", "{tg.ren}", "{tg.gui}", "", "", "{tg.jia}", "{tg.yi}", "{tg.bing}", "{tg.ding}"],
          HE_GAN_5: ["{tg.ji}", "{tg.geng}", "{tg.xin}", "{tg.ren}", "{tg.gui}", "{tg.jia}", "{tg.yi}", "{tg.bing}", "{tg.ding}", "{tg.wu}"],
          HE_ZHI_6: ["{dz.chou}", "{dz.zi}", "{dz.hai}", "{dz.xu}", "{dz.you}", "{dz.shen}", "{dz.wei}", "{dz.wu}", "{dz.si}", "{dz.chen}", "{dz.mao}", "{dz.yin}"],
          SHA: {
            "{dz.zi}": "{ps.nan}",
            "{dz.chou}": "{ps.dong}",
            "{dz.yin}": "{ps.bei}",
            "{dz.mao}": "{ps.xi}",
            "{dz.chen}": "{ps.nan}",
            "{dz.si}": "{ps.dong}",
            "{dz.wu}": "{ps.bei}",
            "{dz.wei}": "{ps.xi}",
            "{dz.shen}": "{ps.nan}",
            "{dz.you}": "{ps.dong}",
            "{dz.xu}": "{ps.bei}",
            "{dz.hai}": "{ps.xi}"
          },
          POSITION_DESC: {
            "{bg.kan}": "{ps.zhengBei}",
            "{bg.gen}": "{ps.dongBei}",
            "{bg.zhen}": "{ps.zhengDong}",
            "{bg.xun}": "{ps.dongNan}",
            "{bg.li}": "{ps.zhengNan}",
            "{bg.kun}": "{ps.xiNan}",
            "{bg.dui}": "{ps.zhengXi}",
            "{bg.qian}": "{ps.xiBei}",
            "{ps.center}": "{ps.zhong}"
          },
          NAYIN: {
            "{jz.jiaZi}": "{ny.haiZhong}{wx.jin}",
            "{jz.jiaWu}": "{ny.shaZhong}{wx.jin}",
            "{jz.bingYin}": "{ny.luZhong}{wx.huo}",
            "{jz.bingShen}": "{ny.shanXia}{wx.huo}",
            "{jz.wuChen}": "{ny.daLin}{wx.mu}",
            "{jz.wuXu}": "{ny.pingDi}{wx.mu}",
            "{jz.gengWu}": "{ny.luPang}{wx.tu}",
            "{jz.gengZi}": "{ny.biShang}{wx.tu}",
            "{jz.renShen}": "{ny.jianFeng}{wx.jin}",
            "{jz.renYin}": "{ny.jinBo}{wx.jin}",
            "{jz.jiaXu}": "{ny.shanTou}{wx.huo}",
            "{jz.jiaChen}": "{ny.fuDeng}{wx.huo}",
            "{jz.bingZi}": "{ny.jianXia}{wx.shui}",
            "{jz.bingWu}": "{ny.tianHe}{wx.shui}",
            "{jz.wuYin}": "{ny.chengTou}{wx.tu}",
            "{jz.wuShen}": "{ny.daYi}{wx.tu}",
            "{jz.gengChen}": "{ny.baiLa}{wx.jin}",
            "{jz.gengXu}": "{ny.chaiChuan}{wx.jin}",
            "{jz.renWu}": "{ny.yangLiu}{wx.mu}",
            "{jz.renZi}": "{ny.sangZhe}{wx.mu}",
            "{jz.jiaShen}": "{ny.quanZhong}{wx.shui}",
            "{jz.jiaYin}": "{ny.daXi}{wx.shui}",
            "{jz.bingXu}": "{ny.wuShang}{wx.tu}",
            "{jz.bingChen}": "{ny.shaZhong}{wx.tu}",
            "{jz.wuZi}": "{ny.piLi}{wx.huo}",
            "{jz.wuWu}": "{ny.tianShang}{wx.huo}",
            "{jz.gengYin}": "{ny.songBo}{wx.mu}",
            "{jz.gengShen}": "{ny.shiLiu}{wx.mu}",
            "{jz.renChen}": "{ny.changLiu}{wx.shui}",
            "{jz.renXu}": "{ny.daHai}{wx.shui}",
            "{jz.yiChou}": "{ny.haiZhong}{wx.jin}",
            "{jz.yiWei}": "{ny.shaZhong}{wx.jin}",
            "{jz.dingMao}": "{ny.luZhong}{wx.huo}",
            "{jz.dingYou}": "{ny.shanXia}{wx.huo}",
            "{jz.jiSi}": "{ny.daLin}{wx.mu}",
            "{jz.jiHai}": "{ny.pingDi}{wx.mu}",
            "{jz.xinWei}": "{ny.luPang}{wx.tu}",
            "{jz.xinChou}": "{ny.biShang}{wx.tu}",
            "{jz.guiYou}": "{ny.jianFeng}{wx.jin}",
            "{jz.guiMao}": "{ny.jinBo}{wx.jin}",
            "{jz.yiHai}": "{ny.shanTou}{wx.huo}",
            "{jz.yiSi}": "{ny.fuDeng}{wx.huo}",
            "{jz.dingChou}": "{ny.jianXia}{wx.shui}",
            "{jz.dingWei}": "{ny.tianHe}{wx.shui}",
            "{jz.jiMao}": "{ny.chengTou}{wx.tu}",
            "{jz.jiYou}": "{ny.daYi}{wx.tu}",
            "{jz.xinSi}": "{ny.baiLa}{wx.jin}",
            "{jz.xinHai}": "{ny.chaiChuan}{wx.jin}",
            "{jz.guiWei}": "{ny.yangLiu}{wx.mu}",
            "{jz.guiChou}": "{ny.sangZhe}{wx.mu}",
            "{jz.yiYou}": "{ny.quanZhong}{wx.shui}",
            "{jz.yiMao}": "{ny.daXi}{wx.shui}",
            "{jz.dingHai}": "{ny.wuShang}{wx.tu}",
            "{jz.dingSi}": "{ny.shaZhong}{wx.tu}",
            "{jz.jiChou}": "{ny.piLi}{wx.huo}",
            "{jz.jiWei}": "{ny.tianShang}{wx.huo}",
            "{jz.xinMao}": "{ny.songBo}{wx.mu}",
            "{jz.xinYou}": "{ny.shiLiu}{wx.mu}",
            "{jz.guiSi}": "{ny.changLiu}{wx.shui}",
            "{jz.guiHai}": "{ny.daHai}{wx.shui}"
          },
          WU_XING_GAN: {
            "{tg.jia}": "{wx.mu}",
            "{tg.yi}": "{wx.mu}",
            "{tg.bing}": "{wx.huo}",
            "{tg.ding}": "{wx.huo}",
            "{tg.wu}": "{wx.tu}",
            "{tg.ji}": "{wx.tu}",
            "{tg.geng}": "{wx.jin}",
            "{tg.xin}": "{wx.jin}",
            "{tg.ren}": "{wx.shui}",
            "{tg.gui}": "{wx.shui}"
          },
          WU_XING_ZHI: {
            "{dz.yin}": "{wx.mu}",
            "{dz.mao}": "{wx.mu}",
            "{dz.si}": "{wx.huo}",
            "{dz.wu}": "{wx.huo}",
            "{dz.chen}": "{wx.tu}",
            "{dz.chou}": "{wx.tu}",
            "{dz.xu}": "{wx.tu}",
            "{dz.wei}": "{wx.tu}",
            "{dz.shen}": "{wx.jin}",
            "{dz.you}": "{wx.jin}",
            "{dz.hai}": "{wx.shui}",
            "{dz.zi}": "{wx.shui}"
          },
          SHI_SHEN: {
            "{tg.jia}{tg.jia}": "{ss.biJian}",
            "{tg.jia}{tg.yi}": "{ss.jieCai}",
            "{tg.jia}{tg.bing}": "{ss.shiShen}",
            "{tg.jia}{tg.ding}": "{ss.shangGuan}",
            "{tg.jia}{tg.wu}": "{ss.pianCai}",
            "{tg.jia}{tg.ji}": "{ss.zhengCai}",
            "{tg.jia}{tg.geng}": "{ss.qiSha}",
            "{tg.jia}{tg.xin}": "{ss.zhengGuan}",
            "{tg.jia}{tg.ren}": "{ss.pianYin}",
            "{tg.jia}{tg.gui}": "{ss.zhengYin}",
            "{tg.yi}{tg.yi}": "{ss.biJian}",
            "{tg.yi}{tg.jia}": "{ss.jieCai}",
            "{tg.yi}{tg.ding}": "{ss.shiShen}",
            "{tg.yi}{tg.bing}": "{ss.shangGuan}",
            "{tg.yi}{tg.ji}": "{ss.pianCai}",
            "{tg.yi}{tg.wu}": "{ss.zhengCai}",
            "{tg.yi}{tg.xin}": "{ss.qiSha}",
            "{tg.yi}{tg.geng}": "{ss.zhengGuan}",
            "{tg.yi}{tg.gui}": "{ss.pianYin}",
            "{tg.yi}{tg.ren}": "{ss.zhengYin}",
            "{tg.bing}{tg.bing}": "{ss.biJian}",
            "{tg.bing}{tg.ding}": "{ss.jieCai}",
            "{tg.bing}{tg.wu}": "{ss.shiShen}",
            "{tg.bing}{tg.ji}": "{ss.shangGuan}",
            "{tg.bing}{tg.geng}": "{ss.pianCai}",
            "{tg.bing}{tg.xin}": "{ss.zhengCai}",
            "{tg.bing}{tg.ren}": "{ss.qiSha}",
            "{tg.bing}{tg.gui}": "{ss.zhengGuan}",
            "{tg.bing}{tg.jia}": "{ss.pianYin}",
            "{tg.bing}{tg.yi}": "{ss.zhengYin}",
            "{tg.ding}{tg.ding}": "{ss.biJian}",
            "{tg.ding}{tg.bing}": "{ss.jieCai}",
            "{tg.ding}{tg.ji}": "{ss.shiShen}",
            "{tg.ding}{tg.wu}": "{ss.shangGuan}",
            "{tg.ding}{tg.xin}": "{ss.pianCai}",
            "{tg.ding}{tg.geng}": "{ss.zhengCai}",
            "{tg.ding}{tg.gui}": "{ss.qiSha}",
            "{tg.ding}{tg.ren}": "{ss.zhengGuan}",
            "{tg.ding}{tg.yi}": "{ss.pianYin}",
            "{tg.ding}{tg.jia}": "{ss.zhengYin}",
            "{tg.wu}{tg.wu}": "{ss.biJian}",
            "{tg.wu}{tg.ji}": "{ss.jieCai}",
            "{tg.wu}{tg.geng}": "{ss.shiShen}",
            "{tg.wu}{tg.xin}": "{ss.shangGuan}",
            "{tg.wu}{tg.ren}": "{ss.pianCai}",
            "{tg.wu}{tg.gui}": "{ss.zhengCai}",
            "{tg.wu}{tg.jia}": "{ss.qiSha}",
            "{tg.wu}{tg.yi}": "{ss.zhengGuan}",
            "{tg.wu}{tg.bing}": "{ss.pianYin}",
            "{tg.wu}{tg.ding}": "{ss.zhengYin}",
            "{tg.ji}{tg.ji}": "{ss.biJian}",
            "{tg.ji}{tg.wu}": "{ss.jieCai}",
            "{tg.ji}{tg.xin}": "{ss.shiShen}",
            "{tg.ji}{tg.geng}": "{ss.shangGuan}",
            "{tg.ji}{tg.gui}": "{ss.pianCai}",
            "{tg.ji}{tg.ren}": "{ss.zhengCai}",
            "{tg.ji}{tg.yi}": "{ss.qiSha}",
            "{tg.ji}{tg.jia}": "{ss.zhengGuan}",
            "{tg.ji}{tg.ding}": "{ss.pianYin}",
            "{tg.ji}{tg.bing}": "{ss.zhengYin}",
            "{tg.geng}{tg.geng}": "{ss.biJian}",
            "{tg.geng}{tg.xin}": "{ss.jieCai}",
            "{tg.geng}{tg.ren}": "{ss.shiShen}",
            "{tg.geng}{tg.gui}": "{ss.shangGuan}",
            "{tg.geng}{tg.jia}": "{ss.pianCai}",
            "{tg.geng}{tg.yi}": "{ss.zhengCai}",
            "{tg.geng}{tg.bing}": "{ss.qiSha}",
            "{tg.geng}{tg.ding}": "{ss.zhengGuan}",
            "{tg.geng}{tg.wu}": "{ss.pianYin}",
            "{tg.geng}{tg.ji}": "{ss.zhengYin}",
            "{tg.xin}{tg.xin}": "{ss.biJian}",
            "{tg.xin}{tg.geng}": "{ss.jieCai}",
            "{tg.xin}{tg.gui}": "{ss.shiShen}",
            "{tg.xin}{tg.ren}": "{ss.shangGuan}",
            "{tg.xin}{tg.yi}": "{ss.pianCai}",
            "{tg.xin}{tg.jia}": "{ss.zhengCai}",
            "{tg.xin}{tg.ding}": "{ss.qiSha}",
            "{tg.xin}{tg.bing}": "{ss.zhengGuan}",
            "{tg.xin}{tg.ji}": "{ss.pianYin}",
            "{tg.xin}{tg.wu}": "{ss.zhengYin}",
            "{tg.ren}{tg.ren}": "{ss.biJian}",
            "{tg.ren}{tg.gui}": "{ss.jieCai}",
            "{tg.ren}{tg.jia}": "{ss.shiShen}",
            "{tg.ren}{tg.yi}": "{ss.shangGuan}",
            "{tg.ren}{tg.bing}": "{ss.pianCai}",
            "{tg.ren}{tg.ding}": "{ss.zhengCai}",
            "{tg.ren}{tg.wu}": "{ss.qiSha}",
            "{tg.ren}{tg.ji}": "{ss.zhengGuan}",
            "{tg.ren}{tg.geng}": "{ss.pianYin}",
            "{tg.ren}{tg.xin}": "{ss.zhengYin}",
            "{tg.gui}{tg.gui}": "{ss.biJian}",
            "{tg.gui}{tg.ren}": "{ss.jieCai}",
            "{tg.gui}{tg.yi}": "{ss.shiShen}",
            "{tg.gui}{tg.jia}": "{ss.shangGuan}",
            "{tg.gui}{tg.ding}": "{ss.pianCai}",
            "{tg.gui}{tg.bing}": "{ss.zhengCai}",
            "{tg.gui}{tg.ji}": "{ss.qiSha}",
            "{tg.gui}{tg.wu}": "{ss.zhengGuan}",
            "{tg.gui}{tg.xin}": "{ss.pianYin}",
            "{tg.gui}{tg.geng}": "{ss.zhengYin}"
          },
          ZHI_HIDE_GAN: {
            "{dz.zi}": ["{tg.gui}"],
            "{dz.chou}": ["{tg.ji}", "{tg.gui}", "{tg.xin}"],
            "{dz.yin}": ["{tg.jia}", "{tg.bing}", "{tg.wu}"],
            "{dz.mao}": ["{tg.yi}"],
            "{dz.chen}": ["{tg.wu}", "{tg.yi}", "{tg.gui}"],
            "{dz.si}": ["{tg.bing}", "{tg.geng}", "{tg.wu}"],
            "{dz.wu}": ["{tg.ding}", "{tg.ji}"],
            "{dz.wei}": ["{tg.ji}", "{tg.ding}", "{tg.yi}"],
            "{dz.shen}": ["{tg.geng}", "{tg.ren}", "{tg.wu}"],
            "{dz.you}": ["{tg.xin}"],
            "{dz.xu}": ["{tg.wu}", "{tg.xin}", "{tg.ding}"],
            "{dz.hai}": ["{tg.ren}", "{tg.jia}"]
          },
          YI_JI: [
            "{yj.jiSi}",
            "{yj.qiFu}",
            "{yj.qiuSi}",
            "{yj.kaiGuang}",
            "{yj.suHui}",
            "{yj.qiJiao}",
            "{yj.zhaiJiao}",
            "{yj.muYu}",
            "{yj.chouShen}",
            "{yj.zaoMiao}",
            "{yj.siZhao}",
            "{yj.fenXiang}",
            "{yj.xieTu}",
            "{yj.chuHuo}",
            "{yj.diaoKe}",
            "{yj.jiaQu}",
            "{yj.DingHun}",
            "{yj.naCai}",
            "{yj.wenMing}",
            "{yj.naXu}",
            "{yj.guiNing}",
            "{yj.anChuang}",
            "{yj.heZhang}",
            "{yj.guanJi}",
            "{yj.dingMeng}",
            "{yj.jinRenKou}",
            "{yj.caiYi}",
            "{yj.wanMian}",
            "{yj.kaiRong}",
            "{yj.xiuFen}",
            "{yj.qiZuan}",
            "{yj.poTu}",
            "{yj.anZang}",
            "{yj.liBei}",
            "{yj.chengFu}",
            "{yj.chuFu}",
            "{yj.kaiShengFen}",
            "{yj.heShouMu}",
            "{yj.ruLian}",
            "{yj.yiJiu}",
            "{yj.puDu}",
            "{yj.ruZhai}",
            "{yj.anXiang}",
            "{yj.anMen}",
            "{yj.xiuZao}",
            "{yj.qiJi}",
            "{yj.dongTu}",
            "{yj.shangLiang}",
            "{yj.shuZhu}",
            "{yj.kaiJing}",
            "{yj.zuoBei}",
            "{yj.chaiXie}",
            "{yj.poWu}",
            "{yj.huaiYuan}",
            "{yj.buYuan}",
            "{yj.faMuZuoLiang}",
            "{yj.zuoZhao}",
            "{yj.jieChu}",
            "{yj.kaiZhuYan}",
            "{yj.chuanPing}",
            "{yj.gaiWuHeJi}",
            "{yj.kaiCe}",
            "{yj.zaoCang}",
            "{yj.saiXue}",
            "{yj.pingZhi}",
            "{yj.zaoQiao}",
            "{yj.zuoCe}",
            "{yj.zhuDi}",
            "{yj.kaiChi}",
            "{yj.faMu}",
            "{yj.kaiQu}",
            "{yj.jueJing}",
            "{yj.saoShe}",
            "{yj.fangShui}",
            "{yj.zaoWu}",
            "{yj.heJi}",
            "{yj.zaoChuChou}",
            "{yj.xiuMen}",
            "{yj.dingSang}",
            "{yj.zuoLiang}",
            "{yj.xiuShi}",
            "{yj.jiaMa}",
            "{yj.kaiShi}",
            "{yj.guaBian}",
            "{yj.naChai}",
            "{yj.qiuCai}",
            "{yj.kaiCang}",
            "{yj.maiChe}",
            "{yj.zhiChan}",
            "{yj.guYong}",
            "{yj.chuHuoCai}",
            "{yj.anJiXie}",
            "{yj.zaoCheQi}",
            "{yj.jingLuo}",
            "{yj.yunNiang}",
            "{yj.zuoRan}",
            "{yj.guZhu}",
            "{yj.zaoChuan}",
            "{yj.geMi}",
            "{yj.zaiZhong}",
            "{yj.quYu}",
            "{yj.jieWang}",
            "{yj.muYang}",
            "{yj.anDuiWei}",
            "{yj.xiYi}",
            "{yj.ruXue}",
            "{yj.liFa}",
            "{yj.tanBing}",
            "{yj.jianGui}",
            "{yj.chengChuan}",
            "{yj.duShui}",
            "{yj.zhenJiu}",
            "{yj.chuXing}",
            "{yj.yiXi}",
            "{yj.fenJu}",
            "{yj.TiTou}",
            "{yj.zhengShou}",
            "{yj.naChu}",
            "{yj.buZhuo}",
            "{yj.tianLie}",
            "{yj.jiaoNiuMa}",
            "{yj.huiQinYou}",
            "{yj.fuRen}",
            "{yj.qiuYi}",
            "{yj.zhiBing}",
            "{yj.ciSong}",
            "{yj.qiJiDongTu}",
            "{yj.poWuHuaiYuan}",
            "{yj.gaiWu}",
            "{yj.zaoCangKu}",
            "{yj.liQuanJiaoYi}",
            "{yj.jiaoYi}",
            "{yj.liQuan}",
            "{yj.anJi}",
            "{yj.huiYou}",
            "{yj.qiuYiLiaoBing}",
            "{yj.zhuShi}",
            "{yj.yuShi}",
            "{yj.xingSang}",
            "{yj.duanYi}",
            "{yj.guiXiu}",
            "{s.none}"
          ],
          LU: {
            "{tg.jia}": "{dz.yin}",
            "{tg.yi}": "{dz.mao}",
            "{tg.bing}": "{dz.si}",
            "{tg.ding}": "{dz.wu}",
            "{tg.wu}": "{dz.si}",
            "{tg.ji}": "{dz.wu}",
            "{tg.geng}": "{dz.shen}",
            "{tg.xin}": "{dz.you}",
            "{tg.ren}": "{dz.hai}",
            "{tg.gui}": "{dz.zi}",
            "{dz.yin}": "{tg.jia}",
            "{dz.mao}": "{tg.yi}",
            "{dz.si}": "{tg.bing},{tg.wu}",
            "{dz.wu}": "{tg.ding},{tg.ji}",
            "{dz.shen}": "{tg.geng}",
            "{dz.you}": "{tg.xin}",
            "{dz.hai}": "{tg.ren}",
            "{dz.zi}": "{tg.gui}"
          },
          DAY_YI_JI: "30=192531010D:838454151A4C200C1E23221D212726,030F522E1F00=2430000C18:8319000776262322200C1E1D,06292C2E1F04=32020E1A26:7917155B0001025D,0F522E38201D=162E3A0A22:790F181113332C2E2D302F1554,7001203810=0E1A263202:79026A17657603,522E201F05=0D19250131:7911192C2E302F00030401060F1571292A75,707C20522F=0C18243000:4F2C2E2B383F443D433663,0F01478A20151D=0E1A320226:3840,0001202B892F=14202C3808:3807504089,8829=0E1A263202:383940,6370018A75202B454F6605=32020E1A26:38394089,0001202B22=16223A0A2E:384C,8A2020=2B3707131F:2C2E5B000739337C38802D44484C2425201F1E272621,5229701535=121E2A3606:2C2E2D2B156343364C,0F4729710D708A20036A1904=0D19250131:5040262789,0F7129033B=202C380814:5040000738,0F7D7C584F012063452B35=1A2632020E:50400089,8813=1A2632020E:69687011180F791966762627201E,0352292E8034=182430000C:291503000D332E53261F2075,0F5238584F450B=000C182430:297170192C2E2D2F2B3E363F4C,0F521563200103470B=131F2B3707:297115030102195283840D332C2E,0F1F5863201D8A02=222E3A0A16:261F1E20232289,52290058363F32=16222E3A0A:261F201E232289,8D39=0D19310125:262322271E201D21,52450F4F09=0D19253101:262322271E202189,1F4526=16222E3A0A:262322271F1E20,712906=0F1B273303:17262322274050,80387C6B2C=0915212D39:1707702C2E71291F20,0F52000106111D15=16222E3A0A:170007386A7448363F261F1E,030F79636F2026=030F1B2733:1784832C2E5B26201F,0F010D2913=182430000C:175447440D15838477656A49,2B2E1F8A202228=101C283404:70504C7889,8803=0D19250131:700F181126151E20001A7919,8D2F=0915212D39:705283845B0D2F71,0F202E4106=3606121E2A:70786289,06802E1F23=1824000C30:70076A363F,292017=202C380814:700718111A302F717566,0F2B2E2026=3B0B17232F:70545283842E71291A7933192A5D5A5040,090C384F45208A1D6B38=212D390915:7039170F45513A2C2E7129242526271F201D,00010352153A=15212D3909:703911170E2C2E2D2F4B15712952633D,092B8A2027=010D192531:702D155483840F63262720,53292F017D4F38442B2E1F4717=16222E3A0A:705C4C39171A4F0E7971295B5248,0F2E1F1D37=1A2632020E:2E260F27201F,523815292F1A22=0E1A260232:64262322271F2021,0F2F293822=2F3B0B1723:161A0F1526271F4C,586103473818=2430000C18:161A7889,292E1F0F386131=17232F3B0B:04795B3F651A5D,0F5201062016=14202C3808:04170F79195D1A637566363F76,01522E8A2039=132B37071F:0470170F191A134C8384662426232227201E,8D08=0D19253101:040370181123220F1326271E2021,29153B=0D19310125:040307177938494C,0F26207017=0E2632021A:0403010218111A17332C2E2D2B15713E6575,45382064291D=142C380820:04033918110F0D2C2E7129332D2B72528384547566,8D1C=1830000C24:040318111A17332C15290D200C7A,4745063835=0F2733031B:040318111A16175B795452848315302F6563395D,387029202E=14202C3808:04031975363F6366,0F5401202C5283842E2F1E=0E1A320226:0403080618111A16332E2F152A09537919702C5445490D75072B,8063203820=182430000C:04067033392C7161262322271E1D210C,8D2F=101C283404:3F4889,881C=2733030F1B:3F74397677658988,0F3847201D=293505111D:3F8B657789,0F2029702E7D35=111D293505:3F8B6589,1F200A=020E1A2632:3F656477,0F2B71292005=111D290535:3F6589,8810=0F1B273303:3F88,2B38200F1C=293505111D:0F83843D363F776424,15462F2C520329712A=0F1B273303:0F17795B54838458,52807C3811=121E2A3606:0F172C2E387129363F7566512D4E4461,01034752203A=172F3B0B23:0F171511793F76584C,0347200C1D20=2D39091521:0F175B3975660745514F2B4825201E211D,010352292E2E=0F1B273303:0F170070792C2E261F,040341232228=05111D2935:0F1700707129385C363F3D1F1E232226,80412B202F14=14202C3808:0F17000728705448757A,522E1F15562F05=30000C1824:0F17000102061979454F3A15477677,241F8A2021=2F3B0B1723:0F17000102060370392E52838453331F,452F2C266A79292B203810=0C18243000:0F170001020E032A70692C2E302F802D2B0D7129474C201F2322,5211183809615D34=1A2632020E:0F171170792F5B1566770001032C2B802D,29387C207134=14202C3808:0F0D33000103452E528384297115752620,63386F7014=15212D3909:0F7045332C2E71201F1D21,4701155229530327=101C283404:0F70161715232238838426271F20,7D035219=121E2A3606:0F705B0004037C5D15653F1F26,522B473809=131F2B0737:0F705215261E20,012E1F25=182430000C:0F707B7C00012F75,52201B=2531010D19:0F706A151E201D528384544466,47010C2E292F2C3820=14202C3808:0F707500261E20,382E1F05=3606121E2A:0F161A17452F0D33712C2E2B5443633F,150170208A0327=0E1A263202:0F150370002E0D3979528384532971331F1E20,477D0D=06121E2A36:0F5B8370000102060403161A494447,386A418A201A=17232F3B0B:0F03700D332C2E2971152F52838463,01004547380C26=101C283404:0F03700D33195284835329711563,01260038206B0E=131F2B3707:0F03706A4F0D332C528384532E29711563,4500750F=131F2B3707:0F0370010239332E2C19528384532971156375262720,8D18=17232F3B0B:0F0370390D332C192E2971637547202322,581528=0E1A263202:0F0302791566046F,29710D722A38528384202E4530=0E1A263202:0F030102392E15634447001F1E,293845200D707538=1E2A360612:0F0300017039712952542D2C302F80380D2A363F3349483E616320,1118150C1F2E20=33030F1B27:0F03000102700D29713963451F0C20,528338542F15806128=121E2A3606:0F030001027039452971150D332C2F6327,2052838403=2C38081420:0F030001022A0D3945297115528384637020,476A382E1F4426=010D192531:0F03390D332C1929711563261D2E2322,382000521118750C706B15=131F2B3707:0F033915666A52261E272048,382E2F6329712C0114=0D19253101:0F52838403700D332C29712E1F27201E2322,1545017505=131F2B3707:0F528400012E7129,092026=3707131F2B:0F528471295B795D2B155333565A446375661F201E272621,00016B0C4113=14202C3808:0F280001363F8B4326232220,2E1F47032F7D35=16222E3A0A:0F0211195465756679,2F384570202B6A10=15212D3909:0F0102700D332C2E2F0319528384531529716345261F2322,8D32=101C283404:0F0102037039330D5284832971152E1F0C,0026206B37=16222E3A0A:0F003854,20521D2106=020E1A2632:0F00175058,5D6B80382E16=1B2733030F:0F00701784831952712C2E1526271F,033806201F=2B3707131F:0F00701A17830E544C5C78,7129632E1F38208A452F16=15212D3909:0F00040370396A742E15444948,458A384F2021=16222E3A0A:0F005B261F20,2E2F1D=2531010D19:0F0003450D3329712C2E2F1575,528A63705A20587D7C12=17232F3B0B:0F00030D70332C2E3952838453542971156375,6B2019=1B2733030F:0F000301020D297115332E1F0C,165220262E=121E2A3606:0F00030102700D332E2C192971155383846375261F1E20,8D1F=33030F1B27:0F00030102700D19297115332C2B535448,2E45208A00=2632020E1A:0F00030102705283842E544779,2920454F754C3836=16222E3A0A:0F0052037029710D332C15,7545584F8A201D2121=121E2A3606:0F00074850,8A2036=0D25310119:0F00071A706A717677492923221E202726,80522E1F39=1E2A360612:0F006A385040740717,1F70631E=212D390915:0F006A1938271779,565A4575522F801F1E632B=121E2A3606:0F00010D0302703352838453297115632E,208A454F2B=0E1A263202:0F000170390D332E2971152F63751F1E20,52846A381F=14202C3808:0F000106387129,2E1F24=14202C3808:0F0001062E7129,522010=0814202C38:0F0001062871292E7C528384032C5C2A15767765,11185D8A206B08=131F2B0737:0F0001067C1F20,522900=202C380814:0F0001020D700339332C192A83842971152E1F0C20262322,065256386110=111D293505:0F000102700D332C2E297115383F631F20,0347562B=14202C3808:0F000102700D332C712E15261F201E,80036A61473831=0C18243000:0F000102700D335283845329711563,38048A7D45202A=14202C3808:0F000102702E15471F1E,294F2B452C2F268011=0D19253101:0F0001022E792D3E75663D19,472063703852292B39=222E3A0A16:0F0001022E154826271F1E203874362322,036312=0D19253101:0F000102032971152C2E19,4720637038522B15=111D293505:0F000102030D70332E3919528384532971152B2F201F0C,8D1B=232F3B0B17:0F000102030D7033528384534529711520,63475814=131F2B3707:0F000102030D332C2E195283845329716375261E2322,8D19=15212D3909:0F00010203700D332C2E1929711552838453637526202322,8D09=111D293505:0F00010203700D332E2F192971152B52838453631F20,8D33=1A2632020E:0F00010203700D332E2F1929711552838453261F201E2322,8D03=2E3A0A1622:0F0001020370332C2E2F1575261F,2971476A458352380C=111D293505:0F0001020370332E2F0D19297115637566302B2C3979,8D08=000C182430:0F000102037039297175261F1D21,454F2E1563410F=17232F3B0B:0F0001020370390D3319297115632E2C752620212322,8D07=3606121E2A:0F0001020370390D332C1929712E157563548384534C,20248A38=16222E3A0A:0F0001020370390D1952838453542971631F0C,152036=14202C3808:0F00010203703915632719792322,80262045297158750F=111D293505:0F00010203528384157033,752971206B452F2B262E05=3404101C28:0F00010206030D7129302F79802D7C2B5C4744,11701D2052843833=111D293505:0F00010206181139702E1F686F6A792D2C304E153375664923221D21,52296B0D800D=15212D3909:0F000102070D70332C2E19528384297115637526201E2322,8D05=2C38081420:0F0001021A175D2C19152E302F7183846379,8A20704F7545410A=131F2B3707:0F001A651707,565A58202E1F476320=121E36062A:0F11707B7C5271291E20,2E1F39=111D293505:0F11700001522E71291F20,2B07=131F2B0737:0F11700001397129,2E2002=111D293505:0F11707129,2E1F2002=131F37072B:0F1152702E2F71291F20,000103=131F37072B:0F1152702E2F71291F20,7A3A=111D293505:0F117B7C2C2E71291F20,520300=111D350529:0F110001702E2F71291F20,0621=101C280434:0F11000170717B,522E1F0A=06121E2A36:0F110001708471292E1F20,03388051561C=121E2A3606:0F1100017B7C702E7129,522B22=2D39091521:0F110039702C2E522F1574487B7C2D4E804B,098A204538612B=05111D2935:0F1118795B65170002195D,52382E8A201E=2531010D19:0F111829711500010370390D332E750C201F,4552832F382B8004=2A3606121E:0F1118175C000301027039450D29332C2E2F15631F,8A582020=31010D1925:0F1118032A0D545283841A802D2C2E2B71296366774744201F26232221,010900150C06=2C38081420:0F11180300706A2E1549466319,292F26806B382B20754506=2E3A0A1622:0F1118528384530001035C702971152B332C2E63201F1E23222621,6B75452D4F802E=111D293505:0F1118060300017B7C792E39767566261F20,7129805136=232F3B0B17:0F111800171A454F514E3A3871157765443D23221E262720,80612E1F1C=212D390915:0F11180003706A4F0D332C2E192971155363751F20262322,524746416128=3B0B17232F:0F111800037039450D2971332C632026,1F2E2B38528327=3B0B17232F:0F11180006032A0D70332E011954838471152C202322,58477D630C=0814202C38:0F1118000106287129705B032C2E302F802D4E2B201F,528458384108=380814202C:0F11180001027039302971542F7526201E,63472E151F583A=1E2A360612:0F1118000102030D70332C2E192971158384535426201E2322,471F1B=1F2B370713:0F1118000102030D70332C2E195283845329711563261F0C20,4745752522=3505111D29:0F1118000102030D70332E2C192971153953631F0C262720,5284612528=390915212D:0F111800010203700D332C2E192971152F4B49471F270C2322,52562B2029=390915212D:0F111800010203391929710D1552838453,2075708A456309410F=0A16222E3A:0F111800010206032A0D097170292D302F1575761320,521F47251D=1F2B370713:0F18000102111A1703154F2C2E382D2F807566,7163708A1F207D2A=05111D2935:0F111800017C5C2C2E7129,527015382021=2B3707131F:0F11185C0370332D152322528384636626271E,2F292C2E1F00010601=2430000C18:0F11185C0001092A0D7014692983847B7C2C2E302F802D2B,06454F208A2E=0D19253101:0F11181200171A7919547638,5215201D09=3A0A16222E:0F1A1716007015713F261F2720,5263587D2B470304=111D293505:0F1A0070153871291F20,7A7629=010D192531:0F181179005B712980152D4E2A0D533358,5270208A11=0814202C38:0F181138171A7975665B52845415,47701F8A2013=121E2A3606:0F181117795B5C007054292A0D690403332D2C2E66632B3D,8A454F3822=121E2A3606:0F1811705200012E71291F20,382A=16222E0A3A:0F1811705200012E71291F20,062B27=14202C0838:0F18117052000171291E20,2E1F27=16222E0A3A:0F18117000012E71291F20,527A06=111D290535:0F1811700001062E2F1F20,712912=14202C3808:0F181100062839707952542C2E302F03565A7566441F1E,0D29802B2029=1824300C00:0F181100012C2E7129,522025=121E2A0636:0F18110001261F20,03522E=0915212D39:0F18110001702C2E7129,6F454F098A2025=030F1B2733:0F18110001702C2E71291F0D2B152F2127,5283162014=16222E3A0A:0F18110001707B7C0D7129,52565A152B2034=17232F3B0B:0F1811000104037115454F7677657B7C392023222726210C,52092E1F27=3707131F2B:0F181100010603797B7C802D302F2B6743441F202322,2952477D2528=14202C0838:0F181100017B7C2E71291F20,036F33=0D19253101:0F18110001027939706954528384685D15565A75201E1D26,29032E11=182430000C:0F1811000102062A0D2C2D804B2B672E2F7129,70471F8A2030=17232F3B0B:0F5C707971292C2E0E032A0D6A804B2D8C2B3348634C,52110915462031=15212D3909:0F5C5B0001032A0D7052842C2E71291F20,1118517D462B=0F1B273303:0F5C111800015B712952841F20,756A251A=2733030F1B:1545332C2E2F84836375662620,0F0003700D71292B1C=0E1A320226:1516291211020056,06382007=000C182430:1551000403706A454F3A3D771F262322271E1D21,382B41522016=17232F3B0B:1500443626271F1E,29710F47380D19520337=182430000C:150001021745512E443D65262322,2B63387C18=192531010D:151A83842627202322,580F7003632E1F297C26=0E1A263202:15391A302F83845475662627201E,0F702E4629004708=3606121E2A:5B000102073911522C302F3A678C363F33490D482425200C1E2322,0F15382E1F6116=1E2A360612:5B71297000010611182A0D39792C2E332D4E80151F202621,52454F3804=2C38081420:5B11180001020328700D332C2E195283847115632F751F2720,290F476630=0C18243000:201E27262322,8902=3404101C28:2A0D11180F52848353037039156358332C2E,3820002628=010D192531:4089,030F565A61206B27=1824300C00:4089,8836=1C28340410:0370833F0F6A5215,010D582E1F202C2F2938=112935051D:03700F,79192C2E2D715275262322271F201D2136=112935051D:0370110F45510D3371290941614C522623222720,8D3B=152D390921:03047039171A533852443D363F,8D11=0F1B273303:030402111A16175B4F3A2B153E0079015D54528483696A51,7006200F05=0F1B270333:03041A174533302F56795B3E808339528454,700F292026=121E2A3606:037B7C2E2F261F20,0F14=1E2A360612:030270170F45513A2C71295283842A0D532D24252623222720,155A382E1F2F=1B2733030F:03027011170D332D2C2E2F716152838454,010F201F2C=121E2A3606:03027039450D332C2F2D2971528384636626202322,581535=212D390915:03020E0F18110D332C2E2D2F4971293E615244756653,8A202531=1B2733030F:030102703945802D2C512B7129092322270C7566,112E528325=2D39091521:030102062C2E543E3D636679,380D19462971001F=293505111D:03111A171538193E3F,0F632C2E70454F200C19=17232F3B0B:031A2B7915656A,0F177001204529710D632E2F02=32020E1A26:033945302F838475262720,297071000F2E1F3810=17232F3B0B:0339332C2E1575201E26,0F520D631F29712A72473826=390915212D:0339332C2E302B66201D1F27,0D2971010015520F6B0E=15212D3909:03392D2E332F211D201F1E27,0F7015380029710D195824=16223A0A2E:036F791E20,522E1F31=1D29350511:5283845B79037B7C802D2C2E4E302F2B38493D4463664C1F2021,0F0D712917=15212D3909:5283845303702971150D2F,388A6A6D0F2012=111D293505:528384530370331929272E2B2F631F1D20,0F156B380E=0D19253101:528384530339454F0D297115332E2F637520,0F00705802=2A3606121E:528384530339332E152C2F58631F20,380D000F2900=283404101C:528384530003010215392C20,1112180F29560D2E1F754511=15212D3909:5283845300031929150D332C2E63,0F217045208A717521=3505111D29:5283845300010670802D2C2E4E155B201F1E232221,380F71296A0E=17232F3B0B:5283845354037029711575262720,631F58000F2E38010D=111D293505:528384000103451915332C2E631F2720,29716A0D0F7019=1D29350511:5283840001032E1570637566302F391F,0F4729712030=16222E3A0A:5283845479036A2627201E,0F380D70297115012F1A=1F2B370713:528384542E03700F111869565A7566631F1E2021,297138000C31=121E2A3606:52838454443D65002C2E15495D1F,0F417D712B38630F=0D19253101:5283845444360F11756415,2C2F29016B472E2B20381D=212D390915:528384545363000103332E15,0F1F197029710D757D2032=121E2A3606:528384546315332C2E2F26201F2322,0F0D45002971756B17=192531010D:52838454754C2971150301022E,0F63206A0938268A4117=1B2733030F:52848353000103297115332E2F19,0F8A514F6A6620754526=1824300C00:528403395B2F1E20,0F012D=0B17232F3B:5254700001020612692D4E584647336375662E1F1E,71290D262037=131F2B3707:525400045B17791A565D754C7866,2E1F207C34=0F2733031B:483F89,8838=232F3B0B17:767779392623222789,152B1F1D200E=0A16222E3A:767789,528300292025=14202C3808:7665261F20,0F291A=222E3A0A16:7665262322271F201E21,0F0029807124=1824000C30:7889,292E1F24=101C283404:8D,8832=1D29350511:63767789,522E0006206B31=131F2B3707:7B7C343589,0F7038=2632020E1A:7B7C343589,520F20=0E1A260232:7B34,8812=1C28340410:02703918110F7919155283756626232227201E,012C2E1F0C29=121E2A3606:020F11161A17454F2C2E2D302F2B38434C,2070016328=1824300C00:02060418110D332C2E415B637566262322271F20,520F23=142038082C:07504089,0F010C=15212D3909:07262723221F40,0F7129523B=2430000C18:0717363F1A2C4F3A67433D8B,71290F0103471A=2531010D19:0704031118528384542D2E4E49201F1E1D2127,292B000C3B=283404101C:073F7765644889,012014=111D293505:074048261F202322,0F71454F1500018008=111D293505:07404826271F1E2089,882C=0D19253101:07565A5283845463756677261F20,010F15296120=2F3B0B1723:07487677393F89,0F2952151F1D30=111D293505:074889,06520F3808=17232F3B0B:074889,883B=131F2B3707:074889,8832=15212D3909:07762623221F1E20,000F1552296B2F2A=0D19253101:0776776A742623221F200C211D1E,11180F2F5206802B0B=04101C2834:0776776564,000F29382011=101C283404:0706397B7C794C636A48,520F7129472026=14202C3808:077C343589,880A=380814202C:076A79040363660F5D363F,52292E1F20382F15560123=16223A0A2E:076A696819,0F2918=222E3A0A16:076A171552847983546578,712970010F2D=182430000C:076A48,45752F29384C0F204F612B30=131F2B3707:076A7626271F1E20,0D0F29382F2E0E=0814202C38:07343589,065238=1C28340410:070039201F0C2789,06030F292F23=101C280434:076564,0F292002=0D19253101:073918111A17332C2E71292322271F1E20481D45548384,38002F702A=1824300C00:7C343589,8801=172F3B0B23:6A79363F65,0F292B7118=1B2733030F:6A170F19,5845754C201F4F382430=1B2733030F:6A170F1963766F,5452201F32=0C18243000:6A0339332C20528384531563,29713801000F0C47806B3B=2A3606121E:77766564000789,0F52201E8A01=202C380814:1F2027260076232289,0F29528339=0F1B330327:3435,8809=0F1B273303:34357B7C,8818=121E2A3606:34357B7C7789,0F291D=232F3B0B17:34357B7C89,0F2021=33030F1B27:34357B7C89,030F27=390915212D:34357B7C89,712917=1D29350511:3435073989,8802=2C38081420:34357C89,0111180F292006=30000C1824:34357C89,71291A=14202C3808:34357C89,8A2036=182430000C:3435000789,8835=232F3B0B17:34350089,0F2025=3707131F2B:34353989,0F2037=0D25310119:343589,0F52202D=0F1B273303:343589,0F7152290D=131F2B3707:343589,8830=121E2A3606:343589,881C=16222E3A0A:343589,8819=131F2B3707:343589,880F=15212D3909:343589,8832=14202C3808:343589,8813=0D19253101:343589,8811=17232F3B0B:343589,881E=142C380820:017018110F1A2E15495247838463462322271F,8D03=0F1B270333:0103040818111A155284262322271E20217A79708330,38472E631B=14202C3808:010670170F0E3A294152838454262322271F201E,2E1815442C=0F1B273303:01067071292C2E1F20,1103150F520A=17232F0B3B:010670181126271F202165,293816=182430000C:0106111839513A2C2E2D2F8C804B4723221F63,7152292037=0F2733031B:010203040618110F3315292A271D200C6339171A712C2E30491E21,7A21=0E1A260232:010206040318110F2E292A27200C70072C302F541F392B49,381512=1A2632020E:010206110F452C2E7129095B5226232227201F0C,58804B036B2B381C=142C380820:01023918112E2D493E52756624262322271F20,8D12=121E2A3606:008354,06462F2E1F27=030F1B2733:00797084831754,0F2E472D4E1F06=0D19250131:0079701811072C2E01060F33152627200C7A1A302F4576631F2B,8052382900=172F3B0B23:00790F072C2E0103047018111A262322271E7A302F5448637545,293815561E=101C340428:007952151E20,0F2E1F33=0F1B273303:007984831A160F1719,632E20471D6B01=152D390921:0079110F0304062A528423222627207A19701A2C2E2F5D83,294513=0F1B273303:0079181A165B332F2B262322271E2021030469702D4E49712930845D,454F05=152139092D:0079192E2F030417332D1552847A5D,4E201F=162E3A0A22:003826232277,632E20523A=0D19310125:0038262389,521513=1C28340410:00384089,0F202E157C07=04101C2834:00384089,152967631F=101C283404:00384740,0F2037=1C28340410:00387765504089,0F157C04=131F37072B:00385476,521F13=16222E3A0A:003854767789,2E1F522010=131F2B3707:003854637519,205D1D1F52151E210F=121E2A3606:003889,52201F1D4733=121E2A3606:003889,881F=212D390915:001D23221E2789,52290F2E1F202B=07131F2B37:002C7080305C784C62,2E1F472001=283404101C:004D64547589,0F292E=131F2B3707:005040,522E1F0F2C2004=3404101C28:005089,032C2E1F33=182430000C:005089,8815=192531010D:00261F23221E201D2189,8D12=131F2B3707:00261F2322271E200C89,8D1E=121E2A3606:0026271E20,2F2E1F33=16222E3A0A:002627241F1E20232289,8D33=14202C3808:002627651E20232289,881B=182430000C:00262789,292C2E1F2B2F2A=07131F2B37:00262322271F1E203F8B65,52290F038002=15212D3909:001779332D2322271E2007760304,38290F1C=1F2B370713:00173883546365756619,466115201F701D47522434=0D25310119:00170F79191A6540,712909387C2015=0E1A263202:00170F332C2E2D2F802952443F26232227201F,15637C383A=132B37071F:00170F7665776489,8D2A=390915212D:00177689,0F52804F2507=2E3A0A1622:00177179546A76,0F52443D1F2D=0915212D39:0070,0F292C2E791F13=131F2B3707:007083624C,0F38202E7D4F45471F7107=380814202C:00704F0D332C2E2D15363F261F20274C,0F2906036F4703=3404101C28:00702C2E164C157126271F1E202425363F,29386A032B0F=0F1B273303:00700F1715262720,472E386309=15212D0939:007022230726,2E17712952302F15=15212D3909:00704889,8834=1C28340410:0070784889,0345201F21=2D39091521:007007482089,2E1F58470B=0D19253101:0070071A010618110F5B52846775,6326202E=16222E3A0A:00701A17794C0F302F715475,2E454F8A20243A=0F1B330327:007018111A1617192E15382627201F656477,4F090A=0F1B273303:002E2F18110F5B3315292A26271F20210C7A70710102393E19,035A37=14202C3808:002E4344793F26271F20,03702C2F292B381A31=0E1A263202:00161A5D454F153826201E27,7D0D2904=152139092D:0004037039180F332D152952262322271F0C533A83,4117804735=1F2B370713:0004037B7C0F79494766754667,80293869208A1E=162E3A0A22:00040301067018111A0F332C15292A261E200C7A7919712F5D52838454,5617454F06=3404101C28:000403110F527079156523221E2027,0129802E1F6B1D=1830000C24:0004031A170F11332C2E302F1571292A657677451949,70201D5218=102834041C:0004031811171A5B332C2E155D52,0D29204504=17233B0B2F:00040318110F1519262322271E2021,52831F3825=3B0B17232F:00046A7966444C7765,010C202F38520F70292E31=14202C3808:003F261F202789,8836=131F2B3707:003F657789,7152290F032B3A=2632020E1A:003F651F0C2027232289,0F292B=16222E3A0A:003F89,8836=212D390915:000F76,032E1F522C292B22=2B3707131F:000F7765,2E1F7C4607=0F1B273303:000F01111A1615292A2627200C2C670279538384543E49,634512=0F1B273303:000F1320,6380382936=0F2733031B:000F1323222627,2E3829031535=0D25310119:00676589,0F200F=0C18243000:00401D232289,71290F47202B=101C283404:0040395089,8803=30000C1824:004023222089,0F291118470D=0A16222E3A:004089,0F5211=1A2632020E:004089,0F0147200B=3A0A16222E:00037039454F0D332971152C4C48,090F476341382E0A=111D293505:00037039041A26271F1E202322,0F2F2C335129452E0D3A3B=222E3A0A16:000370396A450D332F4B154C,0F208A7D41381F2E14=0F1B273303:00030401061A16170F332E71292627200C02696A45514F0D2C2D4E497A,2B0B=0F1B273303:000304111A33152D2E302F71292A5284530770022B,0F6345203B=0F1B330327:00030418111617332E2D2F292A52845407020D302B,090F452001=0F1B273303:000304080618110F1A2E2D0D3371292A2C302F7566010239454E802B,632039=2430000C18:00036A7415384878,45751F20240F522E834F2E=182430000C:000301394F2E154763751F27,0F707A802629710D192035=14202C3808:0003391983845475,2E1F0F6A702971722A0D04=0F1B270333:00483F,6338200F2A=3B0B17232F:00481F2023221E27262189,0F292C2E1B=122A36061E:0076645089,8819=202C380814:0076777566262322271F201E,0F111852290D=101C283404:00763989,0F2036=1E2A360612:00788B89,0671292E25=010D192531:00784C793989,0F29702E1F208A21=31010D1925:0006261F1E201D212322,0F2938111801=2A3606121E:00060403702C2E4C154947443D651F,0D2920=101C283404:0006522E261F20,0F712939=2632020E1A:00060724232227261F2025,520F157929382F22=31010D1925:0006547677,0F5229151F201B=0E1A320226:00061A161718110F292A0C26271F21797001022F49,470D=0814202C38:002876396577261F20,5283290F37=212D390915:0028397976771E232227,0F522E47442027=121E2A3606:006389,8822=101C280434:007B7C3989,881E=1830000C24:007B343589,8805=2E3A0A1622:00021719792B155D5466774962,010611180F292030=14202C3808:00020370454F0D3933192C2E2D156375261F202322,0F7123=0E1A260232:0002070818111A16175B153E445D5452848365647576,2038454F15=182430000C:0007385476771548,52061F2024=2D39091521:0007504089,0F29157030=15212D3909:0007504089,060F71702F2918=15212D3909:0007504089,880B=17232F0B3B:000770171989,0F2E20382F=0B17232F3B:00077089,522E1F8A202C=07131F2B37:000704036939487C4466,0F7011293821=1824000C30:000715547776,521F18=0E2632021A:0007030401021811171A0F2E2322271F1E706749528483,202F293800=0F1B330327:00077663,0F297138202C=0B17232F3B:000776776548,0F1118152E1F2017=121E2A3606:00077665776489,52830F208A14=1A2632020E:00077B7C4834353989,2952203B=2632020E1A:00076A386563,0F7D8A2066454F52754C15=1E2A360612:00076A0F3874485040,06707C2509=3606121E2A:00076A74504089,5229702C7D15=14202C3808:00076A74173926271F1E20,0F7029522B09=000C182430:00076A54196348767765,7920297115528A0D382B16=101C283404:000734357B7C3989,0F528329200C=06121E2A36:0007343589,290F7104=2E3A0A1622:0007343589,0F292F702012=182430000C:0007343589,0F71296B708003=15212D3909:0007343589,7129706300=0D19310125:0007010618111A332D302F15262322271E530270164C,560F712924=0E1A263202:000701020618111A1752848354230C7027,262038292C=111D293505:0007711F204840,010F29153814=17232F3B0B:00076527262322,1552835A201D0F382D=0D19253101:0007363F8B3989,09292C208A0F28=030F1B2733:000739483F66,0F208A2B0A=04101C2834:0007397B7C343589,0106522008=020E1A2632:0007396A48343589,0F203A=283404101C:00073934357B7C89,0F5223=3505111D29:000739343589,032010=0A16222E3A:000739343589,520F2F=111D293505:000739343589,8A200A=15212D0939:00077A7089,8817=17232F3B0B:000789,8D3B=172F3B0B23:000789,8815=1B2733030F:007C343589,881B=212D390915:007C343589,8812=15212D3909:006A79190F6F2627,6B46204538290B=380814202C:006A38075040,0F630141202B454F2D=121E2A3606:006A5040077448,702B2C0F2F292E=0B17232F3B:006A583F232227261F20,0F291547031C=232F3B0B17:006A6F391974,0F2E614447702C292F71201F38521F=31010D1925:0034353989,522E1F2B=0D19253101:00343589,060F5200=2A3606121E:00343589,7129565A01=131F2B3707:00343589,883B=111D350529:00343589,8800=152D390921:000150402627,0F292F2B1E=2733030F1B:00010F17505840,565A80385283846315=101C283404:000103020611187B7C2D4E616439201E0C26,522E474429=101C283404:0001030239450D297115332C2E4C,0F542070528438632C=101C283404:000103392E54837548,19700F58157A20381F=1830000C24:00010670175B71292A152322271E,03637C2B380F=0E1A263202:0001067052842E71291F20,030F38477533=131F2B3707:0001067011185B0D332C2E2D712909262322271F200C,0F5263250C=17232F0B3B:000106040318111A170F33292A26276A201D0C7A71077C1F1E74694F,520A=0D19253101:0001060403232226380F767754,568020152D=111D293505:000106025B75712904032D302F382B2A0D801E20,2E1F0F0C=0D19253101:00010607155B5C26271E2021165D83,38470F2920=16222E3A0A:000106073018110F3329271E0C7A0D75,3826201508=0F1B273303:00010618111A16332C2E2F2D27200C07483A450D,1552843825=0E1A263202:000102261E2027,03476F700F2971382E39=15212D3909:0001027007834878,2E388A201D17=131F2B3707:00010203450D3329152C2E2F5375,0F638A6A1D382D=0E1A263202:000102030D70332C2E29712F534426201F1E,0F38152F=121E2A3606:0001020370450D332C2E2D152971,0F52838A201D1B=1D29350511:0001020370528384631575712D2E4E3E581F1E1D,292C2B452620803A=222E3A0A16:0001020370392F2971152B54754C,458A1F0F20462C=14202C3808:0001020370392F80712B546675201E26,1F58472E152F=16222E3A0A:000102037039714515750D33,201D381F092E0F1103=32020E1A26:000102030F7039453319152E2D2F63751F0C1E20,71290D38472C=16222E3A0A:000102035270392E2D5863,0F381D2B2921201511=131F2B3707:0001020352666A,0F7020262938172F3A=2430000C18:00010203332C2E2F1558631F,0F1920707A2971264627=05111D2935:0001020311180F702E1F7952838468332D6749443E46630C1E1D21,292B2035=1C28340410:000102031118396375664819,1D4138702080291F=232F3B0B17:000102033945332C6375201D21,0F1929710D702D=101C283404:00010203390D3329152C2B751E20,2E1F54475352458316=111D293505:0001020339161745514F2C190F1A152E2D2F304979,8D13=17232F3B0B:00010203396A79637566201D211E,29387D71707A30=101C283404:000102033911170D3319152E2F0947442627201F,8D25=3505111D29:000102031811392E2D19528384543E4463751F20,152F1A290F0D=0E1A263202:0001020626232227201E,0F2E03801F0F=101C283404:0001020617385483,030F47202B6B1B=2733030F1B:000102060F17705283797823221E2027,2E712910=121E2A3606:000102062A397129797B7C2E1F2425,162F5D20262B=182430000C:0001020603691817452C2E2D498344,412B6A09633808=3A0A16222E:0001020603700F7B7C2E1F692D48302F565A586366240C21,2B151A292039=17232F3B0B:000102060717706A33392D2E4E674447482322271E210C,71292B4F2023=33030F1B27:0001020607036A5D397C2163664744,0F4E25208A08=04101C2834:000102060775261F20,71290F70150C=101C283404:00010206111803302F565A802D4E2B881F261E0C,0D0F521B=16222E3A0A:00010206090D5B7952838454685D7B7C443D77656366201F1E,030F47454F24=010D192531:000102071283542627201D210C4C78,29580F2E6352031F01=32020E1A26:00010275261E0C2322,6303706F0F292E1F19=0E2632021A:000102081A158483262322270C1E,700F292E1B=101C283404:00011A1615262322271F1E200C214C,472B0F1124=3707131F2B:00013974150726271F1E200C,0F06520D297170382B4507=17233B0B2F:000118111A16175B154C26271E200C232279302F5D528384547543,0F297C7A03=17232F3B0B:000118111A332C2E2D1571292A2627200C7A1979,387C02=172F3B0B23:000118111A332C2E2D1571292A23222627200C7A791970302F5D5283845456,387C454F1F=0E1A263202:0001081811171A160F1571292A26271E20396476452B0D,632E523813=15212D3909:00211D1E232289,8D16=0E2632021A:006526232227201F,8926=05111D2935:00657689,6B0F5225=16223A0A2E:00654C89,8D03=2A3606121E:006589,2970472008=15212D3909:001A170F5B332E2D7129261E203E5D,1503528306=152139092D:001A170F1379232227761926,71293833=1C28340410:001A1715838444363F261F1E200C2322,0F476B52036338=14202C3808:001A2B5448701938754C,152E20242510=0D19253101:0039504089,8D39=283404101C:003926271E20747677642322480C06,2E1F38=0F1B273303:0039262322271E201D210C0748766465776A,150F382939=202C380814:0039332C2E2D2F152B4644261F1E,0F7019382971637A31=192531010D:0039787989,1F2E2010=101C283404:0039787089,2E1F8A034F206B29=05111D2935:00398B7989,0F200C=131F2B3707:0039077426271F1E20,0F29713852832B632D=14202C3808:0039076A7426271F2048,0F79197029717A382C=0E1A263202:00397C343548,8929=3B0B17232F:003934357B7C89,0F2028=16222E0A3A:0039343589,8D34=16222E3A0A:0039343589,880B=111D293505:0039343589,8805=17233B0B2F:0039343589,882E=101C283404:0039343589,8806=17233B0B2F:00390103040618111A17332C2E262322271E157A7071302F45631F2075,807C2B=0915212D39:00396577647969271E2322,52012E1F2620612D=16222E3A0A:00391A6A15384C4943363F7448,0F0379472B6319=192531010D:00394C786F89,0F2E442035=182430000C:003989,882A=121E2A3606:003989,8816=13191F252B313701070D:003989,8801=0D19310125:003989,880D=0F1B273303:0018112C2E01040607332D292A09270C2322696870302F47023945,382052801C=101C340428:00190F153917701A48,472E1F200334=1F2B370713:00195475667689,5229152E2019=222E3A0A16:004C504089,0F5215470A=3A0A16222E:005C702C2F802B154C78,5A562E1F208A45466319=102834041C:0089,090F1538=131F2B3707:71297C790001062A0F802D,5215705D2F=0E1A263202:7100030170391959152E2D2F2B,0F201F4F75668A3824=030F1B2733:5483846376656419786A,298030201A=2430000C18:5452838479195D00012A0D7B7C2C2E3348156366242526201E,0F71292D=07131F2B37:54528384700001020339482D301571565A363F637566,06292B201F8A29=030F1B2733:54528384036F796A153E65,7129631D=2733030F1B:5452848303152F802C2D,2E1F208A7A700F29710C7D22=33030F1B27:118384155B20272E1F21,0F03380E=0E1A263202:1179302F842627201E,0071292E1F0E=06121E2A36:11177B7C52842C2E5B1F20,060071292F0F0E=101C283404:110F70528475660D7129,012E1F20262A=101C283404:110F03706A795215636626271E,0C012F38062C292B07=020E1A2632:110F0001702C2E7129201F,52060C=0E1A263202:110F00017052792E1F1E,71290D2B2020=293505111D:110F1A6A702C2E1952838453712F6375,45201500011D=101C340428:11037B7C2E2F7129,0F52200B=0E1A263202:11000170792C2E7129,0F52201F01=111D350529:110001527B7C2E75,0F2009=04101C2834:1100010206702D804E2B2620,0F52540D00=131F2B3707:110001392E1F20,0F712932=17232F3B0B:117154528384292C2E302D4E092A0D50407970443D,5680410023=2B3707131F:111879690001020370396A2E2D528384543E637566,0F380D58292000=222E3A0A16:111879076A1A171523221E272024,5229700F1D012E2B0C2F0B=06121E2A36:111817000106702C2E71292A0D33802D302F4E2B44,0F52252029=07131F2B37:11180F000704030D7C684580302F153867534775,70204119=2430000C18:11180F00012A0D70795D7B7C39332D2C2E4E4863664C,064F478A2037=1E2A360612:11180F000152548471702C2E2D4E303348492A156144474C63,8A201F38450618=202C380814:11180F000128032A0D7129302C2E2F2D802B09411F1E20,5284543824=2F3B0B1723:11180F0001020370391952845329712B632E7B7C792D2C8020,385D151E=293505111D:11180F0001020339700D29716375662E1F2620,3815568016=16222E3A0A:11180F000102587B7C5283847971302F804B2B497675,09612E1F201E=232F3B0B17:11180F00010E715229702E79692C2D2B15093954444C66,2F565A806132=131F2B3707:11180F71297052838454792A0D33802D153853201F1E212627,012F56476628=3707131F2B:11180F71297000010604032A0D793969302F33802D636675,201F52565A1E18=1D29350511:11180F5C000102030D332C2E195329711563261F202322,52843A=202C380814:11180370392A0D3329712C2F156375795B5D,450C8A00382E1F20010C=3A0A16222E:11185283847975661271393D692D15565A201E262322,292F060D0C02=30000C1824:111852838470795B302F404533802D152B39201E23221D212726,0F2E1F010D2923=2D39091521:111852838453546319297115030D332B2C,060F8A2E38201F38=0D19253101:111800020D041A796933483E5347446563751F1D212026,010F09150C17=2430000C18:1118000717161A2C2E3371292B56433D6375363F,0F010347208A09=020E1A2632:111800012A0D2C705271292E201F,1538617904=30000C1824:11180001032A0D70795B2C2E302F802D4E152B33714161201F26,520958470A=000C182430:11180001020439332C2E302F2B5844477515634C1F2721,0F520D19267A2971702037=232F3B0B17:111800010206037939695483845D2D2E4E446375661F262120,0F52290D7123=31010D1925:111800010206071979697C67474475664C,0F16298A2014=182430000C:11187129705B79000106032A0D397B6F7C802D2C2B61756627261E0C1D21,0F2E15414732=192531010D:111871545283842979397B7C69152B2A0D33485324251F1D1E26,6B00702F800C201E=1F2B370713:5D0007363F232227261E21,037C0F471F202E=0E1A263202:6526232227201F,880E=111D293505:653989,8806=131F2B3707:363F6526232227201E89,8832=1A2632020E:1A454F548384,881D=121E2A3606:1A38712975,0F201A=0E1A263202:1A162623227954,0001710F290C=0F1B273303:1A16170F13152654,3852204F32=0F1B273303:1A5D453A332C2E2F4B25262322271F201E1D21,000F704723=2F3B0B1723:3950177089,522E1F0F201A=1D29350511:39701117302F713819297566,004551152C2E201D1F34=121E2A3606:393589,881A=15212D3909:393589,882C=182430000C:393589,8825=101C283404:393589,881C=2531010D19:394089,71294709636F7C440D=0D19253101:3948007889,8D38=2430000C18:394889,8811=111D293505:394889,882A=0E1A263202:3907,8807=0D19253101:39343589,8831=101C283404:393489,8801=222E3A0A16:390050404C89,0F528329692018=131F2B3707:39006A26201F,0F520D38580629712B09=380814202C:390001022C2E302F1575804B2D261F20,0D0F0319707D5229717A15=17232F3B0B:3989,8D11=0A16222E3A:181179838454637566,0F5229012007=111D293505:18117915384C,52200E=0C18243000:1811795B032C2E302F802D4163754C27261E1D2120,010D0F29521F29=16222E0A3A:1811795B5466,01202F=192531010D:181179000607040D03302F5283844F3A45512B1533664C47,090F702E208A2B=0B17232F3B:18117900012C2E5B1F20,0F710D52291A=122A36061E:181179190E332C2E2D52637566262322271F20,8D02=0F1B273303:181117332C2E1526232227201F1E3E,38030F522922=142038082C:181170792C2F7129,52201F=121E36062A:18117001061579,71292023=121E2A3606:18117000012C2E7129,522024=3505111D29:18110F3900010203700D3329711563752E1F0C201D,38525D1A=101C283404:18110F197983842E230C271F1E7A70525463,2620291503=111D293505:1811002E1F8384,0F2022=1824000C30:181100012C2E2F1F,0F3821=142038082C:181100012C2E2F1F20,0F5229=14202C3808:181100015B3875,2E2034=15212D3909:181100012A0D2C2E2F2B2D304E447129841F,0F09416138200F=0814202C38:181100012A0D52842953411E20,2E1F0F47152F=131F2B3707:18110001032A0D845B7129302F791533536678,0F208A1F1D33=17232F3B0B:18115452840001712970802D2C2E302F2B2A0D78791F,0F204758610E=0F1B273303:18111A16175B3315262322271F1E201D215D838454433E363F754551,00030F290D=0C18243000:18115C0001702A2C2E2F5283847129795B6375802D154C,1F208A2407=15212D3909:88,262052830D=17232F3B0B:88,8D17=102834041C:88,8D0B=15212D0939:88,8D24=121E2A0636:88,8D09=17232F0B3B:88,8D13=111D293505:1979,3F2F2E45207D37=112935051D:1966583F6589,8831=16222E3A0A:4C4089,880C=0C18243000:4C78,297172380D2A2E0F47484112=16222E3A0A:5C0F1811790070528471291F20,2F0380512514=1C28340410:5C0001020652835B0E03804B2D4E2B752024210C,292E565A36=1A2632020E:5C11180001027170520D2984832B15200C,03802E386333=15212D3909:89,6B34=111D293505:89,8D",
          TIME_YI_JI: "0D28=,2C2E2128=,2C2E0110=,2C2E0C1F=,2C2E7A701B1C=,01022308=,01026D003026=,000106037A702D02=,000106037A702802=,000106037A703131=,000106037A70341B=,000106087A701F0E=,000106087A702E15=,000106087A702C2E0E39=,000106087A702C2E0D2B=,881727=,88032D=,88352F=,882B2F=,882125=,882A22=,880C1E=,880220=,88161A=,882018=,883422=,880113=,880B11=,883315=,882915=,881F17=,88150D=,88122E=,88302A=,88262A=,883A28=,880826=,881C2C=,881905=,882303=,880F09=,88050B=,883701=,882D01=,88060C=,882410=,881A12=,882E0E=,88380E=,881010=,883630=,881834=,880E38=,882232=,882C30=,88043A=,881E0A=,880006=,883208=,880A04=,881400=,882808=,883137=,883B35=,882737=,881D39=,88133B=,880933=,88251D=,882F1B=,881B1F=,88111D=,880719=,88391B=,88212D=,7A702C0B15=,7A70551515=,7A70552D00=,7A7D2C2E1334=382C,000106083528=382C,7A70000106080504=382C7A6C55700F197120,00010608223A=380006082C,01026D0D2C=380006082C,01027A70551D30=380006082C0F71295283,01027A703636=380006082C0F71295283,0102416D1226=380006082C7A706C550F297120,0102251C=380006082C7A6C55700F197120,01026D2300=3800010608,2C2E0324=3800010608,7A702C2E082E=3800010608,7A70552C2E3B34=38000106082C,2F8026330C=38000106082C,2F80267A701622=38000106082C7A70556C0F197120,1904=38000106082C7A6C55700F197120,1514=38000106087A70556C0F197120,2C2E3138=38000106087A70556C0F197120,2C2E0B10=38000106087A6C55700F197120,2C2E2B28=387A6C55700F197120,000106082C2E2E16=38082C,000106037A700E3A=38082C,000106037A703708=38082C6C550F197120,000106037A701B20=38082C6C550F197120,000106037A70111C=38082C6C550F197120,000106037A703A2D=2C38,000106082733=2C38,000106081015=2C38020F71295283,000106083817=2C2920,7A700F03=2C2920,616D1839=2C292070556C100F,00010608161B=2C2920020F7100010608,302B=2C2920556C0F1971,7A701E07=2C2920010F,1B1B=2C2920010670100F00,352B=2C292000010206100F70,082B=2C292000010206100F707A,0C21=2C292000010870556C100F7A,0617=2C29206C0F1971,7A70552807=2C29207A70556C0F197100010206,122F=2C29207A706C55100F1971,1017=2C29207A706C55100F1971,2731=2C20,616D0436=2C2070550F,7A7D01022E12=2C200F71295283,01021831=2C20556C0F1971,7A702912=2C20100F52,01026D1D33=2C807138152952,000106080E31=2C80713815295270556C100F,000106083201=2C80713815295270556C100F7A,000106080327=2C80713815295202100F,000106037A702B2B=2C80713815295202100F,000106037A702801=2C80713815295202100F,000106083639=2C80713815295202100F7A7055,00010608341D=2C807138152952556C100F,000106037A701B23=2C807138152952010F6C55,7A70302D=2C8071381529520102100F7A7055,2231=2C8071381529520102100F7A6C55,1F13=2C80713815295200010206100F20,7A70313B=2C8071381529526C550F,000106037A701A15=2C8071381529527A70550F,000106080219=2C8071381529527A70556C0F19,000106082E0D=2C80713815295208556C100F,000106037A70161F=2C80711529525670556C100F,000106083813=2C80711529525670556C100F,000106082D05=2C807115295256020F7A706C55,2237=2C80711529525602100F,000106081F0D=2C80711529525602100F55,000106037A702627=2C8071152952560102100F7A706C,2C33=2C8071152952560102100F7A706C,0939=2C80711529525601100F7A7055,416D021F=2C80711529525600010206100F70,0E37=2C80711529525600010870556C10,2129=2C8071152952566C550F,7A702519=2C8071152952566C550F19,7A702417=2C8071152952566C55100F19,000106037A70043B=2C8071152952566C55100F19,000106037A700C1B=2C8071152952566C55100F19,7A703B31=2C8071152952566C100F19,7A705500010603172D=2C8071152952567A70550F,416D3A2F=2C8071152952567A70556C100F,1901=2C8071152952567A706C55100F19,1119=2C8071152952567A6C55700F19,1C2B=2C80711529525608556C100F,000106037A701403=2C80711529525608556C100F,000106037A70071D=2C80711529525608100F55,000106037A701908=292C20,7A7D01026D2E0F=292C200102100F7A7055,032C=292C20000608,0102071C=292C206C550F1971,000106037A700E33=292C207A70556C000108,0503=2920550F,7A702C2E0721=2920556C100F,7A702C1225=2920000108556C100F,7A702C2E1F11=2900010870556C100F7A,032C201A11=297A70556C100F,032C200E35=297A70556C100F,032C20000A=70556C0F197120,7A7D3A29=70556C100F2C20,000106081C25=70556C100F2C20,000106082805=70556C100F2C20,000106082F20=70556C100F2C20,00010608150C=70556C100F29522002,7A7D000106033314=70556C100F,00010608032C20122A=70556C08,7A7D000106032415=70100F2C715220,000106081A0D=4B0F2C20,000106037A701902=4B0F2C20,000106080E3B=4B0F20,7A702C000106032E17=0F2C09382920,7A7000010603363B=0F2C093829206C55,000106037A70082C=0F29528320,7A2C71707D01026D0718=0F712952832C20,7A7D01021C26=0F712952832C20,7A7D01026D3918=0F712952832C2038000608,01027A70552126=0F712952832C2010,01021330=0F712952832C207A7055,01021118=0F712952832C207A7055,01023524=0F715220,7A70552C2E3419=20556C0F1971,7A702C2E1D31=2000010206100F,7A702C1E05=0270290F2C207A,00010608212C=0270550F,00010608032C200C23=0270550F,00010608032C203706=0270550F20,000106082C2E2520=0270550F20,7A7D000106032E13=0270550F202C807115295256,000106081620=020F29528320,000106087A2C71707D0112=020F2952832055,7A2C71707D000106030F08=020F20,7A7055000106032A23=020F712952832C20,2521=020F712952832C20,000106082F21=020F712952832C20,000106080003=020F712952832C20,7A700432=020F712952832C2038000106086C,7A701E03=020F712952832C2070556C10,000106081623=020F712952832C2001,2236=020F712952832C2001,000B=020F712952832C2001,7A70552C36=020F712952832C20013800,416D341E=020F712952832C20017055,7A7D0E32=020F712952832C200110,7A7D0329=020F712952832C2001107A706C55,262D=020F712952832C20017A7055,1229=020F712952832C2000010608,122D=020F712952832C2000010608,1011=020F712952832C2000010608,0A0B=020F712952832C2000010608,1F0F=020F712952832C2000010870556C,1A0E=020F712952832C206C55,7A703312=020F712952832C2010,000106037A70172A=020F712952832C2010,7A7055000106033B3B=020F712952832C2010,416D000106037A700B12=020F712952832C20106C55,000106037A700615=020F712952832C207A7055,3203=020F712952832C207A7055,201B=020F712952832C207A706C5510,2023=020F712952832C207A6C7055,2A1B=020F7129528320,000106087A702C2629=020F7129528320,7A702C2E3709=020F7129528320,7A702C000106083A24=020F7129528320,7A70552C2E341A=020F712952832038000106087A70,2C2E1C2D=020F712952832001,7A702C2E0611=020F712952832001,7A702C2E021A=020F712952832001,7A7D2C2E3815=020F71295283200100,7A702C2E3024=020F71295283200110,616D2C2E093B=020F71295283206C55,7A702C2E000106030505=020F71295283206C55,7A702C030C1A=020F71295283207A706C55,000106082C2E3705=020F712952837A706C55,032C201F0C=02550F20,000106037A700508=02550F20,000106037A703029=02550F20,000106087A702C2E3027=02550F202C807115295256,000106037A703526=02100F2C29528320,000106037A70150E=02100F2C29528320,00010608380F=02100F2C29528320,000106083527=02100F2C29528320,7A70000106031C27=02100F2C2955528320,000106081227=02100F2C29555283207A706C,00010608060F=02100F2C29555283207A706C,000106081D34=02100F7020,7A7D000106030F02=02100F7055528315,2F8026000106083920=02100F7055528315,2F802600010608212A=02100F7055528315,000106082A20=02100F7055528315,000106083A26=02100F7055528315,000106080439=02100F7055528315,000106080008=02100F7055528315,000106081B21=02100F7055528315,00010608071B=02100F7055528315,000106080D24=02100F7055528315,000106082C2E2C32=02100F7055528315,000106082C2E2B2C=02100F7055528315,00010608032C201402=02100F7055528315,00010608032C20391C=02100F7055528315,7A7D000106031F10=02100F705552831538,2F8026000106082D06=02100F70555283157A,2F802600010608290D=02100F20,7A702C000106032416=02100F20,616D000106037A702C34=02100F20292C,7A70000106031C2A=02100F528315,7A7055000106032234=02100F528315,7A7055000106032A21=02100F55528315,000106037A703313=02100F55528315,000106037A700509=02100F55528315,000106037A702D03=02100F55528315,000106037A700613=02100F55528315,000106037A702235=02100F55528315,000106037A70391D=02100F55528315,000106037A70100F=02100F55528315,000106087A702C111B=02100F55528315,000106087A702C2E2916=02100F55528315,7A2C71707D000106030430=02100F55528315,7A2C71707D000106033B32=02100F55528315,7A2C71707D000106081903=02100F55528315,7A702C2E000106033A27=02100F55528315,7A702C000106030931=02100F55528315,7A702C000106030C1C=02100F55528315,7A70000106032735=02100F555283152C8071,000106037A700B13=02100F555283152C807138,000106037A701517=02100F555283152C807138,000106037A702917=02100F555283156C,000106037A703136=550F522010,7A2C71707D01022A1E=550F715220,7A702C2E1333=550F715220,7A702C2E000106081405=556C,000106087A702C2E0433=556C,7A70000106083B38=556C0F197120,7A702C2E1E01=556C0F19712001,7A702C2E190B=556C000108,7A70230B=556C000108,7A702C2E1A0F=556C0001082C807115295256,7A701830=556C0008,7A2C71707D01023814=556C100F295220,7A2C71707D03082F=556C100F295220,7A702C0C1D=556C100F295220,7A702C2E00010603021D=556C100F295220,7A70000106031121=556C100F2952202C,7A701835=556C100F2952202C80713815,000106037A703B30=556C100F29522002,000106037A70290C=556C100F29522002,7A70000106030930=556C100F2952200238,000106037A702B27=556C100F2952200102,7A702C2E3812=556C08,000106037A701012=556C08,000106037A701621=556C08,7A702C2E000106033209=556C08,7A702C2E000106032021=556C082C807138152952,000106037A700009=556C082C807138152952,000106037A702A1D=807138152952000170100F,032C200A05=807138152952000170100F,032C20273B=8071381529527A706C550F,032C203423=80711529525600010870556C100F,032C201511=80711529525600010870556C100F,032C20183B=80711529525600010870556C100F,032C203311=010F2C80093829206C55,7A702B29=010F2C80093829206C55,7A70616D3A25=010F2C09382920,7A70550825=010F2C093829207A6C5570,201E=010F09382920,7A702C2E352E=010670100F2C71522000,1C28=010670100F7152207A6C55,2C2E2E11=0106100F7152,7A70032C203205=0106100F71526C,7A70032C202A19=0102290F20,7A702C2E2A1F=010270290F2C207A6C55,2413=010270290F2C207A6C55,0437=010270290F2C207A6C55,0935=010270550F,032C201B18=010270550F20,2B24=010270550F20,2F80261906=010270550F20,2C2E2732=010270550F20,2C2E071A=010270550F20,2C2E3700=010270550F20,7A7D1724=010270550F203800,2F80263921=010270550F202C29,416D290F=010270550F202C807138152952,1619=010270550F202C8071381529527A,3207=010270550F202C80711529525600,0829=010270550F2000,060D=010270550F2000,0001=010270550F2000,2736=010270550F207A,1B1E=010270550F207A,2C2E140B=010270550F207A6C,0114=010270550F7A6C,032C202C3B=010270550F7A6C,032C20201F=0102550F20,7A702C1A13=0102550F20,7A702C3637=0102550F20,7A702C280B=0102550F20,7A702C223B=0102550F20,7A702C032D04=0102100F2C29528320,7A701409=0102100F2C29528320,7A70552307=0102100F2C2952832000,0005=0102100F295283,032C207A700A00=0102100F2955528320,7A2C71707D082D=0102100F2955528320,7A702C2E2809=0102100F295552832000,7A702C2E2B2D=0102100F7055528315,021E=0102100F7055528315,0C20=0102100F7055528315,2F80263420=0102100F7055528315,2F80261510=0102100F7055528315,2F80262E10=0102100F7055528315,2F80262806=0102100F7055528315,2F80263134=0102100F7055528315,2F80261D38=0102100F7055528315,2F8026251A=0102100F7055528315,2F80263A2A=0102100F7055528315,2F80267A7D1120=0102100F7055528315,2F80267A7D0824=0102100F7055528315,2C2E1E00=0102100F7055528315,2C2E7A2F1D=0102100F7055528315,032C200A06=0102100F7055528315,7A7D2C2E1C2E=0102100F70555283153800,2F80261832=0102100F70555283153800,2C2E280A=0102100F70555283153800,2C2E320A=0102100F705552831538007A,2738=0102100F705552831538007A6C,2F80260720=0102100F705552831538007A6C,2F8026032B=0102100F70555283152C292000,1907=0102100F70555283152C292000,3703=0102100F70555283152C292000,2739=0102100F70555283152C29207A,251B=0102100F70555283152C29207A,2B25=0102100F70555283152C29207A6C,1331=0102100F70555283152C207A,0D29=0102100F70555283152C80717A,1B1D=0102100F70555283158071,032C200D2D=0102100F705552831500,1725=0102100F705552831500,352D=0102100F705552831500,0C19=0102100F705552831500,150F=0102100F705552831500,3025=0102100F705552831500,0F07=0102100F705552831500,1E09=0102100F705552831500,251F=0102100F705552831500,010C=0102100F705552831500,2F80261A10=0102100F705552831500,2F80261016=0102100F705552831500,2F80260934=0102100F705552831500,2F80262910=0102100F705552831500,2F80267A7D1A14=0102100F705552831500,2C2E2304=0102100F705552831500,7A7D3421=0102100F7055528315002C2920,212F=0102100F7055528315002C807138,111F=0102100F7055528315002C807138,3135=0102100F7055528315008071,032C200828=0102100F7055528315007A6C,2022=0102100F70555283156C,7A7D140A=0102100F70555283156C,7A7D2C2E2127=0102100F70555283157A,1618=0102100F70555283157A,0B0F=0102100F70555283157A,1836=0102100F70555283157A,172E=0102100F70555283157A,2F8026352A=0102100F70555283157A,2F80262B2E=0102100F70555283157A,2F8026082A=0102100F70555283157A,2F80262306=0102100F70555283157A,2F80263702=0102100F70555283157A,2F80262C38=0102100F70555283157A,2F80261E06=0102100F70555283157A,2F80261B1A=0102100F70555283157A,2F8026032A=0102100F70555283157A,2C2E1F14=0102100F70555283157A,2C2E3810=0102100F70555283157A,2C2E262C=0102100F70555283157A29,032C20201A=0102100F70555283157A00,2F80260A02=0102100F70555283157A00,2F80261838=0102100F70555283157A6C,2F80260E34=0102100F70555283157A6C,2F80260438=0102100F70555283157A6C,2C2E2F1A=0102100F70555283157A6C,2C2E2305=0102100F528315,7A70553525=0102100F5283152C8071,7A70550723=0102100F528315807138,7A7055032C200D2A=0102100F55528315,2F80267A2C71707D3316=0102100F55528315,2F80267A2C71707D1224=0102100F55528315,2F80267A2C71707D212E=0102100F55528315,2F80267A700616=0102100F55528315,2F80267A70380C=0102100F55528315,2F80267A700434=0102100F55528315,2F80267A702A18=0102100F55528315,7A2C71707D2628=0102100F55528315,7A2C71707D100C=0102100F55528315,7A2C71707D2F80261729=0102100F55528315,7A701F15=0102100F55528315,7A70240E=0102100F55528315,7A703632=0102100F55528315,7A701339=0102100F55528315,7A700115=0102100F55528315,7A702C2C37=0102100F55528315,7A702C320B=0102100F55528315,7A702C3206=0102100F55528315,7A702C2E2238=0102100F55528315,616D2F80267A2C71707D3816=0102100F555283153800,2F80267A701406=0102100F555283153800,2F80267A700111=0102100F555283152C8071,7A700501=0102100F555283152C8071,7A70370B=0102100F555283152C807138,7A703B37=0102100F555283152C80713800,7A701C2F=0102100F555283152920,7A702C240F=0102100F555283152920,7A702C0A03=0102100F555283152920,7A702C0221=0102100F55528315292000,7A702C2E3317=0102100F55528315292000,7A702C2E3634=0102100F5552831500,2F80267A2C71707D3028=0102100F5552831500,7A2C71707D111A=0102100F5552831500,7A2C71707D071E=0102100F5552831500,7A2C71707D2913=0102100F5552831500,7A702F19=0102100F5552831500,7A702301=0102100F5552831500,7A702C3919=0102100F5552831500,7A702C3B33=0102100F5552831500,7A702C2E0223=0102100F5552831500,7A702C03032F=0102100F55528315006C,7A702C2E262E=0102100F555283156C,2F80267A70032E=0102100F555283156C,7A2C71707D0F0B=0102100F555283156C,7A701D3B=0102100F555283156C,7A702C2E030116=01100F1571292C20,2F80267A703200=01100F1571292C20,7A7055370A=01100F1571292C2000,7A701B22=01100F1571292C2000,7A701E04=01100F1571292C2000,416D1336=01100F1571292C20007A70556C,391A=01100F1571292C20007A6C7055,1C24=01100F1571292C207A7055,2F80260D2E=01100F15712920,7A702C2E2D0A=01100F15712920,7A702C2E2800=01100F15712920027A7055,2C2E251E=01100F157129207A70556C,2C2E1228=01100F157129207A70556C,416D2C2E050A=01100F5220,7A70550000=01100F5220,616D2624=01100F5220,616D2F80267A702804=01100F5220006C,7A70550F06=01100F52207A70556C,2C2E2F1E=01100F52207A70556C,2C2E1014=01100F527A70556C,032C20161E=01100F712920,7A702C2E0A0A=01100F71522C2920,616D161C=0070100F292C20,01020F04=0006100F7020,7A7D01026D183A=0006100F7020,616D0102201C=0006100F20,7A2C71707D01026D1D37=000170100F292C20,2F18=000170100F292C802038,161D=00014B0F,032C201338=00014B0F2C2002,2F80261728=00014B0F20,2C2E0F0A=00014B0F20,7A2C71707D1833=00014B0F20,7A702C1407=00014B0F20,7A702C1401=0001060838,2C2E1123=0001060838,416D032C202019=000106082C38,2C31=000106082C38,391F=000106082C38,2523=000106082C38,7A70416D1C29=000106082C38020F71295283,3811=000106082C38020F71295283,7A700937=000106082C386C550F197120,7A700117=00010252100F29202C7A706C55,1337=00010206700F202C807138152952,3A2E=00010206100F7020,616D0610=00010206100F20,7A2C71707D0328=00010206100F20,7A700F01=00010206100F20,7A702C3310=00010206100F20,7A702C2E3139=0001100F298020,7A702C2625=00010870556C100F2C20,1909=00010870556C100F2C20,391E=00010870556C100F2C20,2124=00010870556C100F2C20,2F80267A7D0F00=00010870556C100F2C2038,2D09=00010870556C100F2C2002,0500=00010870556C100F2C207A,2C39=00010870556C100F2C207A,2518=00010870556C100F2C207A,0B0C=00010870556C100F2C207A,2F80262911=00010870556C100F7A,032C200007=000108556C100F2C2029,7A700A07=000108556C100F2C2029,7A701332=000108556C100F20,2C2E7A70100D=000108556C100F20,7A702C2E2239=000108556C100F20,7A702C2E0A01=000108556C100F20,7A702C2E380D=0001086C100F2C20,7A70551D36=0001086C100F2C20,7A70552F1F=000108100F70552920,010D=000108100F70552920,616D0507=000108100F705529202C80713815,0B0D=000108100F705529202C8071157A,3133=000108100F7055292002,2309=000108100F7055292002,416D0002=000108100F705529207A,2F80263202=000108100F705529207A,2F80263638=000108100F705529207A,2C2E2A1A=000108100F705529207A38,2F80262414=000108100F705529207A6C,2C2E2E14=000108100F552920,7A2C71707D1404=000108100F552920,7A2C71707D0B17=000108100F552920,7A70330D=000108100F552920,7A702C172F=000108100F552920,7A702C2E3707=000108100F5529206C,616D7A702C2E302E=6C55700F197120,2C2E7A7D0C22=6C55700F197120,7A7D01026D1E02=6C550F297120,000106037A703923=6C550F297120,7A702C2E03230A=6C550F1920,7A2C71707D240C=6C550F19200210,7A2C71707D000106031A16=6C550F197120,000106037A701513=6C550F197120,7A703A2B=6C550F197120,7A701837=6C550F197120,7A702F23=6C550F197120,7A702F22=6C550F197120,7A702D07=6C550F197120,7A702C2E3922=6C550F197120,7A700102093A=6C550F197120,7A70000106031B19=6C550F197120,616D7A70071F=6C550F197120,616D7A702C2E212B=6C550F197120,616D7A702C2E000106032734=6C550F197120292C,000106037A700325=6C550F1971200001020610,7A702C122B=6C550F19712008,000106037A702411=6C100F2952,7A7055032C20010E=100F2C29528320,01023704=100F2C29528320,0102363A=100F292C206C55,000106037A702B26=100F2920,7A2C71707D01026D302C=100F7055528315,01021E08=100F7055528315,01022730=100F7055528315,01021512=100F7055528315,010200352C=100F7055528315,7A7D01026D2F1C=100F7055528315,7A7D01026D0222=100F70555283153800,01026D2412=100F70555283157A,01022230=100F70555283157A,0102060E=100F70555283157A6C,01022C3A=100F70555283157A6C,01026D1F12=100F1571292C20,01026D3B36=100F1571292C20,01026D1516=100F1571292C20,000106037A702302=100F1571292C20,000106037A701D32=100F1571292C20,000106082F8026330E=100F1571292C20,000106086D2A1C=100F1571292C20,7A7001026D313A=100F1571292C20,7A7000010603341C=100F1571292C20,416D7A70000106032B2A=100F1571292C2002,000106037A700326=100F1571292C20556C,000106037A70273A=100F1571292C2000,01026D0722=100F1571292C2000,01026D2E0C=100F1571292C206C55,000106037A701408=100F1571292C207A706C55,01022020=100F1571292C207A706C55,000106081726=100F1571292C207A6C7055,0102290E=100F1571292C207A6C7055,000106080932=100F1571292C207A6C7055,000106080D26=100F52,00010608032C20100E=100F5283153800,01027A70550B16=100F5220,2F8026000106081122=100F5220,6D010200133A=100F5220,01026D1F16=100F5220,000106037A703132=100F5220,000106083B3A=100F5220,000106082522=100F5220,00010608190A=100F5220,000106082C2E021C=100F5220,7A70000106030936=100F52202C,01026D3A2C=100F52206C55,01027A701A0C=100F52206C55,000106037A700E30=100F52206C55,000106037A700A08=100F52207A706C55,000106083204=100F52207A6C5570,01026D0B0E=100F55528315,01027A2C71707D0004=100F55528315,7A2C71707D01026D1D3A=100F55528315,7A2C71707D01026D3418=100F5552831500,7A2C71707D0102201D=100F712920,7A702C2E00010608030E36=100F71522C2920,01023635=100F715229,00010608032C20021B=7A70550F2C715220,1900=7A70550F715220,2C2E0A09=7A70556C,00010608172C=7A70556C,00010608032C200B14=7A70556C,00010608032C202914=7A70556C0F197120,2C2E0938=7A70556C0F197120,000106082C2E111E=7A70556C000108,0502=7A70556C000108,2F80260D2F=7A70556C0001082C807138152952,2D0B=7A70556C0001082C807138152952,3633=7A70556C0001082C807115295256,0C18=7A70556C0008,01020218=7A70556C0008,0102302F=7A70556C100F295220,000106082C35=7A70556C100F295220,000106081E0B=7A70556C100F2952202C807115,3130=7A70556C100F29522002,000106080506=7A70556C100F29522001,2C2E330F=7A70556C100F29522001022C8071,010F=7A70556C100F295220010200,0435=7A70556C100F295280713815,032C200614=7A70556C100F295201,032C20122C=7A70556C100F29520102,032C203B39=7A706C550F297120,0F05=7A706C550F297102,032C200D25=7A706C550F19712001,616D2233=7A706C550F19712000010608,2626=7A6C70550F197120,01021A17=7A6C70550F197120,00010608262F=7A6C70550F1971202C29,000106083529=7A6C70550F19712002,616D000106082D08=7A6C70550F197120103800,0102341F=7A6C55700F197120,2C2E172B=082C38,7A7055000106030D27=082C38,7A70000106030827=08556C100F2C20,000106037A702803=08556C100F2C20,000106037A701013=08556C100F2C20,7A7000010603262B=08556C100F2C20,7A7000010603240D=08556C100F2C20,7A70000106033631=08556C100F2C20,7A70000106030431=08556C100F20,7A702C2E000106031D35=08100F552920,000106037A701335=08100F552920,000106037A700612=08100F55292038,000106037A70",
          SHEN_SHA: [
            "{s.none}",
            "{sn.tianEn}",
            "{sn.mingFei}",
            "{sn.muCang}",
            "{sn.buJiang}",
            "{sn.siXiang}",
            "{sn.mingFeiDui}",
            "{sn.wuHe}",
            "{sn.sanHe}",
            "{sn.chuShen}",
            "{sn.yueDe}",
            "{sn.yueKong}",
            "{sn.yueDeHe}",
            "{sn.yueEn}",
            "{sn.shiYin}",
            "{sn.wuFu}",
            "{sn.shengQi}",
            "{sn.jinKui}",
            "{sn.xiangRi}",
            "{sn.yinDe}",
            "{sn.liuHe}",
            "{sn.yiHou}",
            "{sn.qingLong}",
            "{sn.xuShi}",
            "{sn.mingTang}",
            "{sn.wangRi}",
            "{sn.yaoAn}",
            "{sn.guanRi}",
            "{sn.jiQi}",
            "{sn.fuDe}",
            "{sn.liuYi}",
            "{sn.jinTang}",
            "{sn.baoGuang}",
            "{sn.minRi}",
            "{sn.linRi}",
            "{sn.tianMa}",
            "{sn.jingAn}",
            "{sn.puHu}",
            "{sn.yiMa}",
            "{sn.tianHou}",
            "{sn.yangDe}",
            "{sn.tianXi}",
            "{sn.tianYi}",
            "{sn.siMing}",
            "{sn.shengXin}",
            "{sn.yuYu}",
            "{sn.shouRi}",
            "{sn.shiDe}",
            "{sn.jieShen}",
            "{sn.shiYang}",
            "{sn.tianCang}",
            "{sn.tianWu}",
            "{sn.yuTang}",
            "{sn.fuSheng}",
            "{sn.tianDe}",
            "{sn.tianDeHe}",
            "{sn.tianYuan}",
            "{sn.tianShe}",
            "{sn.tianFu}",
            "{sn.yinShen}",
            "{sn.jieChu}",
            "{sn.wuXu}",
            "{sn.wuLi}",
            "{sn.chongRi}",
            "{sn.fuRi}",
            "{sn.xueZhi}",
            "{sn.tianZei}",
            "{sn.tuFu}",
            "{sn.youHuo}",
            "{sn.baiHu}",
            "{sn.xiaoHao}",
            "{sn.zhiSi}",
            "{sn.heKui}",
            "{sn.jieSha}",
            "{sn.yueSha}",
            "{sn.yueJian}",
            "{sn.wangWang}",
            "{sn.daShi}",
            "{sn.daBai}",
            "{sn.xianChi}",
            "{sn.yanDui}",
            "{sn.zhaoYao}",
            "{sn.jiuKan}",
            "{sn.jiuJiao}",
            "{sn.tianGang}",
            "{sn.siShen}",
            "{sn.yueHai}",
            "{sn.siQi}",
            "{sn.yuePo}",
            "{sn.daHao}",
            "{sn.tianLao}",
            "{sn.yuanWu}",
            "{sn.yueYan}",
            "{sn.yueXu}",
            "{sn.guiJi}",
            "{sn.xiaoShi}",
            "{sn.tianXing}",
            "{sn.zhuQue}",
            "{sn.jiuKong}",
            "{sn.tianLi}",
            "{sn.diHuo}",
            "{sn.fourHit}",
            "{sn.daSha}",
            "{sn.gouChen}",
            "{sn.baZhuan}",
            "{sn.zaiSha}",
            "{sn.tianHuo}",
            "{sn.xueJi}",
            "{sn.tuHu}",
            "{sn.yueXing}",
            "{sn.chuShuiLong}",
            "{sn.diNang}",
            "{sn.baFeng}",
            "{sn.siFei}",
            "{sn.siJi}",
            "{sn.siQiong}",
            "{sn.wuMu}",
            "{sn.yinCuo}",
            "{sn.siHao}",
            "{sn.yangCuo}",
            "{sn.guChen}",
            "{sn.xiaoHui}",
            "{sn.daHui}",
            "{sn.baLong}",
            "{sn.qiNiao}",
            "{sn.jiuHu}",
            "{sn.liuShe}",
            "{sn.tianGou}",
            "{sn.xingHen}",
            "{sn.liaoLi}",
            "{sn.suiBo}",
            "{sn.zhuZhen}",
            "{sn.sanSang}",
            "{sn.sanYin}",
            "{sn.yinDaoChongYang}",
            "{sn.yinWei}",
            "{sn.yinYangJiaoPo}",
            "{sn.yinYangJuCuo}",
            "{sn.yinYangJiChong}",
            "{sn.guiKu}",
            "{sn.danYin}",
            "{sn.jueYin}",
            "{sn.chunYang}",
            "{sn.yangCuoYinChong}",
            "{sn.qiFu}",
            "{sn.chengRi}",
            "{sn.guYang}",
            "{sn.jueYang}",
            "{sn.chunYin}",
            "{sn.daTui}",
            "{sn.siLi}",
            "{sn.yangPoYinChong}"
          ],
          DAY_SHEN_SHA: [
            ";000002300F14156869717A3F;01001617495C40413C425D6A;0209000C041831031906054A5E6B4B5F;033500041A1B032C06054C4D4E60;04002D321C1D1E104F50615152;05111F53546C55433C3E;062E200721220D01566E44;070B2333242F45;08360A2526242F080157583D59;091234080162463C3D5A;0A270728292A5B6364653F79;0B0237130E2B4748727A3E66;0C09020C04300F0314150568696D;0D3504031617495C40413C6F425D6A;0E38183119064A5E6B4B5F;0F001A1B032C064C4D4E60;10002D321C1D1E104F50615152;110B00111F53546C55433C3E;12360A002E200721220D015644;13002333456D;142526242F080157583F3D59;15001234080162463C3D5A;16090004270728292A5B636465;17350204130E032B47483E66;1802300F14156869;19031617495C40413C425D6A;1A1831031906054A5E6B4B5F;1B0B1A1B032C06054C4D4E;1C360A2D321C1D1E104F50615152;1D111F53546C55433C3E;1E2E200721220D01563F44;1F23334573;20090C042526242F080157583D;2135041234080162463C3D5A;22270728292A5B636465;2302130E032B47483E66;2402300F0314150568696E;250B031617495C40413C425D6A;26360A18311906054A5E6B4B5F;271A1B2C06054C4D4E60;282D321C1D1E104F506151523F;29111F53546C55433C3E;2A090C042E200721220D015644;2B350423334567;2C2526242F0857583D59;2D001234080162463C3D5A;2E00270728292A5B63646574;2F0B0002130E032B47483E66;30360A0002300F141505686975;31001617495C40413C425D6A676D;3218311906054A5E6B4B3F675F76;331A1B2C06054C4D4E60;34090C042D321C1D1E104F50615152;353504111F53546C55433C6F3E;362E200721220D5644;3723334567;382526242F08015758703D6759;390B123408016246703C3D5A84;3A360A270728292A5B636465;3B02130E2B47483E66;",
            ";00090002272A536C4C4D4E41717A;0100300F3103233C6151523F66;020004180E032406150543405D;03000C041A1D340617054A5E6B4F50;04002D1B555F;050B112526321C2B3C42654B3E60;060A2E2014100547546246;0712070D161F566A;0822192F0148453D44;092C083301575868695B633C3D;0A0937131E495C6459;0B020721282903727A3F3E5A;0C020427032A05536C4C4D4E416D;0D0C04300F03233C6F61515266;0E38180E24061543405D;0F0B001A1D3406174A5E6B4F5078;100A002D1B555F;1100112526321C2B3C42654B3E60;12002E2014100147546246;130012070D161F566A6D;140922192F080148453D44;152C083301575868695B633C3F3D44;160413031E495C6459;17020C0407212829033E5A;1802272A536C4C4D4E41;190B300F3103233C61515266;1A0A180E032406150543405D;1B1A1D340617014A5E6B4F50;1C2D1B555F;1D112526321C2B3C42654B3E60;1E092E2014100147546246;1F12070D161F56736E6A3F;200422192F080148453D44;210C042C083301575868695B633C3D;22131E495C6459;230B0207212829033E5A;240A0227032A05536C4C4D4E41;25300F31233C61515266;26180E2406150543405D;271A1D340617054A5E6B4F50;28092D1B555F;29112526321C2B3C42654B3F3E60;2A042E2014100147546246;2B0C0412070D161F566A67;2C22192F0848453D44;2D0B002C083301575868695B633C3D85;2E0A0013031E495C6459;2F0002072128293E5A;300002272A05536C4C4D4E4175;3100300F31233C6151526E676D66;3209180E2406150543405D;331A1D340617054A5E6B4F503F76;34042D1B555F;350C04112526321C2B3C6F42654B3E60;362E20141047546246;370B12070D161F566A67;380A22192F08014845703D6744;392C083301575868695B63703C3D74;3A131E495C6459;3B02072128293E5A;",
            ";00000207282931032B717A6E5D59;01000314473C5A;020A000427182526300F1D16062A054F506A;03360B00041A1906055562464066;04002D2C154A5E6B6C733F788B;0512111B0E1E17483C3E;060C2E20321C016869655F;0753544960;08350907210D230810015B63564B3D77;091324081F014C4D4E453C423D;0A2203342F57586461515244;0B02032C4341727A3E;0C0A020407282931032B055D6D59;0D360B040314473C6F5A;0E3827182526300F1D16062A4F506A3F;0F001A19065562464066;10000C2D2C154A5E6B6C86;110012111B0E1E17483C3E;123509002E20321C0168696E655F;13005354495C6D60;1407210D230810015B63564B3D7F;1537130324081F014C4D4E453C423D;160A042203342F57586461515244;17360B0204033343413E;1802072829312B5D3F59;190314473C5A;1A0C27182526300F1D16062A054F506A;1B1A1906055562464066;1C35092D2C154A5E6B6C;1D12111B0E1E17483C3E;1E2E20321C016869655F;1F5354495C60;200A0407210D230810015B63564B3D80;21360B04130324081F014C4D4E453C423D;2222342F5758646151523F44;2302033343413E;24020C072829312B055D59;2514473C5A;26120927182526300F1D16062A054F506A;271A1906055562464066;282D2C154A5E6B6C76;2912111B0E1E17483C3E;2A0A042E20321C016869655F;2B360B045354495C6760;2C07210D2308105B63564B3F3D77;2D00130324081F014C4D4E453C423D;2E000C22342F57586461515244;2F00023343413E;3035090002072829312B05755D59;310014473C676D5A;3227182526300F1D16062A054F506A67;331A1906055562464066;340A042D2C154A5E6B6C;35360B0412111B0E1E17483C6F3E;362E20321C6869653F5F;375354495C6760;380C07210D230810015B6356704B3D677774;391324081F014C4D4E45703C423D;3A350922342F57586461515244;3B023343413E;",
            ";000A00220362463C44;010B00072128291D334F50645D;02360002230605534855423F59;03000212300F24060568695A;0400042E27342A495C403C8C;050C04184A5E6B3E66788D76;06091A1B2B15014C4D4E;07352D321C14175B636151526577;0811130E16080147546C433C6A3D5F;0920070D190801563D60;0A0A032C2F104541;0B0B252631031E1F57584B3E;0C362203056246717B3C3F6D44;0D072128291D334F50645D;0E020423065348554259;0F00020C0412300F240668696E5A;1009002E12342A495C403C;113500184A5E6B3E66;12001A1B2B15014C4D4E;13002D321C14175B63615152656D77;140A11130E0316080147546C433C6F6A3D5F;150B20070D03190801563D60;1636032C2F104541733F;17252631031E1F5758727B4B3E;1804220362463C44;190C04072128291D334F50645D;1A09022306055348554259;1B3502120D0F24060568695A;1C2E27342A495C403C;1D184A5E6B3E66;1E0A381A1B2B15014C4D4E;1F0B2D321C14175B63615152657F;20363711130E0316080147546C433C6A3F3D5F;2120070D03190801563D60;2204032C2F104541;230C042526311E1F57584B3E;2409220562463C44;2535072128291D334F50645D;26022306055348554259;270212300F24060568695A;280A2E27342A495C403C6F;290B184A5E6B3E66;2A361A1B2B15014C4D4E3F81;2B2D321C14175B6361515265678074;2C0411130E03160847546C433C6A3D5F;2D000C0420070D190801566E3D60;2E09002C2F104541;2F35002526311E1F57584B3E;300022056246703C44;3100072128291D334F50645D676D;320A02230605534855426759;330B02120D0F2406056869755A;34362E27342A495C403C3F;35184A5E6B3E6676;36041A1B2B154C4D4E81;370C042D321C14175B6361515265677774;380911130E16080147546C433C6A3D675F;393520070D190801563D60;3A2C2F104541;3B2526311E1F5758704B3E87;",
            ";00001D2F10575868694F503C;0100122B1F495C5564;0209000207222829140605655D44;03000216063305474C4D4E51526A4B3F;04000C042E300F193C6159;0504182C43403E5A;06271A1E2A014A5E6B6C5B6342;070B2D1B1366;080A112526321C0815013C3D;0920032308170153546246413D;0A07210D310324565F;0B0E033448453E60;0C091D2F1005575868694F50717B3C6D;0D122B1F495C553F;0E020C04072228291406655D44;0F000204160633474C4D4E51526A4B;10002E300F193C6159;110B00182C43403E5A;120A00271A1E2A014A5E6B6C5B6342;13002D1B13036D66;14112526321C030815013C6F3D;1520032308170153546246413D;160907210D31032456735F;170E344845727B3F3E60;180C041D2F10575868694F503C;1904122B1F495C5564;1A0207222829140605655D44;1B0B0216063305474C4D4E51526A4B;1C0A2E300F193C6159;1D182C43403E5A;1E38271A1E2A014A5E6B6C5B6342;1F2D1B130366;2009112526321C030815013C3D;21202308170153546246413F3D;220C0407210D3103565F;23040E3448453E60;241D2F1005575868694F503C;250B122B1F495C5564;260A0207222829140605655D44;270216063305474C4D4E51526A4B;282E300F193C6F616E59;29182C43403E5A;2A09271A1E2A014A5E6B6C5B63427988;2B372D1B133F6766;2C0C04112526321C0308153C3D;2D0004202308170153546246413D;2E0007210D3124565F;2F0B000E3448453E60;300A001D2F1005575868694F50703C89;3100122B1F495C5564676D;320207222829140605655D6744;330216063305474C4D4E7551526A4B;34092E300F193C6159;35182C43403F3E5A;360904271A1E2A4A5E6B6C5B634278;37042D1B136766;38112526321C0815013C3D67;390B202308170153546246413D;3A0A07210D3124566E5F;3B0E03344845703E60;",
            ";003509001E2F554C4D4E453C51525D5F;010057586C646160;0200020E06100543;0300020721282923061F0565;0400042E2224533C7344;05360B04182526300F34335B633F3E74;060A1A13016246404B59;070C2D2B4A5E6B5A;0827111B0314082A0148413C3D;0920321C310316080148413C3D;0A35090319154754495C42;0B12070D1D2C174F50563E;0C1E2F05554C4D4E45717B3C51525D6D5F;0D57586C646160;0E02040E061043;0F360B0002040721282923061F653F;100A002E2224533C44;11000C182526300F34335B633E;12001A1303016246404B59;13002D032B4A5E6B6D5A;14350927111B0314082A0148413C6F3D;1520321C310316080168696A3D66;1619154754495C426E;1712070D1D2C174F5056727B3E;18041E2F554C4D4E453C51525D5F;19360B0457586C64613F60;1A0A020E06100543;1B020C0721282923061F0565;1C2E2224533C44;1D182526300F34335B633E;1E3509381A1303016246404B59;1F2D032B4A5E6B5A;2027111B14082A0148413C3D;2120321C3116080168696A3D66;22040319154754495C42;23360B0412070D1D2C174F50563F3E;240A1E2F05554C4D4E453C51525D5F;250C57586C646160;26020E06100543;27020721282923061F0565;2835092E2224533C6F44;29182526300F34335B633E;2A1A13016246404B5982;2B2D2B4A5E6B675A76;2C0427111B0314082A48413C3D;2D360B000420321C3116080168696A3F3D66;2E0A0019154754495C42;2F000C12070D1D2C174F50563E;30001E2F05554C4D4E45703C51525D5F;310057586C6461676D608E;323509020E0610054367;33020721282923061F057565;342E2224533C6E44;35182526300F34335B633E7974;3637041A13036246404B5982;37360B042D2B4A5E6B3F675A76;380A27111B14082A0148413C3D67;390C20321C3116080168696A3D66;3A0319154754495C42;3B12070D1D2C174F5056703E;",
            ";0000302007210D341556;01000217455D;020A0025262B2F060557586C5F;030B001406056246603C8F;0436000207282916105B6364656A;0537130E191F47483E;0622300F2C0168693F44;07021E33495C40413C;08090C04184A5E423D59;093504121A1B0308014C4D4E51524B3D5A;0A02272D321C1D232A4F507E61;0B1124535455433E66;0C0A2E2007210D341505566D;0D0B0217455D;0E3625262B2F0657586C;0F00140662463C4260;10000207282916105B6364656A3F79;1100130E191F47483E;1209350C0422300F032C01686944;1335000204031E33495C40413C6D;1418310308014A5E6B3D59;15121A1B0308014C4D4E51524B3D5A;160A02272D321C1D232A4F507E61;170B1124535455433C6F6E3E66;18362E2007210D341556;190217455D;1A25262B060557586C3F5F;1B14060562463C4260;1C09020C0407282916105B6364656A;1D3504130E03191F47483E;1E22300F032C01686944;1F02031E495C40413C;200A183108014A5E6B3D59;210B121A1B08014C4D4E51524B3D5A;223602272D321C1D232A4F507E61;231124535455433C3E66;242E2007210D34150556717C3F;25021745735D;26090C0425262B2F060557586C5F;27350414060562463C4260;280207282916105B6364656A74;29130E03191F47483E;2A0A22300F2C01686944;2B0B021E33495C40413C6F67;2C36381831034A5E6B3D59;2D00121A1B08014C4D4E51524B3D5A;2E0002272D321C1D232A4F507E613F;2F00112453545543727C3C3E66;3009000C042E2007210D34150556;313500020417455D676D;3225262B2F060557586C70675F;331406056246703C426084;340A0207282916105B6364656A;350B130E191F47486E3E;363622300F032C7544;37021E33495C40413C67;38183108014A5E6B3F3D675976;39121A1B08014C4D4E51524B3D5A;3A09020C04272D321C1D232A4F507E61;3B35041124535455433C3E66;",
            ";000A002E27202C2A475462464B;010B0002070D1E5666;02002F06150548456E5D;0300061705575868695B633C;040002130323495C645F;0507212829249060;0609341001534C4D4E415152;070212300F31031F3C61423F;080418220E032B080143403D44;090C041A1D14080833014A5E6B6C4F503D;0A0A022D1B16556A59;0B0B112526321C193C653E5A;0C2E27202C2A05475462464B6D;0D02070D1E5666;0E2F061548455D;0F000617575868695B633C85;10090002371323495C645F;11000721282903243F3E60;12000403341001534C4D4E415152;1300020C0412300F31031F3C61426D;140A18220E032B080143403D44;150B1A1D140833014A5E6B6C4F503D;16022D1B16556A59;17112526321C193C6F653E5A;182E27202C2A475462464B;1902070D1E5666;1A092F06150548455D;1B061705575868695B633C3F79;1C0204130323495C645F;1D0C040721282903243E60;1E0A03341001534C4D4E415152;1F0B0227300F311F3C6142;2018220E2B080143406E3D44;211A1D140833014A5E6B6C4F503D;22022D1B16556A59;23112526321C193C653E5A;24092E27202C2A0547546246717C4B;2502070D1E56733F66;26042F06150548455D;270C04061705575868695B633C;280A02130323495C645F;290B07212829243E60;2A341001534C4D4E415152;2B0212300F311F3C6F614267;2C3818220E032B0843403D44;2D001A1D140833014A5E6B5B4F503D78;2E0900022D1B16556A59;2F00112526321C19727C3C653F3E5A;3000042E27202C2A05475462464B;3100020C04070D1E56676D66;320A2F0615054845705D67;330B061705575868695B63703C74;34021323495C645F;3507212829243E60;36033410534C4D4E41755152;370212300F311F3C614267;380918220E2B080143403D6744;391A1D140833014A5E6B6C4F503F3D76;3A02042D1B16556A59;3B0C04112526321C193C653E5A;",
            ";00002E20391C246869655D59;010002345354495C5A;023509002707210D062A055B6356515277;0300132B06054C4D4E453C66;04000203142F1557586473614B3F;0512161743416A3E;060C072829310319015F;07360B02032C476C3C6E60;080A04182526300F1D1E0810014F503D;09041A081F01556246403D;0A022D224A5E6B4486;0B111B0E2333483C423E;0C35092E20321C24056869655D6D59;0D02345354495C5A;0E2707210D062A5B635651523F77;0F00132B064C4D4E453C66;1000020C03142F15575864614B;11360B001203161743416A3E;120A0004072829310319015F;13000204032C476C3C6D60;14182526300F1D1E0810014F503D;151A081F01556246403D;163509022D224A5E6B44;17111B0E2333483C6F423E;182E20321C246869655D3F59;1902345354495C5A;1A0C2707210D062A055B635651527F;1B360B3713032B06054C4D4E453C66;1C0A020403142F15575864614B;1D041203161743416A3E;1E0728293119015F;1F022C476C3C60;203509182526300F1D1E08104F503D;211A081F01556246403D;22022D224A5E6B3F447891;23111B0E2333483C423E;240C2E20321C24056869717C655D59;25360B021C5354495C6E5A;260A042707210D062A055B6356515280;270413032B06054C4D4E453C66;2802142F15575864614B;2912161743416A3E;2A35090728293119015F;2B022C476C3C6F6760;2C38182526300F1D1E08104F503F3D;2D001A081F01556246403D;2E0002092D224A5E6B4476;2F360B00111B0E233348727C3C423E;300A00042E20321C24056869655D59;31000204345354495C676D5A;322707210D062A055B6356705152677774;33132B06054C4D4E45703C66;34350902142F15575864614B;3512161743416A3E;36072829310319753F5F;37022C476C3C6760;380C182526300F1D1E0810014F503D67;39360B1A081F01556246403D;3A0A02042D224A5E6B44;3B04111B0E2333483C423E;",
            ";00090038041A221B194C4D4E44;0135000C042D321C2C335B6361655D77;02002E11130E1E06054754433C59;03001220070D0605565A;0400272F2A454142;050B252631032357583E66;06360A0324150162463C;07072128291D34174F50644B;080208015348553F3D5F;0902300F2B080168693D60;0A09041410495C403C6F;0B35090418161F4A5E6B6C5152403E;0C1A221B19054C4D4E6D44;0D2D321C2C335B6361655D77;0E2E11130E1E064754433C6E59;0F0B351220070D0306565A;10360A0027032F2A454142;1100252631032357583E66;12000324150162463C3F;1300072128291D34174F50644B6D;1409020408015348553D5F;1535020C04300F2B080168693D60;161410495C403C;1718161F4A5E6B6C51526A3E;181A221B194C4D4E4481;190B0A2E11130E031E06054754433C59;1A360A2E11130E031E06054754433C59;1B1220070D030605565A;1C27032F2A454173423F;1D252631032357583E66;1E090424150162463C;1F350C04072128291D34174F50644B;200208015348553D5F;2102300F2B080168693D60;221410495C403C92;230B18161F4A5E6B6C51526A3E7893;24360A1A221B19054C4D4E44;252D321C2C335B6361655D7F;26372E11130E031E06054754433C3F59;271220070D030605565A;280904272F2A454142;29350C042526312357583E66;2A2415016246703C;2B072128291D34174F50644B67;2C02085348556E3D5F;2D090002300F2B080168693D60;2E360A001410495C403C;2F0018161F4A5E6B6C51526A3E;30001A221B19054C4D4E717D3F4481;31002D321C2C335B6361655D676D8074;3209042E11130E1E06054754433C6F6759;33350C042720070D0605565A;34272F2A454142;35252631235758703E6687;36241562463C;370B072128291D34174F50644B67;38360A023A015348553D675F;3902300F2B08016869753D60;3A1410495C403C3F;3B18161F4A5E6B6C727D51526A3E76;",
            ";0000380C041A23104A5E6B5B63;010004122D1B13241F838A;020A002E11252622321C3406053C5D44;030B00200306330553544641;040007210D312B5659;050E031448453E5A;060E1D162F2A01575868694F503C6A;0719495C556466;0809020728292C081501515242653D;09021E081701474C4D4E3F3D;0A0C04300F3C6F614B5F;0B041843403E60;0C0A1A2310054A5E6B5B636D;0D0B122D1B1303241F838A94;0E2E11252622321C34063C5D44;0F002003063353546C624641;100007210D31032B5659;11000E031448453E5A;120900271D162F2A01575868694F503C6A;130019495C55643F6D66;14020C040728292C081501515242653D;1502041E081701474C4D4E3D;160A300F3C614B5F;170B1843403E60;181A23104A456B5B6378;19122D1B1303241F9583;1A2E11252622321C033406053C5D44;1B200306330553546C6246416E;1C0907210D31032B567359;1D0E1448453F3E5A;1E0C04271D163B2A01575868694F503C6A;1F0419495C556466;200A020728292C081501515242653D;210B021E081701474C4D4E3D;22300F3C614B5F;231843403E60;241A2310054A5E425B63;25122D1B1303241F;26092E11252622321C033406053C5D44;272006330553546C6246413F;280C0407210D312B5659;29040E1448453E5A;2A0A271D162F2A01575868694F50703C6A89;2B0B19495C55646766;2C020728292C0815515242653D;2D00021E081701474C4D4E3D;2E00300F3C614B5F;2F001843403E60;3009001A2310054A5E6B5B63717D7988;310037122D1B13241F3F676D;320C042E11252622321C3406053C6F5D6744;33042006330553546C624641;340A07210D312B5659;350B0E03144845703E5A;36271D162F2A575868694F503C6A;3719495C55646766;38020728292C081501515242653D67;39021E081701474C4D4E756E3D;3A09300F3C614B5F;3B184340727D3F3E60;",
            ";000A003837041A1316624640425D6A5F;01360B00042D194A5E6B4B60;020009111B032C06100548413C;030020321C310310061F056869;0400224754495C7344;05070D1D334F505651523F3E;063509232F01554C4D4E453C59;070C24575864615A;0802270E34082A01433D;09020721282908016E653D66;0A0A042B15536C3C6F;0B360B0412182526300F14175B633E;0C1A13031605624640425D6A6D5F;0D2D03194A5E6B4B60;0E2E111B33061048413C;0F0020321C31031E061F68693F;1035090022034754495C44;11000C070D1D334F505651523E;1200232F01554C4D4E453C59;130024575864616D5A;140A0204270E0F082A01433D;15360B0204072128290801653D66;162B15536C3C;17121825260D0F14175B633E;181A1316624640425D6A5F82;192D03194A5E6B4B3F60;1A35092E111B032C061048413C;1B0C20321C31031E061F056869;1C224754495C44;1D07121D334F505651523E;1E0A04232F01554C4D4E453C59;1F360B0424575864615A;2002270E34082A01433D;2102072128290801653D66;222B15536C3C;2312182526300F14175B633F3E;2435091A13031605624640425D6A5F;250C2D03194A5E6B4B60;262E111B2C06100548413C;2720321C311E061F056869;280A04224746495C44;29360B04070D1D334F505651523E;2A232F01554C4D4E45703C59;2B2457586461675A96;2C02270E34082A433D;2D0002072128290801653F3D66;2E3509002B15536C3C;2F000C12182526300F14175B633E;30001A1316624640717D425D6A5F82;31002D194A5E6B4B676D6076;320A042E111B2C06100548413C6F67;33360B0420321C311E061F0568696E;3422034754495C44;35070D1D334F50567051523E;36232F554C4D4E453C59;3724575864613F675A;38350902270E34082A01433D67;39020C07212829080175653D66;3A2B15536C3C;3B12182526300F14175B63727D3E7974;"
          ],
          getTimeZhiIndex: function(s) {
            if (!s)
              return 0;
            s.length > 5 && (s = s.substring(0, 5));
            for (var n = 1, t = 1; t < 22; t += 2) {
              if (s >= (t < 10 ? "0" : "") + t + ":00" && s <= (t + 1 < 10 ? "0" : "") + (t + 1) + ":59")
                return n;
              n++;
            }
            return 0;
          },
          convertTime: function(s) {
            return this.ZHI[this.getTimeZhiIndex(s) + 1];
          },
          getJiaZiIndex: function(s) {
            return this.index(s, this.JIA_ZI, 0);
          },
          hex: function(s) {
            var n = s.toString(16);
            return n.length < 2 && (n = "0" + n), n.toUpperCase();
          },
          getDayYi: function(s, n) {
            for (var t = [], i = this.hex(this.getJiaZiIndex(n)), u = this.hex(this.getJiaZiIndex(s)), g = this.DAY_YI_JI, d = g.indexOf(i + "="); d > -1; ) {
              g = g.substring(d + 3);
              var f = g;
              f.indexOf("=") > -1 && (f = f.substring(0, f.indexOf("=") - 2));
              var S = !1, l = f.substring(0, f.indexOf(":")), E, D;
              for (E = 0, D = l.length; E < D; E += 2)
                if (l.substring(E, E + 2) === u) {
                  S = !0;
                  break;
                }
              if (S) {
                var A = f.substring(f.indexOf(":") + 1);
                for (A = A.substring(0, A.indexOf(",")), E = 0, D = A.length; E < D; E += 2)
                  t.push(this.YI_JI[parseInt(A.substring(E, E + 2), 16)]);
                break;
              }
              d = g.indexOf(i + "=");
            }
            return t.length < 1 && t.push(this.SHEN_SHA[0]), t;
          },
          getDayJi: function(s, n) {
            for (var t = [], i = this.hex(this.getJiaZiIndex(n)), u = this.hex(this.getJiaZiIndex(s)), g = this.DAY_YI_JI, d = g.indexOf(i + "="); d > -1; ) {
              g = g.substring(d + 3);
              var f = g;
              f.indexOf("=") > -1 && (f = f.substring(0, f.indexOf("=") - 2));
              var S = !1, l = f.substring(0, f.indexOf(":")), E, D;
              for (E = 0, D = l.length; E < D; E += 2)
                if (l.substring(E, E + 2) === u) {
                  S = !0;
                  break;
                }
              if (S) {
                var A = f.substring(f.indexOf(",") + 1);
                for (E = 0, D = A.length; E < D; E += 2)
                  t.push(this.YI_JI[parseInt(A.substring(E, E + 2), 16)]);
                break;
              }
              d = g.indexOf(i + "=");
            }
            return t.length < 1 && t.push(this.SHEN_SHA[0]), t;
          },
          getDayJiShen: function(s, n) {
            var t = [], i = s - 2;
            i < 0 && (i += 12);
            var u = this.getJiaZiIndex(n).toString(16).toUpperCase();
            u.length < 2 && (u = "0" + u);
            var g = new RegExp(";" + u + "(.[^;]*)", "g").exec(this.DAY_SHEN_SHA[i]);
            if (g)
              for (var d = g[1], f = 0, S = d.length; f < S; f += 2) {
                var l = parseInt(d.substring(f, f + 2), 16);
                l < 60 && t.push(this.SHEN_SHA[l + 1]);
              }
            return t.length < 1 && t.push(this.SHEN_SHA[0]), t;
          },
          getDayXiongSha: function(s, n) {
            var t = [], i = s - 2;
            i < 0 && (i += 12);
            var u = this.getJiaZiIndex(n).toString(16).toUpperCase();
            u.length < 2 && (u = "0" + u);
            var g = new RegExp(";" + u + "(.[^;]*)", "g").exec(this.DAY_SHEN_SHA[i]);
            if (g)
              for (var d = g[1], f = 0, S = d.length; f < S; f += 2) {
                var l = parseInt(d.substring(f, f + 2), 16);
                l >= 60 && t.push(this.SHEN_SHA[l + 1]);
              }
            return t.length < 1 && t.push(this.SHEN_SHA[0]), t;
          },
          getTimeYi: function(s, n) {
            var t = [], i = this.hex(this.getJiaZiIndex(s)), u = this.hex(this.getJiaZiIndex(n)), g = this.TIME_YI_JI.indexOf(i + u + "=");
            if (g > -1) {
              var d = this.TIME_YI_JI.substring(g + 5);
              d.indexOf("=") > -1 && (d = d.substring(0, d.indexOf("=") - 4));
              for (var f = d.substring(0, d.indexOf(",")), S = 0, l = f.length; S < l; S += 2)
                t.push(this.YI_JI[parseInt(f.substring(S, S + 2), 16)]);
            }
            return t.length < 1 && t.push(this.SHEN_SHA[0]), t;
          },
          getTimeJi: function(s, n) {
            var t = [], i = this.hex(this.getJiaZiIndex(s)), u = this.hex(this.getJiaZiIndex(n)), g = this.TIME_YI_JI.indexOf(i + u + "=");
            if (g > -1) {
              var d = this.TIME_YI_JI.substring(g + 5);
              d.indexOf("=") > -1 && (d = d.substring(0, d.indexOf("=") - 4));
              for (var f = d.substring(d.indexOf(",") + 1), S = 0, l = f.length; S < l; S += 2)
                t.push(this.YI_JI[parseInt(f.substring(S, S + 2), 16)]);
            }
            return t.length < 1 && t.push(this.SHEN_SHA[0]), t;
          },
          getXunIndex: function(s) {
            var n = this.find(s, this.GAN).index - this.find(s, this.ZHI).index;
            return n < 0 && (n += 12), Math.floor(n / 2);
          },
          getXun: function(s) {
            return this.XUN[this.getXunIndex(s)];
          },
          getXunKong: function(s) {
            return this.XUN_KONG[this.getXunIndex(s)];
          },
          index: function(s, n, t) {
            for (var i = 0, u = n.length; i < u; i++)
              if (n[i] === s)
                return i + t;
            return -1;
          },
          find: function(s, n) {
            for (var t = 0, i = n.length; t < i; t++) {
              var u = n[t];
              if (!(u.length < 1) && s.indexOf(u) > -1)
                return {
                  index: t,
                  value: u
                };
            }
            return null;
          }
        };
      })(), Q = /* @__PURE__ */ (function(s) {
        var n = 18, t = 48, i = "~", u = s, g = "200112290020020101200112300020020101200201010120020101200201020120020101200201030120020101200202091020020212200202101020020212200202121120020212200202131120020212200202141120020212200202151120020212200202161120020212200202171120020212200202181120020212200204273020020501200204283020020501200205013120020501200205023120020501200205033120020501200205043120020501200205053120020501200205063120020501200205073120020501200209286020021001200209296020021001200210016120021001200210026120021001200210036120021001200210046120021001200210056120021001200210066120021001200210076120021001200301010120030101200302011120030201200302021120030201200302031120030201200302041120030201200302051120030201200302061120030201200302071120030201200302081020030201200302091020030201200304263020030501200304273020030501200305013120030501200305023120030501200305033120030501200305043120030501200305053120030501200305063120030501200305073120030501200309276020031001200309286020031001200310016120031001200310026120031001200310036120031001200310046120031001200310056120031001200310066120031001200310076120031001200401010120040101200401171020040122200401181020040122200401221120040122200401231120040122200401241120040122200401251120040122200401261120040122200401271120040122200401281120040122200405013120040501200405023120040501200405033120040501200405043120040501200405053120040501200405063120040501200405073120040501200405083020040501200405093020040501200410016120041001200410026120041001200410036120041001200410046120041001200410056120041001200410066120041001200410076120041001200410096020041001200410106020041001200501010120050101200501020120050101200501030120050101200502051020050209200502061020050209200502091120050209200502101120050209200502111120050209200502121120050209200502131120050209200502141120050209200502151120050209200504303020050501200505013120050501200505023120050501200505033120050501200505043120050501200505053120050501200505063120050501200505073120050501200505083020050501200510016120051001200510026120051001200510036120051001200510046120051001200510056120051001200510066120051001200510076120051001200510086020051001200510096020051001200512310020060101200601010120060101200601020120060101200601030120060101200601281020060129200601291120060129200601301120060129200601311120060129200602011120060129200602021120060129200602031120060129200602041120060129200602051020060129200604293020060501200604303020060501200605013120060501200605023120060501200605033120060501200605043120060501200605053120060501200605063120060501200605073120060501200609306020061001200610016120061001200610026120061001200610036120061001200610046120061001200610056120061001200610066120061001200610076120061001200610086020061001200612300020070101200612310020070101200701010120070101200701020120070101200701030120070101200702171020070218200702181120070218200702191120070218200702201120070218200702211120070218200702221120070218200702231120070218200702241120070218200702251020070218200704283020070501200704293020070501200705013120070501200705023120070501200705033120070501200705043120070501200705053120070501200705063120070501200705073120070501200709296020071001200709306020071001200710016120071001200710026120071001200710036120071001200710046120071001200710056120071001200710066120071001200710076120071001200712290020080101200712300120080101200712310120080101200801010120080101200802021020080206200802031020080206200802061120080206200802071120080206200802081120080206200802091120080206200802101120080206200802111120080206200802121120080206200804042120080404200804052120080404200804062120080404200805013120080501200805023120080501200805033120080501200805043020080501200806074120080608200806084120080608200806094120080608200809135120080914200809145120080914200809155120080914200809276020081001200809286020081001200809296120081001200809306120081001200810016120081001200810026120081001200810036120081001200810046120081001200810056120081001200901010120090101200901020120090101200901030120090101200901040020090101200901241020090125200901251120090125200901261120090125200901271120090125200901281120090125200901291120090125200901301120090125200901311120090125200902011020090125200904042120090404200904052120090404200904062120090404200905013120090501200905023120090501200905033120090501200905284120090528200905294120090528200905304120090528200905314020090528200909276020091001200910016120091001200910026120091001200910036120091001200910046120091001200910055120091003200910065120091003200910075120091003200910085120091003200910105020091003201001010120100101201001020120100101201001030120100101201002131120100213201002141120100213201002151120100213201002161120100213201002171120100213201002181120100213201002191120100213201002201020100213201002211020100213201004032120100405201004042120100405201004052120100405201005013120100501201005023120100501201005033120100501201006124020100616201006134020100616201006144120100616201006154120100616201006164120100616201009195020100922201009225120100922201009235120100922201009245120100922201009255020100922201009266020101001201010016120101001201010026120101001201010036120101001201010046120101001201010056120101001201010066120101001201010076120101001201010096020101001201101010120110101201101020120110101201101030120110101201101301020110203201102021120110203201102031120110203201102041120110203201102051120110203201102061120110203201102071120110203201102081120110203201102121020110203201104022020110405201104032120110405201104042120110405201104052120110405201104303120110501201105013120110501201105023120110501201106044120110606201106054120110606201106064120110606201109105120110912201109115120110912201109125120110912201110016120111001201110026120111001201110036120111001201110046120111001201110056120111001201110066120111001201110076120111001201110086020111001201110096020111001201112310020120101201201010120120101201201020120120101201201030120120101201201211020120123201201221120120123201201231120120123201201241120120123201201251120120123201201261120120123201201271120120123201201281120120123201201291020120123201203312020120404201204012020120404201204022120120404201204032120120404201204042120120404201204283020120501201204293120120501201204303120120501201205013120120501201205023020120501201206224120120623201206234120120623201206244120120623201209295020120930201209305120120930201210016120121001201210026120121001201210036120121001201210046120121001201210056120121001201210066120121001201210076120121001201210086020121001201301010120130101201301020120130101201301030120130101201301050020130101201301060020130101201302091120130210201302101120130210201302111120130210201302121120130210201302131120130210201302141120130210201302151120130210201302161020130210201302171020130210201304042120130404201304052120130404201304062120130404201304273020130501201304283020130501201304293120130501201304303120130501201305013120130501201306084020130612201306094020130612201306104120130612201306114120130612201306124120130612201309195120130919201309205120130919201309215120130919201309225020130919201309296020131001201310016120131001201310026120131001201310036120131001201310046120131001201310056120131001201310066120131001201310076120131001201401010120140101201401261020140131201401311120140131201402011120140131201402021120140131201402031120140131201402041120140131201402051120140131201402061120140131201402081020140131201404052120140405201404062120140405201404072120140405201405013120140501201405023120140501201405033120140501201405043020140501201405314120140602201406014120140602201406024120140602201409065120140908201409075120140908201409085120140908201409286020141001201410016120141001201410026120141001201410036120141001201410046120141001201410056120141001201410066120141001201410076120141001201410116020141001201501010120150101201501020120150101201501030120150101201501040020150101201502151020150219201502181120150219201502191120150219201502201120150219201502211120150219201502221120150219201502231120150219201502241120150219201502281020150219201504042120150405201504052120150405201504062120150405201505013120150501201505023120150501201505033120150501201506204120150620201506214120150620201506224120150620201509038120150903201509048120150903201509058120150903201509068020150903201509265120150927201509275120150927201510016120151001201510026120151001201510036120151001201510046120151001201510056120151001201510066120151001201510076120151001201510106020151001201601010120160101201601020120160101201601030120160101201602061020160208201602071120160208201602081120160208201602091120160208201602101120160208201602111120160208201602121120160208201602131120160208201602141020160208201604022120160404201604032120160404201604042120160404201604303120160501201605013120160501201605023120160501201606094120160609201606104120160609201606114120160609201606124020160609201609155120160915201609165120160915201609175120160915201609185020160915201610016120161001201610026120161001201610036120161001201610046120161001201610056120161001201610066120161001201610076120161001201610086020161001201610096020161001201612310120170101201701010120170101201701020120170101201701221020170128201701271120170128201701281120170128201701291120170128201701301120170128201701311120170128201702011120170128201702021120170128201702041020170128201704012020170404201704022120170404201704032120170404201704042120170404201704293120170501201704303120170501201705013120170501201705274020170530201705284120170530201705294120170530201705304120170530201709306020171001201710016120171001201710026120171001201710036120171001201710045120171004201710056120171001201710066120171001201710076120171001201710086120171001201712300120180101201712310120180101201801010120180101201802111020180216201802151120180216201802161120180216201802171120180216201802181120180216201802191120180216201802201120180216201802211120180216201802241020180216201804052120180405201804062120180405201804072120180405201804082020180405201804283020180501201804293120180501201804303120180501201805013120180501201806164120180618201806174120180618201806184120180618201809225120180924201809235120180924201809245120180924201809296020181001201809306020181001201810016120181001201810026120181001201810036120181001201810046120181001201810056120181001201810066120181001201810076120181001201812290020190101201812300120190101201812310120190101201901010120190101201902021020190205201902031020190205201902041120190205201902051120190205201902061120190205201902071120190205201902081120190205201902091120190205201902101120190205201904052120190405201904062120190405201904072120190405201904283020190501201905013120190501201905023120190501201905033120190501201905043120190501201905053020190501201906074120190607201906084120190607201906094120190607201909135120190913201909145120190913201909155120190913201909296020191001201910016120191001201910026120191001201910036120191001201910046120191001201910056120191001201910066120191001201910076120191001201910126020191001202001010120200101202001191020200125202001241120200125202001251120200125202001261120200125202001271120200125202001281120200125202001291120200125202001301120200125202001311120200125202002011120200125202002021120200125202004042120200404202004052120200404202004062120200404202004263020200501202005013120200501202005023120200501202005033120200501202005043120200501202005053120200501202005093020200501202006254120200625202006264120200625202006274120200625202006284020200625202009277020201001202010017120201001202010026120201001202010036120201001202010046120201001202010056120201001202010066120201001202010076120201001202010086120201001202010106020201001202101010120210101202101020120210101202101030120210101202102071020210212202102111120210212202102121120210212202102131120210212202102141120210212202102151120210212202102161120210212202102171120210212202102201020210212202104032120210404202104042120210404202104052120210404202104253020210501202105013120210501202105023120210501202105033120210501202105043120210501202105053120210501202105083020210501202106124120210614202106134120210614202106144120210614202109185020210921202109195120210921202109205120210921202109215120210921202109266020211001202110016120211001202110026120211001202110036120211001202110046120211001202110056120211001202110066120211001202110076120211001202110096020211001202201010120220101202201020120220101202201030120220101202201291020220201202201301020220201202201311120220201202202011120220201202202021120220201202202031120220201202202041120220201202202051120220201202202061120220201202204022020220405202204032120220405202204042120220405202204052120220405202204243020220501202204303120220501202205013120220501202205023120220501202205033120220501202205043120220501202205073020220501202206034120220603202206044120220603202206054120220603202209105120220910202209115120220910202209125120220910202210016120221001202210026120221001202210036120221001202210046120221001202210056120221001202210066120221001202210076120221001202210086020221001202210096020221001202212310120230101202301010120230101202301020120230101202301211120230122202301221120230122202301231120230122202301241120230122202301251120230122202301261120230122202301271120230122202301281020230122202301291020230122202304052120230405202304233020230501202304293120230501202304303120230501202305013120230501202305023120230501202305033120230501202305063020230501202306224120230622202306234120230622202306244120230622202306254020230622202309295120230929202309306120231001202310016120231001202310026120231001202310036120231001202310046120231001202310056120231001202310066120231001202310076020231001202310086020231001202312300120240101202312310120240101202401010120240101202402041020240210202402101120240210202402111120240210202402121120240210202402131120240210202402141120240210202402151120240210202402161120240210202402171120240210202402181020240210202404042120240404202404052120240404202404062120240404202404072020240404202404283020240501202405013120240501202405023120240501202405033120240501202405043120240501202405053120240501202405113020240501202406084120240610202406094120240610202406104120240610202409145020240917202409155120240917202409165120240917202409175120240917202409296020241001202410016120241001202410026120241001202410036120241001202410046120241001202410056120241001202410066120241001202410076120241001202410126020241001202501010120250101202501261020250129202501281120250129202501291120250129202501301120250129202501311120250129202502011120250129202502021120250129202502031120250129202502041120250129202502081020250129202504042120250404202504052120250404202504062120250404202504273020250501202505013120250501202505023120250501202505033120250501202505043120250501202505053120250501202505314120250531202506014120250531202506024120250531202509287020251001202510017120251001202510027120251001202510037120251001202510047120251001202510057120251001202510067120251001202510077120251001202510087120251001202510117020251001202601010120260101202601020120260101202601030120260101202601040020260101202602141020260217202602151120260217202602161120260217202602171120260217202602181120260217202602191120260217202602201120260217202602211120260217202602221120260217202602231120260217202602281020260217202604042120260405202604052120260405202604062120260405202605013120260501202605023120260501202605033120260501202605043120260501202605053120260501202605093020260501202606194120260619202606204120260619202606214120260619202609206020261001202609255120260925202609265120260925202609275120260925202610016120261001202610026120261001202610036120261001202610046120261001202610056120261001202610066120261001202610076120261001202610106020261001202701010120270101202701020120270101202701030120270101202701311020270206202702051120270206202702061120270206202702071120270206202702081120270206202702091120270206202702101120270206202702111120270206202702121120270206202702131120270206202702141020270206202704032120270405202704042120270405202704052120270405202705013120270501202705023120270501202705033120270501202705043120270501202705053120270501202705083020270501202706094120270609202709155120270915202709266020271001202710016120271001202710026120271001202710036120271001202710046120271001202710056120271001202710066120271001202710076120271001202710096020271001", d = g, f = function(c) {
          return (c < 10 ? "0" : "") + c;
        }, S = function(c) {
          return c.indexOf("-") < 0 ? c.substring(0, 4) + "-" + c.substring(4, 6) + "-" + c.substring(6) : c;
        }, l = function(c, C, B, j) {
          return {
            _p: {
              day: S(c),
              name: C,
              work: B,
              target: S(j)
            },
            getDay: function() {
              return this._p.day;
            },
            setDay: function(M) {
              this._p.day = S(M);
            },
            getName: function() {
              return this._p.name;
            },
            setName: function(M) {
              this._p.name = M;
            },
            isWork: function() {
              return this._p.work;
            },
            setWork: function(M) {
              this._p.work = M;
            },
            getTarget: function() {
              return this._p.target;
            },
            setTarget: function(M) {
              this._p.target = S(M);
            },
            toString: function() {
              return this._p.day + " " + this._p.name + (this._p.work ? "调休" : "") + " " + this._p.target;
            }
          };
        }, E = function(c) {
          var C = c.substring(0, 8), B = u[c.charCodeAt(8) - t], j = c.charCodeAt(9) === t, M = c.substring(10, 18);
          return l(C, B, j, M);
        }, D = function(c) {
          var C = c.length, B = c.substring(C - 18, C - 10), j = u[c.charCodeAt(C - 10) - t], M = c.charCodeAt(C - 9) === t, O = c.substring(C - 8);
          return l(B, j, M, O);
        }, A = function(c) {
          var C = d.indexOf(c);
          if (C < 0)
            return null;
          var B = d.substring(C), j = B.length % n;
          for (j > 0 && (B = B.substring(j)); B.indexOf(c) !== 0 && B.length >= n; )
            B = B.substring(n);
          return B;
        }, I = function(c) {
          var C = d.lastIndexOf(c);
          if (C < 0)
            return null;
          var B = c.length, j = d.substring(0, C + B), M = j.length, O = M % n;
          for (O > 0 && (j = j.substring(0, M - O)), M = j.length; M - B !== j.lastIndexOf(c) && M >= n; )
            j = j.substring(0, M - n), M = j.length;
          return j;
        }, L = function(c) {
          var C = [], B = A(c);
          if (B == null)
            return C;
          for (; B.indexOf(c) === 0; )
            C.push(E(B)), B = B.substring(n);
          return C;
        }, w = function(c) {
          var C = [], B = I(c);
          if (B == null)
            return C;
          for (var j = B.length, M = c.length; j - M === B.lastIndexOf(c); )
            C.push(D(B)), B = B.substring(0, j - n), j = B.length;
          return C.reverse(), C;
        }, y = function(c) {
          var C = [];
          switch (c.length) {
            case 1:
              C = L(c[0].replace(/-/g, ""));
              break;
            case 3:
              C = L(c[0] + f(c[1]) + f(c[2]));
              break;
          }
          return C.length < 1 ? null : C[0];
        }, h = function(c) {
          var C = [];
          switch (c.length) {
            case 1:
              C = L((c[0] + "").replace(/-/g, ""));
              break;
            case 2:
              C = L(c[0] + f(c[1]));
              break;
          }
          return C;
        }, x = function(c) {
          var C = [];
          switch (c.length) {
            case 1:
              C = w((c[0] + "").replace(/-/g, ""));
              break;
            case 3:
              C = w(c[0] + f(c[1]) + f(c[2]));
              break;
          }
          return C;
        }, m = function(c) {
          c && (u = c);
        }, r = function(c) {
          if (c) {
            for (var C = []; c.length >= n; ) {
              var B = c.substring(0, n), j = B.substring(0, 8), M = i === B.substring(8, 9), O = y([j]);
              if (!O)
                M || C.push(B);
              else {
                for (var Z = -1, K = 0, F0 = u.length; K < F0; K++)
                  if (u[K] === O.getName()) {
                    Z = K;
                    break;
                  }
                if (Z > -1) {
                  var d0 = j + String.fromCharCode(Z + t) + (O.isWork() ? "0" : "1") + O.getTarget().replace(/-/g, "");
                  d = d.replace(new RegExp(d0, "g"), M ? "" : B);
                }
              }
              c = c.substring(n);
            }
            C.length > 0 && (d += C.join(""));
          }
        }, o = function(c) {
          switch (c.length) {
            case 1:
              r(c[0]);
              break;
            case 2:
              m(c[0]), r(c[1]);
              break;
          }
        };
        return {
          NAMES: s,
          getHoliday: function() {
            return y(arguments);
          },
          getHolidays: function() {
            return h(arguments);
          },
          getHolidaysByTarget: function() {
            return x(arguments);
          },
          fix: function() {
            o(arguments);
          }
        };
      })(["元旦节", "春节", "清明节", "劳动节", "端午节", "中秋节", "国庆节", "国庆中秋", "抗战胜利日"]), _ = /* @__PURE__ */ (function() {
        var s = function(n) {
          return {
            _p: { index: n },
            getNumber: function() {
              return g0.NUMBER[this._p.index];
            },
            getColor: function() {
              return g0.COLOR[this._p.index];
            },
            getWuXing: function() {
              return g0.WU_XING[this._p.index];
            },
            getPosition: function() {
              return g0.POSITION[this._p.index];
            },
            getPositionDesc: function() {
              return a.POSITION_DESC[this.getPosition()];
            },
            getNameInXuanKong: function() {
              return _.NAME_XUAN_KONG[this._p.index];
            },
            getNameInBeiDou: function() {
              return _.NAME_BEI_DOU[this._p.index];
            },
            getNameInQiMen: function() {
              return _.NAME_QI_MEN[this._p.index];
            },
            getNameInTaiYi: function() {
              return _.NAME_TAI_YI[this._p.index];
            },
            getLuckInQiMen: function() {
              return _.LUCK_QI_MEN[this._p.index];
            },
            getLuckInXuanKong: function() {
              return g0.LUCK_XUAN_KONG[this._p.index];
            },
            getYinYangInQiMen: function() {
              return g0.YIN_YANG_QI_MEN[this._p.index];
            },
            getTypeInTaiYi: function() {
              return _.TYPE_TAI_YI[this._p.index];
            },
            getBaMenInQiMen: function() {
              return _.BA_MEN_QI_MEN[this._p.index];
            },
            getSongInTaiYi: function() {
              return _.SONG_TAI_YI[this._p.index];
            },
            getIndex: function() {
              return this._p.index;
            },
            toString: function() {
              return this.getNumber() + this.getColor() + this.getWuXing() + this.getNameInBeiDou();
            },
            toFullString: function() {
              var t = this.getNumber();
              return t += this.getColor(), t += this.getWuXing(), t += " ", t += this.getPosition(), t += "(", t += this.getPositionDesc(), t += ") ", t += this.getNameInBeiDou(), t += " 玄空[", t += this.getNameInXuanKong(), t += " ", t += this.getLuckInXuanKong(), t += "] 奇门[", t += this.getNameInQiMen(), t += " ", t += this.getLuckInQiMen(), this.getBaMenInQiMen().length > 0 && (t += " ", t += this.getBaMenInQiMen(), t += "门"), t += " ", t += this.getYinYangInQiMen(), t += "] 太乙[", t += this.getNameInTaiYi(), t += " ", t += this.getTypeInTaiYi(), t += "]", t;
            }
          };
        };
        return {
          NAME_BEI_DOU: ["天枢", "天璇", "天玑", "天权", "玉衡", "开阳", "摇光", "洞明", "隐元"],
          NAME_XUAN_KONG: ["贪狼", "巨门", "禄存", "文曲", "廉贞", "武曲", "破军", "左辅", "右弼"],
          NAME_QI_MEN: ["天蓬", "天芮", "天冲", "天辅", "天禽", "天心", "天柱", "天任", "天英"],
          BA_MEN_QI_MEN: ["休", "死", "伤", "杜", "", "开", "惊", "生", "景"],
          NAME_TAI_YI: ["太乙", "摄提", "轩辕", "招摇", "天符", "青龙", "咸池", "太阴", "天乙"],
          TYPE_TAI_YI: ["吉神", "凶神", "安神", "安神", "凶神", "吉神", "凶神", "吉神", "吉神"],
          SONG_TAI_YI: ["门中太乙明，星官号贪狼，赌彩财喜旺，婚姻大吉昌，出入无阻挡，参谒见贤良，此行三五里，黑衣别阴阳。", "门前见摄提，百事必忧疑，相生犹自可，相克祸必临，死门并相会，老妇哭悲啼，求谋并吉事，尽皆不相宜，只可藏隐遁，若动伤身疾。", "出入会轩辕，凡事必缠牵，相生全不美，相克更忧煎，远行多不利，博彩尽输钱，九天玄女法，句句不虚言。", "招摇号木星，当之事莫行，相克行人阻，阴人口舌迎，梦寐多惊惧，屋响斧自鸣，阴阳消息理，万法弗违情。", "五鬼为天符，当门阴女谋，相克无好事，行路阻中途，走失难寻觅，道逢有尼姑，此星当门值，万事有灾除。", "神光跃青龙，财气喜重重，投入有酒食，赌彩最兴隆，更逢相生旺，休言克破凶，见贵安营寨，万事总吉同。", "吾将为咸池，当之尽不宜，出入多不利，相克有灾情，赌彩全输尽，求财空手回，仙人真妙语，愚人莫与知，动用虚惊退，反复逆风吹。", "坐临太阴星，百祸不相侵，求谋悉成就，知交有觅寻，回风归来路，恐有殃伏起，密语中记取，慎乎莫轻行。", "迎来天乙星，相逢百事兴，运用和合庆，茶酒喜相迎，求谋并嫁娶，好合有天成，祸福如神验，吉凶甚分明。"],
          LUCK_QI_MEN: ["大凶", "大凶", "小吉", "大吉", "大吉", "大吉", "小凶", "小吉", "小凶"],
          fromIndex: function(n) {
            return s(n);
          }
        };
      })(), r0 = /* @__PURE__ */ (function() {
        var s = function(n) {
          return {
            _p: { sect: 2, lunar: n },
            setSect: function(t) {
              t *= 1, this._p.sect = t === 1 ? 1 : 2;
            },
            getSect: function() {
              return this._p.sect;
            },
            getDayGanIndex: function() {
              return this._p.sect === 2 ? this._p.lunar.getDayGanIndexExact2() : this._p.lunar.getDayGanIndexExact();
            },
            getDayZhiIndex: function() {
              return this._p.sect === 2 ? this._p.lunar.getDayZhiIndexExact2() : this._p.lunar.getDayZhiIndexExact();
            },
            getYear: function() {
              return this._p.lunar.getYearInGanZhiExact();
            },
            getYearGan: function() {
              return this._p.lunar.getYearGanExact();
            },
            getYearZhi: function() {
              return this._p.lunar.getYearZhiExact();
            },
            getYearHideGan: function() {
              return a.ZHI_HIDE_GAN[this.getYearZhi()];
            },
            getYearWuXing: function() {
              return a.WU_XING_GAN[this.getYearGan()] + a.WU_XING_ZHI[this.getYearZhi()];
            },
            getYearNaYin: function() {
              return a.NAYIN[this.getYear()];
            },
            getYearShiShenGan: function() {
              return a.SHI_SHEN[this.getDayGan() + this.getYearGan()];
            },
            getYearShiShenZhi: function() {
              for (var t = this.getDayGan(), i = a.ZHI_HIDE_GAN[this.getYearZhi()], u = [], g = 0, d = i.length; g < d; g++)
                u.push(a.SHI_SHEN[t + i[g]]);
              return u;
            },
            _getDiShi: function(t) {
              var i = a.CHANG_SHENG_OFFSET[this.getDayGan()], u = i + (this.getDayGanIndex() % 2 === 0 ? t : -t);
              return u >= 12 && (u -= 12), u < 0 && (u += 12), a.CHANG_SHENG[u];
            },
            getYearDiShi: function() {
              return this._getDiShi(this._p.lunar.getYearZhiIndexExact());
            },
            getYearXun: function() {
              return this._p.lunar.getYearXunExact();
            },
            getYearXunKong: function() {
              return this._p.lunar.getYearXunKongExact();
            },
            getMonth: function() {
              return this._p.lunar.getMonthInGanZhiExact();
            },
            getMonthGan: function() {
              return this._p.lunar.getMonthGanExact();
            },
            getMonthZhi: function() {
              return this._p.lunar.getMonthZhiExact();
            },
            getMonthHideGan: function() {
              return a.ZHI_HIDE_GAN[this.getMonthZhi()];
            },
            getMonthWuXing: function() {
              return a.WU_XING_GAN[this.getMonthGan()] + a.WU_XING_ZHI[this.getMonthZhi()];
            },
            getMonthNaYin: function() {
              return a.NAYIN[this.getMonth()];
            },
            getMonthShiShenGan: function() {
              return a.SHI_SHEN[this.getDayGan() + this.getMonthGan()];
            },
            getMonthShiShenZhi: function() {
              for (var t = this.getDayGan(), i = a.ZHI_HIDE_GAN[this.getMonthZhi()], u = [], g = 0, d = i.length; g < d; g++)
                u.push(a.SHI_SHEN[t + i[g]]);
              return u;
            },
            getMonthDiShi: function() {
              return this._getDiShi(this._p.lunar.getMonthZhiIndexExact());
            },
            getMonthXun: function() {
              return this._p.lunar.getMonthXunExact();
            },
            getMonthXunKong: function() {
              return this._p.lunar.getMonthXunKongExact();
            },
            getDay: function() {
              return this._p.sect === 2 ? this._p.lunar.getDayInGanZhiExact2() : this._p.lunar.getDayInGanZhiExact();
            },
            getDayGan: function() {
              return this._p.sect === 2 ? this._p.lunar.getDayGanExact2() : this._p.lunar.getDayGanExact();
            },
            getDayZhi: function() {
              return this._p.sect === 2 ? this._p.lunar.getDayZhiExact2() : this._p.lunar.getDayZhiExact();
            },
            getDayHideGan: function() {
              return a.ZHI_HIDE_GAN[this.getDayZhi()];
            },
            getDayWuXing: function() {
              return a.WU_XING_GAN[this.getDayGan()] + a.WU_XING_ZHI[this.getDayZhi()];
            },
            getDayNaYin: function() {
              return a.NAYIN[this.getDay()];
            },
            getDayShiShenGan: function() {
              return "日主";
            },
            getDayShiShenZhi: function() {
              for (var t = this.getDayGan(), i = a.ZHI_HIDE_GAN[this.getDayZhi()], u = [], g = 0, d = i.length; g < d; g++)
                u.push(a.SHI_SHEN[t + i[g]]);
              return u;
            },
            getDayDiShi: function() {
              return this._getDiShi(this.getDayZhiIndex());
            },
            getDayXun: function() {
              return this._p.sect === 2 ? this._p.lunar.getDayXunExact2() : this._p.lunar.getDayXunExact();
            },
            getDayXunKong: function() {
              return this._p.sect === 2 ? this._p.lunar.getDayXunKongExact2() : this._p.lunar.getDayXunKongExact();
            },
            getTime: function() {
              return this._p.lunar.getTimeInGanZhi();
            },
            getTimeGan: function() {
              return this._p.lunar.getTimeGan();
            },
            getTimeZhi: function() {
              return this._p.lunar.getTimeZhi();
            },
            getTimeHideGan: function() {
              return a.ZHI_HIDE_GAN[this.getTimeZhi()];
            },
            getTimeWuXing: function() {
              return a.WU_XING_GAN[this.getTimeGan()] + a.WU_XING_ZHI[this.getTimeZhi()];
            },
            getTimeNaYin: function() {
              return a.NAYIN[this.getTime()];
            },
            getTimeShiShenGan: function() {
              return a.SHI_SHEN[this.getDayGan() + this.getTimeGan()];
            },
            getTimeShiShenZhi: function() {
              for (var t = this.getDayGan(), i = a.ZHI_HIDE_GAN[this.getTimeZhi()], u = [], g = 0, d = i.length; g < d; g++)
                u.push(a.SHI_SHEN[t + i[g]]);
              return u;
            },
            getTimeDiShi: function() {
              return this._getDiShi(this._p.lunar.getTimeZhiIndex());
            },
            getTimeXun: function() {
              return this._p.lunar.getTimeXun();
            },
            getTimeXunKong: function() {
              return this._p.lunar.getTimeXunKong();
            },
            getTaiYuan: function() {
              var t = this._p.lunar.getMonthGanIndexExact() + 1;
              t >= 10 && (t -= 10);
              var i = this._p.lunar.getMonthZhiIndexExact() + 3;
              return i >= 12 && (i -= 12), a.GAN[t + 1] + a.ZHI[i + 1];
            },
            getTaiYuanNaYin: function() {
              return a.NAYIN[this.getTaiYuan()];
            },
            getTaiXi: function() {
              var t = this._p.lunar, i = this._p.sect === 2 ? t.getDayGanIndexExact2() : t.getDayGanIndexExact(), u = this._p.sect === 2 ? t.getDayZhiIndexExact2() : t.getDayZhiIndexExact();
              return a.HE_GAN_5[i] + a.HE_ZHI_6[u];
            },
            getTaiXiNaYin: function() {
              return a.NAYIN[this.getTaiXi()];
            },
            getMingGong: function() {
              var t = a.index(this.getMonthZhi(), a.MONTH_ZHI, 0), i = a.index(this.getTimeZhi(), a.MONTH_ZHI, 0), u = t + i;
              u = (u >= 14 ? 26 : 14) - u;
              for (var g = (this._p.lunar.getYearGanIndexExact() + 1) * 2 + u; g > 10; )
                g -= 10;
              return a.GAN[g] + a.MONTH_ZHI[u];
            },
            getMingGongNaYin: function() {
              return a.NAYIN[this.getMingGong()];
            },
            getShenGong: function() {
              var t = a.index(this.getMonthZhi(), a.MONTH_ZHI, 0), i = a.index(this.getTimeZhi(), a.ZHI, 0), u = t + i;
              u > 12 && (u -= 12);
              for (var g = (this._p.lunar.getYearGanIndexExact() + 1) * 2 + u; g > 10; )
                g -= 10;
              return a.GAN[g] + a.MONTH_ZHI[u];
            },
            getShenGongNaYin: function() {
              return a.NAYIN[this.getShenGong()];
            },
            getLunar: function() {
              return this._p.lunar;
            },
            getYun: function(t, i) {
              i *= 1, i = i === 2 ? i : 1;
              var u = this.getLunar(), g = u.getYearGanIndexExact() % 2 === 0, d = t === 1, f = g && d || !g && !d, S = (function() {
                var I = u.getPrevJie(), L = u.getNextJie(), w = u.getSolar(), y = f ? w : I.getSolar(), h = f ? L.getSolar() : w, x, m, r, o = 0;
                if (i === 2) {
                  var c = h.subtractMinute(y);
                  x = Math.floor(c / 4320), c -= x * 4320, m = Math.floor(c / 360), c -= m * 360, r = Math.floor(c / 12), c -= r * 12, o = c * 2;
                } else {
                  var C = h.getHour() === 23 ? 11 : a.getTimeZhiIndex(h.toYmdHms().substring(11, 16)), B = y.getHour() === 23 ? 11 : a.getTimeZhiIndex(y.toYmdHms().substring(11, 16)), j = C - B, M = h.subtract(y);
                  j < 0 && (j += 12, M--);
                  var O = Math.floor(j * 10 / 30);
                  m = M * 4 + O, r = j * 10 - O * 30, x = Math.floor(m / 12), m = m - x * 12;
                }
                return {
                  year: x,
                  month: m,
                  day: r,
                  hour: o
                };
              })(), l = function(I, L) {
                return {
                  _p: {
                    index: L,
                    liuNian: I
                  },
                  getIndex: function() {
                    return this._p.index;
                  },
                  getMonthInChinese: function() {
                    return a.MONTH[this._p.index + 1];
                  },
                  getGanZhi: function() {
                    var w = a.find(this._p.liuNian.getGanZhi(), a.GAN).index - 1, y = [2, 4, 6, 8, 0][w % 5], h = a.GAN[(this._p.index + y) % 10 + 1], x = a.ZHI[(this._p.index + a.BASE_MONTH_ZHI_INDEX) % 12 + 1];
                    return h + x;
                  },
                  getXun: function() {
                    return a.getXun(this.getGanZhi());
                  },
                  getXunKong: function() {
                    return a.getXunKong(this.getGanZhi());
                  }
                };
              }, E = function(I, L) {
                return {
                  _p: {
                    year: I.getStartYear() + L,
                    age: I.getStartAge() + L,
                    index: L,
                    daYun: I,
                    lunar: I.getLunar()
                  },
                  getYear: function() {
                    return this._p.year;
                  },
                  getAge: function() {
                    return this._p.age;
                  },
                  getIndex: function() {
                    return this._p.index;
                  },
                  getLunar: function() {
                    return this._p.lunar;
                  },
                  getGanZhi: function() {
                    var w = a.getJiaZiIndex(this._p.lunar.getJieQiTable()[k.getMessage("jq.liChun")].getLunar().getYearInGanZhiExact()) + this._p.index;
                    return this._p.daYun.getIndex() > 0 && (w += this._p.daYun.getStartAge() - 1), w %= a.JIA_ZI.length, a.JIA_ZI[w];
                  },
                  getXun: function() {
                    return a.getXun(this.getGanZhi());
                  },
                  getXunKong: function() {
                    return a.getXunKong(this.getGanZhi());
                  },
                  getLiuYue: function() {
                    for (var w = [], y = 0; y < 12; y++)
                      w.push(l(this, y));
                    return w;
                  }
                };
              }, D = function(I, L, w) {
                return {
                  _p: {
                    year: I.getStartYear() + L,
                    age: I.getStartAge() + L,
                    index: L,
                    daYun: I,
                    forward: w,
                    lunar: I.getLunar()
                  },
                  getYear: function() {
                    return this._p.year;
                  },
                  getAge: function() {
                    return this._p.age;
                  },
                  getIndex: function() {
                    return this._p.index;
                  },
                  getGanZhi: function() {
                    var y = a.getJiaZiIndex(this._p.lunar.getTimeInGanZhi()), h = this._p.index + 1;
                    this._p.daYun.getIndex() > 0 && (h += this._p.daYun.getStartAge() - 1), y += this._p.forward ? h : -h;
                    for (var x = a.JIA_ZI.length; y < 0; )
                      y += x;
                    return y %= x, a.JIA_ZI[y];
                  },
                  getXun: function() {
                    return a.getXun(this.getGanZhi());
                  },
                  getXunKong: function() {
                    return a.getXunKong(this.getGanZhi());
                  }
                };
              }, A = function(I, L) {
                var w = I.getLunar().getSolar().getYear(), y = I.getStartSolar().getYear(), h, x, m, r;
                if (L < 1)
                  h = w, x = 1, m = y - 1, r = y - w;
                else {
                  var o = (L - 1) * 10;
                  h = y + o, x = h - w + 1, m = h + 9, r = x + 9;
                }
                return {
                  _p: {
                    startYear: h,
                    endYear: m,
                    startAge: x,
                    endAge: r,
                    index: L,
                    yun: I,
                    lunar: I.getLunar()
                  },
                  getStartYear: function() {
                    return this._p.startYear;
                  },
                  getEndYear: function() {
                    return this._p.endYear;
                  },
                  getStartAge: function() {
                    return this._p.startAge;
                  },
                  getEndAge: function() {
                    return this._p.endAge;
                  },
                  getIndex: function() {
                    return this._p.index;
                  },
                  getLunar: function() {
                    return this._p.lunar;
                  },
                  getGanZhi: function() {
                    if (this._p.index < 1)
                      return "";
                    var c = a.getJiaZiIndex(this._p.lunar.getMonthInGanZhiExact());
                    c += this._p.yun.isForward() ? this._p.index : -this._p.index;
                    var C = a.JIA_ZI.length;
                    return c >= C && (c -= C), c < 0 && (c += C), a.JIA_ZI[c];
                  },
                  getXun: function() {
                    return a.getXun(this.getGanZhi());
                  },
                  getXunKong: function() {
                    return a.getXunKong(this.getGanZhi());
                  },
                  getLiuNian: function(c) {
                    c || (c = 10), this._p.index < 1 && (c = this._p.endYear - this._p.startYear + 1);
                    for (var C = [], B = 0; B < c; B++)
                      C.push(E(this, B));
                    return C;
                  },
                  getXiaoYun: function(c) {
                    c || (c = 10), this._p.index < 1 && (c = this._p.endYear - this._p.startYear + 1);
                    for (var C = [], B = 0; B < c; B++)
                      C.push(D(this, B, this._p.yun.isForward()));
                    return C;
                  }
                };
              };
              return {
                _p: {
                  gender: t,
                  startYear: S.year,
                  startMonth: S.month,
                  startDay: S.day,
                  startHour: S.hour,
                  forward: f,
                  lunar: u
                },
                getGender: function() {
                  return this._p.gender;
                },
                getStartYear: function() {
                  return this._p.startYear;
                },
                getStartMonth: function() {
                  return this._p.startMonth;
                },
                getStartDay: function() {
                  return this._p.startDay;
                },
                getStartHour: function() {
                  return this._p.startHour;
                },
                isForward: function() {
                  return this._p.forward;
                },
                getLunar: function() {
                  return this._p.lunar;
                },
                getStartSolar: function() {
                  var I = this._p.lunar.getSolar();
                  return I = I.nextYear(this._p.startYear), I = I.nextMonth(this._p.startMonth), I = I.next(this._p.startDay), I.nextHour(this._p.startHour);
                },
                getDaYun: function(I) {
                  I || (I = 10);
                  for (var L = [], w = 0; w < I; w++)
                    L.push(A(this, w));
                  return L;
                }
              };
            },
            toString: function() {
              return this.getYear() + " " + this.getMonth() + " " + this.getDay() + " " + this.getTime();
            }
          };
        };
        return {
          fromLunar: function(n) {
            return s(n);
          }
        };
      })(), t0 = /* @__PURE__ */ (function() {
        var s = function(n, t, i, u, g, d) {
          var f = T.fromYmdHms(n, t, i, u, g, d), S = a.getTimeZhiIndex([(u < 10 ? "0" : "") + u, (g < 10 ? "0" : "") + g].join(":")), l = (f.getDayGanIndexExact() % 5 * 2 + S) % 10;
          return {
            _p: {
              ganIndex: l,
              zhiIndex: S,
              lunar: f
            },
            getGanIndex: function() {
              return this._p.ganIndex;
            },
            getZhiIndex: function() {
              return this._p.zhiIndex;
            },
            getGan: function() {
              return a.GAN[this._p.ganIndex + 1];
            },
            getZhi: function() {
              return a.ZHI[this._p.zhiIndex + 1];
            },
            getGanZhi: function() {
              return this.getGan() + this.getZhi();
            },
            getShengXiao: function() {
              return a.SHENGXIAO[this._p.zhiIndex + 1];
            },
            getPositionXi: function() {
              return a.POSITION_XI[this._p.ganIndex + 1];
            },
            getPositionXiDesc: function() {
              return a.POSITION_DESC[this.getPositionXi()];
            },
            getPositionYangGui: function() {
              return a.POSITION_YANG_GUI[this._p.ganIndex + 1];
            },
            getPositionYangGuiDesc: function() {
              return a.POSITION_DESC[this.getPositionYangGui()];
            },
            getPositionYinGui: function() {
              return a.POSITION_YIN_GUI[this._p.ganIndex + 1];
            },
            getPositionYinGuiDesc: function() {
              return a.POSITION_DESC[this.getPositionYinGui()];
            },
            getPositionFu: function(E) {
              return (E === 1 ? a.POSITION_FU : a.POSITION_FU_2)[this._p.ganIndex + 1];
            },
            getPositionFuDesc: function(E) {
              return a.POSITION_DESC[this.getPositionFu(E)];
            },
            getPositionCai: function() {
              return a.POSITION_CAI[this._p.ganIndex + 1];
            },
            getPositionCaiDesc: function() {
              return a.POSITION_DESC[this.getPositionCai()];
            },
            getNaYin: function() {
              return a.NAYIN[this.getGanZhi()];
            },
            getTianShen: function() {
              return a.TIAN_SHEN[(this._p.zhiIndex + a.ZHI_TIAN_SHEN_OFFSET[this._p.lunar.getDayZhiExact()]) % 12 + 1];
            },
            getTianShenType: function() {
              return a.TIAN_SHEN_TYPE[this.getTianShen()];
            },
            getTianShenLuck: function() {
              return a.TIAN_SHEN_TYPE_LUCK[this.getTianShenType()];
            },
            getChong: function() {
              return a.CHONG[this._p.zhiIndex];
            },
            getSha: function() {
              return a.SHA[this.getZhi()];
            },
            getChongShengXiao: function() {
              for (var E = this.getChong(), D = 0, A = a.ZHI.length; D < A; D++)
                if (a.ZHI[D] === E)
                  return a.SHENGXIAO[D];
              return "";
            },
            getChongDesc: function() {
              return "(" + this.getChongGan() + this.getChong() + ")" + this.getChongShengXiao();
            },
            getChongGan: function() {
              return a.CHONG_GAN[this._p.ganIndex];
            },
            getChongGanTie: function() {
              return a.CHONG_GAN_TIE[this._p.ganIndex];
            },
            getYi: function() {
              return a.getTimeYi(this._p.lunar.getDayInGanZhiExact(), this.getGanZhi());
            },
            getJi: function() {
              return a.getTimeJi(this._p.lunar.getDayInGanZhiExact(), this.getGanZhi());
            },
            getNineStar: function() {
              var E = this._p.lunar.getSolar().toYmd(), D = this._p.lunar.getJieQiTable(), A = !1;
              E >= D[k.getMessage("jq.dongZhi")].toYmd() && E < D[k.getMessage("jq.xiaZhi")].toYmd() && (A = !0);
              var I = A ? [0, 3, 6] : [8, 5, 2], L = I[this._p.lunar.getDayZhiIndex() % 3], w = A ? L + this._p.zhiIndex : L + 9 - this._p.zhiIndex;
              return _.fromIndex(w % 9);
            },
            getXun: function() {
              return a.getXun(this.getGanZhi());
            },
            getXunKong: function() {
              return a.getXunKong(this.getGanZhi());
            },
            getMinHm: function() {
              var E = this._p.lunar.getHour();
              return E < 1 ? "00:00" : E > 22 ? "23:00" : (E % 2 === 0 && (E -= 1), (E < 10 ? "0" : "") + E + ":00");
            },
            getMaxHm: function() {
              var E = this._p.lunar.getHour();
              return E < 1 ? "00:59" : E > 22 ? "23:59" : (E % 2 !== 0 && (E += 1), (E < 10 ? "0" : "") + E + ":59");
            },
            toString: function() {
              return this.getGanZhi();
            }
          };
        };
        return {
          fromYmdHms: function(n, t, i, u, g, d) {
            return s(n, t, i, u, g, d);
          }
        };
      })(), e0 = (function() {
        var s = [11, 13, 15, 17, 19, 21, 24, 0, 2, 4, 7, 9], n = function(m, r, o, c) {
          return {
            _p: {
              name: m,
              result: r || "",
              everyMonth: !!o,
              remark: c || ""
            },
            getName: function() {
              return this._p.name;
            },
            getResult: function() {
              return this._p.result;
            },
            isEveryMonth: function() {
              return this._p.everyMonth;
            },
            getRemark: function() {
              return this._p.remark;
            },
            toString: function() {
              return this._p.name;
            },
            toFullString: function() {
              var C = [this._p.name];
              return this._p.result && C.push(this._p.result), this._p.remark && C.push(this._p.remark), C.join(" ");
            }
          };
        }, t = function(m, r) {
          return e0.XIU_27[(s[Math.abs(m) - 1] + r - 1) % e0.XIU_27.length];
        }, i = "犯者夺纪", u = "犯者减寿", g = "犯者损寿", d = "犯者削禄夺纪", f = "犯者三年内夫妇俱亡", S = n("杨公忌"), l = n("四天王巡行", "", !0), E = n("斗降", i, !0), D = n("月朔", i, !0), A = n("月望", i, !0), I = n("月晦", u, !0), L = n("雷斋日", u, !0), w = n("九毒日", "犯者夭亡，奇祸不测"), y = n("人神在阴", "犯者得病", !0, "宜先一日即戒"), h = n("司命奏事", u, !0, "如月小，即戒廿九"), x = n("月晦", u, !0, "如月小，即戒廿九");
        return {
          XIU_27: [
            "{xx.jiao}",
            "{xx.kang}",
            "{xx.di}",
            "{xx.fang}",
            "{xx.xin}",
            "{xx.tail}",
            "{xx.ji}",
            "{xx.dou}",
            "{xx.nv}",
            "{xx.xu}",
            "{xx.wei}",
            "{xx.shi}",
            "{xx.qiang}",
            "{xx.kui}",
            "{xx.lou}",
            "{xx.vei}",
            "{xx.mao}",
            "{xx.bi}",
            "{xx.zi}",
            "{xx.can}",
            "{xx.jing}",
            "{xx.gui}",
            "{xx.liu}",
            "{xx.xing}",
            "{xx.zhang}",
            "{xx.yi}",
            "{xx.zhen}"
          ],
          DAY_ZHAI_GUAN_YIN: ["1-8", "2-7", "2-9", "2-19", "3-3", "3-6", "3-13", "4-22", "5-3", "5-17", "6-16", "6-18", "6-19", "6-23", "7-13", "8-16", "9-19", "9-23", "10-2", "11-19", "11-24", "12-25"],
          FESTIVAL: {
            "1-1": [n("天腊，玉帝校世人神气禄命", d), D],
            "1-3": [n("万神都会", i), E],
            "1-5": [n("五虚忌")],
            "1-6": [n("六耗忌"), L],
            "1-7": [n("上会日", g)],
            "1-8": [n("五殿阎罗天子诞", i), l],
            "1-9": [n("玉皇上帝诞", i)],
            "1-13": [S],
            "1-14": [n("三元降", u), l],
            "1-15": [n("三元降", u), n("上元神会", i), A, l],
            "1-16": [n("三元降", u)],
            "1-19": [n("长春真人诞")],
            "1-23": [n("三尸神奏事"), l],
            "1-25": [I, n("天地仓开日", "犯者损寿，子带疾")],
            "1-27": [E],
            "1-28": [y],
            "1-29": [l],
            "1-30": [x, h, l],
            "2-1": [n("一殿秦广王诞", i), D],
            "2-2": [n("万神都会", i), n("福德土地正神诞", "犯者得祸")],
            "2-3": [n("文昌帝君诞", d), E],
            "2-6": [n("东华帝君诞"), L],
            "2-8": [n("释迦牟尼佛出家", i), n("三殿宋帝王诞", i), n("张大帝诞", i), l],
            "2-11": [S],
            "2-14": [l],
            "2-15": [n("释迦牟尼佛涅槃", d), n("太上老君诞", d), n("月望", d, !0), l],
            "2-17": [n("东方杜将军诞")],
            "2-18": [n("四殿五官王诞", d), n("至圣先师孔子讳辰", d)],
            "2-19": [n("观音大士诞", i)],
            "2-21": [n("普贤菩萨诞")],
            "2-23": [l],
            "2-25": [I],
            "2-27": [E],
            "2-28": [y],
            "2-29": [l],
            "2-30": [x, h, l],
            "3-1": [n("二殿楚江王诞", i), D],
            "3-3": [n("玄天上帝诞", i), E],
            "3-6": [L],
            "3-8": [n("六殿卞城王诞", i), l],
            "3-9": [n("牛鬼神出", "犯者产恶胎"), S],
            "3-12": [n("中央五道诞")],
            "3-14": [l],
            "3-15": [n("昊天上帝诞", i), n("玄坛诞", i), A, l],
            "3-16": [n("准提菩萨诞", i)],
            "3-19": [n("中岳大帝诞"), n("后土娘娘诞"), n("三茅降")],
            "3-20": [n("天地仓开日", g), n("子孙娘娘诞")],
            "3-23": [l],
            "3-25": [I],
            "3-27": [n("七殿泰山王诞"), E],
            "3-28": [y, n("苍颉至圣先师诞", d), n("东岳大帝诞")],
            "3-29": [l],
            "3-30": [x, h, l],
            "4-1": [n("八殿都市王诞", i), D],
            "4-3": [E],
            "4-4": [n("万神善会", "犯者失瘼夭胎"), n("文殊菩萨诞")],
            "4-6": [L],
            "4-7": [n("南斗、北斗、西斗同降", u), S],
            "4-8": [n("释迦牟尼佛诞", i), n("万神善会", "犯者失瘼夭胎"), n("善恶童子降", "犯者血死"), n("九殿平等王诞"), l],
            "4-14": [n("纯阳祖师诞", u), l],
            "4-15": [A, n("钟离祖师诞"), l],
            "4-16": [n("天地仓开日", g)],
            "4-17": [n("十殿转轮王诞", i)],
            "4-18": [n("天地仓开日", g), n("紫徽大帝诞", g)],
            "4-20": [n("眼光圣母诞")],
            "4-23": [l],
            "4-25": [I],
            "4-27": [E],
            "4-28": [y],
            "4-29": [l],
            "4-30": [x, h, l],
            "5-1": [n("南极长生大帝诞", i), D],
            "5-3": [E],
            "5-5": [n("地腊", d), n("五帝校定生人官爵", d), w, S],
            "5-6": [w, L],
            "5-7": [w],
            "5-8": [n("南方五道诞"), l],
            "5-11": [n("天地仓开日", g), n("天下都城隍诞")],
            "5-12": [n("炳灵公诞")],
            "5-13": [n("关圣降", d)],
            "5-14": [n("夜子时为天地交泰", f), l],
            "5-15": [A, w, l],
            "5-16": [n("九毒日", f), n("天地元气造化万物之辰", f)],
            "5-17": [w],
            "5-18": [n("张天师诞")],
            "5-22": [n("孝娥神诞", i)],
            "5-23": [l],
            "5-25": [w, I],
            "5-26": [w],
            "5-27": [w, E],
            "5-28": [y],
            "5-29": [l],
            "5-30": [x, h, l],
            "6-1": [D],
            "6-3": [n("韦驮菩萨圣诞"), E, S],
            "6-5": [n("南赡部洲转大轮", g)],
            "6-6": [n("天地仓开日", g), L],
            "6-8": [l],
            "6-10": [n("金粟如来诞")],
            "6-14": [l],
            "6-15": [A, l],
            "6-19": [n("观世音菩萨成道", i)],
            "6-23": [n("南方火神诞", "犯者遭回禄"), l],
            "6-24": [n("雷祖诞", d), n("关帝诞", d)],
            "6-25": [I],
            "6-27": [E],
            "6-28": [y],
            "6-29": [l],
            "6-30": [x, h, l],
            "7-1": [D, S],
            "7-3": [E],
            "7-5": [n("中会日", g, !1, "一作初七")],
            "7-6": [L],
            "7-7": [n("道德腊", d), n("五帝校生人善恶", d), n("魁星诞", d)],
            "7-8": [l],
            "7-10": [n("阴毒日", "", !1, "大忌")],
            "7-12": [n("长真谭真人诞")],
            "7-13": [n("大势至菩萨诞", u)],
            "7-14": [n("三元降", u), l],
            "7-15": [A, n("三元降", i), n("地官校籍", i), l],
            "7-16": [n("三元降", u)],
            "7-18": [n("西王母诞", i)],
            "7-19": [n("太岁诞", i)],
            "7-22": [n("增福财神诞", d)],
            "7-23": [l],
            "7-25": [I],
            "7-27": [E],
            "7-28": [y],
            "7-29": [S, l],
            "7-30": [n("地藏菩萨诞", i), x, h, l],
            "8-1": [D, n("许真君诞")],
            "8-3": [E, n("北斗诞", d), n("司命灶君诞", "犯者遭回禄")],
            "8-5": [n("雷声大帝诞", i)],
            "8-6": [L],
            "8-8": [l],
            "8-10": [n("北斗大帝诞")],
            "8-12": [n("西方五道诞")],
            "8-14": [l],
            "8-15": [A, n("太明朝元", "犯者暴亡", !1, "宜焚香守夜"), l],
            "8-16": [n("天曹掠刷真君降", "犯者贫夭")],
            "8-18": [n("天人兴福之辰", "", !1, "宜斋戒，存想吉事")],
            "8-23": [n("汉恒候张显王诞"), l],
            "8-24": [n("灶君夫人诞")],
            "8-25": [I],
            "8-27": [E, n("至圣先师孔子诞", d), S],
            "8-28": [y, n("四天会事")],
            "8-29": [l],
            "8-30": [n("诸神考校", "犯者夺算"), x, h, l],
            "9-1": [D, n("南斗诞", d), n("北斗九星降世", i, !1, "此九日俱宜斋戒")],
            "9-3": [E, n("五瘟神诞")],
            "9-6": [L],
            "9-8": [l],
            "9-9": [n("斗母诞", d), n("酆都大帝诞"), n("玄天上帝飞升")],
            "9-10": [n("斗母降", i)],
            "9-11": [n("宜戒")],
            "9-13": [n("孟婆尊神诞")],
            "9-14": [l],
            "9-15": [A, l],
            "9-17": [n("金龙四大王诞", "犯者遭水厄")],
            "9-19": [n("日宫月宫会合", u), n("观世音菩萨诞", u)],
            "9-23": [l],
            "9-25": [I, S],
            "9-27": [E],
            "9-28": [y],
            "9-29": [l],
            "9-30": [n("药师琉璃光佛诞", "犯者危疾"), x, h, l],
            "10-1": [D, n("民岁腊", i), n("四天王降", "犯者一年内死")],
            "10-3": [E, n("三茅诞")],
            "10-5": [n("下会日", u), n("达摩祖师诞", u)],
            "10-6": [L, n("天曹考察", i)],
            "10-8": [n("佛涅槃日", "", !1, "大忌色欲"), l],
            "10-10": [n("四天王降", "犯者一年内死")],
            "10-11": [n("宜戒")],
            "10-14": [n("三元降", u), l],
            "10-15": [A, n("三元降", i), n("下元水府校籍", i), l],
            "10-16": [n("三元降", u), l],
            "10-23": [S, l],
            "10-25": [I],
            "10-27": [E, n("北极紫徽大帝降")],
            "10-28": [y],
            "10-29": [l],
            "10-30": [x, h, l],
            "11-1": [D],
            "11-3": [E],
            "11-4": [n("至圣先师孔子诞", d)],
            "11-6": [n("西岳大帝诞")],
            "11-8": [l],
            "11-11": [n("天地仓开日", i), n("太乙救苦天尊诞", i)],
            "11-14": [l],
            "11-15": [n("月望", "上半夜犯男死 下半夜犯女死"), n("四天王巡行", "上半夜犯男死 下半夜犯女死")],
            "11-17": [n("阿弥陀佛诞")],
            "11-19": [n("太阳日宫诞", "犯者得奇祸")],
            "11-21": [S],
            "11-23": [n("张仙诞", "犯者绝嗣"), l],
            "11-25": [n("掠刷大夫降", "犯者遭大凶"), I],
            "11-26": [n("北方五道诞")],
            "11-27": [E],
            "11-28": [y],
            "11-29": [l],
            "11-30": [x, h, l],
            "12-1": [D],
            "12-3": [E],
            "12-6": [n("天地仓开日", u), L],
            "12-7": [n("掠刷大夫降", "犯者得恶疾")],
            "12-8": [n("王侯腊", i), n("释迦如来成佛之辰"), l, n("初旬内戊日，亦名王侯腊", i)],
            "12-12": [n("太素三元君朝真")],
            "12-14": [l],
            "12-15": [A, l],
            "12-16": [n("南岳大帝诞")],
            "12-19": [S],
            "12-20": [n("天地交道", "犯者促寿")],
            "12-21": [n("天猷上帝诞")],
            "12-23": [n("五岳诞降"), l],
            "12-24": [n("司今朝天奏人善恶", "犯者得大祸")],
            "12-25": [n("三清玉帝同降，考察善恶", "犯者得奇祸"), I],
            "12-27": [E],
            "12-28": [y],
            "12-29": [n("华严菩萨诞"), l],
            "12-30": [n("诸神下降，察访善恶", "犯者男女俱亡")]
          },
          OTHER_FESTIVAL: {
            "1-1": ["弥勒菩萨圣诞"],
            "1-6": ["定光佛圣诞"],
            "2-8": ["释迦牟尼佛出家"],
            "2-15": ["释迦牟尼佛涅槃"],
            "2-19": ["观世音菩萨圣诞"],
            "2-21": ["普贤菩萨圣诞"],
            "3-16": ["准提菩萨圣诞"],
            "4-4": ["文殊菩萨圣诞"],
            "4-8": ["释迦牟尼佛圣诞"],
            "4-15": ["佛吉祥日"],
            "4-28": ["药王菩萨圣诞"],
            "5-13": ["伽蓝菩萨圣诞"],
            "6-3": ["韦驮菩萨圣诞"],
            "6-19": ["观音菩萨成道"],
            "7-13": ["大势至菩萨圣诞"],
            "7-15": ["佛欢喜日"],
            "7-24": ["龙树菩萨圣诞"],
            "7-30": ["地藏菩萨圣诞"],
            "8-15": ["月光菩萨圣诞"],
            "8-22": ["燃灯佛圣诞"],
            "9-9": ["摩利支天菩萨圣诞"],
            "9-19": ["观世音菩萨出家"],
            "9-30": ["药师琉璃光佛圣诞"],
            "10-5": ["达摩祖师圣诞"],
            "10-20": ["文殊菩萨出家"],
            "11-17": ["阿弥陀佛圣诞"],
            "11-19": ["日光菩萨圣诞"],
            "12-8": ["释迦牟尼佛成道"],
            "12-23": ["监斋菩萨圣诞"],
            "12-29": ["华严菩萨圣诞"]
          },
          getXiu: function(m, r) {
            return t(m, r);
          }
        };
      })(), o0 = /* @__PURE__ */ (function() {
        var s = function(t, i, u, g, d, f) {
          return n(T.fromYmdHms(t + o0.DEAD_YEAR - 1, i, u, g, d, f));
        }, n = function(t) {
          return {
            _p: {
              lunar: t
            },
            getLunar: function() {
              return this._p.lunar;
            },
            getYear: function() {
              var i = this._p.lunar.getSolar().getYear(), u = i - o0.DEAD_YEAR;
              return i === this._p.lunar.getYear() && u++, u;
            },
            getMonth: function() {
              return this._p.lunar.getMonth();
            },
            getDay: function() {
              return this._p.lunar.getDay();
            },
            getYearInChinese: function() {
              for (var i = this.getYear() + "", u = "", g = 48, d = 0, f = i.length; d < f; d++)
                u += a.NUMBER[i.charCodeAt(d) - g];
              return u;
            },
            getMonthInChinese: function() {
              return this._p.lunar.getMonthInChinese();
            },
            getDayInChinese: function() {
              return this._p.lunar.getDayInChinese();
            },
            getFestivals: function() {
              var i = e0.FESTIVAL[this.getMonth() + "-" + this.getDay()];
              return i || [];
            },
            getOtherFestivals: function() {
              var i = [], u = e0.OTHER_FESTIVAL[this.getMonth() + "-" + this.getDay()];
              return u && (i = i.concat(u)), i;
            },
            isMonthZhai: function() {
              var i = this.getMonth();
              return i === 1 || i === 5 || i === 9;
            },
            isDayYangGong: function() {
              for (var i = this.getFestivals(), u = 0, g = i.length; u < g; u++)
                if (i[u].getName() === "杨公忌")
                  return !0;
              return !1;
            },
            isDayZhaiShuoWang: function() {
              var i = this.getDay();
              return i === 1 || i === 15;
            },
            isDayZhaiSix: function() {
              var i = this.getDay();
              if (i === 8 || i === 14 || i === 15 || i === 23 || i === 29 || i === 30)
                return !0;
              if (i === 28) {
                var u = i0.fromYm(this._p.lunar.getYear(), this.getMonth());
                if (u.getDayCount() !== 30)
                  return !0;
              }
              return !1;
            },
            isDayZhaiTen: function() {
              var i = this.getDay();
              return i === 1 || i === 8 || i === 14 || i === 15 || i === 18 || i === 23 || i === 24 || i === 28 || i === 29 || i === 30;
            },
            isDayZhaiGuanYin: function() {
              for (var i = this.getMonth() + "-" + this.getDay(), u = 0, g = e0.DAY_ZHAI_GUAN_YIN.length; u < g; u++)
                if (i === e0.DAY_ZHAI_GUAN_YIN[u])
                  return !0;
              return !1;
            },
            getXiu: function() {
              return e0.getXiu(this.getMonth(), this.getDay());
            },
            getXiuLuck: function() {
              return a.XIU_LUCK[this.getXiu()];
            },
            getXiuSong: function() {
              return a.XIU_SONG[this.getXiu()];
            },
            getZheng: function() {
              return a.ZHENG[this.getXiu()];
            },
            getAnimal: function() {
              return a.ANIMAL[this.getXiu()];
            },
            getGong: function() {
              return a.GONG[this.getXiu()];
            },
            getShou: function() {
              return a.SHOU[this.getGong()];
            },
            toString: function() {
              return this.getYearInChinese() + "年" + this.getMonthInChinese() + "月" + this.getDayInChinese();
            },
            toFullString: function() {
              for (var i = this.toString(), u = this.getFestivals(), g = 0, d = u.length; g < d; g++)
                i += " (" + u[g] + ")";
              return i;
            }
          };
        };
        return {
          DEAD_YEAR: -543,
          fromYmdHms: function(t, i, u, g, d, f) {
            return s(t, i, u, g, d, f);
          },
          fromYmd: function(t, i, u) {
            return s(t, i, u, 0, 0, 0);
          },
          fromLunar: function(t) {
            return n(t);
          }
        };
      })(), c0 = /* @__PURE__ */ (function() {
        var s = function(n, t) {
          return {
            _p: {
              name: n,
              remark: t || ""
            },
            getName: function() {
              return this._p.name;
            },
            getRemark: function() {
              return this._p.remark;
            },
            toString: function() {
              return this._p.name;
            },
            toFullString: function() {
              var i = [this._p.name];
              return this._p.remark && i.push("[" + this._p.remark + "]"), i.join("");
            }
          };
        };
        return {
          create: function(n, t) {
            return s(n, t);
          }
        };
      })(), W = (function() {
        var s = c0.create;
        return {
          SAN_HUI: ["1-7", "7-7", "10-15"],
          SAN_YUAN: ["1-15", "7-15", "10-15"],
          WU_LA: ["1-1", "5-5", "7-7", "10-1", "12-8"],
          AN_WU: ["{dz.wei}", "{dz.xu}", "{dz.chen}", "{dz.yin}", "{dz.wu}", "{dz.zi}", "{dz.you}", "{dz.shen}", "{dz.si}", "{dz.hai}", "{dz.mao}", "{dz.chou}"],
          BA_HUI: {
            "{jz.bingWu}": "天会",
            "{jz.renWu}": "地会",
            "{jz.renZi}": "人会",
            "{jz.gengWu}": "日会",
            "{jz.gengShen}": "月会",
            "{jz.xinYou}": "星辰会",
            "{jz.jiaChen}": "五行会",
            "{jz.jiaXu}": "四时会"
          },
          BA_JIE: {
            "{jq.liChun}": "东北方度仙上圣天尊同梵炁始青天君下降",
            "{jq.chunFen}": "东方玉宝星上天尊同青帝九炁天君下降",
            "{jq.liXia}": "东南方好生度命天尊同梵炁始丹天君下降",
            "{jq.xiaZhi}": "南方玄真万福天尊同赤帝三炁天君下降",
            "{jq.liQiu}": "西南方太灵虚皇天尊同梵炁始素天君下降",
            "{jq.qiuFen}": "西方太妙至极天尊同白帝七炁天君下降",
            "{jq.liDong}": "西北方无量太华天尊同梵炁始玄天君下降",
            "{jq.dongZhi}": "北方玄上玉宸天尊同黑帝五炁天君下降"
          },
          FESTIVAL: {
            "1-1": [s("天腊之辰", "天腊，此日五帝会于东方九炁青天")],
            "1-3": [s("郝真人圣诞"), s("孙真人圣诞")],
            "1-5": [s("孙祖清静元君诞")],
            "1-7": [s("举迁赏会", "此日上元赐福，天官同地水二官考校罪福")],
            "1-9": [s("玉皇上帝圣诞")],
            "1-13": [s("关圣帝君飞升")],
            "1-15": [s("上元天官圣诞"), s("老祖天师圣诞")],
            "1-19": [s("长春邱真人(邱处机)圣诞")],
            "1-28": [s("许真君(许逊天师)圣诞")],
            "2-1": [s("勾陈天皇大帝圣诞"), s("长春刘真人(刘渊然)圣诞")],
            "2-2": [s("土地正神诞"), s("姜太公圣诞")],
            "2-3": [s("文昌梓潼帝君圣诞")],
            "2-6": [s("东华帝君圣诞")],
            "2-13": [s("度人无量葛真君圣诞")],
            "2-15": [s("太清道德天尊(太上老君)圣诞")],
            "2-19": [s("慈航真人圣诞")],
            "3-1": [s("谭祖(谭处端)长真真人圣诞")],
            "3-3": [s("玄天上帝圣诞")],
            "3-6": [s("眼光娘娘圣诞")],
            "3-15": [s("天师张大真人圣诞"), s("财神赵公元帅圣诞")],
            "3-16": [s("三茅真君得道之辰"), s("中岳大帝圣诞")],
            "3-18": [s("王祖(王处一)玉阳真人圣诞"), s("后土娘娘圣诞")],
            "3-19": [s("太阳星君圣诞")],
            "3-20": [s("子孙娘娘圣诞")],
            "3-23": [s("天后妈祖圣诞")],
            "3-26": [s("鬼谷先师诞")],
            "3-28": [s("东岳大帝圣诞")],
            "4-1": [s("长生谭真君成道之辰")],
            "4-10": [s("何仙姑圣诞")],
            "4-14": [s("吕祖纯阳祖师圣诞")],
            "4-15": [s("钟离祖师圣诞")],
            "4-18": [s("北极紫微大帝圣诞"), s("泰山圣母碧霞元君诞"), s("华佗神医先师诞")],
            "4-20": [s("眼光圣母娘娘诞")],
            "4-28": [s("神农先帝诞")],
            "5-1": [s("南极长生大帝圣诞")],
            "5-5": [s("地腊之辰", "地腊，此日五帝会于南方三炁丹天"), s("南方雷祖圣诞"), s("地祗温元帅圣诞"), s("雷霆邓天君圣诞")],
            "5-11": [s("城隍爷圣诞")],
            "5-13": [s("关圣帝君降神"), s("关平太子圣诞")],
            "5-18": [s("张天师圣诞")],
            "5-20": [s("马祖丹阳真人圣诞")],
            "5-29": [s("紫青白祖师圣诞")],
            "6-1": [s("南斗星君下降")],
            "6-2": [s("南斗星君下降")],
            "6-3": [s("南斗星君下降")],
            "6-4": [s("南斗星君下降")],
            "6-5": [s("南斗星君下降")],
            "6-6": [s("南斗星君下降")],
            "6-10": [s("刘海蟾祖师圣诞")],
            "6-15": [s("灵官王天君圣诞")],
            "6-19": [s("慈航(观音)成道日")],
            "6-23": [s("火神圣诞")],
            "6-24": [s("南极大帝中方雷祖圣诞"), s("关圣帝君圣诞")],
            "6-26": [s("二郎真君圣诞")],
            "7-7": [s("道德腊之辰", "道德腊，此日五帝会于西方七炁素天"), s("庆生中会", "此日中元赦罪，地官同天水二官考校罪福")],
            "7-12": [s("西方雷祖圣诞")],
            "7-15": [s("中元地官大帝圣诞")],
            "7-18": [s("王母娘娘圣诞")],
            "7-20": [s("刘祖(刘处玄)长生真人圣诞")],
            "7-22": [s("财帛星君文财神增福相公李诡祖圣诞")],
            "7-26": [s("张三丰祖师圣诞")],
            "8-1": [s("许真君飞升日")],
            "8-3": [s("九天司命灶君诞")],
            "8-5": [s("北方雷祖圣诞")],
            "8-10": [s("北岳大帝诞辰")],
            "8-15": [s("太阴星君诞")],
            "9-1": [s("北斗九皇降世之辰")],
            "9-2": [s("北斗九皇降世之辰")],
            "9-3": [s("北斗九皇降世之辰")],
            "9-4": [s("北斗九皇降世之辰")],
            "9-5": [s("北斗九皇降世之辰")],
            "9-6": [s("北斗九皇降世之辰")],
            "9-7": [s("北斗九皇降世之辰")],
            "9-8": [s("北斗九皇降世之辰")],
            "9-9": [s("北斗九皇降世之辰"), s("斗姥元君圣诞"), s("重阳帝君圣诞"), s("玄天上帝飞升"), s("酆都大帝圣诞")],
            "9-22": [s("增福财神诞")],
            "9-23": [s("萨翁真君圣诞")],
            "9-28": [s("五显灵官马元帅圣诞")],
            "10-1": [s("民岁腊之辰", "民岁腊，此日五帝会于北方五炁黑天"), s("东皇大帝圣诞")],
            "10-3": [s("三茅应化真君圣诞")],
            "10-6": [s("天曹诸司五岳五帝圣诞")],
            "10-15": [s("下元水官大帝圣诞"), s("建生大会", "此日下元解厄，水官同天地二官考校罪福")],
            "10-18": [s("地母娘娘圣诞")],
            "10-19": [s("长春邱真君飞升")],
            "10-20": [s("虚靖天师(即三十代天师弘悟张真人)诞")],
            "11-6": [s("西岳大帝圣诞")],
            "11-9": [s("湘子韩祖圣诞")],
            "11-11": [s("太乙救苦天尊圣诞")],
            "11-26": [s("北方五道圣诞")],
            "12-8": [s("王侯腊之辰", "王侯腊，此日五帝会于上方玄都玉京")],
            "12-16": [s("南岳大帝圣诞"), s("福德正神诞")],
            "12-20": [s("鲁班先师圣诞")],
            "12-21": [s("天猷上帝圣诞")],
            "12-22": [s("重阳祖师圣诞")],
            "12-23": [s("祭灶王", "最适宜谢旧年太岁，开启拜新年太岁")],
            "12-25": [s("玉帝巡天"), s("天神下降")],
            "12-29": [s("清静孙真君(孙不二)成道")]
          }
        };
      })(), g0 = /* @__PURE__ */ (function() {
        return {
          NUMBER: [
            "{n.one}",
            "{n.two}",
            "{n.three}",
            "{n.four}",
            "{n.five}",
            "{n.six}",
            "{n.seven}",
            "{n.eight}",
            "{n.nine}"
          ],
          WU_XING: [
            "{wx.shui}",
            "{wx.tu}",
            "{wx.mu}",
            "{wx.mu}",
            "{wx.tu}",
            "{wx.jin}",
            "{wx.jin}",
            "{wx.tu}",
            "{wx.huo}"
          ],
          POSITION: [
            "{bg.kan}",
            "{bg.kun}",
            "{bg.zhen}",
            "{bg.xun}",
            "{ps.center}",
            "{bg.qian}",
            "{bg.dui}",
            "{bg.gen}",
            "{bg.li}"
          ],
          LUCK_XUAN_KONG: [
            "{s.goodLuck}",
            "{s.badLuck}",
            "{s.badLuck}",
            "{s.goodLuck}",
            "{s.badLuck}",
            "{s.goodLuck}",
            "{s.badLuck}",
            "{s.goodLuck}",
            "{s.goodLuck}"
          ],
          YIN_YANG_QI_MEN: [
            "{s.yang}",
            "{s.yin}",
            "{s.yang}",
            "{s.yang}",
            "{s.yang}",
            "{s.yin}",
            "{s.yin}",
            "{s.yang}",
            "{s.yin}"
          ],
          COLOR: [
            "{s.white}",
            "{s.black}",
            "{s.blue}",
            "{s.green}",
            "{s.yellow}",
            "{s.white}",
            "{s.red}",
            "{s.white}",
            "{s.purple}"
          ]
        };
      })(), s0 = /* @__PURE__ */ (function() {
        var s = function(t, i, u, g, d, f) {
          return n(T.fromYmdHms(t + s0.BIRTH_YEAR, i, u, g, d, f));
        }, n = function(t) {
          return {
            _p: {
              lunar: t
            },
            getLunar: function() {
              return this._p.lunar;
            },
            getYear: function() {
              return this._p.lunar.getYear() - s0.BIRTH_YEAR;
            },
            getMonth: function() {
              return this._p.lunar.getMonth();
            },
            getDay: function() {
              return this._p.lunar.getDay();
            },
            getYearInChinese: function() {
              for (var i = this.getYear() + "", u = "", g = 48, d = 0, f = i.length; d < f; d++)
                u += a.NUMBER[i.charCodeAt(d) - g];
              return u;
            },
            getMonthInChinese: function() {
              return this._p.lunar.getMonthInChinese();
            },
            getDayInChinese: function() {
              return this._p.lunar.getDayInChinese();
            },
            getFestivals: function() {
              var i = [], u = W.FESTIVAL[this.getMonth() + "-" + this.getDay()];
              u && (i = i.concat(u));
              var g = this._p.lunar.getJieQi();
              k.getMessage("jq.dongZhi") === g ? i.push(c0.create("元始天尊圣诞")) : k.getMessage("jq.xiaZhi") === g && i.push(c0.create("灵宝天尊圣诞"));
              var d = W.BA_JIE[g];
              return d && i.push(c0.create(d)), d = W.BA_HUI[this._p.lunar.getDayInGanZhi()], d && i.push(c0.create(d)), i;
            },
            _isDayIn: function(i) {
              for (var u = this.getMonth() + "-" + this.getDay(), g = 0, d = i.length; g < d; g++)
                if (u === i[g])
                  return !0;
              return !1;
            },
            isDaySanHui: function() {
              return this._isDayIn(W.SAN_HUI);
            },
            isDaySanYuan: function() {
              return this._isDayIn(W.SAN_YUAN);
            },
            isDayBaJie: function() {
              return !!W.BA_JIE[this._p.lunar.getJieQi()];
            },
            isDayWuLa: function() {
              return this._isDayIn(W.WU_LA);
            },
            isDayBaHui: function() {
              return !!W.BA_HUI[this._p.lunar.getDayInGanZhi()];
            },
            isDayMingWu: function() {
              return k.getMessage("tg.wu") === this._p.lunar.getDayGan();
            },
            isDayAnWu: function() {
              return this._p.lunar.getDayZhi() === W.AN_WU[Math.abs(this.getMonth()) - 1];
            },
            isDayWu: function() {
              return this.isDayMingWu() || this.isDayAnWu();
            },
            isDayTianShe: function() {
              var i = !1, u = this._p.lunar.getMonthZhi(), g = this._p.lunar.getDayInGanZhi();
              return [k.getMessage("dz.yin"), k.getMessage("dz.mao"), k.getMessage("dz.chen")].join(",").indexOf(u) > -1 ? k.getMessage("jz.wuYin") === g && (i = !0) : [k.getMessage("dz.si"), k.getMessage("dz.wu"), k.getMessage("dz.wei")].join(",").indexOf(u) > -1 ? k.getMessage("jz.jiaWu") === g && (i = !0) : [k.getMessage("dz.shen"), k.getMessage("dz.you"), k.getMessage("dz.xu")].join(",").indexOf(u) > -1 ? k.getMessage("jz.wuShen") === g && (i = !0) : [k.getMessage("dz.hai"), k.getMessage("dz.zi"), k.getMessage("dz.chou")].join(",").indexOf(u) > -1 && k.getMessage("jz.jiaZi") === g && (i = !0), i;
            },
            toString: function() {
              return this.getYearInChinese() + "年" + this.getMonthInChinese() + "月" + this.getDayInChinese();
            },
            toFullString: function() {
              return "道曆" + this.getYearInChinese() + "年，天運" + this._p.lunar.getYearInGanZhi() + "年，" + this._p.lunar.getMonthInGanZhi() + "月，" + this._p.lunar.getDayInGanZhi() + "日。" + this.getMonthInChinese() + "月" + this.getDayInChinese() + "日，" + this._p.lunar.getTimeZhi() + "時。";
            }
          };
        };
        return {
          BIRTH_YEAR: -2697,
          fromYmdHms: function(t, i, u, g, d, f) {
            return s(t, i, u, g, d, f);
          },
          fromYmd: function(t, i, u) {
            return s(t, i, u, 0, 0, 0);
          },
          fromLunar: function(t) {
            return n(t);
          }
        };
      })(), k = (function() {
        var s = "chs", n = s, t = !1, i = {
          chs: {
            "tg.jia": "甲",
            "tg.yi": "乙",
            "tg.bing": "丙",
            "tg.ding": "丁",
            "tg.wu": "戊",
            "tg.ji": "己",
            "tg.geng": "庚",
            "tg.xin": "辛",
            "tg.ren": "壬",
            "tg.gui": "癸",
            "dz.zi": "子",
            "dz.chou": "丑",
            "dz.yin": "寅",
            "dz.mao": "卯",
            "dz.chen": "辰",
            "dz.si": "巳",
            "dz.wu": "午",
            "dz.wei": "未",
            "dz.shen": "申",
            "dz.you": "酉",
            "dz.xu": "戌",
            "dz.hai": "亥",
            "zx.jian": "建",
            "zx.chu": "除",
            "zx.man": "满",
            "zx.ping": "平",
            "zx.ding": "定",
            "zx.zhi": "执",
            "zx.po": "破",
            "zx.wei": "危",
            "zx.cheng": "成",
            "zx.shou": "收",
            "zx.kai": "开",
            "zx.bi": "闭",
            "jz.jiaZi": "甲子",
            "jz.yiChou": "乙丑",
            "jz.bingYin": "丙寅",
            "jz.dingMao": "丁卯",
            "jz.wuChen": "戊辰",
            "jz.jiSi": "己巳",
            "jz.gengWu": "庚午",
            "jz.xinWei": "辛未",
            "jz.renShen": "壬申",
            "jz.guiYou": "癸酉",
            "jz.jiaXu": "甲戌",
            "jz.yiHai": "乙亥",
            "jz.bingZi": "丙子",
            "jz.dingChou": "丁丑",
            "jz.wuYin": "戊寅",
            "jz.jiMao": "己卯",
            "jz.gengChen": "庚辰",
            "jz.xinSi": "辛巳",
            "jz.renWu": "壬午",
            "jz.guiWei": "癸未",
            "jz.jiaShen": "甲申",
            "jz.yiYou": "乙酉",
            "jz.bingXu": "丙戌",
            "jz.dingHai": "丁亥",
            "jz.wuZi": "戊子",
            "jz.jiChou": "己丑",
            "jz.gengYin": "庚寅",
            "jz.xinMao": "辛卯",
            "jz.renChen": "壬辰",
            "jz.guiSi": "癸巳",
            "jz.jiaWu": "甲午",
            "jz.yiWei": "乙未",
            "jz.bingShen": "丙申",
            "jz.dingYou": "丁酉",
            "jz.wuXu": "戊戌",
            "jz.jiHai": "己亥",
            "jz.gengZi": "庚子",
            "jz.xinChou": "辛丑",
            "jz.renYin": "壬寅",
            "jz.guiMao": "癸卯",
            "jz.jiaChen": "甲辰",
            "jz.yiSi": "乙巳",
            "jz.bingWu": "丙午",
            "jz.dingWei": "丁未",
            "jz.wuShen": "戊申",
            "jz.jiYou": "己酉",
            "jz.gengXu": "庚戌",
            "jz.xinHai": "辛亥",
            "jz.renZi": "壬子",
            "jz.guiChou": "癸丑",
            "jz.jiaYin": "甲寅",
            "jz.yiMao": "乙卯",
            "jz.bingChen": "丙辰",
            "jz.dingSi": "丁巳",
            "jz.wuWu": "戊午",
            "jz.jiWei": "己未",
            "jz.gengShen": "庚申",
            "jz.xinYou": "辛酉",
            "jz.renXu": "壬戌",
            "jz.guiHai": "癸亥",
            "sx.rat": "鼠",
            "sx.ox": "牛",
            "sx.tiger": "虎",
            "sx.rabbit": "兔",
            "sx.dragon": "龙",
            "sx.snake": "蛇",
            "sx.horse": "马",
            "sx.goat": "羊",
            "sx.monkey": "猴",
            "sx.rooster": "鸡",
            "sx.dog": "狗",
            "sx.pig": "猪",
            "dw.long": "龙",
            "dw.niu": "牛",
            "dw.gou": "狗",
            "dw.yang": "羊",
            "dw.tu": "兔",
            "dw.shu": "鼠",
            "dw.ji": "鸡",
            "dw.ma": "马",
            "dw.hu": "虎",
            "dw.zhu": "猪",
            "dw.hou": "猴",
            "dw.she": "蛇",
            "dw.huLi": "狐",
            "dw.yan": "燕",
            "dw.bao": "豹",
            "dw.yuan": "猿",
            "dw.yin": "蚓",
            "dw.lu": "鹿",
            "dw.wu": "乌",
            "dw.jiao": "蛟",
            "dw.lang": "狼",
            "dw.fu": "蝠",
            "dw.zhang": "獐",
            "dw.xu": "獝",
            "dw.xie": "獬",
            "dw.han": "犴",
            "dw.he": "貉",
            "dw.zhi": "彘",
            "wx.jin": "金",
            "wx.mu": "木",
            "wx.shui": "水",
            "wx.huo": "火",
            "wx.tu": "土",
            "wx.ri": "日",
            "wx.yue": "月",
            "n.zero": "〇",
            "n.one": "一",
            "n.two": "二",
            "n.three": "三",
            "n.four": "四",
            "n.five": "五",
            "n.six": "六",
            "n.seven": "七",
            "n.eight": "八",
            "n.nine": "九",
            "n.ten": "十",
            "n.eleven": "十一",
            "n.twelve": "十二",
            "d.one": "初一",
            "d.two": "初二",
            "d.three": "初三",
            "d.four": "初四",
            "d.five": "初五",
            "d.six": "初六",
            "d.seven": "初七",
            "d.eight": "初八",
            "d.nine": "初九",
            "d.ten": "初十",
            "d.eleven": "十一",
            "d.twelve": "十二",
            "d.thirteen": "十三",
            "d.fourteen": "十四",
            "d.fifteen": "十五",
            "d.sixteen": "十六",
            "d.seventeen": "十七",
            "d.eighteen": "十八",
            "d.nighteen": "十九",
            "d.twenty": "二十",
            "d.twentyOne": "廿一",
            "d.twentyTwo": "廿二",
            "d.twentyThree": "廿三",
            "d.twentyFour": "廿四",
            "d.twentyFive": "廿五",
            "d.twentySix": "廿六",
            "d.twentySeven": "廿七",
            "d.twentyEight": "廿八",
            "d.twentyNine": "廿九",
            "d.thirty": "三十",
            "m.one": "正",
            "m.two": "二",
            "m.three": "三",
            "m.four": "四",
            "m.five": "五",
            "m.six": "六",
            "m.seven": "七",
            "m.eight": "八",
            "m.nine": "九",
            "m.ten": "十",
            "m.eleven": "冬",
            "m.twelve": "腊",
            "w.sun": "日",
            "w.mon": "一",
            "w.tues": "二",
            "w.wed": "三",
            "w.thur": "四",
            "w.fri": "五",
            "w.sat": "六",
            "xz.aries": "白羊",
            "xz.taurus": "金牛",
            "xz.gemini": "双子",
            "xz.cancer": "巨蟹",
            "xz.leo": "狮子",
            "xz.virgo": "处女",
            "xz.libra": "天秤",
            "xz.scorpio": "天蝎",
            "xz.sagittarius": "射手",
            "xz.capricornus": "摩羯",
            "xz.aquarius": "水瓶",
            "xz.pisces": "双鱼",
            "bg.qian": "乾",
            "bg.kun": "坤",
            "bg.zhen": "震",
            "bg.xun": "巽",
            "bg.kan": "坎",
            "bg.li": "离",
            "bg.gen": "艮",
            "bg.dui": "兑",
            "ps.center": "中",
            "ps.dong": "东",
            "ps.nan": "南",
            "ps.xi": "西",
            "ps.bei": "北",
            "ps.zhong": "中宫",
            "ps.zhengDong": "正东",
            "ps.zhengNan": "正南",
            "ps.zhengXi": "正西",
            "ps.zhengBei": "正北",
            "ps.dongBei": "东北",
            "ps.dongNan": "东南",
            "ps.xiBei": "西北",
            "ps.xiNan": "西南",
            "ps.wai": "外",
            "ps.fangNei": "房内",
            "jq.dongZhi": "冬至",
            "jq.xiaoHan": "小寒",
            "jq.daHan": "大寒",
            "jq.liChun": "立春",
            "jq.yuShui": "雨水",
            "jq.jingZhe": "惊蛰",
            "jq.chunFen": "春分",
            "jq.qingMing": "清明",
            "jq.guYu": "谷雨",
            "jq.liXia": "立夏",
            "jq.xiaoMan": "小满",
            "jq.mangZhong": "芒种",
            "jq.xiaZhi": "夏至",
            "jq.xiaoShu": "小暑",
            "jq.daShu": "大暑",
            "jq.liQiu": "立秋",
            "jq.chuShu": "处暑",
            "jq.baiLu": "白露",
            "jq.qiuFen": "秋分",
            "jq.hanLu": "寒露",
            "jq.shuangJiang": "霜降",
            "jq.liDong": "立冬",
            "jq.xiaoXue": "小雪",
            "jq.daXue": "大雪",
            "sn.qingLong": "青龙",
            "sn.baiHu": "白虎",
            "sn.zhuQue": "朱雀",
            "sn.xuanWu": "玄武",
            "sn.mingTang": "明堂",
            "sn.tianXing": "天刑",
            "sn.tianDe": "天德",
            "sn.jinKui": "金匮",
            "sn.yuTang": "玉堂",
            "sn.siMing": "司命",
            "sn.tianLao": "天牢",
            "sn.gouChen": "勾陈",
            "sn.tianEn": "天恩",
            "sn.muCang": "母仓",
            "sn.shiYang": "时阳",
            "sn.shengQi": "生气",
            "sn.yiHou": "益后",
            "sn.zaiSha": "灾煞",
            "sn.tianHuo": "天火",
            "sn.siJi": "四忌",
            "sn.baLong": "八龙",
            "sn.fuRi": "复日",
            "sn.xuShi": "续世",
            "sn.yueSha": "月煞",
            "sn.yueXu": "月虚",
            "sn.xueZhi": "血支",
            "sn.tianZei": "天贼",
            "sn.wuXu": "五虚",
            "sn.tuFu": "土符",
            "sn.guiJi": "归忌",
            "sn.xueJi": "血忌",
            "sn.yueDe": "月德",
            "sn.yueEn": "月恩",
            "sn.siXiang": "四相",
            "sn.wangRi": "王日",
            "sn.tianCang": "天仓",
            "sn.buJiang": "不将",
            "sn.wuHe": "五合",
            "sn.mingFeiDui": "鸣吠对",
            "sn.yueJian": "月建",
            "sn.xiaoShi": "小时",
            "sn.tuHu": "土府",
            "sn.wangWang": "往亡",
            "sn.yaoAn": "要安",
            "sn.siShen": "死神",
            "sn.tianMa": "天马",
            "sn.jiuHu": "九虎",
            "sn.qiNiao": "七鸟",
            "sn.liuShe": "六蛇",
            "sn.guanRi": "官日",
            "sn.jiQi": "吉期",
            "sn.yuYu": "玉宇",
            "sn.daShi": "大时",
            "sn.daBai": "大败",
            "sn.xianChi": "咸池",
            "sn.shouRi": "守日",
            "sn.tianWu": "天巫",
            "sn.fuDe": "福德",
            "sn.liuYi": "六仪",
            "sn.jinTang": "金堂",
            "sn.yanDui": "厌对",
            "sn.zhaoYao": "招摇",
            "sn.jiuKong": "九空",
            "sn.jiuKan": "九坎",
            "sn.jiuJiao": "九焦",
            "sn.xiangRi": "相日",
            "sn.baoGuang": "宝光",
            "sn.tianGang": "天罡",
            "sn.yueXing": "月刑",
            "sn.yueHai": "月害",
            "sn.youHuo": "游祸",
            "sn.chongRi": "重日",
            "sn.shiDe": "时德",
            "sn.minRi": "民日",
            "sn.sanHe": "三合",
            "sn.linRi": "临日",
            "sn.shiYin": "时阴",
            "sn.mingFei": "鸣吠",
            "sn.siQi": "死气",
            "sn.diNang": "地囊",
            "sn.yueDeHe": "月德合",
            "sn.jingAn": "敬安",
            "sn.puHu": "普护",
            "sn.jieShen": "解神",
            "sn.xiaoHao": "小耗",
            "sn.tianDeHe": "天德合",
            "sn.yueKong": "月空",
            "sn.yiMa": "驿马",
            "sn.tianHou": "天后",
            "sn.chuShen": "除神",
            "sn.yuePo": "月破",
            "sn.daHao": "大耗",
            "sn.wuLi": "五离",
            "sn.yinDe": "阴德",
            "sn.fuSheng": "福生",
            "sn.tianLi": "天吏",
            "sn.zhiSi": "致死",
            "sn.yuanWu": "元武",
            "sn.yangDe": "阳德",
            "sn.tianXi": "天喜",
            "sn.tianYi": "天医",
            "sn.yueYan": "月厌",
            "sn.diHuo": "地火",
            "sn.fourHit": "四击",
            "sn.daSha": "大煞",
            "sn.daHui": "大会",
            "sn.tianYuan": "天愿",
            "sn.liuHe": "六合",
            "sn.wuFu": "五富",
            "sn.shengXin": "圣心",
            "sn.heKui": "河魁",
            "sn.jieSha": "劫煞",
            "sn.siQiong": "四穷",
            "sn.chuShuiLong": "触水龙",
            "sn.baFeng": "八风",
            "sn.tianShe": "天赦",
            "sn.wuMu": "五墓",
            "sn.baZhuan": "八专",
            "sn.yinCuo": "阴错",
            "sn.siHao": "四耗",
            "sn.yangCuo": "阳错",
            "sn.siFei": "四废",
            "sn.sanYin": "三阴",
            "sn.xiaoHui": "小会",
            "sn.yinDaoChongYang": "阴道冲阳",
            "sn.danYin": "单阴",
            "sn.guChen": "孤辰",
            "sn.yinWei": "阴位",
            "sn.xingHen": "行狠",
            "sn.liaoLi": "了戾",
            "sn.jueYin": "绝阴",
            "sn.chunYang": "纯阳",
            "sn.suiBo": "岁薄",
            "sn.yinYangJiaoPo": "阴阳交破",
            "sn.yinYangJuCuo": "阴阳俱错",
            "sn.yinYangJiChong": "阴阳击冲",
            "sn.zhuZhen": "逐阵",
            "sn.yangCuoYinChong": "阳错阴冲",
            "sn.qiFu": "七符",
            "sn.tianGou": "天狗",
            "sn.chengRi": "成日",
            "sn.tianFu": "天符",
            "sn.guYang": "孤阳",
            "sn.jueYang": "绝阳",
            "sn.chunYin": "纯阴",
            "sn.yinShen": "阴神",
            "sn.jieChu": "解除",
            "sn.yangPoYinChong": "阳破阴冲",
            "sn.sanSang": "三丧",
            "sn.guiKu": "鬼哭",
            "sn.daTui": "大退",
            "sn.siLi": "四离",
            "ss.biJian": "比肩",
            "ss.jieCai": "劫财",
            "ss.shiShen": "食神",
            "ss.shangGuan": "伤官",
            "ss.pianCai": "偏财",
            "ss.zhengCai": "正财",
            "ss.qiSha": "七杀",
            "ss.zhengGuan": "正官",
            "ss.pianYin": "偏印",
            "ss.zhengYin": "正印",
            "s.none": "无",
            "s.huangDao": "黄道",
            "s.heiDao": "黑道",
            "s.goodLuck": "吉",
            "s.badLuck": "凶",
            "s.yin": "阴",
            "s.yang": "阳",
            "s.white": "白",
            "s.black": "黑",
            "s.blue": "碧",
            "s.green": "绿",
            "s.yellow": "黄",
            "s.red": "赤",
            "s.purple": "紫",
            "jr.chuXi": "除夕",
            "jr.chunJie": "春节",
            "jr.yuanXiao": "元宵节",
            "jr.longTou": "龙头节",
            "jr.duanWu": "端午节",
            "jr.qiXi": "七夕节",
            "jr.zhongQiu": "中秋节",
            "jr.chongYang": "重阳节",
            "jr.laBa": "腊八节",
            "jr.yuanDan": "元旦节",
            "jr.qingRen": "情人节",
            "jr.fuNv": "妇女节",
            "jr.zhiShu": "植树节",
            "jr.xiaoFei": "消费者权益日",
            "jr.wuYi": "劳动节",
            "jr.qingNian": "青年节",
            "jr.erTong": "儿童节",
            "jr.yuRen": "愚人节",
            "jr.jianDang": "建党节",
            "jr.jianJun": "建军节",
            "jr.jiaoShi": "教师节",
            "jr.guoQing": "国庆节",
            "jr.wanShengYe": "万圣节前夜",
            "jr.wanSheng": "万圣节",
            "jr.pingAn": "平安夜",
            "jr.shengDan": "圣诞节",
            "ds.changSheng": "长生",
            "ds.muYu": "沐浴",
            "ds.guanDai": "冠带",
            "ds.linGuan": "临官",
            "ds.diWang": "帝旺",
            "ds.shuai": "衰",
            "ds.bing": "病",
            "ds.si": "死",
            "ds.mu": "墓",
            "ds.jue": "绝",
            "ds.tai": "胎",
            "ds.yang": "养",
            "h.first": "初候",
            "h.second": "二候",
            "h.third": "三候",
            "h.qiuYinJie": "蚯蚓结",
            "h.miJiao": "麋角解",
            "h.shuiQuan": "水泉动",
            "h.yanBei": "雁北乡",
            "h.queShi": "鹊始巢",
            "h.zhiShi": "雉始雊",
            "h.jiShi": "鸡始乳",
            "h.zhengNiao": "征鸟厉疾",
            "h.shuiZe": "水泽腹坚",
            "h.dongFeng": "东风解冻",
            "h.zheChongShiZhen": "蛰虫始振",
            "h.yuZhi": "鱼陟负冰",
            "h.taJi": "獭祭鱼",
            "h.houYan": "候雁北",
            "h.caoMuMengDong": "草木萌动",
            "h.taoShi": "桃始华",
            "h.cangGeng": "仓庚鸣",
            "h.yingHua": "鹰化为鸠",
            "h.xuanNiaoZhi": "玄鸟至",
            "h.leiNai": "雷乃发声",
            "h.shiDian": "始电",
            "h.tongShi": "桐始华",
            "h.tianShu": "田鼠化为鴽",
            "h.hongShi": "虹始见",
            "h.pingShi": "萍始生",
            "h.mingJiu": "鸣鸠拂其羽",
            "h.daiSheng": "戴胜降于桑",
            "h.louGuo": "蝼蝈鸣",
            "h.qiuYinChu": "蚯蚓出",
            "h.wangGua": "王瓜生",
            "h.kuCai": "苦菜秀",
            "h.miCao": "靡草死",
            "h.maiQiu": "麦秋至",
            "h.tangLang": "螳螂生",
            "h.juShi": "鵙始鸣",
            "h.fanShe": "反舌无声",
            "h.luJia": "鹿角解",
            "h.tiaoShi": "蜩始鸣",
            "h.banXia": "半夏生",
            "h.wenFeng": "温风至",
            "h.xiShuai": "蟋蟀居壁",
            "h.yingShi": "鹰始挚",
            "h.fuCao": "腐草为萤",
            "h.tuRun": "土润溽暑",
            "h.daYu": "大雨行时",
            "h.liangFeng": "凉风至",
            "h.baiLu": "白露降",
            "h.hanChan": "寒蝉鸣",
            "h.yingNai": "鹰乃祭鸟",
            "h.tianDi": "天地始肃",
            "h.heNai": "禾乃登",
            "h.hongYanLai": "鸿雁来",
            "h.xuanNiaoGui": "玄鸟归",
            "h.qunNiao": "群鸟养羞",
            "h.leiShi": "雷始收声",
            "h.zheChongPiHu": "蛰虫坯户",
            "h.shuiShiHe": "水始涸",
            "h.hongYanLaiBin": "鸿雁来宾",
            "h.queRu": "雀入大水为蛤",
            "h.juYou": "菊有黄花",
            "h.caiNai": "豺乃祭兽",
            "h.caoMuHuangLuo": "草木黄落",
            "h.zheChongXianFu": "蛰虫咸俯",
            "h.shuiShiBing": "水始冰",
            "h.diShi": "地始冻",
            "h.zhiRu": "雉入大水为蜃",
            "h.hongCang": "虹藏不见",
            "h.tianQi": "天气上升地气下降",
            "h.biSe": "闭塞而成冬",
            "h.heDan": "鹖鴠不鸣",
            "h.huShi": "虎始交",
            "h.liTing": "荔挺出",
            "ts.zhan": "占",
            "ts.hu": "户",
            "ts.win": "窗",
            "ts.fang": "房",
            "ts.chuang": "床",
            "ts.lu": "炉",
            "ts.zao": "灶",
            "ts.dui": "碓",
            "ts.mo": "磨",
            "ts.xi": "栖",
            "ts.chu": "厨",
            "ts.ce": "厕",
            "ts.cang": "仓",
            "ts.cangKu": "仓库",
            "ts.daMen": "大门",
            "ts.men": "门",
            "ts.tang": "堂",
            "ly.xianSheng": "先胜",
            "ly.xianFu": "先负",
            "ly.youYin": "友引",
            "ly.foMie": "佛灭",
            "ly.daAn": "大安",
            "ly.chiKou": "赤口",
            "yj.jiSi": "祭祀",
            "yj.qiFu": "祈福",
            "yj.qiuSi": "求嗣",
            "yj.kaiGuang": "开光",
            "yj.suHui": "塑绘",
            "yj.qiJiao": "齐醮",
            "yj.zhaiJiao": "斋醮",
            "yj.muYu": "沐浴",
            "yj.chouShen": "酬神",
            "yj.zaoMiao": "造庙",
            "yj.siZhao": "祀灶",
            "yj.fenXiang": "焚香",
            "yj.xieTu": "谢土",
            "yj.chuHuo": "出火",
            "yj.diaoKe": "雕刻",
            "yj.jiaQu": "嫁娶",
            "yj.DingHun": "订婚",
            "yj.naCai": "纳采",
            "yj.wenMing": "问名",
            "yj.naXu": "纳婿",
            "yj.guiNing": "归宁",
            "yj.anChuang": "安床",
            "yj.heZhang": "合帐",
            "yj.guanJi": "冠笄",
            "yj.dingMeng": "订盟",
            "yj.jinRenKou": "进人口",
            "yj.caiYi": "裁衣",
            "yj.wanMian": "挽面",
            "yj.kaiRong": "开容",
            "yj.xiuFen": "修坟",
            "yj.qiZuan": "启钻",
            "yj.poTu": "破土",
            "yj.anZang": "安葬",
            "yj.liBei": "立碑",
            "yj.chengFu": "成服",
            "yj.chuFu": "除服",
            "yj.kaiShengFen": "开生坟",
            "yj.heShouMu": "合寿木",
            "yj.ruLian": "入殓",
            "yj.yiJiu": "移柩",
            "yj.puDu": "普渡",
            "yj.ruZhai": "入宅",
            "yj.anXiang": "安香",
            "yj.anMen": "安门",
            "yj.xiuZao": "修造",
            "yj.qiJi": "起基",
            "yj.dongTu": "动土",
            "yj.shangLiang": "上梁",
            "yj.shuZhu": "竖柱",
            "yj.kaiJing": "开井开池",
            "yj.zuoBei": "作陂放水",
            "yj.chaiXie": "拆卸",
            "yj.poWu": "破屋",
            "yj.huaiYuan": "坏垣",
            "yj.buYuan": "补垣",
            "yj.faMuZuoLiang": "伐木做梁",
            "yj.zuoZhao": "作灶",
            "yj.jieChu": "解除",
            "yj.kaiZhuYan": "开柱眼",
            "yj.chuanPing": "穿屏扇架",
            "yj.gaiWuHeJi": "盖屋合脊",
            "yj.kaiCe": "开厕",
            "yj.zaoCang": "造仓",
            "yj.saiXue": "塞穴",
            "yj.pingZhi": "平治道涂",
            "yj.zaoQiao": "造桥",
            "yj.zuoCe": "作厕",
            "yj.zhuDi": "筑堤",
            "yj.kaiChi": "开池",
            "yj.faMu": "伐木",
            "yj.kaiQu": "开渠",
            "yj.jueJing": "掘井",
            "yj.saoShe": "扫舍",
            "yj.fangShui": "放水",
            "yj.zaoWu": "造屋",
            "yj.heJi": "合脊",
            "yj.zaoChuChou": "造畜稠",
            "yj.xiuMen": "修门",
            "yj.dingSang": "定磉",
            "yj.zuoLiang": "作梁",
            "yj.xiuShi": "修饰垣墙",
            "yj.jiaMa": "架马",
            "yj.kaiShi": "开市",
            "yj.guaBian": "挂匾",
            "yj.naChai": "纳财",
            "yj.qiuCai": "求财",
            "yj.kaiCang": "开仓",
            "yj.maiChe": "买车",
            "yj.zhiChan": "置产",
            "yj.guYong": "雇佣",
            "yj.chuHuoCai": "出货财",
            "yj.anJiXie": "安机械",
            "yj.zaoCheQi": "造车器",
            "yj.jingLuo": "经络",
            "yj.yunNiang": "酝酿",
            "yj.zuoRan": "作染",
            "yj.guZhu": "鼓铸",
            "yj.zaoChuan": "造船",
            "yj.geMi": "割蜜",
            "yj.zaiZhong": "栽种",
            "yj.quYu": "取渔",
            "yj.jieWang": "结网",
            "yj.muYang": "牧养",
            "yj.anDuiWei": "安碓磑",
            "yj.xiYi": "习艺",
            "yj.ruXue": "入学",
            "yj.liFa": "理发",
            "yj.tanBing": "探病",
            "yj.jianGui": "见贵",
            "yj.chengChuan": "乘船",
            "yj.duShui": "渡水",
            "yj.zhenJiu": "针灸",
            "yj.chuXing": "出行",
            "yj.yiXi": "移徙",
            "yj.fenJu": "分居",
            "yj.TiTou": "剃头",
            "yj.zhengShou": "整手足甲",
            "yj.naChu": "纳畜",
            "yj.buZhuo": "捕捉",
            "yj.tianLie": "畋猎",
            "yj.jiaoNiuMa": "教牛马",
            "yj.huiQinYou": "会亲友",
            "yj.fuRen": "赴任",
            "yj.qiuYi": "求医",
            "yj.zhiBing": "治病",
            "yj.ciSong": "词讼",
            "yj.qiJiDongTu": "起基动土",
            "yj.poWuHuaiYuan": "破屋坏垣",
            "yj.gaiWu": "盖屋",
            "yj.zaoCangKu": "造仓库",
            "yj.liQuanJiaoYi": "立券交易",
            "yj.jiaoYi": "交易",
            "yj.liQuan": "立券",
            "yj.anJi": "安机",
            "yj.huiYou": "会友",
            "yj.qiuYiLiaoBing": "求医疗病",
            "yj.zhuShi": "诸事不宜",
            "yj.yuShi": "馀事勿取",
            "yj.xingSang": "行丧",
            "yj.duanYi": "断蚁",
            "yj.guiXiu": "归岫",
            "xx.bi": "毕",
            "xx.yi": "翼",
            "xx.ji": "箕",
            "xx.kui": "奎",
            "xx.gui": "鬼",
            "xx.di": "氐",
            "xx.xu": "虚",
            "xx.wei": "危",
            "xx.zi": "觜",
            "xx.zhen": "轸",
            "xx.dou": "斗",
            "xx.lou": "娄",
            "xx.liu": "柳",
            "xx.fang": "房",
            "xx.xin": "心",
            "xx.shi": "室",
            "xx.can": "参",
            "xx.jiao": "角",
            "xx.niu": "牛",
            "xx.vei": "胃",
            "xx.xing": "星",
            "xx.zhang": "张",
            "xx.tail": "尾",
            "xx.qiang": "壁",
            "xx.jing": "井",
            "xx.kang": "亢",
            "xx.nv": "女",
            "xx.mao": "昴",
            "sz.chun": "春",
            "sz.xia": "夏",
            "sz.qiu": "秋",
            "sz.dong": "冬",
            "od.first": "孟",
            "od.second": "仲",
            "od.third": "季",
            "yx.shuo": "朔",
            "yx.jiShuo": "既朔",
            "yx.eMeiXin": "蛾眉新",
            "yx.eMei": "蛾眉",
            "yx.xi": "夕",
            "yx.shangXian": "上弦",
            "yx.jiuYe": "九夜",
            "yx.night": "宵",
            "yx.jianYingTu": "渐盈凸",
            "yx.xiaoWang": "小望",
            "yx.wang": "望",
            "yx.jiWang": "既望",
            "yx.liDai": "立待",
            "yx.juDai": "居待",
            "yx.qinDai": "寝待",
            "yx.gengDai": "更待",
            "yx.jianKuiTu": "渐亏凸",
            "yx.xiaXian": "下弦",
            "yx.youMing": "有明",
            "yx.eMeiCan": "蛾眉残",
            "yx.can": "残",
            "yx.xiao": "晓",
            "yx.hui": "晦",
            "ny.sangZhe": "桑柘",
            "ny.baiLa": "白蜡",
            "ny.yangLiu": "杨柳",
            "ny.jinBo": "金箔",
            "ny.haiZhong": "海中",
            "ny.daHai": "大海",
            "ny.shaZhong": "沙中",
            "ny.luZhong": "炉中",
            "ny.shanXia": "山下",
            "ny.daLin": "大林",
            "ny.pingDi": "平地",
            "ny.luPang": "路旁",
            "ny.biShang": "壁上",
            "ny.jianFeng": "剑锋",
            "ny.shanTou": "山头",
            "ny.fuDeng": "覆灯",
            "ny.jianXia": "涧下",
            "ny.tianHe": "天河",
            "ny.chengTou": "城头",
            "ny.daYi": "大驿",
            "ny.chaiChuan": "钗钏",
            "ny.quanZhong": "泉中",
            "ny.daXi": "大溪",
            "ny.wuShang": "屋上",
            "ny.piLi": "霹雳",
            "ny.tianShang": "天上",
            "ny.songBo": "松柏",
            "ny.shiLiu": "石榴",
            "ny.changLiu": "长流"
          },
          en: {
            "tg.jia": "Jia",
            "tg.yi": "Yi",
            "tg.bing": "Bing",
            "tg.ding": "Ding",
            "tg.wu": "Wu",
            "tg.ji": "Ji",
            "tg.geng": "Geng",
            "tg.xin": "Xin",
            "tg.ren": "Ren",
            "tg.gui": "Gui",
            "dz.zi": "Zi",
            "dz.chou": "Chou",
            "dz.yin": "Yin",
            "dz.mao": "Mao",
            "dz.chen": "Chen",
            "dz.si": "Si",
            "dz.wu": "Wu",
            "dz.wei": "Wei",
            "dz.shen": "Shen",
            "dz.you": "You",
            "dz.xu": "Xu",
            "dz.hai": "Hai",
            "zx.jian": "Build",
            "zx.chu": "Remove",
            "zx.man": "Full",
            "zx.ping": "Flat",
            "zx.ding": "Stable",
            "zx.zhi": "Hold",
            "zx.po": "Break",
            "zx.wei": "Danger",
            "zx.cheng": "Complete",
            "zx.shou": "Collect",
            "zx.kai": "Open",
            "zx.bi": "Close",
            "jz.jiaZi": "JiaZi",
            "jz.yiChou": "YiChou",
            "jz.bingYin": "BingYin",
            "jz.dingMao": "DingMao",
            "jz.wuChen": "WuChen",
            "jz.jiSi": "JiSi",
            "jz.gengWu": "GengWu",
            "jz.xinWei": "XinWei",
            "jz.renShen": "RenShen",
            "jz.guiYou": "GuiYou",
            "jz.jiaXu": "JiaXu",
            "jz.yiHai": "YiHai",
            "jz.bingZi": "BingZi",
            "jz.dingChou": "DingChou",
            "jz.wuYin": "WuYin",
            "jz.jiMao": "JiMao",
            "jz.gengChen": "GengChen",
            "jz.xinSi": "XinSi",
            "jz.renWu": "RenWu",
            "jz.guiWei": "GuiWei",
            "jz.jiaShen": "JiaShen",
            "jz.yiYou": "YiYou",
            "jz.bingXu": "BingXu",
            "jz.dingHai": "DingHai",
            "jz.wuZi": "WuZi",
            "jz.jiChou": "JiChou",
            "jz.gengYin": "GengYin",
            "jz.xinMao": "XinMao",
            "jz.renChen": "RenChen",
            "jz.guiSi": "GuiSi",
            "jz.jiaWu": "JiaWu",
            "jz.yiWei": "YiWei",
            "jz.bingShen": "BingShen",
            "jz.dingYou": "DingYou",
            "jz.wuXu": "WuXu",
            "jz.jiHai": "JiHai",
            "jz.gengZi": "GengZi",
            "jz.xinChou": "XinChou",
            "jz.renYin": "RenYin",
            "jz.guiMao": "GuiMao",
            "jz.jiaChen": "JiaChen",
            "jz.yiSi": "YiSi",
            "jz.bingWu": "BingWu",
            "jz.dingWei": "DingWei",
            "jz.wuShen": "WuShen",
            "jz.jiYou": "JiYou",
            "jz.gengXu": "GengXu",
            "jz.xinHai": "XinHai",
            "jz.renZi": "RenZi",
            "jz.guiChou": "GuiChou",
            "jz.jiaYin": "JiaYin",
            "jz.yiMao": "YiMao",
            "jz.bingChen": "BingChen",
            "jz.dingSi": "DingSi",
            "jz.wuWu": "WuWu",
            "jz.jiWei": "JiWei",
            "jz.gengShen": "GengShen",
            "jz.xinYou": "XinYou",
            "jz.renXu": "RenXu",
            "jz.guiHai": "GuiHai",
            "sx.rat": "Rat",
            "sx.ox": "Ox",
            "sx.tiger": "Tiger",
            "sx.rabbit": "Rabbit",
            "sx.dragon": "Dragon",
            "sx.snake": "Snake",
            "sx.horse": "Horse",
            "sx.goat": "Goat",
            "sx.monkey": "Monkey",
            "sx.rooster": "Rooster",
            "sx.dog": "Dog",
            "sx.pig": "Pig",
            "dw.long": "Dragon",
            "dw.niu": "Ox",
            "dw.gou": "Dog",
            "dw.yang": "Goat",
            "dw.tu": "Rabbit",
            "dw.shu": "Rat",
            "dw.ji": "Rooster",
            "dw.ma": "Horse",
            "dw.hu": "Tiger",
            "dw.zhu": "Pig",
            "dw.hou": "Monkey",
            "dw.she": "Snake",
            "dw.huLi": "Fox",
            "dw.yan": "Swallow",
            "dw.bao": "Leopard",
            "dw.yuan": "Ape",
            "dw.yin": "Earthworm",
            "dw.lu": "Deer",
            "dw.wu": "Crow",
            "dw.lang": "Wolf",
            "dw.fu": "Bat",
            "wx.jin": "Metal",
            "wx.mu": "Wood",
            "wx.shui": "Water",
            "wx.huo": "Fire",
            "wx.tu": "Earth",
            "wx.ri": "Sun",
            "wx.yue": "Moon",
            "n.zero": "0",
            "n.one": "1",
            "n.two": "2",
            "n.three": "3",
            "n.four": "4",
            "n.five": "5",
            "n.six": "6",
            "n.seven": "7",
            "n.eight": "8",
            "n.nine": "9",
            "n.ten": "10",
            "n.eleven": "11",
            "n.twelve": "12",
            "w.sun": "Sunday",
            "w.mon": "Monday",
            "w.tues": "Tuesday",
            "w.wed": "Wednesday",
            "w.thur": "Thursday",
            "w.fri": "Friday",
            "w.sat": "Saturday",
            "xz.aries": "Aries",
            "xz.taurus": "Taurus",
            "xz.gemini": "Gemini",
            "xz.cancer": "Cancer",
            "xz.leo": "Leo",
            "xz.virgo": "Virgo",
            "xz.libra": "Libra",
            "xz.scorpio": "Scorpio",
            "xz.sagittarius": "Sagittarius",
            "xz.capricornus": "Capricornus",
            "xz.aquarius": "Aquarius",
            "xz.pisces": "Pisces",
            "bg.qian": "Qian",
            "bg.kun": "Kun",
            "bg.zhen": "Zhen",
            "bg.xun": "Xun",
            "bg.kan": "Kan",
            "bg.li": "Li",
            "bg.gen": "Gen",
            "bg.dui": "Dui",
            "ps.center": "Center",
            "ps.dong": "East",
            "ps.nan": "South",
            "ps.xi": "West",
            "ps.bei": "North",
            "ps.zhong": "Center",
            "ps.zhengDong": "East",
            "ps.zhengNan": "South",
            "ps.zhengXi": "West",
            "ps.zhengBei": "North",
            "ps.dongBei": "Northeast",
            "ps.dongNan": "Southeast",
            "ps.xiBei": "Northwest",
            "ps.xiNan": "Southwest",
            "jq.dongZhi": "Winter Solstice",
            "jq.xiaoHan": "Lesser Cold",
            "jq.daHan": "Great Cold",
            "jq.liChun": "Spring Beginning",
            "jq.yuShui": "Rain Water",
            "jq.jingZhe": "Awakening from Hibernation",
            "jq.chunFen": "Spring Equinox",
            "jq.qingMing": "Fresh Green",
            "jq.guYu": "Grain Rain",
            "jq.liXia": "Beginning of Summer",
            "jq.xiaoMan": "Lesser Fullness",
            "jq.mangZhong": "Grain in Ear",
            "jq.xiaZhi": "Summer Solstice",
            "jq.xiaoShu": "Lesser Heat",
            "jq.daShu": "Greater Heat",
            "jq.liQiu": "Beginning of Autumn",
            "jq.chuShu": "End of Heat",
            "jq.baiLu": "White Dew",
            "jq.qiuFen": "Autumnal Equinox",
            "jq.hanLu": "Cold Dew",
            "jq.shuangJiang": "First Frost",
            "jq.liDong": "Beginning of Winter",
            "jq.xiaoXue": "Light Snow",
            "jq.daXue": "Heavy Snow",
            "sn.qingLong": "Azure Dragon",
            "sn.baiHu": "White Tiger",
            "sn.zhuQue": "Rosefinch",
            "sn.xuanWu": "Black Tortoise",
            "sn.tianEn": "Serene Grace",
            "sn.siShen": "Death",
            "sn.tianMa": "Pegasus",
            "sn.baLong": "Eight Dragon",
            "sn.jiuHu": "Nine Tiger",
            "sn.qiNiao": "Seven Bird",
            "sn.liuShe": "Six Snake",
            "s.none": "None",
            "s.goodLuck": "Good luck",
            "s.badLuck": "Bad luck",
            "s.yin": "Yin",
            "s.yang": "Yang",
            "s.white": "White",
            "s.black": "Black",
            "s.blue": "Blue",
            "s.green": "Green",
            "s.yellow": "Yellow",
            "s.red": "Red",
            "s.purple": "Purple",
            "jr.chuXi": "Chinese New Year's Eve",
            "jr.chunJie": "Luna New Year",
            "jr.yuanXiao": "Lantern Festival",
            "jr.duanWu": "Dragon Boat Festival",
            "jr.qiXi": "Begging Festival",
            "jr.zhongQiu": "Mid-Autumn Festival",
            "jr.laBa": "Laba Festival",
            "jr.yuanDan": "New Year's Day",
            "jr.qingRen": "Valentine's Day",
            "jr.fuNv": "Women's Day",
            "jr.xiaoFei": "Consumer Rights Day",
            "jr.zhiShu": "Arbor Day",
            "jr.wuYi": "International Worker's Day",
            "jr.erTong": "Children's Day",
            "jr.qingNian": "Youth Day",
            "jr.yuRen": "April Fools' Day",
            "jr.jianDang": "Party's Day",
            "jr.jianJun": "Army Day",
            "jr.jiaoShi": "Teachers' Day",
            "jr.guoQing": "National Day",
            "jr.wanShengYe": "All Saints' Eve",
            "jr.wanSheng": "All Saints' Day",
            "jr.pingAn": "Christmas Eve",
            "jr.shengDan": "Christmas Day",
            "ts.zhan": "At",
            "ts.hu": "Household",
            "ts.zao": "Cooker",
            "ts.dui": "Pestle",
            "ts.xi": "Habitat",
            "ts.win": "Window",
            "ts.fang": "Room",
            "ts.chuang": "Bed",
            "ts.lu": "Stove",
            "ts.mo": "Mill",
            "ts.chu": "Kitchen",
            "ts.ce": "Toilet",
            "ts.cang": "Depot",
            "ts.cangKu": "Depot",
            "ts.daMen": "Gate",
            "ts.men": "Door",
            "ts.tang": "Hall",
            "ly.xianSheng": "Win first",
            "ly.xianFu": "Lose first",
            "ly.youYin": "Friend's referral",
            "ly.foMie": "Buddhism's demise",
            "ly.daAn": "Great safety",
            "ly.chiKou": "Chikagoro",
            "yj.jiSi": "Sacrifice",
            "yj.qiFu": "Pray",
            "yj.qiuSi": "Seek heirs",
            "yj.kaiGuang": "Consecretion",
            "yj.suHui": "Paint sculptural",
            "yj.qiJiao": "Build altar",
            "yj.zhaiJiao": "Taoist rites",
            "yj.muYu": "Bathing",
            "yj.chouShen": "Reward gods",
            "yj.zaoMiao": "Build temple",
            "yj.siZhao": "Offer kitchen god",
            "yj.fenXiang": "Burn incense",
            "yj.xieTu": "Earth gratitude",
            "yj.chuHuo": "Expel the flame",
            "yj.diaoKe": "Carving",
            "yj.jiaQu": "Marriage",
            "yj.DingHun": "Engagement",
            "yj.naCai": "Proposing",
            "yj.wenMing": "Ask name",
            "yj.naXu": "Uxorilocal marriage",
            "yj.guiNing": "Visit parents",
            "yj.anChuang": "Bed placing",
            "yj.heZhang": "Make up accounts",
            "yj.guanJi": "Crowning adulthood",
            "yj.dingMeng": "Make alliance",
            "yj.jinRenKou": "Adopt",
            "yj.caiYi": "Dressmaking",
            "yj.wanMian": "Cosmeticsurgery",
            "yj.kaiRong": "Open face",
            "yj.xiuFen": "Grave repair",
            "yj.qiZuan": "Open coffin",
            "yj.poTu": "Break earth",
            "yj.anZang": "Burial",
            "yj.liBei": "Tombstone erecting",
            "yj.chengFu": "Formation of clothes",
            "yj.chuFu": "Mourning clothes removal",
            "yj.kaiShengFen": "Open grave",
            "yj.heShouMu": "Make coffin",
            "yj.ruLian": "Body placing",
            "yj.yiJiu": "Move coffin",
            "yj.puDu": "Save soul",
            "yj.ruZhai": "Enter house",
            "yj.anXiang": "Incenst placement",
            "yj.anMen": "Door placing",
            "yj.xiuZao": "Repair",
            "yj.qiJi": "Digging",
            "yj.dongTu": "Break ground",
            "yj.shangLiang": "Beam placing",
            "yj.shuZhu": "Erecting pillars",
            "yj.kaiJing": "Open pond and well",
            "yj.zuoBei": "Make pond and fill water",
            "yj.chaiXie": "Smash house",
            "yj.poWu": "Break house",
            "yj.huaiYuan": "Demolish",
            "yj.buYuan": "Mending",
            "yj.faMuZuoLiang": "Make beams",
            "yj.zuoZhao": "Make stove",
            "yj.jieChu": "Removal",
            "yj.kaiZhuYan": "Build beam",
            "yj.chuanPing": "Build door",
            "yj.gaiWuHeJi": "Cover house",
            "yj.kaiCe": "Open toilet",
            "yj.zaoCang": "Build depot",
            "yj.saiXue": "Block nest",
            "yj.pingZhi": "Repair roads",
            "yj.zaoQiao": "Build bridge",
            "yj.zuoCe": "Build toilet",
            "yj.zhuDi": "Fill",
            "yj.kaiChi": "Open pond",
            "yj.faMu": "Lumbering",
            "yj.kaiQu": "Canalization",
            "yj.jueJing": "Dig well",
            "yj.saoShe": "Sweep house",
            "yj.fangShui": "Drainage",
            "yj.zaoWu": "Build house",
            "yj.heJi": "Close ridge",
            "yj.zaoChuChou": "Livestock thickening",
            "yj.xiuMen": "Repair door",
            "yj.dingSang": "Fix stone",
            "yj.zuoLiang": "Beam construction",
            "yj.xiuShi": "Decorate wall",
            "yj.jiaMa": "Erect horse",
            "yj.kaiShi": "Opening",
            "yj.guaBian": "Hang plaque",
            "yj.naChai": "Accept wealth",
            "yj.qiuCai": "Seek wealth",
            "yj.kaiCang": "Open depot",
            "yj.maiChe": "Buy car",
            "yj.zhiChan": "Buy property",
            "yj.guYong": "Hire",
            "yj.chuHuoCai": "Delivery",
            "yj.anJiXie": "Build machine",
            "yj.zaoCheQi": "Build car",
            "yj.jingLuo": "Build loom",
            "yj.yunNiang": "Brew",
            "yj.zuoRan": "Dye",
            "yj.guZhu": "Cast",
            "yj.zaoChuan": "Build boat",
            "yj.geMi": "Harvest honey",
            "yj.zaiZhong": "Farming",
            "yj.quYu": "Fishing",
            "yj.jieWang": "Netting",
            "yj.muYang": "Graze",
            "yj.anDuiWei": "Build rub",
            "yj.xiYi": "Learn",
            "yj.ruXue": "Enter school",
            "yj.liFa": "Haircut",
            "yj.tanBing": "Visiting",
            "yj.jianGui": "Meet noble",
            "yj.chengChuan": "Ride boat",
            "yj.duShui": "Cross water",
            "yj.zhenJiu": "Acupuncture",
            "yj.chuXing": "Travel",
            "yj.yiXi": "Move",
            "yj.fenJu": "Live apart",
            "yj.TiTou": "Shave",
            "yj.zhengShou": "Manicure",
            "yj.naChu": "Feed livestock",
            "yj.buZhuo": "Catch",
            "yj.tianLie": "Hunt",
            "yj.jiaoNiuMa": "Train horse",
            "yj.huiQinYou": "Meet friends",
            "yj.fuRen": "Go post",
            "yj.qiuYi": "See doctor",
            "yj.zhiBing": "Treat",
            "yj.ciSong": "Litigation",
            "yj.qiJiDongTu": "Lay foundation",
            "yj.poWuHuaiYuan": "Demolish",
            "yj.gaiWu": "Build house",
            "yj.zaoCangKu": "Build depot",
            "yj.liQuanJiaoYi": "Covenant trade",
            "yj.jiaoYi": "Trade",
            "yj.liQuan": "Covenant",
            "yj.anJi": "Install machine",
            "yj.huiYou": "Meet friends",
            "yj.qiuYiLiaoBing": "Seek treatment",
            "yj.zhuShi": "Everything Sucks",
            "yj.yuShi": "Do nothing else",
            "yj.xingSang": "Funeral",
            "yj.duanYi": "Block ant hole",
            "yj.guiXiu": "Place beam",
            "xx.bi": "Finish",
            "xx.yi": "Wing",
            "xx.ji": "Sieve",
            "xx.kui": "Qui",
            "xx.gui": "Ghost",
            "xx.di": "Foundation",
            "xx.xu": "Virtual",
            "xx.wei": "Danger",
            "xx.zi": "Mouth",
            "xx.zhen": "Cross-bar",
            "xx.dou": "Fight",
            "xx.lou": "Weak",
            "xx.liu": "Willow",
            "xx.fang": "House",
            "xx.xin": "Heart",
            "xx.shi": "Room",
            "xx.can": "Join",
            "xx.jiao": "Horn",
            "xx.niu": "Ox",
            "xx.vei": "Stomach",
            "xx.xing": "Star",
            "xx.zhang": "Chang",
            "xx.tail": "Tail",
            "xx.qiang": "Wall",
            "xx.jing": "Well",
            "xx.kang": "Kang",
            "xx.nv": "Female",
            "xx.mao": "Mao",
            "sz.chun": "Spring",
            "sz.xia": "Summer",
            "sz.qiu": "Autumn",
            "sz.dong": "Winter",
            "yx.shuo": "New",
            "yx.eMeiXin": "New waxing",
            "yx.eMei": "Waxing",
            "yx.xi": "Evening",
            "yx.shangXian": "First quarter",
            "yx.jiuYe": "Nine night",
            "yx.night": "Night",
            "yx.jianYingTu": "Gibbous",
            "yx.xiaoWang": "Little full",
            "yx.wang": "Full",
            "yx.jianKuiTu": "Disseminating",
            "yx.xiaXian": "Third quarter",
            "yx.eMeiCan": "Waning waxing",
            "yx.can": "Waning",
            "yx.xiao": "Daybreak",
            "yx.hui": "Obscure",
            "ny.sangZhe": "Cudrania",
            "ny.baiLa": "Wax",
            "ny.yangLiu": "Willow",
            "ny.jinBo": "Foil",
            "ny.haiZhong": "Sea",
            "ny.daHai": "Ocean",
            "ny.shaZhong": "Sand",
            "ny.luZhong": "Stove",
            "ny.shanXia": "Piedmont",
            "ny.daLin": "Forest",
            "ny.pingDi": "Land",
            "ny.luPang": "Roadside",
            "ny.biShang": "Wall",
            "ny.jianFeng": "Blade",
            "ny.shanTou": "Hilltop",
            "ny.fuDeng": "Light",
            "ny.jianXia": "Valleyn",
            "ny.tianHe": "River",
            "ny.chengTou": "City",
            "ny.daYi": "Post",
            "ny.chaiChuan": "Ornaments",
            "ny.quanZhong": "Spring",
            "ny.daXi": "Stream",
            "ny.wuShang": "Roof",
            "ny.piLi": "Thunderbolt",
            "ny.tianShang": "Sky",
            "ny.songBo": "Coniferin",
            "ny.shiLiu": "Pomegranate",
            "ny.changLiu": "Flows"
          }
        }, u = {
          LunarUtil: a,
          SolarUtil: G,
          TaoUtil: W,
          FotoUtil: e0,
          NineStarUtil: g0
        }, g = {
          LunarUtil: {
            TIAN_SHEN_TYPE: {},
            TIAN_SHEN_TYPE_LUCK: {},
            XIU_LUCK: {},
            LU: {},
            XIU: {},
            SHA: {},
            POSITION_DESC: {},
            NAYIN: {},
            WU_XING_GAN: {},
            WU_XING_ZHI: {},
            SHOU: {},
            GONG: {},
            FESTIVAL: {},
            ZHENG: {},
            ANIMAL: {},
            SHI_SHEN: {},
            XIU_SONG: {}
          },
          SolarUtil: {
            FESTIVAL: {}
          },
          TaoUtil: {
            BA_HUI: {},
            BA_JIE: {}
          }
        }, d = {
          LunarUtil: {
            ZHI_TIAN_SHEN_OFFSET: {},
            CHANG_SHENG_OFFSET: {}
          }
        }, f = {
          LunarUtil: {
            ZHI_HIDE_GAN: {}
          }
        }, S = {
          LunarUtil: {
            GAN: [],
            ZHI: [],
            JIA_ZI: [],
            ZHI_XING: [],
            XUN: [],
            XUN_KONG: [],
            CHONG: [],
            CHONG_GAN: [],
            CHONG_GAN_TIE: [],
            HE_GAN_5: [],
            HE_ZHI_6: [],
            SHENGXIAO: [],
            NUMBER: [],
            POSITION_XI: [],
            POSITION_YANG_GUI: [],
            POSITION_YIN_GUI: [],
            POSITION_FU: [],
            POSITION_FU_2: [],
            POSITION_CAI: [],
            POSITION_TAI_SUI_YEAR: [],
            POSITION_GAN: [],
            POSITION_ZHI: [],
            JIE_QI: [],
            JIE_QI_IN_USE: [],
            TIAN_SHEN: [],
            SHEN_SHA: [],
            PENGZU_GAN: [],
            PENGZU_ZHI: [],
            MONTH_ZHI: [],
            CHANG_SHENG: [],
            HOU: [],
            WU_HOU: [],
            POSITION_TAI_DAY: [],
            POSITION_TAI_MONTH: [],
            YI_JI: [],
            LIU_YAO: [],
            MONTH: [],
            SEASON: [],
            DAY: [],
            YUE_XIANG: []
          },
          SolarUtil: {
            WEEK: [],
            XINGZUO: []
          },
          TaoUtil: {
            AN_WU: []
          },
          FotoUtil: {
            XIU_27: []
          },
          NineStarUtil: {
            NUMBER: [],
            WU_XING: [],
            POSITION: [],
            LUCK_XUAN_KONG: [],
            YIN_YANG_QI_MEN: [],
            COLOR: []
          }
        }, l = function(o) {
          var c = S[o], C = u[o];
          for (var B in c)
            for (var j = c[B], M = 0, O = j.length; M < O; M++)
              C[B][M] = j[M].replace(/{(.[^}]*)}/g, function(Z, K) {
                return h(K);
              });
        }, E = function(o) {
          var c = g[o], C = u[o];
          for (var B in c) {
            var j = c[B];
            for (var M in j) {
              var O = M.replace(/{(.[^}]*)}/g, function(Z, K) {
                return h(K);
              });
              C[B][O] = j[M].replace(/{(.[^}]*)}/g, function(Z, K) {
                return h(K);
              });
            }
          }
        }, D = function(o) {
          var c = d[o], C = u[o];
          for (var B in c) {
            var j = c[B];
            for (var M in j) {
              var O = M.replace(/{(.[^}]*)}/g, function(Z, K) {
                return h(K);
              });
              C[B][O] = j[M];
            }
          }
        }, A = function(o) {
          var c = f[o], C = u[o];
          for (var B in c) {
            var j = c[B];
            for (var M in j) {
              for (var O = M.replace(/{(.[^}]*)}/g, function(d0, C0) {
                return h(C0);
              }), Z = j[M], K = 0, F0 = Z.length; K < F0; K++)
                Z[K] = Z[K].replace(/{(.[^}]*)}/g, function(d0, C0) {
                  return h(C0);
                });
              C[B][O] = Z;
            }
          }
        }, I = function() {
          var o;
          for (o in S)
            l(o);
          for (o in g)
            E(o);
          for (o in d)
            D(o);
          for (o in f)
            A(o);
        }, L = function(o) {
          i[o] && (n = o, I());
        }, w = function() {
          return n;
        }, y = function(o, c) {
          if (c) {
            i[o] || (i[o] = {});
            for (var C in c)
              i[o][C] = c[C];
            I();
          }
        }, h = function(o) {
          var c = i[n][o];
          return c === void 0 && (c = i[s][o]), c === void 0 && (c = o), c;
        }, x = function(o) {
          var c = S[o], C = u[o];
          for (var B in c) {
            c[B].length = 0;
            for (var j = C[B], M = 0, O = j.length; M < O; M++)
              c[B].push(j[M]);
          }
        }, m = function(o, c) {
          var C;
          switch (c) {
            case "string":
              C = g[o];
              break;
            case "number":
              C = d[o];
              break;
            case "array":
              C = f[o];
              break;
          }
          var B = u[o];
          for (var j in C) {
            var M = B[j];
            for (var O in M)
              C[j][O] = M[O];
          }
        }, r = function() {
          if (!t) {
            t = !0;
            var o;
            for (o in S)
              x(o);
            for (o in g)
              m(o, "string");
            for (o in d)
              m(o, "number");
            for (o in f)
              m(o, "array");
            L(s);
          }
        };
        return r(), {
          getLanguage: function() {
            return w();
          },
          setLanguage: function(o) {
            L(o);
          },
          getMessage: function(o) {
            return h(o);
          },
          setMessages: function(o, c) {
            y(o, c);
          }
        };
      })();
      return {
        ShouXingUtil: a0,
        SolarUtil: G,
        LunarUtil: a,
        FotoUtil: e0,
        TaoUtil: W,
        NineStarUtil: g0,
        Solar: p,
        Lunar: T,
        Foto: o0,
        Tao: s0,
        NineStar: _,
        EightChar: r0,
        SolarWeek: N,
        SolarMonth: b,
        SolarSeason: H,
        SolarHalfYear: Y,
        SolarYear: V,
        LunarMonth: i0,
        LunarYear: X,
        LunarTime: t0,
        HolidayUtil: Q,
        I18n: k
      };
    });
  })(w0)), w0.exports;
}
var b0, a2;
function c1() {
  if (a2) return b0;
  a2 = 1;
  const { Solar: z, Lunar: p, Foto: T, Tao: N, NineStar: b, EightChar: H, SolarWeek: Y, SolarMonth: V, SolarSeason: X, SolarHalfYear: i0, SolarYear: a0, LunarMonth: G, LunarYear: a, LunarTime: Q, ShouXingUtil: _, SolarUtil: r0, LunarUtil: t0, FotoUtil: e0, TaoUtil: o0, HolidayUtil: c0, NineStarUtil: W, I18n: g0 } = u1();
  return b0 = {
    Solar: z,
    Lunar: p,
    Foto: T,
    Tao: N,
    NineStar: b,
    EightChar: H,
    SolarWeek: Y,
    SolarMonth: V,
    SolarSeason: X,
    SolarHalfYear: i0,
    SolarYear: a0,
    LunarMonth: G,
    LunarYear: a,
    LunarTime: Q,
    ShouXingUtil: _,
    SolarUtil: r0,
    LunarUtil: t0,
    FotoUtil: e0,
    TaoUtil: o0,
    HolidayUtil: c0,
    NineStarUtil: W,
    I18n: g0
  }, b0;
}
var o2 = c1();
function r2(z) {
  return String(z).padStart(2, "0");
}
function D2(z, p, T) {
  return `${z}-${r2(p)}-${r2(T)}`;
}
function v0() {
  return H0();
}
function u2(z) {
  if (!z) return null;
  const p = /(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/.exec(z);
  if (!p) return null;
  const T = Number(p[1]), N = Number(p[2]), b = Number(p[3]);
  if (!T || N < 1 || N > 12 || b < 1 || b > 31) return null;
  const H = new Date(T, N - 1, b);
  if (Number.isNaN(H.getTime())) return null;
  const Y = H.getDay() === 0 ? 7 : H.getDay();
  return { y: T, m: N, d: b, key: D2(T, N, b), weekday: Y };
}
function s1(z, p, T) {
  const N = new Date(Date.UTC(z, p - 1, T)), b = N.getUTCDay() || 7;
  N.setUTCDate(N.getUTCDate() + 4 - b);
  const H = new Date(Date.UTC(N.getUTCFullYear(), 0, 1));
  return Math.ceil(((N.getTime() - H.getTime()) / 864e5 + 1) / 7);
}
function c2(z) {
  const p = (z || "").trim();
  return p.length <= 4 ? p : p.replace(/节$/, "").slice(0, 4);
}
function g1(z, p, T, N, b = v0()) {
  const H = o2.Solar.fromYmd(z, p, T), Y = H.getLunar(), V = D2(z, p, T), X = H.getWeek(), i0 = X === 0 ? 7 : X, a0 = i0 === 6 || i0 === 7, G = o2.HolidayUtil.getHoliday(z, p, T), a = G ? G.isWork() ? "work" : "rest" : null, Q = G ? G.getName() : "", _ = Y.getJieQi() || "", r0 = /* @__PURE__ */ new Set();
  for (const n of Y.getFestivals() || []) n && r0.add(n);
  for (const n of H.getFestivals() || []) n && r0.add(n);
  const t0 = Array.from(r0), e0 = Y.getDayInChinese(), o0 = `${Y.getMonthInChinese()}月`;
  let c0 = e0, W = "normal";
  t0.length > 0 ? (c0 = c2(t0[0]), W = "festival") : _ ? (c0 = _, W = "term") : Q && G && G.getTarget() === V ? (c0 = c2(Q), W = "festival") : e0 === "初一" && (c0 = o0, W = "month");
  let g0 = [], s0 = [];
  try {
    g0 = (Y.getDayYi() || []).filter((n) => n && n !== "无").slice(0, 6), s0 = (Y.getDayJi() || []).filter((n) => n && n !== "无").slice(0, 6);
  } catch {
  }
  const k = `${Y.getYearInGanZhi()}年${Y.getMonthInChinese()}月${Y.getDayInChinese()}`, s = `${Y.getYearInGanZhi()}年 ${Y.getMonthInGanZhi()}月 ${Y.getDayInGanZhi()}日`;
  return {
    dateKey: V,
    year: z,
    month: p,
    day: T,
    weekday: i0,
    inCurrentMonth: p === N,
    isToday: V === b,
    isWeekend: a0,
    subLabel: c0,
    subKind: W,
    lunarDayText: e0,
    lunarMonthText: o0,
    lunarFull: k,
    ganZhi: s,
    zodiac: Y.getYearShengXiao() || "",
    constellation: `${H.getXingZuo()}座`,
    solarTerm: _,
    festivals: t0,
    holidayBadge: a,
    holidayName: Q,
    yi: g0,
    ji: s0,
    weekOfYear: s1(z, p, T)
  };
}
function h1(z, p) {
  const T = v0(), N = new Date(z, p - 1, 1), H = (N.getDay() === 0 ? 7 : N.getDay()) - 1, Y = [];
  for (let V = 0; V < 42; V += 1) {
    const X = new Date(z, p - 1, 1 - H + V);
    Y.push(g1(X.getFullYear(), X.getMonth() + 1, X.getDate(), p, T));
  }
  return Y;
}
function d1(z) {
  const p = z.filter((H) => H.inCurrentMonth);
  if (!p.length) return "";
  const T = p[0], N = p[p.length - 1], b = `${T.zodiac}年 · ${T.lunarMonthText}`;
  return T.lunarMonthText === N.lunarMonthText ? b : `${b} ~ ${N.lunarMonthText}`;
}
function l1(z, p) {
  const T = [];
  for (const N of z) {
    const b = u2(N.time), H = u2(N.end_time), Y = (N.repeat || "once").toLowerCase();
    if (Y === "daily" || Y === "hourly") {
      (!b || p.dateKey >= b.key) && T.push(N);
      continue;
    }
    if (Y === "weekdays") {
      (p.holidayBadge === "work" || p.holidayBadge !== "rest" && !p.isWeekend) && (!b || p.dateKey >= b.key) && T.push(N);
      continue;
    }
    if (Y === "weekly") {
      b && p.dateKey >= b.key && p.weekday === b.weekday && T.push(N);
      continue;
    }
    if (Y === "monthly") {
      b && p.dateKey >= b.key && p.day === b.d && T.push(N);
      continue;
    }
    b && H ? p.dateKey >= b.key && p.dateKey <= H.key && T.push(N) : b ? p.dateKey === b.key && T.push(N) : H && p.dateKey === H.key && T.push(N);
  }
  return T;
}
function s2(z) {
  if (!z) return "";
  const p = /(\d{1,2}:\d{2})/.exec(z);
  return p ? p[1] : "";
}
var I2;
const C1 = ((I2 = globalThis.__LOGOS_HOST__) == null ? void 0 : I2["src/components/CustomSelect"]) || {}, N0 = C1.CustomSelect;
var f2;
const L2 = ((f2 = globalThis.__LOGOS_HOST__) == null ? void 0 : f2["src/components/DialogContext"]) || {};
L2.DialogProvider;
const F1 = L2.useDialog;
var A2;
const j0 = ((A2 = globalThis.__LOGOS_HOST__) == null ? void 0 : A2["src/components/MarkdownLatexView"]) || {}, I1 = j0.MarkdownLatexView;
j0.formatPlainMathText;
j0.renderDiagramToSVGString;
j0.renderInlineMarkdownLatexHtml;
const m0 = {
  high: { zh: "高优先级", en: "High", cls: "badge-warn" },
  medium: { zh: "中优先级", en: "Medium", cls: "badge" },
  low: { zh: "低优先级", en: "Low", cls: "" }
}, T0 = [
  { value: "once", zh: "不重复", en: "Once" },
  { value: "daily", zh: "每天", en: "Daily" },
  { value: "weekdays", zh: "工作日", en: "Weekdays" },
  { value: "weekly", zh: "每周", en: "Weekly" },
  { value: "monthly", zh: "每月", en: "Monthly" },
  { value: "hourly", zh: "每小时", en: "Hourly" }
], f1 = ({
  ownerKey: z = "guest",
  cloudUser: p,
  docs: T,
  books: N,
  allowArchivedTools: b = !1,
  schedulerInstalled: H = !1,
  onLoadDocContent: Y,
  onCreateDocFromTool: V,
  onUpdateKBDoc: X,
  onOpenKBDoc: i0,
  onOpenWorkbench: a0,
  onOpenScheduler: G,
  onSendToAssistant: a,
  prefill: Q
}) => {
  const { tx: _, lang: r0 } = W2(), t0 = F1(), e0 = D0(
    () => T.filter(
      (F) => J2(F.path) && (b || !Q2(F, N))
    ),
    [T, N, b]
  ), [o0, c0] = u0(() => {
    try {
      return localStorage.getItem(n2(`logos_planner_last_doc_${z}`)) || "";
    } catch {
      return "";
    }
  }), [W, g0] = u0(null), [s0, k] = u0(() => G0("我的计划表")), [s, n] = u0(!1), [t, i] = u0(!1), [u, g] = u0("agenda"), [d, f] = u0("all"), [S, l] = u0(() => /* @__PURE__ */ new Set()), E = D0(() => /* @__PURE__ */ new Date(), []), [D, A] = u0(E.getFullYear()), [I, L] = u0(E.getMonth() + 1), [w, y] = u0(() => v0()), [h, x] = u0(""), [m, r] = u0(""), [o, c] = u0(""), [C, B] = u0(""), [j, M] = u0("once"), [O, Z] = u0("medium"), [K, F0] = u0(""), [d0, C0] = u0(""), [I0, q0] = u0(""), [Z0, R0] = u0(!1);
  B0(() => {
    Q != null && Q.doc_id && c0(String(Q.doc_id));
  }, [Q == null ? void 0 : Q.doc_id]), B0(() => {
    (!o0 && e0.length > 0 || o0 && !e0.some((F) => F.id === o0) && e0.length > 0) && c0(e0[0].id);
  }, [e0, o0]), B0(() => {
    if (!o0) {
      g0(null);
      return;
    }
    try {
      localStorage.setItem(n2(`logos_planner_last_doc_${z}`), o0);
    } catch {
    }
    const F = e0.find((R) => R.id === o0);
    if (!F) return;
    let q = !1;
    return n(!0), Y(F).then((R) => {
      !q && R && (g0(R), k(R.content || ""));
    }).finally(() => {
      q || n(!1);
    }), () => {
      q = !0;
    };
  }, [o0, z]), B0(() => {
    const F = (q) => {
      const R = q == null ? void 0 : q.detail;
      if (R != null && R.doc_id && R.doc_id === o0) {
        const J = e0.find((h0) => h0.id === o0);
        J && Y(J).then((h0) => {
          h0 && (g0(h0), k(h0.content || ""));
        });
      }
    };
    return window.addEventListener("logos-planner-command", F), () => window.removeEventListener("logos-planner-command", F);
  }, [o0, e0, Y]);
  const A0 = D0(() => S0(s0), [s0]), U0 = D0(() => d === "all" ? A0 : A0.filter((F) => F.status === d), [A0, d]), L0 = D0(() => h1(D, I), [D, I]), p2 = D0(() => d1(L0), [L0]), X0 = D0(() => {
    const F = {};
    for (const q of L0)
      F[q.dateKey] = l1(A0, q);
    return F;
  }, [L0, A0]), $ = D0(() => L0.find((F) => F.dateKey === w) || L0.find((F) => F.isToday) || L0[15], [L0, w]), y0 = X0[$.dateKey] || [], x0 = D0(() => A0.filter((F) => !F.time && !F.end_time), [A0]), W0 = (F) => {
    const q = new Date(D, I - 1 + F, 1);
    A(q.getFullYear()), L(q.getMonth() + 1);
  }, E2 = () => {
    const F = /* @__PURE__ */ new Date();
    A(F.getFullYear()), L(F.getMonth() + 1), y(v0());
  }, S2 = (F) => {
    l((q) => {
      const R = new Set(q);
      return R.has(F) ? R.delete(F) : R.add(F), R;
    });
  }, y2 = (F) => {
    k0(), c(`${F} 09:00`), g("agenda");
  }, l0 = D0(() => {
    let F = 0, q = 0, R = 0, J = 0;
    for (const h0 of A0)
      h0.status === "done" ? R += 1 : h0.status === "doing" ? q += 1 : F += 1, h0.sched_id && (J += 1);
    return { todo: F, doing: q, done: R, bound: J, total: A0.length };
  }, [A0]), p0 = async (F, q) => {
    if (k(F), W && X) {
      i(!0);
      try {
        await X(W.id, W.title, F), q && t0.toast(q, "success");
      } catch (R) {
        t0.toast((R == null ? void 0 : R.message) || _("保存计划表失败", "Failed to save plan"), "error");
      } finally {
        i(!1);
      }
    }
  }, k0 = () => {
    x(""), r(""), c(""), B(""), M("once"), Z("medium"), F0(""), C0("");
  }, x2 = async (F) => {
    if (F.preventDefault(), !m.trim()) {
      t0.toast(_("请填写计划内容", "Enter plan item title"), "warn");
      return;
    }
    const q = K.split(/[,，\s]+/).map((J) => J.trim()).filter(Boolean), { content: R } = t1(s0, {
      id: h || void 0,
      title: m.trim(),
      time: o.trim() || void 0,
      end_time: C.trim() || void 0,
      repeat: j,
      priority: O,
      tags: q,
      note: d0.trim() || void 0
    });
    if (k0(), !W) {
      await V("我的计划表.plan.md", R) !== !1 && t0.toast(_("已创建计划表并添加日程项", "Created planner doc with item"), "success");
      return;
    }
    await p0(R, h ? _("计划项已更新", "Plan item updated") : _("已添加计划项", "Added plan item"));
  }, B2 = async () => {
    const F = (I0.trim() || `计划表 ${H0()}`).replace(/\.plan\.md$/i, "");
    R0(!0);
    try {
      const q = G0(F);
      await V(`${F}.plan.md`, q) !== !1 && (q0(""), t0.toast(_(`已新建计划表《${F}.plan.md》`, `Created ${F}.plan.md`), "success"));
    } finally {
      R0(!1);
    }
  }, J0 = async (F) => {
    const q = F.status === "todo" ? "doing" : F.status === "doing" ? "done" : "todo", R = a1(s0, F.id, q);
    await p0(R);
  }, M0 = (F) => {
    x(F.id), r(F.title), c(F.time || ""), B(F.end_time || ""), M(F.repeat || "once"), Z(F.priority || "medium"), F0((F.tags || []).join(", ")), C0(F.note || ""), g("agenda");
  }, m2 = async (F) => {
    const q = o1(s0, F.id);
    await p0(q, _("已移除计划项", "Plan item removed"));
  }, w2 = async (F) => {
    var h0;
    if (!H) {
      t0.toast(_("请先在工作台安装「定时任务」后再绑定提醒", "Install Scheduled Tasks in Workbench first"), "warn"), a0 == null || a0();
      return;
    }
    if (F.sched_id) {
      const _2 = i2(s0, F.id, "");
      window.dispatchEvent(new CustomEvent("logos-scheduler-unbind-plan", { detail: { sched_id: F.sched_id } })), await p0(_2, _("已解除定时任务绑定", "Unbound scheduled task"));
      return;
    }
    const q = `sched_pl_${Date.now().toString(36)}`, R = ((h0 = F.time) == null ? void 0 : h0.trim()) || `${H0()} 09:00`;
    window.dispatchEvent(
      new CustomEvent("logos-scheduler-bind-plan", {
        detail: {
          id: q,
          title: `计划提醒：${F.title}`,
          time: R,
          repeat: F.repeat || "once",
          note: F.note || "",
          plan_doc_id: (W == null ? void 0 : W.id) || "",
          plan_item_id: F.id
        }
      })
    );
    const J = i2(s0, F.id, q);
    await p0(J, _("已创建并绑定定时任务提醒", "Bound to Scheduled Task"));
  };
  return /* @__PURE__ */ P("div", { style: { display: "flex", flexDirection: "column", gap: 12, paddingBottom: 16 }, children: [
    /* @__PURE__ */ P("div", { className: "msg-bubble", style: { alignSelf: "stretch", display: "flex", flexDirection: "column", gap: 10 }, children: [
      /* @__PURE__ */ P("div", { style: { display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, flexWrap: "wrap" }, children: [
        /* @__PURE__ */ P("div", { style: { display: "flex", alignItems: "center", gap: 8 }, children: [
          /* @__PURE__ */ v("span", { className: "badge", children: _(`${l0.done}/${l0.total} 已完成`, `${l0.done}/${l0.total} Done`) }),
          l0.bound > 0 && /* @__PURE__ */ P("span", { className: "badge badge-ok", style: { display: "inline-flex", alignItems: "center", gap: 4 }, children: [
            /* @__PURE__ */ v(z0, { size: 11 }),
            " ",
            _(`已定时 ${l0.bound}`, `${l0.bound} Scheduled`)
          ] })
        ] }),
        /* @__PURE__ */ P("div", { style: { display: "flex", gap: 6, flexWrap: "wrap" }, children: [
          /* @__PURE__ */ P("button", { type: "button", className: `btn btn-sm ${u === "agenda" ? "btn-primary" : ""}`, onClick: () => g("agenda"), children: [
            /* @__PURE__ */ v(M2, { size: 13 }),
            " ",
            _("日程视图", "Agenda")
          ] }),
          /* @__PURE__ */ P("button", { type: "button", className: `btn btn-sm ${u === "calendar" ? "btn-primary" : ""}`, onClick: () => g("calendar"), children: [
            /* @__PURE__ */ v(z2, { size: 13 }),
            " ",
            _("日历视图", "Calendar")
          ] }),
          /* @__PURE__ */ P("button", { type: "button", className: `btn btn-sm ${u === "preview" ? "btn-primary" : ""}`, onClick: () => g("preview"), children: [
            /* @__PURE__ */ v(H2, { size: 13 }),
            " ",
            _("混合文档预览", "Mixed Preview")
          ] }),
          /* @__PURE__ */ P("button", { type: "button", className: `btn btn-sm ${u === "source" ? "btn-primary" : ""}`, onClick: () => g("source"), children: [
            /* @__PURE__ */ v(Y2, { size: 13 }),
            " ",
            _("源码", "Source")
          ] }),
          W && i0 && /* @__PURE__ */ P("button", { type: "button", className: "btn btn-sm", onClick: () => i0(W.id), children: [
            /* @__PURE__ */ v(G2, { size: 13 }),
            " ",
            _("在知识库打开", "Open in KB")
          ] }),
          /* @__PURE__ */ P(
            "button",
            {
              type: "button",
              className: "btn btn-sm",
              onClick: () => a(
                W ? _(`请帮我梳理并优化当前计划表《${W.title}》中的日程安排与优先级。`, `Help me review and optimize my planner "${W.title}".`) : _("请帮我创建一份本周高效学习与工作的 .plan.md 计划表。", "Help me create a weekly .plan.md planner.")
              ),
              children: [
                /* @__PURE__ */ v(Z2, { size: 13 }),
                " ",
                _("助手规划", "AI Plan")
              ]
            }
          )
        ] })
      ] }),
      /* @__PURE__ */ P("div", { style: { display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }, children: [
        /* @__PURE__ */ v("div", { style: { flex: "1 1 220px", minWidth: 0 }, children: /* @__PURE__ */ v(
          N0,
          {
            className: "select",
            sheetTitle: _("选择计划表文档 (.plan.md)", "Select Planner Doc"),
            value: o0,
            onChange: (F) => c0(F.target.value),
            children: e0.length === 0 ? /* @__PURE__ */ v("option", { value: "", children: _("暂无 .plan.md 计划表（下方可新建）", "No .plan.md documents yet") }) : e0.map((F) => /* @__PURE__ */ P("option", { value: F.id, children: [
              F.title,
              " (",
              F.path,
              ")"
            ] }, F.id))
          }
        ) }),
        /* @__PURE__ */ P("div", { style: { display: "flex", gap: 6, alignItems: "center", flex: "1 1 220px" }, children: [
          /* @__PURE__ */ v(
            "input",
            {
              className: "input",
              value: I0,
              onChange: (F) => q0(F.target.value),
              placeholder: _("新计划表名称（自动 .plan.md 后缀）", "New planner name (.plan.md)"),
              style: { flex: 1, minWidth: 140 }
            }
          ),
          /* @__PURE__ */ P("button", { type: "button", className: "btn btn-sm btn-primary", disabled: Z0, onClick: () => void B2(), children: [
            /* @__PURE__ */ v(P0, { size: 13 }),
            " ",
            Z0 ? _("创建中…", "Creating…") : _("新建计划表", "New Plan")
          ] })
        ] })
      ] })
    ] }),
    u === "agenda" && /* @__PURE__ */ P(Q0, { children: [
      /* @__PURE__ */ P("form", { onSubmit: (F) => void x2(F), className: "msg-bubble", style: { alignSelf: "stretch", display: "flex", flexDirection: "column", gap: 8 }, children: [
        /* @__PURE__ */ P("div", { style: { display: "flex", justifyContent: "space-between", alignItems: "center" }, children: [
          /* @__PURE__ */ v("strong", { style: { fontSize: 13 }, children: h ? _("编辑计划项", "Edit Plan Item") : _("新增计划项", "Add Plan Item") }),
          h && /* @__PURE__ */ P("button", { type: "button", className: "btn btn-sm", onClick: k0, children: [
            /* @__PURE__ */ v(X2, { size: 12 }),
            " ",
            _("取消编辑", "Cancel")
          ] })
        ] }),
        /* @__PURE__ */ P("div", { style: { display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(170px, 1fr))", gap: 8 }, children: [
          /* @__PURE__ */ v(
            "input",
            {
              className: "input",
              value: m,
              onChange: (F) => r(F.target.value),
              placeholder: _("计划内容（必填）", "Plan item title (required)")
            }
          ),
          /* @__PURE__ */ v(
            "input",
            {
              className: "input mono",
              value: o,
              onChange: (F) => c(F.target.value),
              placeholder: _("开始时间 e.g. 2026-12-20 09:00", "Start time e.g. 2026-12-20 09:00")
            }
          ),
          /* @__PURE__ */ v(
            "input",
            {
              className: "input mono",
              value: C,
              onChange: (F) => B(F.target.value),
              placeholder: _("结束时间（可选）", "End time (optional)")
            }
          ),
          /* @__PURE__ */ v(N0, { className: "select", sheetTitle: _("重复周期", "Repeat"), value: j, onChange: (F) => M(F.target.value), children: T0.map((F) => /* @__PURE__ */ v("option", { value: F.value, children: r0 === "en" ? F.en : F.zh }, F.value)) }),
          /* @__PURE__ */ P(N0, { className: "select", sheetTitle: _("优先级", "Priority"), value: O, onChange: (F) => Z(F.target.value), children: [
            /* @__PURE__ */ v("option", { value: "high", children: _("高优先级", "High Priority") }),
            /* @__PURE__ */ v("option", { value: "medium", children: _("中优先级", "Medium Priority") }),
            /* @__PURE__ */ v("option", { value: "low", children: _("低优先级", "Low Priority") })
          ] }),
          /* @__PURE__ */ v(
            "input",
            {
              className: "input",
              value: K,
              onChange: (F) => F0(F.target.value),
              placeholder: _("标签（逗号分隔）", "Tags (comma separated)")
            }
          )
        ] }),
        /* @__PURE__ */ P("div", { className: "planner-note-composer", children: [
          /* @__PURE__ */ P("div", { className: "planner-note-composer-head", children: [
            /* @__PURE__ */ v("label", { htmlFor: "planner-note-input", style: { fontSize: 12, fontWeight: 600, color: "var(--text-muted)" }, children: _("计划说明", "Plan Description") }),
            /* @__PURE__ */ v("span", { className: "mono", style: { fontSize: 11, color: "var(--text-faint)" }, children: _(`支持多行长文本 · ${d0.length} 字`, `Multi-line · ${d0.length} chars`) })
          ] }),
          /* @__PURE__ */ v(
            "textarea",
            {
              id: "planner-note-input",
              className: "textarea planner-note-textarea",
              rows: 3,
              value: d0,
              onChange: (F) => C0(F.target.value),
              placeholder: _("计划说明（支持详细背景、执行步骤、验收标准与多行长文本）", "Plan description (supports detailed steps and multi-line long text)")
            }
          ),
          /* @__PURE__ */ v("div", { className: "planner-composer-actions", children: /* @__PURE__ */ P("button", { type: "submit", className: "btn btn-sm btn-primary", disabled: t, children: [
            /* @__PURE__ */ v(P0, { size: 13 }),
            " ",
            h ? _("保存修改", "Save Item") : _("添加计划", "Add Item")
          ] }) })
        ] })
      ] }),
      /* @__PURE__ */ P("div", { style: { display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, flexWrap: "wrap" }, children: [
        /* @__PURE__ */ v("div", { style: { display: "flex", gap: 6, flexWrap: "wrap" }, children: [
          { id: "all", label: _(`全部 (${l0.total})`, `All (${l0.total})`) },
          { id: "todo", label: _(`待办 (${l0.todo})`, `To Do (${l0.todo})`) },
          { id: "doing", label: _(`进行中 (${l0.doing})`, `In Progress (${l0.doing})`) },
          { id: "done", label: _(`已完成 (${l0.done})`, `Done (${l0.done})`) }
        ].map((F) => /* @__PURE__ */ v(
          "button",
          {
            type: "button",
            className: `btn btn-sm ${d === F.id ? "btn-primary" : ""}`,
            onClick: () => f(F.id),
            children: F.label
          },
          F.id
        )) }),
        H && G && /* @__PURE__ */ P("button", { type: "button", className: "btn btn-sm", onClick: G, children: [
          /* @__PURE__ */ v(z0, { size: 13 }),
          " ",
          _("管理定时任务", "Open Scheduler")
        ] })
      ] }),
      s ? /* @__PURE__ */ P("div", { style: { padding: 28, textAlign: "center", color: "var(--text-muted)" }, children: [
        /* @__PURE__ */ v(O2, { size: 15, className: "spin" }),
        " ",
        _("正在读取计划表…", "Loading planner…")
      ] }) : U0.length === 0 ? /* @__PURE__ */ v("div", { className: "msg-bubble", style: { alignSelf: "stretch", textAlign: "center", padding: 28, color: "var(--text-muted)" }, children: _("当前筛选下暂无计划项，请在上方新增计划项或切换到源码自由混写 Markdown。", "No plan items match filter. Add one above or switch to Source mode.") }) : /* @__PURE__ */ v("div", { style: { display: "flex", flexDirection: "column", gap: 8 }, children: U0.map((F) => {
        var R;
        const q = m0[F.priority || "medium"] || m0.medium;
        return /* @__PURE__ */ P(
          "div",
          {
            className: "msg-bubble",
            style: {
              alignSelf: "stretch",
              display: "flex",
              justifyContent: "space-between",
              alignItems: "flex-start",
              gap: 10,
              opacity: F.status === "done" ? 0.72 : 1
            },
            children: [
              /* @__PURE__ */ P("div", { style: { display: "flex", gap: 10, alignItems: "flex-start", minWidth: 0, flex: 1 }, children: [
                /* @__PURE__ */ v(
                  "button",
                  {
                    type: "button",
                    className: "btn btn-sm btn-icon",
                    onClick: () => void J0(F),
                    title: _("点击切换状态（待办 → 进行中 → 已完成）", "Cycle status"),
                    style: { marginTop: 2 },
                    children: F.status === "done" ? /* @__PURE__ */ v(K0, { size: 15, color: "var(--success)" }) : F.status === "doing" ? /* @__PURE__ */ v($0, { size: 15, color: "var(--accent)" }) : /* @__PURE__ */ v(V0, { size: 15 })
                  }
                ),
                /* @__PURE__ */ P("div", { style: { minWidth: 0, flex: 1 }, children: [
                  /* @__PURE__ */ P("div", { style: { display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }, children: [
                    /* @__PURE__ */ v("strong", { style: { fontSize: 13.5, textDecoration: F.status === "done" ? "line-through" : "none" }, children: F.title }),
                    /* @__PURE__ */ v("span", { className: `badge ${q.cls}`, style: { fontSize: 10.5, padding: "1px 6px" }, children: r0 === "en" ? q.en : q.zh }),
                    F.time && /* @__PURE__ */ P("span", { className: "badge mono", style: { fontSize: 10.5, padding: "1px 6px" }, children: [
                      F.time,
                      F.end_time ? ` ~ ${F.end_time}` : ""
                    ] }),
                    F.repeat && F.repeat !== "once" && /* @__PURE__ */ v("span", { className: "badge", style: { fontSize: 10.5, padding: "1px 6px" }, children: ((R = T0.find((J) => J.value === F.repeat)) == null ? void 0 : R[r0 === "en" ? "en" : "zh"]) || F.repeat }),
                    (F.tags || []).map((J) => /* @__PURE__ */ P("span", { className: "badge", style: { fontSize: 10.5, padding: "1px 5px", display: "inline-flex", alignItems: "center", gap: 2 }, children: [
                      /* @__PURE__ */ v(R2, { size: 9 }),
                      " ",
                      J
                    ] }, J))
                  ] }),
                  F.note && (() => {
                    const J = F.note.length > 120 || F.note.split(`
`).length > 3, h0 = S.has(F.id);
                    return /* @__PURE__ */ P("div", { className: "planner-item-note-wrap", children: [
                      /* @__PURE__ */ v("div", { className: `planner-item-note ${J && !h0 ? "is-clamped" : ""}`, children: F.note }),
                      J && /* @__PURE__ */ P(
                        "button",
                        {
                          type: "button",
                          className: "planner-note-toggle",
                          onClick: () => S2(F.id),
                          children: [
                            h0 ? /* @__PURE__ */ v(T2, { size: 12 }) : /* @__PURE__ */ v(P2, { size: 12 }),
                            /* @__PURE__ */ v("span", { children: h0 ? _("收起说明", "Collapse") : _("展开全部说明", "Expand description") })
                          ]
                        }
                      )
                    ] });
                  })()
                ] })
              ] }),
              /* @__PURE__ */ P("div", { style: { display: "flex", gap: 6, flexShrink: 0, flexWrap: "wrap" }, children: [
                /* @__PURE__ */ P(
                  "button",
                  {
                    type: "button",
                    className: `btn btn-sm ${F.sched_id ? "btn-primary" : ""}`,
                    onClick: () => void w2(F),
                    title: H ? F.sched_id ? _("已绑定定时任务，点击解除", "Bound to scheduler, click to unbind") : _("绑定到定时任务按时提醒", "Bind to Scheduled Tasks") : _("需先在工作台安装定时任务", "Install Scheduled Tasks in Workbench first"),
                    children: [
                      /* @__PURE__ */ v(z0, { size: 12 }),
                      " ",
                      F.sched_id ? _("已定时", "Scheduled") : _("定时提醒", "Remind")
                    ]
                  }
                ),
                /* @__PURE__ */ v("button", { type: "button", className: "btn btn-sm btn-icon", onClick: () => M0(F), title: _("编辑", "Edit"), children: /* @__PURE__ */ v(e2, { size: 12 }) }),
                /* @__PURE__ */ v("button", { type: "button", className: "btn btn-sm btn-icon btn-danger", onClick: () => void m2(F), title: _("删除", "Delete"), children: /* @__PURE__ */ v(U2, { size: 12 }) })
              ] })
            ]
          },
          F.id
        );
      }) })
    ] }),
    u === "calendar" && /* @__PURE__ */ P("div", { className: "planner-cal-layout", children: [
      /* @__PURE__ */ P("div", { className: "planner-cal-main msg-bubble", children: [
        /* @__PURE__ */ P("div", { className: "planner-cal-toolbar", children: [
          /* @__PURE__ */ P("div", { className: "planner-cal-nav", children: [
            /* @__PURE__ */ v("button", { type: "button", className: "btn btn-sm btn-icon", onClick: () => W0(-1), title: _("上个月", "Previous month"), children: /* @__PURE__ */ v(b2, { size: 14 }) }),
            /* @__PURE__ */ P("div", { className: "planner-cal-title-wrap", children: [
              /* @__PURE__ */ P("strong", { className: "planner-cal-title", children: [
                D,
                " 年 ",
                I,
                " 月"
              ] }),
              /* @__PURE__ */ v("span", { className: "planner-cal-lunar-span", children: p2 })
            ] }),
            /* @__PURE__ */ v("button", { type: "button", className: "btn btn-sm btn-icon", onClick: () => W0(1), title: _("下个月", "Next month"), children: /* @__PURE__ */ v(N2, { size: 14 }) }),
            /* @__PURE__ */ v("button", { type: "button", className: "btn btn-sm", onClick: E2, children: _("今天", "Today") })
          ] }),
          /* @__PURE__ */ P("div", { className: "planner-cal-legend", children: [
            /* @__PURE__ */ P("span", { className: "pcal-leg", children: [
              /* @__PURE__ */ v("i", { className: "is-rest" }),
              _("休", "Rest")
            ] }),
            /* @__PURE__ */ P("span", { className: "pcal-leg", children: [
              /* @__PURE__ */ v("i", { className: "is-work" }),
              _("班", "Work")
            ] }),
            /* @__PURE__ */ P("span", { className: "pcal-leg", children: [
              /* @__PURE__ */ v("i", { className: "is-term" }),
              _("节气", "Term")
            ] }),
            /* @__PURE__ */ P("span", { className: "pcal-leg", children: [
              /* @__PURE__ */ v("i", { className: "is-high" }),
              _("高优", "High")
            ] })
          ] })
        ] }),
        /* @__PURE__ */ v("div", { className: "planner-cal-weekdays", children: ["一", "二", "三", "四", "五", "六", "日"].map((F, q) => /* @__PURE__ */ v("div", { className: `planner-cal-wd ${q >= 5 ? "is-weekend" : ""}`, children: r0 === "en" ? ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"][q] : `周${F}` }, F)) }),
        /* @__PURE__ */ v("div", { className: "planner-cal-grid", children: L0.map((F) => {
          const q = X0[F.dateKey] || [], R = F.dateKey === $.dateKey;
          return /* @__PURE__ */ P(
            "button",
            {
              type: "button",
              className: [
                "planner-cal-cell",
                F.inCurrentMonth ? "" : "is-out",
                F.isToday ? "is-today" : "",
                F.isWeekend ? "is-weekend" : "",
                R ? "is-selected" : "",
                F.holidayBadge === "rest" ? "is-holiday-rest" : "",
                F.holidayBadge === "work" ? "is-holiday-work" : ""
              ].filter(Boolean).join(" "),
              onClick: () => {
                y(F.dateKey), F.inCurrentMonth || (A(F.year), L(F.month));
              },
              children: [
                /* @__PURE__ */ P("div", { className: "pcal-cell-top", children: [
                  /* @__PURE__ */ v("span", { className: "pcal-day-num", children: F.day }),
                  F.holidayBadge === "rest" && /* @__PURE__ */ v("span", { className: "pcal-badge is-rest", children: "休" }),
                  F.holidayBadge === "work" && /* @__PURE__ */ v("span", { className: "pcal-badge is-work", children: "班" })
                ] }),
                /* @__PURE__ */ v("div", { className: `pcal-sub is-${F.subKind}`, title: F.festivals.join(" / ") || F.solarTerm || F.lunarFull, children: F.subLabel }),
                q.length > 0 && /* @__PURE__ */ P(Q0, { children: [
                  /* @__PURE__ */ P("div", { className: "pcal-chips-desktop", children: [
                    q.slice(0, 2).map((J) => /* @__PURE__ */ P(
                      "span",
                      {
                        className: `pcal-chip is-pr-${J.priority || "medium"} ${J.status === "done" ? "is-done" : ""}`,
                        title: J.title,
                        children: [
                          s2(J.time) ? `${s2(J.time)} ` : "",
                          J.title
                        ]
                      },
                      J.id
                    )),
                    q.length > 2 && /* @__PURE__ */ P("span", { className: "pcal-more", children: [
                      "+",
                      q.length - 2
                    ] })
                  ] }),
                  /* @__PURE__ */ v("div", { className: "pcal-dots-mobile", children: q.slice(0, 4).map((J) => /* @__PURE__ */ v(
                    "i",
                    {
                      className: `pcal-dot is-pr-${J.priority || "medium"} ${J.status === "done" ? "is-done" : ""}`
                    },
                    J.id
                  )) })
                ] })
              ]
            },
            F.dateKey
          );
        }) })
      ] }),
      /* @__PURE__ */ P("aside", { className: "planner-cal-side msg-bubble", children: [
        /* @__PURE__ */ P("div", { className: "pcal-almanac-head", children: [
          /* @__PURE__ */ P("div", { children: [
            /* @__PURE__ */ P("div", { className: "pcal-almanac-date mono", children: [
              $.dateKey,
              " · ",
              r0 === "en" ? ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"][$.weekday - 1] : `星期${["一", "二", "三", "四", "五", "六", "日"][$.weekday - 1]}`
            ] }),
            /* @__PURE__ */ P("div", { className: "pcal-almanac-lunar", children: [
              $.lunarFull,
              " · ",
              $.zodiac,
              "年 · ",
              $.constellation
            ] }),
            /* @__PURE__ */ P("div", { className: "pcal-almanac-meta", children: [
              $.ganZhi,
              " · ",
              _(`第 ${$.weekOfYear} 周`, `W${$.weekOfYear}`)
            ] })
          ] }),
          /* @__PURE__ */ P(
            "button",
            {
              type: "button",
              className: "btn btn-sm btn-primary",
              onClick: () => y2($.dateKey),
              children: [
                /* @__PURE__ */ v(P0, { size: 13 }),
                " ",
                _("添加计划", "Add")
              ]
            }
          )
        ] }),
        ($.holidayName || $.solarTerm || $.festivals.length > 0) && /* @__PURE__ */ P("div", { className: "pcal-tags-row", children: [
          $.holidayBadge === "rest" && /* @__PURE__ */ P("span", { className: "pcal-info-pill is-rest", children: [
            $.holidayName || _("休", "Rest"),
            " · ",
            _("放假", "Holiday")
          ] }),
          $.holidayBadge === "work" && /* @__PURE__ */ P("span", { className: "pcal-info-pill is-work", children: [
            $.holidayName,
            " · ",
            _("调休上班", "Makeup Workday")
          ] }),
          $.solarTerm && /* @__PURE__ */ P("span", { className: "pcal-info-pill is-term", children: [
            _("节气", "Term"),
            " · ",
            $.solarTerm
          ] }),
          $.festivals.map((F) => /* @__PURE__ */ v("span", { className: "pcal-info-pill is-festival", children: F }, F))
        ] }),
        ($.yi.length > 0 || $.ji.length > 0) && /* @__PURE__ */ P("div", { className: "pcal-yiji", children: [
          $.yi.length > 0 && /* @__PURE__ */ P("div", { className: "pcal-yiji-row", children: [
            /* @__PURE__ */ v("span", { className: "pcal-yiji-tag is-yi", children: "宜" }),
            /* @__PURE__ */ v("span", { children: $.yi.join(" · ") })
          ] }),
          $.ji.length > 0 && /* @__PURE__ */ P("div", { className: "pcal-yiji-row", children: [
            /* @__PURE__ */ v("span", { className: "pcal-yiji-tag is-ji", children: "忌" }),
            /* @__PURE__ */ v("span", { children: $.ji.join(" · ") })
          ] })
        ] }),
        /* @__PURE__ */ P("div", { className: "pcal-day-plans", children: [
          /* @__PURE__ */ v("div", { className: "pcal-section-title", children: /* @__PURE__ */ v("span", { children: _(`当日计划 (${y0.length})`, `Plans (${y0.length})`) }) }),
          y0.length === 0 ? /* @__PURE__ */ v("div", { className: "pcal-empty", children: _("这一天暂无日程计划，点击右上「添加计划」快速安排。", "No plans on this day yet.") }) : /* @__PURE__ */ v("div", { className: "pcal-plan-list", children: y0.map((F) => {
            var R;
            const q = m0[F.priority || "medium"] || m0.medium;
            return /* @__PURE__ */ P("div", { className: `pcal-plan-card ${F.status === "done" ? "is-done" : ""}`, children: [
              /* @__PURE__ */ P("div", { className: "pcal-plan-top", children: [
                /* @__PURE__ */ v(
                  "button",
                  {
                    type: "button",
                    className: "btn btn-sm btn-icon",
                    style: { width: 24, height: 24, padding: 0 },
                    onClick: () => void J0(F),
                    children: F.status === "done" ? /* @__PURE__ */ v(K0, { size: 14, color: "var(--ok)" }) : F.status === "doing" ? /* @__PURE__ */ v($0, { size: 14, color: "var(--accent)" }) : /* @__PURE__ */ v(V0, { size: 14 })
                  }
                ),
                /* @__PURE__ */ P("div", { style: { minWidth: 0, flex: 1 }, children: [
                  /* @__PURE__ */ v("div", { className: "pcal-plan-title", children: F.title }),
                  /* @__PURE__ */ P("div", { className: "pcal-plan-meta mono", children: [
                    F.time || _("未指定时间", "Unscheduled"),
                    F.repeat && F.repeat !== "once" ? ` · ${((R = T0.find((J) => J.value === F.repeat)) == null ? void 0 : R[r0 === "en" ? "en" : "zh"]) || F.repeat}` : "",
                    " · ",
                    r0 === "en" ? q.en : q.zh
                  ] })
                ] }),
                /* @__PURE__ */ v("button", { type: "button", className: "btn btn-sm btn-icon", style: { width: 24, height: 24, padding: 0 }, onClick: () => M0(F), children: /* @__PURE__ */ v(e2, { size: 12 }) })
              ] }),
              F.note && /* @__PURE__ */ v("div", { className: "pcal-plan-note", children: F.note })
            ] }, F.id);
          }) }),
          x0.length > 0 && /* @__PURE__ */ P("div", { className: "pcal-unsched", children: [
            /* @__PURE__ */ v("div", { className: "pcal-section-title", style: { marginTop: 10 }, children: /* @__PURE__ */ v("span", { children: _(`未设日期的待办 (${x0.length})`, `Unscheduled (${x0.length})`) }) }),
            /* @__PURE__ */ v("div", { className: "pcal-plan-list", children: x0.slice(0, 6).map((F) => /* @__PURE__ */ P(
              "button",
              {
                type: "button",
                className: "pcal-unsched-row",
                onClick: () => M0(F),
                children: [
                  /* @__PURE__ */ v("span", { className: "pcal-unsched-title", children: F.title }),
                  /* @__PURE__ */ v("span", { className: "pcal-unsched-hint", children: _("点击排期", "Schedule") })
                ]
              },
              F.id
            )) })
          ] })
        ] })
      ] })
    ] }),
    u === "preview" && /* @__PURE__ */ v("div", { className: "msg-bubble", style: { alignSelf: "stretch", padding: 16 }, children: /* @__PURE__ */ v(I1, { content: s0, theme: "light" }) }),
    u === "source" && /* @__PURE__ */ P("div", { className: "msg-bubble", style: { alignSelf: "stretch", display: "flex", flexDirection: "column", gap: 8 }, children: [
      /* @__PURE__ */ P("div", { style: { display: "flex", justifyContent: "space-between", alignItems: "center" }, children: [
        /* @__PURE__ */ v("span", { style: { fontSize: 12, color: "var(--text-muted)" }, children: _("可将常规 Markdown 笔记与 `- [ ] **计划** | @time YYYY-MM-DD HH:mm | @note 计划说明` 混排编写", "Mix regular Markdown seamlessly with plan item lines.") }),
        /* @__PURE__ */ P(
          "button",
          {
            type: "button",
            className: "btn btn-sm btn-primary",
            disabled: t,
            onClick: () => void p0(s0, _("计划表源码已保存", "Planner source saved")),
            children: [
              /* @__PURE__ */ v(q2, { size: 13 }),
              " ",
              t ? _("保存中…", "Saving…") : _("保存源码", "Save Source")
            ]
          }
        )
      ] }),
      /* @__PURE__ */ v(
        "textarea",
        {
          className: "textarea mono",
          rows: 16,
          value: s0,
          onChange: (F) => k(F.target.value),
          style: { width: "100%", fontSize: 12.5, lineHeight: 1.55 }
        }
      )
    ] })
  ] });
};
export {
  f1 as default
};
