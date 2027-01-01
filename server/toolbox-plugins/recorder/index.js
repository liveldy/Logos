var Fn;
const Fi = ((Fn = globalThis.__LOGOS_HOST__) == null ? void 0 : Fn["react/jsx-runtime"]) || {}, Te = Fi.Fragment, i = Fi.jsx, a = Fi.jsxs;
var qn;
const p = ((qn = globalThis.__LOGOS_HOST__) == null ? void 0 : qn.react) || {};
p.default;
p.Children;
p.Component;
p.Fragment;
p.Profiler;
p.PureComponent;
p.StrictMode;
p.Suspense;
p.__SECRET_INTERNALS_DO_NOT_USE_OR_YOU_WILL_BE_FIRED;
p.act;
p.cloneElement;
p.createContext;
p.createElement;
p.createFactory;
p.createRef;
p.forwardRef;
p.isValidElement;
p.lazy;
p.memo;
p.startTransition;
p.unstable_act;
const R = p.useCallback;
p.useContext;
p.useDebugValue;
p.useDeferredValue;
const z = p.useEffect;
p.useId;
p.useImperativeHandle;
p.useInsertionEffect;
p.useLayoutEffect;
const Ge = p.useMemo;
p.useReducer;
const g = p.useRef, C = p.useState;
p.useSyncExternalStore;
p.useTransition;
p.version;
const Wn = "Asia/Shanghai";
function Xn(A) {
  if (A == null || A === "") return /* @__PURE__ */ new Date();
  const Q = A instanceof Date ? A : new Date(A);
  return Number.isNaN(Q.getTime()) ? null : Q;
}
function _c(A, Q, te) {
  const Y = Xn(A);
  return Y ? Y.toLocaleDateString("zh-CN", {
    ...Q,
    timeZone: Wn
  }) : typeof A == "string" ? A : "";
}
function zc(A, Q, te) {
  const Y = Xn(A);
  return Y ? Y.toLocaleTimeString("zh-CN", {
    hour12: !1,
    ...Q,
    timeZone: Wn
  }) : typeof A == "string" ? A : "";
}
var On;
const e = ((On = globalThis.__LOGOS_HOST__) == null ? void 0 : On["lucide-react"]) || {};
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
const uo = e.Download;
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
const Ho = e.Ear;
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
e.Edit3;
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
e.Eye;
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
const fi = e.FilePlus;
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
const mn = e.FileText;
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
e.FolderOpen;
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
const wn = e.Languages;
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
const mi = e.Loader2;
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
const Eo = e.Mic;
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
const Gc = e.MonitorSpeaker;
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
const wi = e.Pause;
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
const ki = e.Play;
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
const Vc = e.Plus;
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
const Wc = e.RefreshCw;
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
e.ScrollText;
e.ScrollTextIcon;
const Xc = e.Search;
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
const bi = e.Sparkles;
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
const kn = e.Square;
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
const bn = e.Subtitles;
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
e.Tag;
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
const Kc = e.Trash2;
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
const $c = e.Upload;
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
const Zc = e.Wand2;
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
const Jc = e.X;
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
var Un;
const l = ((Un = globalThis.__LOGOS_HOST__) == null ? void 0 : Un["src/api"]) || {};
l.ALL_METASEARCH_ENGINES;
l.CLIENT_APP_VERSION;
l.DEFAULT_ARCHIVE_POLICY;
l.DEFAULT_LINGUISTICS_PREFS;
l.DEFAULT_METASEARCH_ENGINE_SPECS;
l.DEFAULT_METASEARCH_PREFS;
l.DEFAULT_METASEARCH_PRESETS;
l.DEFAULT_NOTIFICATION_PREFS;
l.DEFAULT_READING_PREFS;
l.DEFAULT_WORKBENCH_TOOLS;
l.MAX_SHARE_BYTES;
l.OPTIONAL_TOOL_KEYS;
l.PORTABLE_BUILTIN_CATALOG;
l.UNIFIED_SERVER_URL;
const U = l.api;
l.clearHolosOAuthTx;
l.clearLocalToolUserData;
l.compareSemver;
l.createHolosPKCE;
l.downloadSharedItemFile;
l.downloadUrlAsFile;
l.ensureNativeToolboxPackages;
l.getActiveAccountId;
l.getAuthHeaders;
l.getAuthToken;
l.getClientId;
l.getDefaultServerUrl;
l.getEffectiveMetaSearchEngines;
l.getEffectiveMetaSearchPresets;
l.getLegacyGuestLLM;
l.getLocalToolboxStatusMap;
l.getSavedUserLLM;
l.handlePDFExportDelivery;
l.hasNativeToolboxCache;
const Pi = l.isAbortError;
l.isMobileViewportOrDevice;
l.loadArchivePolicyPrefs;
l.loadAssistantGlobalPrompt;
l.loadAssistantSkills;
l.loadFeatureModelRoutesPrefs;
l.loadMetaSearchPrefs;
const Qc = l.loadModelLibraryPrefs;
l.loadNotificationPrefs;
l.loadReadingPrefs;
l.loadUserLinguisticsPrefs;
l.loadWorkbenchToolsPrefs;
l.localizeMetaSearchLabel;
l.parseQrActionValue;
l.parseSkillFileToItems;
l.peekHolosOAuthTx;
l.removeNativeToolboxPackages;
l.resolveArtifactUrl;
l.resolveLLMForFeature;
l.resolvePublicAddFriendUrl;
l.resolvePublicOrigin;
l.resolvePublicShareUrl;
l.resolveWebOAuthRedirectUri;
l.sanitizeReadingWPM;
const so = l.saveBlobToDevice;
l.saveDataUrlToDevice;
l.saveHolosOAuthTx;
l.saveLocalArchivePolicyPrefs;
l.saveLocalAssistantGlobalPrompt;
l.saveLocalAssistantSkills;
l.saveLocalFeatureModelRoutesPrefs;
l.saveLocalLinguisticsPrefs;
l.saveLocalMetaSearchPrefs;
l.saveLocalModelLibraryPrefs;
l.saveLocalNotificationPrefs;
l.saveLocalReadingPrefs;
l.saveLocalWorkbenchToolsPrefs;
l.saveTextToDevice;
l.saveUserLLM;
l.setActiveAccountId;
l.setAuthToken;
l.workbenchFromInstalledIDs;
l.workbenchToInstalledIDs;
var xn;
const Lo = ((xn = globalThis.__LOGOS_HOST__) == null ? void 0 : xn["src/config/edition"]) || {};
Lo.EDITION_APP_VERSION;
Lo.FORMAL_APP_VERSION;
const M = Lo.IS_PORTABLE_EDITION;
Lo.PORTABLE_APP_VERSION;
Lo.storagePrefix;
var Hn;
const K = ((Hn = globalThis.__LOGOS_HOST__) == null ? void 0 : Hn["src/i18n"]) || {};
K.EN_DICT;
K.I18nProvider;
K.ZH_CN_DICT;
K.applyLocaleDocumentAttr;
K.getCustomLanguagePack;
K.getStoredLocale;
K.saveCustomLanguagePack;
K.saveStoredLocale;
K.translateKey;
K.translateText;
const Yc = K.useI18n;
var En;
const N = ((En = globalThis.__LOGOS_HOST__) == null ? void 0 : En["src/utils/bystanderBus"]) || {}, jc = N.BYSTANDER_REPLY_STYLES, Ai = N.BYSTANDER_SPEED_MODES, er = N.BYSTANDER_TARGET_LANGS;
N.SPEAKER_ROLE_COLORS;
N.getBystanderActions;
N.getBystanderState;
const Pn = N.getSpeakerColorStyle, or = N.loadBystanderSettings, No = N.resolveSpeakerDisplayName, ir = N.saveBystanderSettings, nr = N.setBystanderActions;
N.subscribeBystander;
const m = N.updateBystanderState;
var Nn;
const G = ((Nn = globalThis.__LOGOS_HOST__) == null ? void 0 : Nn["src/utils/bystanderEngine"]) || {}, cr = G.acquireBystanderStream, rr = G.computeLocalAgreementPrefix, ar = G.computeRMS, tr = G.concatFloat32, lr = G.detectLikelyQuestion;
G.detectTextLanguage;
const An = G.downsampleTo16k, ur = G.encodePCMToWavBlob, yn = G.formatBystanderTranscriptMarkdown, yi = G.isSameLanguage, Ti = G.normalizeSentence, Tn = G.splitCompletedTurnText;
var _n;
const P = ((_n = globalThis.__LOGOS_HOST__) == null ? void 0 : _n["src/utils/recorderStore"]) || {}, Bn = P.RECORDER_LANG_OPTIONS;
P.appendTranscriptText;
const Bi = P.audioExtFromMime, Dn = P.blobToBase64, Mn = P.buildRecorderTranscribePayload, Rn = P.createLiveSpeechSession, dr = P.formatRecorderBytes, Ve = P.formatRecorderDuration, Di = P.formatRecorderMarkdown, sr = P.formatRecorderSrt, Mi = P.getSpeechRecognitionCtor;
P.idbClearAllRecorderData;
const Lr = P.idbDeleteRecorderItem, Ri = P.idbGetRecorderBlob, Ir = P.idbListRecorderItems, vi = P.idbSaveRecorderItem, hr = P.loadRecorderSTTPrefs, vn = P.pickSupportedAudioMime;
P.resolveSpeechRecognitionLang;
const Cr = P.saveRecorderSTTPrefs;
var zn;
const Kn = ((zn = globalThis.__LOGOS_HOST__) == null ? void 0 : zn["src/utils/taskStatus"]) || {}, Be = Kn.taskStatus;
Kn.useTaskStatus;
var Gn;
const gr = ((Gn = globalThis.__LOGOS_HOST__) == null ? void 0 : Gn["src/components/CustomSelect"]) || {}, E = gr.CustomSelect;
var Vn;
const $n = ((Vn = globalThis.__LOGOS_HOST__) == null ? void 0 : Vn["src/components/DialogContext"]) || {};
$n.DialogProvider;
const pr = $n.useDialog, Sr = [0.75, 1, 1.25, 1.5, 2];
function fr() {
  return "rec_" + Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
}
const wr = ({
  ownerKey: A = "guest",
  onInsertToDoc: Q,
  onCreateDocFromTool: te,
  onSendToAssistant: Y
}) => {
  var un, dn, sn, Ln, In;
  const { tx: n } = Yc(), f = pr(), [We, qi] = C("bystander"), [De, le] = C([]), [Io, Me] = C(""), [Zn, Oi] = C(!0), [_o, Jn] = C(""), [zo, Go] = C("transcript"), [Qn, Ui] = C(!1), x = Ge(() => or(), []), [H, ho] = C("idle"), [j, Vo] = C(x.audioSource), [ee, Yn] = C(x.targetLang), [Le, jn] = C(x.enableTranslate), [Ie, ec] = C(x.enableAutoAnswer), [he, oc] = C(x.enableDiarization), [Ce, ic] = C(x.speedMode), [$, nc] = C(x.speakerNames), [cc, Wo] = C(""), [Xo, Co] = C(""), [Xe, rc] = C(x.replyStyle), [ge, ac] = C(x.saveRecording), [oe, tc] = C(x.audioEngineMode), [Ke, lc] = C(x.audioProfileId), [Re, Ko] = C(x.audioModel), [ve, uc] = C(x.llmProfileId), [go, po] = C([]), [So, xi] = C(!1), [Hi, $o] = C(""), [ie, Fe] = C([]), [b, pe] = C(null), [dc, Ei] = C(0), [Ni, Zo] = C(!1), [_i, Jo] = C(""), [zi, Gi] = C(0), Qo = g("byst_" + Math.random().toString(36).slice(2, 10)), $e = g(null), Yo = g(null), jo = g(null), fo = g(null), mo = g(0), ne = g(!1), Se = g([]), ei = g(0), ce = g(0), oi = g(0), Ze = g(!1), w = g(null), qe = g(""), V = g([]), _ = g(null), fe = g(""), wo = g(/* @__PURE__ */ new Set()), Je = g(null), ko = g([]), bo = g(null), Vi = g(null), re = g(!1), Oe = g(null), Qe = g(Le), me = g(he), Ue = g(ee), Wi = g(Ie), ii = g($);
  z(() => {
    Qe.current = Le, me.current = he, Ue.current = ee, Wi.current = Ie, ii.current = $;
  }, [Le, he, ee, Ie, $]), z(() => {
    ir({
      audioSource: j,
      targetLang: ee,
      enableTranslate: Le,
      enableAutoAnswer: Ie,
      enableDiarization: he,
      speedMode: Ce,
      speakerNames: $,
      replyStyle: Xe,
      saveRecording: ge,
      audioEngineMode: oe,
      audioProfileId: Ke,
      audioModel: Re,
      llmProfileId: ve
    }), m({
      targetLang: ee,
      speakerNames: $
    });
  }, [j, ee, Le, Ie, he, Ce, $, Xe, ge, oe, Ke, Re, ve]), z(() => {
    V.current = ie;
  }, [ie]);
  const we = g(null), [ni, ci] = C(""), Ye = g(""), [sc, Po] = C(!1), [Xi, ri] = C(0), [ai, Ki] = C(0), [ti, Lc] = C(1), [Z, Ao] = C("idle"), [Ic, li] = C(0), [$i, hc] = C(!0), [Zi, ui] = C(""), ke = g(null), di = g(null), si = g([]), xe = g(null), yo = g(0), je = g(0), Ji = g(0), Qi = g(null), To = g(null), Li = g(null), be = g(null), ae = g(null), Bo = g(null), Yi = g(null), Do = Ge(() => hr(), []), [k, Cc] = C(null), [Pe, gc] = C(Do.engine), [y, ji] = C(Do.language), [Mo, pc] = C(Do.modelSize), [eo, Sc] = C(Do.profileId), [Ro, en] = C(!1);
  z(() => {
    Cr({
      engine: Pe,
      language: y,
      modelSize: Mo,
      profileId: eo
    });
  }, [Pe, y, Mo, eo]);
  const [Ii, on] = C(""), oo = g(null), T = Ge(() => Qc(null, A === "guest" ? "" : A).filter((c) => c && (c.base_url || c.id === "official")), [A]), fc = !!Mi(), vo = R(() => {
    Ye.current && (URL.revokeObjectURL(Ye.current), Ye.current = "");
  }, []);
  z(() => () => {
    var o, c, r, t;
    vo(), xe.current && window.clearInterval(xe.current), be.current && cancelAnimationFrame(be.current), oo.current && window.clearTimeout(oo.current);
    try {
      (o = ae.current) == null || o.stop();
    } catch {
    }
    try {
      (c = Bo.current) == null || c.abort();
    } catch {
    }
    try {
      (r = di.current) == null || r.getTracks().forEach((d) => d.stop());
    } catch {
    }
    try {
      (t = To.current) == null || t.close();
    } catch {
    }
  }, [vo]);
  const nn = R(async () => {
    Oi(!0);
    try {
      if (M) {
        const o = await Ir();
        le(o), Me((c) => {
          var r;
          return c && o.some((t) => t.id === c) ? c : ((r = o[0]) == null ? void 0 : r.id) || "";
        });
      } else {
        const [o, c] = await Promise.all([
          U.recorderListItems(),
          U.recorderGetSTTStatus().catch(() => null)
        ]);
        le(o), c && Cc(c), Me((r) => {
          var t;
          return r && o.some((d) => d.id === r) ? r : ((t = o[0]) == null ? void 0 : t.id) || "";
        });
      }
    } catch (o) {
      f.toast((o == null ? void 0 : o.message) || n("加载录音记录失败", "Failed to load recordings"), "error");
    } finally {
      Oi(!1);
    }
  }, [f, n]);
  z(() => {
    nn();
  }, [nn, A]);
  const u = Ge(() => De.find((o) => o.id === Io) || null, [De, Io]);
  z(() => {
    let o = !1;
    return Po(!1), ri(0), Ki((u == null ? void 0 : u.duration_sec) || 0), vo(), ci(""), !u || !u.has_audio ? void 0 : ((async () => {
      try {
        if (M) {
          const r = await Ri(u.id);
          if (!o && r) {
            const t = URL.createObjectURL(r);
            Ye.current = t, ci(t);
          }
        } else {
          const r = await U.recorderFetchAudioBlob(u.id);
          if (!o && r) {
            const t = URL.createObjectURL(r);
            Ye.current = t, ci(t);
          }
        }
      } catch {
      }
    })(), () => {
      o = !0;
    });
  }, [u == null ? void 0 : u.id, u == null ? void 0 : u.has_audio, vo]), z(() => {
    we.current && (we.current.playbackRate = ti);
  }, [ti, ni]);
  const cn = Ge(() => {
    const o = _o.trim().toLowerCase();
    return o ? De.filter(
      (c) => c.title.toLowerCase().includes(o) || c.transcript.toLowerCase().includes(o) || c.notes.toLowerCase().includes(o) || c.tags.some((r) => r.toLowerCase().includes(o))
    ) : De;
  }, [De, _o]), hi = R(
    async (o, c) => {
      const r = { ...o, ...c, updated_at: (/* @__PURE__ */ new Date()).toISOString() };
      Ui(!0);
      try {
        if (M)
          await vi(r, null);
        else {
          const t = await U.recorderUpdateItem(o.id, c);
          le((d) => d.map((L) => L.id === o.id ? t : L));
        }
      } catch (t) {
        f.toast((t == null ? void 0 : t.message) || n("保存失败", "Save failed"), "error");
      } finally {
        Ui(!1);
      }
    },
    [f, n]
  ), io = R(
    (o, c = !1) => {
      if (!u) return;
      const r = { ...u, ...o, updated_at: (/* @__PURE__ */ new Date()).toISOString() };
      if (le((t) => t.map((d) => d.id === u.id ? r : d)), oo.current && window.clearTimeout(oo.current), c)
        hi(u, o);
      else {
        const t = u;
        oo.current = window.setTimeout(() => {
          hi(t, o);
        }, 700);
      }
    },
    [u, hi]
  ), mc = R(() => {
    const o = Qi.current, c = Li.current;
    if (!o || !c) return;
    const r = o.getContext("2d");
    if (!r) return;
    const t = c.frequencyBinCount, d = new Uint8Array(t), L = () => {
      c.getByteFrequencyData(d);
      const h = o.width, s = o.height;
      r.clearRect(0, 0, h, s);
      const I = 44, S = 3, v = Math.max(2, (h - S * (I - 1)) / I);
      for (let B = 0; B < I; B++) {
        const W = Math.min(t - 1, Math.floor(B / I * t * 0.65)), F = d[W] / 255, ue = Math.max(4, Math.round(F * (s - 8))), Uo = B * (v + S), de = (s - ue) / 2;
        r.fillStyle = Z === "paused" ? "rgba(148, 163, 184, 0.55)" : `rgba(37, 99, 235, ${0.35 + F * 0.6})`, r.beginPath(), r.roundRect(Uo, de, v, ue, 2), r.fill();
      }
      be.current = requestAnimationFrame(L);
    };
    be.current = requestAnimationFrame(L);
  }, [Z]), rn = () => {
    var o;
    try {
      (o = ae.current) == null || o.stop();
    } catch {
    }
  }, an = () => {
    !$i || !Mi() || (ae.current || (ae.current = Rn({
      lang: y,
      getElapsedSec: () => (Date.now() - yo.current - je.current) / 1e3,
      shouldRestart: () => !!(ke.current && ke.current.state === "recording"),
      onText: (o) => ui(o)
    })), ae.current.start());
  }, Fo = R(
    async (o, c, r, t = "", d = []) => {
      const L = o.type || "audio/webm", h = (/* @__PURE__ */ new Date()).toISOString(), s = Be.start({
        title: n("保存录音文件", "Saving recording"),
        detail: c
      });
      try {
        if (M) {
          const I = {
            id: fr(),
            title: c,
            mime_type: L,
            size_bytes: o.size,
            duration_sec: r,
            language: y,
            transcript: t,
            segments: d,
            notes: "",
            summary: "",
            tags: [],
            stt_engine: t ? "browser-speech" : "",
            has_audio: !0,
            created_at: h,
            updated_at: h
          };
          await vi(I, o), le((S) => [I, ...S]), Me(I.id);
        } else {
          const I = await U.recorderCreateItem({
            title: c,
            blob: o,
            filename: `${c}${Bi(L)}`,
            mimeType: L,
            durationSec: r,
            language: y,
            transcript: t,
            segments: d,
            sttEngine: t ? "browser-speech" : ""
          });
          le((S) => [I, ...S]), Me(I.id);
        }
        Be.finish(s, n("录音已保存", "Recording saved")), f.toast(n("录音已保存", "Recording saved"), "success");
      } catch (I) {
        Be.fail(s, (I == null ? void 0 : I.message) || n("保存录音失败", "Failed to save recording")), f.toast((I == null ? void 0 : I.message) || n("保存录音失败", "Failed to save recording"), "error");
      }
    },
    [y, n, f]
  ), wc = async () => {
    var o;
    if (Z === "idle") {
      if (!((o = navigator.mediaDevices) != null && o.getUserMedia)) {
        f.toast(n("当前环境不支持麦克风录音", "Microphone recording unavailable here"), "error");
        return;
      }
      try {
        const c = await navigator.mediaDevices.getUserMedia({ audio: !0 });
        di.current = c, si.current = [], ae.current = null, ui(""), je.current = 0;
        const r = vn(), t = r ? new MediaRecorder(c, { mimeType: r }) : new MediaRecorder(c);
        ke.current = t, t.ondataavailable = (L) => {
          L.data && L.data.size > 0 && si.current.push(L.data);
        }, t.onstop = () => {
          var B, W, F;
          const L = Math.max(0.5, (Date.now() - yo.current - je.current) / 1e3), h = new Blob(si.current, { type: t.mimeType || "audio/webm" }), s = /* @__PURE__ */ new Date(), I = `${n("录音记录", "Recording")} ${s.getMonth() + 1}-${s.getDate()} ${String(s.getHours()).padStart(2, "0")}:${String(s.getMinutes()).padStart(2, "0")}`, S = ((B = ae.current) == null ? void 0 : B.getFinalText()) || "", v = ((W = ae.current) == null ? void 0 : W.getSegments()) || [];
          ae.current = null, c.getTracks().forEach((ue) => ue.stop()), di.current = null, be.current && (cancelAnimationFrame(be.current), be.current = null);
          try {
            (F = To.current) == null || F.close();
          } catch {
          }
          To.current = null, Li.current = null, h.size > 0 && Fo(h, I, L, S, v);
        };
        const d = window.AudioContext || window.webkitAudioContext;
        if (d) {
          const L = new d(), h = L.createMediaStreamSource(c), s = L.createAnalyser();
          s.fftSize = 128, h.connect(s), To.current = L, Li.current = s;
        }
        t.start(500), yo.current = Date.now(), li(0), Ao("recording"), xe.current = window.setInterval(() => {
          var L;
          ((L = ke.current) == null ? void 0 : L.state) === "recording" && li(Math.max(0, (Date.now() - yo.current - je.current) / 1e3));
        }, 200), an(), requestAnimationFrame(() => mc());
      } catch (c) {
        f.toast((c == null ? void 0 : c.message) || n("无法访问麦克风，请检查权限", "Microphone permission denied"), "error");
      }
    }
  }, kc = () => {
    const o = ke.current;
    o && (o.state === "recording" ? (o.pause(), Ji.current = Date.now(), Ao("paused"), rn()) : o.state === "paused" && (je.current += Math.max(0, Date.now() - Ji.current), o.resume(), Ao("recording"), an()));
  }, bc = () => {
    rn(), xe.current && (window.clearInterval(xe.current), xe.current = null);
    const o = ke.current;
    o && o.state !== "inactive" && o.stop(), ke.current = null, Ao("idle"), li(0), ui("");
  }, Pc = async (o) => {
    var d;
    const c = (d = o.target.files) == null ? void 0 : d[0];
    if (o.target.value = "", !c) return;
    const r = c.name.replace(/\.[^.]+$/, "") || n("导入音频", "Imported Audio");
    let t = 0;
    try {
      const L = URL.createObjectURL(c);
      t = await new Promise((h) => {
        const s = new Audio();
        s.preload = "metadata", s.onloadedmetadata = () => {
          const I = Number.isFinite(s.duration) ? s.duration : 0;
          URL.revokeObjectURL(L), h(I);
        }, s.onerror = () => {
          URL.revokeObjectURL(L), h(0);
        }, s.src = L;
      });
    } catch {
    }
    await Fo(c, r, t);
  }, Ac = async (o) => {
    if (await f.confirm({
      title: n("删除录音记录", "Delete Recording"),
      message: n(`确定删除录音「${o.title}」及其转写内容吗？`, `Delete recording "${o.title}" and its transcript?`),
      danger: !0
    }))
      try {
        M ? await Lr(o.id) : await U.recorderDeleteItem(o.id), le((r) => {
          var d;
          const t = r.filter((L) => L.id !== o.id);
          return Io === o.id && Me(((d = t[0]) == null ? void 0 : d.id) || ""), t;
        }), f.toast(n("已删除", "Deleted"), "success");
      } catch (r) {
        f.toast((r == null ? void 0 : r.message) || n("删除失败", "Delete failed"), "error");
      }
  }, yc = async () => {
    if (!u || Ro) return;
    if (!u.has_audio) {
      f.toast(n("该记录没有关联音频文件", "No audio file attached"), "error");
      return;
    }
    en(!0);
    const o = new AbortController();
    Bo.current = o;
    const c = Be.start({
      title: n("语音转文字", "Transcribing audio"),
      detail: u.title,
      onCancel: () => o.abort()
    });
    try {
      const r = eo ? T.find((S) => S.id === eo) : T[0];
      let t, d, L;
      if (M) {
        const S = await Ri(u.id);
        if (!S) throw new Error(n("未找到本地音频文件", "Local audio blob missing"));
        if (!(r != null && r.base_url) || !(r != null && r.api_key))
          throw new Error(n("离线版语音转写需在模型库配置支持 Whisper 的接口地址与密钥，或在录音时开启「实时字幕」", "Configure a Whisper-compatible endpoint in Model Library, or enable Live Captions while recording."));
        t = await Dn(S), d = `${u.title}${Bi(u.mime_type)}`, L = u.mime_type;
      }
      const h = Mn({
        engine: M ? "cloud" : Pe,
        language: y,
        modelSize: Mo,
        profile: r || null,
        itemId: M ? void 0 : u.id,
        audioBase64: t,
        filename: d,
        mimeType: L
      }), s = await U.recorderTranscribe(h, o.signal), I = {
        transcript: s.text,
        segments: s.segments || [],
        stt_engine: s.engine,
        language: s.language || u.language,
        duration_sec: u.duration_sec > 0 ? u.duration_sec : s.duration || 0
      };
      le((S) => S.map((v) => v.id === u.id ? { ...v, ...I } : v)), M && await vi({ ...u, ...I, updated_at: (/* @__PURE__ */ new Date()).toISOString() }, null), Go("transcript"), Be.finish(c, n(`转写完成 · ${s.engine}`, `Transcribed · ${s.engine}`)), f.toast(n(`转写完成（${s.engine}）`, `Transcribed (${s.engine})`), "success");
    } catch (r) {
      o.signal.aborted || Pi(r) ? Be.cancel(c, n("已取消语音转写", "Transcription canceled")) : (Be.fail(c, (r == null ? void 0 : r.message) || n("语音转写失败", "Transcription failed")), f.toast((r == null ? void 0 : r.message) || n("语音转写失败", "Transcription failed"), "error"));
    } finally {
      Bo.current === o && (Bo.current = null), en(!1);
    }
  }, Tc = (o) => {
    const c = we.current;
    c && (c.currentTime = Math.max(0, o), c.play().catch(() => {
    }));
  }, Bc = () => {
    const o = we.current;
    o && (o.paused ? o.play().catch(() => {
    }) : o.pause());
  }, qo = async (o) => {
    if (!u) return;
    const c = (u.title || "recording").replace(/[\\/:*?"<>|]+/g, "_");
    try {
      if (o === "audio") {
        const r = M ? await Ri(u.id) : await U.recorderFetchAudioBlob(u.id);
        if (!r) throw new Error(n("无可用音频文件", "No audio file available"));
        await so(r, `${c}${Bi(u.mime_type)}`);
      } else if (o === "md") {
        const r = Di(u);
        await so(new Blob([r], { type: "text/markdown;charset=utf-8" }), `${c}.md`);
      } else if (o === "srt") {
        const r = sr(u);
        await so(new Blob([r], { type: "text/plain;charset=utf-8" }), `${c}.srt`);
      } else
        await so(new Blob([u.transcript || ""], { type: "text/plain;charset=utf-8" }), `${c}.txt`);
      f.toast(n("已导出", "Exported"), "success");
    } catch (r) {
      f.toast((r == null ? void 0 : r.message) || n("导出失败", "Export failed"), "error");
    }
  }, Dc = async () => {
    if (!u || !te) return;
    const o = Di(u);
    await te(u.title || n("录音纪要", "Recording Notes"), o) !== !1 && f.toast(n("已保存到知识库", "Saved to Knowledge Base"), "success");
  }, Mc = () => {
    if (!u || !Y) return;
    const o = u.transcript || u.notes;
    if (!o.trim()) {
      f.toast(n("请先完成转写或填写笔记", "Transcribe or write notes first"), "error");
      return;
    }
    const c = n(
      `请将以下录音「${u.title}」整理为结构清晰的会议/学习纪要，包含核心结论、关键要点、待办行动项（含责任人与时间节点，如原文提及）：

${o}`,
      `Please organize the following transcript of "${u.title}" into structured meeting/study minutes with key conclusions, bullet takeaways, and action items:

${o}`
    );
    Y(c);
  }, tn = () => {
    if (!u) return;
    const o = Ii.trim().replace(/^#+/, "");
    on(""), !(!o || u.tags.includes(o)) && io({ tags: [...u.tags, o] }, !0);
  }, q = Ge(() => T.length ? T.find((o) => o.id === Ke) || T[0] : null, [T, Ke]), Ci = R(
    async (o, c = !1) => {
      if (!o) {
        po([]), $o("");
        return;
      }
      xi(!0), $o("");
      try {
        const r = o.api_key && !o.api_key.includes("****") ? o.api_key : "", t = await U.fetchModels(o.base_url || "", r, o.id), d = (h) => (h.capabilities || []).includes("音频") || /omni|audio|asr|whisper|paraformer|sensevoice|speech|transcrib|tts/i.test(h.id), L = [...t].sort((h, s) => {
          const I = d(h) ? 0 : 1, S = d(s) ? 0 : 1;
          return I !== S ? I - S : h.id.localeCompare(s.id);
        });
        po(L), c && L.length > 0 && Ko((h) => {
          if (h && L.some((I) => I.id === h)) return h;
          if (o.model && L.some((I) => I.id === o.model && d(I))) return o.model;
          const s = L.find(d);
          return s ? s.id : o.model && L.some((I) => I.id === o.model) ? o.model : L[0].id;
        });
      } catch (r) {
        po([]), $o((r == null ? void 0 : r.message) || n("无法从该接口获取模型列表", "Failed to load models from API"));
      } finally {
        xi(!1);
      }
    },
    [n]
  );
  z(() => {
    if (We === "bystander" && !(!M && oe !== "ai")) {
      if (!q) {
        po([]);
        return;
      }
      Ci(q, !0);
    }
  }, [We, oe, q == null ? void 0 : q.id, q == null ? void 0 : q.base_url, Ci]);
  const Oo = R(() => {
    const o = (ve ? T.find((c) => c.id === ve) : void 0) || T[0];
    if (o)
      return o.id === "official" ? { profile_id: "official" } : {
        profile_id: o.id,
        provider: o.provider || void 0,
        base_url: o.base_url,
        api_key: o.api_key && !o.api_key.includes("****") ? o.api_key : void 0,
        model: o.model
      };
  }, [ve, T]), He = R((o) => {
    if (w.current && w.current.id === o) {
      if (w.current.translatedText) {
        const c = { ...w.current, translatedText: "" };
        w.current = c, pe(c), m({ activeLine: c });
      }
      return;
    }
    Fe((c) => {
      const r = c.find((d) => d.id === o);
      if (!r || !r.translatedText) return c;
      const t = c.map((d) => d.id === o ? { ...d, translatedText: "" } : d);
      return V.current = t, m({ lines: t }), t;
    });
  }, []), no = R(
    async (o, c, r, t) => {
      var L;
      const d = Ti(c);
      if (!(!Qe.current || d.length < 2)) {
        if (yi(d, Ue.current, t, y)) {
          He(o);
          return;
        }
        if (!(!r && d === fe.current)) {
          fe.current = d;
          try {
            const h = V.current.slice(-4).map((S) => S.sourceText), s = await U.bystanderAssist(
              {
                mode: "translate",
                text: d,
                source_lang: t || y,
                target_lang: Ue.current,
                context_lines: h,
                llm: Oo()
              },
              (L = Oe.current) == null ? void 0 : L.signal
            );
            if (s != null && s.skipped_same_lang) {
              He(o);
              return;
            }
            const I = ((s == null ? void 0 : s.translation) || "").trim();
            if (!I || I === d) {
              He(o);
              return;
            }
            if (w.current && w.current.id === o) {
              const S = { ...w.current, translatedText: I };
              w.current = S, pe(S), m({ activeLine: S });
            } else
              Fe((S) => {
                const v = S.map((B) => B.id === o ? { ...B, translatedText: I } : B);
                return V.current = v, m({ lines: v }), v;
              });
          } catch {
          }
        }
      }
    },
    [y, Oo, He]
  ), co = R(
    async (o, c = !1) => {
      var L;
      const r = Ti(o.sourceText);
      if (r.length < 4) return;
      const t = r.toLowerCase().slice(0, 80);
      if (!c && wo.current.has(t)) return;
      c || wo.current.add(t);
      const d = (h, s, I = !1) => {
        Fe((S) => {
          const B = S.some((F) => F.id === o.id) ? S.map((F) => F.id === o.id ? { ...F, aiLoading: h, ...s } : F) : [...S, { ...o, aiLoading: h, ...s }];
          V.current = B;
          const W = B.find((F) => F.id === o.id) || null;
          return m({
            lines: B,
            activeAnswerLine: I ? null : W && (W.aiLoading || W.aiAnswer) ? W : void 0
          }), B;
        });
      };
      d(!0, { isQuestion: !0, aiAnswer: "", aiPoints: [], aiError: "" });
      try {
        const h = V.current.slice(-6).map((I) => {
          const S = No(I.speakerId, I.speakerLabel, ii.current);
          return S ? `${S}: ${I.sourceText}` : I.sourceText;
        }), s = await U.bystanderAssistStream(
          {
            text: r,
            target_lang: Ue.current,
            context_lines: h,
            reply_style: Xe,
            force: c,
            llm: Oo()
          },
          (I) => {
            d(!0, { isQuestion: !0, aiAnswer: I, aiError: "" });
          },
          (L = Oe.current) == null ? void 0 : L.signal
        );
        s != null && s.is_question && s.answer ? d(!1, {
          isQuestion: !0,
          aiAnswer: s.answer,
          aiPoints: []
        }) : d(!1, { isQuestion: !1, aiAnswer: "" }, !0);
      } catch (h) {
        Pi(h) || d(!1, { aiError: (h == null ? void 0 : h.message) || n("AI 回答失败", "AI answer failed") }, !0);
      }
    },
    [Xe, Oo, n]
  ), Ee = R(
    (o) => {
      Fe((c) => {
        const r = [...c.slice(-119), o];
        return V.current = r, m({ lines: r }), r;
      }), Qe.current && no(o.id, o.sourceText, !0, o.detectedLang), Wi.current && lr(o.sourceText) && co(o, !1);
    },
    [no, co]
  ), Ne = R(() => {
    const o = w.current;
    if (Se.current = [], ce.current = 0, qe.current = "", fe.current = "", _.current && (window.clearTimeout(_.current), _.current = null), !o || !o.sourceText.trim()) {
      w.current = null, pe(null), m({ activeLine: null, isSpeaking: !1 });
      return;
    }
    const c = { ...o, isFinal: !0 };
    w.current = null, pe(null), m({ activeLine: null, isSpeaking: !1 }), Ee(c);
  }, [Ee]), ro = R((o) => {
    const c = Se.current;
    let r = 0;
    for (const t of c) r += t.length;
    for (; r > o && c.length > 1; ) {
      const t = c.shift();
      t && (r -= t.length);
    }
  }, []), ln = R((o, c) => {
    const r = c.trim().slice(0, 24);
    Wo(""), Co(""), o && nc((t) => {
      const d = { ...t };
      return r ? d[o] = r : delete d[o], d;
    });
  }, []), _e = R(() => {
    var o, c, r, t, d;
    re.current = !1, ne.current = !1, fo.current && (window.clearInterval(fo.current), fo.current = null), _.current && (window.clearTimeout(_.current), _.current = null), Ne();
    try {
      (o = bo.current) == null || o.stop();
    } catch {
    }
    bo.current = null;
    try {
      (c = Oe.current) == null || c.abort();
    } catch {
    }
    Oe.current = null;
    try {
      Je.current && Je.current.state !== "inactive" && Je.current.stop();
    } catch {
    }
    Je.current = null;
    try {
      (r = jo.current) == null || r.disconnect();
    } catch {
    }
    jo.current = null;
    try {
      (t = Yo.current) == null || t.close();
    } catch {
    }
    Yo.current = null;
    try {
      (d = $e.current) == null || d.call($e);
    } catch {
    }
    $e.current = null, ho("idle"), Zo(!1), Gi(0), m({ status: "idle", isSpeaking: !1 });
  }, [Ne]), gi = R(() => {
    if (!re.current) return;
    const o = !ne.current;
    ne.current = o, o ? (Ne(), ho("paused"), Zo(!1), m({ status: "paused", isSpeaking: !1 })) : (ho("listening"), m({ status: "listening" }));
  }, [Ne]), Rc = R(async () => {
    if (!re.current) {
      Jo(""), Oe.current = new AbortController();
      try {
        const o = await cr(j);
        $e.current = o.cleanup, re.current = !0, ne.current = !1, mo.current = Date.now(), Se.current = [], ce.current = 0, ei.current = 0, oi.current = 0, w.current = null, qe.current = "", fe.current = "", ko.current = [], wo.current.clear();
        const c = "byst_" + Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
        if (Qo.current = c, U.recorderSpeakerReset(c), ge && typeof MediaRecorder < "u")
          try {
            const t = vn(), d = t ? new MediaRecorder(o.stream, { mimeType: t }) : new MediaRecorder(o.stream);
            Je.current = d, d.ondataavailable = (L) => {
              L.data && L.data.size > 0 && ko.current.push(L.data);
            }, d.onstop = () => {
              const L = Math.max(0.5, (Date.now() - mo.current) / 1e3), h = new Blob(ko.current, { type: d.mimeType || "audio/webm" });
              if (ko.current = [], h.size > 0) {
                const s = /* @__PURE__ */ new Date(), I = `${n("旁听存档", "Bystander")} ${s.getMonth() + 1}-${s.getDate()} ${String(s.getHours()).padStart(2, "0")}:${String(s.getMinutes()).padStart(2, "0")}`, S = V.current.map((v) => v.sourceText).join(`
`);
                Fo(h, I, L, S, []);
              }
            }, d.start(1e3);
          } catch {
          }
        if (j === "mic" && Mi()) {
          const t = Rn({
            lang: y,
            getElapsedSec: () => (Date.now() - mo.current) / 1e3,
            shouldRestart: () => re.current && !ne.current,
            onText: (d) => {
              var s;
              if (!re.current || ne.current) return;
              const L = ((s = d.split(`
`).pop()) == null ? void 0 : s.trim()) || "";
              if (!L || Ze.current) return;
              w.current ? w.current = { ...w.current, sourceText: L } : w.current = {
                id: `bl_${Date.now().toString(36)}`,
                sourceText: L,
                translatedText: "",
                isFinal: !1,
                timestamp: Date.now()
              };
              const h = w.current;
              pe(h), m({ activeLine: h, isSpeaking: !0 }), Qe.current && !yi(h.sourceText, Ue.current, y, y) && (_.current && window.clearTimeout(_.current), _.current = window.setTimeout(() => {
                no(h.id, h.sourceText, !1, y);
              }, 320));
            }
          });
          bo.current = t, t.start();
        }
        const r = window.AudioContext || window.webkitAudioContext;
        if (r) {
          const t = new r();
          Yo.current = t;
          const d = t.createMediaStreamSource(o.stream), L = t.createScriptProcessor(2048, 1, 1);
          jo.current = L;
          const h = t.createGain();
          h.gain.value = 0, d.connect(L), L.connect(h), h.connect(t.destination);
          const s = q, I = M || oe === "ai", v = (Ai.find((F) => F.value === Ce) || Ai[0]).modelSize, B = 16e3 * 6, W = I ? 1050 : Ce === "fast" ? 680 : Ce === "balanced" ? 880 : 1150;
          L.onaudioprocess = (F) => {
            var pn;
            if (!re.current || ne.current) return;
            const ue = F.inputBuffer.getChannelData(0), Uo = ar(ue);
            Gi(Math.min(1, Uo * 8));
            const de = Date.now();
            if (Uo >= 0.01 ? (ce.current === 0 && (ce.current = de), ei.current = de, Se.current.push(An(ue, t.sampleRate)), ro(B), Zo(!0), m({ isSpeaking: !0 })) : ce.current > 0 && (Se.current.push(An(ue, t.sampleRate)), ro(B)), ce.current === 0) return;
            const hn = de - ei.current, pi = de - ce.current;
            let Cn = 0;
            for (const Si of Se.current) Cn += Si.length;
            const qc = !Ze.current && de - oi.current >= W && Cn >= 4800, Oc = (((pn = w.current) == null ? void 0 : pn.sourceText) || "").trim(), gn = /[。！？.!?]$/.test(Oc), Uc = pi >= 7500 || gn && hn >= 380 && pi >= 600 || hn >= 550 && pi >= 700;
            if (qc) {
              oi.current = de, Ze.current = !0;
              const Si = tr(Se.current), xc = ur(Si, 16e3);
              (async () => {
                var Sn;
                try {
                  const ze = await Dn(xc), xo = V.current.slice(-6).filter((O) => O.speakerLabel && O.sourceText).map((O) => `${No(O.speakerId, O.speakerLabel, ii.current)}: ${O.sourceText.slice(0, 36)}`), Hc = Mn({
                    engine: I ? "ai" : "local",
                    language: y,
                    modelSize: v,
                    sessionId: Qo.current,
                    enableDiarization: me.current,
                    prevSpeakers: I && me.current ? xo : void 0,
                    modelOverride: I ? Re : void 0,
                    profile: I && s || null,
                    audioBase64: ze,
                    filename: "live_chunk.wav",
                    mimeType: "audio/wav"
                  }), J = await U.recorderLiveChunk(Hc, (Sn = Oe.current) == null ? void 0 : Sn.signal), ao = Ti((J == null ? void 0 : J.text) || "");
                  if (!ao || !re.current || ne.current) return;
                  J.diarization_engine && m({ diarizationEngine: J.diarization_engine });
                  const fn = rr(qe.current, ao);
                  qe.current = ao;
                  let X = ao.length >= fn.length ? ao : fn;
                  const Ae = me.current ? J.speaker_id || "spk_1" : void 0, to = me.current ? J.speaker_label || "角色 1" : void 0, lo = me.current ? J.speaker_color_idx ?? 0 : void 0, ye = (J.language || "").trim() || void 0, D = w.current, Ec = !!(me.current && D && D.sourceText.trim() && Ae && (J.speaker_changed || D.speakerId && D.speakerId !== Ae));
                  let se;
                  if (Ec && D) {
                    const O = Tn(X);
                    O ? (Ee({ ...D, sourceText: O.head, isFinal: !0 }), X = O.tail) : Ee({ ...D, isFinal: !0 }), ro(16e3 * 2), ce.current = Date.now(), qe.current = "", fe.current = "", se = {
                      id: `bl_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`,
                      sourceText: X,
                      translatedText: "",
                      isFinal: !1,
                      timestamp: Date.now(),
                      speakerId: Ae,
                      speakerLabel: to,
                      speakerColorIdx: lo,
                      detectedLang: ye
                    };
                  } else {
                    const O = Tn(X);
                    if (O && D && !gn) {
                      const Nc = {
                        ...D,
                        sourceText: O.head,
                        isFinal: !0,
                        speakerId: D.speakerId || Ae,
                        speakerLabel: D.speakerLabel || to,
                        speakerColorIdx: D.speakerColorIdx ?? lo,
                        detectedLang: ye || D.detectedLang
                      };
                      Ee(Nc), ro(16e3 * 2.2), ce.current = Date.now(), qe.current = O.tail, fe.current = "", X = O.tail, se = {
                        id: `bl_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`,
                        sourceText: X,
                        translatedText: "",
                        isFinal: !1,
                        timestamp: Date.now(),
                        speakerId: Ae,
                        speakerLabel: to,
                        speakerColorIdx: lo,
                        detectedLang: ye
                      };
                    } else
                      se = D ? {
                        ...D,
                        sourceText: X,
                        isFinal: !1,
                        speakerId: Ae || D.speakerId,
                        speakerLabel: to || D.speakerLabel,
                        speakerColorIdx: lo ?? D.speakerColorIdx,
                        detectedLang: ye || D.detectedLang
                      } : {
                        id: `bl_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`,
                        sourceText: X,
                        translatedText: "",
                        isFinal: !1,
                        timestamp: Date.now(),
                        speakerId: Ae,
                        speakerLabel: to,
                        speakerColorIdx: lo,
                        detectedLang: ye
                      };
                  }
                  w.current = se, pe(se), m({ activeLine: se, errorMsg: "" }), Qe.current && X !== fe.current && (yi(X, Ue.current, ye, y) ? He(se.id) : (_.current && window.clearTimeout(_.current), _.current = window.setTimeout(() => {
                    no(se.id, X, !1, ye);
                  }, 200)));
                } catch (ze) {
                  if (!Pi(ze) && !bo.current) {
                    const xo = (ze == null ? void 0 : ze.message) || "";
                    xo && Jo(xo);
                  }
                } finally {
                  Ze.current = !1;
                }
              })();
            }
            Uc && !Ze.current && Ne();
          };
        }
        ho("listening"), Ei(0), m({
          status: "listening",
          source: j,
          errorMsg: "",
          overlayVisible: !0,
          recordingSaved: ge,
          targetLang: ee,
          elapsedSec: 0
        }), fo.current = window.setInterval(() => {
          if (!ne.current) {
            const t = Math.max(0, (Date.now() - mo.current) / 1e3);
            Ei(t), m({ elapsedSec: t });
          }
        }, 500);
      } catch (o) {
        const c = (o == null ? void 0 : o.message) || n("启动旁听失败，请检查音频权限", "Failed to start Bystander");
        Jo(c), f.toast(c, "error"), _e(), m({ status: "error", errorMsg: c });
      }
    }
  }, [
    j,
    ge,
    ee,
    Ce,
    oe,
    q,
    Re,
    y,
    T,
    Fo,
    Ee,
    ro,
    He,
    no,
    Ne,
    _e,
    n,
    f
  ]);
  z(() => {
    nr({
      pauseOrResume: gi,
      stop: _e,
      askLine: (o) => void co(o, !0),
      clear: () => {
        Fe([]), V.current = [], m({ lines: [], activeLine: null, activeAnswerLine: null });
      }
    });
  }, [gi, _e, co]), z(() => () => {
    re.current && _e();
  }, []), z(() => {
    var o;
    (o = Vi.current) == null || o.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [ie.length, b == null ? void 0 : b.sourceText, b == null ? void 0 : b.translatedText]);
  const vc = async () => {
    const o = b ? [...ie, b] : ie;
    if (!o.length) {
      f.toast(n("暂无可导出的旁听字幕", "No captions to export"), "warn");
      return;
    }
    const c = yn(o, n("旁听者实时纪要", "Bystander Live Notes"), $);
    await so(new Blob([c], { type: "text/markdown;charset=utf-8" }), `旁听纪要_${Date.now()}.md`), f.toast(n("已导出 Markdown", "Exported Markdown"), "success");
  }, Fc = async () => {
    if (!te) return;
    const o = b ? [...ie, b] : ie;
    if (!o.length) {
      f.toast(n("暂无可保存的旁听字幕", "No captions to save"), "warn");
      return;
    }
    const c = yn(o, n("旁听者实时纪要", "Bystander Live Notes"), $);
    await te(`${n("旁听纪要", "Bystander")} ${_c()}`, c) !== !1 && f.toast(n("已存入知识库", "Saved to Knowledge Base"), "success");
  };
  return /* @__PURE__ */ a("div", { className: "byst-root", children: [
    /* @__PURE__ */ a("div", { className: "byst-mode-bar", children: [
      /* @__PURE__ */ a("div", { className: "byst-mode-tabs", children: [
        /* @__PURE__ */ a(
          "button",
          {
            type: "button",
            className: `byst-mode-tab ${We === "bystander" ? "is-active" : ""}`,
            onClick: () => qi("bystander"),
            children: [
              /* @__PURE__ */ i(Ho, { size: 14 }),
              /* @__PURE__ */ i("span", { children: n("旁听模式", "Live Bystander") }),
              H === "listening" && /* @__PURE__ */ i("span", { className: "byst-dot is-live" })
            ]
          }
        ),
        /* @__PURE__ */ a(
          "button",
          {
            type: "button",
            className: `byst-mode-tab ${We === "archive" ? "is-active" : ""}`,
            onClick: () => qi("archive"),
            children: [
              /* @__PURE__ */ i(Eo, { size: 14 }),
              /* @__PURE__ */ i("span", { children: n("录音存档", "Recordings") }),
              /* @__PURE__ */ i("span", { className: "badge mono", style: { fontSize: 10 }, children: De.length })
            ]
          }
        )
      ] }),
      /* @__PURE__ */ i("div", { style: { display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }, children: /* @__PURE__ */ a(
        "button",
        {
          type: "button",
          className: "btn btn-sm",
          onClick: () => {
            m({ overlayVisible: !0 }), window.dispatchEvent(new CustomEvent("logos-bystander-show-native"));
          },
          title: n("打开置顶可拖动悬浮字幕窗", "Show draggable subtitle overlay"),
          children: [
            /* @__PURE__ */ i(bn, { size: 13 }),
            " ",
            n("悬浮字幕", "Overlay")
          ]
        }
      ) })
    ] }),
    We === "bystander" ? /* @__PURE__ */ a("div", { className: "byst-studio", children: [
      /* @__PURE__ */ a("aside", { className: "byst-side", children: [
        /* @__PURE__ */ a("div", { className: "byst-card", children: [
          /* @__PURE__ */ a("div", { className: "byst-card-title", children: [
            /* @__PURE__ */ i("span", { children: n("音频输入源", "Audio Source") }),
            /* @__PURE__ */ i("span", { className: "mono", children: Ve(dc) })
          ] }),
          /* @__PURE__ */ a("div", { className: "byst-source-grid", children: [
            /* @__PURE__ */ a(
              "button",
              {
                type: "button",
                disabled: H !== "idle",
                className: `byst-source-btn ${j === "system" ? "is-active" : ""}`,
                onClick: () => Vo("system"),
                children: [
                  /* @__PURE__ */ i(Gc, { size: 15 }),
                  /* @__PURE__ */ i("span", { children: n("系统声音", "System") })
                ]
              }
            ),
            /* @__PURE__ */ a(
              "button",
              {
                type: "button",
                disabled: H !== "idle",
                className: `byst-source-btn ${j === "mic" ? "is-active" : ""}`,
                onClick: () => Vo("mic"),
                children: [
                  /* @__PURE__ */ i(Eo, { size: 15 }),
                  /* @__PURE__ */ i("span", { children: n("麦克风", "Mic") })
                ]
              }
            ),
            /* @__PURE__ */ a(
              "button",
              {
                type: "button",
                disabled: H !== "idle",
                className: `byst-source-btn ${j === "both" ? "is-active" : ""}`,
                onClick: () => Vo("both"),
                children: [
                  /* @__PURE__ */ i(Ho, { size: 15 }),
                  /* @__PURE__ */ i("span", { children: n("系统+麦", "Both") })
                ]
              }
            )
          ] }),
          /* @__PURE__ */ a("div", { className: "byst-wave-box", children: [
            /* @__PURE__ */ a("div", { style: { display: "flex", alignItems: "center", gap: 6, fontSize: 12, color: "var(--text-muted)" }, children: [
              /* @__PURE__ */ i("span", { className: `byst-dot ${H === "listening" ? Ni ? "is-speaking" : "is-live" : H === "paused" ? "is-paused" : ""}` }),
              /* @__PURE__ */ i("span", { children: H === "listening" ? Ni ? n("正在识别…", "Speaking…") : n("聆听中", "Listening") : H === "paused" ? n("已暂停", "Paused") : n("待机 · 不主动录音", "Idle · Opt-in") })
            ] }),
            /* @__PURE__ */ i("div", { style: { display: "flex", alignItems: "center", gap: 2, height: 22 }, children: Array.from({ length: 12 }).map((o, c) => {
              const r = H === "listening" && zi * 12 > c * 0.7;
              return /* @__PURE__ */ i(
                "span",
                {
                  style: {
                    width: 3,
                    height: r ? `${Math.min(20, 6 + Math.round(zi * 18))}px` : "4px",
                    borderRadius: 2,
                    background: r ? "var(--accent)" : "var(--border)",
                    transition: "height 80ms ease"
                  }
                },
                c
              );
            }) })
          ] }),
          /* @__PURE__ */ i("div", { style: { display: "flex", gap: 8 }, children: H === "idle" ? /* @__PURE__ */ a("button", { type: "button", className: "btn btn-primary", style: { flex: 1 }, onClick: () => void Rc(), children: [
            /* @__PURE__ */ i(Ho, { size: 15 }),
            " ",
            n("启动旁听", "Start Bystander")
          ] }) : /* @__PURE__ */ a(Te, { children: [
            /* @__PURE__ */ a("button", { type: "button", className: "btn", style: { flex: 1 }, onClick: gi, children: [
              H === "paused" ? /* @__PURE__ */ i(ki, { size: 14 }) : /* @__PURE__ */ i(wi, { size: 14 }),
              H === "paused" ? n("继续", "Resume") : n("暂停", "Pause")
            ] }),
            /* @__PURE__ */ a("button", { type: "button", className: "btn btn-danger", style: { flex: 1 }, onClick: _e, children: [
              /* @__PURE__ */ i(kn, { size: 13 }),
              " ",
              n("停止", "Stop")
            ] })
          ] }) }),
          _i && /* @__PURE__ */ i("div", { style: { fontSize: 12, color: "var(--danger)", lineHeight: 1.5 }, children: _i })
        ] }),
        /* @__PURE__ */ a("div", { className: "byst-card", children: [
          /* @__PURE__ */ i("div", { className: "byst-card-title", children: n("实时功能", "Live Features") }),
          /* @__PURE__ */ a("div", { className: "byst-toggle-row", children: [
            /* @__PURE__ */ i("span", { children: n("音色区分多角色", "Speaker Diarization") }),
            /* @__PURE__ */ i(
              "button",
              {
                type: "button",
                "aria-pressed": he,
                className: `byst-switch ${he ? "is-on" : ""}`,
                onClick: () => oc((o) => !o)
              }
            )
          ] }),
          /* @__PURE__ */ a("div", { className: "byst-toggle-row", children: [
            /* @__PURE__ */ i("span", { children: n("实时同传译文", "Mid-speech Translation") }),
            /* @__PURE__ */ i(
              "button",
              {
                type: "button",
                "aria-pressed": Le,
                className: `byst-switch ${Le ? "is-on" : ""}`,
                onClick: () => jn((o) => !o)
              }
            )
          ] }),
          /* @__PURE__ */ a("div", { className: "byst-toggle-row", children: [
            /* @__PURE__ */ i("span", { children: n("遇提问同步 AI 回答", "Streaming AI Answer") }),
            /* @__PURE__ */ i(
              "button",
              {
                type: "button",
                "aria-pressed": Ie,
                className: `byst-switch ${Ie ? "is-on" : ""}`,
                onClick: () => ec((o) => !o)
              }
            )
          ] }),
          /* @__PURE__ */ a("div", { className: "byst-toggle-row", children: [
            /* @__PURE__ */ i("span", { children: n("同时录音存档（默认关）", "Also Save Audio (off)") }),
            /* @__PURE__ */ i(
              "button",
              {
                type: "button",
                disabled: H !== "idle",
                "aria-pressed": ge,
                className: `byst-switch ${ge ? "is-on" : ""}`,
                onClick: () => ac((o) => !o)
              }
            )
          ] }),
          /* @__PURE__ */ a("label", { className: "byst-field", children: [
            /* @__PURE__ */ i("span", { children: n("译文 / 回答语言", "Target Language") }),
            /* @__PURE__ */ i(
              E,
              {
                value: ee,
                onValueChange: (o) => Yn(o),
                options: er.map((o) => ({ value: o.value, label: n(o.zh, o.en) }))
              }
            )
          ] }),
          /* @__PURE__ */ a("label", { className: "byst-field", children: [
            /* @__PURE__ */ i("span", { children: n("AI 回答风格", "Answer Style") }),
            /* @__PURE__ */ i(
              E,
              {
                value: Xe,
                onValueChange: (o) => rc(o),
                options: jc.map((o) => ({ value: o.value, label: n(o.zh, o.en) }))
              }
            )
          ] })
        ] }),
        /* @__PURE__ */ a("div", { className: "byst-card", children: [
          /* @__PURE__ */ i("div", { className: "byst-card-title", children: n("识别与双模型配置", "Dual-AI Engine & Models") }),
          /* @__PURE__ */ a("label", { className: "byst-field", children: [
            /* @__PURE__ */ i("span", { children: n("音频处理方式", "Audio Processing") }),
            /* @__PURE__ */ i(
              E,
              {
                value: M ? "ai" : oe,
                onValueChange: (o) => tc(o === "local" ? "local" : "ai"),
                options: M ? [{ value: "ai", label: n("AI 音频处理（转写 + 音色区分）", "AI Audio (STT + Diarization)") }] : [
                  { value: "ai", label: n("AI 音频处理（推荐 · 转写 + 音色区分）", "AI Audio (STT + Diarization)") },
                  {
                    value: "local",
                    label: k != null && k.local_available ? n(`本地引擎 (${k.local_engine} + 声纹)`, `Local (${k.local_engine})`) : n("本地引擎（未安装）", "Local (missing)")
                  }
                ]
              }
            )
          ] }),
          M || oe === "ai" ? /* @__PURE__ */ a(Te, { children: [
            /* @__PURE__ */ a("label", { className: "byst-field", children: [
              /* @__PURE__ */ i("span", { children: n("音频处理 AI（转写 / 音色区分）", "Audio AI (STT & Speakers)") }),
              T.length > 0 ? /* @__PURE__ */ i(
                E,
                {
                  value: Ke || ((un = T[0]) == null ? void 0 : un.id) || "",
                  onValueChange: (o) => lc(o),
                  options: T.map((o) => ({ value: o.id, label: o.name || o.model || o.id }))
                }
              ) : /* @__PURE__ */ i("div", { className: "byst-engine-pill", children: n("请先在「设置 → 模型库」添加音频模型接口", "Add an audio AI profile in Settings → Models") })
            ] }),
            /* @__PURE__ */ a("label", { className: "byst-field", children: [
              /* @__PURE__ */ a("span", { style: { display: "flex", alignItems: "center", justifyContent: "space-between", gap: 6 }, children: [
                /* @__PURE__ */ i("span", { children: n("音频模型（从接口获取）", "Audio Model (from API)") }),
                q && /* @__PURE__ */ a(
                  "button",
                  {
                    type: "button",
                    className: "btn btn-sm",
                    style: { padding: "1px 6px", fontSize: 10.5, height: 20 },
                    disabled: So,
                    onClick: () => void Ci(q, !1),
                    title: n("从所选接口刷新可用模型列表", "Refresh models from API"),
                    children: [
                      /* @__PURE__ */ i(Wc, { size: 10, className: So ? "spin" : "" }),
                      So ? n("获取中", "Loading") : n("刷新", "Refresh")
                    ]
                  }
                )
              ] }),
              go.length > 0 ? /* @__PURE__ */ i(
                E,
                {
                  value: Re || (go.some((o) => o.id === (q == null ? void 0 : q.model)) ? q.model : go[0].id),
                  onValueChange: (o) => Ko(o),
                  options: go.map((o) => {
                    const c = (o.capabilities || []).includes("音频") || /omni|audio|asr|whisper|paraformer|sensevoice|speech|transcrib|tts/i.test(o.id);
                    return {
                      value: o.id,
                      label: c ? `${o.id}（音频）` : o.id
                    };
                  })
                }
              ) : /* @__PURE__ */ i(
                "input",
                {
                  className: "input mono",
                  style: { fontSize: 12 },
                  value: Re,
                  onChange: (o) => Ko(o.target.value),
                  placeholder: So ? n("正在从接口读取模型列表…", "Fetching models…") : n("手动输入模型名，或点击「刷新」获取", "Enter model ID or click Refresh")
                }
              ),
              Hi && /* @__PURE__ */ i("span", { style: { fontSize: 11, color: "var(--danger)", lineHeight: 1.4 }, children: Hi })
            ] })
          ] }) : /* @__PURE__ */ a("label", { className: "byst-field", children: [
            /* @__PURE__ */ i("span", { children: n("本地识别档位", "Local Latency / Model") }),
            /* @__PURE__ */ i(
              E,
              {
                value: Ce,
                onValueChange: (o) => ic(o),
                options: Ai.map((o) => ({ value: o.value, label: n(o.zh, o.en) }))
              }
            )
          ] }),
          /* @__PURE__ */ a("label", { className: "byst-field", children: [
            /* @__PURE__ */ i("span", { children: n("源语言", "Source Language") }),
            /* @__PURE__ */ i(
              E,
              {
                value: y,
                onValueChange: (o) => ji(o),
                options: Bn.map((o) => ({ value: o.value, label: n(o.zh, o.en) }))
              }
            )
          ] }),
          /* @__PURE__ */ a("label", { className: "byst-field", children: [
            /* @__PURE__ */ i("span", { children: n("翻译 / 回答 AI（语言模型）", "Translation & QA AI (LLM)") }),
            T.length > 0 ? /* @__PURE__ */ i(
              E,
              {
                value: ve || ((dn = T[0]) == null ? void 0 : dn.id) || "",
                onValueChange: (o) => uc(o),
                options: T.map((o) => ({ value: o.id, label: o.name || o.model || o.id }))
              }
            ) : /* @__PURE__ */ i("div", { className: "byst-engine-pill", children: n("请先在「设置 → 模型库」添加语言模型", "Add an LLM profile in Settings → Models") })
          ] }),
          /* @__PURE__ */ i("div", { className: "byst-engine-pill", children: M || oe === "ai" ? n("当前：音频 AI 与翻译/回答 AI 独立调用（Omni 多模态支持直接区分音色）", "Dual-AI: Audio AI & LLM run independently") : !M && ((sn = k == null ? void 0 : k.diarization) != null && sn.available) ? n(`本地声纹：${k.diarization.engine}`, `Local Voiceprint: ${k.diarization.engine}`) : n("本地声纹：轻量化声学回退", "Local Voiceprint: acoustic fallback") })
        ] }),
        /* @__PURE__ */ a("div", { style: { display: "flex", gap: 6, flexWrap: "wrap" }, children: [
          te && /* @__PURE__ */ a("button", { type: "button", className: "btn btn-sm", style: { flex: 1 }, onClick: () => void Fc(), children: [
            /* @__PURE__ */ i(fi, { size: 13 }),
            " ",
            n("存入知识库", "Save to KB")
          ] }),
          /* @__PURE__ */ a("button", { type: "button", className: "btn btn-sm", style: { flex: 1 }, onClick: () => void vc(), children: [
            /* @__PURE__ */ i(uo, { size: 13 }),
            " ",
            n("导出 MD", "Export MD")
          ] }),
          /* @__PURE__ */ i(
            "button",
            {
              type: "button",
              className: "btn btn-sm",
              onClick: () => {
                Fe([]), V.current = [], pe(null), wo.current.clear(), U.recorderSpeakerReset(Qo.current), m({ lines: [], activeLine: null, activeAnswerLine: null });
              },
              children: n("清空", "Clear")
            }
          )
        ] })
      ] }),
      /* @__PURE__ */ i("section", { className: "byst-main", children: /* @__PURE__ */ i("div", { className: "byst-feed", children: ie.length === 0 && !b ? /* @__PURE__ */ a("div", { className: "byst-empty", children: [
        /* @__PURE__ */ i(Ho, { size: 38, strokeWidth: 1.5, style: { color: "var(--accent)" } }),
        /* @__PURE__ */ i("h3", { children: n("旁听者已就绪", "Bystander Ready") }),
        /* @__PURE__ */ i("p", { children: n(
          "不会自动开启麦克风或录音。点击左侧「启动旁听」并选择系统声音（会议/课程/视频），即可在悬浮字幕中实时显示转写、说话中途即出同传译文，并在遇到提问时自动生成 AI 回答。",
          'Never records automatically. Click "Start Bystander" and select System Audio or Mic to stream live floating captions, mid-speech simultaneous translation, and automatic AI Q&A answers.'
        ) })
      ] }) : /* @__PURE__ */ a(Te, { children: [
        ie.map((o) => {
          const c = No(o.speakerId, o.speakerLabel, $), r = Pn(o.speakerColorIdx);
          return /* @__PURE__ */ a("article", { className: "byst-line-card", children: [
            /* @__PURE__ */ a("div", { className: "byst-line-top", children: [
              /* @__PURE__ */ a("div", { style: { display: "flex", gap: 7, alignItems: "center", minWidth: 0 }, children: [
                c && o.speakerId && (cc === o.speakerId ? /* @__PURE__ */ i(
                  "input",
                  {
                    autoFocus: !0,
                    className: "byst-spk-input",
                    value: Xo,
                    maxLength: 24,
                    onChange: (t) => Co(t.target.value),
                    onBlur: () => ln(o.speakerId, Xo),
                    onKeyDown: (t) => {
                      t.key === "Enter" ? ln(o.speakerId, Xo) : t.key === "Escape" && (Wo(""), Co(""));
                    }
                  }
                ) : /* @__PURE__ */ a(
                  "button",
                  {
                    type: "button",
                    className: "byst-spk-badge",
                    title: n("点击重命名角色", "Click to rename speaker"),
                    style: {
                      backgroundColor: r.bg,
                      borderColor: r.border,
                      color: r.text
                    },
                    onClick: () => {
                      Wo(o.speakerId), Co(c);
                    },
                    children: [
                      /* @__PURE__ */ i("span", { className: "byst-spk-dot", style: { backgroundColor: r.hex } }),
                      c
                    ]
                  }
                )),
                /* @__PURE__ */ i("span", { className: "mono", children: zc(o.timestamp, { hour12: !1 }) })
              ] }),
              /* @__PURE__ */ a("div", { style: { display: "flex", gap: 6, alignItems: "center" }, children: [
                o.isQuestion && /* @__PURE__ */ i("span", { className: "badge badge-ok", children: n("提问", "Question") }),
                /* @__PURE__ */ a(
                  "button",
                  {
                    type: "button",
                    className: "btn btn-sm",
                    style: { padding: "2px 7px", fontSize: 11 },
                    onClick: () => void co(o, !0),
                    children: [
                      /* @__PURE__ */ i(bi, { size: 11 }),
                      " ",
                      n("问 AI", "Ask AI")
                    ]
                  }
                )
              ] })
            ] }),
            /* @__PURE__ */ i("div", { className: "byst-line-src", children: o.sourceText }),
            o.translatedText && o.translatedText !== o.sourceText && /* @__PURE__ */ a("div", { className: "byst-line-tr", children: [
              /* @__PURE__ */ i(wn, { size: 12, style: { verticalAlign: "-2px", marginRight: 5 } }),
              o.translatedText
            ] }),
            (o.aiLoading || o.aiAnswer || o.aiError) && /* @__PURE__ */ a("div", { className: "byst-line-ans", children: [
              /* @__PURE__ */ i("div", { className: "byst-line-ans-head", children: /* @__PURE__ */ a("span", { style: { display: "inline-flex", alignItems: "center", gap: 5 }, children: [
                o.aiLoading ? /* @__PURE__ */ i(mi, { size: 12, className: "spin" }) : /* @__PURE__ */ i(bi, { size: 12 }),
                o.aiLoading ? n("AI 同步回答中", "AI Streaming") : n("AI 回答", "AI Answer")
              ] }) }),
              o.aiError ? /* @__PURE__ */ i("span", { style: { color: "var(--danger)" }, children: o.aiError }) : o.aiAnswer ? /* @__PURE__ */ a(Te, { children: [
                /* @__PURE__ */ a("div", { className: "byst-line-ans-stream", children: [
                  o.aiAnswer,
                  o.aiLoading && /* @__PURE__ */ i("span", { className: "byst-cursor" })
                ] }),
                !o.aiLoading && o.aiPoints && o.aiPoints.length > 0 && /* @__PURE__ */ i("ul", { children: o.aiPoints.map((t, d) => /* @__PURE__ */ i("li", { children: t }, d)) })
              ] }) : /* @__PURE__ */ i("span", { style: { color: "var(--text-muted)" }, children: n("正在生成回答…", "Generating answer...") })
            ] })
          ] }, o.id);
        }),
        b && (() => {
          const o = No(b.speakerId, b.speakerLabel, $), c = Pn(b.speakerColorIdx);
          return /* @__PURE__ */ a("article", { className: "byst-line-card is-partial", children: [
            /* @__PURE__ */ i("div", { className: "byst-line-top", children: /* @__PURE__ */ a("div", { style: { display: "flex", gap: 7, alignItems: "center" }, children: [
              o && /* @__PURE__ */ a(
                "span",
                {
                  className: "byst-spk-badge",
                  style: {
                    backgroundColor: c.bg,
                    borderColor: c.border,
                    color: c.text
                  },
                  children: [
                    /* @__PURE__ */ i("span", { className: "byst-spk-dot", style: { backgroundColor: c.hex } }),
                    o
                  ]
                }
              ),
              /* @__PURE__ */ i("span", { style: { color: "var(--accent)", fontWeight: 600 }, children: n("正在说…", "Speaking…") })
            ] }) }),
            /* @__PURE__ */ a("div", { className: "byst-line-src", children: [
              b.sourceText,
              /* @__PURE__ */ i("span", { className: "byst-cursor" })
            ] }),
            b.translatedText && b.translatedText !== b.sourceText && /* @__PURE__ */ a("div", { className: "byst-line-tr", children: [
              /* @__PURE__ */ i(wn, { size: 12, style: { verticalAlign: "-2px", marginRight: 5 } }),
              b.translatedText
            ] })
          ] });
        })(),
        /* @__PURE__ */ i("div", { ref: Vi })
      ] }) }) })
    ] }) : /* @__PURE__ */ a("div", { className: "rec-root", children: [
      /* @__PURE__ */ a("aside", { className: "rec-sidebar", children: [
        /* @__PURE__ */ a("div", { className: "rec-capture-card", children: [
          /* @__PURE__ */ a("div", { className: "rec-capture-head", children: [
            /* @__PURE__ */ i("span", { className: `rec-status-dot${Z === "recording" ? " is-live" : Z === "paused" ? " is-paused" : ""}` }),
            /* @__PURE__ */ i("span", { className: "rec-timer", children: Ve(Ic) }),
            fc && /* @__PURE__ */ a(
              "button",
              {
                type: "button",
                className: `rec-chip-btn${$i ? " is-on" : ""}`,
                onClick: () => hc((o) => !o),
                disabled: Z !== "idle",
                title: n("录音时使用浏览器实时字幕识别", "Use live SpeechRecognition captions while recording"),
                children: [
                  /* @__PURE__ */ i(bn, { size: 13 }),
                  /* @__PURE__ */ i("span", { children: n("实时字幕", "Live") })
                ]
              }
            )
          ] }),
          /* @__PURE__ */ i("canvas", { ref: Qi, className: "rec-wave-canvas", width: 260, height: 46 }),
          Z !== "idle" && Zi && /* @__PURE__ */ i("div", { className: "rec-live-preview", children: Zi.slice(-180) }),
          /* @__PURE__ */ i("div", { className: "rec-capture-actions", children: Z === "idle" ? /* @__PURE__ */ a(Te, { children: [
            /* @__PURE__ */ a("button", { type: "button", className: "btn-primary rec-btn-record", onClick: () => void wc(), children: [
              /* @__PURE__ */ i(Eo, { size: 15 }),
              /* @__PURE__ */ i("span", { children: n("开始录音", "Record") })
            ] }),
            /* @__PURE__ */ a(
              "button",
              {
                type: "button",
                className: "btn-ghost rec-btn-import",
                onClick: () => {
                  var o;
                  return (o = Yi.current) == null ? void 0 : o.click();
                },
                title: n("导入本地音频文件", "Import audio file"),
                children: [
                  /* @__PURE__ */ i($c, { size: 14 }),
                  /* @__PURE__ */ i("span", { children: n("导入", "Import") })
                ]
              }
            )
          ] }) : /* @__PURE__ */ a(Te, { children: [
            /* @__PURE__ */ a("button", { type: "button", className: "btn-ghost rec-btn-half", onClick: kc, children: [
              Z === "paused" ? /* @__PURE__ */ i(ki, { size: 14 }) : /* @__PURE__ */ i(wi, { size: 14 }),
              /* @__PURE__ */ i("span", { children: Z === "paused" ? n("继续", "Resume") : n("暂停", "Pause") })
            ] }),
            /* @__PURE__ */ a("button", { type: "button", className: "btn-primary rec-btn-stop", onClick: bc, children: [
              /* @__PURE__ */ i(kn, { size: 13 }),
              /* @__PURE__ */ i("span", { children: n("停止并保存", "Stop & Save") })
            ] })
          ] }) }),
          /* @__PURE__ */ i(
            "input",
            {
              ref: Yi,
              type: "file",
              accept: "audio/*,.mp3,.wav,.m4a,.webm,.ogg,.flac,.aac",
              style: { display: "none" },
              onChange: (o) => void Pc(o)
            }
          )
        ] }),
        /* @__PURE__ */ a("div", { className: "rec-search-box", children: [
          /* @__PURE__ */ i(Xc, { size: 13 }),
          /* @__PURE__ */ i(
            "input",
            {
              value: _o,
              onChange: (o) => Jn(o.target.value),
              placeholder: n("搜索录音标题或转写内容", "Search recordings...")
            }
          )
        ] }),
        /* @__PURE__ */ i("div", { className: "rec-list", children: Zn ? /* @__PURE__ */ a("div", { className: "rec-empty-sm", children: [
          /* @__PURE__ */ i(mi, { size: 16, className: "spin" }),
          " ",
          n("加载中...", "Loading...")
        ] }) : cn.length === 0 ? /* @__PURE__ */ i("div", { className: "rec-empty-sm", children: n("暂无录音记录", "No recordings yet") }) : cn.map((o) => /* @__PURE__ */ a(
          "button",
          {
            type: "button",
            className: `rec-item-card${o.id === Io ? " is-active" : ""}`,
            onClick: () => Me(o.id),
            children: [
              /* @__PURE__ */ i("div", { className: "rec-item-title", children: o.title }),
              /* @__PURE__ */ a("div", { className: "rec-item-meta", children: [
                /* @__PURE__ */ i("span", { children: Ve(o.duration_sec) }),
                /* @__PURE__ */ i("span", { children: dr(o.size_bytes) }),
                o.transcript.trim() && /* @__PURE__ */ i("span", { className: "rec-badge-text", children: n("已转写", "Text") })
              ] })
            ]
          },
          o.id
        )) })
      ] }),
      /* @__PURE__ */ i("section", { className: "rec-main", children: u ? /* @__PURE__ */ a(Te, { children: [
        /* @__PURE__ */ a("header", { className: "rec-detail-header", children: [
          /* @__PURE__ */ i(
            "input",
            {
              className: "rec-title-input",
              value: u.title,
              onChange: (o) => io({ title: o.target.value }),
              placeholder: n("录音标题", "Recording title")
            }
          ),
          /* @__PURE__ */ a("div", { className: "rec-header-actions", children: [
            Qn && /* @__PURE__ */ i("span", { className: "rec-saving-pill", children: n("保存中…", "Saving…") }),
            /* @__PURE__ */ i(
              "button",
              {
                type: "button",
                className: "btn-ghost rec-icon-btn is-danger",
                onClick: () => void Ac(u),
                title: n("删除记录", "Delete"),
                children: /* @__PURE__ */ i(Kc, { size: 14 })
              }
            )
          ] })
        ] }),
        /* @__PURE__ */ a("div", { className: "rec-tags-row", children: [
          u.tags.map((o) => /* @__PURE__ */ a("span", { className: "rec-tag-pill", children: [
            "#",
            o,
            /* @__PURE__ */ i(
              "button",
              {
                type: "button",
                onClick: () => io({ tags: u.tags.filter((c) => c !== o) }, !0),
                children: /* @__PURE__ */ i(Jc, { size: 11 })
              }
            )
          ] }, o)),
          /* @__PURE__ */ a("div", { className: "rec-tag-add", children: [
            /* @__PURE__ */ i(
              "input",
              {
                value: Ii,
                onChange: (o) => on(o.target.value),
                onKeyDown: (o) => {
                  o.key === "Enter" && (o.preventDefault(), tn());
                },
                placeholder: n("+ 标签", "+ Tag")
              }
            ),
            Ii.trim() && /* @__PURE__ */ i("button", { type: "button", onClick: tn, children: /* @__PURE__ */ i(Vc, { size: 12 }) })
          ] })
        ] }),
        u.has_audio && /* @__PURE__ */ a("div", { className: "rec-player-bar", children: [
          /* @__PURE__ */ i("button", { type: "button", className: "rec-play-btn", onClick: Bc, disabled: !ni, children: sc ? /* @__PURE__ */ i(wi, { size: 15 }) : /* @__PURE__ */ i(ki, { size: 15 }) }),
          /* @__PURE__ */ a("div", { className: "rec-player-track", children: [
            /* @__PURE__ */ i(
              "input",
              {
                type: "range",
                min: 0,
                max: Math.max(ai, u.duration_sec, 1),
                step: 0.1,
                value: Math.min(Xi, Math.max(ai, u.duration_sec, 1)),
                onChange: (o) => {
                  const c = Number(o.target.value);
                  ri(c), we.current && (we.current.currentTime = c);
                }
              }
            ),
            /* @__PURE__ */ a("div", { className: "rec-player-times", children: [
              /* @__PURE__ */ i("span", { children: Ve(Xi) }),
              /* @__PURE__ */ i("span", { children: Ve(ai || u.duration_sec) })
            ] })
          ] }),
          /* @__PURE__ */ i("div", { className: "rec-speed-wrap", children: /* @__PURE__ */ i(
            E,
            {
              value: String(ti),
              onValueChange: (o) => Lc(Number(o) || 1),
              options: Sr.map((o) => ({ value: String(o), label: `${o}×` }))
            }
          ) }),
          /* @__PURE__ */ i(
            "audio",
            {
              ref: we,
              src: ni || void 0,
              preload: "metadata",
              onPlay: () => Po(!0),
              onPause: () => Po(!1),
              onEnded: () => Po(!1),
              onTimeUpdate: (o) => ri(o.currentTarget.currentTime),
              onLoadedMetadata: (o) => {
                const c = o.currentTarget.duration;
                Number.isFinite(c) && c > 0 && Ki(c);
              },
              style: { display: "none" }
            }
          )
        ] }),
        /* @__PURE__ */ a("div", { className: "rec-stt-bar", children: [
          /* @__PURE__ */ a("div", { className: "rec-stt-selects", children: [
            /* @__PURE__ */ i(
              E,
              {
                value: Pe,
                onValueChange: (o) => gc(o),
                options: M ? [{ value: "cloud", label: n("云端 Whisper API", "Cloud Whisper API") }] : [
                  { value: "auto", label: n("自动引擎", "Auto Engine") },
                  {
                    value: "local",
                    label: k != null && k.local_available ? n(`本地 ${k.local_engine}`, `Local ${k.local_engine}`) : n("本地引擎 (未安装)", "Local (Not Installed)")
                  },
                  { value: "cloud", label: n("云端 Whisper", "Cloud Whisper") }
                ]
              }
            ),
            /* @__PURE__ */ i(
              E,
              {
                value: y,
                onValueChange: (o) => ji(o),
                options: Bn.map((o) => ({ value: o.value, label: n(o.zh, o.en) }))
              }
            ),
            Pe === "local" && ((Ln = k == null ? void 0 : k.models) != null && Ln.length) ? /* @__PURE__ */ i(
              E,
              {
                value: Mo,
                onValueChange: (o) => pc(o),
                options: k.models.map((o) => ({ value: o, label: o }))
              }
            ) : null,
            (Pe === "cloud" || Pe === "auto") && T.length > 0 && /* @__PURE__ */ i(
              E,
              {
                value: eo || ((In = T[0]) == null ? void 0 : In.id) || "",
                onValueChange: (o) => Sc(o),
                options: T.map((o) => ({ value: o.id, label: o.name || o.model || o.id }))
              }
            )
          ] }),
          /* @__PURE__ */ a(
            "button",
            {
              type: "button",
              className: "btn-primary rec-btn-transcribe",
              disabled: Ro || !u.has_audio,
              onClick: () => void yc(),
              children: [
                Ro ? /* @__PURE__ */ i(mi, { size: 14, className: "spin" }) : /* @__PURE__ */ i(Zc, { size: 14 }),
                /* @__PURE__ */ i("span", { children: Ro ? n("转写中...", "Transcribing...") : n("语音转文字", "Transcribe") })
              ]
            }
          )
        ] }),
        !M && k && !k.local_available && /* @__PURE__ */ i("div", { className: "rec-hint-line", children: n(
          "本地引擎（faster-whisper / FunASR）暂未部署；可使用「云端 Whisper」或在录音时开启「实时字幕」",
          "Local engine (faster-whisper / FunASR) not installed; use Cloud Whisper or Live Captions."
        ) }),
        /* @__PURE__ */ a("div", { className: "rec-tabs-row", children: [
          /* @__PURE__ */ a(
            "button",
            {
              type: "button",
              className: `rec-tab-btn${zo === "transcript" ? " is-active" : ""}`,
              onClick: () => Go("transcript"),
              children: [
                /* @__PURE__ */ i(mn, { size: 13 }),
                /* @__PURE__ */ i("span", { children: n("转写文本", "Transcript") })
              ]
            }
          ),
          /* @__PURE__ */ a(
            "button",
            {
              type: "button",
              className: `rec-tab-btn${zo === "notes" ? " is-active" : ""}`,
              onClick: () => Go("notes"),
              children: [
                /* @__PURE__ */ i(fi, { size: 13 }),
                /* @__PURE__ */ i("span", { children: n("会议笔记", "Notes") })
              ]
            }
          ),
          u.stt_engine && /* @__PURE__ */ i("span", { className: "rec-engine-tag", children: u.stt_engine })
        ] }),
        /* @__PURE__ */ i("div", { className: "rec-editor-body", children: zo === "transcript" ? /* @__PURE__ */ a("div", { className: "rec-transcript-split", children: [
          u.segments.length > 0 && /* @__PURE__ */ i("div", { className: "rec-segments-list", children: u.segments.map((o, c) => /* @__PURE__ */ a(
            "button",
            {
              type: "button",
              className: "rec-seg-row",
              onClick: () => Tc(o.start),
              children: [
                /* @__PURE__ */ i("span", { className: "rec-seg-time", children: Ve(o.start) }),
                /* @__PURE__ */ i("span", { className: "rec-seg-text", children: o.text })
              ]
            },
            c
          )) }),
          /* @__PURE__ */ i(
            "textarea",
            {
              className: "rec-textarea",
              value: u.transcript,
              onChange: (o) => io({ transcript: o.target.value }),
              placeholder: n("点击上方「语音转文字」自动生成，或在此手动编辑内容…", "Click Transcribe above or type transcript here...")
            }
          )
        ] }) : /* @__PURE__ */ i(
          "textarea",
          {
            className: "rec-textarea",
            value: u.notes,
            onChange: (o) => io({ notes: o.target.value }),
            placeholder: n("记录会议要点、决议与待办事项…", "Write meeting notes, key decisions & action items...")
          }
        ) }),
        /* @__PURE__ */ a("footer", { className: "rec-footer", children: [
          /* @__PURE__ */ a("div", { className: "rec-footer-group", children: [
            te && /* @__PURE__ */ a("button", { type: "button", className: "btn-ghost", onClick: () => void Dc(), children: [
              /* @__PURE__ */ i(fi, { size: 13 }),
              /* @__PURE__ */ i("span", { children: n("存入知识库", "Save to KB") })
            ] }),
            Q && /* @__PURE__ */ a(
              "button",
              {
                type: "button",
                className: "btn-ghost",
                onClick: () => {
                  Q(`

` + Di(u)), f.toast(n("已插入当前文档", "Inserted into document"), "success");
                },
                children: [
                  /* @__PURE__ */ i(mn, { size: 13 }),
                  /* @__PURE__ */ i("span", { children: n("插入文档", "Insert") })
                ]
              }
            ),
            Y && /* @__PURE__ */ a("button", { type: "button", className: "btn-ghost", onClick: Mc, children: [
              /* @__PURE__ */ i(bi, { size: 13 }),
              /* @__PURE__ */ i("span", { children: n("AI 纪要", "AI Summary") })
            ] })
          ] }),
          /* @__PURE__ */ a("div", { className: "rec-footer-group", children: [
            /* @__PURE__ */ a("button", { type: "button", className: "btn-ghost", onClick: () => void qo("md"), children: [
              /* @__PURE__ */ i(uo, { size: 13 }),
              /* @__PURE__ */ i("span", { children: "MD" })
            ] }),
            /* @__PURE__ */ a("button", { type: "button", className: "btn-ghost", onClick: () => void qo("srt"), children: [
              /* @__PURE__ */ i(uo, { size: 13 }),
              /* @__PURE__ */ i("span", { children: "SRT" })
            ] }),
            /* @__PURE__ */ a("button", { type: "button", className: "btn-ghost", onClick: () => void qo("txt"), children: [
              /* @__PURE__ */ i(uo, { size: 13 }),
              /* @__PURE__ */ i("span", { children: "TXT" })
            ] }),
            u.has_audio && /* @__PURE__ */ a("button", { type: "button", className: "btn-ghost", onClick: () => void qo("audio"), children: [
              /* @__PURE__ */ i(uo, { size: 13 }),
              /* @__PURE__ */ i("span", { children: n("音频", "Audio") })
            ] })
          ] })
        ] })
      ] }) : /* @__PURE__ */ a("div", { className: "rec-placeholder", children: [
        /* @__PURE__ */ i(Eo, { size: 36, strokeWidth: 1.4 }),
        /* @__PURE__ */ i("div", { children: n("开始录制或导入音频，即可保存回放并转为文字纪要", "Record or import audio to store, replay, and transcribe") })
      ] }) })
    ] })
  ] });
};
export {
  wr as default
};
