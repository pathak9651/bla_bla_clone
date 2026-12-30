import { MaterialCommunityIcons } from "@expo/vector-icons";
import * as ImagePicker from "expo-image-picker";
import * as Location from "expo-location";
import MapView, { Marker } from "../components/AppMapView";
import { useEffect, useState } from "react";
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  Image,
} from "react-native";
import { theme } from "../constants/theme";
import { DashboardBottomNav, DashboardHeader } from "../components/DashboardChrome";
import SupportCenter from "../components/SupportCenter";
import PreferencesPanel from "../components/PreferencesPanel";
import SecurityCenter from "../components/SecurityCenter";
import TermsCenter from "../components/TermsCenter";
import { useTranslation } from "../constants/i18n";
import ChatCenter from "../components/ChatCenter";
import RideChatCenter from "../components/RideChatCenter";
import {
  bookRide,
  cancelBooking,
  completeBooking,
  fetchProfilePicture,
  fetchMyRides,
  fetchRides,
  reviewRide,
  uploadProfilePicture,
} from "../services/api";

const navigationItems = [
  { icon: "home-variant-outline", label: "Home", value: "home" },
  { icon: "map-marker-path", label: "Rides", value: "rides" },
  { icon: "inbox-outline", label: "Chat", value: "chat" },
  { icon: "account-circle-outline", label: "Profile", value: "profile" },
];

