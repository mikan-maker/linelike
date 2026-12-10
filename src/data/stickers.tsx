import { useEffect, useState, type ReactNode } from 'react';
import type { CustomStickerEntry } from '../utils/chatLogic';

export type StickerPackId = 'pack_sc' | 'pack_shark' | 'pack_ut' | 'pack_orig' | 'pack_custom';

export interface StickerDefinition {
  id: string;
  pack: StickerPackId;
  label: string;
  keywords: string[];
  caption: string;
  imagePath?: string;
  creatorId?: string;
  creatorName?: string;
  createdAtMs?: number;
  bg?: string;
  accent?: string;
  renderCharacter?: (accent: string) => ReactNode;
}

export const STICKER_PACKS: ReadonlyArray<{ id: StickerPackId; label: string }> = [
  { id: 'pack_sc', label: 'スパチャ風 (32)' },
  { id: 'pack_shark', label: 'サメと海の仲間たち (40)' },
  { id: 'pack_ut', label: 'キャラスタンプ (40)' },
  { id: 'pack_orig', label: 'オリジナル (24)' },
  { id: 'pack_custom', label: 'みんなのスタンプ' },
];

const BearHappy = (accent: string) => (
  <g>
    <circle cx="32" cy="24" r="9" fill="#C68B59" />
    <circle cx="68" cy="24" r="9" fill="#C68B59" />
    <circle cx="32" cy="24" r="5" fill="#F6D7B0" />
    <circle cx="68" cy="24" r="5" fill="#F6D7B0" />
    <circle cx="50" cy="48" r="24" fill="#D59B6A" />
    <ellipse cx="50" cy="54" rx="11" ry="8" fill="#FBE6C9" />
    <circle cx="41" cy="43" r="3" fill="#2B2118" />
    <circle cx="59" cy="43" r="3" fill="#2B2118" />
    <ellipse cx="50" cy="50" rx="3.5" ry="2.5" fill="#2B2118" />
    <path d="M44 55 Q50 61 56 55" stroke="#2B2118" strokeWidth="2.5" fill="none" strokeLinecap="round" />
    <circle cx="34" cy="51" r="4" fill={accent} opacity="0.45" />
    <circle cx="66" cy="51" r="4" fill={accent} opacity="0.45" />
  </g>
);

const CatCheer = (accent: string) => (
  <g>
    <polygon points="26,38 30,15 44,30" fill="#F4A261" />
    <polygon points="74,38 70,15 56,30" fill="#F4A261" />
    <polygon points="30,34 32,21 41,29" fill="#FFD6BA" />
    <polygon points="70,34 68,21 59,29" fill="#FFD6BA" />
    <circle cx="50" cy="49" r="23" fill="#F6BD60" />
    <path d="M36 44 Q41 39 45 44" stroke="#2B2118" strokeWidth="2.6" fill="none" strokeLinecap="round" />
    <path d="M55 44 Q59 39 64 44" stroke="#2B2118" strokeWidth="2.6" fill="none" strokeLinecap="round" />
    <polygon points="48,50 52,50 50,53" fill={accent} />
    <path d="M44 55 Q47 58 50 54 Q53 58 56 55" stroke="#2B2118" strokeWidth="2.2" fill="none" strokeLinecap="round" />
    <line x1="24" y1="49" x2="34" y2="50" stroke="#7F5539" strokeWidth="1.8" strokeLinecap="round" />
    <line x1="24" y1="54" x2="34" y2="54" stroke="#7F5539" strokeWidth="1.8" strokeLinecap="round" />
    <line x1="76" y1="49" x2="66" y2="50" stroke="#7F5539" strokeWidth="1.8" strokeLinecap="round" />
    <line x1="76" y1="54" x2="66" y2="54" stroke="#7F5539" strokeWidth="1.8" strokeLinecap="round" />
  </g>
);

const BunnySoft = (accent: string) => (
  <g>
    <ellipse cx="39" cy="24" rx="7" ry="17" fill="#FFFFFF" stroke="#CBD5E1" strokeWidth="2" />
    <ellipse cx="61" cy="24" rx="7" ry="17" fill="#FFFFFF" stroke="#CBD5E1" strokeWidth="2" />
    <ellipse cx="39" cy="24" rx="3.5" ry="11" fill="#FBCFE8" />
    <ellipse cx="61" cy="24" rx="3.5" ry="11" fill="#FBCFE8" />
    <circle cx="50" cy="52" r="22" fill="#FFFFFF" stroke="#CBD5E1" strokeWidth="2" />
    <circle cx="42" cy="48" r="2.8" fill="#1E293B" />
    <circle cx="58" cy="48" r="2.8" fill="#1E293B" />
    <circle cx="35" cy="54" r="3.8" fill={accent} opacity="0.45" />
    <circle cx="65" cy="54" r="3.8" fill={accent} opacity="0.45" />
    <path d="M46 55 Q50 59 54 55" stroke="#1E293B" strokeWidth="2.2" fill="none" strokeLinecap="round" />
  </g>
);

const FrogChill = (accent: string) => (
  <g>
    <circle cx="36" cy="31" r="10" fill="#70C174" />
    <circle cx="64" cy="31" r="10" fill="#70C174" />
    <circle cx="36" cy="31" r="6" fill="#FFFFFF" />
    <circle cx="64" cy="31" r="6" fill="#FFFFFF" />
    <circle cx="37" cy="31" r="3" fill="#1E293B" />
    <circle cx="63" cy="31" r="3" fill="#1E293B" />
    <ellipse cx="50" cy="52" rx="25" ry="20" fill="#70C174" />
    <ellipse cx="50" cy="59" rx="16" ry="9" fill="#D8F3DC" />
    <circle cx="33" cy="52" r="4" fill={accent} opacity="0.5" />
    <circle cx="67" cy="52" r="4" fill={accent} opacity="0.5" />
    <path d="M41 53 Q50 59 59 53" stroke="#1B4332" strokeWidth="2.5" fill="none" strokeLinecap="round" />
  </g>
);

const ChickSparkle = (accent: string) => (
  <g>
    <path d="M48 25 Q50 17 55 23 Q58 18 56 27" fill="#FACC15" />
    <circle cx="50" cy="49" r="22" fill="#FDE047" />
    <circle cx="41" cy="45" r="2.8" fill="#1E293B" />
    <circle cx="59" cy="45" r="2.8" fill="#1E293B" />
    <polygon points="46,50 54,50 50,56" fill="#F97316" />
    <circle cx="34" cy="51" r="4" fill={accent} opacity="0.45" />
    <circle cx="66" cy="51" r="4" fill={accent} opacity="0.45" />
  </g>
);

