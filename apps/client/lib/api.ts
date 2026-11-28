import type { Booking, Engagement, EventDetail, EventSeat, EventSummary, Sponsor, SponsorTier, Ticket, User, Venue, VenueDetail } from '@eventora/shared';

export interface OrganizerStats {
  events: number; upcoming: number; tickets_sold: number; tickets_total: number; revenue: number;
  daily: { day: string; tickets: number }[];
  checklist: { venues: number; events: number; published: number; shared: number };
}

export interface AdminActivity { at: string; kind: 'BOOKING' | 'EVENT_PUBLISHED' | 'ROLE_REQUEST' | 'SIGNUP'; actor: string; subject?: string | null; n?: number | null }

export interface DownloadAsset { name: string; size: number; url: string; published: string; version: string }
export interface DownloadInfo { windows: DownloadAsset | null; android: DownloadAsset | null; releases_page: string; unavailable?: boolean }

export interface SponsorInput { name: string; tier: SponsorTier; logo_url?: string; link_url?: string; sort_order?: number }
import { API_URL } from './config';
import type { GateEvent, GateScan } from '../hooks/useGate';
import type { GateSeatMap } from '../hooks/useGateMap';

let authToken: string | null = null;
export const setAuthToken = (t: string | null) => { authToken = t; };

export class ApiError extends Error {
  constructor(public status: number, message: string, public body?: any) {
    super(message);
  }
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  let res: Response;
  const url = `${API_URL}/api${path}`;
  // Never wait forever: give up after 15 s so the screen can show an error instead of a spinner.
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15000);
  try {
    res = await fetch(url, {
      ...init,
      signal: controller.signal,
      headers: {
        'Content-Type': 'application/json',
        ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
        ...init.headers,
      },
    });
  } catch (e) {
    console.warn('[api] request failed', init.method ?? 'GET', url, String(e));
    throw new ApiError(0, `Cannot reach the server at ${API_URL || 'this site'}. Check that the API is running.`);
  } finally {
    clearTimeout(timer);
  }
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(res.status, typeof body.error === 'string' ? body.error : 'Request failed', body);
  return body as T;
}

const json = (data: unknown) => ({ method: 'POST', body: JSON.stringify(data) });

