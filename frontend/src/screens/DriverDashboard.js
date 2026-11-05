import { MaterialCommunityIcons } from "@expo/vector-icons";
import * as ImagePicker from "expo-image-picker";
import * as Location from "expo-location";
import { useEffect, useState } from "react";
import {
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { theme } from "../constants/theme";
import { DashboardBottomNav, DashboardHeader } from "../components/DashboardChrome";
import SupportCenter from "../components/SupportCenter";
import PreferencesPanel from "../components/PreferencesPanel";
import SecurityCenter from "../components/SecurityCenter";
import TermsCenter from "../components/TermsCenter";
import { useTranslation } from "../constants/i18n";
import ChatCenter from "../components/ChatCenter";
import {
  confirmBooking,
  createRide,
  fetchDriverBookings,
  fetchDriverDocuments,
  fetchDriverDocumentPreview,
  fetchDriverRides,
  fetchDriverVerification,
  uploadDriverDocuments,
} from "../services/api";

const navigationItems = [
  { icon: "home-variant-outline", label: "Home", value: "home" },
  { icon: "car-multiple", label: "My rides", value: "rides" },
  { icon: "inbox-outline", label: "Chat", value: "chat" },
  { icon: "account-circle-outline", label: "Profile", value: "profile" },
];

export default function DriverDashboard({ language = "en", onLanguageChange, onSignOut, token, user }) {
  const t = useTranslation(language);
  const [activeTab, setActiveTab] = useState("home");
  const [supportOpenSignal, setSupportOpenSignal] = useState(0);
  const [origin, setOrigin] = useState("");
  const [destination, setDestination] = useState("");
  const [departureDate, setDepartureDate] = useState("");
  const [departureClock, setDepartureClock] = useState("");
  const [availableSeats, setAvailableSeats] = useState("1");
  const [price, setPrice] = useState("0");
  const [rides, setRides] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [verification, setVerification] = useState(null);
  const [bookingRequests, setBookingRequests] = useState([]);
  const [lockingSeats, setLockingSeats] = useState({});
  const [locationLoading, setLocationLoading] = useState(false);
  const [locationError, setLocationError] = useState("");
  const [destinationFocused, setDestinationFocused] = useState(false);
  const [destinationLoading, setDestinationLoading] = useState(false);
  const [destinationSuggestions, setDestinationSuggestions] = useState([]);
  const [destinationSearchError, setDestinationSearchError] = useState("");
  const [driverProfile, setDriverProfile] = useState({
    vehicleMake: "",
    vehicleModel: "",
    vehicleNumber: "",
    address: "",
    city: "",
  });
  const [driverDocuments, setDriverDocuments] = useState({});
  const [documentFiles, setDocumentFiles] = useState({});
  const [documentLoading, setDocumentLoading] = useState(false);
  const [luggage, setLuggage] = useState("0");
  const displayName = typeof user?.name === "string" && user.name.trim() ? user.name.trim() : "Driver";

  async function useCurrentLocation() {
    setLocationError("");
    setLocationLoading(true);
    try {
      const permission = await Location.requestForegroundPermissionsAsync();
      if (permission.status !== "granted") {
        setLocationError("Location permission is needed to use your current position.");
        return;
      }
      const current = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.Balanced,
      });
      const addresses = await Location.reverseGeocodeAsync({
        latitude: current.coords.latitude,
        longitude: current.coords.longitude,
      });
      const address = addresses[0];
      const label = address
        ? [address.name, address.street, address.city || address.subregion, address.region]
            .filter(Boolean)
            .filter((value, index, values) => values.indexOf(value) === index)
            .join(", ")
        : "";
      if (!label) {
        setLocationError("Could not find a readable address for your location.");
        return;
      }
      setOrigin(label);
    } catch (requestError) {
      setLocationError("Unable to read your location. Check your GPS and try again.");
    } finally {
      setLocationLoading(false);
    }
  }

  async function loadRides() {
    setLoading(true);
    try {
      setRides(await fetchDriverRides(token));
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setLoading(false);
    }
  }

  async function loadBookingRequests() {
    try {
      setBookingRequests(await fetchDriverBookings(token));
    } catch (requestError) {
      setError(requestError.message);
    }
  }

  useEffect(() => {
    fetchDriverVerification(token)
      .then(setVerification)
      .catch((requestError) => setError(requestError.message));
  }, [token]);

  useEffect(() => {
    fetchDriverDocuments(token)
      .then((data) => {
        setDriverProfile({
          vehicleMake: data.profile.vehicle_make || "",
          vehicleModel: data.profile.vehicle_model || "",
          vehicleNumber: data.profile.vehicle_number || "",
          address: data.profile.address || "",
          city: data.profile.city || "",
        });
        const documents = Object.fromEntries(data.documents.map((item) => [item.document_type, item]));
        setDriverDocuments(documents);
        const profileImage = documents.profile_image;
        if (profileImage?.id && profileImage.mime_type?.startsWith("image/")) {
          fetchDriverDocumentPreview(token, profileImage.id, profileImage.mime_type)
            .then((uri) => {
              setDocumentFiles((current) => ({
                ...current,
                profile_image: {
                  name: profileImage.original_name,
                  mimeType: profileImage.mime_type,
                  uri,
                  serverFile: true,
                },
              }));
            })
            .catch((requestError) => setError(requestError.message));
        }
      })
      .catch((requestError) => setError(requestError.message));
  }, [token]);

  useEffect(() => {
    if (activeTab === "rides" || activeTab === "home") {
      loadRides();
      loadBookingRequests();
    }
  }, [activeTab]);


  useEffect(() => {
    const query = destination.trim();
    if (!destinationFocused || query.length < 3) {
      setDestinationSuggestions([]);
      setDestinationLoading(false);
      setDestinationSearchError("");
      return undefined;
    }

    const controller = new AbortController();
    const timeout = setTimeout(async () => {
      setDestinationLoading(true);
      setDestinationSearchError("");
      try {
        const response = await fetch(
          `https://nominatim.openstreetmap.org/search?format=jsonv2&addressdetails=1&limit=5&countrycodes=in&accept-language=en&q=${encodeURIComponent(query)}`,
          {
            headers: {
              Accept: "application/json",
              "Accept-Language": "en",
              "User-Agent": "RideGo/1.0 (carpooling mobile application)",
            },
            signal: controller.signal,
          }
        );
        if (!response.ok) {
          throw new Error("Destination search failed");
        }
        const results = await response.json();
        setDestinationSuggestions(
          results.filter((result) => result.address?.country_code === "in")
        );
      } catch (requestError) {
        if (requestError.name !== "AbortError") {
          setDestinationSuggestions([]);
          setDestinationSearchError(
            "Location suggestions are unavailable. Check your internet connection and try again."
          );
        }
      } finally {
        setDestinationLoading(false);
      }
    }, 500);

    return () => {
      clearTimeout(timeout);
      controller.abort();
    };
  }, [destination, destinationFocused]);

  async function approveBooking(booking) {
    setError("");
    const seats = Number(lockingSeats[booking.booking_id] || booking.seats);
    if (!Number.isInteger(seats) || seats < 1 || seats > booking.seats) {
      setError(`Lock between 1 and ${booking.seats} seats for this request.`);
      return;
    }
    try {
      await confirmBooking(token, booking.booking_id, seats);
      await Promise.all([loadRides(), loadBookingRequests()]);
    } catch (requestError) {
      setError(requestError.message);
    }
  }

  async function pickDocument(type) {
    try {
      const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!permission.granted) {
        setError("Media library permission is required to choose a document image.");
        return;
      }
      const result = await ImagePicker.launchImageLibraryAsync({
        allowsEditing: type === "profile_image",
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        quality: 0.85,
      });
      if (!result.canceled && result.assets?.[0]) {
        const asset = result.assets[0];
        setError("");
        setDocumentFiles((current) => ({
          ...current,
          [type]: {
            name: asset.fileName || `${type}.jpg`,
            mimeType: asset.mimeType || "image/jpeg",
            uri: asset.uri,
          },
        }));
      }
    } catch (requestError) {
      setError("Unable to select the document image. Please try again.");
    }
  }

  async function submitDriverDocuments() {
    setError("");
    setSuccess("");
    const required = ["profile_image", "driving_license", "vehicle_document", "insurance_document"];
    const missing = required.filter((type) => !documentFiles[type]);
    if (missing.length) {
      setError("Select all four required documents before submitting.");
      return;
    }
    setDocumentLoading(true);
    try {
      await uploadDriverDocuments(token, driverProfile, documentFiles);
      setSuccess("Documents submitted. Admin review is required before approval.");
      const data = await fetchDriverDocuments(token);
      const documents = Object.fromEntries(data.documents.map((item) => [item.document_type, item]));
      setDriverDocuments(documents);
      if (documents.profile_image?.id && documents.profile_image.mime_type?.startsWith("image/")) {
        const profileImageUri = await fetchDriverDocumentPreview(
          token,
          documents.profile_image.id,
          documents.profile_image.mime_type
        );
        setDocumentFiles((current) => ({
          ...current,
          profile_image: {
            name: documents.profile_image.original_name,
            mimeType: documents.profile_image.mime_type,
            uri: profileImageUri,
            serverFile: true,
          },
        }));
      }
      await fetchDriverVerification(token).then(setVerification);
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setDocumentLoading(false);
    }
  }

  async function publishRide() {
    setError("");
    setSuccess("");
    const dateParts = departureDate.trim().match(/^(\d{2})-(\d{2})-(\d{4})$/);
    const timeParts = departureClock.trim().match(/^(\d{2}):(\d{2})$/);
    const day = dateParts ? Number(dateParts[1]) : 0;
    const month = dateParts ? Number(dateParts[2]) : 0;
    const year = dateParts ? Number(dateParts[3]) : 0;
    const hours = timeParts ? Number(timeParts[1]) : -1;
    const minutes = timeParts ? Number(timeParts[2]) : -1;
    const date = dateParts ? new Date(year, month - 1, day) : null;
    if (
      !dateParts ||
      !timeParts ||
      !date ||
      date.getFullYear() !== year ||
      date.getMonth() !== month - 1 ||
      date.getDate() !== day ||
      hours > 23 ||
      minutes > 59
    ) {
      setError("Enter departure date as DD-MM-YYYY and time as HH:MM.");
      return;
    }
    setLoading(true);
    try {
      await createRide(token, {
        origin: origin.trim(),
        destination: destination.trim(),
        departureTime: `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}T${departureClock.trim()}:00`,
        availableSeats: Number(availableSeats),
        price: Number(price),
      });
      setOrigin("");
      setDestination("");
      setDepartureDate("");
      setDepartureClock("");
      setAvailableSeats("1");
      setPrice("0");
      setSuccess("Ride published successfully.");
      await loadRides();
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setLoading(false);
    }
  }

  function renderContent() {
    if (activeTab === "rides") {
      const upcoming = rides.filter((ride) => new Date(ride.departure_time) >= new Date());
      const history = rides.filter((ride) => new Date(ride.departure_time) < new Date());
      if (verification && !verification.approved) {
        return (
          <View>
            <View style={styles.pendingCard}>
              <View style={styles.pendingIcon}>
                <MaterialCommunityIcons color="#b54708" name="clock-outline" size={34} />
              </View>
              <Text style={styles.pendingTitle}>Approval required</Text>
              <Text style={styles.pendingText}>
                Your driver account is under review. An admin must approve your account before you can publish rides.
              </Text>
              <View style={styles.pendingBadge}>
                <Text style={styles.pendingBadgeText}>Pending admin approval</Text>
              </View>
            </View>
            <Text style={styles.sectionTitle}>What happens next?</Text>
            <View style={styles.detailsCard}>
              <DetailRow icon="file-search-outline" label="Application review" value="Admin verification in progress" />
              <DetailRow icon="bell-outline" label="Approval update" value="You can sign in again to check status" />
            </View>
          </View>
        );
      }

      return (
        <View>
          <Text style={styles.sectionTitle}>Scheduled rides</Text>
          {loading ? <Text style={styles.mutedText}>Loading your rides...</Text> : null}
          {!loading && !upcoming.length ? (
            <Text style={styles.mutedText}>No scheduled rides yet. Publish one from Home.</Text>
          ) : null}
          {upcoming.map((ride) => (
            <DriverRideCard
              key={ride.id}
              ride={ride}
            />
          ))}
          <Text style={styles.sectionTitle}>Ride history</Text>
          {!loading && !history.length ? (
            <Text style={styles.mutedText}>Completed and past rides will appear here.</Text>
          ) : null}
          {history.map((ride) => <DriverRideCard history key={ride.id} ride={ride} />)}
        </View>
      );
    }

    if (activeTab === "profile") {
      return (
        <View>
          <View style={styles.profileHero}>
            <Pressable
              accessibilityLabel="Upload profile image"
              onPress={() => pickDocument("profile_image")}
              style={styles.avatar}
            >
              {documentFiles.profile_image?.uri ? (
                <Image
                  source={{
                    uri: documentFiles.profile_image.uri,
                    headers: documentFiles.profile_image.serverFile
                      ? { Authorization: `Bearer ${token}` }
                      : undefined,
                  }}
                  style={styles.avatarImage}
                />
              ) : (
                <Text style={styles.avatarText}>{getInitials(user.name)}</Text>
              )}
              <View style={styles.avatarEdit}>
                <MaterialCommunityIcons color={theme.colors.white} name="camera" size={14} />
              </View>
            </Pressable>
            <Text style={styles.profileName}>{user.name}</Text>
            <Text style={styles.profileEmail}>{user.email}</Text>
            <View style={styles.statusBadge}>
              <View style={styles.statusDot} />
              <Text style={styles.statusText}>
                {user.driver_approved ? "Verified driver" : "Pending document approval"}
              </Text>
            </View>
          </View>
          <View style={styles.verificationCard}>
              <View style={styles.verificationHeader}>
                <View>
                  <Text style={styles.verificationTitle}>Profile verification</Text>
                  <Text style={styles.verificationSubtitle}>
                    {verification?.verificationPercent || 0}% verified
                  </Text>
                </View>
                <Text style={styles.verificationPercent}>
                  {verification?.verificationPercent || 0}%
                </Text>
              </View>
              <View style={styles.progressTrack}>
                <View
                  style={[
                    styles.progressFill,
                    { width: `${verification?.verificationPercent || 0}%` },
                  ]}
                />
              </View>
              <Text style={styles.verificationHint}>
                Admin approval 40% · Reviews {verification?.reviewPoints || 0}/30 · Documents {verification?.documentPoints || 0}/30
              </Text>
              <Text style={styles.verificationHint}>
                {verification?.reviewCount || 0} reviews · {verification?.averageRating?.toFixed(1) || "0.0"} average rating · {verification?.completedRides || 0} completed rides
              </Text>
          </View>
          <Text style={styles.sectionTitle}>Verification documents</Text>
          <Text style={styles.mutedText}>
            Submit all documents and vehicle details. Admin approval is required before you can publish rides.
          </Text>
          <View style={styles.documentSummary}>
            <MaterialCommunityIcons color={theme.colors.primary} name="shield-check-outline" size={20} />
            <Text style={styles.documentSummaryText}>
              {Object.values(driverDocuments).filter((document) => document.status === "approved").length}/4 documents approved
            </Text>
          </View>
          <Text style={styles.formLabel}>Vehicle and personal details</Text>
          {[
            ["vehicleMake", "Vehicle make"],
            ["vehicleModel", "Vehicle model"],
            ["vehicleNumber", "Vehicle number"],
            ["address", "Address"],
            ["city", "City"],
          ].map(([field, label]) => (
            <TextInput
              key={field}
              onChangeText={(value) => setDriverProfile((current) => ({ ...current, [field]: value }))}
              placeholder={label}
              style={styles.input}
              value={driverProfile[field]}
            />
          ))}
          <Text style={styles.formLabel}>Required documents</Text>
          {[
            ["profile_image", "Profile image"],
            ["driving_license", "Driving licence"],
            ["vehicle_document", "Vehicle document"],
            ["insurance_document", "Insurance document"],
          ].map(([type, label]) => (
            <Pressable key={type} onPress={() => pickDocument(type)} style={styles.documentButton}>
              <MaterialCommunityIcons color={theme.colors.primary} name="file-upload-outline" size={20} />
              <Text style={styles.documentButtonText}>
                {label}: {documentFiles[type]?.name || driverDocuments[type]?.original_name || "Choose file"}
              </Text>
              <Text
                style={[
                  styles.documentStatus,
                  driverDocuments[type]?.status === "approved" && styles.documentApproved,
                  driverDocuments[type]?.status === "rejected" && styles.documentRejected,
                ]}
              >
                {driverDocuments[type]?.status || "missing"}
              </Text>
            </Pressable>
          ))}
          {error ? <Text style={styles.error}>{error}</Text> : null}
          {success ? <Text style={styles.success}>{success}</Text> : null}
          <Pressable disabled={documentLoading} onPress={submitDriverDocuments} style={styles.primaryButton}>
            <Text style={styles.primaryButtonText}>{documentLoading ? "Submitting..." : "Submit for admin review"}</Text>
          </Pressable>
          <Text style={styles.sectionTitle}>Driver account</Text>
          <View style={styles.detailsCard}>
            <DetailRow icon="account-outline" label="Full name" value={user.name} />
            <DetailRow icon="email-outline" label="Email address" value={user.email} />
            <DetailRow icon="steering" label="Account type" value="Driver" />
          </View>
          <Text style={styles.sectionTitle}>{t.preferences}</Text>
          <View style={styles.detailsCard}>
            <PreferencesPanel language={language} onLanguageChange={onLanguageChange} userId={user.id} />
          </View>
          <Text style={styles.sectionTitle}>{t.securitySupport}</Text>
          <View style={styles.detailsCard}>
            <SecurityCenter token={token} />
            <SupportCenter openSignal={supportOpenSignal} token={token} userId={user.id} />
            <TermsCenter />
          </View>
          <Pressable onPress={onSignOut} style={styles.signOutButton}>
            <MaterialCommunityIcons color={theme.colors.error} name="logout" size={20} />
            <Text style={styles.signOutText}>Sign out</Text>
          </Pressable>
        </View>
      );
    }

    return (
      <View>
        <DriverHero displayName={displayName} />
        <DriverStats bookingRequests={bookingRequests} loading={loading} rides={rides} />
        <View style={styles.formCard}>
          <View style={styles.formHeader}>
            <View>
              <Text style={styles.formTitle}>Publish a ride</Text>
              <Text style={styles.formSubtitle}>Add your route and departure details.</Text>
            </View>
            <MaterialCommunityIcons color="#9fc5ff" name="car-plus" size={46} />
          </View>
          <View style={styles.locationRow}>
            <MaterialCommunityIcons color={theme.colors.primary} name="map-marker-outline" size={22} />
            <TextInput
              onChangeText={setOrigin}
              placeholder={locationLoading ? "Finding current location..." : "Starting point"}
              style={[styles.input, styles.locationInput]}
              value={origin}
            />
            <Pressable
              accessibilityLabel="Use current location as starting point"
              disabled={locationLoading}
              onPress={useCurrentLocation}
              style={styles.locationButton}
            >
              <MaterialCommunityIcons
                color={locationLoading ? theme.colors.primary : theme.colors.muted}
                name="crosshairs-gps"
                size={21}
              />
            </Pressable>
          </View>
          {locationError ? <Text style={styles.locationError}>{locationError}</Text> : null}
          <View style={styles.locationRow}>
            <MaterialCommunityIcons color={theme.colors.primary} name="map-marker-outline" size={22} />
            <TextInput
              onFocus={() => setDestinationFocused(true)}
              onChangeText={setDestination}
              placeholder="Destination"
              style={[styles.input, styles.locationInput]}
              value={destination}
            />
          </View>
          {destinationFocused && destination.trim().length >= 3 ? (
            <View style={styles.suggestionsCard}>
              {destinationLoading ? (
                <Text style={styles.suggestionHint}>Searching locations...</Text>
              ) : destinationSearchError ? (
                <Text style={styles.suggestionError}>{destinationSearchError}</Text>
              ) : destinationSuggestions.length ? (
                destinationSuggestions.map((suggestion) => (
                  <Pressable
                    key={suggestion.place_id}
                    onPress={() => {
                      setDestination(suggestion.display_name);
                      setDestinationSuggestions([]);
                      setDestinationFocused(false);
                    }}
                    style={styles.suggestionRow}
                  >
                    <MaterialCommunityIcons
                      color={theme.colors.primary}
                      name="map-marker-outline"
                      size={20}
                    />
                    <Text numberOfLines={2} style={styles.suggestionText}>
                      {suggestion.display_name}
                    </Text>
                  </Pressable>
                ))
              ) : (
                <Text style={styles.suggestionHint}>No matching locations found.</Text>
              )}
            </View>
          ) : null}
          <View style={styles.row}>
            <View style={[styles.fieldWithIcon, styles.dateInput]}>
              <MaterialCommunityIcons color={theme.colors.primary} name="calendar-month-outline" size={20} />
            <TextInput
              keyboardType="numbers-and-punctuation"
              onChangeText={setDepartureDate}
              placeholder="Date: DD-MM-YYYY"
              style={styles.inlineInput}
              value={departureDate}
            />
            </View>
            <View style={[styles.fieldWithIcon, styles.timeInput]}>
              <MaterialCommunityIcons color={theme.colors.primary} name="clock-outline" size={20} />
            <TextInput
              keyboardType="numbers-and-punctuation"
              onChangeText={setDepartureClock}
              placeholder="Time: HH:MM"
              style={styles.inlineInput}
              value={departureClock}
            />
            </View>
          </View>
          <View style={styles.row}>
            <View style={[styles.fieldWithIcon, styles.seatsInput]}>
              <MaterialCommunityIcons color={theme.colors.primary} name="seat-outline" size={20} />
            <TextInput
              keyboardType="number-pad"
              onChangeText={setAvailableSeats}
              placeholder="Seats"
              style={styles.inlineInput}
              value={availableSeats}
            />
            </View>
            <View style={[styles.fieldWithIcon, styles.priceInput]}>
              <MaterialCommunityIcons color={theme.colors.primary} name="bag-suitcase-outline" size={20} />
            <TextInput
              keyboardType="number-pad"
              onChangeText={setLuggage}
              placeholder="Luggage"
              style={styles.inlineInput}
              value={luggage}
            />
            </View>
          </View>
          <View style={styles.fieldWithIcon}>
            <MaterialCommunityIcons color={theme.colors.primary} name="currency-inr" size={20} />
            <TextInput
              keyboardType="decimal-pad"
              onChangeText={setPrice}
              placeholder="Fare per passenger (optional)"
              style={styles.inlineInput}
              value={price}
            />
          </View>
          {error ? <Text style={styles.error}>{error}</Text> : null}
          {success ? <Text style={styles.success}>{success}</Text> : null}
          <Pressable disabled={loading} onPress={publishRide} style={styles.primaryButton}>
            <MaterialCommunityIcons color={theme.colors.white} name="plus-circle-outline" size={20} />
            <Text style={styles.primaryButtonText}>{loading ? "Publishing..." : "Publish ride"}</Text>
          </Pressable>
        </View>
        <View style={styles.bookingCard}>
          <View style={styles.bookingHeader}>
            <Text style={styles.sectionTitle}>Booking requests</Text>
            <View style={styles.pendingBadge}><Text style={styles.pendingBadgeText}>{bookingRequests.filter((request) => request.booking_status === "requested").length} Pending</Text></View>
          </View>
          {!bookingRequests.filter((request) => request.booking_status === "requested").length ? <BookingEmptyState /> : null}
          {bookingRequests.filter((request) => request.booking_status === "requested").map((request) => (
            <View key={request.booking_id} style={styles.requestCard}>
              <Text style={styles.requestTitle}>{request.passenger_name} requested {request.seats} seat{request.seats === 1 ? "" : "s"}</Text>
              <Text style={styles.metaText}>{request.passenger_phone || "No phone number"} · {request.passenger_email}</Text>
              <Text style={styles.metaText}>{request.origin} → {request.destination}</Text>
              <SeatSelector
                label="Seats to lock"
                max={request.seats}
                onChange={(value) => setLockingSeats((current) => ({ ...current, [request.booking_id]: value }))}
                value={lockingSeats[request.booking_id] || String(request.seats)}
              />
              <Pressable onPress={() => approveBooking(request)} style={styles.confirmButton}>
                <Text style={styles.confirmButtonText}>Confirm and lock seats</Text>
              </Pressable>
            </View>
          ))}
        </View>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <ScrollView contentContainerStyle={styles.content}>
        <DashboardHeader
          activeTab={activeTab}
          dashboardLabel={activeTab === "home" ? "Driver Dashboard" : ({ home: t.home, rides: t.myRides, chat: t.chat, profile: t.profile }[activeTab])}
          onNotificationPress={(notification) => setActiveTab(notification.type === "driver_approved" ? "profile" : "rides")}
          onSupportNotification={() => {
            setActiveTab("profile");
            setSupportOpenSignal((current) => current + 1);
          }}
          onProfile={() => setActiveTab("profile")}
          token={token}
          userId={user.id}
        >
          <ChatCenter onClose={() => setActiveTab("home")} openSignal={activeTab === "chat"} showTrigger={false} token={token} userId={user.id} />
        </DashboardHeader>
        {renderContent()}
      </ScrollView>
      <DashboardBottomNav items={navigationItems} activeTab={activeTab} onChange={setActiveTab} labels={{ home: t.home, rides: t.myRides, chat: t.chat, profile: t.profile }} />
    </View>
  );
}