export const SUPERCHAT_STICKERS: StickerDefinition[] = [
  { id: 'sc_01', pack: 'pack_sc', label: '¥80 かわいそうだから投げ銭', caption: '¥80 投げ銭', keywords: ['スパチャ', '投げ銭', 'お金', 'かわいそう', '青'], imagePath: '/assets/aistudio/673531247_2x_1eebdc46.png' },
  { id: 'sc_02', pack: 'pack_sc', label: '¥2 ごめんね これで許して', caption: '¥2 許して', keywords: ['スパチャ', 'ごめん', '許して', '謝罪', '2円', '緑'], imagePath: '/assets/aistudio/673531227_2x_dfd3bb1e.png' },
  { id: 'sc_03', pack: 'pack_sc', label: '¥9,999,999,999 金で解決', caption: '金で解決', keywords: ['スパチャ', 'お金', '金で解決', '大金', '投げ銭', '黄'], imagePath: '/assets/aistudio/673531248_2x_1901509d.png' },
  { id: 'sc_04', pack: 'pack_sc', label: '¥1 はいお小遣い', caption: '¥1 お小遣い', keywords: ['スパチャ', 'お小遣い', '1円', 'はい', 'お金', '青'], imagePath: '/assets/aistudio/673531237_2x_ca39754f.png' },
  { id: 'sc_05', pack: 'pack_sc', label: '¥1,000,000,000 庶民はお金に困ってるだろ？', caption: '庶民へ', keywords: ['スパチャ', '庶民', 'お金', '10億', '投げ銭', '黄'], imagePath: '/assets/aistudio/673531238_2x_e94afdfe.png' },
  { id: 'sc_06', pack: 'pack_sc', label: '¥1 お礼にこれあげる', caption: '¥1 お礼', keywords: ['スパチャ', 'お礼', 'ありがとう', '1円', 'お金', '青'], imagePath: '/assets/aistudio/673531228_2x_e39a28a8.png' },
  { id: 'sc_07', pack: 'pack_sc', label: '¥7 お返事できて偉いからお金あげる', caption: '¥7 偉い', keywords: ['スパチャ', '返事', '偉い', 'お金', '赤スパ', '赤'], imagePath: '/assets/aistudio/673531249_2x_5eef9ce4.png' },
  { id: 'sc_08', pack: 'pack_sc', label: '¥5,000,000 気分がいいからお金あげる', caption: '¥5,000,000', keywords: ['スパチャ', '気分がいい', 'お金', '500万', '投げ銭', '緑'], imagePath: '/assets/aistudio/673531239_2x_b351c56b.png' },
  { id: 'sc_09', pack: 'pack_sc', label: '¥100,000,000 受け取れ庶民', caption: '受け取れ庶民', keywords: ['スパチャ', '受け取れ', '庶民', '1億', 'お金', '黄'], imagePath: '/assets/aistudio/673531230_2x_5abc96fa.png' },
  { id: 'sc_10', pack: 'pack_sc', label: '¥9,999,999 金なさそうな顔してるからあげる', caption: '¥9,999,999', keywords: ['スパチャ', 'お金', '投げ銭', '青'], imagePath: '/assets/aistudio/673531251_2x_96a9fea1.png' },
  { id: 'sc_11', pack: 'pack_sc', label: '¥0 1円の価値もない返信だね', caption: '¥0 価値なし', keywords: ['スパチャ', '0円', '返信', '煽り', '黄'], imagePath: '/assets/aistudio/673531229_2x_4364a384.png' },
  { id: 'sc_12', pack: 'pack_sc', label: '¥50 お前の価値 これぐらいかな', caption: '¥50 価値', keywords: ['スパチャ', '50円', '価値', '煽り', '黄'], imagePath: '/assets/aistudio/673531250_2x_9ddbd7ed.png' },
  { id: 'sc_13', pack: 'pack_sc', label: '¥9 これあげるから元気出せ', caption: '¥9 元気出せ', keywords: ['スパチャ', '元気出せ', '励まし', '9円', '緑'], imagePath: '/assets/aistudio/673531240_2x_22809459.png' },
  { id: 'sc_14', pack: 'pack_sc', label: '¥7 おめでとう僕の全財産をあげるね', caption: '¥7 全財産', keywords: ['スパチャ', 'おめでとう', '全財産', 'お祝い', '青'], imagePath: '/assets/aistudio/673531241_2x_2c522cd6.png' },
  { id: 'sc_15', pack: 'pack_sc', label: '¥300,000 はい僕の日給', caption: '¥300,000 日給', keywords: ['スパチャ', '日給', '30万', 'お金', '赤スパ', '赤'], imagePath: '/assets/aistudio/673531252_2x_0b3c970c.png' },
  { id: 'sc_16', pack: 'pack_sc', label: '¥5,000 これあげるから3年間黙ってて', caption: '¥5,000 黙って', keywords: ['スパチャ', '黙って', '5000円', '赤スパ', '赤'], imagePath: '/assets/aistudio/673531231_2x_07a3bda7.png' },
  { id: 'sc_17', pack: 'pack_sc', label: '¥999,999 これあげるから黙ってて貧乏人', caption: '¥999,999', keywords: ['スパチャ', '黙って', '貧乏人', 'お金', '緑'], imagePath: '/assets/aistudio/673531242_2x_1d97fe9e.png' },
  { id: 'sc_18', pack: 'pack_sc', label: '¥0 はいどうぞ', caption: '¥0 はいどうぞ', keywords: ['スパチャ', '0円', 'はいどうぞ', '赤スパ', '赤'], imagePath: '/assets/aistudio/673531222_2x_193d6d1e.png' },
  { id: 'sc_19', pack: 'pack_sc', label: '¥4 これあげるから許せ', caption: '¥4 許せ', keywords: ['スパチャ', 'ごめん', '許して', '4円', '赤スパ', '赤'], imagePath: '/assets/aistudio/673531232_2x_31d0ae23.png' },
  { id: 'sc_20', pack: 'pack_sc', label: '¥40 ほい貧乏人さん', caption: '¥40 ほい', keywords: ['スパチャ', '40円', '貧乏人', '緑'], imagePath: '/assets/aistudio/673531253_2x_31660563.png' },
  { id: 'sc_21', pack: 'pack_sc', label: '¥30 はい、貧乏人にはこれあげる', caption: '¥30 あげる', keywords: ['スパチャ', '30円', '貧乏人', '赤スパ', '赤'], imagePath: '/assets/aistudio/673531243_2x_dbdd52ec.png' },
  { id: 'sc_22', pack: 'pack_sc', label: '¥5 これで黙ってて', caption: '¥5 黙ってて', keywords: ['スパチャ', '5円', '黙って', '青'], imagePath: '/assets/aistudio/673531223_2x_5f47e8b4.png' },
  { id: 'sc_23', pack: 'pack_sc', label: '¥1,000,000 金あまってるからやるよ', caption: '¥1,000,000', keywords: ['スパチャ', '100万', 'お金', '金あまってる', '黄'], imagePath: '/assets/aistudio/673531233_2x_858e2c44.png' },
  { id: 'sc_24', pack: 'pack_sc', label: '¥10 面白いこと言って', caption: '¥10 面白いこと', keywords: ['スパチャ', '10円', '面白い', 'むちゃぶり', '緑'], imagePath: '/assets/aistudio/673531224_2x_bc8b130b.png' },
  { id: 'sc_25', pack: 'pack_sc', label: '¥1,000,000 友達いなそうでかわいそう', caption: '¥1,000,000', keywords: ['スパチャ', '100万', '友達', 'かわいそう', '青'], imagePath: '/assets/aistudio/673531244_2x_1dde5697.png' },
  { id: 'sc_26', pack: 'pack_sc', label: '¥1 つまんないから1円', caption: '¥1 つまんない', keywords: ['スパチャ', '1円', 'つまんない', '黄'], imagePath: '/assets/aistudio/673531225_2x_0729e6df.png' },
  { id: 'sc_27', pack: 'pack_sc', label: '¥3 おい無視かカス', caption: '¥3 無視か', keywords: ['スパチャ', '3円', '無視', '既読無視', '黄'], imagePath: '/assets/aistudio/673531245_2x_18dc8fd2.png' },
  { id: 'sc_28', pack: 'pack_sc', label: '¥1 はい', caption: '¥1 はい', keywords: ['スパチャ', '1円', 'はい', '返事', '赤'], imagePath: '/assets/aistudio/673531234_2x_e5c7c294.png' },
  { id: 'sc_29', pack: 'pack_sc', label: '¥100,000,000 はい', caption: '¥100,000,000', keywords: ['スパチャ', '1億', 'はい', '返事', 'お金', '青'], imagePath: '/assets/aistudio/673531235_2x_4da09185.png' },
  { id: 'sc_30', pack: 'pack_sc', label: '¥5 キッズにはこれぐらい', caption: '¥5 キッズ', keywords: ['スパチャ', '5円', 'キッズ', '緑'], imagePath: '/assets/aistudio/673531246_2x_db001294.png' },
  { id: 'sc_31', pack: 'pack_sc', label: '¥30 これあげるから静かにして', caption: '¥30 静かに', keywords: ['スパチャ', '30円', '静かに', '緑'], imagePath: '/assets/aistudio/673531236_2x_c55be24b.png' },
  { id: 'sc_32', pack: 'pack_sc', label: '¥10 これで駄菓子でも買ってろ', caption: '¥10 駄菓子', keywords: ['スパチャ', '10円', '駄菓子', '赤'], imagePath: '/assets/aistudio/673531226_2x_b3ec14c1.png' },
];

