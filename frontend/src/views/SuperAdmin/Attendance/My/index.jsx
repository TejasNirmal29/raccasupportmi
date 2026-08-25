import { Navigate } from "react-router-dom";

/** Legacy URL — My Attendance now lives under Attendance tabs. */
export default function SuperAdminMyAttendanceRedirect() {
  return <Navigate to="/super-admin/attendance?tab=me" replace />;
}
