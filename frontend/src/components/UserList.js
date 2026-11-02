import { MaterialCommunityIcons } from "@expo/vector-icons";
import { FlatList, Pressable, StyleSheet, Text, View } from "react-native";
import { theme } from "../constants/theme";

export default function UserList({ users, refreshControl }) {
  return (
    <FlatList
      data={users}
      keyExtractor={(user) => String(user.id)}
      ListEmptyComponent={<Text style={styles.empty}>No users yet.</Text>}
      refreshControl={refreshControl}
      renderItem={({ item }) => <UserRow user={item} />}
    />
  );
}

export function UserRow({ onApproveDriver, onPress, user }) {
  return (
    <Pressable onPress={() => onPress(user)} style={styles.item}>
      <View style={styles.icon}>
        <MaterialCommunityIcons
          color={theme.colors.primary}
          name={user.role === "admin" ? "shield-account-outline" : "account-outline"}
          size={22}
        />
      </View>
      <View style={styles.details}>
        <Text style={styles.name}>{user.name}</Text>
        <Text style={styles.email}>{user.email}</Text>
      </View>
      {user.role === "driver" && !user.driver_approved ? (
        <Pressable onPress={() => onApproveDriver(user.id)} style={styles.approveButton}>
          <Text style={styles.approveText}>
            {user.approved_documents === 4 ? "Approve" : `${user.approved_documents || 0}/4 docs`}
          </Text>
        </Pressable>
      ) : (
        <Text style={styles.role}>
          {user.role === "driver" ? "Approved driver" : user.role}
        </Text>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  empty: { color: theme.colors.muted, marginTop: 24, textAlign: "center" },
  item: {
    alignItems: "center",
    borderBottomColor: theme.colors.border,
    borderBottomWidth: 1,
    flexDirection: "row",
    paddingVertical: 16,
  },
  icon: {
    alignItems: "center",
    backgroundColor: theme.colors.primarySoft,
    borderRadius: 20,
    height: 40,
    justifyContent: "center",
    width: 40,
  },
  details: { flex: 1, marginLeft: 12 },
  name: { color: theme.colors.text, fontSize: 16, fontWeight: "600" },
  email: { color: theme.colors.muted, marginTop: 4 },
  role: { color: theme.colors.muted, fontSize: 12 },
  approveButton: {
    backgroundColor: theme.colors.primary,
    borderRadius: theme.radius.input,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  approveText: { color: theme.colors.white, fontSize: 12, fontWeight: "700" },
});