export const SHARK_STICKERS: StickerDefinition[] = [
  { id: 'shark_01', pack: 'pack_shark', label: '今日はありがとう', caption: '今日はありがとう', keywords: ['サメ', 'ウミガメ', 'ありがとう', '感謝'], imagePath: '/assets/aistudio/790993637_2x_84f670d6.png' },
  { id: 'shark_02', pack: 'pack_shark', label: 'おひさしぶり', caption: 'おひさしぶり', keywords: ['サメ', 'クラゲ', '久しぶり', '挨拶'], imagePath: '/assets/aistudio/790993603_2x_2455fe97.png' },
  { id: 'shark_03', pack: 'pack_shark', label: '楽しみ', caption: '楽しみ', keywords: ['サメ', 'イカ', '楽しみ', 'ワクワク'], imagePath: '/assets/aistudio/790993620_2x_bcb63385.png' },
  { id: 'shark_04', pack: 'pack_shark', label: '今日もあついですね', caption: 'あついですね', keywords: ['サメ', 'カニ', '暑い', '夏', '天気'], imagePath: '/assets/aistudio/790993610_2x_e98647d5.png' },
  { id: 'shark_05', pack: 'pack_shark', label: 'おやすみ', caption: 'おやすみ', keywords: ['サメ', 'ラッコ', 'おやすみ', '寝る', '夜'], imagePath: '/assets/aistudio/790993640_2x_26e26a4e.png' },
  { id: 'shark_06', pack: 'pack_shark', label: 'はーい', caption: 'はーい', keywords: ['サメ', 'ヒトデ', 'はい', '返事', 'OK'], imagePath: '/assets/aistudio/790993606_2x_92f7b9d0.png' },
  { id: 'shark_07', pack: 'pack_shark', label: 'ありがとう', caption: 'ありがとう', keywords: ['サメ', 'ジンベエザメ', 'ありがとう', '感謝'], imagePath: '/assets/aistudio/790993613_2x_0c32fb3a.png' },
  { id: 'shark_08', pack: 'pack_shark', label: 'いってらっしゃい', caption: 'いってらっしゃい', keywords: ['サメ', 'ヤドカリ', 'いってらっしゃい', '朝', '出勤'], imagePath: '/assets/aistudio/790993630_2x_b1c1e2c7.png' },
  { id: 'shark_09', pack: 'pack_shark', label: 'マジか・・・', caption: 'マジか・・・', keywords: ['サメ', 'ウミウシ', 'マジ', 'ショック', '驚き'], imagePath: '/assets/aistudio/790993623_2x_bfcf3cdf.png' },
  { id: 'shark_10', pack: 'pack_shark', label: '体調いかが？', caption: '体調いかが？', keywords: ['サメ', 'ペンギン', '体調', '心配', '大丈夫'], imagePath: '/assets/aistudio/790993626_2x_0e07add2.png' },
  { id: 'shark_11', pack: 'pack_shark', label: 'よろしくお願いします', caption: 'よろしくお願いします', keywords: ['サメ', 'アザラシ', 'よろしく', 'お願い', '敬語'], imagePath: '/assets/aistudio/790993616_2x_cac15de0.png' },
  { id: 'shark_12', pack: 'pack_shark', label: 'おめでとう', caption: 'おめでとう', keywords: ['サメ', 'シロイルカ', 'おめでとう', 'お祝い'], imagePath: '/assets/aistudio/790993633_2x_197bbfb7.png' },
  { id: 'shark_13', pack: 'pack_shark', label: 'おつかれさまです', caption: 'おつかれさまです', keywords: ['サメ', 'アザラシ', 'お疲れ様', 'おつかれ', '仕事'], imagePath: '/assets/aistudio/790993609_2x_e14460c8.png' },
  { id: 'shark_14', pack: 'pack_shark', label: '感激', caption: '感激', keywords: ['サメ', 'シロイルカ', '感激', '嬉しい', 'ありがとう'], imagePath: '/assets/aistudio/790993636_2x_da953053.png' },
  { id: 'shark_15', pack: 'pack_shark', label: 'こんにちは', caption: 'こんにちは', keywords: ['サメ', 'イルカ', 'こんにちは', '挨拶'], imagePath: '/assets/aistudio/790993602_2x_64d4efb0.png' },
  { id: 'shark_16', pack: 'pack_shark', label: 'いいね', caption: 'いいね', keywords: ['サメ', 'いいね', 'グッド', 'good', 'OK'], imagePath: '/assets/aistudio/790993619_2x_ac6f6b1f.png' },
  { id: 'shark_17', pack: 'pack_shark', label: 'すごーい！', caption: 'すごーい！', keywords: ['サメ', 'アシカ', 'すごい', '拍手', '称賛'], imagePath: '/assets/aistudio/790993622_2x_cac879bd.png' },
  { id: 'shark_18', pack: 'pack_shark', label: '今日もおつかれさまです', caption: '今日もおつかれさま', keywords: ['サメ', 'クリームソーダ', 'お疲れ様', 'おつかれ', 'カフェ'], imagePath: '/assets/aistudio/790993612_2x_68d2df1e.png' },
  { id: 'shark_19', pack: 'pack_shark', label: 'いってきまーす', caption: 'いってきまーす', keywords: ['サメ', 'タツノオトシゴ', 'いってきます', '出発'], imagePath: '/assets/aistudio/790993629_2x_3fc72dbb.png' },
  { id: 'shark_20', pack: 'pack_shark', label: 'OK', caption: 'OK', keywords: ['サメ', 'メンダコ', 'ok', '了解', 'いいよ'], imagePath: '/assets/aistudio/790993605_2x_f88ef1bd.png' },
  { id: 'shark_21', pack: 'pack_shark', label: 'またあそぼうね', caption: 'またあそぼうね', keywords: ['サメ', 'マンタ', 'エイ', 'またね', 'あそぼ', 'バイバイ'], imagePath: '/assets/aistudio/790993639_2x_11d9290c.png' },
  { id: 'shark_22', pack: 'pack_shark', label: 'いい日になりますように', caption: 'いい日に', keywords: ['サメ', 'イルカ', '応援', '祈り', 'おはよう'], imagePath: '/assets/aistudio/790993632_2x_cf8d4853.png' },
  { id: 'shark_23', pack: 'pack_shark', label: 'お元気ですか？', caption: 'お元気ですか？', keywords: ['サメ', 'シロイルカ', '元気', '挨拶', '久しぶり'], imagePath: '/assets/aistudio/790993625_2x_881d0c0e.png' },
  { id: 'shark_24', pack: 'pack_shark', label: 'いいよー', caption: 'いいよー', keywords: ['サメ', 'メンダコ', 'いいよ', 'OK', '了解'], imagePath: '/assets/aistudio/790993618_2x_23ff0cdb.png' },
  { id: 'shark_25', pack: 'pack_shark', label: 'ぺこっ', caption: 'ぺこっ', keywords: ['サメ', 'アザラシ', 'ペコリ', 'お辞儀', 'ありがとう', 'ごめん'], imagePath: '/assets/aistudio/790993608_2x_94071059.png' },
  { id: 'shark_26', pack: 'pack_shark', label: 'よろしく', caption: 'よろしく', keywords: ['サメ', 'メンダコ', 'よろしく', '挨拶'], imagePath: '/assets/aistudio/790993615_2x_b098111d.png' },
  { id: 'shark_27', pack: 'pack_shark', label: 'おはよー', caption: 'おはよー', keywords: ['サメ', 'チンアナゴ', 'おはよう', '朝', '挨拶'], imagePath: '/assets/aistudio/790993601_2x_5d8aca99.png' },
  { id: 'shark_28', pack: 'pack_shark', label: 'こんばんは', caption: 'こんばんは', keywords: ['サメ', 'チョウチンアンコウ', 'こんばんは', '夜', '挨拶'], imagePath: '/assets/aistudio/790993604_2x_544f3a74.png' },
  { id: 'shark_29', pack: 'pack_shark', label: 'うるうる', caption: 'うるうる', keywords: ['サメ', 'セイウチ', '泣く', 'うるうる', 'お願い', 'かわいい'], imagePath: '/assets/aistudio/790993635_2x_05f94bec.png' },
  { id: 'shark_30', pack: 'pack_shark', label: 'お大事にして下さい', caption: 'お大事に', keywords: ['サメ', 'シャチ', 'お大事に', '体調', '心配'], imagePath: '/assets/aistudio/790993628_2x_4f5a3448.png' },
  { id: 'shark_31', pack: 'pack_shark', label: 'またね', caption: 'またね', keywords: ['サメ', 'クジラ', 'またね', 'バイバイ', 'さようなら'], imagePath: '/assets/aistudio/790993638_2x_343b9c3f.png' },
  { id: 'shark_32', pack: 'pack_shark', label: 'えー！！', caption: 'えー！！', keywords: ['サメ', 'ハリセンボン', 'えー', '驚き', 'びっくり'], imagePath: '/assets/aistudio/790993621_2x_bce3c2ca.png' },
  { id: 'shark_33', pack: 'pack_shark', label: 'ゆっくり休んでね', caption: 'ゆっくり休んでね', keywords: ['サメ', 'クラゲ', 'お疲れ様', 'おつかれ', '休んで', 'おやすみ'], imagePath: '/assets/aistudio/790993611_2x_2a86dd79.png' },
  { id: 'shark_34', pack: 'pack_shark', label: 'ありがとうございます', caption: 'ありがとうございます', keywords: ['サメ', 'メンダコ', 'ありがとう', '感謝', '敬語'], imagePath: '/assets/aistudio/790993614_2x_79431987.png' },
  { id: 'shark_35', pack: 'pack_shark', label: '気をつけてね', caption: '気をつけてね', keywords: ['サメ', 'ウツボ', '気をつけて', 'いってらっしゃい', '心配'], imagePath: '/assets/aistudio/790993631_2x_9392f5de.png' },
  { id: 'shark_36', pack: 'pack_shark', label: 'うんうん だよねー', caption: 'うんうん だよねー', keywords: ['サメ', 'クマノミ', 'うんうん', 'だよね', '共感', 'わかる'], imagePath: '/assets/aistudio/790993624_2x_eaa4dcfd.png' },
  { id: 'shark_37', pack: 'pack_shark', label: '了解です', caption: '了解です', keywords: ['サメ', 'タコ', '了解', 'りょうかい', 'OK', '承知'], imagePath: '/assets/aistudio/790993607_2x_d470c7ba.png' },
  { id: 'shark_38', pack: 'pack_shark', label: 'だいすき♡', caption: 'ハート', keywords: ['サメ', '貝', 'ハート', '好き', 'かわいい'], imagePath: '/assets/aistudio/790993634_2x_be1b75d6.png' },
  { id: 'shark_39', pack: 'pack_shark', label: '大丈夫？', caption: '大丈夫？', keywords: ['サメ', 'ヤドカリ', '大丈夫', '心配', 'どうした'], imagePath: '/assets/aistudio/790993627_2x_b788b52e.png' },
  { id: 'shark_40', pack: 'pack_shark', label: 'あそぼ', caption: 'あそぼ', keywords: ['サメ', 'シュモクザメ', 'ジンベエザメ', 'あそぼ', '遊ぼう', '暇'], imagePath: '/assets/aistudio/790993617_2x_9373e6f5.png' },
];

