/** 月份規則只有一份，在 LINE 那邊的純模組；網頁時間軸從這裡轉出 */
export {
  guideMonthForOccasion,
  guideMonthSections,
  monthRange,
  seasonOfMonth,
} from '../../../supabase/functions/line-webhook/month-rules';
export type {
  GuideMonthSection,
  MonthGuide,
  MonthOccasion,
  MonthRange,
  SectionKind,
} from '../../../supabase/functions/line-webhook/month-rules';
