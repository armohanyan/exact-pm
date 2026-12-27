import { createBrowserRouter, Navigate, Outlet, RouterProvider } from 'react-router-dom';
import { useAuth } from '@/auth/AuthContext';
import { Loading } from '@/components/ui';
import { OrgLayout, ProjectLayout } from '@/layout/AppLayout';
import { orgRoutes, projectRoutes } from '@/modules';
import { InvitePage, LoginPage, RegisterPage } from '@/pages/Auth';
import { HomePage, ProgramPage } from '@/pages/Portfolio';
import { OrgSettingsPage } from '@/pages/OrgSettings';

function RequireAuth() {
  const { user, loading } = useAuth();
  if (loading) return <Loading />;
  if (!user) return <Navigate to="/login" replace />;
  return <Outlet />;
}

const router = createBrowserRouter([
  { path: '/login', element: <LoginPage /> },
  { path: '/register', element: <RegisterPage /> },
  { path: '/invite/:token', element: <InvitePage /> },
  {
    element: <RequireAuth />,
    children: [
      {
        element: <OrgLayout />,
        children: [
          { index: true, element: <HomePage /> },
          { path: 'programs/:programId', element: <ProgramPage /> },
          { path: 'org', element: <OrgSettingsPage /> },
          ...orgRoutes,
        ],
      },
      { path: 'p/:projectId', element: <ProjectLayout />, children: projectRoutes },
    ],
  },
  { path: '*', element: <Navigate to="/" replace /> },
]);

export default function App() {
  return <RouterProvider router={router} />;
}