export const ATTACHED_IMAGE_STICKERS: StickerDefinition[] = [
  { id: 'ut_4227', pack: 'pack_ut', label: '・・・（真顔）', caption: '・・・', keywords: ['フリスク', '真顔', '無言', '・・・'], imagePath: '/assets/aistudio/IMG_4227_dafc47b1.png' },
  { id: 'ut_4228', pack: 'pack_ut', label: 'ありがとう！', caption: 'ありがとう！', keywords: ['トリエル', '感謝', 'ハート', 'ありがとう'], imagePath: '/assets/aistudio/IMG_4228_5ae48a2f.png' },
  { id: 'ut_4229', pack: 'pack_ut', label: 'おやすみ', caption: 'おやすみ', keywords: ['トリエル', '夜', '寝る', 'おやすみ'], imagePath: '/assets/aistudio/IMG_4229_e7c25b2f.png' },
  { id: 'ut_4230', pack: 'pack_ut', label: 'ムキムキ腕組み', caption: 'ムキムキ', keywords: ['トリエル', '筋肉', '強そう', '圧'], imagePath: '/assets/aistudio/IMG_4230_1bdc08d2.png' },
  { id: 'ut_4231', pack: 'pack_ut', label: 'ハロー！', caption: 'ハロー！', keywords: ['フラウィ', '挨拶', 'こんにちは', 'ハロー'], imagePath: '/assets/aistudio/IMG_4231_b12b0467.png' },
  { id: 'ut_4232', pack: 'pack_ut', label: 'ニヤリ（悪い顔）', caption: 'ニヤリ', keywords: ['フラウィ', '笑顔', '企み', '悪い'], imagePath: '/assets/aistudio/IMG_4232_ac8649b8.png' },
  { id: 'ut_4233', pack: 'pack_ut', label: 'しょんぼり（涙）', caption: 'えーん', keywords: ['ナプスタブルーク', '泣く', '涙', '悲しい'], imagePath: '/assets/aistudio/IMG_4233_e4139ba9.png' },
  { id: 'ut_4234', pack: 'pack_ut', label: 'やるきでないや', caption: 'やるきでないや', keywords: ['ナプスタブルーク', 'ごめん', '眠い', 'だるい'], imagePath: '/assets/aistudio/IMG_4234_30993385.png' },
  { id: 'ut_4235', pack: 'pack_ut', label: 'だいすき！', caption: 'だいすき！', keywords: ['犬', 'ハート', '好き', '愛'], imagePath: '/assets/aistudio/IMG_4235_bf74ea88.png' },
  { id: 'ut_4236', pack: 'pack_ut', label: 'なーんてな', caption: 'なーんてな', keywords: ['サンズ', '冗談', 'ウインク', 'ドヤ'], imagePath: '/assets/aistudio/IMG_4236_48d48f87.png' },
  { id: 'ut_4237', pack: 'pack_ut', label: 'ひとやすみしようぜ', caption: 'ひとやすみ', keywords: ['サンズ', '休憩', 'リラックス', '休み'], imagePath: '/assets/aistudio/IMG_4237_878ef4dc.png' },
  { id: 'ut_4238', pack: 'pack_ut', label: 'やめとけ', caption: 'やめとけ', keywords: ['サンズ', '警告', 'ストップ', 'やめ'], imagePath: '/assets/aistudio/IMG_4238_251eed9b.png' },
  { id: 'ut_4239', pack: 'pack_ut', label: 'おめでとッ！', caption: 'おめでとッ！', keywords: ['パピルス', 'おめでとう', 'スパゲッティ', 'お祝い'], imagePath: '/assets/aistudio/IMG_4239_17983785.png' },
  { id: 'ut_4240', pack: 'pack_ut', label: 'ええええーッ！', caption: 'ええええーッ！', keywords: ['パピルス', '驚き', 'びっくり', 'ショック'], imagePath: '/assets/aistudio/IMG_4240_299f4d85.png' },
  { id: 'ut_4241', pack: 'pack_ut', label: 'イケてるッ！', caption: 'イケてるッ！', keywords: ['パピルス', '最高', 'すごい', 'かっこいい'], imagePath: '/assets/aistudio/IMG_4241_a090dc06.png' },
  { id: 'ut_4242', pack: 'pack_ut', label: "LET'S GO!", caption: "LET'S GO!", keywords: ['パピルス', '車', '向かう', '出発', 'ドライブ'], imagePath: '/assets/aistudio/IMG_4242_59e1c63c.png' },
  { id: 'ut_4243', pack: 'pack_ut', label: '？？？', caption: '？？？', keywords: ['犬', 'レッサードッグ', 'はてな', '不思議'], imagePath: '/assets/aistudio/IMG_4243_268f0ad3.png' },
  { id: 'ut_4244', pack: 'pack_ut', label: 'もえてきたぞッ！', caption: 'もえてきたぞッ！', keywords: ['アンダイン', '気合', '燃える', 'ファイト'], imagePath: '/assets/aistudio/IMG_4244_e0a78cb5.png' },
  { id: 'ut_4245', pack: 'pack_ut', label: 'あきらめるな！', caption: 'あきらめるな！', keywords: ['アンダイン', '応援', '頑張れ', 'エール'], imagePath: '/assets/aistudio/IMG_4245_52420ef2.png' },
  { id: 'ut_4246', pack: 'pack_ut', label: 'イイネッ！', caption: 'イイネッ！', keywords: ['アンダイン', 'いいね', 'グッド', 'OK'], imagePath: '/assets/aistudio/IMG_4246_0af91a77.png' },
  { id: 'ut_4247', pack: 'pack_ut', label: 'ぷんすか!!', caption: 'ぷんすか!!', keywords: ['怒り', 'むかつく', 'ぷんすか'], imagePath: '/assets/aistudio/IMG_4247_6d8a3100.png' },
  { id: 'ut_4248', pack: 'pack_ut', label: 'いただきます！', caption: 'いただきます！', keywords: ['マフェット', 'ごはん', 'お菓子', 'お茶'], imagePath: '/assets/aistudio/IMG_4248_c93baf84.png' },
  { id: 'ut_4249', pack: 'pack_ut', label: 'っと…！', caption: 'っと…！', keywords: ['こける', '転ぶ', 'ドジ', 'あちゃー'], imagePath: '/assets/aistudio/IMG_4249_fbe89852.png' },
  { id: 'ut_4250', pack: 'pack_ut', label: 'OHH YES!!', caption: 'OHH YES!!', keywords: ['メタトン', '最高', 'ノリノリ', 'YES'], imagePath: '/assets/aistudio/IMG_4250_a3c2b1ed.png' },
  { id: 'ut_4251', pack: 'pack_ut', label: 'ほら みて！', caption: 'ほら みて！', keywords: ['メタトン', '指差し', '注目', '見て'], imagePath: '/assets/aistudio/IMG_4251_4616a548.png' },
  { id: 'ut_4252', pack: 'pack_ut', label: 'こねこちゃ〜ん♡', caption: 'こねこちゃ〜ん♡', keywords: ['メタトン', 'キラキラ', 'ハート', 'アイドル'], imagePath: '/assets/aistudio/IMG_4252_4c5bf6b8.png' },
  { id: 'ut_4253', pack: 'pack_ut', label: 'せつめいさせてッ', caption: 'せつめいさせてッ', keywords: ['アルフィス', '焦り', '言い訳', '待って'], imagePath: '/assets/aistudio/IMG_4253_861a8904.png' },
  { id: 'ut_4254', pack: 'pack_ut', label: 'んー…', caption: 'んー…', keywords: ['アルフィス', '悩み', 'うーん', '微妙'], imagePath: '/assets/aistudio/IMG_4254_4ddc4f56.png' },
  { id: 'ut_4255', pack: 'pack_ut', label: 'ごめんなさい', caption: 'ごめんなさい', keywords: ['アルフィス', '謝罪', '反省', 'ごめん'], imagePath: '/assets/aistudio/IMG_4255_16d018bb.png' },
  { id: 'ut_4256', pack: 'pack_ut', label: 'つらいぜ…', caption: 'つらいぜ…', keywords: ['バーガーパンツ', '限界', '仕事', 'つらい'], imagePath: '/assets/aistudio/IMG_4256_2dfd598f.png' },
  { id: 'ut_4257', pack: 'pack_ut', label: 'ジト目（無言）', caption: '・・・', keywords: ['バーガーパンツ', 'ジト目', '呆れ', '真顔'], imagePath: '/assets/aistudio/IMG_4257_44b82d57.png' },
  { id: 'ut_4258', pack: 'pack_ut', label: 'チョーウケるし！', caption: 'チョーウケるし！', keywords: ['キャッティ', '爆笑', '笑い', 'ウケる'], imagePath: '/assets/aistudio/IMG_4258_1c5b5e1d.png' },
  { id: 'ut_4259', pack: 'pack_ut', label: 'ニャイス！', caption: 'ニャイス！', keywords: ['キャッティ', 'ナイス', 'いいね', '猫'], imagePath: '/assets/aistudio/IMG_4259_286ef3cb.png' },
  { id: 'ut_4260', pack: 'pack_ut', label: 'えー マジ？', caption: 'えー マジ？', keywords: ['アリゲッティ', 'マジ', 'びっくり', 'えー'], imagePath: '/assets/aistudio/IMG_4260_76edaf20.png' },
  { id: 'ut_4261', pack: 'pack_ut', label: 'ありえな〜い', caption: 'ありえな〜い', keywords: ['アリゲッティ', '信じられない', 'ありえない'], imagePath: '/assets/aistudio/IMG_4261_3a8985bd.png' },
  { id: 'ut_4262', pack: 'pack_ut', label: 'ホィ！', caption: 'ホィ！', keywords: ['テミー', '元気', '挨拶', 'ホイ'], imagePath: '/assets/aistudio/IMG_4262_a0036a4c.png' },
  { id: 'ut_4263', pack: 'pack_ut', label: 'やや!!!', caption: 'やや!!!', keywords: ['テミー', '驚き', 'わーい', 'やや'], imagePath: '/assets/aistudio/IMG_4263_cf2520e2.png' },
  { id: 'ut_4264', pack: 'pack_ut', label: 'ともだち！', caption: 'ともだち！', keywords: ['アンダイン', 'パピルス', 'フリスク', '仲間', '友達'], imagePath: '/assets/aistudio/IMG_4264_35b58031.png' },
  { id: 'ut_4265', pack: 'pack_ut', label: 'じゃあね…', caption: 'じゃあね…', keywords: ['トリエル', 'フリスク', 'バイバイ', 'またね'], imagePath: '/assets/aistudio/IMG_4265_c73b6a61.png' },
  { id: 'ut_4266', pack: 'pack_ut', label: 'ウインク犬', caption: 'ワン！', keywords: ['うざいイヌ', '犬', 'ウインク', 'ペット'], imagePath: '/assets/aistudio/IMG_4266_1b16b0b5.png' },
];

