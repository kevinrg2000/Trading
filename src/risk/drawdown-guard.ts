export const exceededDailyDrawdown = (dailyPnlPct: number, maxLossPct: number): boolean => dailyPnlPct <= -Math.abs(maxLossPct);
