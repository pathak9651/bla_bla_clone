import { MaterialCommunityIcons } from "@expo/vector-icons";
import * as ImagePicker from "expo-image-picker";
import Svg, { Circle } from "react-native-svg";
import { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Image,
  Modal,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { UserRow } from "../components/UserList";
import { DashboardBottomNav, DashboardHeader } from "../components/DashboardChrome";
import SupportCenter from "../components/SupportCenter";
import SecurityCenter from "../components/SecurityCenter";
import TermsCenter from "../components/TermsCenter";
import { theme } from "../constants/theme";
import {
  approveDriverDocuments,
  deleteUser,
  fetchDriverDocumentPreview,
  fetchDriverDocumentReviews,
  fetchProfilePicture,
  fetchRideAudit,
  fetchRideReports,
  reviewDriverDocument,
  uploadProfilePicture,
} from "../services/api";

const cards = [
  {
    icon: "account-group-outline",
    label: "Users",
    value: "users",
  },
  {
    icon: "car-outline",
    label: "Drivers",
    value: "soon",
  },
  {
    icon: "chart-line",
    label: "Reports",
    value: "soon",
  },
];

const navigationItems = [
  { icon: "home-variant-outline", label: "Home", value: "home" },
  { icon: "account-group-outline", label: "Users", value: "users" },
  { icon: "car-multiple", label: "Rides", value: "rides" },
  { icon: "chart-bar", label: "Reports", value: "reports" },
  { icon: "account-circle-outline", label: "Profile", value: "profile" },
];

export default function AdminDashboard({
  onSignOut,
  refresh,
  refreshing,
  onApproveDriver,
  token,
  user,
  users,
}) {
  const [activeTab, setActiveTab] = useState("home");
  const [supportOpenSignal, setSupportOpenSignal] = useState(0);
  const [profileImage, setProfileImage] = useState(null);
  const [auditEvents, setAuditEvents] = useState([]);
  const [auditError, setAuditError] = useState("");
  const [driverDocuments, setDriverDocuments] = useState([]);
  const [viewedDocument, setViewedDocument] = useState(null);
  const [documentPreviewUri, setDocumentPreviewUri] = useState("");
  const [documentPreviewError, setDocumentPreviewError] = useState("");
  const [selectedUser, setSelectedUser] = useState(null);
  const [profileImageError, setProfileImageError] = useState("");
  const [reports, setReports] = useState(null);
  const [reportsError, setReportsError] = useState("");
  const [overviewDate, setOverviewDate] = useState("Today");
  const displayName = typeof user?.name === "string" && user.name.trim() ? user.name.trim() : "Admin";

  useEffect(() => {
    fetchProfilePicture(token)
      .then((picture) => {
        if (picture?.base64) {
          setProfileImage(`data:${picture.mimeType};base64,${picture.base64}`);
        }
      })
      .catch((requestError) => setProfileImageError(requestError.message));
  }, [token]);

  async function loadAudit() {
    try {
      setAuditEvents(await fetchRideAudit(token));
    } catch (requestError) {
      setAuditError(requestError.message);
    }
  }

  useEffect(() => {
    if (activeTab === "rides" || activeTab === "reports" || activeTab === "home") {
      loadAudit();
    }
    if (activeTab === "reports") {
      fetchRideReports(token).then(setReports).catch((requestError) => setReportsError(requestError.message));
    }
    if (activeTab === "users") {
      fetchDriverDocumentReviews(token)
        .then(setDriverDocuments)
        .catch((requestError) => setAuditError(requestError.message));
    }
  }, [activeTab, token]);

  async function reviewDocument(documentId, status) {
    try {
      await reviewDriverDocument(token, documentId, status);
      setDriverDocuments(await fetchDriverDocumentReviews(token));
    } catch (requestError) {
      setAuditError(requestError.message);
    }
  }

  async function approveDocuments(driverId) {
    try {
      await approveDriverDocuments(token, driverId);
      await refresh();
      setDriverDocuments(await fetchDriverDocumentReviews(token));
    } catch (requestError) {
      setAuditError(requestError.message);
    }
  }

  function showUserDetails(selected) {
    setSelectedUser(selected);
  }

  function confirmDeleteUser(selected) {
    Alert.alert(
      "Delete account",
      `Delete ${selected.name}'s ${selected.role} account? This cannot be undone.`,
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Delete",
          style: "destructive",
          onPress: async () => {
            try {
              await deleteUser(token, selected.id);
              setSelectedUser(null);
              await refresh();
            } catch (requestError) {
              setAuditError(requestError.message);
            }
          },
        },
      ]
    );
  }

  useEffect(() => {
    let active = true;
    setDocumentPreviewUri("");
    setDocumentPreviewError("");
    if (!viewedDocument || !viewedDocument.mime_type?.startsWith("image/")) {
      return () => {
        active = false;
      };
    }
    fetchDriverDocumentPreview(token, viewedDocument.id, viewedDocument.mime_type)
      .then((uri) => {
        if (active) setDocumentPreviewUri(uri);
      })
      .catch((requestError) => {
        if (active) setDocumentPreviewError(requestError.message);
      });
    return () => {
      active = false;
    };
  }, [token, viewedDocument]);

  async function chooseProfilePicture() {
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      return;
    }

    const result = await ImagePicker.launchImageLibraryAsync({
      allowsEditing: true,
      aspect: [1, 1],
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      quality: 0.8,
    });

    if (!result.canceled) {
      try {
        await uploadProfilePicture(token, result.assets[0]);
        setProfileImage(result.assets[0].uri);
        setProfileImageError("");
      } catch (requestError) {
        setProfileImageError(requestError.message);
      }
    }
  }

  function renderContent() {
    if (activeTab === "users") {
      return (
        <>
          <View style={styles.sectionHeader}>
            <View>
              <Text style={styles.sectionTitle}>User management</Text>
              <Text style={styles.sectionSubtitle}>
                View registered users and their roles
              </Text>
            </View>
            <MaterialCommunityIcons
              color={theme.colors.muted}
              name="account-multiple-outline"
              size={24}
            />
          </View>
          <Text style={styles.sectionTitle}>Driver document review</Text>
          {Object.values(
            driverDocuments.reduce((groups, document) => {
              if (!groups[document.driver_id]) {
                groups[document.driver_id] = { driver: document, documents: [] };
              }
              groups[document.driver_id].documents.push(document);
              return groups;
            }, {})
          ).map(({ driver, documents }) => (
            <View key={driver.driver_id} style={styles.documentReviewCard}>
              <Text style={styles.auditType}>{driver.name} · {driver.email}</Text>
              {driver.driver_approved ? (
                <Text style={styles.approvedDriverText}>Driver approved</Text>
              ) : (
                <>
                  <Text style={styles.auditText}>
                    {driver.vehicle_make || "Vehicle"} {driver.vehicle_model || ""} · {driver.vehicle_number || "No vehicle number"}
                  </Text>
                  {documents.filter((document) => document.id).map((document) => (
                    <View key={document.id} style={styles.documentReviewRow}>
                      <Text style={styles.auditText}>{document.document_type.replaceAll("_", " ")} · {document.status}</Text>
                      <View style={styles.documentActions}>
                        <Pressable onPress={() => setViewedDocument(document)} style={styles.smallViewButton}>
                          <Text style={styles.smallViewText}>View document</Text>
                        </Pressable>
                        {document.status === "pending" ? (
                          <>
                            <Pressable onPress={() => reviewDocument(document.id, "approved")} style={styles.smallApproveButton}>
                              <Text style={styles.smallApproveText}>Approve</Text>
                            </Pressable>
                            <Pressable onPress={() => reviewDocument(document.id, "rejected")} style={styles.smallRejectButton}>
                              <Text style={styles.smallRejectText}>Reject</Text>
                            </Pressable>
                          </>
                        ) : null}
                      </View>
                    </View>
                  ))}
                  {documents.filter((document) => document.status === "approved").length === 4 ? (
                    <Pressable onPress={() => approveDocuments(driver.driver_id)} style={styles.approveDriverButton}>
                      <Text style={styles.approveDriverText}>Approve driver (40%)</Text>
                    </Pressable>
                  ) : null}
                </>
              )}
            </View>
          ))}
          <Modal
            animationType="slide"
            onRequestClose={() => setViewedDocument(null)}
            visible={Boolean(viewedDocument)}
          >
            <View style={styles.documentViewer}>
              <View style={styles.documentViewerHeader}>
                <Text style={styles.sectionTitle}>
                  {viewedDocument?.document_type?.replaceAll("_", " ")}
                </Text>
                <Pressable onPress={() => setViewedDocument(null)} style={styles.closeViewerButton}>
                  <Text style={styles.closeViewerText}>Close</Text>
                </Pressable>
              </View>
              {viewedDocument ? (
                viewedDocument.mime_type?.startsWith("image/") ? (
                  documentPreviewUri ? (
                    <Image resizeMode="contain" source={{ uri: documentPreviewUri }} style={styles.documentPreview} />
                  ) : (
                    <Text style={styles.viewerMessage}>
                      {documentPreviewError || "Loading document..."}
                    </Text>
                  )
                ) : (
                  <Text style={styles.viewerMessage}>
                    Preview is available for image documents only. Download or open this PDF from the server to review it.
                  </Text>
                )
              ) : null}
            </View>
          </Modal>
        </>
      );
    }

    if (activeTab === "reports") {
      return <ReportsPanel reports={reports} error={reportsError} />;
    }

    if (activeTab === "rides") {
      return (
        <View style={styles.emptyPanel}>
          <MaterialCommunityIcons
            color={theme.colors.primary}
            name="car-multiple"
            size={40}
          />
          <Text style={styles.emptyTitle}>Rides management</Text>
          <Text style={styles.emptyText}>Booking and ride activity</Text>
          {auditError ? <Text style={styles.error}>{auditError}</Text> : null}
          {auditEvents.map((event) => (
            <View key={event.id} style={styles.auditRow}>
              <Text style={styles.auditType}>{event.event_type.replaceAll("_", " ")}</Text>
              <Text style={styles.auditText}>
                {event.actor_name || "System"} · {event.origin || "Ride"} → {event.destination || ""}
              </Text>
              <Text style={styles.auditDate}>{new Date(event.created_at).toLocaleString()}</Text>
            </View>
          ))}
        </View>
      );
    }

    if (activeTab === "profile") {
      return (
        <View>
          <View style={styles.profileHero}>
            <Pressable
              accessibilityLabel="Change profile picture"
              accessibilityRole="button"
              onPress={chooseProfilePicture}
              style={styles.profileAvatarLarge}
            >
              {profileImage ? (
                <Image source={{ uri: profileImage }} style={styles.profileImage} />
              ) : (
                <MaterialCommunityIcons
                  color={theme.colors.primary}
                  name="shield-account-outline"
                  size={42}
                />
              )}
              <View style={styles.cameraBadge}>
                <MaterialCommunityIcons color={theme.colors.white} name="camera" size={14} />
              </View>
            </Pressable>
            <Text style={styles.changePhotoText}>Tap to change photo</Text>
            <Text style={styles.profileHeroName}>{user.name}</Text>
            <Text style={styles.profileHeroEmail}>{user.email}</Text>
            <View style={styles.statusBadge}>
              <View style={styles.statusDot} />
              <Text style={styles.statusText}>Active account</Text>
            </View>
          </View>

          <Text style={styles.profileSectionTitle}>Account details</Text>
          <View style={styles.detailsCard}>
            <ProfileDetail icon="account-outline" label="Full name" value={user.name} />
            <ProfileDetail icon="email-outline" label="Email address" value={user.email} />
            <ProfileDetail icon="shield-account-outline" label="Account role" value="Administrator" />
          </View>

          <Text style={styles.profileSectionTitle}>Preferences</Text>
          <View style={styles.detailsCard}>
            <ProfileAction icon="bell-outline" label="Notifications" value="Enabled" />
            <ProfileAction icon="translate" label="Language" value="English" />
            <ProfileAction icon="theme-light-dark" label="Appearance" value="System default" />
          </View>

          <Text style={styles.profileSectionTitle}>Security and support</Text>
          <View style={styles.detailsCard}>
            <SecurityCenter token={token} />
            <SupportCenter isAdmin openSignal={supportOpenSignal} token={token} userId={user.id} />
            <TermsCenter />
          </View>

          <Pressable onPress={onSignOut} style={styles.profileLogout}>
            <MaterialCommunityIcons color={theme.colors.error} name="logout" size={20} />
            <Text style={styles.profileLogoutText}>Sign out</Text>
          </Pressable>
          <Text style={styles.profileVersion}>RideGo Admin · Version 1.0.0</Text>
        </View>
      );
    }

    return (
      <>
        <View style={styles.welcomeCard}>
          <View style={styles.welcomeCopy}>
            <Text style={styles.welcomeEyebrow}>Good Morning 👋</Text>
            <Text style={styles.welcomeTitle}>Admin</Text>
            <Text style={styles.welcomeText}>
              Here is what's happening{"\n"}with RideGo today.
            </Text>
          </View>
          <AdminIllustration />
        </View>

        <View style={styles.sectionHeader}>
          <View>
            <Text style={styles.sectionTitle}>Overview</Text>
            <Text style={styles.sectionSubtitle}>Your platform at a glance</Text>
          </View>
          <Pressable onPress={() => setOverviewDate((current) => current === "Today" ? "This week" : "Today")} style={styles.dateFilter}>
            <MaterialCommunityIcons color={theme.colors.primary} name="calendar-month-outline" size={19} />
            <Text style={styles.dateFilterText}>{overviewDate}</Text>
            <MaterialCommunityIcons color={theme.colors.primary} name="chevron-down" size={18} />
          </Pressable>
        </View>
        <View style={styles.cardGrid}>
          <MetricCard color="#e8f1ff" icon="account-group-outline" label="Users" value={users === null ? "--" : users.length} trend="↑ +12%" />
          <MetricCard color="#f0edff" icon="car-outline" iconColor="#6941c6" label="Drivers" value={users === null ? "--" : users.filter((item) => item.role === "driver").length} trend="— 0%" />
          <MetricCard color="#e8f8ef" icon="chart-bar" iconColor="#12b76a" label="Reports" value={auditEvents.length} trend="— 0%" />
        </View>

        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>Quick Actions</Text>
          <Pressable onPress={() => setActiveTab("users")} style={styles.manageLink}>
            <Text style={styles.manageLinkText}>Manage</Text>
            <MaterialCommunityIcons color={theme.colors.primary} name="arrow-right" size={18} />
          </Pressable>
        </View>
        <View style={styles.quickActionsGrid}>
          <QuickActionTile icon="account-plus-outline" label="Manage\nUsers" color="#e8f1ff" onPress={() => setActiveTab("users")} />
          <QuickActionTile icon="car-outline" label="Manage\nRides" color="#f0edff" iconColor="#6941c6" onPress={() => setActiveTab("rides")} />
          <QuickActionTile icon="steering" label="Manage\nDrivers" color="#e8f8ef" iconColor="#12b76a" onPress={() => setActiveTab("users")} />
          <QuickActionTile icon="file-document-outline" label="View\nReports" color="#fff4e8" iconColor="#f79009" onPress={() => setActiveTab("reports")} />
          <QuickActionTile icon="cog-outline" label="App Settings" color="#e8f1ff" onPress={() => setActiveTab("profile")} />
          <QuickActionTile icon="shield-check-outline" label="Safety &\nCompliance" color="#e8f1ff" onPress={() => setActiveTab("users")} />
          <QuickActionTile icon="bullhorn-outline" label="Announcements" color="#e8f7ff" iconColor="#0086c9" onPress={() => setActiveTab("home")} />
          <QuickActionTile icon="layers-outline" label="System\nLogs" color="#f0edff" iconColor="#6941c6" onPress={() => setActiveTab("reports")} />
        </View>

        <View style={styles.activityHeader}>
          <Text style={styles.sectionTitle}>Recent Activity</Text>
          <View style={styles.activityStatusPill}><View style={styles.statusDot} /><Text style={styles.activityStatus}>All systems normal</Text></View>
        </View>
        <View style={styles.activityCard}>
          <View style={styles.activityIcon}>
            <MaterialCommunityIcons
              color="#027a48"
              name="check-circle-outline"
              size={22}
            />
          </View>
          <View style={styles.activityCopy}>
            <Text style={styles.activityTitle}>Dashboard is ready</Text>
            <Text style={styles.activityText}>
              Your admin tools are available to use.
            </Text>
          </View>
          <MaterialCommunityIcons color={theme.colors.muted} name="chevron-right" size={24} />
        </View>
      </>
    );
  }

  function renderHeader() {
    return (
      <DashboardHeader
        activeTab={activeTab}
        dashboardLabel={activeTab === "home" ? "Admin Dashboard" : navigationItems.find((item) => item.value === activeTab).label}
        onNotificationPress={(notification) => {
          if (notification.type.startsWith("driver_") || notification.type.startsWith("document_")) setActiveTab("users");
          else if (notification.type.includes("booking") || notification.type.includes("ride") || notification.type.includes("review")) setActiveTab("rides");
        }}
        onSupportNotification={() => {
          setActiveTab("profile");
          setSupportOpenSignal((current) => current + 1);
        }}
        onProfile={() => setActiveTab("profile")}
        token={token}
        userId={user.id}
      />
    );
  }

  function renderNavigation() {
    return <DashboardBottomNav items={navigationItems} activeTab={activeTab} onChange={setActiveTab} />;
  }

  return (
    <View style={styles.dashboard}>
      {activeTab === "users" ? (
        <>
          <FlatList
            contentContainerStyle={styles.content}
            data={users || []}
            keyExtractor={(item) => String(item.id)}
            ListEmptyComponent={
              users === null ? (
                <ActivityIndicator
                  color={theme.colors.primary}
                  style={styles.loading}
                />
              ) : (
                <Text style={styles.empty}>No users yet.</Text>
              )
            }
            ListHeaderComponent={
              <>
                {renderHeader()}
                {renderContent()}
              </>
            }
            refreshControl={
              <RefreshControl refreshing={refreshing} onRefresh={refresh} />
            }
            renderItem={({ item }) => (
              <UserRow onApproveDriver={onApproveDriver} onPress={showUserDetails} user={item} />
            )}
          />
          <Modal
            animationType="slide"
            onRequestClose={() => setSelectedUser(null)}
            visible={Boolean(selectedUser)}
          >
            <View style={styles.userDetailsViewer}>
            <View style={styles.documentViewerHeader}>
              <Text style={styles.sectionTitle}>Account details</Text>
              <Pressable onPress={() => setSelectedUser(null)} style={styles.closeViewerButton}>
                <Text style={styles.closeViewerText}>Close</Text>
              </Pressable>
            </View>
            {selectedUser ? (
              <>
                <View style={styles.detailsCard}>
                  <ProfileDetail icon="account-outline" label="Full name" value={selectedUser.name} />
                  <ProfileDetail icon="email-outline" label="Email" value={selectedUser.email} />
                  <ProfileDetail icon="phone-outline" label="Phone" value={selectedUser.phone || "Not provided"} />
                  <ProfileDetail icon="shield-account-outline" label="Role" value={selectedUser.role} />
                  <ProfileDetail
                    icon="calendar-outline"
                    label="Joined"
                    value={new Date(selectedUser.created_at).toLocaleDateString()}
                  />
                  {selectedUser.role === "driver" ? (
                    <ProfileDetail
                      icon="car-outline"
                      label="Driver status"
                      value={selectedUser.driver_approved ? "Approved" : "Pending approval"}
                    />
                  ) : null}
                </View>
                {selectedUser.role === "driver" ? (
                  <View style={styles.detailsCard}>
                    <Text style={styles.sectionTitle}>Documents</Text>
                    {driverDocuments
                      .filter((document) => document.driver_id === selectedUser.id && document.id)
                      .map((document) => (
                        <Text key={document.id} style={styles.auditText}>
                          {document.document_type.replaceAll("_", " ")} · {document.status}
                        </Text>
                      ))}
                    {!driverDocuments.some((document) => document.driver_id === selectedUser.id && document.id) ? (
                      <Text style={styles.empty}>No documents submitted.</Text>
                    ) : null}
                  </View>
                ) : null}
                <Pressable onPress={() => confirmDeleteUser(selectedUser)} style={styles.deleteUserButton}>
                  <Text style={styles.deleteUserText}>Delete {selectedUser.role}</Text>
                </Pressable>
              </>
            ) : null}
            </View>
          </Modal>
        </>
      ) : (
        <ScrollView
          contentContainerStyle={styles.content}
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={refresh} />
          }
        >
          {renderHeader()}
          {renderContent()}
        </ScrollView>
      )}
      {renderNavigation()}
    </View>
  );
}