export default function UserDashboard({ language = "en", onLanguageChange, onSignOut, token, user }) {
  const t = useTranslation(language);
  const displayName = typeof user?.name === "string" && user.name.trim() ? user.name.trim() : "Rider";
  const firstName = displayName.split(/\s+/)[0];
  const [activeTab, setActiveTab] = useState("home");
  const [supportOpenSignal, setSupportOpenSignal] = useState(0);
  const [location, setLocation] = useState(null);
  const [locationError, setLocationError] = useState("");
  const [origin, setOrigin] = useState("");
  const [destination, setDestination] = useState("");
  const [date, setDate] = useState("");
  const [seats, setSeats] = useState("1");
  const [rides, setRides] = useState([]);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState("");
  const [locationLoading, setLocationLoading] = useState(false);
  const [destinationSuggestions, setDestinationSuggestions] = useState([]);
  const [destinationFocused, setDestinationFocused] = useState(false);
  const [destinationLoading, setDestinationLoading] = useState(false);
  const [destinationSearchError, setDestinationSearchError] = useState("");
  const [myRides, setMyRides] = useState([]);
  const [myRidesLoading, setMyRidesLoading] = useState(false);
  const [bookingRideId, setBookingRideId] = useState(null);
  const [bookingSeats, setBookingSeats] = useState({});
  const [reviewingRideId, setReviewingRideId] = useState(null);
  const [reviewRating, setReviewRating] = useState(0);
  const [profileImage, setProfileImage] = useState(null);
  const [profileImageLoading, setProfileImageLoading] = useState(false);

  useEffect(() => {
    fetchProfilePicture(token)
      .then((picture) => {
        if (picture?.base64) {
          setProfileImage(`data:${picture.mimeType};base64,${picture.base64}`);
        }
      })
      .catch(() => {});
  }, [token]);

  async function chooseProfilePicture() {
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (permission.status !== "granted") {
      setSearchError("Photo library permission is required to change your picture.");
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      allowsEditing: true,
      aspect: [1, 1],
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      quality: 0.85,
    });
    if (result.canceled || !result.assets?.[0]) return;
    setProfileImageLoading(true);
    try {
      await uploadProfilePicture(token, result.assets[0]);
      setProfileImage(result.assets[0].uri);
    } catch (requestError) {
      setSearchError(requestError.message);
    } finally {
      setProfileImageLoading(false);
    }
  }

  async function loadCurrentLocation() {
    setLocationError("");
    setLocationLoading(true);
    try {
      const permission = await Location.requestForegroundPermissionsAsync();
      if (permission.status !== "granted") {
        setLocationError("Location permission is needed to show your position.");
        return;
      }

      const current = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.Balanced,
      });
      setLocation({
        latitude: current.coords.latitude,
        longitude: current.coords.longitude,
      });
      const addresses = await Location.reverseGeocodeAsync({
        latitude: current.coords.latitude,
        longitude: current.coords.longitude,
      });
      const address = addresses[0];
      if (address) {
        const locationLabel = [
          address.name,
          address.street,
          address.city || address.subregion,
          address.region,
        ]
          .filter(Boolean)
          .filter((value, index, values) => values.indexOf(value) === index)
          .join(", ");
        if (locationLabel) {
          setOrigin(locationLabel);
        }
      }
    } catch (error) {
      setLocationError("Unable to read your location. Please try again.");
    } finally {
      setLocationLoading(false);
    }
  }

  useEffect(() => {
    loadCurrentLocation();
  }, []);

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
      } catch (error) {
        if (error.name !== "AbortError") {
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

  async function searchRides() {
    setSearchError("");
    setSearching(true);
    try {
      const results = await fetchRides(token, {
        origin: origin.trim(),
        destination: destination.trim(),
        date: date.trim(),
        seats: seats.trim(),
      });
      setRides(results);
    } catch (error) {
      setSearchError(error.message);
    } finally {
      setSearching(false);
    }
  }

  async function loadMyRides() {
    setMyRidesLoading(true);
    try {
      setMyRides(await fetchMyRides(token));
    } catch (error) {
      setSearchError(error.message);
    } finally {
      setMyRidesLoading(false);
    }
  }

  async function handleBookRide(ride) {
    setSearchError("");
    setBookingRideId(ride.id);
    const requestedSeats = Number(bookingSeats[ride.id] || 1);
    if (!Number.isInteger(requestedSeats) || requestedSeats < 1 || requestedSeats > ride.available_seats) {
      setSearchError(`Enter between 1 and ${ride.available_seats} seats.`);
      setBookingRideId(null);
      return;
    }
    try {
      await bookRide(token, ride.id, requestedSeats);
      setRides((current) => current.filter((item) => item.id !== ride.id));
      await loadMyRides();
    } catch (error) {
      setSearchError(error.message);
    } finally {
      setBookingRideId(null);
    }
  }

  async function submitReview(rideId) {
    if (!reviewRating) {
      setSearchError("Select a rating before submitting your review.");
      return;
    }

    try {
      await reviewRide(token, rideId, reviewRating);
      setReviewingRideId(null);
      setReviewRating(0);
      await loadMyRides();
    } catch (error) {
      setSearchError(error.message);
    }
  }

  async function cancelMyBooking(bookingId) {
    try {
      await cancelBooking(token, bookingId);
      await loadMyRides();
    } catch (error) {
      setSearchError(error.message);
    }
  }

  async function completeMyBooking(bookingId) {
    try {
      await completeBooking(token, bookingId);
      await loadMyRides();
    } catch (error) {
      setSearchError(error.message);
    }
  }

  useEffect(() => {
    if (activeTab === "rides") {
      loadMyRides();
    }
  }, [activeTab]);

  function renderContent() {
    if (activeTab === "rides") {
      const pendingRides = myRides.filter(
        (ride) =>
          new Date(ride.departure_time) >= new Date() &&
          ride.booking_status === "requested"
      );
      const scheduledRides = myRides.filter(
        (ride) =>
          new Date(ride.departure_time) >= new Date() &&
          ride.booking_status === "confirmed"
      );
      const rideHistory = myRides.filter(
        (ride) =>
          new Date(ride.departure_time) < new Date() ||
          !["confirmed", "requested"].includes(ride.booking_status)
      );
      return (
        <View>
          {searchError ? <Text style={styles.searchError}>{searchError}</Text> : null}
          <Text style={styles.sectionTitle}>Pending rides</Text>
          {!myRidesLoading && !pendingRides.length ? (
            <Text style={styles.emptyText}>No rides waiting for driver confirmation.</Text>
          ) : null}
          {pendingRides.map((ride) => (
            <RideCard
              booked
              key={ride.booking_id}
              onCancel={() => cancelMyBooking(ride.booking_id)}
              ride={ride}
            />
          ))}
          <Text style={styles.sectionTitle}>Scheduled rides</Text>
          {myRidesLoading ? <Text style={styles.emptyText}>Loading your rides...</Text> : null}
          {!myRidesLoading && !scheduledRides.length ? (
            <Text style={styles.emptyText}>No scheduled rides yet. Search for a ride from Home.</Text>
          ) : null}
          {scheduledRides.map((ride) => (
            <RideCard
              booked
              key={ride.booking_id}
              onCancel={() => cancelMyBooking(ride.booking_id)}
              onComplete={() => completeMyBooking(ride.booking_id)}
              ride={ride}
            />
          ))}
          <Text style={styles.sectionTitle}>Ride history</Text>
          {!myRidesLoading && !rideHistory.length ? (
            <Text style={styles.emptyText}>Your completed rides will appear here.</Text>
          ) : null}
          {rideHistory.map((ride) => (
            <RideCard
              history
              key={ride.booking_id}
              onReview={() => {
                setReviewingRideId(ride.id);
                setReviewRating(0);
              }}
              reviewOpen={reviewingRideId === ride.id}
              reviewRating={reviewRating}
              onRatingChange={setReviewRating}
              onSubmitReview={() => submitReview(ride.id)}
              onCancel={() => cancelMyBooking(ride.booking_id)}
              onComplete={() => completeMyBooking(ride.booking_id)}
              ride={ride}
            />
          ))}
        </View>
      );
    }

    if (activeTab === "profile") {
      const scheduledCount = myRides.filter(
        (ride) =>
          ride.booking_status === "confirmed" &&
          new Date(ride.departure_time) >= new Date()
      ).length;
      const completedCount = myRides.filter(
        (ride) =>
          new Date(ride.departure_time) < new Date() ||
          ride.booking_status === "completed"
      ).length;
      return (
        <View>
          <View style={styles.profileHero}>
            <Pressable disabled={profileImageLoading} onPress={chooseProfilePicture} style={styles.profileAvatar}>
              {profileImage ? (
                <Image source={{ uri: profileImage }} style={styles.profileAvatarImage} />
              ) : (
                <Text style={styles.profileInitials}>{getInitials(displayName)}</Text>
              )}
              <MaterialCommunityIcons color={theme.colors.white} name="camera" size={14} style={styles.profileCamera} />
            </Pressable>
            <View style={styles.profileVerified}>
              <MaterialCommunityIcons color={theme.colors.white} name="check" size={12} />
            </View>
            <Text style={styles.profileName}>{displayName}</Text>
            <Text style={styles.profileEmail}>{user.email}</Text>
            <View style={styles.statusBadge}>
              <View style={styles.statusDot} />
              <Text style={styles.statusText}>Active account</Text>
            </View>
          </View>
          <View style={styles.profileStats}>
            <ProfileStat icon="calendar-check-outline" label="Scheduled" value={scheduledCount} />
            <View style={styles.profileStatDivider} />
            <ProfileStat icon="history" label="Completed" value={completedCount} />
            <View style={styles.profileStatDivider} />
            <ProfileStat icon="shield-check-outline" label="Verified" value="Yes" />
          </View>
          <Text style={styles.sectionTitle}>{t.account}</Text>
          <View style={styles.detailsCard}>
            <DetailRow icon="account-outline" label="Full name" value={user.name} />
            <DetailRow icon="email-outline" label="Email address" value={user.email} />
            <DetailRow icon="shield-account-outline" label={t.account} value={t.riderAccount} />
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
      <>
        <View style={styles.homeHero}>
          <View style={styles.homeHeroCopy}>
            <Text style={styles.homeHeroTitle}>Your Everyday</Text>
            <Text style={styles.homeHeroTitleAccent}>Ride Partner</Text>
            <Text style={styles.homeHeroSubtitle}>Find a ride, share your journey, and travel smarter.</Text>
          </View>
          <Pressable
            accessibilityLabel="Open profile"
            onPress={() => setActiveTab("profile")}
            style={styles.homeAvatar}
          >
            {profileImage ? (
              <Image source={{ uri: profileImage }} style={styles.homeAvatarImage} />
            ) : (
              <Text style={styles.homeAvatarText}>{getInitials(displayName)}</Text>
            )}
          </Pressable>
          <HomeIllustration />
        </View>
        <View style={styles.mapPreview}>
          <MapView
            mapType="standard"
            style={StyleSheet.absoluteFillObject}
            initialRegion={{
              latitude: 20.5937,
              longitude: 78.9629,
              latitudeDelta: 12,
              longitudeDelta: 12,
            }}
            region={
              location
                ? {
                    ...location,
                    latitudeDelta: 0.02,
                    longitudeDelta: 0.02,
                  }
                : undefined
            }
            showsUserLocation={Boolean(location)}
            showsMyLocationButton={Boolean(location)}
          >
            {location ? <Marker coordinate={location} title="You are here" /> : null}
          </MapView>
          <View style={styles.mapLabel}>
            <MaterialCommunityIcons
              color={location ? "#12b76a" : theme.colors.primary}
              name={location ? "crosshairs-gps" : "map-marker-alert-outline"}
              size={16}
            />
            <Text style={styles.mapLabelText}>
              {location ? "Current location" : "Map"}
            </Text>
          </View>
        </View>
        {locationError ? (
          <Pressable onPress={loadCurrentLocation} style={styles.locationError}>
            <Text style={styles.locationErrorText}>{locationError}</Text>
          </Pressable>
        ) : null}
        <View style={styles.rideSearchCard}>
          <View style={styles.welcomeCopy}>
            <Text style={styles.searchTitle}>Where are you going?</Text>
            <Text style={styles.searchSubtitle}>Find a ride and share your journey</Text>
          </View>
          <Pressable accessibilityLabel="Swap pickup and destination" style={styles.swapButton}>
            <MaterialCommunityIcons color={theme.colors.primary} name="swap-vertical" size={20} />
          </Pressable>
          <View style={styles.locationRow}>
            <MaterialCommunityIcons color="#12b76a" name="circle" size={14} />
            <TextInput
              onChangeText={setOrigin}
              placeholder={
                locationLoading
                  ? "Finding your current location..."
                  : "Current location or starting point"
              }
              placeholderTextColor={theme.colors.muted}
              style={styles.locationInput}
              value={origin}
            />
            <Pressable
              accessibilityLabel="Use current location as starting point"
              disabled={locationLoading}
              onPress={loadCurrentLocation}
              style={styles.locationButton}
            >
              <MaterialCommunityIcons
                color={locationLoading ? theme.colors.primary : theme.colors.muted}
                name="crosshairs-gps"
                size={20}
              />
            </Pressable>
          </View>
          <View style={styles.locationDivider} />
          <View style={styles.locationRow}>
            <MaterialCommunityIcons color={theme.colors.primary} name="map-marker-outline" size={18} />
            <TextInput
              onFocus={() => setDestinationFocused(true)}
              onChangeText={setDestination}
              placeholder="Enter destination"
              placeholderTextColor={theme.colors.muted}
              style={styles.locationInput}
              value={destination}
            />
            <MaterialCommunityIcons color={theme.colors.muted} name="chevron-right" size={20} />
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
          <Pressable disabled={searching} onPress={searchRides} style={styles.findRideButton}>
            <MaterialCommunityIcons color={theme.colors.white} name="magnify" size={21} />
            <Text style={styles.primaryButtonText}>{searching ? "Searching..." : "Find a ride"}</Text>
          </Pressable>
        </View>
        {searchError ? <Text style={styles.searchError}>{searchError}</Text> : null}
        {rides.length ? (
          <View>
            <Text style={styles.sectionTitle}>
              {rides.length} ride{rides.length === 1 ? "" : "s"} found
            </Text>
            {rides.map((ride) => (
              <RideCard
                booking={bookingRideId === ride.id}
                key={ride.id}
                onBook={() => handleBookRide(ride)}
                onSeatsChange={(value) => setBookingSeats((current) => ({ ...current, [ride.id]: value }))}
                seatsValue={bookingSeats[ride.id] || "1"}
                ride={ride}
              />
            ))}
          </View>
        ) : null}
        <Text style={styles.quickActionsTitle}>Quick actions</Text>
        <View style={styles.quickActions}>
          <QuickAction icon="car-outline" label="Offer Ride" onPress={() => setActiveTab("rides")} />
          <QuickAction icon="account-group-outline" label="Find Ride" onPress={() => setActiveTab("home")} />
          <QuickAction icon="calendar-check-outline" label="My Rides" onPress={() => setActiveTab("rides")} />
          <QuickAction icon="star-outline" label="Favorites" onPress={() => setActiveTab("home")} />
        </View>
        <View style={styles.sectionRow}>
          <Text style={styles.sectionTitle}>Ride with confidence</Text>
          <MaterialCommunityIcons color={theme.colors.primary} name="shield-check-outline" size={22} />
        </View>
        <View style={styles.featureRow}>
          <View style={styles.featureCard}>
            <MaterialCommunityIcons color={theme.colors.primary} name="account-group-outline" size={24} />
            <Text style={styles.featureTitle}>Share the ride</Text>
            <Text style={styles.featureText}>Save money with carpooling.</Text>
          </View>
          <View style={styles.featureCard}>
            <MaterialCommunityIcons color={theme.colors.primary} name="shield-check-outline" size={24} />
            <Text style={styles.featureTitle}>Travel safely</Text>
            <Text style={styles.featureText}>Verified drivers and riders.</Text>
          </View>
        </View>
        <View style={styles.promoBanner}>
          <View style={styles.promoCopy}>
            <Text style={styles.promoTitle}>Carpool, Save & Reduce Emissions</Text>
            <Text style={styles.promoText}>A smarter and greener way to travel.</Text>
          </View>
          <MaterialCommunityIcons color="#b7f7cb" name="leaf" size={58} />
        </View>
        <View style={styles.rideChatCard}>
          <Text style={styles.sectionTitle}>Share a route with nearby riders</Text>
          <Text style={styles.featureText}>Post your route, discuss the details, and agree before booking.</Text>
          <RideChatCenter token={token} userId={user.id} />
        </View>
      </>
    );
  }

  return (
    <View style={styles.container}>
      <ScrollView contentContainerStyle={styles.content}>
        <DashboardHeader
          activeTab={activeTab}
          dashboardLabel={activeTab === "home" ? "Ride • Share • Save" : ({ home: t.home, rides: t.rides, chat: t.chat, profile: t.profile }[activeTab])}
          onNotificationPress={() => setActiveTab("rides")}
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
      <DashboardBottomNav items={navigationItems} activeTab={activeTab} onChange={setActiveTab} labels={{ home: t.home, rides: t.rides, chat: t.chat, profile: t.profile }} />
    </View>
  );
}

function getInitials(name) {
  return String(name || "Rider")
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0].toUpperCase())
    .join("");
}

