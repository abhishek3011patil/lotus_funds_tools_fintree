import { Suspense, lazy } from "react";
import { Routes, Route, Navigate } from "react-router-dom";

// --- Layouts (loaded eagerly — they wrap everything, no benefit from lazying) ---
import AppLayout from "../components/layout/AppLayout";
import AutomationLayout from "../components/layout_automation/AppLayout";
import AdminLayout from "../components/layout_admin/AppLayout";
import ProtectedRoute from "../components/ProtectedRoute";
import LoadingPage from "../common/LoadingPage";
import ClientLayout from "../client_section/components/ClientLayout";
import BrokerLayout from "../broker_section/components/BrokerLayout";
import SuperAdminLayout from "../components/superAdmin/SuperAdminLayout";
import SuperAdminMfaSetup from "../pages_super_admin/SuperAdminMfaSetup";
import { SuperAdminPreviewLayout, SuperAdminPreviewPage } from "../pages_super_admin/SuperAdminPreview";
import AdminAuditLogs from "../pages_admin/AdminAuditLogs";
import LoginFormClient from "../client_section/pages/LoginFormClient";
import LoginFormBroker from "../broker_section/pages/LoginFormBroker";
import HomePage from "../pages/HomePage";

// --- Lazy: Auth & Public ---
const LoginForm = lazy(() => import("../common/LoginForm"));
const AdminCallsLog = lazy(() => import("../pages_admin/AdminCallsLog"));
const LoginFormAdmin = lazy(() => import("../common/LoginFormAdmin"));
const Signup = lazy(() => import("../pages/common/Signup"));
const NotFound = lazy(() => import("../pages/Notfound"));
const RAClientsPage = lazy(() => import("../pages/RAClientsPage"));
const RAPasswordSetupPage = lazy(
  () =>
    import(
      "../features/raRegistrationSubscription/pages/RAPasswordSetupPage"
    )
);
// --- Lazy: Registration ---
const RegistrationPage = lazy(() => import("../pages_registration/RegistrationPage"));
const RAPlanSelectionPage = lazy(() => import("../features/raRegistrationSubscription/pages/RAPlanSelectionPage"));
const RAUnderReviewPage = lazy(() => import("../features/raRegistrationSubscription/pages/RAUnderReviewPage"));
const BrokerRegistration = lazy(() => import("../pages_registration/BrokerRegistration"));
const RegistrationSubscriptionPage = lazy(() => import("../folder/registrationSubscription/pages/RegistrationSubscriptionPage"));
const RegistrationCheckoutPage = lazy(() => import("../folder/registrationSubscription/pages/RegistrationCheckoutPage"));
const RegistrationPaymentSuccessPage = lazy(
  () =>
    import(
      "../folder/registrationSubscription/pages/RegistrationPaymentSuccessPage"
    )
);
const RegistrationPaymentFailedPage = lazy(
  () =>
    import(
      "../folder/registrationSubscription/pages/RegistrationPaymentFailedPage"
    )
);
const RegistrationPaymentPendingPage = lazy(
  () =>
    import(
      "../folder/registrationSubscription/pages/RegistrationPaymentPendingPage"
    )
);
const RegistrationUnderReviewPage = lazy(
  () =>
    import(
      "../folder/registrationSubscription/pages/RegistrationUnderReviewPage"
    )
);

// --- Lazy: Main (Employee / Broker) ---
const Dashboard = lazy(() => import("../pages/Dashboard"));
const NewPassword = lazy(() => import("../common/NewPassword"));
const Performance = lazy(() => import("../pages/Performance"));
const Settings = lazy(() => import("../pages/Settings"));
const Recommendations = lazy(() => import("../pages/Recomendation"));
const RANotification = lazy(() => import("../pages/common/RANotification"));
const RASupportHelpdesk = lazy(() => import("../pages/RASupportHelpdesk"));
const EditPage = lazy(() => import("../pages/EditPage"));


const RAProfileEditRequest = lazy(() => import("../common/RAProfileEditRequest"));
// --- Lazy: Morning Report Tools ---
const MorningReportBuilder = lazy(() => import("../tools/morning-report/MorningReportBuilder"));
const MorningReport = lazy(() => import("../tools/morning-report/MorningReport"));
const Logotheme = lazy(() => import("../tools/morning-report/Logotheme"));
const Generator = lazy(() => import("../tools/morning-report/Generator"));

