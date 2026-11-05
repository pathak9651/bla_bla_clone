import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useEffect, useState } from "react";
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { fetchNotifications, markAllNotificationsRead, markNotificationRead } from "../services/api";
import { theme } from "../constants/theme";

export default function NotificationCenter({ onNotificationPress, onSupportNotification, token }) {
  const [visible, setVisible] = useState(false);
  const [notifications, setNotifications] = useState([]);
  const [error, setError] = useState("");

  async function load() {
    try {
      setNotifications(await fetchNotifications(token));
      setError("");
    } catch (requestError) {
      setError(requestError.message);
    }
  }

  // Refresh notifications when the signed-in account changes.
  useEffect(() => {
    load();
    const interval = setInterval(load, 15000);
    return () => clearInterval(interval);
  }, [token]);

  async function open() {
    setVisible(true);
    await load();
  }

  async function read(notification) {
    try {
      await markNotificationRead(token, notification.id);
      setNotifications((current) =>
        current.map((item) =>
          item.id === notification.id
            ? { ...item, read_at: new Date().toISOString() }
            : item
        )
      );
      setVisible(false);
      if (notification.type === "support_message") {
        onSupportNotification?.(notification);
      } else {
        onNotificationPress?.(notification);
      }
    } catch (requestError) {
      setError(requestError.message);
    }
  }

  async function readAll() {
    try {
      await markAllNotificationsRead(token);
      setNotifications((current) =>
        current.map((item) => ({
          ...item,
          read_at: item.read_at || new Date().toISOString(),
        }))
      );
    } catch (requestError) {
      setError(requestError.message);
    }
  }

  const unread = notifications.filter((item) => !item.read_at).length;
  const supportNotification = notifications.find(
    (item) => item.type === "support_message" && !item.read_at
  );
  return (
    <>
      <Pressable
        accessibilityLabel="Notifications"
        onPress={open}
        style={styles.button}
      >
        <MaterialCommunityIcons
          color={theme.colors.primary}
          name="bell-outline"
          size={23}
        />
        {unread ? (
          <View style={styles.badge}>
            <Text style={styles.badgeText}>{unread > 9 ? "9+" : unread}</Text>
          </View>
        ) : null}
      </Pressable>
      {supportNotification ? (
        <Pressable
          accessibilityLabel="Open new support message"
          onPress={() => read(supportNotification)}
          style={styles.supportShortcut}
        >
          <MaterialCommunityIcons color={theme.colors.white} name="chat-processing-outline" size={24} />
          <View style={styles.supportDot} />
        </Pressable>
      ) : null}
      <Modal
        animationType="slide"
        onRequestClose={() => setVisible(false)}
        visible={visible}
      >
        <View style={styles.modal}>
          <View style={styles.header}>
            <Text style={styles.title}>Notifications</Text>
            <View style={styles.headerActions}>
              <Pressable onPress={readAll}>
                <Text style={styles.readAll}>Mark all read</Text>
              </Pressable>
              <Pressable onPress={() => setVisible(false)}>
                <Text style={styles.close}>Close</Text>
              </Pressable>
            </View>
          </View>
          {error ? <Text style={styles.error}>{error}</Text> : null}
          <ScrollView>
            {!notifications.length ? <Text style={styles.empty}>No notifications yet.</Text> : null}
            {notifications.map((notification) => {
              const itemStyle = [styles.item, !notification.read_at && styles.unread];
              return (
                <Pressable
                  key={notification.id}
                  onPress={() => read(notification)}
                  style={itemStyle}
                >
                  <Text style={styles.itemTitle}>{notification.title}</Text>
                  <Text style={styles.message}>{notification.message}</Text>
                  <Text style={styles.date}>
                    {new Date(notification.created_at).toLocaleString()}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>
        </View>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  button: { alignItems: "center", justifyContent: "center", minHeight: 40, minWidth: 40 },
  badge: { alignItems: "center", backgroundColor: theme.colors.error, borderRadius: 9, minHeight: 17, minWidth: 17, position: "absolute", right: 0, top: 0 },
  badgeText: { color: theme.colors.white, fontSize: 10, fontWeight: "700" },
  modal: { backgroundColor: theme.colors.background, flex: 1, padding: theme.spacing.medium, paddingTop: theme.spacing.large },
  header: { alignItems: "center", borderBottomColor: theme.colors.border, borderBottomWidth: 1, flexDirection: "row", justifyContent: "space-between", paddingBottom: theme.spacing.small },
  headerActions: { alignItems: "center", flexDirection: "row", gap: theme.spacing.small },
  title: { color: theme.colors.text, fontSize: 22, fontWeight: "800" },
  readAll: { color: theme.colors.primary, fontSize: 12, fontWeight: "700" },
  close: { color: theme.colors.error, fontWeight: "700" },
  item: { borderBottomColor: theme.colors.border, borderBottomWidth: 1, padding: theme.spacing.small },
  unread: { backgroundColor: theme.colors.primarySoft },
  itemTitle: { color: theme.colors.text, fontWeight: "800" },
  message: { color: theme.colors.text, marginTop: 4 },
  date: { color: theme.colors.muted, fontSize: 11, marginTop: 5 },
  empty: { color: theme.colors.muted, padding: theme.spacing.large, textAlign: "center" },
  error: { color: theme.colors.error, marginVertical: theme.spacing.small },
  supportShortcut: {
    alignItems: "center",
    backgroundColor: theme.colors.primary,
    borderRadius: 28,
    bottom: 88,
    elevation: 6,
    height: 56,
    justifyContent: "center",
    position: "absolute",
    right: 20,
    shadowColor: "#000",
    shadowOffset: { height: 3, width: 0 },
    shadowOpacity: 0.2,
    shadowRadius: 5,
    width: 56,
    zIndex: 20,
  },
  supportDot: {
    backgroundColor: theme.colors.error,
    borderColor: theme.colors.white,
    borderRadius: 6,
    borderWidth: 2,
    height: 12,
    position: "absolute",
    right: 0,
    top: 0,
    width: 12,
  },
});