export const ORIGINAL_SVG_STICKERS: StickerDefinition[] = [
  { id: 'stk_ok', pack: 'pack_orig', label: 'OK!', caption: 'OK!', keywords: ['ok', '了解', 'クマ'], bg: '#DCFCE7', accent: '#16A34A', renderCharacter: BearHappy },
  { id: 'stk_thanks', pack: 'pack_orig', label: 'ありがとう', caption: 'ありがとう！', keywords: ['感謝', 'ウサギ', 'ありがとう'], bg: '#FFE4E6', accent: '#E11D48', renderCharacter: BunnySoft },
  { id: 'stk_yoroshiku', pack: 'pack_orig', label: 'よろしく', caption: 'よろしくね', keywords: ['挨拶', 'ネコ', 'よろしく'], bg: '#FEF3C7', accent: '#D97706', renderCharacter: CatCheer },
  { id: 'stk_ryokai', pack: 'pack_orig', label: '了解', caption: 'りょうかい！', keywords: ['ok', 'カエル', '了解'], bg: '#DBEAFE', accent: '#2563EB', renderCharacter: FrogChill },
  { id: 'stk_good', pack: 'pack_orig', label: 'いいね！', caption: 'いいね！', keywords: ['グッド', 'ヒヨコ', 'いいね'], bg: '#ECFCCB', accent: '#65A30D', renderCharacter: ChickSparkle },
  { id: 'stk_ohayo', pack: 'pack_orig', label: 'おはよう', caption: 'おはよう！', keywords: ['朝', '挨拶', 'おはよう'], bg: '#FEF9C3', accent: '#CA8A04', renderCharacter: ChickSparkle },
  { id: 'stk_oyasumi', pack: 'pack_orig', label: 'おやすみ', caption: 'おやすみ…', keywords: ['夜', '寝る', 'おやすみ'], bg: '#E0E7FF', accent: '#4F46E5', renderCharacter: BearHappy },
  { id: 'stk_otsukare', pack: 'pack_orig', label: 'お疲れ様', caption: 'おつかれさま', keywords: ['仕事', '疲れ', 'おつかれ'], bg: '#F3E8FF', accent: '#9333EA', renderCharacter: CatCheer },
  { id: 'stk_gomen', pack: 'pack_orig', label: 'ごめん', caption: 'ごめんね…', keywords: ['謝罪', 'ごめんなさい', 'ごめん'], bg: '#F1F5F9', accent: '#64748B', renderCharacter: BunnySoft },
  { id: 'stk_love', pack: 'pack_orig', label: 'だいすき', caption: '♡LOVE♡', keywords: ['好き', 'ハート', 'だいすき'], bg: '#FCE7F3', accent: '#DB2777', renderCharacter: BunnySoft },
  { id: 'stk_laugh', pack: 'pack_orig', label: '爆笑', caption: 'ワロタww', keywords: ['笑', '草', '爆笑'], bg: '#FFEDD5', accent: '#EA580C', renderCharacter: CatCheer },
  { id: 'stk_cry', pack: 'pack_orig', label: 'ぴえん', caption: 'えーん…', keywords: ['泣く', '悲しい', 'ぴえん'], bg: '#E0F2FE', accent: '#0284C7', renderCharacter: BearHappy },
  { id: 'stk_surprise', pack: 'pack_orig', label: 'びっくり', caption: 'マジで！？', keywords: ['驚き', 'マジ', 'びっくり'], bg: '#FEE2E2', accent: '#DC2626', renderCharacter: FrogChill },
  { id: 'stk_fight', pack: 'pack_orig', label: 'ファイト', caption: 'ファイト！', keywords: ['応援', '頑張れ', 'ファイト'], bg: '#DCFCE7', accent: '#15803D', renderCharacter: ChickSparkle },
  { id: 'stk_wait', pack: 'pack_orig', label: 'まって', caption: 'ちょっと待って', keywords: ['待ち', 'ストップ', 'まって'], bg: '#FEF3C7', accent: '#B45309', renderCharacter: FrogChill },
  { id: 'stk_dash', pack: 'pack_orig', label: 'いま向かってる', caption: 'ダッシュ中！', keywords: ['移動', '走る', '向かう'], bg: '#CFFAFE', accent: '#0891B2', renderCharacter: CatCheer },
  { id: 'stk_cheers', pack: 'pack_orig', label: 'かんぱい', caption: 'かんぱーい！', keywords: ['乾杯', 'お祝い', 'かんぱい'], bg: '#FDE68A', accent: '#B45309', renderCharacter: BearHappy },
  { id: 'stk_congrats', pack: 'pack_orig', label: 'おめでとう', caption: 'おめでとう！', keywords: ['お祝い', 'おめでとう'], bg: '#FCE7F3', accent: '#C026D3', renderCharacter: ChickSparkle },
  { id: 'stk_pekori', pack: 'pack_orig', label: 'ペコリ', caption: 'ぺこり', bg: '#EDE9FE', keywords: ['お辞儀', '感謝', 'ぺこり'], accent: '#7C3AED', renderCharacter: BunnySoft },
  { id: 'stk_sugoi', pack: 'pack_orig', label: 'すごい', caption: 'さすが！！', keywords: ['称賛', 'すごい'], bg: '#ECFCCB', accent: '#4D7C0F', renderCharacter: FrogChill },
  { id: 'stk_sleepy', pack: 'pack_orig', label: 'ねむい', caption: 'ねむ…', keywords: ['眠気', 'ねむい'], bg: '#E2E8F0', accent: '#475569', renderCharacter: BearHappy },
  { id: 'stk_hungry', pack: 'pack_orig', label: 'おなかすいた', caption: 'ごはんまだ？', keywords: ['食事', '腹減った', 'ごはん'], bg: '#FFEDD5', accent: '#C2410C', renderCharacter: CatCheer },
  { id: 'stk_byebye', pack: 'pack_orig', label: 'バイバイ', caption: 'またね〜！', keywords: ['さようなら', 'バイバイ', 'またね'], bg: '#DBEAFE', accent: '#1D4ED8', renderCharacter: BunnySoft },
  { id: 'stk_shining', pack: 'pack_orig', label: 'キラキラ', caption: 'ワクワク♪', keywords: ['楽しみ', 'キラキラ', 'わくわく'], bg: '#FEF9C3', accent: '#EAB308', renderCharacter: ChickSparkle },
];