// --- Lazy: Automation ---
const EmployeeWorkspace = lazy(() => import("../components/layout_automation/WorkspacePage"));
const EmployeeSupportHelpdesk = lazy(() => import("../components/layout_automation/EmployeeSupportHelpdesk"));
const Afternoon = lazy(() => import("../pages_automation/Afternoon"));
const Evening = lazy(() => import("../pages_automation/Evening"));
const Morning = lazy(() => import("../pages_automation/Morning"));
const FiiDiiMaker = lazy(() => import("../tools/fii-dii/FiiDiiMaker"));
const MarketDashboardMaker = lazy(() => import("../tools/market-dashboard/MarketDashboardMaker"));
const Special = lazy(() => import("../pages_automation/Special"));
const Weekly = lazy(() => import("../pages_automation/Weekly"));
const ExceltoJSONTool = lazy(() => import("../tools/ExceltoJSONtool").then(m => ({ default: m.ExceltoJSONTool })));

// --- Lazy: Admin ---
const AdminDashboard = lazy(() => import("../pages_admin/AdminDashboard"));
const AdminApproval = lazy(() => import("../pages_admin/AdminApproval"));
const AdminBillingReview = lazy(() => import("../pages_admin/AdminBillingReview"));
const AdminNotification = lazy(() => import("../pages_admin/Admin common/AdminNotification"));
const AdminSettings = lazy(() => import("../pages_admin/AdminSettings"));
const AdminSupportRequests = lazy(() => import("../pages_admin/AdminSupportRequests"));
const EmployeeManagement = lazy(() => import("../pages_admin/EmployeeManagement"));


// --- Lazy: Client Section Pages ---
const ClientDashboard = lazy(() => import("../client_section/dashboard/pages/ClientDashboardPage"));
const ClientRecommendations = lazy(() => import("../client_section/recommendations/pages/ClientRecommendationsPage"));
const ClientInsights = lazy(() => import("../client_section/insights/pages/ClientInsightsPage"));
const ClientNotifications = lazy(() => import("../client_section/pages/ClientNotifications"));
const ClientProfile = lazy(() => import("../client_section/profile/pages/ClientProfilePage"));
const ClientAnalystsPage = lazy(() => import("../client_section/analysts/pages/ClientAnalystsPage"));
const ClientRegistrationPage = lazy(() => import("../client_section/registration/pages/ClientRegistrationPage"));
const ClientSupportHelpdesk = lazy(() => import("../client_section/pages/ClientSupportHelpdesk"));
// --- Lazy: Subscription ---
const SubscriptionPage = lazy(() => import("../subscription/SubscriptionPage"));

const RAProfile = lazy(() => import("../common/RAProfile"));
const RAProfileUpdateRequests = lazy(
  () => import("../pages_admin/Admin common/RAProfileUpdateRequests")
);
const DisclaimerHistory = lazy(
  () => import("../pages_admin/Admin common/DisclaimerHistory")
);

const BrokerDashboard = lazy(() => import("../broker_section/pages/BrokerDashboard"));
const BrokerProfile = lazy(() => import("../broker_section/pages/BrokerProfile"));
const BrokerRecommendations = lazy(() => import("../broker_section/pages/BrokerRecommendations"));
const BrokerPerformance = lazy(() => import("../broker_section/pages/BrokerPerformance"));
const BrokerSettings = lazy(() => import("../broker_section/pages/BrokerSettings"));
const BrokerResearchCalls = lazy(() => import("../broker_section/pages/BrokerResearchCalls"));
const BrokerResearchAnalysts = lazy(() => import("../broker_section/pages/BrokerResearchAnalysts"));
const BrokerClients = lazy(() => import("../broker_section/pages/BrokerClients"));
const BrokerAnnouncements = lazy(() => import("../broker_section/pages/BrokerAnnouncements"));
const BrokerBranding = lazy(() => import("../broker_section/pages/BrokerBranding"));
const BrokerSubscription = lazy(() => import("../broker_section/pages/BrokerSubscription"));
const BrokerNotifications = lazy(() => import("../broker_section/pages/BrokerNotifications"));
const BrokerSupportHelpdesk = lazy(() => import("../broker_section/pages/BrokerSupportHelpdesk"));
const ContentManagement = lazy(() => import("../content/ContentManagementPage"));

