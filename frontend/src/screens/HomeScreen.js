import AsyncStorage from "@react-native-async-storage/async-storage";
import { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import PasswordInput from "../components/PasswordInput";
import AdminDashboard from "./AdminDashboard";
import UserDashboard from "./UserDashboard";
import DriverDashboard from "./DriverDashboard";
import { theme } from "../constants/theme";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { approveDriver, fetchUsers } from "../services/api";
import { getCurrentUser, login, register } from "../services/auth";
import { useTranslation } from "../constants/i18n";

const SESSION_STORAGE_KEY = "ridego.session";

export default function HomeScreen({ language: initialLanguage = "en" }) {
  const [language, setLanguage] = useState(initialLanguage);
  const t = useTranslation(language);
  const [users, setUsers] = useState(null);
  const [session, setSession] = useState(null);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [phone, setPhone] = useState("");
  const [role, setRole] = useState("user");
  const [isSignUp, setIsSignUp] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [restoringSession, setRestoringSession] = useState(true);

  useEffect(() => {
    let active = true;
    AsyncStorage.getItem(SESSION_STORAGE_KEY)
      .then(async (storedSession) => {
        if (!storedSession) return;
        const savedSession = JSON.parse(storedSession);
        const currentUser = await getCurrentUser(savedSession.token);
        if (active) {
          setSession({ ...savedSession, user: currentUser });
        }
      })
      .catch(async () => {
        await AsyncStorage.removeItem(SESSION_STORAGE_KEY);
      })
      .finally(() => {
        if (active) {
          setRestoringSession(false);
        }
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!session?.user?.id) return;
    AsyncStorage.getItem(`ridego.preferences.${session.user.id}`)
      .then((stored) => {
        const saved = stored ? JSON.parse(stored) : null;
        if (saved?.languageCode) setLanguage(saved.languageCode);
      })
      .catch(() => {});
  }, [session?.user?.id]);

  const loadUsers = useCallback(async () => {
    setError("");
    try {
      setUsers(await fetchUsers(session.token));
    } catch (requestError) {
      setError(requestError.message);
    }
  }, [session]);

  useEffect(() => {
    if (session?.user.role === "admin") {
      loadUsers();
    }
  }, [loadUsers, session]);

  async function signIn() {
    setError("");
    try {
      const session = await login(email, password);
      setSession(session);
      await AsyncStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(session));
    } catch (requestError) {
      setError(requestError.message);
    }
  }

  async function signUp() {
    setError("");
    try {
      const session = await register(name, email, password, role, phone);
      setSession(session);
      await AsyncStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(session));
    } catch (requestError) {
      setError(requestError.message);
    }
  }

  function toggleAuthMode() {
    setError("");
    setIsSignUp((current) => !current);
  }

  function signOut() {
    setSession(null);
    setUsers(null);
    setPassword("");
    AsyncStorage.removeItem(SESSION_STORAGE_KEY).catch(() => {});
  }

  async function refresh() {
    setRefreshing(true);
    await loadUsers();
    setRefreshing(false);
  }

  async function approveDriverAccount(userId) {
    setError("");
    try {
      await approveDriver(session.token, userId);
      await loadUsers();
    } catch (requestError) {
      setError(requestError.message);
    }
  }

  return (
    <View style={styles.container}>
      {session?.user.role === "admin" ? (
        <AdminDashboard
          onSignOut={signOut}
          refresh={refresh}
          refreshing={refreshing}
          user={session.user}
          users={users}
          onApproveDriver={approveDriverAccount}
          token={session.token}
          language={language}
          onLanguageChange={setLanguage}
        />
      ) : null}
      {session?.user.role === "user" ? (
        <UserDashboard language={language} onLanguageChange={setLanguage} onSignOut={signOut} token={session.token} user={session.user} />
      ) : null}
      {session?.user.role === "driver" ? (
        <DriverDashboard language={language} onLanguageChange={setLanguage} onSignOut={signOut} token={session.token} user={session.user} />
      ) : null}
      {restoringSession ? (
        <View style={styles.restoreContent}>
          <ActivityIndicator color={theme.colors.primary} size="large" />
        </View>
      ) : !session ? (
        <View style={styles.authContent}>
          <Text style={styles.title}>
            {isSignUp ? t.createAccount : t.signIn}
          </Text>
          <Text style={styles.subtitle}>
            {isSignUp
              ? t.registerSubtitle
              : t.signInSubtitle}
          </Text>
        <View style={styles.authForm}>
          {isSignUp ? (
            <TextInput
              autoCapitalize="words"
              onChangeText={setName}
              placeholder={t.name}
              style={styles.input}
              value={name}
            />
          ) : null}
          {isSignUp ? (
            <TextInput
              keyboardType="phone-pad"
              onChangeText={setPhone}
              placeholder={t.mobile}
              style={styles.input}
              value={phone}
            />
          ) : null}
          {isSignUp ? (
            <View>
              <Text style={styles.roleLabel}>{t.registerAs}</Text>
              <View style={styles.roleOptions}>
                {[
                  {
                    icon: "account-outline",
                    label: t.user,
                    value: "user",
                  },
                  {
                    icon: "car-outline",
                    label: t.driver,
                    value: "driver",
                  },
                ].map((option) => {
                  const selected = role === option.value;
                  return (
                    <Pressable
                      accessibilityRole="button"
                      key={option.value}
                      onPress={() => setRole(option.value)}
                      style={[
                        styles.roleOption,
                        selected && styles.roleOptionSelected,
                      ]}
                    >
                      <MaterialCommunityIcons
                        color={selected ? theme.colors.primary : theme.colors.muted}
                        name={option.icon}
                        size={22}
                      />
                      <Text
                        style={[
                          styles.roleOptionText,
                          selected && styles.roleOptionTextSelected,
                        ]}
                      >
                        {option.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>
          ) : null}
          <TextInput
            autoCapitalize="none"
            keyboardType="email-address"
            onChangeText={setEmail}
            placeholder={t.email}
            style={styles.input}
            value={email}
          />
          <PasswordInput
            onChangeText={setPassword}
            placeholder={t.password}
            value={password}
          />
          <Pressable
            onPress={isSignUp ? signUp : signIn}
            style={styles.button}
          >
            <Text style={styles.buttonText}>
              {isSignUp ? t.createAccount : t.signIn}
            </Text>
          </Pressable>
          <Pressable onPress={toggleAuthMode} style={styles.linkButton}>
            <Text style={styles.linkText}>
              {isSignUp
                ? t.alreadyAccount
                : t.needAccount}
            </Text>
          </Pressable>
        </View>
        </View>
      ) : null}
      {error ? <Text style={styles.error}>{error}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  authContent: {
    alignItems: "center",
    backgroundColor: theme.colors.background,
    flex: 1,
    justifyContent: "center",
    padding: theme.spacing.large,
  },
  restoreContent: {
    alignItems: "center",
    backgroundColor: theme.colors.background,
    flex: 1,
    justifyContent: "center",
  },
  authForm: { width: "100%", maxWidth: 430 },
  container: { flex: 1 },
  error: { color: theme.colors.error, marginVertical: theme.spacing.medium },
  button: {
    alignItems: "center",
    backgroundColor: theme.colors.primary,
    borderColor: theme.colors.primary,
    borderRadius: theme.radius.input,
    borderWidth: 1,
    marginTop: theme.spacing.small,
    padding: theme.spacing.medium,
  },
  buttonText: { color: theme.colors.white, fontWeight: "600" },
  accountCard: {
    backgroundColor: theme.colors.cardAccent,
    borderColor: theme.colors.borderStrong,
    borderRadius: theme.radius.card,
    borderWidth: 1,
    margin: theme.spacing.medium,
    padding: theme.spacing.medium,
  },
  accountEmail: { color: theme.colors.muted, marginTop: 4 },
  accountName: { color: theme.colors.text, fontSize: 18, fontWeight: "600" },
  accountRole: { color: theme.colors.primary, marginTop: 12 },
  input: {
    backgroundColor: theme.colors.input,
    borderColor: theme.colors.primary,
    borderRadius: theme.radius.input,
    borderWidth: 1,
    color: theme.colors.text,
    marginTop: theme.spacing.small,
    padding: theme.spacing.medium,
  },
  linkButton: {
    alignItems: "center",
    borderColor: theme.colors.primary,
    borderRadius: theme.radius.input,
    borderWidth: 1,
    marginTop: theme.spacing.medium,
    padding: theme.spacing.small,
  },
  linkText: { color: theme.colors.primary, fontWeight: "600" },
  roleLabel: {
    color: theme.colors.text,
    fontSize: theme.typography.label,
    fontWeight: "600",
    marginTop: theme.spacing.medium,
  },
  roleOptions: { flexDirection: "row", gap: theme.spacing.small, marginTop: theme.spacing.small },
  roleOption: {
    alignItems: "center",
    backgroundColor: theme.colors.input,
    borderColor: theme.colors.border,
    borderRadius: theme.radius.input,
    borderWidth: 1,
    flex: 1,
    flexDirection: "row",
    justifyContent: "center",
    padding: theme.spacing.small,
  },
  roleOptionSelected: {
    backgroundColor: theme.colors.primarySoft,
    borderColor: theme.colors.primary,
  },
  roleOptionText: {
    color: theme.colors.muted,
    fontSize: theme.typography.body,
    marginLeft: theme.spacing.small,
  },
  roleOptionTextSelected: { color: theme.colors.primary, fontWeight: "700" },
  loading: { marginTop: theme.spacing.large },
  subtitle: { color: theme.colors.muted, marginBottom: theme.spacing.medium, textAlign: "center" },
  title: { color: theme.colors.text, fontSize: 32, fontWeight: "700", textAlign: "center" },
});