function ProfileDetail({ icon, label, value }) {
  return (
    <View style={styles.detailRow}>
      <View style={styles.detailIcon}>
        <MaterialCommunityIcons color={theme.colors.primary} name={icon} size={20} />
      </View>
      <View style={styles.detailContent}>
        <Text style={styles.detailLabel}>{label}</Text>
        <Text style={styles.detailValue}>{value}</Text>
      </View>
    </View>
  );
}

function ProfileAction({ icon, label, value }) {
  return (
    <Pressable accessibilityRole="button" onPress={() => {}} style={styles.detailRow}>
      <View style={styles.detailIcon}>
        <MaterialCommunityIcons color={theme.colors.primary} name={icon} size={20} />
      </View>
      <View style={styles.detailContent}>
        <Text style={styles.detailLabel}>{label}</Text>
        {value ? <Text style={styles.detailValue}>{value}</Text> : null}
      </View>
      <MaterialCommunityIcons color={theme.colors.muted} name="chevron-right" size={20} />
    </Pressable>
  );
}

function AdminIllustration() {
  return (
    <View pointerEvents="none" style={styles.adminIllustration}>
      <View style={styles.analyticsPanel}>
        <View style={styles.analyticsLine} />
        <View style={styles.analyticsRows}>
          <View style={styles.analyticsBarShort} />
          <View style={styles.analyticsBarTall} />
          <View style={styles.analyticsBarMedium} />
        </View>
      </View>
      <MaterialCommunityIcons color="#b9f4d0" name="sprout-outline" size={42} style={styles.illustrationLeaf} />
      <MaterialCommunityIcons color={theme.colors.white} name="car-side" size={58} style={styles.illustrationCar} />
    </View>
  );
}