const SuperAdminDashboard = lazy(() => import("../pages_super_admin/SuperAdminDashboard"));
const SuperAdminRAManagement = lazy(() => import("../pages_super_admin/SuperAdminRAManagement"));
const SuperAdminBrokerManagement = lazy(() => import("../pages_super_admin/SuperAdminBrokerManagement"));
const SuperAdminManagement = lazy(() => import("../pages_super_admin/SuperAdminManagement"));
const SuperAdminAuditLogs = lazy(() => import("../pages_super_admin/SuperAdminAuditLogs"));
const SuperAdminRevenue = lazy(() => import("../pages_super_admin/SuperAdminRevenue"));
const SuperAdminSettings = lazy(() => import("../pages_super_admin/SuperAdminSettings"));
const SuperAdminNotifications = lazy(() => import("../pages_super_admin/SuperAdminNotifications"));
const DisclaimerVersionList = lazy(() => import("../features/disclaimers/DisclaimerVersionList"));

// --- Fallback UI shown while a lazy chunk is loading ---
const PageLoader = () => (
  <LoadingPage
    title="Loading"
    subtitle="Checking your access..."
    fullScreen
  />
);

const AppRoutes = () => {
  return (
    <Suspense fallback={<PageLoader />}>
      <Routes>

        {/* New Password — must be above wildcard */}
<Route
  path="/set-password"
  element={<RAPasswordSetupPage />}
/>
        <Route path="/reset-password" element={<NewPassword />} />
        {/* Auth & Public */}
        <Route path="/" element={<HomePage />} />
        <Route path="/login" element={<LoginForm />} />
        <Route path="/login-admin" element={<LoginFormAdmin />} />
        <Route path="/super-admin/mfa-setup" element={<SuperAdminMfaSetup />} />
        <Route path="/super-admin-preview" element={<SuperAdminPreviewLayout />}>
          <Route index element={<Navigate to="dashboard" replace />} />
          <Route path=":section" element={<SuperAdminPreviewPage />} />
        </Route>
        <Route path="/signup" element={<Signup />} />

        {/* Registration */}
       <Route path="/registration">
  <Route
    index
    element={<RegistrationPage />}
  />

  <Route
    path="broker"
    element={<BrokerRegistration />}
  />

  <Route
    path="subscription"
    element={<RAPlanSelectionPage />}
  />

  <Route
    path="under-review"
    element={<RAUnderReviewPage />}
  />
</Route>

        {/* Shared registration subscription flow (RA/Broker/Client capable). */}
        <Route path="/register/broker" element={<BrokerRegistration />} />
        <Route
          path="/register/subscription"
          element={<RegistrationSubscriptionPage />}
        />
        <Route
          path="/register/checkout"
          element={<RegistrationCheckoutPage />}
        />
        <Route
          path="/register/payment-success"
          element={<RegistrationPaymentSuccessPage />}
        />
        <Route
          path="/register/payment-failed"
          element={<RegistrationPaymentFailedPage />}
        />
        <Route
          path="/register/payment-pending"
          element={<RegistrationPaymentPendingPage />}
        />
        <Route
          path="/register/under-review"
          element={<RegistrationUnderReviewPage />}
        />

        {/* Subscription */}
        <Route path="/subscription" element={<SubscriptionPage />} />

        {/* 1. Main Layout — RESEARCH_ANALYST / BROKER */}
        <Route
          element={
            <ProtectedRoute allowedRoles={["RESEARCH_ANALYST", "BROKER"]}>
              <AppLayout />
            </ProtectedRoute>
          }
        >

<Route path="/dashboard" element={<Dashboard />} />
<Route path="/performance" element={<Performance />} />
<Route path="/content" element={<ProtectedRoute allowedRoles={["RESEARCH_ANALYST"]}><ContentManagement /></ProtectedRoute>} />
<Route
  path="/ra/clients"
  element={
    <ProtectedRoute allowedRoles={["RESEARCH_ANALYST"]}>
      <RAClientsPage />
    </ProtectedRoute>
  }
/>
<Route
  path="/support-helpdesk"
  element={
    <ProtectedRoute allowedRoles={["RESEARCH_ANALYST"]}>
      <RASupportHelpdesk />
    </ProtectedRoute>
  }
/>
<Route path="/settings" element={<Settings />} />
<Route path="/settings/:section" element={<Settings />} />

<Route path="/notifications" element={<RANotification />} />

<Route
  path="/ra/profile"
  element={
    <ProtectedRoute allowedRoles={["RESEARCH_ANALYST"]}>
      <RAProfile />
    </ProtectedRoute>
  }
/>

<Route
  path="/ra/profile/edit"
  element={
    <ProtectedRoute allowedRoles={["RESEARCH_ANALYST"]}>
      <RAProfileEditRequest />
    </ProtectedRoute>
  }
/>

<Route
  path="/recommendations"
  element={
    <ProtectedRoute allowedRoles={["RESEARCH_ANALYST"]}>
      <Recommendations />
    </ProtectedRoute>
  }
/>
        </Route>

        {/* 2. BROKER SECTION LAYOUT — BROKER ROLE ONLY */}
        <Route path="/broker/login" element={<LoginFormBroker />} />
        <Route
          path="/broker"
          element={
            <ProtectedRoute allowedRoles={["BROKER"]}>
              <BrokerLayout />
            </ProtectedRoute>
          }
        >
          <Route index element={<Navigate to="dashboard" replace />} />
          <Route path="dashboard" element={<BrokerDashboard />} />
          <Route path="profile" element={<BrokerProfile />} />
          <Route path="research-calls" element={<BrokerResearchCalls />} />
          <Route path="research-analysts" element={<BrokerResearchAnalysts />} />
          <Route path="clients" element={<BrokerClients />} />
          <Route path="recommendations" element={<BrokerRecommendations />} />
          <Route path="performance" element={<BrokerPerformance />} />
          <Route path="content" element={<ContentManagement />} />
          <Route path="announcements" element={<BrokerAnnouncements />} />
          <Route path="branding" element={<BrokerBranding />} />
          <Route path="subscription" element={<BrokerSubscription />} />
          <Route path="notifications" element={<BrokerNotifications />} />
          <Route path="support-helpdesk" element={<BrokerSupportHelpdesk />} />
          <Route path="settings" element={<BrokerSettings />} />
        </Route>

        {/* 2. Morning Report Workflow — EMPLOYEE / ADMIN */}
        <Route
          path="/morning-report-builder"
          element={
            <ProtectedRoute allowedRoles={["EMPLOYEE", "ADMIN","SUPERADMIN"]}>
              <MorningReportBuilder />
            </ProtectedRoute>
          }
        />
        <Route
          path="/morning-report-view"
          element={
            <ProtectedRoute allowedRoles={["EMPLOYEE", "ADMIN","SUPERADMIN"]}>
              <MorningReport />
            </ProtectedRoute>
          }
        />
        <Route
          path="/logo-theme"
          element={
            <ProtectedRoute allowedRoles={["EMPLOYEE", "ADMIN","SUPERADMIN"]}>
              <Logotheme />
            </ProtectedRoute>
          }
        />
        <Route
          path="/email-generator"
          element={
            <ProtectedRoute allowedRoles={["EMPLOYEE", "ADMIN","SUPERADMIN"]}>
              <Generator />
            </ProtectedRoute>
          }
        />

        {/* 3. Automation Layout — EMPLOYEE / ADMIN */}
        {/* Employee Dashboard */}
<Route
  path="/employee"
  element={
    <ProtectedRoute allowedRoles={["EMPLOYEE"]}>
      <AutomationLayout />
    </ProtectedRoute>
  }
>
  <Route index element={<EmployeeWorkspace />} />
</Route>
        <Route
          path="/automation"
          element={
            <ProtectedRoute allowedRoles={["EMPLOYEE", "ADMIN","SUPERADMIN"]}>
              <AutomationLayout />
            </ProtectedRoute>
          }
        >
          <Route index element={<EmployeeWorkspace />} />
          <Route path="Afternoon" element={<Afternoon />} />
          <Route path="Evening" element={<Evening />} />
          <Route path="Morning" element={<Morning />} />
          <Route path="Morning/fiidll" element={<FiiDiiMaker />} />
          <Route path="Morning/market-dashboard" element={<MarketDashboardMaker />} />
          <Route path="Special" element={<Special />} />
          <Route path="Weekly" element={<Weekly />} />
          <Route path="ExcelTool" element={<ExceltoJSONTool />} />
          <Route path="Support" element={<ProtectedRoute allowedRoles={["EMPLOYEE", "ADMIN", "SUPERADMIN"]}><EmployeeSupportHelpdesk /></ProtectedRoute>}/>
        </Route>

        {/* 4. Admin Layout — ADMIN ONLY */}
        <Route
          path="/admin"
          element={
            <ProtectedRoute allowedRoles={["ADMIN","SUPERADMIN"]}>
              <AdminLayout />
            </ProtectedRoute>
          }
        >
          <Route index element={<AdminDashboard />} />
          <Route path="dashboard" element={<AdminDashboard />} />
          <Route path="recommendations" element={<Navigate to="../dashboard" replace />} />
          <Route path="approval" element={<AdminApproval />} />
          <Route path="billing" element={<AdminBillingReview />} />
          <Route path="AdminAuditLogs" element={<AdminAuditLogs />} />
          <Route path="notifications" element={<AdminNotification />} />
          <Route path="AdminAuditLogs" element={<AdminAuditLogs />} />
          <Route
  path="calls-log"
  element={
    <ProtectedRoute allowedRoles={["ADMIN", "SUPERADMIN"]}>
      <AdminCallsLog />
    </ProtectedRoute>
  }
/>
<Route
  path="support-requests"
  element={
    <ProtectedRoute allowedRoles={["ADMIN", "SUPERADMIN"]}>
      <AdminSupportRequests />
    </ProtectedRoute>
  }
/>

<Route
  path="employees"
  element={
    <ProtectedRoute allowedRoles={["ADMIN", "SUPERADMIN"]}>
      <EmployeeManagement />
    </ProtectedRoute>
  }
/>
          <Route path="settings" element={<AdminSettings />} />
          <Route path="edit/:type/:id" element={<EditPage />} />
        <Route
  path="ra-profile-update-requests"
  element={<RAProfileUpdateRequests />}
/>
        <Route
  path="disclaimer-history/:userId"
  element={<DisclaimerHistory />}
/>
        </Route>



{/* 3. Client Section Layout — CLIENT ROLE ONLY */}

<Route path="/client/login" element={<LoginFormClient />} />
        <Route path="/client/register" element={<ClientRegistrationPage />} />
        <Route
          path="/super-admin"
          element={
            <ProtectedRoute allowedRoles={["SUPERADMIN", "SUPER_ADMIN"]}>
              <SuperAdminLayout />
            </ProtectedRoute>
          }
        >
          <Route index element={<Navigate to="dashboard" replace />} />
          <Route path="dashboard" element={<SuperAdminDashboard />} />
          <Route path="research-analysts" element={<SuperAdminRAManagement />} />
          <Route path="brokers" element={<SuperAdminBrokerManagement />} />
          <Route path="admins" element={<SuperAdminManagement />} />
          <Route path="audit-logs" element={<SuperAdminAuditLogs />} />
          <Route path="revenue" element={<SuperAdminRevenue />} />
          <Route path="disclaimers" element={<DisclaimerVersionList />} />
          <Route path="notifications" element={<SuperAdminNotifications />} />
          <Route path="settings" element={<SuperAdminSettings />} />
        </Route>
        <Route
          path="/client"
          element={
            <ProtectedRoute allowedRoles={["CLIENT"]}>
              <ClientLayout />
            </ProtectedRoute>
          }
        >
          <Route index element={<Navigate to="dashboard" replace />} />
          <Route path="dashboard" element={<ClientDashboard />} />
          <Route path="recommendations" element={<ClientRecommendations />} />
          <Route path="analysts" element={<ClientAnalystsPage />} />
          <Route path="insights" element={<ClientInsights />} />
          <Route path="blogs" element={<Navigate to="../insights" replace />} />
          <Route path="videos" element={<Navigate to="../insights" replace />} />
          <Route path="performance" element={<Navigate to="../dashboard" replace />} />
          <Route path="notifications" element={<ClientNotifications />} />
          <Route path="support-helpdesk" element={<ClientSupportHelpdesk />}/>
          <Route path="profile" element={<ClientProfile />} />
        </Route>
        {/* Catch-all — always last */}
        <Route path="*" element={<NotFound />} />


      </Routes>
    </Suspense>
  );
};

export default AppRoutes;