function ProfileStat({ icon, label, value }) {
  return (
    <View style={styles.profileStat}>
      <MaterialCommunityIcons color={theme.colors.primary} name={icon} size={20} />
      <Text style={styles.profileStatValue}>{value}</Text>
      <Text style={styles.profileStatLabel}>{label}</Text>
    </View>
  );
}

function DetailRow({ icon, label, value }) {
  return (
    <View style={styles.detailRow}>
      <MaterialCommunityIcons color={theme.colors.primary} name={icon} size={21} />
      <View style={styles.detailCopy}>
        <Text style={styles.detailLabel}>{label}</Text>
        <Text style={styles.detailValue}>{value}</Text>
      </View>
    </View>
  );
}

function ActionRow({ icon, label, value }) {
  return (
    <Pressable style={styles.detailRow}>
      <MaterialCommunityIcons color={theme.colors.primary} name={icon} size={21} />
      <View style={styles.detailCopy}>
        <Text style={styles.detailLabel}>{label}</Text>
        {value ? <Text style={styles.detailValue}>{value}</Text> : null}
      </View>
      <MaterialCommunityIcons color={theme.colors.muted} name="chevron-right" size={20} />
    </Pressable>
  );
}

function HomeIllustration() {
  return (
    <View pointerEvents="none" style={styles.homeIllustration}>
      <View style={styles.cityline}>
        <View style={[styles.building, styles.buildingShort]} />
        <View style={[styles.building, styles.buildingTall]} />
        <View style={[styles.building, styles.buildingMedium]} />
      </View>
      <MaterialCommunityIcons color="#b9e2ff" name="cloud-outline" size={28} style={styles.cloudOne} />
      <MaterialCommunityIcons color="#d5efff" name="cloud-outline" size={22} style={styles.cloudTwo} />
      <MaterialCommunityIcons color="#12b76a" name="map-marker" size={32} style={styles.heroPin} />
      <View style={styles.heroRoad} />
      <View style={styles.heroCar}>
        <MaterialCommunityIcons color={theme.colors.primary} name="car-side" size={50} />
        <View style={styles.carWheelOne} />
        <View style={styles.carWheelTwo} />
      </View>
    </View>
  );
}