function DriverHero({ displayName }) {
  return (
    <View style={styles.welcomeCard}>
      <View style={styles.welcomeCopy}>
        <Text style={styles.eyebrow}>DRIVER DASHBOARD</Text>
        <Text style={styles.welcomeTitle}>Ready to drive, {displayName}?</Text>
        <Text style={styles.welcomeText}>Publish a ride and help passengers get where they need to go.</Text>
      </View>
      <View style={styles.heroIllustration}>
        <MaterialCommunityIcons color="#b9f4d0" name="sprout-outline" size={40} />
        <MaterialCommunityIcons color={theme.colors.white} name="map-marker" size={32} />
        <MaterialCommunityIcons color={theme.colors.white} name="car-side" size={62} />
      </View>
    </View>
  );
}

function DriverStats({ bookingRequests, loading, rides }) {
  const pending = bookingRequests.filter((request) => request.booking_status === "requested").length;
  const earnings = rides.reduce((total, ride) => total + Number(ride.price || 0) * Number(ride.booked_seats || 0), 0);
  return (
    <View style={styles.statsRow}>
      <DriverStatCard color="#e8f1ff" icon="car-outline" label="Rides Published" value={loading ? "--" : rides.length} />
      <DriverStatCard color="#e8f8ef" icon="account-group-outline" iconColor="#12b76a" label="Bookings" value={loading ? "--" : pending} />
      <DriverStatCard color="#f0edff" icon="currency-inr" iconColor="#6941c6" label="Total Earnings" value={loading ? "--" : `₹${earnings.toFixed(0)}`} />
    </View>
  );
}

