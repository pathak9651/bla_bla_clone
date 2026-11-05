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
import {
  getCurrentUser,
  login,
  register,
  requestPasswordReset,
  resetPassword,
} from "../services/auth";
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
  const [authMode, setAuthMode] = useState("signin");
  const [otp, setOtp] = useState("");
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [restoringSession, setRestoringSession] = useState(true);
  const [submitting, setSubmitting] = useState(false);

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
      .catch(async (restoreError) => {
        await AsyncStorage.removeItem(SESSION_STORAGE_KEY);
        if (active) setError(restoreError.message);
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
    if (!email.trim() || !password) {
      setError("Email and password are required");
      return;
    }
    setSubmitting(true);
    try {
      const session = await login(email, password);
      setSession(session);
      await AsyncStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(session));
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setSubmitting(false);
    }
  }

  async function signUp() {
    setError("");
    if (!name.trim() || !email.trim() || !phone.trim() || password.length < 12) {
      setError("Name, email, phone, and a password of at least 12 characters are required");
      return;
    }
    setSubmitting(true);
    try {
      const session = await register(name, email, password, role, phone);
      setSession(session);
      await AsyncStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(session));
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setSubmitting(false);
    }
  }

  async function sendResetCode() {
    setError("");
    if (!email.trim()) {
      setError("Enter your email address");
      return;
    }
    setSubmitting(true);
    try {
      await requestPasswordReset(email);
      setAuthMode("reset");
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setSubmitting(false);
    }
  }

  async function finishPasswordReset() {
    setError("");
    if (!/^\d{6}$/.test(otp) || password.length < 12) {
      setError("Enter the 6-digit OTP and a password of at least 12 characters");
      return;
    }
    setSubmitting(true);
    try {
      await resetPassword(email, otp, password);
      setPassword("");
      setOtp("");
      setAuthMode("signin");
      setError("Password reset successfully. You can now sign in.");
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setSubmitting(false);
    }
  }

  function toggleAuthMode() {
    setError("");
    setAuthMode((current) => (current === "signup" ? "signin" : "signup"));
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
            {authMode === "signup"
              ? t.createAccount
              : authMode === "reset"
                ? "Reset password"
                : t.signIn}
          </Text>
          <Text style={styles.subtitle}>
            {authMode === "signup"
              ? t.registerSubtitle
              : authMode === "reset"
                ? "Enter the code sent to your email and choose a new password."
                : t.signInSubtitle}
          </Text>
        <View style={styles.authForm}>
          {authMode === "signup" ? (
            <TextInput
              autoCapitalize="words"
              onChangeText={setName}
              placeholder={t.name}
              style={styles.input}
              value={name}
            />
          ) : null}
          {authMode === "signup" ? (
            <TextInput
              keyboardType="phone-pad"
              onChangeText={setPhone}
              placeholder={t.mobile}
              style={styles.input}
              value={phone}
            />
          ) : null}
          {authMode === "signup" ? (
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
            placeholder={
              authMode === "reset"
                ? "New password (12+ characters)"
                : t.password
            }
            value={password}
          />
          {authMode === "reset" ? (
            <TextInput
              autoCapitalize="none"
              keyboardType="number-pad"
              maxLength={6}
              onChangeText={setOtp}
              placeholder="6-digit email OTP"
              style={styles.input}
              value={otp}
            />
          ) : null}
          <Pressable
            accessibilityRole="button"
            disabled={submitting}
            onPress={
              authMode === "signup"
                ? signUp
                : authMode === "reset"
                  ? finishPasswordReset
                  : signIn
            }
            style={[styles.button, submitting && styles.buttonDisabled]}
          >
            {submitting ? (
              <ActivityIndicator color={theme.colors.white} />
            ) : (
              <Text style={styles.buttonText}>
                {authMode === "signup"
                  ? t.createAccount
                  : authMode === "reset"
                    ? "Reset password"
                    : t.signIn}
              </Text>
            )}
          </Pressable>
          {authMode === "signin" ? (
            <Pressable onPress={sendResetCode} style={styles.textLinkButton}>
              <Text style={styles.linkText}>Forgot password?</Text>
            </Pressable>
          ) : null}
          <Pressable
            onPress={toggleAuthMode}
            style={styles.linkButton}
          >
            <Text style={styles.linkText}>
              {authMode === "signup" ? t.alreadyAccount : t.needAccount}
            </Text>
          </Pressable>
          {authMode === "reset" ? (
            <Pressable
              onPress={() => {
                setError("");
                setAuthMode("signin");
              }}
              style={styles.textLinkButton}
            >
              <Text style={styles.linkText}>Back to sign in</Text>
            </Pressable>
          ) : null}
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
  buttonDisabled: { opacity: 0.7 },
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
  textLinkButton: {
    alignItems: "center",
    marginTop: theme.spacing.medium,
    padding: theme.spacing.small,
  },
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
