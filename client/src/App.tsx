import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, getHomePathForRole, useAuth } from '@/context/AuthContext';
import { SocketProvider } from '@/context/SocketContext';
import { ProtectedRoute } from '@/components/ProtectedRoute';
import { Toaster } from '@/components/ui/toaster';
import { Spinner } from '@/components/ui/spinner';
import { CitizenLayout } from '@/components/layouts/CitizenLayout';
import { WorkerLayout } from '@/components/layouts/WorkerLayout';
import { AdminLayout } from '@/components/layouts/AdminLayout';
import { LoginPage } from '@/pages/LoginPage';
import { RegisterPage } from '@/pages/RegisterPage';
import { UnauthorizedPage } from '@/pages/UnauthorizedPage';
import { ComplaintDetailPage } from '@/pages/shared/ComplaintDetailPage';
import { NotificationsPage } from '@/pages/shared/NotificationsPage';
import { CitizenDashboardPage } from '@/pages/citizen/CitizenDashboardPage';
import { ReportIssuePage } from '@/pages/citizen/ReportIssuePage';
import { MyComplaintsPage } from '@/pages/citizen/MyComplaintsPage';
import { WorkerDashboardPage } from '@/pages/worker/WorkerDashboardPage';
import { WorkerTasksPage } from '@/pages/worker/WorkerTasksPage';
import { WorkerMapPage } from '@/pages/worker/WorkerMapPage';
import { AdminDashboardPage } from '@/pages/admin/AdminDashboardPage';
import { AdminQueuePage } from '@/pages/admin/AdminQueuePage';
import { AdminMapPage } from '@/pages/admin/AdminMapPage';
import { AdminWorkersPage } from '@/pages/admin/AdminWorkersPage';
import { AdminAlertsPage } from '@/pages/admin/AdminAlertsPage';
import { AdminAnalyticsPage } from '@/pages/admin/AdminAnalyticsPage';

function RootRedirect() {
  const { user, isLoading } = useAuth();
  if (isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background">
        <Spinner label="Loading CivicFix" />
      </div>
    );
  }
  return <Navigate to={user ? getHomePathForRole(user.role) : '/login'} replace />;
}

function PublicOnlyRoute({ children }: { children: React.ReactNode }) {
  const { user, isLoading } = useAuth();
  if (isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background">
        <Spinner label="Checking session" />
      </div>
    );
  }
  if (user) {
    return <Navigate to={getHomePathForRole(user.role)} replace />;
  }
  return <>{children}</>;
}

export function App() {
  return (
    <AuthProvider>
      <SocketProvider>
        <BrowserRouter>
          <Routes>
            <Route path="/" element={<RootRedirect />} />

            <Route
              path="/login"
              element={
                <PublicOnlyRoute>
                  <LoginPage />
                </PublicOnlyRoute>
              }
            />
            <Route
              path="/register"
              element={
                <PublicOnlyRoute>
                  <RegisterPage />
                </PublicOnlyRoute>
              }
            />
            <Route path="/unauthorized" element={<UnauthorizedPage />} />

            {/* Citizen Workspace */}
            <Route element={<ProtectedRoute allowedRoles={['CITIZEN']} />}>
              <Route element={<CitizenLayout />}>
                <Route path="/citizen" element={<CitizenDashboardPage />} />
                <Route path="/citizen/report" element={<ReportIssuePage />} />
                <Route path="/citizen/complaints" element={<MyComplaintsPage />} />
                <Route path="/citizen/complaints/:id" element={<ComplaintDetailPage />} />
                <Route path="/citizen/notifications" element={<NotificationsPage />} />
              </Route>
            </Route>

            {/* Worker Workspace */}
            <Route element={<ProtectedRoute allowedRoles={['WORKER']} />}>
              <Route element={<WorkerLayout />}>
                <Route path="/worker" element={<WorkerDashboardPage />} />
                <Route path="/worker/tasks" element={<WorkerTasksPage />} />
                <Route path="/worker/map" element={<WorkerMapPage />} />
                <Route path="/worker/complaints/:id" element={<ComplaintDetailPage />} />
                <Route path="/worker/notifications" element={<NotificationsPage />} />
              </Route>
            </Route>

            {/* Admin Workspace */}
            <Route element={<ProtectedRoute allowedRoles={['ADMIN']} />}>
              <Route element={<AdminLayout />}>
                <Route path="/admin" element={<AdminDashboardPage />} />
                <Route path="/admin/queue" element={<AdminQueuePage />} />
                <Route path="/admin/map" element={<AdminMapPage />} />
                <Route path="/admin/workers" element={<AdminWorkersPage />} />
                <Route path="/admin/alerts" element={<AdminAlertsPage />} />
                <Route path="/admin/analytics" element={<AdminAnalyticsPage />} />
                <Route path="/admin/complaints/:id" element={<ComplaintDetailPage />} />
                <Route path="/admin/notifications" element={<NotificationsPage />} />
              </Route>
            </Route>

            <Route path="*" element={<RootRedirect />} />
          </Routes>
        </BrowserRouter>
        <Toaster />
      </SocketProvider>
    </AuthProvider>
  );
}

export default App;
