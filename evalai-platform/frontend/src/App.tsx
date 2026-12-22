import type { ReactNode } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import type { Role } from './api/types';
import Layout from './components/Layout';
import { Spinner } from './components/ui';
import { homePath, useAuth } from './context/AuthContext';
import CommandCenter from './pages/CommandCenter';
import Login from './pages/Login';
import AssignmentsList from './pages/faculty/AssignmentsList';
import CreateAssignment from './pages/faculty/CreateAssignment';
import SubmissionsQueue from './pages/faculty/SubmissionsQueue';
import AssignmentDetail from './pages/student/AssignmentDetail';
import StudentAssignments from './pages/student/StudentAssignments';
import { StudentResultDetail, StudentResultsList } from './pages/student/StudentResults';

/** Strict view isolation: each role only reaches its own routes (the API enforces the same rules). */
function RequireRole({ roles, children }: { roles: Role[]; children: ReactNode }) {
  const { user } = useAuth();
  if (!user) return <Navigate to="/login" replace />;
  if (!roles.includes(user.role)) return <Navigate to={homePath(user.role)} replace />;
  return <>{children}</>;
}

export default function App() {
  const { user, loading } = useAuth();
  if (loading) return <Spinner label="Starting EvalAI…" />;

  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route element={user ? <Layout /> : <Navigate to="/login" replace />}>
        <Route path="/student/assignments" element={<RequireRole roles={['student']}><StudentAssignments /></RequireRole>} />
        <Route path="/student/assignments/:id" element={<RequireRole roles={['student']}><AssignmentDetail /></RequireRole>} />
        <Route path="/student/results" element={<RequireRole roles={['student']}><StudentResultsList /></RequireRole>} />
        <Route path="/student/results/:id" element={<RequireRole roles={['student']}><StudentResultDetail /></RequireRole>} />

        <Route path="/faculty/dashboard" element={<RequireRole roles={['faculty']}><CommandCenter /></RequireRole>} />
        <Route path="/faculty/submissions" element={<RequireRole roles={['faculty']}><SubmissionsQueue /></RequireRole>} />
        <Route path="/faculty/assignments" element={<RequireRole roles={['faculty']}><AssignmentsList /></RequireRole>} />
        <Route path="/faculty/assignments/new" element={<RequireRole roles={['faculty']}><CreateAssignment /></RequireRole>} />

        <Route path="/head/dashboard" element={<RequireRole roles={['head']}><CommandCenter /></RequireRole>} />
        <Route path="/head/submissions" element={<RequireRole roles={['head']}><SubmissionsQueue /></RequireRole>} />
        <Route path="/head/assignments" element={<RequireRole roles={['head']}><AssignmentsList /></RequireRole>} />
      </Route>
      <Route path="*" element={<Navigate to={user ? homePath(user.role) : '/login'} replace />} />
    </Routes>
  );
}
