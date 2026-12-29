
export interface SupportTicketUpdate {
  ticketId: string;
  submittedAt: string;
  updatedAt: string;
  adminReplyCount?: number;
}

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

export const getUnreadSupportTicketIds = (
  tickets: SupportTicketUpdate[]
): string[] => {
  const records = getViewedRecords();

  return tickets
    .filter((ticket) => {
      // Prefer the actual unread Admin reply count from the backend.
      if (typeof ticket.adminReplyCount === "number") {
        return ticket.adminReplyCount > 0;
      }

      // Fallback for older support pages.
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

export const getUnreadSupportTicketCount = (
  tickets: SupportTicketUpdate[]
): number => getUnreadSupportTicketIds(tickets).length;

export const markSupportTicketsViewed = (
  tickets: SupportTicketUpdate[]
): void => {
  const records = getViewedRecords();

  tickets.forEach((ticket) => {
    records[ticket.ticketId] = ticket.updatedAt;
  });

  saveViewedRecords(records);
};