export const STICKERS: StickerDefinition[] = [
  ...SUPERCHAT_STICKERS,
  ...SHARK_STICKERS,
  ...ATTACHED_IMAGE_STICKERS,
  ...ORIGINAL_SVG_STICKERS,
];

let customStickerDefs: StickerDefinition[] = [];
const customStickerListeners = new Set<() => void>();
let customStickerResolver: ((stickerId: string) => Promise<CustomStickerEntry | null>) | null = null;
const pendingStickerLookups = new Set<string>();

function toStickerDef(entry: CustomStickerEntry): StickerDefinition {
  return {
    id: entry.stickerId,
    pack: 'pack_custom',
    label: entry.label,
    caption: entry.label,
    keywords: entry.keywords,
    imagePath: entry.imageUrl,
    creatorId: entry.creatorId,
    creatorName: entry.creatorName,
    createdAtMs: entry.createdAtMs,
  };
}

function notifyCustomStickerListeners() {
  for (const listener of customStickerListeners) {
    listener();
  }
}

export function setCustomStickersRegistry(entries: ReadonlyArray<CustomStickerEntry>): void {
  customStickerDefs = entries.map(toStickerDef);
  notifyCustomStickerListeners();
}

export function upsertCustomStickerInRegistry(entry: CustomStickerEntry): void {
  const nextDef = toStickerDef(entry);
  customStickerDefs = [nextDef, ...customStickerDefs.filter((s) => s.id !== entry.stickerId)];
  notifyCustomStickerListeners();
}

