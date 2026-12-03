import { MaterialCommunityIcons } from "@expo/vector-icons";
import DateTimePicker from "@react-native-community/datetimepicker";
import * as Location from "expo-location";
import { useEffect, useRef, useState } from "react";
import { FlatList, Modal, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { io } from "socket.io-client";
import { SOCKET_URL } from "../constants/config";
import { theme } from "../constants/theme";
import {
  createRide,
  discoverRideChatRooms,
  fetchRideChatMessages,
  fetchRideChatRooms,
  joinRideChatRoom,
  sendRideChatMessage,
} from "../services/api";

export default function RideChatCenter({ token, userId, openSignal = 0 }) {
  const [visible, setVisible] = useState(false);
  const [rooms, setRooms] = useState([]);
  const [discoveries, setDiscoveries] = useState([]);
  const [selected, setSelected] = useState(null);
  const [messages, setMessages] = useState([]);
  const [text, setText] = useState("");
  const [origin, setOrigin] = useState("");
  const [destination, setDestination] = useState("");
  const [locationSuggestions, setLocationSuggestions] = useState([]);
  const [focusedLocation, setFocusedLocation] = useState(null);
  const [locationLoading, setLocationLoading] = useState(false);
  const [locationError, setLocationError] = useState("");
  const [departure, setDeparture] = useState(new Date(Date.now() + 3600000));
  const [showPicker, setShowPicker] = useState(false);
  const [error, setError] = useState("");
  const socketRef = useRef(null);

  useEffect(() => {
    const socket = io(SOCKET_URL, { auth: { token }, autoConnect: false });
    socketRef.current = socket;
    socket.on("new_ride_chat_message", (message) => {
      if (selected?.id === message.room_id) {
        setMessages((current) => current.some((item) => item.id === message.id) ? current : [...current, message]);
      }
      setRooms((current) => current.map((room) => room.id === message.room_id
        ? { ...room, last_message: message.message, last_message_at: message.created_at }
        : room));
    });
    return () => socket.disconnect();
  }, [token, selected?.id]);

  useEffect(() => {
    if (openSignal) openInbox();
  }, [openSignal]);

  useEffect(() => {
    const query = (focusedLocation === "origin" ? origin : destination).trim();
    if (!focusedLocation || query.length < 3) {
      setLocationSuggestions([]);
      return undefined;
    }
    const controller = new AbortController();
    const timeout = setTimeout(async () => {
      setLocationLoading(true);
      setLocationError("");
      try {
        const response = await fetch(
          `https://nominatim.openstreetmap.org/search?format=jsonv2&addressdetails=1&limit=5&countrycodes=in&accept-language=en&q=${encodeURIComponent(query)}`,
          {
            headers: { Accept: "application/json", "Accept-Language": "en", "User-Agent": "RideGo/1.0" },
            signal: controller.signal,
          }
        );
        if (!response.ok) throw new Error("Location search failed");
        const results = await response.json();
        setLocationSuggestions(results.filter((item) => item.address?.country_code === "in"));
      } catch (requestError) {
        if (requestError.name !== "AbortError") {
          setLocationSuggestions([]);
          setLocationError("Location suggestions are unavailable.");
        }
      } finally {
        setLocationLoading(false);
      }
    }, 450);
    return () => {
      clearTimeout(timeout);
      controller.abort();
    };
  }, [origin, destination, focusedLocation]);

  async function loadRooms() {
    try {
      const [joined, available] = await Promise.all([
        fetchRideChatRooms(token),
        discoverRideChatRooms(token),
      ]);
      setRooms(joined);
      setDiscoveries(available);
    } catch (requestError) {
      setError(requestError.message);
    }
  }

  async function postRide() {
    setError("");
    try {
      const ride = await createRide(token, {
        origin,
        destination,
        departureTime: departure.toISOString(),
      });
      setOrigin("");
      setDestination("");
      setRooms((current) => [{ ...ride, id: ride.chat_room_id, ride_id: ride.id, owner_name: "You" }, ...current]);
      await loadRooms();
    } catch (requestError) {
      setError(requestError.message);
    }

  }

  async function useCurrentLocation() {
    setLocationError("");
    try {
      const permission = await Location.requestForegroundPermissionsAsync();
      if (permission.status !== "granted") {
        setLocationError("Location permission is required.");
        return;
      }
      const current = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      const addresses = await Location.reverseGeocodeAsync(current.coords);
      const address = addresses[0];
      const label = [address?.name, address?.street, address?.city || address?.subregion, address?.region]
        .filter(Boolean)
        .filter((value, index, values) => values.indexOf(value) === index)
        .join(", ");
      if (label) {
        setOrigin(label);
        setFocusedLocation(null);
        setLocationSuggestions([]);
      } else {
        setLocationError("Could not find a readable current address.");
      }
    } catch (_error) {
      setLocationError("Unable to read your current location.");
    }
  }

  function applyQuickTime(type) {
    const next = new Date();
    if (type === "tomorrow") next.setDate(next.getDate() + 1);
    if (type === "twoHours") next.setHours(next.getHours() + 2);
    next.setMinutes(0, 0, 0);
    setDeparture(next);
  }

  async function join(room) {
    try {
      await joinRideChatRoom(token, room.id);
      await loadRooms();
      openRoom(room);
    } catch (requestError) {
      setError(requestError.message);
    }
  }

  async function openRoom(room) {
    setSelected(room);
    try {
      setMessages(await fetchRideChatMessages(token, room.id));
      const socket = socketRef.current;
      if (socket) {
        if (!socket.connected) socket.connect();
        socket.emit("join_ride_chat", room.id);
      }
    } catch (requestError) {
      setError(requestError.message);
    }
  }

  async function send() {
    const message = text.trim();
    if (!message || !selected) return;
    setText("");
    const socket = socketRef.current;
    if (socket?.connected) {
      socket.emit("send_ride_chat_message", { roomId: selected.id, message });
    } else {
      const created = await sendRideChatMessage(token, selected.id, message);
      setMessages((current) => [...current, created]);
    }
  }

  function openInbox() {
    setVisible(true);
    loadRooms();
  }

  function formatDeparture(value) {
    if (!value) return "Departure time not set";
    return new Date(value).toLocaleString([], {
      dateStyle: "medium",
      timeStyle: "short",
    });
  }

  return (
    <>
      <Pressable onPress={openInbox} style={styles.trigger}>
        <MaterialCommunityIcons color={theme.colors.primary} name="account-group-outline" size={21} />
        <Text style={styles.triggerText}>Ride rooms</Text>
      </Pressable>
      <Modal animationType="slide" onRequestClose={() => setVisible(false)} visible={visible}>
        <View style={styles.modal}>
          <View style={styles.header}>
            <Text style={styles.title}>{selected ? `${selected.origin} to ${selected.destination}` : "Ride rooms"}</Text>
            <Pressable onPress={() => { setSelected(null); setVisible(false); }}>
              <MaterialCommunityIcons color={theme.colors.text} name="close" size={25} />
            </Pressable>
          </View>
          {error ? <Text style={styles.error}>{error}</Text> : null}
          {selected ? (
            <>
              <View style={styles.routePost}>
                <View style={styles.routePostHeading}>
                  <View style={styles.routePostIcon}>
                    <MaterialCommunityIcons color={theme.colors.primary} name="map-marker-path" size={24} />
                  </View>
                  <View style={styles.routePostHeadingCopy}>
                    <Text style={styles.routePostLabel}>SHARED ROUTE REQUEST</Text>
                    <Text style={styles.routePostHint}>People joining this room are coordinating one vehicle together.</Text>
                  </View>
                </View>
                <View style={styles.routeLine}>
                  <View style={styles.routePoint}>
                    <MaterialCommunityIcons color="#2E9B62" name="circle" size={13} />
                    <View style={styles.routePointCopy}>
                      <Text style={styles.routePointLabel}>FROM</Text>
                      <Text style={styles.routePointValue}>{selected.origin}</Text>
                    </View>
                  </View>
                  <View style={styles.routeConnector} />
                  <View style={styles.routePoint}>
                    <MaterialCommunityIcons color="#D94F4F" name="map-marker" size={17} />
                    <View style={styles.routePointCopy}>
                      <Text style={styles.routePointLabel}>TO</Text>
                      <Text style={styles.routePointValue}>{selected.destination}</Text>
                    </View>
                  </View>
                </View>
                <View style={styles.routePostDetails}>
                  <View style={styles.routeDetail}>
                    <MaterialCommunityIcons color={theme.colors.primary} name="clock-outline" size={18} />
                    <Text style={styles.routeDetailText}>{formatDeparture(selected.departure_time)}</Text>
                  </View>
                  <View style={styles.routeDetail}>
                    <MaterialCommunityIcons color={theme.colors.primary} name="account-outline" size={18} />
                    <Text style={styles.routeDetailText}>Posted by {selected.owner_name || "Rider"}</Text>
                  </View>
                </View>
              </View>
              <FlatList
                contentContainerStyle={styles.messages}
                data={messages}
                keyExtractor={(item) => String(item.id)}
                renderItem={({ item }) => (
                  <View style={[styles.bubble, Number(item.sender_id) === Number(userId) ? styles.mine : styles.theirs]}>
                    <Text style={Number(item.sender_id) === Number(userId) ? styles.mineText : styles.theirText}>{item.message}</Text>
                  </View>
                )}
              />
              <View style={styles.composer}>
                <TextInput onChangeText={setText} onSubmitEditing={send} placeholder="Discuss route and price..." style={styles.input} value={text} />
                <Pressable disabled={!text.trim()} onPress={send} style={styles.send}><MaterialCommunityIcons color={theme.colors.white} name="send" size={19} /></Pressable>
              </View>
            </>
          ) : (
            <FlatList
              contentContainerStyle={styles.list}
              data={[...rooms, ...discoveries.filter((item) => !rooms.some((room) => room.id === item.id))]}
              keyExtractor={(item) => String(item.id)}
              ListHeaderComponent={
                <View style={styles.postCard}>
                  <Text style={styles.sectionTitle}>Post your route</Text>
                  <View style={styles.locationField}>
                    <TextInput onChangeText={setOrigin} onFocus={() => setFocusedLocation("origin")} placeholder="Starting point" style={styles.locationInput} value={origin} />
                    <Pressable accessibilityLabel="Use current location" onPress={useCurrentLocation} style={styles.locationButton}>
                      <MaterialCommunityIcons color={theme.colors.primary} name="crosshairs-gps" size={21} />
                    </Pressable>
                  </View>
                  <TextInput onChangeText={setDestination} onFocus={() => setFocusedLocation("destination")} placeholder="Destination" style={styles.inputField} value={destination} />
                  {locationLoading ? <Text style={styles.hint}>Searching locations...</Text> : null}
                  {locationError ? <Text style={styles.error}>{locationError}</Text> : null}
                  {locationSuggestions.map((item) => (
                    <Pressable key={item.place_id} onPress={() => { focusedLocation === "origin" ? setOrigin(item.display_name) : setDestination(item.display_name); setFocusedLocation(null); setLocationSuggestions([]); }} style={styles.suggestion}>
                      <MaterialCommunityIcons color={theme.colors.primary} name="map-marker-outline" size={18} />
                      <Text numberOfLines={2} style={styles.suggestionText}>{item.display_name}</Text>
                    </Pressable>
                  ))}
                  <Pressable onPress={() => setShowPicker(true)} style={styles.inputField}><Text>{departure.toLocaleString()}</Text></Pressable>
                  <View style={styles.quickRow}>
                    <Pressable onPress={() => applyQuickTime("twoHours")} style={styles.quickChip}><Text style={styles.quickText}>In 2 hours</Text></Pressable>
                    <Pressable onPress={() => applyQuickTime("today")} style={styles.quickChip}><Text style={styles.quickText}>Today</Text></Pressable>
                    <Pressable onPress={() => applyQuickTime("tomorrow")} style={styles.quickChip}><Text style={styles.quickText}>Tomorrow</Text></Pressable>
                  </View>
                  {showPicker ? (
                    <DateTimePicker
                      minimumDate={new Date()}
                      mode="date"
                      onChange={(_event, value) => {
                        setShowPicker(false);
                        if (value) {
                          const next = new Date(departure);
                          next.setFullYear(value.getFullYear(), value.getMonth(), value.getDate());
                          setDeparture(next);
                        }
                      }}
                      value={departure}
                    />
                  ) : null}
                  <Text style={styles.helper}>No vehicle, seats, or price are required. People join this room to coordinate a shared vehicle and reduce the fare together.</Text>
                  <Pressable onPress={postRide} style={styles.postButton}><Text style={styles.postButtonText}>Post route and open chat</Text></Pressable>
                </View>
              }
              renderItem={({ item }) => (
                <View style={styles.roomRow}>
                  <MaterialCommunityIcons color={theme.colors.primary} name="map-marker-path" size={23} />
                  <View style={styles.copy}><Text style={styles.roomTitle}>{item.origin} to {item.destination}</Text><Text style={styles.preview}>{item.owner_name} · {formatDeparture(item.departure_time)}</Text></View>
                  {rooms.some((room) => room.id === item.id) ? <Pressable onPress={() => openRoom(item)}><Text style={styles.action}>Chat</Text></Pressable> : <Pressable onPress={() => join(item)}><Text style={styles.action}>Join</Text></Pressable>}
                </View>
              )}
            />
          )}
        </View>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  modal: { backgroundColor: theme.colors.background, flex: 1, paddingTop: 32 },
  header: { alignItems: "center", borderBottomColor: theme.colors.border, borderBottomWidth: 1, flexDirection: "row", justifyContent: "space-between", padding: 16 },
  title: { color: theme.colors.text, flex: 1, fontSize: 19, fontWeight: "700" },
  error: { color: theme.colors.error, padding: 10, textAlign: "center" },
  list: { padding: 16 },
  routePost: { backgroundColor: theme.colors.white, borderBottomColor: theme.colors.border, borderBottomWidth: 1, padding: 16 },
  routePostHeading: { alignItems: "center", flexDirection: "row" },
  routePostIcon: { alignItems: "center", backgroundColor: theme.colors.primarySoft, borderRadius: 24, height: 46, justifyContent: "center", width: 46 },
  routePostHeadingCopy: { flex: 1, marginLeft: 11 },
  routePostLabel: { color: theme.colors.primary, fontSize: 12, fontWeight: "800", letterSpacing: 0.6 },
  routePostHint: { color: theme.colors.muted, fontSize: 12, lineHeight: 17, marginTop: 3 },
  routeLine: { marginTop: 16 },
  routePoint: { alignItems: "flex-start", flexDirection: "row" },
  routePointCopy: { flex: 1, marginLeft: 9 },
  routePointLabel: { color: theme.colors.muted, fontSize: 10, fontWeight: "800", letterSpacing: 0.7 },
  routePointValue: { color: theme.colors.text, fontSize: 15, fontWeight: "600", lineHeight: 20, marginTop: 2 },
  routeConnector: { borderLeftColor: theme.colors.border, borderLeftWidth: 1, height: 12, marginLeft: 6, marginVertical: 2 },
  routePostDetails: { borderTopColor: theme.colors.border, borderTopWidth: 1, marginTop: 14, paddingTop: 11 },
  routeDetail: { alignItems: "center", flexDirection: "row", marginTop: 4 },
  routeDetailText: { color: theme.colors.text, fontSize: 12, marginLeft: 8 },
  postCard: { backgroundColor: theme.colors.white, borderRadius: 18, marginBottom: 16, padding: 16 },
  sectionTitle: { color: theme.colors.text, fontSize: 18, fontWeight: "700", marginBottom: 8 },
  inputField: { backgroundColor: theme.colors.input, borderColor: theme.colors.border, borderRadius: 12, borderWidth: 1, marginTop: 8, padding: 12 },
  locationField: { alignItems: "center", backgroundColor: theme.colors.input, borderColor: theme.colors.border, borderRadius: 12, borderWidth: 1, flexDirection: "row", marginTop: 8 },
  locationInput: { flex: 1, padding: 12 },
  locationButton: { padding: 10 },
  hint: { color: theme.colors.muted, fontSize: 12, marginTop: 6 },
  suggestion: { alignItems: "center", backgroundColor: theme.colors.primarySoft, borderRadius: 10, flexDirection: "row", marginTop: 4, padding: 9 },
  suggestionText: { color: theme.colors.text, flex: 1, fontSize: 12, marginLeft: 7 },
  quickRow: { flexDirection: "row", gap: 6, marginTop: 8 },
  quickChip: { backgroundColor: theme.colors.primarySoft, borderRadius: 18, paddingHorizontal: 10, paddingVertical: 8 },
  quickText: { color: theme.colors.primary, fontSize: 12, fontWeight: "700" },
  helper: { color: theme.colors.muted, fontSize: 12, lineHeight: 17, marginTop: 10 },
  postButton: { backgroundColor: theme.colors.primary, borderRadius: 12, marginTop: 12, padding: 14 },
  postButtonText: { color: theme.colors.white, fontWeight: "700", textAlign: "center" },
  roomRow: { alignItems: "center", backgroundColor: theme.colors.white, borderRadius: 14, flexDirection: "row", marginBottom: 8, padding: 14 },
  copy: { flex: 1, marginLeft: 10 }, roomTitle: { color: theme.colors.text, fontWeight: "700" }, preview: { color: theme.colors.muted, marginTop: 4 },
  action: { color: theme.colors.primary, fontWeight: "700", padding: 8 },
  messages: { padding: 16 }, bubble: { borderRadius: 16, marginBottom: 10, maxWidth: "82%", padding: 11 },
  mine: { alignSelf: "flex-end", backgroundColor: theme.colors.primary }, theirs: { alignSelf: "flex-start", backgroundColor: theme.colors.surface },
  mineText: { color: theme.colors.white }, theirText: { color: theme.colors.text },
  composer: { alignItems: "center", borderTopColor: theme.colors.border, borderTopWidth: 1, flexDirection: "row", padding: 8 },
  input: { backgroundColor: theme.colors.input, borderRadius: 20, flex: 1, paddingHorizontal: 15, paddingVertical: 10 },
  send: { alignItems: "center", backgroundColor: theme.colors.primary, borderRadius: 22, height: 44, justifyContent: "center", marginLeft: 8, width: 44 },
  trigger: { alignItems: "center", flexDirection: "row", paddingVertical: 12 }, triggerText: { color: theme.colors.text, marginLeft: 10 },
});