function DriverStatCard({ color, icon, iconColor = theme.colors.primary, label, value }) {
  return (
    <View style={[styles.statCard, { backgroundColor: color }]}>
      <View style={styles.statIcon}><MaterialCommunityIcons color={iconColor} name={icon} size={22} /></View>
      <Text style={styles.statValue}>{value}</Text>
      <Text style={styles.statLabel}>{label}</Text>
    </View>
  );
}

function BookingEmptyState() {
  return (
    <View style={styles.bookingEmpty}>
      <MaterialCommunityIcons color="#5b9cf5" name="clipboard-text-outline" size={48} />
      <Text style={styles.emptyTitle}>No booking requests yet</Text>
      <Text style={styles.emptyText}>Passenger booking requests will appear here.</Text>
    </View>
  );
}

function DriverRideCard({ history, ride }) {
  const departure = new Date(ride.departure_time);
  return (
    <View style={styles.rideCard}>
      <View style={styles.routeRow}>
        <Text style={styles.routeText}>{ride.origin}</Text>
        <MaterialCommunityIcons color={theme.colors.primary} name="arrow-right" size={18} />
        <Text style={styles.routeText}>{ride.destination}</Text>
      </View>
      <Text style={styles.metaText}>{departure.toLocaleDateString()} · {departure.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}</Text>
      <Text style={styles.metaText}>{ride.booked_seats} booked · {ride.available_seats} seats remaining</Text>
      <View style={styles.rideStatus}>
        <Text style={styles.rideStatusText}>{history ? "Ride history" : ride.status}</Text>
      </View>
    </View>
  );
}

