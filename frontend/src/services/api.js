import { API_URL } from "../constants/config";

export function getDriverDocumentUrl(documentId) {
  return `${API_URL}/users/driver-documents/${documentId}/file`;
}

export async function fetchDriverDocumentPreview(token, documentId, mimeType) {
  const response = await fetch(`${API_URL}/users/driver-documents/${documentId}/preview`, {
    headers: authHeaders(token),
  });
  if (!response.ok) {
    throw new Error(`Unable to load document preview (${response.status})`);
  }
  const payload = await response.json();
  if (!payload.data?.base64) {
    throw new Error("The document has no stored data");
  }
  return `data:${payload.data.mimeType || mimeType};base64,${payload.data.base64}`;
}

function authHeaders(token) {
  return { Authorization: `Bearer ${token}` };
}

async function parseResponse(response, fallback) {
  const payload = await response.json();
  if (!response.ok) {
    throw new Error(payload.error || fallback);
  }
  return payload.data;
}

export async function fetchUsers(token) {
  const response = await fetch(`${API_URL}/users`, { headers: authHeaders(token) });
  return parseResponse(response, "Unable to load users");
}

export async function fetchProfilePicture(token) {
  const response = await fetch(`${API_URL}/users/profile-picture`, {
    headers: authHeaders(token),
  });
  return parseResponse(response, "Unable to load profile picture");
}

export async function uploadProfilePicture(token, file) {
  if (!file?.uri) {
    throw new Error("A profile image is required");
  }

  const extension = file.name?.split(".").pop()?.toLowerCase() || "jpg";
  const mimeType = file.mimeType || (extension === "png" ? "image/png" : "image/jpeg");
  const formData = new FormData();
  formData.append("profile_image", {
    uri: file.uri,
    name: file.name || `profile-image.${extension}`,
    type: mimeType,
  });
  return new Promise((resolve, reject) => {
    const request = new XMLHttpRequest();
    request.open("POST", `${API_URL}/users/profile-picture`);
    request.setRequestHeader("Authorization", `Bearer ${token}`);
    request.onload = () => {
      let payload;
      try {
        payload = JSON.parse(request.responseText);
      } catch (_error) {
        reject(new Error("The server returned an invalid profile image response"));
        return;
      }
      if (request.status < 200 || request.status >= 300) {
        reject(new Error(payload.error || "Unable to save profile picture"));
        return;
      }
      resolve(payload.data);
    };
    request.onerror = () => reject(new Error("Unable to connect to the server"));
    request.ontimeout = () => reject(new Error("The profile image upload timed out"));
    request.timeout = 120000;
    request.send(formData);
  });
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

export async function fetchNotifications(token) {
  const response = await fetch(`${API_URL}/notifications`, { headers: authHeaders(token) });
  return parseResponse(response, "Unable to load notifications");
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
  const response = await fetch(`${API_URL}/ride-chats`, { headers: authHeaders(token) });
  return parseResponse(response, "Unable to load ride chat rooms");
}

export async function discoverRideChatRooms(token) {
  const response = await fetch(`${API_URL}/ride-chats/discover`, { headers: authHeaders(token) });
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

export async function deleteUser(token, userId) {
  const response = await fetch(`${API_URL}/users/${userId}`, {
    method: "DELETE",
    headers: authHeaders(token),
  });
  return parseResponse(response, "Unable to delete user");
}

export async function fetchRides(token, filters = {}) {
  const params = new URLSearchParams();
  Object.entries(filters).forEach(([key, value]) => {
    if (value) params.set(key, value);
  });
  const response = await fetch(`${API_URL}/rides?${params.toString()}`, {
    headers: authHeaders(token),
  });
  return parseResponse(response, "Unable to search rides");
}

export async function fetchMyRides(token) {
  const response = await fetch(`${API_URL}/rides/mine`, { headers: authHeaders(token) });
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

export async function fetchDriverRides(token) {
  const response = await fetch(`${API_URL}/rides/driver`, { headers: authHeaders(token) });
  return parseResponse(response, "Unable to load driver rides");
}

export async function createRide(token, ride) {
  const response = await fetch(`${API_URL}/rides`, {
    method: "POST",
    headers: { ...authHeaders(token), "Content-Type": "application/json" },
    body: JSON.stringify(ride),
  });
  return parseResponse(response, "Unable to publish ride");
}

export async function approveDriver(token, userId) {
  const response = await fetch(`${API_URL}/users/${userId}/driver-approval`, {
    method: "PATCH",
    headers: authHeaders(token),
  });
  return parseResponse(response, "Unable to approve driver");
}

export async function fetchDriverVerification(token) {
  const response = await fetch(`${API_URL}/rides/driver/verification`, {
    headers: authHeaders(token),
  });
  return parseResponse(response, "Unable to load driver verification");
}

export async function fetchDriverDocuments(token) {
  const response = await fetch(`${API_URL}/users/driver-profile`, {
    headers: authHeaders(token),
  });
  return parseResponse(response, "Unable to load driver documents");
}

export async function uploadDriverDocuments(token, profile, documents) {
  const formData = new FormData();
  Object.entries(profile).forEach(([key, value]) => formData.append(key, value));
  Object.entries(documents)
    .filter(([, file]) => !file.serverFile)
    .forEach(([key, file]) => {
    const extension = file.name?.split(".").pop()?.toLowerCase();
    const mimeType = file.mimeType || (
      extension === "pdf"
        ? "application/pdf"
        : extension === "png"
          ? "image/png"
          : "image/jpeg"
    );
    formData.append(key, {
      uri: file.uri,
      name: file.name || `${key}.${extension || "jpg"}`,
      type: mimeType,
      });
  });
  const payload = await new Promise((resolve, reject) => {
    const request = new XMLHttpRequest();
    request.open("POST", `${API_URL}/users/driver-profile`);
    request.setRequestHeader("Authorization", "Bearer " + token);
    request.onload = () => {
      let responsePayload;
      try {
        responsePayload = JSON.parse(request.responseText);
      } catch (_error) {
        reject(new Error("The server returned an invalid upload response"));
        return;
      }
      if (request.status < 200 || request.status >= 300) {
        reject(new Error(responsePayload.error || "Unable to submit driver documents"));
        return;
      }
      resolve(responsePayload.data);
    };
    request.onerror = () => reject(new Error("Unable to connect to the server"));
    request.ontimeout = () => reject(new Error("The document upload timed out"));
    request.timeout = 120000;
    request.send(formData);
  });
  return payload;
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

export async function reviewRide(token, rideId, rating, comment = "") {
  const response = await fetch(`${API_URL}/rides/${rideId}/review`, {
    method: "POST",
    headers: { ...authHeaders(token), "Content-Type": "application/json" },
    body: JSON.stringify({ rating, comment }),
  });
  return parseResponse(response, "Unable to submit review");
}