export function setCustomStickerResolver(
  resolver: ((stickerId: string) => Promise<CustomStickerEntry | null>) | null
): void {
  customStickerResolver = resolver;
}

export function getCustomStickerDefinitions(): StickerDefinition[] {
  return customStickerDefs;
}

export function subscribeCustomStickerRegistry(listener: () => void): () => void {
  customStickerListeners.add(listener);
  return () => {
    customStickerListeners.delete(listener);
  };
}

export function getAllStickersWithCustom(): StickerDefinition[] {
  return [...customStickerDefs, ...STICKERS];
}

export function getStickerById(stickerId: string): StickerDefinition | undefined {
  return customStickerDefs.find((s) => s.id === stickerId) ?? STICKERS.find((s) => s.id === stickerId);
}

export function searchStickers(query: string, pack?: StickerPackId): StickerDefinition[] {
  const all = getAllStickersWithCustom();
  const pool = pack ? all.filter((s) => s.pack === pack) : all;
  const q = query.trim().toLowerCase();
  if (!q) return pool;
  return pool.filter(
    (s) =>
      s.label.toLowerCase().includes(q) ||
      s.caption.toLowerCase().includes(q) ||
      s.keywords.some((kw) => kw.toLowerCase().includes(q))
  );
}

/**
 * LINE-style real-time sticker autosuggest based on what the user is typing.
 * Returns prioritized matching stickers when input length >= 2 (or exact short token like "ok", "はい").
 */