function MetricCard({ color, icon, iconColor = theme.colors.primary, label, trend, value }) {
  return (
    <View style={[styles.summaryCard, { backgroundColor: color }]}>
      <MaterialCommunityIcons color={iconColor} name={icon} size={29} />
      <Text style={styles.cardValue}>{value}</Text>
      <Text style={styles.cardLabel}>{label}</Text>
      <View style={styles.metricTrend}><Text style={[styles.metricTrendText, trend.startsWith("↑") && styles.positiveTrend]}>{trend}</Text></View>
    </View>
  );
}

function QuickActionTile({ color, icon, iconColor = theme.colors.primary, label, onPress }) {
  return (
    <Pressable onPress={onPress} style={[styles.quickActionTile, { backgroundColor: color }]}>
      <MaterialCommunityIcons color={iconColor} name={icon} size={31} />
      <Text style={styles.quickTileLabel}>{label}</Text>
    </Pressable>
  );
}

function ReportsPanel({ error, reports }) {
  if (error) {
    return <Text style={styles.error}>{error}</Text>;
  }
  if (!reports) {
    return <ActivityIndicator color={theme.colors.primary} style={styles.loading} />;
  }

  const daily = reports.daily || [];
  const summary = reports.summary || {};
  const activityData = [
    { color: theme.colors.primary, label: "Rides", value: Number(summary.total_rides) || 0 },
    { color: "#8b5cf6", label: "Bookings", value: Number(summary.confirmed_bookings) || 0 },
  ];
  const revenueData = daily.map((item, index) => ({
    color: ["#12b76a", "#155eef", "#8b5cf6", "#f79009", "#0086c9", "#ef476f", "#667085"][index],
    label: new Date(item.report_date).toLocaleDateString([], { weekday: "short" }).slice(0, 3),
    value: Number(item.revenue) || 0,
  }));

  return (
    <View>
      <View style={styles.reportsHeading}>
        <View>
          <Text style={styles.sectionTitle}>Reports & analytics</Text>
          <Text style={styles.sectionSubtitle}>Platform performance for the last 7 days</Text>
        </View>
        <MaterialCommunityIcons color={theme.colors.primary} name="chart-line" size={28} />
      </View>
      <View style={styles.reportStats}>
        <ReportStat icon="car-multiple" label="Total rides" value={summary.total_rides || 0} />
        <ReportStat icon="ticket-confirmation-outline" label="Bookings" value={summary.confirmed_bookings || 0} />
        <ReportStat icon="currency-inr" label="Revenue" value={`₹${Number(summary.revenue || 0).toFixed(0)}`} />
      </View>
      <View style={styles.chartCard}>
        <Text style={styles.chartTitle}>Rides and bookings</Text>
        <Text style={styles.chartSubtitle}>Platform activity distribution</Text>
        <View style={styles.pieChartRow}>
          <PieChart data={activityData} />
          <View style={styles.pieLegend}>{activityData.map((item) => <Legend key={item.label} color={item.color} label={`${item.label}: ${item.value}`} />)}</View>
        </View>
      </View>
      <View style={styles.chartCard}>
        <View style={styles.chartHeaderRow}>
          <View>
            <Text style={styles.chartTitle}>Revenue distribution</Text>
            <Text style={styles.chartSubtitle}>Revenue by day</Text>
          </View>
          <Text style={styles.revenueTotal}>₹{Number(summary.revenue || 0).toFixed(0)}</Text>
        </View>
        <View style={styles.pieChartRow}>
          <PieChart data={revenueData} />
          <View style={styles.pieLegend}>{revenueData.map((item) => <Legend key={item.label} color={item.color} label={`${item.label}: ₹${item.value.toFixed(0)}`} />)}</View>
        </View>
      </View>
      <View style={styles.reportBreakdown}>
        <ReportStat icon="account-group-outline" label="Registered users" value={summary.total_users || 0} />
        <ReportStat icon="steering" label="Drivers" value={summary.total_drivers || 0} />
      </View>
    </View>
  );
}