function SeatSelector({ label, max, onChange, value }) {
  const seatLimit = Math.max(1, Number(max) || 1);
  const selected = Math.min(seatLimit, Math.max(1, Number(value) || 1));
  return (
    <View style={styles.seatSelector}>
      <View>
        <Text style={styles.seatSelectorLabel}>{label}</Text>
        <Text style={styles.seatSelectorHint}>Available: {seatLimit}</Text>
      </View>
      <View style={styles.seatOptions}>
        {Array.from({ length: seatLimit }, (_, index) => {
          const seatCount = index + 1;
          const isSelected = selected === seatCount;
          return (
            <Pressable
              key={seatCount}
              onPress={() => onChange(String(seatCount))}
              style={[styles.seatOption, isSelected && styles.seatOptionSelected]}
            >
              <Text style={[styles.seatOptionText, isSelected && styles.seatOptionTextSelected]}>
                {seatCount}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

function DetailRow({ icon, label, value }) {
  return (
    <View style={styles.detailRow}>
      <MaterialCommunityIcons color={theme.colors.primary} name={icon} size={21} />
      <View style={styles.detailCopy}><Text style={styles.detailLabel}>{label}</Text><Text style={styles.detailValue}>{value}</Text></View>
    </View>
  );
}

function ActionRow({ icon, label, value }) {
  return (
    <View style={styles.detailRow}>
      <MaterialCommunityIcons color={theme.colors.primary} name={icon} size={21} />
      <View style={styles.detailCopy}><Text style={styles.detailLabel}>{label}</Text>{value ? <Text style={styles.detailValue}>{value}</Text> : null}</View>
      <MaterialCommunityIcons color={theme.colors.muted} name="chevron-right" size={20} />
    </View>
  );
}

function getInitials(name) {
  return name.split(" ").filter(Boolean).slice(0, 2).map((part) => part[0].toUpperCase()).join("");
}

const styles = StyleSheet.create({
  container: { backgroundColor: theme.colors.background, flex: 1 },
  content: { paddingBottom: 36, paddingHorizontal: theme.spacing.medium, paddingTop: theme.spacing.medium },
  topBar: { alignItems: "center", backgroundColor: theme.colors.white, flexDirection: "row", justifyContent: "space-between", marginBottom: theme.spacing.medium, paddingVertical: 8 },
  topBarTitle: { color: theme.colors.text, fontSize: 22, fontWeight: "800" },
  topBarActions: { alignItems: "center", flexDirection: "row", gap: theme.spacing.small },
  topBarIcon: { alignItems: "center", backgroundColor: theme.colors.primarySoft, borderRadius: 22, height: 44, justifyContent: "center", width: 44 },
  brandLockup: { alignItems: "center", flexDirection: "row" },
  brandMark: { alignItems: "center", backgroundColor: theme.colors.primary, borderRadius: 20, height: 40, justifyContent: "center", marginRight: 9, width: 40 },
  brandName: { color: theme.colors.text, fontSize: 22, fontWeight: "800" },
  brandAccent: { color: theme.colors.primary },
  brandTagline: { color: theme.colors.primary, fontSize: 11, fontWeight: "600", marginTop: 1 },
  bottomBar: { backgroundColor: theme.colors.white, borderTopColor: theme.colors.borderStrong, borderTopLeftRadius: 28, borderTopRightRadius: 28, borderTopWidth: 1, flexDirection: "row", paddingBottom: 14, paddingTop: 10 },
  navItem: { alignItems: "center", flex: 1 },
  navActive: { alignItems: "center", borderRadius: 22, minWidth: 72, paddingHorizontal: 10, paddingVertical: 6 },
  navActiveSelected: { backgroundColor: theme.colors.primarySoft },
  navLabel: { color: theme.colors.muted, fontSize: 11, marginTop: 4 },
  navLabelActive: { color: theme.colors.primary, fontWeight: "700" },
  welcomeCard: { alignItems: "center", backgroundColor: "#0b5de8", borderRadius: 22, flexDirection: "row", justifyContent: "space-between", minHeight: 225, overflow: "hidden", padding: 20 },
  welcomeCopy: { flex: 1, paddingRight: theme.spacing.small },
  eyebrow: { color: "#bfdbfe", fontSize: 11, fontWeight: "700", letterSpacing: 1 },
  welcomeTitle: { color: theme.colors.white, fontSize: 21, fontWeight: "800", marginTop: 8 },
  welcomeText: { color: "#dbeafe", fontSize: 13, lineHeight: 19, marginTop: 8 },
  heroIllustration: { alignItems: "center", bottom: 14, gap: 7, position: "absolute", right: 12 },
  statsRow: { flexDirection: "row", gap: theme.spacing.small, marginTop: theme.spacing.medium },
  statCard: { borderColor: "#d6e4ff", borderRadius: 20, borderWidth: 1, flex: 1, minHeight: 142, padding: 12 },
  statIcon: { alignItems: "center", backgroundColor: "rgba(255,255,255,0.65)", borderRadius: 20, height: 40, justifyContent: "center", width: 40 },
  statValue: { color: theme.colors.text, fontSize: 25, fontWeight: "800", marginTop: 10 },
  statLabel: { color: theme.colors.muted, fontSize: 11, lineHeight: 15, marginTop: 3 },
  formCard: { backgroundColor: theme.colors.white, borderColor: theme.colors.borderStrong, borderRadius: 22, borderWidth: 1, elevation: 3, marginTop: theme.spacing.medium, padding: theme.spacing.medium, shadowColor: "#101828", shadowOpacity: 0.08, shadowRadius: 8 },
  formHeader: { alignItems: "center", flexDirection: "row", justifyContent: "space-between" },
  formTitle: { color: theme.colors.text, fontSize: 20, fontWeight: "800" },
  formSubtitle: { color: theme.colors.muted, fontSize: 13, marginTop: 4 },
  input: { backgroundColor: theme.colors.white, borderColor: theme.colors.borderStrong, borderRadius: 16, borderWidth: 1, color: theme.colors.text, flex: 1, marginTop: theme.spacing.small, paddingHorizontal: 12, paddingVertical: 12 },
  locationRow: { alignItems: "center", flexDirection: "row" },
  locationInput: { marginLeft: theme.spacing.small, marginRight: theme.spacing.small },
  locationButton: { padding: 8 },
  locationError: { color: theme.colors.error, fontSize: 12, marginTop: theme.spacing.small },
  suggestionsCard: { backgroundColor: theme.colors.white, borderColor: theme.colors.borderStrong, borderRadius: theme.radius.input, borderWidth: 1, overflow: "hidden" },
  suggestionRow: { alignItems: "center", borderBottomColor: theme.colors.border, borderBottomWidth: 1, flexDirection: "row", paddingHorizontal: theme.spacing.small, paddingVertical: 11 },
  suggestionText: { color: theme.colors.text, flex: 1, fontSize: 13, marginLeft: theme.spacing.small },
  suggestionHint: { color: theme.colors.muted, fontSize: 13, padding: theme.spacing.small },
  suggestionError: { color: theme.colors.error, fontSize: 13, padding: theme.spacing.small },
  row: { flexDirection: "row", gap: theme.spacing.small, marginTop: 2 },
  fieldWithIcon: { alignItems: "center", backgroundColor: theme.colors.white, borderColor: theme.colors.borderStrong, borderRadius: 16, borderWidth: 1, flexDirection: "row", marginTop: theme.spacing.small, paddingHorizontal: 10 },
  inlineInput: { color: theme.colors.text, flex: 1, fontSize: 13, paddingHorizontal: 7, paddingVertical: 12 },
  dateInput: { flex: 1.2 },
  timeInput: { flex: 0.8 },
  seatsInput: { flex: 1 },
  priceInput: { flex: 1 },
  primaryButton: { alignItems: "center", backgroundColor: theme.colors.primary, borderRadius: 16, flexDirection: "row", justifyContent: "center", marginTop: theme.spacing.medium, padding: 15 },
  bookingCard: { backgroundColor: theme.colors.white, borderColor: theme.colors.borderStrong, borderRadius: 22, borderWidth: 1, marginTop: theme.spacing.medium, padding: theme.spacing.medium },
  bookingHeader: { alignItems: "center", flexDirection: "row", justifyContent: "space-between" },
  pendingBadge: { backgroundColor: theme.colors.primarySoft, borderRadius: theme.radius.pill, paddingHorizontal: 12, paddingVertical: 7 },
  pendingBadgeText: { color: theme.colors.primary, fontSize: 12, fontWeight: "700" },
  bookingEmpty: { alignItems: "center", backgroundColor: "#f8fafc", borderColor: theme.colors.border, borderRadius: 16, borderWidth: 1, marginTop: theme.spacing.small, padding: 24 },
  emptyTitle: { color: theme.colors.text, fontSize: 16, fontWeight: "800", marginTop: 10 },
  emptyText: { color: theme.colors.muted, fontSize: 12, marginTop: 5, textAlign: "center" },
  primaryButtonText: { color: theme.colors.white, fontWeight: "700", marginLeft: 8 },
  error: { color: theme.colors.error, marginTop: theme.spacing.small },
  success: { color: "#027a48", marginTop: theme.spacing.small },
  pendingCard: { alignItems: "center", backgroundColor: "#fffaeb", borderColor: "#fedf89", borderRadius: theme.radius.card, borderWidth: 1, marginTop: theme.spacing.medium, padding: theme.spacing.large },
  pendingIcon: { alignItems: "center", backgroundColor: "#fef0c7", borderRadius: 34, height: 68, justifyContent: "center", width: 68 },
  pendingTitle: { color: "#7a2e0e", fontSize: 20, fontWeight: "800", marginTop: theme.spacing.medium },
  pendingText: { color: "#93370d", lineHeight: 20, marginTop: theme.spacing.small, textAlign: "center" },
  pendingBadge: { backgroundColor: "#fef0c7", borderRadius: theme.radius.pill, marginTop: theme.spacing.medium, paddingHorizontal: 12, paddingVertical: 7 },
  pendingBadgeText: { color: "#b54708", fontSize: 12, fontWeight: "700" },
  verificationCard: { backgroundColor: theme.colors.card, borderColor: theme.colors.borderStrong, borderRadius: theme.radius.card, borderWidth: 1, marginTop: theme.spacing.medium, padding: theme.spacing.medium },
  input: { backgroundColor: theme.colors.input, borderColor: theme.colors.borderStrong, borderRadius: theme.radius.input, borderWidth: 1, color: theme.colors.text, marginTop: theme.spacing.small, padding: 11 },
  formLabel: { color: theme.colors.text, fontSize: 13, fontWeight: "800", marginTop: theme.spacing.medium },
  documentSummary: { alignItems: "center", backgroundColor: theme.colors.primarySoft, borderRadius: theme.radius.input, flexDirection: "row", marginTop: theme.spacing.medium, padding: 10 },
  documentSummaryText: { color: theme.colors.primary, fontSize: 13, fontWeight: "700", marginLeft: 8 },
  documentButton: { alignItems: "center", backgroundColor: theme.colors.card, borderColor: theme.colors.borderStrong, borderRadius: theme.radius.input, borderWidth: 1, flexDirection: "row", marginTop: theme.spacing.small, padding: 11 },
  documentButtonText: { color: theme.colors.text, flex: 1, fontSize: 12, marginLeft: 8 },
  documentStatus: { color: theme.colors.muted, fontSize: 11, textTransform: "capitalize" },
  documentApproved: { color: "#027a48" },
  documentRejected: { color: theme.colors.error },
  verificationHeader: { alignItems: "center", flexDirection: "row", justifyContent: "space-between" },
  verificationTitle: { color: theme.colors.text, fontSize: 16, fontWeight: "800" },
  verificationSubtitle: { color: theme.colors.muted, fontSize: 12, marginTop: 4 },
  verificationPercent: { color: theme.colors.primary, fontSize: 24, fontWeight: "800" },
  progressTrack: { backgroundColor: theme.colors.border, borderRadius: 8, height: 10, marginTop: theme.spacing.medium, overflow: "hidden" },
  progressFill: { backgroundColor: theme.colors.primary, borderRadius: 8, height: "100%" },
  verificationHint: { color: theme.colors.muted, fontSize: 12, lineHeight: 18, marginTop: theme.spacing.small },
  completeButton: { alignItems: "center", borderColor: theme.colors.primary, borderRadius: theme.radius.input, borderWidth: 1, marginTop: theme.spacing.medium, padding: 10 },
  completeButtonText: { color: theme.colors.primary, fontWeight: "700" },
  requestCard: { backgroundColor: theme.colors.white, borderColor: theme.colors.borderStrong, borderRadius: theme.radius.input, borderWidth: 1, marginTop: theme.spacing.small, padding: theme.spacing.small },
  seatSelector: { backgroundColor: theme.colors.background, borderColor: theme.colors.borderStrong, borderRadius: theme.radius.input, borderWidth: 1, marginTop: theme.spacing.small, padding: 10 },
  seatSelectorLabel: { color: theme.colors.text, fontSize: 13, fontWeight: "700" },
  seatSelectorHint: { color: theme.colors.muted, fontSize: 11, marginTop: 2 },
  seatOptions: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 8 },
  seatOption: { alignItems: "center", backgroundColor: theme.colors.card, borderColor: theme.colors.borderStrong, borderRadius: 18, borderWidth: 1, height: 36, justifyContent: "center", width: 36 },
  seatOptionSelected: { backgroundColor: theme.colors.primary, borderColor: theme.colors.primary },
  seatOptionText: { color: theme.colors.text, fontSize: 14, fontWeight: "700" },
  seatOptionTextSelected: { color: theme.colors.white },
  requestTitle: { color: theme.colors.text, fontWeight: "700" },
  confirmButton: { alignItems: "center", backgroundColor: theme.colors.primary, borderRadius: theme.radius.input, marginTop: theme.spacing.small, padding: 10 },
  confirmButtonText: { color: theme.colors.white, fontSize: 12, fontWeight: "700" },
  sectionTitle: { color: theme.colors.text, fontSize: 18, fontWeight: "700", marginBottom: theme.spacing.small, marginTop: theme.spacing.large },
  mutedText: { color: theme.colors.muted, lineHeight: 20 },
  rideCard: { backgroundColor: theme.colors.card, borderColor: theme.colors.borderStrong, borderRadius: theme.radius.card, borderWidth: 1, marginTop: theme.spacing.small, padding: theme.spacing.medium },
  routeRow: { alignItems: "center", flexDirection: "row", gap: 7 },
  routeText: { color: theme.colors.text, flexShrink: 1, fontSize: 14, fontWeight: "700" },
  metaText: { color: theme.colors.muted, fontSize: 13, marginTop: 8 },
  rideStatus: { alignSelf: "flex-start", backgroundColor: theme.colors.primarySoft, borderRadius: theme.radius.pill, marginTop: theme.spacing.small, paddingHorizontal: 10, paddingVertical: 6 },
  rideStatusText: { color: theme.colors.primary, fontSize: 12, fontWeight: "700" },
  profileHero: { alignItems: "center", backgroundColor: theme.colors.cardAccent, borderColor: theme.colors.borderStrong, borderRadius: theme.radius.card, borderWidth: 1, padding: theme.spacing.large },
  avatar: { alignItems: "center", backgroundColor: theme.colors.primary, borderRadius: 48, height: 88, justifyContent: "center", width: 88 },
  avatarText: { color: theme.colors.white, fontSize: 30, fontWeight: "800" },
  avatarImage: { borderRadius: 44, height: 88, width: 88 },
  avatarEdit: { alignItems: "center", backgroundColor: theme.colors.primary, borderColor: theme.colors.white, borderRadius: 13, borderWidth: 2, bottom: -2, height: 26, justifyContent: "center", position: "absolute", right: -2, width: 26 },
  profileName: { color: theme.colors.text, fontSize: 22, fontWeight: "700", marginTop: 12 },
  profileEmail: { color: theme.colors.muted, marginTop: 4 },
  statusBadge: { alignItems: "center", backgroundColor: theme.colors.primarySoft, borderRadius: theme.radius.pill, flexDirection: "row", marginTop: 10, paddingHorizontal: 10, paddingVertical: 6 },
  statusDot: { backgroundColor: "#12b76a", borderRadius: 4, height: 8, marginRight: 6, width: 8 },
  statusText: { color: "#027a48", fontSize: 12, fontWeight: "600" },
  detailsCard: { backgroundColor: theme.colors.card, borderColor: theme.colors.borderStrong, borderRadius: theme.radius.card, borderWidth: 1, paddingHorizontal: theme.spacing.medium },
  detailRow: { alignItems: "center", borderBottomColor: theme.colors.border, borderBottomWidth: 1, flexDirection: "row", minHeight: 62 },
  detailCopy: { flex: 1, marginLeft: theme.spacing.medium },
  detailLabel: { color: theme.colors.muted, fontSize: 12 },
  detailValue: { color: theme.colors.text, fontWeight: "600", marginTop: 3 },
  signOutButton: { alignItems: "center", borderColor: theme.colors.borderStrong, borderRadius: theme.radius.input, borderWidth: 1, flexDirection: "row", justifyContent: "center", marginTop: theme.spacing.large, padding: theme.spacing.medium },
  signOutText: { color: theme.colors.error, fontWeight: "700", marginLeft: 8 },
});
