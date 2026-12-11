
export interface SupportTicketUpdate {
  ticketId: string;
  submittedAt: string;
  updatedAt: string;
}

// New key so old incorrect viewed timestamps do not affect detection
const STORAGE_KEY = "support_ticket_last_viewed_v2";

const getViewedRecords = (): Record<string, string> => {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}");
  } catch {
    return {};
  }
};

const saveViewedRecords = (records: Record<string, string>): void => {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(records));
  window.dispatchEvent(new Event("support-ticket-updates-changed"));
};

// First time a ticket is fetched, use its submission time as the baseline.
// This allows updates made before the first visit to be detected.
export const initializeSupportTickets = (
  tickets: SupportTicketUpdate[]
): void => {
  const records = getViewedRecords();
  let changed = false;

  tickets.forEach((ticket) => {
    if (!records[ticket.ticketId]) {
      records[ticket.ticketId] = ticket.submittedAt;
      changed = true;
    }
  });

  if (changed) {
    saveViewedRecords(records);
  }
};

// Get tickets updated after their last viewed timestamp
export const getUnreadSupportTicketIds = (
  tickets: SupportTicketUpdate[]
): string[] => {
  const records = getViewedRecords();

  return tickets
    .filter((ticket) => {
      const updated = new Date(ticket.updatedAt).getTime();
      const submitted = new Date(ticket.submittedAt).getTime();
      const lastViewed = new Date(
        records[ticket.ticketId] || ticket.submittedAt
      ).getTime();

      return (
        Number.isFinite(updated) &&
        Number.isFinite(submitted) &&
        Number.isFinite(lastViewed) &&
        updated > submitted &&
        updated > lastViewed
      );
    })
    .map((ticket) => ticket.ticketId);
};

// Count unread tickets
export const getUnreadSupportTicketCount = (
  tickets: SupportTicketUpdate[]
): number => getUnreadSupportTicketIds(tickets).length;

// Mark selected tickets as viewed
export const markSupportTicketsViewed = (
  tickets: SupportTicketUpdate[]
): void => {
  const records = getViewedRecords();

  tickets.forEach((ticket) => {
    records[ticket.ticketId] = ticket.updatedAt;
  });

  saveViewedRecords(records);
};
