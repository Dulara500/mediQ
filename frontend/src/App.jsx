import { Navigate, Route, Routes } from 'react-router-dom';
import Layout from './components/Layout';
import PatientRegistration from './pages/PatientRegistration';
import QueueStatus from './pages/QueueStatus';
import StaffDashboard from './pages/StaffDashboard';

export default function App() {
  return (
    <Layout>
      <Routes>
        <Route path="/" element={<PatientRegistration />} />
        <Route path="/status" element={<QueueStatus />} />
        <Route path="/status/:id" element={<QueueStatus />} />
        <Route path="/staff" element={<StaffDashboard />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Layout>
  );
}
