import { BrowserRouter, Routes, Route, Navigate, useParams } from 'react-router-dom';
import { GoogleOAuthProvider } from '@react-oauth/google';
import { AuthProvider } from './context/AuthContext';
import { ProtectedRoute, AdminRoute } from './components/ProtectedRoute';
import SeoManager from './components/SeoManager';
import Layout from './components/Layout';
import Landing from './pages/Landing';
import Legal from './pages/Legal';
import Login from './pages/Login';
import Register from './pages/Register';
import VerifyEmail from './pages/VerifyEmail';
import ConfirmEmailChange from './pages/ConfirmEmailChange';
import VerifyRequired from './pages/VerifyRequired';
import CompleteProfile from './pages/CompleteProfile';
import Dashboard from './pages/Dashboard';
import Questions from './pages/Questions';
import Contests from './pages/Contests';
import ContestDetail from './pages/ContestDetail';
import Leaderboard from './pages/Leaderboard';
import Discussions from './pages/Discussions';
import Submissions from './pages/Submissions';
import Contributions from './pages/Contributions';
import Profile from './pages/Profile';
import Settings from './pages/Settings';
import Resources from './pages/Resources';
import OlympiadArchive from './pages/OlympiadArchive';
import Notifications from './pages/Notifications';
import AdminStudio from './pages/AdminStudio';
import NotFound from './pages/NotFound';

function LegacyContestRedirect() { const { id } = useParams(); return <Navigate to={`/app/contests/${id}`} replace />; }
function LegacyProfileRedirect() { const { username } = useParams(); return <Navigate to={`/app/profile/${username}`} replace />; }

function AppRoutes() {
  return <><SeoManager /><Routes>
    <Route path="/" element={<Landing />} />
    <Route path="/terms" element={<Legal type="terms" />} />
    <Route path="/privacy" element={<Legal type="privacy" />} />
    <Route path="/community-guidelines" element={<Legal type="community" />} />
    <Route path="/login" element={<Login />} />
    <Route path="/register" element={<Register />} />
    <Route path="/verify-email" element={<VerifyEmail />} />
    <Route path="/confirm-email-change" element={<ConfirmEmailChange />} />
    <Route path="/verify-required" element={<VerifyRequired />} />
    <Route element={<ProtectedRoute />}>
      <Route path="/complete-profile" element={<CompleteProfile />} />
      <Route path="/app" element={<Layout />}>
        <Route index element={<Dashboard />} />
        <Route path="questions" element={<Questions />} />
        <Route path="contests" element={<Contests />} />
        <Route path="contests/:id" element={<ContestDetail />} />
        <Route path="leaderboard" element={<Leaderboard />} />
        <Route path="discussions" element={<Discussions />} />
        <Route path="submissions" element={<Submissions />} />
        <Route path="contributions" element={<Contributions />} />
        <Route path="profile" element={<Profile />} />
        <Route path="profile/:username" element={<Profile />} />
        <Route path="settings" element={<Settings />} />
        <Route path="resources" element={<Resources />} />
        <Route path="olympiad" element={<OlympiadArchive />} />
        <Route path="notifications" element={<Notifications />} />
        <Route element={<AdminRoute />}><Route path="admin" element={<AdminStudio />} /></Route>
      </Route>
    </Route>
    {/* Keep previously shared workspace URLs working after the public homepage was introduced. */}
    {['questions','contests','leaderboard','discussions','submissions','contributions','profile','settings','resources','notifications','admin','olympiad'].map((path) => <Route key={path} path={`/${path}`} element={<Navigate to={`/app/${path}`} replace />} />)}
    <Route path="/contests/:id" element={<LegacyContestRedirect />} />
    <Route path="/profile/:username" element={<LegacyProfileRedirect />} />
    <Route path="*" element={<NotFound />} />
  </Routes></>;
}

export default function App() {
  const googleClientId = import.meta.env.VITE_GOOGLE_CLIENT_ID;
  const routes = <AuthProvider><BrowserRouter><AppRoutes /></BrowserRouter></AuthProvider>;
  return googleClientId ? <GoogleOAuthProvider clientId={googleClientId}>{routes}</GoogleOAuthProvider> : routes;
}
