declare module 'lunar-javascript' {
  export interface HolidayInstance {
    getName(): string;
    isWork(): boolean;
    getTarget(): string;
    getDay(): string;
  }

  export interface LunarInstance {
    getYearInGanZhi(): string;
    getMonthInGanZhi(): string;
    getDayInGanZhi(): string;
    getYearShengXiao(): string;
    getMonthInChinese(): string;
    getDayInChinese(): string;
    getJieQi(): string;
    getFestivals(): string[];
    getOtherFestivals(): string[];
    getDayYi(): string[];
    getDayJi(): string[];
  }

  export interface SolarInstance {
    getWeek(): number;
    getXingZuo(): string;
    getFestivals(): string[];
    getOtherFestivals(): string[];
    getLunar(): LunarInstance;
  }

  export const Solar: {
    fromYmd(year: number, month: number, day: number): SolarInstance;
    fromDate(date: Date): SolarInstance;
  };

  export const Lunar: {
    fromDate(date: Date): LunarInstance;
    fromYmd(year: number, month: number, day: number): LunarInstance;
  };

  export const HolidayUtil: {
    getHoliday(year: number, month: number, day: number): HolidayInstance | null;
  };
}
