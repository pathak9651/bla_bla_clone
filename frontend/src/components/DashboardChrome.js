import { MaterialCommunityIcons } from "@expo/vector-icons";
import { Pressable, StyleSheet, Text, View } from "react-native";
import NotificationCenter from "./NotificationCenter";
import { theme } from "../constants/theme";

export function DashboardHeader({
  activeTab,
  dashboardLabel,
  onNotificationPress,
  onSupportNotification,
  onProfile,
  token,
  userId,
  children,
}) {
  return (
    <View style={styles.header}>
      {activeTab === "home" ? (
        <View style={styles.brandLockup}>
          <View style={styles.brandMark}>
            <MaterialCommunityIcons color={theme.colors.white} name="car" size={17} />
          </View>
          <View>
            <Text style={styles.brandName}>Ride<Text style={styles.brandAccent}>Go</Text></Text>
            <Text style={styles.brandTagline}>{dashboardLabel}</Text>
          </View>
        </View>
      ) : (
        <Text style={styles.title}>{dashboardLabel}</Text>
      )}
      <View style={styles.actions}>
        {children}
        <NotificationCenter
          onNotificationPress={onNotificationPress}
          onSupportNotification={onSupportNotification}
          token={token}
        />
        <Pressable accessibilityRole="button" onPress={onProfile} style={styles.iconButton}>
          <MaterialCommunityIcons color={theme.colors.primary} name="account-circle-outline" size={28} />
        </Pressable>
      </View>
    </View>
  );
}

export function DashboardBottomNav({ items, activeTab, onChange, labels }) {
  return (
    <View style={styles.bottomBar}>
      {items.map((item) => {
        const isActive = activeTab === item.value;
        return (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={labels?.[item.value] || item.label}
            key={item.value}
            onPress={() => onChange(item.value)}
            style={styles.navItem}
          >
            <View style={[styles.navContent, isActive && styles.navContentActive]}>
              <MaterialCommunityIcons
                color={isActive ? theme.colors.primary : theme.colors.muted}
                name={item.icon}
                size={23}
              />
              <Text style={[styles.navLabel, isActive && styles.navLabelActive]}>
                {labels?.[item.value] || item.label}
              </Text>
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    alignItems: "center",
    backgroundColor: theme.colors.white,
    flexDirection: "row",
    justifyContent: "space-between",
    marginBottom: theme.spacing.medium,
    paddingVertical: 8,
  },
  brandLockup: { alignItems: "center", flexDirection: "row" },
  brandMark: {
    alignItems: "center",
    backgroundColor: theme.colors.primary,
    borderRadius: 20,
    height: 40,
    justifyContent: "center",
    marginRight: 9,
    width: 40,
  },
  brandName: { color: theme.colors.text, fontSize: 22, fontWeight: "800" },
  brandAccent: { color: theme.colors.primary },
  brandTagline: { color: theme.colors.primary, fontSize: 11, fontWeight: "600", marginTop: 1 },
  title: { color: theme.colors.text, fontSize: 22, fontWeight: "800" },
  actions: { alignItems: "center", flexDirection: "row", gap: theme.spacing.small },
  iconButton: {
    alignItems: "center",
    backgroundColor: theme.colors.primarySoft,
    borderRadius: 22,
    height: 44,
    justifyContent: "center",
    width: 44,
  },
  bottomBar: {
    backgroundColor: theme.colors.white,
    borderTopColor: theme.colors.borderStrong,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    borderTopWidth: 1,
    flexDirection: "row",
    paddingBottom: 14,
    paddingTop: 10,
  },
  navItem: { alignItems: "center", flex: 1 },
  navContent: { alignItems: "center", borderRadius: 22, minWidth: 72, paddingHorizontal: 10, paddingVertical: 6 },
  navContentActive: { backgroundColor: theme.colors.primarySoft },
  navLabel: { color: theme.colors.muted, fontSize: 11, marginTop: 4 },
  navLabelActive: { color: theme.colors.primary, fontWeight: "700" },
});