export const api = {
  login: (email: string, password: string) =>
    request<{ user: User; token: string }>('/auth/login', json({ email, password })),
  googleAuth: (payload: { access_token?: string; id_token?: string }) =>
    request<{ user: User; token: string }>('/auth/google', json(payload)),
  register: (data: { name: string; email: string; password: string; phone?: string }) =>
    request<{ user: User; token: string }>('/auth/register', json(data)),
  events: (q = '', category?: string | null) =>
    request<EventSummary[]>(`/events?q=${encodeURIComponent(q)}${category ? `&category=${encodeURIComponent(category)}` : ''}`),
  event: (id: number) => request<EventDetail>(`/events/${id}`),
  venues: () => request<Venue[]>('/venues'),
  venue: (id: number) => request<VenueDetail>(`/venues/${id}`),
  seats: (eventId: number) => request<EventSeat[]>(`/events/${eventId}/seats`),
  hold: (event_id: number, event_seat_ids: number[]) =>
    request<Booking>('/bookings', json({ event_id, event_seat_ids })),
  boxOfficeSummary: () =>
    request<{
      events: EventSummary[];
      shift: { cash_total: number; card_total: number; orders_count: number; tickets_sold: number };
    }>('/bookings/box-office/summary'),
  boxOfficeSell: (data: {
    event_id: number;
    event_seat_ids: number[];
    customer_name: string;
    customer_email: string;
    customer_phone?: string;
    payment_method: 'CASH' | 'CARD';
    /** optional badge name per event_seat_id */
    attendee_names?: Record<number, string>;
  }) =>
    request<{ booking: Booking; customer: { name: string; email: string; phone: string }; tickets: Ticket[] }>(
      '/bookings/box-office',
      json(data),
    ),
  cancelBooking: (id: number) => request<{ ok: boolean }>(`/bookings/${id}/cancel`, { method: 'POST' }),
  checkout: (bookingId: number) =>
    request<{ mode: 'sandbox' | 'redirect'; checkout_url?: string }>(`/payments/${bookingId}/checkout`, { method: 'POST' }),
  /** Dev only (server rejects it unless PAYMENT_PROVIDER=sandbox). */
  sandboxPay: (bookingId: number, success: boolean) =>
    request<{ ok: boolean }>(`/payments/${bookingId}/sandbox-pay`, json({ success })),
  booking: (id: number) => request<Booking>(`/bookings/${id}`),
  myBookings: () => request<Booking[]>('/bookings/mine'),
  myTickets: () => request<Ticket[]>('/tickets/mine'),
  lookupTickets: (q = '', eventId?: number) =>
    request<(Ticket & { customer_name?: string; customer_email?: string; customer_phone?: string })[]>(
      `/tickets/lookup?q=${encodeURIComponent(q)}${eventId ? `&event_id=${eventId}` : ''}`,
    ),
  validateTicket: (qr_code: string, event_id?: number) =>
    request<{ valid: boolean; code?: string; event?: string; seat?: string; seat_type?: string; customer_name?: string; holder?: string; attendee_name?: string | null; ticket_id?: number; used_at?: string }>(
      '/tickets/validate',
      json({ qr_code, event_id }),
    ),
  // entry gate (staff)
  gateEvents: () => request<GateEvent[]>('/gate/events'),
  gateStats: (eventId: number) => request<{ sold: number; checked_in: number }>(`/gate/events/${eventId}/stats`),
  gateScans: (eventId: number) => request<GateScan[]>(`/gate/events/${eventId}/scans`),
  gateSeats: (eventId: number) => request<GateSeatMap>(`/gate/events/${eventId}/seats`),
  // organizer (FR13)
  organizerVenues: () => request<any[]>('/organizer/venues'),
  createVenue: (data: unknown) => request<any>('/organizer/venues', json(data)),
  updateVenue: (id: number, data: unknown) =>
    request<any>(`/organizer/venues/${id}`, { method: 'PATCH', body: JSON.stringify(data) }),
  myEvents: () => request<any[]>('/organizer/events'),
  createEvent: (data: unknown) => request<any>('/organizer/events', json(data)),
  updateEvent: (id: number, data: unknown) =>
    request<any>(`/organizer/events/${id}`, { method: 'PATCH', body: JSON.stringify(data) }),
  cancelEvent: (id: number) => request<{ ok: boolean }>(`/organizer/events/${id}/cancel`, { method: 'POST' }),
  organizerStats: () => request<OrganizerStats>('/organizer/stats'),
  markEventShared: (eventId: number) => request<{ ok: boolean }>(`/organizer/events/${eventId}/shared`, { method: 'POST' }),
  uploadImage: (data: string, kind: 'cover' | 'venue' = 'cover') => request<{ url: string }>('/organizer/uploads/image', json({ data, kind })),
  manageEvent: (id: number) => request<any>(`/organizer/events/${id}`),
  sponsors: (eventId: number) => request<{ sponsors: Sponsor[]; upload_enabled: boolean }>(`/organizer/events/${eventId}/sponsors`),
  addSponsor: (eventId: number, data: SponsorInput) => request<Sponsor>(`/organizer/events/${eventId}/sponsors`, json(data)),
  updateSponsor: (eventId: number, id: number, data: Partial<SponsorInput>) =>
    request<Sponsor>(`/organizer/events/${eventId}/sponsors/${id}`, { method: 'PATCH', body: JSON.stringify(data) }),
  deleteSponsor: (eventId: number, id: number) => request<{ ok: boolean }>(`/organizer/events/${eventId}/sponsors/${id}`, { method: 'DELETE' }),
  uploadSponsorLogo: (data: string) => request<{ url: string }>('/organizer/sponsor-logo', json({ data })),
  // account
  me: () => request<User>('/auth/me'),
  updateProfile: (data: { name?: string; phone?: string }) =>
    request<User>('/auth/me', { method: 'PATCH', body: JSON.stringify(data) }),
  changePassword: (current_password: string, new_password: string) =>
    request<{ ok: boolean }>('/auth/change-password', json({ current_password, new_password })),
  setAttendees: (bookingId: number, attendees: { event_seat_id: number; name: string }[]) =>
    request<{ ok: boolean }>(`/bookings/${bookingId}/attendees`, { method: 'PATCH', body: JSON.stringify({ attendees }) }),
  leaveFeedback: (ticketId: number, rating: number, comment: string) =>
    request<{ ticket_id: number; rating: number; comment: string | null }>(`/tickets/${ticketId}/feedback`, { method: 'PUT', body: JSON.stringify({ rating, comment }) }),
  downloads: () => request<DownloadInfo>('/downloads'),
  engage: (eventId: number) => request<Engagement>(`/events/${eventId}/engage`),
  createPoll: (eventId: number, question: string, options: string[]) =>
    request<{ poll_id: number }>(`/events/${eventId}/polls`, json({ question, options })),
  setPollStatus: (eventId: number, pollId: number, status: 'OPEN' | 'CLOSED') =>
    request<{ ok: boolean }>(`/events/${eventId}/polls/${pollId}`, { method: 'PATCH', body: JSON.stringify({ status }) }),
  deletePoll: (eventId: number, pollId: number) => request<{ ok: boolean }>(`/events/${eventId}/polls/${pollId}`, { method: 'DELETE' }),
  votePoll: (eventId: number, pollId: number, option_id: number) =>
    request<{ ok: boolean }>(`/events/${eventId}/polls/${pollId}/vote`, json({ option_id })),
  askQuestion: (eventId: number, body: string) => request<{ question_id: number }>(`/events/${eventId}/questions`, json({ body })),
  upvoteQuestion: (eventId: number, id: number) => request<{ upvoted: boolean }>(`/events/${eventId}/questions/${id}/upvote`, { method: 'POST' }),
  moderateQuestion: (eventId: number, id: number, data: { answered?: boolean; hidden?: boolean }) =>
    request<{ ok: boolean }>(`/events/${eventId}/questions/${id}`, { method: 'PATCH', body: JSON.stringify(data) }),
  deleteQuestion: (eventId: number, id: number) => request<{ ok: boolean }>(`/events/${eventId}/questions/${id}`, { method: 'DELETE' }),
  updateTicketName: (ticketId: number, attendee_name: string) =>
    request<{ ticket_id: number; attendee_name: string | null }>(`/tickets/${ticketId}`, { method: 'PATCH', body: JSON.stringify({ attendee_name }) }),
  forgotPassword: (email: string) => request<{ ok: boolean }>('/auth/forgot-password', json({ email })),
  resetPassword: (token: string, password: string) => request<{ ok: boolean }>('/auth/reset-password', json({ token, password })),
  resendVerification: () => request<{ ok: boolean; already_verified?: boolean }>('/auth/resend-verification', { method: 'POST' }),
  // roles: requests and invitations
  applyOrganizer: (message: string) => request<any>('/roles/requests', json({ message })),
  myRoleRequests: () => request<any[]>('/roles/requests/mine'),
  cancelRoleRequest: (id: number) => request<{ ok: boolean }>(`/roles/requests/${id}/cancel`, { method: 'POST' }),
  myInvitations: () => request<any[]>('/roles/invitations'),
  acceptInvitation: (id: number) => request<{ user: User; token: string }>(`/roles/invitations/${id}/accept`, { method: 'POST' }),
  declineInvitation: (id: number) => request<{ ok: boolean }>(`/roles/invitations/${id}/decline`, { method: 'POST' }),
  // organizer: staff team & payouts
  staffTeam: () => request<{ staff: any[]; invitations: any[] }>('/organizer/staff'),
  inviteStaff: (email: string, message: string) => request<any>('/organizer/staff/invitations', json({ email, message })),
  cancelStaffInvite: (id: number) => request<{ ok: boolean }>(`/organizer/staff/invitations/${id}/cancel`, { method: 'POST' }),
  removeStaff: (id: number) => request<{ ok: boolean }>(`/organizer/staff/${id}`, { method: 'DELETE' }),
  organizerPayouts: () => request<any>('/organizer/payouts'),
  // admin: role requests
  roleRequests: (status?: string) => request<any[]>(`/admin/role-requests${status ? `?status=${status}` : ''}`),
  approveRoleRequest: (id: number, note: string) => request<any>(`/admin/role-requests/${id}/approve`, json({ note })),
  rejectRoleRequest: (id: number, note: string) => request<any>(`/admin/role-requests/${id}/reject`, json({ note })),
  // admin (FR14)
  adminStats: (days = 14) => request<any>(`/admin/stats?days=${days}`),
  adminActivity: () => request<AdminActivity[]>('/admin/activity'),
  adminUsers: () => request<any[]>('/admin/users'),
  // `confirm: true` is sent only after the admin pressed Confirm in the dialog; the server refuses without it
  setRole: (id: number, role: string) =>
    request<any>(`/admin/users/${id}/role`, { method: 'PATCH', body: JSON.stringify({ role, confirm: true }) }),
  suspendUser: (id: number) => request<any>(`/admin/users/${id}/suspend`, json({ confirm: true })),
  unsuspendUser: (id: number) => request<any>(`/admin/users/${id}/unsuspend`, json({ confirm: true })),
  adminBookings: () => request<any[]>('/admin/bookings'),
  adminCancelBooking: (id: number) => request<{ ok: boolean }>(`/admin/bookings/${id}/cancel`, { method: 'POST' }),
  salesReport: (days?: number) => request<any[]>(`/admin/reports/sales${days ? `?days=${days}` : ''}`),
  adminPayouts: () => request<any>('/admin/payouts'),
  recordPayout: (data: { organizer_id: number; amount: number; method: string; reference?: string; note?: string }) =>
    request<any>('/admin/payouts', json(data)),
  // ai concierge
  aiChat: (message: string, history: { role: string; text: string }[] = []) =>
    request<{ reply: string; events: any[]; powered_by: string }>('/ai/chat', json({ message, history })),
};
