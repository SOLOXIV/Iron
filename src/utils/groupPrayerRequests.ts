import type { FeedPrayerRequest } from '../hooks/usePrayerRequests';

export interface RecipientGroup {
  recipientId: string;
  recipientName: string;
  recipientFirstName: string;
  recipientLastName: string;
  requests: FeedPrayerRequest[];
}

/**
 * Groups a flat array of feed prayer requests by owner (recipient).
 * Within each group: active requests first, then newest first.
 * Groups are sorted by most-recent request descending.
 */
export function groupPrayerRequests(items: FeedPrayerRequest[]): RecipientGroup[] {
  const map = new Map<string, RecipientGroup>();

  for (const item of items) {
    let group = map.get(item.owner_id);
    if (!group) {
      group = {
        recipientId: item.owner_id,
        recipientName: item.owner_name,
        recipientFirstName: item.owner_first_name,
        recipientLastName: item.owner_last_name,
        requests: [],
      };
      map.set(item.owner_id, group);
    }
    group.requests.push(item);
  }

  const STATUS_PRIORITY: Record<string, number> = {
    active: 0,
    still_waiting: 1,
    changed: 2,
    answered: 3,
  };

  for (const group of map.values()) {
    group.requests.sort((a, b) => {
      const pa = STATUS_PRIORITY[a.status] ?? 9;
      const pb = STATUS_PRIORITY[b.status] ?? 9;
      if (pa !== pb) return pa - pb;
      return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
    });
  }

  const groups = Array.from(map.values());
  groups.sort((a, b) => {
    const aTime = new Date(a.requests[0].created_at).getTime();
    const bTime = new Date(b.requests[0].created_at).getTime();
    return bTime - aTime;
  });

  return groups;
}