export function getSuggestedStickers(
  inputText: string,
  limit = 10
): StickerDefinition[] {
  const q = inputText.trim().toLowerCase();
  if (!q || q.length > 24) return [];
  const allowSingle = q === '笑' || q === '草' || q === '金';
  if (q.length < 2 && !allowSingle) return [];

  const scored: Array<{ sticker: StickerDefinition; score: number }> = [];
  for (const s of getAllStickersWithCustom()) {
    const labelLower = s.label.toLowerCase();
    const captionLower = s.caption.toLowerCase();
    let score = 0;

    if (captionLower === q || labelLower === q) {
      score = 100;
    } else if (s.keywords.some((kw) => kw.toLowerCase() === q)) {
      score = 90;
    } else if (captionLower.startsWith(q) || labelLower.startsWith(q)) {
      score = 75;
    } else if (s.keywords.some((kw) => kw.toLowerCase().startsWith(q) || q.includes(kw.toLowerCase()))) {
      score = 60;
    } else if (
      q.length >= 2 &&
      (labelLower.includes(q) || captionLower.includes(q))
    ) {
      score = 40;
    }

    if (score > 0) {
      scored.push({ sticker: s, score });
    }
  }

  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, limit).map((item) => item.sticker);
}

export function StickerArt({
  stickerId,
  size = 128,
}: {
  stickerId: string;
  size?: number;
}) {
  const [, setTick] = useState(0);

  useEffect(() => {
    const unsub = subscribeCustomStickerRegistry(() => setTick((t) => t + 1));
    if (
      stickerId.startsWith('cstk_') &&
      !getStickerById(stickerId) &&
      customStickerResolver &&
      !pendingStickerLookups.has(stickerId)
    ) {
      pendingStickerLookups.add(stickerId);
      void customStickerResolver(stickerId)
        .then((entry) => {
          if (entry) upsertCustomStickerInRegistry(entry);
        })
        .finally(() => {
          pendingStickerLookups.delete(stickerId);
        });
    }
    return unsub;
  }, [stickerId]);

  const found = getStickerById(stickerId);
  if (!found && stickerId.startsWith('cstk_')) {
    return (
      <div
        style={{ width: size, height: size }}
        className="rounded-2xl bg-slate-100 border border-slate-200 flex items-center justify-center text-[11px] font-semibold text-slate-400 select-none"
      >
        読み込み中…
      </div>
    );
  }

  const sticker = found ?? STICKERS[0];

  if (sticker.imagePath) {
    return (
      <img
        src={sticker.imagePath}
        alt={`スタンプ: ${sticker.label}`}
        data-sticker-id={sticker.id}
        style={{ width: size, height: size }}
        className="select-none object-contain block pointer-events-none drop-shadow-[0_1px_2px_rgba(0,0,0,0.16)] rounded-xl"
        loading={sticker.imagePath.startsWith('data:') ? 'eager' : 'lazy'}
      />
    );
  }

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 100 100"
      role="img"
      aria-label={`スタンプ: ${sticker.label}`}
      data-sticker-id={sticker.id}
      className="select-none block"
    >
      <rect x="4" y="4" width="92" height="92" rx="24" fill={sticker.bg ?? '#DCFCE7'} />
      <circle cx="18" cy="18" r="3" fill={sticker.accent ?? '#16A34A'} opacity="0.35" />
      <circle cx="84" cy="22" r="2.5" fill={sticker.accent ?? '#16A34A'} opacity="0.35" />
      {sticker.renderCharacter?.(sticker.accent ?? '#16A34A')}
      <rect x="10" y="72" width="80" height="20" rx="10" fill="#FFFFFF" opacity="0.92" />
      <text
        x="50"
        y="85.5"
        textAnchor="middle"
        fontSize="11.5"
        fontWeight="700"
        fill={sticker.accent ?? '#16A34A'}
      >
        {sticker.caption}
      </text>
    </svg>
  );
}

