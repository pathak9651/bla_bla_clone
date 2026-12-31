import { API_URL } from "./config";

function authHeaders(token) {
  return { Authorization: `Bearer ${token}` };
}

async function parseResponse(response, fallback) {
  let payload;
  try {
    payload = await response.json();
  } catch (_error) {
    throw new Error(`Invalid response from server (${response.status})`);
  }
  if (!response.ok) {
    throw new Error(payload?.error || fallback);
  }
  return payload.data;
}

async function authPost(path, body) {
  const response = await fetch(`${API_URL}${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  return parseResponse(response, "Authentication request failed");
}

export function login(email, password) {
  return authPost("/auth/login", { email, password });
}

export function register(name, email, password, role, phone) {
  return authPost("/auth/register", { name, email, password, role, phone });
}

export function requestPasswordReset(email) {
  return authPost("/auth/forgot-password", { email });
}

export function resetPassword(email, otp, newPassword) {
  return authPost("/auth/reset-password", { email, otp, newPassword });
}

export async function getCurrentUser(token) {
  const response = await fetch(`${API_URL}/auth/me`, {
    headers: authHeaders(token),
  });
  const data = await parseResponse(response, "Unable to load current user");
  return data.user;
}

export async function changePassword(token, currentPassword, newPassword) {
  const response = await fetch(`${API_URL}/auth/password`, {
    method: "PATCH",
    headers: { ...authHeaders(token), "Content-Type": "application/json" },
    body: JSON.stringify({ currentPassword, newPassword }),
  });
  return parseResponse(response, "Unable to change password");
}

export async function fetchRides(token, filters = {}) {
  const params = new URLSearchParams();
  Object.entries(filters).forEach(([key, value]) => {
    if (value) {
      params.set(key, String(value));
    }
  });
  const response = await fetch(`${API_URL}/rides?${params.toString()}`, {
    headers: authHeaders(token),
  });
  return parseResponse(response, "Unable to search rides");
}

export async function fetchMyRides(token) {
  const response = await fetch(`${API_URL}/rides/mine`, {
    headers: authHeaders(token),
  });
  return parseResponse(response, "Unable to load your rides");
}

export async function bookRide(token, rideId, seats = 1) {
  const response = await fetch(`${API_URL}/rides/${rideId}/book`, {
    method: "POST",
    headers: { ...authHeaders(token), "Content-Type": "application/json" },
    body: JSON.stringify({ seats }),
  });
  return parseResponse(response, "Unable to book ride");
}

export async function cancelBooking(token, bookingId) {
  const response = await fetch(`${API_URL}/rides/bookings/${bookingId}/cancel`, {
    method: "PATCH",
    headers: authHeaders(token),
  });
  return parseResponse(response, "Unable to cancel booking");
}

export async function completeBooking(token, bookingId) {
  const response = await fetch(`${API_URL}/rides/bookings/${bookingId}/complete`, {
    method: "PATCH",
    headers: authHeaders(token),
  });
  return parseResponse(response, "Unable to complete ride");
}

export async function reviewRide(token, rideId, rating, comment = "") {
  const response = await fetch(`${API_URL}/rides/${rideId}/review`, {
    method: "POST",
    headers: { ...authHeaders(token), "Content-Type": "application/json" },
    body: JSON.stringify({ rating, comment }),
  });
  return parseResponse(response, "Unable to submit review");
}

export async function createRide(token, ride) {
  const response = await fetch(`${API_URL}/rides`, {
    method: "POST",
    headers: { ...authHeaders(token), "Content-Type": "application/json" },
    body: JSON.stringify(ride),
  });
  return parseResponse(response, "Unable to publish ride");
}

export async function fetchDriverRides(token) {
  const response = await fetch(`${API_URL}/rides/driver`, {
    headers: authHeaders(token),
  });
  return parseResponse(response, "Unable to load driver rides");
}

export async function fetchDriverBookings(token) {
  const response = await fetch(`${API_URL}/rides/driver/bookings`, {
    headers: authHeaders(token),
  });
  return parseResponse(response, "Unable to load booking requests");
}

export async function confirmBooking(token, bookingId, seats) {
  const response = await fetch(`${API_URL}/rides/bookings/${bookingId}/confirm`, {
    method: "PATCH",
    headers: { ...authHeaders(token), "Content-Type": "application/json" },
    body: JSON.stringify({ seats }),
  });
  return parseResponse(response, "Unable to confirm booking");
}

export async function fetchDriverVerification(token) {
  const response = await fetch(`${API_URL}/rides/driver/verification`, {
    headers: authHeaders(token),
  });
  return parseResponse(response, "Unable to load driver verification");
}

export async function fetchDriverProfile(token) {
  const response = await fetch(`${API_URL}/users/driver-profile`, {
    headers: authHeaders(token),
  });
  return parseResponse(response, "Unable to load driver documents");
}

export async function uploadDriverProfile(token, profile, files) {
  const formData = new FormData();
  Object.entries(profile).forEach(([key, value]) => {
    formData.append(key, value);
  });
  Object.entries(files).forEach(([key, file]) => {
    if (file) {
      formData.append(key, file);
    }
  });
  const response = await fetch(`${API_URL}/users/driver-profile`, {
    method: "POST",
    headers: authHeaders(token),
    body: formData,
  });
  return parseResponse(response, "Unable to submit driver documents");
}

export async function fetchUsers(token) {
  const response = await fetch(`${API_URL}/users`, {
    headers: authHeaders(token),
  });
  return parseResponse(response, "Unable to load users");
}

export async function createUser(token, user) {
  const response = await fetch(`${API_URL}/users`, {
    method: "POST",
    headers: { ...authHeaders(token), "Content-Type": "application/json" },
    body: JSON.stringify(user),
  });
  return parseResponse(response, "Unable to create user");
}

export async function deleteUser(token, userId) {
  const response = await fetch(`${API_URL}/users/${userId}`, {
    method: "DELETE",
    headers: authHeaders(token),
  });
  return parseResponse(response, "Unable to delete user");
}

export async function approveDriver(token, userId) {
  const response = await fetch(`${API_URL}/users/${userId}/driver-approval`, {
    method: "PATCH",
    headers: authHeaders(token),
  });
  return parseResponse(response, "Unable to approve driver");
}

export async function fetchDriverDocumentReviews(token) {
  const response = await fetch(`${API_URL}/users/driver-documents`, {
    headers: authHeaders(token),
  });
  return parseResponse(response, "Unable to load driver documents");
}

export async function reviewDriverDocument(token, documentId, status, rejectionReason = "") {
  const response = await fetch(`${API_URL}/users/driver-documents/${documentId}/review`, {
    method: "PATCH",
    headers: { ...authHeaders(token), "Content-Type": "application/json" },
    body: JSON.stringify({ status, rejectionReason }),
  });
  return parseResponse(response, "Unable to review driver document");
}

export async function approveDriverDocuments(token, driverId) {
  const response = await fetch(`${API_URL}/users/${driverId}/driver-documents/approve`, {
    method: "PATCH",
    headers: authHeaders(token),
  });
  return parseResponse(response, "Unable to approve driver documents");
}

export async function fetchDriverDocumentPreview(token, documentId, mimeType) {
  const response = await fetch(`${API_URL}/users/driver-documents/${documentId}/preview`, {
    headers: authHeaders(token),
  });
  const data = await parseResponse(response, "Unable to load document preview");
  if (!data?.base64) {
    throw new Error("The document has no stored data");
  }
  return `data:${data.mimeType || mimeType};base64,${data.base64}`;
}

export async function fetchRideAudit(token) {
  const response = await fetch(`${API_URL}/users/ride-audit`, {
    headers: authHeaders(token),
  });
  return parseResponse(response, "Unable to load ride audit");
}

export async function fetchRideReports(token) {
  const response = await fetch(`${API_URL}/users/reports`, {
    headers: authHeaders(token),
  });
  return parseResponse(response, "Unable to load reports");
}

export async function fetchProfilePicture(token) {
  const response = await fetch(`${API_URL}/users/profile-picture`, {
    headers: authHeaders(token),
  });
  return parseResponse(response, "Unable to load profile picture");
}

export async function uploadProfilePicture(token, file) {
  const formData = new FormData();
  formData.append("profile_image", file);
  const response = await fetch(`${API_URL}/users/profile-picture`, {
    method: "POST",
    headers: authHeaders(token),
    body: formData,
  });
  return parseResponse(response, "Unable to save profile picture");
}

export async function fetchNotifications(token) {
  const response = await fetch(`${API_URL}/notifications`, {
    headers: authHeaders(token),
  });
  return parseResponse(response, "Unable to load notifications");
}

export async function markNotificationRead(token, notificationId) {
  const response = await fetch(`${API_URL}/notifications/${notificationId}/read`, {
    method: "PATCH",
    headers: authHeaders(token),
  });
  return parseResponse(response, "Unable to update notification");
}

export async function markAllNotificationsRead(token) {
  const response = await fetch(`${API_URL}/notifications/read-all`, {
    method: "PATCH",
    headers: authHeaders(token),
  });
  return parseResponse(response, "Unable to update notifications");
}

export async function fetchChatConversations(token) {
  const response = await fetch(`${API_URL}/chat/conversations`, {
    headers: authHeaders(token),
  });
  return parseResponse(response, "Unable to load conversations");
}

export async function fetchChatMessages(token, conversationId) {
  const response = await fetch(`${API_URL}/chat/conversations/${conversationId}/messages`, {
    headers: authHeaders(token),
  });
  return parseResponse(response, "Unable to load chat messages");
}

export async function sendChatMessage(token, conversationId, message) {
  const response = await fetch(`${API_URL}/chat/conversations/${conversationId}/messages`, {
    method: "POST",
    headers: { ...authHeaders(token), "Content-Type": "application/json" },
    body: JSON.stringify({ message }),
  });
  return parseResponse(response, "Unable to send chat message");
}

export async function fetchRideChatRooms(token) {
  const response = await fetch(`${API_URL}/ride-chats`, {
    headers: authHeaders(token),
  });
  return parseResponse(response, "Unable to load ride chat rooms");
}

export async function discoverRideChatRooms(token) {
  const response = await fetch(`${API_URL}/ride-chats/discover`, {
    headers: authHeaders(token),
  });
  return parseResponse(response, "Unable to discover ride chat rooms");
}

export async function joinRideChatRoom(token, roomId) {
  const response = await fetch(`${API_URL}/ride-chats/${roomId}/join`, {
    method: "POST",
    headers: authHeaders(token),
  });
  return parseResponse(response, "Unable to join ride chat room");
}

export async function fetchRideChatMessages(token, roomId) {
  const response = await fetch(`${API_URL}/ride-chats/${roomId}/messages`, {
    headers: authHeaders(token),
  });
  return parseResponse(response, "Unable to load ride chat messages");
}

export async function sendRideChatMessage(token, roomId, message) {
  const response = await fetch(`${API_URL}/ride-chats/${roomId}/messages`, {
    method: "POST",
    headers: { ...authHeaders(token), "Content-Type": "application/json" },
    body: JSON.stringify({ message }),
  });
  return parseResponse(response, "Unable to send ride chat message");
}

export async function fetchSupportConversations(token) {
  const response = await fetch(`${API_URL}/support/conversations`, {
    headers: authHeaders(token),
  });
  return parseResponse(response, "Unable to load support conversations");
}

export async function fetchSupportMessages(token, conversationId) {
  const response = await fetch(`${API_URL}/support/conversations/${conversationId}/messages`, {
    headers: authHeaders(token),
  });
  return parseResponse(response, "Unable to load support messages");
}

export async function sendSupportMessage(token, conversationId, message) {
  const response = await fetch(`${API_URL}/support/conversations/${conversationId}/messages`, {
    method: "POST",
    headers: { ...authHeaders(token), "Content-Type": "application/json" },
    body: JSON.stringify({ message }),
  });
  return parseResponse(response, "Unable to send support message");
}

export async function fetchScheduledAvailability(token, params = {}) {
  const search = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== "") {
      search.set(key, String(value));
    }
  });
  const response = await fetch(`${API_URL}/scheduled-rides/availability?${search.toString()}`, {
    headers: authHeaders(token),
  });
  return parseResponse(response, "Unable to check scheduling availability");
}

export async function createScheduledRide(token, payload) {
  const response = await fetch(`${API_URL}/scheduled-rides`, {
    method: "POST",
    headers: { ...authHeaders(token), "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  return parseResponse(response, "Unable to schedule ride");
}

export async function fetchScheduledRides(token, scope = "all") {
  const response = await fetch(`${API_URL}/scheduled-rides?scope=${encodeURIComponent(scope)}`, {
    headers: authHeaders(token),
  });
  return parseResponse(response, "Unable to load scheduled rides");
}

export async function fetchScheduledRideDetails(token, rideId) {
  const response = await fetch(`${API_URL}/scheduled-rides/${rideId}`, {
    headers: authHeaders(token),
  });
  return parseResponse(response, "Unable to load scheduled ride details");
}

export async function updateScheduledRide(token, rideId, payload) {
  const response = await fetch(`${API_URL}/scheduled-rides/${rideId}`, {
    method: "PATCH",
    headers: { ...authHeaders(token), "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  return parseResponse(response, "Unable to update scheduled ride");
}

export async function cancelScheduledRide(token, rideId, reason = "") {
  const response = await fetch(`${API_URL}/scheduled-rides/${rideId}/cancel`, {
    method: "PATCH",
    headers: { ...authHeaders(token), "Content-Type": "application/json" },
    body: JSON.stringify({ reason }),
  });
  return parseResponse(response, "Unable to cancel scheduled ride");
}

export async function acceptScheduledRide(token, rideId) {
  const response = await fetch(`${API_URL}/scheduled-rides/${rideId}/accept`, {
    method: "PATCH",
    headers: authHeaders(token),
  });
  return parseResponse(response, "Unable to accept scheduled ride");
}

export async function rejectScheduledRide(token, rideId) {
  const response = await fetch(`${API_URL}/scheduled-rides/${rideId}/reject`, {
    method: "PATCH",
    headers: authHeaders(token),
  });
  return parseResponse(response, "Unable to reject scheduled ride");
}

export async function updateScheduledRideStatus(token, rideId, status) {
  const response = await fetch(`${API_URL}/scheduled-rides/${rideId}/status`, {
    method: "PATCH",
    headers: { ...authHeaders(token), "Content-Type": "application/json" },
    body: JSON.stringify({ status }),
  });
  return parseResponse(response, "Unable to update ride status");
}

export async function updateDriverAvailability(token, payload) {
  const response = await fetch(`${API_URL}/scheduled-rides/driver/availability`, {
    method: "PATCH",
    headers: { ...authHeaders(token), "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  return parseResponse(response, "Unable to update driver availability");
}

export async function createSharedInvite(token, rideId, payload = {}) {
  const response = await fetch(`${API_URL}/shared-rides/${rideId}/invite`, {
    method: "POST",
    headers: { ...authHeaders(token), "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  return parseResponse(response, "Unable to create invite link");
}

export async function fetchInvitePreview(code) {
  const response = await fetch(`${API_URL}/shared-rides/invite/${encodeURIComponent(code)}`);
  return parseResponse(response, "Invite link is invalid or expired");
}

export async function joinSharedInvite(token, code, payload) {
  const response = await fetch(`${API_URL}/shared-rides/invite/${encodeURIComponent(code)}/join`, {
    method: "POST",
    headers: { ...authHeaders(token), "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  return parseResponse(response, "Unable to join shared ride");
}

export async function fetchSharedRideDetails(token, rideId) {
  const response = await fetch(`${API_URL}/shared-rides/${rideId}`, {
    headers: authHeaders(token),
  });
  return parseResponse(response, "Unable to load shared ride details");
}

export async function confirmSharedMemberShare(token, rideId, memberId) {
  const response = await fetch(`${API_URL}/shared-rides/${rideId}/members/${memberId}/confirm`, {
    method: "PATCH",
    headers: authHeaders(token),
  });
  return parseResponse(response, "Unable to confirm share");
}

export async function cancelSharedMember(token, rideId, memberId) {
  const response = await fetch(`${API_URL}/shared-rides/${rideId}/members/${memberId}/cancel`, {
    method: "PATCH",
    headers: authHeaders(token),
  });
  return parseResponse(response, "Unable to cancel member");
}

export async function verifyBoardingOtp(token, rideId, memberId, otp) {
  const response = await fetch(`${API_URL}/shared-rides/${rideId}/members/${memberId}/verify-otp`, {
    method: "POST",
    headers: { ...authHeaders(token), "Content-Type": "application/json" },
    body: JSON.stringify({ otp }),
  });
  return parseResponse(response, "OTP verification failed");
}

export async function markMemberNoShow(token, rideId, memberId) {
  const response = await fetch(`${API_URL}/shared-rides/${rideId}/members/${memberId}/no-show`, {
    method: "PATCH",
    headers: authHeaders(token),
  });
  return parseResponse(response, "Unable to mark no-show");
}

export async function paySharedMemberShare(token, rideId, memberId, method) {
  const response = await fetch(`${API_URL}/shared-rides/${rideId}/members/${memberId}/pay`, {
    method: "POST",
    headers: { ...authHeaders(token), "Content-Type": "application/json" },
    body: JSON.stringify({ method }),
  });
  return parseResponse(response, "Payment failed");
}

export async function reconfirmScheduledRide(token, rideId) {
  const response = await fetch(`${API_URL}/shared-rides/${rideId}/reconfirm`, {
    method: "POST",
    headers: authHeaders(token),
  });
  return parseResponse(response, "Unable to reconfirm ride");
}

export async function createRecurrence(token, payload) {
  const response = await fetch(`${API_URL}/shared-rides/recurrences`, {
    method: "POST",
    headers: { ...authHeaders(token), "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  return parseResponse(response, "Unable to create recurring ride");
}

export async function updateSafetyProfile(token, gender) {
  const response = await fetch(`${API_URL}/safety/profile`, {
    method: "PATCH",
    headers: { ...authHeaders(token), "Content-Type": "application/json" },
    body: JSON.stringify({ gender }),
  });
  return parseResponse(response, "Unable to update safety profile");
}

export async function fetchEmergencyContacts(token) {
  const response = await fetch(`${API_URL}/safety/contacts`, {
    headers: authHeaders(token),
  });
  return parseResponse(response, "Unable to load emergency contacts");
}

export async function addEmergencyContact(token, payload) {
  const response = await fetch(`${API_URL}/safety/contacts`, {
    method: "POST",
    headers: { ...authHeaders(token), "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  return parseResponse(response, "Unable to save contact");
}

export async function deleteEmergencyContact(token, contactId) {
  const response = await fetch(`${API_URL}/safety/contacts/${contactId}`, {
    method: "DELETE",
    headers: authHeaders(token),
  });
  return parseResponse(response, "Unable to delete contact");
}

export async function triggerSosAlert(token, payload = {}) {
  const response = await fetch(`${API_URL}/safety/sos`, {
    method: "POST",
    headers: { ...authHeaders(token), "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  return parseResponse(response, "Unable to send SOS alert");
}

export async function fetchSosAlerts(token) {
  const response = await fetch(`${API_URL}/safety/sos`, {
    headers: authHeaders(token),
  });
  return parseResponse(response, "Unable to load SOS alerts");
}

export async function updateSosAlert(token, alertId, status) {
  const response = await fetch(`${API_URL}/safety/sos/${alertId}`, {
    method: "PATCH",
    headers: { ...authHeaders(token), "Content-Type": "application/json" },
    body: JSON.stringify({ status }),
  });
  return parseResponse(response, "Unable to update SOS alert");
}

export async function createTripShareLink(token, scheduledRideId) {
  const response = await fetch(`${API_URL}/safety/share-link`, {
    method: "POST",
    headers: { ...authHeaders(token), "Content-Type": "application/json" },
    body: JSON.stringify({ scheduledRideId }),
  });
  return parseResponse(response, "Unable to create live tracking link");
}

export async function fetchTrackedTrip(trackToken) {
  const response = await fetch(`${API_URL}/safety/track/${encodeURIComponent(trackToken)}`);
  return parseResponse(response, "Tracking link is invalid or expired");
}
