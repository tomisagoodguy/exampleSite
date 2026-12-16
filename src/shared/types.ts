export interface Visit {
  date: string;
  note: string;
}

export type PlaceStatus = 'idea' | 'proposed' | 'confirmed' | 'done';

/** 願望清單歇業／展期標記：closed 可能已歇業 / paused 暫停營業 / ended 展期已結束 */
export type StaleReason = 'closed' | 'paused' | 'ended';

/** 破關地圖地區：north 北北基 / tzm 桃竹苗 / taichung 台中 / central_south 中南部 / east 宜花東 / islands 離島 */
export type Region = 'north' | 'tzm' | 'taichung' | 'central_south' | 'east' | 'islands';

export interface PlaceEntry {
  id: number;
  name: string;
  category: string;
  lat: number | null;
  lng: number | null;
  description?: string;
  address?: string;
  trivia?: string;
  why?: string;
  best_time?: string;
  status: PlaceStatus;
  proposed_by?: string;
  note?: string;
  mrt_station?: string;
  visit_date?: string;
  sort_order?: number;
  liked_by?: string[];
  /** 表情投票 {人: 'fire' | 'pricey' | 'nope'}（🔥 超想去、💸 太貴、👎 不要）；👎 的地點推薦都不推 */
  reactions?: Record<string, string> | null;
  added?: string;
  created_at?: string;
  /** 資料列最後更新時間；沒填去過日期時，季節路線隔年回訪拿它當去過的時間 */
  updated_at?: string;
  rating?: number;
  seasons?: string[];
  region?: Region | null;
  /** 縣市＋鄉鎮區，例如「新北市瑞芳區」；願望清單依此分組 */
  area?: string | null;
  is_indoor?: boolean | null;
  stale_reason?: StaleReason | null;
  stale_checked_at?: string | null;
  visits?: Visit[];
  photos?: string[];
  done_note?: string; // Legacy support
  done_date?: string; // Legacy support
}

export type PersonalSpendCard = 'cathay' | 'fubon';
export type PersonalSpendCategory = 'food' | 'transport' | 'daily' | 'clothes' | 'sport' | 'bills' | 'subscription' | 'other';

/** 阿康個人信用卡（國泰、富邦）的一筆消費；只由每月雲端排程寫入，網頁唯讀 */
export interface PersonalSpend {
  id: number;
  spent_on: string;
  /** 授權時間 HH:MM */
  auth_time: string;
  card: PersonalSpendCard;
  merchant: string;
  category: PersonalSpendCategory;
  /** 台幣，刷退為負數 */
  amount: number;
}

export type BankInstitution = 'mega' | 'fubon' | 'rakuten' | 'nextbank' | 'esun' | 'ctbc' | 'fubon_sec';
export type BankFlow = 'income' | 'expense' | 'transfer' | 'unknown';
export type BankTxKind =
  | 'salary' | 'interest' | 'cashback' | 'other_income'
  | 'bills' | 'fee' | 'other_expense'
  | 'own' | 'card_payment' | 'loan'
  | 'unknown';

/** 阿康存款帳戶的一筆交易（銀行對帳單整理而來，只由每月雲端排程寫入） */
export interface BankTx {
  id: number;
  institution: BankInstitution;
  /** 帳戶標籤，帳號最多留末四碼 */
  account: string;
  tx_date: string;
  summary: string;
  memo: string;
  /** 台幣，存入正、支出負 */
  amount: number;
  /** income／expense 才算收支；transfer＝自己帳戶互轉、繳卡費；unknown＝待阿康確認 */
  flow: BankFlow;
  kind: BankTxKind;
}

/** 某帳戶某天（多為月底）的餘額；貸款存正數 */
export interface BankBalance {
  institution: BankInstitution;
  account: string;
  kind: 'deposit' | 'securities' | 'loan';
  as_of: string;
  balance: number;
}

/** 銀行資料整包傳給公帳回顧；null＝讀取失敗 */
export interface BankData {
  tx: BankTx[];
  balances: BankBalance[];
}