function ReportStat({ icon, label, value }) {
  return (
    <View style={styles.reportStat}>
      <MaterialCommunityIcons color={theme.colors.primary} name={icon} size={22} />
      <Text style={styles.reportStatValue}>{value}</Text>
      <Text style={styles.reportStatLabel}>{label}</Text>
    </View>
  );
}

function Legend({ color, label }) {
  return (
    <View style={styles.legendItem}>
      <View style={[styles.legendDot, { backgroundColor: color }]} />
      <Text style={styles.chartSubtitle}>{label}</Text>
    </View>
  );
}

function PieChart({ data }) {
  const total = data.reduce((sum, item) => sum + item.value, 0);
  const radius = 52;
  const circumference = 2 * Math.PI * radius;
  let offset = 0;
  return (
    <View style={styles.pieChart}>
      <Svg height="132" width="132" viewBox="0 0 132 132">
        <Circle cx="66" cy="66" fill="none" r={radius} stroke="#eef2f6" strokeWidth="18" />
        {total > 0 ? data.filter((item) => item.value > 0).map((item) => {
          const length = (item.value / total) * circumference;
          const circle = (
            <Circle
              key={item.label}
              cx="66"
              cy="66"
              fill="none"
              r={radius}
              stroke={item.color}
              strokeDasharray={`${length} ${circumference - length}`}
              strokeDashoffset={-offset}
              strokeWidth="18"
              transform="rotate(-90 66 66)"
            />
          );
          offset += length;
          return circle;
        }) : null}
      </Svg>
      <View style={styles.pieCenter}>
        <Text style={styles.pieCenterValue}>{total}</Text>
        <Text style={styles.pieCenterLabel}>Total</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  avatar: {
    alignItems: "center",
    backgroundColor: theme.colors.primarySoft,
    borderRadius: 28,
    height: 56,
    justifyContent: "center",
    width: 56,
  },
  bottomBar: {
    backgroundColor: theme.colors.white,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    borderTopColor: theme.colors.borderStrong,
    borderTopWidth: 1,
    flexDirection: "row",
    justifyContent: "space-around",
    paddingBottom: 14,
    paddingTop: 12,
  },
  cardGrid: {
    flexDirection: "row",
    gap: theme.spacing.small,
    marginBottom: theme.spacing.medium,
  },
  cardLabel: { color: theme.colors.muted, fontSize: 12, marginTop: 4 },
  cardValue: {
    color: theme.colors.text,
    fontSize: 24,
    fontWeight: "700",
    marginTop: 12,
  },
  content: {
    paddingBottom: theme.spacing.medium,
    paddingHorizontal: theme.spacing.medium,
    paddingTop: theme.spacing.top,
  },
  dashboard: { backgroundColor: theme.colors.background, flex: 1 },
  eyebrow: {
    color: theme.colors.primary,
    fontSize: 12,
    fontWeight: "700",
    letterSpacing: 1,
  },
  header: {
    alignItems: "flex-start",
    flexDirection: "row",
    justifyContent: "space-between",
  },
  homeActions: { alignItems: "center", flexDirection: "row", gap: 8 },
  brandAccent: { color: theme.colors.primary },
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
  brandTagline: { color: theme.colors.primary, fontSize: 11, fontWeight: "600", marginTop: 1 },
  homeIconButton: {
    alignItems: "center",
    backgroundColor: theme.colors.primarySoft,
    borderRadius: 22,
    height: 44,
    justifyContent: "center",
    width: 44,
  },
  homeTopBar: {
    alignItems: "center",
    backgroundColor: theme.colors.white,
    flexDirection: "row",
    justifyContent: "space-between",
    marginBottom: theme.spacing.medium,
    paddingVertical: theme.spacing.small,
  },
  homeUserName: {
    color: theme.colors.text,
    flex: 1,
    fontSize: 18,
    fontWeight: "700",
    marginRight: theme.spacing.medium,
  },
  iconButton: {
    alignItems: "center",
    backgroundColor: theme.colors.primarySoft,
    borderRadius: 22,
    height: 44,
    justifyContent: "center",
    width: 44,
  },
  loading: { marginVertical: theme.spacing.large },
  emptyPanel: {
    alignItems: "center",
    backgroundColor: theme.colors.cardAccent,
    borderColor: theme.colors.borderStrong,
    borderRadius: theme.radius.card,
    borderWidth: 1,
    marginTop: theme.spacing.medium,
    padding: 32,
  },
  emptyTitle: {
    color: theme.colors.text,
    fontSize: 18,
    fontWeight: "700",
    marginTop: theme.spacing.medium,
  },
  emptyText: {
    color: theme.colors.muted,
    marginTop: theme.spacing.small,
    textAlign: "center",
  },
  error: { color: theme.colors.error, marginTop: theme.spacing.small },
  auditRow: { alignSelf: "stretch", borderBottomColor: theme.colors.border, borderBottomWidth: 1, marginTop: theme.spacing.medium, paddingBottom: theme.spacing.small },
  auditType: { color: theme.colors.primary, fontSize: 13, fontWeight: "800", textTransform: "capitalize" },
  auditText: { color: theme.colors.text, fontSize: 12, marginTop: 4 },
  auditDate: { color: theme.colors.muted, fontSize: 11, marginTop: 3 },
  sectionTitle: { color: theme.colors.text, fontSize: 18, fontWeight: "700", marginBottom: theme.spacing.small, marginTop: theme.spacing.large },
  documentReviewCard: { alignSelf: "stretch", backgroundColor: theme.colors.card, borderColor: theme.colors.borderStrong, borderRadius: theme.radius.input, borderWidth: 1, marginTop: theme.spacing.small, padding: theme.spacing.small },
  documentReviewRow: { borderTopColor: theme.colors.border, borderTopWidth: 1, marginTop: theme.spacing.small, paddingTop: theme.spacing.small },
  documentActions: { flexDirection: "row", gap: theme.spacing.small, marginTop: 5 },
  smallViewButton: { backgroundColor: theme.colors.cardAccent, borderColor: theme.colors.borderStrong, borderRadius: theme.radius.input, borderWidth: 1, paddingHorizontal: 9, paddingVertical: 6 },
  smallViewText: { color: theme.colors.primary, fontSize: 11, fontWeight: "700" },
  smallApproveButton: { backgroundColor: theme.colors.primary, borderRadius: theme.radius.input, paddingHorizontal: 9, paddingVertical: 6 },
  smallApproveText: { color: theme.colors.white, fontSize: 11, fontWeight: "700" },
  smallRejectButton: { borderColor: theme.colors.error, borderRadius: theme.radius.input, borderWidth: 1, paddingHorizontal: 9, paddingVertical: 6 },
  smallRejectText: { color: theme.colors.error, fontSize: 11, fontWeight: "700" },
  approvedDriverText: { color: theme.colors.success, fontSize: 13, fontWeight: "800", marginTop: theme.spacing.small },
  approveDriverButton: { backgroundColor: theme.colors.primary, borderRadius: theme.radius.input, marginTop: theme.spacing.small, padding: 9 },
  approveDriverText: { color: theme.colors.white, fontSize: 12, fontWeight: "700", textAlign: "center" },
  documentViewer: { backgroundColor: theme.colors.background, flex: 1, padding: theme.spacing.medium },
  userDetailsViewer: { backgroundColor: theme.colors.background, flex: 1, padding: theme.spacing.medium },
  documentViewerHeader: { alignItems: "center", flexDirection: "row", justifyContent: "space-between" },
  closeViewerButton: { borderColor: theme.colors.borderStrong, borderRadius: theme.radius.input, borderWidth: 1, paddingHorizontal: 12, paddingVertical: 8 },
  closeViewerText: { color: theme.colors.text, fontWeight: "700" },
  documentPreview: { flex: 1, marginTop: theme.spacing.medium, width: "100%" },
  viewerMessage: { color: theme.colors.text, marginTop: theme.spacing.large, textAlign: "center" },
  deleteUserButton: { backgroundColor: theme.colors.error, borderRadius: theme.radius.input, marginTop: theme.spacing.large, padding: 13 },
  deleteUserText: { color: theme.colors.white, fontWeight: "700", textAlign: "center" },
  empty: { color: theme.colors.muted, marginTop: theme.spacing.medium, textAlign: "center" },
  profileCard: {
    alignItems: "center",
    backgroundColor: theme.colors.cardAccent,
    borderColor: theme.colors.borderStrong,
    borderRadius: theme.radius.card,
    borderWidth: 1,
    flexDirection: "row",
    marginBottom: theme.spacing.medium,
    padding: theme.spacing.medium,
  },
  profileDetails: { marginLeft: theme.spacing.medium },
  profileEmail: { color: theme.colors.muted, marginTop: 4 },
  profileName: { color: theme.colors.text, fontSize: 18, fontWeight: "700" },
  profilePanel: {
    alignItems: "center",
    backgroundColor: theme.colors.cardAccent,
    borderColor: theme.colors.borderStrong,
    borderRadius: theme.radius.card,
    borderWidth: 1,
    marginTop: theme.spacing.medium,
    padding: 32,
  },
  profileLogout: {
    alignItems: "center",
    backgroundColor: theme.colors.background,
    borderColor: theme.colors.borderStrong,
    borderRadius: theme.radius.input,
    borderWidth: 1,
    flexDirection: "row",
    marginTop: theme.spacing.large,
    paddingHorizontal: theme.spacing.medium,
    paddingVertical: theme.spacing.small,
  },
  profileLogoutText: {
    color: theme.colors.primary,
    fontWeight: "600",
    marginLeft: theme.spacing.small,
  },
  profileHero: {
    alignItems: "center",
    backgroundColor: theme.colors.cardAccent,
    borderColor: theme.colors.borderStrong,
    borderRadius: theme.radius.card,
    borderWidth: 1,
    marginBottom: theme.spacing.medium,
    padding: theme.spacing.large,
  },
  profileAvatarLarge: {
    alignItems: "center",
    backgroundColor: theme.colors.primarySoft,
    borderColor: theme.colors.borderStrong,
    borderRadius: 44,
    borderWidth: 1,
    height: 88,
    justifyContent: "center",
    marginBottom: theme.spacing.medium,
    width: 88,
  },
  profileImage: { borderRadius: 43, height: 86, width: 86 },
  cameraBadge: {
    alignItems: "center",
    backgroundColor: theme.colors.primary,
    borderColor: theme.colors.white,
    borderRadius: 12,
    borderWidth: 2,
    bottom: -2,
    height: 24,
    justifyContent: "center",
    position: "absolute",
    right: -2,
    width: 24,
  },
  changePhotoText: {
    color: theme.colors.primary,
    fontSize: 12,
    fontWeight: "600",
    marginBottom: theme.spacing.small,
  },
  profileHeroName: { color: theme.colors.text, fontSize: 22, fontWeight: "700" },
  profileHeroEmail: { color: theme.colors.muted, marginTop: 6 },
  statusBadge: {
    alignItems: "center",
    backgroundColor: theme.colors.primarySoft,
    borderRadius: theme.radius.pill,
    flexDirection: "row",
    marginTop: theme.spacing.small,
    paddingHorizontal: theme.spacing.small,
    paddingVertical: 6,
  },
  statusDot: {
    backgroundColor: "#12b76a",
    borderRadius: 4,
    height: 8,
    marginRight: 6,
    width: 8,
  },
  statusText: { color: "#027a48", fontSize: 12, fontWeight: "600" },
  profileSectionTitle: {
    color: theme.colors.text,
    fontSize: 16,
    fontWeight: "700",
    marginBottom: theme.spacing.small,
    marginTop: theme.spacing.medium,
  },
  detailsCard: {
    backgroundColor: theme.colors.card,
    borderColor: theme.colors.borderStrong,
    borderRadius: theme.radius.card,
    borderWidth: 1,
    paddingHorizontal: theme.spacing.medium,
  },
  detailRow: {
    alignItems: "center",
    borderBottomColor: theme.colors.border,
    borderBottomWidth: 1,
    flexDirection: "row",
    minHeight: 64,
    paddingVertical: theme.spacing.small,
  },
  detailRowLast: { borderBottomWidth: 0 },
  detailIcon: {
    alignItems: "center",
    backgroundColor: theme.colors.primarySoft,
    borderRadius: theme.radius.input,
    height: 36,
    justifyContent: "center",
    width: 36,
  },
  detailContent: { flex: 1, marginLeft: theme.spacing.small },
  detailLabel: { color: theme.colors.muted, fontSize: 12 },
  detailValue: { color: theme.colors.text, fontSize: 14, fontWeight: "600", marginTop: 3 },
  profileVersion: {
    color: theme.colors.muted,
    fontSize: 12,
    marginBottom: theme.spacing.small,
    marginTop: theme.spacing.medium,
    textAlign: "center",
  },
  role: { color: theme.colors.primary, fontSize: 12, marginTop: 6 },
  sectionHeader: {
    alignItems: "center",
    flexDirection: "row",
    justifyContent: "space-between",
    marginBottom: theme.spacing.small,
  },
  sectionSubtitle: { color: theme.colors.muted, marginTop: 4 },
  sectionTitle: { color: theme.colors.text, fontSize: 20, fontWeight: "700" },
  subtitle: { color: theme.colors.muted, marginTop: 6 },
  summaryCard: {
    borderColor: "#d6e4ff",
    borderRadius: theme.radius.card,
    borderWidth: 1,
    flex: 1,
    minHeight: 176,
    padding: 14,
  },
  welcomeCard: {
    alignItems: "center",
    backgroundColor: "#0b5de8",
    borderRadius: theme.radius.card,
    flexDirection: "row",
    justifyContent: "space-between",
    minHeight: 205,
    marginBottom: theme.spacing.large,
    overflow: "hidden",
    padding: 20,
  },
  welcomeCopy: { flex: 1, marginRight: theme.spacing.medium },
  welcomeEyebrow: {
    color: "#b9d5ff",
    fontSize: 15,
    fontWeight: "700",
    letterSpacing: 1,
  },
  welcomeTitle: {
    color: theme.colors.white,
    fontSize: 34,
    fontWeight: "800",
    marginTop: 6,
  },
  welcomeText: {
    color: "#dbeafe",
    fontSize: theme.typography.body,
    lineHeight: 20,
    marginTop: 8,
  },
  quickActions: {
    flexDirection: "row",
    gap: theme.spacing.small,
    marginBottom: theme.spacing.large,
    marginTop: theme.spacing.small,
  },
  quickActionsGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: theme.spacing.small,
    marginBottom: theme.spacing.large,
    marginTop: theme.spacing.small,
  },
  quickActionTile: {
    alignItems: "center",
    borderRadius: 18,
    justifyContent: "center",
    minHeight: 142,
    paddingHorizontal: 5,
    width: "23.5%",
  },
  quickTileLabel: {
    color: theme.colors.text,
    fontSize: 11,
    fontWeight: "700",
    lineHeight: 15,
    marginTop: 14,
    textAlign: "center",
  },
  quickAction: {
    backgroundColor: theme.colors.card,
    borderColor: theme.colors.borderStrong,
    borderRadius: theme.radius.card,
    borderWidth: 1,
    flex: 1,
    padding: theme.spacing.medium,
  },
  quickIcon: {
    alignItems: "center",
    backgroundColor: theme.colors.primarySoft,
    borderRadius: theme.radius.input,
    height: 42,
    justifyContent: "center",
    width: 42,
  },
  quickTitle: {
    color: theme.colors.text,
    fontSize: 14,
    fontWeight: "700",
    marginTop: theme.spacing.medium,
  },
  quickText: { color: theme.colors.muted, fontSize: 12, marginTop: 4 },
  activityHeader: {
    alignItems: "center",
    flexDirection: "row",
    justifyContent: "space-between",
    marginBottom: theme.spacing.small,
  },
  activityStatus: { color: "#027a48", fontSize: 12, fontWeight: "600" },
  activityStatusPill: {
    alignItems: "center",
    backgroundColor: "#e8f8ef",
    borderRadius: theme.radius.pill,
    flexDirection: "row",
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  activityCard: {
    alignItems: "center",
    backgroundColor: theme.colors.card,
    borderColor: theme.colors.border,
    borderRadius: theme.radius.card,
    borderWidth: 1,
    flexDirection: "row",
    padding: theme.spacing.medium,
  },
  dateFilter: {
    alignItems: "center",
    borderColor: "#d6e4ff",
    borderRadius: theme.radius.pill,
    borderWidth: 1,
    flexDirection: "row",
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  dateFilterText: { color: theme.colors.primary, fontSize: 13, fontWeight: "700", marginHorizontal: 5 },
  manageLink: { alignItems: "center", flexDirection: "row" },
  manageLinkText: { color: theme.colors.primary, fontSize: 14, fontWeight: "700", marginRight: 3 },
  metricTrend: { alignSelf: "flex-start", backgroundColor: "rgba(255,255,255,0.65)", borderRadius: theme.radius.pill, marginTop: 10, paddingHorizontal: 8, paddingVertical: 5 },
  metricTrendText: { color: theme.colors.text, fontSize: 11, fontWeight: "700" },
  positiveTrend: { color: "#027a48" },
  reportsHeading: { alignItems: "center", flexDirection: "row", justifyContent: "space-between", marginBottom: theme.spacing.medium },
  reportStats: { flexDirection: "row", gap: theme.spacing.small, marginBottom: theme.spacing.medium },
  reportStat: { alignItems: "center", backgroundColor: theme.colors.cardAccent, borderColor: theme.colors.borderStrong, borderRadius: theme.radius.card, borderWidth: 1, flex: 1, padding: 12 },
  reportStatValue: { color: theme.colors.text, fontSize: 20, fontWeight: "800", marginTop: 7 },
  reportStatLabel: { color: theme.colors.muted, fontSize: 10, marginTop: 3, textAlign: "center" },
  chartCard: { backgroundColor: theme.colors.white, borderColor: theme.colors.border, borderRadius: theme.radius.card, borderWidth: 1, marginBottom: theme.spacing.medium, padding: theme.spacing.medium },
  chartTitle: { color: theme.colors.text, fontSize: 16, fontWeight: "800" },
  chartSubtitle: { color: theme.colors.muted, fontSize: 11, marginTop: 3 },
  barChart: { marginTop: theme.spacing.medium },
  barPlot: { alignItems: "flex-end", borderBottomColor: theme.colors.border, borderBottomWidth: 1, flexDirection: "row", height: 120, justifyContent: "space-around" },
  barGroup: { alignItems: "center", flex: 1, height: 116, justifyContent: "flex-end" },
  barPair: { alignItems: "flex-end", flexDirection: "row", gap: 3, height: 116 },
  rideBar: { backgroundColor: theme.colors.primary, borderTopLeftRadius: 4, borderTopRightRadius: 4, width: 7 },
  bookingBar: { backgroundColor: "#8b5cf6", borderTopLeftRadius: 4, borderTopRightRadius: 4, width: 7 },
  barLabel: { color: theme.colors.muted, fontSize: 9, marginTop: 7 },
  chartLabels: { flexDirection: "row", justifyContent: "space-around", minHeight: 20, paddingTop: 6 },
  chartLegend: { flexDirection: "row", gap: theme.spacing.medium, marginTop: theme.spacing.small },
  pieChartRow: { alignItems: "center", flexDirection: "row", marginTop: theme.spacing.medium },
  pieChart: { height: 132, justifyContent: "center", position: "relative", width: 132 },
  pieCenter: { alignItems: "center", left: 0, position: "absolute", right: 0, top: 47 },
  pieCenterValue: { color: theme.colors.text, fontSize: 20, fontWeight: "800" },
  pieCenterLabel: { color: theme.colors.muted, fontSize: 10, marginTop: 1 },
  pieLegend: { flex: 1, marginLeft: theme.spacing.medium },
  legendItem: { alignItems: "center", flexDirection: "row" },
  legendDot: { borderRadius: 4, height: 8, marginRight: 5, width: 8 },
  chartHeaderRow: { alignItems: "center", flexDirection: "row", justifyContent: "space-between" },
  revenueTotal: { color: theme.colors.primary, fontSize: 18, fontWeight: "800" },
  revenueChart: { marginTop: theme.spacing.medium },
  revenuePlot: { alignItems: "flex-end", borderBottomColor: theme.colors.border, borderBottomWidth: 1, flexDirection: "row", height: 100, justifyContent: "space-around" },
  revenuePointColumn: { alignItems: "center", flex: 1, height: 94, justifyContent: "flex-end" },
  revenuePoint: { backgroundColor: "#12b76a", borderTopLeftRadius: 5, borderTopRightRadius: 5, width: 12 },
  reportBreakdown: { flexDirection: "row", gap: theme.spacing.small, marginBottom: theme.spacing.large },
  adminIllustration: { bottom: 0, height: 160, position: "absolute", right: 2, width: "48%" },
  analyticsPanel: { backgroundColor: "#eaf3ff", borderColor: "#a9c8fb", borderRadius: 10, borderWidth: 3, height: 105, position: "absolute", right: 2, top: 10, transform: [{ rotate: "4deg" }], width: 145 },
  analyticsLine: { backgroundColor: "#8bb5f7", borderRadius: 4, height: 10, left: 13, position: "absolute", top: 17, width: 58 },
  analyticsRows: { alignItems: "flex-end", bottom: 16, flexDirection: "row", gap: 8, left: 52, position: "absolute" },
  analyticsBarShort: { backgroundColor: "#78a9f6", height: 25, width: 13 },
  analyticsBarTall: { backgroundColor: theme.colors.primary, height: 52, width: 13 },
  analyticsBarMedium: { backgroundColor: "#91baf8", height: 38, width: 13 },
  illustrationLeaf: { bottom: 20, right: 0, position: "absolute" },
  illustrationCar: { bottom: 12, left: 0, position: "absolute" },
  activityIcon: {
    alignItems: "center",
    backgroundColor: "#ecfdf3",
    borderRadius: 20,
    height: 40,
    justifyContent: "center",
    width: 40,
  },
  activityCopy: { flex: 1, marginLeft: theme.spacing.medium },
  activityTitle: { color: theme.colors.text, fontWeight: "700" },
  activityText: { color: theme.colors.muted, fontSize: 12, marginTop: 4 },
  navItem: { alignItems: "center", flex: 1, paddingVertical: 2 },
  navLabel: { color: theme.colors.muted, fontSize: 11, marginTop: 4 },
  navLabelActive: { color: theme.colors.primary, fontWeight: "700" },
  title: {
    color: theme.colors.text,
    fontSize: 28,
    fontWeight: "700",
    marginTop: 6,
  },
});