function QuickAction({ icon, label, onPress }) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={styles.quickAction}>
      <View style={styles.quickActionIcon}>
        <MaterialCommunityIcons color={theme.colors.primary} name={icon} size={23} />
      </View>
      <Text style={styles.quickActionLabel}>{label}</Text>
    </Pressable>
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
              accessibilityLabel={`${seatCount} ${label.toLowerCase()}`}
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

function RideCard({
  booked,
  booking,
  history,
  onBook,
  onCancel,
  onComplete,
  onRatingChange,
  onReview,
  onSeatsChange,
  onSubmitReview,
  reviewOpen,
  reviewRating,
  ride,
  seatsValue,
}) {
  const departure = new Date(ride.departure_time);
  return (
    <View style={styles.rideCard}>
      <View style={styles.rideCardHeader}>
        <View style={styles.rideRoute}>
          <Text style={styles.ridePlace}>{ride.origin}</Text>
          <MaterialCommunityIcons color={theme.colors.primary} name="arrow-right" size={18} />
          <Text style={styles.ridePlace}>{ride.destination}</Text>
        </View>
        <Text style={styles.ridePrice}>
          {Number(ride.price) ? `₹${Number(ride.price).toFixed(0)}` : "Free"}
        </Text>
      </View>
      <View style={styles.rideMeta}>
        <MaterialCommunityIcons color={theme.colors.primary} name="clock-outline" size={17} />
        <Text style={styles.rideMetaText}>
          {departure.toLocaleDateString()} · {departure.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}
        </Text>
      </View>
      <View style={styles.rideMeta}>
        <MaterialCommunityIcons color={theme.colors.primary} name="account-outline" size={17} />
        <Text style={styles.rideMetaText}>
          {ride.driver_name}
          {ride.available_seats
            ? ` · ${ride.available_seats} seat${ride.available_seats === 1 ? "" : "s"} available`
            : ride.booked_seats
              ? ` · ${ride.booked_seats} seat${ride.booked_seats === 1 ? "" : "s"} booked`
              : ""}
        </Text>
      </View>
      {onBook ? (
        <SeatSelector
          label="Seats to book"
          max={Number(ride.available_seats) || 1}
          onChange={onSeatsChange}
          value={seatsValue}
        />
      ) : null}
      {onBook ? (
        <Pressable disabled={booking} onPress={onBook} style={styles.bookButton}>
          <Text style={styles.bookButtonText}>{booking ? "Booking..." : "Book this ride"}</Text>
        </Pressable>
      ) : (
        <View style={styles.rideStatus}>
          <Text style={styles.rideStatusText}>
            {booked
              ? ride.booking_status === "requested"
                ? "Pending driver confirmation"
                : "Scheduled"
              : history
                ? "Ride history"
                : ride.booking_status}
          </Text>
        </View>
      )}
      {history && onReview ? (
        <Pressable onPress={onReview} style={styles.reviewButton}>
          <Text style={styles.bookButtonText}>Rate this ride</Text>
        </Pressable>
      ) : null}
      {onCancel && ["requested", "confirmed"].includes(ride.booking_status) ? (
        <Pressable onPress={onCancel} style={styles.cancelButton}>
          <Text style={styles.cancelButtonText}>Cancel booking</Text>
        </Pressable>
      ) : null}
      {onComplete &&
      ride.booking_status === "confirmed" &&
      new Date(ride.departure_time) <= new Date() ? (
        <Pressable onPress={onComplete} style={styles.completeRideButton}>
          <Text style={styles.completeRideText}>Mark ride completed</Text>
        </Pressable>
      ) : null}
      {reviewOpen ? (
        <View style={styles.reviewPanel}>
          <Text style={styles.reviewTitle}>How was your ride?</Text>
          <View style={styles.ratingRow}>
            {[1, 2, 3, 4, 5].map((rating) => (
              <Pressable key={rating} onPress={() => onRatingChange(rating)}>
                <MaterialCommunityIcons
                  color={rating <= reviewRating ? "#f79009" : theme.colors.borderStrong}
                  name={rating <= reviewRating ? "star" : "star-outline"}
                  size={28}
                />
              </Pressable>
            ))}
          </View>
          <Pressable onPress={onSubmitReview} style={styles.submitReviewButton}>
            <Text style={styles.submitReviewText}>Submit review</Text>
          </Pressable>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  actionCard: {
    alignItems: "center",
    backgroundColor: theme.colors.card,
    borderColor: theme.colors.borderStrong,
    borderRadius: theme.radius.card,
    borderWidth: 1,
    flexDirection: "row",
    marginTop: theme.spacing.small,
    padding: theme.spacing.medium,
  },
  actionCopy: { flex: 1, marginLeft: theme.spacing.medium },
  actionIcon: {
    alignItems: "center",
    backgroundColor: theme.colors.primarySoft,
    borderRadius: theme.radius.input,
    height: 48,
    justifyContent: "center",
    width: 48,
  },
  actionText: { color: theme.colors.muted, fontSize: 12, marginTop: 4 },
  actionTitle: { color: theme.colors.text, fontWeight: "700" },
  featureCard: {
    backgroundColor: theme.colors.card,
    borderColor: theme.colors.borderStrong,
    borderRadius: theme.radius.card,
    borderWidth: 1,
    flex: 1,
    minHeight: 128,
    padding: theme.spacing.medium,
  },
  featureRow: { flexDirection: "row", gap: theme.spacing.small },
  featureText: { color: theme.colors.muted, fontSize: 12, lineHeight: 17, marginTop: 6 },
  featureTitle: { color: theme.colors.text, fontSize: 14, fontWeight: "700", marginTop: 14 },
  promoBanner: {
    alignItems: "center",
    backgroundColor: theme.colors.primary,
    borderRadius: theme.radius.card,
    flexDirection: "row",
    justifyContent: "space-between",
    marginTop: theme.spacing.large,
    overflow: "hidden",
    padding: theme.spacing.medium,
  },
  rideChatCard: {
    backgroundColor: theme.colors.card,
    borderColor: theme.colors.borderStrong,
    borderRadius: theme.radius.card,
    borderWidth: 1,
    marginTop: theme.spacing.large,
    padding: theme.spacing.medium,
  },
  promoCopy: { flex: 1, marginRight: theme.spacing.small },
  promoText: { color: "#dbeafe", fontSize: 12, lineHeight: 17, marginTop: 5 },
  promoTitle: { color: theme.colors.white, fontSize: 16, fontWeight: "800", lineHeight: 21 },
  quickAction: { alignItems: "center", flex: 1 },
  quickActionIcon: {
    alignItems: "center",
    backgroundColor: theme.colors.primarySoft,
    borderRadius: 14,
    height: 52,
    justifyContent: "center",
    width: 52,
  },
  quickActionLabel: { color: theme.colors.text, fontSize: 11, fontWeight: "600", marginTop: 8, textAlign: "center" },
  quickActions: { flexDirection: "row", justifyContent: "space-between", marginTop: theme.spacing.small },
  quickActionsTitle: { color: theme.colors.text, fontSize: 18, fontWeight: "700", marginTop: theme.spacing.large },
  brandAccent: { color: theme.colors.primary },
  brandLockup: { alignItems: "center", flexDirection: "row" },
  brandMark: {
    alignItems: "center",
    backgroundColor: theme.colors.primary,
    borderRadius: 18,
    height: 36,
    justifyContent: "center",
    marginRight: 8,
    width: 36,
  },
  brandName: { color: theme.colors.text, fontSize: 19, fontWeight: "800" },
  brandTagline: { color: theme.colors.muted, fontSize: 9, marginTop: 1 },
  homeAvatar: {
    alignItems: "center",
    backgroundColor: theme.colors.white,
    borderColor: "rgba(255,255,255,0.65)",
    borderRadius: 28,
    borderWidth: 2,
    height: 56,
    justifyContent: "center",
    width: 56,
  },
  homeAvatarImage: { borderRadius: 26, height: 52, width: 52 },
  homeAvatarText: { color: theme.colors.primary, fontSize: 17, fontWeight: "800" },
  homeHero: {
    backgroundColor: "#e8f1ff",
    borderRadius: theme.radius.card,
    marginTop: theme.spacing.medium,
    minHeight: 190,
    overflow: "hidden",
    padding: theme.spacing.large,
    position: "relative",
  },
  homeHeroCopy: { maxWidth: "61%", zIndex: 2 },
  homeHeroSubtitle: { color: theme.colors.muted, fontSize: 12, lineHeight: 18, marginTop: 9 },
  homeHeroTitle: { color: theme.colors.text, fontSize: 24, fontWeight: "800", lineHeight: 28 },
  homeHeroTitleAccent: { color: theme.colors.primary, fontSize: 24, fontWeight: "800", lineHeight: 28 },
  homeIllustration: { bottom: 0, height: 155, position: "absolute", right: 0, width: "48%" },
  cityline: { alignItems: "flex-end", bottom: 45, flexDirection: "row", gap: 4, position: "absolute", right: 10 },
  building: { backgroundColor: "#c5e1ff", width: 20 },
  buildingShort: { height: 30 },
  buildingTall: { height: 55 },
  buildingMedium: { height: 40 },
  cloudOne: { position: "absolute", right: 54, top: 8 },
  cloudTwo: { position: "absolute", right: 5, top: 34 },
  heroPin: { position: "absolute", right: 48, top: 45 },
  heroRoad: { backgroundColor: "#c6ddf7", bottom: 0, height: 40, left: -20, position: "absolute", transform: [{ rotate: "-10deg" }], width: 220 },
  heroCar: { bottom: 18, left: 18, position: "absolute" },
  carWheelOne: { backgroundColor: theme.colors.text, borderRadius: 4, bottom: 0, height: 8, left: 13, position: "absolute", width: 8 },
  carWheelTwo: { backgroundColor: theme.colors.text, borderRadius: 4, bottom: 0, height: 8, position: "absolute", right: 10, width: 8 },
  avatar: {
    alignItems: "center",
    backgroundColor: theme.colors.primarySoft,
    borderColor: theme.colors.borderStrong,
    borderRadius: 44,
    borderWidth: 1,
    height: 88,
    justifyContent: "center",
    width: 88,
  },
  bottomBar: {
    backgroundColor: theme.colors.card,
    borderTopColor: theme.colors.borderStrong,
    borderTopWidth: 1,
    flexDirection: "row",
    paddingBottom: 14,
    paddingTop: 12,
  },
  container: { backgroundColor: theme.colors.background, flex: 1 },
  content: {
    paddingBottom: theme.spacing.medium,
    paddingHorizontal: theme.spacing.medium,
    paddingTop: theme.spacing.top,
  },
  detailCopy: { flex: 1, marginLeft: theme.spacing.medium },
  detailLabel: { color: theme.colors.muted, fontSize: 12 },
  detailRow: {
    alignItems: "center",
    borderBottomColor: theme.colors.border,
    borderBottomWidth: 1,
    flexDirection: "row",
    minHeight: 62,
  },
  detailValue: { color: theme.colors.text, fontWeight: "600", marginTop: 3 },
  detailsCard: {
    backgroundColor: theme.colors.card,
    borderColor: theme.colors.borderStrong,
    borderRadius: theme.radius.card,
    borderWidth: 1,
    paddingHorizontal: theme.spacing.medium,
  },
  emptyCard: {
    alignItems: "center",
    backgroundColor: theme.colors.cardAccent,
    borderColor: theme.colors.borderStrong,
    borderRadius: theme.radius.card,
    borderWidth: 1,
    marginTop: theme.spacing.medium,
    padding: theme.spacing.large,
  },
  emptyIcon: {
    alignItems: "center",
    backgroundColor: theme.colors.primarySoft,
    borderRadius: 32,
    height: 64,
    justifyContent: "center",
    width: 64,
  },
  emptyText: { color: theme.colors.muted, lineHeight: 20, marginTop: 8, textAlign: "center" },
  emptyTitle: { color: theme.colors.text, fontSize: 20, fontWeight: "700", marginTop: 16 },
  eyebrow: { color: "#bfdbfe", fontSize: 11, fontWeight: "700", letterSpacing: 1 },
  navItem: { alignItems: "center", flex: 1 },
  navLabel: { color: theme.colors.muted, fontSize: 11, marginTop: 4 },
  navLabelActive: { color: theme.colors.primary, fontWeight: "700" },
  primaryButton: {
    alignItems: "center",
    backgroundColor: theme.colors.primary,
    borderRadius: theme.radius.input,
    flexDirection: "row",
    marginTop: theme.spacing.medium,
    paddingHorizontal: theme.spacing.medium,
    paddingVertical: theme.spacing.small,
  },
  primaryButtonText: { color: theme.colors.white, fontWeight: "700", marginLeft: 8 },
  rideSearchCard: {
    backgroundColor: theme.colors.white,
    borderColor: theme.colors.borderStrong,
    borderRadius: theme.radius.card,
    borderWidth: 1,
    elevation: 3,
    marginTop: theme.spacing.medium,
    padding: theme.spacing.medium,
    shadowColor: "#101828",
    shadowOffset: { height: 2, width: 0 },
    shadowOpacity: 0.12,
    shadowRadius: 5,
  },
  searchTitle: { color: theme.colors.text, fontSize: 20, fontWeight: "700" },
  searchSubtitle: { color: theme.colors.muted, fontSize: 12, marginTop: 4 },
  swapButton: {
    alignItems: "center",
    backgroundColor: theme.colors.primarySoft,
    borderRadius: 18,
    height: 36,
    justifyContent: "center",
    position: "absolute",
    right: 16,
    top: 17,
    width: 36,
  },
  locationRow: { alignItems: "center", flexDirection: "row", paddingVertical: 13 },
  locationText: { color: theme.colors.text, flex: 1, fontSize: 14, marginLeft: 10 },
  locationPlaceholder: { color: theme.colors.muted, flex: 1, fontSize: 14, marginLeft: 10 },
  locationInput: { color: theme.colors.text, flex: 1, fontSize: 14, marginLeft: 10, paddingVertical: 0 },
  locationButton: { padding: 4 },
  locationDivider: { backgroundColor: theme.colors.border, height: 1, marginLeft: 24 },
  suggestionsCard: {
    backgroundColor: theme.colors.white,
    borderColor: theme.colors.borderStrong,
    borderRadius: theme.radius.input,
    borderWidth: 1,
    marginLeft: 24,
    overflow: "hidden",
  },
  suggestionRow: {
    alignItems: "center",
    borderBottomColor: theme.colors.border,
    borderBottomWidth: 1,
    flexDirection: "row",
    paddingHorizontal: theme.spacing.small,
    paddingVertical: 11,
  },
  suggestionText: {
    color: theme.colors.text,
    flex: 1,
    fontSize: 13,
    marginLeft: theme.spacing.small,
  },
  suggestionHint: {
    color: theme.colors.muted,
    fontSize: 13,
    padding: theme.spacing.small,
  },
  suggestionError: {
    color: theme.colors.error,
    fontSize: 13,
    padding: theme.spacing.small,
  },
  findRideButton: {
    alignItems: "center",
    backgroundColor: theme.colors.primary,
    borderRadius: theme.radius.input,
    flexDirection: "row",
    justifyContent: "center",
    marginTop: theme.spacing.small,
    padding: 13,
  },
  mapPreview: {
    backgroundColor: "#dcecf2",
    borderRadius: theme.radius.card,
    height: 230,
    overflow: "hidden",
    position: "relative",
  },
  searchPanel: {
    backgroundColor: theme.colors.card,
    borderColor: theme.colors.borderStrong,
    borderRadius: theme.radius.card,
    borderWidth: 1,
    marginTop: theme.spacing.medium,
    padding: theme.spacing.medium,
  },
  searchInput: {
    backgroundColor: theme.colors.background,
    borderColor: theme.colors.borderStrong,
    borderRadius: theme.radius.input,
    borderWidth: 1,
    color: theme.colors.text,
    marginTop: theme.spacing.small,
    paddingHorizontal: theme.spacing.medium,
    paddingVertical: 11,
  },
  searchFilters: { flexDirection: "row", gap: theme.spacing.small },
  dateInput: { flex: 1 },
  seatsInput: { width: 90 },
  searchError: { color: theme.colors.error, marginTop: theme.spacing.small },
  rideCard: {
    backgroundColor: theme.colors.card,
    borderColor: theme.colors.borderStrong,
    borderRadius: theme.radius.card,
    borderWidth: 1,
    marginTop: theme.spacing.small,
    padding: theme.spacing.medium,
  },
  rideCardHeader: { alignItems: "center", flexDirection: "row", justifyContent: "space-between" },
  rideRoute: { alignItems: "center", flex: 1, flexDirection: "row", gap: 6 },
  ridePlace: { color: theme.colors.text, flexShrink: 1, fontSize: 14, fontWeight: "700" },
  ridePrice: { color: theme.colors.primary, fontSize: 16, fontWeight: "800" },
  rideMeta: { alignItems: "center", flexDirection: "row", marginTop: 10 },
  rideMetaText: { color: theme.colors.muted, fontSize: 13, marginLeft: 8 },
  bookButton: {
    alignItems: "center",
    borderColor: theme.colors.primary,
    borderRadius: theme.radius.input,
    borderWidth: 1,
    marginTop: theme.spacing.medium,
    padding: 10,
  },
  bookButtonText: { color: theme.colors.primary, fontWeight: "700" },
  reviewButton: {
    alignItems: "center",
    borderColor: theme.colors.borderStrong,
    borderRadius: theme.radius.input,
    borderWidth: 1,
    marginTop: theme.spacing.small,
    padding: 10,
  },
  reviewPanel: {
    backgroundColor: theme.colors.primarySoft,
    borderRadius: theme.radius.input,
    marginTop: theme.spacing.small,
    padding: theme.spacing.small,
  },
  reviewTitle: { color: theme.colors.text, fontSize: 13, fontWeight: "700" },
  ratingRow: { flexDirection: "row", justifyContent: "center", marginVertical: 6 },
  submitReviewButton: {
    alignItems: "center",
    backgroundColor: theme.colors.primary,
    borderRadius: theme.radius.input,
    padding: 9,
  },
  submitReviewText: { color: theme.colors.white, fontSize: 12, fontWeight: "700" },
  cancelButton: { alignItems: "center", borderColor: theme.colors.error, borderRadius: theme.radius.input, borderWidth: 1, marginTop: theme.spacing.small, padding: 10 },
  cancelButtonText: { color: theme.colors.error, fontWeight: "700" },
  completeRideButton: { alignItems: "center", backgroundColor: theme.colors.primary, borderRadius: theme.radius.input, marginTop: theme.spacing.small, padding: 10 },
  completeRideText: { color: theme.colors.white, fontWeight: "700" },
  seatSelector: { backgroundColor: theme.colors.background, borderColor: theme.colors.borderStrong, borderRadius: theme.radius.input, borderWidth: 1, marginTop: theme.spacing.small, padding: 10 },
  seatSelectorLabel: { color: theme.colors.text, fontSize: 13, fontWeight: "700" },
  seatSelectorHint: { color: theme.colors.muted, fontSize: 11, marginTop: 2 },
  seatOptions: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 8 },
  seatOption: { alignItems: "center", backgroundColor: theme.colors.card, borderColor: theme.colors.borderStrong, borderRadius: 18, borderWidth: 1, height: 36, justifyContent: "center", width: 36 },
  seatOptionSelected: { backgroundColor: theme.colors.primary, borderColor: theme.colors.primary },
  seatOptionText: { color: theme.colors.text, fontSize: 14, fontWeight: "700" },
  seatOptionTextSelected: { color: theme.colors.white },
  rideStatus: {
    alignSelf: "flex-start",
    backgroundColor: theme.colors.primarySoft,
    borderRadius: theme.radius.pill,
    marginTop: theme.spacing.medium,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  rideStatusText: { color: theme.colors.primary, fontSize: 12, fontWeight: "700" },
  mapGrid: {
    backgroundColor: "#cde1e7",
    height: 1,
    left: 0,
    position: "absolute",
    right: 0,
    top: 72,
    transform: [{ rotate: "18deg" }],
  },
  mapMarker: {
    alignItems: "center",
    backgroundColor: theme.colors.primary,
    borderColor: theme.colors.white,
    borderRadius: 24,
    borderWidth: 3,
    height: 48,
    justifyContent: "center",
    left: "48%",
    position: "absolute",
    top: "38%",
    width: 48,
  },
  mapLabel: {
    alignItems: "center",
    backgroundColor: theme.colors.white,
    borderRadius: theme.radius.pill,
    bottom: 12,
    flexDirection: "row",
    left: 12,
    paddingHorizontal: 10,
    paddingVertical: 7,
    position: "absolute",
  },
  mapLabelText: { color: theme.colors.text, fontSize: 12, fontWeight: "600", marginLeft: 5 },
  locationError: {
    backgroundColor: "#fffaeb",
    borderColor: "#fedf89",
    borderRadius: theme.radius.input,
    borderWidth: 1,
    marginTop: theme.spacing.small,
    padding: theme.spacing.small,
  },
  locationErrorText: { color: "#b54708", fontSize: 12 },
  sectionRow: { alignItems: "center", flexDirection: "row", justifyContent: "space-between" },
  profileEmail: { color: theme.colors.muted, marginTop: 4 },
  profileHero: {
    alignItems: "center",
    backgroundColor: theme.colors.cardAccent,
    borderColor: theme.colors.borderStrong,
    borderRadius: theme.radius.card,
    borderWidth: 1,
    marginBottom: theme.spacing.large,
    padding: theme.spacing.large,
  },
  profileName: { color: theme.colors.text, fontSize: 22, fontWeight: "700", marginTop: 12 },
  profileAvatar: {
    alignItems: "center",
    backgroundColor: theme.colors.primary,
    borderColor: theme.colors.white,
    borderRadius: 48,
    borderWidth: 4,
    height: 92,
    justifyContent: "center",
    width: 92,
  },
  profileInitials: { color: theme.colors.white, fontSize: 30, fontWeight: "800" },
  profileAvatarImage: { borderRadius: 44, height: 84, width: 84 },
  profileCamera: {
    backgroundColor: theme.colors.primary,
    borderRadius: 12,
    bottom: 0,
    padding: 4,
    position: "absolute",
    right: 0,
  },
  profileVerified: {
    alignItems: "center",
    backgroundColor: "#12b76a",
    borderColor: theme.colors.white,
    borderRadius: 11,
    borderWidth: 2,
    bottom: 76,
    height: 22,
    justifyContent: "center",
    left: 32,
    position: "absolute",
    width: 22,
  },
  profileStats: {
    alignItems: "center",
    backgroundColor: theme.colors.white,
    borderColor: theme.colors.borderStrong,
    borderRadius: theme.radius.card,
    borderWidth: 1,
    flexDirection: "row",
    justifyContent: "space-around",
    marginBottom: theme.spacing.small,
    marginTop: -theme.spacing.small,
    paddingVertical: theme.spacing.medium,
  },
  profileStat: { alignItems: "center", flex: 1 },
  profileStatValue: { color: theme.colors.text, fontSize: 17, fontWeight: "800", marginTop: 4 },
  profileStatLabel: { color: theme.colors.muted, fontSize: 11, marginTop: 2 },
  profileStatDivider: { backgroundColor: theme.colors.border, height: 42, width: 1 },
  sectionTitle: {
    color: theme.colors.text,
    fontSize: 18,
    fontWeight: "700",
    marginBottom: theme.spacing.small,
    marginTop: theme.spacing.large,
  },
  signOutButton: {
    alignItems: "center",
    borderColor: theme.colors.borderStrong,
    borderRadius: theme.radius.input,
    borderWidth: 1,
    flexDirection: "row",
    justifyContent: "center",
    marginTop: theme.spacing.large,
    padding: theme.spacing.medium,
  },
  signOutText: { color: theme.colors.error, fontWeight: "700", marginLeft: 8 },
  statusBadge: {
    alignItems: "center",
    backgroundColor: theme.colors.primarySoft,
    borderRadius: theme.radius.pill,
    flexDirection: "row",
    marginTop: 10,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  statusDot: { backgroundColor: "#12b76a", borderRadius: 4, height: 8, marginRight: 6, width: 8 },
  statusText: { color: "#027a48", fontSize: 12, fontWeight: "600" },
  topBar: {
    alignItems: "center",
    borderBottomColor: theme.colors.borderStrong,
    borderBottomWidth: 1,
    borderTopColor: theme.colors.borderStrong,
    borderTopWidth: 1,
    flexDirection: "row",
    justifyContent: "space-between",
    paddingHorizontal: theme.spacing.small,
    paddingVertical: theme.spacing.small,
  },
  topBarIcon: {
    alignItems: "center",
    backgroundColor: theme.colors.primarySoft,
    borderRadius: 22,
    height: 44,
    justifyContent: "center",
    width: 44,
  },
  topBarActions: { alignItems: "center", flexDirection: "row", gap: theme.spacing.small },
  topBarTitle: { color: theme.colors.text, fontSize: 20, fontWeight: "700" },
  welcomeCard: {
    alignItems: "center",
    backgroundColor: theme.colors.primary,
    borderRadius: theme.radius.card,
    flexDirection: "row",
    justifyContent: "space-between",
    marginTop: theme.spacing.large,
    padding: theme.spacing.large,
  },
  welcomeCopy: { flex: 1, marginRight: theme.spacing.medium },
  welcomeText: { color: "#dbeafe", lineHeight: 20, marginTop: 8 },
  welcomeTitle: { color: theme.colors.white, fontSize: 24, fontWeight: "700", marginTop: 6 },
});
