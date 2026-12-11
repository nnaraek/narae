// 웹에서는 알림 예약을 하지 않는다
import type { VaultData } from './vault';
export async function ensurePermission() { return false; }
export async function rescheduleAll(_v: VaultData) {}
